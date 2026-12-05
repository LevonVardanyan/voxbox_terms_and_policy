// VoxBox online mixer: a small multitrack editor in the browser (Web Audio). Nothing is uploaded.
(function () {
  var root = document.getElementById('mixer'); if (!root || !window.VB) return;
  var $ = function (s) { return root.querySelector(s); };
  var ac = VB.ac, SR = 44100, LANE = 64;
  var bufs = {}, tracks = [], nid = 1, pps = 40, pos = 0, sel = { clip: 0, track: 0 };
  var playing = false, live = [], master = null, playAt = 0, playFrom = 0, raf = 0, hist = [], redo = [], recN = 0;
  var scroll = $('.mx-scroll'), inner = $('.mx-inner'), lanes = $('.mx-lanes'), heads = $('.mx-heads'), ruler = $('.mx-ruler'), head = $('.mx-playhead'), panel = $('.mx-panel');

  // ── data ──
  function fmt(s) { var m = Math.floor(s / 60), r = s - m * 60; return m + ':' + (r < 10 ? '0' : '') + r.toFixed(1); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function addBuf(b, name) {
    var id = nid++, d = b.getChannelData(0), per = Math.floor(b.sampleRate / 200), n = Math.ceil(d.length / per), pk = new Float32Array(n);
    for (var i = 0; i < n; i++) { var m = 0; for (var k = i * per, e = Math.min(d.length, k + per); k < e; k += 4) { var v = d[k] < 0 ? -d[k] : d[k]; if (v > m) m = v; } pk[i] = m; }
    bufs[id] = { buf: b, name: name, peaks: pk }; return id;
  }
  function track(name) { var t = { id: nid++, name: name, vol: 1, mute: false, solo: false, clips: [] }; tracks.push(t); return t; }
  function clipOf(id) { for (var i = 0; i < tracks.length; i++) for (var k = 0; k < tracks[i].clips.length; k++) if (tracks[i].clips[k].id === id) return { t: tracks[i], c: tracks[i].clips[k], i: k }; return null; }
  function trackOf(id) { for (var i = 0; i < tracks.length; i++) if (tracks[i].id === id) return tracks[i]; return null; }
  function end() { var m = 0; tracks.forEach(function (t) { t.clips.forEach(function (c) { m = Math.max(m, c.start + c.dur); }); }); return m; }
  function count() { var n = 0; tracks.forEach(function (t) { n += t.clips.length; }); return n; }
  function snap() { return JSON.stringify({ tracks: tracks, sel: sel }); }
  function mark() { hist.push(snap()); if (hist.length > 60) hist.shift(); redo = []; }
  function restore(s) { var o = JSON.parse(s); tracks = o.tracks; sel = o.sel; changed(); }
  function undo() { if (!hist.length) return; redo.push(snap()); restore(hist.pop()); }
  function redoIt() { if (!redo.length) return; hist.push(snap()); restore(redo.pop()); }

  // ── sound: the same graph plays live and renders the file ──
  function graph(c, from, dest, t0) {
    var out = [], anySolo = tracks.some(function (t) { return t.solo; });
    tracks.forEach(function (t) {
      if (t.mute || (anySolo && !t.solo)) return;
      var tg = c.createGain(); tg.gain.value = t.vol; tg.connect(dest);
      t.clips.forEach(function (k) {
        var e = k.start + k.dur; if (e <= from + 0.001) return;
        var b = bufs[k.buf].buf, begin = Math.max(from, k.start), s = c.createBufferSource(), g = c.createGain(), F = Math.min(1.5, k.dur / 2), at = function (x) { return t0 + (x - from); };
        function level(x) { var v = k.gain; if (k.fi && x < k.start + F) v *= (x - k.start) / F; if (k.fo && x > e - F) v *= (e - x) / F; return Math.max(0, v); }
        s.buffer = b; s.connect(g); g.connect(tg);
        g.gain.setValueAtTime(level(begin), at(begin));
        if (k.fi && begin < k.start + F) g.gain.linearRampToValueAtTime(k.gain, at(k.start + F));
        if (k.fo) { if (begin < e - F) g.gain.setValueAtTime(k.gain, at(e - F)); g.gain.linearRampToValueAtTime(0, at(e)); }
        s.start(at(begin), k.off + (begin - k.start), e - begin); out.push(s);
      });
    });
    return out;
  }
  function halt() { live.forEach(function (s) { try { s.stop(); } catch (e) {} }); live = []; if (master) { master.disconnect(); master = null; } cancelAnimationFrame(raf); }
  function play() {
    halt(); if (pos >= end() - 0.02) pos = 0;
    ac().resume(); master = ac().createGain(); master.connect(ac().destination);
    playFrom = pos; playAt = ac().currentTime + 0.05; live = graph(ac(), pos, master, playAt); playing = true; tick(); paintTop();
  }
  function pause() { halt(); playing = false; paintTop(); }
  function tick() {
    pos = Math.max(playFrom, playFrom + ac().currentTime - playAt);
    if (pos >= end() && !rec) { pos = end(); pause(); placeHead(); return; }
    placeHead(true); raf = requestAnimationFrame(tick);
  }
  function seek(t) { pos = Math.max(0, t); if (playing) play(); placeHead(); paintPanel(); }
  function renderMix() { var c = new VB.OC(2, Math.ceil(SR * (end() + 0.05)), SR); graph(c, 0, c.destination, 0); return c.startRendering(); }

  // ── screen ──
  function wave(cv, k, w) {
    var W = cv.width = Math.max(1, Math.min(3000, Math.round(w))), H = cv.height = LANE - 8, g = cv.getContext('2d'), pk = bufs[k.buf].peaks, a = k.off * 200, n = k.dur * 200;
    g.fillStyle = 'rgba(255,255,255,.85)';
    for (var x = 0; x < W; x += 2) { var i0 = Math.floor(a + n * x / W), i1 = Math.max(i0 + 1, Math.floor(a + n * (x + 2) / W)), m = 0; for (var i = i0; i < i1; i++) if (pk[i] > m) m = pk[i]; var h = Math.max(1.5, m * k.gain * (H - 6)); g.fillRect(x, (H - h) / 2, 1.2, h); }
  }
  function total() { return Math.max(end() + 20, scroll.clientWidth / pps); }
  function draw() {
    root.setAttribute('data-state', tracks.length ? 'main' : 'empty');
    var T = total(), W = Math.ceil(T * pps); inner.style.width = W + 'px';
    var steps = [1, 2, 5, 10, 15, 30, 60, 120], st = steps[steps.length - 1]; for (var i = 0; i < steps.length; i++) if (steps[i] * pps >= 70) { st = steps[i]; break; }
    var r = ''; for (var t = 0; t <= T; t += st) r += '<span style="left:' + t * pps + 'px">' + (t >= 60 ? Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2) : t + 's') + '</span>'; ruler.innerHTML = r;
    var H = '<div class="mx-corner"></div>', L = '';
    tracks.forEach(function (t) {
      H += '<div class="mx-th' + (sel.track === t.id ? ' sel' : '') + '" data-track="' + t.id + '"><b>' + esc(t.name) + '</b><span><button class="tb' + (t.mute ? ' on' : '') + '" data-mute="' + t.id + '" aria-label="Mute">M</button><button class="tb' + (t.solo ? ' on solo' : '') + '" data-solo="' + t.id + '" aria-label="Solo">S</button></span></div>';
      L += '<div class="mx-lane' + (t.mute ? ' muted' : '') + '" data-track="' + t.id + '">' + t.clips.map(function (k) {
        return '<div class="clip' + (sel.clip === k.id ? ' sel' : '') + '" data-clip="' + k.id + '" style="left:' + k.start * pps + 'px;width:' + Math.max(4, k.dur * pps) + 'px"><canvas></canvas><b>' + esc(bufs[k.buf].name) + '</b><i class="hl"></i><i class="hr"></i></div>';
      }).join('') + '</div>';
    });
    heads.innerHTML = H; lanes.innerHTML = L;
    lanes.querySelectorAll('.clip').forEach(function (el) { var k = clipOf(+el.getAttribute('data-clip')).c; wave(el.querySelector('canvas'), k, k.dur * pps); });
    head.style.height = (28 + tracks.length * (LANE + 6)) + 'px';
    placeHead(); paintTop(); paintPanel();
  }
  function placeHead(follow) {
    head.style.transform = 'translateX(' + pos * pps + 'px)'; $('[data-time]').textContent = fmt(pos);
    if (follow) { var x = pos * pps; if (x > scroll.scrollLeft + scroll.clientWidth - 30 || x < scroll.scrollLeft) scroll.scrollLeft = Math.max(0, x - 40); }
  }
  function paintTop() {
    $('[data-play]').classList.toggle('on', playing); $('[data-undo]').disabled = !hist.length; $('[data-redo]').disabled = !redo.length;
    $('[data-len]').textContent = fmt(end()); root.classList.toggle('recording', !!rec);
  }
  function paintPanel() {
    var x = sel.clip && clipOf(sel.clip), h = '';
    if (x) {
      var k = x.c, can = pos > k.start + 0.05 && pos < k.start + k.dur - 0.05;
      h = '<div class="pn-h"><b>' + esc(bufs[k.buf].name) + '</b><span>' + fmt(k.dur) + '</span></div><div class="pn-row">' +
        '<button class="chip" data-act="split"' + (can ? '' : ' disabled') + '><i class="ms">content_cut</i>Split</button><button class="chip" data-act="dup"><i class="ms">content_copy</i>Copy</button><button class="chip" data-act="del"><i class="ms">delete</i>Delete</button>' +
        '<button class="chip' + (k.fi ? ' on' : '') + '" data-act="fi">Fade in</button><button class="chip' + (k.fo ? ' on' : '') + '" data-act="fo">Fade out</button></div>' +
        (can ? '' : '<p class="small">To split, move the white line onto this clip.</p>') +
        '<div class="ctl"><div class="ctl-h"><b>Clip volume</b><span data-cv>' + Math.round(k.gain * 100) + '%</span></div><input type="range" min="0" max="200" value="' + Math.round(k.gain * 100) + '" data-clipvol aria-label="Clip volume"></div>';
    } else {
      var t = sel.track && trackOf(sel.track);
      if (t) h = '<div class="pn-h"><input class="tname" value="' + esc(t.name) + '" maxlength="24" aria-label="Track name"><button class="chip" data-act="deltrack"><i class="ms">delete</i>Delete track</button></div>' +
        '<div class="ctl"><div class="ctl-h"><b>Track volume</b><span data-tv>' + Math.round(t.vol * 100) + '%</span></div><input type="range" min="0" max="150" value="' + Math.round(t.vol * 100) + '" data-trackvol aria-label="Track volume"></div>';
      else h = '<p class="small">Tap a clip to move, cut or fade it. Tap a track name for its volume.</p>';
    }
    panel.innerHTML = h;
  }
  function changed() { draw(); if (playing) play(); }

  // ── adding sound ──
  function status(s) { $('[data-status]').textContent = s || ''; }
  function addClip(b, name, at, t) {
    var id = addBuf(b, name); t = t || track(name);
    var k = { id: nid++, buf: id, start: at || 0, off: 0, dur: b.duration, gain: 1, fi: false, fo: false }; t.clips.push(k); sel = { clip: k.id, track: t.id }; return k;
  }
  function decode(ab) { return new Promise(function (ok, no) { ac().decodeAudioData(ab, ok, no); }); }
  function addFiles(files) {
    files = Array.prototype.slice.call(files || []); if (!files.length) return; status('Opening…'); var bad = 0, first = true;
    files.reduce(function (p, f) {
      return p.then(function () { return f.arrayBuffer().then(decode).then(function (b) { if (first) { mark(); first = false; } addClip(b, f.name.replace(/\.[^.]+$/, '').slice(0, 24), 0); draw(); }, function () { bad++; }); });
    }, Promise.resolve()).then(function () { status(bad ? bad + ' file' + (bad > 1 ? 's' : '') + ' could not be opened. Try MP3, WAV or M4A.' : ''); changed(); });
  }
  function demo() {
    status('Loading the demo song…');
    var parts = [['sp_vocals', 'Vocals'], ['sp_drums', 'Drums'], ['sp_bass', 'Bass'], ['sp_other', 'Other']];
    Promise.all(parts.map(function (p) { return fetch('/media/demo/' + p[0] + '.m4a').then(function (r) { return r.arrayBuffer(); }).then(decode); }))
      .then(function (bs) { mark(); bs.forEach(function (b, i) { addClip(b, parts[i][1], 0); }); sel = { clip: 0, track: 0 }; status(''); changed(); })
      .catch(function () { status('The demo could not be loaded.'); });
  }
  var rec = null;
  function record() {
    if (rec) { rec.mr.stop(); return; }
    if (!navigator.mediaDevices || !window.MediaRecorder) { status('This browser cannot record. Use the VoxBox app.'); return; }
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }).then(function (stream) {
      var chunks = [], mr = new MediaRecorder(stream), at = pos;
      mr.ondataavailable = function (e) { if (e.data.size) chunks.push(e.data); };
      mr.onstop = function () {
        stream.getTracks().forEach(function (t) { t.stop(); }); rec = null; pause(); status('Preparing your recording…');
        new Blob(chunks, { type: mr.mimeType }).arrayBuffer().then(decode).then(function (b) { mark(); addClip(b, 'Recording ' + (++recN), at); pos = at; status(''); changed(); }, function () { status('The recording could not be read in this browser.'); paintTop(); });
      };
      rec = { mr: mr }; mr.start(); root.setAttribute('data-state', 'main');
      if (count()) play(); else { playFrom = pos; playAt = ac().currentTime; playing = true; ac().resume(); tick(); }
      paintTop(); status(count() ? 'Recording. Use headphones so the music is not recorded again.' : 'Recording…');
    }).catch(function () { status('Allow the microphone to record.'); });
  }

  // ── clip actions ──
  function act(a) {
    var x = sel.clip && clipOf(sel.clip);
    if (a === 'deltrack') { mark(); tracks = tracks.filter(function (t) { return t.id !== sel.track; }); sel = { clip: 0, track: 0 }; return changed(); }
    if (!x) return; var k = x.c;
    if (a === 'split') {
      if (!(pos > k.start + 0.05 && pos < k.start + k.dur - 0.05)) return; mark();
      var d = pos - k.start, n = { id: nid++, buf: k.buf, start: pos, off: k.off + d, dur: k.dur - d, gain: k.gain, fi: false, fo: k.fo };
      k.dur = d; k.fo = false; x.t.clips.push(n); sel.clip = n.id;
    } else if (a === 'dup') { mark(); var c = JSON.parse(JSON.stringify(k)); c.id = nid++; c.start = k.start + k.dur; x.t.clips.push(c); sel.clip = c.id; }
    else if (a === 'del') { mark(); x.t.clips.splice(x.i, 1); sel.clip = 0; }
    else if (a === 'fi' || a === 'fo') { mark(); k[a] = !k[a]; }
    changed();
  }

  // ── pointer: move and trim clips, seek ──
  var drag = null, moved = false;
  function timeAt(e) { return (e.clientX - inner.getBoundingClientRect().left) / pps; }
  function snapTo(t, k) {
    var pts = [0, pos], best = t, lim = 8 / pps; tracks.forEach(function (tr) { tr.clips.forEach(function (c) { if (c.id !== k.id) { pts.push(c.start, c.start + c.dur); } }); });
    pts.forEach(function (p) { if (Math.abs(p - t) < lim) { best = p; lim = Math.abs(p - t); } if (Math.abs(p - (t + k.dur)) < lim) { best = p - k.dur; lim = Math.abs(p - (t + k.dur)); } });
    return Math.max(0, best);
  }
  inner.addEventListener('pointerdown', function (e) {
    var el = e.target.closest('.clip'); moved = false; if (!el) return;
    var id = +el.getAttribute('data-clip'), x = clipOf(id), wasSel = sel.clip === id;
    if (e.pointerType !== 'mouse' && !wasSel) return;           // touch: first tap selects, then drag
    if (!wasSel) { sel = { clip: id, track: x.t.id }; draw(); el = lanes.querySelector('[data-clip="' + id + '"]'); }
    var mode = e.target.classList.contains('hl') ? 'l' : e.target.classList.contains('hr') ? 'r' : 'm';
    drag = { id: id, el: el, mode: mode, x0: e.clientX, o: JSON.parse(JSON.stringify(x.c)), before: snap(), max: bufs[x.c.buf].buf.duration, pid: e.pointerId };
    try { inner.setPointerCapture(e.pointerId); } catch (err) {} e.preventDefault();
  });
  inner.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.pid) return; var d = (e.clientX - drag.x0) / pps, k = clipOf(drag.id).c, o = drag.o;
    if (Math.abs(e.clientX - drag.x0) > 3) moved = true; if (!moved) return;
    if (drag.mode === 'm') k.start = snapTo(o.start + d, k);
    else if (drag.mode === 'l') { var no = Math.min(o.off + o.dur - 0.05, Math.max(0, o.off + d, o.off - o.start)); k.off = no; k.start = o.start + (no - o.off); k.dur = o.dur - (no - o.off); }
    else k.dur = Math.min(drag.max - o.off, Math.max(0.05, o.dur + d));
    drag.el.style.left = k.start * pps + 'px'; drag.el.style.width = Math.max(4, k.dur * pps) + 'px';
    if (drag.mode === 'm') { var under = document.elementFromPoint(e.clientX, e.clientY), ln = under && under.closest('.mx-lane'); drag.lane = ln ? +ln.getAttribute('data-track') : 0; }
  });
  function drop(e) {
    if (!drag || e.pointerId !== drag.pid) return; var d = drag; drag = null;
    if (!moved) return;
    var x = clipOf(d.id);
    if (d.mode === 'm' && d.lane && d.lane !== x.t.id) { var to = trackOf(d.lane); x.t.clips.splice(x.i, 1); to.clips.push(x.c); sel.track = to.id; }
    hist.push(d.before); redo = []; changed();
  }
  inner.addEventListener('pointerup', drop); inner.addEventListener('pointercancel', drop);
  inner.addEventListener('click', function (e) {
    if (moved) { moved = false; return; }
    var el = e.target.closest('.clip');
    if (el) { var id = +el.getAttribute('data-clip'); sel = { clip: id, track: clipOf(id).t.id }; draw(); return; }
    var ln = e.target.closest('.mx-lane'); sel = { clip: 0, track: ln ? +ln.getAttribute('data-track') : sel.track }; seek(timeAt(e)); draw();
  });

  // ── buttons ──
  var file = $('input[type=file]');
  file.addEventListener('change', function () { addFiles(file.files); file.value = ''; });
  var dz = $('.drop');
  ['dragover', 'dragenter'].forEach(function (n) { root.addEventListener(n, function (ev) { ev.preventDefault(); dz.classList.add('over'); }); });
  ['dragleave', 'drop'].forEach(function (n) { root.addEventListener(n, function (ev) { ev.preventDefault(); dz.classList.remove('over'); }); });
  root.addEventListener('drop', function (ev) { addFiles(ev.dataTransfer.files); });
  root.addEventListener('click', function (e) {
    var t = e.target.closest('button,[data-add]'); if (!t || t.disabled) return;
    if (t.hasAttribute('data-add')) return file.click();
    if (t.hasAttribute('data-demo')) return demo();
    if (t.hasAttribute('data-rec')) return record();
    if (t.hasAttribute('data-play')) return playing ? pause() : play();
    if (t.hasAttribute('data-home')) return seek(0), scroll.scrollLeft = 0;
    if (t.hasAttribute('data-undo')) return undo();
    if (t.hasAttribute('data-redo')) return redoIt();
    if (t.hasAttribute('data-zoom')) { var mid = (scroll.scrollLeft + scroll.clientWidth / 2) / pps; pps = Math.max(4, Math.min(240, pps * (t.getAttribute('data-zoom') === 'in' ? 1.6 : 1 / 1.6))); draw(); scroll.scrollLeft = Math.max(0, mid * pps - scroll.clientWidth / 2); return; }
    if (t.hasAttribute('data-newtrack')) { mark(); var nt = track('Track ' + (tracks.length + 1)); sel = { clip: 0, track: nt.id }; return changed(); }
    if (t.hasAttribute('data-mute')) { mark(); var a = trackOf(+t.getAttribute('data-mute')); a.mute = !a.mute; return changed(); }
    if (t.hasAttribute('data-solo')) { mark(); var b = trackOf(+t.getAttribute('data-solo')); b.solo = !b.solo; return changed(); }
    if (t.hasAttribute('data-act')) return act(t.getAttribute('data-act'));
    if (t.hasAttribute('data-save')) return save(t.getAttribute('data-save'));
  });
  heads.addEventListener('click', function (e) { if (e.target.closest('button')) return; var th = e.target.closest('.mx-th'); if (th) { sel = { clip: 0, track: +th.getAttribute('data-track') }; draw(); } });
  var volMark = false;
  panel.addEventListener('input', function (e) {
    var v = +e.target.value;
    if (e.target.hasAttribute('data-clipvol')) { if (!volMark) { mark(); volMark = true; } clipOf(sel.clip).c.gain = v / 100; panel.querySelector('[data-cv]').textContent = v + '%'; }
    if (e.target.hasAttribute('data-trackvol')) { if (!volMark) { mark(); volMark = true; } trackOf(sel.track).vol = v / 100; panel.querySelector('[data-tv]').textContent = v + '%'; }
  });
  panel.addEventListener('change', function (e) {
    volMark = false;
    if (e.target.classList.contains('tname')) { mark(); trackOf(sel.track).name = e.target.value.trim() || 'Track'; }
    changed();
  });
  document.addEventListener('keydown', function (e) {
    if (/INPUT|TEXTAREA/.test(e.target.tagName) || !tracks.length) return;
    if (e.code === 'Space') { e.preventDefault(); playing ? pause() : play(); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && sel.clip) { e.preventDefault(); act('del'); }
    else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redoIt() : undo(); }
    else if (e.key.toLowerCase() === 's' && !e.metaKey && !e.ctrlKey) act('split');
  });
  window.addEventListener('resize', draw);

  function save(format) {
    if (!count()) return status('Add a sound first.'); pause(); status('Mixing…');
    renderMix().then(function (b) { return format === 'wav' ? VB.wav(b) : VB.mp3(b, function (p) { status('Saving… ' + Math.round(p * 100) + '%'); }); }).then(function (blob) {
      var a = $('[data-dl]'); a.href = URL.createObjectURL(blob); a.download = 'my-mix-voxbox.' + format; a.textContent = a.download + ' · ' + (blob.size / 1048576).toFixed(1) + ' MB'; a.hidden = false; status('Saved'); a.click();
    }).catch(function () { status('Saving failed. Try WAV, or a shorter mix.'); });
  }
  draw();
  window.__mx = { tracks: function () { return tracks; }, addClip: addClip, changed: changed, renderMix: renderMix, seek: seek, act: act, state: function () { return { pos: pos, playing: playing, pps: pps, sel: sel, hist: hist.length }; }, select: function (id) { sel = { clip: id, track: clipOf(id).t.id }; draw(); }, undo: undo, demo: demo };
})();
