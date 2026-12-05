// Colour pipeline: a JS port of the app's shader (CompositorRenderer.kt: applyAllEffects) baked into a
// 33^3 LUT. The preview applies the LUT on the GPU, the export hands the same LUT to ffmpeg (lut3d),
// so both show the same colours.
(function () {
  var VE = window.VE; if (!VE) return;
  var N = 33, LW = [0.2126, 0.7152, 0.0722];
  VE.FILTERS = ['None', 'Warm', 'Cool', 'Vintage', 'B&W', 'Sepia', 'Vivid', 'Dramatic', 'Fade', 'Chrome', 'Noir', 'Tonal', 'Mono', 'Silver', 'Invert'];
  // strip order of the Adjust panel (sub-panels HSL / Vig Shape / Split Tone, Dehaze and Grain are not ported)
  VE.ADJ = [['exposure', 'Exposure', 2, 'exposure'], ['contrast', 'Contrast', 2, 'contrast'], ['saturation', 'Saturation', 2, 'water_drop'], ['warmth', 'Warmth', 2, 'device_thermostat'], ['tint', 'Tint', 2, 'palette'],
    ['sharpness', 'Sharpness', 1, 'change_history'], ['vignette', 'Vignette', 1, 'vignette'], ['highlights', 'Highlights', 2, 'wb_sunny'], ['shadows', 'Shadows', 2, 'tonality'], ['fade', 'Fade', 1, 'blur_on'],
    ['vibrance', 'Vibrance', 2, 'colorize'], ['whites', 'Whites', 2, 'brightness_high'], ['blacks', 'Blacks', 2, 'brightness_low']];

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
  // one pixel through the app's order: white balance -> filter -> exposure -> tone curve -> saturation -> vibrance -> fade
  VE.grade = function (c, fx) {
    if (fx.warmth || fx.tint) c = toS(gamut(wb(toLin(c), fx.warmth, fx.tint)));
    if (fx.filter > 0) c = mixv(c, filter(c, fx.filter), fx.intensity);
    if (fx.exposure) c = toS(exposure(toLin(c), fx.exposure).map(function (v) { return clamp(v, 0, 1); }));
    c = tone(c, fx.blacks, fx.shadows, fx.highlights, fx.whites, fx.contrast);
    c = sat(c, fx.saturation); c = vibrance(c, fx.vibrance); c = fade(c, fx.fade);
    return [clamp(c[0], 0, 1), clamp(c[1], 0, 1), clamp(c[2], 0, 1)];
  };
  var COLORK = ['filter', 'intensity', 'exposure', 'contrast', 'saturation', 'warmth', 'tint', 'highlights', 'shadows', 'fade', 'vibrance', 'whites', 'blacks'];
  VE.fxKey = function (fx) { return COLORK.map(function (k) { return k === 'intensity' && !fx.filter ? 1 : fx[k] || 0; }).join(','); };
  var IDKEY = VE.fxKey(VE.FX0);
  VE.fxHasColor = function (fx) { return VE.fxKey(fx) !== IDKEY; };
  VE.fxAny = function (fx) { return VE.fxHasColor(fx) || fx.sharpness > 0 || fx.vignette > 0; };
  VE.fxAdjusted = function (fx) { return VE.ADJ.some(function (a) { return fx[a[0]]; }); };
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
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, 'precision highp float;varying vec2 uv;uniform sampler2D src,lut;uniform vec2 px;uniform float sharp,useLut;' +
      'vec3 look(vec3 c){if(useLut<.5)return c;float N=33.;vec3 q=clamp(c,0.,1.)*(N-1.);float b0=floor(q.b),b1=min(b0+1.,N-1.),f=q.b-b0;' +
      'vec2 a=vec2((b0*N+q.r+.5)/(N*N),(q.g+.5)/N),b=vec2((b1*N+q.r+.5)/(N*N),(q.g+.5)/N);return mix(texture2D(lut,a).rgb,texture2D(lut,b).rgb,f);}' +
      'void main(){vec4 c=texture2D(src,uv);vec3 o=look(c.rgb);if(sharp>0.){vec3 n=(texture2D(src,uv+vec2(px.x,0.)).rgb+texture2D(src,uv-vec2(px.x,0.)).rgb+texture2D(src,uv+vec2(0.,px.y)).rgb+texture2D(src,uv-vec2(0.,px.y)).rgb)*.25;' +
      'o=clamp(o+(c.rgb-n)*sharp*2.,0.,1.);}gl_FragColor=vec4(o,c.a);}'));
    gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { gl = null; return false; }
    gl.useProgram(prog);
    var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    function mk(unit) { var t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(function (w) { gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE); }); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); return t; }
    tex = mk(0); lutTex = mk(1); gl.uniform1i(gl.getUniformLocation(prog, 'src'), 0); gl.uniform1i(gl.getUniformLocation(prog, 'lut'), 1);
    return true;
  }
  // returns a canvas with the graded frame (or the source itself when there is nothing to do)
  VE.fxFrame = function (src, sw, sh, fx, maxSide) {
    var col = VE.fxHasColor(fx); if (!col && !(fx.sharpness > 0)) return src; if (!init()) return src;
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
    gl.uniform1f(gl.getUniformLocation(prog, 'useLut'), col ? 1 : 0); gl.uniform1f(gl.getUniformLocation(prog, 'sharp'), fx.sharpness || 0); gl.uniform2f(gl.getUniformLocation(prog, 'px'), 1 / w, 1 / h);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); return gc;
  };
  // vignette as a black overlay with alpha (the same picture is used by the export): linear-light
  // multiply by k = 1 - v*f^2 is shown as alpha 1 - k^(1/2.2) over the graded frame
  var vigCache = {};
  VE.vignette = function (v, aspect) {
    var key = v.toFixed(3) + '|' + aspect.toFixed(3), c = vigCache[key]; if (c) return c;
    var w = aspect >= 1 ? 256 : Math.max(16, Math.round(256 * aspect)), h = aspect >= 1 ? Math.max(16, Math.round(256 / aspect)) : 256;
    c = document.createElement('canvas'); c.width = w; c.height = h; var x = c.getContext('2d'), im = x.createImageData(w, h), e = 0.35, p = Math.pow(aspect, e);
    for (var yy = 0; yy < h; yy++) for (var xx = 0; xx < w; xx++) {
      var cx = (xx + 0.5) / w - 0.5, cy = (yy + 0.5) / h - 0.5; if (aspect >= 1) cx *= p; else cy /= Math.max(p, 0.001);
      var f = ss(0.05, 0.55, Math.hypot(cx, cy)), k = 1 - v * f * f; im.data[(yy * w + xx) * 4 + 3] = Math.round((1 - Math.pow(Math.max(k, 0), 1 / 2.2)) * 255);
    }
    x.putImageData(im, 0, 0); var ks = Object.keys(vigCache); if (ks.length > 12) delete vigCache[ks[0]];
    return (vigCache[key] = c);
  };
})();
