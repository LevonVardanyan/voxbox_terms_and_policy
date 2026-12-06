// Audio item tools (the app opens the mixer's tool sheets from the video editor): Effects, Pan, Equalizer,
// Voice Effects, Beats. The filter chains are the app's own (AudioRepository.applySampleEffects); an item's effects
// are rendered once into a processed sound (cached by source + chain) that both the preview and the export play.
(function () {
  var VE = window.VE; if (!VE || !VE.pk) return;
  var st = VE.st, h = VE.h, ic = VE.ic, esc = VE.esc, K = VE.pk, SR = 44100, OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }

  // ── model (MixerTrackSample) ──
  VE.AFX0 = { echoEnabled: true, echoPreset: 'room', echoDelay: 0, echoDecay: 0, echoAdvancedMode: false, echoDelays: [0], echoDecays: [0],
    chorusEnabled: false, chorusPreset: 'warm', chorusIntensity: 0, chorusAdvancedMode: false, chorusDelay: 40, chorusDecay: 0.5, chorusSpeed: 2, chorusDepth: 5,
    delayEnabled: true, leftDelay: 0, rightDelay: 0, reverbEnabled: true, reverberance: 0, reverbImpulseFile: 'church.wav',
    tremoloEnabled: true, tremoloFreq: 0, tremoloDepth: 0, vibratoEnabled: true, vibratoFreq: 0, vibratoDepth: 0,
    bassEnabled: true, bass: 0, bassPreset: 'punchy', bassAdvancedMode: false, bassWidth: 0, bassFrequency: 0,
    flangerEnabled: true, flangerPreset: 'jet', flangerIntensity: 0, flangerDelay: 0, flangerDepth: 0, flangerRegen: 0, flangerWidth: 0, flangerSpeed: 0, flangerPhase: 0, flangerShape: 'sinusoidal', flangerInterp: 'linear',
    phaserEnabled: true, phaserPreset: 'swirl', phaserIntensity: 0, phaserDelay: 0, phaserDecay: 0, phaserSpeed: 0, phaserType: 't',
    equalizerEnabled: true, equalizerBandMap: null, voiceChangeEnabled: true, voiceChangeType: 'none', panEnabled: true, pan: 0, autoPanEnabled: false, autoPanMode: 'sine', autoPanSpeed: 1 };
  function fxOf(it) { return Object.assign(clone(VE.AFX0), clone(it.afx) || {}); }
  VE.afxOf = fxOf;
  var BASS = { sub: [60, 50], punchy: [100, 100], warm: [200, 150] }, CHORUS = { subtle: [25, 0.4, 1, 3], warm: [40, 0.5, 2, 5], wide: [55, 0.6, 1, 8], thick: [45, 0.7, 3, 10] }, ECHO = { slapback: [80, 0.4], room: [200, 0.3], canyon: [500, 0.5] };
  var FLANGER = { jet: [10, 8, 60, 71, 0.3, 25, 'triangular', 'linear'], subtle: [5, 3, 20, 50, 0.1, 0, 'sinusoidal', 'linear'], metallic: [3, 5, 80, 90, 0.5, 50, 'triangular', 'quadratic'] }, PHASER = { warm: [0.3, 0.4, 0.2, 's'], swirl: [0.5, 0.5, 0.4, 't'], jet: [0.8, 0.7, 0.8, 't'] };
  var VOICES = VE.VOICES = [['none', 'None', '', 'person'], ['chipmunk', 'Chipmunk', ',asetrate=44100*1.5,aresample=44100,atempo=0.667', 'cruelty_free'], ['deep', 'Deep', ',asetrate=44100*0.7,aresample=44100,atempo=1.43', 'record_voice_over'],
    ['robot', 'Robot', ',flanger=delay=0:depth=2:regen=0:width=71:speed=0.5:shape=triangular:phase=25,vibrato=f=10:d=1', 'smart_toy'], ['baby', 'Baby', ',asetrate=44100*1.7,aresample=44100,atempo=0.59,equalizer=f=3000:t=h:w=2000:g=3', 'child_care'],
    ['echo', 'Echo', ',aecho=0.8:0.7:100:0.5', 'graphic_eq'], ['cave', 'Cave', ',aecho=0.8:0.9:500|1000:0.4|0.3', 'landscape'], ['old_phone', 'Old Phone', ',highpass=f=400,lowpass=f=2800,volume=1.3,equalizer=f=1200:t=h:w=800:g=4', 'phone_callback'],
    ['radio_dj', 'Radio DJ', ',acompressor=threshold=-18dB:ratio=4:attack=5:release=50:makeup=6,equalizer=f=180:t=h:w=100:g=4,equalizer=f=3000:t=h:w=2000:g=2', 'radio'],
    ['stadium', 'Stadium', ',acompressor=threshold=-15dB:ratio=6:makeup=8,aecho=0.7:0.8:200|400:0.5|0.3,equalizer=f=800:t=h:w=500:g=4', 'stadium'], ['underwater', 'Underwater', ',lowpass=f=500,flanger=delay=3:depth=3:speed=0.5', 'waves'],
    ['drunk', 'Drunk', ',vibrato=f=3:d=0.3,chorus=0.6:0.9:40|60:0.3|0.2:0.2|0.3:2|3', 'local_bar'], ['darth_vader', 'Darth Vader', ',asetrate=44100*0.75,aresample=44100,atempo=1.33,flanger=delay=0:depth=2:speed=0.5', 'face'],
    ['ghost', 'Ghost', ',asetrate=44100*1.1,aresample=44100,atempo=0.91,aecho=0.6:0.5:300|600:0.4|0.25', 'nights_stay'], ['angel', 'Angel', ',asetrate=44100*1.15,aresample=44100,atempo=0.87,chorus=0.7:0.9:50|55:0.4|0.35:0.25|0.3:2|2.5,aecho=0.5:0.4:200:0.3', 'auto_awesome'],
    ['villain', 'Villain', ',asetrate=44100*0.78,aresample=44100,atempo=1.28,equalizer=f=200:t=h:w=150:g=5,acompressor=threshold=-20dB:ratio=5', 'dangerous'], ['fan', 'Fan', ',tremolo=f=25:d=0.8', 'air'],
    ['walkie_talkie', 'Walkie-talkie', ',highpass=f=500,lowpass=f=3000,volume=1.5,acompressor=threshold=-15dB:ratio=8:makeup=4', 'settings_remote'], ['helium', 'Helium', ',asetrate=44100*1.8,aresample=44100,atempo=0.556', 'bubble_chart'],
    ['monster', 'Monster', ',asetrate=44100*0.55,aresample=44100,atempo=1.82,equalizer=f=150:t=h:w=100:g=6,aecho=0.8:0.7:150:0.4', 'pest_control'], ['space', 'Space', ',highpass=f=300,lowpass=f=4000,aecho=0.6:0.5:80|160:0.4|0.3,equalizer=f=2000:t=h:w=1500:g=2', 'rocket_launch']];
  var EQ_FREQS = ['65', '131', '262', '523', '1047', '2093', '4186', '8372', '16744'], EQ_LB = ['65', '131', '262', '523', '1k', '2.1k', '4.2k', '8.4k', '16.7k'];
  var EQ_PRESETS = [['flat', 'Flat', [10, 10, 10, 10, 10, 10, 10, 10, 10]], ['pop', 'Pop', [13, 14, 11, 9, 12, 14, 13, 12, 11]], ['rock', 'Rock', [15, 14, 11, 10, 12, 13, 14, 13, 12]], ['classic', 'Classic', [10, 11, 12, 11, 10, 9, 8, 8, 7]],
    ['bass', 'Bass', [18, 17, 15, 12, 10, 10, 10, 11, 11]], ['latin', 'Latin', [14, 15, 11, 10, 11, 12, 14, 15, 14]], ['electronic', 'Electronic', [18, 16, 11, 8, 9, 12, 15, 16, 15]], ['acoustic', 'Acoustic', [12, 13, 13, 12, 11, 12, 12, 12, 11]]];
  var ROOMS = [['backhall.wav', 'BackHall', 'apartment'], ['bathroom.wav', 'Bathroom', 'bathtub'], ['cathedral_5m.wav', 'Cathedral 5m', 'church'], ['chamber.wav', 'Chamber', 'meeting_room'], ['church.wav', 'Church', 'church'], ['church_small.wav', 'Church small', 'church'],
    ['forest_20m.wav', 'Forest 20m', 'park'], ['forest_5m.wav', 'Forest 5m', 'park'], ['garage.wav', 'Garage', 'garage'], ['livingroom.wav', 'Livingroom', 'chair'], ['toilet.wav', 'Toilet', 'wc']];
  // afir level: the page's FFmpeg (5.1) normalises a stereo impulse by one channel, the app's (7.1) by both (measured per room)
  var IR_GAIN = { 'backhall.wav': 0.4999, 'bathroom.wav': 0.47137, 'cathedral_5m.wav': 0.49554, 'chamber.wav': 0.49142, 'church.wav': 0.49748, 'church_small.wav': 0.45264, 'forest_20m.wav': 0.45066, 'forest_5m.wav': 0.47359, 'garage.wav': 0.46786, 'livingroom.wav': 0.45051, 'toilet.wav': 0.45945 };
  var H = VE.afxHas = {   // applied + enabled, as MixerTrackSample.has…AppliedAndEnabled()
    echo: function (c) { return c.echoAdvancedMode ? c.echoDelays.some(function (d) { return d > 0; }) && c.echoEnabled : c.echoDelay > 0 && c.echoDecay > 0 && c.echoEnabled; },
    chorus: function (c) { return (c.chorusAdvancedMode ? c.chorusDelay > 0 && c.chorusDecay > 0 : c.chorusIntensity > 0) && c.chorusEnabled; },
    reverb: function (c) { return c.reverberance !== 0 && c.reverbEnabled; }, delay: function (c) { return (c.leftDelay !== 0 || c.rightDelay !== 0) && c.delayEnabled; },
    bass: function (c) { return (c.bassAdvancedMode ? c.bassFrequency > 0 && c.bassWidth > 0 && c.bass !== 0 : c.bass !== 0) && c.bassEnabled; },
    tremolo: function (c) { return c.tremoloDepth !== 0 && c.tremoloFreq !== 0 && c.tremoloEnabled; }, vibrato: function (c) { return c.vibratoDepth !== 0 && c.vibratoFreq !== 0 && c.vibratoEnabled; },
    flanger: function (c) { return c.flangerIntensity > 0 && c.flangerEnabled; }, phaser: function (c) { return c.phaserIntensity > 0 && c.phaserEnabled; },
    equalizer: function (c) { return !!c.equalizerBandMap && c.equalizerEnabled; }, voice: function (c) { return c.voiceChangeType !== 'none' && c.voiceChangeEnabled; },
    pan: function (c) { return c.pan !== 0 && c.panEnabled; }, autoPan: function (c) { return c.autoPanEnabled; }
  };
  var EFFECTS = ['bass', 'reverb', 'delay', 'echo', 'chorus', 'tremolo', 'flanger', 'vibrato', 'phaser'];
  function hasEffects(c) { return EFFECTS.some(function (k) { return H[k](c); }); }
  VE.afxPro = function (it) {   // the Pro features an audio item uses (getUsedPremiumFeatures)
    if (!it.afx) return []; var c = fxOf(it), o = []; if (hasEffects(c)) o.push('Audio Effects'); if (H.voice(c)) o.push('Voice Effects'); if (H.equalizer(c)) o.push('Equalizer'); if (H.pan(c) || H.autoPan(c)) o.push('Pan'); return o;
  };
  function chain(c) {   // pass 1 (voice) and pass 2 (the rest), in the app's order
    var voice = H.voice(c) ? (VOICES.filter(function (v) { return v[0] === c.voiceChangeType; })[0] || [])[2] : '', f = '', ir = '';
    var others = hasEffects(c) || H.equalizer(c) || H.pan(c) || H.autoPan(c);
    if (!voice && !others) return null;
    if (others) {
      f = 'atempo=1.0';
      if (H.bass(c)) { var b = c.bassAdvancedMode ? [c.bassFrequency, c.bassWidth] : (BASS[c.bassPreset] || BASS.punchy); f += ',bass=g=' + c.bass + ':f=' + b[0] + ':t=h:w=' + b[1]; }
      if (H.delay(c)) f += ',adelay=' + c.leftDelay + '|' + c.rightDelay;
      if (H.tremolo(c)) f += ',tremolo=f=' + c.tremoloFreq + ':d=' + c.tremoloDepth;
      if (H.vibrato(c)) f += ',vibrato=f=' + c.vibratoFreq + ':d=' + c.vibratoDepth;
      if (H.echo(c)) { var ds = [], dc = [], D = c.echoAdvancedMode ? c.echoDelays : [c.echoDelay], E = c.echoAdvancedMode ? c.echoDecays : [c.echoDecay]; D.forEach(function (d, i) { if (d > 0 && E[i] > 0) { ds.push(d); dc.push(E[i]); } }); if (ds.length) f += ',aecho=1.0:1.0:' + ds.join('|') + ':' + dc.join('|'); }
      if (H.chorus(c)) { var q = CHORUS[c.chorusPreset] || CHORUS.warm; f += c.chorusAdvancedMode ? ',chorus=1.0:1.0:' + c.chorusDelay + ':' + c.chorusDecay.toFixed(2) + ':' + c.chorusSpeed + ':' + c.chorusDepth : ',chorus=1.0:1.0:' + q[0] + ':' + (q[1] * c.chorusIntensity / 100).toFixed(2) + ':' + q[2] + ':' + q[3]; }
      if (H.reverb(c)) { ir = c.reverbImpulseFile; f += ',afir=dry=10:wet=' + c.reverberance * 10; }
      if (H.phaser(c)) f += ',aphaser=delay=' + Math.max(0.02, c.phaserDelay) + ':decay=' + c.phaserDecay + ':speed=' + c.phaserSpeed + ':type=' + c.phaserType;
      if (H.flanger(c)) f += ',flanger=delay=' + c.flangerDelay + ':depth=' + c.flangerDepth + ':regen=' + c.flangerRegen + ':width=' + c.flangerWidth + ':speed=' + c.flangerSpeed + ':shape=' + c.flangerShape + ':phase=' + c.flangerPhase + ':interp=' + c.flangerInterp;
      if (H.equalizer(c)) EQ_FREQS.forEach(function (fr) { var g = (c.equalizerBandMap[fr] == null ? 10 : c.equalizerBandMap[fr]) - 10; if (g !== 0) f += ',equalizer=f=' + fr + ':t=o:w=1:g=' + g; });
      if (H.pan(c)) f += ',stereotools=balance_out=' + (c.pan / 100).toFixed(2);
      if (H.autoPan(c)) f += ',apulsator=mode=' + c.autoPanMode + ':hz=' + (1 / (Math.max(0.1, Math.min(4, c.autoPanSpeed)) * 2)).toFixed(3) + ':amount=1.0:offset_l=0:offset_r=0.5';
    }
    var simple = !voice && f.split(',').every(function (x) { return JSF[x.split('=')[0]] || x === 'atempo=1.0'; });
    return { voice: voice ? 'atempo=1.0' + voice : '', chain: f, ir: ir, simple: simple, sig: voice + '||' + f + '||' + ir };
  }
  VE.afxChain = chain;

  // ── FFmpeg filters ported sample for sample (the mixer port's, each nulls against FFmpeg) ──
  var kv = function (a) { var o = {}; a.split(':').forEach(function (p) { var i = p.indexOf('='); o[p.slice(0, i)] = p.slice(i + 1); }); return o; };
  function biquad(ch, b0, b1, b2, a0, a1, a2) {
    var f = Math.fround; b0 = f(b0 / a0); b1 = f(b1 / a0); b2 = f(b2 / a0); a1 = f(-a1 / a0); a2 = f(-a2 / a0);
    return ch.map(function (s) { var o = new Float64Array(s.length), i1 = 0, i2 = 0, o1 = 0, o2 = 0; for (var i = 0; i < s.length; i++) { var x = f(s[i]), y = f(f(f(f(f(x * b0) + f(i1 * b1)) + f(i2 * b2)) + f(o1 * a1)) + f(o2 * a2)); i2 = i1; i1 = x; o2 = o1; o1 = y; o[i] = y; } return o; });
  }
  var JSF = {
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

  // ── buffers and the render ──
  var bufs = {}, bufOrder = [], proc = VE.aproc = {}, pending = {};
  function srcBuf(mid) {   // 44.1 kHz stereo, as the app converts every source
    if (bufs[mid]) return Promise.resolve(bufs[mid]);
    return VE.decode(VE.media[mid]).then(function (b) {
      if (b.sampleRate === SR && b.numberOfChannels === 2) return b;
      var oc = new OC(2, Math.max(1, Math.round(b.duration * SR)), SR), s = oc.createBufferSource(); s.buffer = b; s.connect(oc.destination); s.start(); return oc.startRendering();
    }).then(function (b) { bufs[mid] = b; bufOrder.push(mid); if (bufOrder.length > 3) delete bufs[bufOrder.shift()]; return b; });
  }
  VE.abuf = srcBuf;
  function mk(ch) { var o = window.VB.ac().createBuffer(2, Math.max(1, ch[0].length), SR); o.getChannelData(0).set(ch[0]); o.getChannelData(1).set(ch[1]); return o; }
  function interleave(b) { var L = b.getChannelData(0), R = b.getChannelData(1), o = new Float32Array(b.length * 2); for (var i = 0; i < b.length; i++) { o[2 * i] = L[i]; o[2 * i + 1] = R[i]; } return o; }
  function fromRaw(u8) { var f = new Float32Array(u8.buffer, u8.byteOffset, Math.floor(u8.byteLength / 8) * 2), n = f.length / 2, L = new Float32Array(n), R = new Float32Array(n); for (var i = 0; i < n; i++) { L[i] = f[2 * i]; R[i] = f[2 * i + 1]; } return mk([L, R]); }
  var RAW = ['-f', 'f32le', '-ar', '44100', '-ac', '2'], ffq = Promise.resolve(), coreUrls = null, CORE = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd/';
  function reload(f) {
    var blob = function (u, type) { return fetch(u).then(function (r) { return r.arrayBuffer(); }).then(function (ab) { return URL.createObjectURL(new Blob([ab], { type: type })); }); };
    return (coreUrls ? Promise.resolve(coreUrls) : Promise.all([blob(CORE + 'ffmpeg-core.js', 'text/javascript'), blob(CORE + 'ffmpeg-core.wasm', 'application/wasm')]).then(function (u) { coreUrls = u; return u; })).then(function (u) { return f.load({ coreURL: u[0], wasmURL: u[1] }); }).then(function () { return f; });
  }
  function ff(job) {   // one FFmpeg job at a time
    var r = ffq.then(function () { window.VBV.hooks.msg = function (t) { if (busyEl) busy(t.replace('video', 'audio')); }; return window.VBV.engine(); }).then(function (f) { return f.loaded ? f : reload(f); }).then(job); ffq = r.catch(function () {}); return r;
  }
  function runChain(b, plan, forceFF) {
    if (plan.simple && !forceFF) {
      var ch = [new Float64Array(b.getChannelData(0)), new Float64Array(b.getChannelData(1))];
      plan.chain.split(',').forEach(function (x) { var i = x.indexOf('='), n = i < 0 ? x : x.slice(0, i); if (JSF[n]) ch = JSF[n](ch, i < 0 ? '' : x.slice(i + 1)); });
      return Promise.resolve(mk(ch));
    }
    return ff(function (f) {
      // vibrato reads its delay line before filling it (noise in WebAssembly): 50 ms of silence goes first and is cut off again; afir gets the per-room level
      var safe = function (c) { return c.replace(/vibrato=[^,]+/g, function (m) { return 'adelay=50|50,' + m + ',atrim=start=0.05,asetpts=PTS-STARTPTS'; }).replace(/afir=[^,]+/g, function (m) { return m + ',volume=' + (IR_GAIN[plan.ir] || 0.5); }); };
      var step = function (inN, c, outN, ir) { c = safe(c); return f.exec(['-y'].concat(RAW, ['-i', inN], ir ? ['-i', 've_ir.wav'] : [], ['-filter_complex', c], RAW, [outN])).then(function (code) { if (code !== 0) throw new Error('ffmpeg ' + code + ' ' + c); }); };
      var cur = 've_in.f32', p = f.writeFile(cur, new Uint8Array(interleave(b).buffer));
      if (plan.voice) p = p.then(function () { return step(cur, plan.voice, 've_v.f32'); }).then(function () { cur = 've_v.f32'; });
      if (plan.chain) p = p.then(function () { return plan.ir ? fetch('/mx/ir/' + plan.ir).then(function (r) { if (!r.ok) throw new Error('ir'); return r.arrayBuffer(); }).then(function (ab) { return f.writeFile('ve_ir.wav', new Uint8Array(ab)); }) : null; })
        .then(function () { return step(cur, plan.chain, 've_o.f32', plan.ir); }).then(function () { cur = 've_o.f32'; });
      return p.then(function () { return f.readFile(cur); }).then(function (d) { ['ve_in.f32', 've_v.f32', 've_o.f32'].forEach(function (n) { f.deleteFile(n).catch(function () {}); }); return fromRaw(d); });
    });
  }
  VE.afxNull = function (c, mid) { var plan = { chain: c, voice: '', ir: '', simple: true }; return srcBuf(mid).then(function (b) { return Promise.all([runChain(b, plan), runChain(b, plan, true)]); }).then(function (r) { var a = r[0].getChannelData(0), b = r[1].getChannelData(0), n = Math.min(a.length, b.length), d = 0, e = 0; for (var i = 0; i < n; i++) { d += (a[i] - b[i]) * (a[i] - b[i]); e += b[i] * b[i]; } return +(10 * Math.log10(d / e + 1e-20)).toFixed(1); }); };
  // the processed sound of (source, settings): '' when nothing is on; rendered once and kept as a media (16-bit WAV, as the app keeps it)
  function render(mid, c) {
    var plan = chain(c), key = plan ? mid + '#' + plan.sig : ''; if (!key || proc[key]) return Promise.resolve(key); if (pending[key]) return pending[key];
    return (pending[key] = srcBuf(mid).then(function (b) { return runChain(b, plan); }).then(function (b) { return window.VB.wav(b); }).then(function (blob) { return VE.addBlobMedia(blob, 'fx.wav', 'audio'); })
      .then(function (m) { m.isProc = true; proc[key] = m.id; delete pending[key]; return key; }, function (e) { delete pending[key]; throw e; }));
  }
  VE.afxRender = render;
  VE.amedia = function (it) { return (it.apk && VE.media[proc[it.apk]]) || VE.media[it.mid]; };   // what the item plays
  function setProc(it, c, key) {   // the edited file replaces the playing one: the trims keep their distance from both ends (setOriginalSampleRealDuration)
    var od = VE.amedia(it).dur; if (c) it.afx = c; if (key) it.apk = key; else delete it.apk; var nd = VE.amedia(it).dur;
    if (Math.abs(nd - od) > 0.5) { it.b = VE.clamp(it.b + (nd - od), Math.min(nd, it.a + 50), nd); if (it.a > it.b - 50) it.a = Math.max(0, it.b - 50); }
    var half = VE.idur(it) / 2; it.fadeIn = Math.min(it.fadeIn, half); it.fadeOut = Math.min(it.fadeOut, half); delete it.beats;   // applying an effect clears the detected beats
  }
  VE.afxSet = setProc;

  // ── busy state ──
  var busyEl = null;
  function busy(t) {
    if (!t) { if (busyEl) { busyEl.remove(); busyEl = null; } st.busy = false; return; }
    if (!busyEl) { busyEl = h('<div class="ve-busy"><div><i class="ve-spin"></i><b></b></div></div>'); VE.$('.ve-ed').appendChild(busyEl); } busyEl.querySelector('b').textContent = t; st.busy = true;
  }
  VE.busy = busy;
  function applyNow(it, mut, text) {
    var c = fxOf(it); mut(c); VE.pause(); busy(text);
    return render(it.mid, c).then(function (key) { setProc(it, c, key); busy(null); K.upd(true); VE.flush(); VE.emit('hist'); return true; },
      function (e) { busy(null); VE.toast(window.VBV && window.VBV.loaded() ? 'Error applying effect' : 'The audio engine could not be loaded. Check your connection and try again.'); if (window.console) console.warn(e); return false; });
  }
  VE.afxApply = function (id, mut) { var f = VE.find('audio', id); return f ? applyNow(f.it, mut, 'Applying effects...') : Promise.resolve(false); };   // (tests)

  // ── sheet pieces ──
  function selAudio() { var s = VE.sel(); return s && s.type === 'audio' ? s.it : null; }
  function playBtn() { var p = h('<button class="ve-aplay" aria-label="Play">' + ic(st.playing ? 'pause' : 'play_arrow') + '</button>'); p.addEventListener('click', function () { VE.toggle(); }); return p; }
  VE.on('playing', function () { VE.$$('.ve-aplay .ms').forEach(function (i) { i.textContent = st.playing ? 'pause' : 'play_arrow'; }); });
  function foot(o) {   // Reset · play · Apply
    var f = h('<div class="ve-afoot"></div>'), a = null;
    if (o.reset) { var r = h('<button class="ve-btn">Reset</button>'); r.addEventListener('click', o.reset); f.appendChild(r); }
    f.appendChild(playBtn());
    if (o.apply) { a = h('<button class="ve-btn grad">Apply</button>'); a.addEventListener('click', function () { if (!a.classList.contains('off')) o.apply(); }); f.appendChild(a); }
    f.mark = function () { if (a) a.classList.toggle('off', !o.can()); }; f.mark(); return f;
  }
  function chips(items, val, on) { return K.seg(items, val, on, 'vsm'); }
  function cap(s) { return s[0].toUpperCase() + s.slice(1); }
  var pct = function (v) { return Math.round(v) + '%'; }, msf = function (v) { return v + ' ms'; }, hz = function (v) { return v + ' Hz'; }, dbf = function (v) { return (v > 0 ? '+' : '') + v + ' dB'; };

  // ── Effects (effects_panel_sheet.dart, effect_detail_sheet_base.dart) ──
  var FXI = { bass: ['Bass', 'speaker'], reverb: ['Reverb', 'waves'], delay: ['Delay', 'timer'], echo: ['Echo', 'graphic_eq'], chorus: ['Chorus', 'blur_on'], tremolo: ['Tremolo', 'vibration'], flanger: ['Flanger', 'track_changes'], vibrato: ['Vibrato', 'equalizer'], phaser: ['Phaser', 'surround_sound'] };
  var FXF = { bass: ['bass', 'bassPreset', 'bassAdvancedMode', 'bassWidth', 'bassFrequency'], reverb: ['reverberance', 'reverbImpulseFile'], delay: ['leftDelay', 'rightDelay'], echo: ['echoPreset', 'echoDelay', 'echoDecay', 'echoAdvancedMode', 'echoDelays', 'echoDecays'],
    chorus: ['chorusPreset', 'chorusIntensity', 'chorusAdvancedMode', 'chorusDelay', 'chorusDecay', 'chorusSpeed', 'chorusDepth'], tremolo: ['tremoloFreq', 'tremoloDepth'], vibrato: ['vibratoFreq', 'vibratoDepth'], flanger: ['flangerPreset', 'flangerIntensity'], phaser: ['phaserPreset', 'phaserIntensity'] };
  var GRID_HINT = 'Adds studio effects like reverb and echo. Tap one to set it. You can use several at once.';
  K.panels.effects = function () {
    var it = selAudio(); if (!it) return;
    function grid(b) {
      b.innerHTML = ''; var c = fxOf(it), g = h('<div class="ve-fxgrid"></div>');
      EFFECTS.forEach(function (k) { var on = H[k](c), t = h('<button class="ve-fxtile' + (on ? ' on' : '') + '" data-fx="' + k + '">' + ic(FXI[k][1]) + '<em>' + FXI[k][0] + '</em>' + (on ? '<i class="ms ck">check_circle</i>' : '') + '</button>'); t.addEventListener('click', function () { detail(k); }); g.appendChild(t); });
      b.appendChild(g); b.appendChild(foot({}));
    }
    function toGrid() { K.page({ title: 'Effects', hint: GRID_HINT, back: null, done: null, body: grid, sw: null }); }
    function detail(key) {
      var en = key + 'Enabled', d, ft, pick = function (o) { var r = {}; FXF[key].forEach(function (f) { r[f] = clone(o[f]); }); return r; };
      function fresh() { d = pick(fxOf(it)); }   // the sheet opens with the item's own values (intensity 0 until the user sets it, as the app)
      function derive(k) {   // the preset × intensity values the filter is built from
        if (key === 'flanger') { var p = FLANGER[k.flangerPreset] || FLANGER.jet, q = k.flangerIntensity / 100; k.flangerDelay = p[0]; k.flangerDepth = Math.max(q > 0 ? 1 : 0, Math.min(p[1], Math.round(p[1] * q))); k.flangerRegen = Math.round(p[2] * q); k.flangerWidth = p[3]; k.flangerSpeed = p[4]; k.flangerPhase = p[5]; k.flangerShape = p[6]; k.flangerInterp = p[7]; }
        if (key === 'phaser') { var hh = PHASER[k.phaserPreset] || PHASER.swirl, w = k.phaserIntensity / 100; k.phaserDelay = +(hh[0] * w).toFixed(4); k.phaserDecay = +(hh[1] * w).toFixed(4); k.phaserSpeed = hh[2]; k.phaserType = hh[3]; }
      }
      function applied() { var t = fxOf(it); t[en] = true; return H[key](t); }
      function can() { return JSON.stringify(d) !== JSON.stringify(pick(fxOf(it))) || (applied() && !fxOf(it)[en]); }
      function run(mut) { return applyNow(it, mut, 'Applying ' + FXI[key][0] + '...').then(function () { fresh(); K.panels.reopen(); }); }
      function body(b) {
        b.innerHTML = ''; var A = function (e) { b.appendChild(e); }, mark = function () { if (ft) ft.mark(); };
        function S(label, f, min, max, step, fmt, sc) { sc = sc || 1; A(K.slider({ label: label, min: min, max: max, step: step, val: Math.round(d[f] * sc * 1000) / 1000, fmt: fmt, on: function (v) { d[f] = v / sc; mark(); } })); }
        function preset(table, f, custom) { var cur = custom && custom() ? 'custom' : d[f]; A(chips(Object.keys(table).map(function (k) { return [k, cap(k)]; }).concat(cur === 'custom' ? [['custom', 'Custom']] : []), cur, function (v) { if (v === 'custom') return; d[f] = v; if (key === 'bass') { d.bassFrequency = BASS[v][0]; d.bassWidth = BASS[v][1]; } if (key === 'echo') { d.echoDelay = ECHO[v][0]; d.echoDecay = ECHO[v][1]; } body(b); })); }
        function advChip(label, on, fn, icon) { var c = h('<button class="ve-all' + (on ? ' on' : '') + '">' + ic(icon || 'tune') + esc(label) + '</button>'); c.addEventListener('click', function () { fn(); body(b); }); A(K.row(c)); }
        if (applied()) A(K.sw(FXI[key][0], fxOf(it)[en], function (v) { run(function (k) { k[en] = v; }); }));
        if (key === 'bass') {
          preset(BASS, 'bassPreset', function () { return d.bassAdvancedMode && !Object.keys(BASS).some(function (k) { return BASS[k][0] === d.bassFrequency && BASS[k][1] === d.bassWidth; }); });
          S('Bass Boost', 'bass', -20, 20, 1, dbf);
          advChip('Advanced', d.bassAdvancedMode, function () { d.bassAdvancedMode = !d.bassAdvancedMode; if (d.bassAdvancedMode && !d.bassFrequency) { d.bassFrequency = BASS[d.bassPreset][0]; d.bassWidth = BASS[d.bassPreset][1]; } });
          if (d.bassAdvancedMode) { S('Frequency', 'bassFrequency', 20, 1000, 10, hz); S('Width', 'bassWidth', 10, 300, 10, hz); }
        } else if (key === 'reverb') {
          A(K.label('Room Type')); var rooms = h('<div class="ve-fxgrid rooms"></div>');
          ROOMS.forEach(function (r) { var on = d.reverbImpulseFile === r[0], t = h('<button class="ve-fxtile' + (on ? ' on' : '') + '">' + ic(r[2]) + '<em>' + r[1] + '</em>' + (on ? '<i class="ms ck">check_circle</i>' : '') + '</button>'); t.addEventListener('click', function () { d.reverbImpulseFile = r[0]; body(b); }); rooms.appendChild(t); });
          A(rooms); S('Reverberance', 'reverberance', 0, 100, 1, pct, 100);
        } else if (key === 'delay') {
          A(h('<p class="ve-info">Stereo delay shifts audio between left and right channels</p>')); S('Left Channel', 'leftDelay', 0, 1000, 10, msf); S('Right Channel', 'rightDelay', 0, 1000, 10, msf);
        } else if (key === 'echo') {
          advChip(d.echoAdvancedMode ? 'Switch to Simple' : 'Switch to Advanced', false, function () { d.echoAdvancedMode = !d.echoAdvancedMode; if (d.echoAdvancedMode && !(d.echoDelays[0] > 0)) { d.echoDelays = [d.echoDelay || 200]; d.echoDecays = [d.echoDecay || 0.5]; } }, d.echoAdvancedMode ? 'tune' : 'auto_awesome');
          if (!d.echoAdvancedMode) {
            preset(ECHO, 'echoPreset', function () { return (d.echoDelay > 0 || d.echoDecay > 0) && !Object.keys(ECHO).some(function (k) { return ECHO[k][0] === d.echoDelay && Math.abs(ECHO[k][1] - d.echoDecay) < 1e-6; }); });
            S('Delay', 'echoDelay', 0, 1000, 10, msf); S('Decay', 'echoDecay', 0, 100, 1, pct, 100);
          } else {
            d.echoDelays.forEach(function (x, i) {
              var hd = h('<div class="ve-row"><b class="ve-lbl">Echo ' + (i + 1) + '</b></div>');
              if (d.echoDelays.length > 1) { var x2 = h('<button class="ve-rb" aria-label="Remove">' + ic('close') + '</button>'); x2.addEventListener('click', function () { d.echoDelays.splice(i, 1); d.echoDecays.splice(i, 1); body(b); }); hd.appendChild(x2); }
              A(hd); A(K.slider({ label: 'Delay', min: 0, max: 1000, step: 10, val: d.echoDelays[i] || 0, fmt: msf, on: function (v) { d.echoDelays[i] = v; mark(); } })); A(K.slider({ label: 'Decay', min: 0, max: 100, step: 1, val: Math.round((d.echoDecays[i] || 0) * 100), fmt: pct, on: function (v) { d.echoDecays[i] = v / 100; mark(); } }));
            });
            if (d.echoDelays.length < 5) advChip('Add Echo', false, function () { d.echoDelays.push(200); d.echoDecays.push(0.5); }, 'add');
          }
        } else if (key === 'chorus') {
          preset(CHORUS, 'chorusPreset'); S('Intensity', 'chorusIntensity', 0, 100, 1, pct);
          advChip('Advanced', d.chorusAdvancedMode, function () { d.chorusAdvancedMode = !d.chorusAdvancedMode; });
          if (d.chorusAdvancedMode) { S('Delay', 'chorusDelay', 0, 60, 1, msf); S('Decay', 'chorusDecay', 0, 100, 1, pct, 100); S('Speed', 'chorusSpeed', 0, 10, 1, String); S('Depth', 'chorusDepth', 0, 16, 1, String); }
        } else if (key === 'tremolo' || key === 'vibrato') { S('Frequency', key + 'Freq', 0, 20, 1, hz); S('Depth', key + 'Depth', 0, 100, 1, pct, 100); }
        else { preset(key === 'flanger' ? FLANGER : PHASER, key + 'Preset'); S('Intensity', key + 'Intensity', 0, 100, 1, pct); }
        ft = foot({ can: can, reset: function () { run(function (k) { Object.assign(k, clone(pick(VE.AFX0))); derive(k); }); }, apply: function () { run(function (k) { Object.assign(k, clone(d)); derive(k); k[en] = true; }); } }); A(ft);
      }
      fresh(); K.page({ title: FXI[key][0], hint: '', back: toGrid, done: toGrid, body: body, sw: function () { var c = fxOf(it), on = Object.assign({}, c); on[en] = true; return H[key](on) ? { on: !!c[en], set: function (v) { run(function (k) { k[en] = v; }); } } : null; } });
    }
    K.open({ title: 'Effects', name: 'Effects', hint: GRID_HINT, body: grid });
  };

  // ── Pan (pan_tool_sheet.dart) ──
  K.panels.pan = function () {
    var it = selAudio(); if (!it) return; var d, ft;
    function cur() { var c = fxOf(it); return { pan: c.pan, auto: c.autoPanEnabled, mode: c.autoPanMode, speed: c.autoPanSpeed }; }
    function send(v) { return applyNow(it, function (k) { k.pan = v.pan; k.autoPanEnabled = v.auto; k.autoPanMode = v.mode; k.autoPanSpeed = v.speed; k.panEnabled = true; }, 'Applying pan...').then(function () { d = cur(); K.panels.reopen(); }); }
    d = cur();
    K.open({ title: 'Pan', name: 'Pan', sw: function () { var c = fxOf(it); return c.pan !== 0 ? { on: !!c.panEnabled, set: function (v) { applyNow(it, function (k) { k.panEnabled = v; }, 'Applying pan...').then(function () { d = cur(); K.panels.reopen(); }); } } : null; }, hint: 'Moves the sound to the left or the right ear.', body: function (b) {
      b.innerHTML = ''; var mark = function () { ft.mark(); };
      b.appendChild(K.slider({ label: 'Pan', min: -100, max: 100, step: 1, val: d.pan, center: true, snap: 0, fmt: function (v) { v = Math.round(v); return v === 0 ? 'Center' : v < 0 ? -v + '% L' : v + '% R'; }, on: function (v) { d.pan = v; mark(); } }));
      b.appendChild(h('<p class="ve-info two ve-lr"><span>L</span><span>R</span></p>'));
      b.appendChild(K.sw('Auto Pan', d.auto, function (v) { d.auto = v; K.panels.reopen(); }));
      b.appendChild(h('<p class="ve-info">Automatically moves the sound between left and right channels, creating a dynamic stereo movement effect.</p>'));
      if (d.auto) { b.appendChild(chips([['sine', 'Sine'], ['triangle', 'Triangle'], ['square', 'Square']], d.mode, function (v) { d.mode = v; mark(); })); b.appendChild(K.slider({ label: 'Speed', min: 0.1, max: 4, step: 0.1, val: d.speed, fmt: function (v) { return (+v).toFixed(1) + ' s'; }, on: function (v) { d.speed = Math.round(v * 10) / 10; mark(); } })); }
      ft = foot({ can: function () { return JSON.stringify(d) !== JSON.stringify(cur()); }, reset: function () { send({ pan: 0, auto: false, mode: 'sine', speed: 1 }); }, apply: function () { send(d); } }); b.appendChild(ft);
    } });
  };

  // ── Equalizer (equalizer_tool_sheet.dart): 9 vertical bands, 8 presets ──
  K.panels.equalizer = function () {
    var it = selAudio(); if (!it) return; var ft;
    function arr(m) { return EQ_FREQS.map(function (f) { return m && m[f] != null ? m[f] : 10; }); }
    var d = arr(fxOf(it).equalizerBandMap);
    function run(mut) { return applyNow(it, mut, 'Applying equalizer...').then(function () { d = arr(fxOf(it).equalizerBandMap); K.panels.reopen(); }); }
    K.open({ title: 'Equalizer', name: 'Equalizer', sw: function () { var c = fxOf(it); return c.equalizerBandMap ? { on: !!c.equalizerEnabled, set: function (v) { run(function (k) { k.equalizerEnabled = v; }); } } : null; }, hint: 'Makes the lows, mids and highs louder or quieter.', body: function (b) {
      b.innerHTML = ''; var c = fxOf(it);
      if (c.equalizerBandMap) b.appendChild(K.sw('Equalizer', c.equalizerEnabled, function (v) { run(function (k) { k.equalizerEnabled = v; }); }));
      var pre = EQ_PRESETS.filter(function (p) { return p[2].join() === d.join(); })[0];
      b.appendChild(K.seg(EQ_PRESETS.map(function (p) { return [p[0], p[1]]; }).concat(pre ? [] : [['custom', 'Custom']]), pre ? pre[0] : 'custom', function (v) { var p = EQ_PRESETS.filter(function (x) { return x[0] === v; })[0]; if (p) { d = p[2].slice(); K.panels.reopen(); } }, 'vsm scroll'));
      var eq = h('<div class="ve-eq"></div>');
      EQ_FREQS.forEach(function (f, i) {
        var col = h('<label><b></b><i><input type="range" min="0" max="20" step="1" aria-label="' + EQ_LB[i] + ' Hz"></i><span>' + EQ_LB[i] + '</span></label>'), inp = col.querySelector('input'), out = col.querySelector('b');
        function paint() { var g = d[i] - 10; out.textContent = (g > 0 ? '+' : '') + g; col.style.setProperty('--p', d[i] / 20 * 100 + '%'); } inp.value = d[i]; paint();
        inp.addEventListener('input', function () { d[i] = +inp.value; paint(); ft.mark(); }); inp.addEventListener('change', function () { K.panels.reopen(); }); eq.appendChild(col);
      });
      b.appendChild(eq);
      ft = foot({ can: function () { return d.join() !== arr(c.equalizerBandMap).join() || (!!c.equalizerBandMap && !c.equalizerEnabled); }, reset: function () { run(function (k) { k.equalizerBandMap = null; }); },
        apply: function () { run(function (k) { var m = {}; EQ_FREQS.forEach(function (f, i) { m[f] = d[i]; }); k.equalizerBandMap = d.every(function (v) { return v === 10; }) ? null : m; k.equalizerEnabled = true; }); } }); b.appendChild(ft);
    } });
  };

  // ── Voice Effects: 21 voices ──
  K.panels.voice = function () {
    var it = selAudio(); if (!it) return; var d = fxOf(it).voiceChangeType, ft;
    function run(mut, name) { return applyNow(it, mut, 'Applying ' + name + ' voice...').then(function () { d = fxOf(it).voiceChangeType; K.panels.reopen(); }); }
    K.open({ title: 'Voice Effects', name: 'Voice Effects', sw: function () { var c = fxOf(it); return c.voiceChangeType !== 'none' ? { on: !!c.voiceChangeEnabled, set: function (v) { run(function (k) { k.voiceChangeEnabled = v; }, 'the'); } } : null; }, hint: 'Changes how a voice sounds. Pick a voice, then listen.', body: function (b) {
      b.innerHTML = ''; var c = fxOf(it), g = h('<div class="ve-grid4 voices"></div>');
      if (c.voiceChangeType !== 'none') b.appendChild(K.sw('Voice effects', c.voiceChangeEnabled, function (v) { run(function (k) { k.voiceChangeEnabled = v; }, nameOf(c.voiceChangeType)); }));
      function nameOf(v) { return (VOICES.filter(function (x) { return x[0] === v; })[0] || [])[1] || ''; }
      VOICES.forEach(function (v) { var t = K.tile(v[1], ic(v[3]), d === v[0]); t.setAttribute('data-voice', v[0]); t.addEventListener('click', function () { d = v[0]; Array.prototype.forEach.call(g.children, function (x) { x.classList.toggle('on', x === t); }); ft.mark(); }); g.appendChild(t); });
      b.appendChild(g);
      ft = foot({ can: function () { return d !== c.voiceChangeType || (c.voiceChangeType !== 'none' && !c.voiceChangeEnabled); }, reset: function () { run(function (k) { k.voiceChangeType = 'none'; k.voiceChangeEnabled = true; }, 'None'); }, apply: function () { run(function (k) { k.voiceChangeType = d; k.voiceChangeEnabled = true; }, nameOf(d)); } }); b.appendChild(ft);
    } });
  };

  // ── Beats (auto_beats_tool_sheet.dart): markers in ms of the item's playing file ──
  function detect(b, sens) {   // energy-flux onsets, tempo by autocorrelation
    var L = b.getChannelData(0), hop = 512, n = Math.floor(L.length / hop), en = new Float32Array(n), fl = new Float32Array(n), i, k;
    for (i = 0; i < n; i++) { var s = 0; for (k = i * hop; k < i * hop + hop; k++) s += L[k] * L[k]; en[i] = Math.sqrt(s / hop); }
    for (i = 1; i < n; i++) fl[i] = Math.max(0, en[i] - en[i - 1]);
    var fps = SR / hop, best = 0, bl = 0; for (var lag = Math.round(fps * 60 / 200); lag <= Math.round(fps * 60 / 60); lag++) { var a = 0; for (i = lag; i < n; i++) a += fl[i] * fl[i - lag]; if (a > best) { best = a; bl = lag; } }
    var mean = 0; for (i = 0; i < n; i++) mean += fl[i]; mean /= n || 1; var thr = mean * (4 - 3.5 * sens), out = [], gap = Math.max(2, Math.round((bl || fps / 2) * 0.45)), last = -gap;
    for (i = 1; i < n - 1; i++) if (fl[i] > thr && fl[i] >= fl[i - 1] && fl[i] >= fl[i + 1] && i - last >= gap) { out.push(Math.round(i * hop / SR * 1000)); last = i; }
    return { beats: out, bpm: bl ? Math.round(600 * fps / bl) / 10 : 0 };
  }
  VE.detectBeats = function (it) { return srcBuf(VE.amedia(it).id).then(function (b) { var r = detect(b, it.beatSens == null ? 0.5 : it.beatSens); it.beats = r.beats; it.bpm = r.bpm; return r; }); };
  var BCOL = ['#4DD0E1', '#80DEEA', '#80CBC4', '#A5D6A7', '#C5E1A5', '#E6EE9C', '#FFF59D', '#FFE082', '#FFCC80', '#FFAB91', '#EF9A9A', '#F48FB1'], SENS = [[0.2, 'Low'], [0.5, 'Medium'], [0.8, 'High']];
  K.panels.beats = function () {
    var it = selAudio(); if (!it) return;
    function local() { var l = st.pos - it.start; return l < 0 || l >= VE.idur(it) ? -1 : it.a + l * (it.speed || 1); }
    function near() { var t = local(); if (t < 0 || !it.beats) return -1; for (var i = 0; i < it.beats.length; i++) if (Math.abs(it.beats[i] - t) < 80) return i; return -1; }
    function grid() { var out = [], step = 60000 / (it.bpm || 120), end = VE.amedia(it).dur; for (var t = 0; t < end; t += step) out.push(Math.round(t)); it.beats = out; }
    function ch() { K.upd(true); K.panels.reopen(); }
    var onSeek = function () { var a = VE.$('.ve-panel [data-beat="add"]'); if (a) a.lastChild.textContent = near() >= 0 ? 'Delete Beat' : 'Add Beat'; };
    VE.on('seek', function () { if (st.panelOpen && live) onSeek(); }); var live = true;
    K.open({ title: 'Beats', name: 'Beats', hint: 'Marks the beats of the sound, so you can cut to the music.', onClose: function () { live = false; }, body: function (b) {
      b.innerHTML = ''; var n = it.beats ? it.beats.length : 0, sub = it.beatSub || 1;
      if (n) { var card = h('<div class="ve-row ve-bcard">' + ic('music_note') + '<span><b>' + (it.bpm ? (+it.bpm).toFixed(1) : '—') + ' BPM</b><em>' + Math.ceil(n / sub) + '/' + n + ' beats shown</em></span><button class="ve-all" data-beat="clear">Clear beats</button></div>'); card.querySelector('button').addEventListener('click', function () { delete it.beats; it.autoBeats = false; ch(); }); b.appendChild(card); }
      b.appendChild(K.sw('Auto-generate', !!it.autoBeats, function (v) { it.autoBeats = v; if (v) { it.bpm = Math.round(it.bpm || 120); grid(); } ch(); }));
      if (it.autoBeats) {
        var stp = h('<div class="ve-volrow ve-bpm"><button class="ve-step" aria-label="Slower">' + ic('remove') + '</button><span><b>' + Math.round(it.bpm || 120) + ' BPM</b><em>Hold for quick change</em></span><button class="ve-step" aria-label="Faster">' + ic('add') + '</button></div>');
        Array.prototype.forEach.call(stp.querySelectorAll('button'), function (bt, i) { var t = 0, held = false, dir = i ? 1 : -1, set = function () { it.bpm = VE.clamp(Math.round(it.bpm || 120) + dir, 40, 240); grid(); stp.querySelector('b').textContent = it.bpm + ' BPM'; K.upd(true); };
          bt.addEventListener('pointerdown', function () { held = false; t = setInterval(function () { held = true; set(); }, 90); }); ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (nm) { bt.addEventListener(nm, function () { if (!t) return; clearInterval(t); t = 0; if (!held && nm === 'pointerup') set(); }); }); });
        b.appendChild(stp);
      } else { b.appendChild(K.label('Sensitivity')); b.appendChild(chips(SENS.map(function (s) { return [s[0], s[1]]; }), it.beatSens == null ? 0.5 : it.beatSens, function (v) { it.beatSens = v; })); }
      b.appendChild(K.label('Show every')); b.appendChild(chips([[1, '1'], [2, '2nd'], [4, '4th'], [8, '8th']], sub, function (v) { it.beatSub = v; ch(); }));
      b.appendChild(K.label('Marker color')); var cols = h('<div class="ve-colors beat"></div>');
      BCOL.forEach(function (k) { var c = h('<button style="background:' + k + '" aria-label="' + k + '"' + ((it.beatColor || BCOL[0]) === k ? ' class="on"' : '') + '></button>'); c.addEventListener('click', function () { it.beatColor = k; ch(); }); cols.appendChild(c); }); b.appendChild(cols);
      var f = h('<div class="ve-afoot"></div>'), add = h('<button class="ve-btn" data-beat="add">' + ic('add_circle') + '<span>' + (near() >= 0 ? 'Delete Beat' : 'Add Beat') + '</span></button>');
      add.addEventListener('click', function () { var i = near(); if (i >= 0) it.beats.splice(i, 1); else { var t = local(); if (t < 0) return VE.toast('Place the playhead inside the sample'); it.beats = (it.beats || []).concat([Math.round(t)]).sort(function (x, y) { return x - y; }); } ch(); });
      f.appendChild(add); f.appendChild(playBtn());
      if (!it.autoBeats) { var det = h('<button class="ve-btn grad" data-beat="detect">' + (n ? 'Re-detect Beats' : 'Detect Beats') + '</button>'); det.addEventListener('click', function () { VE.pause(); busy('Detecting beats...'); VE.detectBeats(it).then(function (r) { busy(null); if (!r.beats.length) VE.toast('No beats found'); ch(); }, function () { busy(null); VE.toast('Beat detection failed'); }); }); f.appendChild(det); }
      b.appendChild(f);
    } });
  };

  // ── Remove Silence (silence_removal_sheet.dart, silence_regions.dart, bloc _onRippleRemoveSilence): the clip's silent parts are found
  //    in its decoded sound (ffmpeg silencedetect, noise -30 dB, as the app's server runs it) and ripple-cut out of the whole project ──
  function silentRuns(buf, a, b, minMs) {   // [[start, end]] in ms of the source, inside [a, b]
    var L = buf.getChannelData(0), R = buf.numberOfChannels > 1 ? buf.getChannelData(1) : L, sr = buf.sampleRate, thr = Math.pow(10, -30 / 20), i0 = Math.max(0, Math.round(a * sr / 1000)), i1 = Math.min(L.length, Math.round(b * sr / 1000)), need = minMs * sr / 1000, out = [], run = -1;
    for (var i = i0; i < i1; i++) { var q = L[i] < thr && L[i] > -thr && R[i] < thr && R[i] > -thr; if (q) { if (run < 0) run = i; } else if (run >= 0) { if (i - run >= need) out.push([run / sr * 1000, i / sr * 1000]); run = -1; } }
    if (run >= 0 && i1 - run >= need) out.push([run / sr * 1000, i1 / sr * 1000]); return out;
  }
  function normalize(raw, minLen, pad) {   // SilenceRegions.normalize
    var t = []; raw.forEach(function (r) { if (r[1] - r[0] < minLen) return; var s2 = r[0] + pad, e = r[1] - pad; if (e - s2 > 0) t.push([Math.round(s2), Math.round(e)]); }); t.sort(function (x, y) { return x[0] - y[0]; });
    var m = []; t.forEach(function (c) { var l = m[m.length - 1]; if (l && c[0] <= l[1]) l[1] = Math.max(l[1], c[1]); else m.push(c); }); return m;
  }
  function fmtSil(ms) { var sec = ms / 1000; if (sec >= 60) { var mm = Math.floor(sec / 60), ss = Math.round(sec % 60); return ('0' + mm).slice(-2) + ':' + ('0' + ss).slice(-2); } return sec.toFixed(1) + 's'; }
  VE.rippleRemove = function (regions, name) {   // regions: [[start, end]] in timeline ms, sorted, not overlapping; one undo step
    var P = VE.P, tol = 4;
    function removedBefore(t) { var r = 0; for (var i = 0; i < regions.length; i++) { var g = regions[i]; if (g[1] <= t) r += g[1] - g[0]; else { if (g[0] < t) r += t - g[0]; break; } } return r; }
    function remap(t) { return t - removedBefore(t); }
    var only = P.clips.length === 1 && regions.some(function (g) { return g[0] <= tol && g[1] >= VE.dur(P.clips[0]) - tol; }); if (only) { VE.toast('Cannot remove the entire video'); return false; }
    var selId = st.sel && st.sel.type === 'clip' ? st.sel.id : null, pos = st.pos;
    VE.act(name || 'Remove silence', function () {
      var before = {}; P.clips.forEach(function (c) { before[c.id] = VE.dur(c); });
      function splitAt(t) {   // as Split: the left part keeps the In animation, the right part the transition and the Out animation
        var ss = VE.starts(); for (var i = 0; i < P.clips.length; i++) { var c = P.clips[i], off = t - ss[i], len = VE.dur(c); if (off > tol && off < len - tol) {
          var r = clone(c); r.id = VE.id(); r.a = c.kind === 'photo' ? 0 : c.a + off * c.speed; if (c.kind === 'photo') { r.b = c.b - off; c.b = off; } else c.b = r.a;
          c.trans = null; c.animOut = null; r.animIn = null; c.fadeOut = 0; r.fadeIn = 0; c.fadeIn = Math.min(c.fadeIn, VE.dur(c) / 2); r.fadeOut = Math.min(r.fadeOut, VE.dur(r) / 2);
          VE.kfTrim(r, off, Math.round(VE.dur(r))); VE.kfTrim(c, 0, Math.round(off)); P.clips.splice(i + 1, 0, r); return; } }
      }
      regions.forEach(function (g) { splitAt(g[0]); splitAt(g[1]); });
      var ss = VE.starts(), kill = []; P.clips.forEach(function (c, i) { var cs = ss[i], ce = cs + VE.dur(c); if (regions.some(function (g) { return cs >= g[0] - tol && ce <= g[1] + tol; })) kill.push(c); });
      if (kill.length >= P.clips.length) kill.pop();   // never empty the main track
      P.clips = P.clips.filter(function (c) { return kill.indexOf(c) < 0; }); if (P.clips.length) P.clips[P.clips.length - 1].trans = null;
      // sounds: the silent stretches are cut out of each one, the pieces close up
      P.audio.forEach(function (tr) {
        tr.slice().forEach(function (it) {
          var s0 = it.start, e0 = s0 + VE.idur(it), sp = it.speed || 1, keep = [], cur = s0;
          regions.forEach(function (g) { if (g[1] <= s0 || g[0] >= e0) return; if (g[0] > cur) keep.push([cur, Math.min(g[0], e0)]); cur = Math.max(cur, g[1]); }); if (cur < e0) keep.push([cur, e0]);
          keep = keep.filter(function (k) { return k[1] - k[0] >= 1; });
          if (!keep.length) { tr.splice(tr.indexOf(it), 1); return; }
          var a0 = it.a, fi = it.fadeIn, fo = it.fadeOut;
          keep.forEach(function (k, n) { var q = n ? clone(it) : it; if (n) { q.id = VE.id(); tr.push(q); } q.start = remap(k[0]); q.a = a0 + (k[0] - s0) * sp; q.b = a0 + (k[1] - s0) * sp; var half = (k[1] - k[0]) / 2; q.fadeIn = n ? 0 : Math.min(fi, half); q.fadeOut = n === keep.length - 1 ? Math.min(fo, half) : 0; });
        });
      });
      // picture overlays: moved, shortened where a cut crosses them, dropped when wholly inside one
      P.overlays.forEach(function (tr) { tr.slice().forEach(function (c) { var os = c.start, oe = os + VE.idur(c); if (regions.some(function (g) { return os >= g[0] && oe <= g[1]; })) { tr.splice(tr.indexOf(c), 1); return; } c.start = remap(os); var nd = remap(oe) - remap(os); if (nd > 0 && nd < VE.idur(c) - 0.5) { c.b = c.a + nd * (c.kind === 'photo' ? 1 : (c.speed || 1)); VE.kfTrim(c, 0, Math.round(nd)); } }); });
      // texts and shapes: moved to stay in step, all kept
      [P.texts, P.shapes].forEach(function (lane) { lane.forEach(function (tr) { tr.forEach(function (it) { var ns = remap(it.start), nd = remap(it.start + it.dur) - ns; it.start = ns; if (nd >= 50 && nd !== it.dur) { it.dur = nd; VE.kfTrim(it, 0, Math.round(nd)); } }); }); });
      var rl = {}; Object.keys(before).forEach(function (id) { var c = VE.clipById(+id); if (!c || Math.abs(VE.dur(c) - before[id]) > 0.5) rl[id] = 1; }); VE.linkOpt = { relink: rl, noMove: true };   // everything was moved here; only the links of clips that were cut up or deleted are re-pointed
      P.usedSilence = true;
      if (selId != null) { var keepSel = VE.clipById(selId); if (!keepSel) { var ci = VE.clipIndexAt(Math.min(remap(regions[0][0]), Math.max(0, VE.mainTotal() - 1))); keepSel = P.clips[ci]; } st.sel = keepSel ? { type: 'clip', id: keepSel.id } : null; }
    });
    VE.seek(Math.min(remap(pos), Math.max(0, VE.total() - 1)), true); VE.emit('sel'); return true;
  };
  K.panels.silence = function () {
    var s = VE.sel(); if (!s || s.type !== 'clip') return; var c = s.it, P0 = { min: 500, pad: 100 }, raw = null, failed = false, info, btn;
    function regions() { if (!raw) return []; var cs = VE.starts()[VE.P.clips.indexOf(c)], sp = c.speed || 1; return normalize(raw.map(function (r) { return [cs + (r[0] - c.a) / sp, cs + (r[1] - c.a) / sp]; }), P0.min, P0.pad); }
    function paint() {
      if (!info) return; var g = regions(), rem = g.reduce(function (n, r) { return n + r[1] - r[0]; }, 0);
      info.textContent = failed ? 'Could not detect silence. Try again.' : !raw ? 'Detecting silence…' : g.length ? g.length + ' gaps · removes ' + fmtSil(rem) : 'No silence to remove'; btn.classList.toggle('off', !g.length);
    }
    K.open({ title: 'Remove Silence', name: 'Remove Silence', hint: 'Detect and cut the silent sections from the clip. Everything stays in sync.', body: function (b) {
      b.innerHTML = '';
      b.appendChild(K.slider({ label: 'Cut pauses longer than', min: 200, max: 3000, step: 100, val: P0.min, fmt: fmtSil, on: function (v) { P0.min = v; paint(); } })); b.appendChild(h('<p class="ve-info dim">Only pauses longer than this are removed.</p>'));
      b.appendChild(K.slider({ label: 'Keep padding', min: 0, max: 500, step: 25, val: P0.pad, fmt: fmtSil, on: function (v) { P0.pad = v; paint(); } })); b.appendChild(h('<p class="ve-info dim">Leaves a little silence next to each word so cuts don\'t sound abrupt.</p>'));
      info = h('<p class="ve-info center" data-silence></p>'); b.appendChild(info);
      var f = h('<div class="ve-afoot"></div>'); btn = h('<button class="ve-btn grad off" data-silence-apply>Remove Silence</button>'); f.appendChild(btn); b.appendChild(f);
      btn.addEventListener('click', function () { var g = regions(); if (!g.length) return VE.toast(raw ? 'No silence to remove' : failed ? 'Could not detect silence. Try again.' : 'Detecting silence…'); K.close(); VE.rippleRemove(g); });
      paint();
    } });
    srcBuf(c.mid).then(function (buf) { raw = silentRuns(buf, c.a, c.b, 200); paint(); }, function () { failed = true; paint(); });   // every run of 200 ms or more (the slider's shortest); the sliders then pick among them
  };
})();
