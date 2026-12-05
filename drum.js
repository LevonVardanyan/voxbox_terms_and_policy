// VoxBox online drum pad: the app's Drum Pad screen, adapted to the web. A row of round tools
// (Beat grid, Record, Change sounds, Stop all), coloured pads with their names, and the beat grid:
// tap a pad, then tap steps to build its beat. Sounds are made in the browser; nothing is uploaded.
(function () {
  var root = document.getElementById('drum'); if (!root || !window.VB) return;
  var $ = function (s) { return root.querySelector(s); };
  var ac = VB.ac, SR = 44100, STEPS = 32;
  var KEYS = ['1', '2', '3', '4', 'q', 'w', 'e', 'r', 'a', 's', 'd', 'f'];
  var COLOURS = ['#00ffff', '#00d4ff', '#ffff00', '#9000ff'];   // the app's pad colours

  // ── sound recipes: each is rendered once into a buffer ──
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
  var pads = KIT.map(function (k) { var st = []; for (var i = 0; i < STEPS; i++) st.push(false); return { name: k[0], buf: null, own: false, steps: st }; });
  var ready = null;
  function build() {
    return ready || (ready = Promise.all(KIT.map(function (k, i) {
      var o = new VB.OC(1, Math.floor(SR * k[1]), SR); k[2](o);
      return o.startRendering().then(function (b) { if (!pads[i].own) pads[i].buf = b; });
    })));
  }

  // ── state ──
  var mode = 'pads', cur = 0, bpm = 95, edit = false;
  var events = [], recording = false, playing = false, t0 = 0, live = [], timers = [];
  var seqOn = false, seqTimer = 0, nextT = 0, stepI = 0;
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
      if (mode === 'grid') { cur = i; paint(); }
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
  // beat grid: 32 steps (two bars of sixteenth notes), looping
  function stepDur() { return 60 / bpm / 4; }
  function anySteps() { return pads.some(function (p) { return p.steps.some(Boolean); }); }
  function sched() {
    while (nextT < now() + 0.12) {
      (function (k, at) {
        pads.forEach(function (p, i) { if (p.steps[k]) { fire(i, at); setTimeout(function () { flash(i); }, Math.max(0, (at - now()) * 1000)); } });
        setTimeout(function () { root.querySelectorAll('.stp').forEach(function (c, n) { c.classList.toggle('now', seqOn && n === k); }); }, Math.max(0, (at - now()) * 1000));
      })(stepI, nextT);
      nextT += stepDur(); stepI = (stepI + 1) % STEPS;
    }
  }
  function seqStart() { ac().resume(); build().then(function () { seqOn = true; stepI = 0; nextT = now() + 0.06; clearInterval(seqTimer); seqTimer = setInterval(sched, 25); paint(); }); }
  function seqStop() { seqOn = false; clearInterval(seqTimer); root.querySelectorAll('.stp.now').forEach(function (c) { c.classList.remove('now'); }); }
  function stopAll() { seqStop(); silence(); recording = false; }
  function fmt(s) { var m = Math.floor(s / 60), r = s - m * 60; return m + ':' + (r < 10 ? '0' : '') + r.toFixed(1); }

  // ── screen ──
  function paint() {
    root.classList.toggle('recording', recording); root.classList.toggle('grid', mode === 'grid'); root.classList.toggle('editing', edit);
    var has = mode === 'grid' ? anySteps() : events.length > 0; root.classList.toggle('has', has);
    $('[data-t="grid"]').classList.toggle('on', mode === 'grid'); $('[data-t="rec"]').classList.toggle('on', recording); $('[data-t="edit"]').classList.toggle('on', edit);
    $('[data-t="rec"] span:last-child').textContent = recording ? 'Stop' : 'Record';
    $('[data-t="stop"]').disabled = !(seqOn || playing || recording || live.length);
    $('[data-info]').textContent = edit ? 'Tap a pad to put your own sound on it.' : mode === 'grid' ? 'Tap a pad, then tap steps to build its beat.' : recording ? (events.length ? events.length + ' hits recorded. Tap Stop when you are done.' : 'Tap the pads. Recording starts with your first hit.') : 'Tap pads to play, or press the key shown on a pad.';
    root.querySelectorAll('.pad').forEach(function (el, i) { el.classList.toggle('cur', mode === 'grid' && i === cur); });
    $('[data-pname]').textContent = pads[cur].name; $('.sq-dot').style.background = COLOURS[cur % COLOURS.length];
    root.querySelectorAll('.stp').forEach(function (c, n) { c.classList.toggle('on', pads[cur].steps[n]); c.style.setProperty('--pc', COLOURS[cur % COLOURS.length]); });
    root.querySelectorAll('[data-bpm]').forEach(function (b) { b.classList.toggle('on', +b.getAttribute('data-bpm') === bpm); });
    $('[data-seq]').classList.toggle('on', seqOn); $('[data-clearsteps]').disabled = !pads[cur].steps.some(Boolean);
    $('[data-playtake]').hidden = mode === 'grid' || !events.length; $('[data-clear]').hidden = mode === 'grid' || !events.length;
    $('[data-playtake] span').textContent = playing ? 'Stop' : 'Play recording';
    $('[data-what]').textContent = mode === 'grid' ? 'Saves the beat grid, played four times.' : events.length ? 'Saves your recording: ' + events.length + ' hits, ' + fmt(length() + 0.5) + '.' : '';
  }
  function render() {
    var list = [];
    if (mode === 'grid') { var d = stepDur(); for (var r = 0; r < 4; r++) pads.forEach(function (p, i) { p.steps.forEach(function (on, k) { if (on) list.push({ p: i, t: (r * STEPS + k) * d }); }); }); }
    else list = events;
    var tail = list.reduce(function (m, e) { return Math.max(m, e.t + pads[e.p].buf.duration); }, 0);
    if (mode === 'grid') tail = Math.max(tail, 4 * STEPS * stepDur());
    var o = new VB.OC(2, Math.ceil(SR * (tail + 0.1)), SR);
    list.forEach(function (e) { var s = o.createBufferSource(); s.buffer = pads[e.p].buf; s.connect(o.destination); s.start(e.t); });
    return o.startRendering();
  }
  function save(format) {
    stopAll(); paint(); var st = $('[data-status]'); st.textContent = 'Saving…';
    build().then(render).then(function (b) { return format === 'wav' ? VB.wav(b) : VB.mp3(b, function (p) { st.textContent = 'Saving… ' + Math.round(p * 100) + '%'; }); }).then(function (blob) {
      var a = $('[data-dl]'); a.href = URL.createObjectURL(blob); a.download = 'my-beat-voxbox.' + format; a.textContent = a.download + ' · ' + (blob.size / 1024).toFixed(0) + ' KB'; a.hidden = false; st.textContent = 'Saved'; a.click();
    }).catch(function () { st.textContent = 'Saving failed. Try WAV.'; });
  }

  var grid = $('.pads'), file = $('input[type=file]'), target = -1, sq = $('.sq-steps');
  pads.forEach(function (p, i) {
    var b = document.createElement('button'); b.className = 'pad'; b.setAttribute('data-pad', i); b.style.setProperty('--pc', COLOURS[i % COLOURS.length]);
    b.innerHTML = '<kbd>' + KEYS[i].toUpperCase() + '</kbd><i class="ms">upload_file</i><b></b>'; b.querySelector('b').textContent = p.name; grid.appendChild(b);
  });
  for (var n = 0; n < STEPS; n++) { var c = document.createElement('button'); c.className = 'stp' + (n % 4 === 0 ? ' beat' : ''); c.setAttribute('data-step', n); c.setAttribute('aria-label', 'Step ' + (n + 1)); sq.appendChild(c); }
  $('.sq-bpm').innerHTML = '<span>BPM</span>' + [70, 80, 90, 95, 100, 110, 120, 130, 140, 160].map(function (v) { return '<button data-bpm="' + v + '">' + v + '</button>'; }).join('');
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
      root.querySelectorAll('.pad')[i].querySelector('b').textContent = pads[i].name; edit = false; paint(); fire(i); flash(i);
    }).catch(function () { $('[data-status]').textContent = 'This file could not be opened. Try an MP3 or WAV file.'; });
  });
  document.addEventListener('keydown', function (e) {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    var i = KEYS.indexOf(e.key.toLowerCase()); if (i >= 0 && !edit) hit(i);
  });
  root.addEventListener('click', function (e) {
    var t = e.target.closest('[data-t],[data-step],[data-bpm],[data-seq],[data-clearsteps],[data-playtake],[data-clear],[data-save]'); if (!t || t.disabled) return;
    ac().resume(); $('[data-status]').textContent = '';
    var k = t.getAttribute('data-t');
    if (k === 'grid') { mode = mode === 'grid' ? 'pads' : 'grid'; edit = false; if (mode === 'pads') seqStop(); else { recording = false; silence(); } }
    else if (k === 'rec') { if (recording) { recording = false; silence(); } else { mode = 'pads'; seqStop(); edit = false; build().then(function () { recording = true; if (events.length) playTake(); paint(); }); } }
    else if (k === 'edit') { edit = !edit; if (edit) stopAll(); }
    else if (k === 'stop') stopAll();
    else if (t.hasAttribute('data-step')) { var s = +t.getAttribute('data-step'); pads[cur].steps[s] = !pads[cur].steps[s]; if (pads[cur].steps[s] && !seqOn) build().then(function () { fire(cur); }); }
    else if (t.hasAttribute('data-bpm')) bpm = +t.getAttribute('data-bpm');
    else if (t.hasAttribute('data-seq')) { if (seqOn) seqStop(); else seqStart(); }
    else if (t.hasAttribute('data-clearsteps')) pads[cur].steps = pads[cur].steps.map(function () { return false; });
    else if (t.hasAttribute('data-playtake')) { if (playing) silence(); else build().then(function () { playTake(); paint(); }); }
    else if (t.hasAttribute('data-clear')) { silence(); recording = false; events = []; $('[data-dl]').hidden = true; }
    else if (t.hasAttribute('data-save')) return save(t.getAttribute('data-save'));
    paint();
  });
  paint();
  window.__drum = { hit: hit, events: function () { return events; }, render: function () { return build().then(render); }, pads: pads, build: build, state: function () { return { mode: mode, cur: cur, bpm: bpm, seqOn: seqOn, recording: recording }; } };
})();
