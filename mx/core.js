// VoxBox Audio Mixer for the web — model, history and sound engine.
// A port of the app's mixer (multitrack_audio_mixer). Times are whole milliseconds like in the app.
// Effects are rendered by the same FFmpeg filter chains as the app (ffmpeg.wasm, loaded on first use);
// trims, volume, fades and loops are applied at mix time, by the same graph for playback and export.
(function () {
  var root = document.getElementById('mixer'); if (!root) return;
  var MX = window.MX = { root: root }, SR = 44100;
  var AC = window.AudioContext || window.webkitAudioContext, OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  var ctx = null; MX.ac = function () { return ctx || (ctx = new AC({ sampleRate: SR })); };

  // ── state ──
  var S = MX.S = {
    tracks: [], sel: [], multi: false, floating: null, zoom: 1, scrollX: 0, scrollY: 0, playing: false, recording: null,
    settings: { snap: true, grid: false, names: true, quick: true, playRec: false, playRecHead: false, trackSize: 1 },
    metro: { on: false, bpm: 120, beats: 4 }, quick: ['split', 'duplicate', 'delete'], order: null, busy: false
  };
  try { var sv = JSON.parse(localStorage.getItem('vb_mx_prefs') || '{}'); if (sv.settings) Object.assign(S.settings, sv.settings); if (sv.metro) { S.metro.bpm = sv.metro.bpm || 120; S.metro.beats = sv.metro.beats || 4; } if (sv.quick) S.quick = sv.quick; if (sv.order) S.order = sv.order; } catch (e) {}
  MX.savePrefs = function () { try { localStorage.setItem('vb_mx_prefs', JSON.stringify({ settings: S.settings, metro: { bpm: S.metro.bpm, beats: S.metro.beats }, quick: S.quick, order: S.order })); } catch (e) {} };
  var srcs = MX.srcs = {}, proc = MX.proc = {}, nid = 1, listeners = [];
  MX.calm = function () { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }; MX.motion = function () { return MX.calm() ? 'auto' : 'smooth'; };
  MX.on = function (f) { listeners.push(f); }; MX.changed = function (what) { listeners.forEach(function (f) { f(what || 'all'); }); };
  MX.toast = function () {}; MX.busy = function () {};   // set by ui.js

  // ── time ──
  MX.px = function (ms) { return ms * 0.1 * S.zoom; }; MX.ms = function (px) { return px / (0.1 * S.zoom); };
  // phone: the playhead is fixed and its time is the scroll position. Desktop (1000 px and wider): the playhead moves, S.ph is its time.
  MX.desk = function () { return root.clientWidth >= 1000; };
  MX.playhead = function () { return MX.desk() ? Math.max(0, Math.round(S.ph || 0)) : Math.max(0, Math.round(MX.ms(S.scrollX))); };
  MX.setPlayhead = function (ms) { ms = Math.max(0, ms); if (MX.desk()) { S.ph = ms; if (MX.follow) MX.follow(); } else S.scrollX = MX.px(ms); };
  MX.seekPos = null;   // a tap on the ruler only stores a position (SeekEvent): the next Play starts there; any scroll replaces it
  var vs = MX.vs = function (c) { return c.pos + c.so; }, dur = MX.dur = function (c) { return c.real - c.so - c.eo; };
  var endOf = MX.endOf = function (c) { return vs(c) + (c.rep + 1) * dur(c) + c.rep * c.repInt; };
  MX.end = function () { var m = 0; S.tracks.forEach(function (t) { t.clips.forEach(function (c) { m = Math.max(m, endOf(c)); }); }); return m; };
  MX.count = function () { var n = 0; S.tracks.forEach(function (t) { n += t.clips.length; }); return n; };
  MX.find = function (id) { for (var i = 0; i < S.tracks.length; i++) for (var k = 0; k < S.tracks[i].clips.length; k++) if (S.tracks[i].clips[k].id === id) return { t: S.tracks[i], ti: i, c: S.tracks[i].clips[k], ci: k }; return null; };
  MX.selClips = function () { return S.sel.map(function (id) { var x = MX.find(id); return x && x.c; }).filter(Boolean); };
  MX.first = function () { return MX.selClips()[0] || null; };
  MX.CURVES = [function (t) { return t; }, function (t) { return t * t; }, function (t) { return 1 - (1 - t) * (1 - t); }, function (t) { return t * t * (3 - 2 * t); }, function (t) { return Math.sqrt(t); }];
  var curve = function (i, t) { return MX.CURVES[i || 0](Math.max(0, Math.min(1, t))); };

  // ── model ──
  MX.fxDefaults = function () {
    return { speedEnabled: true, tempo: 1, pitch: 0, isReverse: false, gainEnabled: true, gainDb: 0,
      echoEnabled: true, echoPreset: 'room', echoDelay: 0, echoDecay: 0, echoAdvancedMode: false, echoDelays: [0], echoDecays: [0],
      chorusEnabled: false, chorusPreset: 'warm', chorusIntensity: 0, chorusAdvancedMode: false, chorusDelay: 40, chorusDecay: 0.5, chorusSpeed: 2, chorusDepth: 5,
      delayEnabled: true, leftDelay: 0, rightDelay: 0, reverbEnabled: true, reverberance: 0, reverbImpulseFile: 'church.wav',
      tremoloEnabled: true, tremoloFreq: 0, tremoloDepth: 0, vibratoEnabled: true, vibratoFreq: 0, vibratoDepth: 0,
      bassEnabled: true, bass: 0, bassPreset: 'punchy', bassAdvancedMode: false, bassWidth: 0, bassFrequency: 0,
      flangerEnabled: true, flangerPreset: 'jet', flangerIntensity: 0, flangerDelay: 0, flangerDepth: 0, flangerRegen: 0, flangerWidth: 0, flangerSpeed: 0, flangerPhase: 0, flangerShape: 'sinusoidal', flangerInterp: 'linear',
      phaserEnabled: true, phaserPreset: 'swirl', phaserIntensity: 0, phaserDelay: 0, phaserDecay: 0, phaserSpeed: 0, phaserType: 't',
      equalizerEnabled: true, equalizerBandMap: null, noiseRemoveEnabled: true, noisePreset: null, noiseIntensity: 50,
      voiceChangeEnabled: true, voiceChangeType: 'none', panEnabled: true, pan: 0, autoPanEnabled: false, autoPanMode: 'sine', autoPanSpeed: 1 };
  };
  MX.BASS = { sub: [60, 50], punchy: [100, 100], warm: [200, 150] };
  MX.CHORUS = { subtle: [25, 0.4, 1, 3], warm: [40, 0.5, 2, 5], wide: [55, 0.6, 1, 8], thick: [45, 0.7, 3, 10] };
  MX.ECHO = { slapback: [80, 0.4], room: [200, 0.3], canyon: [500, 0.5] };
  MX.FLANGER = { jet: [10, 8, 60, 71, 0.3, 25, 'triangular', 'linear'], subtle: [5, 3, 20, 50, 0.1, 0, 'sinusoidal', 'linear'], metallic: [3, 5, 80, 90, 0.5, 50, 'triangular', 'quadratic'] };
  MX.PHASER = { warm: [0.3, 0.4, 0.2, 's'], swirl: [0.5, 0.5, 0.4, 't'], jet: [0.8, 0.7, 0.8, 't'] };
  MX.NOISE = { light: [0, 0, 15, -50, 'w'], background: [80, 0, 35, -40, 'w'], hum: [120, 0, 20, -45, 'w'], vinyl: [0, 0, 50, -35, 'v'], heavy: [150, 8000, 70, -25, 'w'] };
  MX.VOICES = [['none', 'None', '', 'person'], ['chipmunk', 'Chipmunk', ',asetrate=44100*1.5,aresample=44100,atempo=0.667', 'cruelty_free'], ['deep', 'Deep', ',asetrate=44100*0.7,aresample=44100,atempo=1.43', 'record_voice_over'],
    ['robot', 'Robot', ',flanger=delay=0:depth=2:regen=0:width=71:speed=0.5:shape=triangular:phase=25,vibrato=f=10:d=1', 'smart_toy'], ['baby', 'Baby', ',asetrate=44100*1.7,aresample=44100,atempo=0.59,equalizer=f=3000:t=h:w=2000:g=3', 'child_care'],
    ['echo', 'Echo', ',aecho=0.8:0.7:100:0.5', 'graphic_eq'], ['cave', 'Cave', ',aecho=0.8:0.9:500|1000:0.4|0.3', 'landscape'], ['old_phone', 'Old Phone', ',highpass=f=400,lowpass=f=2800,volume=1.3,equalizer=f=1200:t=h:w=800:g=4', 'phone_callback'],
    ['radio_dj', 'Radio DJ', ',acompressor=threshold=-18dB:ratio=4:attack=5:release=50:makeup=6,equalizer=f=180:t=h:w=100:g=4,equalizer=f=3000:t=h:w=2000:g=2', 'radio'],
    ['stadium', 'Stadium', ',acompressor=threshold=-15dB:ratio=6:makeup=8,aecho=0.7:0.8:200|400:0.5|0.3,equalizer=f=800:t=h:w=500:g=4', 'stadium'], ['underwater', 'Underwater', ',lowpass=f=500,flanger=delay=3:depth=3:speed=0.5', 'waves'],
    ['drunk', 'Drunk', ',vibrato=f=3:d=0.3,chorus=0.6:0.9:40|60:0.3|0.2:0.2|0.3:2|3', 'local_bar'], ['darth_vader', 'Darth Vader', ',asetrate=44100*0.75,aresample=44100,atempo=1.33,flanger=delay=0:depth=2:speed=0.5', 'face'],
    ['ghost', 'Ghost', ',asetrate=44100*1.1,aresample=44100,atempo=0.91,aecho=0.6:0.5:300|600:0.4|0.25', 'nights_stay'], ['angel', 'Angel', ',asetrate=44100*1.15,aresample=44100,atempo=0.87,chorus=0.7:0.9:50|55:0.4|0.35:0.25|0.3:2|2.5,aecho=0.5:0.4:200:0.3', 'auto_awesome'],
    ['villain', 'Villain', ',asetrate=44100*0.78,aresample=44100,atempo=1.28,equalizer=f=200:t=h:w=150:g=5,acompressor=threshold=-20dB:ratio=5', 'dangerous'], ['fan', 'Fan', ',tremolo=f=25:d=0.8', 'air'],
    ['walkie_talkie', 'Walkie-talkie', ',highpass=f=500,lowpass=f=3000,volume=1.5,acompressor=threshold=-15dB:ratio=8:makeup=4', 'settings_remote'], ['helium', 'Helium', ',asetrate=44100*1.8,aresample=44100,atempo=0.556', 'bubble_chart'],
    ['monster', 'Monster', ',asetrate=44100*0.55,aresample=44100,atempo=1.82,equalizer=f=150:t=h:w=100:g=6,aecho=0.8:0.7:150:0.4', 'pest_control'], ['space', 'Space', ',highpass=f=300,lowpass=f=4000,aecho=0.6:0.5:80|160:0.4|0.3,equalizer=f=2000:t=h:w=1500:g=2', 'rocket_launch']];
  MX.EQ_FREQS = ['65', '131', '262', '523', '1047', '2093', '4186', '8372', '16744'];
  MX.EQ_PRESETS = [['flat', 'Flat', [10, 10, 10, 10, 10, 10, 10, 10, 10]], ['pop', 'Pop', [13, 14, 11, 9, 12, 14, 13, 12, 11]], ['rock', 'Rock', [15, 14, 11, 10, 12, 13, 14, 13, 12]], ['classic', 'Classic', [10, 11, 12, 11, 10, 9, 8, 8, 7]],
    ['bass', 'Bass', [18, 17, 15, 12, 10, 10, 10, 11, 11]], ['latin', 'Latin', [14, 15, 11, 10, 11, 12, 14, 15, 14]], ['electronic', 'Electronic', [18, 16, 11, 8, 9, 12, 15, 16, 15]], ['acoustic', 'Acoustic', [12, 13, 13, 12, 11, 12, 12, 12, 11]]];
  MX.ROOMS = [['backhall.wav', 'BackHall', 'apartment'], ['bathroom.wav', 'Bathroom', 'bathtub'], ['cathedral_5m.wav', 'Cathedral 5m', 'church'], ['chamber.wav', 'Chamber', 'meeting_room'], ['church.wav', 'Church', 'church'], ['church_small.wav', 'Church small', 'church'],
    ['forest_20m.wav', 'Forest 20m', 'park'], ['forest_5m.wav', 'Forest 5m', 'park'], ['garage.wav', 'Garage', 'garage'], ['livingroom.wav', 'Livingroom', 'chair'], ['toilet.wav', 'Toilet', 'wc']];

  // afir level: the page's FFmpeg (5.1.4) normalises a stereo impulse by one channel, the app's (7.1.1) by both. These measured
  // factors bring the page to the app's level (residual against desktop FFmpeg 7.1.1 below −109 dB for every room).
  MX.IR_GAIN = {"backhall.wav": 0.4999, "bathroom.wav": 0.47137, "cathedral_5m.wav": 0.49554, "chamber.wav": 0.49142, "church.wav": 0.49748, "church_small.wav": 0.45264, "forest_20m.wav": 0.45066, "forest_5m.wav": 0.47359, "garage.wav": 0.46786, "livingroom.wav": 0.45051, "toilet.wav": 0.45945};
  // applied + enabled, exactly as MixerTrackSample.has…AppliedAndEnabled()
  var H = MX.has = {
    speed: function (c) { return (c.tempo !== 1 || c.pitch !== 0) && c.speedEnabled; }, reverse: function (c) { return c.isReverse; },
    echo: function (c) { return c.echoAdvancedMode ? c.echoDelays.some(function (d) { return d > 0; }) && c.echoEnabled : c.echoDelay > 0 && c.echoDecay > 0 && c.echoEnabled; },
    chorus: function (c) { return (c.chorusAdvancedMode ? c.chorusDelay > 0 && c.chorusDecay > 0 : c.chorusIntensity > 0) && c.chorusEnabled; },
    reverb: function (c) { return c.reverberance !== 0 && c.reverbEnabled; }, delay: function (c) { return (c.leftDelay !== 0 || c.rightDelay !== 0) && c.delayEnabled; },
    bass: function (c) { return (c.bassAdvancedMode ? c.bassFrequency > 0 && c.bassWidth > 0 && c.bass !== 0 : c.bass !== 0) && c.bassEnabled; },
    tremolo: function (c) { return c.tremoloDepth !== 0 && c.tremoloFreq !== 0 && c.tremoloEnabled; }, vibrato: function (c) { return c.vibratoDepth !== 0 && c.vibratoFreq !== 0 && c.vibratoEnabled; },
    flanger: function (c) { return c.flangerIntensity > 0 && c.flangerEnabled; }, phaser: function (c) { return c.phaserIntensity > 0 && c.phaserEnabled; },
    equalizer: function (c) { return !!c.equalizerBandMap && c.equalizerEnabled; }, denoise: function (c) { return !!c.noisePreset && c.noiseRemoveEnabled; },
    voice: function (c) { return c.voiceChangeType !== 'none' && c.voiceChangeEnabled; }, pan: function (c) { return c.pan !== 0 && c.panEnabled; }, autoPan: function (c) { return c.autoPanEnabled; },
    gain: function (c) { return c.gainDb !== 0 && c.gainEnabled; }
  };
  MX.EFFECTS = ['bass', 'reverb', 'delay', 'echo', 'chorus', 'tremolo', 'flanger', 'vibrato', 'phaser'];
  MX.hasEffects = function (c) { return MX.EFFECTS.some(function (k) { return H[k](c); }); };
  // the Pro features a project uses (MixerTrackSample.hasPaidEffectsApplied + clip types + beats)
  MX.proUsed = function () {
    var u = {}; S.tracks.forEach(function (t) { t.clips.forEach(function (c) {
      if (MX.hasEffects(c)) u['Audio Effects'] = 'tune'; if (H.voice(c)) u['Voice Effects'] = 'record_voice_over'; if (H.equalizer(c)) u['Equalizer'] = 'equalizer'; if (H.denoise(c)) u['Noise Reduction'] = 'noise_aware';
      if (H.reverse(c)) u['Reverse Audio'] = 'arrow_back'; if (H.gain(c)) u['Gain'] = 'tune'; if (H.pan(c) || H.autoPan(c)) u['Pan'] = 'contrast';
      if (c.type === 'videoExtract') u['Video Extract'] = 'movie'; if (c.type === 'merge') u['Merge Samples'] = 'merge'; if (c.beats && c.beats.length) u['Beats'] = 'flag';
    }); });
    return Object.keys(u).map(function (k) { return [k, u[k]]; });
  };

  // the FFmpeg filter chain of a clip: AudioRepository.applySampleEffects, pass 1 (voice) and pass 2 (the rest)
  MX.chain = function (c) {
    var voice = H.voice(c) ? (MX.VOICES.filter(function (v) { return v[0] === c.voiceChangeType; })[0] || [])[2] : '', f = '', ir = '';
    var others = H.speed(c) || H.reverse(c) || H.gain(c) || H.denoise(c) || MX.hasEffects(c) || H.equalizer(c) || H.pan(c) || H.autoPan(c);
    if (!voice && !others) return null;
    if (others) {
      if (H.gain(c)) f += 'volume=' + Math.pow(10, c.gainDb / 20).toFixed(6) + ',';
      var tempo = function (t) { return t >= 0.5 ? 'atempo=' + t : 'atempo=0.5,atempo=' + t / 0.5; };
      if (H.speed(c)) { f += c.pitch !== 0 ? 'asetrate=44100*2^(' + c.pitch + '/12),aresample=44100,atempo=(1/2^(' + c.pitch + '/12)),' + tempo(c.tempo) : tempo(c.tempo); if (H.reverse(c)) f += ',areverse'; }
      else if (H.reverse(c)) f += 'areverse'; else f += 'atempo=1.0';
      if (H.denoise(c)) { var p = MX.NOISE[c.noisePreset], k = Math.max(0, Math.min(100, c.noiseIntensity)) / 100; if (p[0] > 0) f += ',highpass=f=' + p[0]; if (p[1] > 0) f += ',lowpass=f=' + p[1];
        f += ',afftdn=nr=' + Math.max(0.01, Math.min(97, p[2] * k)).toFixed(1) + ':nf=' + Math.max(-80, Math.min(-20, Math.trunc(p[3] - 10 * k))) + ':nt=' + p[4]; }
      if (H.bass(c)) { var b = c.bassAdvancedMode ? [c.bassFrequency, c.bassWidth] : (MX.BASS[c.bassPreset] || MX.BASS.punchy); f += ',bass=g=' + c.bass + ':f=' + b[0] + ':t=h:w=' + b[1]; }
      if (H.delay(c)) f += ',adelay=' + c.leftDelay + '|' + c.rightDelay;
      if (H.tremolo(c)) f += ',tremolo=f=' + c.tremoloFreq + ':d=' + c.tremoloDepth;
      if (H.vibrato(c)) f += ',vibrato=f=' + c.vibratoFreq + ':d=' + c.vibratoDepth;
      if (H.echo(c)) { var ds = [], dc = [], D = c.echoAdvancedMode ? c.echoDelays : [c.echoDelay], E = c.echoAdvancedMode ? c.echoDecays : [c.echoDecay]; D.forEach(function (d, i) { if (d > 0 && E[i] > 0) { ds.push(d); dc.push(E[i]); } }); if (ds.length) f += ',aecho=1.0:1.0:' + ds.join('|') + ':' + dc.join('|'); }
      if (H.chorus(c)) { var q = MX.CHORUS[c.chorusPreset] || MX.CHORUS.warm; f += c.chorusAdvancedMode ? ',chorus=1.0:1.0:' + c.chorusDelay + ':' + c.chorusDecay.toFixed(2) + ':' + c.chorusSpeed + ':' + c.chorusDepth : ',chorus=1.0:1.0:' + q[0] + ':' + (q[1] * c.chorusIntensity / 100).toFixed(2) + ':' + q[2] + ':' + q[3]; }
      if (H.reverb(c)) { ir = c.reverbImpulseFile; f += ',afir=dry=10:wet=' + c.reverberance * 10; }
      if (H.phaser(c)) f += ',aphaser=delay=' + Math.max(0.02, c.phaserDelay) + ':decay=' + c.phaserDecay + ':speed=' + c.phaserSpeed + ':type=' + c.phaserType;
      if (H.flanger(c)) f += ',flanger=delay=' + c.flangerDelay + ':depth=' + c.flangerDepth + ':regen=' + c.flangerRegen + ':width=' + c.flangerWidth + ':speed=' + c.flangerSpeed + ':shape=' + c.flangerShape + ':phase=' + c.flangerPhase + ':interp=' + c.flangerInterp;
      if (H.equalizer(c)) MX.EQ_FREQS.forEach(function (fr) { var g = (c.equalizerBandMap[fr] == null ? 10 : c.equalizerBandMap[fr]) - 10; if (g !== 0) f += ',equalizer=f=' + fr + ':t=o:w=1:g=' + g; });
      if (H.pan(c)) f += ',stereotools=balance_out=' + (c.pan / 100).toFixed(2);
      if (H.autoPan(c)) f += ',apulsator=mode=' + c.autoPanMode + ':hz=' + (1 / (Math.max(0.1, Math.min(4, c.autoPanSpeed)) * 2)).toFixed(3) + ':amount=1.0:offset_l=0:offset_r=0.5';
    }
    // chains made only of the filters ported below run here, without loading FFmpeg (each nulls against FFmpeg, see JSF)
    var simple = !voice && f.split(',').every(function (x) { var n = x.split('=')[0]; return JSF[n] || x === 'atempo=1.0'; });
    return { voice: voice ? 'atempo=1.0' + voice : '', chain: f, ir: ir, simple: simple, sig: voice + '||' + f + '||' + ir };
  };

  // ── FFmpeg filters ported sample for sample (libavfilter 5.1 / 7.1 give the same output for these) ──
  // Verified in the page against ffmpeg.wasm with a null test (MX.nullTest): the residual is far below −40 dB for each.
  var kv = function (a) { var o = {}; a.split(':').forEach(function (p) { var i = p.indexOf('='); o[p.slice(0, i)] = p.slice(i + 1); }); return o; };
  function biquad(ch, b0, b1, b2, a0, a1, a2) {   // af_biquads, float samples, direct form I
    var f = Math.fround; b0 = f(b0 / a0); b1 = f(b1 / a0); b2 = f(b2 / a0); a1 = f(-a1 / a0); a2 = f(-a2 / a0);
    return ch.map(function (s) { var o = new Float64Array(s.length), i1 = 0, i2 = 0, o1 = 0, o2 = 0; for (var i = 0; i < s.length; i++) { var x = f(s[i]), y = f(f(f(f(f(x * b0) + f(i1 * b1)) + f(i2 * b2)) + f(o1 * a1)) + f(o2 * a2)); i2 = i1; i1 = x; o2 = o1; o1 = y; o[i] = y; } return o; });
  }
  var JSF = MX.JSF = {
    volume: function (ch, a) { var g = Math.fround(+a); return ch.map(function (s) { for (var i = 0; i < s.length; i++) s[i] = Math.fround(Math.fround(s[i]) * g); return s; }); },
    areverse: function (ch) { return ch.map(function (s) { return s.reverse(); }); },
    stereotools: function (ch, a) { var p = +kv(a).balance_out, k = [1 - Math.max(0, p), 1 + Math.min(0, p)]; return ch.map(function (s, c) { for (var i = 0; i < s.length; i++) s[i] *= k[c]; return s; }); },
    adelay: function (ch, a) { var d = a.split('|').map(function (v) { return Math.round(+v * SR / 1000); }), n = ch[0].length + Math.max(d[0], d[1] || 0); return ch.map(function (s, c) { var o = new Float64Array(n); o.set(s, d[c] || 0); return o; }); },
    tremolo: function (ch, a) { var q = kv(a), fr = +q.f, dp = +q.d, n = Math.round(SR / fr + 0.5) | 0, t = new Float64Array(n), off = 1 - dp / 2; n = Math.floor(SR / fr + 0.5); for (var i = 0; i < n; i++) { var e = fr * i / SR; t[i] = Math.sin(2 * Math.PI * ((e + 0.25) % 1)) * (dp / 2) + off; }
      return ch.map(function (s) { for (var i = 0, k = 0; i < s.length; i++) { s[i] = Math.fround(s[i] * t[k]); if (++k >= n) k = 0; } return s; }); },
    aecho: function (ch, a) { var q = a.split(':'), ig = +q[0], og = +q[1], d = q[2].split('|').map(function (v) { return Math.floor(+v * SR / 1000); }), k = q[3].split('|').map(Number), mx = Math.max.apply(null, d), n = ch[0].length + mx;
      return ch.map(function (s) { var o = new Float64Array(n), buf = new Float64Array(mx), ix = 0; for (var i = 0; i < n; i++) { var x = i < s.length ? s[i] : 0, y = x * ig; for (var j = 0; j < d.length; j++) y += buf[(ix + mx - d[j]) % mx] * k[j]; y *= og; o[i] = Math.fround(y > 1 ? 1 : y < -1 ? -1 : y); buf[ix] = x; ix = (ix + 1) % mx; } return o; }); },
    bass: function (ch, a) { var q = kv(a), A = Math.pow(10, +q.g / 40), w0 = 2 * Math.PI * +q.f / SR, cs = Math.cos(w0), al = Math.sin(w0) / (2 * +q.f / +q.w), be = Math.sqrt((A * A + 1) - (A - 1) * (A - 1));
      return biquad(ch, A * ((A + 1) - (A - 1) * cs + be * al), 2 * A * ((A - 1) - (A + 1) * cs), A * ((A + 1) - (A - 1) * cs - be * al), (A + 1) + (A - 1) * cs + be * al, -2 * ((A - 1) + (A + 1) * cs), (A + 1) + (A - 1) * cs - be * al); },
    equalizer: function (ch, a) { var q = kv(a), A = Math.pow(10, +q.g / 40), w0 = 2 * Math.PI * +q.f / SR, cs = Math.cos(w0), sn = Math.sin(w0), al = sn * Math.sinh(Math.log(2) / 2 * +q.w * w0 / sn); if (w0 >= Math.PI) return ch;
      return biquad(ch, 1 + al * A, -2 * cs, 1 - al * A, 1 + al / A, -2 * cs, 1 - al / A); }
  };
  // null test of a chain: the port against FFmpeg on the same signal → residual in dB
  MX.nullTest = function (chain, buf) {
    var plan = { chain: chain, voice: '', ir: '', simple: true };
    return Promise.all([runChain(buf, plan), runChain(buf, plan, true)]).then(function (r) { var a = r[0].getChannelData(0), b = r[1].getChannelData(0), a2 = r[0].getChannelData(1), b2 = r[1].getChannelData(1), n = Math.min(a.length, b.length), d = 0, e = 0; for (var i = 0; i < n; i++) { d += (a[i] - b[i]) * (a[i] - b[i]) + (a2[i] - b2[i]) * (a2[i] - b2[i]); e += b[i] * b[i] + b2[i] * b2[i]; } return { db: +(10 * Math.log10(d / e + 1e-20)).toFixed(1), lenJs: a.length, lenFf: b.length }; });
  };

  // ── buffers ──
  function stereo(b) {   // the app converts every source to 44.1 kHz stereo
    if (b.numberOfChannels === 2 && b.sampleRate === SR) return b;
    var o = MX.ac().createBuffer(2, b.length, b.sampleRate); o.getChannelData(0).set(b.getChannelData(0)); o.getChannelData(1).set(b.getChannelData(b.numberOfChannels > 1 ? 1 : 0)); return o;
  }
  function gainsOf(b) {   // frame gains for the waveform: peak per 5 ms, 0–255, with the 5 % / 99 % calibration points
    var per = Math.round(SR * 0.005), n = Math.ceil(b.length / per), L = b.getChannelData(0), R = b.getChannelData(1), g = new Float32Array(n), mx = 0;
    for (var i = 0; i < n; i++) { var m = 0; for (var k = i * per, e = Math.min(b.length, k + per); k < e; k += 2) { var v = L[k] < 0 ? -L[k] : L[k], w = R[k] < 0 ? -R[k] : R[k]; if (w > v) v = w; if (v > m) m = v; } g[i] = m; if (m > mx) mx = m; }
    var u = new Uint8Array(n), sc = mx > 0 ? 255 / mx : 0, hist = new Uint32Array(256); for (i = 0; i < n; i++) { u[i] = Math.round(g[i] * sc); hist[u[i]]++; }
    var lo = 0, hi = 255, acc = 0; for (i = 0; i < 256; i++) { acc += hist[i]; if (acc >= n * 0.05) { lo = i; break; } } acc = 0; for (i = 0; i < 256; i++) { acc += hist[i]; if (acc >= n * 0.99) { hi = i; break; } }
    if (hi <= lo) hi = lo + 1; return { g: u, lo: lo, hi: hi, per: 5 };
  }
  // blob: the original file bytes when there are any (kept with the saved project); without them the project stores a WAV
  MX.addSource = function (b, name, blob, id) { b = stereo(b); id = id || 's' + (nid++); srcs[id] = { buf: b, name: name, gains: gainsOf(b), ms: Math.round(b.duration * 1000), blob: blob || null }; return id; };
  MX.bump = function (n) { if (n >= nid) nid = n + 1; };
  MX.failedSource = function (id, name) { srcs[id] = { buf: null, name: name, gains: null, ms: 5000 }; };
  MX.bufOf = function (c) { return c.pk && proc[c.pk] ? proc[c.pk] : srcs[c.src]; };
  function interleave(b) { var L = b.getChannelData(0), R = b.getChannelData(1), o = new Float32Array(b.length * 2); for (var i = 0; i < b.length; i++) { o[2 * i] = L[i]; o[2 * i + 1] = R[i]; } return o; }
  function fromRaw(u8) { var f = new Float32Array(u8.buffer, u8.byteOffset, Math.floor(u8.byteLength / 8) * 2), n = f.length / 2, b = MX.ac().createBuffer(2, Math.max(1, n), SR), L = b.getChannelData(0), R = b.getChannelData(1); for (var i = 0; i < n; i++) { L[i] = f[2 * i]; R[i] = f[2 * i + 1]; } return b; }
  var RAW = ['-f', 'f32le', '-ar', '44100', '-ac', '2'], ffq = Promise.resolve();
  MX.ff = function (job) {   // one FFmpeg job at a time
    var r = ffq.then(function () { if (!window.VBV) throw new Error('engine'); VBV.hooks.msg = function (t) { MX.busy(t.replace('video', 'audio')); }; return VBV.engine(); }).then(function (f) { ffCur = f; return f.loaded ? f : reload(f); }).then(job); ffq = r.catch(function () {}); return r;
  };
  // after Cancel the worker is terminated; the next job loads the core again (from the browser cache)
  var ffCur = null, coreUrls = null, CORE = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd/';
  function reload(f) {
    var blob = function (u, type) { return fetch(u).then(function (r) { return r.arrayBuffer(); }).then(function (ab) { return URL.createObjectURL(new Blob([ab], { type: type })); }); };
    return (coreUrls ? Promise.resolve(coreUrls) : Promise.all([blob(CORE + 'ffmpeg-core.js', 'text/javascript'), blob(CORE + 'ffmpeg-core.wasm', 'application/wasm')]).then(function (u) { coreUrls = u; return u; })).then(function (u) { return f.load({ coreURL: u[0], wasmURL: u[1] }); }).then(function () { return f; });
  }
  // the job's files leave FFmpeg's memory whether the job worked or failed (a failed decode must not keep a whole song there)
  function tidy(f, names, p) { var rm = function () { names.forEach(function (n) { try { f.deleteFile(n).catch(function () {}); } catch (e) {} }); }; return p.then(function (v) { rm(); return v; }, function (e) { rm(); throw e; }); }
  MX.ffKill = function () { if (ffCur && ffCur.loaded) try { ffCur.terminate(); } catch (e) {} };
  function runChain(b, plan, forceFF) {
    if (plan.simple && !forceFF) {
      var ch = [new Float64Array(b.getChannelData(0)), new Float64Array(b.getChannelData(1))];
      plan.chain.split(',').forEach(function (x) { var i = x.indexOf('='), n = i < 0 ? x : x.slice(0, i); if (JSF[n]) ch = JSF[n](ch, i < 0 ? '' : x.slice(i + 1)); });
      var o = MX.ac().createBuffer(2, Math.max(1, ch[0].length), SR); o.getChannelData(0).set(ch[0]); o.getChannelData(1).set(ch[1]); return Promise.resolve(o);
    }
    return MX.ff(function (f) {
      // FFmpeg's vibrato reads its delay line before filling it; in WebAssembly that memory is not zero, so the first
      // milliseconds would be noise. 50 ms of silence goes through it first and is cut off again right after.
      var safe = function (ch) { return ch.replace(/vibrato=[^,]+/g, function (m) { return 'adelay=50|50,' + m + ',atrim=start=0.05,asetpts=PTS-STARTPTS'; })
        // afftdn in this build gives its output 1102 samples (25 ms) late and drops the tail: pad, then cut the same amount, so the clip stays in sync
        .replace(/afir=[^,]+/g, function (m) { return m + ',volume=' + (MX.IR_GAIN[plan.ir] || 0.5); })
        .replace(/afftdn=[^,]+/g, function (m) { return 'apad=pad_len=1102,' + m + ',atrim=start_sample=1102,asetpts=PTS-STARTPTS'; }); };
      var step = function (inN, chain, outN, ir) { chain = safe(chain); return f.exec(['-y'].concat(RAW, ['-i', inN], ir ? ['-i', 'mx_ir.wav'] : [], ['-filter_complex', chain], RAW, [outN])).then(function (code) { if (code !== 0) throw new Error('ffmpeg ' + code + ' ' + chain); }); };
      var cur = 'mx_in.f32', p = f.writeFile(cur, new Uint8Array(interleave(b).buffer));
      if (plan.voice) p = p.then(function () { return step(cur, plan.voice, 'mx_v.f32'); }).then(function () { cur = 'mx_v.f32'; });
      if (plan.chain) p = p.then(function () { return plan.ir ? fetch('/mx/ir/' + plan.ir).then(function (r) { if (!r.ok) throw new Error('ir'); return r.arrayBuffer(); }).then(function (ab) { return f.writeFile('mx_ir.wav', new Uint8Array(ab)); }) : null; })
        .then(function () { return step(cur, plan.chain, 'mx_o.f32', plan.ir); }).then(function () { cur = 'mx_o.f32'; });
      return tidy(f, ['mx_in.f32', 'mx_v.f32', 'mx_o.f32'], p.then(function () { return f.readFile(cur); })).then(fromRaw);
    });
  }
  // render a clip's effects (cached) and rescale its trims when the length changed, as EditorBloc does
  MX.process = function (c, keep) {
    var plan = MX.chain(c), key = plan ? c.src + '#' + plan.sig : '';
    var p = !key || proc[key] ? Promise.resolve() : runChain(srcs[c.src].buf, plan).then(function (b) { for (var ch = 0; ch < 2; ch++) { var d = b.getChannelData(ch); for (var i = 0; i < d.length; i++) if (d[i] > 1) d[i] = 1; else if (d[i] < -1) d[i] = -1; }   // the app keeps the edited clip as a 16-bit WAV: it clips at full scale
      proc[key] = { buf: b, gains: gainsOf(b), ms: Math.round(b.duration * 1000) }; });
    return p.then(function () {
      var nd = key ? proc[key].ms : srcs[c.src].ms, od = c.real;
      if (nd !== od && od > 0) { var k = nd / od, v = vs(c), so = Math.round(c.so * k), eo = Math.round(c.eo * k); c.real = nd; c.pos = Math.max(0, v - so); c.so = 0; c.eo = 0; MX.trimStart(c, so, true); MX.trimEnd(c, eo, true); }
      c.pk = key; if (!keep) c.beats = null;
    });
  };
  MX.applyFx = function (clips, label, keep) {
    MX.stop(); S.busy = true; MX.busy('Applying…'); var i = 0;
    var next = function () { return i < clips.length ? MX.process(clips[i++], keep).then(next) : null; };
    return Promise.resolve().then(next).then(function () { S.busy = false; MX.busy(null); if (label) MX.hist.push(label); MX.changed(); return true; },
      function (e) { S.busy = false; MX.busy(null); MX.toast(window.VBV && VBV.loaded() ? 'Error applying effect' : 'The audio engine could not be loaded. Check your connection and try again.', 'err'); if (window.console) console.warn(e); MX.changed(); return false; });
  };

  // ── trims (MixerTrackSample.changeStartOffset / changeEndOffset) ──
  function clampFades(c) { var d = dur(c), m = Math.max(0, Math.round(d / 2 - d / 10)); if (c.fadeIn > m) c.fadeIn = m; if (c.fadeOut > m) c.fadeOut = m; }
  MX.trimStart = function (c, v, set) { var n = set ? v : c.so + v; n = Math.max(0, n, -c.pos); n = Math.min(n, c.real - c.eo - 50); c.so = Math.round(n); clampFades(c); return c.so; };
  MX.trimEnd = function (c, v, set) { var n = set ? v : c.eo + v; n = Math.max(0, n); n = Math.min(n, c.real - c.so - 50); c.eo = Math.round(n); clampFades(c); return c.eo; };

  // ── history: full copies of the tracks, at most 100 ──
  var hist = MX.hist = { st: [], i: -1,
    push: function (label) { hist.st = hist.st.slice(0, hist.i + 1); hist.st.push({ label: label, snap: JSON.stringify(S.tracks) }); if (hist.st.length > 100) hist.st.shift(); hist.i = hist.st.length - 1; },
    can: function (d) { return d < 0 ? hist.i > 0 : hist.i < hist.st.length - 1; },
    go: function (d) {
      if (!hist.can(d) || S.playing || S.recording || S.floating) return false; var label = d < 0 ? hist.st[hist.i].label : hist.st[hist.i + 1].label; hist.i += d;
      S.tracks = JSON.parse(hist.st[hist.i].snap); S.sel = []; S.floating = null; MX.toast((d < 0 ? 'Undo: ' : 'Redo: ') + label); MX.changed(); return true;
    } };

  // ── tracks and clips ──
  MX.addTrack = function (silent) { S.tracks.push({ id: 't' + (nid++), mute: false, solo: false, lock: false, clips: [] }); if (!silent) { hist.push('Add Track'); MX.changed(); } return S.tracks[S.tracks.length - 1]; };
  MX.newClip = function (src, name, type, at) { var ms = srcs[src].ms; return Object.assign({ id: 'c' + (nid++), src: src, pk: '', type: type || 'file', name: name, pos: Math.max(0, Math.round(at || 0)), so: 0, eo: 0, real: ms, rep: 0, repInt: 0, volume: 100, fadeIn: 0, fadeOut: 0, fadeInCurve: 0, fadeOutCurve: 0, beats: null, beatSens: 0.5, beatSub: 1, beatColor: '#4DD0E1', bpm: 0, autoBeats: false }, MX.fxDefaults()); };
  function free(t, c) { var a = vs(c), z = endOf(c); return !t.clips.some(function (o) { return o.id !== c.id && vs(o) < z && endOf(o) > a; }); }
  // the usual rule: the first unlocked track that is empty or has room; otherwise the clip floats
  MX.place = function (c, label) {
    for (var i = 0; i < S.tracks.length; i++) { var t = S.tracks[i]; if (!t.lock && free(t, c)) { t.clips.push(c); S.sel = [c.id]; if (label) hist.push(label); MX.changed(); return true; } }
    S.floating = { items: [{ c: c, ti: 0 }], label: label || 'Add Sample', kind: 'add' }; S.sel = [c.id]; MX.changed(); return false;
  };
  MX.toggle = function (ti, k) { if (S.playing) return; var t = S.tracks[ti]; if (!t) return; t[k] = !t[k]; MX.changed(); };
  MX.removeTrack = function (ti) { var t = S.tracks[ti]; if (!t || t.clips.length || S.tracks.length < 2) return; S.tracks.splice(ti, 1); hist.push('Remove Track'); MX.changed(); };
  MX.select = function (id) {
    var i = S.sel.indexOf(id); if (i >= 0) S.sel.splice(i, 1); else if (S.multi) S.sel.push(id); else S.sel = [id]; MX.changed('sel'); return i < 0;
  };
  MX.deselect = function () { if (S.sel.length) { S.sel = []; MX.changed('sel'); } };
  MX.setMulti = function (on) { S.multi = on; if (!on && S.sel.length > 1) S.sel = [S.sel[0]]; MX.changed('sel'); };
  // which occurrence of a looped clip holds time t, and the time inside the first occurrence
  MX.localTime = function (c, t) { var d = dur(c), per = d + c.repInt, r = t - vs(c); if (r <= 0 || t >= endOf(c)) return -1; var k = Math.min(c.rep, Math.floor(r / per)), l = r - k * per; return l > 0 && l < d ? l : -1; };
  MX.canSplit = function () { var c = MX.first(); return !!c && MX.localTime(c, MX.playhead()) > 0; };
  MX.split = function () {
    var c = MX.first(); if (!c) return MX.toast('Tap a clip on the timeline first', 'warn'); var l = MX.localTime(c, MX.playhead()); if (l < 50 || l > dur(c) - 50) return MX.toast('Place the playhead inside the sample to split', 'warn');
    var x = MX.find(c.id), d = dur(c), oi = c.repInt, r = JSON.parse(JSON.stringify(c)); r.id = 'c' + (nid++);
    c.eo += d - l; r.so += l; c.repInt = dur(r) + oi; r.repInt = dur(c) + oi; clampFades(c); clampFades(r); c.beats = r.beats = null;
    x.t.clips.push(r); S.sel = [r.id]; hist.push('Split Sample'); MX.changed();
  };
  MX.duplicate = function () {
    var cs = MX.selClips(); if (!cs.length) return MX.toast('Tap a clip on the timeline first', 'warn'); MX.stop();
    S.floating = { kind: 'dup', label: 'Copy Sample', items: cs.map(function (c) { var n = JSON.parse(JSON.stringify(c)); n.id = 'c' + (nid++); n.pos += 1000; return { c: n, ti: MX.find(c.id).ti }; }) };
    S.sel = S.floating.items.map(function (i) { return i.c.id; }); MX.changed();
  };
  MX.del = function () {
    var ids = S.sel.slice(); if (!ids.length) return; MX.stop();
    ids.forEach(function (id) { var x = MX.find(id); if (!x) return; x.t.clips.splice(x.ci, 1); if (!x.t.clips.length && S.tracks.length > 1) S.tracks.splice(x.ti, 1); });
    S.sel = []; hist.push('Remove Sample'); MX.changed();
  };
  MX.dropFloating = function () {
    var f = S.floating; if (!f) return false; if (f.items.some(function (i) { var t = S.tracks[i.ti]; return !t || t.lock; })) { MX.toast('Track is locked', 'warn'); return false; }
    f.items.forEach(function (i) { S.tracks[i.ti].clips.push(i.c); }); S.floating = null; hist.push(f.kind === 'merge' ? 'Move Sample' : f.label); MX.changed(); return true;
  };
  MX.cancelFloating = function () { var f = S.floating; if (!f) return; if (f.restore) S.tracks = JSON.parse(f.restore); S.floating = null; S.sel = []; MX.changed(); };
  MX.reverse = function () { var c = MX.first(); if (!c) return; c.isReverse = !c.isReverse; return MX.applyFx([c], 'Reverse'); };
  MX.merge = function () {
    var cs = MX.selClips(); if (cs.length < 2) return MX.toast('Select two or more clips first', 'warn'); MX.stop();
    var a = Math.min.apply(null, cs.map(vs)), z = Math.max.apply(null, cs.map(endOf)); S.busy = true; MX.busy('Merging…');
    var oc = new OC(2, Math.ceil(SR * (z - a) / 1000), SR); cs.forEach(function (c) { playClip(oc, oc.destination, c, a, 0); });
    return oc.startRendering().then(function (b) {
      var id = MX.addSource(b, 'Merged'), n = MX.newClip(id, 'Merged', 'merge', a);
      cs.forEach(function (c) { var x = MX.find(c.id); x.t.clips.splice(x.ci, 1); });
      S.floating = { kind: 'merge', label: 'Merge Samples', items: [{ c: n, ti: 0 }] }; /* cancelling discards the merged clip; the originals are already gone, as in the app */ S.sel = [n.id]; S.busy = false; MX.busy(null); MX.changed();
    });
  };

  // ── the mix: one graph for playback and for the file ──
  function playClip(c, dest, k, from, t0) {
    var b = MX.bufOf(k); if (!b || !b.buf) return []; var d = dur(k), out = [], vol = k.volume / 100, at = function (ms) { return t0 + (ms - from) / 1000; };
    for (var i = 0; i <= k.rep; i++) {
      var a = vs(k) + i * (d + k.repInt), z = a + d; if (z <= from + 1) continue; var begin = Math.max(from, a), len = (z - begin) / 1000;
      var s = c.createBufferSource(), g = c.createGain(); s.buffer = b.buf; s.connect(g); g.connect(dest);
      if (k.fadeIn > 0 || k.fadeOut > 0) {   // volume × fade curve, sampled every 5 ms
        var n = Math.max(2, Math.min(20000, Math.ceil((z - begin) / 5) + 1)), cv = new Float32Array(n);
        for (var j = 0; j < n; j++) { var t = begin - a + (z - begin) * j / (n - 1), v = vol; if (k.fadeIn > 0 && t < k.fadeIn) v *= curve(k.fadeInCurve, t / k.fadeIn); if (k.fadeOut > 0 && t > d - k.fadeOut) v *= curve(k.fadeOutCurve, (d - t) / k.fadeOut); cv[j] = v; }
        g.gain.setValueCurveAtTime(cv, Math.max(0, at(begin)), len);
      } else g.gain.value = vol;
      s.start(Math.max(0, at(begin)), (k.so + begin - a) / 1000, len); out.push(s);
    }
    return out;
  }
  MX.audible = function () { var solo = S.tracks.some(function (t) { return t.solo; }); return S.tracks.filter(function (t) { return !t.mute && (!solo || t.solo); }); };
  function graph(c, dest, from, t0) { var out = []; MX.audible().forEach(function (t) { t.clips.forEach(function (k) { out = out.concat(playClip(c, dest, k, from, t0)); }); }); return out; }
  MX.renderMix = function () { var c = new OC(2, Math.max(1, Math.ceil(SR * MX.end() / 1000)), SR); graph(c, c.destination, 0, 0); return c.startRendering(); };

  var live = [], master = null, playAt = 0, playFrom = 0, raf = 0;
  function halt() { live.forEach(function (s) { try { s.stop(); } catch (e) {} }); live = []; if (master) { master.disconnect(); master = null; } cancelAnimationFrame(raf); }
  MX.muteProblem = function () { if (!S.tracks.some(function (t) { return !t.mute; })) return 'all'; if (S.tracks.some(function (t) { return t.solo; }) && !MX.audible().some(function (t) { return t.clips.length; })) return 'solo'; return ''; };
  MX.play = function (keepRec) {
    if (S.floating || S.busy || (S.recording && !keepRec)) return; if (!MX.count()) return MX.toast('Add audio first. There is nothing to play yet.', 'warn');
    var mp = MX.muteProblem(); if (mp) return MX.toast(mp === 'all' ? 'All tracks are muted. Unmute at least one track to play audio.' : 'All solo tracks are muted or empty. Unmute a solo track or remove solo to hear audio.', 'warn');
    var from = MX.seekPos != null ? MX.seekPos : MX.playhead(); if (from >= MX.end() && !keepRec) { from = 0; MX.setPlayhead(0); }   // at the end Play starts again from the beginning (in the app it does nothing there)
    halt(); MX.seekPos = null;
    var c = MX.ac(); c.resume(); master = c.createGain(); master.connect(c.destination); playFrom = from; playAt = c.currentTime + 0.06; live = graph(c, master, from, playAt); S.playing = true; tick(); MX.changed('play');
  };
  MX.stop = function () { if (!S.playing) return; halt(); S.playing = false; MX.changed('play'); };
  MX.playToggle = function () { if (S.playing) MX.stop(); else MX.play(); };
  function tick() {
    var pos = playFrom + Math.max(0, MX.ac().currentTime - playAt) * 1000;
    if (!S.recording) { if (pos >= MX.end()) { MX.setPlayhead(MX.end()); MX.stop(); return; } MX.setPlayhead(pos); MX.changed('scroll'); }
    raf = requestAnimationFrame(tick);
  }
  MX.playPos = function () { return S.playing ? playFrom + Math.max(0, MX.ac().currentTime - playAt) * 1000 : -1; };

  // ── adding audio ──
  MX.decode = function (ab) {
    return new Promise(function (ok, no) { var p = MX.ac().decodeAudioData(ab.slice(0), ok, no); if (p && p.catch) p.catch(function () {}); }).catch(function () {   // a container the browser cannot read: let FFmpeg try
      return MX.ff(function (f) { return tidy(f, ['mx_src', 'mx_dec.f32'], f.writeFile('mx_src', new Uint8Array(ab)).then(function () { return f.exec(['-y', '-i', 'mx_src', '-vn'].concat(RAW, ['mx_dec.f32'])); }).then(function (code) { if (code !== 0) throw new Error('decode'); return f.readFile('mx_dec.f32'); })).then(fromRaw); });
    });
  };
  MX.addFiles = function (files) {
    files = Array.prototype.slice.call(files || []); if (!files.length) return Promise.resolve(); MX.stop(); S.busy = true; MX.busy('Opening…'); var bad = 0, at = MX.playhead();
    return files.reduce(function (p, f) {
      return p.then(function () { return f.arrayBuffer().then(MX.decode).then(function (b) {
        var video = /^video\//.test(f.type) || /\.(mp4|mov|mkv|webm|avi|m4v)$/i.test(f.name), id = MX.addSource(b, f.name, f);
        MX.place(MX.newClip(id, f.name.replace(/\.[^.]+$/, ''), video ? 'videoExtract' : 'file', at), 'Add Sample');
      }, function () { bad++; var id = 's' + (nid++); srcs[id] = { buf: null, name: f.name, gains: null, ms: 5000 }; var k = MX.newClip(id, f.name.replace(/\.[^.]+$/, ''), 'file', at); k.failed = true; MX.place(k, 'Add Sample'); }); });
    }, Promise.resolve()).then(function () { S.busy = false; MX.busy(null); if (bad) MX.toast(bad > 1 ? bad + ' files could not be opened' : 'This file could not be opened', 'err'); MX.changed(); });
  };
  // "Tap to fix": a clip that could not be loaded gets another file
  MX.fixFile = function (id, f) {
    var x = MX.find(id); if (!x || !f) return Promise.resolve(false); S.busy = true; MX.busy('Opening…');
    return f.arrayBuffer().then(MX.decode).then(function (b) { var c = x.c; c.src = MX.addSource(b, f.name, f); c.name = f.name.replace(/\.[^.]+$/, ''); c.real = srcs[c.src].ms; c.so = c.eo = 0; c.pk = ''; delete c.failed; S.busy = false; MX.busy(null); hist.push('Edit Source'); MX.changed(); return true; },
      function () { S.busy = false; MX.busy(null); MX.toast('This file could not be opened', 'err'); return false; });
  };
  MX.demo = function () {
    MX.stop(); S.busy = true; MX.busy('Opening…'); var parts = [['sp_vocals', 'Vocals'], ['sp_drums', 'Drums'], ['sp_bass', 'Bass'], ['sp_other', 'Other']];
    return Promise.all(parts.map(function (p) { return fetch('/media/demo/' + p[0] + '.m4a').then(function (r) { return r.arrayBuffer(); }).then(function (ab) { var bl = new Blob([ab], { type: 'audio/mp4' }); return MX.decode(ab).then(function (b) { b._blob = bl; return b; }); }); })).then(function (bs) {
      S.tracks = []; bs.forEach(function (b, i) { var t = MX.addTrack(true); t.clips.push(MX.newClip(MX.addSource(b, parts[i][1], b._blob), parts[i][1], 'file', 0)); });
      S.sel = []; S.busy = false; MX.busy(null); MX.setPlayhead(0); hist.push('Add Sample'); MX.changed();
    }, function () { S.busy = false; MX.busy(null); MX.toast('The example could not be loaded', 'err'); });
  };

  // ── recording: starts at the playhead, the take becomes a clip named "Recording" ──
  MX.headphones = function () { return navigator.mediaDevices && navigator.mediaDevices.enumerateDevices ? navigator.mediaDevices.enumerateDevices().then(function (ds) { return ds.some(function (d) { return d.kind === 'audiooutput' && /head|airpod|buds|earphone|bluetooth/i.test(d.label); }); }, function () { return false; }) : Promise.resolve(false); };
  // The microphone is released on Stop, on Home / another project (MX.reset) and when the page goes away. A second tap while the
  // browser still asks for the microphone does nothing: only one recorder is ever started.
  var recAsk = 0, recGen = 0;
  function micOff(stream) { if (stream) stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} }); }
  MX.stopMic = function (discard) {   // discard: the take is dropped (leaving the project), otherwise it becomes a clip as usual
    recGen++; recAsk = 0; var r = S.recording; if (!r) return; r.discard = !!discard; micOff(r.stream);
    if (r.mr.state !== 'inactive') { try { r.mr.stop(); return; } catch (e) {} } r.done();
  };
  MX.record = function () {
    if (S.recording) { if (S.recording.mr.state !== 'inactive') S.recording.mr.stop(); return; }
    if (recAsk || S.playing || S.floating || S.busy) return;
    if (!navigator.mediaDevices || !window.MediaRecorder) return MX.toast('Microphone access required', 'err');
    var gen = ++recGen; recAsk = gen;
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }).then(function (stream) {
      if (recAsk === gen) recAsk = 0;
      if (gen !== recGen || S.recording || S.playing || S.floating || S.busy) { micOff(stream); return; }   // left, or something else started meanwhile
      var chunks = [], mr, at = MX.playhead(), c = MX.ac(); c.resume();
      try { mr = new MediaRecorder(stream); } catch (e) { micOff(stream); return MX.toast('Microphone access required', 'err'); }
      var rec = { mr: mr, stream: stream, at: at, t0: performance.now(), ms: 0, raf: 0, ended: false };
      mr.ondataavailable = function (e) { if (e.data.size) chunks.push(e.data); };
      rec.done = mr.onstop = function () {
        if (rec.ended) return; rec.ended = true; micOff(stream); cancelAnimationFrame(rec.raf); if (S.recording === rec) S.recording = null; else rec.discard = true;
        if (rec.discard) { MX.changed(); return; }
        if (S.playing) { halt(); S.playing = false; }
        S.busy = true; MX.busy('Saving the recording…'); MX.changed();
        var take = new Blob(chunks, { type: mr.mimeType }); take.arrayBuffer().then(MX.decode).then(function (b) { S.busy = false; MX.busy(null); MX.place(MX.newClip(MX.addSource(b, 'Recording', take), 'Recording', 'record', at), 'Add Sample'); MX.setPlayhead(at + Math.round(b.duration * 1000)); MX.changed(); },
          function () { S.busy = false; MX.busy(null); MX.toast('The recording could not be read', 'err'); MX.changed(); });
      };
      S.recording = rec; mr.start();
      var step = function () { if (S.recording !== rec) return; rec.ms = performance.now() - rec.t0; MX.setPlayhead(at + rec.ms); MX.changed('scroll'); rec.raf = requestAnimationFrame(step); }; step();
      if (S.settings.playRec && MX.count()) (S.settings.playRecHead ? MX.headphones() : Promise.resolve(true)).then(function (ok) { if (ok && S.recording === rec && !MX.muteProblem()) MX.play(true); });
      MX.changed();
    }).catch(function () { if (recAsk === gen) recAsk = 0; if (gen === recGen) MX.toast('Microphone access required', 'err'); });
  };
  window.addEventListener('pagehide', function () { MX.stopMic(true); });

  // ── metronome: its own clicks, 1000 Hz, 1500 Hz on beat 1, 30 ms each ──
  var mt = { timer: 0, next: 0, n: 0 };
  MX.metronome = function (on) {
    S.metro.on = on; clearInterval(mt.timer); if (!on) return MX.changed('top'); var c = MX.ac(); c.resume(); mt.n = 0; mt.next = c.currentTime + 0.05;
    mt.timer = setInterval(function () { while (mt.next < c.currentTime + 0.12) { var o = c.createOscillator(), g = c.createGain(); o.frequency.value = mt.n % S.metro.beats === 0 ? 1500 : 1000; g.gain.setValueAtTime(0.5, mt.next); g.gain.setValueAtTime(0, mt.next + 0.03); o.connect(g); g.connect(c.destination); o.start(mt.next); o.stop(mt.next + 0.035); mt.next += 60 / S.metro.bpm; mt.n++; } }, 25);
    MX.changed('top');
  };

  // ── beats: energy-flux onsets, tempo by autocorrelation, markers in ms of the processed clip ──
  MX.detectBeats = function (c) {
    var b = MX.bufOf(c).buf, L = b.getChannelData(0), hop = 512, n = Math.floor(L.length / hop), en = new Float32Array(n), fl = new Float32Array(n), i, k;
    for (i = 0; i < n; i++) { var s = 0; for (k = i * hop; k < i * hop + hop; k++) s += L[k] * L[k]; en[i] = Math.sqrt(s / hop); }
    for (i = 1; i < n; i++) fl[i] = Math.max(0, en[i] - en[i - 1]);
    var fps = SR / hop, best = 0, bl = 0; for (var lag = Math.round(fps * 60 / 200); lag <= Math.round(fps * 60 / 60); lag++) { var a = 0; for (i = lag; i < n; i++) a += fl[i] * fl[i - lag]; if (a > best) { best = a; bl = lag; } }
    var mean = 0; for (i = 0; i < n; i++) mean += fl[i]; mean /= n || 1; var thr = mean * (4 - 3.5 * c.beatSens), out = [], gap = Math.max(2, Math.round((bl || fps / 2) * 0.45)), last = -gap;
    for (i = 1; i < n - 1; i++) if (fl[i] > thr && fl[i] >= fl[i - 1] && fl[i] >= fl[i + 1] && i - last >= gap) { out.push(Math.round(i * hop / SR * 1000)); last = i; }
    c.beats = out; c.bpm = bl ? Math.round(600 * fps / bl) / 10 : 0; return out;
  };
  MX.gridBeats = function (c) { var out = [], step = 60000 / (c.bpm || 120); for (var t = 0; t < c.real; t += step) out.push(Math.round(t)); c.beats = out; return out; };

  // ── export ──
  MX.wav = function (b, mono) {
    var ch = mono ? 1 : 2, n = b.length, v = new DataView(new ArrayBuffer(44 + n * ch * 2)), L = b.getChannelData(0), R = b.getChannelData(b.numberOfChannels > 1 ? 1 : 0), o = 44;
    function w(p, s) { for (var i = 0; i < s.length; i++) v.setUint8(p + i, s.charCodeAt(i)); }
    w(0, 'RIFF'); v.setUint32(4, 36 + n * ch * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true); v.setUint32(24, b.sampleRate, true); v.setUint32(28, b.sampleRate * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * ch * 2, true);
    for (var i = 0; i < n; i++) { var x = mono ? (L[i] + R[i]) / 2 : L[i]; x = x > 1 ? 1 : x < -1 ? -1 : x; v.setInt16(o, x < 0 ? x * 32768 : x * 32767, true); o += 2; if (!mono) { x = R[i]; x = x > 1 ? 1 : x < -1 ? -1 : x; v.setInt16(o, x < 0 ? x * 32768 : x * 32767, true); o += 2; } }
    return new Blob([v], { type: 'audio/wav' });
  };
  MX.wavFloat = function (b) {   // 32-bit float WAV: what a saved project keeps for a sound that has no file (a merged clip)
    var n = b.length, v = new DataView(new ArrayBuffer(44 + n * 8)), L = b.getChannelData(0), R = b.getChannelData(b.numberOfChannels > 1 ? 1 : 0);
    function w(p, s) { for (var i = 0; i < s.length; i++) v.setUint8(p + i, s.charCodeAt(i)); }
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 8, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 3, true); v.setUint16(22, 2, true); v.setUint32(24, b.sampleRate, true); v.setUint32(28, b.sampleRate * 8, true); v.setUint16(32, 8, true); v.setUint16(34, 32, true); w(36, 'data'); v.setUint32(40, n * 8, true);
    for (var i = 0, o = 44; i < n; i++, o += 8) { v.setFloat32(o, L[i], true); v.setFloat32(o + 4, R[i], true); }
    return new Blob([v], { type: 'audio/wav' });
  };
  // o: { format: wav|mp3|aac|flac, mono, rate, kbps, vbr (mp3 -q:a) , lame }  — the same FFmpeg options as AudioRepository.convertAudio
  MX.exportMix = function (o, onp) {
    return MX.renderMix().then(function (b) {
      if (o.format === 'wav' && o.rate === SR) return MX.wav(b, o.mono);
      return MX.ff(function (f) {
        var ext = { mp3: 'mp3', aac: 'm4a', flac: 'flac', wav: 'wav' }[o.format], out = 'mx_out.' + ext, a = ['-y'].concat(RAW, ['-i', 'mx_mix.f32', '-ac', o.mono ? '1' : '2', '-ar', String(o.rate)]);
        if (o.format === 'mp3') a = a.concat(['-c:a', 'libmp3lame'], o.vbr != null ? ['-q:a', String(o.vbr)] : ['-b:a', o.kbps + 'k'], ['-compression_level', String(o.lame == null ? 7 : o.lame)]);
        else if (o.format === 'aac') a = a.concat(['-c:a', 'aac', '-b:a', o.kbps + 'k']); else if (o.format === 'flac') a = a.concat(['-c:a', 'flac']);
        VBV.hooks.prog = function (p) { if (onp) onp(p); };
        return tidy(f, ['mx_mix.f32', out], f.writeFile('mx_mix.f32', new Uint8Array(interleave(b).buffer)).then(function () { return f.exec(a.concat([out])); }).then(function (code) { if (code !== 0) throw new Error('export ' + code); return f.readFile(out); }))
          .then(function (d) { return new Blob([d.buffer], { type: { mp3: 'audio/mpeg', aac: 'audio/mp4', flac: 'audio/flac', wav: 'audio/wav' }[o.format] }); });
      });
    });
  };

  // a new project: two empty tracks. MX.reset() empties the editor again (Home), MX.reset(tracks) shows an opened project.
  MX.reset = function (tracks) {
    MX.stopMic(true); if (S.playing) { halt(); S.playing = false; } if (S.metro.on) MX.metronome(false);
    if (!tracks) { Object.keys(srcs).forEach(function (k) { delete srcs[k]; }); Object.keys(proc).forEach(function (k) { delete proc[k]; }); }
    S.sel = []; S.floating = null; S.multi = false; S.busy = false; MX.seekPos = null; MX.preview = null; S.scrollX = 0; S.scrollY = 0; S.ph = 0; S.zoom = 1;
    if (tracks) S.tracks = tracks; else { S.tracks = []; MX.addTrack(true); MX.addTrack(true); }
    hist.st = []; hist.i = -1; hist.push('Initialize'); MX.changed();
  };
  MX.addTrack(true); MX.addTrack(true); hist.push('Initialize');
})();
