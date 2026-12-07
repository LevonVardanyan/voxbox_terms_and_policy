// Preview: a canvas compositor (background, main clips with transitions, overlays, text) fed by
// <video>/<audio> players that follow the timeline clock. The same painter makes the saved frame
// and the text pictures of the export.
(function () {
  var VE = window.VE; if (!VE) return;
  var st = VE.st, cv = VE.$('.ve-prev canvas'), g = cv.getContext('2d'), wrap = VE.$('.ve-prev'), giz = VE.$('.ve-giz');
  var players = {}, scratch = [document.createElement('canvas'), document.createElement('canvas')], small = document.createElement('canvas'), layer = document.createElement('canvas'), bgc = document.createElement('canvas');
  var hasFilter = (function () { try { var c = document.createElement('canvas').getContext('2d'); c.filter = 'blur(2px)'; return c.filter === 'blur(2px)'; } catch (e) { return false; } })();
  var boxes = [], need = false, clock = null, curFrame = 0;
  VE.BLUR = [0, 0.012, 0.025, 0.045, 0.08];   // None, Light, Medium, Heavy, Max: sigma as a fraction of the canvas short side

  // ── transitions the web can do (name -> ffmpeg xfade) ──
  VE.TRANS = [['', 'None'], ['fade', 'Fade'], ['dissolve', 'Dissolve'], ['fadeblack', 'Black'], ['fadewhite', 'Flash'], ['hblur', 'Blur'], ['slideleft', 'Slide Left'], ['slideright', 'Slide Right'], ['slideup', 'Slide Up'], ['slidedown', 'Slide Down'],
    ['wipeleft', 'Wipe Left'], ['wiperight', 'Wipe Right'], ['wipeup', 'Wipe Up'], ['wipedown', 'Wipe Down'], ['circleopen', 'Circle'], ['circleclose', 'Circle 2'], ['heart', 'Heart'], ['vertopen', 'Open Hor'], ['openhor2', 'Open Hor 2'], ['horzopen', 'Open Vert'], ['openvert2', 'Open Vert 2'],
    ['vertclose', 'Close Hor'], ['closehor2', 'Close Hor 2'], ['horzclose', 'Close Vert'], ['closevert2', 'Close Vert 2'], ['flip', 'Flip'], ['spincw', 'Spin Right'], ['spinccw', 'Spin Left']];

  // ── text ──
  VE.FONTS = [['Roboto', 'Sans Serif'], ['Montserrat', 'Sans Serif'], ['Poppins', 'Sans Serif'], ['Oswald', 'Sans Serif'], ['Raleway', 'Sans Serif'], ['Nunito', 'Sans Serif'], ['Inter', 'Sans Serif'], ['Barlow', 'Sans Serif'],
    ['Playfair Display', 'Serif'], ['Merriweather', 'Serif'], ['Lora', 'Serif'], ['Arvo', 'Serif'], ['Abril Fatface', 'Display'], ['Alfa Slab One', 'Display'], ['Anton', 'Display'], ['Bebas Neue', 'Display'], ['Lobster', 'Display'], ['Righteous', 'Display'],
    ['Pacifico', 'Handwriting'], ['Dancing Script', 'Handwriting'], ['Caveat', 'Handwriting'], ['Amatic SC', 'Handwriting'], ['Roboto Mono', 'Monospace'], ['Space Mono', 'Monospace'], ['Noto Sans Armenian', 'Armenian'], ['Noto Sans Georgian', 'Georgian'], ['Noto Sans Arabic', 'Arabic']];
  var fontState = { Roboto: 2 };
  // Fonts the app names that Google Fonts does not serve (iOS system faces, CSS generic families): the closest Google Font stands in,
  // generic and system names are used as they are and never requested from Google (that answers them with HTTP 400).
  VE.FONTALIAS = { Copperplate: 'Marcellus SC', Didot: 'Bodoni Moda', cursive: 'Dancing Script' };
  var LOCALFONT = /^(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-serif|ui-sans-serif|ui-monospace|ui-rounded|math|emoji|fangsong|Arial|Helvetica|Helvetica Neue|Times|Times New Roman|Georgia|Verdana|Tahoma|Courier New|Avenir|Menlo|Monaco|Copperplate|Didot|Futura|Gill Sans|Optima|Palatino)$/i;
  VE.fontName = function (n) { return VE.FONTALIAS[n] || n || 'Roboto'; };
  VE.fontCss = function (n) { n = VE.fontName(n); return (/^(serif|sans-serif|monospace|cursive|fantasy|system-ui)$/.test(n) ? n : '"' + n.replace(/"/g, '') + '"') + ', Roboto, sans-serif'; };
  VE.loadFont = function (name) {
    name = VE.fontName(name); if (LOCALFONT.test(name) || !/^[A-Za-z0-9 ]+$/.test(name)) return Promise.resolve();
    if (fontState[name] === 2) return Promise.resolve(); if (fontState[name]) return fontState[name];
    var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=' + name.replace(/ /g, '+') + ':wght@400;700&display=swap'; document.head.appendChild(l);
    var done = function () { fontState[name] = 2; VE.emit('seek'); };
    return (fontState[name] = new Promise(function (ok) { l.onload = function () { Promise.all([document.fonts.load('400 20px "' + name + '"'), document.fonts.load('700 20px "' + name + '"')]).then(ok, ok); }; l.onerror = ok; setTimeout(ok, 6000); }).then(done));
  };
  VE.newText = function (start) {
    return { id: VE.id(), start: start, dur: 3000, text: '', x: 0.5, y: 0.5, scale: 1, rot: 0, size: 50, color: '#FFFFFF', grad: null, opacity: 1, weight: 'bold', align: 'center', spacing: 0, lineH: 1, font: 'Roboto',
      stroke: { on: false, color: '#000000', width: 3 }, shadow: { on: false, color: '#000000', opacity: 0.6, blur: 4, dist: 4, angle: 45 }, bgc: { on: false, color: '#000000', opacity: 0.6, radius: 4, padL: 8, padR: 8, padT: 4, padB: 4 }, animIn: null, animOut: null };
  };
  function rgba(hex, a) { var n = parseInt(hex.slice(1), 16); return 'rgba(' + (n >> 16) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')'; }
  VE.rgba = rgba;
  function textFont(t) { var w = t.weight || ''; return (/italic/.test(w) ? 'italic ' : '') + (/bold/.test(w) ? '700 ' : '400 ') + t.size + 'px ' + VE.fontCss(t.font); }   // weight: normal | bold | italic | bolditalic
  function layoutText(c, t) {   // in the app's 700-wide reference units
    c.font = textFont(t); try { c.letterSpacing = t.spacing + 'px'; } catch (e) {}
    var lines = [], maxW = 630;
    (t.text || ' ').split('\n').forEach(function (par) {
      var words = par.split(' '), l = '';
      words.forEach(function (w) { var tt = l ? l + ' ' + w : w; if (l && c.measureText(tt).width > maxW) { lines.push(l); l = w; } else l = tt; }); lines.push(l);
    });
    var w = 0; lines.forEach(function (l) { w = Math.max(w, c.measureText(l).width); });
    var lh = t.size * 1.17 * t.lineH; return { lines: lines, w: w, lh: lh, h: lh * lines.length };
  }
  // ── karaoke (TextOverlay.karaokeSegments): each word of an auto-caption is highlighted from the moment it is spoken until the next one starts ──
  VE.karSegs = function (t) {   // [[word index, from, to]] in ms from the item's start; empty when the highlight is off
    if (!t.kar || !t.kar.on || (t.kf && t.kf.length) || !String(t.text).trim()) return [];
    var n = (t.text.match(/\S+/g) || []).length, ko = t.ko || 0, to = t.dur, s = [], out = [], i; if (!n || to <= 0) return [];
    if (t.kws && t.kws.length === n) for (i = 0; i < n; i++) s[i] = t.kws[i] - ko; else { var tot = Math.max(1, t.dur + ko); for (i = 0; i < n; i++) s[i] = Math.round(tot * i / n) - ko; }
    for (i = 0; i < n; i++) { var a = i ? Math.max(0, s[i]) : 0, b = i === n - 1 ? to : Math.min(to, s[i + 1]); if (b > a) out.push([i, a, b]); }
    return out;
  };
  VE.karWord = function (t, local) { var s = VE.karSegs(t); for (var i = 0; i < s.length; i++) if (local >= s[i][1] && local < s[i][2]) return s[i][0]; return null; };
  // ── background padding: four sides (TextOverlay.backgroundPaddingLeft / Right / Top / Bottom); older saves carried two values ──
  VE.padFix = function (B) { if (!B) return B; if (B.padL == null) { var ph = B.padH != null ? B.padH : 8, pv = B.padV != null ? B.padV : 4; B.padL = B.padR = ph; B.padT = B.padB = pv; } delete B.padH; delete B.padV; return B; };
  function pad4(t) { var B = t.bgc; if (!B.on) return { l: 0, r: 0, t: 0, b: 0 }; if (B.padL == null) return { l: B.padH || 0, r: B.padH || 0, t: B.padV || 0, b: B.padV || 0 }; return { l: B.padL, r: B.padR, t: B.padT, b: B.padB }; }
  // ── per-letter animation (animation/letter_animation_spec.dart, mirrored by LetterAnimation.kt / .swift) ──
  // [id, label]: the index is the app's LetterAnimation index. An animation {letter: index, stag: 0..1, dur, type: '', fade: false}.
  VE.LETTERS = [['typewriter', 'Typewriter'], ['zoomIn', 'Zoom'], ['fadeCascade', 'Fade'], ['slideUp', 'Slide Up'], ['pop', 'Pop'], ['wave', 'Wave'], ['colorCycle', 'Color'], ['slideDown', 'Slide Down'], ['slideLeft', 'Slide Left'], ['slideRight', 'Slide Right'],
    ['fall', 'Fall'], ['rise', 'Rise'], ['shake', 'Shake'], ['flicker', 'Flicker'], ['spinIn', 'Spin'], ['wipeRight', 'Wipe Right'], ['wipeLeft', 'Wipe Left'], ['wipeUp', 'Wipe Up'], ['wipeDown', 'Wipe Down'], ['textFill', 'Fill'], ['slideToType', 'Snap']];
  VE.animOn = function (a) { return !!a && (!!a.type || a.letter != null); };
  function c01(v) { return v <= 0 ? 0 : v >= 1 ? 1 : v; }
  VE.letterDelta = function (anim, i, n, progress, stagger) {   // LetterAnimationMath.applyIn: progress 0 = away, 1 = at home
    var d = { dx: 0, dy: 0, s: 1, rot: 0, a: 1, cl: 0, ct: 0, cr: 0, cb: 0 }; if (n <= 0) return d;
    var p = c01(progress), sg = c01(stagger), gp = p;
    if (n > 1 && sg > 0) { var wl = 1 / (1 + (n - 1) * sg); gp = c01((p - i * sg * wl) / wl); }
    var inv = 1 - gp, e = 1 - inv * inv * inv, q;
    switch (anim) {
      case 0: q = c01(gp / 0.08); d.a = q * q * (3 - 2 * q); break;
      case 1: d.s = e; d.a = e; break;
      case 2: d.a = e; break;
      case 3: d.dy = (1 - e) * 0.10; d.a = e; break;
      case 4: q = gp - 1; d.s = 1 + 3.7 * q * q * q + 2.7 * q * q; d.a = c01(gp * 2.5); break;
      case 5: d.dy = (1 - gp) * 0.06 * Math.sin(i * 0.7 + (1 - gp) * 3); d.a = e; break;
      case 7: d.dy = -(1 - e) * 0.10; d.a = e; break;
      case 8: d.dx = (1 - e) * 0.15; d.a = e; break;
      case 9: d.dx = -(1 - e) * 0.15; d.a = e; break;
      case 10: d.dy = -(1 - e) * 0.12; d.rot = 1 - e; d.a = e; break;
      case 11: d.dy = (1 - e) * 0.12; d.s = 0.3 + 0.7 * e; d.a = e; break;
      case 12: d.dx = (1 - gp) * 0.04 * Math.sin(gp * 18 + i * 1.7); d.a = e; break;
      case 13: d.a = c01(e - (1 - gp) * 0.6 * (0.5 + 0.5 * Math.sin(gp * 24 + i * 2.3))); break;
      case 14: d.rot = (1 - e) * 3.14159; d.s = 0.3 + 0.7 * e; d.a = e; break;
      case 15: d.a = c01(gp * 4); d.cr = 1 - gp; break;
      case 16: d.a = c01(gp * 4); d.cl = 1 - gp; break;
      case 17: d.a = c01(gp * 4); d.ct = 1 - gp; break;
      case 18: d.a = c01(gp * 4); d.cb = 1 - gp; break;
      case 19: var i0 = i / n, i1 = (i + 1) / n; if (p >= i1) d.a = 1; else if (p <= i0) d.a = 0; else d.cr = 1 - (p - i0) / (i1 - i0); break;   // one front sweeping across all the letters
      case 20: d.dx = (1 - (gp < 0.85 ? gp / 0.85 : 1)) * 0.18; d.a = c01(gp * 6); break;
    }
    return d;
  };
  VE.letterState = function (it, local, len) {   // which letter animation runs at this moment (SceneRenderer.computeAnimationProgress + the per-letter path), or null
    var A = it.animIn, B = it.animOut, s = null, r;
    if (A && A.letter != null && A.dur > 0 && local < A.dur) { r = c01(local / A.dur); s = { ia: A.letter, ip: r * r * (3 - 2 * r), is: A.stag == null ? 0.25 : A.stag }; }
    if (B && B.letter != null && B.dur > 0 && len - local < B.dur) { r = c01((len - local) / B.dur); s = s || {}; s.oa = B.letter; s.op = r * r * (3 - 2 * r); s.os = B.stag == null ? 0.25 : B.stag; }
    return s;
  };
  var segm = null; try { segm = new Intl.Segmenter(undefined, { granularity: 'grapheme' }); } catch (e) {}
  function clusters(s) { if (segm) { var o = []; for (var x of segm.segment(s)) o.push([x.index, x.segment.length]); return o; } var r = [], i = 0; Array.from(s).forEach(function (ch) { r.push([i, ch.length]); i += ch.length; }); return r; }
  function glyphRects(c, t, L) {   // TextRasterizer._extractGlyphRects: one box per character, as wide as the character and as tall as its line; in the text's own units, from the text's centre
    var out = [];
    L.lines.forEach(function (ln, i) {
      var lw = c.measureText(ln).width, lx = t.align === 'left' ? -L.w / 2 : t.align === 'right' ? L.w / 2 - lw : -lw / 2, top = -L.h / 2 + L.lh * i;
      clusters(ln).forEach(function (g) { var a = c.measureText(ln.slice(0, g[0])).width, b = c.measureText(ln.slice(0, g[0] + g[1])).width; if (b - a > 0) out.push([lx + a, top, b - a, L.lh]); });
    });
    return out;
  }
  function textBody(c, t, L, p, k, hw) {   // the text at rest, in its own units; the origin is the centre of the box (text + padding)
    var hl = null, ox = (p.l - p.r) / 2, oy = (p.t - p.b) / 2;
    if (hw != null && t.kar) { var wn = 0; L.lines.forEach(function (ln, i) { var re = /\S+/g, m; while ((m = re.exec(ln))) { if (wn === hw) hl = { i: i, s: m.index, e: m.index + m[0].length }; wn++; } }); }
    c.save(); c.translate(ox, oy); c.textBaseline = 'middle'; c.lineJoin = 'round';
    if (t.bgc.on && t.bgc.perLine) {   // one rounded box per line, hugging that line (text_overlay_renderer.dart): lines touch, the padding above / below only on the first / last
      c.fillStyle = rgba(t.bgc.color, t.bgc.opacity); var nl = L.lines.length;
      L.lines.forEach(function (ln, i) { var lw = c.measureText(ln).width; if (lw <= 0) return; var lx = t.align === 'left' ? -L.w / 2 : t.align === 'right' ? L.w / 2 - lw : -lw / 2, top = -L.h / 2 + L.lh * i - (i ? 0 : p.t), hh = L.lh + (i ? 0 : p.t) + (i === nl - 1 ? p.b : 0); c.beginPath(); if (c.roundRect) c.roundRect(lx - p.l, top, lw + p.l + p.r, hh, t.bgc.radius); else c.rect(lx - p.l, top, lw + p.l + p.r, hh); c.fill(); });
    } else if (t.bgc.on) { c.fillStyle = rgba(t.bgc.color, t.bgc.opacity); c.beginPath(); if (c.roundRect) c.roundRect(-L.w / 2 - p.l, -L.h / 2 - p.t, L.w + p.l + p.r, L.h + p.t + p.b, t.bgc.radius); else c.rect(-L.w / 2 - p.l, -L.h / 2 - p.t, L.w + p.l + p.r, L.h + p.t + p.b); c.fill(); }
    c.textAlign = t.align; var ax = t.align === 'left' ? -L.w / 2 : t.align === 'right' ? L.w / 2 : 0;
    if (hl) {   // where the spoken word sits on its line
      var hln = L.lines[hl.i], hlw = c.measureText(hln).width; hl.x = (t.align === 'left' ? ax : t.align === 'right' ? ax - hlw : ax - hlw / 2) + c.measureText(hln.slice(0, hl.s)).width; hl.w = c.measureText(hln.slice(hl.s, hl.e)).width; hl.y = -L.h / 2 + L.lh * (hl.i + 0.5);
      if (t.kar.bg && t.kar.bgOp > 0) {   // the box behind it: from the top of a capital to the bottom of a descender, the same padding on all sides
        var ink = c.measureText('Hg'), kp = t.kar.pad, top = hl.y - (ink.actualBoundingBoxAscent || t.size * 0.37) - kp, bot = hl.y + (ink.actualBoundingBoxDescent || t.size * 0.37) + kp;
        c.fillStyle = rgba(t.kar.bg, t.kar.bgOp); c.beginPath(); if (c.roundRect) c.roundRect(hl.x - kp, top, hl.w + kp * 2, bot - top, t.kar.radius); else c.rect(hl.x - kp, top, hl.w + kp * 2, bot - top); c.fill();
      }
    }
    var fill = t.color;
    if (t.grad) { var a = t.grad.angle * Math.PI / 180, r = Math.max(L.w, L.h) / 2, gr = c.createLinearGradient(-Math.cos(a) * r, -Math.sin(a) * r, Math.cos(a) * r, Math.sin(a) * r); gr.addColorStop(0, t.grad.c1); gr.addColorStop(1, t.grad.c2); fill = gr; }
    L.lines.forEach(function (ln, i) {
      var y = -L.h / 2 + L.lh * (i + 0.5);
      if (t.shadow.on) { var sa = t.shadow.angle * Math.PI / 180; c.shadowColor = rgba(t.shadow.color, t.shadow.opacity); c.shadowBlur = t.shadow.blur * k; c.shadowOffsetX = Math.cos(sa) * t.shadow.dist * k; c.shadowOffsetY = Math.sin(sa) * t.shadow.dist * k; }
      if (t.stroke.on) { c.strokeStyle = t.stroke.color; c.lineWidth = t.stroke.width * 2; c.strokeText(ln, ax, y); c.shadowColor = 'transparent'; }
      c.fillStyle = fill; c.fillText(ln, ax, y); c.shadowColor = 'transparent'; c.shadowBlur = 0; c.shadowOffsetX = c.shadowOffsetY = 0;
      if (hl && hl.i === i) { c.textAlign = 'left'; c.fillStyle = t.kar.color; c.fillText(ln.slice(hl.s, hl.e), hl.x, y); c.textAlign = t.align; }
    });
    c.restore();
  }
  var atlas = null;
  function drawLetters(c, W, H, t, k, an, L, p, hw, la) {   // SceneRenderer.drawTextSourceLetters + CompositorRenderer.drawTextSourceLetter:
    // the finished text picture is cut into one piece per character and every piece is moved / scaled / turned / faded / clipped on its own.
    // As in the app only the characters' own boxes are drawn while the animation runs (the padding around the text is not).
    var bw = L.w + p.l + p.r, bh = L.h + p.t + p.b, ka = Math.min(k, 4096 / (bw + 2), 4096 / (bh + 2)), aw = Math.max(2, Math.ceil(bw * ka) + 2), ah = Math.max(2, Math.ceil(bh * ka) + 2);
    if (!atlas) atlas = document.createElement('canvas'); if (atlas.width !== aw || atlas.height !== ah) { atlas.width = aw; atlas.height = ah; }
    var g = atlas.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, aw, ah); g.globalAlpha = 1; g.setTransform(ka, 0, 0, ka, aw / 2, ah / 2); layoutText(g, t); textBody(g, t, L, p, ka, hw); try { g.letterSpacing = '0px'; } catch (e) {}
    var R = glyphRects(c, t, L), n = R.length, ox = (p.l - p.r) / 2, oy = (p.t - p.b) / 2, rot = t.rot * Math.PI / 180, co = Math.cos(rot), si = Math.sin(rot), cx = t.x * W, cy = t.y * H;
    for (var i = 0; i < n; i++) {
      var d = { dx: 0, dy: 0, s: 1, rot: 0, a: 1, cl: 0, ct: 0, cr: 0, cb: 0 };
      [[la.ia, la.ip, la.is], [la.oa, la.op, la.os]].forEach(function (q) { if (q[0] == null) return; var e = VE.letterDelta(q[0], i, n, q[1], q[2]); d.dx += e.dx; d.dy += e.dy; d.s *= e.s; d.rot += e.rot; d.a *= e.a; d.cl = Math.max(d.cl, e.cl); d.ct = Math.max(d.ct, e.ct); d.cr = Math.max(d.cr, e.cr); d.cb = Math.max(d.cb, e.cb); });
      d.cl = c01(d.cl); d.ct = c01(d.ct); d.cr = c01(d.cr); d.cb = c01(d.cb); if (d.cl + d.cr >= 0.999 || d.ct + d.cb >= 0.999) continue;
      var al = an.a * t.opacity * c01(d.a); if (al <= 0) continue;
      var r = R[i], x0 = r[0] + ox + r[2] * d.cl, y0 = r[1] + oy + r[3] * d.ct, w = r[2] * (1 - d.cl - d.cr), hh = r[3] * (1 - d.ct - d.cb), mx = x0 + w / 2, my = y0 + hh / 2;
      c.save(); c.globalAlpha = al; c.translate(cx + (mx * co - my * si) * k + d.dx * W, cy + (mx * si + my * co) * k + d.dy * H); c.rotate(rot + d.rot); c.scale(d.s, d.s);
      c.drawImage(atlas, aw / 2 + x0 * ka, ah / 2 + y0 * ka, w * ka, hh * ka, -w * k / 2, -hh * k / 2, w * k, hh * k); c.restore();
    }
  }
  VE.drawText = function (c, W, H, t, alpha, hw, la) {   // hw: the index of the word to highlight (karaoke), or null; la: the running letter animation (VE.letterState), or null
    var k = W / 700 * t.scale, L = layoutText(c, t), p = pad4(t), bw = L.w + p.l + p.r, bh = L.h + p.t + p.b;
    var an = alpha && alpha.masks ? alpha : REST;
    if (la) drawLetters(c, W, H, t, k, an, L, p, hw, la);
    else { c.save(); c.translate(t.x * W, t.y * H); animApply(c, an, W, H); c.rotate(t.rot * Math.PI / 180); c.scale(k, k); c.globalAlpha = an.a * t.opacity; animMask(c, an, bw, bh); textBody(c, t, L, p, k, hw); c.restore(); }
    try { c.letterSpacing = '0px'; } catch (e) {}
    return { cx: t.x * W, cy: t.y * H, w: (bw + 8) * k, h: (bh + 4) * k, rot: t.rot };
  };

  // ── shapes (shape_overlay.dart, shape_overlay_renderer.dart) ──
  VE.SHAPES = [['rectangle', 'Rectangle', 'rectangle'], ['ellipse', 'Ellipse', 'circle'], ['triangle', 'Triangle', 'change_history'], ['diamond', 'Diamond', 'diamond'], ['pentagon', 'Pentagon', 'pentagon'], ['hexagon', 'Hexagon', 'hexagon'], ['star', 'Star', 'star'],
    ['polygon', 'Polygon', 'shapes'], ['heart', 'Heart', 'favorite'], ['speechBubble', 'Bubble', 'chat_bubble'], ['chevron', 'Chevron', 'chevron_right'], ['cross', 'Cross', 'add'], ['line', 'Line', 'horizontal_rule'], ['arrow', 'Arrow', 'arrow_forward']];
  VE.shapeName = function (t) { for (var i = 0; i < VE.SHAPES.length; i++) if (VE.SHAPES[i][0] === t) return VE.SHAPES[i][1]; return 'Shape'; };
  VE.newShape = function (type, start) {   // a square at half of the preview, centred, 3 s
    var r = VE.ratio(), w = 1 > r ? 0.5 : 0.5 / r, hh = 1 > r ? 0.5 * r : 0.5;
    return { id: VE.id(), start: start, dur: 3000, shape: type, x: 0.5, y: 0.5, w: w, h: hh, scale: 1, rot: 0, opacity: 1, tf: { flipH: false, flipV: false, rot: 0 }, radius: 0, sides: 6, points: 5, inner: 0.45, thick: 0.2,
      fill: '#4F8DF7', fillOp: 1, grad: { on: false, c2: '#9C5BF7', kind: 'linear', angle: 90 }, border: { color: null, width: 0 }, shadow: { color: null, opacity: 1, blur: 0, dist: 0, angle: 45 }, animIn: null, animOut: null };
  };
  VE.shapeDeco = function (s) { var f = 0; if (s.border.color && s.border.width > 0) f += s.border.width / 2; if (s.shadow.color && s.shadow.opacity > 0) f += s.shadow.blur * 2 + s.shadow.dist; return f; };
  function shapePath(c, s, x, y, w, h) {   // the outline inside the content rect; false = nothing to fill here
    var ty = s.shape, m = Math.min(w, h), cx = x + w / 2, cy = y + h / 2, i, a, n;
    function poly(n, inner) { var k = inner ? n * 2 : n; for (i = 0; i < k; i++) { a = -Math.PI / 2 + i * (inner ? Math.PI / n : 2 * Math.PI / n); var q = inner && i % 2 ? inner : 1, px = cx + w / 2 * q * Math.cos(a), py = cy + h / 2 * q * Math.sin(a); if (i) c.lineTo(px, py); else c.moveTo(px, py); } c.closePath(); }
    function P(ux, uy) { return [x + ux * w, y + uy * h]; }
    function cub(p1, p2, p3) { c.bezierCurveTo(p1[0], p1[1], p2[0], p2[1], p3[0], p3[1]); }
    c.beginPath();
    if (ty === 'rectangle') { var r = VE.clamp(s.radius * m, 0, m / 2); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); }
    else if (ty === 'ellipse') c.ellipse(cx, cy, w / 2, h / 2, 0, 0, Math.PI * 2);
    else if (ty === 'triangle') { c.moveTo(cx, y); c.lineTo(x + w, y + h); c.lineTo(x, y + h); c.closePath(); }
    else if (ty === 'diamond') { c.moveTo(cx, y); c.lineTo(x + w, cy); c.lineTo(cx, y + h); c.lineTo(x, cy); c.closePath(); }
    else if (ty === 'pentagon') poly(5); else if (ty === 'hexagon') poly(6); else if (ty === 'polygon') poly(VE.clamp(s.sides, 3, 12));
    else if (ty === 'star') poly(VE.clamp(s.points, 3, 12), VE.clamp(s.inner, 0.1, 0.9));
    else if (ty === 'heart') { var p0 = P(0.5, 0.86); c.moveTo(p0[0], p0[1]); cub(P(0.06, 0.54), P(0.04, 0.22), P(0.30, 0.16)); cub(P(0.42, 0.13), P(0.48, 0.20), P(0.5, 0.30)); cub(P(0.52, 0.20), P(0.58, 0.13), P(0.70, 0.16)); cub(P(0.96, 0.22), P(0.94, 0.54), P(0.5, 0.86)); c.closePath(); }
    else if (ty === 'speechBubble') {   // rounded box (78% of the height) joined with the tail
      var bh = h * 0.78, rr = VE.clamp(s.radius * m, 4, m / 2), x1 = x + w * 0.22, x2 = x + w * 0.42; rr = Math.min(rr, bh / 2, w / 2);
      c.moveTo(x + rr, y); c.lineTo(x + w - rr, y); c.arcTo(x + w, y, x + w, y + rr, rr); c.lineTo(x + w, y + bh - rr); c.arcTo(x + w, y + bh, x + w - rr, y + bh, rr); c.lineTo(x2, y + bh); c.lineTo(x + w * 0.14, y + h); c.lineTo(Math.max(x1, x + rr), y + bh); c.lineTo(x + rr, y + bh); c.arcTo(x, y + bh, x, y + bh - rr, rr); c.lineTo(x, y + rr); c.arcTo(x, y, x + rr, y, rr); c.closePath();
    }
    else if (ty === 'cross') { var ar = s.thick * m / 2; c.moveTo(cx - ar, y); c.lineTo(cx + ar, y); c.lineTo(cx + ar, cy - ar); c.lineTo(x + w, cy - ar); c.lineTo(x + w, cy + ar); c.lineTo(cx + ar, cy + ar); c.lineTo(cx + ar, y + h); c.lineTo(cx - ar, y + h); c.lineTo(cx - ar, cy + ar); c.lineTo(x, cy + ar); c.lineTo(x, cy - ar); c.lineTo(cx - ar, cy - ar); c.closePath(); }
    else if (ty === 'line') { var hf = s.thick * m / 2; c.rect(x, cy - hf, w, hf * 2); }
    else if (ty === 'chevron') { c.moveTo(x, y); c.lineTo(x + w, cy); c.lineTo(x, y + h); }
    else if (ty === 'arrow') { var head = Math.min(w * 0.35, h), se = x + w - head, hh = s.thick * m / 2; c.moveTo(x, cy - hh); c.lineTo(se, cy - hh); c.lineTo(se, y); c.lineTo(x + w, cy); c.lineTo(se, y + h); c.lineTo(se, cy + hh); c.lineTo(x, cy + hh); c.closePath(); }
  }
  VE.drawShape = function (c, W, H, s, alpha) {
    var bw = s.w * s.scale * W, bh = s.h * s.scale * H, an = alpha && alpha.masks ? alpha : REST, out = { cx: s.x * W, cy: s.y * H, w: bw, h: bh, rot: s.rot || 0 }; if (bw <= 0 || bh <= 0) return out;
    var minFull = Math.min(bw, bh), f = VE.shapeDeco(s), cm = (minFull - 2) / (1 + 2 * f), mg = f * cm + 1, cw = bw - mg * 2, ch = bh - mg * 2; if (cw <= 0 || ch <= 0) return out;
    var x = -bw / 2 + mg, y = -bh / 2 + mg, ms = Math.min(cw, ch), stroked = s.shape === 'chevron', sw = s.thick * ms, hasSh = s.shadow.color && s.shadow.opacity > 0;
    function geo(style) { shapePath(c, s, x, y, cw, ch); if (stroked) { c.strokeStyle = style; c.lineWidth = sw; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke(); } else { c.fillStyle = style; c.fill(); } }
    c.save(); c.translate(out.cx, out.cy); animApply(c, an, W, H); c.scale(s.tf.flipH ? -1 : 1, s.tf.flipV ? -1 : 1); c.rotate(((s.tf.rot || 0) + (s.rot || 0)) * Math.PI / 180); c.globalAlpha = an.a * s.opacity;
    if (hasSh) {
      var ra = s.shadow.angle * Math.PI / 180, dist = s.shadow.dist * cm, blur = s.shadow.blur * cm;
      c.save(); if (blur > 0 && hasFilter) c.filter = 'blur(' + (blur * 0.57735 + 0.5).toFixed(2) + 'px)'; c.translate(Math.cos(ra) * dist, Math.sin(ra) * dist); geo(rgba(s.shadow.color, s.shadow.opacity)); c.restore();
    }
    var fill = rgba(s.fill, s.fillOp);
    if (s.grad.on) {
      var gcx = x + cw / 2, gcy = y + ch / 2, gr;
      if (s.grad.kind === 'radial') gr = c.createRadialGradient(gcx, gcy, 0, gcx, gcy, Math.max(cw, ch) / 2 || 1);
      else { var ga = s.grad.angle * Math.PI / 180, dx = Math.cos(ga), dy = Math.sin(ga); gr = c.createLinearGradient(gcx - dx * cw / 2, gcy - dy * ch / 2, gcx + dx * cw / 2, gcy + dy * ch / 2); }
      gr.addColorStop(0, rgba(s.fill, s.fillOp)); gr.addColorStop(1, rgba(s.grad.c2, s.fillOp)); fill = gr;
    }
    geo(fill);
    if (!stroked && s.border.color && s.border.width > 0) { shapePath(c, s, x, y, cw, ch); c.strokeStyle = s.border.color; c.lineWidth = s.border.width * cm; c.lineJoin = 'round'; c.stroke(); }
    c.restore(); return out;
  };

  // ── one visual (clip / overlay) ──
  function blurDraw(c, W, H, src, sw, sh, sx, sy, scw, sch, sigma) {   // the source scaled to fill the canvas, blurred
    var k = Math.max(W / scw, H / sch), dw = scw * k, dh = sch * k;
    if (hasFilter) { c.save(); c.filter = 'blur(' + sigma + 'px)'; c.drawImage(src, sx, sy, scw, sch, (W - dw) / 2 - sigma * 2, (H - dh) / 2 - sigma * 2, dw + sigma * 4, dh + sigma * 4); c.restore(); return; }
    var f = Math.max(2, sigma * 1.5), w = Math.max(4, Math.round(W / f)), h = Math.max(4, Math.round(H / f)); small.width = w; small.height = h;
    var s = small.getContext('2d'); s.drawImage(src, sx, sy, scw, sch, (w - dw / f) / 2, (h - dh / f) / 2, dw / f, dh / f); c.save(); c.imageSmoothingQuality = 'high'; c.drawImage(small, 0, 0, w, h, 0, 0, W, H); c.restore();
  }
  VE.visualBox = function (W, H, it, sw, sh, main) {
    var cr = it.crop, tf = it.tf, cw = sw * (cr.r - cr.l), ch = sh * (cr.b - cr.t), sw2 = tf.rot % 180 ? ch : cw, sh2 = tf.rot % 180 ? cw : ch;
    var k = (main && tf.fill ? Math.max(W / sw2, H / sh2) : Math.min(W / sw2, H / sh2)) * tf.scale;
    return { cw: cw, ch: ch, k: k, w: sw2 * k, h: sh2 * k, cx: tf.x * W, cy: tf.y * H };
  };
  function drawVisual(c, W, H, it, src, sw, sh, main, alpha, maxSide) {
    var cr = it.crop, tf = it.tf, B = VE.visualBox(W, H, it, sw, sh, main);
    var fr = VE.fxFrame(src, sw, sh, it.fx, maxSide, curFrame), fk = fr === src ? 1 : fr.width / sw, fh = fr === src ? 1 : fr.height / sh;
    if (main && it.bgBlur > 0) { var bs = it.bgFx ? fr : src, bk = it.bgFx ? fk : 1, bh = it.bgFx ? fh : 1; blurDraw(c, W, H, bs, sw, sh, cr.l * sw * bk, cr.t * sh * bh, B.cw * bk, B.ch * bh, VE.BLUR[it.bgBlur] * Math.min(W, H)); }
    var an = alpha && alpha.masks ? alpha : REST, dw = B.cw * B.k, dh = B.ch * B.k;
    c.save(); c.translate(B.cx, B.cy); animApply(c, an, W, H); c.scale(tf.flipH ? -1 : 1, tf.flipV ? -1 : 1); c.rotate((tf.rot + (it.rot || 0)) * Math.PI / 180); c.globalAlpha = an.a * it.opacity; animMask(c, an, dw, dh);
    var mk = VE.maskOn(it) ? VE.maskCanvas(it.mask, dw, dh) : null, t = c, ox = -dw / 2, oy = -dh / 2, lw = dw, lh = dh;
    if (mk) {   // the picture goes to a layer of its own, the mask cuts it, the layer is drawn in place
      var lk = Math.min(1, 2048 / Math.max(dw, dh)); lw = Math.max(2, Math.round(dw * lk)); lh = Math.max(2, Math.round(dh * lk));
      if (layer.width !== lw || layer.height !== lh) { layer.width = lw; layer.height = lh; } t = layer.getContext('2d'); t.globalCompositeOperation = 'source-over'; t.clearRect(0, 0, lw, lh); ox = 0; oy = 0;
    }
    if (cr.rot) {   // fine straighten (applyCrop): the picture turns about the crop's centre and grows just enough to fill it
      var th = cr.rot * Math.PI / 180, dar = B.cw / B.ch, fs = Math.cos(th) + Math.max(dar, 1 / dar) * Math.abs(Math.sin(th)), kx = lw / B.cw, ky = lh / B.ch;
      t.save(); t.beginPath(); t.rect(ox, oy, lw, lh); t.clip(); t.translate(ox + lw / 2, oy + lh / 2); t.rotate(-th); t.scale(fs, fs);
      t.drawImage(fr, 0, 0, sw * fk, sh * fh, -(cr.l + cr.r) / 2 * sw * kx, -(cr.t + cr.b) / 2 * sh * ky, sw * kx, sh * ky); t.restore();
    } else t.drawImage(fr, cr.l * sw * fk, cr.t * sh * fh, B.cw * fk, B.ch * fh, ox, oy, lw, lh);
    if (it.fx.vignette > 0) t.drawImage(VE.vignette(it.fx.vignette, B.cw / B.ch, it.fx), ox, oy, lw, lh);
    if (mk) { t.globalCompositeOperation = 'destination-in'; t.drawImage(mk, 0, 0, lw, lh); t.globalCompositeOperation = 'source-over'; c.drawImage(layer, -dw / 2, -dh / 2, dw, dh); }
    c.restore();
    return { cx: B.cx, cy: B.cy, w: B.w, h: B.h, rot: it.rot || 0 };
  }
  VE.ANIMS = [['', 'None', 'block'], ['fade', 'Fade', 'gradient'], ['slideleft', 'Slide Left', 'arrow_back'], ['slideright', 'Slide Right', 'arrow_forward'], ['slideup', 'Slide Up', 'arrow_upward'], ['slidedown', 'Slide Down', 'arrow_downward'],
    ['zoomin', 'Zoom In', 'zoom_in'], ['zoomout', 'Zoom Out', 'zoom_out'], ['bounce', 'Bounce', 'animation'], ['spincw', 'Spin Right', 'rotate_right'], ['spinccw', 'Spin Left', 'rotate_left'], ['spinzoom', 'Spin Zoom', 'restart_alt'],
    ['spinup', 'Spin Up', 'arrow_upward'], ['spindown', 'Spin Down', 'arrow_downward'], ['wiperight', 'Wipe Right', 'arrow_forward'], ['wipeleft', 'Wipe Left', 'arrow_back'], ['wipeup', 'Wipe Up', 'arrow_upward'], ['wipedown', 'Wipe Down', 'arrow_downward'],
    ['blur', 'Blur', 'blur_on'], ['circle', 'Circle', 'circle'], ['flip', 'Flip', 'flip'], ['openhor', 'Open Hor', 'unfold_more'], ['openvert', 'Open Vert', 'unfold_more'], ['closehor', 'Close Hor', 'unfold_less'], ['closevert', 'Close Vert', 'unfold_less']];
  function animOne(A, p, o) {   // p: 1 = at rest (already smoothstepped), t: displacement
    var t = 1 - p, ty = A.type, PI2 = Math.PI * 2;
    if (ty === 'fade' || A.fade !== false) o.a *= /^(zoomin|zoomout|spinzoom|bounce)$/.test(ty) ? Math.min(p * 3, 1) : ty === 'flip' ? Math.min(p * 4, 1) : p;
    if (ty === 'slideleft') o.dx -= t; else if (ty === 'slideright') o.dx += t; else if (ty === 'slideup') o.dy -= t; else if (ty === 'slidedown') o.dy += t;
    else if (ty === 'zoomin') o.s *= Math.max(p, 0.01); else if (ty === 'zoomout') o.s *= 1 + t;
    else if (ty === 'spincw') { o.rot += t * PI2; o.s *= Math.max(p, 0.01); } else if (ty === 'spinccw') { o.rot -= t * PI2; o.s *= Math.max(p, 0.01); }
    else if (ty === 'spinzoom') { o.rot += t * PI2; o.s *= 1 + t; }
    else if (ty === 'flip') o.sx *= Math.abs(Math.cos(t * Math.PI));
    else if (ty === 'bounce') o.s *= Math.max(p < 0.6 ? p / 0.6 * 1.2 : 1.2 - (p - 0.6) / 0.4 * 0.2, 0.01);
    else if (ty === 'spinup') { o.rot += t * PI2; o.s *= Math.max(p, 0.01); o.dy += t * 0.5; } else if (ty === 'spindown') { o.rot += t * PI2; o.s *= Math.max(p, 0.01); o.dy -= t * 0.5; }
    else if (ty === 'blur') o.blur = Math.max(o.blur, Math.sqrt(t) * 15);
    else if (/^(wipe|circle|open|close)/.test(ty)) o.masks.push([ty, p]);
  }
  function animAlpha(it, local, len) {
    var o = { a: 1, dx: 0, dy: 0, s: 1, rot: 0, sx: 1, blur: 0, masks: [] }, r;
    if (it.animIn && it.animIn.type && local < it.animIn.dur) { r = VE.clamp(local / it.animIn.dur, 0, 1); animOne(it.animIn, r * r * (3 - 2 * r), o); }
    if (it.animOut && it.animOut.type && len - local < it.animOut.dur) { r = VE.clamp((len - local) / it.animOut.dur, 0, 1); animOne(it.animOut, r * r * (3 - 2 * r), o); }
    return o;
  }
  var REST = { a: 1, dx: 0, dy: 0, s: 1, rot: 0, sx: 1, blur: 0, masks: [] };
  function animApply(c, an, W, H) { c.translate(an.dx * W, an.dy * H); c.rotate(an.rot); c.scale(an.s * an.sx, an.s); if (an.blur > 0 && hasFilter) c.filter = 'blur(' + (an.blur * W / 1000).toFixed(2) + 'px)'; }
  function animMask(c, an, w, h) {   // in the item's own picture coordinates, centred
    an.masks.forEach(function (m) {
      var ty = m[0], p = m[1]; c.beginPath();
      if (ty === 'wiperight') c.rect(-w / 2, -h / 2, w * p, h); else if (ty === 'wipeleft') c.rect(w / 2 - w * p, -h / 2, w * p, h); else if (ty === 'wipeup') c.rect(-w / 2, h / 2 - h * p, w, h * p); else if (ty === 'wipedown') c.rect(-w / 2, -h / 2, w, h * p);
      else if (ty === 'circle') c.arc(0, 0, p * Math.hypot(w / 2, h / 2), 0, 7);
      else if (ty === 'openhor') c.rect(-w * p / 2, -h / 2, w * p, h); else if (ty === 'openvert') c.rect(-w / 2, -h * p / 2, w, h * p);
      else if (ty === 'closehor') { c.rect(-w / 2, -h / 2, w * p / 2, h); c.rect(w / 2 - w * p / 2, -h / 2, w * p / 2, h); } else { c.rect(-w / 2, -h / 2, w, h * p / 2); c.rect(-w / 2, h / 2 - h * p / 2, w, h * p / 2); }
      c.clip();
    });
  }
  function paintBg(c, W, H) {
    var bg = VE.P.bg; c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
    if (bg.type === 'color') { c.fillStyle = bg.color; c.fillRect(0, 0, W, H); }
    else if (bg.type === 'gradient') {
      var gr, G = bg.grad;
      if (G.kind === 'radial') gr = c.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.hypot(W, H) / 2);
      else { var a = G.angle * Math.PI / 180, r = (Math.abs(Math.cos(a)) * W + Math.abs(Math.sin(a)) * H) / 2; gr = c.createLinearGradient(W / 2 - Math.cos(a) * r, H / 2 - Math.sin(a) * r, W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r); }
      gr.addColorStop(0, G.c1); gr.addColorStop(1, G.c2); c.fillStyle = gr; c.fillRect(0, 0, W, H);
    }
    else if (bg.type === 'image' && bg.img) {   // a photo behind the clips: Fit / Fill, quarter turns, flips, blur level
      var I = bg.img, m = VE.media[I.mid]; if (!m || !m.img) return;
      var turned = I.rot % 180 !== 0, iw = turned ? m.h : m.w, ih = turned ? m.w : m.h, k = I.fit === 'contain' ? Math.min(W / iw, H / ih) : Math.max(W / iw, H / ih), sig = VE.BLUR[I.blur || 0] * Math.min(W, H);
      var t = c; if (sig > 0) { if (bgc.width !== W || bgc.height !== H) { bgc.width = W; bgc.height = H; } t = bgc.getContext('2d'); t.setTransform(1, 0, 0, 1, 0, 0); t.fillStyle = '#000'; t.fillRect(0, 0, W, H); }
      t.save(); t.translate(W / 2, H / 2); t.rotate(I.rot * Math.PI / 180); t.scale(I.flipH ? -1 : 1, I.flipV ? -1 : 1); t.drawImage(m.img, -m.w * k / 2, -m.h * k / 2, m.w * k, m.h * k); t.restore();
      if (sig > 0) blurDraw(c, W, H, bgc, W, H, 0, 0, W, H, sig);
    }
  }
  VE.paintBg = paintBg;

  // ── what is on screen at time t ──
  function mainAt(t) {
    var P = VE.P, stt = VE.starts(), ov = VE.overlaps(), out = [];
    for (var i = 0; i < P.clips.length; i++) {
      var c = P.clips[i], len = VE.dur(c);
      if (t >= stt[i] && t < stt[i] + len) { out.push({ c: c, i: i, local: t - stt[i], len: len }); if (out.length === 2) break; }
    }
    if (out.length === 2) out.p = VE.clamp(out[1].local / Math.max(1, ov[out[0].i]), 0, 1);
    return out;
  }
  VE.mainAt = mainAt;
  function frameOf(key, it, local) {
    var m = VE.media[it.mid]; if (!m) return null;
    if (m.kind === 'photo') return { src: m.img, w: m.w, h: m.h };
    var p = players[key]; if (!p || p.mid !== m.id || !p.el.videoWidth || p.el.readyState < 2) return null;
    return { src: p.el, w: p.el.videoWidth, h: p.el.videoHeight };
  }
  function layerMain(c, W, H, e, maxSide, raw) {
    paintBg(c, W, H); var f = frameOf('m' + (e.i % 2), e.c, e.local); if (!f) return null;
    var kc = VE.kfApply(e.c, e.local), it = raw ? Object.assign({}, kc, { fx: VE.FX0 }) : kc;
    return drawVisual(c, W, H, it, f.src, f.w, f.h, true, animAlpha(e.c, e.local, e.len), maxSide);
  }
  function transition(c, W, H, A, B, type, p) {
    var q = 1 - p, D = Math.hypot(W, H) / 2;
    function clipDraw(img, path) { c.save(); c.beginPath(); path(); c.clip(); c.drawImage(img, 0, 0, W, H); c.restore(); }
    if (type === 'fadeblack' || type === 'fadewhite') {   // the same weights as ffmpeg's xfade
      var P = q, sm = function (a, b, x) { var t = VE.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, wA = sm(0.8, 1, P) * P, wB = (1 - sm(0.2, 1, P)) * (1 - P);
      c.fillStyle = '#000'; c.fillRect(0, 0, W, H); c.save(); c.globalCompositeOperation = 'lighter';
      if (type === 'fadewhite') { c.globalAlpha = Math.max(0, 1 - wA - wB); c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); }
      c.globalAlpha = wA; c.drawImage(A, 0, 0, W, H); c.globalAlpha = wB; c.drawImage(B, 0, 0, W, H); c.restore();
    }
    else if (type === 'hblur') { var s = Math.sin(p * Math.PI) * W * 0.04; c.save(); if (hasFilter) c.filter = 'blur(' + s + 'px)'; c.drawImage(A, 0, 0, W, H); c.globalAlpha = p; c.drawImage(B, 0, 0, W, H); c.restore(); }
    else if (/^slide/.test(type)) { var dx = type === 'slideleft' ? -1 : type === 'slideright' ? 1 : 0, dy = type === 'slideup' ? -1 : type === 'slidedown' ? 1 : 0; c.drawImage(A, dx * p * W, dy * p * H, W, H); c.drawImage(B, dx * p * W - dx * W, dy * p * H - dy * H, W, H); }
    else if (/^wipe/.test(type)) { c.drawImage(A, 0, 0, W, H); clipDraw(B, function () { if (type === 'wipeleft') c.rect(W * q, 0, W * p, H); else if (type === 'wiperight') c.rect(0, 0, W * p, H); else if (type === 'wipeup') c.rect(0, H * q, W, H * p); else c.rect(0, 0, W, H * p); }); }
    else if (type === 'circleopen') { c.drawImage(A, 0, 0, W, H); clipDraw(B, function () { c.arc(W / 2, H / 2, D * p, 0, 7); }); }
    else if (type === 'circleclose') { c.drawImage(B, 0, 0, W, H); clipDraw(A, function () { c.arc(W / 2, H / 2, D * q, 0, 7); }); }
    else if (VE.GLTRANS[type]) {   // the app's own shaders (heart, open / close with and without zoom, flip, spin)
      var gt = VE.glTransition(A, B, W, H, type, p);
      if (gt) c.drawImage(gt, 0, 0, W, H); else { c.drawImage(A, 0, 0, W, H); c.globalAlpha = p; c.drawImage(B, 0, 0, W, H); c.globalAlpha = 1; }
    }
    else { c.drawImage(A, 0, 0, W, H); c.globalAlpha = p; c.drawImage(B, 0, 0, W, H); c.globalAlpha = 1; }
  }
  VE.drawTransition = transition;
  function eachItem(key, t, fn) { VE.P[key].forEach(function (tr, ti) { tr.forEach(function (it) { var len = VE.idur(it); if (t >= it.start && t < it.start + len) fn(it, ti, t - it.start, len); }); }); }
  // paints the whole frame; returns the boxes of text / overlays for the gizmo
  VE.render = function (c, W, H, t, opt) {
    opt = opt || {}; var out = [], ms = opt.maxSide || 1280, M = mainAt(t); curFrame = Math.floor(t * 30 / 1000);
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1;
    if (M.length === 2 && M[0].c.trans && M[0].c.trans.type) {
      scratch.forEach(function (s, i) { if (s.width !== W || s.height !== H) { s.width = W; s.height = H; } layerMain(s.getContext('2d'), W, H, M[i], ms, opt.raw); });
      transition(c, W, H, scratch[0], scratch[1], M[0].c.trans.type, M.p);
    } else if (M.length) { var e = M[M.length - 1]; var b = layerMain(c, W, H, e, ms, opt.raw); if (b) out.push({ type: 'clip', id: e.c.id, b: b }); } else paintBg(c, W, H);
    var L = VE.layers(t);   // every overlay, shape and text has a depth of its own across the kinds (core.js, layers): drawn back to front
    for (var li = L.length - 1; li >= 0; li--) {
      var q = L[li], it = q.it, local = t - it.start, len = VE.idur(it); if (st.hidden[q.type][q.track] || it.hidden) continue;
      if (q.type === 'overlay') { var f = frameOf('o' + it.id, it, local); if (!f) continue; out.push({ type: 'overlay', id: it.id, b: drawVisual(c, W, H, VE.kfApply(it, local), f.src, f.w, f.h, false, animAlpha(it, local, len), ms) }); }
      else if (q.type === 'shape') out.push({ type: 'shape', id: it.id, b: VE.drawShape(c, W, H, VE.kfApply(it, local), animAlpha(it, local, it.dur)) });
      else out.push({ type: 'text', id: it.id, b: VE.drawText(c, W, H, VE.kfApply(it, local), animAlpha(it, local, it.dur), VE.karWord(it, local), VE.letterState(it, local, it.dur)) });
    }
    return out;
  };

  // ── players ──
  function player(key, m, video) {
    var p = players[key];
    if (!p) {
      var el = document.createElement(video ? 'video' : 'audio'); el.playsInline = true; el.preload = 'auto'; p = players[key] = { el: el, mid: null, gain: null };
      try { var ac = window.VB.ac(); var s = ac.createMediaElementSource(el); p.gain = ac.createGain(); s.connect(p.gain); p.gain.connect(ac.destination); } catch (e) {}
      el.addEventListener('seeked', function () { p.landed = el.currentTime; if (p.want != null) { var w = p.want; p.want = null; seekEl(p, w); } req(); }); el.addEventListener('loadeddata', req); el.addEventListener('canplay', req);
    }
    if (p.mid !== m.id) { p.el.src = m.url; p.mid = m.id; p.want = null; p.landed = null; }
    return p;
  }
  function seekEl(p, s) { if (p.el.seeking) { p.want = s; return; } if (Math.abs(p.el.currentTime - s) > 0.015) { p.landed = null; try { p.el.currentTime = s; } catch (e) {} } }
  function setGain(p, v) { if (p.gain) { p.gain.gain.value = v; p.el.muted = false; } else { p.el.volume = Math.min(1, v); p.el.muted = v === 0; } }
  function sndOf(cs, it, local, pitch, g) { var s = (it.a + local * it.speed - cs.off) / 1000, inside = s >= 0 && s < cs.m.dur / 1000; return { key: 'x' + it.id, m: cs.m, video: false, s: Math.max(0, s), rate: it.speed, pitch: pitch, gain: inside ? g : 0, of: it.id }; }
  function wanted(t) {
    var list = [], P = VE.P, M = mainAt(t), stt = null;
    M.forEach(function (e) {
      var c = e.c, m = VE.media[c.mid]; if (!m || m.kind !== 'video') return;
      var on = m.hasAudio && !c.detached && !P.mainMuted;
      var g = on ? c.vol / 100 * VE.fadeGain(c, e.local, e.len) : 0, cs = on && VE.csound ? VE.csound(c) : null;   // cs: the clip's cleaned / isolated sound (aitools.js) plays in place of its own
      list.push({ key: 'm' + (e.i % 2), m: m, video: true, s: (c.a + e.local * c.speed) / 1000, rate: c.speed, pitch: c.pitch, gain: cs ? 0 : g });
      if (cs) list.push(sndOf(cs, c, e.local, c.pitch, g));
    });
    if (M.length === 1 && M[0].i + 1 < P.clips.length) {   // get the next clip ready on the other player
      var n = P.clips[M[0].i + 1], nm = VE.media[n.mid]; if (nm && nm.kind === 'video' && M[0].len - M[0].local < 1500 * Math.max(1, M[0].c.speed)) list.push({ key: 'm' + ((M[0].i + 1) % 2), m: nm, video: true, s: n.a / 1000, rate: n.speed, gain: 0, hold: true });
    }
    eachItem('overlays', t, function (it, ti, local, len) {
      var m = VE.media[it.mid]; if (!m || m.kind !== 'video') return;
      var g = m.hasAudio && !it.detached && !st.hidden.overlay[ti] ? it.vol / 100 * VE.fadeGain(it, local, len) : 0, cs = g && VE.csound ? VE.csound(it) : null;
      list.push({ key: 'o' + it.id, m: m, video: true, s: (it.a + local * it.speed) / 1000, rate: it.speed, pitch: true, gain: cs ? 0 : g });
      if (cs) list.push(sndOf(cs, it, local, true, g));
    });
    eachItem('audio', t, function (it, ti, local, len) {
      var m = VE.amedia(it); if (!m) return;   // the item's processed sound when it has effects
      list.push({ key: 'a' + it.id, m: m, video: false, s: (it.a + local * it.speed) / 1000, rate: it.speed, pitch: false, gain: st.amuted[ti] ? 0 : it.vol / 100 * VE.fadeGain(it, local, len) });
    });
    return list;
  }
  function sync(t, playing) {
    var list = wanted(t), used = {};
    list.forEach(function (w) {
      var p = player(w.key, w.m, w.video), el = p.el; used[w.key] = 1;
      if (playing && !w.hold && w.rate <= 16) {
        var r = VE.clamp(w.rate, 0.0625, 16); if (el.playbackRate !== r) el.playbackRate = r;
        if ('preservesPitch' in el) el.preservesPitch = !w.pitch;
        if (el.paused) { if (Math.abs(el.currentTime - w.s) > 0.05) { try { el.currentTime = w.s; } catch (e) {} } var pr = el.play(); if (pr && pr.catch) pr.catch(function () {}); }
        else if (Math.abs(el.currentTime - w.s) > Math.max(0.3, 0.2 * r)) { try { el.currentTime = w.s; } catch (e) {} }
        setGain(p, w.gain);
      } else { if (!el.paused) el.pause(); setGain(p, 0); seekEl(p, w.s); }
    });
    Object.keys(players).forEach(function (k) { if (!used[k] && !players[k].el.paused) players[k].el.pause(); });
  }
  VE.on('change', function () {   // drop the players of deleted items
    Object.keys(players).forEach(function (k) {
      if (k[0] === 'm') return; var f = k[0] === 'x' ? (VE.find('clip', +k.slice(1)) || VE.find('overlay', +k.slice(1))) : VE.find(k[0] === 'o' ? 'overlay' : 'audio', +k.slice(1)); if (f && k[0] === 'x' && !(VE.csound && VE.csound(f.it))) f = null;
      if (!f) { players[k].el.pause(); players[k].el.removeAttribute('src'); delete players[k]; }
    });
    fit(); req();
  });

  // ── size + paint ──
  function fit() {
    var r = VE.ratio(), cs = getComputedStyle(wrap), aw = wrap.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0), ah = wrap.clientHeight - (parseFloat(cs.paddingTop) || 0) - (parseFloat(cs.paddingBottom) || 0); if (aw <= 0 || ah <= 0) return;
    var w = Math.min(aw, ah * r), h = w / r, d = Math.min(2, window.devicePixelRatio || 1), k = Math.min(d, 1280 / Math.max(w, h));
    var pw = Math.max(2, Math.round(w * k)), ph = Math.max(2, Math.round(h * k));
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    cv.style.width = w + 'px'; cv.style.height = h + 'px'; giz.style.width = w + 'px'; giz.style.height = h + 'px';
  }
  function req() { if (need) return; need = true; requestAnimationFrame(function () { need = false; paint(); }); }
  function paint() {
    if (!VE.P.clips.length || !cv.width || st.playing || st.exporting) return;   // while playing, tick() paints
    var t = st.peek != null && !st.playing ? st.peek : st.pos;
    if (!st.playing) sync(t, false);
    boxes = VE.render(g, cv.width, cv.height, t, { raw: st.compare });
    gizmo(); VE.emit('painted');
  }
  VE.pv = { req: req, fit: fit, boxes: function () { return boxes; }, players: players };
  ['seek', 'sel', 'thumb'].forEach(function (n) { VE.on(n, req); });
  window.addEventListener('resize', function () { fit(); req(); });
  if (window.ResizeObserver) new ResizeObserver(function () { fit(); req(); }).observe(wrap);

  // ── transport ──
  VE.play = function () {
    if (st.playing || !VE.P.clips.length) return; var total = VE.total(); if (st.pos >= total - 60) st.pos = 0;
    try { var ac = window.VB.ac(); if (ac.state === 'suspended') ac.resume(); } catch (e) {}
    st.playing = true; st.peek = null; clock = { t0: st.pos, w0: performance.now() }; VE.emit('playing'); tick();
  };
  VE.pause = function () { if (!st.playing) return; st.playing = false; sync(st.pos, false); VE.emit('playing'); req(); };
  VE.toggle = function () { st.playing ? VE.pause() : VE.play(); };
  VE.on('pause', VE.pause);
  function tick() {
    if (!st.playing) return;
    var t = clock.t0 + (performance.now() - clock.w0), total = VE.total();
    if (t >= total - 1) { st.pos = Math.max(0, total - 1); VE.pause(); VE.emit('seek'); return; }
    st.pos = t; sync(t, true);
    boxes = VE.render(g, cv.width, cv.height, t, {}); gizmo();
    VE.seek(t); requestAnimationFrame(tick);
  }
  VE.on('seek', function () { if (st.playing && clock && Math.abs(clock.t0 + (performance.now() - clock.w0) - st.pos) > 40) clock = { t0: st.pos, w0: performance.now() }; });

  // one exact frame for the export: the players are moved to t and the painter runs when they have arrived
  VE.frameAt = function (c, W, H, t, F) {
    // A frame is drawn only when every video it needs has finished a seek ('seeked' seen: p.landed) to within half a
    // frame of the wanted time and still stands there; otherwise the seek is sent again.
    var tol = 0.5 / (F || 30);
    return new Promise(function (ok) {
      var t0 = performance.now(), fin = false, timer = 0, tries = 0, lastKick = t0;
      function vids() { return wanted(t).filter(function (w) { return w.video && !w.hold; }); }
      function good(w) { var p = players[w.key]; return !!p && p.want == null && !p.el.seeking && p.el.readyState >= 2 && p.landed != null && Math.abs(p.landed - w.s) <= tol && Math.abs(p.el.currentTime - w.s) <= tol; }
      function wait() {   // driven by the players' own events (timers are slowed down in a background tab)
        if (fin) return; clearTimeout(timer); sync(t, false);
        var now = performance.now(), el = now - t0, busy = vids().filter(function (w) { return !good(w); });
        busy.forEach(function (w) {
          var p = players[w.key]; if (!p || p.el.readyState < 1) return;
          if (!p.el.seeking && (p.landed == null || Math.abs(p.landed - w.s) > tol || Math.abs(p.el.currentTime - w.s) > tol)) { p.want = null; p.landed = null; tries++; try { p.el.currentTime = w.s; } catch (e) {} }   // not there: seek (again)
          else if (p.el.seeking && now - lastKick > 1200) { lastKick = now; p.want = null; p.landed = null; tries++; try { p.el.currentTime = w.s + 0.0005; } catch (e) {} }   // a seek that never lands is sent again
        });
        if (busy.length && el < 6000) {
          busy.forEach(function (w) { var p = players[w.key]; if (p) ['seeked', 'canplay', 'loadeddata'].forEach(function (n) { p.el.addEventListener(n, wait, { once: true }); }); });
          timer = setTimeout(wait, 250); return;
        }
        if (busy.length) (VE.frameStalls = VE.frameStalls || []).push(Math.round(t));
        fin = true; VE.frameTries = (VE.frameTries || 0) + tries; VE.render(c, W, H, t, { maxSide: 1920, final: true });
        if (vids().some(function (w) { return !good(w) && busy.indexOf(w) < 0; })) { fin = false; t0 = performance.now(); return wait(); }   // a player moved while drawing: do it again
        ok();
      }
      wait();
    });
  };
  // saved frame at the export size
  VE.saveFrame = function () {
    var s = VE.exportSize(), c = document.createElement('canvas'); c.width = s.w; c.height = s.h; VE.render(c.getContext('2d'), s.w, s.h, st.pos, { maxSide: 1920 });
    c.toBlob(function (b) { var a = document.createElement('a'); var u = a.href = URL.createObjectURL(b); a.download = 'voxbox-frame.png'; a.click(); setTimeout(function () { URL.revokeObjectURL(u); }, 10000); VE.toast('Frame saved'); }, 'image/png');
  };
  VE.RES = { '480P': 480, '720P': 720, '1080P': 1080 };
  VE.exportSize = function () {   // the resolution's height is the short edge, scaled to the ratio, even numbers
    var r = VE.ratio(), s = VE.RES[VE.P.exp.res], w = r >= 1 ? s * r : s, h = r >= 1 ? s : s / r; return { w: Math.round(w / 2) * 2, h: Math.round(h / 2) * 2 };
  };

  // ── gizmo: move / scale / rotate the selected text or overlay on the preview ──
  function selBox() { var s = st.sel; if (!s || s.type === 'audio') return null; for (var i = 0; i < boxes.length; i++) if (boxes[i].type === s.type && boxes[i].id === s.id) return boxes[i].b; return null; }
  function gizmo() {
    var b = selBox(), box = giz.firstElementChild, k = cv.clientWidth / cv.width, s = st.sel;
    giz.classList.toggle('guides', !!st.guides && Math.abs(VE.ratio() - 9 / 16) < 0.01);
    var cb = null; if (s && s.type === 'clip') boxes.forEach(function (x) { if (x.type === 'clip' && x.id === s.id) cb = x.b; });
    var fr = giz.querySelector('.ve-clipframe');
    if (cb && (st.playing || cb.rot)) fr.hidden = true; else if (cb) { fr.hidden = false; var x0 = Math.max(0, cb.cx - cb.w / 2), y0 = Math.max(0, cb.cy - cb.h / 2), x1 = Math.min(cv.width, cb.cx + cb.w / 2), y1 = Math.min(cv.height, cb.cy + cb.h / 2); fr.style.cssText = 'left:' + x0 * k + 'px;top:' + y0 * k + 'px;width:' + (x1 - x0) * k + 'px;height:' + (y1 - y0) * k + 'px'; } else fr.hidden = true;
    var mit = st.maskEdit && b && !st.playing ? VE.selItem() : null;
    if (mit && mit.mask && mit.mask.type && mit.tf) { maskGizmo(mit, b, k); box.hidden = true; return; } else if (mgz) mgz.hidden = true;
    if (!b || st.playing) { box.hidden = true; return; }
    box.hidden = false; box.style.width = b.w * k + 'px'; box.style.height = b.h * k + 'px'; box.style.left = (b.cx - b.w / 2) * k + 'px'; box.style.top = (b.cy - b.h / 2) * k + 'px'; box.style.transform = 'rotate(' + b.rot + 'deg)';
    box.setAttribute('data-type', s.type); box.classList.toggle('turned', !!b.rot);
    if (s.type === 'clip') {   // the handles stay inside the visible picture even when the clip is larger than the canvas
      var th = b.rot * Math.PI / 180, co = Math.cos(th), si = Math.sin(th), W2 = cv.width, H2 = cv.height, m = 18 / k, hw = Math.max(0, b.w / 2 - m), hh = Math.max(0, b.h / 2 - m);
      [['.c1', -hw, -hh], ['.c2', hw, -hh], ['.c3', -hw, hh], ['[data-g="scale"]', hw, hh], ['[data-g="rot"]', 0, -hh]].forEach(function (q) {
        var px = VE.clamp(b.cx + q[1] * co - q[2] * si, m, W2 - m), py = VE.clamp(b.cy + q[1] * si + q[2] * co, m, H2 - m), dx = px - b.cx, dy = py - b.cy, el = box.querySelector(q[0]);
        if (q[0] === '[data-g="rot"]' && Math.abs(px - VE.clamp(b.cx, m, W2 - m)) < 1 && b.w * k < 90) py = VE.clamp(py + 30 / k, m, H2 - m), dy = py - b.cy;
        el.style.left = (b.w / 2 + dx * co + dy * si) * k + 'px'; el.style.top = (b.h / 2 - dx * si + dy * co) * k + 'px';
      });
    } else Array.prototype.forEach.call(box.querySelectorAll('[data-g]'), function (el) { el.style.left = el.style.top = ''; });
  }
  function hitBox(x, y) {
    for (var i = boxes.length - 1; i >= 0; i--) { var o = boxes[i], b = o.b; if (o.type === 'clip') continue; var a = -b.rot * Math.PI / 180, dx = x - b.cx, dy = y - b.cy, rx = dx * Math.cos(a) - dy * Math.sin(a), ry = dx * Math.sin(a) + dy * Math.cos(a); if (Math.abs(rx) <= b.w / 2 + 6 && Math.abs(ry) <= b.h / 2 + 6) return o; }
    return null;
  }
  var gd = null, gp = {};
  // ── mask editor on the preview (mask_gizmo.dart): yellow outline, centre target, white handles; the rotate handle is the web's (the app turns the mask with the slider) ──
  var mgz = null, MHI = { width: 'swap_horiz', height: 'swap_vert', feather: 'blur_on', radius: 'rounded_corner', rot: 'rotate_right' }, MHL = { width: 'Mask width', height: 'Mask height', feather: 'Feather', radius: 'Corner radius', rot: 'Rotate mask' };
  function mAxes(it, b) {   // mask space (px of the canvas, centred on the mask, turned with it) <-> canvas
    var geo = maskGeo(it, b), m = it.mask, r = (m.rot || 0) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r), mx = (m.cx - 0.5) * geo.dw, my = (m.cy - 0.5) * geo.dh;
    return { geo: geo, hx: m.w * 0.5 * geo.dw, hy: m.h * 0.5 * geo.dh, gap: 0.055 * geo.dh, fr: 0.18 * geo.dh,
      out: function (x, y) { var o = geo.out(mx + x * c - y * s, my + x * s + y * c); return { x: b.cx + o.x, y: b.cy + o.y }; },
      loc: function (X, Y) { var q = geo.inv(X - b.cx, Y - b.cy); return { x: q.x - mx, y: q.y - my }; },
      inv: function (X, Y) { var q = this.loc(X, Y); return { x: q.x * c + q.y * s, y: -q.x * s + q.y * c }; } };
  }
  function maskOutline(m, A) {   // the contour the mask cuts (MaskGeometry), as polylines in mask space: [points, closed]
    var hx = A.hx, hy = A.hy, span = A.geo.dw + A.geo.dh, p = [], i, a;
    if (m.type === 'linear') return [[[[-span, 0], [span, 0]], false]];
    if (m.type === 'mirror') return [[[[-span, -hy], [span, -hy]], false], [[[-span, hy], [span, hy]], false]];
    if (m.type === 'rectangle') { var r = (m.radius || 0) * Math.min(hx, hy); [[hx - r, -hy + r, -90], [hx - r, hy - r, 0], [-hx + r, hy - r, 90], [-hx + r, -hy + r, 180]].forEach(function (q) { for (i = 0; i <= 8; i++) { a = (q[2] + i * 90 / 8) * Math.PI / 180; p.push([q[0] + r * Math.cos(a), q[1] + r * Math.sin(a)]); } }); return [[p, true]]; }
    if (m.type === 'circle') { for (i = 0; i < 64; i++) { a = i / 64 * Math.PI * 2; p.push([hx * Math.cos(a), hy * Math.sin(a)]); } return [[p, true]]; }
    if (m.type === 'heart') { var sx = hx / 0.60355339, sy = hy / 0.55177669, hs = function (x, y) { p.push([x * sx, (0.55177669 - y) * sy]); }, R = 0.35355339; hs(0, 0); for (i = 0; i <= 24; i++) { a = (-45 + i * 180 / 24) * Math.PI / 180; hs(0.25 + R * Math.cos(a), 0.75 + R * Math.sin(a)); } for (i = 0; i <= 24; i++) { a = (45 + i * 180 / 24) * Math.PI / 180; hs(-0.25 + R * Math.cos(a), 0.75 + R * Math.sin(a)); } return [[p, true]]; }
    var kx = hx / 0.95105652, ky = hy / 0.90450850; for (i = 0; i < 10; i++) { var rr = i % 2 ? 0.5 : 1; a = Math.PI / 2 - i * Math.PI / 5; p.push([rr * Math.cos(a) * kx, -(rr * Math.sin(a) - 0.09549150) * ky]); } return [[p, true]];
  }
  function maskHandles(m, A) {   // MaskGizmo.handleOffsetsAc, in mask space
    var hx = A.hx, hy = A.hy, g = A.gap, f = (m.feather || 0) * A.fr, o = [];
    if (m.type === 'linear') { o.push(['feather', 0, g + f]); o.push(['rot', 0, -(g + 0.07 * A.geo.dh)]); return o; }
    if (m.type === 'mirror') { o.push(['height', 0, -(hy + g)]); o.push(['feather', 0, hy + g + f]); o.push(['rot', -0.3 * A.geo.dw, 0]); return o; }
    o.push(['width', hx + g, 0]); o.push(['height', 0, -(hy + g)]);
    if (m.type === 'rectangle') { var dg = (g + (m.radius || 0) * Math.min(hx, hy)) * Math.SQRT1_2; o.push(['radius', -hx - dg, -hy - dg]); }
    o.push(['feather', 0, hy + g + f]); o.push(['rot', -(hx + g), 0]); return o;
  }
  function maskHas(m, A, q) {   // is the point (mask space) inside the visible part? (linear has no inside: anywhere moves the line)
    if (m.type === 'linear') return true; if (m.type === 'mirror') return Math.abs(q.y) <= A.hy;
    var pts = maskOutline(m, A)[0][0], inside = false; for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) { var a = pts[i], b = pts[j]; if ((a[1] > q.y) !== (b[1] > q.y) && q.x < (b[0] - a[0]) * (q.y - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside; } return inside;
  }
  function maskGizmo(it, b, k) {
    if (!mgz) { mgz = document.createElement('div'); mgz.className = 've-maskgiz'; mgz.innerHTML = '<svg><defs><clipPath id="ve-mclip"><polygon></polygon></clipPath></defs><g clip-path="url(#ve-mclip)"><path></path><circle r="9"></circle></g></svg>'; giz.appendChild(mgz); }
    mgz.hidden = false; var m = it.mask, A = mAxes(it, b), svg = mgz.firstChild, W2 = cv.width * k, H2 = cv.height * k, f = function (q) { var o = A.out(q[0], q[1]); return (o.x * k).toFixed(1) + ' ' + (o.y * k).toFixed(1); };
    svg.setAttribute('viewBox', '0 0 ' + W2 + ' ' + H2); mgz.setAttribute('data-mask', m.type);
    var dw = A.geo.dw / 2, dh = A.geo.dh / 2; svg.querySelector('polygon').setAttribute('points', [[-dw, -dh], [dw, -dh], [dw, dh], [-dw, dh]].map(function (q) { var o = A.geo.out(q[0], q[1]); return ((b.cx + o.x) * k).toFixed(1) + ',' + ((b.cy + o.y) * k).toFixed(1); }).join(' '));
    svg.querySelector('path').setAttribute('d', maskOutline(m, A).map(function (pl) { return 'M' + pl[0].map(f).join('L') + (pl[1] ? 'Z' : ''); }).join(''));
    var c0 = A.out(0, 0), ci = svg.querySelector('circle'); ci.setAttribute('cx', c0.x * k); ci.setAttribute('cy', c0.y * k);
    var hs = maskHandles(m, A), have = {};
    hs.forEach(function (q) {
      var el = mgz.querySelector('[data-mh="' + q[0] + '"]'); have[q[0]] = 1;
      if (!el) { el = document.createElement('button'); el.className = 've-mh'; el.setAttribute('data-mh', q[0]); el.setAttribute('aria-label', MHL[q[0]]); el.title = MHL[q[0]]; el.innerHTML = '<i class="ms">' + MHI[q[0]] + '</i>'; mgz.appendChild(el); }
      var o = A.out(q[1], q[2]); el.style.left = VE.clamp(o.x * k, 15, W2 - 15) + 'px'; el.style.top = VE.clamp(o.y * k, 15, H2 - 15) + 'px';   // kept inside the picture area, as the clip's own handles
    });
    Array.prototype.forEach.call(mgz.querySelectorAll('[data-mh]'), function (el) { if (!have[el.getAttribute('data-mh')]) el.remove(); });
  }
  function maskDrag(gd, x, y) {   // _handleMaskPan
    var it = gd.it, m = it.mask, A = mAxes(it, gd.b), p = A.inv(x - gd.ox, y - gd.oy), h = gd.h;
    if (h === 'width') m.w = VE.clamp((Math.abs(p.x) - A.gap) * 2 / A.geo.dw, 0.05, 2);
    else if (h === 'height') m.h = VE.clamp((Math.abs(p.y) - A.gap) * 2 / A.geo.dh, 0.05, 2);
    else if (h === 'feather') m.feather = VE.clamp((p.y - (m.type === 'linear' ? 0 : A.hy) - A.gap) / A.fr, 0, 1);
    else if (h === 'radius') { var mn = Math.min(A.hx, A.hy); if (mn > 0.001) m.radius = VE.clamp((-((p.x + A.hx) + (p.y + A.hy)) * Math.SQRT1_2 - A.gap) / mn, 0, 1); }
    else if (h === 'rot') { var q = A.loc(x, y), r = gd.r0 + (Math.atan2(q.y, q.x) - gd.a0) * 180 / Math.PI; r = ((r + 180) % 360 + 360) % 360 - 180; [-180, -90, 0, 90, 180].forEach(function (v) { if (Math.abs(r - v) < 3) r = v; }); m.rot = Math.round(r); }
  }
  function maskGeo(it, b) {   // the picture's own axes on the canvas: quarter turns, free rotation and flips, as drawVisual applies them
    var q = it.tf.rot % 180 !== 0, th = (it.tf.rot + (it.rot || 0)) * Math.PI / 180, c = Math.cos(th), s = Math.sin(th), fx = it.tf.flipH ? -1 : 1, fy = it.tf.flipV ? -1 : 1;
    return { dw: q ? b.h : b.w, dh: q ? b.w : b.h, out: function (x, y) { return { x: fx * (x * c - y * s), y: fy * (x * s + y * c) }; }, inv: function (x, y) { x *= fx; y *= fy; return { x: x * c + y * s, y: -x * s + y * c }; } };
  }
  giz.addEventListener('pointerdown', function (e) {
    if (e.button > 0) return; var btn = e.target.closest('[data-g]'), r = cv.getBoundingClientRect(), k = cv.width / r.width, x = (e.clientX - r.left) * k, y = (e.clientY - r.top) * k;
    gp[e.pointerId] = { x: x, y: y, cx: e.clientX, cy: e.clientY }; giz.setPointerCapture(e.pointerId);
    var it = VE.selItem(), n = Object.keys(gp).length; if (it && it.kf && n === 1 && st.sel) VE.kfLoad(st.sel.type, it);
    if (st.maskEdit && it && it.mask && it.mask.type && it.tf && selBox() && !btn) {
      var pts = Object.keys(gp).map(function (q) { return gp[q]; }), mh = e.target.closest('[data-mh]'), A = mAxes(it, selBox()); if (gd && (gd.kind === 'mask' || gd.kind === 'mh')) VE.dragEnd('Move mask');
      if (mh && n === 1) {   // next to a small picture the handles' touch areas (22 px around each) reach the middle of the mask: a handle's area never comes closer than 12 px to the centre, and a press there moves the mask
        var hr = mh.getBoundingClientRect(), hcx = hr.left + hr.width / 2, hcy = hr.top + hr.height / 2, c0 = A.out(0, 0), ccx = r.left + c0.x / k, ccy = r.top + c0.y / k;
        var dh = Math.hypot(e.clientX - hcx, e.clientY - hcy), dc = Math.hypot(e.clientX - ccx, e.clientY - ccy), reach = VE.clamp(Math.hypot(hcx - ccx, hcy - ccy) - 12, 13, 22);
        if (dh > reach && dc < dh && maskHas(it.mask, A, A.inv(x, y))) mh = null;
      }
      if (n >= 2) { VE.dragBegin(); gd = { kind: 'mpinch', it: it, d0: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), w0: it.mask.w, h0: it.mask.h }; }
      else if (mh) { var hn = mh.getAttribute('data-mh'), hp = maskHandles(it.mask, A).filter(function (q) { return q[0] === hn; })[0], ho = A.out(hp[1], hp[2]), lq = A.loc(ho.x, ho.y); VE.dragBegin(); gd = { kind: 'mh', h: hn, it: it, b: selBox(), ox: x - ho.x, oy: y - ho.y, r0: it.mask.rot || 0, a0: Math.atan2(lq.y, lq.x) }; if (hn === 'rot') { gd.ox = gd.oy = 0; var l2 = A.loc(x, y); gd.a0 = Math.atan2(l2.y, l2.x); } }
      else if (maskHas(it.mask, A, A.inv(x, y))) { VE.dragBegin(); gd = { kind: 'mask', it: it, x0: x, y0: y, cx0: it.mask.cx, cy0: it.mask.cy, geo: maskGeo(it, selBox()) }; }
      else gd = { kind: 'none' };   // outside the mask: nothing moves (the clip stays under its mask editor)
      return;
    }
    if (n === 2 && it && !it.locked && selBox()) { var a = Object.keys(gp).map(function (q) { return gp[q]; }); if (gd && gd.kind === 'move') VE.dragEnd('Move'); VE.dragBegin(); gd = { kind: 'pinch', d0: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), a0: Math.atan2(a[1].y - a[0].y, a[1].x - a[0].x), r0: it.rot || 0, s0: it.a == null ? it.scale : it.tf.scale, it: it }; return; }
    if (n === 2) { var b2 = Object.keys(gp).map(function (q) { return gp[q]; }); gd = { kind: 'vpinch', d0: Math.hypot(b2[0].cx - b2[1].cx, b2[0].cy - b2[1].cy), z0: view.z, mx: (b2[0].cx + b2[1].cx) / 2, my: (b2[0].cy + b2[1].cy) / 2, vx: view.x, vy: view.y }; return; }
    if (btn) {
      var act = btn.getAttribute('data-g');
      if ((act === 'scale' || act === 'size' || act === 'rot') && it && it.locked) gd = { kind: 'none' };   // a locked layer is not resized or turned on the canvas
      else if ((act === 'scale' || act === 'size' || act === 'rot') && it) { var b = selBox(); VE.dragBegin(); gd = { kind: 'scale', noRot: act === 'size', noScale: act === 'rot', it: it, cx: b.cx, cy: b.cy, d0: Math.hypot(x - b.cx, y - b.cy), a0: Math.atan2(y - b.cy, x - b.cx), s0: it.a == null ? it.scale : it.tf.scale, r0: it.rot || 0 }; }
      else gd = { kind: 'btn', act: act };
      return;
    }
    var h = hitBox(x, y); if (!h && st.sel && st.sel.type === 'clip' && selBox() && !st.playing) h = { type: 'clip', id: st.sel.id, self: true };   // the selected clip is dragged from anywhere on the picture
    gd = { kind: 'tap', x0: x, y0: y, hit: h, cx0: e.clientX, cy0: e.clientY, vx: view.x, vy: view.y };
    if (h && st.sel && st.sel.id === h.id && st.sel.type === h.type && !it.locked) { gd.it = it; gd.ix = it.a == null ? it.x : it.tf.x; gd.iy = it.a == null ? it.y : it.tf.y; }
  });
  giz.addEventListener('pointermove', function (e) {
    if (!gd || !gp[e.pointerId]) return; var r = cv.getBoundingClientRect(), k = cv.width / r.width, x = (e.clientX - r.left) * k, y = (e.clientY - r.top) * k; gp[e.pointerId] = { x: x, y: y, cx: e.clientX, cy: e.clientY };
    var it = gd.it;
    if (gd.kind === 'vpinch') { var v = Object.keys(gp).map(function (q) { return gp[q]; }); if (v.length < 2) return; var nz = VE.clamp(gd.z0 * Math.hypot(v[0].cx - v[1].cx, v[0].cy - v[1].cy) / Math.max(1, gd.d0), 1, 8), wr = wrap.getBoundingClientRect(), px = gd.mx - wr.left - wr.width / 2, py = gd.my - wr.top - wr.height / 2; view.x = px - (px - gd.vx) / gd.z0 * nz + ((v[0].cx + v[1].cx) / 2 - gd.mx); view.y = py - (py - gd.vy) / gd.z0 * nz + ((v[0].cy + v[1].cy) / 2 - gd.my); view.z = nz; return applyView(); }
    if (gd.kind === 'mh') { maskDrag(gd, x, y); return req(); }
    if (gd.kind === 'mask') { var mq = gd.geo.inv(x - gd.x0, y - gd.y0); it.mask.cx = VE.clamp(gd.cx0 + mq.x / gd.geo.dw, -0.25, 1.25); it.mask.cy = VE.clamp(gd.cy0 + mq.y / gd.geo.dh, -0.25, 1.25); return req(); }
    if (gd.kind === 'mpinch') { var mpp = Object.keys(gp).map(function (q) { return gp[q]; }); if (mpp.length < 2) return; var mf = Math.hypot(mpp[0].x - mpp[1].x, mpp[0].y - mpp[1].y) / Math.max(1, gd.d0); it.mask.w = VE.clamp(gd.w0 * mf, 0.05, 2); it.mask.h = VE.clamp(gd.h0 * mf, 0.05, 2); return req(); }
    if (gd.kind === 'pan') { view.x = gd.vx + e.clientX - gd.cx0; view.y = gd.vy + e.clientY - gd.cy0; return applyView(); }
    if (gd.kind === 'pinch') { var a = Object.keys(gp).map(function (q) { return gp[q]; }); if (a.length < 2) return; var s = snapScale(VE.clamp(gd.s0 * Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) / Math.max(1, gd.d0), 0.1, 8)); if (it.a == null) it.scale = s; else it.tf.scale = s; if (st.sel.type === 'clip') it.rot = snapRot(gd.r0 + (Math.atan2(a[1].y - a[0].y, a[1].x - a[0].x) - gd.a0) * 180 / Math.PI); VE.kfSync(st.sel.type, it); return req(); }
    if (gd.kind === 'scale') { var sc = VE.clamp(gd.s0 * Math.hypot(x - gd.cx, y - gd.cy) / Math.max(1, gd.d0), 0.1, 8), ro = gd.r0 + (Math.atan2(y - gd.cy, x - gd.cx) - gd.a0) * 180 / Math.PI; ro = snapRot(ro); if (st.sel.type === 'clip') sc = snapScale(sc); if (!gd.noScale) { if (it.a == null) it.scale = sc; else it.tf.scale = sc; } if (!gd.noRot) it.rot = ro; VE.kfSync(st.sel.type, it); return req(); }
    if (gd.kind === 'tap' && Math.hypot(x - gd.x0, y - gd.y0) > 6) { if (!gd.it) { gd.kind = view.z > 1 ? 'pan' : 'none'; return; } gd.kind = 'move'; VE.dragBegin(); }
    if (gd.kind === 'move') {
      var nx = gd.ix + (x - gd.x0) / cv.width, ny = gd.iy + (y - gd.y0) / cv.height; var sx = Math.abs(nx - 0.5) < 0.012, sy = Math.abs(ny - 0.5) < 0.012; if (sx) nx = 0.5; if (sy) ny = 0.5; giz.classList.toggle('sx', sx); giz.classList.toggle('sy', sy);   // snap to the centre, with guide lines
      if (it.a == null) { it.x = nx; it.y = ny; } else { it.tf.x = nx; it.tf.y = ny; } VE.kfSync(st.sel.type, it); req();
    }
  });
  function gend(e) {
    delete gp[e.pointerId]; var d = gd; if (!d) return; if (Object.keys(gp).length) return; gd = null;
    var word = st.sel && st.sel.type === 'text' ? 'text' : st.sel && st.sel.type === 'shape' ? 'shape' : st.sel && st.sel.type === 'clip' ? 'clip' : 'overlay'; giz.classList.remove('sx', 'sy');
    if (d.kind === 'pan' || d.kind === 'vpinch') return;
    if (d.kind === 'mask' || d.kind === 'mpinch' || d.kind === 'mh') { VE.dragEnd(d.kind === 'mask' ? 'Move mask' : d.kind === 'mh' && d.h === 'rot' ? 'Rotate mask' : d.kind === 'mh' && d.h === 'feather' ? 'Mask feather' : d.kind === 'mh' && d.h === 'radius' ? 'Mask corner radius' : 'Resize mask'); if (VE.panels.reopen) VE.panels.reopen(); return; }
    if (d.kind === 'move') VE.dragEnd('Move ' + word); else if (d.kind === 'scale' || d.kind === 'pinch') VE.dragEnd((d.noScale ? 'Rotate ' : 'Resize ') + word);
    else if (d.kind === 'btn') VE.emit('gizmo', d.act);
    else if (d.kind === 'tap') { if (st.playing) return VE.pause(); if (d.hit && d.hit.self) VE.select(null); else if (d.hit) { if (st.sel && st.sel.id === d.hit.id && st.sel.type === d.hit.type) { if (d.hit.type === 'text') VE.emit('edittext'); } else VE.select(d.hit.type, d.hit.id); } else if (st.sel) VE.select(null); else VE.toggle(); }
  }
  giz.addEventListener('pointerup', gend); giz.addEventListener('pointercancel', gend);
  // the preview view (not the project): Ctrl/⌘ + wheel or a trackpad pinch zooms it, a drag or the wheel pans, Fit puts it back
  var view = { z: 1, x: 0, y: 0 }, fitB = document.createElement('button'); fitB.className = 've-fitview'; fitB.hidden = true; fitB.textContent = 'Fit'; fitB.setAttribute('aria-label', 'Fit the preview'); wrap.appendChild(fitB);
  function applyView() {
    view.z = VE.clamp(view.z, 1, 8); if (view.z <= 1.001) { view.z = 1; view.x = view.y = 0; }
    var mx = cv.clientWidth * (view.z - 1) / 2 + 40 * (view.z > 1), my = cv.clientHeight * (view.z - 1) / 2 + 40 * (view.z > 1); view.x = VE.clamp(view.x, -mx, mx); view.y = VE.clamp(view.y, -my, my);
    var t = view.z === 1 ? '' : 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + view.z + ')'; cv.style.transform = t; giz.style.transform = 'translate(-50%, -50%) ' + t; fitB.hidden = view.z === 1; giz.style.setProperty('--vz', view.z);
  }
  VE.pv.view = view; VE.pv.fitView = function () { view.z = 1; applyView(); };
  fitB.addEventListener('click', VE.pv.fitView);
  function snapScale(s) { return Math.abs(s - 1) < 0.03 ? 1 : s; }
  function snapRot(r) { return Math.abs(r % 90) < 3 || Math.abs(Math.abs(r % 90) - 90) < 3 ? Math.round(r / 90) * 90 : r; }
  wrap.addEventListener('wheel', function (e) {
    var it = VE.selItem(), has = it && selBox() && !st.playing, zoomKey = e.ctrlKey || e.metaKey;
    if (!has || !zoomKey) {   // a plain two-finger scroll never resizes anything: only a pinch (Ctrl/⌘ + wheel) or the handles do
      if (zoomKey) { e.preventDefault(); var wr = wrap.getBoundingClientRect(), px = e.clientX - wr.left - wr.width / 2, py = e.clientY - wr.top - wr.height / 2, z0 = view.z, nz = VE.clamp(z0 * Math.exp(-e.deltaY / 100), 1, 8); view.x = px - (px - view.x) / z0 * nz; view.y = py - (py - view.y) / z0 * nz; view.z = nz; applyView(); }
      else if (view.z > 1) { e.preventDefault(); view.x -= e.deltaX; view.y -= e.deltaY; applyView(); }
      return;
    }
    e.preventDefault(); VE.emit('wheelscale'); var f = Math.exp(-e.deltaY / (zoomKey ? 100 : 400));
    if (st.maskEdit && it.mask) { it.mask.w = VE.clamp(it.mask.w * f, 0.05, 2); it.mask.h = VE.clamp(it.mask.h * f, 0.05, 2); clearTimeout(wrap.mT); wrap.mT = setTimeout(function () { if (VE.panels.reopen) VE.panels.reopen(); }, 250); return req(); }
    if (it.kf) VE.kfLoad(st.sel.type, it); if (it.a == null) it.scale = VE.clamp(it.scale * f, 0.1, 8); else it.tf.scale = VE.clamp(it.tf.scale * f, 0.1, 8); VE.kfSync(st.sel.type, it); req(); }, { passive: false });
})();
