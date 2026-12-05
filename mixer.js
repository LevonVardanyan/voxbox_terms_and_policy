// VoxBox online mixer: the app's Audio Mixer screen, adapted to the web (Web Audio in the browser).
// Same places as in the app: top bar (undo, redo, + Audio, Export), time and ruler, tracks with
// mute / listen-alone buttons on the left, record and play at the bottom right, tools in a row below.
// Nothing is uploaded.
(function () {
  var root = document.getElementById('mixer'); if (!root || !window.VB) return;
  var $ = function (s) { return root.querySelector(s); };
  var ac = VB.ac, SR = 44100, LANE = 84;
  var bufs = {}, tracks = [], nid = 1, pps = 46, pos = 0, sel = { clip: 0 };
  var playing = false, live = [], master = null, playAt = 0, playFrom = 0, raf = 0, hist = [], redo = [], recN = 0, sheet = '';
  var scroll = $('.mx-scroll'), inner = $('.mx-inner'), lanes = $('.mx-lanes'), heads = $('.mx-heads'), ruler = $('.mx-ruler'), head = $('.mx-playhead'), sheetEl = $('.mx-sheet');

  // ── data ──
  function mmss(s) { s = Math.max(0, s); var m = Math.floor(s / 60), r = Math.floor(s - m * 60); return (m < 10 ? '0' : '') + m + ':' + (r < 10 ? '0' : '') + r; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function addBuf(b, name) {
    var id = nid++, d = b.getChannelData(0), per = Math.floor(b.sampleRate / 200), n = Math.ceil(d.length / per), pk = new Float32Array(n);
    for (var i = 0; i < n; i++) { var m = 0; for (var k = i * per, e = Math.min(d.length, k + per); k < e; k += 4) { var v = d[k] < 0 ? -d[k] : d[k]; if (v > m) m = v; } pk[i] = m; }
    bufs[id] = { buf: b, name: name, peaks: pk }; return id;
  }
  function track() { var t = { id: nid++, mute: false, solo: false, clips: [] }; tracks.push(t); return t; }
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
      t.clips.forEach(function (k) {
        var e = k.start + k.dur; if (e <= from + 0.001) return;
        var b = bufs[k.buf].buf, begin = Math.max(from, k.start), s = c.createBufferSource(), g = c.createGain(), F = Math.min(1.5, k.dur / 2), at = function (x) { return t0 + (x - from); };
        function level(x) { var v = k.gain; if (k.fi && x < k.start + F) v *= (x - k.start) / F; if (k.fo && x > e - F) v *= (e - x) / F; return Math.max(0, v); }
        s.buffer = b; s.connect(g); g.connect(dest);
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
  function seek(t) { pos = Math.max(0, t); if (playing) play(); placeHead(); paintTools(); }
  function renderMix() { var c = new VB.OC(2, Math.ceil(SR * (end() + 0.05)), SR); graph(c, 0, c.destination, 0); return c.startRendering(); }

  // ── screen ──
  function wave(cv, k, w) {
    var W = cv.width = Math.max(1, Math.min(3000, Math.round(w))), H = cv.height = LANE - 10, g = cv.getContext('2d'), pk = bufs[k.buf].peaks, a = k.off * 200, n = k.dur * 200, mid = H / 2;
    g.fillStyle = '#5b82bf'; g.beginPath(); g.moveTo(0, mid);
    for (var x = 0; x <= W; x += 2) { var i0 = Math.floor(a + n * x / W), i1 = Math.max(i0 + 1, Math.floor(a + n * (x + 2) / W)), m = 0; for (var i = i0; i < i1; i++) if (pk[i] > m) m = pk[i]; g.lineTo(x, mid - Math.max(0.8, m * k.gain * (H / 2 - 8))); }
    for (x = W; x >= 0; x -= 2) { i0 = Math.floor(a + n * x / W); i1 = Math.max(i0 + 1, Math.floor(a + n * (x + 2) / W)); m = 0; for (i = i0; i < i1; i++) if (pk[i] > m) m = pk[i]; g.lineTo(x, mid + Math.max(0.8, m * k.gain * (H / 2 - 8))); }
    g.closePath(); g.fill();
  }
  function total() { return Math.max(end() + 20, scroll.clientWidth / pps); }
  function draw() {
    root.classList.toggle('blank', !count());
    var T = total(), W = Math.ceil(T * pps); inner.style.width = W + 'px';
    var steps = [1, 2, 5, 10, 15, 30, 60, 120], st = steps[steps.length - 1]; for (var i = 0; i < steps.length; i++) if (steps[i] * pps >= 80) { st = steps[i]; break; }
    var r = '', sub = st / (st === 1 ? 4 : st === 2 ? 4 : 5);
    for (var t = 0; t <= T; t += st) r += '<span style="left:' + t * pps + 'px">' + (t === 0 ? '0' : Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2)) + '</span>';
    for (t = 0; t <= T; t += sub) r += '<i style="left:' + t * pps + 'px"' + (Math.abs(t / st - Math.round(t / st)) < 1e-6 ? ' class="big"' : '') + '></i>';
    ruler.innerHTML = r;
    var H = '', L = '';
    tracks.forEach(function (t) {
      H += '<div class="mx-th" data-track="' + t.id + '"><button class="rb2' + (t.mute ? ' on' : '') + '" data-mute="' + t.id + '" aria-label="Mute this track" title="Mute this track"><i class="ms">volume_off</i></button>' +
        '<button class="rb2' + (t.solo ? ' on solo' : '') + '" data-solo="' + t.id + '" aria-label="Listen to this track alone" title="Listen to this track alone"><i class="ms">headphones</i></button>' +
        '<button class="rb2" data-deltrack="' + t.id + '" aria-label="Delete this track" title="Delete this track"><i class="ms">delete</i></button></div>';
      L += '<div class="mx-lane' + (t.mute ? ' muted' : '') + '" data-track="' + t.id + '">' + t.clips.map(function (k) {
        var s = sel.clip === k.id;
        return '<div class="clip' + (s ? ' sel' : '') + '" data-clip="' + k.id + '" style="left:' + k.start * pps + 'px;width:' + Math.max(4, k.dur * pps) + 'px"><canvas></canvas><b>' + esc(bufs[k.buf].name) + '</b><em>' + k.dur.toFixed(1) + 's</em><i class="hl"></i><i class="hr"></i></div>' +
          (s ? '<div class="cbar" style="left:' + (k.start * pps + 16) + 'px"><button data-tool="split" aria-label="Split" title="Split at the white line"><i class="ms">content_cut</i></button><button data-tool="dup" aria-label="Copy" title="Copy"><i class="ms">content_copy</i></button><button data-tool="del" aria-label="Delete" title="Delete"><i class="ms">delete</i></button><span></span><button data-tool="vol" aria-label="Volume" title="Volume"><i class="ms">tune</i></button></div>' : '');
      }).join('') + '</div>';
    });
    heads.innerHTML = H; lanes.innerHTML = L;
    lanes.querySelectorAll('.clip').forEach(function (el) { var k = clipOf(+el.getAttribute('data-clip')).c; wave(el.querySelector('canvas'), k, k.dur * pps); });
    placeHead(); paintTop(); paintTools(); paintSheet();
  }
  function placeHead(follow) {
    head.style.transform = 'translateX(' + pos * pps + 'px)'; $('[data-time]').textContent = mmss(pos) + ' / ' + mmss(end());
    if (follow) { var x = pos * pps; if (x > scroll.scrollLeft + scroll.clientWidth - 30 || x < scroll.scrollLeft) scroll.scrollLeft = Math.max(0, x - 40); }
  }
  function paintTop() {
    $('[data-play]').classList.toggle('on', playing); $('[data-undo]').disabled = !hist.length; $('[data-redo]').disabled = !redo.length; root.classList.toggle('recording', !!rec);
  }
  function canSplit() { var x = sel.clip && clipOf(sel.clip); return !!x && pos > x.c.start + 0.05 && pos < x.c.start + x.c.dur - 0.05; }
  function paintTools() {
    var x = sel.clip && clipOf(sel.clip);
    root.querySelectorAll('.ws-tools [data-tool]').forEach(function (b) {
      var k = b.getAttribute('data-tool'); if (k === 'zin' || k === 'zout') return;
      b.disabled = !x || (k === 'split' && !canSplit()); b.classList.toggle('on', !!x && ((k === 'fi' && x.c.fi) || (k === 'fo' && x.c.fo) || (k === 'vol' && sheet === 'vol')));
    });
    var cb = lanes.querySelector('.cbar [data-tool="split"]'); if (cb) cb.disabled = !canSplit();
    $('[data-hint]').textContent = !count() ? '' : !x ? 'Tap a sound to select it. Then use the tools below.' : !canSplit() ? 'To split, move the white line onto the selected sound.' : '';
  }
  function paintSheet() {
    var x = sel.clip && clipOf(sel.clip), h = '';
    if (sheet === 'vol' && x) h = '<div class="sh-h"><b>Volume</b><span data-cv>' + Math.round(x.c.gain * 100) + '%</span><button class="chip on" data-closesheet>Done</button></div><input type="range" min="0" max="200" value="' + Math.round(x.c.gain * 100) + '" data-clipvol aria-label="Volume of this sound">';
    else if (sheet === 'export') h = '<div class="sh-h"><b>Export your mix</b><span></span><button class="chip" data-closesheet>Close</button></div><div class="sh-row"><button class="btn btn-white" data-save="mp3">MP3</button><button class="btn btn-white" data-save="wav">WAV</button><span class="small" data-xs></span><a class="dl" data-dl href="#" hidden></a></div>';
    else sheet = '';
    sheetEl.innerHTML = h; sheetEl.hidden = !h;
  }
  function changed() { draw(); if (playing) play(); }

  // ── adding sound ──
  function status(s) { $('[data-status]').textContent = s || ''; }
  function addClip(b, name, at, t) {
    var id = addBuf(b, name); t = t || track();
    var k = { id: nid++, buf: id, start: at || 0, off: 0, dur: b.duration, gain: 1, fi: false, fo: false }; t.clips.push(k); sel = { clip: k.id }; return k;
  }
  function emptyTrack() { for (var i = 0; i < tracks.length; i++) if (!tracks[i].clips.length) return tracks[i]; return null; }
  function decode(ab) { return new Promise(function (ok, no) { ac().decodeAudioData(ab, ok, no); }); }
  function addFiles(files) {
    files = Array.prototype.slice.call(files || []); if (!files.length) return; status('Opening…'); var bad = 0, first = true;
    files.reduce(function (p, f) {
      return p.then(function () { return f.arrayBuffer().then(decode).then(function (b) { if (first) { mark(); first = false; } addClip(b, f.name.replace(/\.[^.]+$/, '').slice(0, 24), 0, emptyTrack()); draw(); }, function () { bad++; }); });
    }, Promise.resolve()).then(function () { status(bad ? bad + ' file' + (bad > 1 ? 's' : '') + ' could not be opened. Try MP3, WAV or M4A.' : ''); changed(); });
  }
  function demo() {
    status('Loading the demo song…');
    var parts = [['sp_vocals', 'Vocals'], ['sp_drums', 'Drums'], ['sp_bass', 'Bass'], ['sp_other', 'Other']];
    Promise.all(parts.map(function (p) { return fetch('/media/demo/' + p[0] + '.m4a').then(function (r) { return r.arrayBuffer(); }).then(decode); }))
      .then(function (bs) { mark(); bs.forEach(function (b, i) { addClip(b, parts[i][1], 0, emptyTrack()); }); sel = { clip: 0 }; status(''); changed(); })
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
        new Blob(chunks, { type: mr.mimeType }).arrayBuffer().then(decode).then(function (b) { mark(); addClip(b, 'Recording ' + (++recN), at, emptyTrack()); pos = at; status(''); changed(); }, function () { status('The recording could not be read in this browser.'); paintTop(); });
      };
      rec = { mr: mr }; mr.start();
      if (count()) play(); else { playFrom = pos; playAt = ac().currentTime; playing = true; ac().resume(); tick(); }
      paintTop(); status(count() ? 'Recording. Use headphones so the music is not recorded again. Tap the microphone to stop.' : 'Recording… Tap the microphone to stop.');
    }).catch(function () { status('Allow the microphone to record.'); });
  }

  // ── tools ──
  function tool(a) {
    if (a === 'zin' || a === 'zout') { var mid = (scroll.scrollLeft + scroll.clientWidth / 2) / pps; pps = Math.max(4, Math.min(240, pps * (a === 'zin' ? 1.6 : 1 / 1.6))); draw(); scroll.scrollLeft = Math.max(0, mid * pps - scroll.clientWidth / 2); return; }
    var x = sel.clip && clipOf(sel.clip); if (!x) return; var k = x.c;
    if (a === 'vol') { sheet = sheet === 'vol' ? '' : 'vol'; paintSheet(); return paintTools(); }
    if (a === 'split') {
      if (!canSplit()) return; mark();
      var d = pos - k.start, n = { id: nid++, buf: k.buf, start: pos, off: k.off + d, dur: k.dur - d, gain: k.gain, fi: false, fo: k.fo };
      k.dur = d; k.fo = false; x.t.clips.push(n); sel.clip = n.id;
    } else if (a === 'dup') { mark(); var c = JSON.parse(JSON.stringify(k)); c.id = nid++; c.start = k.start + k.dur; x.t.clips.push(c); sel.clip = c.id; }
    else if (a === 'del') { mark(); x.t.clips.splice(x.i, 1); sel.clip = 0; sheet = ''; }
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
    var el = e.target.closest('.clip'); moved = false; if (!el || e.target.closest('.cbar')) return;
    var id = +el.getAttribute('data-clip'), x = clipOf(id), wasSel = sel.clip === id;
    if (e.pointerType !== 'mouse' && !wasSel) return;           // touch: first tap selects, then drag
    if (!wasSel) { sel = { clip: id }; draw(); el = lanes.querySelector('[data-clip="' + id + '"]'); }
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
    var cb = lanes.querySelector('.cbar'); if (cb) cb.style.display = 'none';
    if (drag.mode === 'm') { var under = document.elementFromPoint(e.clientX, e.clientY), ln = under && under.closest('.mx-lane'); drag.lane = ln ? +ln.getAttribute('data-track') : 0; }
  });
  function drop(e) {
    if (!drag || e.pointerId !== drag.pid) return; var d = drag; drag = null;
    if (!moved) return;
    var x = clipOf(d.id);
    if (d.mode === 'm' && d.lane && d.lane !== x.t.id) { var to = trackOf(d.lane); x.t.clips.splice(x.i, 1); to.clips.push(x.c); }
    hist.push(d.before); redo = []; changed();
  }
  inner.addEventListener('pointerup', drop); inner.addEventListener('pointercancel', drop);
  inner.addEventListener('click', function (e) {
    if (moved) { moved = false; return; }
    var tb = e.target.closest('.cbar [data-tool]'); if (tb) { if (!tb.disabled) tool(tb.getAttribute('data-tool')); return; }
    var el = e.target.closest('.clip');
    if (el) { var id = +el.getAttribute('data-clip'); sel = { clip: id }; draw(); return; }
    sel = { clip: 0 }; sheet = sheet === 'export' ? sheet : ''; seek(timeAt(e)); draw();
  });

  // ── buttons ──
  var file = $('input[type=file]');
  file.addEventListener('change', function () { addFiles(file.files); file.value = ''; });
  ['dragover', 'dragenter'].forEach(function (n) { root.addEventListener(n, function (ev) { ev.preventDefault(); root.classList.add('over'); }); });
  ['dragleave', 'drop'].forEach(function (n) { root.addEventListener(n, function (ev) { ev.preventDefault(); root.classList.remove('over'); }); });
  root.addEventListener('drop', function (ev) { addFiles(ev.dataTransfer.files); });
  root.addEventListener('click', function (e) {
    var t = e.target.closest('button'); if (!t || t.disabled || t.closest('.mx-inner')) return;
    if (t.hasAttribute('data-add')) return file.click();
    if (t.hasAttribute('data-demo')) return demo();
    if (t.hasAttribute('data-rec')) return record();
    if (t.hasAttribute('data-play')) return playing ? pause() : play();
    if (t.hasAttribute('data-home')) return seek(0), scroll.scrollLeft = 0;
    if (t.hasAttribute('data-toend')) return seek(end()), scroll.scrollLeft = Math.max(0, end() * pps - scroll.clientWidth + 80);
    if (t.hasAttribute('data-undo')) return undo();
    if (t.hasAttribute('data-redo')) return redoIt();
    if (t.hasAttribute('data-newtrack')) { mark(); track(); return changed(); }
    if (t.hasAttribute('data-mute')) { mark(); var a = trackOf(+t.getAttribute('data-mute')); a.mute = !a.mute; return changed(); }
    if (t.hasAttribute('data-solo')) { mark(); var b = trackOf(+t.getAttribute('data-solo')); b.solo = !b.solo; return changed(); }
    if (t.hasAttribute('data-deltrack')) { mark(); var id = +t.getAttribute('data-deltrack'); tracks = tracks.filter(function (x) { return x.id !== id; }); if (sel.clip && !clipOf(sel.clip)) sel.clip = 0; return changed(); }
    if (t.hasAttribute('data-tool')) return tool(t.getAttribute('data-tool'));
    if (t.hasAttribute('data-export')) { if (!count()) return status('Add a sound first.'); sheet = 'export'; return paintSheet(); }
    if (t.hasAttribute('data-closesheet')) { sheet = ''; paintSheet(); return paintTools(); }
    if (t.hasAttribute('data-save')) return save(t.getAttribute('data-save'));
  });
  var volMark = false;
  sheetEl.addEventListener('input', function (e) {
    if (!e.target.hasAttribute('data-clipvol')) return; var v = +e.target.value;
    if (!volMark) { mark(); volMark = true; } clipOf(sel.clip).c.gain = v / 100; sheetEl.querySelector('[data-cv]').textContent = v + '%';
  });
  sheetEl.addEventListener('change', function () { volMark = false; var keep = sheet; changed(); sheet = keep; paintSheet(); });
  document.addEventListener('keydown', function (e) {
    if (/INPUT|TEXTAREA/.test(e.target.tagName) || !tracks.length) return;
    if (e.code === 'Space') { e.preventDefault(); playing ? pause() : play(); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && sel.clip) { e.preventDefault(); tool('del'); }
    else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redoIt() : undo(); }
    else if (e.key.toLowerCase() === 's' && !e.metaKey && !e.ctrlKey) tool('split');
  });
  window.addEventListener('resize', draw);

  function save(format) {
    pause(); var xs = sheetEl.querySelector('[data-xs]'), say = function (t) { if (xs) xs.textContent = t; }; say('Mixing…');
    renderMix().then(function (b) { return format === 'wav' ? VB.wav(b) : VB.mp3(b, function (p) { say('Saving… ' + Math.round(p * 100) + '%'); }); }).then(function (blob) {
      var a = sheetEl.querySelector('[data-dl]'); if (!a) return; a.href = URL.createObjectURL(blob); a.download = 'my-mix-voxbox.' + format; a.textContent = a.download + ' · ' + (blob.size / 1048576).toFixed(1) + ' MB'; a.hidden = false; say('Saved'); a.click();
    }).catch(function () { say('Saving failed. Try WAV, or a shorter mix.'); });
  }
  track(); track(); draw();   // like the app: a new mix starts with empty tracks
  window.__mx = { tracks: function () { return tracks; }, addClip: addClip, changed: changed, renderMix: renderMix, seek: seek, act: tool, state: function () { return { pos: pos, playing: playing, pps: pps, sel: sel, hist: hist.length, sheet: sheet }; }, select: function (id) { sel = { clip: id }; draw(); }, undo: undo, demo: demo };
})();
