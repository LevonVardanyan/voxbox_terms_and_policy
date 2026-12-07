// VoxBox online video collage: 2–4 videos or photos in one frame, made in the browser (shared engine in video.js).
(function () {
  var root = document.getElementById('clab'); if (!root || !window.VBV) return;
  var $ = function (s) { return root.querySelector(s); };
  var items = [], pending = 0, job = 0, st = { layout: 'side', shape: 'square' }, MAX = 60;
  var VEXT = /\.(mp4|m4v|mov|webm|mkv|avi|3gp)$/i, IEXT = /\.(jpe?g|png|gif|webp|bmp|avif|heic|heif)$/i;
  var SHAPES = { square: [720, 720], portrait: [720, 1280], wide: [1280, 720] };
  VBV.hooks.msg = function (t) { $('[data-msg]').textContent = t; };
  VBV.hooks.prog = function (p) { if (root.getAttribute('data-state') === 'saving') VBT.prog(root, p); };

  function show(s) { root.setAttribute('data-state', s); }
  function err(t) { root.querySelectorAll('[data-err]').forEach(function (e) { e.textContent = t || ''; }); }
  function fmt(s) { var m = Math.floor(s / 60), r = s - m * 60; return m + ':' + (r < 10 ? '0' : '') + r.toFixed(1); }
  function ext(n, d) { var m = /\.([a-z0-9]+)$/i.exec(n || ''); return m ? m[1].toLowerCase() : d; }
  function even(n) { return Math.floor(n / 2) * 2; }
  function layouts() { return items.length === 4 ? [['grid', 'Grid']] : [['side', 'Side by side'], ['stack', 'One above another']]; }
  function length() { var v = items.filter(function (i) { return i.video; }).map(function (i) { return i.dur; }); return Math.min(MAX, v.length ? Math.min.apply(null, v) : 5); }
  function cells() {   // size and place of each cell on the canvas
    var S = SHAPES[st.shape], W = S[0], H = S[1], n = items.length, out = [];
    for (var i = 0; i < n; i++) {
      if (st.layout === 'grid') out.push({ w: W / 2, h: H / 2, x: (i % 2) * W / 2, y: Math.floor(i / 2) * H / 2 });
      else if (st.layout === 'side') out.push({ w: even(W / n), h: H, x: i * even(W / n), y: 0 });
      else out.push({ w: W, h: even(H / n), x: 0, y: i * even(H / n) });
    }
    return out;
  }
  function paint() {
    if (!items.length) return show('empty');
    var ls = layouts(); if (!ls.some(function (l) { return l[0] === st.layout; })) st.layout = ls[0][0];
    $('[data-layouts]').innerHTML = ls.map(function (l) { return '<button class="chip' + (l[0] === st.layout ? ' on' : '') + '" data-pick="layout" data-v="' + l[0] + '">' + l[1] + '</button>'; }).join('');
    root.querySelectorAll('[data-pick="shape"]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-v') === st.shape); });
    var S = SHAPES[st.shape], pv = $('.cprev'), cs = cells(); pv.style.aspectRatio = S[0] + ' / ' + S[1]; pv.innerHTML = '';
    items.forEach(function (it, i) {
      var c = cs[i], el = document.createElement(it.video ? 'video' : 'img'); el.src = it.url; if (it.video) { el.muted = true; el.playsInline = true; el.preload = 'metadata'; }
      el.style.cssText = 'left:' + c.x / S[0] * 100 + '%;top:' + c.y / S[1] * 100 + '%;width:' + c.w / S[0] * 100 + '%;height:' + c.h / S[1] * 100 + '%'; pv.appendChild(el);
    });
    var box = $('[data-list]'); box.innerHTML = '';
    items.forEach(function (it, i) {
      var r = document.createElement('div'); r.className = 'filecard';
      r.innerHTML = '<span class="sq">' + (i + 1) + '</span><span class="t"><b></b><span></span></span><button class="chip" data-up="' + i + '" aria-label="Move up">↑</button><button class="chip" data-del="' + i + '" aria-label="Remove">✕</button>';
      r.querySelector('b').textContent = it.file.name; r.querySelector('.t span').textContent = it.video ? fmt(it.dur) : 'Photo'; box.appendChild(r);
    });
    var ok = items.length >= 2; $('[data-save]').disabled = !ok; $('.cmore').hidden = items.length + pending >= 4;
    $('[data-hint]').textContent = ok ? 'Your collage will be ' + fmt(length()) + ' long' + (items.some(function (i) { return i.video; }) ? ', as long as the shortest video' + (length() >= MAX ? ' (1 minute at most)' : '') : '') + '.' : 'Add one more video or photo.';
    show('ready');
  }
  // what a file is: by its type, or by its name when the browser gives no type (.mkv, .heic …)
  function kind(f) {
    var t = f.type || '';
    if (/^video\//.test(t) || ((!t || t === 'application/octet-stream') && VEXT.test(f.name))) return 'video';
    if (/^image\//.test(t) || ((!t || t === 'application/octet-stream') && IEXT.test(f.name))) return 'image';
    return '';
  }
  function check(f, k) {   // the browser must be able to show it, or ffmpeg will not get a picture from it either
    var it = { file: f, url: URL.createObjectURL(f), video: k === 'video', dur: 0 };
    return new Promise(function (ok) {
      function bad() { URL.revokeObjectURL(it.url); ok({ bad: f.name, heic: /\.(heic|heif)$/i.test(f.name) }); }
      if (!it.video) { var im = new Image(); im.onload = function () { ok(it); }; im.onerror = bad; im.src = it.url; return; }
      var v = document.createElement('video'); v.preload = 'metadata'; v.muted = true;
      v.onloadedmetadata = function () { it.dur = isFinite(v.duration) ? v.duration : 0; if (it.dur) ok(it); else bad(); }; v.onerror = bad; v.src = it.url;
    });
  }
  function add(files) {
    files = Array.prototype.slice.call(files || []); err(''); if (!files.length) return;
    var good = files.filter(function (f) { return kind(f); }), skipped = files.length - good.length, msgs = [];
    if (skipped) msgs.push(skipped === 1 && files.length === 1 ? '“' + files[0].name + '” is not a video or photo.' : skipped + ' file' + (skipped > 1 ? 's are' : ' is') + ' not a video or photo.');
    var room = 4 - items.length - pending;   // files still opening count too: two quick drops cannot pass 4
    if (good.length > room) { good = good.slice(0, Math.max(0, room)); msgs.push('A collage holds up to 4 videos or photos.'); }
    err(msgs.join(' ')); if (!good.length) return;
    pending += good.length; if (!items.length) show('loading');
    Promise.all(good.map(function (f) { return check(f, kind(f)); })).then(function (list) {
      pending -= good.length;
      var ok = list.filter(function (x) { return !x.bad; }), bad = list.filter(function (x) { return x.bad; });
      if (bad.length) msgs.push(bad.some(function (x) { return x.heic; }) ? 'HEIC photos cannot be opened in this browser. Save them as JPG and try again.' : (bad.length > 1 ? bad.length + ' files' : '“' + bad[0].bad + '”') + ' could not be opened. Try MP4, MOV, JPG or PNG.');
      items = items.concat(ok); paint(); if (msgs.length) err(msgs.join(' '));
    });
  }
  function drop(i) { var it = items.splice(i, 1)[0]; if (it) URL.revokeObjectURL(it.url); }
  function reset() { items.forEach(function (it) { URL.revokeObjectURL(it.url); }); items = []; VBT.clear(root); $('.s-done .pv').innerHTML = ''; $('.cprev').innerHTML = ''; err(''); show('empty'); }
  function save() {
    if (items.length < 2) return; err(''); show('saving'); VBT.prog(root, -1); VBV.hooks.msg('Getting ready…');
    var my = ++job, CANCEL = {}, live = function (v) { if (my !== job) throw CANCEL; return v; };
    var f, D = length(), S = SHAPES[st.shape], cs = cells(), names = items.map(function (it, i) { return 'c' + i + '.' + ext(it.file.name, it.video ? 'mp4' : 'jpg'); }), a = [], fl = '';
    items.forEach(function (it, i) {
      if (!it.video) a.push('-loop', '1', '-framerate', '30'); a.push('-t', D.toFixed(2), '-i', names[i]);
      fl += '[' + i + ':v]scale=' + cs[i].w + ':' + cs[i].h + ':force_original_aspect_ratio=increase,crop=' + cs[i].w + ':' + cs[i].h + ',setsar=1,fps=30[v' + i + '];';
    });
    fl += items.map(function (it, i) { return '[v' + i + ']'; }).join('') + 'xstack=inputs=' + items.length + ':layout=' + cs.map(function (c) { return c.x + '_' + c.y; }).join('|') + '[v]';
    var snd = -1; items.forEach(function (it, i) { if (snd < 0 && it.video) snd = i; });
    a.push('-filter_complex', fl, '-map', '[v]'); if (snd >= 0) a.push('-map', snd + ':a?');
    a.push('-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '23', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-t', D.toFixed(2), '-movflags', '+faststart', 'collage.mp4');
    var all = names.concat(['collage.mp4']);
    VBV.engine().then(function (x) { live(); f = x; VBV.hooks.msg('Making your collage…'); return items.reduce(function (p, it, i) { return p.then(function () { live(); return it.file.arrayBuffer(); }).then(function (ab) { return f.writeFile(names[i], new Uint8Array(ab)); }); }, Promise.resolve()); })
      .then(function () { live(); return f.exec(a); })
      .then(function (code) { live(); if (code !== 0) throw new Error('ffmpeg ' + code); return f.readFile('collage.mp4'); })
      .then(function (data) {
        live(); VBV.clean(f, all);
        var blob = new Blob([data.buffer], { type: 'video/mp4' }), u = VBT.done(root, blob, 'collage-voxbox.mp4', 'video');
        var pv = $('.s-done .pv'); pv.innerHTML = ''; var el = document.createElement('video'); el.src = u; el.controls = true; el.playsInline = true; pv.appendChild(el);
        show('done'); $('[data-dl]').click();
      })
      .catch(function (x) { VBV.clean(f, all); if (x === CANCEL || my !== job) return; show('ready'); err(VBV.loaded() ? 'The collage could not be made here. Try shorter or smaller videos, or use the VoxBox app.' : 'The video engine could not be loaded. Check your connection and try again.'); });
  }
  root.querySelectorAll('input[type=file]').forEach(function (inp) { inp.addEventListener('change', function () { add(inp.files); inp.value = ''; }); });
  VBT.pageDrop(function (fs) { if (root.getAttribute('data-state') === 'done') reset(); add(fs); }, function () { return root.getAttribute('data-state') === 'saving'; });
  VBT.guard(function () { return root.getAttribute('data-state') === 'saving'; });
  root.addEventListener('click', function (e) {
    var t = e.target.closest('[data-save],[data-again],[data-pick],[data-del],[data-up],[data-cancel]'); if (!t || t.disabled) return;
    if (t.hasAttribute('data-save')) return save();
    if (t.hasAttribute('data-cancel')) { job++; VBV.cancel(); return paint(); }
    if (t.hasAttribute('data-again')) return reset();
    if (t.hasAttribute('data-pick')) st[t.getAttribute('data-pick')] = t.getAttribute('data-v');
    if (t.hasAttribute('data-del')) drop(+t.getAttribute('data-del'));
    if (t.hasAttribute('data-up')) { var i = +t.getAttribute('data-up'); if (i > 0) items.splice(i - 1, 0, items.splice(i, 1)[0]); }
    paint();
  });
  window.__clab = { add: add, state: st, items: function () { return items; } };
})();
