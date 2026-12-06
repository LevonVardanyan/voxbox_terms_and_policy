// Colour pipeline: a JS port of the app's shader (CompositorRenderer.kt: applyAllEffects) baked into a
// 33^3 LUT. The preview applies the LUT on the GPU, the export hands the same LUT to ffmpeg (lut3d),
// so both show the same colours.
(function () {
  var VE = window.VE; if (!VE) return;
  var N = 33, LW = [0.2126, 0.7152, 0.0722];
  VE.FILTERS = ['None', 'Warm', 'Cool', 'Vintage', 'B&W', 'Sepia', 'Vivid', 'Dramatic', 'Fade', 'Chrome', 'Noir', 'Tonal', 'Mono', 'Silver', 'Invert'];
  // strip order of the Adjust panel (adjustments_panel.dart): [key, label, kind, icon]; kind 2 = -1..1, 1 = 0..1, 0 = opens a sub-panel
  VE.ADJ = [['exposure', 'Exposure', 2, 'exposure'], ['contrast', 'Contrast', 2, 'contrast'], ['saturation', 'Saturation', 2, 'water_drop'], ['warmth', 'Warmth', 2, 'device_thermostat'], ['tint', 'Tint', 2, 'palette'], ['hsl', 'HSL', 0, 'color_lens'],
    ['sharpness', 'Sharpness', 1, 'change_history'], ['vignette', 'Vignette', 1, 'vignette'], ['vigshape', 'Vig Shape', 0, 'filter_center_focus'], ['highlights', 'Highlights', 2, 'wb_sunny'], ['shadows', 'Shadows', 2, 'tonality'], ['fade', 'Fade', 1, 'blur_on'],
    ['vibrance', 'Vibrance', 2, 'colorize'], ['whites', 'Whites', 2, 'brightness_high'], ['blacks', 'Blacks', 2, 'brightness_low'], ['dehaze', 'Dehaze', 2, 'cloud_off'], ['grain', 'Grain', 1, 'grain'], ['split', 'Split Tone', 0, 'color_lens']];
  VE.HSLBANDS = [['Red', '#FF4D6A'], ['Orange', '#FF9F43'], ['Yellow', '#FFEB3B'], ['Green', '#76FF03'], ['Cyan', '#00E5FF'], ['Blue', '#448AFF'], ['Purple', '#7C4DFF'], ['Magenta', '#FF00FF']];
  // every key the Adjust panel owns (copy / paste / presets / apply to all / reset)
  VE.ADJKEYS = ['exposure', 'contrast', 'saturation', 'warmth', 'tint', 'sharpness', 'vignette', 'highlights', 'shadows', 'fade', 'vibrance', 'whites', 'blacks', 'dehaze', 'grain', 'vigF', 'vigR', 'vigM', 'spSH', 'spSA', 'spHH', 'spHA', 'spBal', 'spMH', 'spMA', 'hsl', 'hslR', 'off', 'hslOff'];
  VE.ADJ0 = { dehaze: 0, grain: 0, vigF: 0.5, vigR: 0, vigM: 0.5, spSH: 0, spSA: 0, spHH: 0, spHA: 0, spBal: 0, spMH: 0, spMA: 0, hsl: null, hslR: null, off: null, hslOff: null };
  Object.keys(VE.ADJ0).forEach(function (k) { VE.FX0[k] = VE.ADJ0[k]; });
  VE.fxCopyAdj = function (from, to) { VE.ADJKEYS.forEach(function (k) { var v = from[k]; to[k] = v && typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v == null ? (k in VE.ADJ0 ? VE.ADJ0[k] : 0) : v; }); };
  VE.fxHasHsl = function (fx) { return !!(fx.hsl && fx.hsl.some(function (v) { return v; })); };
  VE.fxHasSplit = function (fx) { return !!(fx.spSA || fx.spHA || fx.spMA); };
  VE.fxHasVig = function (fx) { return (fx.vigF != null && fx.vigF !== 0.5) || !!fx.vigR || (fx.vigM != null && fx.vigM !== 0.5); };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function ss(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function s2l(c) { return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  function l2s(c) { c = Math.max(c, 0); return c < 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055; }
  function lum(c) { return c[0] * LW[0] + c[1] * LW[1] + c[2] * LW[2]; }
  function toLin(c) { return [s2l(clamp(c[0], 0, 1)), s2l(clamp(c[1], 0, 1)), s2l(clamp(c[2], 0, 1))]; }
  function toS(c) { return [l2s(c[0]), l2s(c[1]), l2s(c[2])]; }
  function gamut(c) {
    var l = clamp(lum(c), 0, 1), d = [c[0] - l, c[1] - l, c[2] - l], hi = Math.max(d[0], d[1], d[2]), lo = Math.min(d[0], d[1], d[2]), sc = 1;
    if (hi > 0.0001) sc = Math.min(sc, (1 - l) / hi); if (lo < -0.0001) sc = Math.min(sc, l / (-lo)); sc = Math.max(sc, 0);
    return [clamp(l + d[0] * sc, 0, 1), clamp(l + d[1] * sc, 0, 1), clamp(l + d[2] * sc, 0, 1)];
  }
  function oklab(c) {
    var l = Math.cbrt(Math.max(0, 0.4122214708 * c[0] + 0.5363325363 * c[1] + 0.0514459929 * c[2])), m = Math.cbrt(Math.max(0, 0.2119034982 * c[0] + 0.6806995451 * c[1] + 0.1073969566 * c[2])), s = Math.cbrt(Math.max(0, 0.0883024619 * c[0] + 0.2817188376 * c[1] + 0.6299787005 * c[2]));
    return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
  }
  function unoklab(q) {
    var l = q[0] + 0.3963377774 * q[1] + 0.2158037573 * q[2], m = q[0] - 0.1055613458 * q[1] - 0.0638541728 * q[2], s = q[0] - 0.0894841775 * q[1] - 1.2914855480 * q[2]; l = l * l * l; m = m * m * m; s = s * s * s;
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s];
  }
  function sat(c, v) { if (!v) return c; var q = oklab(toLin(c)), f = 1 + v; q[1] *= f; q[2] *= f; return toS(gamut(unoklab(q))); }
  function wbLms(mired, tint) {
    var t = 1e6 / mired, x = -3025846900 / (t * t * t) + 2107037.9 / (t * t) + 222.6347 / t + 0.240390, y = 3.0817580 * x * x * x - 5.8733867 * x * x + 3.75112997 * x - 0.37001483;
    x += tint * 0.025 * 0.697; y -= tint * 0.025 * 0.717; var X = x / y, Z = (1 - x - y) / y;
    return [0.8951 * X + 0.2664 - 0.1614 * Z, -0.7502 * X + 1.7135 + 0.0367 * Z, 0.0389 * X - 0.0685 + 1.0296 * Z];
  }
  function wb(c, warmth, tint) {
    var a = wbLms(153.8 + warmth * 75, tint), b = wbLms(153.8, 0), gn = [a[0] / b[0], a[1] / b[1], a[2] / b[2]];
    var k = 0.4321122 * 0.9414286 * gn[0] + 0.5185061 * 1.0404176 * gn[1] + 0.0493187 * 1.0895326 * gn[2]; gn = [gn[0] / k, gn[1] / k, gn[2] / k];
    var L = (0.4227253 * c[0] + 0.4913453 * c[1] + 0.0273579 * c[2]) * gn[0], M = (0.0556998 * c[0] + 0.9615341 * c[1] + 0.0231838 * c[2]) * gn[1], S = (0.0213826 * c[0] + 0.0876419 * c[1] + 0.9805081 * c[2]) * gn[2];
    return [2.5380445 * L - 1.2932770 * M - 0.0402369 * S, -0.1460041 * L + 1.1166483 * M - 0.0223290 * S, -0.0422985 * L - 0.0716072 * M + 1.0227527 * S];
  }
  function sc3(c) { return c.map(function (v) { return v * v * (3 - 2 * v); }); }
  function mixv(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function filter(c, type) {
    var l = lum(c), L = [l, l, l], k, i;
    if (type === 1) { c = [c[0] * 1.12, c[1] * 1.04, c[2] * 0.9]; c = mixv(c, L, -0.1); c = [c[0] + 0.03 * (1 - l), c[1] + 0.015 * (1 - l), c[2]]; }
    else if (type === 2) { c = [c[0] * 0.94, c[1], c[2] * 1.12]; c = mixv(L, c, 0.9); c = [c[0] - 0.02 * (1 - l), c[1], c[2] + 0.04 * (1 - l)]; }
    else if (type === 3) { c = mixv(L, c, 0.75); c = [c[0] * 0.95 + 0.06, c[1] * 0.92 + 0.03, c[2] * 0.85 + 0.02]; c = c.map(function (v) { return v * 0.88 + 0.08; }); c = sc3(c); }
    else if (type === 4) { k = l + (l - 0.5) * 0.15; c = [k, k, k]; }
    else if (type === 5) { c = mixv(L, [l * 1.12 + 0.04, l * 0.95 + 0.02, l * 0.74], 0.85 + 0.15 * (1 - l)); }
    else if (type === 6) { c = mixv(L, c, 1 + 0.45 + 0.15 * (1 - Math.abs(l - 0.5) * 2)); c = sc3(c); c = mixv(c, sc3(c), 0.3); }
    else if (type === 7) { c = mixv(L, c, 0.7); c = sc3(sc3(c)); c = [c[0] - 0.01 * (1 - l), c[1], c[2] + 0.02 * (1 - l)]; }
    else if (type === 8) { var f = c.map(function (v) { return v * 0.75 + 0.12; }), fl = lum(f); f = mixv([fl, fl, fl], f, 0.8); c = [f[0] + 0.02 * (1 - fl), f[1] + 0.01 * (1 - fl), f[2] - 0.01 * (1 - fl)]; }
    else if (type === 9) { c = sat(c, 0.15); c = sc3(c); k = ss(0.5, 1, l); c = [c[0] + 0.04 * k - 0.02 * (1 - l), c[1] + 0.03 * k, c[2] + 0.02 * k + 0.03 * (1 - l)]; }
    else if (type === 10) { c = sc3(sc3(L)); k = ss(0.6, 1, c[0]); c = [Math.max(c[0] + 0.02 * k - 0.02, 0), Math.max(c[1] + 0.02 * k - 0.02, 0), Math.max(c[2] + 0.03 * k - 0.02, 0)]; }
    else if (type === 11) { c = mixv(L, c, 0.35); k = 1 - Math.abs(l - 0.5) * 2; c = [c[0] + 0.03 * k, c[1] + 0.015 * k, c[2] - 0.01 * k]; c = mixv(c, sc3(c), 0.4); }
    else if (type === 12) { k = (c[0] * 0.15 + c[1] * 0.80 + c[2] * 0.05) * 0.92 + 0.05; c = [k, k, k]; }
    else if (type === 13) { c = sc3([l * 1.02, l, l * 1.05]); }
    else if (type === 14) { c = c.map(function (v) { return Math.pow(Math.max(1 - v, 0), 0.9); }); }
    return gamut(c);
  }
  function exposure(c, v) {
    var g = Math.pow(2, v * 3.5), e = c.map(function (x) { return Math.max(x, 0) * g; });
    if (v > 0) e = e.map(function (x) { var sh = x / (x + 0.15) * 1.15, t = ss(0.21, 1.5, x); return x + ((x + (sh - x) * t) - x) * v; });
    return gamut(e);
  }
  function tone(cs, bl, sh, hi, wh, con) {
    if (!bl && !sh && !hi && !wh && !con) return cs;
    var c = toLin(cs), ll = lum(c), nl = ll;
    if (bl || sh || hi || wh) {
      var l0 = Math.log2(Math.max(ll, 0.00001) / 0.18), l = l0;
      l += sh * 2.0 * (1 - ss(-4.5, -0.3, l)); l += hi * 1.2 * ss(0, 2.47, l); l += bl * 1.5 * (1 - ss(-8, -3, l)); l += wh * 0.8 * ss(0.8, 2.47, l);
      var raw = ll * Math.pow(2, clamp(l - l0, -6, 6));
      if (raw > ll) { var y0 = Math.min(ll, 1), room = Math.max(1 - y0, 0.0001); nl = y0 + room * (1 - Math.exp(-(raw - y0) / room)); } else nl = raw;
    }
    if (con) { var t = Math.pow(clamp(nl, 0, 1), 1 / 2.2) - 0.5, y = 0.5 + t * (1 + con * 0.5 * (1 - 4 * t * t)); nl = Math.pow(clamp(y, 0, 1), 2.2); }
    var k = nl / Math.max(ll, 0.00001), o = [c[0] * k, c[1] * k, c[2] * k];
    if (con) o = o.map(function (v) { return nl + (v - nl) * (1 + 0.2 * con); });
    return toS(gamut(o));
  }
  function vibrance(c, v) {
    if (!v) return c; var q = oklab(toLin(c)), ch = Math.hypot(q[1], q[2]), weak = 1 - ss(0, 0.25, ch), h = Math.atan2(q[2], q[1]) * 57.29577951; if (h < 0) h += 360;
    var d = h - 50; if (d > 180) d -= 360; if (d < -180) d += 360; var w = 1 - Math.abs(d) / 30; w = w <= 0 ? 0 : w * w * (3 - 2 * w);
    var skin = w * ss(0.02, 0.07, ch), boost = Math.max(1 + v * (v >= 0 ? 2 : 1) * weak * (1 - 0.8 * skin), 0); q[1] *= boost; q[2] *= boost; return toS(gamut(unoklab(q)));
  }
  function fade(c, v) { if (!v) return c; var bl = v * 0.22, wd = v * 0.08, r = c.map(function (x) { return bl + (1 - bl - wd) * x; }), rl = lum(r); return r.map(function (x) { return clamp(x + (rl - x) * v * 0.18, 0, 1); }); }
  function dehaze(c, v) {
    if (!v) return c;
    if (v > 0) { var dk = Math.min(c[0], c[1], c[2]), A = [0.95, 0.96, 0.97], t = Math.max(1 - 0.35 * dk, 0.55), r = c.map(function (x, i) { var d = (x - A[i]) / t + A[i]; return x + (d - x) * v; }), rl = lum(r); return gamut(r.map(function (x) { return rl + (x - rl) * (1 + v * 0.15); })); }
    var hz = [0.75, 0.8, 0.9], l = lum(c), mx = Math.max(c[0], c[1], c[2]), mn = Math.min(c[0], c[1], c[2]), st = mx > 0.001 ? (mx - mn) / mx : 0, mk = (1 - st * 0.5) * ss(0.05, 0.5, l);
    return c.map(function (x, i) { return clamp(x + (hz[i] - x) * (-v * mk), 0, 1); });
  }
  function hue2rgb(h) { return [clamp(Math.abs(h * 6 - 3) - 1, 0, 1), clamp(2 - Math.abs(h * 6 - 2), 0, 1), clamp(2 - Math.abs(h * 6 - 4), 0, 1)]; }
  function splitDir(h) { var q = oklab(toLin(hue2rgb(h / 360))), n = Math.max(Math.hypot(q[1], q[2]), 0.0001); return [0, q[1] / n, q[2] / n]; }
  function splitTone(c, fx) {
    if (!fx.spSA && !fx.spHA && !fx.spMA) return c;
    var q = oklab(toLin(c)), cr = 0.5 + (fx.spBal || 0) * 0.3, sm = 1 - ss(cr - 0.2, cr + 0.1, q[0]), hm = ss(cr - 0.1, cr + 0.2, q[0]), mm = clamp(1 - sm - hm, 0, 1), room = ss(0, 0.12, q[0]) * (1 - ss(0.92, 1, q[0]));
    [[fx.spSH, fx.spSA, sm], [fx.spMH, fx.spMA, mm], [fx.spHH, fx.spHA, hm]].forEach(function (x) { if (!x[1]) return; var d = splitDir(x[0] || 0), k = x[1] * x[2] * 0.09 * room; q[1] += d[1] * k; q[2] += d[2] * k; });
    return toS(gamut(unoklab(q)));
  }
  var HC = [29.2, 52.8, 109.8, 142.5, 194.8, 264.1, 307.0, 349.7], HG = [23.6, 57.0, 32.7, 52.3, 69.3, 42.9, 42.7, 39.5];
  function okBand(h, ce, below, above) { var d = h - ce; if (d > 180) d -= 360; if (d < -180) d += 360; var w = 1 - Math.abs(d) / (d < 0 ? below : above); return w <= 0 ? 0 : w * w * (3 - 2 * w); }
  function hsl(c, fx) {
    var H = fx.hsl; if (!H || !H.some(function (v) { return v; })) return c;
    var q = oklab(toLin(c)), ch = Math.hypot(q[1], q[2]), cw = ss(0.012, 0.06, ch); if (cw <= 0) return c;
    var hue = Math.atan2(q[2], q[1]) * 57.29577951; if (hue < 0) hue += 360;
    var hs = 0, sS = 0, lS = 0, ws = 0, below = HG[7], R = fx.hslR || [];
    for (var i = 0; i < 8; i++) { var sp = Math.pow(3, R[i] || 0), w = okBand(hue, HC[i], below * sp, HG[i] * sp); below = HG[i]; ws += w; hs += (H[i * 3] || 0) * w; sS += (H[i * 3 + 1] || 0) * w; lS += (H[i * 3 + 2] || 0) * w; }
    var k = cw / Math.max(ws, 1); hs *= k; sS *= k; lS *= k;
    var an = hs * 30 * 0.01745329252, cs = Math.cos(an), sn = Math.sin(an), a2 = q[1] * cs - q[2] * sn, b2 = q[1] * sn + q[2] * cs, sat2 = Math.max(1 + sS, 0);
    return toS(gamut(unoklab([Math.min(q[0] * Math.pow(2, lS / 3), 1), a2 * sat2, b2 * sat2])));
  }
  // one pixel through the app's order (applyAllEffects, then applyHSL): white balance -> filter -> exposure -> tone curve -> dehaze -> saturation -> vibrance -> split toning -> fade -> HSL
  VE.grade = function (c, fx) {
    if (fx.warmth || fx.tint) c = toS(gamut(wb(toLin(c), fx.warmth, fx.tint)));
    if (fx.filter > 0) c = mixv(c, filter(c, fx.filter), fx.intensity);
    if (fx.exposure) c = toS(exposure(toLin(c), fx.exposure).map(function (v) { return clamp(v, 0, 1); }));
    c = tone(c, fx.blacks, fx.shadows, fx.highlights, fx.whites, fx.contrast);
    c = dehaze(c, fx.dehaze || 0);
    c = sat(c, fx.saturation); c = vibrance(c, fx.vibrance); c = splitTone(c, fx); c = fade(c, fx.fade); c = hsl(c.map(function (v) { return clamp(v, 0, 1); }), fx);
    return [clamp(c[0], 0, 1), clamp(c[1], 0, 1), clamp(c[2], 0, 1)];
  };
  var COLORK = ['filter', 'intensity', 'exposure', 'contrast', 'saturation', 'warmth', 'tint', 'highlights', 'shadows', 'fade', 'vibrance', 'whites', 'blacks', 'dehaze', 'spSA', 'spHA', 'spMA'];
  VE.fxKey = function (fx) {
    var k = COLORK.map(function (k) { return k === 'intensity' && !fx.filter ? 1 : fx[k] || 0; }).join(',');
    if (VE.fxHasSplit(fx)) k += '|' + [fx.spSH, fx.spHH, fx.spMH, fx.spBal].map(function (v) { return v || 0; }).join(',');
    if (VE.fxHasHsl(fx)) k += '|' + fx.hsl.join(',') + '|' + (fx.hslR || []).join(',');
    return k;
  };
  var IDKEY = VE.fxKey(VE.FX0);
  VE.fxHasColor = function (fx) { return VE.fxKey(fx) !== IDKEY; };
  VE.fxAny = function (fx) { return VE.fxHasColor(fx) || fx.sharpness > 0 || fx.vignette > 0 || fx.grain > 0; };
  VE.fxAdjusted = function (fx) { return VE.ADJ.some(function (a) { return a[2] && fx[a[0]]; }) || VE.fxHasHsl(fx) || VE.fxHasSplit(fx) || VE.fxHasVig(fx); };
  var lutCache = {};
  VE.lut = function (fx) {   // Float32Array, r fastest, then g, then b
    var key = VE.fxKey(fx), L = lutCache[key]; if (L) return L;
    L = new Float32Array(N * N * N * 3); var i = 0;
    for (var b = 0; b < N; b++) for (var gg = 0; gg < N; gg++) for (var r = 0; r < N; r++) { var o = VE.grade([r / (N - 1), gg / (N - 1), b / (N - 1)], fx); L[i++] = o[0]; L[i++] = o[1]; L[i++] = o[2]; }
    var keys = Object.keys(lutCache); if (keys.length > 24) delete lutCache[keys[0]];
    return (lutCache[key] = L);
  };
  VE.cube = function (fx) { var L = VE.lut(fx), s = ['LUT_3D_SIZE ' + N]; for (var i = 0; i < L.length; i += 3) s.push(L[i].toFixed(5) + ' ' + L[i + 1].toFixed(5) + ' ' + L[i + 2].toFixed(5)); return s.join('\n') + '\n'; };

  // ── GPU pass: LUT + sharpness ──
  var gc = null, gl = null, prog = null, tex = null, lutTex = null, lutKey = null;
  function init() {
    if (gc) return !!gl; gc = document.createElement('canvas');
    gl = gc.getContext('webgl', { premultipliedAlpha: false, preserveDrawingBuffer: true }); if (!gl) return false;
    function sh(t, s) { var o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, 'attribute vec2 p;varying vec2 uv;void main(){uv=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}'));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, 'precision highp float;varying vec2 uv;uniform sampler2D src,lut;uniform vec2 px,srcSize;uniform float sharp,useLut,grain,seed;' +
      'vec3 look(vec3 c){if(useLut<.5)return c;float N=33.;vec3 q=clamp(c,0.,1.)*(N-1.);float b0=floor(q.b),b1=min(b0+1.,N-1.),f=q.b-b0;' +
      'vec2 a=vec2((b0*N+q.r+.5)/(N*N),(q.g+.5)/N),b=vec2((b1*N+q.r+.5)/(N*N),(q.g+.5)/N);return mix(texture2D(lut,a).rgb,texture2D(lut,b).rgb,f);}' +
      'void main(){vec4 c=texture2D(src,uv);vec3 o=look(c.rgb);if(sharp>0.){vec3 n=(texture2D(src,uv+vec2(px.x,0.)).rgb+texture2D(src,uv-vec2(px.x,0.)).rgb+texture2D(src,uv+vec2(0.,px.y)).rgb+texture2D(src,uv-vec2(0.,px.y)).rgb)*.25;' +
      'o=clamp(o+(c.rgb-n)*sharp*2.,0.,1.);}' +
      'if(grain>0.){vec2 p=uv*srcSize;vec2 gx=fract(p*vec2(0.0113,0.0217)+seed);vec2 gy=fract(p*vec2(0.00731,0.00419)-seed*0.37);float nz=fract(sin(dot(gx,vec2(12.9898,78.233))+dot(gy,vec2(39.3467,11.1357)))*437.5453)*2.0-1.0;float gl2=dot(o,vec3(0.2126,0.7152,0.0722));float mm=0.5+(1.0-abs(gl2*2.0-1.0))*0.5;o=clamp(o+vec3(nz*grain*0.15*mm),0.,1.);}' +
      'gl_FragColor=vec4(o,c.a);}'));
    gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { gl = null; return false; }
    gl.useProgram(prog);
    var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    function mk(unit) { var t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(function (w) { gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE); }); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); return t; }
    tex = mk(0); lutTex = mk(1); gl.uniform1i(gl.getUniformLocation(prog, 'src'), 0); gl.uniform1i(gl.getUniformLocation(prog, 'lut'), 1);
    return true;
  }
  // returns a canvas with the graded frame (or the source itself when there is nothing to do)
  VE.fxFrame = function (src, sw, sh, fx, maxSide, seed) {   // seed: the frame's number, so grain is new on every frame and the same in preview and export
    var col = VE.fxHasColor(fx); if (!col && !(fx.sharpness > 0) && !(fx.grain > 0)) return src; if (!init()) return src;
    var k = Math.min(1, (maxSide || 1280) / Math.max(sw, sh)), w = Math.max(2, Math.round(sw * k)), h = Math.max(2, Math.round(sh * k));
    if (gc.width !== w || gc.height !== h) { gc.width = w; gc.height = h; } gl.viewport(0, 0, w, h);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); } catch (e) { return src; }
    var key = col ? VE.fxKey(fx) : '';
    if (col && key !== lutKey) {
      var L = VE.lut(fx), d = new Uint8Array(N * N * N * 4), i = 0, j = 0;
      for (var b = 0; b < N; b++) for (var gg = 0; gg < N; gg++) for (var r = 0; r < N; r++) { j = (gg * N * N + b * N + r) * 4; d[j] = L[i++] * 255 + 0.5; d[j + 1] = L[i++] * 255 + 0.5; d[j + 2] = L[i++] * 255 + 0.5; d[j + 3] = 255; }
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, lutTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N * N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); lutKey = key;
    }
    gl.uniform1f(gl.getUniformLocation(prog, 'useLut'), col ? 1 : 0); gl.uniform1f(gl.getUniformLocation(prog, 'sharp'), fx.sharpness || 0); gl.uniform1f(gl.getUniformLocation(prog, 'grain'), fx.grain || 0); gl.uniform1f(gl.getUniformLocation(prog, 'seed'), ((seed || 0) % 977) * 0.1031); gl.uniform2f(gl.getUniformLocation(prog, 'srcSize'), sw, sh); gl.uniform2f(gl.getUniformLocation(prog, 'px'), 1 / w, 1 / h);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); return gc;
  };
  // vignette as a black overlay with alpha (the same picture is used by the export): linear-light
  // multiply by k = 1 - v*f^2 is shown as alpha 1 - k^(1/2.2) over the graded frame
  var vigCache = {};
  VE.vignette = function (v, aspect, fx) {   // fx: feather / roundness / midpoint (applyVignette)
    var fe = fx && fx.vigF != null ? fx.vigF : 0.5, ro = fx && fx.vigR || 0, mi = fx && fx.vigM != null ? fx.vigM : 0.5, outer = 0.30 + mi * 0.50, inner = Math.max(outer - Math.max(fe, 0.02), 0);
    var key = v.toFixed(3) + '|' + aspect.toFixed(3) + '|' + fe + '|' + ro + '|' + mi, c = vigCache[key]; if (c) return c;
    var w = aspect >= 1 ? 256 : Math.max(16, Math.round(256 * aspect)), h = aspect >= 1 ? Math.max(16, Math.round(256 / aspect)) : 256;
    c = document.createElement('canvas'); c.width = w; c.height = h; var x = c.getContext('2d'), im = x.createImageData(w, h), e = 0.35 * (1 - ro), p = Math.pow(aspect, e);
    for (var yy = 0; yy < h; yy++) for (var xx = 0; xx < w; xx++) {
      var cx = (xx + 0.5) / w - 0.5, cy = (yy + 0.5) / h - 0.5; if (aspect >= 1) cx *= p; else cy /= Math.max(p, 0.001);
      var f = ss(inner, outer, Math.hypot(cx, cy)), k = 1 - v * f * f; im.data[(yy * w + xx) * 4 + 3] = Math.round((1 - Math.pow(Math.max(k, 0), 1 / 2.2)) * 255);
    }
    x.putImageData(im, 0, 0); var ks = Object.keys(vigCache); if (ks.length > 12) delete vigCache[ks[0]];
    return (vigCache[key] = c);
  };
  // ── transitions drawn by the app's own fragment shaders (CompositorRenderer.kt: HEART / OPEN / CLOSE / SPIN / FLIP) ──
  var tc = null, tg = null, tprog = {}, ttex = [];
  var TPRE = 'precision highp float;varying vec2 vTexCoord;uniform sampler2D uTexA;uniform sampler2D uTexB;uniform float uProgress;uniform vec2 uDirection;';
  var TSH = {
    heart: 'void main(){vec4 a=texture2D(uTexA,vTexCoord);vec4 b=texture2D(uTexB,vTexCoord);float ar=uDirection.y;float scale=max(uProgress*3.0,0.001);vec2 p=(vTexCoord-0.5);p.x*=ar;p=p/scale*3.0;p.y=-p.y;float x2=p.x*p.x;float y2=p.y*p.y;float v=x2+y2-1.0;float d=v*v*v-x2*y2*p.y;float mask=step(d,0.0);gl_FragColor=mix(a,b,mask);}',
    open: 'void main(){float halfProg=uProgress*0.5;float coord=(uDirection.y>0.5)?vTexCoord.y:vTexCoord.x;float leftEdge=0.5-halfProg;float rightEdge=0.5+halfProg;if(coord<leftEdge){vec2 offset=(uDirection.y>0.5)?vec2(0.0,halfProg):vec2(halfProg,0.0);gl_FragColor=texture2D(uTexA,vTexCoord+offset);}else if(coord>rightEdge){vec2 offset=(uDirection.y>0.5)?vec2(0.0,-halfProg):vec2(-halfProg,0.0);gl_FragColor=texture2D(uTexA,vTexCoord+offset);}else{if(uDirection.x>0.5){float scaleB=max(uProgress,0.01);vec2 uvB=(vTexCoord-0.5)/scaleB+0.5;if(uvB.x>=0.0&&uvB.x<=1.0&&uvB.y>=0.0&&uvB.y<=1.0){gl_FragColor=texture2D(uTexB,uvB);}else{gl_FragColor=vec4(0.0,0.0,0.0,1.0);}}else{gl_FragColor=texture2D(uTexB,vTexCoord);}}}',
    close: 'void main(){float halfProg=uProgress*0.5;float coord=(uDirection.y>0.5)?vTexCoord.y:vTexCoord.x;if(coord<halfProg){vec2 offset=(uDirection.y>0.5)?vec2(0.0,0.5-halfProg):vec2(0.5-halfProg,0.0);gl_FragColor=texture2D(uTexB,vTexCoord+offset);}else if(coord>1.0-halfProg){vec2 offset=(uDirection.y>0.5)?vec2(0.0,halfProg-0.5):vec2(halfProg-0.5,0.0);gl_FragColor=texture2D(uTexB,vTexCoord+offset);}else{if(uDirection.x>0.5){float scaleA=max(1.0-uProgress,0.01);vec2 uvA=(vTexCoord-0.5)/scaleA+0.5;if(uvA.x>=0.0&&uvA.x<=1.0&&uvA.y>=0.0&&uvA.y<=1.0){gl_FragColor=texture2D(uTexA,uvA);}else{gl_FragColor=vec4(0.0,0.0,0.0,1.0);}}else{gl_FragColor=texture2D(uTexA,vTexCoord);}}}',
    spin: 'void main(){float p=uProgress;float sgn=uDirection.x;float angle=p*6.28318*sgn;bool useA=(p<0.5);vec4 color=vec4(0.0);float totalWeight=0.0;float blurSpread=0.18;for(int i=0;i<9;i++){float t=float(i)/8.0-0.5;float a=angle+t*blurSpread;float ca=cos(a);float sa=sin(a);vec2 uv=vec2(ca*(vTexCoord.x-0.5)+sa*(vTexCoord.y-0.5),-sa*(vTexCoord.x-0.5)+ca*(vTexCoord.y-0.5))+0.5;float w=1.0-2.0*abs(t);if(uv.x>=0.0&&uv.x<=1.0&&uv.y>=0.0&&uv.y<=1.0){if(useA){color+=texture2D(uTexA,uv)*w;}else{color+=texture2D(uTexB,uv)*w;}totalWeight+=w;}}if(totalWeight>0.0){color/=totalWeight;}gl_FragColor=vec4(color.rgb,1.0);}',
    flip: 'void main(){float p=uProgress;float scale=abs(cos(p*3.14159265));if(scale<0.02){gl_FragColor=vec4(0.0,0.0,0.0,1.0);return;}vec2 uv=vTexCoord;uv.x=0.5+(uv.x-0.5)/scale;if(uv.x<0.0||uv.x>1.0){gl_FragColor=vec4(0.0,0.0,0.0,1.0);return;}if(p<0.5){gl_FragColor=texture2D(uTexA,uv);}else{gl_FragColor=texture2D(uTexB,uv);}}'
  };
  // key -> [shader, direction.x, direction.y]; direction.y of the heart is the picture's aspect
  VE.GLTRANS = { heart: ['heart', 0, 0], vertopen: ['open', 1, 0], openhor2: ['open', 0, 0], horzopen: ['open', 0, 1], openvert2: ['open', 1, 1], vertclose: ['close', 0, 0], closehor2: ['close', 1, 0], horzclose: ['close', 0, 1], closevert2: ['close', 1, 1], flip: ['flip', 0, 0], spincw: ['spin', 1, 0], spinccw: ['spin', -1, 0] };
  VE.glTransition = function (A, B, W, H, type, p) {   // returns a canvas with the frame, or null when WebGL is not there
    var d = VE.GLTRANS[type]; if (!d) return null;
    if (!tc) {
      tc = document.createElement('canvas'); tg = tc.getContext('webgl', { premultipliedAlpha: false, preserveDrawingBuffer: true, alpha: false }); if (!tg) return null;
      var buf = tg.createBuffer(); tg.bindBuffer(tg.ARRAY_BUFFER, buf); tg.bufferData(tg.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), tg.STATIC_DRAW);
      for (var u = 0; u < 2; u++) { var t = tg.createTexture(); tg.activeTexture(tg.TEXTURE0 + u); tg.bindTexture(tg.TEXTURE_2D, t); [tg.TEXTURE_WRAP_S, tg.TEXTURE_WRAP_T].forEach(function (w) { tg.texParameteri(tg.TEXTURE_2D, w, tg.CLAMP_TO_EDGE); }); tg.texParameteri(tg.TEXTURE_2D, tg.TEXTURE_MIN_FILTER, tg.LINEAR); tg.texParameteri(tg.TEXTURE_2D, tg.TEXTURE_MAG_FILTER, tg.LINEAR); ttex.push(t); }
    }
    if (!tg) return null;
    var pr = tprog[d[0]];
    if (pr === undefined) {
      var sh = function (ty, src) { var o = tg.createShader(ty); tg.shaderSource(o, src); tg.compileShader(o); return o; };
      pr = tg.createProgram(); tg.attachShader(pr, sh(tg.VERTEX_SHADER, 'attribute vec2 p;varying vec2 vTexCoord;void main(){vTexCoord=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}')); tg.attachShader(pr, sh(tg.FRAGMENT_SHADER, TPRE + TSH[d[0]])); tg.bindAttribLocation(pr, 0, 'p'); tg.linkProgram(pr);
      if (!tg.getProgramParameter(pr, tg.LINK_STATUS)) pr = null; tprog[d[0]] = pr;
    }
    if (!pr) return null;
    if (tc.width !== W || tc.height !== H) { tc.width = W; tc.height = H; } tg.viewport(0, 0, W, H); tg.useProgram(pr);
    tg.enableVertexAttribArray(0); tg.vertexAttribPointer(0, 2, tg.FLOAT, false, 0, 0);
    try { tg.activeTexture(tg.TEXTURE0); tg.bindTexture(tg.TEXTURE_2D, ttex[0]); tg.texImage2D(tg.TEXTURE_2D, 0, tg.RGBA, tg.RGBA, tg.UNSIGNED_BYTE, A); tg.activeTexture(tg.TEXTURE1); tg.bindTexture(tg.TEXTURE_2D, ttex[1]); tg.texImage2D(tg.TEXTURE_2D, 0, tg.RGBA, tg.RGBA, tg.UNSIGNED_BYTE, B); } catch (e) { return null; }
    tg.uniform1i(tg.getUniformLocation(pr, 'uTexA'), 0); tg.uniform1i(tg.getUniformLocation(pr, 'uTexB'), 1); tg.uniform1f(tg.getUniformLocation(pr, 'uProgress'), p);
    tg.uniform2f(tg.getUniformLocation(pr, 'uDirection'), d[1], d[0] === 'heart' ? W / H : d[2]);
    tg.drawArrays(tg.TRIANGLE_STRIP, 0, 4); return tc;
  };
  // ── masks: the app's coverage function (CompositorRenderer.kt MASK_FUNCTIONS = MaskGeometry in clip_mask.dart), as an alpha picture ──
  VE.MASKS = [['', 'None'], ['linear', 'Linear'], ['mirror', 'Mirror'], ['rectangle', 'Rectangle'], ['circle', 'Circle'], ['heart', 'Heart'], ['star', 'Star']];
  VE.MASK0 = { type: '', cx: 0.5, cy: 0.5, w: 0.5, h: 0.5, radius: 0, feather: 0, rot: 0 };   // rot in degrees
  var mc = null, mg = null, mprog = null, mcache = {};
  var MSH = 'precision highp float;varying vec2 vTexCoord;uniform int uMaskType;uniform vec2 uMaskCenter;uniform vec2 uMaskSize;uniform float uMaskCornerRadius;uniform float uMaskFeather;uniform float uMaskRotation;uniform float uMaskFrameAspect;' +
    'float maskDot2(vec2 v){return dot(v,v);}' +
    'float maskSdHeart(vec2 p){p.x=abs(p.x);if(p.y+p.x>1.0)return sqrt(maskDot2(p-vec2(0.25,0.75)))-0.35355339;float m=0.5*max(p.x+p.y,0.0);return sqrt(min(maskDot2(p-vec2(0.0,1.0)),maskDot2(p-vec2(m,m))))*sign(p.x-p.y);}' +
    'float maskSdStar5(vec2 p,float r,float rf){const vec2 k1=vec2(0.809016994375,-0.587785252292);const vec2 k2=vec2(-0.809016994375,-0.587785252292);p.x=abs(p.x);p-=2.0*max(dot(k1,p),0.0)*k1;p-=2.0*max(dot(k2,p),0.0)*k2;p.x=abs(p.x);p.y-=r;vec2 ba=rf*vec2(0.587785252292,0.809016994375)-vec2(0.0,1.0);float h=clamp(dot(p,ba)/dot(ba,ba),0.0,r);return length(p-ba*h)*sign(p.y*ba.x-p.x*ba.y);}' +
    'float maskCoverage(vec2 uv){if(uMaskType==0)return 1.0;vec2 p=vec2((uv.x-uMaskCenter.x)*uMaskFrameAspect,uv.y-uMaskCenter.y);if(uMaskRotation!=0.0){float cs=cos(-uMaskRotation);float sn=sin(-uMaskRotation);p=vec2(p.x*cs-p.y*sn,p.x*sn+p.y*cs);}' +
    'vec2 b=max(vec2(uMaskSize.x*0.5*uMaskFrameAspect,uMaskSize.y*0.5),vec2(0.0001));float d;if(uMaskType==1){d=p.y;}else if(uMaskType==2){d=abs(p.y)-b.y;}else if(uMaskType==3){float r=uMaskCornerRadius*min(b.x,b.y);vec2 q=abs(p)-b+vec2(r);d=length(max(q,vec2(0.0)))+min(max(q.x,q.y),0.0)-r;}' +
    'else if(uMaskType==4){d=(length(p/b)-1.0)*min(b.x,b.y);}else if(uMaskType==5){vec2 q=p/b;vec2 hp=vec2(q.x*0.60355339,(1.0-q.y)*0.55177669);d=maskSdHeart(hp)*min(b.x/0.60355339,b.y/0.55177669);}' +
    'else{vec2 q=p/b;vec2 sp=vec2(q.x*0.95105652,-q.y*0.90450850+0.09549150);d=maskSdStar5(sp,1.0,0.5)*min(b.x/0.95105652,b.y/0.90450850);}float f=max(uMaskFeather*0.5,0.0015);return 1.0-smoothstep(-f,f,d);}' +
    'void main(){gl_FragColor=vec4(1.0,1.0,1.0,maskCoverage(vTexCoord));}';
  VE.maskOn = function (it) { return !!(it && it.mask && it.mask.type); };
  VE.maskCanvas = function (m, w, h) {   // white picture whose alpha is the visible part; w x h = the item's drawn size
    var k = Math.min(1, 1024 / Math.max(w, h)), W = Math.max(2, Math.round(w * k)), H = Math.max(2, Math.round(h * k)), ti = 0; VE.MASKS.forEach(function (x, i) { if (x[0] === m.type) ti = i; });
    var key = [ti, m.cx, m.cy, m.w, m.h, m.radius, m.feather, m.rot, W, H].join(','), c = mcache[key]; if (c) return c;
    if (!mc) {
      mc = document.createElement('canvas'); mg = mc.getContext('webgl', { premultipliedAlpha: false, preserveDrawingBuffer: true, alpha: true }); if (!mg) return null;
      var sh = function (ty, src) { var o = mg.createShader(ty); mg.shaderSource(o, src); mg.compileShader(o); return o; };
      mprog = mg.createProgram(); mg.attachShader(mprog, sh(mg.VERTEX_SHADER, 'attribute vec2 p;varying vec2 vTexCoord;void main(){vTexCoord=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}')); mg.attachShader(mprog, sh(mg.FRAGMENT_SHADER, MSH)); mg.linkProgram(mprog);
      if (!mg.getProgramParameter(mprog, mg.LINK_STATUS)) { mg = null; return null; }
      mg.useProgram(mprog); var buf = mg.createBuffer(); mg.bindBuffer(mg.ARRAY_BUFFER, buf); mg.bufferData(mg.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), mg.STATIC_DRAW);
      var loc = mg.getAttribLocation(mprog, 'p'); mg.enableVertexAttribArray(loc); mg.vertexAttribPointer(loc, 2, mg.FLOAT, false, 0, 0);
    }
    if (!mg) return null;
    mc.width = W; mc.height = H; mg.viewport(0, 0, W, H); var U = function (n) { return mg.getUniformLocation(mprog, n); };
    mg.uniform1i(U('uMaskType'), ti); mg.uniform2f(U('uMaskCenter'), m.cx, m.cy); mg.uniform2f(U('uMaskSize'), m.w, m.h); mg.uniform1f(U('uMaskCornerRadius'), m.radius); mg.uniform1f(U('uMaskFeather'), m.feather); mg.uniform1f(U('uMaskRotation'), m.rot * Math.PI / 180); mg.uniform1f(U('uMaskFrameAspect'), w / h);
    mg.clearColor(0, 0, 0, 0); mg.clear(mg.COLOR_BUFFER_BIT); mg.drawArrays(mg.TRIANGLE_STRIP, 0, 4);
    c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').drawImage(mc, 0, 0);
    var ks = Object.keys(mcache); if (ks.length > 16) delete mcache[ks[0]];
    return (mcache[key] = c);
  };
})();
