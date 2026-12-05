// VoxBox Drum Pad for the web: the app's Drum Pad screen (new look), ported from
// lib/screens/drum_pad_screen.dart + lib/widgets/drum_pad/* + lib/new_look/misc/nl_drum_pad_widgets.dart.
// Same state, same rules, same strings. Sounds come from the user's files, the microphone, or a built-in
// synthesized set (the website has no sounds library). Nothing is uploaded.
(function () {
  var root = document.getElementById('drum'); if (!root || !window.VB) return;
  var $ = function (s, r) { return (r || root).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || root).querySelectorAll(s)); };
  var ac = VB.ac, SR = 44100, STEPS = 32, FREE = 6, MAXMS = 5 * 60 * 1000;
  // DrumPadColors.neonColors
  var NEON = ['#00FFFF', '#FF10F0', '#39FF14', '#00D4FF', '#FF6B00', '#BF00FF', '#FFFF00', '#FF073A', '#00FF9F', '#8B00FF', '#FF6B6B', '#00FFC8'];
  var KEYS = '1234567890qwertyuiopasdfghjklzxcvbnm'.split('');
  var STAR = '/dp/icons/ic_star.svg';
  var L = {
    hintEmpty: 'Tap a pad to add a sound', hintRemove: 'Tap a pad to remove it', hintSeq: 'Tap a pad, then tap steps to build its beat',
    hintPlay: 'Tap pads to play. Hold a pad to change it.', hintRec: 'Recording. Play your pads, then tap Stop.',
    cantRemoveLast: "Can't remove last button", allEmpty: 'All pads are empty. Add a sound source to start recording.',
    nothing: 'Nothing was played, so there is nothing to save.', tooLong: 'Audio longer than 5 minutes is not supported',
    loadFailed: "Couldn't load the selected media. Try again.", exportFailed: 'Failed to export audio',
    adding: 'Adding track...', converting: 'Converting audio...', finalizing: 'Finalizing...', exporting: 'Exporting audio...',
    noSound: 'Tap a pad that has a sound', padSound: 'Pad sound'
  };
  function pro() { return !!(window.vbPro && window.vbPro()); }
  function mi(n, o) { return '<i class="mi' + (o ? ' o' : '') + '" aria-hidden="true">' + n + '</i>'; }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function bright(hex, f) { var o = '#'; for (var i = 1; i < 7; i += 2) { var v = Math.min(255, Math.round(parseInt(hex.substr(i, 2), 16) * f)); o += (v < 16 ? '0' : '') + v.toString(16); } return o; }
  function now() { return ac().currentTime; }

  // ── built-in sounds (the synthesized set of the first web drum pad) ──
  function noise(o, sec) { var b = o.createBuffer(1, Math.floor(SR * sec), SR), d = b.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; var s = o.createBufferSource(); s.buffer = b; return s; }
  function env(o, peak, sec, at) { var g = o.createGain(); at = at || 0; g.gain.setValueAtTime(0.0001, 0); g.gain.setValueAtTime(peak, at); g.gain.exponentialRampToValueAtTime(0.0001, at + sec); return g; }
  function tone(o, type, f0, f1, sweep, peak, sec) { var x = o.createOscillator(), g = env(o, peak, sec); x.type = type; x.frequency.setValueAtTime(f0, 0); if (f1) x.frequency.exponentialRampToValueAtTime(f1, sweep); x.connect(g); g.connect(o.destination); x.start(0); x.stop(sec + 0.02); }
  function hiss(o, type, f, peak, sec, at) { var n = noise(o, sec + (at || 0) + 0.05), q = o.createBiquadFilter(), g = env(o, peak, sec, at); q.type = type; q.frequency.value = f; n.connect(q); q.connect(g); g.connect(o.destination); n.start(0); }
  var KIT = [
    ['Kick', 0.5, function (o) { tone(o, 'sine', 150, 42, 0.12, 1, 0.45); }],
    ['Snare', 0.3, function (o) { hiss(o, 'highpass', 1200, 0.55, 0.2); tone(o, 'triangle', 190, 120, 0.08, 0.4, 0.12); }],
    ['Clap', 0.3, function (o) { hiss(o, 'bandpass', 1500, 0.7, 0.02); hiss(o, 'bandpass', 1500, 0.7, 0.02, 0.012); hiss(o, 'bandpass', 1500, 0.9, 0.18, 0.026); }],
    ['Hi-hat', 0.1, function (o) { hiss(o, 'highpass', 7500, 0.5, 0.05); }],
    ['Open hat', 0.5, function (o) { hiss(o, 'highpass', 7000, 0.45, 0.4); }],
    ['Low tom', 0.45, function (o) { tone(o, 'sine', 120, 80, 0.2, 0.9, 0.4); }],
    ['High tom', 0.4, function (o) { tone(o, 'sine', 210, 150, 0.15, 0.9, 0.3); }],
    ['Rim', 0.1, function (o) { tone(o, 'square', 1700, 0, 0, 0.35, 0.03); hiss(o, 'highpass', 3000, 0.3, 0.02); }],
    ['Cowbell', 0.4, function (o) { tone(o, 'square', 540, 0, 0, 0.25, 0.3); tone(o, 'square', 800, 0, 0, 0.25, 0.3); }],
    ['Crash', 1.4, function (o) { hiss(o, 'highpass', 5000, 0.5, 1.3); }],
    ['808 bass', 1.1, function (o) { tone(o, 'sine', 62, 46, 0.3, 1, 1); }],
    ['Conga', 0.25, function (o) { tone(o, 'sine', 340, 260, 0.06, 0.8, 0.18); }]
  ];
  var kitBufs = {};
  function kit(i) {
    return kitBufs[i] || (kitBufs[i] = (function () { var o = new VB.OC(2, Math.floor(SR * KIT[i][1]), SR); KIT[i][2](o); return o.startRendering(); })());
  }
  // the app converts every sound to 44100 Hz, stereo, 16-bit WAV
  function to441(b) {
    if (b.sampleRate === SR && b.numberOfChannels === 2) return Promise.resolve(b);
    var o = new VB.OC(2, Math.max(1, Math.ceil(b.duration * SR)), SR), s = o.createBufferSource(); s.buffer = b; s.connect(o.destination); s.start(0);
    return o.startRendering();
  }

  // ── state (the fields of _DrumPadScreenState) ──
  var desk = false, uid = 0, pads = [], tapped = {}, removeMode = false, seqVisible = false, seqSel = -1, panelPad = null, busy = null;
  var bpm = 120, seqOn = false, recording = false, lastToast = '';
  function newPad() { var st = []; for (var i = 0; i < STEPS; i++) st.push(false); return { id: ++uid, mode: 'empty', name: '', color: null, steps: st, src: null, proc: null, buf: null, durMs: 0 }; }
  function isEmpty(p) { return p.mode === 'empty'; }
  function hasSteps(p) { return p.steps.some(Boolean); }
  function padLabel(p) { var n = (p.name || '').trim(); return (isEmpty(p) || !n || /^button_\d+$/.test(n)) ? null : n; }
  function padTitle(p) { var i = pads.indexOf(p); return i < 0 ? L.padSound : (padLabel(p) || 'Pad ' + (i + 1)); }
  for (var n0 = 0; n0 < FREE; n0++) pads.push(newPad());

  // ── player: one voice per pad, a new hit restarts it (DrumPadPlayer) ──
  var master = null, voices = [];
  function out() { if (!master) { master = ac().createGain(); master.connect(ac().destination); } return master; }
  function cut(v, t) {
    if (v.cutAt != null && v.cutAt <= t) return; v.cutAt = t;
    try { v.g.gain.setValueAtTime(1, t); v.g.gain.linearRampToValueAtTime(0, t + 0.004); v.s.stop(t + 0.005); } catch (e) {}
  }
  function drop(v) { var k = voices.indexOf(v); if (k >= 0) voices.splice(k, 1); }
  function cancel(v) { v.cancelled = true; v.s.onended = null; try { v.s.stop(); } catch (e) {} try { v.g.disconnect(); } catch (e) {} drop(v); }
  function startVoice(p, at, seq) {
    var c = ac(), t = at || c.currentTime, s = c.createBufferSource(), g = c.createGain();
    s.buffer = p.buf; s.connect(g); g.connect(out());
    var v = { pad: p, s: s, g: g, at: t, seq: !!seq, cutAt: null };
    voices.forEach(function (o) { if (o.pad !== p) return; if (o.at <= t) cut(o, t); else cut(v, o.at); });
    voices.push(v); s.start(t);
    s.onended = function () { drop(v); paint(); };
    if (recording) recHits.push({ pad: p, at: t, v: v });
    return v;
  }
  function anyPlaying() { var t = now() + 0.001; return voices.some(function (v) { return v.at <= t; }); }
  function stopAllVoices() { var t = now(); voices.slice().forEach(function (v) { if (v.at > t) cancel(v); else cut(v, t); }); tapped = {}; }
  function later(at, fn) { return setTimeout(fn, Math.max(0, (at - now()) * 1000)); }

  // ── beat grid engine (BpmSequencerEngine): 32 steps of sixteenth notes, whole milliseconds per step ──
  var ticker = null;
  try { ticker = new Worker(URL.createObjectURL(new Blob(['var t=0;onmessage=function(e){clearInterval(t);if(e.data)t=setInterval(function(){postMessage(0)},25)}'], { type: 'text/javascript' }))); ticker.onmessage = function () { if (seqOn) pump(); }; } catch (e) { ticker = null; }
  function tickOn(on) { clearInterval(seqTimer); if (ticker) ticker.postMessage(on ? 1 : 0); else if (on) seqTimer = setInterval(pump, 25); }
  var seqTimer = 0, nextT = 0, nextStep = 0, shown = 0, sched = [], seqLog = [];
  function stepSec() { return Math.floor(Math.floor(60000 / bpm) / 4) / 1000; }
  function pump() {
    var c = ac(); if (nextT < c.currentTime - 0.25) nextT = c.currentTime + 0.02;
    while (nextT < c.currentTime + 0.1) { execStep(nextStep, nextT); nextStep = (nextStep + 1) % STEPS; nextT += stepSec(); }
  }
  function execStep(k, at) {
    var rec = { k: k, at: at, vs: [], off: false }; sched.push(rec); seqLog.push({ k: k, at: at, bpm: bpm }); if (seqLog.length > 4000) seqLog.shift();
    pads.forEach(function (p) {
      if (isEmpty(p) || !p.steps[k] || !(p.durMs > 0)) return;
      var v = startVoice(p, at, true); rec.vs.push(v);
      later(at, function () { if (v.cancelled) return; tapped[p.id] = true; paint(); setTimeout(function () { delete tapped[p.id]; paint(); }, 100); });
    });
    later(at, function () { var i = sched.indexOf(rec); if (i >= 0) sched.splice(i, 1); if (rec.off || !seqOn) return; shown = (k + 1) % STEPS; drawHead(); paint(); });
  }
  // steps already handed to the audio clock but not sounding yet are taken back
  function unschedule() {
    var t = now(), first = -1;
    sched.forEach(function (r) { if (r.at > t) { r.off = true; if (first < 0) first = r.k; r.vs.forEach(cancel); seqLog = seqLog.filter(function (x) { return x.at !== r.at; }); } });
    sched = sched.filter(function (r) { return !r.off; });
    return first;
  }
  function seqPlay() { if (seqOn) return; ac().resume(); seqOn = true; nextStep = 0; shown = 0; nextT = now() + stepSec(); tickOn(true); pump(); }
  function seqStop() { if (!seqOn) return; seqOn = false; tickOn(false); unschedule(); shown = 0; }
  function setBpm(v) {
    bpm = Math.max(10, Math.min(240, v));
    if (seqOn) { var f = unschedule(); if (f >= 0) nextStep = f; nextT = now() + stepSec(); pump(); }
  }

  // ── recorder (DrumPadRecorder): hits with their start, length and start offset, in whole ms ──
  var recStart = 0, recHits = [], recClock = 0, lastTake = null;
  function fmtClock(sec) { var m = Math.floor(sec / 60) % 60, s = Math.floor(sec) % 60; return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s; }
  function startRecording() {
    if (pads.every(isEmpty)) { toast(L.allEmpty); return; }
    ac().resume(); recStart = now(); recHits = []; recording = true;
    voices.forEach(function (v) {   // pads already sounding when the take starts
      if (v.at >= recStart) { recHits.push({ pad: v.pad, at: v.at, v: v }); return; }
      var gone = Math.floor((recStart - v.at) * 1000), full = v.pad.durMs;
      if (full > 0 && gone < full && v.cutAt == null) recHits.push({ pad: v.pad, at: recStart, dur: full - gone, off: gone });
    });
    $('[data-rectime]').textContent = '00:00';
    recClock = setInterval(function () { $('[data-rectime]').textContent = fmtClock(now() - recStart); }, 100);
  }
  function stopRecording() {
    var stopT = now(), total = Math.floor((stopT - recStart) * 1000);
    stopAllVoices(); seqStop(); clearInterval(recClock); recording = false;
    var hits = [];
    recHits.forEach(function (h) {
      var i = pads.indexOf(h.pad), st = Math.floor((h.at - recStart) * 1000); if (i < 0 || st < 0 || st >= total) return;
      var d = h.dur != null ? h.dur : h.pad.durMs;
      if (st + d > total) d = total - st;   // _trimHitsToRecordingDuration
      if (d > 0) hits.push({ padIndex: i, startTimeMs: st, durationMs: d, startOffsetMs: h.off || 0 });
    });
    recHits = []; paint();
    if (hits.length) { lastTake = { hits: hits, totalDurationMs: total }; saveDialog(lastTake); } else toast(L.nothing);
  }
  // _exportRecordingToAudio: every hit mixed at its place into 44100 Hz stereo, hard-limited, 500 ms of tail
  function renderTake(take) {
    var maxEnd = 0; take.hits.forEach(function (h) { var p = pads[h.padIndex]; maxEnd = Math.max(maxEnd, h.startTimeMs + ((p && p.durMs) || h.durationMs)); });
    maxEnd += 500;
    var frames = Math.floor(maxEnd * SR / 1000), o = VB.make(2, frames, SR), Lc = o.getChannelData(0), Rc = o.getChannelData(1);
    take.hits.forEach(function (h) {
      var p = pads[h.padIndex]; if (!p || isEmpty(p) || !p.buf) return;
      var a = p.buf.getChannelData(0), b = p.buf.getChannelData(p.buf.numberOfChannels > 1 ? 1 : 0);
      var st = Math.floor(h.startTimeMs * SR / 1000), off = Math.floor(h.startOffsetMs * SR / 1000);
      var cnt = Math.min(a.length - off, Math.floor(h.durationMs * SR / 1000), frames - st);
      for (var i = 0; i < cnt; i++) { Lc[st + i] += a[off + i]; Rc[st + i] += b[off + i]; }
    });
    for (var i = 0; i < frames; i++) { if (Lc[i] > 1) Lc[i] = 1; else if (Lc[i] < -1) Lc[i] = -1; if (Rc[i] > 1) Rc[i] = 1; else if (Rc[i] < -1) Rc[i] = -1; }
    return o;
  }

  // ── small surfaces: toast, busy card, dialogs ──
  var toastEl = $('.dp-toast'), toastT = 0, busyEl = $('.dp-busy'), dlgsEl = $('.dp-dlgs'), dlgs = [];
  function toast(msg, err) {
    lastToast = msg; toastEl.className = 'dp-toast' + (err ? ' err' : ''); toastEl.firstChild.textContent = err ? 'error' : 'info'; $('span', toastEl).textContent = msg; toastEl.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(function () { toastEl.hidden = true; }, 2500);
  }
  toastEl.addEventListener('click', function () { toastEl.hidden = true; });
  function setBusy(msg, progress) {
    busy = msg == null ? null : { msg: msg, progress: progress }; busyEl.hidden = !busy;
    if (busy) {
      $('span', busyEl).textContent = msg; var svg = $('svg', busyEl), det = progress != null;
      svg.setAttribute('class', det ? '' : 'spin'); $('.p', busyEl).style.strokeDashoffset = det ? String(94.25 * (1 - progress)) : '70';
    }
    paint();
  }
  // o: {title, message, header(html), body(element), actions:[{label, kind:'p'|'d'|'', onTap, href, attrs}], stack, onClose, onBarrier}
  function dialog(o) {
    var layer = el('div', 'dp-dlg' + (o.dock ? ' dock' : '')), card = el('div', 'dp-dcard' + (o.onClose ? ' x' : ''));
    card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true'); card.setAttribute('aria-label', o.title);
    card.innerHTML = (o.header || '') + '<h3>' + esc(o.title) + '</h3>' + (o.message ? '<p class="msg">' + esc(o.message) + '</p>' : '');
    if (o.body) { var bd = el('div', 'dbody'); bd.appendChild(o.body); card.appendChild(bd); }
    var api = { el: layer, close: function () { var k = dlgs.indexOf(api); if (k >= 0) dlgs.splice(k, 1); layer.remove(); if (o.onGone) o.onGone(); }, back: o.onClose || o.onBarrier || null };
    if (o.actions && o.actions.length) {
      var acts = el('div', 'acts' + (o.stack ? ' stack' : ''));
      o.actions.forEach(function (a) {
        var b = el(a.href ? 'a' : 'button', (a.kind || '') + ' tap'); b.textContent = a.label;
        if (a.href) { b.href = a.href; if (a.attrs) Object.keys(a.attrs).forEach(function (k) { b.setAttribute(k, a.attrs[k]); }); }
        if (a.onTap) b.addEventListener('click', function (e) { a.onTap(api, e); });
        acts.appendChild(b);
      });
      card.appendChild(acts);
    }
    if (o.onClose) { var x = el('button', 'cx', mi('close')); x.setAttribute('aria-label', 'Close'); x.addEventListener('click', function () { o.onClose(api); }); card.appendChild(x); }
    layer.addEventListener('click', function (e) { if (e.target === layer && o.onBarrier) o.onBarrier(api); });
    layer.appendChild(card); dlgsEl.appendChild(layer); dlgs.push(api);
    var f = $('button, a', card); if (f && matchMedia('(pointer: fine)').matches) f.focus();
    return api;
  }
  function confirmDlg(title, message, primary, yes) {
    dialog({ title: title, message: message, onBarrier: function (d) { d.close(); },
      actions: [{ label: 'Keep', onTap: function (d) { d.close(); } }, { label: primary, kind: 'd', onTap: function (d) { d.close(); yes(); } }] });
  }
  // where the phone opens the paywall
  function paywall() {
    dialog({ header: '<div class="dp-mark"><img src="' + STAR + '" alt=""></div>', title: 'Unlimited drum pads', message: 'Add more pads, beats and loops to build bigger tracks.',
      onClose: function (d) { d.close(); }, onBarrier: function (d) { d.close(); },
      actions: [{ label: 'Get the app', kind: 'p', href: '/#download', attrs: { 'data-get': '' } }] });
  }
  function download(blob, name) { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000); }

  // ── preview player with its waveform (pad panel, saved take) ──
  function fmtMs(sec) { var ms = Math.floor(sec * 1000), m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60, c = Math.floor((ms % 1000) / 10); function z(v) { return (v < 10 ? '0' : '') + v; } return z(m) + ':' + z(s) + '.' + z(c); }
  function makePlayer(host, getBuf) {
    host.innerHTML = '<button class="dp-round g tap" aria-label="Play">' + mi('play_arrow') + '</button><div class="wv"><canvas></canvas><div class="tm"><span>00:00.00</span><span></span></div></div>';
    var btn = $('button', host), cv = $('canvas', host), tm = $$('.tm span', host), pos = 0, src = null, t0 = 0, raf = 0, peaks = null, pw = 0;
    function dur() { var b = getBuf(); return b ? b.duration : 0; }
    function cur() { return src ? Math.min(dur(), now() - t0) : pos; }
    function draw() {
      var b = getBuf(), w = cv.clientWidth, h = cv.clientHeight, r = window.devicePixelRatio || 1; if (!w || !h) return;
      if (cv.width !== Math.round(w * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); }
      var g = cv.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h); if (!b) return;
      if (!peaks || pw !== w) { pw = w; peaks = []; var d = b.getChannelData(0), per = d.length / w; for (var x = 0; x < w; x++) { var m = 0, a = Math.floor(x * per), z = Math.max(a + 1, Math.floor((x + 1) * per)), stp = Math.max(1, Math.floor((z - a) / 64)); for (var i = a; i < z && i < d.length; i += stp) { var q = d[i] < 0 ? -d[i] : d[i]; if (q > m) m = q; } peaks.push(m); } }
      var px = dur() ? cur() / dur() * w : 0;
      for (var k = 0; k < w; k++) { var hh = Math.max(1, peaks[k] * (h - 4)); g.fillStyle = k < px ? '#5DB3E3' : '#3A3A41'; g.fillRect(k, (h - hh) / 2, 1, hh); }
      g.fillStyle = '#5DB3E3'; g.fillRect(Math.min(w - 1.5, px), 0, 1.5, h);
    }
    function ui() { var bi = $('.mi', btn), bn = src ? 'stop' : 'play_arrow'; if (bi.textContent !== bn) bi.textContent = bn; btn.setAttribute('aria-label', src ? 'Stop' : 'Play'); tm[0].textContent = fmtMs(cur()); tm[1].textContent = fmtMs(dur()); draw(); }
    function tick() { cancelAnimationFrame(raf); if (!src) return; ui(); raf = requestAnimationFrame(tick); }
    function halt() { if (src) { src.onended = null; try { src.stop(); } catch (e) {} src = null; } cancelAnimationFrame(raf); }
    function play() { var b = getBuf(); if (!b) return; ac().resume(); if (pos >= b.duration - 0.001) pos = 0; var s = ac().createBufferSource(); s.buffer = b; s.connect(out()); t0 = now() - pos; s.onended = function () { if (src !== s) return; src = null; pos = 0; ui(); }; s.start(0, pos); src = s; tick(); }
    btn.addEventListener('click', function () { if (src) { pos = cur(); halt(); ui(); } else play(); });   // "stop" pauses, as in the app
    cv.addEventListener('pointerdown', function (e) { var r = cv.getBoundingClientRect(), f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), was = !!src; halt(); pos = f * dur(); if (was) play(); else ui(); });
    ui();
    return { stop: function () { halt(); pos = 0; ui(); }, refresh: function () { halt(); pos = 0; peaks = null; ui(); }, draw: draw, playing: function () { return !!src; }, toggle: function () { btn.click(); } };
  }

  // ── adding a sound to a pad (_applyAudioToButton) ──
  function soundName(name, source) {
    if (source === 'record') return 'Recording';
    var s = (name || '').trim(), dot = s.lastIndexOf('.'); if (dot > 0 && s.length - dot <= 5) s = s.substring(0, dot).trim();
    if (s.length > 40) s = s.substring(0, 40).trim();
    return s || 'button_' + Date.now();
  }
  function decodeBlob(blob) { return blob.arrayBuffer().then(function (ab) { return new Promise(function (ok, no) { var pr = ac().decodeAudioData(ab, ok, no); if (pr && pr.catch) pr.catch(function () {}); }); }); }
  function applyAudio(p, bufPromise, name, source, quiet) {
    setBusy(L.adding, 0);
    return bufPromise.then(function (b) {
      if (b.duration * 1000 > MAXMS) { toast(L.tooLong, true); return false; }
      setBusy(L.converting, 0.3);
      return to441(b).then(function (w) {
        setBusy(L.finalizing, 0.8);
        if (pads.indexOf(p) < 0) return false;
        p.src = w; p.proc = null; p.buf = w; p.durMs = Math.floor(w.duration * 1000); p.name = soundName(name, source);
        if (p.mode === 'empty') { p.mode = 'shot'; p.color = NEON[Math.floor(Math.random() * NEON.length)]; }
        if (!quiet) openPanel(p);
        return true;
      });
    }).catch(function () { toast(L.loadFailed, true); return false; }).then(function (r) { setBusy(null); return r; });
  }

  // ── the sound chooser ("Choose a file": Sounds / This device, Record now) ──
  var chEl = $('.dp-ch'), fileIn = $('input[type=file]'), chPad = null, chTab = 'sounds', chAud = null, chRec = null;
  function chStopAud() { if (chAud) { chAud.s.onended = null; try { chAud.s.stop(); } catch (e) {} chAud = null; } $$('.dp-row .pl', chEl).forEach(function (b) { b.innerHTML = mi('play_arrow'); b.setAttribute('aria-label', 'Play'); }); }
  function chStopRec() { if (!chRec) return; clearInterval(chRec.clock); try { chRec.mr.onstop = null; chRec.mr.stop(); } catch (e) {} chRec.stream.getTracks().forEach(function (t) { t.stop(); }); chRec = null; }
  function closeChooser() { chStopAud(); chStopRec(); chEl.hidden = true; chPad = null; }
  function openChooser(p) { chPad = p; chTab = 'sounds'; chEl.hidden = false; drawChooser(); }
  function drawChooser() {
    chStopAud();
    var h = '<div class="chbar"><button data-ch="back" aria-label="Back">' + mi('arrow_back') + '</button><b>Choose a file</b></div>'
      + '<div class="tabs"><button data-ch="t-sounds" class="' + (chTab === 'sounds' ? 'on' : '') + '">Sounds</button><button data-ch="t-device" class="' + (chTab === 'device' ? 'on' : '') + '">This device</button></div>';
    if (chTab === 'sounds') h += '<div class="list">' + KIT.map(function (k, i) {
      return '<div class="dp-row"><button class="pl tap" data-ch="play" data-i="' + i + '" aria-label="Play">' + mi('play_arrow') + '</button><div class="txt"><b>' + esc(k[0]) + '</b><span>Drums • ' + k[1].toFixed(1) + 's</span></div><button class="dp-round g tap" data-ch="add" data-i="' + i + '" aria-label="Add ' + esc(k[0]) + '">' + mi('add') + '</button></div>';
    }).join('') + '</div>';
    else h += '<div class="dev"><p>Pick one file with the system picker, or record now.</p><button class="dp-prim tap" data-ch="pick">Pick one file</button></div>';
    h += '<div class="chfoot">' + (chRec ? '<div class="recbar"><i class="dp-reddot"></i><b data-chtime>00:00</b><button data-ch="rec-x" aria-label="Discard the recording">' + mi('close') + '</button><button class="use" data-ch="rec-use" aria-label="Stop and use the recording">' + mi('check') + '</button></div>'
      : (navigator.mediaDevices && window.MediaRecorder ? '<button class="dp-recnow tap" data-ch="rec">' + mi('mic') + 'Record now</button>' : '')) + '</div>';
    chEl.innerHTML = h;
  }
  chEl.addEventListener('click', function (e) {
    var b = e.target.closest('[data-ch]'); if (!b) return; var k = b.getAttribute('data-ch'), i = +b.getAttribute('data-i'), p = chPad;
    if (k === 'back') closeChooser();
    else if (k === 't-sounds' || k === 't-device') { chTab = k.slice(2); drawChooser(); }
    else if (k === 'play') {
      var same = chAud && chAud.i === i; chStopAud(); if (same) return; ac().resume();
      kit(i).then(function (buf) { if (chEl.hidden) return; chStopAud(); var s = ac().createBufferSource(); s.buffer = buf; s.connect(out()); s.onended = function () { if (chAud && chAud.s === s) chStopAud(); }; s.start(); chAud = { s: s, i: i }; b.innerHTML = mi('stop'); b.setAttribute('aria-label', 'Stop'); });
    }
    else if (k === 'add') { closeChooser(); applyAudio(p, kit(i), KIT[i][0], 'sounds_beats'); }
    else if (k === 'pick') fileIn.click();
    else if (k === 'rec') {
      chStopAud(); ac().resume();
      navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
        if (chEl.hidden) { stream.getTracks().forEach(function (t) { t.stop(); }); return; }
        var mr = new MediaRecorder(stream), chunks = [], t0 = Date.now(); mr.ondataavailable = function (ev) { if (ev.data.size) chunks.push(ev.data); }; mr.start();
        chRec = { mr: mr, stream: stream, chunks: chunks, clock: setInterval(function () { var t = $('[data-chtime]', chEl); if (t) t.textContent = fmtClock((Date.now() - t0) / 1000); }, 200) };
        drawChooser();
      }).catch(function () { toast(L.loadFailed, true); });
    }
    else if (k === 'rec-x') { chStopRec(); drawChooser(); }
    else if (k === 'rec-use' && chRec) {
      var r = chRec, done = new Promise(function (ok) { r.mr.onstop = function () { ok(new Blob(r.chunks, { type: r.mr.mimeType })); }; });
      clearInterval(r.clock); r.mr.stop(); r.stream.getTracks().forEach(function (t) { t.stop(); }); chRec = null; closeChooser();
      applyAudio(p, done.then(decodeBlob), '', 'record');
    }
  });
  fileIn.addEventListener('change', function () { var f = fileIn.files[0], p = chPad; fileIn.value = ''; if (!f || !p) return; closeChooser(); applyAudio(p, decodeBlob(f), f.name, 'file'); });

  // ── the pad panel (ButtonSettingsPanel): preview, color, Cut / Speed / Volume / Replace / Remove, Done ──
  var panelEl = $('.dp-panel'), panelPlayer = null;
  function closePanel() { if (panelPlayer) panelPlayer.stop(); panelPlayer = null; panelPad = null; panelEl.hidden = true; panelEl.innerHTML = ''; paint(); }
  function openPanel(p) {
    if (panelPlayer) panelPlayer.stop();
    panelPad = p; panelEl.hidden = false;
    panelEl.innerHTML = '<i class="hd"></i><h3></h3><div class="dp-player"></div><div class="dp-cols">' + NEON.map(function (c) { return '<button data-col="' + c + '" style="--pc:' + c + '" aria-label="Color ' + c + '"></button>'; }).join('') + '</div>'
      + '<div class="dp-tools"><button data-p="cut"><span>' + mi('content_cut') + '</span>Cut</button><button data-p="speed"><span>' + mi('speed', 1) + '</span>Speed</button><button data-p="volume"><span>' + mi('volume_up', 1) + '</span>Volume</button><button data-p="replace"><span>' + mi('swap_horiz') + '</span>Replace</button><button class="del" data-p="remove"><span>' + mi('delete', 1) + '</span>Remove</button></div>'
      + '<button class="dp-prim tap" data-p="done">Done</button>';
    panelPlayer = makePlayer($('.dp-player', panelEl), function () { return panelPad ? panelPad.buf : null; });
    paint();
  }
  function paintPanel() {
    if (!panelPad) return;
    $('h3', panelEl).textContent = padTitle(panelPad);
    $$('[data-col]', panelEl).forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-col') === panelPad.color); });
  }
  function clearSource(p) {   // _clearEditingSource
    voices.slice().forEach(function (v) { if (v.pad === p) { if (v.at > now()) cancel(v); else cut(v, now()); } });
    p.mode = 'empty'; p.color = null; p.steps = p.steps.map(function () { return false; }); p.src = p.proc = p.buf = null; p.durMs = 0; p.name = '';
    closePanel();
  }
  panelEl.addEventListener('click', function (e) {
    var p = panelPad; if (!p) return;
    var c = e.target.closest('[data-col]'); if (c) { p.color = c.getAttribute('data-col'); paint(); return; }
    var b = e.target.closest('[data-p]'); if (!b) return; var k = b.getAttribute('data-p'); panelPlayer.stop();
    if (k === 'done') closePanel();
    else if (k === 'replace') { if (!busy) openChooser(p); }
    else if (k === 'remove') confirmDlg('Remove this sound?', 'The pad becomes empty.', 'Remove', function () { if (panelPad === p) clearSource(p); });
    else toolDialog(k, p);
  });
  // Cut / Speed / Volume: each works on the pad's original sound and replaces the processed one (_applyProcessedAudio)
  function process(kind, src, v) {
    var o, c, i, a, d;
    if (kind === 'cut') { var s = Math.floor(v.a * src.length), e2 = Math.max(s + 1, Math.floor(v.b * src.length)); o = VB.make(2, e2 - s, SR); for (c = 0; c < 2; c++) o.getChannelData(c).set(src.getChannelData(c).subarray(s, e2)); return o; }
    if (kind === 'volume') { o = VB.make(2, src.length, SR); for (c = 0; c < 2; c++) { a = src.getChannelData(c); d = o.getChannelData(c); for (i = 0; i < a.length; i++) { var x = a[i] * v.g; d[i] = x > 1 ? 1 : x < -1 ? -1 : x; } } return o; }
    var len = Math.max(1, Math.floor(src.length / v.r)); o = VB.make(2, len, SR);
    for (c = 0; c < 2; c++) { a = src.getChannelData(c); d = o.getChannelData(c); for (i = 0; i < len; i++) { var f = i * v.r, k = Math.floor(f), t = f - k; d[i] = a[k] * (1 - t) + (a[k + 1] || 0) * t; } }
    return o;
  }
  function toolDialog(kind, p) {
    var v = { a: 0, b: 1, g: 1, r: 1 }, body = el('div', 'dp-tool'), prev = null, cache = null;
    function res() { return cache || (cache = process(kind, p.src, v)); }
    body.innerHTML = '<div class="dp-player"></div>' + (kind === 'cut'
      ? '<label>Start <b data-v="a"></b></label><input type="range" data-r="a" min="0" max="1000" value="0" aria-label="Start"><label>End <b data-v="b"></b></label><input type="range" data-r="b" min="0" max="1000" value="1000" aria-label="End">'
      : kind === 'speed' ? '<label>Speed <b data-v="r"></b></label><input type="range" data-r="r" min="50" max="200" step="5" value="100" aria-label="Speed">'
        : '<label>Volume <b data-v="g"></b></label><input type="range" data-r="g" min="0" max="200" value="100" aria-label="Volume">');
    function labels() {
      var q = function (k) { return $('[data-v="' + k + '"]', body); };
      if (kind === 'cut') { q('a').textContent = fmtMs(v.a * p.src.duration); q('b').textContent = fmtMs(v.b * p.src.duration); }
      else if (kind === 'speed') q('r').textContent = v.r.toFixed(2) + 'x'; else q('g').textContent = Math.round(v.g * 100) + '%';
    }
    body.addEventListener('input', function (e) {
      var k = e.target.getAttribute('data-r'); if (!k) return; var x = +e.target.value;
      if (k === 'a') { v.a = Math.min(x / 1000, v.b - 0.001); e.target.value = Math.round(v.a * 1000); } else if (k === 'b') { v.b = Math.max(x / 1000, v.a + 0.001); e.target.value = Math.round(v.b * 1000); } else if (k === 'r') v.r = x / 100; else v.g = x / 100;
      cache = null; labels(); prev.refresh();
    });
    var d = dialog({ title: { cut: 'Cut', speed: 'Speed', volume: 'Volume' }[kind], body: body, onBarrier: null,
      actions: [{ label: 'Cancel', onTap: function (x) { prev.stop(); x.close(); } }, { label: 'Done', kind: 'p', onTap: function (x) { prev.stop(); if (pads.indexOf(p) >= 0 && p.src) { p.proc = res(); p.buf = p.proc; p.durMs = Math.floor(p.buf.duration * 1000); if (panelPlayer && panelPad === p) panelPlayer.refresh(); } x.close(); paint(); } }] });
    d.back = function (x) { prev.stop(); x.close(); };
    prev = makePlayer($('.dp-player', body), res); labels();
    return d;
  }

  // ── "Keep this recording?" (NlDrumSaveDialog) and the saved file ──
  function saveDialog(take) {
    var premium = !pro() && pads.length > FREE, body = el('div');
    body.innerHTML = '<button class="dp-opt tap" data-o="audio">' + mi('audiotrack', 1) + '<span class="txt"><b>Save as audio' + (premium ? '<img src="' + STAR + '" alt="">' : '') + '</b><span>One sound file, WAV or MP3</span></span>' + mi('chevron_right') + '</button>'
      + (premium ? '<p class="dp-pnote"><img src="' + STAR + '" alt=""><span>This set has more than ' + FREE + ' pads. Saving it needs VoxBox Pro.</span></p>' : '');
    var d = dialog({ title: 'Keep this recording?', message: take.hits.length + ' hits recorded', body: body, dock: true,
      actions: [{ label: 'Discard', onTap: function (x) { x.close(); stopAllVoices(); paint(); } }] });
    $('[data-o="audio"]', body).addEventListener('click', function () {
      if (premium) { paywall(); return; }   // the take stays in place under the paywall
      d.close(); exportTake(take);
    });
    return d;
  }
  function exportTake(take) {
    stopAllVoices(); setBusy(L.exporting);
    setTimeout(function () {
      var buf; try { buf = renderTake(take); } catch (e) { setBusy(null); toast(L.exportFailed, true); return; }
      setBusy(null); resultDialog(buf, 'DrumPad_' + Date.now());
    }, 30);
  }
  function resultDialog(buf, base) {
    var body = el('div'), pl; body.innerHTML = '<div class="dp-player"></div>';
    var d = dialog({ title: 'Drum pad recording', message: base + '.wav · ' + fmtClock(buf.duration), body: body, stack: true, dock: true,
      onClose: function (x) { pl.stop(); x.close(); },
      actions: [
        { label: 'Download WAV', kind: 'p', onTap: function () { pl.stop(); VB.wav(buf).then(function (b) { lastFile = { blob: b, name: base + '.wav' }; download(b, base + '.wav'); }); } },
        { label: 'Download MP3', onTap: function () { pl.stop(); setBusy(L.exporting, 0); VB.mp3(buf, function (p) { setBusy(L.exporting, p); }).then(function (b) { setBusy(null); lastFile = { blob: b, name: base + '.mp3' }; download(b, base + '.mp3'); }).catch(function () { setBusy(null); toast(L.exportFailed, true); }); } }
      ] });
    pl = makePlayer($('.dp-player', body), function () { return buf; });
    lastBuf = buf; return d;
  }
  var lastBuf = null, lastFile = null;

  // ── screen actions ──
  function exitRemoveMode() { removeMode = false; }
  function toggleSequencer() {
    seqVisible = !seqVisible; if (removeMode) exitRemoveMode();
    if (seqVisible) { seqPlay(); var f = -1; pads.some(function (p, i) { if (!isEmpty(p)) { f = i; return true; } return false; }); seqSel = f >= 0 ? f : 0; setTimeout(scrollBpm, 0); }
    else { seqStop(); seqSel = -1; }
  }
  function addPad() { if (recording) return; if (pads.length >= FREE && !pro()) { paywall(); return; } pads.push(newPad()); }
  function toggleRemoveMode() {
    if (recording) return;
    if (removeMode) { exitRemoveMode(); return; }
    if (panelPad) closePanel();
    if (pads.length <= 1) { toast(L.cantRemoveLast); return; }
    removeMode = true;
  }
  function removeButton(p) {
    var pos = pads.indexOf(p); if (pos < 0) return;
    stopAllVoices(); if (panelPad === p) closePanel();
    if (seqSel === pos) seqSel = -1; else if (seqSel > pos) seqSel--;
    pads.splice(pos, 1);
    if (pads.length <= 1 && removeMode) exitRemoveMode();
    paint();
  }
  function padRemoveTap(p) {
    if (!removeMode) return;
    if (pads.length <= 1) { toast(L.cantRemoveLast); exitRemoveMode(); return; }
    if (isEmpty(p)) removeButton(p); else confirmDlg('Remove?', 'This pad has audio. Remove it?', 'Remove', function () { removeButton(p); });
  }
  function stopAll() { if (!recording) seqStop(); if (recording) stopRecording(); stopAllVoices(); }
  function padDown(p) {
    var i = pads.indexOf(p); if (i < 0) return; ac().resume();
    if (seqVisible) seqSel = i;
    if (!isEmpty(p) && p.buf) { tapped[p.id] = true; startVoice(p); }
    paint();
  }
  function padUp(p) { if (pads.indexOf(p) < 0) return; setTimeout(function () { delete tapped[p.id]; paint(); }, 80); }
  function padLong(p) { if (pads.indexOf(p) < 0) return; if (isEmpty(p)) openChooser(p); else openPanel(p); }
  function emptyTap(p) { if (removeMode || busy || recording) return; openChooser(p); }
  function example() {
    var set = [[0, '#00FFFF'], [1, '#00D4FF'], [3, '#FFFF00'], [2, '#8B00FF']];
    while (pads.length < 4) pads.push(newPad());
    setBusy(L.adding);
    return Promise.all(set.map(function (s) { return kit(s[0]); })).then(function (bs) {
      set.forEach(function (s, i) { var p = pads[i]; p.src = p.buf = bs[i]; p.proc = null; p.durMs = Math.floor(bs[i].duration * 1000); p.name = KIT[s[0]][0]; p.mode = 'shot'; p.color = s[1]; });
      setBusy(null);
    });
  }
  function back() {
    if (recording) { stopRecording(); return; }
    if (busy) return;
    if (dlgs.length) { var d = dlgs[dlgs.length - 1]; if (d.back) d.back(d); return; }
    if (!chEl.hidden) { closeChooser(); return; }
    if (panelPad) { closePanel(); return; }
    if (removeMode) { exitRemoveMode(); paint(); }
  }

  // ── drawing ──
  var padsEl = $('.dp-pads'), gridEl = $('.dp-grid'), bpmsEl = $('.dp-bpms'), headEl = el('i', 'dp-head'), padEls = {};
  for (var k0 = 0; k0 < STEPS; k0++) { var cb = el('button'); cb.setAttribute('data-k', k0); cb.setAttribute('aria-label', 'Step ' + (k0 + 1)); gridEl.appendChild(cb); }
  gridEl.appendChild(headEl);
  for (var v0 = 10; v0 <= 240; v0 += 5) { var bb = el('button'); bb.textContent = v0; bb.setAttribute('data-bpm', v0); bb.setAttribute('role', 'option'); bpmsEl.appendChild(bb); }
  function scrollBpm() {   // BpmPickerWidget._scrollToSelected
    var i = (bpm - 10) / 5, t = i * 56 - (desk ? bpmsEl.clientWidth : root.clientWidth) / 2 + 28;
    bpmsEl.scrollTo({ left: Math.max(0, Math.min(t, bpmsEl.scrollWidth - bpmsEl.clientWidth)), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  function drawHead() {
    headEl.hidden = !seqOn; if (!seqOn) return; var c = gridEl.children[shown]; if (!c) return;
    headEl.style.width = headEl.style.height = (c.offsetWidth + 7) + 'px'; headEl.style.transform = 'translate(' + (c.offsetLeft - 3.5) + 'px,' + (c.offsetTop - 3.5) + 'px)';
  }
  // DrumPadGrid._calculateLayout
  function layoutPads() {
    var W = padsEl.clientWidth, H = padsEl.clientHeight, nItems = pads.length, m = 8, cols, rows;
    if (desk) {   // desktop: the column count that gives the biggest square pads in the stage, 280 px at most
      var best = 0, bc = 3;
      for (var c = Math.min(3, nItems); c <= Math.max(3, Math.min(8, nItems)); c++) { var rr = Math.ceil(nItems / c), sz = Math.min((W - 16 - (c + 1) * m) / c, (H - (rr + 1) * m) / rr); if (sz > best + 0.5) { best = sz; bc = c; } }
      cols = bc; rows = Math.ceil(nItems / cols);
      var dsz = Math.max(44, Math.min(280, best)), dgw = cols * dsz + (cols + 1) * m, dgh = rows * dsz + (rows + 1) * m, dx = Math.max(0, (W - dgw) / 2), dy = Math.max(0, (H - dgh) / 2);
      return { size: dsz, cols: cols, rows: rows, at: function (i) { return { x: dx + (i % cols) * (dsz + m) + m, y: dy + Math.floor(i / cols) * (dsz + m) + m }; } };
    }
    if (seqVisible) { cols = nItems <= 12 ? 4 : (nItems <= 20 ? 5 : 6); rows = Math.max(2, Math.floor((nItems + cols - 1) / cols)); }
    else { cols = nItems <= 12 ? 3 : (nItems <= 20 ? 4 : (nItems <= 30 ? 5 : 6)); rows = Math.max(4, Math.floor((nItems + cols - 1) / cols)); }
    var byW = (W - 16 - (cols + 1) * m) / cols, byH = H > 0 ? (H - (rows + 1) * m) / rows : byW, size = Math.max(44, Math.min(byW, byH));
    var gw = cols * size + (cols + 1) * m, gh = rows * size + (rows + 1) * m, xo = Math.max(0, (W - gw) / 2), yo = Math.max(0, (H - gh) / 2);
    return { size: size, cols: cols, rows: rows, at: function (i) { return { x: xo + (i % cols) * (size + m) + m, y: yo + Math.floor(i / cols) * (size + m) + m }; } };
  }
  function paintPads() {
    var lay = layoutPads(), seen = {}, locked = !pro();
    pads.forEach(function (p, i) {
      var b = padEls[p.id];
      if (!b) { b = padEls[p.id] = el('button', 'dp-pad'); b.setAttribute('data-id', p.id); padsEl.appendChild(b); }
      seen[p.id] = 1;
      var xy = lay.at(i), empty = isEmpty(p), label = padLabel(p), key = KEYS[i] ? KEYS[i].toUpperCase() : '';
      b.style.left = xy.x + 'px'; b.style.top = xy.y + 'px'; b.style.width = b.style.height = lay.size + 'px';
      b.className = 'dp-pad' + (empty ? '' : ' full') + (tapped[p.id] && !empty ? ' hit' : '') + (seqVisible && seqSel === i ? ' sel' : '');
      if (!empty) { b.style.setProperty('--pc', p.color); b.style.setProperty('--pt', bright(p.color, 1.35)); }
      b.setAttribute('aria-label', removeMode ? 'Remove ' + padTitle(p) : empty ? 'Pad ' + (i + 1) + ', empty. Add a sound' : padTitle(p));
      var mark = Math.max(22, Math.min(36, lay.size * 0.3));
      var sig = [empty, removeMode, label, lay.size >= 72, hasSteps(p), locked && i >= FREE, key, Math.round(mark)].join('|');
      if (b._sig !== sig) {
        b._sig = sig;
        b.innerHTML = (empty && !removeMode ? '<span class="plus">' + mi('add').replace('class="mi"', 'class="mi" style="font-size:' + mark + 'px"') + '</span>' : '')
          + (!empty && hasSteps(p) && !removeMode ? '<span class="padnote">' + mi('music_note') + '</span>' : '')
          + (!empty && label && lay.size >= 72 ? '<span class="plw"><span class="plab">' + esc(label) + '</span></span>' : '')
          + (locked && i >= FREE && !removeMode ? '<img class="pstar" src="' + STAR + '" alt="">' : '')
          + (removeMode ? '<span class="rm">' + mi('close') + '</span>' : '')
          + (key ? '<kbd>' + key + '</kbd>' : '');
      }
    });
    Object.keys(padEls).forEach(function (id) { if (!seen[id]) { padEls[id].remove(); delete padEls[id]; } });
  }
  function setCtl(key, icon, outlined, label, on, red, disabled, star) {
    var b = $('[data-c="' + key + '"]'), i = $('.mi', b);
    if (i.textContent !== icon) i.textContent = icon; i.classList.toggle('o', !!outlined);
    $('.dp-cl', b).textContent = label; b.className = 'dp-c' + (on ? ' on' : '') + (red ? ' red' : ''); b.disabled = !!disabled; $('.dp-star', b).hidden = !star;
  }
  function paint() {
    var allEmpty = pads.every(isEmpty), atLimit = !pro() && pads.length >= FREE, sel = seqSel >= 0 && seqSel < pads.length ? pads[seqSel] : null, selSound = !!sel && !isEmpty(sel);
    root.classList.toggle('removing', removeMode);
    setCtl('grid', 'grid_on', 1, 'Beat grid', seqVisible);
    setCtl('rec', recording ? 'stop' : 'fiber_manual_record', 0, recording ? 'Stop' : 'Record', recording, true);
    setCtl('add', 'add', 0, 'Add pad', false, false, recording, atLimit);
    setCtl('remove', removeMode ? 'check' : 'remove', 0, removeMode ? 'Done' : 'Remove pad', removeMode, false, recording);
    setCtl('stop', 'stop_circle', 1, 'Stop All', false, false, !(anyPlaying() || seqOn));
    var hint = removeMode ? [L.hintRemove, 'remove_circle', 1] : recording ? [L.hintRec, 'fiber_manual_record', 0] : seqVisible ? [L.hintSeq, 'grid_on', 1] : allEmpty ? [L.hintEmpty, 'add_circle', 1] : [L.hintPlay, 'touch_app', 1];
    var hEl = $('.dp-hint'); hEl.hidden = !!busy; $('span', hEl).textContent = hint[0]; $('.mi', hEl).textContent = hint[1]; $('.mi', hEl).classList.toggle('o', !!hint[2]);
    $('.dp-beat').hidden = !seqVisible; $('.dp-main').classList.toggle('seq', seqVisible);
    if (seqVisible) {
      $('.dp-bh').classList.toggle('none', !selSound); $('.dp-dot').hidden = !selSound; if (selSound) $('.dp-dot').style.background = sel.color;
      $('[data-ptitle]').textContent = selSound ? padTitle(sel) : L.noSound;
      $('[data-a="clear"]').disabled = !(selSound && hasSteps(sel));
      var sb = $('[data-a="seq"]'), si = $('.mi', sb), sn = seqOn ? 'stop' : 'play_arrow'; if (si.textContent !== sn) si.textContent = sn; sb.setAttribute('aria-label', seqOn ? 'Stop' : 'Play');
      $$('[data-bpm]', bpmsEl).forEach(function (b) { var on = +b.getAttribute('data-bpm') === bpm; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
      gridEl.classList.toggle('off', !selSound); gridEl.style.setProperty('--pc', sel ? (sel.color || '#2A2A2A') : '#5DB3E3');
      for (var k = 0; k < STEPS; k++) gridEl.children[k].classList.toggle('on', !!(sel && sel.steps[k]));
    }
    var note = $('.dp-note'); note.hidden = !(atLimit && !recording && !busy); $('span', note).textContent = FREE + ' pads are free. More pads need VoxBox Pro.';
    $('.dp-rec').hidden = !recording;
    $('[data-a="example"]').hidden = !allEmpty || recording;
    $('.dp-idle').hidden = !!panelPad;
    paintPads(); drawHead(); paintPanel();
  }

  // ── input ──
  root.addEventListener('click', function (e) {
    var c = e.target.closest('[data-c]');
    if (c && !c.disabled) {
      ac().resume(); var k = c.getAttribute('data-c');
      if (k === 'grid') toggleSequencer(); else if (k === 'rec') { if (recording) stopRecording(); else startRecording(); }
      else if (k === 'add') addPad(); else if (k === 'remove') toggleRemoveMode(); else if (k === 'stop') stopAll();
      paint(); return;
    }
    var a = e.target.closest('[data-a]'); if (a && !a.disabled) {
      ac().resume(); var w = a.getAttribute('data-a');
      if (w === 'example') example(); else if (w === 'recstop') stopRecording();
      else if (w === 'seq') { if (seqOn) seqStop(); else seqPlay(); }
      else if (w === 'clear') { if (seqSel >= 0 && pads[seqSel]) pads[seqSel].steps = pads[seqSel].steps.map(function () { return false; }); }
      paint(); return;
    }
    var st = e.target.closest('[data-k]'); if (st) { var sp = pads[seqSel]; if (sp && !isEmpty(sp)) { var q = +st.getAttribute('data-k'); sp.steps[q] = !sp.steps[q]; paint(); } return; }
    var bp = e.target.closest('[data-bpm]'); if (bp) { setBpm(+bp.getAttribute('data-bpm')); paint(); }
  });
  bpmsEl.addEventListener('wheel', function (e) { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { bpmsEl.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
  var ptr = {}, skip = null, lastType = '';
  function padOf(t) { var b = t.closest && t.closest('.dp-pad'); if (!b) return null; var id = +b.getAttribute('data-id'); for (var i = 0; i < pads.length; i++) if (pads[i].id === id) return pads[i]; return null; }
  padsEl.addEventListener('pointerdown', function (e) {
    lastType = e.pointerType; var p = padOf(e.target); if (!p || e.button > 0 || removeMode) return;
    var r = { pad: p, x: e.clientX, y: e.clientY, long: false }; ptr[e.pointerId] = r;
    r.t = setTimeout(function () { r.long = true; padLong(p); }, 500);
    padDown(p);
  });
  function ptrEnd(e) { var r = ptr[e.pointerId]; if (!r) return; clearTimeout(r.t); delete ptr[e.pointerId]; if (r.long) skip = { pad: r.pad, until: Date.now() + 400 }; padUp(r.pad); }
  window.addEventListener('pointerup', ptrEnd); window.addEventListener('pointercancel', ptrEnd);
  window.addEventListener('pointermove', function (e) { var r = ptr[e.pointerId]; if (r && Math.abs(e.clientX - r.x) + Math.abs(e.clientY - r.y) > 18) clearTimeout(r.t); });
  padsEl.addEventListener('click', function (e) {
    var p = padOf(e.target); if (!p) return;
    if (skip && skip.pad === p && Date.now() < skip.until) { skip = null; return; } skip = null;
    if (removeMode) padRemoveTap(p); else if (isEmpty(p)) emptyTap(p);
    paint();
  });
  padsEl.addEventListener('contextmenu', function (e) { var p = padOf(e.target); if (!p) return; e.preventDefault(); if (lastType === 'mouse' && !removeMode) padLong(p); });   // mouse: right click = hold
  var held = {};
  function typing(e) { return /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.isContentEditable; }
  document.addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey || typing(e)) return;
    if (e.key === 'Escape') { if (recording || dlgs.length || !chEl.hidden || panelPad || removeMode) { back(); paint(); } return; }
    if (busy || dlgs.length || !chEl.hidden) return;
    if (e.key === ' ') { if (!seqVisible) return; e.preventDefault(); if (e.repeat) return; ac().resume(); if (seqOn) seqStop(); else seqPlay(); paint(); return; }
    var i = KEYS.indexOf(e.key.toLowerCase()); if (i < 0 || i >= pads.length || e.repeat || removeMode) return;
    held[e.key.toLowerCase()] = pads[i]; padDown(pads[i]);
  });
  document.addEventListener('keyup', function (e) { var k = e.key.toLowerCase(), p = held[k]; if (p) { delete held[k]; padUp(p); } });
  document.addEventListener('visibilitychange', function () { if (document.hidden) { if (recording) return; seqStop(); stopAllVoices(); paint(); } });   // app paused: sequencer and pads stop
  function fit() {
    var w = root.parentNode.clientWidth; desk = w >= 1000; root.classList.toggle('desk', desk);
    if (desk) { root.style.removeProperty('--s'); root.style.height = Math.max(500, window.innerHeight - (root.getBoundingClientRect().top + window.scrollY) - 12) + 'px'; }
    else { root.style.height = ''; root.style.setProperty('--s', Math.max(0.85, Math.min(1.25, root.clientWidth / 375)).toFixed(4)); }
    paint(); if (panelPlayer) panelPlayer.draw();
  }
  if (window.ResizeObserver) new ResizeObserver(fit).observe(root.parentNode); window.addEventListener('resize', fit);
  fit();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(paint);

  window.__dp = {
    state: function () { return { pads: pads.map(function (p, i) { return { i: i, id: p.id, empty: isEmpty(p), name: p.name, color: p.color, durMs: p.durMs, steps: p.steps.reduce(function (a, s, k) { if (s) a.push(k); return a; }, []) }; }), removeMode: removeMode, seqVisible: seqVisible, seqSel: seqSel, seqOn: seqOn, shown: shown, bpm: bpm, recording: recording, panel: panelPad ? pads.indexOf(panelPad) : -1, chooser: !chEl.hidden, dialogs: dlgs.length, busy: busy ? busy.msg : null, toast: lastToast, voices: voices.length, stepMs: stepSec() * 1000, time: now(), layout: (function () { var l = layoutPads(); return { size: l.size, cols: l.cols, rows: l.rows }; })() }; },
    down: function (i) { padDown(pads[i]); }, up: function (i) { padUp(pads[i]); },
    load: function (i, k) { return applyAudio(pads[i], kit(k), KIT[k][0], 'sounds_beats', true).then(function (r) { paint(); return r; }); },
    loadBuffer: function (i, buf, name) { return applyAudio(pads[i], Promise.resolve(buf), name, 'file', true).then(function (r) { paint(); return r; }); },
    example: function () { return example().then(paint); }, setSteps: function (i, ks) { pads[i].steps = pads[i].steps.map(function (_, k) { return ks.indexOf(k) >= 0; }); paint(); },
    seqLog: function () { return seqLog.slice(); }, clearLog: function () { seqLog = []; }, take: function () { return lastTake; }, renderTake: function (t) { return renderTake(t || lastTake); },
    lastBuf: function () { return lastBuf; }, lastFile: function () { return lastFile; }, master: out, ac: ac, paint: paint, back: back, kitNames: KIT.map(function (k) { return k[0]; })
  };
})();
