// VoxBox online tools: everything runs in the visitor's browser (Web Audio).
// Files are never uploaded. One engine, one page per tool (data-tool on #lab).
(function () {
  var root = document.getElementById('lab'); if (!root) return;
  var tool = root.getAttribute('data-tool');
  var $ = function (s) { return root.querySelector(s); };
  var AC = window.AudioContext || window.webkitAudioContext;
  var ctx = null; function ac() { return ctx || (ctx = new AC()); }
  var buf = null, name = 'audio', src = null, playing = false;
  var st = { start: 0, end: 1, gain: 1, fadeIn: false, fadeOut: false, rate: 1, format: 'mp3' };

  // ── audio maths ──
  function make(ch, len, rate) { return ac().createBuffer(ch, Math.max(1, len), rate); }
  function slice(b, a, z) {
    var s = Math.floor(a * b.length), e = Math.max(s + 1, Math.floor(z * b.length)), o = make(b.numberOfChannels, e - s, b.sampleRate);
    for (var c = 0; c < b.numberOfChannels; c++) o.getChannelData(c).set(b.getChannelData(c).subarray(s, e));
    return o;
  }
  function gain(b, g, fi, fo) {
    var o = make(b.numberOfChannels, b.length, b.sampleRate), f = Math.min(b.length / 2, b.sampleRate * 2);
    for (var c = 0; c < b.numberOfChannels; c++) {
      var i = b.getChannelData(c), d = o.getChannelData(c);
      for (var n = 0; n < i.length; n++) {
        var k = g; if (fi && n < f) k *= n / f; if (fo && n > i.length - f) k *= (i.length - n) / f;
        var v = i[n] * k; d[n] = v > 1 ? 1 : v < -1 ? -1 : v;
      }
    }
    return o;
  }
  function reverse(b) {
    var o = make(b.numberOfChannels, b.length, b.sampleRate);
    for (var c = 0; c < b.numberOfChannels; c++) { var d = o.getChannelData(c); d.set(b.getChannelData(c)); Array.prototype.reverse.call(d); }
    return o;
  }
  function speed(b, r) {   // simple resample: faster is also higher, like a tape
    var len = Math.floor(b.length / r), o = make(b.numberOfChannels, len, b.sampleRate);
    for (var c = 0; c < b.numberOfChannels; c++) {
      var i = b.getChannelData(c), d = o.getChannelData(c);
      for (var n = 0; n < len; n++) { var p = n * r, k = Math.floor(p), t = p - k; d[n] = (i[k] || 0) * (1 - t) + (i[k + 1] || 0) * t; }
    }
    return o;
  }
  function result() {
    if (!buf) return null;
    if (tool === 'trim') return slice(buf, st.start, st.end);
    if (tool === 'volume') return gain(buf, st.gain, st.fadeIn, st.fadeOut);
    if (tool === 'speed') return speed(buf, st.rate);
    if (tool === 'reverse') return reverse(buf);
    return buf;
  }
  function i16(f) { var o = new Int16Array(f.length); for (var n = 0; n < f.length; n++) { var v = Math.max(-1, Math.min(1, f[n])); o[n] = v < 0 ? v * 32768 : v * 32767; } return o; }
  function wav(b) {
    var ch = Math.min(2, b.numberOfChannels), len = b.length * ch * 2, v = new DataView(new ArrayBuffer(44 + len));
    function w(o, s) { for (var i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); }
    w(0, 'RIFF'); v.setUint32(4, 36 + len, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
    v.setUint32(24, b.sampleRate, true); v.setUint32(28, b.sampleRate * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, len, true);
    var chans = []; for (var c = 0; c < ch; c++) chans.push(i16(b.getChannelData(c)));
    var o = 44; for (var n = 0; n < b.length; n++) for (c = 0; c < ch; c++) { v.setInt16(o, chans[c][n], true); o += 2; }
    return Promise.resolve(new Blob([v], { type: 'audio/wav' }));
  }
  function loadLame() {
    return new Promise(function (ok, no) {
      if (window.lamejs) return ok();
      var s = document.createElement('script'); s.src = '/vendor/lame.min.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s);
    });
  }
  function mp3(b, onp) {
    return loadLame().then(function () {
      var ch = Math.min(2, b.numberOfChannels), enc = new lamejs.Mp3Encoder(ch, b.sampleRate, 160);
      var L = i16(b.getChannelData(0)), R = ch > 1 ? i16(b.getChannelData(1)) : null, out = [], pos = 0, step = 1152 * 40;
      return new Promise(function (ok) {
        (function go() {
          var end = Math.min(L.length, pos + step);
          var d = R ? enc.encodeBuffer(L.subarray(pos, end), R.subarray(pos, end)) : enc.encodeBuffer(L.subarray(pos, end));
          if (d.length) out.push(new Uint8Array(d));
          pos = end; if (onp) onp(pos / L.length);
          if (pos < L.length) setTimeout(go, 0); else { var f = enc.flush(); if (f.length) out.push(new Uint8Array(f)); ok(new Blob(out, { type: 'audio/mpeg' })); }
        })();
      });
    });
  }

  // ── screen ──
  function fmt(s) { var m = Math.floor(s / 60), r = s - m * 60; return m + ':' + (r < 10 ? '0' : '') + r.toFixed(1); }
  function draw() {
    var cv = $('canvas'); if (!cv || !buf) return;
    var w = cv.width = cv.clientWidth * 2, h = cv.height = cv.clientHeight * 2, g = cv.getContext('2d'), d = buf.getChannelData(0), per = Math.max(1, Math.floor(d.length / (w / 4)));
    g.clearRect(0, 0, w, h);
    for (var x = 0, i = 0; i < d.length; i += per, x += 4) {
      var m = 0; for (var k = 0; k < per; k += 8) { var v = Math.abs(d[i + k] || 0); if (v > m) m = v; }
      var inSel = tool !== 'trim' || (i / d.length >= st.start && i / d.length <= st.end);
      g.fillStyle = inSel ? '#5db3e3' : '#3a3a41'; var bh = Math.max(2, m * h * 0.9); g.fillRect(x, (h - bh) / 2, 2.5, bh);
    }
  }
  function info() {
    var r = buf ? (tool === 'trim' ? (st.end - st.start) * buf.duration : tool === 'speed' ? buf.duration / st.rate : buf.duration) : 0;
    var e = $('[data-len]'); if (e) e.textContent = fmt(r);
    var a = $('[data-start]'), z = $('[data-end]'); if (a && buf) { a.textContent = fmt(st.start * buf.duration); z.textContent = fmt(st.end * buf.duration); }
    var gv = $('[data-gain]'); if (gv) gv.textContent = Math.round(st.gain * 100) + '%';
    var rv = $('[data-rate]'); if (rv) rv.textContent = st.rate.toFixed(2).replace(/0$/, '') + '×';
  }
  function stop() { if (src) { try { src.stop(); } catch (e) {} src = null; } playing = false; var b = $('[data-play]'); if (b) b.classList.remove('on'); }
  function play() {
    if (playing) return stop();
    var r = result(); if (!r) return;
    ac().resume(); src = ac().createBufferSource(); src.buffer = r; src.connect(ac().destination); src.onended = stop; src.start(); playing = true; $('[data-play]').classList.add('on');
  }
  function show(state) { root.setAttribute('data-state', state); }
  function loaded(b, n) {
    buf = b; name = (n || 'audio').replace(/\.[^.]+$/, ''); st.start = 0; st.end = 1;
    $('[data-name]').textContent = n || 'Recording'; $('[data-dur]').textContent = fmt(b.duration);
    var a = $('input[data-k="start"]'), z = $('input[data-k="end"]'); if (a) { a.value = 0; z.value = 1000; }
    show('ready'); draw(); info();
  }
  function open(file) {
    if (!file) return; stop(); show('loading'); $('[data-msg]').textContent = 'Opening ' + file.name + '…';
    file.arrayBuffer().then(function (ab) { return new Promise(function (ok, no) { ac().decodeAudioData(ab, ok, no); }); })
      .then(function (b) { loaded(b, file.name); })
      .catch(function () { show('empty'); $('[data-err]').textContent = 'This file could not be opened. Try an MP3, WAV, M4A or MP4 file.'; });
  }
  function save() {
    var r = result(); if (!r) return; stop(); show('saving');
    var pr = $('[data-prog]'); pr.textContent = '0%';
    var job = st.format === 'wav' ? wav(r) : mp3(r, function (p) { pr.textContent = Math.round(p * 100) + '%'; });
    job.then(function (blob) {
      var url = URL.createObjectURL(blob), a = $('[data-dl]');
      a.href = url; a.download = name + '-voxbox.' + st.format; a.querySelector('span').textContent = a.download + ' · ' + (blob.size / 1048576).toFixed(1) + ' MB';
      show('done'); a.click();
    }).catch(function () { show('ready'); alert('Saving failed. Try WAV.'); });
  }

  // file input, drop
  var input = $('input[type=file]');
  if (input) {
    input.addEventListener('change', function () { open(input.files[0]); });
    var dz = $('.drop');
    ['dragover', 'dragenter'].forEach(function (e) { dz.addEventListener(e, function (ev) { ev.preventDefault(); dz.classList.add('over'); }); });
    ['dragleave', 'drop'].forEach(function (e) { dz.addEventListener(e, function (ev) { ev.preventDefault(); dz.classList.remove('over'); }); });
    dz.addEventListener('drop', function (ev) { open(ev.dataTransfer.files[0]); });
  }
  root.addEventListener('click', function (e) {
    var t = e.target.closest('[data-play],[data-save],[data-again],[data-fmt],[data-rec],[data-toggle]'); if (!t) return;
    if (t.hasAttribute('data-play')) play();
    else if (t.hasAttribute('data-save')) save();
    else if (t.hasAttribute('data-again')) { stop(); buf = null; if (input) input.value = ''; show('empty'); }
    else if (t.hasAttribute('data-fmt')) { st.format = t.getAttribute('data-fmt'); root.querySelectorAll('[data-fmt]').forEach(function (b) { b.classList.toggle('on', b === t); }); }
    else if (t.hasAttribute('data-toggle')) { var k = t.getAttribute('data-toggle'); st[k] = !st[k]; t.classList.toggle('on', st[k]); stop(); }
    else if (t.hasAttribute('data-rec')) rec();
  });
  root.addEventListener('input', function (e) {
    var k = e.target.getAttribute('data-k'); if (!k) return; var v = +e.target.value; stop();
    if (k === 'start') { st.start = Math.min(v / 1000, st.end - 0.005); e.target.value = st.start * 1000; draw(); }
    if (k === 'end') { st.end = Math.max(v / 1000, st.start + 0.005); e.target.value = st.end * 1000; draw(); }
    if (k === 'gain') st.gain = v / 100;
    if (k === 'rate') st.rate = v / 100;
    info();
  });
  window.addEventListener('resize', draw);

  // ── recorder ──
  var mr = null, chunks = [], t0 = 0, tick = 0;
  function rec() {
    if (mr && mr.state === 'recording') { mr.stop(); return; }
    if (!navigator.mediaDevices || !window.MediaRecorder) { $('[data-err]').textContent = 'This browser cannot record. Use the VoxBox app.'; return; }
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      chunks = []; mr = new MediaRecorder(stream);
      mr.ondataavailable = function (e) { if (e.data.size) chunks.push(e.data); };
      mr.onstop = function () {
        clearInterval(tick); stream.getTracks().forEach(function (t) { t.stop(); }); root.classList.remove('recording');
        var blob = new Blob(chunks, { type: mr.mimeType }); show('loading'); $('[data-msg]').textContent = 'Preparing your recording…';
        blob.arrayBuffer().then(function (ab) { return new Promise(function (ok, no) { ac().decodeAudioData(ab, ok, no); }); }).then(function (b) { loaded(b, 'Recording'); })
          .catch(function () { show('empty'); $('[data-err]').textContent = 'The recording could not be read in this browser.'; });
      };
      mr.start(); t0 = Date.now(); root.classList.add('recording');
      tick = setInterval(function () { $('[data-timer]').textContent = fmt((Date.now() - t0) / 1000); }, 100);
    }).catch(function () { $('[data-err]').textContent = 'Allow the microphone to record.'; });
  }

  // ── metronome ──
  if (tool === 'metronome') {
    var bpm = 120, beats = 4, on = false, next = 0, n = 0, timer = 0, taps = [];
    var out = $('[data-bpm]'), sl = $('input[data-m="bpm"]'), dots = $('.beats');
    function paint() { out.textContent = bpm; sl.value = bpm; dots.innerHTML = ''; for (var i = 0; i < beats; i++) dots.appendChild(document.createElement('i')); }
    function click(t, strong) { var o = ac().createOscillator(), g = ac().createGain(); o.frequency.value = strong ? 1500 : 1000; g.gain.setValueAtTime(0.6, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.06); o.connect(g); g.connect(ac().destination); o.start(t); o.stop(t + 0.07); }
    function sched() {
      while (next < ac().currentTime + 0.12) {
        (function (k, at) { click(at, k === 0); setTimeout(function () { dots.querySelectorAll('i').forEach(function (d, i) { d.classList.toggle('on', i === k); }); }, Math.max(0, (at - ac().currentTime) * 1000)); })(n % beats, next);
        next += 60 / bpm; n++;
      }
    }
    root.addEventListener('click', function (e) {
      var t = e.target.closest('[data-m]'); if (!t) return; var k = t.getAttribute('data-m');
      if (k === 'go') { on = !on; t.classList.toggle('on', on); t.querySelector('span').textContent = on ? 'Stop' : 'Start'; if (on) { ac().resume(); n = 0; next = ac().currentTime + 0.05; timer = setInterval(sched, 25); } else clearInterval(timer); }
      if (k === 'minus') bpm = Math.max(40, bpm - 1); if (k === 'plus') bpm = Math.min(240, bpm + 1);
      if (k === 'b-') beats = Math.max(1, beats - 1); if (k === 'b+') beats = Math.min(12, beats + 1);
      if (k === 'tap') { var now = performance.now(); taps = taps.filter(function (x) { return now - x < 2500; }); taps.push(now); if (taps.length > 1) bpm = Math.max(40, Math.min(240, Math.round(60000 / ((taps[taps.length - 1] - taps[0]) / (taps.length - 1))))); }
      $('[data-beats]').textContent = beats; paint();
    });
    sl.addEventListener('input', function () { bpm = +sl.value; out.textContent = bpm; });
    paint();
  }
  window.__lab = { open: open, state: st, save: save, result: result, loaded: loaded, ac: ac };
})();
