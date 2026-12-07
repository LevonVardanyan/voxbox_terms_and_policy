// Export: settings screen, Pro check, and the render itself with ffmpeg (WebAssembly, in the browser).
// Every clip becomes one WxH segment (crop, speed, LUT, vignette, rotation, background, opacity),
// segments are joined with concat / xfade, then overlays and text pictures go on top; all sound is
// delayed to its place and mixed.
(function () {
  var VE = window.VE; if (!VE) return;
  var st = VE.st, $ = VE.$, h = VE.h, ic = VE.ic, esc = VE.esc, scr = $('.ve-screen'), dead = false, running = null;
  var CORE = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd/';
  var RES = [['480P', 'Standard definition', 5], ['720P', 'Standard definition – the resolution used for most TikTok and Instagram videos', 10], ['1080P', 'Full HD resolution', 20]], FPS = [24, 25, 30, 50, 60];

  function show(cls, html) { scr.className = 've-screen vs-' + cls; scr.innerHTML = html; scr.hidden = false; scr.onclick = null; }
  function hide() { scr.hidden = true; scr.innerHTML = ''; scr.onclick = null; }

  // ── Export Settings ──
  VE.exportSettings = function () {
    var E = VE.P.exp; VE.pause();
    function stops(list, cur) { return '<div class="ve-stops">' + list.map(function (x) { return '<span' + (x === cur ? ' class="on"' : '') + '>' + x + '</span>'; }).join('') + '</div>'; }
    function paint() {
      var ri = RES.map(function (r) { return r[0]; }).indexOf(E.res), fi = FPS.indexOf(E.fps), secs = VE.total() / 1000, mb = ((E.mbps * 1e6 + (E.mute ? 0 : 192000)) * secs / 8 / 1048576);
      show('settings', '<div class="ve-shead"><button class="ve-x" data-c="close" aria-label="Close">' + ic('close') + '</button><b>Export Settings</b><span class="grow"></span><button class="ve-done" data-c="close">Done</button></div><div class="ve-sbody">' +
        '<div class="ve-sec"><b>Resolution</b><p>' + esc(RES[ri][1]) + '</p><input class="ve-disc" type="range" min="0" max="2" step="1" value="' + ri + '" data-s="res" aria-label="Resolution" style="--p:' + ri * 50 + '%">' + stops(['480P', '720P', '1080P'], E.res) + '</div>' +
        '<div class="ve-sec"><div class="hd"><b>Frame rate</b><span>Smoother playback</span></div><input class="ve-disc" type="range" min="0" max="4" step="1" value="' + fi + '" data-s="fps" aria-label="Frame rate" style="--p:' + fi * 25 + '%">' + stops(FPS, E.fps) + '</div>' +
        '<div class="ve-sec"><div class="hd"><b>Bitrate – ' + E.mbps + ' Mbps</b><span>Recommended: ' + RES[ri][2] + ' Mbps</span></div><p>Higher means a sharper picture and a bigger file.</p><input class="ve-disc" type="range" min="1" max="20" step="1" value="' + E.mbps + '" data-s="mbps" aria-label="Bitrate" style="--p:' + (E.mbps - 1) / 19 * 100 + '%"><div class="ve-stops"><span>1</span><span>20 Mbps</span></div></div>' +
        '<label class="ve-sw big"><span><b>Mute Audio</b><em>Remove audio from exported video</em></span><input type="checkbox" data-s="mute"' + (E.mute ? ' checked' : '') + '><i></i></label>' +
        '</div><p class="ve-est">Estimated file size: ' + (mb < 10 ? mb.toFixed(1) : mb.toFixed(1)) + ' MB</p>');
      scr.onclick = function (e) { if (e.target.closest('[data-c]')) { hide(); VE.bar(); } };
      scr.oninput = function (e) {
        var k = e.target.getAttribute('data-s'); if (!k) return; var v = +e.target.value;
        if (k === 'res') { E.res = RES[v][0]; E.mbps = RES[v][2]; } else if (k === 'fps') E.fps = FPS[v]; else if (k === 'mbps') E.mbps = v; else E.mute = e.target.checked;
        paint(); var again = scr.querySelector('[data-s="' + k + '"]'); if (again) again.focus();
      };
    }
    paint();
  };

  // ── Pro check (free to use, checked at Export) ──
  // Pro is bought on the website when the server's catalog says buying is open (pay.js); otherwise in the app.
  // Get Pro keeps the project first (it is in this browser), then opens the account page's shop.
  function payOn() {
    if (!window.vbPay) return Promise.resolve(false);
    return Promise.race([window.vbPay.catalog().then(function (c) { return !!(c && c.enabled); }, function () { return false; }), new Promise(function (ok) { setTimeout(function () { ok(false); }, 3000); })]);
  }
  payOn();   // asked once, early: the answer is ready when Export is pressed
  VE.keepThenGo = function (url) {
    var go = function () { location.href = url; };
    try { VE.flush(); } catch (e) {}
    var p; try { p = VE.store && VE.store.save ? VE.store.save() : null; } catch (e) { p = null; }
    Promise.race([Promise.resolve(p), new Promise(function (ok) { setTimeout(ok, 4000); })]).then(go, go);
  };
  VE.proDialog = function (used) {
    var list = '<ul class="ve-pro">' + used.map(function (u) { return '<li><img src="/icons/star.svg" alt="">' + esc(u) + '</li>'; }).join('') + '</ul>';
    payOn().then(function (on) {
      if (on) return VE.dialog({ title: 'This video uses Pro features', column: true, html: list + '<p>Get Pro for your VoxBox account to export with these, or go back and remove them. Your project is kept in this browser.</p>',
        buttons: [{ t: 'Get Pro', grad: 1, fn: function () { VE.keepThenGo('/account/#buy'); } }, { t: 'Get the app', href: '/#download' }, { t: 'Back to editor' }] });
      VE.dialog({ title: 'This video uses Pro features', column: true, html: list + '<p>Pro is in the VoxBox app. Get the app to export with these, or go back and remove them.</p>',
        buttons: [{ t: 'Get the app', grad: 1, href: '/#download' }, { t: 'Back to editor' }] });
    });
  };
  VE.exportStart = function () {
    VE.pause(); if (st.panelOpen) VE.closePanel();
    var used = VE.proUsed();
    if (used.length && !(window.vbPro && window.vbPro())) {
      return VE.proDialog(used);
    }
    run();
  };

  // ── helpers ──
  function ext(n, d) { var m = /\.([a-z0-9]+)$/i.exec(n || ''); return m ? m[1].toLowerCase() : d; }
  function f3(v) { return (Math.round(v * 1000) / 1000).toString(); }
  function even(v) { return Math.max(2, Math.round(v / 2) * 2); }
  function pngBytes(c) { return new Promise(function (ok) { c.toBlob(function (b) { b.arrayBuffer().then(function (ab) { ok(new Uint8Array(ab)); }); }, 'image/png'); }); }
  function hex(c) { return '0x' + c.replace('#', ''); }
  var CURVE = ['tri', 'qua', 'ipar', 'hsin', 'squ'];   // Linear, Ease In (t²), Ease Out, Smooth, Equal Power (√t)
  function atempo(sp) { var out = []; while (sp < 0.5) { out.push('atempo=0.5'); sp /= 0.5; } while (sp > 100) { out.push('atempo=100'); sp /= 100; } out.push('atempo=' + f3(sp)); return out.join(','); }

  // ── the render ──
  function build(W, H, F, hasAudio, names, is709, wins) {
    is709 = is709 || {};   // sources coded with the HD matrix are brought to the one ffmpeg uses for pictures and text (BT.601); the file is tagged so
    var P = VE.P, a = ['-hide_banner'], fl = [], files = [], idx = 0, T = VE.total() / 1000, stt = VE.starts(), ov = VE.overlaps(), aud = [], seq = 0;
    function input(args) { Array.prototype.push.apply(a, args); return idx++; }
    function mediaIn(it, len) {   // len = source ms needed
      var m = VE.media[it.mid];
      if (it.kind === 'photo') return input(['-loop', '1', '-framerate', String(F), '-t', f3(len / 1000 + 0.5), '-i', names[m.id]]);
      return input(['-ss', f3(it.a / 1000), '-t', f3((it.b - it.a) / 1000 + 0.1), '-an', '-i', names[m.id]]);
    }
    // the sound of a clip is read through an input of its own: with picture and sound taken from one input, FFmpeg can stop for good
    // when the pictures wait in a concat while the mixer waits for the sound (seen with several cuts of one file)
    function soundIn(it) {
      var cs = VE.csound && VE.csound(it); if (!cs) return '[' + input(['-ss', f3(it.a / 1000), '-t', f3((it.b - it.a) / 1000 + 0.1), '-vn', '-i', names[VE.media[it.mid].id]]) + ':a]';
      // the cleaned / isolated sound of the clip (aitools.js): its own file, which starts cs.off ms into the clip's source
      var s = (it.a - cs.off) / 1000, lead = Math.max(0, -s), i = input(['-ss', f3(Math.max(0, s)), '-t', f3(Math.max(0.05, (it.b - it.a) / 1000 + 0.1 - lead)), '-vn', '-i', names[cs.m.id]]);
      if (lead < 0.0005) return '[' + i + ':a]'; var l = 'sx' + (seq++); fl.push('[' + i + ':a]adelay=' + Math.round(lead * 1000) + ':all=1[' + l + ']'); return '[' + l + ']';
    }
    function sndId(it, m) { var cs = VE.csound && VE.csound(it); return cs ? cs.m.id : m.id; }
    function still(name, dur) { return input(['-loop', '1', '-framerate', String(F), '-t', f3(dur + 0.5), '-i', name]); }
    function J(c) { return c.length ? c.join(',') : 'null'; }
    // picture of one clip/overlay at its placed size: stream = src + chain
    function visual(it, i, main, dur) {
      var m = VE.media[it.mid], B = VE.visualBox(W, H, it, m.w, m.h, main), cr = it.crop, tf = it.tf, dw = even(B.cw * B.k), dh = even(B.ch * B.k), id = 'p' + (seq++);
      var head = [it.kind === 'photo' ? 'setpts=PTS-STARTPTS' : 'setpts=(PTS-STARTPTS)/' + f3(it.speed), 'fps=' + F];
      if (cr.l > 0.0005 || cr.t > 0.0005 || cr.r < 0.9995 || cr.b < 0.9995) head.push('crop=iw*' + f3(cr.r - cr.l) + ':ih*' + f3(cr.b - cr.t) + ':iw*' + f3(cr.l) + ':ih*' + f3(cr.t));
      var cm = is709[m.id] ? ':in_color_matrix=bt709:out_color_matrix=bt601' : '', tail = ['scale=' + dw + ':' + dh + ':flags=bilinear' + cm, 'setsar=1'];
      if (VE.fxHasColor(it.fx)) { var ln = 'lut' + (seq++) + '.cube'; files.push([ln, VE.cube(it.fx)]); tail.push('lut3d=file=' + ln); }
      if (it.fx.sharpness > 0) tail.push('unsharp=5:5:' + f3(it.fx.sharpness * 1.6) + ':5:5:0');
      var post = [];
      if (tf.rot === 90) post.push('transpose=1'); else if (tf.rot === 180) post.push('transpose=1', 'transpose=1'); else if (tf.rot === 270) post.push('transpose=2');
      if (tf.flipH) post.push('hflip'); if (tf.flipV) post.push('vflip');
      var src = '[' + i + ':v]', chain = head.concat(tail), bg = null;
      if (main && it.bgBlur > 0) {   // a blurred copy of the clip fills the canvas behind it
        var sig = VE.BLUR[it.bgBlur] * Math.min(W, H), q = 4, bw = even(W / q), bh = even(H / q);
        if (it.bgFx) fl.push(src + J(chain) + ',split[' + id + 'a][' + id + 'b]');
        else { fl.push(src + J(head) + ',split[' + id + 'r][' + id + 'b]'); fl.push('[' + id + 'r]' + J(tail) + '[' + id + 'a]'); }
        fl.push('[' + id + 'b]' + J(post.concat(['scale=' + bw + ':' + bh + ':force_original_aspect_ratio=increase:flags=bilinear' + (it.bgFx ? '' : cm), 'crop=' + bw + ':' + bh, 'gblur=sigma=' + f3(sig / q), 'scale=' + W + ':' + H + ':flags=bilinear', 'setsar=1'])) + '[' + id + 'bg]');
        bg = '[' + id + 'bg]'; src = '[' + id + 'a]'; chain = [];
      }
      if (it.fx.vignette > 0) {   // the same vignette picture as the preview, at the clip's size
        var vc = document.createElement('canvas'); vc.width = dw; vc.height = dh; vc.getContext('2d').drawImage(VE.vignette(it.fx.vignette, B.cw / B.ch, it.fx), 0, 0, dw, dh);
        var vn = 'vig' + (seq++) + '.png'; files.push([vn, vc]); var vi = still(vn, dur);
        fl.push(src + J(chain) + '[' + id + 'v]'); fl.push('[' + id + 'v][' + vi + ':v]overlay=0:0:shortest=1[' + id + 'w]'); src = '[' + id + 'w]'; chain = [];
      }
      return { src: src, chain: chain.concat(post), B: B, w: tf.rot % 180 ? dh : dw, h: tf.rot % 180 ? dw : dh, bg: bg };
    }
    function fades() { return []; }   // In/Out animations are drawn by the preview's painter (see windows)
    function fadesOld(it, dur) { var o = []; if (it.animIn) o.push('fade=t=in:st=0:d=' + f3(it.animIn.dur / 1000) + ':alpha=1'); if (it.animOut) o.push('fade=t=out:st=' + f3(dur - it.animOut.dur / 1000) + ':d=' + f3(it.animOut.dur / 1000) + ':alpha=1'); return o; }
    function sound(label, it, len, start, pitchFollows) {   // len in s on the timeline
      if (P.exp.mute) return;
      var c = ['aformat=sample_rates=44100:channel_layouts=stereo', 'asetpts=PTS-STARTPTS'], sp = it.speed || 1;
      if (sp !== 1) c.push(pitchFollows ? 'asetrate=' + Math.round(44100 * sp) + ',aresample=44100' : atempo(sp));
      c.push('atrim=0:' + f3(len)); if (it.vol !== 100) c.push('volume=' + f3(it.vol / 100));
      if (it.fadeIn > 0) c.push('afade=t=in:st=0:d=' + f3(it.fadeIn / 1000) + ':curve=' + CURVE[it.fic || 0]);
      if (it.fadeOut > 0) c.push('afade=t=out:st=' + f3(len - it.fadeOut / 1000) + ':d=' + f3(it.fadeOut / 1000) + ':curve=' + CURVE[it.foc || 0]);
      if (start > 0.0005) c.push('adelay=' + Math.round(start * 1000) + ':all=1');
      var o = 'a' + aud.length; fl.push(label + c.join(',') + '[' + o + ']'); aud.push('[' + o + ']');
    }
    // main clips -> segments
    var acc = null, accDur = 0, bgPng = null;
    if (P.bg.type === 'gradient' || (P.bg.type === 'image' && P.bg.img) || (P.bg.type === 'color' && P.bg.color !== '#000000')) { /* as a picture, so its colours take the same path as the clips */ var gc = document.createElement('canvas'); gc.width = W; gc.height = H; VE.paintBg(gc.getContext('2d'), W, H); bgPng = 'bg.png'; files.push([bgPng, gc]); }
    P.clips.forEach(function (c, k) {
      var m = VE.media[c.mid], dur = VE.dur(c) / 1000, i = mediaIn(c, VE.dur(c)), V = visual(c, i, true, dur), B = V.B, fd = fades(c, dur), seg = 'v' + k;
      var simple = !V.bg && c.opacity >= 0.999 && !fd.length && Math.abs(c.tf.x - 0.5) < 1e-4 && Math.abs(c.tf.y - 0.5) < 1e-4 && V.w >= W && V.h >= H;
      var end = ['format=yuv420p', 'setsar=1', 'tpad=stop_mode=clone:stop_duration=2', 'trim=duration=' + f3(dur), 'setpts=PTS-STARTPTS', 'settb=AVTB'];
      if (simple) fl.push(V.src + J(V.chain.concat(['crop=' + W + ':' + H], end)) + '[' + seg + ']');
      else {
        var fg = 'f' + k, bg = V.bg, fgc = V.chain.slice();
        if (c.opacity < 0.999 || fd.length) { fgc.push('format=rgba'); if (c.opacity < 0.999) fgc.push('colorchannelmixer=aa=' + f3(c.opacity)); fgc = fgc.concat(fd); }
        fl.push(V.src + J(fgc) + '[' + fg + ']');
        if (!bg) {
          if (bgPng) { var bi = still(bgPng, dur); bg = '[' + bi + ':v]'; }
          else { fl.push('color=c=' + (P.bg.type === 'color' ? hex(P.bg.color) : 'black') + ':s=' + W + 'x' + H + ':r=' + F + ':d=' + f3(dur + 0.5) + '[b' + k + ']'); bg = '[b' + k + ']'; }
        }
        fl.push(bg + '[' + fg + ']overlay=' + Math.round(B.cx - V.w / 2) + ':' + Math.round(B.cy - V.h / 2) + ':eof_action=repeat,' + J(end) + '[' + seg + ']');
      }
      if (acc == null) { acc = seg; accDur = dur; }
      else {
        var o = ov[k - 1] / 1000, x = 'x' + k;
        if (o > 0.001) { fl.push('[' + acc + '][' + seg + ']xfade=transition=' + (VE.XFADE[P.clips[k - 1].trans.type] ? P.clips[k - 1].trans.type : 'fade') + ':duration=' + f3(o) + ':offset=' + f3(accDur - o) + '[' + x + ']'); accDur += dur - o; }
        else { fl.push('[' + acc + '][' + seg + ']concat=n=2:v=1:a=0[' + x + ']'); accDur += dur; }
        acc = x;
      }
      if (m.kind === 'video' && hasAudio[m.id] && hasAudio[sndId(c, m)] && !c.detached && !P.mainMuted && c.vol > 0) sound(soundIn(c), c, dur, stt[k] / 1000, c.pitch);
    });
    if (T - accDur > 0.02 && bgPng) { var tb = still(bgPng, T - accDur + 0.1); fl.push('[' + tb + ':v]' + J(['format=yuv420p', 'setsar=1', 'trim=duration=' + f3(T - accDur + 0.1), 'setpts=PTS-STARTPTS', 'settb=AVTB']) + '[vtail]'); fl.push('[' + acc + '][vtail]concat=n=2:v=1:a=0[vpad]'); acc = 'vpad'; }   // a gradient or picture background goes on after the last clip
    else if (T - accDur > 0.02) { fl.push('[' + acc + ']tpad=stop_mode=add:stop_duration=' + f3(T - accDur + 0.1) + ':color=' + (P.bg.type === 'color' ? hex(P.bg.color) : 'black') + '[vpad]'); acc = 'vpad'; }   // content after the last clip plays over the background
    // layers: every overlay, shape and text has a depth of its own across the kinds (core.js, layers). They are laid over the video back to front,
    // in the order the preview's painter draws them.
    function putOverlay(o) {
      if (o.start >= T * 1000) return; var m = VE.media[o.mid], dur = VE.idur(o) / 1000, s = o.start / 1000;
      if (o.hidden) { if (m.kind === 'video' && hasAudio[m.id] && hasAudio[sndId(o, m)] && !o.detached && o.vol > 0) sound(soundIn(o), o, dur, s, true); return; }   // a hidden layer: no picture, its sound stays
      var i = mediaIn(o, VE.idur(o)), V = visual(o, i, false, dur), B = V.B, lab = 'o' + (seq++), ch = V.chain.slice(), w = V.w, hh = V.h;
      ch.push('format=rgba'); if (o.opacity < 0.999) ch.push('colorchannelmixer=aa=' + f3(o.opacity)); ch = ch.concat(fades(o, dur));
      if (o.rot) { var r = o.rot * Math.PI / 180, nw = even(Math.abs(w * Math.cos(r)) + Math.abs(hh * Math.sin(r))), nh = even(Math.abs(w * Math.sin(r)) + Math.abs(hh * Math.cos(r))); ch.push('rotate=' + f3(r) + ':ow=' + nw + ':oh=' + nh + ':c=black@0'); w = nw; hh = nh; }
      ch.push('trim=duration=' + f3(dur), 'setpts=PTS-STARTPTS+' + f3(s) + '/TB');
      fl.push(V.src + J(ch) + '[' + lab + ']');
      fl.push('[' + acc + '][' + lab + "]overlay=" + Math.round(B.cx - w / 2) + ':' + Math.round(B.cy - hh / 2) + ":eof_action=pass:enable='between(t," + f3(s) + ',' + f3(s + dur) + ")'[" + lab + 'm]'); acc = lab + 'm';
      if (m.kind === 'video' && hasAudio[m.id] && hasAudio[sndId(o, m)] && !o.detached && o.vol > 0) sound(soundIn(o), o, dur, s, true);
    }
    // a shape: one transparent picture
    function putShape(t) {
      if (t.start >= T * 1000) return; var tc = document.createElement('canvas'); tc.width = W; tc.height = H; VE.drawShape(tc.getContext('2d'), W, H, t, 1);
      var n = 's' + (seq++) + '.png', dur = t.dur / 1000, s = t.start / 1000; files.push([n, tc]); var i = still(n, dur), lab = 'o' + (seq++);
      fl.push('[' + i + ':v]' + ['format=rgba', 'trim=duration=' + f3(dur), 'setpts=PTS-STARTPTS+' + f3(s) + '/TB'].join(',') + '[' + lab + ']');
      fl.push('[' + acc + '][' + lab + "]overlay=0:0:eof_action=pass:enable='between(t," + f3(s) + ',' + f3(s + dur) + ")'[" + lab + 'm]'); acc = lab + 'm';
    }
    // text: transparent pictures drawn by the preview's own painter. A track with many pictures (a long set of captions, one picture per spoken
    // word when the highlight is on) is ONE input: its pictures, cut down to the part of the frame the track draws on, are listed with their
    // lengths in frames (ffconcat) and laid over the video once. A looped picture and an overlay for every word stops FFmpeg at a few hundred.
    function textSeq(items) {
      var segs = [], NF = Math.ceil(T * F - 1e-6), i;
      items.forEach(function (t) {   // frame n shows a picture when its time n/F lies inside the picture's stretch (as the preview decides it)
        var ks = VE.karSegs(t); (ks.length ? ks : [[null, 0, t.dur]]).forEach(function (g) { var f0 = Math.max(0, Math.ceil((t.start + g[1]) * F / 1000 - 1e-6)), f1 = Math.min(NF, Math.ceil((t.start + g[2]) * F / 1000 - 1e-6)); if (f1 > f0) segs.push({ t: t, hw: g[0], f0: f0, f1: f1 }); });
      });
      if (segs.length <= 4) return false;
      segs.sort(function (x, y) { return x.f0 - y.f0; });
      for (i = 1; i < segs.length; i++) if (segs[i].f0 < segs[i - 1].f1) return false;   // two texts of one track at the same time: each keeps a picture of its own
      var sc = document.createElement('canvas'); sc.width = W; sc.height = H; var g = sc.getContext('2d', { willReadFrequently: true }), x0 = W, y0 = H, x1 = -1, y1 = -1;
      segs.forEach(function (s) {   // the part of the frame these pictures touch
        g.clearRect(0, 0, W, H); VE.drawText(g, W, H, s.t, 1, s.hw); var d = new Uint32Array(g.getImageData(0, 0, W, H).data.buffer), x, y, o, hit;
        for (y = 0; y < H; y++) {
          o = y * W; hit = false;
          for (x = 0; x < x0; x++) if (d[o + x]) { x0 = x; hit = true; break; }
          for (x = W - 1; x > x1; x--) if (d[o + x]) { x1 = x; hit = true; break; }
          if (!hit && (y < y0 || y > y1)) for (x = x0; x <= x1; x++) if (d[o + x]) { hit = true; break; }
          if (hit) { if (y < y0) y0 = y; if (y > y1) y1 = y; }
        }
      });
      sc.width = sc.height = 1; if (x1 < x0 || y1 < y0) return false;
      var bx = Math.max(0, Math.floor((x0 - 2) / 2) * 2), by = Math.max(0, Math.floor((y0 - 2) / 2) * 2), bw = Math.min(W - bx, Math.ceil((x1 + 3 - bx) / 2) * 2), bh = Math.min(H - by, Math.ceil((y1 + 3 - by) / 2) * 2);
      var bc = document.createElement('canvas'), bg = null, id = 'q' + (seq++), list = 'ffconcat version 1.0\n', at = 0, gap = id + '_gap.png';
      function band(s) { return function () { if (!bg) { bc.width = bw; bc.height = bh; bg = bc.getContext('2d'); } bg.setTransform(1, 0, 0, 1, 0, 0); bg.clearRect(0, 0, bw, bh); if (s) { bg.translate(-bx, -by); VE.drawText(bg, W, H, s.t, 1, s.hw); } return bc; }; }   // painted when the file is written: one small canvas for the whole track
      function entry(n, frames) { list += 'file ' + n + '\noption framerate ' + F + '\nduration ' + (frames / F).toFixed(6) + '\n'; }   // read at the export's frame rate, so every length is a whole number of frames
      files.push([gap, band(null)]);
      segs.forEach(function (s, k) { if (s.f0 > at) entry(gap, s.f0 - at); var n = id + '_' + k + '.png'; files.push([n, band(s)]); entry(n, s.f1 - s.f0); at = s.f1; });
      list += 'file ' + gap + '\noption framerate ' + F + '\n';   // the list ends on an empty picture
      files.push([id + '.txt', list]);
      var i2 = input(['-f', 'concat', '-safe', '0', '-i', id + '.txt']), lab = 'o' + (seq++);
      fl.push('[' + i2 + ':v]fps=' + F + ',format=rgba[' + lab + ']');
      fl.push('[' + acc + '][' + lab + ']overlay=' + bx + ':' + by + ':eof_action=pass[' + lab + 'm]'); acc = lab + 'm';
      return true;
    }
    function putText(t) {
      if (t.start >= T * 1000 || !t.text.trim()) return;
      var ks = VE.karSegs(t); if (ks.length) { ks.forEach(function (g) {   // a karaoke caption: one picture per word, each shown while that word is spoken (as the app exports it)
        var s = (t.start + g[1]) / 1000, dur = (g[2] - g[1]) / 1000; if (s >= T || dur <= 0) return; var kc = document.createElement('canvas'); kc.width = W; kc.height = H; VE.drawText(kc.getContext('2d'), W, H, t, 1, g[0]);
        var n = 't' + (seq++) + '.png'; files.push([n, kc]); var i = still(n, dur), lab = 'o' + (seq++);
        fl.push('[' + i + ':v]' + ['format=rgba', 'trim=duration=' + f3(dur), 'setpts=PTS-STARTPTS+' + f3(s) + '/TB'].join(',') + '[' + lab + ']');
        fl.push('[' + acc + '][' + lab + "]overlay=0:0:eof_action=pass:enable='between(t," + f3(s) + ',' + f3(s + dur) + ")'[" + lab + 'm]'); acc = lab + 'm';
      }); return; }
      var tc = document.createElement('canvas'); tc.width = W; tc.height = H; VE.drawText(tc.getContext('2d'), W, H, t, 1);
      var n = 't' + (seq++) + '.png', dur = t.dur / 1000, s = t.start / 1000; files.push([n, tc]); var i = still(n, dur), lab = 'o' + (seq++);
      fl.push('[' + i + ':v]' + ['format=rgba'].concat(fades(t, dur)).concat(['trim=duration=' + f3(dur), 'setpts=PTS-STARTPTS+' + f3(s) + '/TB']).join(',') + '[' + lab + ']');
      fl.push('[' + acc + '][' + lab + "]overlay=0:0:eof_action=pass:enable='between(t," + f3(s) + ',' + f3(s + dur) + ")'[" + lab + 'm]'); acc = lab + 'm';
    }
    var LY = []; VE.VIS.forEach(function (k) { P[k[1]].forEach(function (tr, ti) { if (st.hidden[k[0]][ti]) return; tr.forEach(function (it) { if (!it.hidden || k[0] === 'overlay') LY.push({ it: it, type: k[0], track: ti, z: it.z == null ? 1e9 : it.z }); }); }); });
    LY.sort(function (x, y) { return x.z - y.z || VE.ZBAND[x.type] - VE.ZBAND[y.type] || y.track - x.track; });
    for (var li = 0; li < LY.length; li++) {
      var q = LY[li];
      if (q.type === 'overlay') putOverlay(q.it); else if (q.type === 'shape') putShape(q.it);
      else {   // the texts of one track that follow each other in depth with nothing of another track between them: one run (a caption set)
        var run = [q.it]; while (li + 1 < LY.length && LY[li + 1].type === 'text' && LY[li + 1].track === q.track) run.push(LY[++li].it);
        if (!textSeq(run.filter(function (t) { return t.start < T * 1000 && t.text.trim(); }))) run.forEach(putText);
      }
    }
    // windows: stretches the graph cannot express (animations, masks, keyframes, special transitions) are painted
    // frame by frame by the preview's own painter and laid over the graph's picture
    (wins || []).forEach(function (w, k) {
      var i = input(['-framerate', String(F), '-start_number', '0', '-i', 'w' + k + '_%05d.jpg']), lab = 'w' + k;
      fl.push('[' + i + ':v]setpts=PTS-STARTPTS+' + f3(w.s) + '/TB[' + lab + ']');
      fl.push('[' + acc + '][' + lab + "]overlay=0:0:eof_action=pass:enable='between(t," + f3(w.s) + ',' + f3(w.s + w.n / F - 0.5 / F) + ")'[" + lab + 'm]'); acc = lab + 'm';
    });
    // audio items
    P.audio.forEach(function (tr, ti) {
      if (st.amuted[ti]) return;
      tr.forEach(function (it) {
        if (it.start >= T * 1000 || it.vol <= 0) return; var m = VE.amedia(it); if (!hasAudio[m.id]) return;
        var i = input(['-ss', f3(it.a / 1000), '-t', f3((it.b - it.a) / 1000), '-i', names[m.id]]); sound('[' + i + ':a]', it, Math.min(VE.idur(it) / 1000, T - it.start / 1000), it.start / 1000, false);
      });
    });
    var mute = P.exp.mute, aout = null;
    if (!mute) {
      if (aud.length === 0) { fl.push('anullsrc=r=44100:cl=stereo,atrim=0:' + f3(T) + '[am]'); }
      else if (aud.length === 1) fl.push(aud[0] + 'apad,atrim=0:' + f3(T) + '[am]');
      else fl.push(aud.join('') + 'amix=inputs=' + aud.length + ':duration=longest:dropout_transition=0:normalize=0,apad,atrim=0:' + f3(T) + '[am]');
      aout = '[am]';
    }
    fl.push('[' + acc + ']format=yuv420p[vout]');
    var graph = fl.join(';');
    a.push('-filter_complex', graph, '-map', '[vout]'); if (aout) a.push('-map', aout);
    a.push('-c:v', 'libx264', '-preset', 'ultrafast', '-b:v', P.exp.mbps + 'M', '-maxrate', P.exp.mbps + 'M', '-bufsize', P.exp.mbps * 2 + 'M', '-r', String(F), '-pix_fmt', 'yuv420p', '-colorspace', 'smpte170m', '-color_primaries', 'bt709', '-color_trc', 'bt709');
    if (aout) a.push('-c:a', 'aac', '-b:a', '192k'); else a.push('-an');
    a.push('-t', f3(T), '-movflags', '+faststart', 'out.mp4');
    return { args: a, files: files, graph: graph };
  }
  VE.buildExport = build;
  VE.XFADE = { fade: 1, slideleft: 1, slideright: 1, slideup: 1, slidedown: 1, wipeleft: 1, wiperight: 1, wipeup: 1, wipedown: 1 };   // transitions ffmpeg draws exactly like the preview
  function needsPainter(it) { return (it.kind && it.start == null && !!it.rot) || !!(it.mask && it.mask.type) || !!(it.kf && it.kf.length) || !!it.painter || !!(it.crop && it.crop.rot) || !!(it.fx && it.fx.grain > 0); }   // grain is noise drawn per frame
  VE.exportWindows = function (F) {   // [{s (seconds, on the frame grid), n frames}]
    var P = VE.P, r = [], stt = VE.starts(), ov = VE.overlaps(), T = VE.total();
    function add(a, b) { if (b > a) r.push([Math.max(0, a), Math.min(T, b)]); }
    function item(it, start, len) { if (needsPainter(it)) return add(start, start + len); if (VE.animOn(it.animIn)) add(start, start + it.animIn.dur); if (VE.animOn(it.animOut)) add(start + len - it.animOut.dur, start + len); }
    P.clips.forEach(function (c, i) { item(c, stt[i], VE.dur(c)); if (ov[i] > 0 && c.trans && !VE.XFADE[c.trans.type]) add(stt[i + 1], stt[i + 1] + ov[i]); });
    P.overlays.forEach(function (tr, ti) { if (!st.hidden.overlay[ti]) tr.forEach(function (o) { if (!o.hidden) item(o, o.start, VE.idur(o)); }); });
    P.texts.forEach(function (tr, ti) { if (!st.hidden.text[ti]) tr.forEach(function (o) { if (!o.hidden) item(o, o.start, o.dur); }); });
    P.shapes.forEach(function (tr, ti) { if (!st.hidden.shape[ti]) tr.forEach(function (o) { if (!o.hidden) item(o, o.start, o.dur); }); });
    r.sort(function (a, b) { return a[0] - b[0]; }); var m = [];
    r.forEach(function (x) { var l = m[m.length - 1]; if (l && x[0] <= l[1] + 250) l[1] = Math.max(l[1], x[1]); else m.push(x.slice()); });
    return m.map(function (x) { var f0 = Math.floor(x[0] / 1000 * F), f1 = Math.ceil(x[1] / 1000 * F); return { s: f0 / F, n: Math.max(1, f1 - f0) }; });
  };
  function paintWindows(ff, wins, W, H, F, job, written, onP) {
    var c = document.createElement('canvas'); c.width = W; c.height = H; var g = c.getContext('2d'), total = wins.reduce(function (n, w) { return n + w.n; }, 0), done = 0, seq = Promise.resolve();
    st.exporting = true;
    wins.forEach(function (w, k) {
      for (var i = 0; i < w.n; i++) (function (i) {
        seq = seq.then(function () { if (job.cancelled) throw new Error('cancelled'); return VE.frameAt(g, W, H, (w.s + (i + 0.5) / F) * 1000, F); })
          .then(function () { return new Promise(function (ok) { c.toBlob(function (b) { b.arrayBuffer().then(function (ab) { ok(new Uint8Array(ab)); }); }, 'image/jpeg', 0.93); }); })
          .then(function (d) { var n = 'w' + k + '_' + ('0000' + i).slice(-5) + '.jpg'; written.push(n); onP(++done / total); return ff.writeFile(n, d); });
      })(i);
    });
    return seq.then(function () { st.exporting = false; VE.pv.req(); }, function (e) { st.exporting = false; VE.pv.req(); throw e; });
  }


  function reload(ff) {   // after a cancel the engine has to be started again
    function blobUrl(u, type) { return fetch(u).then(function (r) { return r.arrayBuffer(); }).then(function (ab) { return URL.createObjectURL(new Blob([ab], { type: type })); }); }
    return Promise.all([blobUrl(CORE + 'ffmpeg-core.js', 'text/javascript'), blobUrl(CORE + 'ffmpeg-core.wasm', 'application/wasm')]).then(function (u) {
      function free() { u.forEach(function (x) { try { URL.revokeObjectURL(x); } catch (e) {} }); }   // the engine has read them once it is loaded
      return ff.load({ coreURL: u[0], wasmURL: u[1] }).then(function (r) { free(); return r; }, function (e) { free(); throw e; });
    }).then(function () { dead = false; return ff; });
  }
  function statusFor(p) { return p < 5 ? 'Mixing audio...' : p < 30 ? 'Rendering video...' : p < 70 ? 'Encoding frames...' : p < 95 ? 'Finalizing...' : 'Almost done...'; }

  function run(clipJob) {   // clipJob {P, pos}: "Export" on one clip — the clip's own small project stands in for the project while it is exported
    var orig = null; function putBack() { if (!orig) return; VE.P = orig.P; st.pos = orig.pos; orig = null; VE.clipExporting = false; VE.pv.req(); }
    if (clipJob) { orig = { P: VE.P, pos: st.pos }; VE.clipExporting = true; VE.P = clipJob.P; st.pos = clipJob.pos; }
    var size = VE.exportSize(), W = size.w, H = size.h, F = VE.P.exp.fps, T = VE.total() / 1000, job = { cancelled: false }; running = job;
    var thumb = document.createElement('canvas'), tr = W / H; thumb.width = Math.round(tr >= 1 ? 480 : 480 * tr); thumb.height = Math.round(tr >= 1 ? 480 / tr : 480); VE.render(thumb.getContext('2d'), thumb.width, thumb.height, st.pos, {});
    show('exporting', '<div class="ve-shead"><b>' + (clipJob ? 'Exporting clip' : 'Exporting') + '</b><span class="grow"></span><button class="ve-btn" data-c="cancel">Cancel</button></div><div class="ve-xbody"><div class="ve-xframe" style="aspect-ratio:' + W + '/' + H + '"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><rect class="tr" x="1.5" y="1.5" width="97" height="97" rx="4" pathLength="100"/><rect class="pg" x="1.5" y="1.5" width="97" height="97" rx="4" pathLength="100"/></svg></div><b class="pc">0%</b><p class="stt">Mixing audio...</p><p>Please keep this screen open.</p></div>');
    scr.querySelector('.ve-xframe').appendChild(thumb);
    var pc = scr.querySelector('.pc'), stt = scr.querySelector('.stt'), pg = scr.querySelector('.pg'), ff = null, logs = [], names = {}, hasAudio = {}, is709 = {}, written = [], lastP = 0; VE.exportLog = logs;
    function prog(p, msg) { if (running !== job) return; p = Math.max(lastP, Math.min(99, Math.round(p))); lastP = p; pc.textContent = p + '%'; stt.textContent = msg || statusFor(p); pg.style.strokeDasharray = p + ' 100'; job.p = p; }
    var onLog = function (e) { var m = e.message || ''; logs.push(m); if (logs.length > 400) logs.splice(0, 200); var x = /time=(\d+):(\d+):(\d+\.\d+)/.exec(m); if (x && job.render) prog(job.base + (+x[1] * 3600 + +x[2] * 60 + +x[3]) / T * (100 - job.base)); };
    scr.onclick = function (e) {
      if (!e.target.closest('[data-c="cancel"]')) return;
      VE.dialog({ title: 'Cancel Export?', text: 'The video made so far will be lost.', buttons: [{ t: 'Keep exporting' }, { t: 'Cancel export', red: 1, fn: function () { job.cancelled = true; if (running === job) running = null; if (ff) { try { ff.terminate(); } catch (er) {} dead = true; } putBack(); hide(); } }] });
    };
    window.VBV.hooks.msg = function (t) { if (running === job) stt.textContent = t; }; window.VBV.hooks.prog = function () {};
    var medias = {}, P = VE.P;
    P.clips.concat([].concat.apply([], P.overlays)).forEach(function (it) { var m = VE.media[it.mid], cs = VE.csound && VE.csound(it); if (m) medias[m.id] = m; if (cs) medias[cs.m.id] = cs.m; }); [].concat.apply([], P.audio).forEach(function (it) { var m = VE.amedia(it); if (m) medias[m.id] = m; });   // (the background photo is drawn into bg.png, it is not an input)
    var fontsReady = Promise.all([].concat.apply([], P.texts).map(function (t) { return VE.loadFont(t.font); }));
    window.VBV.engine().then(function (x) { ff = x; if (ff.loaded) { dead = false; return ff; } return reload(ff); }).then(function () {
      if (job.cancelled) throw new Error('cancelled'); ff.on('log', onLog); prog(1, 'Mixing audio...');
      return Object.keys(medias).reduce(function (p, id) {
        var m = medias[id], n = 'm' + id + '.' + ext(m.name, m.kind === 'photo' ? 'jpg' : m.kind === 'audio' ? 'm4a' : 'mp4'); names[id] = n;
        return p.then(function () { return m.file.arrayBuffer(); }).then(function (ab) { written.push(n); return ff.writeFile(n, new Uint8Array(ab)); }).then(function () {
          if (m.kind === 'photo') return; logs.length = 0; return ff.exec(['-hide_banner', '-i', n]).then(function () { hasAudio[id] = logs.some(function (l) { return /Stream #0.*Audio:/.test(l); }); var vl = logs.filter(function (l) { return /Stream #0.*Video:/.test(l); })[0] || ''; is709[id] = /bt709/.test(vl) ? true : /smpte170m|bt470bg|bt601/.test(vl) ? false : (m.w >= 1280 || m.h > 576); });
        });
      }, Promise.resolve());
    }).then(function () { return fontsReady; }).then(function () {
      if (job.cancelled) throw new Error('cancelled'); prog(3);
      var wins = VE.exportWindows(F), b = build(W, H, F, hasAudio, names, is709, wins), base = wins.length ? 35 : 5; job.graph = b.graph; VE.lastGraph = b.args; job.base = base;
      return paintWindows(ff, wins, W, H, F, job, written, function (q) { prog(5 + q * 30, 'Rendering video...'); }).then(function () { return b.files.reduce(function (p, f) { return p.then(function () { return typeof f[1] === 'string' ? new TextEncoder().encode(f[1]) : pngBytes(typeof f[1] === 'function' ? f[1]() : f[1]); }).then(function (d) { written.push(f[0]); return ff.writeFile(f[0], d); }); }, Promise.resolve()).then(function () { prog(base); job.render = true; logs.length = 0; return ff.exec(b.args); }); });
    }).then(function (code) { if (job.cancelled) throw new Error('cancelled'); if (code !== 0) throw new Error('ffmpeg ' + code + '\n' + logs.slice(-12).join('\n')); return ff.readFile('out.mp4'); })
      .then(function (data) {
        var blob = new Blob([data.buffer], { type: 'video/mp4' }); if (blob.size < 1000) throw new Error('empty'); running = null; putBack(); doneScreen(blob, !!clipJob);
      }).catch(function (e) {
        putBack(); if (job.cancelled) return; running = null; VE.lastError = String(e && e.message || e); if (ff && /Aborted|memory|RuntimeError/i.test(VE.lastError)) { try { ff.terminate(); } catch (er) {} dead = true; }
        show('failed', '<div class="ve-xbody"><div class="ve-dbox"><b class="t">Export Failed</b><p>' + (window.VBV.loaded() ? 'Export failed. Please try again.' : 'The video engine could not be loaded. Check your connection and try again.') + '</p><div class="ve-dbtns"><button class="ve-btn" data-c="back">Back to editor</button><button class="ve-btn grad" data-c="retry">Retry</button></div></div></div>');
        scr.onclick = function (ev) { var b = ev.target.closest('[data-c]'); if (!b) return; hide(); if (b.getAttribute('data-c') === 'retry') run(clipJob); };
      }).then(function () { if (ff && !dead) { ff.off('log', onLog); written.concat(['out.mp4']).forEach(function (n) { ff.deleteFile(n).catch(function () {}); }); } });
  }
  VE.exportRun = run;
  VE.exportBusy = function () { return !!running; };
  // ── Export on one clip (clip_export_builder.dart, clip_export_options_sheet.dart): the clip alone, with what lies over it if wanted ──
  function clipProject(c, opt) {
    var i = VE.P.clips.indexOf(c), s0 = VE.starts()[i], e0 = s0 + VE.dur(c), Q = JSON.parse(VE.snap()), cc = Q.clips[i];
    if (Q.ratio === 'original' && !Q.lockedRatio) Q.lockedRatio = VE.ratio();   // the picture keeps the project's shape
    cc.trans = null; if (!opt.adjust) VE.fxCopyAdj({}, cc.fx); if (!opt.filter) { cc.fx.filter = 0; cc.fx.intensity = 1; } Q.clips = [cc];
    function fit(tr, keep) {   // the part of each item that lies over the clip (at least 50 ms), moved to the clip's own time
      if (!keep) return []; var out = [];
      tr.forEach(function (it) {
        var a = Math.max(it.start, s0), b = Math.min(it.start + VE.idur(it), e0), d = b - a, cut = a - it.start; if (d < 50) return;
        if (it.a == null) it.dur = d; else if (it.kind === 'photo') it.b = it.a + d; else { var sp = it.speed || 1; it.a += cut * sp; it.b = it.a + d * sp; }
        if (it.fadeIn != null) { it.fadeIn = Math.min(it.fadeIn, d / 2); it.fadeOut = Math.min(it.fadeOut, d / 2); }
        VE.kfTrim(it, cut, Math.round(d)); it.start = a - s0; delete it.link; out.push(it);
      });
      return out;
    }
    Q.audio = Q.audio.map(function (tr) { return fit(tr, opt.audio); }); Q.texts = Q.texts.map(function (tr) { return fit(tr, opt.text); });
    Q.overlays = Q.overlays.map(function (tr) { return fit(tr, opt.overlays); }); Q.shapes = Q.shapes.map(function (tr) { return fit(tr, opt.shapes); });
    return { P: Q, pos: VE.clamp(st.pos - s0, 0, Math.max(0, e0 - s0 - 1)) };
  }
  VE.clipProject = clipProject;
  VE.exportClip = function () {
    var s = VE.sel(); if (!s || s.type !== 'clip') return; VE.pause(); var c = s.it, P = VE.P, i = P.clips.indexOf(c), s0 = VE.starts()[i], e0 = s0 + VE.dur(c), K = VE.pk;
    function any(lane) { return lane.some(function (tr) { return tr.some(function (it) { return Math.min(it.start + VE.idur(it), e0) - Math.max(it.start, s0) >= 50; }); }); }
    var rows = [['audio', 'Audio', 'music_note', any(P.audio)], ['text', 'Text', 'title', any(P.texts)], ['overlays', 'Overlays', 'layers', any(P.overlays)], ['shapes', 'Shapes', 'shapes', any(P.shapes)], ['adjust', 'Adjustments', 'tune', VE.fxAdjusted(c.fx)], ['filter', 'Filter', 'auto_awesome', c.fx.filter > 0]];
    var opt = {}; rows.forEach(function (r) { opt[r[0]] = true; });
    function go() {
      var job = clipProject(c, opt), keep = VE.P; VE.P = job.P; var used = VE.proUsed(); VE.P = keep;   // the same rule as the full export, counting only what this clip uses
      if (used.length && !(window.vbPro && window.vbPro())) return VE.proDialog(used);
      run(job);
    }
    if (!rows.some(function (r) { return r[3]; })) return go();   // nothing over the clip: straight to the export
    K.open({ title: 'Export Clip', name: 'Export Clip', hint: 'Choose what to include', body: function (b) {
      b.innerHTML = '';
      rows.forEach(function (r) { if (!r[3]) return; var w = K.sw(r[1], opt[r[0]], function (v) { opt[r[0]] = v; }); w.setAttribute('data-inc', r[0]); b.appendChild(w); });
      var f = VE.h('<div class="ve-afoot"></div>'), bt = VE.h('<button class="ve-btn grad" data-clip-export>Export</button>'); bt.addEventListener('click', function () { K.close(); go(); }); f.appendChild(bt); b.appendChild(f);
    } });
  };
  function doneScreen(blob, clip) {
    if (VE.lastExport) { try { URL.revokeObjectURL(VE.lastExport.url); } catch (e) {} }   // the previous result's screen is gone: its file is let go
    var url = URL.createObjectURL(blob), name = clip ? 'voxbox-clip.mp4' : 'voxbox-video.mp4'; VE.lastExport = { blob: blob, url: url };
    show('done', '<div class="ve-shead"><button class="ve-x" data-c="back" aria-label="Back">' + ic('arrow_back') + '</button><b>' + (clip ? 'Clip exported' : 'Export Complete') + '</b></div><div class="ve-xbody"><video controls playsinline src="' + url + '"></video><p class="stt">Saved to your downloads · ' + (blob.size / 1048576).toFixed(1) + ' MB</p>' +
      '<div class="ve-dbtns col"><a class="ve-btn grad" download="' + name + '" href="' + url + '">' + ic('download') + 'Save</a><button class="ve-btn" data-c="back">Keep editing</button></div></div>');
    scr.onclick = function (e) { if (e.target.closest('[data-c="back"]')) { var v = scr.querySelector('video'); if (v) v.pause(); hide(); } };
    if (!window.__veNoDownload) { var a = scr.querySelector('a[download]'); try { a.click(); } catch (e) {} }
  }

  VE.panels.wrap();
  // ── test API ──
  window.__ve = {
    VE: VE,
    state: function () { var P = VE.P; return { state: VE.root.getAttribute('data-state'), pos: st.pos, total: VE.total(), playing: st.playing, zoom: st.zoom, sel: st.sel, mode: st.mode, ratio: P.ratio, clips: P.clips.map(function (c) { return { id: c.id, kind: c.kind, a: Math.round(c.a), b: Math.round(c.b), dur: Math.round(VE.dur(c)), speed: c.speed, trans: c.trans && c.trans.type }; }), audio: P.audio.map(function (t) { return t.map(function (i) { return { id: i.id, start: Math.round(i.start), dur: Math.round(VE.idur(i)) }; }); }), texts: P.texts.map(function (t) { return t.map(function (i) { return { id: i.id, start: Math.round(i.start), dur: i.dur, text: i.text }; }); }), overlays: P.overlays.map(function (t) { return t.map(function (i) { return { id: i.id, start: Math.round(i.start), dur: Math.round(VE.idur(i)) }; }); }), shapes: P.shapes.map(function (t) { return t.map(function (i) { return { id: i.id, start: Math.round(i.start), dur: i.dur, shape: i.shape }; }); }), undo: VE.hist.undo.length, redo: VE.hist.redo.length, screen: scr.hidden ? null : scr.className, exportP: running && running.p }; },
    demo: function () { return VE.demo(); }, select: VE.select, seek: VE.seek, act: VE.action, tool: VE.runTool, ops: VE.ops, exportNow: function () { VE.exportStart(); }, last: function () { return VE.lastExport; }
  };
})();
