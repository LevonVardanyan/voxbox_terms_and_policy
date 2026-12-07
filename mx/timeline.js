// VoxBox Audio Mixer for the web — the timeline: drawing (like the app's painters) and gestures.
(function () {
  var MX = window.MX; if (!MX) return; var S = MX.S, root = MX.root;
  var cv = root.querySelector('canvas.mx-cv'), g = cv.getContext('2d'), stage = root.querySelector('.mx-stage'), quick = root.querySelector('.mx-quick');
  var W = 0, H = 0, dpr = 1, need = false, fontOk = false;
  var TYPE = { file: ['#426B95', 'rgba(56,81,131,.56)', '#5DB3E3'], beat: ['#77A5A1', 'rgba(103,145,144,.56)', '#A3E3DE'], record: ['#48A0A0', 'rgba(56,140,140,.56)', '#70C8C8'], merge: ['#575BA3', 'rgba(77,80,145,.56)', '#7F82C6'],
    videoExtract: ['#50A080', 'rgba(64,140,108,.56)', '#78C8A8'], audioSeparator: ['#8860A0', 'rgba(112,80,144,.56)', '#A880C8'], aiGen: ['#7E62A7', 'rgba(109,83,148,.56)', '#C298FF'], soundsLibrary: ['#4A82C4', 'rgba(64,112,176,.56)', '#7AB0E4'] };
  var vs = MX.vs, dur = MX.dur, endOf = MX.endOf, px = MX.px, ms = MX.ms;
  var UR = {}, quickAt = null, addR = null, readW = 90, drag = null, snapAt = -1, lastTap = { x: -99, y: -99, t: 0, i: 0 }, anim = 0, fling = 0;
  MX.preview = null;   // { id, ms } : the Speed sheet's new length, drawn as an amber dashed outline

  // ── geometry ──
  function G() {
    var w = root.clientWidth, desk = w >= 1000, land = !desk && w > 760, mult = S.settings.trackSize, th = 72 * mult, b = desk ? Math.min(32, th - 14) : (th - 6) / 2, lane = S.recording ? 72 : 0, n = S.tracks.length;
    var o = { desk: desk, land: land, off: desk ? 150 : land ? 280 : 170, th: th, b: b, colW: desk ? 150 : 4 + b + 2 + b + 4, top: 25 + lane, lane: lane, n: n, right: land ? 60 : 0 };
    o.gap = land ? 0 : desk ? 40 : 34;   // room for the quick actions under a clip of the last track
    o.underY = o.top + n * th + o.gap; o.contentH = o.underY + 48 + (desk ? 12 : 44 + 64); return o;   // phone: + room for the floating Record / Play buttons, so they never hide the last lane
  }
  MX.geom = G;
  var DROP = !!(window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches);   // a mouse: files can be dragged in
  function X(t) { return G().off + px(t) - S.scrollX; }
  function maxX() { return px(Math.max(60000, MX.end())) + W; }
  function clampScroll() { var q = G(); S.scrollX = Math.max(0, Math.min(maxX(), S.scrollX)); S.scrollY = Math.max(0, Math.min(Math.max(0, q.contentH - H), S.scrollY)); }
  function fmtRuler(t) { var s = Math.round(t / 1000); return s === 0 ? '0' : Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
  function mmss(t) { var s = Math.floor(Math.max(0, t) / 1000), m = Math.floor(s / 60); return ('0' + m).slice(-2) + ':' + ('0' + s % 60).slice(-2); }
  MX.fmtDur = function (t) { if (t < 1000) return Math.round(t) + 'ms'; if (t < 60000) return (t / 1000).toFixed(1) + 's'; var tn = Math.round(t / 100), m = Math.floor(tn / 600); return m + ':' + ('0' + Math.floor(tn % 600 / 10)).slice(-2) + '.' + tn % 10; };
  function major() {   // the ruler's tick rule
    g.font = '10px Roboto, sans-serif'; var tw = g.measureText('00:00').width * 1.3, a = 52 * S.zoom, lim = tw > a, m = Math.max(1000, Math.ceil(ms(Math.max(a, tw)) / 1000) * 1000); return { major: m, minor: m / (lim ? 2 : 4) };
  }

  // ── drawing helpers ──
  function rr(x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function icon(name, cx, cy, size, col) { g.font = size + 'px "Material Symbols Rounded"'; g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; if (fontOk) g.fillText(name, cx, cy + size * 0.04); g.textAlign = 'left'; g.textBaseline = 'alphabetic'; }
  function circle(cx, cy, r, col) { g.beginPath(); g.arc(cx, cy, r, 0, 6.2832); g.fillStyle = col; g.fill(); }
  function text(s, x, y, font, col, base) { g.font = font; g.fillStyle = col; g.textBaseline = base || 'top'; g.fillText(s, x, y); g.textBaseline = 'alphabetic'; }

  function wave(c, x0, y, w, h, playedX) {
    var b = MX.bufOf(c), col = TYPE[c.type] || TYPE.file, a = Math.max(0, Math.floor(x0)), z = Math.min(W, Math.ceil(x0 + w)); if (z <= a) return;
    if (!b) { g.fillStyle = col[2]; g.globalAlpha = 0.5; g.fillRect(x0, y + h * 0.3, w, h * 0.4); g.globalAlpha = 1; return; }
    var gn = b.gains, n = z - a, vals = new Float32Array(n + 2), d = dur(c), per = gn.per, vol = c.volume / 100, base = Math.max(0, h * vol - 8), mid = y + h / 2, lim = h / 2 - 4, k, i;
    for (i = -1; i <= n; i++) {
      var t0 = c.so + ms(a + i - x0), t1 = c.so + ms(a + i + 1 - x0), i0 = Math.max(0, Math.floor(t0 / per)), i1 = Math.min(gn.g.length, Math.max(i0 + 1, Math.ceil(t1 / per))), m = 0, st = Math.max(1, Math.floor((i1 - i0) / 48));
      for (k = i0; k < i1; k += st) if (gn.g[k] > m) m = gn.g[k];
      vals[i + 1] = Math.max(0, Math.min(1, (m - gn.lo) / (gn.hi - gn.lo)));
    }
    for (var pass = 0; pass < 2; pass++) {
      g.beginPath(); var any = false;
      for (i = 0; i < n; i++) {
        var xx = a + i; if ((xx < playedX) !== (pass === 1)) continue;
        var v = (vals[i] + vals[i + 1] + vals[i + 2]) / 3, tm = ms(xx - x0), f = 1; if (c.fadeIn > 0 && tm < c.fadeIn) f = MX.CURVES[c.fadeInCurve](Math.max(0, tm / c.fadeIn)); if (c.fadeOut > 0 && tm > d - c.fadeOut) f *= MX.CURVES[c.fadeOutCurve](Math.max(0, (d - tm) / c.fadeOut));
        var hh = Math.max(0.5, Math.min(lim, v * base / 2 * f)); g.moveTo(xx + 0.5, mid - hh); g.lineTo(xx + 0.5, mid + hh); any = true;
      }
      if (any) { g.strokeStyle = col[pass === 1 ? 2 : 0]; g.lineWidth = 1; g.stroke(); }
    }
  }
  function envelope(c, x, y, w, h) {
    if ((c.volume === 100 && c.fadeIn <= 0 && c.fadeOut <= 0) || w < 8) return;
    var yb = y + h - 4, yt = y + 4, y100 = y + h * 0.42, v = Math.max(0, Math.min(5, c.volume / 100)), yv = function (q) { return q <= 1 ? yb + (y100 - yb) * q : y100 + (yt - y100) * ((q - 1) / 4); };
    var fi = Math.min(x + px(c.fadeIn), x + w), fo = Math.max(x + w - px(c.fadeOut), x), s, t; g.beginPath();
    if (c.fadeIn > 0) { g.moveTo(x, yb); for (s = 1; s <= 16; s++) { t = s / 16; g.lineTo(x + t * (fi - x), yv(v * MX.CURVES[c.fadeInCurve](t))); } } else g.moveTo(x, yv(v));
    g.lineTo(fo, yv(v)); if (c.fadeOut > 0) for (s = 1; s <= 16; s++) { t = s / 16; g.lineTo(fo + t * (x + w - fo), yv(v * MX.CURVES[c.fadeOutCurve](1 - t))); }
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 1.5; g.stroke();
  }
  // one clip with its loop repeats; ox/oy = drag offset in px; mode: '' | 'drag' | 'float'
  function drawClip(c, yTrack, q, sel, mode, ox, oy) {
    var col = TYPE[c.type] || TYPE.file, d = dur(c), w = Math.max(2, px(d)), y = yTrack + 4 + (oy || 0), h = q.th - 8, playing = S.playing, ph = q.desk ? X(S.ph || 0) : q.off;
    for (var i = 0; i <= c.rep; i++) {
      var x = X(vs(c) + i * (d + c.repInt)) + (ox || 0); if (x > W || x + w < 0) continue;
      if (c.failed) {   // could not be decoded: red tint, hatch, the text and a red X
        g.save(); rr(x, y, w, h, 4); g.clip(); g.fillStyle = 'rgba(211,47,47,.25)'; g.fillRect(x, y, w, h); g.strokeStyle = 'rgba(211,47,47,.35)'; g.lineWidth = 1; g.beginPath(); for (var hx = Math.max(x, 0) - h; hx < Math.min(x + w, W); hx += 10) { g.moveTo(hx, y + h); g.lineTo(hx + h, y); } g.stroke();
        text('Could not load. Tap to fix', x + 6, y + h / 2, '500 12px Roboto, sans-serif', '#fff', 'middle'); g.restore(); rr(x + 0.5, y + 0.5, w - 1, h - 1, 4); g.strokeStyle = '#D32F2F'; g.lineWidth = sel ? 2 : 1; g.stroke();
        circle(x + w - 14, y + 14, 10, '#D32F2F'); icon('close', x + w - 14, y + 14, 14, '#fff'); c._bx = [x + w - 14, y + 14]; continue;
      }
      rr(x, y, w, h, 4); g.fillStyle = col[1]; g.fill();
      g.save(); rr(x, y, w, h, 4); g.clip();
      wave(c, x, y, w, h, playing ? ph : -1e9);
      if (c.beats && c.beats.length) { var pp = MX.playhead(); c.beats.forEach(function (bt, bi) { if (bi % (c.beatSub || 1)) return; var l = bt - c.so; if (l < 0 || l > d) return; var near = Math.abs(vs(c) + i * (d + c.repInt) + l - pp) < 150; circle(x + px(l), y + h - 5, near ? 4.5 : 2.5, c.beatColor); }); }
      envelope(c, x, y, w, h);
      if (S.settings.names && w > 14) text(c.name, x + 4, y + 2, '500 12px Roboto, sans-serif', 'rgba(255,255,255,.9)');
      if (w > 14) text(MX.fmtDur(d), x + 4, y + h - 3, '12px Roboto, sans-serif', '#fff', 'bottom');
      if (i > 0 && sel) text('loop', x + w - 30, y + 2, 'italic 11px Roboto, sans-serif', 'rgba(255,255,255,.7)');
      if (mode === 'drag') { g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x, y, w, h); }
      if (mode === 'float') { g.fillStyle = 'rgba(229,57,53,.3)'; g.fillRect(x, y, w, h); }
      g.restore();
      rr(x + 0.5, y + 0.5, w - 1, h - 1, 4); g.lineWidth = sel ? 2 : 1; g.strokeStyle = mode === 'float' ? 'rgba(229,57,53,.7)' : col[0]; g.globalAlpha = sel || mode === 'float' ? 1 : 0.5; g.stroke(); g.globalAlpha = 1;
      if (MX.preview && MX.preview.id === c.id && i === 0) { var pw = px(MX.preview.ms); g.setLineDash([6, 4]); g.strokeStyle = '#FFC107'; g.lineWidth = 1.5; rr(x, y, pw, h, 4); g.stroke(); g.setLineDash([]); var lb = MX.fmtDur(MX.preview.ms); g.font = '600 11px Roboto, sans-serif'; var lw = g.measureText(lb).width; g.fillStyle = 'rgba(26,26,26,.87)'; rr(x + pw - lw - 10, y + h / 2 - 9, lw + 8, 18, 4); g.fill(); text(lb, x + pw - lw - 6, y + h / 2, '600 11px Roboto, sans-serif', '#FFC107', 'middle'); }
      if (sel && i === 0 && mode !== 'float') [x, x + w].forEach(function (hx) { circle(hx, y + h / 2, 7, col[2]); g.lineWidth = 1; g.strokeStyle = 'rgba(255,255,255,.9)'; g.stroke(); });
      if (mode === 'float' && i === 0) { circle(x + w - 2, y + 2, 10, '#E53935'); icon('close', x + w - 2, y + 2, 14, '#fff'); c._fx = [x + w - 2, y + 2]; }
    }
    if (sel && c.rep > 0 && c.repInt > 0 && mode !== 'float') {   // the gap between occurrence 1 and 2
      var a = X(vs(c) + d) + (ox || 0), z = X(vs(c) + d + c.repInt) + (ox || 0), ly = y + h * 0.75, lab = MX.fmtDur(c.repInt); g.strokeStyle = '#FFD700'; g.lineWidth = 2; g.beginPath(); g.moveTo(a, ly); g.lineTo(z, ly); g.stroke();
      g.font = '11px Roboto, sans-serif'; var tw = g.measureText(lab).width; g.fillStyle = 'rgba(26,26,26,.87)'; rr((a + z) / 2 - tw / 2 - 4, ly - 20, tw + 8, 16, 4); g.fill(); text(lab, (a + z) / 2 - tw / 2, ly - 12, '11px Roboto, sans-serif', '#FFD700', 'middle');
    }
  }

  function draw() {
    need = false; var q = G(), i, t; clampScroll();
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#222226'; g.fillRect(0, 0, W, H);
    var y0 = q.top - S.scrollY, dragging = drag && drag.mode === 'drag' ? drag : null, dragIds = dragging ? S.sel : [];
    // track lanes
    for (i = 0; i < q.n; i++) { var ty = y0 + i * q.th; g.fillStyle = '#1C1C1F'; g.fillRect(0, ty, W, q.th); g.fillStyle = '#222226'; g.fillRect(0, ty + q.th - 1, W, 1); }
    var mj = major();
    if (S.settings.grid) { g.fillStyle = 'rgba(255,255,255,.1)'; var t0 = Math.max(0, Math.floor(ms(S.scrollX - q.off) / mj.major) * mj.major); for (t = t0; X(t) < W; t += mj.major) g.fillRect(Math.round(X(t)), y0, 1, q.n * q.th); }
    S.tracks.forEach(function (tr, ti) {
      var ty = y0 + ti * q.th; tr.clips.forEach(function (c) { if (dragIds.indexOf(c.id) < 0) drawClip(c, ty, q, S.sel.indexOf(c.id) >= 0, ''); });
      if (tr.lock) { g.fillStyle = 'rgba(107,114,128,.235)'; g.fillRect(q.colW, ty, W, q.th - 1); }
      else if (!tr.clips.length && DROP && !S.recording && !(S.floating && S.floating.items.some(function (it) { return it.ti === ti; }))) {   // an empty lane says that files can be dropped on it
        var dl0 = q.colW + 64 * S.settings.trackSize, dft = '500 13px Roboto, sans-serif'; g.font = dft; var dw = g.measureText('Drop audio files here').width; text('Drop audio files here', Math.max(dl0, (dl0 + W - q.right - dw) / 2), ty + q.th / 2, dft, 'rgba(255,255,255,.32)', 'middle');
      }
    });
    if (dragging) {
      S.tracks.forEach(function (tr, ti) { tr.clips.forEach(function (c) { if (dragIds.indexOf(c.id) >= 0) drawClip(c, y0 + ti * q.th, q, true, 'drag', 0, dragging.oy); }); });
      var lead = Math.min.apply(null, MX.selClips().map(vs)); g.fillStyle = '#5DB3E3'; g.fillRect(X(lead) - 1, y0, 2, q.n * q.th);
      distances(dragging, q, y0);
    }
    if (snapAt >= 0) { var sx = X(snapAt); g.fillStyle = '#FFA726'; g.fillRect(sx - 1, q.top, 2, q.n * q.th); g.beginPath(); g.moveTo(sx - 6, q.top); g.lineTo(sx + 6, q.top); g.lineTo(sx, q.top + 8); g.closePath(); g.fill(); }
    // the row under the tracks
    var uy = y0 + q.n * q.th + q.gap, cy = uy + 24, bx = q.desk ? q.off + 8 : 2;
    circle(bx + 13, cy, 13, '#3A3A41'); icon('first_page', bx + 13, cy, 18, 'rgba(255,255,255,.8)'); circle(bx + 43, cy, 13, '#3A3A41'); icon('last_page', bx + 43, cy, 18, 'rgba(255,255,255,.8)');
    circle(bx + 79, cy, 13, S.multi ? '#5DB3E3' : '#3A3A41'); icon('check', bx + 79, cy, 18, S.multi ? '#0C0C0E' : 'rgba(255,255,255,.55)');
    text('Multi-select', bx + 98, cy, (S.multi ? '600 ' : '') + '12px Roboto, sans-serif', S.multi ? '#5DB3E3' : 'rgba(255,255,255,.8)', 'middle'); var mw = g.measureText('Multi-select').width;
    g.font = '600 14px Roboto, sans-serif'; var aw = g.measureText('Add track').width + 32 + 26, ax = q.desk ? bx + 98 + mw + 18 : q.off + 2; addR = [ax, cy - 18, aw, 36];
    rr(ax, cy - 18, aw, 36, 18); g.fillStyle = '#3A3A41'; g.fill(); icon('add', ax + 25, cy, 20, '#fff'); text('Add track', ax + 42, cy, '600 14px Roboto, sans-serif', '#fff', 'middle');
    var cxx = q.desk ? ax + aw + 22 : 6, cyy = q.desk ? cy : uy + 48 + 18; icon('mail', cxx + 8, cyy, 15, '#5DB3E3'); text('Problem? Contact us', cxx + 20, cyy, '600 13px Roboto, sans-serif', '#5DB3E3', 'middle');
    UR = { y: uy, bx: bx, multi: [bx + 66, q.desk ? bx + 98 + mw + 8 : Math.min(q.off, bx + 66 + 26 + 76)], contact: [cxx, cxx + 190, cyy - 18, cyy + 18] };
    // the fixed button column
    for (i = 0; i < q.n; i++) {
      var tr = S.tracks[i], y = y0 + i * q.th; g.fillStyle = '#1C1C1F'; g.fillRect(0, y, q.colW, q.th - 1);
      (q.desk ? [['mute', 'volume_off', 14, (q.th - q.b) / 2], ['lock', tr.lock ? 'lock' : 'lock_open', 14 + q.b + 10, (q.th - q.b) / 2], ['solo', 'headphones', 14 + 2 * (q.b + 10), (q.th - q.b) / 2]] : [['mute', 'volume_off', 4, 2], ['lock', tr.lock ? 'lock' : 'lock_open', 4 + q.b + 2, 2], ['solo', 'headphones', 4, 2 + q.b + 2]]).forEach(function (bt) {
        var on = tr[bt[0]], cx = bt[2] + q.b / 2, cy2 = y + bt[3] + q.b / 2; circle(cx, cy2, q.b / 2 - 1, on ? '#5DB3E3' : '#2B2B30'); icon(bt[1], cx, cy2, q.b * 0.5, on ? '#0C0C0E' : 'rgba(255,255,255,.8)');
      });
      if (!tr.clips.length && q.n > 1) icon('delete', q.colW + 32 + 12 * S.settings.trackSize, y + q.th / 2, 24 * S.settings.trackSize, 'rgba(255,255,255,.59)');
    }
    // recording lane
    if (S.recording) { g.fillStyle = '#1C1C1F'; g.fillRect(0, 25, W, 72); g.fillStyle = 'rgba(255,100,137,.55)'; rr(X(S.recording.at), 29, Math.max(2, px(S.recording.ms)), 64, 4); g.fill(); g.fillStyle = '#222226'; g.fillRect(0, 96, W, 1); }
    // ruler + time readout
    g.fillStyle = '#222226'; g.fillRect(0, 0, W, 25); if (S.scrollY > 0) { var sh = g.createLinearGradient(0, q.top, 0, q.top + 8); sh.addColorStop(0, 'rgba(0,0,0,.45)'); sh.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = sh; g.fillRect(0, q.top, W, 8); }
    g.fillStyle = '#D9D9D9'; var first = Math.max(0, Math.floor(ms(S.scrollX - q.off) / mj.minor) * mj.minor);
    for (t = first; X(t) < W; t += mj.minor) { var xx = Math.round(X(t)), big = t % mj.major === 0; if (big && t === 0) { text('0', xx + 4, 2, '12px Roboto, sans-serif', '#D9D9D9'); continue; } g.fillRect(xx, 24 - (big ? 10 : 5), 1, big ? 10 : 5); if (big) text(fmtRuler(t), xx + 4, 2, '12px Roboto, sans-serif', '#D9D9D9'); }
    var rd = mmss(MX.playhead()) + ' / ' + mmss(MX.end()); g.font = '600 12px Roboto, sans-serif'; var rw = Math.max(q.colW, g.measureText('00:00 / 00:00').width + 18); readW = rw; if (q.desk) rw = q.off;
    if (S.scrollX > 1) { var gr = g.createLinearGradient(rw, 0, rw + 8, 0); gr.addColorStop(0, 'rgba(0,0,0,.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(rw, 0, 8, 25); }
    if (q.desk) { readW = q.off; g.fillStyle = '#1C1C1F'; g.fillRect(0, 0, q.off, 25); if (timeEl && timeEl.textContent !== rd) timeEl.textContent = rd; }
    else { g.fillStyle = '#1C1C1F'; g.fillRect(0, 0, rw, 25); text(rd, 8, 13, '600 12px Roboto, sans-serif', 'rgba(255,255,255,.8)', 'middle'); }
    // playhead: fixed on screen
    var hx = q.desk ? X(S.ph || 0) : q.off;   // phone: fixed at the content offset; desktop: at its time
    if (!q.desk || hx >= q.off - 0.5) { g.fillStyle = '#D9D9D9'; g.fillRect(hx - 0.75, 0, 1.5, q.desk ? H : H - 14); g.beginPath(); g.moveTo(hx - 5, 0); g.lineTo(hx + 5, 0); g.lineTo(hx + 5, 21); g.quadraticCurveTo(hx + 5, 24, hx, 27); g.quadraticCurveTo(hx - 5, 24, hx - 5, 21); g.closePath(); g.fill(); }
    // floating clips over the dark mask
    if (S.floating) {
      g.fillStyle = 'rgba(0,0,0,.8)'; g.fillRect(0, 0, W, H); var fd = drag && drag.mode === 'float' ? drag : null;
      S.floating.items.forEach(function (it) { drawClip(it.c, y0 + it.ti * q.th, q, true, 'float', 0, fd ? fd.oy : 0); });
      circle(W - q.right - 28, 28, 16, '#E53935'); icon('close', W - q.right - 28, 28, 20, '#fff');
    }
    placeQuick(q, y0);
    root.querySelector('[data-rectime]').textContent = S.recording ? Math.floor(S.recording.ms / 60000) + ':' + ('0' + Math.floor(S.recording.ms / 1000) % 60).slice(-2) : '';
  }
  function distances(d, q, y0) {   // gold gap lines to the nearest neighbours of the dragged clip
    var c = d.clip, x = MX.find(c.id); if (!x) return; var ti = Math.max(0, Math.min(q.n - 1, x.ti + d.dTrack)), a = vs(c), z = endOf(c), L = -1, R = -1;
    S.tracks[ti].clips.forEach(function (o) { if (S.sel.indexOf(o.id) >= 0) return; if (endOf(o) <= a && endOf(o) > L) L = endOf(o); if (vs(o) >= z && (R < 0 || vs(o) < R)) R = vs(o); });
    var y = y0 + ti * q.th + q.th / 2; [[L, a], [z, R]].forEach(function (p) { if (p[0] < 0 || p[1] < 0 || p[1] - p[0] < 1) return; var x1 = X(p[0]), x2 = X(p[1]), lb = MX.fmtDur(p[1] - p[0]); g.strokeStyle = '#FFD700'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x1, y); g.lineTo(x2, y); g.stroke(); g.font = '11px Roboto, sans-serif'; var tw = g.measureText(lb).width; g.fillStyle = 'rgba(26,26,26,.87)'; rr((x1 + x2) / 2 - tw / 2 - 4, y - 20, tw + 8, 16, 4); g.fill(); text(lb, (x1 + x2) / 2 - tw / 2, y - 12, '11px Roboto, sans-serif', '#FFD700', 'middle'); });
  }
  function placeQuick(q, y0) {   // the Quick-actions toolbar under the selected clip
    var c = S.sel.length === 1 && MX.find(S.sel[0]), show = !!c && S.settings.quick && !drag && !S.floating && !S.recording && !S.playing;
    if (show) { var top = y0 + c.ti * q.th + q.th - 4 + 6; show = top > q.top - 10 && top < H - 30; if (show) { quick.style.top = top + 'px'; var ql = q.desk ? Math.max(q.off + 72, X(vs(c.c)) + 6) : q.off + 8; /* desktop: clear of the delete icon of an empty track below */ if (q.desk && quickAt && quickAt.id === c.c.id) { ql = quickAt.x; quick.style.top = Math.min(H - 40, quickAt.y + 6) + 'px'; } quick.style.left = Math.max(4, Math.min(W - q.right - quick.offsetWidth - 4, ql)) + 'px'; } }
    quick.classList.toggle('on', show);
  }
  function ask() { if (!need) { need = true; requestAnimationFrame(draw); } }
  function size() { var r = stage.getBoundingClientRect(); W = stage.clientWidth; H = stage.clientHeight; MX.scale = W ? r.width / W : 1; dpr = Math.min(4, (window.devicePixelRatio || 1) * MX.scale); cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px'; var rw = root.clientWidth, desk = rw >= 1000; if (desk !== wasDesk) { if (desk) { S.ph = ms(S.scrollX); S.scrollX = 0; } else S.scrollX = px(S.ph || 0); wasDesk = desk; } root.classList.toggle('desk', desk); root.classList.toggle('land', !desk && rw > 760); if (MX.layout) MX.layout(desk); ask(); }
  var wasDesk = false, timeEl = null; MX.setTimeEl = function (e) { timeEl = e; };
  MX.on(ask); window.addEventListener('resize', size); if (window.ResizeObserver) new ResizeObserver(size).observe(stage);
  if (document.fonts && document.fonts.load) Promise.all([document.fonts.load('20px "Material Symbols Rounded"', 'lock'), document.fonts.load('12px Roboto'), document.fonts.load('600 12px Roboto')]).then(function () { fontOk = true; ask(); }, function () { fontOk = true; ask(); }); else fontOk = true;
  setTimeout(function () { fontOk = true; ask(); }, 2500);

  // ── scrolling, zoom ──
  function stopMotion() { cancelAnimationFrame(anim); cancelAnimationFrame(fling); }
  function userScroll() { if (G().desk) return; MX.seekPos = null; if (S.playing) MX.stop(); }
  MX.animateTo = function (t) { MX.seekPos = null; stopMotion(); if (G().desk) { S.ph = Math.max(0, t); MX.follow(true); MX.changed('scroll'); return; } var a = S.scrollX, z = px(Math.max(0, t)), t0 = performance.now(); (function step() { var k = MX.calm() ? 1 : Math.min(1, (performance.now() - t0) / 300), e = 1 - Math.pow(1 - k, 3); S.scrollX = a + (z - a) * e; MX.changed('scroll'); if (k < 1) anim = requestAnimationFrame(step); })(); };
  // phone: zoom keeps the playhead time. Desktop: it keeps the time under the given x (the mouse), or the playhead / view centre
  MX.zoomTo = function (z, ax) {
    MX.seekPos = null; var q = G();
    if (q.desk) { var vw = W - q.off; if (ax == null) { var pxh = px(S.ph || 0) - S.scrollX; ax = pxh >= 0 && pxh <= vw ? pxh : vw / 2; } var t0 = ms(ax + S.scrollX); S.zoom = Math.max(0.015, Math.min(8, z)); S.scrollX = Math.max(0, px(t0) - ax); }
    else { var t = MX.ms(S.scrollX); S.zoom = Math.max(0.015, Math.min(8, z)); S.scrollX = MX.px(t); }
    MX.changed('scroll');
  };
  MX.zoomFit = function () { var q = G(), e = Math.max(1000, MX.end()); S.zoom = Math.max(0.015, Math.min(8, (W - q.off - 40) / (e * 0.1))); S.scrollX = 0; MX.changed('scroll'); };
  // desktop: the view follows the moving playhead — it stays around 35 % of the width once it gets there
  MX.follow = function (force) {
    var q = G(); if (!q.desk) return; var vw = W - q.off, x = px(S.ph || 0) - S.scrollX;
    if (S.playing || S.recording) { if (x > vw * 0.35) S.scrollX = px(S.ph) - vw * 0.35; else if (x < 0) S.scrollX = Math.max(0, px(S.ph) - vw * 0.1); }
    else if (force && (x < 0 || x > vw - 24)) S.scrollX = Math.max(0, px(S.ph) - vw * 0.35);
  };

  // ── hit testing ──
  function pt(e) { var r = cv.getBoundingClientRect(), k = r.width / (cv.offsetWidth || 1) || 1; return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k }; }   // k: the desktop scale
  function trackAt(y, q) { var i = Math.floor((y - q.top + S.scrollY) / q.th); return i >= 0 && i < q.n && y >= q.top ? i : -1; }
  function clipsAt(p, q) { var ti = trackAt(p.y, q); if (ti < 0 || p.x < q.colW) return []; var t = ms(p.x - q.off + S.scrollX); return S.tracks[ti].clips.filter(function (c) { if (t < vs(c) || t > endOf(c)) return false; var r = (t - vs(c)) % (dur(c) + c.repInt); return r <= dur(c); }); }
  function handleAt(p, q) {   // ±12 px around each edge of a selected clip's first occurrence
    if (S.playing || S.floating) return null; var cs = MX.selClips(), best = null;
    cs.forEach(function (c) { var x = MX.find(c.id); if (x.t.lock || trackAt(p.y, q) !== x.ti) return; var a = X(vs(c)), z = X(vs(c) + dur(c)), da = Math.abs(p.x - a), dz = Math.abs(p.x - z); if (da <= 12 && da <= dz) best = { c: c, side: 'l' }; else if (dz <= 12) best = { c: c, side: 'r' }; });
    return best;
  }
  function snapPoints(skip) { var pts = []; S.tracks.forEach(function (t) { t.clips.forEach(function (o) { if (skip.indexOf(o.id) >= 0) return; var d = dur(o); for (var i = 0; i <= o.rep; i++) { var a = vs(o) + i * (d + o.repInt); pts.push(a, a + d); if (o.beats) o.beats.forEach(function (b) { var l = b - o.so; if (l >= 0 && l <= d) pts.push(a + l); }); } }); }); return pts; }
  function snap(vals, pts) {   // vals: candidate edge times → the correction that puts one of them on a snap point
    if (!S.settings.snap) return { d: 0, at: -1 }; var thr = 50 / S.zoom, best = thr + 1, d = 0, at = -1;
    vals.forEach(function (v) { pts.forEach(function (p) { var k = Math.abs(p - v); if (k < best) { best = k; d = p - v; at = p; } }); });
    return best <= thr ? { d: d, at: at } : { d: 0, at: -1 };
  }

  // ── tap ──
  function tap(p) {
    var q = G(), uy = q.top - S.scrollY + q.n * q.th + q.gap, i, bx = UR.bx || 2; quickAt = null;
    if (S.floating) {
      if (Math.hypot(p.x - (W - q.right - 28), p.y - 28) < 22) return MX.cancelFloating();
      if (S.floating.items.some(function (it) { return it.c._fx && Math.hypot(p.x - it.c._fx[0], p.y - it.c._fx[1]) < 16; })) return MX.cancelFloating();
      return;
    }
    if (p.y < 25) { if (p.x > readW && !S.playing) MX.seekPos = Math.max(0, Math.round(ms(p.x - q.off + S.scrollX))); return; }   // as on the phone: nothing moves, the next Play starts here
    if (p.y >= uy && p.y < uy + 48) {
      if (p.x >= bx && p.x < bx + 28) { userScroll(); return MX.animateTo(0); } if (p.x >= bx + 28 && p.x < bx + 58) { userScroll(); return MX.animateTo(MX.end()); }
      if (UR.multi && p.x >= UR.multi[0] && p.x < UR.multi[1]) return MX.setMulti(!S.multi);
      if (q.desk && UR.contact && p.x >= UR.contact[0] && p.x <= UR.contact[1]) { window.open('/support/', '_blank'); return; }
      if (addR && p.x >= addR[0] && p.x <= addR[0] + addR[2]) { if (S.playing || S.recording) return; if (S.tracks.length >= 2 && !MX.gate('Extra Tracks', 'queue_music')) return; return MX.addTrack(); }
      return MX.deselect();
    }
    if (!q.desk && p.y >= uy + 48 && p.y < uy + 48 + 36 && p.x < 190) { window.open('/support/', '_blank'); return; }
    var ti = trackAt(p.y, q);
    if (ti >= 0 && p.x < q.colW) {
      var ly = (p.y - q.top + S.scrollY) - ti * q.th, col = p.x < 4 + q.b + 1 ? 0 : 1, row = ly < 2 + q.b + 1 ? 0 : 1, k = col === 0 ? (row === 0 ? 'mute' : 'solo') : (row === 0 ? 'lock' : '');
      if (q.desk) { var bi = Math.floor((p.x - 9) / (q.b + 10)); k = p.x >= 9 && bi < 3 ? ['mute', 'lock', 'solo'][bi] : ''; }
      if (k) MX.toggle(ti, k); return;
    }
    if (ti >= 0 && !S.tracks[ti].clips.length && q.n > 1 && Math.abs(p.x - (q.colW + 32 + 12 * S.settings.trackSize)) < 20) { if (!S.playing && !S.recording) MX.removeTrack(ti); return; }
    if (S.playing || S.recording) return;   // taps on clips are ignored while playing
    var hits = clipsAt(p, q); if (!hits.length) return MX.deselect();
    var bad = hits.filter(function (c) { return c.failed; })[0]; if (bad) { if (bad._bx && Math.hypot(p.x - bad._bx[0], p.y - bad._bx[1]) < 16) { S.sel = [bad.id]; return MX.del(); } return MX.fixClip(bad.id); }
    if (S.tracks[ti].lock) return MX.toast('Track is locked', 'warn');
    var near = Math.hypot(p.x - lastTap.x, p.y - lastTap.y) < 20; lastTap.i = near && hits.length > 1 ? (lastTap.i + 1) % hits.length : hits.length - 1; lastTap.x = p.x; lastTap.y = p.y;
    var c = hits[lastTap.i] || hits[0], on = MX.select(c.id), ph = MX.playhead();
    if (on && !S.multi && (ph < vs(c) || ph > endOf(c))) MX.animateTo(ph < vs(c) ? vs(c) : endOf(c));
  }

  // ── pointers ──
  var ptrs = {}, pinch = null, zoomHold = null, lastUp = { t: 0, x: 0, y: 0 }, auto = 0;
  function begin(e) {
    var p = pt(e), q = G(); stopMotion();
    var d = { id: e.pointerId, x0: p.x, y0: p.y, x: p.x, y: p.y, t0: performance.now(), mode: '', sx: S.scrollX, sy: S.scrollY, oy: 0, dTrack: 0, vx: 0, vy: 0, lt: performance.now(), lx: p.x, ly: p.y };
    if (performance.now() - lastUp.t < 300 && Math.hypot(p.x - lastUp.x, p.y - lastUp.y) < 40 && e.pointerType !== 'mouse') { d.mode = 'zoom'; d.z0 = S.zoom; return d; }   // tap, then tap and hold: one-hand zoom
    if (S.floating) { if (S.floating.items.some(function (it) { var a = X(vs(it.c)), z = X(endOf(it.c)), ty = q.top - S.scrollY + it.ti * q.th; return p.x >= a && p.x <= z && p.y >= ty && p.y <= ty + q.th; })) { d.cand = 'float'; d.orig = S.floating.items.map(function (it) { return { pos: it.c.pos, ti: it.ti }; }); } else d.cand = 'scroll'; return d; }
    if (q.desk && p.y < 25 && p.x >= q.off && !S.recording) { d.mode = 'seek'; S.ph = Math.max(0, ms(p.x - q.off + S.scrollX)); MX.changed('scroll'); return d; }   // desktop: click or drag on the ruler moves the playhead
    var h = !S.recording && handleAt(p, q);
    if (h) { d.cand = 'trim'; d.clip = h.c; d.side = h.side; d.o = { so: h.c.so, eo: h.c.eo }; d.pts = snapPoints([h.c.id]); return d; }
    var under = S.playing || S.recording ? [] : clipsAt(p, q), hits = under.filter(function (c) { return S.sel.indexOf(c.id) >= 0; });
    // a mouse on the desktop: pressing a clip that is not selected yet selects it, so it can be dragged in the same move
    if (!hits.length && under.length && q.desk && e.pointerType === 'mouse') { var c0 = under[under.length - 1]; if (!c0.failed && !S.tracks[trackAt(p.y, q)].lock) { if (S.multi) S.sel.push(c0.id); else S.sel = [c0.id]; d.pre = c0; hits = [c0]; quickAt = null; MX.changed('sel'); } }
    if (hits.length && !MX.selClips().some(function (c) { return MX.find(c.id).t.lock; })) { d.cand = 'drag'; d.clip = hits[0]; d.orig = MX.selClips().map(function (c) { return { c: c, pos: c.pos }; }); d.pts = snapPoints(S.sel); }
    else d.cand = 'scroll';
    return d;
  }
  function move(d, p) {
    var dx = p.x - d.x0, dy = p.y - d.y0, q = G(), now = performance.now();
    if (now > d.lt) { var dt = (now - d.lt) / 1000; d.vx = 0.6 * d.vx + 0.4 * (p.x - d.lx) / dt; d.vy = 0.6 * d.vy + 0.4 * (p.y - d.ly) / dt; d.lt = now; d.lx = p.x; d.ly = p.y; }
    d.x = p.x; d.y = p.y;
    if (d.mode === 'zoom') { MX.zoomTo(d.z0 * Math.exp(dy / 180)); return; }
    if (d.mode === 'seek') { S.ph = Math.max(0, ms(Math.max(q.off, p.x) - q.off + S.scrollX)); MX.changed('scroll'); return; }
    if (!d.mode) { if (Math.hypot(dx, dy) < 8) return; d.mode = d.cand; if (d.mode === 'scroll') { userScroll(); d.axis = Math.abs(dx) > 1.5 * Math.abs(dy) ? 'x' : Math.abs(dy) > 1.5 * Math.abs(dx) ? 'y' : ''; } if (d.mode === 'drag') MX.stop(); }
    if (d.mode === 'scroll') { if (d.axis !== 'y') S.scrollX = d.sx - dx; if (d.axis !== 'x') S.scrollY = d.sy - dy; clampScroll(); MX.changed('scroll'); return; }
    var dms = ms(dx + (S.scrollX - d.sx));
    if (d.mode === 'trim') {
      var c = d.clip; if (d.side === 'l') { var want = d.o.so + dms, s = snap([c.pos + want], d.pts); snapAt = s.at; MX.trimStart(c, want + s.d, true); } else { var we = d.o.eo - dms, s2 = snap([c.pos + c.real - we], d.pts); snapAt = s2.at; MX.trimEnd(c, we - s2.d, true); }
      MX.changed('clip'); return;
    }
    if (d.mode === 'drag' || d.mode === 'float') {
      var items = d.mode === 'drag' ? d.orig.map(function (o) { return o.c; }) : S.floating.items.map(function (it) { return it.c; }), origPos = d.orig.map(function (o) { return o.pos; });
      var minStart = Math.min.apply(null, items.map(function (c, i) { return origPos[i] + c.so; })), maxStart = Math.max.apply(null, items.map(function (c, i) { return origPos[i] + c.so; }));
      dms = Math.max(-minStart, Math.min(3600000 - maxStart, dms));
      var lead = d.clip || items[0], li = items.indexOf(lead), a = origPos[li] + lead.so + dms, sn = snap([a, a + (lead.rep + 1) * dur(lead) + lead.rep * lead.repInt], d.pts || []); if (sn.at >= 0 && -sn.d <= minStart + dms) dms += sn.d; else sn.at = -1; snapAt = sn.at;
      items.forEach(function (c, i) { c.pos = Math.round(origPos[i] + dms); });
      var minT = Math.min.apply(null, d.mode === 'drag' ? items.map(function (c) { return MX.find(c.id).ti; }) : d.orig.map(function (o) { return o.ti; })), maxT = Math.max.apply(null, d.mode === 'drag' ? items.map(function (c) { return MX.find(c.id).ti; }) : d.orig.map(function (o) { return o.ti; }));
      d.oy = Math.max(-minT * q.th, Math.min((q.n - 1 - maxT) * q.th, dy)); d.dTrack = Math.round(d.oy / q.th);
      autoScroll(d, p, q); MX.changed('clip');
    }
  }
  function autoScroll(d, p, q) {   // near the edges the view scrolls 10 or 20 px every 16 ms
    clearInterval(auto); var right = W - q.right - p.x, lx = q.desk ? p.x - q.off : p.x, v = right < 30 ? 20 : right < 60 ? 10 : lx < (q.desk ? 20 : 75) ? -20 : lx < (q.desk ? 50 : 150) ? -10 : 0; if (!v || (v < 0 && S.scrollX <= 0)) return;
    auto = setInterval(function () { if (!drag || drag !== d) return clearInterval(auto); S.scrollX = Math.max(0, S.scrollX + v); move(d, { x: d.x, y: d.y }); }, 16);
  }
  function finish(d, cancel) {
    clearInterval(auto); snapAt = -1; var q = G();
    if (!d.mode && d.pre) { var pc = d.pre, ph0 = MX.playhead(); lastTap.x = d.x0; lastTap.y = d.y0; if (!S.multi && (ph0 < vs(pc) || ph0 > endOf(pc))) MX.animateTo(ph0 < vs(pc) ? vs(pc) : endOf(pc)); return; }   // it was a click: the clip stays selected
    if (!d.mode) { if (!cancel && performance.now() - d.t0 <= (MX.TAP_MS || 700)) { lastUp = { t: performance.now(), x: d.x, y: d.y }; tap({ x: d.x0, y: d.y0 }); } return; }
    if (d.mode === 'seek') { if (S.playing) MX.play(); return; }
    // a second quick tap that did not move is a tap, not a one-hand zoom: two buttons next to each other, or the same one twice
    if (d.mode === 'zoom') { if (!cancel && Math.hypot(d.x - d.x0, d.y - d.y0) < 8 && performance.now() - d.t0 <= (MX.TAP_MS || 700)) { if (S.zoom !== d.z0) MX.zoomTo(d.z0); lastUp = { t: 0, x: 0, y: 0 }; tap({ x: d.x0, y: d.y0 }); } return; }
    if (d.mode === 'trim') { MX.hist.push('Cut Sample'); MX.changed(); }
    else if (d.mode === 'drag') {
      var mv = d.orig.map(function (o) { return MX.find(o.c.id); }), ok = d.dTrack !== 0 && !mv.some(function (x) { var t = S.tracks[x.ti + d.dTrack]; return !t || t.lock; });
      if (d.dTrack !== 0 && !ok) MX.toast('Track is locked', 'warn');
      if (ok) mv.forEach(function (x) { var from = MX.find(x.c.id); from.t.clips.splice(from.ci, 1); S.tracks[x.ti + d.dTrack].clips.push(x.c); });
      MX.hist.push('Move Sample'); MX.changed();
    } else if (d.mode === 'float') { S.floating.items.forEach(function (it, i) { it.ti = Math.max(0, Math.min(q.n - 1, d.orig[i].ti + d.dTrack)); }); MX.dropFloating(); MX.changed(); }
    else if (d.mode === 'scroll') {
      var vx = d.axis === 'y' ? 0 : -d.vx, vy = d.axis === 'x' ? 0 : -d.vy; if (performance.now() - d.lt > 80 || Math.hypot(vx, vy) < 150) return;
      var t0 = performance.now(), x0 = S.scrollX, y0 = S.scrollY, ln = Math.log(0.015); (function step() { var t = (performance.now() - t0) / 1000, k = (Math.pow(0.015, t) - 1) / ln; S.scrollX = x0 + vx * k; S.scrollY = y0 + vy * k; clampScroll(); MX.changed('scroll'); if (Math.pow(0.015, t) * Math.hypot(vx, vy) > 12) fling = requestAnimationFrame(step); })();
    }
  }
  cv.addEventListener('pointerdown', function (e) {
    if (e.button > 0) return; try { cv.setPointerCapture(e.pointerId); } catch (x) {} ptrs[e.pointerId] = pt(e); var n = Object.keys(ptrs).length;
    if (n === 2) { if (drag && drag.mode && drag.mode !== 'scroll') return; var k = Object.keys(ptrs), a = ptrs[k[0]], b = ptrs[k[1]]; drag = null; pinch = { d0: Math.hypot(a.x - b.x, a.y - b.y), z0: S.zoom, on: false }; userScroll(); ask(); return; }
    if (n === 1) { drag = begin(e); ask(); }
    e.preventDefault();
  });
  cv.addEventListener('pointermove', function (e) {
    if (!ptrs[e.pointerId]) { cv.style.cursor = !S.floating && handleAt(pt(e), G()) ? 'ew-resize' : ''; return; } ptrs[e.pointerId] = pt(e);
    if (pinch) { var k = Object.keys(ptrs); if (k.length < 2) return; var a = ptrs[k[0]], b = ptrs[k[1]], dd = Math.hypot(a.x - b.x, a.y - b.y); if (!pinch.on && Math.abs(dd - pinch.d0) < 20) return; pinch.on = true; MX.zoomTo(pinch.z0 * dd / pinch.d0); return; }
    if (drag && drag.id === e.pointerId) move(drag, pt(e));
  });
  function up(e) {
    if (!ptrs[e.pointerId]) return; delete ptrs[e.pointerId];
    if (pinch) { if (!Object.keys(ptrs).length) pinch = null; return; }
    if (drag && drag.id === e.pointerId) { var d = drag; drag = null; finish(d, e.type === 'pointercancel'); ask(); }
  }
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', function (e) {
    var q = G(), maxY = Math.max(0, q.contentH - H);
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); stopMotion(); MX.zoomTo(S.zoom * Math.exp(-e.deltaY / 180), q.desk ? Math.max(0, pt(e).x - q.off) : null); return; }
    // Trackpad and wheel, as in other editors: a sideways swipe (or Shift+wheel) moves along the timeline;
    // an up/down swipe scrolls the tracks when there are more than fit, and otherwise scrolls the page.
    var dx = e.shiftKey ? e.deltaX + e.deltaY : e.deltaX, dy = e.shiftKey ? 0 : e.deltaY, side = Math.abs(dx) > Math.abs(dy);
    if (side) { e.preventDefault(); stopMotion(); userScroll(); S.scrollX += dx; clampScroll(); MX.changed('scroll'); return; }
    var ny = Math.max(0, Math.min(maxY, S.scrollY + dy));
    if (ny === S.scrollY) return;                       // nothing to scroll here: let the page move
    e.preventDefault(); stopMotion(); userScroll(); S.scrollY = ny; clampScroll(); MX.changed('scroll');
  }, { passive: false });
  cv.addEventListener('contextmenu', function (e) {   // desktop: right-click selects the clip and opens the quick actions at the pointer
    e.preventDefault(); var q = G(); if (!q.desk || S.playing || S.recording || S.floating) return; var p = pt(e), hits = clipsAt(p, q), c = hits[hits.length - 1]; if (!c || MX.find(c.id).t.lock) return;
    drag = null; ptrs = {}; S.sel = [c.id]; quickAt = { id: c.id, x: p.x, y: p.y }; MX.changed('sel');
  });

  MX.TYPE = TYPE; MX.tl = { stop: stopMotion, size: size, draw: draw, state: function () { return { W: W, H: H, drag: drag && drag.mode, geom: G() }; }, X: X };
  size();
})();
