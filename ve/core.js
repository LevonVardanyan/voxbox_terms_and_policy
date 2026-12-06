// VoxBox video editor (web port of the app's editor) — model, history, timeline maths.
// Times are milliseconds, positions/sizes are 0..1 fractions of the canvas, as in the app.
(function () {
  var root = document.getElementById('ved'); if (!root) return;
  var VE = window.VE = { root: root, media: {}, ev: {} };
  VE.$ = function (s, r) { return (r || root).querySelector(s); };
  VE.$$ = function (s, r) { return Array.prototype.slice.call((r || root).querySelectorAll(s)); };
  VE.on = function (n, f) { (VE.ev[n] = VE.ev[n] || []).push(f); };
  VE.emit = function (n, a) { (VE.ev[n] || []).forEach(function (f) { f(a); }); };
  VE.clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  VE.esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

  // ── theme (video_editor_theme.dart) ──
  VE.C = { scaffold: '#0C0C0E', container: '#161618', mode: '#222226', sample: '#2B2B30', track: '#222226', control: '#3A3A41', accent: '#5DB3E3',
    textLight: '#D2D2D2', textMuted: '#94949E', textDark: '#6E6E78', textDisabled: '#4A4A52', border: '#2F2F35', borderLight: '#55555E', mark: '#3A3A41' };

  // ── project ──
  VE.FX0 = { filter: 0, intensity: 1, exposure: 0, contrast: 0, saturation: 0, warmth: 0, tint: 0, sharpness: 0, vignette: 0, highlights: 0, shadows: 0, fade: 0, vibrance: 0, whites: 0, blacks: 0 };
  VE.TF0 = { flipH: false, flipV: false, rot: 0, fill: false, x: 0.5, y: 0.5, scale: 1 };
  function blank() {
    return { nid: 1, zv: 1, ratio: 'original', lockedRatio: null, bg: { type: 'none', color: '#000000', grad: { kind: 'linear', angle: 90, c1: '#3F51B5', c2: '#E91E63' }, img: null },
      clips: [], audio: [], texts: [], overlays: [], shapes: [], mainMuted: false, exp: { res: '720P', fps: 30, mbps: 10, mute: false } };
  }
  VE.P = blank();
  VE.st = { pos: 0, playing: false, zoom: 0.5, sel: null, mode: 'default', split: 0.353, reorder: false, slip: null, guides: false, peek: null, hidden: { text: {}, overlay: {}, shape: {} }, amuted: {}, full: false, transform: false };
  VE.LANES = ['audio', 'texts', 'overlays', 'shapes'];
  VE.id = function () { return VE.P.nid++; };
  VE.newClip = function (m) {
    return { id: VE.id(), mid: m.id, kind: m.kind, a: 0, b: m.kind === 'photo' ? 3000 : m.dur, speed: 1, pitch: true, vol: 100, fadeIn: 0, fadeOut: 0, fic: 0, foc: 0,
      fx: Object.assign({}, VE.FX0), opacity: 1, tf: Object.assign({}, VE.TF0), crop: { l: 0, t: 0, r: 1, b: 1, rot: 0 }, mask: null, bgBlur: 0, bgFx: false, trans: null, animIn: null, animOut: null, detached: false };
  };
  VE.reset = function () { VE.P = blank(); VE.hist.undo = []; VE.hist.redo = []; VE.st.pos = 0; VE.st.sel = null; VE.st.mode = 'default'; VE.st.reorder = false; VE.st.slip = null; };

  // ── main-track maths (video_track.dart) ──
  VE.dur = function (c) { return (c.b - c.a) / (c.speed || 1); };
  VE.overlaps = function (clips) {
    clips = clips || VE.P.clips; var out = [], inc = 0;
    for (var i = 0; i < clips.length; i++) {
      var ov = 0;
      if (i < clips.length - 1) {
        var t = clips[i].trans; ov = t && t.type ? t.dur : 0;
        var room = VE.dur(clips[i]) - inc; if (ov > room) ov = Math.max(0, room);
        var dn = VE.dur(clips[i + 1]); if (ov > dn) ov = Math.max(0, dn);
      }
      out.push(ov); inc = ov;
    }
    return out;
  };
  VE.starts = function () { var ov = VE.overlaps(), s = [], p = 0; VE.P.clips.forEach(function (c, i) { s.push(p); p += VE.dur(c) - ov[i]; }); return s; };
  VE.mainTotal = function () { var ov = VE.overlaps(), p = 0; VE.P.clips.forEach(function (c, i) { p += VE.dur(c) - ov[i]; }); return p; };
  VE.total = function () { return Math.round(VE.contentEnd()); };   // the project lasts as long as its longest content
  VE.contentEnd = function () {   // the end of the longest content (lane background)
    var t = VE.mainTotal();
    VE.LANES.forEach(function (k) { VE.P[k].forEach(function (tr) { tr.forEach(function (it) { t = Math.max(t, it.start + VE.idur(it)); }); }); });
    return t;
  };
  // visual spans: with a transition each side is shortened by half of it
  VE.spans = function () {
    var ov = VE.overlaps(), st = VE.starts();
    return VE.P.clips.map(function (c, i) { var s = st[i] + (i ? ov[i - 1] / 2 : 0), e = st[i] + VE.dur(c) - ov[i] / 2; return { s: s, e: e, start: st[i] }; });
  };
  VE.clipIndexAt = function (t) { var sp = VE.spans(); for (var i = 0; i < sp.length; i++) if (t < sp[i].e) return i; return sp.length - 1; };
  VE.clipById = function (id) { for (var i = 0; i < VE.P.clips.length; i++) if (VE.P.clips[i].id === id) return VE.P.clips[i]; return null; };
  // secondary items: {start, a, b, speed} (audio / overlay) or {start, dur} (text)
  VE.idur = function (it) { return it.dur != null && it.a == null ? it.dur : (it.b - it.a) / (it.speed || 1); };
  VE.KEY = { audio: 'audio', text: 'texts', overlay: 'overlays', shape: 'shapes' };
  VE.find = function (type, id) {
    if (type === 'clip') { var i = VE.P.clips.indexOf(VE.clipById(id)); return i < 0 ? null : { it: VE.P.clips[i], index: i }; }
    var trs = VE.P[VE.KEY[type]];
    for (var t = 0; t < trs.length; t++) for (var k = 0; k < trs[t].length; k++) if (trs[t][k].id === id) return { it: trs[t][k], track: t, index: k };
    return null;
  };
  VE.selItem = function () { var s = VE.st.sel; if (!s) return null; var f = VE.find(s.type, s.id); return f ? f.it : null; };
  VE.fits = function (track, it, skip) { var s = it.start, e = s + VE.idur(it); return track.every(function (o) { return o === skip || o.id === it.id || e <= o.start + 0.5 || s >= o.start + VE.idur(o) - 0.5; }); };
  // ── layers (services/layer_order.dart): every overlay, shape and text has a depth of its own (it.z, higher is in front) across all kinds.
  //    The bands are where a kind starts in a project that was never reordered: overlays < shapes < text. ──
  VE.ZBAND = { overlay: 0, shape: 75000, text: 100000 };
  var VIS = VE.VIS = [['overlay', 'overlays'], ['shape', 'shapes'], ['text', 'texts']];
  function visEach(fn) { VIS.forEach(function (k) { (VE.P[k[1]] || []).forEach(function (tr, ti) { tr.forEach(function (it) { fn(it, k[0], ti); }); }); }); }
  VE.zFix = function () {
    var P = VE.P;
    if (!P.zv) {   // a project saved before items had a depth: the depth comes from the track order (track 0 in front), so the picture stays as it was
      VIS.forEach(function (k) { var trs = P[k[1]] || []; trs.forEach(function (tr, ti) { tr.forEach(function (it) { if (it.z == null) it.z = VE.ZBAND[k[0]] + trs.length - ti; }); }); }); P.zv = 1;
    }
    var front = 0, miss = []; visEach(function (it, type) { if (it.z == null) miss.push([it, type]); else if (it.z > front) front = it.z; });
    miss.forEach(function (m) { front = m[0].z = Math.max(front + 1, VE.ZBAND[m[1]] + 1); });   // a new item goes in front of every layer, whatever its kind (_frontZOrder)
  };
  function zCmp(a, b) { return b.z - a.z || VE.ZBAND[b.type] - VE.ZBAND[a.type] || a.track - b.track; }
  // the visual layers FRONT first: those on screen at t, or (all) every layer of the project, a set of auto captions being one layer shown by its first caption
  VE.layers = function (t, all) {
    var out = [], sets = {};
    visEach(function (it, type, ti) {
      var e = { it: it, id: it.id, type: type, track: ti, z: it.z == null ? 1e9 : it.z, sid: it.cap ? it.cap.sid : null };
      if (!all) { var l = t - it.start; if (l < 0 || l >= VE.idur(it)) return; }
      else if (e.sid != null) { var o = sets[e.sid]; if (o) { if (it.start < o.it.start) { o.it = it; o.id = it.id; o.track = ti; } return; } sets[e.sid] = e; }
      out.push(e);
    });
    return out.sort(zCmp);
  };
  // LayerOrder.reorder: entry `from` of the listed layers goes to place `to`. The listed layers keep the depths they had between them and only swap them.
  VE.zReorder = function (layers, from, to) {
    if (from === to || from < 0 || from >= layers.length) return {};
    var moved = layers.slice(), e = moved.splice(from, 1)[0]; moved.splice(VE.clamp(to, 0, moved.length), 0, e);
    var slots = layers.map(function (l) { return l.z; }).sort(function (a, b) { return a - b; }), out = {}, i;
    for (i = 1; i < slots.length; i++) if (slots[i] <= slots[i - 1]) slots[i] = slots[i - 1] + 1;
    for (i = 0; i < moved.length; i++) out[moved[i].id] = slots[slots.length - 1 - i];
    return out;
  };
  function setMates(id, fn) {   // the item, and with it the whole caption set it belongs to
    var sid = null; visEach(function (it) { if (it.id === id && it.cap) sid = it.cap.sid; });
    visEach(function (it) { if (it.id === id || (sid != null && it.cap && it.cap.sid === sid)) fn(it); });
  }
  VE.layerMove = function (layers, from, to) {   // one undo step
    var z = VE.zReorder(layers, from, to); if (!Object.keys(z).length) return false;
    return VE.act('Reorder layers', function () { Object.keys(z).forEach(function (id) { setMates(+id, function (it) { it.z = z[id]; }); }); });
  };
  VE.layerFlag = function (id, key, on) { return VE.act(key === 'hidden' ? (on ? 'Hide layer' : 'Show layer') : (on ? 'Lock layer' : 'Unlock layer'), function () { setMates(id, function (it) { if (on) it[key] = true; else delete it[key]; }); }); };
  VE.place = function (type, it, forceNew) {   // first track where it fits, otherwise a new track
    var trs = VE.P[VE.KEY[type]];
    if (!forceNew) for (var t = 0; t < trs.length; t++) if (VE.fits(trs[t], it)) { trs[t].push(it); return t; }
    trs.push([it]); return trs.length - 1;
  };
  VE.prune = function () { VE.LANES.forEach(function (k) { var t = VE.P[k]; while (t.length && !t[t.length - 1].length) t.pop(); }); };

  // ── ratio ──
  VE.RATIOS = ['original', '9:16', '1:1', '16:9', '4:3', '3:4', '4:5', '5:4', '21:9'];
  VE.ratio = function () {
    var r = VE.P.ratio;
    if (r === 'original') {
      if (VE.P.lockedRatio) return VE.P.lockedRatio;
      var c = VE.P.clips[0], m = c && VE.media[c.mid]; if (m && m.w && m.h) return m.w / m.h; return 9 / 16;
    }
    var p = r.split(':'); return +p[0] / +p[1];
  };

  // ── history: 50 snapshots, one step per action or drag ──
  VE.hist = { undo: [], redo: [] };
  VE.snap = function () { return JSON.stringify(VE.P); };
  function push(name, before) { VE.hist.undo.push({ name: name, s: before, pos: VE.st.pos }); if (VE.hist.undo.length > 50) VE.hist.undo.shift(); VE.hist.redo = []; }
  VE.flush = function () {};   // an open panel records its pending change first (set by panels.js)
  VE.pushHist = function (name) { VE.flush(); push(name, VE.snap()); };
  VE.commit = function (name, before) { if (before == null || before === VE.snap()) return false; push(name, before); VE.emit('hist'); return true; };
  // ── linked items (services/linked_items.dart): an item linked to a main clip keeps its distance from the clip's start ──
  VE.linkPos = function () { var s = VE.starts(), o = {}; VE.P.clips.forEach(function (c, i) { o[c.id] = s[i]; }); return o; };   // clip id -> start
  VE.clipUnder = function (ms) { if (ms < 0) return null; var s = VE.starts(), cl = VE.P.clips; for (var i = 0; i < cl.length; i++) if (ms >= s[i] && ms < s[i] + VE.dur(cl[i])) return cl[i]; return null; };
  VE.linkOpt = null;   // set by an action for its own follow: {splits: {clipId: {right, at}}, del: {clipId: 1}, relink: {clipId: 1}, noMove}
  VE.linkFollow = function (old) {   // LinkedItems.follow: after a main-track change
    var opt = VE.linkOpt || {}; VE.linkOpt = null; var P = VE.P, res = { moved: 0, unlinked: 0, deleted: 0 };
    if (!old || !VE.LANES.some(function (k) { return P[k].some(function (tr) { return tr.some(function (it) { return it.link != null; }); }); })) return res;
    var np = VE.linkPos(), sp = opt.splits || {}, del = opt.del || {}, rel = opt.relink || {}, splitOld = {}, deltas = {}, landed = [];
    Object.keys(sp).forEach(function (k) { splitOld[sp[k].right] = sp[k].at; });
    if (!opt.noMove) Object.keys(np).forEach(function (id) { var o = old[id] != null ? old[id] : splitOld[id]; if (o != null && Math.abs(o - np[id]) > 0.01) deltas[id] = np[id] - o; });
    VE.LANES.forEach(function (key) { P[key].forEach(function (tr) {
      for (var i = tr.length - 1; i >= 0; i--) {
        var it = tr[i], id = it.link; if (id == null) continue;
        if (del[id]) { tr.splice(i, 1); res.deleted++; continue; }
        if (sp[id] && it.start >= sp[id].at - 0.5) it.link = id = sp[id].right;   // a split hands the items over its right half to that half
        if (rel[id]) { var u = VE.clipUnder(it.start); if (u && u.id !== id) it.link = id = u.id; }
        if (!(id in np)) { delete it.link; res.unlinked++; continue; }           // its clip left the main track
        if (deltas[id]) { var d = Math.max(deltas[id], -it.start); if (d) { it.start += d; res.moved++; if (key !== 'audio') landed.push([key, tr, it]); } }   // never before 0:00
      }
    }); });
    // An item that followed its clip onto another item of its track: the app leaves the two on top of each other (LinkedItems.follow only shifts).
    // A web track holds one item at a time (a drop onto another item is refused), so the follower moves to the first track with room, or a new one; its link and time stay.
    if (!VE.linkLive) landed.forEach(function (q) {
      var trs = P[q[0]], tr = q[1], it = q[2]; if (tr.indexOf(it) < 0 || VE.fits(tr, it)) return;
      tr.splice(tr.indexOf(it), 1); for (var t = 0; t < trs.length; t++) if (VE.fits(trs[t], it)) { trs[t].push(it); res.pushed = (res.pushed || 0) + 1; return; }
      trs.push([it]); res.pushed = (res.pushed || 0) + 1;
    });
    return res;
  };
  VE.linkSettle = function (clipIds) {   // after a live follow: the followers that ended on another item of their track get a track with room
    var P = VE.P; ['texts', 'overlays', 'shapes'].forEach(function (key) { var trs = P[key]; trs.slice().forEach(function (tr) { tr.slice().forEach(function (it) {
      if (it.link == null || !clipIds[it.link] || VE.fits(tr, it)) return; tr.splice(tr.indexOf(it), 1);
      for (var t = 0; t < trs.length; t++) if (VE.fits(trs[t], it)) { trs[t].push(it); return; } trs.push([it]);
    }); }); });
  };
  VE.act = function (name, fn) { VE.flush(); var b = VE.snap(), lp = VE.linkPos(); VE.linkOpt = null; if (fn() === false) return false; VE.linkFollow(lp); VE.prune(); push(name, b); VE.changed(); return true; };
  var dragBefore = null, dragLink = null, dragLink0 = null;
  VE.dragBegin = function () { VE.flush(); dragBefore = VE.snap(); dragLink = VE.linkPos(); };
  VE.dragFollow = function () {   // while the right edge of a main clip is dragged, the items linked to the later clips move with them (the app sends a trim event per move)
    if (dragBefore == null) return; if (!dragLink0) dragLink0 = dragLink; VE.linkLive = true; var o = VE.linkOpt; VE.linkFollow(dragLink); VE.linkOpt = o; VE.linkLive = false; dragLink = VE.linkPos();
  };
  VE.dragEnd = function (name) { if (dragBefore == null) return; if (dragLink0) { var lp = VE.linkPos(), mv = {}; Object.keys(lp).forEach(function (id) { if (dragLink0[id] != null && Math.abs(dragLink0[id] - lp[id]) > 0.01) mv[id] = 1; }); dragLink0 = null; VE.linkSettle(mv); } VE.linkFollow(dragLink); VE.prune(); if (dragBefore !== VE.snap()) push(name, dragBefore); dragBefore = null; VE.changed(); };
  VE.dragCancel = function () { dragLink0 = null; if (dragBefore != null) { VE.P = JSON.parse(dragBefore); dragBefore = null; VE.changed(); } };
  function restore(from, to, word) {
    var e = from.pop(), was = VE.st.sel; if (!e) return;
    to.push({ name: e.name, s: VE.snap(), pos: VE.st.pos }); VE.P = JSON.parse(e.s); VE.st.pos = e.pos;
    VE.toast(word + ': ' + e.name); VE.changed();
    if (was && was.type === 'clip' && VE.P.clips.length) { var at = VE.P.clips[VE.clipIndexAt(VE.st.pos)]; if (!VE.st.sel || VE.st.sel.id !== at.id) { VE.st.sel = { type: 'clip', id: at.id }; VE.emit('sel'); } }   // the clip rail stays open, on the clip under the playhead
  }
  VE.undo = function () { restore(VE.hist.undo, VE.hist.redo, 'Undo'); };
  VE.redo = function () { restore(VE.hist.redo, VE.hist.undo, 'Redo'); };

  VE.changed = function () {
    var s = VE.st.sel; if (s && !VE.find(s.type, s.id)) VE.st.sel = null;
    VE.zFix();
    VE.st.pos = VE.clamp(VE.st.pos, 0, Math.max(0, VE.total() - 1));
    VE.emit('change');
  };
  VE.select = function (type, id) {
    VE.st.sel = type ? { type: type, id: id } : null; VE.st.transform = false;
    if (type && type !== 'clip') VE.st.mode = type; else if (type === 'clip' && VE.st.mode !== 'background') VE.st.mode = 'default';
    VE.emit('sel');
  };
  VE.setMode = function (m) { VE.st.mode = m; VE.st.sel = null; VE.st.transform = false; VE.emit('sel'); };
  VE.seek = function (t, keep) {
    VE.st.pos = VE.clamp(t, 0, Math.max(0, VE.total() - 1));
    var s = VE.st.sel;   // a selected main clip follows the playhead
    if (!keep && s && s.type === 'clip' && VE.P.clips.length) { var c = VE.P.clips[VE.clipIndexAt(VE.st.pos)]; if (c && c.id !== s.id) { VE.st.sel = { type: 'clip', id: c.id }; VE.emit('sel'); } }
    VE.emit('seek');
  };

  // ── formats ──
  VE.fmtClock = function (ms) { var s = Math.floor(ms / 1000), m = Math.floor(s / 60); s -= m * 60; return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s; };
  VE.fmtDur = function (ms) { var s = ms / 1000; if (s < 60) return s.toFixed(1) + 's'; var m = Math.floor(s / 60); s -= m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1); };
  VE.fmtFade = function (ms) { return ms < 1000 ? Math.round(ms) + 'ms' : (ms / 1000).toFixed(1) + 's'; };

  // ── snapping (snap_helper.dart): playhead, 0 and every item edge ──
  VE.snapPoints = function (skipId) {
    var pts = [VE.st.pos, 0];
    VE.spans().forEach(function (sp, i) { if (VE.P.clips[i].id !== skipId) pts.push(sp.s, sp.e); });
    VE.LANES.forEach(function (k) { VE.P[k].forEach(function (tr) { tr.forEach(function (it) { if (it.id !== skipId) pts.push(it.start, it.start + VE.idur(it)); }); }); });
    return pts;
  };
  VE.snapTo = function (t, pts) { var th = 50 / VE.st.zoom, best = null, bd = th; pts.forEach(function (p) { var d = Math.abs(p - t); if (d <= bd) { bd = d; best = p; } }); return best; };

  // ── toast ──
  var toastT = 0;
  VE.toast = function (t) { var el = VE.$('.ve-toast'); if (!el) return; el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { el.classList.remove('on'); }, 1800); };

  // ── fade curves (audio_fade_sheet.dart): Linear, Ease In, Ease Out, Smooth, Equal Power ──
  VE.CURVES = ['Linear', 'Ease In', 'Ease Out', 'Smooth', 'Equal Power'];
  VE.curve = function (k, t) { t = VE.clamp(t, 0, 1); return k === 1 ? t * t : k === 2 ? 1 - (1 - t) * (1 - t) : k === 3 ? t * t * (3 - 2 * t) : k === 4 ? Math.sqrt(t) : t; };
  VE.fadeGain = function (it, off, len) {   // off = ms from the item's start on the timeline
    var g = 1;
    if (it.fadeIn > 0 && off < it.fadeIn) g *= VE.curve(it.fic || 0, off / it.fadeIn);
    if (it.fadeOut > 0 && off > len - it.fadeOut) g *= VE.curve(it.foc || 0, (len - off) / it.fadeOut);
    return g;
  };
  // ── keyframes (clip_keyframe.dart, KeyframeInterpolator.kt): position, scale, rotation and opacity at a time of the item;
  //    the curve of a keyframe shapes the way to the next one ──
  VE.INTERP = ['Linear', 'Step', 'Ease In', 'Ease Out', 'Ease', 'Cubic In', 'Cubic Out', 'Expo Out', 'Back In', 'Back Out', 'Elastic Out', 'Bounce Out'];
  VE.KFTOL = 50;
  VE.applyCurve = function (t, k) {
    var u, c3 = 2.70158, c1 = 1.70158;
    switch (k) {
      case 1: return t < 1 ? 0 : 1;
      case 2: return t * t;
      case 3: return 1 - (1 - t) * (1 - t);
      case 4: return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
      case 5: return t * t * t;
      case 6: u = 1 - t; return 1 - u * u * u;
      case 7: return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
      case 8: return c3 * t * t * t - c1 * t * t;
      case 9: u = t - 1; return 1 + c3 * u * u * u + c1 * u * u;
      case 10: return t === 0 || t === 1 ? t : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (2 * Math.PI) / 3) + 1;
      case 11: if (t < 1 / 2.75) return 7.5625 * t * t; if (t < 2 / 2.75) { u = t - 1.5 / 2.75; return 7.5625 * u * u + 0.75; } if (t < 2.5 / 2.75) { u = t - 2.25 / 2.75; return 7.5625 * u * u + 0.9375; } u = t - 2.625 / 2.75; return 7.5625 * u * u + 0.984375;
    }
    return t;
  };
  var KP = ['x', 'y', 'scale', 'rot', 'opacity'];
  function kfRead(it) { var tf = it.a != null; return { x: tf ? it.tf.x : it.x, y: tf ? it.tf.y : it.y, scale: tf ? it.tf.scale : it.scale, rot: it.rot || 0, opacity: it.opacity == null ? 1 : it.opacity }; }
  function kfWrite(it, v) { if (it.a != null) { it.tf.x = v.x; it.tf.y = v.y; it.tf.scale = v.scale; } else { it.x = v.x; it.y = v.y; it.scale = v.scale; } it.rot = v.rot; it.opacity = v.opacity; }
  VE.kfState = function (it, local) {   // the animated values at a time of the item (resolveAtTime), null without keyframes
    var k = it.kf; if (!k || !k.length) return null;
    if (local <= k[0].t) return k[0]; if (local >= k[k.length - 1].t) return k[k.length - 1];
    for (var i = 0; i < k.length - 1; i++) {
      var a = k[i], b = k[i + 1]; if (local < a.t || local > b.t) continue; if (local === a.t) return a; if (local === b.t) return b;
      var d = b.t - a.t, t = VE.applyCurve(d > 0 ? VE.clamp(local - a.t, 0, d) / d : 1, a.ip || 0), o = {}; KP.forEach(function (p) { o[p] = a[p] + (b[p] - a[p]) * t; }); return o;
    }
    return k[k.length - 1];
  };
  VE.kfApply = function (it, local) {   // the item as it is drawn at that time
    var v = VE.kfState(it, local); if (!v) return it;
    var o = Object.assign({}, it); if (it.a != null) o.tf = Object.assign({}, it.tf, { x: v.x, y: v.y, scale: v.scale }); else { o.x = v.x; o.y = v.y; o.scale = v.scale; } o.rot = v.rot; o.opacity = v.opacity; return o;
  };
  VE.kfLocal = function (type, it) { var start = type === 'clip' ? VE.starts()[VE.P.clips.indexOf(it)] : it.start; return VE.clamp(Math.round(VE.st.pos - start), 0, Math.round(VE.idur(it))); };
  VE.kfAt = function (it, local) { var k = it.kf || []; for (var i = 0; i < k.length; i++) if (Math.abs(k[i].t - local) <= VE.KFTOL) return k[i]; return null; };
  VE.kfLeft = function (it, local) { var k = it.kf || []; for (var i = 0; i < k.length - 1; i++) if (local > k[i].t + VE.KFTOL && local < k[i + 1].t - VE.KFTOL) return k[i]; return null; };   // strictly between two keyframes
  VE.kfLoad = function (type, it) { var v = VE.kfState(it, VE.kfLocal(type, it)); if (v) kfWrite(it, v); };   // before an edit: the item takes the values shown now
  VE.kfSync = function (type, it) {   // after an edit of an item that has keyframes: the keyframe at the playhead takes the new values (made if missing)
    if (!it.kf || !it.kf.length) return; var local = VE.kfLocal(type, it), k = VE.kfAt(it, local), v = kfRead(it);
    if (!k) { k = { t: local, ip: 0 }; it.kf.push(k); it.kf.sort(function (a, b) { return a.t - b.t; }); }
    KP.forEach(function (p) { k[p] = v[p]; });
  };
  VE.kfToggle = function () {   // the diamond button: add or remove a keyframe at the playhead
    var s = VE.st.sel, f = s && VE.find(s.type, s.id); if (!f || s.type === 'audio') return; var it = f.it, local = VE.kfLocal(s.type, it), k = VE.kfAt(it, local);
    if (k) VE.act('Remove keyframe', function () { it.kf.splice(it.kf.indexOf(k), 1); if (!it.kf.length) delete it.kf; });
    else VE.act('Add keyframe', function () { var v = VE.kfState(it, local) || kfRead(it), n = { t: local, ip: 0 }; KP.forEach(function (p) { n[p] = v[p]; }); it.kf = (it.kf || []).concat([n]).sort(function (a, b) { return a.t - b.t; }); kfWrite(it, n); });
  };
  VE.kfTrim = function (it, cutStart, len) {   // after a trim or split: keyframes move with the cut start, those outside are removed
    if (!it.kf) return; it.kf = it.kf.map(function (k) { return Object.assign({}, k, { t: Math.round(k.t - cutStart) }); }).filter(function (k) { return k.t >= 0 && k.t <= len; }); if (!it.kf.length) delete it.kf;
  };
})();
