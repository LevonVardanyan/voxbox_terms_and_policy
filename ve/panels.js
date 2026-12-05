// Tool panels (slide up over the timeline, new-look header: handle, title, hint, quiet actions, gradient Done).
(function () {
  var VE = window.VE; if (!VE) return;
  var st = VE.st, $ = VE.$, h = VE.h, ic = VE.ic, esc = VE.esc, el = $('.ve-panel'), cur = null, P = VE.panels = {};
  var PRESETS = ['#FFFFFF', '#000000', '#9E9E9E', '#F44336', '#FF9800', '#FFC107', '#FFEB3B', '#CDDC39', '#4CAF50', '#009688', '#00BCD4', '#2196F3', '#3F51B5', '#9C27B0', '#E91E63', '#795548'];
  function upd(structural) { VE.emit(structural ? 'change0' : 'seek'); }
  VE.on('change0', function () { VE.tl.draw(); VE.pv.fit(); VE.pv.req(); });

  // ── frame ──
  function open(o) {   // {title, hint, name, body(el), reset(), onClose(), back()}
    close(true); VE.pause(); VE.dragBegin(); cur = o; st.panelOpen = true;
    el.innerHTML = '<i class="ve-grab"></i><div class="ve-ph">' + (o.back ? '<button class="ve-rb" data-x="back" aria-label="Back">' + ic('arrow_back') + '</button>' : '') + '<b>' + esc(o.title) + '</b><span class="grow"></span>' +
      (o.reset ? '<button class="ve-rb" data-x="reset" aria-label="Reset" title="Reset">' + ic('restart_alt') + '</button>' : '') + '<button class="ve-done" data-x="done">Done</button></div>' + (o.hint ? '<p class="ve-hint">' + esc(o.hint) + '</p>' : '') + '<div class="ve-pb"></div>';
    o.body(el.querySelector('.ve-pb')); el.hidden = false; el.scrollTop = 0; requestAnimationFrame(function () { el.classList.add('on'); });
  }
  function close(quiet) {
    if (!cur) return; var o = cur; cur = null; st.panelOpen = false; if (o.onClose) o.onClose(); VE.dragEnd(o.name || o.title);
    el.classList.remove('on'); setTimeout(function () { if (!cur) el.hidden = true; }, 250); if (!quiet) VE.bar();
  }
  VE.closePanel = function () { close(); };
  P.reopen = function () { if (cur) { var o = cur; o.body(el.querySelector('.ve-pb')); } };
  el.addEventListener('click', function (e) { var b = e.target.closest('[data-x]'); if (!b || !cur) return; var x = b.getAttribute('data-x'); if (x === 'done') close(); else if (x === 'reset') { cur.reset(); P.reopen(); } else if (x === 'back') cur.back(); });

  // ── controls ──
  function slider(o) {   // {label, min, max, step, val, fmt, center, snap, on, map, unmap}
    var e = h('<div class="ve-sl"><span>' + o.label + '</span><input type="range" min="' + o.min + '" max="' + o.max + '" step="' + (o.step || 1) + '" aria-label="' + o.label + '"><b></b></div>'), inp = e.querySelector('input'), out = e.querySelector('b'), v = o.val;
    function paint() { var p = (+inp.value - o.min) / (o.max - o.min) * 100, c = o.center ? (0 - o.min) / (o.max - o.min) * 100 : 0; e.style.setProperty('--a', Math.min(p, c) + '%'); e.style.setProperty('--b', Math.max(p, c) + '%'); out.textContent = o.fmt ? o.fmt(v) : v; }
    e.set = function (x) { v = x; inp.value = o.unmap ? o.unmap(x) : x; paint(); };
    inp.addEventListener('input', function () { var raw = +inp.value; v = o.map ? o.map(raw) : raw; if (o.snap != null) { var sv = o.unmap ? o.unmap(o.snap) : o.snap; if (Math.abs(raw - sv) <= (o.max - o.min) * 0.025) { v = o.snap; inp.value = sv; } } paint(); o.on(v); });
    if (o.dbl != null) inp.addEventListener('dblclick', function () { e.set(o.dbl); o.on(o.dbl); });
    e.set(v); return e;
  }
  function seg(items, val, on, cls) {   // pills: [[value, label, icon?]]
    var e = h('<div class="ve-seg ' + (cls || '') + '"></div>');
    items.forEach(function (it) { var b = h('<button' + (it[0] === val ? ' class="on"' : '') + '>' + (it[2] ? ic(it[2]) : '') + esc(it[1]) + '</button>'); b.addEventListener('click', function () { Array.prototype.forEach.call(e.children, function (c) { c.classList.toggle('on', c === b); }); on(it[0]); }); e.appendChild(b); });
    return e;
  }
  function sw(label, val, on) { var e = h('<label class="ve-sw"><span>' + esc(label) + '</span><input type="checkbox"' + (val ? ' checked' : '') + '><i></i></label>'); e.querySelector('input').addEventListener('change', function (ev) { on(ev.target.checked); }); return e; }
  function colors(val, on) {
    var e = h('<div class="ve-colors"><label class="ve-cpick" title="Custom color">' + ic('tune') + '<input type="color" value="' + val + '"></label></div>');
    function mark(v) { Array.prototype.forEach.call(e.querySelectorAll('button'), function (b) { b.classList.toggle('on', b.getAttribute('data-c').toLowerCase() === String(v).toLowerCase()); }); }
    PRESETS.forEach(function (c) { var b = h('<button data-c="' + c + '" style="background:' + c + '" aria-label="' + c + '"></button>'); b.addEventListener('click', function () { mark(c); on(c); }); e.appendChild(b); });
    e.querySelector('input').addEventListener('input', function (ev) { mark(ev.target.value); on(ev.target.value.toUpperCase()); }); mark(val); return e;
  }
  function applyAll(fn, n) { var b = h('<button class="ve-all">' + ic('layers') + 'Apply to All</button>'); b.addEventListener('click', function () { fn(); VE.toast('Applied'); upd(true); }); return b; }
  function row() { var r = h('<div class="ve-row"></div>'); for (var i = 0; i < arguments.length; i++) if (arguments[i]) r.appendChild(arguments[i]); return r; }
  function label(t) { return h('<b class="ve-lbl">' + esc(t) + '</b>'); }
  function peers(s) { return s.type === 'clip' ? VE.P.clips : [].concat.apply([], VE.P[VE.KEY[s.type]]); }
  function tile(lbl, inner, on, cls) { return h('<button class="ve-opt' + (on ? ' on' : '') + ' ' + (cls || '') + '"><span>' + inner + '</span><em>' + esc(lbl) + '</em></button>'); }

  // ── Volume: 0–500 %, the left half is 0–100, the right half 100–500 ──
  P.volume = function () {
    var s = VE.sel(); if (!s) return; var it = s.it, prev = it.vol || 100, sl, muteB;
    function set(v) { it.vol = VE.clamp(Math.round(v), 0, 500); sl.set(it.vol); muteB.classList.toggle('on', it.vol === 0); upd(); }
    open({ title: 'Volume', name: 'Volume', hint: 'How loud this ' + (s.type === 'audio' ? 'sound' : 'clip') + ' plays.', reset: function () { it.vol = 100; upd(); }, body: function (b) {
      b.innerHTML = '';
      sl = slider({ label: 'Volume', min: 0, max: 1000, val: it.vol, fmt: function (v) { return v + '%'; }, snap: 100, map: function (p) { p /= 1000; return Math.round(p <= 0.5 ? p * 200 : 100 + (p - 0.5) * 800); }, unmap: function (v) { return (v <= 100 ? v / 200 : 0.5 + (v - 100) / 800) * 1000; }, on: function (v) { it.vol = v; if (v) prev = v; muteB.classList.toggle('on', v === 0); upd(); } });
      var minus = h('<button class="ve-step" aria-label="Quieter">' + ic('remove') + '</button>'), plus = h('<button class="ve-step" aria-label="Louder">' + ic('add') + '</button>');
      [[minus, -1], [plus, 1]].forEach(function (x) { var t = 0, held = false; x[0].addEventListener('pointerdown', function () { held = false; t = setInterval(function () { held = true; set(it.vol + x[1] * 5); }, 120); }); ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (n) { x[0].addEventListener(n, function (e) { if (!t) return; clearInterval(t); t = 0; if (!held && n === 'pointerup') set(it.vol + x[1]); }); }); });
      muteB = h('<button class="ve-all' + (it.vol === 0 ? ' on' : '') + '">' + ic('volume_off') + 'Mute</button>'); muteB.addEventListener('click', function () { if (it.vol === 0) set(prev || 100); else { prev = it.vol; set(0); } });
      var r = h('<div class="ve-volrow"></div>'); r.appendChild(minus); r.appendChild(sl); r.appendChild(plus); b.appendChild(r);
      var ps = peers(s).filter(function (o) { return o.fadeIn != null; });
      b.appendChild(row(muteB, ps.length > 1 ? applyAll(function () { ps.forEach(function (o) { o.vol = it.vol; var half = VE.idur(o) / 2; o.fadeIn = Math.min(it.fadeIn, half); o.fadeOut = Math.min(it.fadeOut, half); o.fic = it.fic; o.foc = it.foc; }); }) : null));
    } });
  };
  // ── Fade: In / Out up to half of the playing length, 5 shapes ──
  P.fade = function () {
    var s = VE.sel(); if (!s) return; var it = s.it, half = Math.floor(VE.idur(it) / 2);
    open({ title: 'Fade', name: 'Fade', hint: 'A soft start and a soft ending for the sound.', reset: function () { it.fadeIn = it.fadeOut = 0; it.fic = it.foc = 0; upd(); }, body: function (b) {
      b.innerHTML = '';
      [['fadeIn', 'fic', 'Fade In'], ['fadeOut', 'foc', 'Fade Out']].forEach(function (k) {
        b.appendChild(slider({ label: k[2], min: 0, max: half, step: 10, val: Math.min(it[k[0]], half), fmt: VE.fmtFade, on: function (v) { it[k[0]] = v; upd(); } }));
        b.appendChild(seg(VE.CURVES.map(function (c, i) { return [i, c]; }), it[k[1]] || 0, function (v) { it[k[1]] = v; upd(); }, 'vsm'));
      });
    } });
  };
  // ── Speed ──
  var STOPS = [0.25, 1, 2, 5, 10, 100];
  function fmtX(v) { return (Math.round(v * 100) / 100) + 'x'; }
  P.speed = function () {
    var s = VE.sel(); if (!s) return; var it = s.it;
    if (s.type === 'audio') return open({ title: 'Speed', name: 'Speed', hint: 'Faster or slower. The pitch stays the same.', reset: function () { setSp(1); }, body: function (b) {
      b.innerHTML = ''; var info = h('<p class="ve-info"></p>'); function paint() { info.textContent = 'Length: ' + VE.fmtDur((it.b - it.a)) + ' → ' + VE.fmtDur(VE.idur(it)); }
      b.appendChild(slider({ label: 'Speed', min: 0.25, max: 3, step: 0.01, val: it.speed, snap: 1, fmt: function (v) { return v.toFixed(2) + 'x'; }, on: function (v) { setSp(v); paint(); } })); b.appendChild(info); paint();
    } });
    function setSp(v) { it.speed = v; var hf = VE.idur(it) / 2; it.fadeIn = Math.min(it.fadeIn, hf); it.fadeOut = Math.min(it.fadeOut, hf); upd(true); }
    var src = it.b - it.a, lo = Math.log(0.25), hi = Math.log(100);
    open({ title: 'Video Speed', name: 'Speed', hint: 'Drag to make the clip faster or slower.', reset: function () { setSp(1); }, body: function (b) {
      b.innerHTML = '';
      var big = h('<div class="ve-big"></div>'), durL = h('<p class="ve-info">Duration: ' + VE.fmtDur(src) + ' → <button class="ve-target"></button></p>'), lim = h('<p class="ve-info dim">Target duration: ' + VE.fmtDur(src / 100) + ' – ' + VE.fmtDur(src / 0.25) + '</p>'), tgt = durL.querySelector('button');
      var rul = h('<div class="ve-ruler"><input type="range" min="0" max="1000" step="1" aria-label="Speed"><div class="tk"></div><div class="lb"></div></div>'), inp = rul.querySelector('input');
      var tk = '', lb = ''; for (var i = 0; i <= 60; i++) { var v = Math.exp(lo + (hi - lo) * i / 60); tk += '<i style="left:' + (i / 60 * 100) + '%"></i>'; }
      STOPS.forEach(function (x) { var p = (Math.log(x) - lo) / (hi - lo) * 100; tk += '<i class="mj" style="left:' + p + '%"></i>'; lb += '<span style="left:' + p + '%">' + x + 'x</span>'; });
      rul.querySelector('.tk').innerHTML = tk; rul.querySelector('.lb').innerHTML = lb;
      function paint(clamped) { big.textContent = fmtX(it.speed); tgt.textContent = VE.fmtDur(src / it.speed); tgt.className = 've-target ' + (it.speed > 1 ? 'fast' : it.speed < 1 ? 'slow' : ''); lim.classList.toggle('amber', !!clamped); inp.value = (Math.log(it.speed) - lo) / (hi - lo) * 1000; rul.style.setProperty('--p', inp.value / 10 + '%'); }
      inp.addEventListener('input', function () { var v = Math.exp(lo + (hi - lo) * inp.value / 1000); STOPS.forEach(function (x) { if (Math.abs(v - x) / x < 0.05) v = x; }); v = v < 10 ? Math.round(v * 100) / 100 : Math.round(v * 10) / 10; setSp(v); paint(); });
      tgt.addEventListener('click', function () {   // type a target duration: seconds or m:ss
        var box = h('<input class="ve-tin" value="' + (src / it.speed / 1000).toFixed(1) + '" inputmode="decimal" aria-label="Target duration">'); tgt.replaceWith(box); box.focus(); box.select();
        var done = function () { var t = box.value.trim(), m = /^(\d+):(\d+(?:\.\d+)?)$/.exec(t), sec = m ? +m[1] * 60 + +m[2] : parseFloat(t); box.replaceWith(tgt); if (!(sec > 0)) return; var sp = src / (sec * 1000), c = VE.clamp(sp, 0.25, 100); setSp(c); paint(c !== sp); };
        box.addEventListener('blur', done); box.addEventListener('keydown', function (e) { if (e.key === 'Enter') box.blur(); });
      });
      b.appendChild(sw('Change audio pitch', it.pitch, function (v) { it.pitch = v; upd(); })); b.appendChild(durL); b.appendChild(lim); b.appendChild(big); b.appendChild(rul); paint();
    } });
  };
  // ── Opacity ──
  P.opacity = function () {
    var s = VE.sel(); if (!s) return; var it = s.it, ps = peers(s);
    open({ title: 'Opacity', name: 'Opacity', hint: 'How see-through this item is.', reset: function () { it.opacity = 1; upd(); }, body: function (b) {
      b.innerHTML = ''; b.appendChild(slider({ label: 'Amount', min: 0, max: 100, val: Math.round(it.opacity * 100), dbl: 100, fmt: function (v) { return v + '%'; }, on: function (v) { it.opacity = v / 100; upd(); } }));
      if (ps.length > 1) b.appendChild(row(applyAll(function () { ps.forEach(function (o) { o.opacity = it.opacity; }); })));
    } });
  };
  // ── Filters: 15 looks with live previews of the current frame ──
  function frameThumb(it, size) {   // the selected clip's current frame as a small canvas
    var c = document.createElement('canvas'); c.width = c.height = size; var g = c.getContext('2d'), m = VE.media[it.mid], src = null, sw = 0, sh = 0;
    if (m.kind === 'photo') { src = m.img; sw = m.w; sh = m.h; } else { var pl = VE.pv.players, k; for (k in pl) if (pl[k].mid === m.id && pl[k].el.videoWidth && pl[k].el.readyState >= 2) { src = pl[k].el; sw = src.videoWidth; sh = src.videoHeight; } }
    if (!src) { var ks = Object.keys(m.thumbs).filter(function (k) { return m.thumbs[k]; }); if (ks.length) { src = m.thumbs[ks[0]]; sw = src.width; sh = src.height; } }   // the clip is not under the playhead: one of its timeline thumbnails
    if (src) { var q = Math.min(sw, sh); try { g.drawImage(src, (sw - q) / 2, (sh - q) / 2, q, q, 0, 0, size, size); } catch (e) {} } else { g.fillStyle = '#3A3A41'; g.fillRect(0, 0, size, size); }
    return c;
  }
  P.filters = function () {
    var s = VE.sel(); if (!s) return; var it = s.it, ps = peers(s).filter(function (o) { return o.fx; });
    open({ title: 'Filters', name: 'Filters', hint: 'One tap color looks. Pick None to remove.', body: function (b) {
      b.innerHTML = ''; var strip = h('<div class="ve-strip"></div>'), base = frameThumb(it, 104), holder = h('<div></div>');
      VE.FILTERS.forEach(function (name, i) {
        var t = tile(name, i ? '' : ic('block'), it.fx.filter === i, 'vpic');
        if (i) { var c = document.createElement('canvas'); c.width = c.height = 104; var fr = VE.fxFrame(base, 104, 104, Object.assign({}, VE.FX0, { filter: i })); c.getContext('2d').drawImage(fr, 0, 0, 104, 104); t.firstChild.appendChild(c); }
        t.addEventListener('click', function () { it.fx.filter = i; if (!i) it.fx.intensity = 1; Array.prototype.forEach.call(strip.children, function (x) { x.classList.toggle('on', x === t); }); inten(); upd(); }); strip.appendChild(t);
      });
      function inten() { holder.innerHTML = ''; if (it.fx.filter) holder.appendChild(slider({ label: 'Intensity', min: 0, max: 100, val: Math.round(it.fx.intensity * 100), on: function (v) { it.fx.intensity = v / 100; upd(); } })); }
      b.appendChild(strip); b.appendChild(holder); inten();
      if (ps.length > 1) b.appendChild(row(applyAll(function () { ps.forEach(function (o) { o.fx.filter = it.fx.filter; o.fx.intensity = it.fx.intensity; }); })));
      var on = strip.querySelector('.on'); if (on) on.scrollIntoView({ inline: 'center', block: 'nearest' });
    } });
  };
  // ── Adjust ──
  var adjClip = null, adjSel = 'exposure';
  P.adjust = function () {
    var s = VE.sel(); if (!s) return; var it = s.it, ps = peers(s).filter(function (o) { return o.fx; }), pv = $('.ve-giz');
    function down() { st.compare = true; VE.pv.req(); } function up() { if (st.compare) { st.compare = false; VE.pv.req(); } }
    pv.addEventListener('pointerdown', down); window.addEventListener('pointerup', up);
    open({ title: 'Adjust', name: 'Adjust', hint: 'Hold the preview to compare.', onClose: function () { pv.removeEventListener('pointerdown', down); window.removeEventListener('pointerup', up); up(); },
      reset: function () { VE.ADJ.forEach(function (a) { it.fx[a[0]] = 0; }); upd(); }, body: function (b) {
        b.innerHTML = ''; var strip = h('<div class="ve-strip"></div>'), holder = h('<div></div>');
        function one() { var a = VE.ADJ.filter(function (x) { return x[0] === adjSel; })[0], two = a[2] === 2; holder.innerHTML = ''; holder.appendChild(slider({ label: a[1], min: two ? -100 : 0, max: 100, val: Math.round(it.fx[a[0]] * 100), center: two, snap: 0, fmt: function (v) { var x = Math.round(v / 2); return (two && x > 0 ? '+' : '') + x; }, on: function (v) { it.fx[a[0]] = v / 100; mark(); upd(); } })); }
        function mark() { Array.prototype.forEach.call(strip.children, function (x, i) { x.classList.toggle('on', VE.ADJ[i][0] === adjSel); x.classList.toggle('set', !!it.fx[VE.ADJ[i][0]]); }); }
        VE.ADJ.forEach(function (a) { var t = tile(a[1], ic(a[3]), false); t.addEventListener('click', function () { adjSel = a[0]; mark(); one(); t.scrollIntoView({ inline: 'nearest', block: 'nearest' }); }); strip.appendChild(t); });
        var copy = h('<button class="ve-rb" aria-label="Copy" title="Copy">' + ic('content_copy') + '</button>'), paste = h('<button class="ve-rb" aria-label="Paste" title="Paste">' + ic('content_paste') + '</button>');
        copy.addEventListener('click', function () { adjClip = JSON.stringify(it.fx); VE.toast('Copied'); paste.classList.remove('off'); }); paste.classList.toggle('off', !adjClip);
        paste.addEventListener('click', function () { if (!adjClip) return; var f = JSON.parse(adjClip); VE.ADJ.forEach(function (a) { it.fx[a[0]] = f[a[0]]; }); mark(); one(); upd(); VE.toast('Pasted'); });
        b.appendChild(strip); b.appendChild(holder); b.appendChild(row(ps.length > 1 ? applyAll(function () { ps.forEach(function (o) { VE.ADJ.forEach(function (a) { o.fx[a[0]] = it.fx[a[0]]; }); }); }) : null, copy, paste)); mark(); one();
      } });
  };
  // ── Transition (between clip i and i+1) ──
  P.transition = function (i) {
    var c = VE.P.clips[i], n = VE.P.clips[i + 1]; if (!c || !n) return; VE.select(null);
    var mA = VE.media[c.mid], mB = VE.media[n.mid], iv = 1000, A = VE.thumb(mA, mA.kind === 'photo' ? 0 : Math.floor(Math.max(0, c.b - 500) / iv) * iv) || VE.thumb(mA, 0), B = VE.thumb(mB, mB.kind === 'photo' ? 0 : Math.floor(n.a / iv) * iv) || VE.thumb(mB, 0);
    function play() { var stt = VE.starts()[i + 1]; VE.seek(Math.max(0, stt - 700), true); VE.play(); clearTimeout(play.t); play.t = setTimeout(VE.pause, 1900); }
    open({ title: 'Transition', name: 'Transition', hint: 'How this clip changes into the next one.', onClose: function () { clearTimeout(play.t); }, body: function (b) {
      b.innerHTML = ''; var grid = h('<div class="ve-grid4"></div>'), holder = h('<div></div>');
      function dur() { holder.innerHTML = ''; if (c.trans) holder.appendChild(slider({ label: 'Duration', min: 100, max: 1000, step: 50, val: c.trans.dur, fmt: function (v) { return (v / 1000).toFixed(1) + 's'; }, on: function (v) { c.trans.dur = v; upd(true); } })); }
      VE.TRANS.forEach(function (t) {
        var on = (c.trans ? c.trans.type : '') === t[0], e = tile(t[1], t[0] ? '' : ic('block'), on, 'vpic');
        if (t[0]) { var cv = document.createElement('canvas'); cv.width = cv.height = 96; var g = cv.getContext('2d'); if (A && B) VE.drawTransition(g, 96, 96, A, B, t[0], 0.5); e.firstChild.appendChild(cv); }
        e.addEventListener('click', function () { c.trans = t[0] ? { type: t[0], dur: c.trans ? c.trans.dur : 500 } : null; Array.prototype.forEach.call(grid.children, function (x) { x.classList.toggle('on', x === e); }); dur(); upd(true); if (t[0]) play(); });
        grid.appendChild(e);
      });
      b.appendChild(grid); b.appendChild(holder); dur();
    } });
  };
  // ── Animation (In / Out): the app's 24 types, "With Fade", one bar for both lengths ──
  function animUI(holder, it, len, tab0) {
    var tab = tab0, grid = h('<div class="ve-grid4 anim"></div>'), msg = h('<p class="ve-info">This item is too short for an animation here.</p>'), bar = h('<div class="ve-abar"><i class="in"></i><i class="out"></i><b class="hi"></b><b class="ho"></b></div>'), ft = h('<p class="ve-info two"><span></span><span></span></p>');
    var fadeSw = sw('With Fade', true, function (v) { if (it[tab]) { it[tab].fade = v; upd(); } }), tabs = seg([['animIn', 'In'], ['animOut', 'Out']], tab, function (v) { tab = v; paint(); }, 'half');
    function room() { var o = tab === 'animIn' ? it.animOut : it.animIn; return len - (o ? o.dur : 0); }
    function paint() {
      var cur = it[tab] ? it[tab].type : '', ok = room() >= 500 || !!it[tab];
      grid.hidden = !ok; msg.hidden = ok; fadeSw.hidden = !it[tab] || cur === 'fade'; fadeSw.querySelector('input').checked = !it[tab] || it[tab].fade !== false;
      Array.prototype.forEach.call(grid.children, function (x, i) { x.classList.toggle('on', VE.ANIMS[i][0] === cur); });
      bar.querySelector('.in').style.width = bar.querySelector('.hi').style.left = (it.animIn ? it.animIn.dur / len * 100 : 0) + '%'; bar.querySelector('.out').style.width = bar.querySelector('.ho').style.right = (it.animOut ? it.animOut.dur / len * 100 : 0) + '%';
      bar.querySelector('.hi').hidden = !it.animIn; bar.querySelector('.ho').hidden = !it.animOut;
      ft.firstChild.textContent = 'In: ' + (it.animIn ? (it.animIn.dur / 1000).toFixed(1) + 's' : 'off'); ft.lastChild.textContent = 'Out: ' + (it.animOut ? (it.animOut.dur / 1000).toFixed(1) + 's' : 'off');
    }
    VE.ANIMS.forEach(function (a) {
      var t = tile(a[1], ic(a[2]), false); t.setAttribute('data-anim', a[0]);
      t.addEventListener('click', function () { it[tab] = a[0] ? { type: a[0], dur: Math.min(it[tab] ? it[tab].dur : 500, Math.max(100, room())), fade: it[tab] ? it[tab].fade !== false : true } : null; paint(); upd(); preview(); });
      grid.appendChild(t);
    });
    function preview() {   // play the animation once
      var s = VE.sel(); if (!s || !it[tab]) return; var start = s.type === 'clip' ? VE.starts()[s.index] : it.start, from = tab === 'animIn' ? start : start + len - it[tab].dur - 300;
      VE.seek(Math.max(0, from), true); VE.play(); clearTimeout(preview.t); preview.t = setTimeout(VE.pause, it[tab].dur + 500);
    }
    var d = null;
    bar.addEventListener('pointerdown', function (e) { var k = e.target.classList.contains('hi') ? 'animIn' : e.target.classList.contains('ho') ? 'animOut' : null; if (!k) return; bar.setPointerCapture(e.pointerId); d = k; e.preventDefault(); });
    bar.addEventListener('pointermove', function (e) { if (!d) return; var r = bar.getBoundingClientRect(), f = VE.clamp((e.clientX - r.left) / r.width, 0, 1), o = d === 'animIn' ? it.animOut : it.animIn, mx = Math.max(100, len - (o ? o.dur : 0)); it[d].dur = VE.clamp(Math.round((d === 'animIn' ? f : 1 - f) * len / 50) * 50, 100, mx); paint(); upd(); });
    ['pointerup', 'pointercancel'].forEach(function (n) { bar.addEventListener(n, function () { d = null; }); });
    [tabs, fadeSw, grid, msg, bar, ft].forEach(function (x) { holder.appendChild(x); }); paint();
    return { stop: function () { clearTimeout(preview.t); } };
  }
  P.animation = function () {
    var s = VE.sel(); if (!s) return; var it = s.it, len = VE.idur(it), ui = null;
    if (s.type === 'text') return P.text(false, 'anim');
    var tab = st.pos - (s.type === 'clip' ? VE.starts()[s.index] : it.start) > len / 2 ? 'animOut' : 'animIn';
    open({ title: 'Animation', name: 'Animation', hint: 'How the clip comes in and how it leaves.', onClose: function () { if (ui) ui.stop(); }, body: function (b) { b.innerHTML = ''; ui = animUI(b, it, len, tab); } });
  };
  // ── Ratio ──
  P.ratio = function () {
    open({ title: 'Ratio', name: 'Ratio', hint: 'The shape of the whole video.', body: function (b) {
      b.innerHTML = ''; var strip = h('<div class="ve-strip"></div>');
      VE.RATIOS.forEach(function (r) {
        var p = r === 'original' ? null : r.split(':'), ar = p ? p[0] / p[1] : 0, k = Math.sqrt(600 / (ar || 1)), w = ar ? Math.round(ar * k) : 0, hh = ar ? Math.round(k) : 0;
        var t = tile(r === 'original' ? 'Original' : r, ar ? '<i class="shape" style="width:' + w + 'px;height:' + hh + 'px"></i>' : ic('fullscreen'), VE.P.ratio === r);
        t.addEventListener('click', function () { VE.P.ratio = r; if (r === 'original') VE.P.lockedRatio = null; Array.prototype.forEach.call(strip.children, function (x) { x.classList.toggle('on', x === t); }); upd(true); VE.bar(); }); strip.appendChild(t);
      });
      b.appendChild(strip);
    } });
  };
  // ── Background colour (solid / gradient) and blur ──
  P.bgColor = function () {
    var bg = VE.P.bg;
    open({ title: 'Background Color', name: 'Background', hint: 'Fills the empty space around the clip.', body: function (b) {
      b.innerHTML = ''; var holder = h('<div></div>');
      function body() {
        holder.innerHTML = '';
        if (bg.type !== 'gradient') { holder.appendChild(h('<i class="ve-swatch" style="background:' + bg.color + '"></i>')); holder.appendChild(colors(bg.color, function (c) { bg.color = c; bg.type = 'color'; holder.firstChild.style.background = c; upd(); })); }
        else {
          var G = bg.grad, swt = h('<i class="ve-swatch"></i>'); function paint() { swt.style.background = G.kind === 'radial' ? 'radial-gradient(' + G.c1 + ',' + G.c2 + ')' : 'linear-gradient(' + (G.angle + 90) + 'deg,' + G.c1 + ',' + G.c2 + ')'; }
          holder.appendChild(swt); holder.appendChild(seg([['linear', 'Linear'], ['radial', 'Radial']], G.kind, function (v) { G.kind = v; paint(); upd(); body(); }, 'vsm'));
          if (G.kind === 'linear') holder.appendChild(slider({ label: 'Angle', min: 0, max: 360, val: G.angle, fmt: function (v) { return v + '°'; }, on: function (v) { G.angle = v; paint(); upd(); } }));
          holder.appendChild(label('Start')); holder.appendChild(colors(G.c1, function (c) { G.c1 = c; paint(); upd(); })); holder.appendChild(label('End')); holder.appendChild(colors(G.c2, function (c) { G.c2 = c; paint(); upd(); })); paint();
        }
      }
      b.appendChild(seg([['color', 'Solid'], ['gradient', 'Gradient']], bg.type === 'gradient' ? 'gradient' : 'color', function (v) { bg.type = v; upd(); body(); VE.bar(); })); b.appendChild(holder);
      if (bg.type === 'none') { bg.type = 'color'; upd(); } body();
    } });
  };
  P.bgBlur = function () {
    var s = VE.sel(); if (!s || s.type !== 'clip') return; var it = s.it;
    open({ title: 'Background Blur', name: 'Background blur', hint: 'Fills the empty space with a blurred copy of the clip.', body: function (b) {
      b.innerHTML = ''; var strip = h('<div class="ve-strip"></div>');
      ['None', 'Light', 'Medium', 'Heavy', 'Max'].forEach(function (n, i) { var t = tile(n, ic(i ? 'image' : 'block'), it.bgBlur === i); t.addEventListener('click', function () { it.bgBlur = i; Array.prototype.forEach.call(strip.children, function (x) { x.classList.toggle('on', x === t); }); upd(); VE.bar(); }); strip.appendChild(t); });
      b.appendChild(strip); b.appendChild(sw("Use the clip's filters and adjustments", it.bgFx, function (v) { it.bgFx = v; upd(); }));
      if (VE.P.clips.length > 1) b.appendChild(row(applyAll(function () { VE.P.clips.forEach(function (o) { o.bgBlur = it.bgBlur; o.bgFx = it.bgFx; }); })));
    } });
  };
  // ── Guidelines (9:16 only; not exported) ──
  var GUIDES = [['', 'None', 'block', null], ['ig', 'Instagram Reels', 'movie', [0.09, 0.16, 0.05, 0.15]], ['tt', 'TikTok', 'music_note', [0.07, 0.14, 0.05, 0.14]], ['yt', 'YouTube Shorts', 'play_circle', [0.06, 0.16, 0.05, 0.14]]];
  P.guides = function () {
    open({ title: 'Guidelines', name: 'Guidelines', hint: "Shows where an app's buttons will cover your video. Not exported.", body: function (b) {
      b.innerHTML = ''; var strip = h('<div class="ve-strip"></div>');
      GUIDES.forEach(function (gd) { var t = tile(gd[1], ic(gd[2]), (st.guides ? st.guides.id : '') === gd[0]); t.addEventListener('click', function () { st.guides = gd[3] ? { id: gd[0], r: gd[3] } : null; var e = $('.ve-guides'); if (gd[3]) e.style.inset = gd[3][0] * 100 + '% ' + gd[3][3] * 100 + '% ' + gd[3][1] * 100 + '% ' + gd[3][2] * 100 + '%'; Array.prototype.forEach.call(strip.children, function (x) { x.classList.toggle('on', x === t); }); VE.pv.req(); VE.bar(); }); strip.appendChild(t); });
      b.appendChild(strip);
    } });
  };
  // ── Slip ──
  P.slip = function () { var s = VE.sel(); if (!s || s.type !== 'clip') return; VE.pause(); VE.dragBegin(); st.slip = { id: s.it.id }; VE.bar(); VE.tl.draw(); };
  P.slipEnd = function (ok) { if (!st.slip) return; st.slip = null; st.peek = null; if (ok) VE.dragEnd('Slip'); else VE.dragCancel(); VE.bar(); VE.tl.draw(); VE.pv.req(); };
  // ── Quick Actions chooser ──
  P.quick = function () {
    var s = VE.sel(); if (!s) return; var type = s.type, all = VE.QUICKALL[type], pickd = VE.quickKeys(type).slice();
    open({ title: 'Quick Actions', name: 'Quick Actions', hint: '', body: function (b) {
      b.innerHTML = ''; var info = h('<p class="ve-hint"></p>'), grid = h('<div class="ve-grid6"></div>');
      function paint() { info.textContent = pickd.length + ' of 5 picked. They show when you tap a selected item again.'; Array.prototype.forEach.call(grid.children, function (x, i) { x.classList.toggle('on', pickd.indexOf(all[i]) >= 0); }); if (pickd.length === 5) { try { localStorage.setItem('ve_quick_' + type, JSON.stringify(pickd)); } catch (e) {} } }
      all.forEach(function (k) { var t = h('<button class="ve-qa">' + ic(VE.T[k][0]) + '<em>' + VE.T[k][1] + '</em></button>'); t.addEventListener('click', function () { var i = pickd.indexOf(k); if (i >= 0) pickd.splice(i, 1); else if (pickd.length < 5) pickd.push(k); else return VE.toast('Pick 5. Tap one to remove it first.'); paint(); }); grid.appendChild(t); });
      b.appendChild(info); b.appendChild(grid); paint();
    } });
  };
  // ── Layers ──
  P.layers = function () {
    var tab = 'now';
    open({ title: 'Layers', name: 'Layers', hint: 'Front on the left. Use the arrows to reorder.', body: function (b) {
      b.innerHTML = ''; var holder = h('<div></div>');
      function body() {
        holder.innerHTML = ''; var any = false;
        [['text', 'Text', 'title'], ['overlay', 'Overlay', 'layers']].forEach(function (ty) {
          var trs = VE.P[VE.KEY[ty[0]]], list = [];
          trs.forEach(function (tr, ti) { tr.forEach(function (it) { if (tab === 'all' || (st.pos >= it.start && st.pos < it.start + VE.idur(it))) list.push({ it: it, ti: ti }); }); });
          if (!list.length) return; any = true; holder.appendChild(label(ty[1])); var strip = h('<div class="ve-strip"></div>');
          list.forEach(function (x) {
            var name = ty[0] === 'text' ? (x.it.text || 'Text') : VE.media[x.it.mid].name, t = h('<div class="ve-layer"><button class="mv" data-d="-1" aria-label="Bring forward">' + ic('chevron_left') + '</button><button class="nm">' + ic(ty[2]) + '<em>' + esc(name) + '</em></button><button class="mv" data-d="1" aria-label="Send back">' + ic('chevron_right') + '</button></div>');
            t.querySelector('.nm').addEventListener('click', function () { VE.seek(VE.clamp(st.pos, x.it.start, x.it.start + VE.idur(x.it) - 1), true); st.sel = { type: ty[0], id: x.it.id }; st.mode = ty[0]; VE.tl.draw(); VE.pv.req(); });
            Array.prototype.forEach.call(t.querySelectorAll('.mv'), function (mv) { var d = +mv.getAttribute('data-d'), to = x.ti + d; if (to < 0 || to >= trs.length) mv.classList.add('off'); mv.addEventListener('click', function () { if (to < 0 || to >= trs.length) return; var a = trs[x.ti]; trs[x.ti] = trs[to]; trs[to] = a; upd(true); body(); }); });
            strip.appendChild(t);
          });
          holder.appendChild(strip);
        });
        if (!any) holder.appendChild(h('<p class="ve-info">No layers here. Move the playhead over text or overlays.</p>'));
      }
      b.appendChild(seg([['now', 'At playhead'], ['all', 'All layers']], tab, function (v) { tab = v; body(); }, 'half')); b.appendChild(holder); body();
    } });
  };
  // ── Record with the microphone ──
  P.record = function () {
    var rec = null, stream = null, chunks = [], t0 = 0, timer = 0, startPos = st.pos;
    function stopAll() { clearInterval(timer); if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; }
    open({ title: 'Record', name: 'Record', hint: 'Record your voice. It is added at the playhead.', onClose: function () { if (rec && rec.state === 'recording') { rec.onstop = null; rec.stop(); } stopAll(); }, body: function (b) {
      b.innerHTML = ''; var time = h('<div class="ve-big">00:00</div>'), btn = h('<button class="ve-recbtn" aria-label="Record">' + ic('mic') + '</button>'), note = h('<p class="ve-info center">Tap to start</p>');
      btn.addEventListener('click', function () {
        if (rec && rec.state === 'recording') { rec.stop(); return; }
        if (!navigator.mediaDevices || !window.MediaRecorder) { note.textContent = 'Recording is not available in this browser.'; return; }
        navigator.mediaDevices.getUserMedia({ audio: true }).then(function (sm) {
          stream = sm; chunks = []; rec = new MediaRecorder(sm); rec.ondataavailable = function (e) { if (e.data.size) chunks.push(e.data); };
          rec.onstop = function () {
            stopAll(); btn.classList.remove('on'); note.textContent = 'Adding…'; var blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
            VE.addBlobMedia(blob, 'Recording.' + (/mp4/.test(blob.type) ? 'm4a' : 'webm'), 'audio').then(function (m) { close(); VE.addAudioItem(m, 'Recording', startPos); }, function () { note.textContent = 'The recording could not be read.'; });
          };
          rec.start(); t0 = performance.now(); startPos = st.pos; btn.classList.add('on'); note.textContent = 'Recording… tap to stop';
          timer = setInterval(function () { time.textContent = VE.fmtClock(performance.now() - t0); }, 200);
        }, function () { note.textContent = 'The microphone is blocked. Allow it in your browser and try again.'; });
      });
      b.appendChild(time); b.appendChild(btn); b.appendChild(note);
    } });
  };
  // ── Text editor: Style (Text / Stroke / Shadow / Background) and Fonts ──
  var textTab = 'style', styleTab = 'text', fontCat = 'All';
  P.text = function (focus, tab) {
    var s = VE.sel(); if (!s || s.type !== 'text') return; var it = s.it; if (tab) textTab = tab;
    open({ title: 'Text', name: 'Edit text', onClose: function () { if (!it.text.trim()) { VE.dragCancel(); var f = VE.find('text', it.id); if (f) VE.P.texts[f.track].splice(f.index, 1); var u = VE.hist.undo; if (u.length && u[u.length - 1].name === 'Add text') u.pop(); st.sel = null; VE.prune(); VE.changed(); } }, body: function (b) {
      b.innerHTML = ''; var holder = h('<div></div>');
      var ta = h('<textarea class="ve-tin wide" rows="1" placeholder="Enter text..." aria-label="Text"></textarea>'); ta.value = it.text;
      ta.addEventListener('input', function () { it.text = ta.value; ta.style.height = 'auto'; ta.style.height = Math.min(96, ta.scrollHeight) + 'px'; upd(); });
      function style() {
        holder.innerHTML = '';
        holder.appendChild(seg([['text', 'Text', 'text_fields'], ['stroke', 'Stroke', 'border_color'], ['shadow', 'Shadow', 'filter_none'], ['bg', 'Background', 'format_color_fill']], styleTab, function (v) { styleTab = v; style(); }, 'tabs'));
        var A = function (e) { holder.appendChild(e); };
        if (styleTab === 'text') {
          var sub = h('<div></div>');
          var fill = function () {
            sub.innerHTML = '';
            if (!it.grad) sub.appendChild(colors(it.color, function (c) { it.color = c; upd(); }));
            else { sub.appendChild(label('Start')); sub.appendChild(colors(it.grad.c1, function (c) { it.grad.c1 = c; upd(); })); sub.appendChild(label('End')); sub.appendChild(colors(it.grad.c2, function (c) { it.grad.c2 = c; upd(); })); sub.appendChild(slider({ label: 'Angle', min: 0, max: 360, val: it.grad.angle, fmt: function (v) { return v + '°'; }, on: function (v) { it.grad.angle = v; upd(); } })); }
          };
          A(seg([['solid', 'Solid'], ['grad', 'Gradient']], it.grad ? 'grad' : 'solid', function (v) { it.grad = v === 'grad' ? { c1: '#FFEB3B', c2: '#E91E63', angle: 0 } : null; fill(); upd(); })); A(sub); fill();
          A(slider({ label: 'Size', min: 12, max: 150, val: it.size, on: function (v) { it.size = v; upd(); } }));
          A(slider({ label: 'Opacity', min: 0, max: 100, val: Math.round(it.opacity * 100), fmt: function (v) { return v + '%'; }, on: function (v) { it.opacity = v / 100; upd(); } }));
          A(row(seg([['normal', 'Normal'], ['bold', 'Bold'], ['italic', 'Italic']], it.weight, function (v) { it.weight = v; upd(); }, 'vsm'), seg([['left', '', 'format_align_left'], ['center', '', 'format_align_center'], ['right', '', 'format_align_right']], it.align, function (v) { it.align = v; upd(); }, 'vsm icons')));
          A(slider({ label: 'Character spacing', min: -5, max: 20, step: 0.5, val: it.spacing, on: function (v) { it.spacing = v; upd(); } }));
          A(slider({ label: 'Line spacing', min: 0.5, max: 3, step: 0.1, val: it.lineH, fmt: function (v) { return v.toFixed(1); }, on: function (v) { it.lineH = v; upd(); } }));
        } else if (styleTab === 'stroke') {
          A(sw('Stroke', it.stroke.on, function (v) { it.stroke.on = v; upd(); })); A(colors(it.stroke.color, function (c) { it.stroke.color = c; it.stroke.on = true; upd(); style(); }));
          A(slider({ label: 'Width', min: 1, max: 10, step: 0.5, val: it.stroke.width, on: function (v) { it.stroke.width = v; it.stroke.on = true; upd(); } }));
        } else if (styleTab === 'shadow') {
          var S = it.shadow, on = function () { S.on = true; upd(); };
          A(sw('Shadow', S.on, function (v) { S.on = v; upd(); })); A(colors(S.color, function (c) { S.color = c; on(); style(); }));
          A(slider({ label: 'Opacity', min: 0, max: 100, val: Math.round(S.opacity * 100), fmt: function (v) { return v + '%'; }, on: function (v) { S.opacity = v / 100; on(); } }));
          A(slider({ label: 'Blur', min: 0, max: 30, val: S.blur, on: function (v) { S.blur = v; on(); } })); A(slider({ label: 'Distance', min: 0, max: 30, val: S.dist, on: function (v) { S.dist = v; on(); } })); A(slider({ label: 'Angle', min: 0, max: 360, val: S.angle, fmt: function (v) { return v + '°'; }, on: function (v) { S.angle = v; on(); } }));
        } else {
          var B = it.bgc, onb = function () { B.on = true; upd(); };
          A(sw('Background', B.on, function (v) { B.on = v; upd(); })); A(colors(B.color, function (c) { B.color = c; onb(); style(); }));
          A(slider({ label: 'Opacity', min: 0, max: 100, val: Math.round(B.opacity * 100), fmt: function (v) { return v + '%'; }, on: function (v) { B.opacity = v / 100; onb(); } }));
          A(slider({ label: 'Radius', min: 0, max: 20, val: B.radius, on: function (v) { B.radius = v; onb(); } })); A(slider({ label: 'Padding left/right', min: 0, max: 40, val: B.padH, on: function (v) { B.padH = v; onb(); } })); A(slider({ label: 'Padding top/bottom', min: 0, max: 20, val: B.padV, on: function (v) { B.padV = v; onb(); } }));
        }
      }
      function fonts() {
        holder.innerHTML = ''; var q = h('<input class="ve-tin wide" placeholder="Search fonts..." aria-label="Search fonts">'), cats = ['All'], grid = h('<div class="ve-fonts"></div>');
        VE.FONTS.forEach(function (f) { if (cats.indexOf(f[1]) < 0) cats.push(f[1]); });
        function list() {
          grid.innerHTML = ''; var term = q.value.trim().toLowerCase();
          VE.FONTS.forEach(function (f) {
            if ((fontCat !== 'All' && f[1] !== fontCat) || (term && f[0].toLowerCase().indexOf(term) < 0)) return; VE.loadFont(f[0]);
            var t = h('<button class="ve-font' + (it.font === f[0] ? ' on' : '') + '"><span style="font-family:\'' + f[0] + '\',Roboto">Aa</span><em>' + f[0] + '</em></button>');
            t.addEventListener('click', function () { it.font = f[0]; Array.prototype.forEach.call(grid.children, function (x) { x.classList.toggle('on', x === t); }); VE.loadFont(f[0]).then(function () { upd(); }); upd(); }); grid.appendChild(t);
          });
          if (!grid.children.length) grid.appendChild(h('<p class="ve-info">No fonts found</p>'));
        }
        q.addEventListener('input', list); holder.appendChild(q); holder.appendChild(seg(cats.map(function (c) { return [c, c]; }), fontCat, function (v) { fontCat = v; list(); }, 'scroll')); holder.appendChild(grid); list();
      }
      function anims() { holder.innerHTML = ''; animUI(holder, it, it.dur, st.pos - it.start > it.dur / 2 ? 'animOut' : 'animIn'); }
      function show() { ta.hidden = textTab === 'anim'; textTab === 'style' ? style() : textTab === 'fonts' ? fonts() : anims(); }
      b.appendChild(seg([['style', 'Style'], ['fonts', 'Fonts'], ['anim', 'Animations']], textTab, function (v) { textTab = v; show(); }));
      b.appendChild(ta); b.appendChild(holder); show();
      var ps = [].concat.apply([], VE.P.texts);
      if (ps.length > 1) b.appendChild(row(applyAll(function () { ps.forEach(function (o) { if (o === it) return; ['size', 'color', 'opacity', 'weight', 'align', 'spacing', 'lineH', 'font'].forEach(function (k) { o[k] = it[k]; }); ['grad', 'stroke', 'shadow', 'bgc'].forEach(function (k) { o[k] = JSON.parse(JSON.stringify(it[k])); }); }); })));
      if (focus) setTimeout(function () { ta.focus(); }, 60);
    } });
  };
  // ── Crop: presets + a draggable frame over the clip's own picture ──
  var CROPS = [['orig', 'Original'], ['free', 'Freeform'], ['9:16', '9:16'], ['16:9', '16:9'], ['1:1', '1:1'], ['4:3', '4:3'], ['3:4', '3:4'], ['2:1', '2:1'], ['4:5', '4:5'], ['21:9', '21:9']];
  P.crop = function () {
    var s = VE.sel(); if (!s || (s.type !== 'clip' && s.type !== 'overlay')) return; var it = s.it, m = VE.media[it.mid], scr = $('.ve-screen'), cr = Object.assign({}, it.crop), preset = 'free', all = false;
    var base = document.createElement('canvas'), src = m.kind === 'photo' ? m.img : null; if (!src) { var pl = VE.pv.players, k; for (k in pl) if (pl[k].mid === m.id && pl[k].el.videoWidth) src = pl[k].el; }
    base.width = m.w; base.height = m.h; if (src) try { base.getContext('2d').drawImage(src, 0, 0, m.w, m.h); } catch (e) {}
    scr.innerHTML = '<div class="ve-shead"><button class="ve-x" data-c="close" aria-label="Close">' + ic('close') + '</button><b>Crop</b><span class="grow"></span><button class="ve-rb" data-c="reset" title="Reset" aria-label="Reset">' + ic('restart_alt') + '</button><button class="ve-done" data-c="done">Done</button></div><div class="ve-cropwrap"><div class="ve-cropimg"><div class="ve-cropbox"><i data-h="nw"></i><i data-h="ne"></i><i data-h="sw"></i><i data-h="se"></i></div></div></div><div class="ve-cropfoot"></div>';
    var img = scr.querySelector('.ve-cropimg'), box = scr.querySelector('.ve-cropbox'), foot = scr.querySelector('.ve-cropfoot'), wrapEl = scr.querySelector('.ve-cropwrap'); img.insertBefore(base, box);
    function fit() { var aw = wrapEl.clientWidth - 32, ah = wrapEl.clientHeight - 32, k = Math.min(aw / m.w, ah / m.h); img.style.width = m.w * k + 'px'; img.style.height = m.h * k + 'px'; }
    function paint() { box.style.left = cr.l * 100 + '%'; box.style.top = cr.t * 100 + '%'; box.style.width = (cr.r - cr.l) * 100 + '%'; box.style.height = (cr.b - cr.t) * 100 + '%'; }
    function ratioOf() { if (preset === 'free' || preset === 'orig') return 0; var p = preset.split(':'); return (p[0] / p[1]) / (m.w / m.h); }   // in normalised units
    function setPreset(v) {
      preset = v; if (v === 'orig') cr = { l: 0, t: 0, r: 1, b: 1 };
      var ar = ratioOf(); if (ar) { var w = Math.min(1, ar), hh = w / ar; cr = { l: (1 - w) / 2, t: (1 - hh) / 2, r: (1 + w) / 2, b: (1 + hh) / 2 }; } paint();
    }
    var chips = h('<div class="ve-seg scroll"></div>'); CROPS.forEach(function (c) { var bt = h('<button' + (c[0] === preset ? ' class="on"' : '') + '>' + c[1] + '</button>'); bt.addEventListener('click', function () { Array.prototype.forEach.call(chips.children, function (x) { x.classList.toggle('on', x === bt); }); setPreset(c[0]); }); chips.appendChild(bt); });
    foot.appendChild(chips); if (s.type === 'clip' && VE.P.clips.length > 1) foot.appendChild(sw('Apply to all clips', false, function (v) { all = v; }));
    var d = null;
    box.addEventListener('pointerdown', function (e) { box.setPointerCapture(e.pointerId); var r = img.getBoundingClientRect(); d = { hd: e.target.getAttribute('data-h') || 'move', x: e.clientX, y: e.clientY, c: Object.assign({}, cr), w: r.width, h: r.height }; e.preventDefault(); });
    box.addEventListener('pointermove', function (e) {
      if (!d) return; var dx = (e.clientX - d.x) / d.w, dy = (e.clientY - d.y) / d.h, c = d.c, MIN = 0.05, ar = ratioOf();
      if (d.hd === 'move') { var w = c.r - c.l, hh = c.b - c.t, l = VE.clamp(c.l + dx, 0, 1 - w), t = VE.clamp(c.t + dy, 0, 1 - hh); cr = { l: l, t: t, r: l + w, b: t + hh }; }
      else {
        var n = Object.assign({}, c); if (d.hd[1] === 'w') n.l = VE.clamp(c.l + dx, 0, c.r - MIN); else n.r = VE.clamp(c.r + dx, c.l + MIN, 1); if (d.hd[0] === 'n') n.t = VE.clamp(c.t + dy, 0, c.b - MIN); else n.b = VE.clamp(c.b + dy, c.t + MIN, 1);
        if (ar) { var nw = n.r - n.l, nh = nw / ar, maxH = d.hd[0] === 'n' ? c.b : 1 - c.t; if (nh > maxH) { nh = maxH; nw = nh * ar; } if (d.hd[1] === 'w') n.l = n.r - nw; else n.r = n.l + nw; if (d.hd[0] === 'n') n.t = c.b - nh; else n.b = c.t + nh; }
        cr = n;
      }
      paint();
    });
    ['pointerup', 'pointercancel'].forEach(function (n) { box.addEventListener(n, function () { d = null; }); });
    function done(ok) { scr.hidden = true; scr.innerHTML = ''; scr.onclick = null; window.removeEventListener('resize', fit); if (ok) VE.act('Crop', function () { (all ? VE.P.clips : [it]).forEach(function (o) { o.crop = Object.assign({}, cr); }); }); }
    scr.onclick = function (e) { var bt = e.target.closest('[data-c]'); if (!bt) return; var c = bt.getAttribute('data-c'); if (c === 'done') done(true); else if (c === 'close') done(false); else { Array.prototype.forEach.call(chips.children, function (x, i) { x.classList.toggle('on', i === 0); }); setPreset('orig'); } };
    VE.pause(); scr.hidden = false; scr.className = 've-screen crop'; fit(); paint(); window.addEventListener('resize', fit);
  };
})();
