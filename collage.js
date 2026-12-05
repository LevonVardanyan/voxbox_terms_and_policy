// VoxBox online video collage: 2–4 videos or photos in one frame, made in the browser (shared engine in video.js).
(function () {
  var root = document.getElementById('clab'); if (!root || !window.VBV) return;
  var $ = function (s) { return root.querySelector(s); };
  var items = [], st = { layout: 'side', shape: 'square' }, MAX = 60;
  var SHAPES = { square: [720, 720], portrait: [720, 1280], wide: [1280, 720] };
  VBV.hooks.msg = function (t) { $('[data-msg]').textContent = t; };
  VBV.hooks.prog = function (p) { $('[data-prog]').textContent = Math.round(p * 100) + '%'; };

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
    var ok = items.length >= 2; $('[data-save]').disabled = !ok; $('.cmore').hidden = items.length >= 4;
    $('[data-hint]').textContent = ok ? 'Your collage will be ' + fmt(length()) + ' long' + (items.some(function (i) { return i.video; }) ? ', as long as the shortest video' + (length() >= MAX ? ' (1 minute at most)' : '') : '') + '.' : 'Add one more video or photo.';
    show('ready');
  }
  function add(files) {
    files = Array.prototype.slice.call(files || []).filter(function (f) { return /^(video|image)\//.test(f.type); }); err('');
    if (!files.length) return;
    if (items.length + files.length > 4) { files = files.slice(0, 4 - items.length); err('A collage holds up to 4 videos or photos.'); }
    Promise.all(files.map(function (f) {
      var it = { file: f, url: URL.createObjectURL(f), video: /^video\//.test(f.type), dur: 0 };
      if (!it.video) return it;
      return new Promise(function (ok) { var v = document.createElement('video'); v.preload = 'metadata'; v.onloadedmetadata = function () { it.dur = isFinite(v.duration) ? v.duration : 0; ok(it.dur ? it : null); }; v.onerror = function () { ok(null); }; v.src = it.url; });
    })).then(function (list) { var good = list.filter(Boolean); if (good.length < list.length) err('A file could not be opened. Try MP4, MOV, JPG or PNG.'); items = items.concat(good); paint(); });
  }
  function save() {
    if (items.length < 2) return; show('saving'); $('[data-prog]').textContent = ''; VBV.hooks.msg('Getting ready…');
    var f, D = length(), S = SHAPES[st.shape], cs = cells(), names = items.map(function (it, i) { return 'c' + i + '.' + ext(it.file.name, it.video ? 'mp4' : 'jpg'); }), a = [], fl = '';
    items.forEach(function (it, i) {
      if (!it.video) a.push('-loop', '1', '-framerate', '30'); a.push('-t', D.toFixed(2), '-i', names[i]);
      fl += '[' + i + ':v]scale=' + cs[i].w + ':' + cs[i].h + ':force_original_aspect_ratio=increase,crop=' + cs[i].w + ':' + cs[i].h + ',setsar=1,fps=30[v' + i + '];';
    });
    fl += items.map(function (it, i) { return '[v' + i + ']'; }).join('') + 'xstack=inputs=' + items.length + ':layout=' + cs.map(function (c) { return c.x + '_' + c.y; }).join('|') + '[v]';
    var snd = -1; items.forEach(function (it, i) { if (snd < 0 && it.video) snd = i; });
    a.push('-filter_complex', fl, '-map', '[v]'); if (snd >= 0) a.push('-map', snd + ':a?');
    a.push('-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '23', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-t', D.toFixed(2), '-movflags', '+faststart', 'collage.mp4');
    VBV.engine().then(function (x) { f = x; VBV.hooks.msg('Making your collage…'); return items.reduce(function (p, it, i) { return p.then(function () { return it.file.arrayBuffer(); }).then(function (ab) { return f.writeFile(names[i], new Uint8Array(ab)); }); }, Promise.resolve()); })
      .then(function () { return f.exec(a); })
      .then(function (code) { if (code !== 0) throw new Error('ffmpeg ' + code); return f.readFile('collage.mp4'); })
      .then(function (data) {
        var blob = new Blob([data.buffer], { type: 'video/mp4' }), u = URL.createObjectURL(blob), l = $('[data-dl]');
        l.href = u; l.download = 'collage-voxbox.mp4'; l.querySelector('span').textContent = l.download + ' · ' + (blob.size / 1048576).toFixed(1) + ' MB';
        var pv = $('.s-done .pv'); pv.innerHTML = ''; var el = document.createElement('video'); el.src = u; el.controls = true; el.playsInline = true; pv.appendChild(el);
        names.concat(['collage.mp4']).forEach(function (n) { f.deleteFile(n).catch(function () {}); });
        show('done'); l.click();
      })
      .catch(function () { show('ready'); err(VBV.loaded() ? 'The collage could not be made here. Try shorter or smaller videos, or use the VoxBox app.' : 'The video engine could not be loaded. Check your connection and try again.'); });
  }
  root.querySelectorAll('input[type=file]').forEach(function (inp) { inp.addEventListener('change', function () { add(inp.files); inp.value = ''; }); });
  var dz = $('.drop');
  ['dragover', 'dragenter'].forEach(function (n) { root.addEventListener(n, function (ev) { ev.preventDefault(); dz.classList.add('over'); }); });
  ['dragleave', 'drop'].forEach(function (n) { root.addEventListener(n, function (ev) { ev.preventDefault(); dz.classList.remove('over'); }); });
  root.addEventListener('drop', function (ev) { add(ev.dataTransfer.files); });
  root.addEventListener('click', function (e) {
    var t = e.target.closest('[data-save],[data-again],[data-pick],[data-del],[data-up]'); if (!t || t.disabled) return;
    if (t.hasAttribute('data-save')) return save();
    if (t.hasAttribute('data-again')) { items = []; err(''); return show('empty'); }
    if (t.hasAttribute('data-pick')) st[t.getAttribute('data-pick')] = t.getAttribute('data-v');
    if (t.hasAttribute('data-del')) items.splice(+t.getAttribute('data-del'), 1);
    if (t.hasAttribute('data-up')) { var i = +t.getAttribute('data-up'); if (i > 0) items.splice(i - 1, 0, items.splice(i, 1)[0]); }
    paint();
  });
  window.__clab = { add: add, state: st, items: function () { return items; } };
})();
