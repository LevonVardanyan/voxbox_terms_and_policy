// VoxBox online tools: everything runs in the visitor's browser (Web Audio).
// Files are never uploaded. One engine, one page per tool (data-tool on #lab).
(function () {
  var root = document.getElementById('lab');
  var tool = root ? root.getAttribute('data-tool') : '';
  var $ = function (s) { return root.querySelector(s); };
  var AC = window.AudioContext || window.webkitAudioContext;
  var OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  var ctx = null; function ac() { return ctx || (ctx = new AC()); }
  var buf = null, name = 'audio', src = null, playing = false, parts = [], playTok = 0;
  var ring = tool === 'ringtone', isTrim = tool === 'trim' || ring;
  var st = { start: 0, end: 1, gain: 1, fadeIn: ring, fadeOut: ring, rate: 1, format: 'mp3', bass: 0, mid: 0, treble: 0, fx: 'reverb', amount: 50, voice: 'robot' };
  var renderProg = null;   // set while saving: progress of an off-line (Web Audio) render, 0..1

  // ── audio maths ──
  function make(ch, len, rate) { return ac().createBuffer(ch, Math.max(1, len), rate); }
  function slice(b, a, z) {
    var s = Math.floor(a * b.length), e = Math.max(s + 1, Math.floor(z * b.length)), o = make(b.numberOfChannels, e - s, b.sampleRate);
    for (var c = 0; c < b.numberOfChannels; c++) o.getChannelData(c).set(b.getChannelData(c).subarray(s, e));
    return o;
  }
  function gain(b, g, fi, fo) {
    var o = make(b.numberOfChannels, b.length, b.sampleRate), f = Math.min(b.length / 2, b.sampleRate * 2);
    for (var c = 0; c < b.numberOfChannels; c++) {
      var i = b.getChannelData(c), d = o.getChannelData(c);
      for (var n = 0; n < i.length; n++) {
        var k = g; if (fi && n < f) k *= n / f; if (fo && n > i.length - f) k *= (i.length - n) / f;
        var v = i[n] * k; d[n] = v > 1 ? 1 : v < -1 ? -1 : v;
      }
    }
    return o;
  }
  function reverse(b) {
    var o = make(b.numberOfChannels, b.length, b.sampleRate);
    for (var c = 0; c < b.numberOfChannels; c++) { var d = o.getChannelData(c); d.set(b.getChannelData(c)); Array.prototype.reverse.call(d); }
    return o;
  }
  function speed(b, r) {   // simple resample: faster is also higher, like a tape
    var len = Math.floor(b.length / r), o = make(b.numberOfChannels, len, b.sampleRate);
    for (var c = 0; c < b.numberOfChannels; c++) {
      var i = b.getChannelData(c), d = o.getChannelData(c);
      for (var n = 0; n < len; n++) { var p = n * r, k = Math.floor(p), t = p - k; d[n] = (i[k] || 0) * (1 - t) + (i[k + 1] || 0) * t; }
    }
    return o;
  }
  // effects are rendered off-line with the browser's own audio nodes
  function fx(b, tail, build) {
    var o = new OC(b.numberOfChannels, b.length + Math.floor(tail * b.sampleRate), b.sampleRate), s = o.createBufferSource(), onp = renderProg;
    s.buffer = b; build(o, s).connect(o.destination); s.start();
    if (onp && o.suspend) {   // progress: stop the render at 20 points on the way and report each one
      var total = o.length / o.sampleRate;
      for (var k = 1; k < 20; k++) (function (t) { try { o.suspend(t).then(function () { onp(t / total); o.resume(); }, function () {}); } catch (e) {} })(total * k / 20);
    }
    return o.startRendering();
  }
  function shelf(o, type, f, db) { var q = o.createBiquadFilter(); q.type = type; q.frequency.value = f; q.gain.value = db; return q; }
  function eq(b, lo, mi, hi) {
    return fx(b, 0, function (o, s) { var a = shelf(o, 'lowshelf', 200, lo), m = shelf(o, 'peaking', 1000, mi), h = shelf(o, 'highshelf', 4000, hi); m.Q.value = 0.8; s.connect(a); a.connect(m); m.connect(h); return h; });
  }
  function impulse(o, sec) {
    var n = Math.floor(o.sampleRate * sec), ir = o.createBuffer(2, n, o.sampleRate);
    for (var c = 0; c < 2; c++) { var d = ir.getChannelData(c); for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3); }
    return ir;
  }
  function reverb(b, amt, sec) {
    return fx(b, sec, function (o, s) { var out = o.createGain(), dry = o.createGain(), wet = o.createGain(), cv = o.createConvolver(); cv.buffer = impulse(o, sec); dry.gain.value = 1 - amt * 0.4; wet.gain.value = amt * 0.9; s.connect(dry); dry.connect(out); s.connect(cv); cv.connect(wet); wet.connect(out); return out; });
  }
  function echo(b, amt) {
    return fx(b, 2.5, function (o, s) { var out = o.createGain(), dl = o.createDelay(1), fb = o.createGain(), wet = o.createGain(); dl.delayTime.value = 0.32; fb.gain.value = 0.25 + amt * 0.4; wet.gain.value = 0.2 + amt * 0.6; s.connect(out); s.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(out); return out; });
  }
  function robot(b) {
    return fx(b, 0, function (o, s) { var g = o.createGain(), osc = o.createOscillator(), out = o.createGain(); g.gain.value = 0; osc.frequency.value = 55; osc.type = 'square'; osc.connect(g.gain); osc.start(); s.connect(g); out.gain.value = 1.4; g.connect(out); return out; });
  }
  function phone(b) {
    return fx(b, 0, function (o, s) { var hp = o.createBiquadFilter(), lp = o.createBiquadFilter(), out = o.createGain(); hp.type = 'highpass'; hp.frequency.value = 400; lp.type = 'lowpass'; lp.frequency.value = 3000; out.gain.value = 1.6; s.connect(hp); hp.connect(lp); lp.connect(out); return out; });
  }
  function joined() {
    var len = 0, ch = 1; parts.forEach(function (p) { len += p.buf.length; ch = Math.max(ch, p.buf.numberOfChannels); });
    var o = make(Math.min(2, ch), len, parts[0].buf.sampleRate), at = 0;
    parts.forEach(function (p) { for (var c = 0; c < o.numberOfChannels; c++) o.getChannelData(c).set(p.buf.getChannelData(Math.min(c, p.buf.numberOfChannels - 1)), at); at += p.buf.length; });
    return o;
  }
  function compute() {
    if (tool === 'trim') return slice(buf, st.start, st.end);
    if (ring) return gain(slice(buf, st.start, st.end), 1, st.fadeIn, st.fadeOut);
    if (tool === 'volume') return gain(buf, st.gain, st.fadeIn, st.fadeOut);
    if (tool === 'speed') return speed(buf, st.rate);
    if (tool === 'reverse') return reverse(buf);
    if (tool === 'equalizer') return eq(buf, st.bass, st.mid, st.treble);
    if (tool === 'effects') return st.fx === 'echo' ? echo(buf, st.amount / 100) : reverb(buf, st.amount / 100, 2.5);
    if (tool === 'voice') return { robot: function () { return robot(buf); }, chipmunk: function () { return speed(buf, 1.5); }, deep: function () { return speed(buf, 0.75); }, cave: function () { return reverb(buf, 0.9, 4); }, phone: function () { return phone(buf); } }[st.voice]();
    return buf;
  }
  function offline() { return tool === 'equalizer' || tool === 'effects' || (tool === 'voice' && st.voice !== 'chipmunk' && st.voice !== 'deep'); }
  function result() { return buf ? Promise.resolve(compute()) : Promise.resolve(null); }
  function i16(f) { var o = new Int16Array(f.length); for (var n = 0; n < f.length; n++) { var v = Math.max(-1, Math.min(1, f[n])); o[n] = v < 0 ? v * 32768 : v * 32767; } return o; }
  function wav(b) {
    var ch = Math.min(2, b.numberOfChannels), len = b.length * ch * 2, v = new DataView(new ArrayBuffer(44 + len));
    function w(o, s) { for (var i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); }
    w(0, 'RIFF'); v.setUint32(4, 36 + len, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
    v.setUint32(24, b.sampleRate, true); v.setUint32(28, b.sampleRate * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, len, true);
    var chans = []; for (var c = 0; c < ch; c++) chans.push(i16(b.getChannelData(c)));
    var o = 44; for (var n = 0; n < b.length; n++) for (c = 0; c < ch; c++) { v.setInt16(o, chans[c][n], true); o += 2; }
    return Promise.resolve(new Blob([v], { type: 'audio/wav' }));
  }
  function loadLame() {
    return new Promise(function (ok, no) {
      if (window.lamejs) return ok();
      var s = document.createElement('script'); s.src = '/vendor/lame.min.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s);
    });
  }
  // alive (optional): return false to stop the encoder; the promise then gives null
  function mp3(b, onp, alive) {
    return loadLame().then(function () {
      var ch = Math.min(2, b.numberOfChannels), enc = new lamejs.Mp3Encoder(ch, b.sampleRate, 160);
      var L = i16(b.getChannelData(0)), R = ch > 1 ? i16(b.getChannelData(1)) : null, out = [], pos = 0, step = 1152 * 40;
      return new Promise(function (ok) {
        (function go() {
          if (alive && !alive()) return ok(null);
          var end = Math.min(L.length, pos + step);
          var d = R ? enc.encodeBuffer(L.subarray(pos, end), R.subarray(pos, end)) : enc.encodeBuffer(L.subarray(pos, end));
          if (d.length) out.push(new Uint8Array(d));
          pos = end; if (onp) onp(pos / L.length);
          if (pos < L.length) setTimeout(go, 0); else { var f = enc.flush(); if (f.length) out.push(new Uint8Array(f)); ok(new Blob(out, { type: 'audio/mpeg' })); }
        })();
      });
    });
  }

  window.VB = { ac: ac, make: make, wav: wav, mp3: mp3, slice: slice, speed: speed, OC: OC };

  // ── shared by every online tool page (lab.js loads on all of them) ──
  // VBT.handoff: pass a result file to another tool or editor (IndexedDB, same site), opened with #import.
  // VBT.pageDrop: drop a file anywhere on the page (with a "Drop to open" overlay), or paste it.
  // VBT.done / VBT.clear: the result step (big Download, Open in…, Use another tool), object URLs revoked.
  var VBT = window.VBT = (function () {
    // one file in IndexedDB vb_handoff / files / "import" = {name, type, blob, t}; the video editor reads the same (ve/store.js)
    var DB = 'vb_handoff';
    function db(ver) {   // opened at its current version; the store is added when missing
      return new Promise(function (ok, no) {
        var r; try { r = ver ? indexedDB.open(DB, ver) : indexedDB.open(DB); } catch (e) { return no(e); }
        r.onupgradeneeded = function () { if (!r.result.objectStoreNames.contains('files')) r.result.createObjectStore('files'); };
        r.onerror = function () { no(r.error); }; r.onblocked = function () { no(new Error('blocked')); };
        r.onsuccess = function () { var d = r.result; if (d.objectStoreNames.contains('files')) return ok(d); var v = d.version + 1; d.close(); db(v).then(ok, no); };
      });
    }
    function tx(mode, fn) {
      return db().then(function (d) {
        return new Promise(function (ok, no) {
          var t, req; try { t = d.transaction('files', mode); req = fn(t.objectStore('files')); } catch (e) { d.close(); return no(e); }
          t.oncomplete = function () { d.close(); ok(req && req.result); }; t.onerror = t.onabort = function () { d.close(); no(t.error); };
        });
      });
    }
    function send(blob, fname, href) {
      return tx('readwrite', function (s) { return s.put({ blob: blob, name: fname, type: blob.type, t: Date.now() }, 'import'); }).then(function () { location.href = href + '#import'; });
    }
    function take() {
      return tx('readwrite', function (s) { var r = s.get('import'); s.delete('import'); return r; }).then(function (v) {
        if (!v || !v.blob || (v.t && Date.now() - v.t > 10 * 60000)) return null;
        return new File([v.blob], v.name || 'file', { type: v.type || v.blob.type || '' });
      });
    }
    function receive() {
      if (location.hash !== '#import' || (window.VE && window.VE.store)) return;   // the video editor reads it itself
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
      take().then(function (f) {
        if (!f) return;
        if (window.__lab && document.getElementById('lab') && document.querySelector('#lab input[type=file]')) return document.getElementById('lab').getAttribute('data-tool') === 'join' ? window.__lab.openMany([f]) : window.__lab.open(f);
        if (window.__vlab) return window.__vlab.open(f);
        if (window.__clab) return window.__clab.add([f]);
        var MX = window.MX, VE = window.VE;
        if (MX && MX.addFiles) {   // the mixer may show its project list first: start a new project with the file
          var go = function () { if (MX.root.classList.contains('home') && MX.store) MX.store.fresh(); return MX.addFiles([f]); };
          return setTimeout(function () { go().then(function () { if (MX.root.classList.contains('home')) go(); }); }, 500);
        }
        if (VE && VE.openFiles) return VE.openFiles([f]);   // an editor without its own reader
      }, function () {});
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', receive); else setTimeout(receive, 0);

    var AUDIO = [['audio-trimmer', 'Trim'], ['audio-converter', 'Convert'], ['volume-changer', 'Volume'], ['speed-changer', 'Speed'], ['reverse-audio', 'Reverse'], ['equalizer', 'Equalizer'],
      ['reverb-and-echo', 'Reverb and echo'], ['voice-changer', 'Voice changer'], ['ringtone-maker', 'Ringtone'], ['audio-joiner', 'Join with more']];
    var VIDEO = [['video-trimmer', 'Trim video'], ['mute-video', 'Mute'], ['add-music-to-video', 'Add music'], ['video-to-gif', 'Make a GIF'], ['video-collage', 'Collage'], ['video-to-mp3', 'Sound as MP3']];
    var OPEN = { mixer: ['/online/mixer/', '<img src="/icons/mixer_tool.svg" alt="">', 'Open in Mixer'], editor: ['/online/video-editor/', '<i class="ms">videocam</i>', 'Open in Video editor'] };
    function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    function clear(box) { if (box._vbUrl) { URL.revokeObjectURL(box._vbUrl); box._vbUrl = ''; } }
    // kind: 'audio' | 'video' | 'gif'. Returns the object URL (also used for the preview).
    function done(box, blob, fname, kind) {
      clear(box); var u = box._vbUrl = URL.createObjectURL(blob), sd = box.querySelector('.s-done'), a = sd.querySelector('[data-dl]');
      a.href = u; a.download = fname; var sp = a.querySelector('span'); if (sp) sp.textContent = fname + ' · ' + (blob.size / 1048576).toFixed(1) + ' MB';
      var big = sd.querySelector('.vb-dlbig');
      if (!big) {   // Download comes first, above any preview
        big = document.createElement('a'); big.className = 'btn btn-grad vb-dlbig'; big.innerHTML = '<i class="ms">download</i><span>Download</span>';
        var pv = sd.querySelector('.pv'); a.parentNode.insertBefore(big, pv || a); if (pv) a.parentNode.insertBefore(a, pv);
      }
      big.href = u; big.download = fname;
      var nx = sd.querySelector('.vb-next'); if (!nx) { nx = document.createElement('div'); nx.className = 'vb-next'; var la = sd.querySelector('.lab-actions'); sd.insertBefore(nx, la); }
      var here = location.pathname, opens = kind === 'audio' ? ['mixer'] : kind === 'video' ? ['editor', 'mixer'] : [];
      var list = (kind === 'audio' ? AUDIO : kind === 'video' ? VIDEO : []).filter(function (t) { return here.indexOf('/online/' + t[0] + '/') < 0; });
      nx.innerHTML = (opens.length ? '<div class="vb-open">' + opens.map(function (k) { var o = OPEN[k]; return '<button class="btn btn-white" data-go="' + o[0] + '">' + o[1] + '<span>' + o[2] + '</span></button>'; }).join('') + '</div>' : '') +
        (list.length ? '<p class="vb-more">Use another tool on this file</p><div class="vb-chips">' + list.map(function (t) { return '<button class="chip" data-go="/online/' + t[0] + '/">' + esc(t[1]) + '</button>'; }).join('') + '</div>' : '') +
        '<p class="err" data-goerr></p>';
      nx.onclick = function (e) {
        var b = e.target.closest('[data-go]'); if (!b) return; b.disabled = true;
        send(blob, fname, b.getAttribute('data-go')).catch(function () { b.disabled = false; nx.querySelector('[data-goerr]').textContent = 'This browser could not pass the file on. Download it and open it there.'; });
      };
      return u;
    }
    function pageDrop(onFiles, busy) {
      var ov = document.createElement('div'), hide = 0; ov.className = 'vb-dropov'; ov.hidden = true;
      ov.innerHTML = '<div><span class="ms">upload_file</span><b>Drop to open</b><span>Your file stays on your device.</span></div>'; document.body.appendChild(ov);
      function files(e) { var t = e.dataTransfer && e.dataTransfer.types; return !!t && Array.prototype.indexOf.call(t, 'Files') >= 0; }
      function off() { clearTimeout(hide); ov.hidden = true; }
      ['dragenter', 'dragover'].forEach(function (n) {
        document.addEventListener(n, function (e) {
          if (!files(e)) return; e.preventDefault();
          if (busy()) { e.dataTransfer.dropEffect = 'none'; return off(); }
          e.dataTransfer.dropEffect = 'copy'; ov.hidden = false; clearTimeout(hide); hide = setTimeout(off, 250);   // dragover keeps coming while the file is over the page
        });
      });
      document.addEventListener('dragleave', function (e) { if (files(e) && !e.relatedTarget) { clearTimeout(hide); hide = setTimeout(off, 60); } });
      document.addEventListener('drop', function (e) { if (!files(e)) return; e.preventDefault(); off(); if (!busy() && e.dataTransfer.files.length) onFiles(e.dataTransfer.files); });
      document.addEventListener('paste', function (e) { var fs = e.clipboardData && e.clipboardData.files; if (!fs || !fs.length || busy()) return; e.preventDefault(); onFiles(fs); });
    }
    function guard(on) { window.addEventListener('beforeunload', function (e) { if (on()) { e.preventDefault(); e.returnValue = ''; return ''; } }); }
    // progress bar on the saving step: p in 0..1, or < 0 for "working, length unknown"
    function prog(box, p) {
      var sv = box.querySelector('.s-saving'); if (!sv) return; var bar = sv.querySelector('.vb-bar'), pc = sv.querySelector('[data-prog]');
      if (bar) { bar.classList.toggle('ind', p < 0); bar.firstElementChild.style.width = p < 0 ? '' : Math.round(Math.min(1, p) * 100) + '%'; }
      if (pc) pc.textContent = p < 0 ? '' : Math.round(Math.min(1, p) * 100) + '%';
    }
    return { send: send, take: take, done: done, clear: clear, pageDrop: pageDrop, guard: guard, prog: prog };
  })();

  if (!root) return;

  // ── screen ──
  function fmt(s) { var m = Math.floor(s / 60), r = s - m * 60; if (r >= 59.95) { m++; r = 0; } return m + ':' + (r < 9.95 ? '0' : '') + r.toFixed(1); }
  function parseTime(v) {   // "1:23.4", "83.4", "1:02:03"
    v = String(v || '').trim().replace(',', '.'); if (!/^\d+(:\d+)*(\.\d*)?$/.test(v) && !/^\d*\.\d+$/.test(v)) return NaN;
    return v.split(':').reduce(function (a, x) { return a * 60 + (+x || 0); }, 0);
  }
  function err(t) { root.querySelectorAll('[data-err]').forEach(function (e) { e.textContent = t || ''; }); }
  var cv = $('canvas'), peaks = null, peaksFor = null, cur = 0, playOff = 0, playT0 = 0, playDur = 0, raf = 0, drag = null, hoverH = null;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function getPeaks(n) {
    if (peaks && peaksFor === buf && peaks.length === n) return peaks;
    var d = buf.getChannelData(0), per = d.length / n, p = new Float32Array(n);
    for (var i = 0; i < n; i++) { var s = Math.floor(i * per), e = Math.min(d.length, Math.floor((i + 1) * per)), m = 0, st8 = Math.max(1, Math.floor((e - s) / 400)); for (var k = s; k < e; k += st8) { var v = d[k] < 0 ? -d[k] : d[k]; if (v > m) m = v; } p[i] = m; }
    peaksFor = buf; return (peaks = p);
  }
  // where the playhead is, as a fraction of the source the wave shows
  function resDur() { if (!buf) return 0; return isTrim ? (st.end - st.start) * buf.duration : tool === 'speed' ? buf.duration / st.rate : buf.duration; }
  function srcToRes(f) { var D = buf.duration; if (isTrim) return (f - st.start) * D; if (tool === 'speed') return f * D / st.rate; if (tool === 'reverse') return (1 - f) * D; if (tool === 'voice' && (st.voice === 'chipmunk' || st.voice === 'deep')) return f * D / (st.voice === 'chipmunk' ? 1.5 : 0.75); return f * D; }
  function resToSrc(t) { var D = buf.duration; if (isTrim) return st.start + t / D; if (tool === 'speed') return t * st.rate / D; if (tool === 'reverse') return 1 - t / D; if (tool === 'voice' && (st.voice === 'chipmunk' || st.voice === 'deep')) return t * (st.voice === 'chipmunk' ? 1.5 : 0.75) / D; return t / D; }
  function posNow() { return playing && src ? clamp(resToSrc(playOff + ac().currentTime - playT0), 0, 1) : cur; }
  function draw() {
    if (!cv || !buf) return;
    var W = cv.clientWidth, H = cv.clientHeight; if (!W || !H) return;
    var dpr = Math.min(3, window.devicePixelRatio || 1); if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    var g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    var n = Math.max(1, Math.floor(W / 3)), p = getPeaks(n), sx = st.start * W, ex = st.end * W;
    if (isTrim) { g.fillStyle = 'rgba(93,179,227,.13)'; g.fillRect(sx, 0, ex - sx, H); }
    for (var i = 0; i < n; i++) {
      var x = i * W / n, f = (i + 0.5) / n, inSel = !isTrim || (f >= st.start && f <= st.end), bh = Math.max(2, p[i] * (H - 16) * 0.95);
      g.fillStyle = inSel ? '#5db3e3' : '#3a3a41'; g.fillRect(x, (H - bh) / 2, 2, bh);
    }
    if (isTrim) {
      [[sx, 'start'], [ex, 'end']].forEach(function (h) {
        var x = clamp(h[0], 1, W - 1), px = clamp(h[0], 7, W - 7), on = drag === h[1] || hoverH === h[1];
        g.fillStyle = '#fff'; g.fillRect(x - 1, 0, 2, H);
        g.beginPath(); if (g.roundRect) g.roundRect(px - 7, H / 2 - 17, 14, 34, 7); else g.rect(px - 7, H / 2 - 17, 14, 34); g.fillStyle = on ? '#5db3e3' : '#fff'; g.fill();
        g.fillStyle = on ? '#fff' : '#3a3a41'; g.fillRect(px - 2.5, H / 2 - 7, 1.5, 14); g.fillRect(px + 1, H / 2 - 7, 1.5, 14);
      });
    }
    if (tool !== 'join' && (playing || cur > 0)) {   // the playhead
      var hx = clamp(posNow() * W, 1, W - 1); g.fillStyle = playing ? '#fff' : 'rgba(255,255,255,.7)'; g.fillRect(hx - 1, 0, 2, H);
      g.beginPath(); g.moveTo(hx - 6, 0); g.lineTo(hx + 6, 0); g.lineTo(hx, 8); g.closePath(); g.fill();
    }
  }
  function info() {
    var r = resDur();
    var e = $('[data-len]'); if (e) e.textContent = fmt(r);
    if (buf) ['start', 'end'].forEach(function (k) { var t = $('[data-t="' + k + '"]'); if (t && document.activeElement !== t) t.value = fmt(st[k] * buf.duration); });
    var gv = $('[data-gain]'); if (gv) gv.textContent = Math.round(st.gain * 100) + '%';
    var rv = $('[data-rate]'); if (rv) rv.textContent = st.rate.toFixed(2).replace(/0$/, '') + '×';
    ['bass', 'mid', 'treble'].forEach(function (k) { var e = $('[data-v-' + k + ']'); if (e) e.textContent = (st[k] > 0 ? '+' : '') + st[k] + ' dB'; });
    var am = $('[data-amount]'); if (am) am.textContent = st.amount + '%';
  }
  function stop() { playTok++; cancelAnimationFrame(raf); if (src) { try { src.onended = null; src.stop(); } catch (e) {} src = null; } playing = false; var b = $('[data-play]'); if (b) b.classList.remove('on'); draw(); }
  function pause() { if (playing && src) cur = posNow(); stop(); }
  function loop() { draw(); if (playing) raf = requestAnimationFrame(loop); }
  function play() {
    if (playing) return pause();
    if (!buf) return;
    var tok = ++playTok; playing = true; $('[data-play]').classList.add('on'); ac().resume();
    result().then(function (r) {
      if (tok !== playTok || !r) return;
      var off = tool === 'join' ? 0 : srcToRes(cur); if (!(off >= 0 && off < r.duration - 0.05)) { off = 0; cur = isTrim ? st.start : 0; }
      src = ac().createBufferSource(); src.buffer = r; src.connect(ac().destination);
      src.onended = function () { if (tok === playTok) { cur = isTrim ? st.start : 0; stop(); } };
      playOff = off; playDur = r.duration; playT0 = ac().currentTime; src.start(0, off); loop();
    });
  }
  function show(state) { root.setAttribute('data-state', state); if (state === 'ready') requestAnimationFrame(draw); }
  function setStart(f) { st.start = clamp(f, 0, st.end - 0.005); var i = $('input[data-k="start"]'); if (i) i.value = Math.round(st.start * 1000); }
  function setEnd(f) { st.end = clamp(f, st.start + 0.005, 1); var i = $('input[data-k="end"]'); if (i) i.value = Math.round(st.end * 1000); }
  function loaded(b, n) {
    buf = b; name = (n || 'audio').replace(/\.[^.]+$/, '').replace(/-voxbox$/, ''); st.start = 0; st.end = 1; cur = 0;
    $('[data-name]').textContent = n || 'Recording'; $('[data-dur]').textContent = fmt(b.duration);
    var a = $('input[data-k="start"]'), z = $('input[data-k="end"]'); if (a) { a.value = 0; z.value = 1000; }
    err(''); show('ready'); draw(); info();
  }
  function decode(file) { return file.arrayBuffer().then(function (ab) { return new Promise(function (ok, no) { var p = ac().decodeAudioData(ab, ok, no); if (p && p.catch) p.catch(function () {}); }); }); }
  function list() {
    var box = $('[data-list]'); box.innerHTML = '';
    parts.forEach(function (p, i) {
      var r = document.createElement('div'); r.className = 'filecard';
      r.innerHTML = '<span class="sq">' + (i + 1) + '</span><span class="t"><b></b><span></span></span><button class="chip" data-up="' + i + '" aria-label="Move up">↑</button><button class="chip" data-del="' + i + '" aria-label="Remove">✕</button>';
      r.querySelector('b').textContent = p.name; r.querySelector('.t span').textContent = fmt(p.buf.duration); box.appendChild(r);
    });
    if (!parts.length) { buf = null; show('empty'); return; }
    buf = joined(); name = 'joined'; show('ready'); draw(); info();
  }
  function openMany(files) {
    files = Array.prototype.slice.call(files || []); if (!files.length) return; stop(); show('loading'); $('[data-msg]').textContent = 'Opening…';
    var bad = 0;
    files.reduce(function (p, f) { return p.then(function () { return decode(f).then(function (b) { parts.push({ name: f.name, buf: b }); }, function () { bad++; }); }); }, Promise.resolve())
      .then(function () { list(); err(bad ? bad + ' file' + (bad > 1 ? 's' : '') + ' could not be opened. Try MP3, WAV, M4A or MP4.' : ''); });
  }
  function open(file) {
    if (!file) return; stop(); show('loading'); $('[data-msg]').textContent = 'Opening ' + file.name + '…';
    decode(file).then(function (b) { loaded(b, file.name); })
      .catch(function () { show(buf ? 'ready' : 'empty'); err('“' + file.name + '” could not be opened. Try an MP3, WAV, M4A or MP4 file.'); });
  }
  var proAsked = false, job = 0;
  function save() {
    if (!buf) return; pause();
    if (root.hasAttribute('data-pro') && !(window.vbPro && window.vbPro())) {   // Pro tool: listening is open, saving needs Pro
      if (!window.vbPay || proAsked) return show('locked');
      // The remembered answer may be old (Pro bought a minute ago): ask the server once.
      proAsked = true; show('loading'); $('[data-msg]').textContent = 'Checking your account…';
      return void window.vbPay.checkPro().then(function (ok) { if (ok) save(); else show('locked'); });
    }
    var my = ++job, alive = function () { return my === job; }, off = offline(), base = off ? 0.4 : 0, CANCEL = {};
    var sm = $('[data-smsg]'); err(''); show('saving'); VBT.prog(root, 0); if (sm) sm.textContent = off ? 'Applying the effect…' : 'Saving…';
    renderProg = off ? function (p) { if (alive()) VBT.prog(root, p * base); } : null;
    new Promise(function (ok) { setTimeout(ok, 30); })   // let the saving step paint before the work starts
      .then(result).then(function (r) {
        renderProg = null; if (!alive()) throw CANCEL; if (sm) sm.textContent = 'Saving ' + st.format.toUpperCase() + '…';
        return st.format === 'wav' ? wav(r) : mp3(r, function (p) { if (alive()) VBT.prog(root, base + p * (1 - base)); }, alive);
      }).then(function (blob) {
        if (!alive() || !blob) return;
        VBT.prog(root, 1); VBT.done(root, blob, name + '-voxbox.' + st.format, 'audio');
        show('done'); $('[data-dl]').click();
      }).catch(function (e) { renderProg = null; if (e === CANCEL || !alive()) return; show('ready'); err('Saving failed. Try WAV, or a shorter file.'); });
  }
  function cancel() { job++; renderProg = null; show(buf ? 'ready' : 'empty'); }
  function busy() { var s = root.getAttribute('data-state'); return s === 'saving' || s === 'loading' || recording(); }
  function again() { stop(); buf = null; parts = []; cur = 0; VBT.clear(root); if (input) input.value = ''; err(''); show('empty'); }

  // file input, drop anywhere on the page, paste
  var input = $('input[type=file]');
  if (input) {
    input.addEventListener('change', function () { if (tool === 'join') openMany(input.files); else open(input.files[0]); });
    var more = $('input[data-more]'); if (more) more.addEventListener('change', function () { openMany(more.files); more.value = ''; });
    VBT.pageDrop(function (fs) { if (tool === 'join') openMany(fs); else open(fs[0]); }, busy);
  }
  VBT.guard(function () { var s = root.getAttribute('data-state'); return s === 'saving' || recording(); });
  root.addEventListener('click', function (e) {
    var t = e.target.closest('[data-play],[data-save],[data-again],[data-fmt],[data-rec],[data-toggle],[data-pick],[data-del],[data-up],[data-back],[data-cancel]'); if (!t) return;
    if (t.hasAttribute('data-back')) return show('ready');
    if (t.hasAttribute('data-cancel')) return cancel();
    if (t.hasAttribute('data-pick')) { var pk = t.getAttribute('data-pick'); st[pk] = t.getAttribute('data-v'); root.querySelectorAll('[data-pick="' + pk + '"]').forEach(function (b) { b.classList.toggle('on', b === t); }); stop(); info(); return; }
    if (t.hasAttribute('data-del')) { stop(); parts.splice(+t.getAttribute('data-del'), 1); list(); return; }
    if (t.hasAttribute('data-up')) { var ix = +t.getAttribute('data-up'); if (ix > 0) { stop(); parts.splice(ix - 1, 0, parts.splice(ix, 1)[0]); list(); } return; }
    if (t.hasAttribute('data-play')) play();
    else if (t.hasAttribute('data-save')) save();
    else if (t.hasAttribute('data-again')) again();
    else if (t.hasAttribute('data-fmt')) { st.format = t.getAttribute('data-fmt'); root.querySelectorAll('[data-fmt]').forEach(function (b) { b.classList.toggle('on', b === t); }); }
    else if (t.hasAttribute('data-toggle')) { var k = t.getAttribute('data-toggle'); st[k] = !st[k]; t.classList.toggle('on', st[k]); stop(); }
    else if (t.hasAttribute('data-rec')) rec();
  });
  root.addEventListener('input', function (e) {
    var k = e.target.getAttribute('data-k'); if (!k) return; var v = +e.target.value; stop();
    if (k === 'start') { setStart(v / 1000); if (cur < st.start || cur > st.end) cur = st.start; }
    if (k === 'end') { setEnd(v / 1000); if (cur > st.end) cur = st.start; }
    if (k === 'gain') st.gain = v / 100;
    if (k === 'rate') st.rate = v / 100;
    if (k === 'bass' || k === 'mid' || k === 'treble' || k === 'amount') st[k] = v;
    info(); draw();
  });
  // typed times (Start / End): applied on Enter or when the field is left
  root.querySelectorAll('input[data-t]').forEach(function (f) {
    var k = f.getAttribute('data-t');
    function apply() {
      if (!buf) return; var s = parseTime(f.value);
      if (isNaN(s)) { f.classList.add('bad'); setTimeout(function () { f.classList.remove('bad'); info(); }, 600); return; }
      stop(); if (k === 'start') setStart(s / buf.duration); else setEnd(s / buf.duration);
      if (cur < st.start || cur > st.end) cur = st.start; info(); draw();
    }
    f.addEventListener('change', apply);
    f.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); apply(); f.blur(); } if (e.key === 'Escape') { f.blur(); info(); } });
    f.addEventListener('blur', function () { info(); });
  });
  // the wave: drag the Start / End handles, tap anywhere else to move the playhead
  if (cv && tool !== 'join') {
    var near = function (e) {
      if (!isTrim || !buf) return null; var r = cv.getBoundingClientRect(), px = e.clientX - r.left, tol = e.pointerType === 'touch' ? 24 : 12;
      var ds = Math.abs(px - st.start * r.width), de = Math.abs(px - st.end * r.width);
      if (Math.min(ds, de) > tol) return null; return ds < de || (ds === de && px < st.start * r.width) ? 'start' : 'end';
    };
    var at = function (e) { var r = cv.getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width, 0, 1); };
    var move = function (e) {
      var f = at(e);
      if (drag === 'start') { setStart(f); cur = st.start; info(); }
      else if (drag === 'end') { setEnd(f); if (cur > st.end) cur = st.start; info(); }
      else if (drag === 'seek') cur = isTrim ? clamp(f, st.start, st.end) : f;
      draw();
    };
    cv.addEventListener('pointerdown', function (e) {
      if (!buf || e.button > 0) return; var h = near(e), was = playing; drag = h || 'seek';
      if (h || was) stop();
      try { cv.setPointerCapture(e.pointerId); } catch (x) {} move(e);
      cv._resume = drag === 'seek' && was;
    });
    cv.addEventListener('pointermove', function (e) {
      if (drag) return move(e);
      var h = near(e); if (h !== hoverH) { hoverH = h; cv.style.cursor = h ? 'ew-resize' : 'pointer'; draw(); }
    });
    var up = function () { if (!drag) return; drag = null; draw(); if (cv._resume) { cv._resume = false; play(); } };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('pointerleave', function () { if (!drag && hoverH) { hoverH = null; draw(); } });
  }
  // keys: Space = play / pause, I / O = start / end at the playhead
  document.addEventListener('keydown', function (e) {
    if (!buf || root.getAttribute('data-state') !== 'ready' || e.metaKey || e.ctrlKey || e.altKey) return;
    var t = e.target; if (t && (t.isContentEditable || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || (t.tagName === 'INPUT' && t.type !== 'range'))) return;
    if (e.key === ' ' || e.code === 'Space') { e.preventDefault(); play(); }
    else if (isTrim && (e.key === 'i' || e.key === 'I')) { var p = posNow(); stop(); setStart(Math.min(p, st.end - 0.005)); cur = st.start; info(); draw(); }
    else if (isTrim && (e.key === 'o' || e.key === 'O')) { var q = posNow(); stop(); setEnd(Math.max(q, st.start + 0.005)); cur = st.start; info(); draw(); }
  });
  window.addEventListener('resize', draw);

  // ── recorder ──
  var mr = null, chunks = [], t0 = 0, tick = 0, starting = false, stream = null, gone = false;
  function recording() { return starting || !!(mr && mr.state === 'recording'); }
  function releaseMic() { if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; } }
  function rec() {
    if (starting) return;   // the microphone question is still open: a second tap must not start a second recorder
    if (mr && mr.state === 'recording') { mr.stop(); return; }
    if (!navigator.mediaDevices || !window.MediaRecorder) { err('This browser cannot record. Use the VoxBox app.'); return; }
    starting = true; err(''); gone = false;
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (s) {
      starting = false;
      if (gone) { s.getTracks().forEach(function (t) { t.stop(); }); return; }
      releaseMic(); stream = s; chunks = []; var m = mr = new MediaRecorder(s);
      m.ondataavailable = function (e) { if (e.data.size) chunks.push(e.data); };
      m.onstop = function () {
        clearInterval(tick); releaseMic(); root.classList.remove('recording'); if (gone) return;
        var blob = new Blob(chunks, { type: m.mimeType }); show('loading'); $('[data-msg]').textContent = 'Preparing your recording…';
        blob.arrayBuffer().then(function (ab) { return new Promise(function (ok, no) { ac().decodeAudioData(ab, ok, no); }); }).then(function (b) { loaded(b, 'Recording'); })
          .catch(function () { show('empty'); err('The recording could not be read in this browser.'); });
      };
      m.start(); t0 = Date.now(); root.classList.add('recording');
      tick = setInterval(function () { $('[data-timer]').textContent = fmt((Date.now() - t0) / 1000); }, 100);
    }).catch(function () { starting = false; err('Allow the microphone to record.'); });
  }
  // leaving the page: the microphone is let go
  window.addEventListener('pagehide', function () { gone = true; clearInterval(tick); if (mr && mr.state === 'recording') { try { mr.stop(); } catch (e) {} } releaseMic(); root.classList.remove('recording'); });
  window.addEventListener('pageshow', function (e) { if (e.persisted) { gone = false; var tm = $('[data-timer]'); if (tm) tm.textContent = fmt(0); } });

  // ── metronome ──
  if (tool === 'metronome') {
    var bpm = 120, beats = 4, on = false, next = 0, n = 0, timer = 0, taps = [];
    var out = $('[data-bpm]'), sl = $('input[data-m="bpm"]'), dots = $('.beats');
    function paint() { out.textContent = bpm; sl.value = bpm; dots.innerHTML = ''; for (var i = 0; i < beats; i++) dots.appendChild(document.createElement('i')); }
    function click(t, strong) { var o = ac().createOscillator(), g = ac().createGain(); o.frequency.value = strong ? 1500 : 1000; g.gain.setValueAtTime(0.6, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.06); o.connect(g); g.connect(ac().destination); o.start(t); o.stop(t + 0.07); }
    function sched() {
      while (next < ac().currentTime + 0.12) {
        (function (k, at) { click(at, k === 0); setTimeout(function () { dots.querySelectorAll('i').forEach(function (d, i) { d.classList.toggle('on', i === k); }); }, Math.max(0, (at - ac().currentTime) * 1000)); })(n % beats, next);
        next += 60 / bpm; n++;
      }
    }
    root.addEventListener('click', function (e) {
      var t = e.target.closest('[data-m]'); if (!t) return; var k = t.getAttribute('data-m');
      if (k === 'go') { on = !on; t.classList.toggle('on', on); t.querySelector('span').textContent = on ? 'Stop' : 'Start'; if (on) { ac().resume(); n = 0; next = ac().currentTime + 0.05; timer = setInterval(sched, 25); } else clearInterval(timer); }
      if (k === 'minus') bpm = Math.max(40, bpm - 1); if (k === 'plus') bpm = Math.min(240, bpm + 1);
      if (k === 'b-') beats = Math.max(1, beats - 1); if (k === 'b+') beats = Math.min(12, beats + 1);
      if (k === 'tap') { var now = performance.now(); taps = taps.filter(function (x) { return now - x < 2500; }); taps.push(now); if (taps.length > 1) bpm = Math.max(40, Math.min(240, Math.round(60000 / ((taps[taps.length - 1] - taps[0]) / (taps.length - 1))))); }
      $('[data-beats]').textContent = beats; paint();
    });
    sl.addEventListener('input', function () { bpm = +sl.value; out.textContent = bpm; });
    paint();
  }
  window.__lab = { open: open, openMany: openMany, state: st, save: save, result: result, loaded: loaded, ac: ac, cancel: cancel, pos: posNow, rec: rec, recording: recording };
})();
