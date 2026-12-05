// VoxBox online video editor: clips in a row, trim, split, reorder, text, music, export.
// Everything runs in the browser (preview with the page's own <video>; export with the shared
// ffmpeg engine from video.js). Nothing is uploaded.
(function () {
  var root = document.getElementById('ved'); if (!root || !window.VBV) return;
  var $ = function (s) { return root.querySelector(s); };
  var SHAPES = { wide: [1280, 720], tall: [720, 1280], square: [720, 720] }, PPS = 46, MAXLEN = 300;
  var clips = [], texts = [], music = null, st = { shape: 'wide', fit: 'fill', sound: 100 };
  var nid = 1, sel = null, pos = 0, playing = false, raf = 0, photoT0 = 0, photoBase = 0, cur = -1;
  var stage = $('.ved-stage'), vid = $('.ved-stage video'), img = $('.ved-stage img'), layer = $('.ved-texts'), aud = new Audio();
  var strip = $('.ved-clips'), trow = $('.ved-trow'), mrow = $('.ved-mrow'), head = $('.ved-head'), panel = $('.ved-panel'), scroll = $('.ved-scroll');

  function fmt(s) { var m = Math.floor(s / 60), r = s - m * 60; return m + ':' + (r < 10 ? '0' : '') + r.toFixed(1); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function len(c) { return c.b - c.a; }
  function total() { return clips.reduce(function (s, c) { return s + len(c); }, 0); }
  function startOf(i) { var s = 0; for (var k = 0; k < i; k++) s += len(clips[k]); return s; }
  function locate(t) { var s = 0; for (var i = 0; i < clips.length; i++) { var l = len(clips[i]); if (t < s + l || i === clips.length - 1) return { i: i, off: Math.max(0, Math.min(l, t - s)) }; s += l; } return { i: -1, off: 0 }; }
  function status(t) { $('[data-status]').textContent = t || ''; }
  function show(s) { root.setAttribute('data-state', s); }
  function byId(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }

  // ── adding things ──
  function meta(file, url) {
    return new Promise(function (ok) {
      var v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto';
      v.onloadeddata = function () {
        var d = isFinite(v.duration) ? v.duration : 0, done = function (th) { ok(d ? { dur: d, thumb: th } : null); };
        try { var c = document.createElement('canvas'); c.width = 160; c.height = Math.round(160 * v.videoHeight / (v.videoWidth || 1)) || 90; c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); done(c.toDataURL('image/jpeg', 0.6)); } catch (e) { done(''); }
      };
      v.onerror = function () { ok(null); }; v.src = url;
    });
  }
  function addFiles(files) {
    files = Array.prototype.slice.call(files || []); if (!files.length) return; status('Opening…'); var bad = 0;
    files.reduce(function (p, f) {
      return p.then(function () {
        var url = URL.createObjectURL(f);
        if (/^image\//.test(f.type)) { clips.push({ id: nid++, file: f, url: url, kind: 'photo', dur: 3, a: 0, b: 3, thumb: url, name: f.name }); return; }
        if (!/^video\//.test(f.type)) { bad++; return; }
        return meta(f, url).then(function (m) { if (!m) { bad++; return; } clips.push({ id: nid++, file: f, url: url, kind: 'video', dur: m.dur, a: 0, b: m.dur, thumb: m.thumb, name: f.name }); });
      });
    }, Promise.resolve()).then(function () {
      status(bad ? bad + ' file' + (bad > 1 ? 's' : '') + ' could not be opened. Try MP4, MOV, JPG or PNG.' : '');
      if (clips.length) { show('main'); if (cur < 0) seek(0); draw(); }
    });
  }
  function addMusic(f) {
    if (!f) return; var url = URL.createObjectURL(f), a = new Audio(); a.preload = 'metadata';
    a.onloadedmetadata = function () { music = { file: f, url: url, name: f.name, vol: 80, dur: a.duration || 0 }; aud.src = url; sel = { k: 'music' }; draw(); };
    a.onerror = function () { status('This music file could not be opened. Try MP3, WAV or M4A.'); }; a.src = url;
  }
  function addText() {
    var t = { id: nid++, text: 'Your text', start: Math.min(pos, Math.max(0, total() - 1)), len: Math.min(3, Math.max(1, total() - pos)), pos: 'bot' };
    texts.push(t); sel = { k: 'text', id: t.id }; draw(); var i = panel.querySelector('input[data-text]'); if (i) { i.focus(); i.select(); }
  }
  function demo() {
    status('Loading the demo clips…');
    var list = [['/media/demo/photo_to_video.mp4', 'Beach.mp4', 'video/mp4'], ['/media/demo/lighthouse_in.jpg', 'Lighthouse.jpg', 'image/jpeg'], ['/media/demo/captions.mp4', 'Kitchen.mp4', 'video/mp4']];
    Promise.all(list.map(function (x) { return fetch(x[0]).then(function (r) { return r.blob(); }).then(function (b) { return new File([b], x[1], { type: x[2] }); }); }))
      .then(addFiles, function () { status('The demo could not be loaded.'); });
  }

  // ── preview ──
  function fitStage() {
    var S = SHAPES[st.shape], wr = stage.parentNode, k = Math.min((wr.clientWidth - 20) / S[0], (wr.clientHeight - 20) / S[1]); stage.style.width = Math.max(40, S[0] * k) + 'px'; stage.style.height = Math.max(40, S[1] * k) + 'px';
    vid.style.objectFit = img.style.objectFit = st.fit === 'fill' ? 'cover' : 'contain';
    layer.style.fontSize = (stage.clientHeight * 0.07) + 'px';
  }
  function paintTexts() {
    layer.innerHTML = texts.filter(function (t) { return pos >= t.start && pos < t.start + t.len; }).map(function (t) { return '<span class="p-' + t.pos + '">' + esc(t.text) + '</span>'; }).join('');
  }
  function showClip(i, off) {
    var c = clips[i]; if (!c) return;
    if (c.kind === 'photo') { vid.pause(); vid.hidden = true; img.hidden = false; if (img.getAttribute('data-id') !== String(c.id)) { img.src = c.url; img.setAttribute('data-id', c.id); } }
    else {
      img.hidden = true; vid.hidden = false;
      if (vid.getAttribute('data-id') !== String(c.id)) { vid.src = c.url; vid.setAttribute('data-id', c.id); }
      try { vid.currentTime = c.a + off; } catch (e) {}
    }
    cur = i;
  }
  function place() {
    head.style.transform = 'translateX(' + pos * PPS + 'px)'; $('[data-time]').textContent = fmt(pos); $('[data-len]').textContent = fmt(total()); paintTexts();
  }
  function seek(t) {
    pos = Math.max(0, Math.min(total(), t)); var l = locate(pos); if (l.i >= 0) showClip(l.i, l.off);
    if (playing) startClip(l.i, l.off); place(); paintPanelLight();
  }
  function startClip(i, off) {
    var c = clips[i]; if (!c) return stop();
    showClip(i, off); vid.volume = Math.min(1, st.sound / 100); vid.muted = st.sound === 0;
    if (c.kind === 'video') { var p = vid.play(); if (p && p.catch) p.catch(function () {}); } else { photoT0 = performance.now(); photoBase = off; }
    if (music) { aud.volume = Math.min(1, music.vol / 100); var mt = startOf(i) + off; if (mt < music.dur) { try { aud.currentTime = mt; } catch (e) {} var q = aud.play(); if (q && q.catch) q.catch(function () {}); } else aud.pause(); }
  }
  function tick() {
    if (!playing) return; var c = clips[cur]; if (!c) return stop();
    var off = c.kind === 'video' ? vid.currentTime - c.a : photoBase + (performance.now() - photoT0) / 1000;
    if (off >= len(c) - 0.03 || (c.kind === 'video' && vid.ended)) {
      if (cur + 1 >= clips.length) { pos = total(); place(); return stop(); }
      startClip(cur + 1, 0); off = 0;
    }
    pos = startOf(cur) + Math.max(0, off); place();
    var x = pos * PPS; if (x > scroll.scrollLeft + scroll.clientWidth - 40 || x < scroll.scrollLeft) scroll.scrollLeft = Math.max(0, x - 60);
    raf = requestAnimationFrame(tick);
  }
  function play() { if (!clips.length) return; if (pos >= total() - 0.05) pos = 0; playing = true; var l = locate(pos); startClip(l.i, l.off); root.classList.add('playing'); cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); }
  function stop() { playing = false; vid.pause(); aud.pause(); cancelAnimationFrame(raf); root.classList.remove('playing'); }

  // ── timeline + panel ──
  function draw() {
    if (!clips.length) { stop(); show('empty'); return; }
    if (pos > total()) pos = total();
    fitStage();
    var W = Math.max(total() * PPS + 90, scroll.clientWidth);
    $('.ved-inner').style.width = W + 'px';
    strip.innerHTML = clips.map(function (c, i) {
      return '<button class="vc' + (sel && sel.k === 'clip' && sel.id === c.id ? ' sel' : '') + '" data-clip="' + c.id + '" style="width:' + Math.max(24, len(c) * PPS) + 'px;' + (c.thumb ? 'background-image:url(' + c.thumb + ')' : '') + '"><b>' + (i + 1) + '</b><i>' + fmt(len(c)) + '</i></button>';
    }).join('') + '<button class="vadd" data-add aria-label="Add videos or photos" title="Add videos or photos"><i class="ms">add</i></button>';
    var rl = $('.ved-ruler'), T = W / PPS, r = '';
    for (var s = 0; s <= T; s += 2) r += '<span style="left:' + s * PPS + 'px">' + (s === 0 ? '0' : Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2)) + '</span>';
    for (s = 0; s <= T; s += 0.5) r += '<i style="left:' + s * PPS + 'px"' + (s % 2 === 0 ? ' class="big"' : '') + '></i>';
    rl.innerHTML = r;
    trow.innerHTML = texts.map(function (t) { return '<button class="vt' + (sel && sel.k === 'text' && sel.id === t.id ? ' sel' : '') + '" data-textid="' + t.id + '" style="left:' + t.start * PPS + 'px;width:' + Math.max(30, t.len * PPS) + 'px">' + esc(t.text) + '</button>'; }).join('');
    mrow.innerHTML = music ? '<button class="vm' + (sel && sel.k === 'music' ? ' sel' : '') + '" data-musicsel style="width:' + Math.max(40, Math.min(music.dur, total()) * PPS) + 'px"><span class="ms">music_note</span>' + esc(music.name) + '</button>' : '';
    trow.hidden = !texts.length; mrow.hidden = !music;
    root.querySelectorAll('[data-pick]').forEach(function (b) { b.classList.toggle('on', st[b.getAttribute('data-pick')] === b.getAttribute('data-v')); });
    $('[data-toolong]').hidden = total() <= MAXLEN; $('[data-export]').disabled = total() > MAXLEN || total() < 0.2;
    place(); paintPanel();
  }
  function slider(label, attr, min, max, val, step, out) { return '<div class="ctl"><div class="ctl-h"><b>' + label + '</b><span data-o="' + attr + '">' + out + '</span></div><input type="range" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '" data-s="' + attr + '" aria-label="' + label + '"></div>'; }
  function paintPanel() {
    var h = '', c, t;
    if (sel && sel.k === 'clip' && (c = byId(clips, sel.id))) {
      var i = clips.indexOf(c), s0 = startOf(i), can = pos > s0 + 0.2 && pos < s0 + len(c) - 0.2;
      h = '<div class="pn-h"><b>Clip ' + (i + 1) + ': ' + esc(c.name) + '</b><span>' + fmt(len(c)) + '</span></div><div class="pn-row">' +
        '<button class="chip" data-act="split"' + (can ? '' : ' disabled') + '><i class="ms">content_cut</i>Split</button>' +
        '<button class="chip" data-act="left"' + (i ? '' : ' disabled') + '>← Earlier</button><button class="chip" data-act="right"' + (i < clips.length - 1 ? '' : ' disabled') + '>Later →</button>' +
        '<button class="chip" data-act="del"><i class="ms">delete</i>Delete</button></div>' + (can ? '' : '<p class="small">To split, move the white line onto this clip.</p>') +
        (c.kind === 'photo' ? slider('Show for', 'photo', 1, 10, len(c), 0.5, len(c) + ' s')
          : slider('Start', 'a', 0, c.dur, c.a, 0.1, fmt(c.a)) + slider('End', 'b', 0, c.dur, c.b, 0.1, fmt(c.b)));
    } else if (sel && sel.k === 'text' && (t = byId(texts, sel.id))) {
      h = '<div class="pn-h"><b>Text</b><button class="chip" data-act="deltext"><i class="ms">delete</i>Delete</button></div>' +
        '<input class="tname" data-text value="' + esc(t.text) + '" maxlength="80" aria-label="Text">' +
        '<div class="pn-row" style="margin-top:10px">' + [['top', 'Top'], ['mid', 'Middle'], ['bot', 'Bottom']].map(function (p) { return '<button class="chip' + (t.pos === p[0] ? ' on' : '') + '" data-tpos="' + p[0] + '">' + p[1] + '</button>'; }).join('') + '</div>' +
        slider('Shows at', 'tstart', 0, Math.max(0, total() - 0.5), t.start, 0.1, fmt(t.start)) + slider('Stays for', 'tlen', 0.5, Math.max(1, total()), t.len, 0.1, t.len.toFixed(1) + ' s');
    } else if (sel && sel.k === 'music' && music) {
      h = '<div class="pn-h"><b>' + esc(music.name) + '</b><button class="chip" data-act="delmusic"><i class="ms">delete</i>Remove</button></div>' + slider('Music volume', 'mvol', 0, 100, music.vol, 1, music.vol + '%');
    } else {
      h = '<p class="small" style="margin-bottom:10px">Tap a clip, a text or the music to change it.</p>' + slider('Sound of the videos', 'sound', 0, 100, st.sound, 1, st.sound + '%');
    }
    panel.innerHTML = h;
  }
  function paintPanelLight() { if (sel && sel.k === 'clip' && !panel.contains(document.activeElement)) paintPanel(); }   // Split button follows the white line

  function act(a) {
    var c = sel && sel.k === 'clip' ? byId(clips, sel.id) : null, i = c ? clips.indexOf(c) : -1;
    if (a === 'split' && c) {
      var d = pos - startOf(i); if (d < 0.2 || d > len(c) - 0.2) return;
      var n = { id: nid++, file: c.file, url: c.url, kind: c.kind, dur: c.dur, a: c.a + d, b: c.b, thumb: c.thumb, name: c.name }; c.b = c.a + d; clips.splice(i + 1, 0, n); sel = { k: 'clip', id: n.id };
    } else if (a === 'left' && i > 0) { clips.splice(i - 1, 0, clips.splice(i, 1)[0]); }
    else if (a === 'right' && i >= 0 && i < clips.length - 1) { clips.splice(i + 1, 0, clips.splice(i, 1)[0]); }
    else if (a === 'del' && c) { clips.splice(i, 1); sel = null; vid.removeAttribute('data-id'); img.removeAttribute('data-id'); }
    else if (a === 'deltext') { texts = texts.filter(function (t) { return t.id !== sel.id; }); sel = null; }
    else if (a === 'delmusic') { music = null; aud.pause(); aud.removeAttribute('src'); sel = null; }
    stop(); draw(); if (clips.length) seek(Math.min(pos, total()));
  }

  // ── export ──
  function wrap(g, text, maxW) { var words = text.split(/\s+/), lines = [], l = ''; words.forEach(function (w) { var t = l ? l + ' ' + w : w; if (g.measureText(t).width > maxW && l) { lines.push(l); l = w; } else l = t; }); if (l) lines.push(l); return lines; }
  function textPng(t, W, H) {
    var c = document.createElement('canvas'); c.width = W; c.height = H; var g = c.getContext('2d'), fs = Math.round(H * 0.07);
    g.font = '700 ' + fs + 'px Roboto, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    var lines = wrap(g, t.text, W * 0.86), lh = fs * 1.25, cy = t.pos === 'top' ? H * 0.12 + (lines.length - 1) * lh / 2 : t.pos === 'mid' ? H / 2 : H * 0.88 - (lines.length - 1) * lh / 2;
    lines.forEach(function (ln, k) { var y = cy + (k - (lines.length - 1) / 2) * lh; g.strokeStyle = 'rgba(0,0,0,.85)'; g.lineWidth = fs * 0.16; g.strokeText(ln, W / 2, y); g.fillStyle = '#fff'; g.fillText(ln, W / 2, y); });
    return new Promise(function (ok) { c.toBlob(function (b) { b.arrayBuffer().then(function (ab) { ok(new Uint8Array(ab)); }); }, 'image/png'); });
  }
  function ext(n, d) { var m = /\.([a-z0-9]+)$/i.exec(n || ''); return m ? m[1].toLowerCase() : d; }
  function exportIt() {
    if (!clips.length) return; stop(); show('saving');
    var msg = function (t) { $('[data-msg]').textContent = t; }, prog = $('[data-prog]'); prog.textContent = ''; msg('Getting ready…');
    VBV.hooks.msg = msg; VBV.hooks.prog = function () {};
    var S = SHAPES[st.shape], W = S[0], H = S[1], T = total(), f, names = {}, hasAudio = {}, files = [], logs = [];
    var onLog = function (e) { var m = e.message || ''; logs.push(m); var x = /time=(\d+):(\d+):(\d+\.\d+)/.exec(m); if (x) prog.textContent = Math.min(99, Math.round((+x[1] * 3600 + +x[2] * 60 + +x[3]) / T * 100)) + '%'; };
    clips.forEach(function (c) { if (!names[c.url]) { names[c.url] = 'in' + Object.keys(names).length + '.' + ext(c.name, c.kind === 'photo' ? 'jpg' : 'mp4'); files.push(c); } });
    VBV.engine().then(function (x) {
      f = x; f.on('log', onLog); msg('Reading your clips…');
      return files.reduce(function (p, c) {
        return p.then(function () { return c.file.arrayBuffer(); }).then(function (ab) { return f.writeFile(names[c.url], new Uint8Array(ab)); })
          .then(function () { if (c.kind !== 'video') return; logs = []; return f.exec(['-hide_banner', '-i', names[c.url]]).then(function () { hasAudio[c.url] = logs.some(function (l) { return /Stream #0.*Audio:/.test(l); }); }); });
      }, Promise.resolve());
    }).then(function () { return music ? music.file.arrayBuffer().then(function (ab) { return f.writeFile('music.' + ext(music.name, 'mp3'), new Uint8Array(ab)); }) : null; })
      .then(function () { return texts.reduce(function (p, t, k) { return p.then(function () { return textPng(t, W, H); }).then(function (d) { return f.writeFile('t' + k + '.png', d); }); }, Promise.resolve()); })
      .then(function () {
        var a = ['-hide_banner'], fl = '', n = clips.length, vol = (st.sound / 100).toFixed(2), AF = 'aformat=sample_rates=44100:channel_layouts=stereo';
        var fitF = st.fit === 'fill' ? 'scale=' + W + ':' + H + ':force_original_aspect_ratio=increase,crop=' + W + ':' + H : 'scale=' + W + ':' + H + ':force_original_aspect_ratio=decrease,pad=' + W + ':' + H + ':(ow-iw)/2:(oh-ih)/2';
        clips.forEach(function (c, k) {
          var d = len(c).toFixed(3);
          if (c.kind === 'photo') a.push('-loop', '1', '-framerate', '30', '-t', d, '-i', names[c.url]); else a.push('-ss', c.a.toFixed(3), '-t', d, '-i', names[c.url]);
          fl += '[' + k + ':v]' + fitF + ',setsar=1,fps=30,format=yuv420p,trim=0:' + d + ',setpts=PTS-STARTPTS[v' + k + '];';
          fl += (c.kind === 'video' && hasAudio[c.url] ? '[' + k + ':a]' + AF + ',volume=' + vol + ',apad=whole_dur=' + d + ',atrim=0:' + d + ',asetpts=PTS-STARTPTS' : 'anullsrc=r=44100:cl=stereo,atrim=0:' + d) + '[a' + k + '];';
        });
        var idx = n, vout = '[cv]', aout = '[ca]';
        fl += clips.map(function (c, k) { return '[v' + k + '][a' + k + ']'; }).join('') + 'concat=n=' + n + ':v=1:a=1[cv][ca]';
        texts.forEach(function (t, k) { a.push('-loop', '1', '-framerate', '30', '-t', T.toFixed(3), '-i', 't' + k + '.png'); fl += ';' + vout + '[' + idx + ":v]overlay=0:0:enable='between(t," + t.start.toFixed(2) + ',' + (t.start + t.len).toFixed(2) + ")'[o" + k + ']'; vout = '[o' + k + ']'; idx++; });
        if (music) { a.push('-i', 'music.' + ext(music.name, 'mp3')); fl += ';[' + idx + ':a]' + AF + ',volume=' + (music.vol / 100).toFixed(2) + ',atrim=0:' + T.toFixed(3) + ',apad=whole_dur=' + T.toFixed(3) + '[mu];[ca][mu]amix=inputs=2:duration=first:dropout_transition=0:normalize=0[mx]'; aout = '[mx]'; }
        a.push('-filter_complex', fl, '-map', vout, '-map', aout, '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '23', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-t', T.toFixed(3), '-movflags', '+faststart', 'out.mp4');
        msg('Making your video…'); return f.exec(a);
      })
      .then(function (code) { if (code !== 0) throw new Error('ffmpeg ' + code); return f.readFile('out.mp4'); })
      .then(function (data) {
        var blob = new Blob([data.buffer], { type: 'video/mp4' }), u = URL.createObjectURL(blob), l = $('[data-dl]');
        l.href = u; l.download = 'my-video-voxbox.mp4'; l.querySelector('span').textContent = l.download + ' · ' + (blob.size / 1048576).toFixed(1) + ' MB';
        var pv = $('.s-done .pv'); pv.innerHTML = ''; var el = document.createElement('video'); el.src = u; el.controls = true; el.playsInline = true; pv.appendChild(el);
        show('done'); l.click();
      })
      .catch(function () { show('main'); draw(); status(VBV.loaded() ? 'The video could not be made here. Try fewer or shorter clips, or use the VoxBox app.' : 'The video engine could not be loaded. Check your connection and try again.'); })
      .then(function () { if (f) { f.off('log', onLog); Object.keys(names).map(function (k) { return names[k]; }).concat(['out.mp4', music ? 'music.' + ext(music.name, 'mp3') : ''], texts.map(function (t, k) { return 't' + k + '.png'; })).forEach(function (nm) { if (nm) f.deleteFile(nm).catch(function () {}); }); } });
  }

  // ── events ──
  var fin = $('input[data-files]'), min = $('input[data-music]');
  fin.addEventListener('change', function () { addFiles(fin.files); fin.value = ''; });
  min.addEventListener('change', function () { addMusic(min.files[0]); min.value = ''; });
  var dz = $('.drop');
  ['dragover', 'dragenter'].forEach(function (n) { root.addEventListener(n, function (ev) { ev.preventDefault(); dz.classList.add('over'); }); });
  ['dragleave', 'drop'].forEach(function (n) { root.addEventListener(n, function (ev) { ev.preventDefault(); dz.classList.remove('over'); }); });
  root.addEventListener('drop', function (ev) { addFiles(ev.dataTransfer.files); });
  root.addEventListener('click', function (e) {
    var t = e.target.closest('button,[data-add]'); if (!t || t.disabled) return; status('');
    if (t.hasAttribute('data-add')) return fin.click();
    if (t.hasAttribute('data-addmusic')) return min.click();
    if (t.hasAttribute('data-addtext')) return addText();
    if (t.hasAttribute('data-demo')) return demo();
    if (t.hasAttribute('data-play')) return playing ? stop() : play();
    if (t.hasAttribute('data-export')) return exportIt();
    if (t.hasAttribute('data-keep')) { show('main'); return draw(); }
    if (t.hasAttribute('data-pick')) { st[t.getAttribute('data-pick')] = t.getAttribute('data-v'); return draw(); }
    if (t.hasAttribute('data-clip')) { var id = +t.getAttribute('data-clip'); sel = { k: 'clip', id: id }; var r = t.getBoundingClientRect(); seek(startOf(clips.indexOf(byId(clips, id))) + Math.max(0, Math.min(r.width - 1, e.clientX - r.left)) / PPS); return draw(); }
    if (t.hasAttribute('data-textid')) { sel = { k: 'text', id: +t.getAttribute('data-textid') }; return draw(); }
    if (t.hasAttribute('data-musicsel')) { sel = { k: 'music' }; return draw(); }
    if (t.hasAttribute('data-tpos')) { byId(texts, sel.id).pos = t.getAttribute('data-tpos'); return draw(); }
    if (t.hasAttribute('data-act')) return act(t.getAttribute('data-act'));
  });
  $('.ved-inner').addEventListener('click', function (e) { if (e.target.closest('button')) return; sel = null; seek((e.clientX - $('.ved-inner').getBoundingClientRect().left) / PPS); draw(); });
  panel.addEventListener('input', function (e) {
    var k = e.target.getAttribute('data-s'), v = +e.target.value, o = function (t) { var x = panel.querySelector('[data-o="' + k + '"]'); if (x) x.textContent = t; };
    if (e.target.hasAttribute('data-text')) { byId(texts, sel.id).text = e.target.value; paintTexts(); return; }
    if (!k) return; var c = sel && sel.k === 'clip' ? byId(clips, sel.id) : null, t = sel && sel.k === 'text' ? byId(texts, sel.id) : null;
    if (k === 'a' && c) { c.a = Math.min(v, c.b - 0.2); e.target.value = c.a; o(fmt(c.a)); stop(); showClip(clips.indexOf(c), 0); }
    if (k === 'b' && c) { c.b = Math.max(v, c.a + 0.2); e.target.value = c.b; o(fmt(c.b)); stop(); showClip(clips.indexOf(c), Math.max(0, len(c) - 0.05)); }
    if (k === 'photo' && c) { c.b = v; o(v + ' s'); }
    if (k === 'tstart' && t) { t.start = v; o(fmt(v)); pos = v; }
    if (k === 'tlen' && t) { t.len = v; o(v.toFixed(1) + ' s'); }
    if (k === 'mvol' && music) { music.vol = v; aud.volume = Math.min(1, v / 100); o(v + '%'); }
    if (k === 'sound') { st.sound = v; vid.volume = Math.min(1, v / 100); vid.muted = v === 0; o(v + '%'); }
  });
  panel.addEventListener('change', function (e) { if (e.target.getAttribute('data-s') || e.target.hasAttribute('data-text')) { var p = pos; draw(); if (e.target.getAttribute('data-s') === 'a' || e.target.getAttribute('data-s') === 'b' || e.target.getAttribute('data-s') === 'photo') seek(startOf(clips.indexOf(byId(clips, sel.id)))); else seek(p); } });
  document.addEventListener('keydown', function (e) { if (/INPUT|TEXTAREA/.test(e.target.tagName) || !clips.length || root.getAttribute('data-state') !== 'main') return; if (e.code === 'Space') { e.preventDefault(); playing ? stop() : play(); } });
  window.addEventListener('resize', function () { if (clips.length) draw(); });
  window.__ved = { addFiles: addFiles, addMusic: addMusic, addText: addText, clips: function () { return clips; }, texts: function () { return texts; }, state: function () { return { pos: pos, playing: playing, total: total(), sel: sel, st: st, music: music && music.name }; }, seek: seek, act: act, select: function (s) { sel = s; draw(); }, exportIt: exportIt, demo: demo };
})();
