// VoxBox online drum pad: sounds are made in the browser (no sample files), nothing is uploaded.
(function () {
  var root = document.getElementById('drum'); if (!root || !window.VB) return;
  var $ = function (s) { return root.querySelector(s); };
  var ac = VB.ac, SR = 44100;
  var KEYS = ['1', '2', '3', '4', 'q', 'w', 'e', 'r', 'a', 's', 'd', 'f'];

  // ── sound recipes: each returns a node graph rendered once into a buffer ──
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
  var pads = KIT.map(function (k) { return { name: k[0], buf: null, own: false }; });
  var ready = null;
  function build() {
    return ready || (ready = Promise.all(KIT.map(function (k, i) {
      var o = new VB.OC(1, Math.floor(SR * k[1]), SR); k[2](o);
      return o.startRendering().then(function (b) { if (!pads[i].own) pads[i].buf = b; });
    })));
  }

  // ── play, record ──
  var events = [], recording = false, playing = false, t0 = 0, live = [], timers = [], edit = false;
  function now() { return ac().currentTime; }
  function fire(i, at) {
    var p = pads[i]; if (!p.buf) return;
    var s = ac().createBufferSource(); s.buffer = p.buf; s.connect(ac().destination); s.start(at || 0); live.push(s);
    s.onended = function () { var k = live.indexOf(s); if (k >= 0) live.splice(k, 1); };
  }
  function flash(i) { var el = root.querySelectorAll('.pad')[i]; el.classList.add('hit'); setTimeout(function () { el.classList.remove('hit'); }, 110); }
  function hit(i) {
    ac().resume();
    build().then(function () {
      fire(i); flash(i);
      if (recording) { if (!events.length && !playing) t0 = now(); events.push({ p: i, t: Math.max(0, now() - t0) }); paint(); }
    });
  }
  function length() { return events.reduce(function (m, e) { return Math.max(m, e.t); }, 0); }
  function silence() { live.slice().forEach(function (s) { try { s.stop(); } catch (e) {} }); timers.forEach(clearTimeout); timers = []; playing = false; }
  function playTake() {
    silence(); if (!events.length) return;
    playing = true; t0 = now() + 0.06;
    events.forEach(function (e) { fire(e.p, t0 + e.t); timers.push(setTimeout(function () { flash(e.p); }, (e.t + 0.06) * 1000)); });
    timers.push(setTimeout(function () { playing = false; paint(); }, (length() + 1.2) * 1000));
  }
  function fmt(s) { var m = Math.floor(s / 60), r = s - m * 60; return m + ':' + (r < 10 ? '0' : '') + r.toFixed(1); }
  function paint() {
    root.classList.toggle('recording', recording); root.classList.toggle('playing', playing && !recording); root.classList.toggle('has', events.length > 0); root.classList.toggle('editing', edit);
    $('[data-rec] span').textContent = recording ? 'Stop' : events.length ? 'Record more' : 'Record';
    $('[data-playtake] span').textContent = playing && !recording ? 'Stop' : 'Play';
    $('[data-info]').textContent = recording ? (events.length ? events.length + ' hits recorded' : 'Tap the pads. Recording starts with your first hit.') : events.length ? 'Your beat: ' + events.length + ' hits, ' + fmt(length() + 0.5) : 'Tap a pad, or press the key shown on it.';
    $('[data-edit]').classList.toggle('on', edit);
  }
  function render() {   // the take as one buffer
    var tail = events.reduce(function (m, e) { return Math.max(m, e.t + pads[e.p].buf.duration); }, 0);
    var o = new VB.OC(2, Math.ceil(SR * (tail + 0.1)), SR);
    events.forEach(function (e) { var s = o.createBufferSource(); s.buffer = pads[e.p].buf; s.connect(o.destination); s.start(e.t); });
    return o.startRendering();
  }
  function save(format) {
    if (!events.length) return; silence(); recording = false; paint();
    var st = $('[data-status]'); st.textContent = 'Saving…';
    render().then(function (b) { return format === 'wav' ? VB.wav(b) : VB.mp3(b, function (p) { st.textContent = 'Saving… ' + Math.round(p * 100) + '%'; }); }).then(function (blob) {
      var a = $('[data-dl]'); a.href = URL.createObjectURL(blob); a.download = 'my-beat-voxbox.' + format; a.textContent = a.download + ' · ' + (blob.size / 1024).toFixed(0) + ' KB'; a.hidden = false; st.textContent = 'Saved'; a.click();
    }).catch(function () { st.textContent = 'Saving failed. Try WAV.'; });
  }

  // ── screen ──
  var grid = $('.pads'), file = $('input[type=file]'), target = -1;
  pads.forEach(function (p, i) {
    var b = document.createElement('button'); b.className = 'pad'; b.setAttribute('data-pad', i);
    b.innerHTML = '<b></b><kbd>' + KEYS[i].toUpperCase() + '</kbd><i class="ms">upload_file</i>'; b.querySelector('b').textContent = p.name; grid.appendChild(b);
  });
  function press(e) {
    var b = e.target.closest('.pad'); if (!b) return; e.preventDefault();
    var i = +b.getAttribute('data-pad');
    if (edit) { target = i; file.click(); } else hit(i);
  }
  if (window.PointerEvent) grid.addEventListener('pointerdown', press); else grid.addEventListener('click', press);
  file.addEventListener('change', function () {
    var f = file.files[0]; file.value = ''; if (!f || target < 0) return; var i = target;
    f.arrayBuffer().then(function (ab) { return new Promise(function (ok, no) { ac().decodeAudioData(ab, ok, no); }); }).then(function (b) {
      pads[i].buf = b.duration > 10 ? VB.slice(b, 0, 10 / b.duration) : b; pads[i].own = true; pads[i].name = f.name.replace(/\.[^.]+$/, '').slice(0, 14);
      root.querySelectorAll('.pad')[i].querySelector('b').textContent = pads[i].name; root.querySelectorAll('.pad')[i].classList.add('own'); edit = false; paint(); fire(i); flash(i);
    }).catch(function () { $('[data-status]').textContent = 'This file could not be opened. Try an MP3 or WAV file.'; });
  });
  document.addEventListener('keydown', function (e) {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    var i = KEYS.indexOf(e.key.toLowerCase()); if (i >= 0 && !edit) hit(i);
  });
  root.addEventListener('click', function (e) {
    var t = e.target.closest('[data-rec],[data-playtake],[data-clear],[data-save],[data-edit]'); if (!t) return;
    ac().resume(); $('[data-status]').textContent = '';
    if (t.hasAttribute('data-rec')) {
      if (recording) { recording = false; silence(); }
      else build().then(function () { recording = true; edit = false; if (events.length) playTake(); paint(); });
    } else if (t.hasAttribute('data-playtake')) { if (playing) silence(); else { recording = false; build().then(function () { playTake(); paint(); }); } }
    else if (t.hasAttribute('data-clear')) { silence(); recording = false; events = []; $('[data-dl]').hidden = true; }
    else if (t.hasAttribute('data-save')) save(t.getAttribute('data-save'));
    else if (t.hasAttribute('data-edit')) { edit = !edit; if (edit) { recording = false; silence(); } }
    paint();
  });
  paint();
  window.__drum = { hit: hit, events: function () { return events; }, render: function () { return build().then(render); }, pads: pads, build: build };
})();
