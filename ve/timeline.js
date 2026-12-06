// Timeline: one canvas painter (ruler + tracks) and one gesture layer, as in the app
// (video_tracks_painter.dart, timeline_hit_tester.dart, timeline_gesture_controller.dart).
(function () {
  var VE = window.VE; if (!VE) return;
  var cv = VE.$('.ve-tl canvas'), g = cv.getContext('2d'), C = VE.C, st = VE.st;
  var W = 0, H = 0, dpr = 1, RUL = 24, VH = 54, RH = 36, GAP = 2, scrollY = 0, hits = [], need = false, snapLine = null;
  var drag = null, reo = null;   // active drag; reorder strip state {scroll, id, x, y, persistent}
  var ICON = {
    video: 'M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z',
    audio: 'M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z',
    text: 'M2.5 4v3h5v12h3V7h5V4h-13zm19 5h-9v3h3v7h3v-7h3V9z',
    shape: 'M12 2l-5.5 9h11L12 2zm5.5 11c-2.49 0-4.5 2.01-4.5 4.5s2.01 4.5 4.5 4.5 4.5-2.01 4.5-4.5-2.01-4.5-4.5-4.5zM3 21.5h8v-8H3v8z',
    overlay: 'M11.99 18.54l-7.37-5.73L3 14.07l9 7 9-7-1.63-1.27-7.38 5.74zM12 16l7.36-5.73L21 9l-9-7-9 7 1.63 1.27L12 16z',
    vol: 'M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z',
    mute: 'M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z',
    eye: 'M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z',
    eyeoff: 'M12 7c2.76 0 5 2.24 5 5 0 .65-.13 1.26-.36 1.83l2.92 2.92c1.51-1.26 2.7-2.89 3.43-4.75-1.73-4.39-6-7.5-11-7.5-1.4 0-2.74.25-3.98.7l2.16 2.16C10.74 7.13 11.35 7 12 7zM2 4.27l2.28 2.28.46.46C3.08 8.3 1.78 10.02 1 12c1.73 4.39 6 7.5 11 7.5 1.55 0 3.03-.3 4.38-.84l.42.42L19.73 22 21 20.73 3.27 3 2 4.27zM7.53 9.8l1.55 1.55c-.05.21-.08.43-.08.65 0 1.66 1.34 3 3 3 .22 0 .44-.03.65-.08l1.55 1.55c-.67.33-1.41.53-2.2.53-2.76 0-5-2.24-5-5 0-.79.2-1.53.53-2.2zm4.31-.78l3.15 3.15.02-.16c0-1.66-1.34-3-3-3l-.17.01z'
  };
  var paths = {}; Object.keys(ICON).forEach(function (k) { paths[k] = new Path2D(ICON[k]); });
  paths.link = new Path2D('M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5z');
  var linkAnchors = [];   // linked items drawn this frame whose link is shown: the item itself or its clip is selected
  function linkBadge(it, x, y, w, isSel, sel) {   // timeline_item_painter.dart drawLinkBadge: 17 px box at the top-right, accent when its clip is selected
    if (it.link == null) return; var clipSel = !!sel && sel.type === 'clip' && sel.id === it.link; if (!isSel && !clipSel) return;
    if (w >= 22) { var side = 17, left = x + w - 3 - side; rr(left, y + 3, side, side, 4); g.fillStyle = clipSel ? C.accent : 'rgba(0,0,0,.8)'; g.fill(); icon('link', left + 3, y + 6, 11, '#fff'); }
    linkAnchors.push({ x: x, y: y, id: it.link });
  }
  function linkLines() {   // an elbow from each such item up to the start of its clip
    var top = RUL + VH + GAP, bottom = RUL + VH, ss = VE.starts();
    linkAnchors.forEach(function (a) {
      if (a.y < top - 1) return; var c = VE.clipById(a.id), i = c ? VE.P.clips.indexOf(c) : -1; if (i < 0) return; var cx = X(ss[i]), ey = (top + bottom) / 2;
      g.strokeStyle = C.accent; g.globalAlpha = 0.9; g.lineWidth = 1.5; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(a.x, ey); g.lineTo(cx, ey); g.lineTo(cx, bottom); g.stroke(); g.globalAlpha = 1;
      g.fillStyle = C.accent; g.beginPath(); g.arc(a.x, a.y, 2.5, 0, 7); g.fill(); g.beginPath(); g.arc(cx, bottom, 3, 0, 7); g.fill();
    });
  }
  var COL = { audio: '#7E62A7', text: '#5C6BC0', overlay: '#8866FF', shape: '#E0793B' };
  var ADDLBL = { audio: '+ Add audio', text: '+ Add text', overlay: '+ Add overlay', shape: '+ Add shape' };
  function lanes() { return VE.P.shapes.some(function (t) { return t.length; }) || st.mode === 'shape' ? ['audio', 'text', 'overlay', 'shape'] : ['audio', 'text', 'overlay']; }   // the shape row exists only when there is a shape

  function ppm() { return st.zoom * 0.1; }   // 25 px per 250 ms at zoom 1
  var shiftPx = 0, mshift = null;   // while a main clip is trimmed from the left everything is drawn shifted, so its right side stays where it is (desktop: only the main clips from that one on, {i, px})
  // desktop: a fixed track-header column, time 0 at its edge, the playhead moves (x = header + px(t) - scrollX)
  var desk = false, HDR = 132, PAD = 18, scrollX = 0;   // PAD: room for the first clip's left trim handle
  function X(t) { return desk ? HDR + PAD + t * ppm() - scrollX + shiftPx : W / 2 + (t - st.pos) * ppm() + shiftPx; }
  function T(x) { return desk ? (x - HDR - PAD - shiftPx + scrollX) / ppm() : st.pos + (x - W / 2 - shiftPx) / ppm(); }
  function maxScroll() { return Math.max(0, VE.contentEnd() * ppm() + PAD + 160 - (W - HDR)); }   // content that fits never scrolls: time 0 stays at the header's edge
  function setScroll(v) { scrollX = VE.clamp(v, 0, maxScroll()); }
  var followPos = -1;
  function follow() {   // keep the playhead in view: at ~35% while playing, just visible otherwise (only when the playhead itself moved)
    if (!desk || (drag && drag.kind !== 'scrub')) return; if (st.pos === followPos && !st.playing) return; followPos = st.pos; var x = HDR + PAD + st.pos * ppm() - scrollX, vw = W - HDR;
    if (st.playing) { if (x > HDR + vw * 0.35 || x < HDR) setScroll(st.pos * ppm() - vw * 0.35); }
    else if (!drag && (x < HDR || x > W - 20)) setScroll(st.pos * ppm() - vw * 0.35);
  }
  VE.tl = { ppm: ppm, X: X, T: T, scroll: function () { return Math.round(scrollX); }, draw: req, hits: function () { return hits; }, layout: layout, size: function () { return { w: W, h: H }; } };
  function req() { if (need) return; need = true; requestAnimationFrame(function () { need = false; draw(); }); }

  // ── rows (getTrackYOffsets) ──
  function layout() {
    var rows = [{ type: 'video', track: 0, y: RUL, h: VH }], lines = [], y = RUL + VH + GAP - scrollY, m = st.mode;
    if (m === 'audio' || m === 'text' || m === 'overlay' || m === 'shape') {
      ['audio', 'text', 'overlay', 'shape'].forEach(function (t) { if (t === m) return; VE.P[VE.KEY[t]].forEach(function (tr, i) { if (tr.length) { lines.push({ type: t, track: i, y: y }); y += 2.5; } }); });
      if (lines.length) y += 2;
      var n = Math.max(1, VE.P[VE.KEY[m]].length), h = RH * 1.15;
      for (var i = 0; i < n; i++) { rows.push({ type: m, track: i, y: y, h: h }); y += h + GAP; }
    } else lanes().forEach(function (t) { rows.push({ type: t, track: -1, y: y, h: RH }); y += RH + GAP; });
    return { rows: rows, lines: lines, bottom: y + scrollY };
  }
  function tracksOf(row) { var trs = VE.P[VE.KEY[row.type]]; return row.track < 0 ? trs : [trs[row.track] || []]; }

  // ── small painters ──
  function txt(s, x, y, font, col, shadow) { g.font = font; g.fillStyle = col; if (shadow) { g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = 2; g.shadowOffsetY = 1; } g.fillText(s, x, y); if (shadow) { g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0; } }
  function rr(x, y, w, h, r) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); }
  function icon(name, x, y, size, col) { g.save(); g.translate(x, y); g.scale(size / 24, size / 24); g.fillStyle = col; g.fill(paths[name]); g.restore(); }
  function ellip(s, maxW) { if (g.measureText(s).width <= maxW) return s; while (s.length > 1 && g.measureText(s + '…').width > maxW) s = s.slice(0, -1); return s + '…'; }
  function durLabel(ms, x, y, h, w, top) { if (w <= 30) return; txt(VE.fmtDur(ms), x + 6, top ? y + 2 + 3 + 7 : y + h - 2 - 3, '600 7.5px Roboto', '#fff', true); }
  function selection(x, y, w, h) {   // white 2 px border from x-14 to x+w+14, two 14 px handles with grip marks
    g.strokeStyle = '#fff'; g.lineWidth = 2; g.strokeRect(x - 14 + 1, y + 2 + 1, w + 28 - 2, h - 4 - 2);
    g.fillStyle = '#fff'; g.fillRect(x - 14, y + 2, 14, h - 4); g.fillRect(x + w, y + 2, 14, h - 4);
    g.strokeStyle = 'rgba(0,0,0,.33)'; g.lineWidth = 1.5; g.lineCap = 'round';
    [x - 7, x + w + 7].forEach(function (cx) { g.beginPath(); g.moveTo(cx, y + h / 2 - 6); g.lineTo(cx, y + h / 2 + 6); g.stroke(); }); g.lineCap = 'butt';
  }
  function filmstrip(m, c, x0, x1, originX, y, h) {   // square cells across the untrimmed source, clipped to the window
    var side = h, cellMs = side / ppm() * (c.speed || 1), iv = VE.interval(cellMs);
    var j0 = Math.max(0, Math.floor((Math.max(x0, 0) - originX) / side)), j1 = Math.ceil((Math.min(x1, W) - originX) / side);
    for (var j = j0; j < j1; j++) {
      var t = Math.round(j * cellMs / iv) * iv, th = VE.thumb(m, m.kind === 'photo' ? 0 : Math.min(t, Math.max(0, Math.floor(m.dur / iv) * iv))), cx = originX + j * side;
      if (th) g.drawImage(th, cx, y, side, side);
      else { g.fillStyle = C.sample; g.fillRect(cx + 1, y + 1, side - 2, side - 2); g.fillStyle = C.border; g.fillRect(cx + side - 1, y, 1, side); }
    }
  }
  function waveform(it, m, x, y, w, h, played) {
    if (!m || !m.peaks) return; var pk = m.peaks, mid = y + h / 2, amp = (h - 6) / 2 * Math.min(1.6, (it.vol == null ? 100 : it.vol) / 100), len = VE.idur(it), sp = it.speed || 1;
    var a = Math.max(0, Math.floor(-x)), b = Math.min(w, W - x), px = ppm(), pp = X(st.pos) - x;
    for (var pass = 0; pass < 2; pass++) {
      g.beginPath();
      for (var i = a; i < b; i++) {
        if ((i < pp) !== (pass === 1)) continue;
        var off = i / px, v = pk[Math.floor((it.a + off * sp) / 10)] || 0, e = v * amp * VE.fadeGain(it, off, len); if (e < 0.5) e = 0.5;
        g.moveTo(x + i + 0.5, mid - e); g.lineTo(x + i + 0.5, mid + e);
      }
      g.strokeStyle = pass === 1 && played ? '#C298FF' : '#7E62A7'; g.lineWidth = 1; g.stroke();
    }
  }
  // keyframe diamonds of the selected item (video_tracks_painter.dart :966-1023)
  function diamonds(it, start, y, h, shift) {
    if (!it.kf || !it.kf.length) return; var hh = 16 * 0.62, hw = hh * 0.8, cy = y + h / 2, local = st.pos - start;
    it.kf.forEach(function (k) {
      var cx = X(start + k.t) + (shift || 0), on = Math.abs(k.t - local) <= VE.KFTOL, sc = on ? 1.15 : 1, a = hh * sc, b = hw * sc; if (cx < -20 || cx > W + 20) return;
      function path() { g.beginPath(); g.moveTo(cx, cy - a); g.lineTo(cx + b, cy); g.lineTo(cx, cy + a); g.lineTo(cx - b, cy); g.closePath(); }
      g.save(); g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 4; g.shadowOffsetY = 1; path(); g.fillStyle = on ? '#4E8DDF' : 'rgba(255,255,255,.867)'; g.fill(); g.restore();
      if (on) { g.save(); g.shadowColor = 'rgba(78,141,223,.7)'; g.shadowBlur = 8; path(); g.fillStyle = '#4E8DDF'; g.fill(); g.restore(); }
      g.beginPath(); g.moveTo(cx, cy - a); g.lineTo(cx + b, cy); g.lineTo(cx - b, cy); g.closePath(); g.fillStyle = 'rgba(255,255,255,.2)'; g.fill();   // top-half highlight
      path(); g.strokeStyle = on ? '#fff' : 'rgba(0,0,0,.333)'; g.lineWidth = 0.8; g.lineJoin = 'round'; g.stroke();
      hits.push({ k: 'kf', t: start + k.t, x: cx - 12, y: cy - 14, w: 24, h: 28, ref: k, it: it, start: start });
    });
  }
  function badgeMuted(x, y) { rr(x + 4, y + 4, 18, 18, 4); g.fillStyle = 'rgba(0,0,0,.8)'; g.fill(); icon('mute', x + 7, y + 7, 12, '#fff'); }

  // ── the painter ──
  function draw() {
    if (!W) return; hits = []; linkAnchors = [];
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); g.fillStyle = C.container; g.fillRect(0, 0, W, H); g.textBaseline = 'alphabetic';
    var P = VE.P, L = layout(), px = ppm(), x0 = X(0), total = VE.total(), endX = X(VE.contentEnd()), sel = st.sel, mode = st.mode;
    // ruler
    var major = Math.max(1000, Math.ceil(52 / px / 1000) * 1000), minor = major / 4;
    var t0 = Math.max(0, Math.floor(T(desk ? HDR : 0) / minor) * minor), t1 = T(W);
    if (desk) { g.save(); g.beginPath(); g.rect(HDR, 0, W - HDR, H); g.clip(); }
    for (var t = t0; t <= t1; t += minor) {
      var x = Math.round(X(t)) + 0.5, isMaj = Math.abs(t / major - Math.round(t / major)) < 1e-6;
      if (isMaj) {
        if (t > 0) { g.strokeStyle = C.borderLight; g.lineWidth = 1; g.beginPath(); g.moveTo(x, RUL - 10); g.lineTo(x, RUL); g.stroke(); }
        var s = Math.round(t / 1000); txt(Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2), x + 4, 2 + 8, '9px Roboto', C.textMuted);
      } else { g.strokeStyle = C.mark; g.lineWidth = 1; g.beginPath(); g.moveTo(x, RUL - 5); g.lineTo(x, RUL); g.stroke(); }
    }
    // lower rows (scroll under the pinned video row)
    g.save(); g.beginPath(); g.rect(desk ? HDR : 0, RUL + VH + GAP, W, H); g.clip();
    L.lines.forEach(function (ln) { VE.P[VE.KEY[ln.type]][ln.track].forEach(function (it) { rr(X(it.start), ln.y, VE.idur(it) * px, 1.5, 0.75); g.fillStyle = COL[ln.type]; g.fill(); }); });
    L.rows.slice(1).forEach(function (row) { drawRow(row, x0, endX, px, sel, mode); });
    g.restore();
    if (linkAnchors.length) linkLines();
    // main video row, pinned
    var row = L.rows[0], y = row.y;
    if (reo) drawStrip(y); else if (st.slip) drawSlip(y, px); else drawMain(y, px, x0, endX, sel);
    // playhead: white 1.5 px line + triangle
    var cx = desk ? X(st.pos) - shiftPx : W / 2; g.fillStyle = '#fff'; g.fillRect(cx - 0.75, 0, 1.5, H);
    g.beginPath(); g.moveTo(cx - 5, RUL); g.lineTo(cx + 5, RUL); g.lineTo(cx, RUL + 6); g.fill(); if (desk) hits.push({ k: 'head', x: cx - 9, y: 0, w: 18, h: RUL + 10 });
    if (snapLine != null) { g.fillStyle = C.accent; g.fillRect(X(snapLine) - 0.5, RUL, 1, H); }
    // floating item while it is being moved
    if (drag && drag.kind === 'move' && drag.active) {
      g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, RUL, W, H);
      var it = drag.it, rw = L.rows.filter(function (r) { return r.type === drag.type && r.track === drag.track; })[0] || L.rows[1], w = VE.idur(it) * px, fx = X(it.start), fy = rw.y + drag.dy;
      g.fillStyle = 'rgba(0,0,0,.19)'; g.fillRect(fx + 2, fy + 4, w, rw.h); drawItem(drag.type, it, fx, fy, w, rw.h, true, false); selection(fx, fy, w, rw.h);
    }
    if (desk) {   // the fixed header column: chip with its "+" badge and the mute / eye button for every row
      g.restore(); g.fillStyle = C.container; g.fillRect(0, 0, HDR, H); g.fillStyle = C.border; g.fillRect(HDR - 1, 0, 1, H);
      hits.push({ k: 'hdr', x: 0, y: 0, w: HDR, h: H });
      g.save(); g.beginPath(); g.rect(0, RUL + VH + GAP, HDR, H); g.clip(); L.rows.slice(1).forEach(function (r) { chips(r, HDR + 20.2, mode); }); g.restore();
      chips({ type: 'video', y: RUL, h: VH, track: 0 }, HDR + 20.2, mode);
    }
    // add-clip button pinned to the right edge
    if (!reo && !st.slip) {
      var ax = W - 12 - 14, ay = RUL + VH / 2; g.beginPath(); g.arc(ax, ay, 14, 0, 7); g.fillStyle = '#fff'; g.fill();
      g.strokeStyle = C.container; g.lineWidth = 2; g.beginPath(); g.moveTo(ax - 6, ay); g.lineTo(ax + 6, ay); g.moveTo(ax, ay - 6); g.lineTo(ax, ay + 6); g.stroke();
      hits.push({ k: 'add', x: ax - 18, y: ay - 18, w: 36, h: 36 });
    }
    VE.emit('drawn');
  }
  function chips(row, x0, mode) {
    var cx = x0 - 61.2, cy = row.y + (row.h - 29) / 2, type = row.type;
    rr(cx, cy, 29, 29, 8); g.fillStyle = 'rgba(255,255,255,.6)'; g.fill(); icon(type, cx + 6.5, cy + 6.5, 16, C.container);
    hits.push({ k: 'chip', type: type, x: cx - 4, y: cy - 4, w: 37, h: 37 });
    if (mode === 'default' && type !== 'video') {   // "+" badge on the bottom-right corner
      g.beginPath(); g.arc(cx + 29, cy + 29, 7, 0, 7); g.fillStyle = C.container; g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(cx + 25, cy + 29); g.lineTo(cx + 33, cy + 29); g.moveTo(cx + 29, cy + 25); g.lineTo(cx + 29, cy + 33); g.stroke();
    }
    var bx = cx - 35, on = null, ic = null, kind = null;
    if (type === 'video') { on = VE.P.mainMuted; ic = on ? 'mute' : 'vol'; kind = 'mute'; }
    else if (mode === 'audio' && type === 'audio') { on = !!st.amuted[row.track]; ic = on ? 'mute' : 'vol'; kind = 'amute'; }
    else if (mode === type && type !== 'audio') { on = !!st.hidden[type][row.track]; ic = on ? 'eyeoff' : 'eye'; kind = 'eye'; }
    if (kind) {
      g.globalAlpha = kind === 'amute' && st.playing ? 0.5 : 1;
      rr(bx, cy, 29, 29, 8); g.fillStyle = on ? 'rgba(255,82,82,.2)' : 'rgba(158,158,158,.13)'; g.fill(); icon(ic, bx + 6.5, cy + 6.5, 16, on ? '#FF5252' : '#9E9E9E'); g.globalAlpha = 1;
      hits.push({ k: kind, type: type, track: row.track, x: bx - 3, y: cy - 4, w: 35, h: 37 });
    }
  }
  function drawItem(type, it, x, y, w, h, selected, inDefault) {
    var m = type === 'audio' ? VE.amedia(it) : VE.media[it.mid];
    if (type === 'audio') {
      g.fillStyle = selected ? 'rgba(109,83,148,.7)' : 'rgba(109,83,148,.56)'; g.fillRect(x, y + 2, w, h - 4);
      g.save(); g.beginPath(); g.rect(x, y + 2, w, h - 4); g.clip();
      waveform(it, m, x, y + 2, w, h - 4, st.playing);
      if (it.vol !== 100 || it.fadeIn || it.fadeOut) {   // volume line: 100% at 42% from the top, 0% bottom, 500% top
        var ly = function (v) { var hh = h - 4; return y + 2 + (v <= 100 ? hh - (v / 100) * hh * 0.58 : hh * 0.42 * (1 - (v - 100) / 400)); }, len = VE.idur(it), px = ppm();
        g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 1.5; g.beginPath();
        for (var i = 0; i <= w; i += 3) { var yy = ly(it.vol * VE.fadeGain(it, i / px, len)); if (i) g.lineTo(x + i, yy); else g.moveTo(x, yy); } g.stroke();
      }
      if (w > 40 && it.name) { g.font = '9px Roboto'; txt(ellip(it.name, Math.min(120, w - 8)), x + 4, y + 4 + 8, '9px Roboto', 'rgba(255,255,255,.7)'); }
      durLabel(VE.idur(it), x, y, h, w);
      if (it.beats && it.beats.length) {   // beat dots (audio_sample_drawer.dart): r 2.5, growing to 4.5 within 150 ms of the playhead
        var sub = VE.clamp(it.beatSub || 1, 1, 16), sp = it.speed || 1, here = it.a + (st.pos - it.start) * sp, lastX = -1e9, dy = y + h - 5; g.fillStyle = it.beatColor || '#4DD0E1';
        it.beats.forEach(function (bm, bi) { if (bi % sub) return; if (bm < it.a || bm > it.b) return; var bx = x + (bm - it.a) / sp * ppm(); if (bx - lastX < 7.5) return; lastX = bx; if (bx < -5 || bx > W + 5) return; var dd = Math.abs(bm - here), r = dd < 150 ? 2.5 + 2 * (1 - dd / 150) : 2.5; g.beginPath(); g.arc(bx, dy, r, 0, 7); g.fill(); });
      }
      g.restore();
    } else if (type === 'shape') {   // #E0793B, the shape's name
      g.fillStyle = selected ? 'rgba(224,121,59,.85)' : 'rgba(224,121,59,.6)'; g.fillRect(x, y + 2, w - 1.5, h - 4);
      g.save(); g.beginPath(); g.rect(x, y + 2, w - 1.5, h - 4); g.clip();
      if (w > 30) { g.font = '500 9px Roboto'; txt(ellip(VE.shapeName(it.shape), w - 8), x + 4, y + h / 2 + 3, '500 9px Roboto', '#fff'); }
      g.restore();
    } else if (type === 'text') {
      g.fillStyle = selected ? 'rgba(92,107,192,.7)' : 'rgba(92,107,192,.45)'; g.fillRect(x, y + 2, w - 1.5, h - 4);
      g.save(); g.beginPath(); g.rect(x, y + 2, w - 1.5, h - 4); g.clip();
      durLabel(it.dur, x, y, h, w, true);
      if (w >= 24) { g.font = '500 9px Roboto'; txt(ellip(it.text.replace(/\n/g, ' '), w - 8), x + 4, y + h / 2 + 3 + (w > 30 ? 4 : 0), '500 9px Roboto', '#fff'); }
      if (it.animIn) { g.fillStyle = '#fff'; g.fillRect(x, y + h - 2 - 3, Math.min(w, it.animIn.dur * ppm()), 1); }
      if (it.animOut) { var aw = Math.min(w, it.animOut.dur * ppm()); g.fillStyle = '#fff'; g.fillRect(x + w - aw, y + h - 2 - 3, aw, 1); }
      g.restore();
    } else {
      var photo = it.kind === 'photo';
      g.fillStyle = selected ? (photo ? 'rgba(102,170,68,.7)' : 'rgba(136,102,255,.7)') : (photo ? '#2A4A2A' : '#3A2A5A'); g.fillRect(x, y + 2, w, h - 4);
      g.save(); g.beginPath(); g.rect(x, y + 2, w, h - 4); g.clip();
      if (m) filmstrip(m, it, x, x + w, x - (photo ? 0 : it.a / (it.speed || 1) * ppm()), y + 2, h - 4);
      if (!photo && (!m || !m.hasAudio || it.detached)) badgeMuted(x, y);
      durLabel(VE.idur(it), x, y, h, w); g.restore();
    }
    if (st.hidden[type] && false) return;
  }
  function drawRow(row, x0, endX, px, sel, mode) {
    var inset = row.type === 'audio' ? 1 : 2, type = row.type, trs = tracksOf(row), any = false;
    rr(x0, row.y + inset, Math.max(0, endX - x0), row.h - inset * 2, 4); g.fillStyle = C.track; g.fill();
    hits.push({ k: 'row', type: type, track: row.track, x: x0, y: row.y, w: endX - x0, h: row.h });
    trs.forEach(function (tr, ti) {
      tr.forEach(function (it) {
        any = true; var x = X(it.start), w = VE.idur(it) * px; if (x > W || x + w < 0) return;
        var isSel = sel && sel.type === type && sel.id === it.id; if (drag && drag.kind === 'move' && drag.active && drag.it === it) return;
        var track = row.track < 0 ? ti : row.track; g.globalAlpha = (type !== 'audio' && st.hidden[type][track]) || (type === 'audio' && st.amuted[track]) ? 0.45 : 1;
        drawItem(type, it, x, row.y, w, row.h, isSel, row.track < 0); g.globalAlpha = 1;
        hits.push({ k: 'item', type: type, id: it.id, track: track, x: x, y: row.y, w: w, h: row.h, sel: isSel });
        if (isSel) { selection(x, row.y, w, row.h); diamonds(it, it.start, row.y, row.h); }
        linkBadge(it, x, row.y, w, isSel, sel);
      });
    });
    var all = VE.P[VE.KEY[type]].some(function (t) { return t.length; });
    if (!all && (row.track <= 0)) txt(ADDLBL[type], Math.min(Math.max(W / 2 + 12, x0 + 12), Math.max(x0 + 12, endX - 70)), row.y + row.h / 2 + 4, '11px Roboto', C.textDark);
    if (!desk) chips(row, x0, mode);
  }
  function drawMain(y, px, x0, endX, sel) {
    var P = VE.P, sp = VE.spans(), ov = VE.overlaps(), selIdx = -1;
    rr(x0, y + 1, Math.max(0, endX - x0), VH - 2, 4); g.fillStyle = C.track; g.fill();
    hits.push({ k: 'row', type: 'video', x: x0, y: y, w: endX - x0, h: VH });
    P.clips.forEach(function (c, i) {
      var isSel = sel && sel.type === 'clip' && sel.id === c.id; if (isSel) selIdx = i;
      var ms = mshift && i >= mshift.i ? mshift.px : 0, x = X(sp[i].s) + ms + (i ? 1.5 : 0), xe = X(sp[i].e) + ms, w = xe - x, m = VE.media[c.mid];
      hits.push({ k: 'item', type: 'clip', id: c.id, index: i, x: x, y: y, w: w, h: VH, sel: isSel });
      if (xe < -20 || x > W + 20) return;
      g.fillStyle = isSel ? C.sample : C.track; g.fillRect(x, y + 2, w, VH - 4);
      g.save(); g.beginPath(); g.rect(x, y + 2, w, VH - 4); g.clip();
      if (m) filmstrip(m, c, x, xe, X(sp[i].start) + ms - (c.kind === 'photo' ? 0 : c.a / c.speed * px), y + 2, VH - 4);
      if (c.animIn) { var gi = g.createLinearGradient(x, 0, x + c.animIn.dur * px, 0); gi.addColorStop(0, 'rgba(0,229,255,.35)'); gi.addColorStop(1, 'rgba(0,229,255,0)'); g.fillStyle = gi; g.fillRect(x, y + 2, c.animIn.dur * px, VH - 4); }
      if (c.animOut) { var aw = c.animOut.dur * px, go = g.createLinearGradient(xe - aw, 0, xe, 0); go.addColorStop(0, 'rgba(255,64,129,0)'); go.addColorStop(1, 'rgba(255,64,129,.35)'); g.fillStyle = go; g.fillRect(xe - aw, y + 2, aw, VH - 4); }
      if (c.kind === 'video' && (!m || !m.hasAudio || c.detached)) badgeMuted(x, y);
      if (c.speed !== 1) { var sl = (Math.round(c.speed * 100) / 100).toFixed(c.speed % 1 ? (c.speed * 10 % 1 ? 2 : 1) : 1) + 'x'; g.font = '9px Roboto'; g.shadowColor = '#000'; g.shadowBlur = 3; txt(sl, x + w - g.measureText(sl).width - 4, y + 4 + 8, '9px Roboto', 'rgba(255,255,255,.7)'); g.shadowBlur = 0; g.shadowColor = 'transparent'; }
      durLabel(VE.dur(c), x, y, VH, w); g.restore();
    });
    // junction markers (hidden when either clip is selected)
    for (var i = 0; i < P.clips.length - 1; i++) {
      if (selIdx === i || selIdx === i + 1) continue;
      var jx = X(sp[i].e) + (mshift && i >= mshift.i ? mshift.px : 0) + 0.75, jy = y + VH / 2, tr = P.clips[i].trans;
      if (jx < -30 || jx > W + 30) continue;
      if (tr && tr.type && ov[i] > 0) {
        var bw = ov[i] * px, gb = g.createLinearGradient(jx - bw / 2, 0, jx + bw / 2, 0); gb.addColorStop(0, 'rgba(255,255,255,0)'); gb.addColorStop(0.5, 'rgba(255,255,255,.18)'); gb.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gb; g.fillRect(jx - bw / 2, y + 2, bw, VH - 4);
        rr(jx - 10, jy - 10, 20, 20, 5); g.fillStyle = '#fff'; g.fill(); glyph(tr.type, jx, jy);
      } else {
        g.beginPath(); g.arc(jx, jy, 10, 0, 7); g.fillStyle = C.border; g.fill(); g.strokeStyle = C.borderLight; g.lineWidth = 1; g.stroke();
        g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(jx - 6, jy); g.lineTo(jx + 6, jy); g.moveTo(jx, jy - 6); g.lineTo(jx, jy + 6); g.stroke();
      }
      hits.push({ k: 'junction', index: i, x: jx - 24, y: y, w: 48, h: VH });
    }
    if (selIdx >= 0) { var ss = mshift && selIdx >= mshift.i ? mshift.px : 0, sx = X(sp[selIdx].s) + ss + (selIdx ? 1.5 : 0); selection(sx, y, X(sp[selIdx].e) + ss - sx, VH); diamonds(P.clips[selIdx], sp[selIdx].start, y, VH, ss); }
    if (!desk) chips({ type: 'video', y: y, h: VH, track: 0 }, x0, st.mode);
  }
  function glyph(type, x, y) {   // black 1.8 px glyph for the transition type (_drawTransitionIcon)
    g.strokeStyle = '#000'; g.lineWidth = 1.8; g.lineCap = 'round'; g.beginPath();
    if (/^(fade|dissolve|fadeblack|fadewhite|hblur)$/.test(type)) { g.arc(x - 2, y, 4, 0, 7); g.moveTo(x + 6, y); g.arc(x + 2, y, 4, 0, 7); }
    else if (/^(slide|wipe)/.test(type)) { var d = /left/.test(type) ? [-1, 0] : /right/.test(type) ? [1, 0] : /up/.test(type) ? [0, -1] : [0, 1]; g.moveTo(x - d[0] * 5, y - d[1] * 5); g.lineTo(x + d[0] * 5, y + d[1] * 5); g.moveTo(x + d[0] * 5 - d[0] * 3 - d[1] * 3, y + d[1] * 5 - d[1] * 3 - d[0] * 3); g.lineTo(x + d[0] * 5, y + d[1] * 5); g.lineTo(x + d[0] * 5 - d[0] * 3 + d[1] * 3, y + d[1] * 5 - d[1] * 3 + d[0] * 3); }
    else if (/^circle/.test(type)) g.arc(x, y, 5, 0, 7);
    else if (type === 'heart') { g.moveTo(x, y + 4); g.bezierCurveTo(x - 6, y - 1, x - 3, y - 5, x, y - 2); g.bezierCurveTo(x + 3, y - 5, x + 6, y - 1, x, y + 4); }
    else if (type === 'flip') { g.moveTo(x - 3, y - 5); g.lineTo(x - 3, y + 5); g.moveTo(x + 3, y - 5); g.lineTo(x + 3, y + 5); }
    else if (type === 'spincw') g.arc(x, y, 5, -1.5, 2.5, false);
    else if (type === 'spinccw') g.arc(x, y, 5, -1.5, -5.5, true);
    else if (type === 'vertopen' || type === 'openhor2') { g.moveTo(x - 1, y - 5); g.lineTo(x - 4, y + 5); g.moveTo(x + 1, y - 5); g.lineTo(x + 4, y + 5); }
    else { g.moveTo(x - 3, y - 3); g.lineTo(x + 3, y + 3); g.moveTo(x + 3, y - 3); g.lineTo(x - 3, y + 3); }
    g.stroke(); g.lineCap = 'butt';
  }
  // reorder strip: 54 px square tiles, 8 px gap, radius 8
  function stripX(i) { return (desk ? HDR : 0) + 16 + i * (VH + 8) - reo.scroll; }
  function drawStrip(y) {
    var P = VE.P, order = P.clips.slice(), di = -1;
    if (reo.id != null) { di = order.indexOf(VE.clipById(reo.id)); order.splice(di, 1); var ins = VE.clamp(Math.round((reo.x - VH / 2 + reo.scroll - 16 - (desk ? HDR : 0)) / (VH + 8)), 0, order.length); order.splice(ins, 0, VE.clipById(reo.id)); reo.ins = ins; }
    order.forEach(function (c, i) {
      var x = stripX(i), m = VE.media[c.mid], th = m && VE.thumb(m, m.kind === 'photo' ? 0 : Math.round(c.a / 1000) * 1000);
      hits.push({ k: 'tile', id: c.id, x: x, y: y, w: VH, h: VH }); if (c.id === reo.id) return;
      g.save(); rr(x, y, VH, VH, 8); g.clip(); g.fillStyle = C.sample; g.fillRect(x, y, VH, VH); if (th) g.drawImage(th, x, y, VH, VH); g.restore();
      rr(x + 0.5, y + 0.5, VH - 1, VH - 1, 8); g.strokeStyle = 'rgba(255,255,255,.24)'; g.lineWidth = 1; g.stroke();
      txt(VE.fmtDur(VE.dur(c)), x + 5, y + VH - 5, '600 7.5px Roboto', '#fff', true);
    });
    if (reo.id != null) {
      var c = VE.clipById(reo.id), m = VE.media[c.mid], th = m && VE.thumb(m, m.kind === 'photo' ? 0 : Math.round(c.a / 1000) * 1000), x = reo.x - VH / 2, yy = y + Math.min(0, reo.y - (y + VH / 2)) * 0.3;
      g.save(); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 10; g.shadowOffsetY = 4; rr(x, yy, VH, VH, 8); g.fillStyle = C.sample; g.fill(); g.restore();
      g.save(); rr(x, yy, VH, VH, 8); g.clip(); if (th) g.drawImage(th, x, yy, VH, VH); g.restore();
      rr(x + 1, yy + 1, VH - 2, VH - 2, 8); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke();
    }
  }
  // slip mode: the whole source as a filmstrip, outside the window dimmed, amber border around the window
  function drawSlip(y, px) {
    var c = VE.clipById(st.slip.id); if (!c) return; var i = VE.P.clips.indexOf(c), sp = VE.spans()[i], m = VE.media[c.mid];
    var x = X(sp.start), w = VE.dur(c) * px, ox = x - c.a / c.speed * px, full = m.dur / c.speed * px;
    g.save(); g.beginPath(); g.rect(ox, y + 2, full, VH - 4); g.clip(); filmstrip(m, c, ox, ox + full, ox, y + 2, VH - 4); g.restore();
    g.fillStyle = 'rgba(0,0,0,.62)'; g.fillRect(ox, y + 2, x - ox, VH - 4); g.fillRect(x + w, y + 2, ox + full - x - w, VH - 4);
    rr(x + 1, y + 3, w - 2, VH - 6, 4); g.strokeStyle = '#FFD54F'; g.lineWidth = 2; g.stroke();
    hits.push({ k: 'slip', x: 0, y: y, w: W, h: VH });
  }

  // ── size ──
  function resize() {
    var r = cv.getBoundingClientRect(); if (!r.width) return; dpr = Math.min(3, window.devicePixelRatio || 1); W = r.width; H = r.height;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); draw();
  }
  VE.tl.resize = resize; window.addEventListener('resize', resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(cv);
  ['change', 'sel', 'thumb'].forEach(function (n) { VE.on(n, req); });
  VE.on('seek', function () { follow(); req(); }); VE.on('change', function () { if (desk) setScroll(scrollX); });

  // ── gestures ──
  function at(x, y, kinds) { for (var i = hits.length - 1; i >= 0; i--) { var h = hits[i]; if (kinds.indexOf(h.k) >= 0 && x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h; } return null; }
  function itemAt(x, y) {
    var s = null; hits.forEach(function (h) { if (h.k === 'item' && h.sel) s = h; });   // the selected item is hit-tested first, with its handle zones
    if (s && y >= s.y && y <= s.y + s.h && x >= s.x - 24 && x <= s.x + s.w + 24 && !(desk && s.x + s.w + 14 <= HDR)) return s;   // not when it is wholly under the desktop header
    if (y < RUL + VH + GAP) { for (var i = 0; i < hits.length; i++) { var h = hits[i]; if (h.k === 'item' && h.type === 'clip' && x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h; } return null; }
    return at(x, y, ['item']);
  }
  function handleOf(h, x) { var inner = Math.min(44, h.w / 3); if (desk && x < HDR) return null; if (x >= h.x - 24 && x <= h.x + inner && !(desk && h.x < HDR)) return 'l'; if (x <= h.x + h.w + 24 && x >= h.x + h.w - inner && !(desk && h.x + h.w + 14 <= HDR)) return 'r'; return null; }   // desktop: an end that scrolled under the header has no handle
  function pt(e) { var r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  function setPos(t) { st.pos = VE.clamp(t, 0, Math.max(0, VE.total() - 1)); }

  var ptrs = {}, pinch = null, fling = 0, lastTap = null, lpT = 0, autoT = 0;
  function stopFling() { cancelAnimationFrame(fling); fling = 0; }
  cv.addEventListener('pointerdown', function (e) {
    if (e.button > 0) return; cv.setPointerCapture(e.pointerId); stopFling(); var p = pt(e); ptrs[e.pointerId] = p;
    var n = Object.keys(ptrs).length;
    if (n === 2) { clearTimeout(lpT); cancelDrag(); var a = vals(ptrs); pinch = { d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), z: st.zoom }; return; }
    if (n > 2) return;
    var now = performance.now(), h = itemAt(p.x, p.y), handle = h && h.sel ? handleOf(h, p.x) : null;
    drag = { kind: 'pending', x0: p.x, y0: p.y, x: p.x, y: p.y, t0: now, hit: h, handle: handle, pos0: st.pos, sy0: scrollY, vx: 0, lt: now, id: e.pointerId, moved: false };
    // one-hand zoom: tap, then tap again within 300 ms / 40 px and hold, then slide
    if (desk) { drag.sx0 = scrollX; if (p.x < HDR) { drag.hit = null; drag.handle = null; drag.kind = 'hdr'; return; } }   // the header column covers whatever scrolled under it
    if (lastTap && now - lastTap.t < 300 && Math.hypot(p.x - lastTap.x, p.y - lastTap.y) < 40 && !handle) { drag.kind = 'ohz'; drag.z0 = st.zoom; drag.dbl = lastTap.hit; lastTap = null; return; }
    var kh = !reo && !st.slip && !st.playing && at(p.x, p.y, ['kf']);
    if (kh) { drag.kf = kh; drag.handle = null; lpT = setTimeout(startKf, 300); return; }   // a keyframe diamond: hold 300 ms, then slide it along the clip (a mouse just drags it)
    if (desk) {
      if (!reo && !st.slip && (p.y < RUL || at(p.x, p.y, ['head'])) && !handle) { drag.kind = 'scrub'; VE.emit('pause'); VE.seek(T(p.x)); return; }
    }
    if (reo) { var tl = at(p.x, p.y, ['tile']); if (tl) { drag.kind = 'tilewait'; drag.tile = tl.id; lpT = setTimeout(function () { if (drag && drag.kind === 'tilewait') startTile(); }, 180); } return; }
    if (st.slip) { if (at(p.x, p.y, ['slip'])) { drag.kind = 'slip'; var c = VE.clipById(st.slip.id); drag.a0 = c.a; drag.b0 = c.b; } return; }
    if (h && !st.playing) lpT = setTimeout(longPress, 300);
  });
  function vals(o) { return Object.keys(o).map(function (k) { return o[k]; }); }
  function longPress(force) {
    if (!drag || drag.kind !== 'pending' || drag.moved) return; var h = drag.hit; force = force === true;
    if (h.type === 'clip') { if (VE.P.clips.length < 2) return; reo = { scroll: 0, id: h.id, x: drag.x, y: drag.y, persistent: false }; reo.scroll = Math.max(0, (desk ? HDR : 0) + 16 + h.index * (VH + 8) + VH / 2 - drag.x); drag.kind = 'tile'; st.reorder = true; VE.emit('sel'); req(); return; }
    if (st.mode === 'default' && !force) return;   // touch: secondary items move only inside their mode; a mouse drags them anywhere
    var f = VE.find(h.type, h.id); if (!f) return;
    if (f.it.locked) { VE.select(h.type, h.id); drag.kind = 'none'; return; }   // a locked layer is not moved on the timeline
    VE.select(h.type, h.id); VE.dragBegin();
    drag.kind = 'move'; drag.active = true; drag.type = h.type; drag.it = f.it; drag.track = f.track; drag.track0 = f.track; drag.dy = 0; drag.grab = T(drag.x) - f.it.start; drag.pts = VE.snapPoints(f.it.id); req();
  }
  // keyframe drag (timeline_gesture_controller.dart _onKeyframeDragUpdate): between its neighbours, or the clip's ends
  function startKf() {
    if (!drag || drag.kind !== 'pending' || !drag.kf) return; var q = drag.kf, it = q.it, i = it.kf.indexOf(q.ref); if (i < 0) return;
    VE.emit('pause'); VE.dragBegin(); it = VE.selItem() || it; var k = it.kf[i]; if (!k) return;
    drag.kind = 'kf'; drag.moved = true; drag.kit = it; drag.kref = k; drag.kstart = q.start; drag.grab = T(drag.x0) - (q.start + k.t);
    drag.kmin = i > 0 ? it.kf[i - 1].t + 1 : 0; drag.kmax = i < it.kf.length - 1 ? it.kf[i + 1].t - 1 : Math.round(VE.idur(it)); kfMove();
  }
  function kfMove() { var d = drag; d.kref.t = VE.clamp(Math.round(T(d.x) - d.grab - d.kstart), d.kmin, d.kmax); VE.emit('seek'); req(); }
  function startTile() { reo.id = drag.tile; reo.x = drag.x; reo.y = drag.y; drag.kind = 'tile'; req(); }
  function cancelDrag() { shiftPx = 0; mshift = null; if (!drag) return; if (drag.kind === 'trim' || drag.kind === 'move' || drag.kind === 'kf') VE.dragCancel(); if (drag.kind === 'tile' && reo) { reo.id = null; if (!reo.persistent) { reo = null; st.reorder = false; VE.emit('sel'); } } drag = null; snapLine = null; st.peek = null; clearInterval(autoT); autoT = 0; req(); }

  cv.addEventListener('pointermove', function (e) {
    var p = pt(e); if (!ptrs[e.pointerId]) return; ptrs[e.pointerId] = p;
    if (pinch) { var a = vals(ptrs); if (a.length >= 2) zoomTo(pinch.z * Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) / Math.max(1, pinch.d)); return; }
    if (!drag || drag.id !== e.pointerId) return;
    var now = performance.now(), dxm = p.x - drag.x; if (now > drag.lt) drag.vx = 0.7 * drag.vx + 0.3 * (dxm / (now - drag.lt)) * 1000; drag.lt = now; drag.x = p.x; drag.y = p.y;
    var dx = p.x - drag.x0, dy = p.y - drag.y0;
    if (drag.kind === 'ohz') { zoomTo(drag.z0 * Math.exp(dy / 180)); return; }
    if (drag.kind === 'pending') {
      if (drag.kf && e.pointerType === 'mouse' && Math.abs(dx) > 3) { clearTimeout(lpT); startKf(); }
      else if (drag.handle && Math.abs(dx) > 3 && !st.playing) { startTrim(); }
      else if (desk && e.pointerType === 'mouse' && drag.hit && drag.hit.type === 'clip' && !st.playing && !reo && !st.slip && VE.P.clips.length > 1 && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy)) { clearTimeout(lpT); longPress(true); }   // a mouse drags a main clip straight into the reorder strip
      else if (desk && e.pointerType === 'mouse' && drag.hit && drag.hit.type !== 'clip' && !st.playing && !reo && !st.slip && Math.hypot(dx, dy) > 4) { clearTimeout(lpT); longPress(true); if (drag.kind === 'move') drag.moved = true; }
      else if (Math.hypot(dx, dy) > 8) { clearTimeout(lpT); drag.moved = true; drag.kind = Math.abs(dy) > Math.abs(dx) * 1.5 && drag.y0 > RUL + VH ? 'vscroll' : 'scroll'; if (st.playing) VE.emit('pause'); }
    }
    if (drag.kind === 'tilewait' && Math.hypot(dx, dy) > 8) { clearTimeout(lpT); drag.kind = 'stripscroll'; drag.s0 = reo.scroll; }
    if (drag.kind === 'stripscroll') { reo.scroll = VE.clamp(drag.s0 - dx, 0, Math.max(0, VE.P.clips.length * (VH + 8) + 24 - W)); req(); }
    else if (drag.kind === 'scrub') { VE.seek(T(VE.clamp(p.x, HDR + PAD, W))); edgeScroll(); }
    else if (drag.kind === 'scroll') { if (desk) { setScroll(drag.sx0 - dx); req(); } else { setPos(drag.pos0 - dx / ppm()); VE.seek(st.pos); } }
    else if (drag.kind === 'vscroll') { scrollY = VE.clamp(drag.sy0 - dy, 0, Math.max(0, layout().bottom + 8 - H)); req(); }
    else if (drag.kind === 'kf') kfMove();
    else if (drag.kind === 'trim') { trimMove(); auto(); }
    else if (drag.kind === 'move') { moveMove(); auto(); }
    else if (drag.kind === 'tile') { reo.x = p.x; reo.y = p.y; req(); auto(); }
    else if (drag.kind === 'slip') { var c = VE.clipById(st.slip.id), m = VE.media[c.mid], d = VE.clamp(-dx / ppm() * c.speed, -drag.a0, m.dur - drag.b0); c.a = drag.a0 + d; c.b = drag.b0 + d; st.peek = VE.spans()[VE.P.clips.indexOf(c)].start + 1; VE.emit('seek'); }
  });
  function end(e) {
    delete ptrs[e.pointerId]; if (pinch) { if (Object.keys(ptrs).length < 2) pinch = null; drag = null; return; }
    clearTimeout(lpT); clearInterval(autoT); autoT = 0; var d = drag; drag = null; if (!d || d.id !== e.pointerId) return;
    snapLine = null;
    if (e.type === 'pointercancel') { drag = d; cancelDrag(); return; }
    if (d.kind === 'pending' || d.kind === 'tilewait') { if (performance.now() - d.t0 < 250) lastTap = { t: performance.now(), x: d.x0, y: d.y0, hit: d.hit }; tap(d.x0, d.y0, d); }
    else if (d.kind === 'ohz') { if (Math.hypot(d.x - d.x0, d.y - d.y0) < 8) { var hh = d.dbl && d.dbl.type === 'text' ? d.dbl : itemAt(d.x0, d.y0); if (hh && hh.type === 'text' && VE.find('text', hh.id)) { VE.select('text', hh.id); VE.emit('edittext'); } else tap(d.x0, d.y0, d); } }
    else if (d.kind === 'hdr') tap(d.x0, d.y0, d);
    else if (d.kind === 'scroll') { if (!desk && Math.abs(d.vx) > 200 && performance.now() - d.lt < 80) startFling(-d.vx); }
    else if (d.kind === 'kf') { VE.dragEnd('Move keyframe'); VE.seek(st.pos, true); }
    else if (d.kind === 'trim') trimEnd(d);
    else if (d.kind === 'move') moveEnd(d);
    else if (d.kind === 'tile') tileEnd();
    else if (d.kind === 'slip') { st.peek = null; VE.emit('seek'); }
    req();
  }
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  cv.addEventListener('contextmenu', function (e) {   // right-click an item: the Quick Actions popup
    e.preventDefault(); var p = pt(e), h = itemAt(p.x, p.y); if (!h || reo || st.slip || st.playing || (desk && p.x < HDR)) return;
    if (!h.sel) { VE.select(h.type, h.id); draw(); } if (desk) { VE.seek(T(p.x), true); draw(); } h = VE.tl.rectOf(h.type, h.id); if (h) VE.emit('quick', h);
  });
  function edgeScroll() { if (!desk || !drag) return; var x = drag.x; if (x > W - 24) setScroll(scrollX + 12); else if (x < HDR + 24) setScroll(scrollX - 12); }

  function startFling(v) {   // friction 0.135 (per second: velocity * 0.135^t)
    var last = performance.now();
    (function step() { var now = performance.now(), dt = (now - last) / 1000; last = now; v *= Math.pow(0.135, dt); var before = st.pos; setPos(st.pos + v * dt / ppm()); VE.seek(st.pos); if (Math.abs(v) > 20 && (st.pos !== before || dt < 0.004)) fling = requestAnimationFrame(step); else fling = 0; })();
  }
  function zoomTo(z, ax) {   // phone: the playhead time stays under the centre; desktop: the time under the pointer (or the playhead) stays put
    var t = desk ? (ax != null ? T(ax) : st.pos) : 0, x = desk ? (ax != null ? ax : VE.clamp(X(st.pos), HDR, W)) : 0;
    st.zoom = VE.clamp(z, 0.02, 4); if (desk) setScroll(t * ppm() - (x - HDR - PAD)); req(); VE.emit('zoom');
  }
  VE.tl.fit = function () { var end = Math.max(1000, VE.contentEnd()); st.zoom = VE.clamp((W - HDR - 70) / (end * 0.1), 0.02, 4); scrollX = 0; req(); };
  VE.tl.setDesk = function (v) { if (desk === v) return; desk = v; scrollX = 0; cv.style.cursor = v ? 'default' : ''; req(); };
  VE.tl.desk = function () { return desk; };
  VE.tl.zoomTo = zoomTo;
  cv.addEventListener('wheel', function (e) {
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); stopFling(); return zoomTo(st.zoom * Math.exp(-e.deltaY / 300), desk ? pt(e).x : null); }
    var unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? W - HDR : 1, wdx = e.deltaX * unit, wdy = e.deltaY * unit;   // the view moves exactly as far as the wheel says
    if (desk && !reo) {
      // Trackpad and wheel, as in other editors: a sideways swipe (or Shift+wheel) moves along the timeline;
      // an up/down swipe scrolls the track rows when there are more than fit, and otherwise scrolls the page.
      var hx = e.shiftKey ? wdx + wdy : wdx, vy = e.shiftKey ? 0 : wdy;
      if (Math.abs(hx) > Math.abs(vy)) { e.preventDefault(); stopFling(); setScroll(scrollX + hx); return draw(); }
      var ny = VE.clamp(scrollY + vy, 0, Math.max(0, layout().bottom + 8 - H));
      if (ny === scrollY) return;                      // nothing to scroll here: let the page move
      e.preventDefault(); stopFling(); scrollY = ny; return draw();
    }
    e.preventDefault(); stopFling();
    if (reo) { reo.scroll = VE.clamp(reo.scroll + e.deltaX + e.deltaY, 0, Math.max(0, VE.P.clips.length * (VH + 8) + 24 - W)); return req(); }
    if (e.shiftKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY) || layout().bottom + 8 <= H) { if (st.playing) VE.emit('pause'); setPos(st.pos + (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) / ppm()); VE.seek(st.pos); }
    else { scrollY = VE.clamp(scrollY + e.deltaY, 0, Math.max(0, layout().bottom + 8 - H)); req(); }
  }, { passive: false });

  // auto-scroll near the screen edges: 30 px zone 4 px / 33 ms, inside 15 px 12 px; half speed while trimming
  function auto() {
    if (autoT) return;
    autoT = setInterval(function () {
      if (!drag) { clearInterval(autoT); autoT = 0; return; }
      var x = drag.x - (desk ? HDR : 0), s = x < 15 ? -12 : x < 30 ? -4 : drag.x > W - 15 ? 12 : drag.x > W - 30 ? 4 : 0; if (!s) return;
      if (drag.kind === 'tile') { reo.scroll = VE.clamp(reo.scroll + s * 2, 0, Math.max(0, VE.P.clips.length * (VH + 8) + 24 - W)); return req(); }
      if (drag.kind === 'trim') { if (drag.limit || (drag.main && drag.handle === 'l')) return; s /= 2; }
      if (desk) { var sb = scrollX; scrollX = Math.max(0, scrollX + s); if (scrollX === sb) return; if (drag.kind === 'trim') trimMove(); else moveMove(); return; }
      var before = st.pos; setPos(st.pos + s / ppm()); if (st.pos === before && drag.kind !== 'trim') return;
      if (drag.kind === 'trim') { if (drag.main) st.pos = before + s / ppm(); trimMove(); } else moveMove();
    }, 33);
  }

  // ── tap (timeline_hit_tester.dart order) ──
  function tap(x, y, d) {
    var h;
    if (reo) return;
    if (st.slip) return;
    if (y < RUL) { VE.emit('pause'); VE.seek(T(x)); return; }
    if (!(desk && x < HDR) && (h = at(x, y, ['kf']))) { VE.emit('pause'); VE.seek(h.t, true); return; }   // a keyframe diamond: go to it
    if ((h = at(x, y, ['mute']))) { VE.act(VE.P.mainMuted ? 'Unmute clips' : 'Mute clips', function () { VE.P.mainMuted = !VE.P.mainMuted; }); return; }
    if ((h = at(x, y, ['amute']))) { if (st.playing) return; st.amuted[h.track] = !st.amuted[h.track]; VE.emit('change'); return; }
    if ((h = at(x, y, ['eye']))) { st.hidden[h.type][h.track] = !st.hidden[h.type][h.track]; VE.emit('change'); return; }
    if ((h = at(x, y, ['add']))) { VE.emit('addclip', h); return; }
    if ((h = at(x, y, ['chip'])) && h.type !== 'video') { if (st.mode === 'default') VE.emit('addfor', h.type); return; }
    if (desk && x < HDR) return;
    h = itemAt(x, y);
    var sel = st.sel, j = at(x, y, ['junction']);
    if (j && !(h && h.sel) && Math.abs(x - (j.x + 24)) <= (h ? Math.min(24, h.w / 3) : 24)) { VE.emit('junction', j.index); return; }
    if (h) {
      if (desk) { VE.emit('pause'); if (!h.sel) VE.select(h.type, h.id); VE.seek(T(x), true); return; }   // desktop: a click selects and puts the playhead there (right-click opens Quick Actions)
      if (h.sel) { if (!st.playing) VE.emit('quick', h); return; }
      VE.select(h.type, h.id); return;
    }
    if ((h = at(x, y, ['row'])) && h.type !== 'video') {   // empty spot in a secondary row: enter that row's mode
      if (st.mode === h.type && !VE.P[VE.KEY[h.type]].some(function (t) { return t.length; })) return VE.emit('addfor', h.type);
      VE.setMode(h.type); if (desk && x >= HDR) VE.seek(T(x)); return;
    }
    if (st.sel) VE.select(null);
    if (desk && x >= HDR) { VE.emit('pause'); VE.seek(T(x)); }
  }

  // ── trim ──
  function minLen(i) { var ov = VE.overlaps(); return Math.max(50, (i ? ov[i - 1] / 2 : 0) + ov[i] / 2); }
  function startTrim() {
    clearTimeout(lpT); var h = drag.hit, f = VE.find(h.type, h.id); if (!f || f.it.locked) { drag.kind = 'none'; return; }   // (a locked layer is not trimmed)
    VE.dragBegin(); drag.kind = 'trim'; drag.type = h.type; drag.it = f.it; drag.main = h.type === 'clip'; drag.index = f.index; drag.pts = VE.snapPoints(f.it.id);
    var it = f.it; drag.a0 = it.a; drag.b0 = it.b; drag.start0 = it.start; drag.dur0 = it.dur; drag.posA = st.pos;
    if (drag.main) { var sp = VE.spans()[f.index]; drag.grab = T(drag.x0) - (drag.handle === 'r' ? sp.start + VE.dur(it) : 0); drag.cstart = sp.start; }
    else drag.grab = T(drag.x0) - (drag.handle === 'r' ? it.start + VE.idur(it) : it.start);
    trimMove();
  }
  function trimMove() {
    var d = drag, it = d.it, m = d.type === 'audio' ? VE.amedia(it) : VE.media[it.mid], sp = it.speed || 1, px = ppm(); d.limit = false; snapLine = null;
    if (d.main) {
      var mn = minLen(d.index) * sp, photo = it.kind === 'photo';
      if (d.handle === 'r') {
        var endT = T(d.x) - d.grab, sn = VE.snapTo(endT, d.pts); if (sn != null) { endT = sn; snapLine = sn; }
        var b = it.a + (endT - d.cstart) * sp, mx = photo ? Infinity : m.dur; if (b < it.a + mn) { b = it.a + mn; d.limit = true; } if (b > mx) { b = mx; d.limit = true; }
        it.b = b; VE.dragFollow(); st.peek = d.cstart + VE.dur(it) - VE.overlaps()[d.index] - 1;
      } else {   // left trim: the right side stays where it is on screen
        var da = (d.x - d.x0) / px * sp, prevDur = VE.dur(it);
        if (photo) { it.a = 0; it.b = VE.clamp(d.b0 - da, mn, 1e9); }
        else { var a = VE.clamp(d.a0 + da, 0, it.b - mn); if (a !== d.a0 + da) d.limit = true; it.a = a; }
        d.cut = (d.cut || 0) + (prevDur - VE.dur(it)); if (desk) mshift = { i: d.index, px: d.cut * px }; else shiftPx = d.cut * px; st.peek = VE.spans()[d.index].start + 1;
      }
    } else {
      var t = T(d.x) - d.grab, s2 = VE.snapTo(t, d.pts); if (s2 != null) { t = s2; snapLine = s2; }
      var isText = it.a == null, endOld = it.start + VE.idur(it), minD = it.kind === 'photo' ? 100 : 50;
      if (d.handle === 'r') {
        var nd = Math.max(minD, t - it.start);
        if (isText || it.kind === 'photo') { if (isText) it.dur = nd; else it.b = it.a + nd; }
        else { it.b = Math.min(m.dur, it.a + nd * sp); if (it.b === m.dur) d.limit = true; }
        st.peek = it.start + VE.idur(it) - 1;
      } else {
        var ns = VE.clamp(t, 0, endOld - minD);
        if (isText) { if (it.kws) it.ko = (it.ko || 0) + (ns - it.start); it.dur = endOld - ns; it.start = ns; }   // the word times of a caption stay where they were spoken
        else if (it.kind === 'photo') { it.b = it.a + (endOld - ns); it.start = ns; }
        else { var na = it.a + (ns - it.start) * sp; if (na < 0) { ns -= na / sp; na = 0; d.limit = true; } it.a = na; it.start = ns; }
        st.peek = it.start + 1;
      }
      if (it.fadeIn != null) { var half = VE.idur(it) / 2; it.fadeIn = Math.min(it.fadeIn, half); it.fadeOut = Math.min(it.fadeOut, half); }
    }
    VE.emit('seek'); req();
  }
  function trimEnd(d) {
    st.peek = null; var name = d.main ? 'Trim clip' : d.type === 'audio' ? 'Trim audio' : d.type === 'text' ? 'Trim text' : d.type === 'shape' ? 'Trim shape' : 'Trim overlay';
    if (d.main) { var it = d.it, half = VE.dur(it) / 2; it.fadeIn = Math.min(it.fadeIn, half); it.fadeOut = Math.min(it.fadeOut, half); }
    if (d.it.kf) { var cutK = d.main ? (d.handle === 'l' ? (d.cut || 0) : 0) : d.it.start - d.start0; VE.kfTrim(d.it, cutK, Math.round(VE.idur(d.it))); }   // keyframes beyond the new ends are removed
    if (d.main && d.handle === 'l') { shiftPx = 0; mshift = null; if (st.pos > d.cstart) st.pos = Math.max(d.cstart, st.pos - (d.cut || 0)); }   // one trim event at the end; the playhead keeps its frame when it can
    if (d.main && VE.capClamp) VE.capClamp(d.it.id);   // the clip's captions are cut down to its new span, once, when the drag ends (ClampAutoCaptionsToClipEvent)
    VE.dragEnd(name);
    if (d.main && d.handle === 'r') { var e = VE.spans()[d.index]; if (e && st.pos > e.e) st.pos = Math.max(0, e.e - 1); }   // playhead past the new end jumps to it
    VE.seek(st.pos, true);
  }

  // ── move secondary items (long-press) ──
  function moveMove() {
    var d = drag, it = d.it, len = VE.idur(it), t = Math.max(0, T(d.x) - d.grab); snapLine = null;
    var s1 = VE.snapTo(t, d.pts), s2 = VE.snapTo(t + len, d.pts);
    if (s1 != null) { t = s1; snapLine = s1; } else if (s2 != null && s2 - len >= 0) { t = s2 - len; snapLine = s2; }
    it.start = t; d.dy = d.y - d.y0; req();
  }
  function moveEnd(d) {
    var it = d.it, trs = VE.P[VE.KEY[d.type]], rowH = RH * 1.15 + GAP, target = d.track0;
    if (Math.abs(d.dy) >= 5) target = Math.max(0, d.track0 + Math.round(d.dy / rowH));
    var from = trs[d.track0];
    if (d.type === 'audio') { while (trs.length <= target) trs.push([]); }
    else { if (target >= trs.length) { target = trs.length; trs.push([]); } if (!VE.fits(trs[target], it)) target = d.track0; }
    if (target !== d.track0) { from.splice(from.indexOf(it), 1); trs[target].push(it); }
    if (d.type !== 'audio' && !VE.fits(trs[target], it)) { VE.dragCancel(); VE.toast('No room here'); return; }
    if (it.link != null) { var lc = VE.clipUnder(it.start); if (!lc || lc.id !== it.link) { delete it.link; VE.toast('Moved off its clip — unlinked'); } }   // dropped with its start off its clip: unlinked, in the same undo step
    VE.dragEnd(d.type === 'audio' ? 'Move audio' : d.type === 'text' ? 'Move text' : d.type === 'shape' ? 'Move shape' : 'Move overlay');
  }

  // ── reorder ──
  function tileEnd() {
    var id = reo.id, c = VE.clipById(id), from = VE.P.clips.indexOf(c), to = reo.ins == null ? from : reo.ins; reo.id = null;
    if (to !== from) VE.act('Reorder clips', function () { VE.P.clips.splice(from, 1); VE.P.clips.splice(to, 0, c); VE.P.clips.forEach(function (k, i) { if (i === VE.P.clips.length - 1) k.trans = null; }); });
    if (!reo.persistent) { reo = null; st.reorder = false; VE.select('clip', id); VE.seek(VE.spans()[VE.P.clips.indexOf(c)].start, true); }
    req();
  }
  VE.tl.reorder = function (on) { reo = on ? { scroll: 0, id: null, persistent: true } : null; st.reorder = !!on; VE.emit('sel'); req(); };
  VE.tl.scrollYTo = function (v) { scrollY = v; req(); };
  VE.tl.rectOf = function (type, id) { var r = null; hits.forEach(function (h) { if (h.k === 'item' && h.type === type && h.id === id) r = h; }); return r; };
})();
