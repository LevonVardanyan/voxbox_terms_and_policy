// Screen chrome: picker, top bar, control row, bottom toolbars (new look), All tools sheets,
// Quick Actions popup, dialogs, and the edit operations behind the tools.
(function () {
  var VE = window.VE; if (!VE) return;
  var root = VE.root, st = VE.st, $ = VE.$, $$ = VE.$$, esc = VE.esc;
  function h(html) { var d = document.createElement('div'); d.innerHTML = html; return d.firstElementChild; }
  function ic(n) { return '<i class="ms">' + n + '</i>'; }
  VE.h = h; VE.ic = ic;
  var MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || ''), MOD = MAC ? '⌘' : 'Ctrl';
  var KEYS = [['Space', 'Play or pause'], ['← →', 'Move one frame'], ['Shift ← →', 'Move one second'], [MOD + ' Z', 'Undo'], [MAC ? '⌘ ⇧ Z' : 'Ctrl Y', 'Redo'],
    ['S', 'Split at the playhead'], ['Delete', 'Delete the selected item'], ['Esc', 'Close a panel or go back'], ['F', 'Focus mode'], ['?', 'Show the shortcuts']];
  var STAR = '<img class="ve-star" src="/icons/star.svg" alt="Pro">', GEM = '<img class="ve-star gem" src="/icons/credit.svg" alt="Credits">';   // gem: the tool is paid with credits

  // ── picker ──
  var fin = $('input[data-files]'), pickFor = null;   // null = add to the main track
  function setState(s) { root.setAttribute('data-state', s); if (s === 'picker' && VE.focus) VE.focus(false); if (s === 'editor') requestAnimationFrame(function () { if (VE.layout) VE.layout(); VE.tl.resize(); VE.pv.fit(); VE.pv.req(); }); }
  VE.setState = setState;
  function openFiles(files, mode, at) {
    files = Array.prototype.slice.call(files || []).filter(function (f) { return /^(video|image)\//.test(f.type); }); if (!files.length) return Promise.resolve();
    var note = $('.ve-picker [data-note]'); note.textContent = 'Opening…'; var bad = 0, list = [];
    return files.reduce(function (p, f) { return p.then(function () { return VE.addMedia(f).then(function (m) { if (m.kind === 'audio') bad++; else list.push(m); }, function () { bad++; }); }); }, Promise.resolve()).then(function () {
      note.textContent = bad ? bad + ' file' + (bad > 1 ? 's' : '') + ' could not be opened. Try MP4, MOV, WebM, JPG or PNG.' : '';
      if (bad && root.getAttribute('data-state') === 'editor') VE.toast(bad + ' file' + (bad > 1 ? 's' : '') + ' could not be opened');
      if (!list.length) return;
      if (mode === 'overlay') {
        VE.act('Add overlay', function () { list.forEach(function (m) { var o = VE.newClip(m); o.start = st.pos; o.tf.scale = 0.5; o.rot = 0; var t = VE.place('overlay', o); VE.st.sel = { type: 'overlay', id: o.id }; }); });
        VE.st.mode = 'overlay'; VE.emit('sel'); return;
      }
      if (mode === 'replace') return replaceWith(list[0]);
      var first = !VE.P.clips.length, fn = function () { var i = at == null ? VE.P.clips.length : at; list.forEach(function (m, k) { VE.P.clips.splice(i + k, 0, VE.newClip(m)); }); };
      if (first) { fn(); VE.hist.undo = []; setState('editor'); VE.changed(); VE.seek(0); } else VE.act('Add clip', fn);
    });
  }
  VE.openFiles = openFiles;
  function pick(mode, accept, at) { pickFor = { mode: mode, at: at }; fin.accept = accept || 'video/*,image/*'; fin.multiple = mode !== 'replace' && mode !== 'audio' && mode !== 'extract' && mode !== 'bgimage'; fin.value = ''; fin.click(); }
  VE.pick = pick;
  fin.addEventListener('change', function () {
    var pf = pickFor || {}, f = fin.files;
    if (pf.mode === 'audio' || pf.mode === 'extract') return addAudioFile(f[0], pf.mode === 'extract');
    if (pf.mode === 'bgimage') { if (f[0]) VE.addMedia(f[0], 'photo').then(function (m) { VE.panels.bgImageSet(m); }, function () { VE.toast('This file could not be opened'); }); return; }
    openFiles(f, pf.mode, pf.at);
  });
  var dz = $('.ve-drop');
  // The file input sits inside this label: a pick() from a tool clicks it and that click bubbles here — keep its mode.
  dz.addEventListener('click', function (e) { if (e.target === fin) return; pickFor = null; fin.accept = 'video/*,image/*'; fin.multiple = true; });
  ['dragover', 'dragenter'].forEach(function (n) { root.addEventListener(n, function (e) { e.preventDefault(); dz.classList.add('over'); }); });
  ['dragleave', 'drop'].forEach(function (n) { root.addEventListener(n, function (e) { e.preventDefault(); dz.classList.remove('over'); }); });
  root.addEventListener('drop', function (e) { var fs = e.dataTransfer.files; if (fs.length && /^audio\//.test(fs[0].type) && VE.P.clips.length) addAudioFile(fs[0]); else openFiles(fs); });
  VE.demo = function () {
    $('.ve-picker [data-note]').textContent = 'Loading the demo clips…';
    var list = [['/media/demo/photo_to_video.mp4', 'Lighthouse.mp4', 'video/mp4'], ['/media/demo/lighthouse_in.jpg', 'Lighthouse.jpg', 'image/jpeg'], ['/media/demo/captions.mp4', 'Kitchen.mp4', 'video/mp4']];
    return Promise.all(list.map(function (x) { return fetch(x[0]).then(function (r) { return r.blob(); }).then(function (b) { return new File([b], x[1], { type: x[2] }); }); }))
      .then(openFiles, function () { $('.ve-picker [data-note]').textContent = 'The demo could not be loaded.'; });
  };
  function addAudioFile(f, extract) {
    if (!f) return Promise.resolve();
    var isVideo = /^video\//.test(f.type) || /\.(mp4|mov|m4v|webm|mkv)$/i.test(f.name), isAudio = /^audio\//.test(f.type) || /\.(mp3|wav|m4a|aac|ogg|oga|opus|flac|aif|aiff|caf|amr|wma)$/i.test(f.name);
    if (extract ? !isVideo : !isAudio) { VE.toast(extract ? 'Choose a video to take its sound' : 'Choose an audio file (MP3, WAV, M4A…)'); return Promise.resolve(); }
    return VE.addMedia(f, extract ? null : (/^video\//.test(f.type) ? null : 'audio')).then(function (m) {
      if (!m.ready) return m; return m.ready.then(function () { return m; });
    }).then(function (m) {
      if (!m.hasAudio && m.kind !== 'audio') { VE.toast('This video has no sound'); return; }
      VE.addAudioItem(m, f.name.replace(/\.[^.]+$/, ''));
    }, function () { VE.toast('This file could not be opened'); });
  }
  VE.addAudioFile = addAudioFile;
  VE.addAudioItem = function (m, name, start) {
    var it = { id: 0, mid: m.id, name: name, start: start == null ? st.pos : start, a: 0, b: m.dur, speed: 1, vol: 100, fadeIn: 0, fadeOut: 0, fic: 0, foc: 0, reversed: false };
    VE.act('Add audio', function () { it.id = VE.id(); VE.place('audio', it); }); VE.select('audio', it.id); return it;
  };

  // ── dialogs ──
  var dlg = $('.ve-dialog');
  VE.dialog = function (o) {   // {title, text, html, buttons:[{t, grad, fn, href}]}
    dlg.innerHTML = '<div class="ve-dbox"><b class="t">' + esc(o.title) + '</b>' + (o.text ? '<p>' + esc(o.text) + '</p>' : '') + (o.html || '') + '<div class="ve-dbtns' + (o.column ? ' col' : '') + '"></div></div>';
    var bx = dlg.querySelector('.ve-dbtns');
    o.buttons.forEach(function (b) { var el = b.href ? h('<a class="ve-btn' + (b.grad ? ' grad' : '') + '" data-get href="' + b.href + '">' + esc(b.t) + '</a>') : h('<button class="ve-btn' + (b.grad ? ' grad' : '') + (b.red ? ' red' : '') + '">' + esc(b.t) + '</button>'); el.addEventListener('click', function () { dlg.hidden = true; if (b.fn) b.fn(); }); bx.appendChild(el); });
    dlg.hidden = false;
  };
  VE.menu = function (title, items, anchor) {   // small menu anchored to a point of the editor
    var r = root.getBoundingClientRect(), m = h('<div class="ve-menu"><span>' + esc(title) + '</span></div>');
    items.forEach(function (it) { var b = h('<button>' + esc(it.t) + '</button>'); b.addEventListener('click', function () { close(); it.fn(); }); m.appendChild(b); });
    var back = h('<div class="ve-menuback"></div>'); function close() { back.remove(); } back.addEventListener('pointerdown', function (e) { if (e.target === back) close(); });
    back.appendChild(m); $('.ve-ed').appendChild(back); m.style.right = Math.max(8, r.right - anchor.x) + 'px'; m.style.top = Math.max(8, anchor.y - r.top - m.offsetHeight - 8) + 'px';
  };

  // ── operations ──
  var ops = VE.ops = {};
  function selClip() { var s = st.sel; return s && s.type === 'clip' ? VE.clipById(s.id) : null; }
  function sel() { var s = st.sel; if (!s) return null; var f = VE.find(s.type, s.id); return f ? { type: s.type, it: f.it, track: f.track, index: f.index } : null; }
  VE.sel = sel;
  function noAudio(it) { var m = VE.media[it.mid]; return it.kind === 'photo' || !m || !m.hasAudio || it.detached; }
  VE.noAudio = noAudio;
  ops.split = function () {
    var s = sel(); if (!s) return; var it = s.it, pos = st.pos, short = function () { VE.toast('One of the clips would be too short'); };
    if (s.type === 'clip') {
      var start = VE.starts()[s.index], off = pos - start, len = VE.dur(it); if (off < -1 || off > len + 1) return VE.toast('Place the playhead inside the clip to split'); if (off < 50 || len - off < 50) return short();
      VE.act('Split', function () {
        var r = JSON.parse(JSON.stringify(it)); r.id = VE.id(); r.a = it.kind === 'photo' ? 0 : it.a + off * it.speed; if (it.kind === 'photo') { r.b = it.b - off; it.b = off; } else it.b = r.a;
        it.trans = null; it.animOut = null; r.animIn = null; it.fadeOut = 0; r.fadeIn = 0; it.fadeIn = Math.min(it.fadeIn, VE.dur(it) / 2); r.fadeOut = Math.min(r.fadeOut, VE.dur(r) / 2);
        VE.kfTrim(r, off, Math.round(VE.dur(r))); VE.kfTrim(it, 0, Math.round(off)); VE.P.clips.splice(s.index + 1, 0, r); st.sel = { type: 'clip', id: r.id };
        var sp = {}; sp[it.id] = { right: r.id, at: start + off }; VE.linkOpt = { splits: sp };   // linked items that start in the right half go with it
      }); VE.emit('sel'); return;
    }
    var o2 = pos - it.start, l2 = VE.idur(it); if (o2 < 0 || o2 > l2) return VE.toast('Place the playhead inside the item to split'); if (o2 < 50 || l2 - o2 < 50) return short();
    VE.act('Split', function () {
      var r = JSON.parse(JSON.stringify(it)); r.id = VE.id(); r.start = pos;
      if (it.a == null) { r.dur = l2 - o2; it.dur = o2; if (it.kws) r.ko = (it.ko || 0) + o2; } else if (it.kind === 'photo') { r.b = r.a + (l2 - o2); it.b = it.a + o2; } else { r.a = it.a + o2 * it.speed; it.b = r.a; }
      it.animOut = null; r.animIn = null; if (it.fadeIn != null) { it.fadeOut = 0; r.fadeIn = 0; it.fadeIn = Math.min(it.fadeIn, o2 / 2); r.fadeOut = Math.min(r.fadeOut, (l2 - o2) / 2); }
      VE.kfTrim(r, o2, Math.round(l2 - o2)); VE.kfTrim(it, 0, Math.round(o2)); VE.P[VE.KEY[s.type]][s.track].push(r); st.sel = { type: s.type, id: r.id };
    }); VE.emit('sel');
  };
  // ── linked items: Link / Unlink on an item, Link items / Unlink items on a clip (video_editor_screen.dart :2775-2860) ──
  function eachItem(fn) { ['audio', 'text', 'overlay', 'shape'].forEach(function (t) { VE.P[VE.KEY[t]].forEach(function (tr) { tr.forEach(function (it) { fn(it, t); }); }); }); }
  function linkedTo(id) { var o = []; eachItem(function (it) { if (it.link === id) o.push(it); }); return o; }
  function linkableOver(c) { var i = VE.P.clips.indexOf(c), s0 = VE.starts()[i], e0 = s0 + VE.dur(c), o = []; eachItem(function (it) { if (it.link !== c.id && it.start >= s0 && it.start < e0) o.push(it); }); return o; }
  VE.linkedTo = linkedTo; VE.linkableOver = linkableOver;
  ops.link = function () {
    var s = sel(); if (!s || s.type === 'clip') return; var it = s.it;
    if (it.link != null) { VE.act('Unlink', function () { delete it.link; }); return VE.toast('Unlinked'); }
    var c = VE.clipUnder(it.start); if (!c) return VE.toast('Move it over a main clip to link it');
    VE.act('Link', function () { it.link = c.id; }); VE.toast('Linked to the clip — it will move with it');
  };
  ops.linkItems = function () {
    var c = selClip(); if (!c) return; var over = linkableOver(c);
    if (over.length) { VE.act('Link items', function () { over.forEach(function (it) { it.link = c.id; }); }); return VE.toast('Linked items: ' + over.length); }
    var l = linkedTo(c.id); if (!l.length) return; VE.act('Unlink items', function () { l.forEach(function (it) { delete it.link; }); }); VE.toast('Unlinked items: ' + l.length);
  };
  ops.del = function (withItems) {
    var s = sel(); if (!s) return; if (withItems !== true && withItems !== false) withItems = null;
    if (s.type === 'clip') {
      var start = VE.starts()[s.index], nl = linkedTo(s.it.id).length;
      if (nl && withItems == null) return VE.dialog({ title: 'This clip has linked items', text: 'Linked items: ' + nl + '. Keep them on the timeline (unlinked), or delete them with the clip?', column: true,
        buttons: [{ t: 'Keep, unlink', fn: function () { ops.del(false); } }, { t: 'Delete them too', red: true, fn: function () { ops.del(true); } }, { t: 'Cancel' }] });
      VE.act('Delete', function () {
        if (withItems === true) { var dl = {}; dl[s.it.id] = 1; VE.linkOpt = { del: dl }; }
        if (s.index === 0 && VE.P.ratio === 'original' && VE.P.clips.length > 1) VE.P.lockedRatio = VE.ratio();   // keep the shape of the video
        VE.P.clips.splice(s.index, 1); if (VE.P.clips.length) VE.P.clips[VE.P.clips.length - 1].trans = null;
        var n = VE.P.clips[s.index] || VE.P.clips[s.index - 1]; st.sel = n ? { type: 'clip', id: n.id } : null;
      });
      if (!VE.P.clips.length) { VE.store.close(true); return; }   // nothing left: the empty project is removed
      VE.seek(Math.min(start, VE.total() - 1), true); VE.emit('sel'); return;
    }
    VE.act('Delete', function () { var tr = VE.P[VE.KEY[s.type]][s.track]; tr.splice(tr.indexOf(s.it), 1); st.sel = null; }); VE.emit('sel');
  };
  ops.dup = function () {
    var s = sel(); if (!s) return; var r = JSON.parse(JSON.stringify(s.it));
    VE.act('Duplicate', function () {
      r.id = VE.id(); delete r.z;   // the copy goes in front of every layer
      if (s.type === 'clip') { r.trans = null; VE.P.clips.splice(s.index + 1, 0, r); }
      else VE.place(s.type, r, s.type === 'audio');   // audio always goes to a new track at the end
      st.sel = { type: s.type, id: r.id };
    }); VE.emit('sel');
  };
  ops.editClip = function () { var c = VE.P.clips[VE.clipIndexAt(st.pos)]; if (c) VE.select('clip', c.id); };
  ops.freeze = function () {   // a 3 s still of the frame under the playhead
    var c = selClip(); if (!c || c.kind === 'photo') return; var i = VE.P.clips.indexOf(c), start = VE.starts()[i], off = st.pos - start, len = VE.dur(c);
    var p = VE.pv.players['m' + (i % 2)], el = p && p.el; if (!el || !el.videoWidth) return VE.toast('Wait for the frame to load');
    var cvs = document.createElement('canvas'); cvs.width = el.videoWidth; cvs.height = el.videoHeight; cvs.getContext('2d').drawImage(el, 0, 0);
    cvs.toBlob(function (b) {
      VE.addBlobMedia(b, 'Freeze.jpg', 'photo').then(function (m) {
        VE.act('Freeze', function () {
          var f = VE.newClip(m); ['fx', 'tf', 'crop'].forEach(function (k) { f[k] = JSON.parse(JSON.stringify(c[k])); }); f.opacity = c.opacity; f.bgBlur = c.bgBlur; f.bgFx = c.bgFx;
          if (off < 50) VE.P.clips.splice(i, 0, f);
          else if (len - off < 50) { f.trans = c.trans; c.trans = null; VE.P.clips.splice(i + 1, 0, f); }
          else { var r = JSON.parse(JSON.stringify(c)); r.id = VE.id(); r.a = c.a + off * c.speed; c.b = r.a; c.trans = null; c.animOut = null; r.animIn = null; c.fadeOut = 0; r.fadeIn = 0; VE.P.clips.splice(i + 1, 0, f, r); var sp = {}; sp[c.id] = { right: r.id, at: start + off }; VE.linkOpt = { splits: sp }; }
          st.sel = { type: 'clip', id: f.id };
        }); VE.emit('sel');
      });
    }, 'image/jpeg', 0.92);
  };
  ops.extract = function () {   // the clip's sound becomes an item on an audio track
    var c = selClip(); if (!c || noAudio(c)) return; var i = VE.P.clips.indexOf(c), m = VE.media[c.mid];
    var cs = VE.csound && VE.csound(c), xa = cs ? VE.clamp(c.a - cs.off, 0, cs.m.dur - 50) : c.a, xb = cs ? VE.clamp(c.b - cs.off, xa + 50, cs.m.dur) : c.b;   // a cleaned / isolated sound is what gets extracted
    VE.act('Extract audio', function () { c.detached = true; VE.place('audio', { id: VE.id(), mid: cs ? cs.m.id : m.id, name: m.name.replace(/\.[^.]+$/, ''), start: VE.starts()[i], a: xa, b: xb, speed: c.speed, vol: c.vol, fadeIn: c.fadeIn, fadeOut: c.fadeOut, fic: c.fic, foc: c.foc, reversed: false }); });
    VE.toast('Audio extracted');
  };
  ops.toOverlay = function () {
    var c = selClip(); if (!c) return; if (VE.P.clips.length < 2) return VE.toast('Add another clip first'); var i = VE.P.clips.indexOf(c), start = VE.starts()[i];
    VE.act('Move to overlay', function () { VE.P.clips.splice(i, 1); VE.P.clips[VE.P.clips.length - 1].trans = null; var o = JSON.parse(JSON.stringify(c)); o.trans = null; o.start = Math.min(start, Math.max(0, VE.mainTotal() - 100)); o.tf.scale = 0.5; o.tf.fill = false; o.rot = 0; o.bgBlur = 0; VE.place('overlay', o); st.sel = { type: 'overlay', id: o.id }; st.mode = 'overlay'; });
    VE.emit('sel'); VE.toast('Moved to an overlay track');
  };
  ops.toMain = function () {
    var s = sel(); if (!s || s.type !== 'overlay') return;
    VE.act('Move to main track', function () { var tr = VE.P.overlays[s.track]; tr.splice(tr.indexOf(s.it), 1); var c = JSON.parse(JSON.stringify(s.it)), i = VE.clipIndexAt(Math.min(c.start, VE.total() - 1)); delete c.start; delete c.rot; c.tf = Object.assign({}, VE.TF0, { flipH: c.tf.flipH, flipV: c.tf.flipV, rot: c.tf.rot }); c.trans = null; VE.P.clips.splice(i + 1, 0, c); st.sel = { type: 'clip', id: c.id }; st.mode = 'default'; });
    VE.emit('sel'); VE.toast('Moved to the main track');
  };
  function replaceWith(m) {
    var s = sel(); if (!s || (s.type !== 'clip' && s.type !== 'overlay')) return; var it = s.it, len = VE.idur(it);
    if (m.kind === 'video' && m.dur < len * 1) return VE.toast('This video is shorter than the clip');
    VE.act('Replace', function () { it.mid = m.id; it.kind = m.kind; it.a = 0; it.b = m.kind === 'photo' ? len : len; it.speed = 1; it.crop = { l: 0, t: 0, r: 1, b: 1 }; it.detached = false; delete it.ai; });
  }
  ops.replace = function () { pick('replace'); };
  ops.reverse = function () {
    var s = sel(); if (!s || s.type !== 'audio') return; var it = s.it, m = VE.media[it.mid]; VE.toast('Reversing…');
    VE.reversed(m).then(function (r) { return (it.afx ? VE.afxRender(r.id, VE.afxOf(it)) : Promise.resolve('')).then(function (key) {
      VE.act('Reverse', function () { var a = r.dur - Math.min(it.b, r.dur), b = r.dur - Math.min(it.a, r.dur); it.mid = r.id; delete it.apk; delete it.ai; it.a = Math.max(0, a); it.b = Math.max(it.a + 50, Math.min(r.dur, b)); it.reversed = !it.reversed; if (key) VE.afxSet(it, null, key); else delete it.beats; }); VE.toast(it.reversed ? 'Reversed' : 'Back to normal'); }); }).catch(function () { VE.toast('This sound could not be reversed'); });
  };
  ops.tf = function (k) {
    var s = sel(); if (!s) return; var tf = s.it.tf;
    if (k === 'copy') { var q = s.it; VE.tfCopy = { flipH: tf.flipH, flipV: tf.flipV, rot: tf.rot, fill: !!tf.fill, x: q.a != null ? tf.x : q.x, y: q.a != null ? tf.y : q.y, scale: q.a != null ? tf.scale : q.scale, angle: q.rot || 0 }; VE.toast('Copied'); return bar(); }
    if (k === 'paste') { var c = VE.tfCopy; if (!c) return; if (s.it.kf) VE.kfLoad(s.type, s.it); return VE.act('Paste transform', function () { var q = s.it; tf.flipH = c.flipH; tf.flipV = c.flipV; tf.rot = c.rot; if (s.type === 'clip') tf.fill = c.fill; if (q.a != null) { tf.x = c.x; tf.y = c.y; tf.scale = c.scale; } else { q.x = c.x; q.y = c.y; q.scale = c.scale; } q.rot = c.angle; VE.kfSync(s.type, q); }); }
    if (k === 'reset' && s.it.kf) VE.kfLoad(s.type, s.it);
    VE.act(k === 'h' ? 'Flip horizontal' : k === 'v' ? 'Flip vertical' : k === 'rot' ? 'Rotate' : k === 'reset' ? 'Reset transform' : tf.fill ? 'Fit' : 'Fill', function () {
      if (k === 'h') tf.flipH = !tf.flipH; else if (k === 'v') tf.flipV = !tf.flipV; else if (k === 'rot') tf.rot = (tf.rot + 90) % 360; else if (k === 'fill') tf.fill = !tf.fill;
      else { tf.flipH = tf.flipV = false; tf.rot = 0; s.it.rot = 0; if (s.type === 'clip') { tf.fill = false; tf.x = tf.y = 0.5; tf.scale = 1; } VE.kfSync(s.type, s.it); }
    });
  };
  ops.addText = function () {
    var t = VE.newText(st.pos); t.fresh = 1; VE.act('Add text', function () { VE.place('text', t); }); VE.select('text', t.id); VE.panels.text(true);
  };
  ops.addClip = function (anchor) {
    var n = VE.P.clips.length, i = VE.clipIndexAt(st.pos);
    if (n < 2 || st.pos >= VE.mainTotal() - 50 || !anchor) return pick(null);
    var stt = VE.starts()[i], mid = stt + VE.dur(VE.P.clips[i]) / 2;
    VE.menu('Where to add?', [{ t: 'Add here', fn: function () { pick(null, null, st.pos < mid ? i : i + 1); } }, { t: 'Add to end', fn: function () { pick(null); } }], anchor);
  };
  ops.bgNone = function () { var c = selClip(); VE.act('Background', function () { VE.P.bg.type = 'none'; VE.P.bg.img = null; if (c) c.bgBlur = 0; }); };

  // ── Pro features (checked at export, as in the app) ──
  VE.proUsed = function () {
    var out = [], P = VE.P, all = P.clips.concat([].concat.apply([], P.overlays));
    if (all.some(function (c) { return c.fx.filter > 0; })) out.push('Filters');
    if (all.some(function (c) { return VE.fxAdjusted(c.fx); })) out.push('Adjust');
    if (P.clips.some(function (c) { return c.bgBlur > 0; })) out.push('Background blur');
    if (P.bg.type === 'image' && P.bg.img) out.push('Background image');
    if ([].concat.apply([], P.texts).some(function (t) { return (t.animIn && t.animIn.type) || (t.animOut && t.animOut.type); })) out.push('Text animation');   // as the app: the per-letter ones are not counted
    if ([].concat.apply([], P.audio).some(function (a) { return a.reversed; })) out.push('Reverse audio');
    if (P.usedSilence) out.push('Remove Silence');
    [].concat.apply([], P.audio).forEach(function (a) { VE.afxPro(a).forEach(function (n) { if (out.indexOf(n) < 0) out.push(n); }); });
    return out;
  };

  // ── tool tables (video_tools_panel.dart, new-look labels) ──
  var T = {
    split: ['content_cut', 'Split', ops.split], speed: ['speed', 'Speed', function () { VE.panels.speed(); }], volume: ['volume_up', 'Volume', function () { VE.panels.volume(); }], del: ['delete', 'Delete', ops.del],
    filters: ['auto_awesome', 'Filters', function () { VE.panels.filters(); }, 1], slip: ['sync_alt', 'Slip', function () { VE.panels.slip(); }], adjust: ['tune', 'Adjust', function () { VE.panels.adjust(); }, 1],
    extract: ['link_off', 'Extract', ops.extract], crop: ['crop', 'Crop', function () { VE.panels.crop(); }], transform: ['transform', 'Transform', function () { st.transform = true; bar(); }], animation: ['animation', 'Animation', function () { VE.panels.animation(); }],
    mask: ['vignette', 'Mask', function () { VE.panels.mask(); }], opacity: ['opacity', 'Opacity', function () { VE.panels.opacity(); }], background: ['wallpaper', 'Background', function () { st.mode = 'background'; bar(); VE.tl.draw(); }], fade: ['gradient', 'Fade', function () { VE.panels.fade(); }],
    replace: ['find_replace', 'Replace', ops.replace], dup: ['content_copy', 'Duplicate', ops.dup], freeze: ['ac_unit', 'Freeze', ops.freeze], overlay: ['shuffle', 'Overlay', ops.toOverlay], maintrack: ['shuffle', 'Maintrack', ops.toMain],
    afade: ['blur_linear', 'Fade', function () { VE.panels.fade(); }], reverse: ['swap_horiz', 'Reverse', ops.reverse, 1], adel: ['delete', 'Delete', ops.del],
    effects: ['tune', 'Effects', function () { VE.panels.effects(); }, 1], pan: ['hearing', 'Pan', function () { VE.panels.pan(); }, 1], equalizer: ['equalizer', 'Equalizer', function () { VE.panels.equalizer(); }, 1], voicefx: ['record_voice_over', 'Voice Effects', function () { VE.panels.voice(); }, 1], beats: ['graphic_eq', 'Beats', function () { VE.panels.beats(); }],
    silence: ['graphic_eq', 'Remove Silence', function () { VE.panels.silence(); }, 1],
    link: ['link', 'Link', ops.link], linkitems: ['link', 'Link items', ops.linkItems], 'export': ['file_download', 'Export', function () { VE.exportClip(); }],
    captions: ['closed_caption', 'Captions', function () { VE.panels.captions(); }, 0, 1],
    denoise: ['noise_aware', 'Remove noise', function () { VE.panels.denoise(); }, 0, 1], isolate: ['voice_over_off', 'Isolate voice', function () { VE.panels.isolate(); }, 0, 1], separator: ['call_split', 'Audio separator', function () { VE.panels.separator(); }, 0, 1],
    capedit: ['closed_caption', 'Edit Captions', function () { VE.panels.editCaptions(); }], capgaps: ['graphic_eq', 'Remove Gaps', function () { VE.capOps.gaps(); }], capdup: ['content_copy', 'Duplicate all', function () { VE.capOps.dup(); }], caprm: ['delete', 'Remove all', function () { VE.capOps.removeAll(); }],
    edit: ['edit', 'Edit', function () { VE.panels.text(); }], shapeedit: ['edit', 'Edit', function () { VE.panels.shapeEdit(); }], layers: ['stacks', 'Layers', function () { VE.panels.layers(); }]
  };
  var CLIP = ['split', 'speed', 'volume', 'del', 'filters', 'slip', 'adjust', 'extract', 'crop', 'transform', 'animation', 'mask', 'opacity', 'background', 'fade', 'captions', 'replace', 'dup', 'freeze', 'overlay', 'denoise', 'isolate', 'silence', 'export'];
  var CLIPGROUPS = [['Cut and timing', ['split', 'speed', 'slip', 'freeze']], ['Look', ['filters', 'adjust', 'mask', 'opacity', 'background']], ['Frame and motion', ['crop', 'transform', 'animation']], ['Sound and captions', ['volume', 'fade', 'extract', 'captions', 'denoise', 'isolate', 'silence']], ['Clip', ['linkitems', 'dup', 'replace', 'overlay', 'export', 'del']]];
  var OVER = ['split', 'volume', 'filters', 'adjust', 'del', 'crop', 'transform', 'animation', 'mask', 'opacity', 'afade', 'replace', 'dup', 'maintrack', 'denoise', 'isolate'];
  var AUDIO = ['adel', 'split', 'volume', 'afade', 'speed', 'effects', 'pan', 'equalizer', 'reverse', 'voicefx', 'beats', 'dup', 'captions', 'denoise', 'isolate', 'separator'];   // the app's VideoAudioToolId order
  var AUDIOGROUPS = [['Edit', ['link', 'adel', 'split', 'volume', 'afade', 'speed', 'dup']], ['Effects', ['effects', 'pan', 'equalizer', 'reverse', 'voicefx', 'beats']], ['AI tools', ['captions', 'denoise', 'isolate', 'separator']]];
  var TEXT = ['edit', 'animation', 'split', 'dup', 'layers', 'link', 'del'], CAPSET = ['capedit', 'capgaps', 'capdup', 'caprm'];   // CAPSET: only on an auto-caption (nl toolbar :1543-1569)
  var SHAPE = ['link', 'layers', 'shapeedit', 'del', 'split', 'dup', 'transform', 'opacity'];
  VE.QUICK = { clip: ['split', 'dup', 'del', 'speed', 'filters'], audio: ['split', 'dup', 'adel', 'volume', 'afade'], text: ['edit', 'dup', 'del', 'animation', 'split'], overlay: ['split', 'dup', 'del', 'crop', 'filters'], shape: ['shapeedit', 'dup', 'del', 'opacity', 'transform'] };
  VE.QUICKALL = { clip: CLIP, audio: AUDIO, text: TEXT, overlay: OVER, shape: SHAPE };
  VE.T = T;
  function toolState(k, s) {   // {hidden, disabled, icon, label, active, toast}
    var it = s && s.it, o = { icon: T[k][0], label: T[k][1] }; if (!it) return o;
    var photo = it.kind === 'photo', vis = s.type === 'clip' || s.type === 'overlay';
    if (photo && (k === 'speed' || k === 'slip' || k === 'freeze')) o.hidden = true;
    if (vis && (k === 'volume' || k === 'fade' || k === 'afade' || k === 'extract' || k === 'silence' || k === 'captions' || k === 'denoise' || k === 'isolate') && noAudio(it)) { o.disabled = true; o.toast = 'No audio attached to this clip'; if (k === 'volume') o.icon = 'volume_off'; }
    if (k === 'extract' && it.detached) { o.label = 'Extracted'; o.active = true; o.disabled = false; o.inert = true; }
    if (k === 'reverse' && it.reversed) o.active = true;
    if (/^cap(edit|gaps|dup|rm)$/.test(k)) { if (!(s.type === 'text' && it.cap)) o.hidden = true; else if ((k === 'capgaps' || k === 'caprm') && VE.capCount(it.cap.sid) < 2) o.hidden = true; }
    if (k === 'link') { if (it.link != null) { o.icon = 'link_off'; o.label = 'Unlink'; o.active = true; } else if (!VE.clipUnder(it.start)) { o.disabled = true; o.toast = 'Move it over a main clip to link it'; } }
    if (k === 'linkitems') { if (s.type !== 'clip') o.hidden = true; else if (linkableOver(it).length) { /* Link items */ } else if (linkedTo(it.id).length) { o.icon = 'link_off'; o.label = 'Unlink items'; o.active = true; } else o.hidden = true; }   // only when there is something to do
    return o;
  }
  function run(k) { var s = sel(), o = toolState(k, s); if (o.inert) return; if (o.disabled) return VE.toast(o.toast); T[k][2](); }
  VE.runTool = run;

  // ── bottom toolbar ──
  var barEl = $('.ve-bar');
  function tbtn(o) { return '<button class="ve-tool' + (o.accent || o.active ? ' accent' : '') + (o.disabled ? ' off' : '') + '" data-k="' + o.k + '"><span>' + ic(o.icon) + (o.star ? STAR : '') + (o.gem ? GEM : '') + '</span><em>' + o.label + '</em></button>'; }
  function toolBtns(keys, s, cz) { return keys.map(function (k) { var o = toolState(k, s); if (o.hidden) return ''; o.k = 't:' + k; o.star = T[k][3]; o.gem = T[k][4]; return cz ? tbtn(o).replace('class="ve-tool', 'class="ve-tool cz') : tbtn(o); }).join(''); }
  // ── Customize: the clip, overlay and audio rows keep the user's own order (saved on this device) ──
  var ORDER0 = { clip: CLIP, overlay: OVER, audio: AUDIO };
  function order(type) { var d = ORDER0[type], v = null; try { v = JSON.parse(localStorage.getItem('ve_tools_' + type)); } catch (e) {} if (!Array.isArray(v)) return d; v = v.filter(function (k, i) { return d.indexOf(k) >= 0 && v.indexOf(k) === i; }); return v.concat(d.filter(function (k) { return v.indexOf(k) < 0; })); }
  function saveOrder(type, l) { try { localStorage.setItem('ve_tools_' + type, JSON.stringify(l)); } catch (e) {} }
  VE.toolOrder = order;
  function custBtn() { return st.customize ? tbtn({ k: 'customize', icon: 'check', label: 'Done', accent: 1 }) : tbtn({ k: 'customize', icon: 'dashboard_customize', label: 'Customize' }); }
  var BACK = '<button class="ve-back" data-k="back" aria-label="Back">' + ic('arrow_back') + '</button>', SEP = '<i class="ve-sep"></i>', ALL = tbtn({ k: 'all', icon: 'grid_view', label: 'All tools', accent: 1 });
  function bar() {
    var s = sel(), P = VE.P, m = st.mode, html = '', selected = !!s || m !== 'default' || st.reorder;
    if (st.customize && !(s && s.type === st.customize && !st.transform && m !== 'background' && !st.slip && !st.reorder)) st.customize = null;   // the mode ends with the row it belongs to
    if (st.slip) html = '<div class="ve-okbar"><button class="ve-btn" data-k="slipcancel">Cancel</button><span>Slide the clip to choose which part plays</span><button class="ve-btn grad" data-k="slipdone">Done</button></div>';
    else if (st.reorder) html = '<div class="ve-okbar"><span>Hold and drag a clip to move it</span><button class="ve-btn grad" data-k="reorderdone">Done</button></div>';
    else if (st.transform && s) html = BACK + '<div class="ve-tools">' + tbtn({ k: 'tf:h', icon: 'flip', label: 'Horizontal' }) + tbtn({ k: 'tf:v', icon: 'flip', label: 'Vertical' }).replace('class="ms"', 'class="ms r90"') + tbtn({ k: 'tf:rot', icon: 'rotate_90_degrees_cw', label: 'Rotate' }) + tbtn({ k: 'tf:reset', icon: 'restart_alt', label: 'Reset' }) + (s.type === 'clip' ? tbtn({ k: 'tf:fill', icon: 'fit_screen', label: s.it.tf.fill ? 'Fit' : 'Fill' }) : '') + tbtn({ k: 'tf:copy', icon: 'content_copy', label: 'Copy' }) + (VE.tfCopy ? tbtn({ k: 'tf:paste', icon: 'content_paste', label: 'Paste' }) : '') + '</div>';
    else if (m === 'background') { var c = selClip(), cur = c && c.bgBlur ? 'blur' : P.bg.type === 'none' ? 'none' : P.bg.type === 'image' ? 'image' : 'color'; html = BACK + '<div class="ve-tools">' + tbtn({ k: 'bg:none', icon: 'block', label: 'None', active: cur === 'none' }) + tbtn({ k: 'bg:color', icon: 'palette', label: 'Color', active: cur === 'color' }) + tbtn({ k: 'bg:image', icon: 'image', label: 'Image', active: cur === 'image' }) + (c ? tbtn({ k: 'bg:blur', icon: 'blur_on', label: 'Blur', active: cur === 'blur', star: 1 }) : '') + '</div>'; }
    else if (s && s.type === 'clip') html = BACK + '<div class="ve-tools">' + ALL + toolBtns(['linkitems'], s) + toolBtns(order('clip'), s, 1) + custBtn() + '</div>';
    else if (s && s.type === 'overlay') html = BACK + '<div class="ve-tools">' + ALL + tbtn({ k: 'addoverlay', icon: 'add', label: 'Add Overlay' }) + SEP + toolBtns(['link', 'layers'], s) + toolBtns(order('overlay'), s, 1) + custBtn() + '</div>';
    else if (s && s.type === 'audio') html = BACK + '<div class="ve-tools">' + ALL + toolBtns(['link'], s) + toolBtns(order('audio'), s, 1) + custBtn() + '</div>';
    else if (s && s.type === 'text') html = BACK + '<div class="ve-tools">' + ALL + tbtn({ k: 'addtext', icon: 'add', label: 'Add Text' }) + SEP + toolBtns(TEXT, s) + (s.it.cap ? SEP + toolBtns(CAPSET, s) : '') + '</div>';
    else if (m === 'audio') html = BACK + '<div class="ve-tools">' + ALL + tbtn({ k: 'a:extract', icon: 'audiotrack', label: 'Extract' }) + tbtn({ k: 'a:local', icon: 'phone_android', label: 'Local' }) + tbtn({ k: 'a:record', icon: 'mic', label: 'Record' }) + tbtn({ k: 'a:tts', icon: 'record_voice_over', label: 'Text to speech', gem: 1 }) + tbtn({ k: 'a:sfx', icon: 'graphic_eq', label: 'AI sound effect', gem: 1 }) + tbtn({ k: 'a:music', icon: 'music_note', label: 'AI music', gem: 1 }) + '</div>';
    else if (s && s.type === 'shape') html = BACK + '<div class="ve-tools">' + ALL + tbtn({ k: 'addshape', icon: 'add', label: 'Add Shape' }) + SEP + toolBtns(SHAPE, s) + '</div>';
    else if (m === 'text') html = BACK + '<div class="ve-tools center">' + tbtn({ k: 'addtext', icon: 'add', label: 'Add Text' }) + '</div>';
    else if (m === 'shape') html = BACK + '<div class="ve-tools center">' + tbtn({ k: 'addshape', icon: 'add', label: 'Add Shape' }) + '</div>';
    else if (m === 'overlay') html = BACK + '<div class="ve-tools center">' + tbtn({ k: 'addoverlay', icon: 'add', label: 'Add Overlay' }) + '</div>';
    else html = '<div class="ve-tools">' + ALL + mainTools().map(tbtn).join('') + '</div>';
    if (cdrag) return;   // a tool is being dragged: the row is rebuilt when it is dropped
    barEl.innerHTML = html; barEl.classList.toggle('sel', selected); barEl.classList.toggle('cust', !!st.customize);
    var tools = barEl.querySelector('.ve-tools'); if (tools) tools.classList.toggle('fit', !VE.desk && tools.scrollWidth <= tools.clientWidth + 1);
    ctl(); insp();
  }
  VE.bar = bar;
  // desktop inspector when no panel is open: the selected item's Quick Actions as a list, or a hint
  var NAMES = { clip: 'Clip', audio: 'Audio', text: 'Text', overlay: 'Overlay', shape: 'Shape' };
  function insp() {
    var el = $('.ve-insp'); if (!el || !VE.desk) return; var s = sel();
    if (!s) {   // nothing selected: the project at a glance, the add buttons and the keys
      var P = VE.P, cnt = function (k) { return P[k].reduce(function (n, t) { return n + t.length; }, 0); }, nc = P.clips.length;
      var stat = function (v, l) { return '<span><b>' + v + '</b><em>' + l + '</em></span>'; };
      el.innerHTML = '<b class="ve-ititle">Project</b><p class="ve-hint">Select a clip, or pick a tool on the left</p>' +
        '<div class="ve-istats">' + stat(VE.fmtDur(VE.total()), 'Length') + stat(nc, nc === 1 ? 'Clip' : 'Clips') + stat(cnt('audio'), 'Audio') + stat(cnt('texts'), 'Text') + '</div>' +
        '<b class="ve-lbl">Add</b><div class="ve-ilist"><button data-k="i:media">' + ic('add_photo_alternate') + '<span>Videos or photos</span></button><button data-k="m:audio">' + ic('music_note') + '<span>Audio</span></button><button data-k="addtext">' + ic('title') + '<span>Text</span></button></div>' +
        '<b class="ve-lbl">Keyboard shortcuts</b>' + keysHtml();
      return;
    }
    var keys = quickKeys(s.type), nm = s.type === 'text' ? (s.it.text || 'Text') : s.type === 'shape' ? VE.shapeName(s.it.shape) : s.type === 'audio' ? (s.it.name || 'Audio') : (VE.media[s.it.mid] || {}).name || NAMES[s.type];
    el.innerHTML = '<b class="ve-ititle">' + NAMES[s.type] + '</b><p class="ve-hint">' + esc(nm) + ' · ' + VE.fmtDur(VE.idur(s.it)) + '</p><b class="ve-lbl">Quick Actions</b><div class="ve-ilist">' +
      keys.map(function (k) { var o = toolState(k, s); return o.hidden ? '' : '<button data-k="t:' + k + '"' + (o.disabled ? ' class="off"' : '') + '>' + ic(o.icon) + '<span>' + o.label + '</span></button>'; }).join('') + '<button data-k="more">' + ic('tune') + '<span>More</span></button></div>';
  }
  $('.ve-insp').addEventListener('click', function (e) { var b = e.target.closest('[data-k]'); if (!b) return; var k = b.getAttribute('data-k'); if (k === 'more') VE.panels.quick(); else if (k === 'i:media') ops.addClip(); else action(k); });
  function mainTools() {
    var P = VE.P, l = [{ k: 'm:edit', icon: 'content_cut', label: 'Edit clip' }, { k: 'm:audio', icon: 'music_note', label: 'Audio' }, { k: 'm:text', icon: 'title', label: 'Text' }, { k: 'm:captions', icon: 'closed_caption', label: 'Captions', gem: 1 }, { k: 'm:shape', icon: 'shapes', label: 'Shape' }, { k: 'm:ratio', icon: 'aspect_ratio', label: 'Ratio' }, { k: 'm:overlay', icon: 'layers', label: 'Overlay' }, { k: 'm:bg', icon: 'wallpaper', label: 'Background' }];
    if (P.texts.some(function (t) { return t.length; }) || P.overlays.some(function (t) { return t.length; }) || P.shapes.some(function (t) { return t.length; })) l.push({ k: 'm:layers', icon: 'stacks', label: 'Layers' });
    if (P.clips.length >= 2) l.push({ k: 'm:reorder', icon: 'swap_horiz', label: 'Reorder clips' });
    return l;
  }
  function back() {
    if (st.customize) { st.customize = null; return bar(); }
    if (st.transform) { st.transform = false; return bar(); }
    if (st.mode === 'background' && st.sel) { st.mode = 'default'; return bar(); }
    if (st.mode === 'default') VE.select(null); else { VE.setMode('default'); VE.tl.scrollYTo(0); }
  }
  VE.back = back;
  function action(k) {
    if (k === 'customize') { var cs = sel(); if (VE.st.panelOpen) VE.closePanel(); st.customize = st.customize ? null : (cs && ORDER0[cs.type] ? cs.type : null); return bar(); }
    if (st.customize && /^t:/.test(k) && barEl.querySelector('.cz[data-k="' + k + '"]')) return;   // while customizing, the tools are moved, not run
    if (VE.st.panelOpen && k !== 'back') VE.closePanel();
    var p = k.split(':'), a = p[0], b = p[1];
    if (a === 'back') return back();
    if (a === 'all') return allSheet();
    if (a === 't') return run(b);
    if (a === 'tf') return ops.tf(b);
    if (a === 'addtext') return ops.addText();
    if (a === 'addoverlay') return pick('overlay');
    if (a === 'addshape') return VE.panels.shapeAdd();
    if (a === 'reorderdone') return VE.tl.reorder(false);
    if (a === 'slipdone') return VE.panels.slipEnd(true);
    if (a === 'slipcancel') return VE.panels.slipEnd(false);
    if (a === 'bg') { if (b === 'none') return ops.bgNone(); if (b === 'color') return VE.panels.bgColor(); if (b === 'image') return VE.panels.bgImage(); return VE.panels.bgBlur(); }
    if (a === 'a') { if (b === 'local') return pick('audio', 'audio/*'); if (b === 'extract') return pick('extract', 'video/*'); if (b === 'tts' || b === 'sfx' || b === 'music') return VE.panels.aiGen(b); return VE.panels.record(); }
    if (a === 'm') {
      if (b === 'edit') return ops.editClip(); if (b === 'captions') { ops.editClip(); return VE.panels.captions(); }   // the clip under the playhead, then Auto Captions (_onCaptionsFromDefault)
      if (b === 'audio' || b === 'text' || b === 'overlay') return VE.setMode(b);
      if (b === 'shape') { VE.setMode('shape'); return VE.panels.shapeAdd(); }
      if (b === 'ratio') return VE.panels.ratio(); if (b === 'bg') { st.mode = 'background'; st.sel = null; VE.emit('sel'); return; }
      if (b === 'layers') return VE.panels.layers(); if (b === 'reorder') { VE.select(null); return VE.tl.reorder(true); }
    }
  }
  VE.action = action;
  barEl.addEventListener('click', function (e) { if (cskip) { cskip = false; return; } var b = e.target.closest('[data-k]'); if (b) action(b.getAttribute('data-k')); });
  // drag a tool to a new place: hold 200 ms (from the normal row this is "quick customize": the row shakes, the tool is dragged right away, the drop ends it)
  var cdrag = null, cskip = false, cT = 0, cScroll = 0;
  function cBegin() {
    var d = cdrag; if (!d || d.on) return; var s = sel(); if (!s || !ORDER0[s.type]) { cdrag = null; return; }
    d.on = true; d.type = s.type; d.quick = !st.customize; st.customize = s.type; barEl.classList.add('cust'); d.el.classList.add('drag'); try { d.el.setPointerCapture(d.id); } catch (e) {} cMove(d.x, d.y);
    cScroll = setInterval(function () { var t = barEl.querySelector('.ve-tools'); if (!t || !cdrag || VE.desk) return; var r = t.getBoundingClientRect(), v = cdrag.x < r.left + 36 ? -9 : cdrag.x > r.right - 36 ? 9 : 0; if (v) { t.scrollLeft += v; cMove(cdrag.x, cdrag.y); } }, 30);
  }
  function cMove(x, y) {
    var d = cdrag, el = d.el; el.style.transform = ''; var hit = null;
    Array.prototype.forEach.call(barEl.querySelectorAll('.ve-tool.cz'), function (o) { if (o === el) return; var r = o.getBoundingClientRect(); if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) hit = o; });
    if (hit) { var after = !!(el.compareDocumentPosition(hit) & Node.DOCUMENT_POSITION_FOLLOWING); hit.parentNode.insertBefore(el, after ? hit.nextSibling : hit); d.moved = true; }
    var r2 = el.getBoundingClientRect(); el.style.transform = 'translate(' + (x - r2.left - r2.width / 2) + 'px,' + (y - r2.top - r2.height / 2) + 'px) scale(1.08)';
  }
  function cEnd(cancel) {
    clearTimeout(cT); clearInterval(cScroll); var d = cdrag; cdrag = null; if (!d) return; if (!d.on) return;
    d.el.style.transform = ''; d.el.classList.remove('drag'); cskip = true; setTimeout(function () { cskip = false; }, 60);
    if (d.moved && !cancel) {   // the tools on screen take their new order; hidden ones (Speed on a photo) keep their places
      var vis = Array.prototype.map.call(barEl.querySelectorAll('.ve-tool.cz'), function (o) { return o.getAttribute('data-k').slice(2); }), old = order(d.type), n = 0;
      saveOrder(d.type, old.map(function (k) { return vis.indexOf(k) >= 0 ? vis[n++] : k; }));
    }
    if (d.quick) st.customize = null; bar();
  }
  barEl.addEventListener('pointerdown', function (e) {
    if (e.button > 0) return; if (cdrag) cEnd(true); var el = e.target.closest('.ve-tool.cz'); if (!el) return;
    cdrag = { el: el, id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }; cT = setTimeout(cBegin, 200);
  });
  window.addEventListener('pointermove', function (e) {
    var d = cdrag; if (!d || e.pointerId !== d.id) return; d.x = e.clientX; d.y = e.clientY;
    if (!d.on) { if (Math.hypot(d.x - d.x0, d.y - d.y0) > 8) { if (st.customize && e.pointerType === 'mouse') { clearTimeout(cT); cBegin(); } else { clearTimeout(cT); cdrag = null; } } return; }   // moved before the hold: the row scrolls (in customize mode a mouse drags at once)
    cMove(d.x, d.y);
  });
  // the end of the press is heard on the window: the held tool is moved about in the row, and a moved node can miss its own pointerup
  ['pointerup', 'pointercancel'].forEach(function (n) { window.addEventListener(n, function (e) { if (cdrag && e.pointerId === cdrag.id) cEnd(false); }, true); });
  ['touchend', 'touchcancel'].forEach(function (n) { window.addEventListener(n, function (e) { if (cdrag && !e.touches.length) setTimeout(function () { if (cdrag) cEnd(false); }, 0); }, true); });
  barEl.addEventListener('touchmove', function (e) { if (cdrag && cdrag.on) e.preventDefault(); }, { passive: false });   // the held tool moves, the row does not scroll
  barEl.addEventListener('contextmenu', function (e) { if (e.target.closest('.ve-tool.cz')) e.preventDefault(); });
  barEl.addEventListener('wheel', function (e) { if (VE.desk) return; var t = barEl.querySelector('.ve-tools'); if (t && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { t.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });

  // ── All tools sheet (nl_video_all_tools_sheet.dart): 4 per row, 52 px circles ──
  var sheet = $('.ve-sheetwrap');
  function tile(o) { return '<button class="ve-tile' + (o.disabled ? ' off' : '') + (o.active ? ' accent' : '') + '" data-k="' + o.k + '"><span>' + ic(o.icon) + (o.star ? STAR : '') + (o.gem ? GEM : '') + '</span><em>' + o.label + '</em></button>'; }
  function allSheet() {
    var s = sel(), m = st.mode, groups = [];
    function g(name, keys) { var t = keys.map(function (k) { var o = toolState(k, s); if (o.hidden) return ''; o.k = 't:' + k; o.star = T[k][3]; o.gem = T[k][4]; return tile(o); }).join(''); if (t) groups.push([name, t]); }
    if (s && s.type === 'clip') CLIPGROUPS.forEach(function (x) { g(x[0], x[1]); });
    else if (s && s.type === 'audio') AUDIOGROUPS.forEach(function (x) { g(x[0], x[1]); });
    else if (s && s.type === 'overlay') { g('Edit', ['link', 'split', 'dup', 'replace', 'maintrack', 'del']); g('Look', ['filters', 'adjust', 'mask', 'opacity']); g('Frame and motion', ['crop', 'transform', 'animation']); g('Sound', ['volume', 'afade', 'denoise', 'isolate']); }
    else if (s && s.type === 'text') { g('Text', TEXT); g('Captions', CAPSET); }
    else if (s && s.type === 'shape') g('Shape', SHAPE);
    else if (m === 'audio') groups.push(['Your files', tile({ k: 'a:local', icon: 'phone_android', label: 'Local' }) + tile({ k: 'a:extract', icon: 'audiotrack', label: 'Extract' }) + tile({ k: 'a:record', icon: 'mic', label: 'Record' })], ['AI tools', tile({ k: 'a:tts', icon: 'record_voice_over', label: 'Text to speech', gem: 1 }) + tile({ k: 'a:sfx', icon: 'graphic_eq', label: 'AI sound effect', gem: 1 }) + tile({ k: 'a:music', icon: 'music_note', label: 'AI music', gem: 1 })]);
    else {
      var mt = {}; mainTools().forEach(function (o) { mt[o.k] = tile(o); });
      groups = [['Add', mt['m:audio'] + mt['m:text'] + mt['m:captions'] + mt['m:shape'] + mt['m:overlay']], ['Canvas', mt['m:ratio'] + mt['m:bg']], ['Arrange', mt['m:edit'] + (mt['m:layers'] || '') + (mt['m:reorder'] || '')]];
    }
    sheet.innerHTML = '<div class="ve-sheet"><i class="ve-grab"></i><b class="ve-st">All tools</b>' + groups.map(function (x) { return '<b class="ve-sg">' + x[0] + '</b><div class="ve-tiles">' + x[1] + '</div>'; }).join('') + '</div>';
    sheet.hidden = false; requestAnimationFrame(function () { sheet.classList.add('on'); });
  }
  function closeSheet() { sheet.classList.remove('on'); setTimeout(function () { if (!sheet.classList.contains('on')) sheet.hidden = true; }, 250); }
  VE.closeSheet = closeSheet;
  sheet.addEventListener('click', function (e) { var b = e.target.closest('[data-k]'); if (b) { closeSheet(); action(b.getAttribute('data-k')); } else if (e.target === sheet) closeSheet(); });

  // ── Quick Actions popup (timeline_quick_actions_overlay.dart) ──
  var quick = $('.ve-quick'), quickAt = 0;
  function quickKeys(type) { try { var v = JSON.parse(localStorage.getItem('ve_quick_' + type)); if (v && v.length === 5 && v.every(function (k) { return VE.QUICKALL[type].indexOf(k) >= 0; })) return v; } catch (e) {} return VE.QUICK[type]; }
  VE.quickKeys = quickKeys;
  VE.on('quick', function (hit) {
    var s = sel(); if (!s) return; var tl = $('.ve-tl'), tr = tl.getBoundingClientRect(), er = $('.ve-ed').getBoundingClientRect(), keys = quickKeys(s.type);
    var x = VE.clamp(hit.x, 0, tr.width), w = VE.clamp(hit.x + hit.w, 0, tr.width) - x, top = tr.top - er.top + hit.y, left = tr.left - er.left + x;
    quick.innerHTML = '<div class="ve-qhole" style="left:' + left + 'px;top:' + (top + 2) + 'px;width:' + w + 'px;height:' + (hit.h - 4) + 'px"></div><div class="ve-qpop">' +
      keys.map(function (k) { var o = toolState(k, s); return o.hidden ? '' : '<button data-k="t:' + k + '"' + (o.disabled ? ' class="off"' : '') + '>' + ic(o.icon) + '<em>' + o.label + '</em></button>'; }).join('') + '<button data-k="more">' + ic('tune') + '<em>More</em></button></div>';
    quickAt = performance.now();
    quick.hidden = false; var pop = quick.querySelector('.ve-qpop'), pw = pop.offsetWidth, ph = pop.offsetHeight, px = VE.clamp(left + w / 2 - pw / 2, 4, er.width - pw - 4), py = top - ph - 6; if (py < tr.top - er.top - 60) py = top + hit.h + 6;
    pop.style.left = px + 'px'; pop.style.top = py + 'px';
  });
  quick.addEventListener('click', function (e) { if (performance.now() - quickAt < 350) return; var b = e.target.closest('[data-k]'); quick.hidden = true; if (!b) return; var k = b.getAttribute('data-k'); if (k === 'more') VE.panels.quick(); else action(k); });
  VE.on('junction', function (i) { VE.panels.transition(i); });
  VE.on('addclip', function (hit) { var r = $('.ve-tl').getBoundingClientRect(); ops.addClip({ x: r.left + hit.x + hit.w, y: r.top + hit.y }); });
  VE.on('addfor', function (type) { if (type === 'audio') { VE.setMode('audio'); pick('audio', 'audio/*'); } else if (type === 'text') ops.addText(); else if (type === 'shape') { VE.setMode('shape'); VE.panels.shapeAdd(); } else pick('overlay'); });
  VE.on('edittext', function () { VE.panels.text(); });
  VE.on('gizmo', function (a) { if (a === 'del') ops.del(); else if (a === 'dup') ops.dup(); else if (a === 'edit') { if (st.sel && st.sel.type === 'shape') VE.panels.shapeEdit(); else VE.panels.text(true); } });
  var wheelT = 0; VE.on('wheelscale', function () { if (!wheelT) { VE.pushHist('Resize'); ctl(); } clearTimeout(wheelT); wheelT = setTimeout(function () { wheelT = 0; }, 500); });   // the undo step is recorded before the first wheel tick

  // ── top bar + control row ──
  function ctl() {
    var tot = VE.total(), s = sel(), nine = Math.abs(VE.ratio() - 9 / 16) < 0.01;
    $('[data-a="play"]').classList.toggle('on', st.playing); $('[data-a="play"]').classList.toggle('dim', tot <= 0);
    $$('[data-a="undo"]').forEach(function (b) { b.classList.toggle('off', !VE.hist.undo.length); }); $$('[data-a="redo"]').forEach(function (b) { b.classList.toggle('off', !VE.hist.redo.length); });
    $('[data-ratio]').textContent = VE.P.ratio === 'original' ? 'Original' : VE.P.ratio;
    $('[data-a="guides"]').classList.toggle('off', !nine); $('[data-a="guides"]').classList.toggle('accent', nine && !!st.guides);
    $('[data-a="full"] .ms').textContent = st.full ? 'fullscreen_exit' : 'fullscreen';
    $('[data-res]').textContent = VE.P.exp.res; time(); kfCtl();
  }
  function kfCtl() {   // diamond: any visual item selected, filled on a keyframe; curve: playhead strictly between two keyframes
    var s = sel(), ok = !!s && s.type !== 'audio', local = ok ? VE.kfLocal(s.type, s.it) : 0, kb = $('[data-a="kf"]'), ib = $('[data-a="interp"]');
    kb.classList.toggle('off', !ok); kb.classList.toggle('on', ok && !!VE.kfAt(s.it, local)); ib.classList.toggle('off', !(ok && VE.kfLeft(s.it, local)));
  }
  VE.on('seek', kfCtl);
  function time() { $('.ve-time').textContent = VE.fmtClock(st.pos) + ' / ' + VE.fmtClock(VE.total()); }
  VE.on('seek', time);
  function step(redo) { var re = VE.panels.suspend(); VE.pause(); if (redo) VE.redo(); else VE.undo(); if (re && VE.desk && st.sel) re(); }
  VE.step = step; VE.on('hist', ctl);
  $('.ve-ed').addEventListener('click', function (e) {
    var b = e.target.closest('[data-a]'); if (!b) return; var a = b.getAttribute('data-a');
    if (a === 'play') VE.toggle();
    else if (a === 'undo') step(false); else if (a === 'redo') step(true);
    else if (a === 'full') { st.full = !st.full; root.classList.toggle('full', st.full); ctl(); VE.pv.fit(); VE.pv.req(); }
    else if (a === 'frame') VE.saveFrame();
    else if (a === 'kf') { if (!b.classList.contains('off')) { VE.pause(); VE.kfToggle(); } }
    else if (a === 'interp') { if (b.classList.contains('off')) return VE.toast('You must move playback between 2 keyframes'); VE.panels.interpolation(); }
    else if (a === 'ratio') VE.panels.ratio();
    else if (a === 'zin') VE.tl.zoomTo(st.zoom * 1.4); else if (a === 'zout') VE.tl.zoomTo(st.zoom / 1.4); else if (a === 'zfit') VE.tl.fit();
    else if (a === 'guides') { if (b.classList.contains('off')) return VE.toast('Guidelines are only available for 9:16 ratio'); VE.panels.guides(); }
    else if (a === 'resize') VE.toast('Drag up or down to resize');
    else if (a === 'focus') VE.focus();
    else if (a === 'keys') keysDialog();
    else if (a === 'settings') VE.exportSettings();
    else if (a === 'export') VE.exportStart();
    else if (a === 'close') VE.store.close();   // saved, back to the list of projects
  });
  // long press on a control shows its name (new look)
  var nameT = 0; $('.ve-ctl').addEventListener('pointerdown', function (e) { var b = e.target.closest('[data-tip],[title]'); if (!b || e.pointerType === 'mouse') return; nameT = setTimeout(function () { VE.toast(b.getAttribute('data-tip') || b.getAttribute('title')); }, 500); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (n) { $('.ve-ctl').addEventListener(n, function () { clearTimeout(nameT); }); });
  // resize handle between preview and tracks: 0.15 .. 0.70
  (function () {
    var hd = $('[data-a="resize"]'), d = null;
    function apply() { $('.ve-ed').style.setProperty('--split', st.split); VE.tl.resize(); VE.pv.fit(); VE.pv.req(); }
    // the sizes the person dragged to are remembered in this browser (web only): the split per layout, the side panel's width
    function load(k) { try { var v = parseFloat(localStorage.getItem(k)); return isFinite(v) ? v : null; } catch (e) { return null; } }
    function keep(k, v) { try { localStorage.setItem(k, String(Math.round(v * 1000) / 1000)); } catch (e) {} }
    function splitKey() { return VE.desk ? 've_split_desk' : 've_split_phone'; }
    function splitLim(v) { return VE.clamp(v, VE.desk ? 0.2 : 0.15, VE.desk ? 0.6 : 0.7); }
    [hd, $('.ve-div')].forEach(function (hd) {
      hd.addEventListener('pointerdown', function (e) { hd.setPointerCapture(e.pointerId); hd.classList.add('drag'); d = { y: e.clientY, s: st.split, h: VE.desk ? $('.ve-ed').clientHeight : $('.ve-prev').clientHeight + $('.ve-tl').clientHeight }; });
      hd.addEventListener('pointermove', function (e) { if (!d) return; st.split = splitLim(d.s - (e.clientY - d.y) / d.h); apply(); });
      ['pointerup', 'pointercancel'].forEach(function (n) { hd.addEventListener(n, function () { if (d && d.s !== st.split) keep(splitKey(), st.split); d = null; hd.classList.remove('drag'); }); });
      hd.addEventListener('dblclick', function () { st.split = VE.desk ? 0.34 : 0.353; keep(splitKey(), st.split); apply(); });   // double click: back to the app's split
    });
    var ih = $('.ve-idiv'), id = null, ed = $('.ve-ed'), inspWant = load('ve_insp_w');   // the width asked for; the window may hold less
    function inspLim(w) { var room = ed.clientWidth ? ed.clientWidth - 132 - 380 : 640; return Math.round(VE.clamp(w, 300, Math.max(300, Math.min(640, room)))); }
    function inspSet(w) { if (w) ed.style.setProperty('--insw', inspLim(w) + 'px'); }
    inspSet(inspWant);
    ih.addEventListener('pointerdown', function (e) { ih.setPointerCapture(e.pointerId); ih.classList.add('drag'); id = { x: e.clientX, w: $('.ve-insp').offsetWidth || $('.ve-panel').offsetWidth || 380 }; });
    ih.addEventListener('pointermove', function (e) { if (!id) return; inspWant = inspLim(id.w - (e.clientX - id.x)); inspSet(inspWant); VE.pv.fit(); VE.pv.req(); });
    ['pointerup', 'pointercancel'].forEach(function (n) { ih.addEventListener(n, function () { if (id && inspWant) keep('ve_insp_w', inspWant); id = null; ih.classList.remove('drag'); }); });
    ih.addEventListener('dblclick', function () { inspWant = null; ed.style.removeProperty('--insw'); try { localStorage.removeItem('ve_insp_w'); } catch (e) {} VE.pv.fit(); VE.pv.req(); });
    // desktop (from 1000 px): rail + inspector + header-column timeline, the workspace fills the window under the site header
    function mode() {
      var was = VE.desk, foc = root.classList.contains('focus'), w = foc ? window.innerWidth : root.parentNode.clientWidth || root.clientWidth; VE.desk = w >= 1000; root.classList.toggle('desk', VE.desk);
      if (foc && !VE.desk) return focus(false);   // focus mode is a desktop layout
      if (VE.desk && !foc) { var top = root.getBoundingClientRect().top + window.scrollY; root.style.height = Math.max(520, window.innerHeight - Math.max(top, 64) - 8) + 'px'; } else root.style.height = '';
      if (was !== VE.desk) { var sv = load(splitKey()); st.split = sv ? splitLim(sv) : VE.desk ? 0.34 : 0.353; VE.tl.setDesk(VE.desk); bar(); }
      if (VE.desk) inspSet(inspWant);
      apply();
    }
    // ── focus mode (web only, desktop): the editor takes the whole window, the site header and the page around it are hidden ──
    function focus(on) {
      on = on == null ? !root.classList.contains('focus') : !!on; if (on && !VE.desk) return;
      root.classList.toggle('focus', on); document.documentElement.classList.toggle('ve-focus', on);
      var b = $('[data-a="focus"]'); if (b) { b.querySelector('.ms').textContent = on ? 'close_fullscreen' : 'open_in_full'; b.setAttribute('data-tip', on ? 'Leave focus mode' : 'Focus mode'); b.setAttribute('aria-label', on ? 'Leave focus mode' : 'Focus mode'); b.classList.toggle('accent', on); }
      mode();
    }
    VE.focus = focus; VE.layout = mode;
    window.addEventListener('resize', mode); mode(); setTimeout(mode, 400);
  })();
  root.addEventListener('click', function (e) { var b = e.target.closest('[data-p]'); if (!b) return; var a = b.getAttribute('data-p'); if (a === 'demo') VE.demo(); });

  ['change', 'sel', 'playing'].forEach(function (n) { VE.on(n, bar); });
  VE.on('sel', function () { if (st.panelOpen && VE.layersOpen && VE.layersOpen()) VE.layersRefresh(); else if (st.panelOpen) VE.closePanel(); quick.hidden = true; });   // Layers stays open and follows the selection, as in the app

  // ── keyboard: Space, Delete, Ctrl/⌘+Z, Shift+Z, S ──
  document.addEventListener('keydown', function (e) {
    var tg = e.target, typing = tg.tagName === 'TEXTAREA' || tg.tagName === 'SELECT' || tg.isContentEditable || (tg.tagName === 'INPUT' && !/^(range|checkbox|radio|button|color|file)$/.test(tg.type));
    if (!dlg.hidden && dlg.querySelector('.ve-keys') && (e.key === 'Escape' || e.key === '?')) { e.preventDefault(); dlg.hidden = true; return; }   // the shortcuts sheet
    if (typing || root.getAttribute('data-state') !== 'editor' || !dlg.hidden || !$('.ve-screen').hidden) return;
    var k = e.key, mod = e.ctrlKey || e.metaKey;
    if (tg.tagName === 'INPUT' && tg.type === 'range' && /^Arrow/.test(k)) return;   // arrows move a focused slider
    if (e.code === 'Space') { e.preventDefault(); VE.toggle(); }
    else if (mod && (k === 'z' || k === 'Z')) { e.preventDefault(); step(e.shiftKey); }
    else if (mod && (k === 'y' || k === 'Y')) { e.preventDefault(); step(true); }
    else if (mod) return;
    else if (k === 'Delete' || k === 'Backspace') { if (st.sel && !st.panelOpen) { e.preventDefault(); ops.del(); } }
    else if (k === 's' || k === 'S') { if (!st.panelOpen) { if (!st.sel) ops.editClip(); ops.split(); } }
    else if (k === 'Escape') { if (st.full) $('[data-a="full"]').click(); else if (!quick.hidden) quick.hidden = true; else if (!sheet.hidden) closeSheet(); else if (st.panelOpen) VE.closePanel(); else if (root.classList.contains('focus')) VE.focus(false); else back(); }
    else if (k === '?') { e.preventDefault(); keysDialog(); }
    else if ((k === 'f' || k === 'F') && !e.altKey) { if (VE.desk) { e.preventDefault(); VE.focus(); } }
    else if (k === 'ArrowLeft' || k === 'ArrowRight') { e.preventDefault(); VE.pause(); VE.seek(st.pos + (k === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 1000 : 1000 / 30)); }
  });
  // ── keyboard shortcuts (web only): the cheat sheet (?), the list in the side panel, the names on hover ──
  function keysHtml() { return '<dl class="ve-keys">' + KEYS.filter(function (k) { return VE.desk || k[0] !== 'F'; }).map(function (k) { return '<dt>' + k[0].split(' ').map(function (x) { return '<kbd>' + esc(x) + '</kbd>'; }).join('') + '</dt><dd>' + esc(k[1]) + '</dd>'; }).join('') + '</dl>'; }
  function keysDialog() { VE.dialog({ title: 'Keyboard shortcuts', html: keysHtml(), buttons: [{ t: 'Close' }] }); }
  VE.keysDialog = keysDialog;
  var TIPS = { undo: ['Undo', MOD + ' Z'], redo: ['Redo', MAC ? '⌘ ⇧ Z' : 'Ctrl Y'], play: ['Play / Pause', 'Space'], full: ['Fullscreen', ''], frame: ['Save frame', ''], guides: ['Guidelines', ''],
    kf: ['Keyframe', ''], interp: ['Interpolation', ''], zin: ['Zoom in', ''], zout: ['Zoom out', ''], zfit: ['Fit timeline', ''], resize: ['Resize (drag)', ''], focus: ['Focus mode', 'F'], keys: ['Keyboard shortcuts', '?'], close: ['Close project', ''] };
  $$('[data-a]').forEach(function (b) {
    var t = TIPS[b.getAttribute('data-a')]; if (!t) return;
    b.setAttribute('data-tip', t[0]); if (!b.getAttribute('aria-label')) b.setAttribute('aria-label', t[0]); if (t[1]) b.setAttribute('aria-keyshortcuts', t[1].replace('⌘', 'Meta').replace('⇧', 'Shift').replace(/ /g, '+')); b.removeAttribute('title');
  });
  var tip = h('<div class="ve-tip" role="tooltip" hidden></div>'), tipFor = null, tipT = 0; root.appendChild(tip);
  function tipHide() { clearTimeout(tipT); tipFor = null; tip.hidden = true; }
  function tipShow(b) {
    var t = TIPS[b.getAttribute('data-a')], key = t ? t[1] : '';
    tip.innerHTML = esc(b.getAttribute('data-tip')) + (key ? ' ' + key.split(' ').map(function (x) { return '<kbd>' + esc(x) + '</kbd>'; }).join('') : ''); tip.hidden = false;
    var R = root.getBoundingClientRect(), r = b.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight, y = r.bottom - R.top + 6;
    if (y + th > R.height - 4) y = r.top - R.top - th - 6;
    tip.style.left = VE.clamp(r.left - R.left + r.width / 2 - tw / 2, 4, R.width - tw - 4) + 'px'; tip.style.top = Math.max(4, y) + 'px';
  }
  root.addEventListener('pointerover', function (e) {
    if (e.pointerType && e.pointerType !== 'mouse') return; var b = e.target.closest('[data-tip]');
    if (b === tipFor) return; tipHide(); if (!b || !root.contains(b)) return; tipFor = b; tipT = setTimeout(function () { if (tipFor === b && document.body.contains(b)) tipShow(b); }, 450);
  });
  root.addEventListener('pointerout', function (e) { if (tipFor && !tipFor.contains(e.relatedTarget)) tipHide(); });
  root.addEventListener('pointerdown', tipHide, true); window.addEventListener('blur', tipHide);

  // ── leaving the page while a video is exported or the microphone records loses that work: the browser asks first ──
  window.addEventListener('beforeunload', function (e) {
    if ((VE.exportBusy && VE.exportBusy()) || (VE.recActive && VE.recActive())) { e.preventDefault(); e.returnValue = ''; return ''; }
  });
})();
