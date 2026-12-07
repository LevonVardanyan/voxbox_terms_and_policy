// VoxBox online video tools. The video is processed in the visitor's browser (ffmpeg compiled to
// WebAssembly, loaded only when needed). Nothing is uploaded.
(function () {
  var CORE = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd/';
  var ff = null, loading = null, hooks = { msg: function () {}, prog: function () {} };
  function msg(t) { hooks.msg(t); }
  // ── the engine: two small files from this site, the big one from the CDN (cached by the browser) ──
  function script(src) { return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }
  function blobUrl(u, type, onp) {
    return fetch(u).then(function (r) {
      if (!r.ok) throw new Error('load'); var total = +r.headers.get('content-length') || 0;
      if (!r.body || !onp) return r.arrayBuffer();
      var rd = r.body.getReader(), parts = [], got = 0;
      return (function pump() { return rd.read().then(function (x) { if (x.done) return new Blob(parts).arrayBuffer(); parts.push(x.value); got += x.value.length; onp(got, total); return pump(); }); })();
    }).then(function (ab) { return URL.createObjectURL(new Blob([ab], { type: type })); });
  }
  function engine() {
    if (ff) return Promise.resolve(ff);
    return loading || (loading = script('/vendor/ffmpeg/ffmpeg.js').then(function () {
      msg('Getting the video engine ready…');
      return Promise.all([blobUrl(CORE + 'ffmpeg-core.js', 'text/javascript'), blobUrl(CORE + 'ffmpeg-core.wasm', 'application/wasm', function (g) { msg('Getting the video engine ready… ' + (g / 1048576).toFixed(0) + ' MB'); })]);
    }).then(function (u) {
      var f = new FFmpegWASM.FFmpeg();
      f.on('progress', function (p) { if (p.progress > 0 && p.progress <= 1) hooks.prog(p.progress); });
      return f.load({ coreURL: u[0], wasmURL: u[1] }).then(function () { ff = f; return f; });
    }).catch(function (e) { loading = null; throw e; }));
  }

  // Cancel: stop the engine where it is (the next job loads it again)
  function cancel() { var f = ff; ff = null; loading = null; if (f) { try { f.terminate(); } catch (e) {} } }
  // delete work files; a stopped engine has none left
  function clean(f, names) { names.forEach(function (n) { if (!n || !f || !f.loaded) return; try { f.deleteFile(n).catch(function () {}); } catch (e) {} }); }
  window.VBV = { engine: engine, hooks: hooks, loaded: function () { return !!ff; }, cancel: cancel, clean: clean };
  var root = document.getElementById('vlab'); if (!root) return;
  var tool = root.getAttribute('data-tool');
  var $ = function (s) { return root.querySelector(s); };
  var file = null, music = null, dur = 0, url = '', job = 0;
  hooks.msg = function (t) { root.querySelectorAll('[data-msg]').forEach(function (e) { e.textContent = t; }); };
  hooks.prog = function (p) { if (root.getAttribute('data-state') === 'saving') VBT.prog(root, p); };
  var st = { start: 0, end: 1, cut: 'exact', mode: 'replace', vol: 100, gstart: 0, glen: 4, gw: 480 };
  var vid = $('video');

  function show(s) { root.setAttribute('data-state', s); }
  function fmt(s) { var m = Math.floor(s / 60), r = s - m * 60; return m + ':' + (r < 10 ? '0' : '') + r.toFixed(1); }
  function err(t) { root.querySelectorAll('[data-err]').forEach(function (e) { e.textContent = t || ''; }); }
  function ext(n, d) { var m = /\.([a-z0-9]+)$/i.exec(n || ''); return m ? m[1].toLowerCase() : d; }

  // ── screen ──
  function info() {
    var a = $('[data-start]'), z = $('[data-end]'), l = $('[data-len]');
    if (tool === 'vtrim') { a.textContent = fmt(st.start * dur); z.textContent = fmt(st.end * dur); l.textContent = fmt((st.end - st.start) * dur); }
    if (tool === 'vgif') { $('[data-gstart]').textContent = fmt(st.gstart); $('[data-glen]').textContent = st.glen + ' s'; }
    if (tool === 'vmusic') { $('[data-vol]').textContent = st.vol + '%'; $('[data-mname]').textContent = music ? music.name : 'No music chosen yet'; $('[data-save]').disabled = !music; }
  }
  var AUD = /\.(mp3|wav|m4a|aac|ogg|oga|opus|flac|aif|aiff|caf|amr|wma)$/i;
  function isAudio(f) { return /^audio\//.test(f.type) || (!/^video\//.test(f.type) && AUD.test(f.name)); }
  function setMusic(f) { music = f || null; err(''); info(); }
  function open(f) {
    if (!f) return; err('');
    if (tool === 'vmusic' && file && isAudio(f)) return setMusic(f);   // a song dropped on the page with a video open: it is the music
    if (isAudio(f)) return err('“' + f.name + '” is a sound, not a video. Choose a video file.');
    if (f.size > 900 * 1048576) return err('This video is too big for the browser. Use the VoxBox app for long videos.');
    file = f; if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(f); show('loading'); msg('Opening ' + f.name + '…');
    vid.onloadedmetadata = function () {
      dur = isFinite(vid.duration) ? vid.duration : 0; if (!dur) { show('empty'); return err('This video could not be read.'); }
      st.start = 0; st.end = 1; st.gstart = 0; st.glen = Math.min(4, Math.max(1, Math.floor(dur)));
      root.querySelectorAll('input[data-k]').forEach(function (i) { var k = i.getAttribute('data-k'); if (k === 'start') i.value = 0; if (k === 'end') i.value = 1000; if (k === 'gstart') { i.max = Math.max(0, Math.floor((dur - 1) * 10)); i.value = 0; } if (k === 'glen') { i.max = Math.min(10, Math.max(1, Math.floor(dur))); i.value = st.glen; } });
      $('[data-name]').textContent = f.name; $('[data-dur]').textContent = fmt(dur) + ' · ' + (f.size / 1048576).toFixed(1) + ' MB'; show('ready'); info();
    };
    vid.onerror = function () { file = null; show('empty'); err('“' + f.name + '” could not be opened. Try an MP4, MOV or WebM file.'); };
    vid.src = url;
  }
  function args(inN, outN, musN, webm) {
    var a = st.start * dur, len = (st.end - st.start) * dur, ac = webm ? ['-c:a', 'libopus'] : ['-c:a', 'aac', '-b:a', '160k'], v = (st.vol / 100).toFixed(2);
    if (tool === 'vtrim' && st.cut === 'exact') return ['-ss', a.toFixed(3), '-i', inN, '-t', len.toFixed(3), '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '21', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', outN];
    if (tool === 'vtrim') return ['-ss', a.toFixed(3), '-i', inN, '-t', len.toFixed(3), '-c', 'copy', '-avoid_negative_ts', 'make_zero', outN];
    if (tool === 'vmute') return ['-i', inN, '-c', 'copy', '-an', outN];
    if (tool === 'vgif') return ['-ss', st.gstart.toFixed(2), '-t', String(st.glen), '-i', inN, '-vf', 'fps=12,scale=' + st.gw + ':-2:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=128[p];[s1][p]paletteuse', '-loop', '0', outN];
    if (st.mode === 'mix') return ['-i', inN, '-i', musN, '-filter_complex', '[1:a]volume=' + v + '[m];[0:a][m]amix=inputs=2:duration=first:dropout_transition=0:normalize=0[a]', '-map', '0:v:0', '-map', '[a]', '-c:v', 'copy'].concat(ac, ['-t', dur.toFixed(3), outN]);
    return ['-i', inN, '-i', musN, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy'].concat(ac, ['-af', 'volume=' + v, '-t', dur.toFixed(3), outN]);
  }
  function save() {
    if (!file) return; vid.pause(); err(''); show('saving'); VBT.prog(root, -1); msg('Getting ready…');
    var e = ext(file.name, 'mp4'), webm = e === 'webm', inN = 'in.' + e, outE = tool === 'vgif' ? 'gif' : webm && !(tool === 'vtrim' && st.cut === 'exact') ? 'webm' : 'mp4', outN = 'out.' + outE, musN = music ? 'music.' + ext(music.name, 'mp3') : '';
    var f, my = ++job, CANCEL = {}, live = function (v) { if (my !== job) throw CANCEL; return v; };
    engine().then(function (x) { live(); f = x; msg('Working…'); return file.arrayBuffer(); })
      .then(function (ab) { live(); return f.writeFile(inN, new Uint8Array(ab)); })
      .then(function () { live(); return music ? music.arrayBuffer().then(function (ab) { return f.writeFile(musN, new Uint8Array(ab)); }) : null; })
      .then(function () { live(); return f.exec(args(inN, outN, musN, webm)); })
      .then(function (code) {   // a video without sound cannot be mixed: put the music on instead
        live();
        if (code !== 0 && tool === 'vmusic' && st.mode === 'mix') { st.mode = 'replace'; var a = args(inN, outN, musN, webm); st.mode = 'mix'; return f.exec(a); }
        return code;
      })
      .then(function (code) { live(); if (code !== 0) throw new Error('ffmpeg ' + code); return f.readFile(outN); })
      .then(function (data) {
        live(); clean(f, [inN, outN, musN]);
        var blob = new Blob([data.buffer], { type: outE === 'gif' ? 'image/gif' : 'video/' + outE });
        var u = VBT.done(root, blob, file.name.replace(/\.[^.]+$/, '').replace(/-voxbox$/, '') + '-voxbox.' + outE, outE === 'gif' ? 'gif' : 'video');
        var pv = $('.s-done .pv'); pv.innerHTML = ''; var el = document.createElement(outE === 'gif' ? 'img' : 'video'); el.src = u; if (outE !== 'gif') { el.controls = true; el.playsInline = true; } pv.appendChild(el);
        show('done'); $('[data-dl]').click();
      })
      .catch(function (x) {
        clean(f, [inN, outN, musN]); if (x === CANCEL || my !== job) return;
        show('ready'); err(ff ? 'This video could not be processed here. Try another file, or use the VoxBox app.' : 'The video engine could not be loaded. Check your connection and try again.');
      });
  }
  function cancelJob() { job++; cancel(); show(file ? 'ready' : 'empty'); }
  function again() { vid.pause(); file = null; music = null; input.value = ''; if (mi) mi.value = ''; err(''); VBT.clear(root); $('.s-done .pv').innerHTML = ''; if (url) { vid.onerror = vid.onloadedmetadata = null; vid.removeAttribute('src'); vid.load(); URL.revokeObjectURL(url); url = ''; } show('empty'); }

  var input = $('input[data-video]');
  input.addEventListener('change', function () { open(input.files[0]); });
  function busy() { var s = root.getAttribute('data-state'); return s === 'saving' || s === 'loading'; }
  VBT.pageDrop(function (fs) {   // Add music: a video and a song dropped together go to their places
    var list = Array.prototype.slice.call(fs), v = list.filter(function (x) { return !isAudio(x); })[0], a = list.filter(isAudio)[0];
    if (tool === 'vmusic' && v && a) { open(v); return setMusic(a); }
    open(v || a);
  }, busy);
  VBT.guard(function () { return root.getAttribute('data-state') === 'saving'; });
  var mi = $('input[data-music]'); if (mi) mi.addEventListener('change', function () { setMusic(mi.files[0]); });
  root.addEventListener('click', function (e) {
    var t = e.target.closest('[data-save],[data-again],[data-pick],[data-cancel]'); if (!t || t.disabled) return;
    if (t.hasAttribute('data-save')) save();
    else if (t.hasAttribute('data-cancel')) cancelJob();
    else if (t.hasAttribute('data-again')) again();
    else { var k = t.getAttribute('data-pick'), v = t.getAttribute('data-v'); st[k] = k === 'gw' ? +v : v; root.querySelectorAll('[data-pick="' + k + '"]').forEach(function (b) { b.classList.toggle('on', b === t); }); }
  });
  root.addEventListener('input', function (e) {
    var k = e.target.getAttribute('data-k'); if (!k) return; var v = +e.target.value;
    if (k === 'start') { st.start = Math.min(v / 1000, st.end - 0.01); e.target.value = st.start * 1000; vid.currentTime = st.start * dur; }
    if (k === 'end') { st.end = Math.max(v / 1000, st.start + 0.01); e.target.value = st.end * 1000; vid.currentTime = st.end * dur; }
    if (k === 'vol') st.vol = v;
    if (k === 'gstart') { st.gstart = v / 10; vid.currentTime = st.gstart; }
    if (k === 'glen') st.glen = v;
    info();
  });
  if (tool === 'vtrim') vid.addEventListener('timeupdate', function () { if (!vid.paused && vid.currentTime >= st.end * dur) { vid.pause(); vid.currentTime = st.start * dur; } });
  window.__vlab = { open: open, state: st, save: save, setMusic: setMusic, cancel: cancelJob };
})();
