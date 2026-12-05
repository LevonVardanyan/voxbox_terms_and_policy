// Media registry: files stay on the device. Lazy square thumbnails and real waveform peaks.
(function () {
  var VE = window.VE; if (!VE) return;
  var mid = 1, TH = 100;   // thumbnail side in px (covers 50 px cells at 2x)

  function peaksOf(buf) {   // max |sample| per 10 ms
    var n = Math.ceil(buf.duration * 100), out = new Float32Array(n), step = buf.sampleRate / 100, chs = [];
    for (var c = 0; c < Math.min(2, buf.numberOfChannels); c++) chs.push(buf.getChannelData(c));
    for (var i = 0; i < n; i++) {
      var a = Math.floor(i * step), b = Math.min(buf.length, Math.floor((i + 1) * step)), m = 0;
      for (c = 0; c < chs.length; c++) { var d = chs[c]; for (var k = a; k < b; k += 4) { var v = d[k] < 0 ? -d[k] : d[k]; if (v > m) m = v; } }
      out[i] = m;
    }
    // 3-tap smoothing + histogram calibration (5th percentile = floor, top 1% clipped)
    var sm = new Float32Array(n); for (i = 0; i < n; i++) sm[i] = ((out[i - 1] || out[i]) + out[i] * 2 + (out[i + 1] || out[i])) / 4;
    var sorted = Array.prototype.slice.call(sm).sort(function (x, y) { return x - y; }), lo = sorted[Math.floor(n * 0.05)] || 0, hi = sorted[Math.floor(n * 0.99)] || 1;
    if (hi - lo < 1e-4) { hi = Math.max(hi, 1e-4); lo = 0; }
    for (i = 0; i < n; i++) sm[i] = VE.clamp((sm[i] - lo) / (hi - lo), 0, 1);
    return sm;
  }
  VE.decode = function (m) {   // decoded audio of a media file (not kept: big)
    return m.file.arrayBuffer().then(function (ab) { return new Promise(function (ok, no) { var p = window.VB.ac().decodeAudioData(ab, ok, no); if (p && p.catch) p.catch(function () {}); }); });
  };
  function analyse(m) {
    if (m.file.size > 400 * 1048576) { m.hasAudio = m.kind === 'audio'; m.peaks = null; return Promise.resolve(); }
    return VE.decode(m).then(function (buf) { m.hasAudio = buf.length > 0; m.peaks = peaksOf(buf); if (m.kind === 'audio' && !m.dur) m.dur = buf.duration * 1000; }, function () { m.hasAudio = false; }).then(function () { VE.emit('thumb'); });
  }

  VE.addMedia = function (file, forceKind) {
    var kind = forceKind || (/^image\//.test(file.type) ? 'photo' : /^audio\//.test(file.type) ? 'audio' : 'video');
    var m = { id: mid++, file: file, url: URL.createObjectURL(file), kind: kind, name: file.name, dur: 0, w: 0, h: 0, hasAudio: false, peaks: null, thumbs: {}, q: [] };
    return new Promise(function (ok, no) {
      if (kind === 'photo') {
        var im = new Image(); im.onload = function () { m.w = im.naturalWidth; m.h = im.naturalHeight; m.img = im; m.dur = 3000; VE.media[m.id] = m; ok(m); }; im.onerror = function () { no(new Error('image')); }; im.src = m.url; return;
      }
      var v = document.createElement(kind === 'audio' ? 'audio' : 'video'); v.preload = 'metadata'; v.muted = true; v.playsInline = true;
      v.onloadedmetadata = function () {
        m.dur = isFinite(v.duration) ? v.duration * 1000 : 0; m.w = v.videoWidth || 0; m.h = v.videoHeight || 0;
        if (kind === 'video' && !m.w) { if (forceKind !== 'video' && m.dur) { m.kind = 'audio'; } else return no(new Error('video')); }
        if (!m.dur && kind !== 'audio') return no(new Error('duration'));
        VE.media[m.id] = m; var an = analyse(m);
        if (m.kind === 'audio') an.then(function () { m.dur ? ok(m) : no(new Error('audio')); }); else { m.ready = an; ok(m); }
      };
      v.onerror = function () { if (kind === 'audio') { VE.media[m.id] = m; analyse(m).then(function () { m.dur ? ok(m) : (delete VE.media[m.id], no(new Error('audio'))); }); } else no(new Error('open')); };
      v.src = m.url;
    });
  };
  VE.addBlobMedia = function (blob, name, kind) { return VE.addMedia(new File([blob], name, { type: blob.type }), kind); };

  // ── thumbnails: square, centre-cropped, snapped to the extraction interval, cached ──
  function square(src, sw, sh) {
    var c = document.createElement('canvas'); c.width = c.height = TH; var s = Math.min(sw, sh);
    c.getContext('2d').drawImage(src, (sw - s) / 2, (sh - s) / 2, s, s, 0, 0, TH, TH); return c;
  }
  function pump(m) {
    if (m.busy || !m.q.length) return; m.busy = true;
    if (!m.tv) { m.tv = document.createElement('video'); m.tv.muted = true; m.tv.playsInline = true; m.tv.preload = 'auto'; m.tv.src = m.url; }
    var t = m.q.shift(), v = m.tv, done = false;
    var fin = function () { if (done) return; done = true; v.onseeked = null; try { if (v.videoWidth) m.thumbs[t] = square(v, v.videoWidth, v.videoHeight); } catch (e) {} m.busy = false; VE.emit('thumb'); pump(m); };
    v.onseeked = fin; setTimeout(fin, 1500);
    var go = function () { try { v.currentTime = Math.min(t / 1000, Math.max(0, m.dur / 1000 - 0.05)); } catch (e) { fin(); } };
    if (v.readyState >= 1) go(); else v.onloadedmetadata = go;
  }
  VE.thumb = function (m, t) {   // t = source ms, already snapped
    if (!m) return null;
    if (m.kind === 'photo') return m.sq || (m.sq = square(m.img, m.w, m.h));
    if (m.kind !== 'video') return null;
    var th = m.thumbs[t]; if (th) return th;
    if (th === undefined) { m.thumbs[t] = null; m.q.push(t); if (m.q.length > 80) { var d = m.q.shift(); delete m.thumbs[d]; } pump(m); }
    return null;
  };
  VE.INTERVALS = [100, 250, 500, 1000, 2000, 5000, 10000, 30000, 60000];
  VE.interval = function (cellMs) { var iv = VE.INTERVALS[0]; VE.INTERVALS.forEach(function (x) { if (x <= cellMs) iv = x; }); return iv; };

  // reversed copy of an audio media (for Reverse)
  VE.reversed = function (m) {
    if (m.rev) return Promise.resolve(VE.media[m.rev]);
    return VE.decode(m).then(function (buf) {
      var ac = window.VB.ac(), out = ac.createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate);
      for (var c = 0; c < buf.numberOfChannels; c++) { var s = buf.getChannelData(c), d = out.getChannelData(c); for (var i = 0, n = s.length; i < n; i++) d[i] = s[n - 1 - i]; }
      return window.VB.wav(out);
    }).then(function (blob) { return VE.addBlobMedia(blob, m.name, 'audio'); }).then(function (r) { m.rev = r.id; r.rev = m.id; r.isRev = true; return r; });
  };
})();
