// Tool panels (slide up over the timeline, new-look header: handle, title, hint, quiet actions, gradient Done).
(function () {
  var VE = window.VE; if (!VE) return;
  var st = VE.st, $ = VE.$, h = VE.h, ic = VE.ic, esc = VE.esc, el = $('.ve-panel'), cur = null, P = VE.panels = {};
  var PRESETS = ['#FFFFFF', '#000000', '#9E9E9E', '#F44336', '#FF9800', '#FFC107', '#FFEB3B', '#CDDC39', '#4CAF50', '#009688', '#00BCD4', '#2196F3', '#3F51B5', '#9C27B0', '#E91E63', '#795548'];
  function upd(structural) { VE.emit(structural ? 'change0' : 'seek'); }
  VE.on('change0', function () { VE.tl.draw(); VE.pv.fit(); VE.pv.req(); });

  // ── frame ──
  function head(o) {
    return '<i class="ve-grab"></i><div class="ve-ph">' + (o.back ? '<button class="ve-rb" data-x="back" aria-label="Back">' + ic('arrow_back') + '</button>' : '') + '<b>' + esc(o.title) + '</b>' + (function () { var s = o.sw && o.sw(); return s ? '<label class="ve-sw ve-hsw" title="On / off"><input type="checkbox" data-hsw aria-label="On"' + (s.on ? ' checked' : '') + '><i></i></label>' : ''; })() + '<span class="grow"></span>' +
      (o.actions || []).map(function (a, i) { return '<button class="ve-rb' + (a.off ? ' off' : '') + '" data-x="act' + i + '" aria-label="' + esc(a.label) + '" title="' + esc(a.label) + '">' + ic(a.icon) + '</button>'; }).join('') +
      (o.reset ? '<button class="ve-rb" data-x="reset" aria-label="Reset" title="Reset">' + ic('restart_alt') + '</button>' : '') + '<button class="ve-done" data-x="done">Done</button></div>' + (o.hint ? '<p class="ve-hint">' + esc(o.hint) + '</p>' : '') + '<div class="ve-pb"></div>';
  }
  function open(o) {   // {title, hint, name, body(el), reset(), onClose(), back(), actions:[{icon,label,fn}], done()}
    close(true); VE.pause(); pBefore = VE.snap(); pLink = VE.linkPos(); cur = o; st.panelOpen = true;
    el.innerHTML = head(o);
    o.body(el.querySelector('.ve-pb')); el.hidden = false; el.scrollTop = 0; requestAnimationFrame(function () { el.classList.add('on'); });
  }
  function page(ch) {   // another page of the open panel (same undo step): new title / hint / back / actions / body
    if (!cur) return; Object.keys(ch).forEach(function (k) { cur[k] = ch[k]; }); el.innerHTML = head(cur); cur.body(el.querySelector('.ve-pb')); el.scrollTop = 0;
  }
  function close(quiet) {
    if (!cur) return; var o = cur; cur = null; st.panelOpen = false; if (o.onClose) o.onClose();
    if (VE.linkFollow(pLink).moved) upd(true);
    if (o.dropAdd) { var u = VE.hist.undo; VE.commit(o.name || o.title, pBefore); while (u.length && u[u.length - 1].name !== 'Add text') u.pop(); var e = u.pop(); if (e) VE.P = JSON.parse(e.s); st.sel = null; } else VE.commit(o.name || o.title, pBefore);
    pBefore = null; VE.prune(); VE.changed();
    el.classList.remove('on'); if (VE.desk) el.hidden = true; else setTimeout(function () { if (!cur) el.hidden = true; }, 250); if (!quiet) VE.bar();
  }
  var pBefore = null, pLink = null;   // pLink: where the main clips started, so linked items follow a change made in a panel (Speed)
  // every finished interaction inside a panel is one undo step (a slider release, a tap on an option)
  function commit() { if (!cur || pBefore == null) return; if (VE.linkFollow(pLink).moved) upd(true); pLink = VE.linkPos(); if (VE.commit(cur.name || cur.title, pBefore)) pBefore = VE.snap(); }
  VE.flush = commit;
  el.addEventListener('change', commit); el.addEventListener('click', function () { setTimeout(commit, 0); });
  VE.closePanel = function () { close(); };
  // undo / redo while a panel is open: the panel's change is recorded, the step is taken, and on desktop the panel comes back for the same item
  P.suspend = function () { if (!cur) return null; var re = cur.re; close(); return re ? function () { if (P[re.k]) P[re.k].apply(null, re.args); } : null; };
  P.wrap = function () { Object.keys(P).forEach(function (k) { var f = P[k]; if (typeof f !== 'function' || f.wrapped || /^(suspend|wrap|reopen|quick|slip|slipEnd|bgImageSet)$/.test(k)) return; P[k] = function () { var was = cur, r = f.apply(this, arguments); if (cur && cur !== was) cur.re = { k: k, args: [].slice.call(arguments) }; return r; }; P[k].wrapped = true; }); };
  P.reopen = function () { if (cur) { var o = cur, sc = el.scrollTop; if (o.sw) el.innerHTML = head(o); o.body(el.querySelector('.ve-pb')); el.scrollTop = sc; } };
  el.addEventListener('change', function (e) { if (cur && cur.sw && e.target.hasAttribute && e.target.hasAttribute('data-hsw')) { var s = cur.sw(); if (s) s.set(e.target.checked); } });   // the header switch: the tool on or off
  el.addEventListener('click', function (e) { var b = e.target.closest('[data-x]'); if (!b || !cur) return; var x = b.getAttribute('data-x'); if (x === 'done') { if (cur.done) cur.done(); else close(); } else if (x === 'reset') { cur.reset(); P.reopen(); } else if (x === 'back') cur.back(); else if (/^act/.test(x)) { var a = cur.actions[+x.slice(3)]; if (a && !a.off) a.fn(b); } });

  // ── controls ──
  function slider(o) {   // {label, min, max, step, val, fmt, center, snap, on, map, unmap}
    var e = h('<div class="ve-sl"><span>' + o.label + '</span><input type="range" min="' + o.min + '" max="' + o.max + '" step="' + (o.step || 1) + '" aria-label="' + o.label + '"><b></b></div>'), inp = e.querySelector('input'), out = e.querySelector('b'), v = o.val;
    function paint() { var p = (+inp.value - o.min) / (o.max - o.min) * 100, c = o.center ? (0 - o.min) / (o.max - o.min) * 100 : 0; e.style.setProperty('--a', Math.min(p, c) + '%'); e.style.setProperty('--b', Math.max(p, c) + '%'); out.textContent = o.fmt ? o.fmt(v) : v; }
    e.set = function (x) { v = x; inp.value = o.unmap ? o.unmap(x) : x; paint(); };
    inp.addEventListener('input', function () { var raw = +inp.value; v = o.map ? o.map(raw) : raw; if (o.snap != null) { var sv = o.unmap ? o.unmap(o.snap) : o.snap; if (Math.abs(raw - sv) <= (o.max - o.min) * 0.025) { v = o.snap; inp.value = sv; } } paint(); o.on(v); });
    if (o.dbl != null) {   // double tap / double click puts the default back
      var lastDown = null, lock = false;
      inp.addEventListener('pointerdown', function (ev) { var now = performance.now(); if (lastDown && now - lastDown.t < 320 && Math.abs(ev.clientX - lastDown.x) < 28) { lock = true; lastDown = null; e.set(o.dbl); o.on(o.dbl); } else lastDown = { t: now, x: ev.clientX }; });
      inp.addEventListener('input', function (ev) { if (lock) { ev.stopImmediatePropagation(); e.set(o.dbl); } }, true);
      ['pointerup', 'pointercancel'].forEach(function (n) { inp.addEventListener(n, function () { if (lock) { lock = false; setTimeout(function () { e.set(o.dbl); o.on(o.dbl); }, 0); } }); });
    }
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
    function setSp(v) { if (VE.capSpeed) VE.capSpeed(s.type, it, it.speed, v); it.speed = v; var hf = VE.idur(it) / 2; it.fadeIn = Math.min(it.fadeIn, hf); it.fadeOut = Math.min(it.fadeOut, hf); upd(true); }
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
    var s = VE.sel(); if (!s) return; var it = s.it, ps = peers(s); if (it.kf) VE.kfLoad(s.type, it);   // with keyframes the slider edits the keyframe at the playhead
    open({ title: 'Opacity', name: 'Opacity', hint: 'How see-through this item is.', reset: function () { it.opacity = 1; VE.kfSync(s.type, it); upd(); }, body: function (b) {
      b.innerHTML = ''; b.appendChild(slider({ label: 'Amount', min: 0, max: 100, val: Math.round(it.opacity * 100), dbl: 100, fmt: function (v) { return v + '%'; }, on: function (v) { it.opacity = v / 100; VE.kfSync(s.type, it); upd(); } }));
      if (ps.length > 1) b.appendChild(row(applyAll(function () { ps.forEach(function (o) { o.opacity = it.opacity; }); })));
    } });
  };
  // ── Filters: 15 looks with live previews of the current frame ──
  function frameThumb(it, size) {   // the selected item's own picture as a small canvas: its live frame when it is on screen, otherwise its thumbnail (ok=false while that is still loading)
    var c = document.createElement('canvas'); c.width = c.height = size; var g = c.getContext('2d'), m = VE.media[it.mid], src = null, sw = 0, sh = 0, pl = VE.pv.players, key = null;
    if (m.kind === 'photo') { src = m.img; sw = m.w; sh = m.h; }
    else {
      VE.mainAt(st.pos).forEach(function (e) { if (e.c === it) key = 'm' + (e.i % 2); }); if (!key && it.start != null && st.pos >= it.start && st.pos < it.start + VE.idur(it)) key = 'o' + it.id;
      var p = key && pl[key]; if (p && p.mid === m.id && p.el.videoWidth && p.el.readyState >= 2 && !p.el.seeking) { src = p.el; sw = src.videoWidth; sh = src.videoHeight; }
      if (!src && !key) { var th = VE.thumb(m, Math.min(Math.round(it.a / 1000) * 1000, Math.max(0, Math.floor(m.dur / 1000) * 1000))); if (th) { src = th; sw = th.width; sh = th.height; } }
    }
    c.ok = !!src;
    if (src) { var q = Math.min(sw, sh); try { g.drawImage(src, (sw - q) / 2, (sh - q) / 2, q, q, 0, 0, size, size); } catch (e) { c.ok = false; } }
    if (!c.ok) { g.fillStyle = '#3A3A41'; g.fillRect(0, 0, size, size); }
    return c;
  }
  var liveFn = null, liveT = 0;   // the open panel's picture tiles follow the preview
  function live() { if (!liveFn || liveT) return; liveT = setTimeout(function () { liveT = 0; if (liveFn) liveFn(); }, 120); }
  VE.on('painted', live); VE.on('thumb', live);
  P.filters = function () {
    var s = VE.sel(); if (!s) return; var it = s.it, ps = peers(s).filter(function (o) { return o.fx; });
    open({ title: 'Filters', name: 'Filters', hint: 'One tap color looks. Pick None to remove.', onClose: function () { liveFn = null; }, body: function (b) {
      b.innerHTML = ''; var strip = h('<div class="ve-strip"></div>'), holder = h('<div></div>'), cvs = [];
      liveFn = function () { var base = frameThumb(it, 104); if (!base.ok && cvs.ok) return; cvs.ok = base.ok; cvs.forEach(function (x) { var fr = VE.fxFrame(base, 104, 104, Object.assign({}, VE.FX0, { filter: x[1] })); x[0].getContext('2d').drawImage(fr, 0, 0, 104, 104); }); };
      VE.FILTERS.forEach(function (name, i) {
        var t = tile(name, i ? '' : ic('block'), it.fx.filter === i, 'vpic');
        if (i) { var c = document.createElement('canvas'); c.width = c.height = 104; cvs.push([c, i]); t.firstChild.appendChild(c); }
        t.addEventListener('click', function () { it.fx.filter = i; if (!i) it.fx.intensity = 1; Array.prototype.forEach.call(strip.children, function (x) { x.classList.toggle('on', x === t); }); inten(); upd(); }); strip.appendChild(t);
      });
      function inten() { holder.innerHTML = ''; if (it.fx.filter) holder.appendChild(slider({ label: 'Intensity', min: 0, max: 100, val: Math.round(it.fx.intensity * 100), on: function (v) { it.fx.intensity = v / 100; upd(); } })); }
      b.appendChild(strip); b.appendChild(holder); inten(); liveFn();
      if (ps.length > 1) b.appendChild(row(applyAll(function () { ps.forEach(function (o) { o.fx.filter = it.fx.filter; o.fx.intensity = it.fx.intensity; }); })));
      var on = strip.querySelector('.on'); if (on) on.scrollIntoView({ inline: 'center', block: 'nearest' });
    } });
  };
  // ── Adjust (adjustments_panel.dart) with its sub-panels HSL, Vig Shape, Split Tone and Presets ──
  var adjClip = null, adjSel = 'exposure', hslBand = 0;
  function presets() { try { var v = JSON.parse(localStorage.getItem('ve_adjust_presets')); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
  function savePresets(l) { try { localStorage.setItem('ve_adjust_presets', JSON.stringify(l.slice(0, 100))); } catch (e) {} }
  P.adjust = function () {
    var s = VE.sel(); if (!s) return; var it = s.it, fx = it.fx, ps = peers(s).filter(function (o) { return o.fx; }), pv = $('.ve-giz');
    function down() { st.compare = true; VE.pv.req(); } function up() { if (st.compare) { st.compare = false; VE.pv.req(); } }
    pv.addEventListener('pointerdown', down); window.addEventListener('pointerup', up);
    function get(k) { return fx.off && fx.off[k] != null ? fx.off[k] : (fx[k] || 0); }
    function isOff(k) { return !!(fx.off && fx.off[k] != null); }
    function setV(k, v) { if (fx.off) delete fx.off[k]; fx[k] = v; }
    function toggle(k) { fx.off = fx.off || {}; if (fx.off[k] != null) { fx[k] = fx.off[k]; delete fx.off[k]; } else if (fx[k]) { fx.off[k] = fx[k]; fx[k] = 0; } }   // tap the selected item: that adjustment off / on again
    function resetAll() { VE.fxCopyAdj({}, fx); upd(); }
    function signed(v) { var x = Math.round(v / 2); return (x > 0 ? '+' : '') + x; }
    function main(b) {
      b.innerHTML = ''; var strip = h('<div class="ve-strip"></div>'), holder = h('<div></div>');
      function modified(a) { return a[0] === 'hsl' ? VE.fxHasHsl(fx) : a[0] === 'split' ? VE.fxHasSplit(fx) : a[0] === 'vigshape' ? VE.fxHasVig(fx) : !!get(a[0]); }
      function one() { var a = VE.ADJ.filter(function (x) { return x[0] === adjSel; })[0], two = a[2] === 2; holder.innerHTML = ''; var sl = slider({ label: a[1], min: two ? -100 : 0, max: 100, val: Math.round(get(a[0]) * 100), center: two, snap: 0, fmt: function (v) { var x = Math.round(v / 2); return (two && x > 0 ? '+' : '') + x; }, on: function (v) { setV(a[0], v / 100); mark(); upd(); } }); sl.classList.toggle('dim', isOff(a[0])); holder.appendChild(sl); }
      function mark() { Array.prototype.forEach.call(strip.children, function (x, i) { var a = VE.ADJ[i]; x.classList.toggle('on', a[2] > 0 && a[0] === adjSel); x.classList.toggle('set', modified(a)); x.classList.toggle('dim', a[2] > 0 && isOff(a[0])); }); }
      VE.ADJ.forEach(function (a) {
        var t = tile(a[1], ic(a[3]), false); t.setAttribute('data-adj', a[0]);
        t.addEventListener('click', function () {
          if (a[0] === 'hsl') return toHsl(); if (a[0] === 'vigshape') return toVig(); if (a[0] === 'split') return toSplit();
          if (adjSel === a[0]) { toggle(a[0]); upd(); } else adjSel = a[0];
          mark(); one(); t.scrollIntoView({ inline: 'nearest', block: 'nearest' });
        });
        strip.appendChild(t);
      });
      var copy = h('<button class="ve-rb" aria-label="Copy" title="Copy">' + ic('content_copy') + '</button>'), paste = h('<button class="ve-rb" aria-label="Paste" title="Paste">' + ic('content_paste') + '</button>'), pre = h('<button class="ve-rb" aria-label="Presets" title="Presets">' + ic('bookmarks') + '</button>');
      copy.addEventListener('click', function () { var o = {}; VE.fxCopyAdj(fx, o); adjClip = JSON.stringify(o); VE.toast('Copied'); paste.classList.remove('off'); }); paste.classList.toggle('off', !adjClip);
      paste.addEventListener('click', function () { if (!adjClip) return; VE.fxCopyAdj(JSON.parse(adjClip), fx); mark(); one(); upd(); VE.toast('Pasted'); });
      pre.addEventListener('click', toPresets);
      if (!VE.ADJ.some(function (a) { return a[0] === adjSel && a[2] > 0; })) adjSel = 'exposure';
      b.appendChild(strip); b.appendChild(holder); b.appendChild(row(ps.length > 1 ? applyAll(function () { ps.forEach(function (o) { if (o !== it) VE.fxCopyAdj(fx, o.fx); }); }) : null, copy, paste, pre)); mark(); one();
      var on = strip.querySelector('.on'); if (on) on.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    }
    function toMain() { page({ title: 'Adjust', hint: 'Hold the preview to compare.', back: null, done: null, reset: resetAll, body: main }); }
    // HSL: 8 colours, each with Hue / Saturation / Lightness / Range
    function hslPage(b) {
      b.innerHTML = ''; fx.hsl = fx.hsl || new Array(24).fill(0); fx.hslR = fx.hslR || new Array(8).fill(0); var dots = h('<div class="ve-colors hsl"></div>'), holder = h('<div></div>');
      function offB(i) { return !!(fx.hslOff && fx.hslOff[i]); }
      function val(i, p) { return offB(i) ? fx.hslOff[i][p] : fx.hsl[i * 3 + p]; }
      function paint() {
        Array.prototype.forEach.call(dots.children, function (x, i) { x.classList.toggle('on', i === hslBand); x.classList.toggle('dim', offB(i)); x.classList.toggle('set', [0, 1, 2].some(function (p) { return val(i, p); }) || !!fx.hslR[i]); });
        holder.innerHTML = ''; holder.classList.toggle('dim', offB(hslBand));
        [['Hue', 0], ['Saturation', 1], ['Lightness', 2]].forEach(function (x) { holder.appendChild(slider({ label: x[0], min: -100, max: 100, val: Math.round(val(hslBand, x[1]) * 100), center: true, snap: 0, fmt: signed, on: function (v) { if (offB(hslBand)) { for (var p = 0; p < 3; p++) fx.hsl[hslBand * 3 + p] = fx.hslOff[hslBand][p]; delete fx.hslOff[hslBand]; } fx.hsl[hslBand * 3 + x[1]] = v / 100; upd(); Array.prototype.forEach.call(dots.children, function (d, i) { if (i === hslBand) { d.classList.add('set'); d.classList.remove('dim'); } }); holder.classList.remove('dim'); } })); });
        holder.appendChild(slider({ label: 'Range', min: -100, max: 100, val: Math.round(fx.hslR[hslBand] * 100), center: true, snap: 0, fmt: signed, on: function (v) { fx.hslR[hslBand] = v / 100; upd(); } }));
      }
      VE.HSLBANDS.forEach(function (bd, i) {
        var d = h('<button style="background:' + bd[1] + '" aria-label="' + bd[0] + '" title="' + bd[0] + '" data-band="' + i + '"></button>');
        d.addEventListener('click', function () {
          if (hslBand === i) {   // tap the selected colour: that band off / on again
            fx.hslOff = fx.hslOff || {};
            if (fx.hslOff[i]) { for (var p = 0; p < 3; p++) fx.hsl[i * 3 + p] = fx.hslOff[i][p]; delete fx.hslOff[i]; }
            else if ([0, 1, 2].some(function (p) { return fx.hsl[i * 3 + p]; })) { fx.hslOff[i] = [fx.hsl[i * 3], fx.hsl[i * 3 + 1], fx.hsl[i * 3 + 2]]; for (var q = 0; q < 3; q++) fx.hsl[i * 3 + q] = 0; }
            upd();
          } else hslBand = i;
          paint();
        });
        dots.appendChild(d);
      });
      b.appendChild(dots); b.appendChild(holder); paint();
    }
    function toHsl() { page({ title: 'HSL', hint: 'Hold the preview to compare. Tap the selected color to turn it off.', back: toMain, done: toMain, reset: function () { fx.hsl = null; fx.hslR = null; fx.hslOff = null; upd(); }, body: hslPage }); }
    function vigPage(b) {
      b.innerHTML = ''; var pc = function (v) { return String(Math.round(v)); };
      b.appendChild(slider({ label: 'Feather', min: 0, max: 100, val: Math.round((fx.vigF == null ? 0.5 : fx.vigF) * 100), snap: 50, fmt: pc, on: function (v) { fx.vigF = v / 100; upd(); } }));
      b.appendChild(slider({ label: 'Roundness', min: -100, max: 100, val: Math.round((fx.vigR || 0) * 100), center: true, snap: 0, fmt: pc, on: function (v) { fx.vigR = v / 100; upd(); } }));
      b.appendChild(slider({ label: 'Midpoint', min: 0, max: 100, val: Math.round((fx.vigM == null ? 0.5 : fx.vigM) * 100), snap: 50, fmt: pc, on: function (v) { fx.vigM = v / 100; upd(); } }));
    }
    function toVig() { page({ title: 'Vignette Shape', hint: 'Shapes the dark edge. Set its strength with Vignette in Adjust.', back: toMain, done: toMain, reset: function () { fx.vigF = 0.5; fx.vigR = 0; fx.vigM = 0.5; upd(); }, body: vigPage }); }
    function splitPage(b) {
      b.innerHTML = '';
      [['Shadows', 'spSH', 'spSA'], ['Highlights', 'spHH', 'spHA'], ['Midtones', 'spMH', 'spMA']].forEach(function (x) {
        var lb = h('<b class="ve-lbl"><i class="ve-huedot"></i>' + x[0] + '</b>'), dot = lb.firstChild, hue = fx[x[1]] || 0; dot.style.background = 'hsl(' + hue + ',100%,50%)'; b.appendChild(lb);
        b.appendChild(slider({ label: 'Hue', min: -179.5, max: 179.5, step: 0.5, val: VE.clamp(hue > 180 ? hue - 360 : hue, -179.5, 179.5), fmt: function (v) { return String(Math.round(v < 0 ? v + 360 : v)); }, on: function (v) { fx[x[1]] = v < 0 ? v + 360 : v; dot.style.background = 'hsl(' + fx[x[1]] + ',100%,50%)'; upd(); } }));
        b.appendChild(slider({ label: 'Amount', min: 0, max: 100, val: Math.round((fx[x[2]] || 0) * 100), snap: 0, fmt: function (v) { return String(Math.round(v)); }, on: function (v) { fx[x[2]] = v / 100; upd(); } }));
      });
      b.appendChild(slider({ label: 'Balance', min: -100, max: 100, val: Math.round((fx.spBal || 0) * 100), center: true, snap: 0, fmt: function (v) { return String(Math.round(v / 2)); }, on: function (v) { fx.spBal = v / 100; upd(); } }));
    }
    function toSplit() { page({ title: 'Split Tone', hint: 'Tint the dark, bright and middle tones with different colors.', back: toMain, done: toMain, reset: function () { ['spSH', 'spSA', 'spHH', 'spHA', 'spBal', 'spMH', 'spMA'].forEach(function (k) { fx[k] = 0; }); upd(); }, body: splitPage }); }
    // Presets: the current look saved under a name on this device
    function presetPage(b) {
      b.innerHTML = ''; var list = presets(), inp = h('<input class="ve-tin wide" placeholder="Preset name" aria-label="Preset name" maxlength="40">'), save = h('<button class="ve-all">' + ic('add') + 'Save current look</button>'), box = h('<div class="ve-presets"></div>');
      save.addEventListener('click', function () {
        if (!VE.fxAdjusted(fx)) return VE.toast('Nothing to save — adjust something first');
        var o = {}; VE.fxCopyAdj(fx, o); list.unshift({ name: inp.value.trim() || 'Preset ' + (list.length + 1), fx: o }); savePresets(list); presetPage(b);
      });
      b.appendChild(row(inp, save));
      if (!list.length) box.appendChild(h('<p class="ve-info">No saved presets yet</p>'));
      list.forEach(function (p, i) {
        var r = h('<div class="ve-preset"><button class="nm">' + ic('bookmarks') + '<em>' + esc(p.name) + '</em></button><button class="ve-rb" aria-label="Delete" title="Delete">' + ic('delete') + '</button></div>');
        r.querySelector('.nm').addEventListener('click', function () { VE.fxCopyAdj(p.fx, fx); upd(); VE.toast('Applied'); });
        r.querySelector('.ve-rb').addEventListener('click', function () { list.splice(i, 1); savePresets(list); presetPage(b); });
        box.appendChild(r);
      });
      b.appendChild(box);
    }
    function toPresets() { page({ title: 'Presets', hint: 'Tap a preset to apply it. Save your current look to reuse it.', back: toMain, done: toMain, reset: null, body: presetPage }); }
    open({ title: 'Adjust', name: 'Adjust', hint: 'Hold the preview to compare.', onClose: function () { pv.removeEventListener('pointerdown', down); window.removeEventListener('pointerup', up); up(); }, reset: resetAll, body: main });
  };
  // ── Transition (between clip i and i+1) ──
  P.transition = function (i) {
    var c = VE.P.clips[i], n = VE.P.clips[i + 1]; if (!c || !n) return; VE.select(null);
    var mA = VE.media[c.mid], mB = VE.media[n.mid], iv = 1000, A = VE.thumb(mA, mA.kind === 'photo' ? 0 : Math.floor(Math.max(0, c.b - 500) / iv) * iv) || VE.thumb(mA, 0), B = VE.thumb(mB, mB.kind === 'photo' ? 0 : Math.floor(n.a / iv) * iv) || VE.thumb(mB, 0);
    function play() { var stt = VE.starts()[i + 1]; VE.seek(Math.max(0, stt - 700), true); VE.play(); clearTimeout(play.t); play.t = setTimeout(VE.pause, 1900); }
    var anim = [], animT = 0, t0 = performance.now();
    function tiles() {   // moving previews, as the app's animated tiles: 0.25 s on the first clip, 1 s change, 0.5 s on the second
      A = A || VE.thumb(mA, 0); B = B || VE.thumb(mB, 0); if (!A || !B) return; var ph = ((performance.now() - t0) % 1750) / 1000, q = VE.clamp(ph - 0.25, 0, 1);
      anim.forEach(function (x) { x[0].globalAlpha = 1; VE.drawTransition(x[0], 96, 96, A, B, x[1], q); });
    }
    open({ title: 'Transition', name: 'Transition', hint: 'How this clip changes into the next one.', onClose: function () { clearTimeout(play.t); clearInterval(animT); }, body: function (b) {
      b.innerHTML = ''; anim = []; clearInterval(animT); animT = setInterval(tiles, 66); var grid = h('<div class="ve-grid4"></div>'), holder = h('<div></div>');
      function dur() { holder.innerHTML = ''; if (c.trans) holder.appendChild(slider({ label: 'Duration', min: 100, max: 1000, step: 50, val: c.trans.dur, fmt: function (v) { return (v / 1000).toFixed(1) + 's'; }, on: function (v) { c.trans.dur = v; upd(true); } })); }
      VE.TRANS.forEach(function (t) {
        var on = (c.trans ? c.trans.type : '') === t[0], e = tile(t[1], t[0] ? '' : ic('block'), on, 'vpic');
        if (t[0]) { var cv = document.createElement('canvas'); cv.width = cv.height = 96; anim.push([cv.getContext('2d'), t[0]]); e.firstChild.appendChild(cv); }
        e.addEventListener('click', function () { c.trans = t[0] ? { type: t[0], dur: c.trans ? c.trans.dur : 500 } : null; Array.prototype.forEach.call(grid.children, function (x) { x.classList.toggle('on', x === e); }); dur(); upd(true); if (t[0]) play(); });
        grid.appendChild(e);
      });
      b.appendChild(grid); b.appendChild(holder); dur(); tiles();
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
  // ── Text > Animations (widgets/text/animations_tab.dart): None, the 21 per-letter animations (moving tiles), then the 24 whole-item ones; a Duration slider ──
  var TANIM = [['fade', 'Fade'], ['slideright', 'Slide Left'], ['slideleft', 'Slide Right'], ['slidedown', 'Slide Up'], ['slideup', 'Slide Down'], ['zoomin', 'Zoom In'], ['zoomout', 'Zoom Out'], ['bounce', 'Bounce'], ['spinccw', 'Spin Right'], ['spincw', 'Spin Left'], ['spinzoom', 'Spin Zoom'], ['spinup', 'Spin Up'], ['spindown', 'Spin Down'],
    ['wiperight', 'Wipe Right'], ['wipeleft', 'Wipe Left'], ['wipeup', 'Wipe Up'], ['wipedown', 'Wipe Down'], ['blur', 'Blur'], ['circle', 'Circle'], ['flip', 'Flip'], ['openhor', 'Open Hor'], ['openvert', 'Open Vert'], ['closehor', 'Close Hor'], ['closevert', 'Close Vert']];
  function letterStag(i) { return i === 0 || i === 19 || i === 20 ? 0.55 : i >= 15 && i <= 18 ? 0.4 : i === 5 || i === 12 || i === 13 ? 0.05 : 0.15; }   // _previewStaggerFor
  function wholeTile(g, S, type, p) {   // WholeBlockAnimationPreview (whole_block_animation_preview.dart): "ABC123" moved by the whole-item animation, the same looping cycle as the letter tiles
    var txt = 'ABC123', fs = VE.clamp(Math.min(S * 0.55, (S - 6) / txt.length / 0.6), 8, 96), pr = p * p * (3 - 2 * p), t = 1 - pr, PI = Math.PI;
    var o = { dx: 0, dy: 0, sx: 1, sy: 1, rot: 0, a: 1, clip: null }, c3 = function (v) { return VE.clamp(v, 0, 1); };
    switch (type) {
      case 'fade': case 'blur': o.a = pr; break;
      case 'slideleft': o.dx = -t; break; case 'slideright': o.dx = t; break; case 'slideup': o.dy = -t; break; case 'slidedown': o.dy = t; break;
      case 'zoomin': o.sx = o.sy = Math.max(pr, 0.01); o.a = c3(pr * 3); break;
      case 'zoomout': o.sx = o.sy = 1 + t; o.a = c3(pr * 3); break;
      case 'bounce': o.sx = o.sy = pr < 0.6 ? (pr / 0.6) * 1.2 : 1.2 - (pr - 0.6) / 0.4 * 0.2; break;
      case 'spincw': o.sx = o.sy = Math.max(pr, 0.01); o.rot = t * PI * 2; break;
      case 'spinccw': o.sx = o.sy = Math.max(pr, 0.01); o.rot = -t * PI * 2; break;
      case 'spinzoom': o.sx = o.sy = 1 + t; o.rot = t * PI * 2; o.a = c3(pr * 3); break;
      case 'spinup': o.dy = -t * 0.8; o.rot = t * PI; break;
      case 'spindown': o.dy = t * 0.8; o.rot = -t * PI; break;
      case 'wiperight': o.clip = [0, 0, 1 - t, 1]; break; case 'wipeleft': o.clip = [t, 0, 1, 1]; break; case 'wipeup': o.clip = [0, t, 1, 1]; break; case 'wipedown': o.clip = [0, 0, 1, 1 - t]; break;
      case 'circle': o.circle = pr; break;
      case 'flip': o.sx = Math.abs(Math.cos((1 - pr) * PI)); o.a = c3(pr * 4); break;
      case 'openhor': o.sx = pr; break; case 'openvert': o.sy = pr; break; case 'closehor': o.sx = 1 - pr; break; case 'closevert': o.sy = 1 - pr; break;
    }
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, S, S); if (o.a <= 0.01) return;
    g.save(); g.font = '700 ' + fs + 'px Roboto, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#FAFBFE'; g.globalAlpha = c3(o.a);
    if (o.clip) { g.beginPath(); g.rect(S * o.clip[0], S * o.clip[1], S * (o.clip[2] - o.clip[0]), S * (o.clip[3] - o.clip[1])); g.clip(); }
    if (o.circle != null) { g.beginPath(); g.arc(S / 2, S / 2, Math.SQRT2 * S / 2 * o.circle, 0, PI * 2); g.clip(); }
    g.translate(S / 2 + o.dx * S, S / 2 + o.dy * S); if (o.rot) g.rotate(o.rot); g.scale(VE.clamp(o.sx, 0.01, 10), VE.clamp(o.sy, 0.01, 10)); g.fillText(txt, 0, 0); g.restore();
  }
  function letterTile(g, S, idx, prog) {   // _LetterPreviewPainter: "ABC123" in bold, every letter moved by the same math as the preview
    var txt = 'ABC123', n = txt.length, gap = S * 0.04, fs = VE.clamp(Math.min(S * 0.55, (S - (n - 1) * gap) / n / 0.65), 8, 96), ws = [], tot = (n - 1) * gap, i;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, S, S); g.font = '700 ' + fs + 'px Roboto, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#FAFBFE';
    for (i = 0; i < n; i++) { ws[i] = g.measureText(txt[i]).width; tot += ws[i]; }
    var x = (S - tot) / 2;
    for (i = 0; i < n; i++) {
      var d = VE.letterDelta(idx, i, n, prog, letterStag(idx)), a = VE.clamp(d.a, 0, 1), w = ws[i];
      if (a >= 0.01 && d.cl + d.cr < 0.999 && d.ct + d.cb < 0.999) {
        g.save(); g.globalAlpha = a; g.translate(x + w / 2 + d.dx * S, S / 2 + d.dy * S * 3); g.rotate(d.rot); g.scale(d.s, d.s);
        if (d.cl || d.cr || d.ct || d.cb) { g.beginPath(); g.rect(-w / 2 + w * d.cl, -fs * 0.6 + fs * 1.2 * d.ct, w * (1 - d.cl - d.cr), fs * 1.2 * (1 - d.ct - d.cb)); g.clip(); }
        g.fillText(txt[i], 0, 0); g.restore();
      }
      x += w + gap;
    }
  }
  function textAnimUI(holder, it, tab0) {
    var tab = tab0, len = it.dur, grid = h('<div class="ve-grid4 anim"></div>'), durH = h('<div data-adur></div>'), cvs = [], wcvs = [], timer = 0, t0 = performance.now(), pt = 0;
    var tabs = seg([['animIn', 'In'], ['animOut', 'Out']], tab, function (v) { tab = v; paint(); }, 'half');
    function maxDur() { var o = tab === 'animIn' ? it.animOut : it.animIn; return VE.clamp(len - (o ? o.dur : 0), 100, 2000); }
    function pickDur() { var cur = it[tab]; return VE.clamp(cur ? cur.dur : VE.clamp(Math.round(len / 2), 100, maxDur()), 100, maxDur()); }   // a first pick takes half of the text's length
    function preview() {   // play the picked animation once (onPreviewIn / onPreviewOut)
      var cur = it[tab]; if (!cur || !VE.find('text', it.id)) return; var from = tab === 'animIn' ? it.start : it.start + len - cur.dur - 300;
      VE.seek(Math.max(0, from), true); VE.play(); clearTimeout(pt); pt = setTimeout(VE.pause, cur.dur + 500);
    }
    function set(v) { it[tab] = v; paint(); upd(); if (v) preview(); }
    function paint() {
      var cur = it[tab], key = !cur ? '' : cur.letter != null ? 'L' + cur.letter : cur.type;
      Array.prototype.forEach.call(grid.children, function (x) { x.classList.toggle('on', x.getAttribute('data-anim') === key); });
      durH.innerHTML = ''; if (!cur) return; var mx = maxDur();
      if (mx > 100) durH.appendChild(slider({ label: 'Duration', min: 100, max: mx, step: 10, val: VE.clamp(cur.dur, 100, mx), fmt: function (v) { return (v / 1000).toFixed(1) + 's'; }, on: function (v) { cur.dur = v; upd(); clearTimeout(pt); pt = setTimeout(preview, 350); } }));
    }
    function add(key, lbl, inner, fn) { var t = tile(lbl, inner, false); t.setAttribute('data-anim', key); t.addEventListener('click', fn); grid.appendChild(t); return t; }
    add('', 'None', ic('block'), function () { set(null); });
    VE.LETTERS.forEach(function (L, i) {
      var t = add('L' + i, L[1], '', function () {
        var cur = it[tab], keep = cur && cur.stag != null && cur.stag !== 0.25;   // a stagger the item already carries stays; otherwise the one the tile shows
        set({ type: '', dur: pickDur(), fade: false, letter: i, stag: keep ? cur.stag : letterStag(i) });
      });
      var cv = document.createElement('canvas'); cv.width = cv.height = 96; t.firstChild.appendChild(cv); cvs.push([cv.getContext('2d'), i]);
    });
    TANIM.forEach(function (a) {
      var t = add(a[0], a[1], '', function () { var cur = it[tab]; set({ type: a[0], dur: pickDur(), fade: cur && cur.fade != null && cur.letter == null ? cur.fade !== false : a[0] !== 'blur' }); });
      var cv = document.createElement('canvas'); cv.width = cv.height = 96; t.firstChild.appendChild(cv); wcvs.push([cv.getContext('2d'), a[0]]);   // a moving preview, as in the app
    });
    function tick() { if (!grid.isConnected) { if (performance.now() - t0 > 1000) clearInterval(timer); return; } var ph = Math.min(1, ((performance.now() - t0) % 1600) / 1100); cvs.forEach(function (x) { letterTile(x[0], 96, x[1], ph); }); wcvs.forEach(function (x) { wholeTile(x[0], 96, x[1], ph); }); }
    timer = setInterval(tick, 50);
    [tabs, grid, durH].forEach(function (x) { holder.appendChild(x); }); paint(); tick();
    return { stop: function () { clearTimeout(pt); clearInterval(timer); } };
  }
  P.animation = function () {
    var s = VE.sel(); if (!s) return; var it = s.it, len = VE.idur(it), ui = null;
    if (s.type === 'text') return P.text(false, 'anim');
    var tab = st.pos - (s.type === 'clip' ? VE.starts()[s.index] : it.start) > len / 2 ? 'animOut' : 'animIn';
    open({ title: 'Animation', name: 'Animation', hint: 'How the clip comes in and how it leaves.', onClose: function () { if (ui) ui.stop(); }, body: function (b) { b.innerHTML = ''; ui = animUI(b, it, len, tab); } });
  };
  // ── Mask (mask_chooser_sheet.dart): 7 shapes; a second tap on the picked shape (or the tune button) opens Mask Settings ──
  function maskIcon(type, on) {   // a small frame with the visible part filled (_MaskTileIconPainter)
    var c = document.createElement('canvas'), d = 2; c.width = c.height = 30 * d; c.style.cssText = 'position:static;width:30px;height:30px'; var g = c.getContext('2d'), col = on ? '255,255,255' : '255,255,255'; g.scale(d, d); g.globalAlpha = on ? 1 : 0.7;
    var fx = 1, fy = 1, fw = 28, fh = 28, cx = 15, cy = 15, hx = fw * 0.30, hy = fh * 0.34;
    g.save(); g.beginPath(); g.roundRect(fx, fy, fw, fh, 4); g.clip(); g.fillStyle = 'rgba(' + col + ',.45)'; g.strokeStyle = 'rgb(' + col + ')'; g.lineWidth = 1.4; g.beginPath();
    if (type === 'linear') { g.fillRect(fx, fy, fw, cy - fy); g.moveTo(fx, cy); g.lineTo(fx + fw, cy); g.stroke(); }
    else if (type === 'mirror') { g.fillRect(fx, cy - hy, fw, hy * 2); g.moveTo(fx, cy - hy); g.lineTo(fx + fw, cy - hy); g.moveTo(fx, cy + hy); g.lineTo(fx + fw, cy + hy); g.stroke(); }
    else if (type === 'rectangle') { g.roundRect(cx - hx * 1.15, cy - hy, hx * 2.3, hy * 2, 2); g.fill(); g.stroke(); }
    else if (type === 'circle') { g.ellipse(cx, cy, hx * 1.1, hy * 1.05, 0, 0, 7); g.fill(); g.stroke(); }
    else if (type === 'heart' || type === 'star') { var mk = VE.maskCanvas({ type: type, cx: 0.5, cy: 0.5, w: type === 'heart' ? 0.75 : 0.8, h: type === 'heart' ? 0.78 : 0.8, radius: 0, feather: 0, rot: 0 }, 120, 120); if (mk) { g.globalAlpha *= 0.8; g.drawImage(mk, fx, fy, fw, fh); } }
    g.restore(); g.strokeStyle = 'rgba(' + col + ',.55)'; g.lineWidth = 1.3; g.beginPath(); g.roundRect(fx, fy, fw, fh, 4); g.stroke();
    return c;
  }
  P.mask = function () {
    var s = VE.sel(); if (!s || (s.type !== 'clip' && s.type !== 'overlay')) return; var it = s.it;
    function chooser(b) {
      b.innerHTML = ''; var strip = h('<div class="ve-strip"></div>'), cur0 = it.mask ? it.mask.type : '';
      VE.MASKS.forEach(function (m) {
        var on = cur0 === m[0], t = tile(m[1], m[0] ? (on ? '<i class="ms ve-setmark">settings</i>' : '') : ic('block'), on); if (m[0]) t.firstChild.insertBefore(maskIcon(m[0], on), t.firstChild.firstChild);
        t.setAttribute('data-mask', m[0]);
        t.addEventListener('click', function () {
          if (!m[0]) { if (!it.mask) return; it.mask = null; upd(); return toChooser(); }
          if (it.mask && it.mask.type === m[0]) return toSettings();   // second tap on the picked shape
          it.mask = Object.assign({}, it.mask || VE.MASK0, { type: m[0] }); upd(); toChooser();   // placement and feather are kept when the shape changes
        });
        strip.appendChild(t);
      });
      b.appendChild(strip);
    }
    function settings(b) {
      b.innerHTML = ''; var m = it.mask, size = /^(rectangle|circle|heart|star)$/.test(m.type), pct = function (v) { return Math.round(v) + '%'; };
      function S(label, key, min, max, k, extra) { b.appendChild(slider(Object.assign({ label: label, min: min, max: max, val: Math.round(VE.clamp(m[key] * k, min, max)), fmt: pct, on: function (v) { m[key] = v / k; upd(); } }, extra || {}))); }
      S('Position X', 'cx', -25, 125, 100); S('Position Y', 'cy', -25, 125, 100);
      if (size) S('Width', 'w', 5, 200, 100); if (size || m.type === 'mirror') S('Height', 'h', 5, 200, 100);
      if (m.type === 'rectangle') S('Corner radius', 'radius', 0, 100, 100); S('Feather', 'feather', 0, 100, 100);
      S('Rotation', 'rot', -180, 180, 1, { snap: 0, center: true, fmt: function (v) { return Math.round(v) + '°'; } });
    }
    function toChooser() { page({ title: 'Mask', hint: 'Shows only part of the clip. Drag it on the preview to move, pinch or scroll to resize.', back: null, done: null, body: chooser, actions: it.mask ? [{ icon: 'tune', label: 'Mask Settings', fn: toSettings }] : [] }); }
    function toSettings() { if (!it.mask) return; page({ title: 'Mask Settings', hint: '', back: toChooser, done: toChooser, body: settings, actions: [] }); }
    st.maskEdit = true;   // the mask is moved and resized on the preview while this panel is open
    open({ title: 'Mask', name: 'Mask', hint: 'Shows only part of the clip. Drag it on the preview to move, pinch or scroll to resize.', onClose: function () { st.maskEdit = false; VE.pv.req(); }, body: chooser, actions: it.mask ? [{ icon: 'tune', label: 'Mask Settings', fn: toSettings }] : [] });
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
  // ── Layers (widgets/layers/layers_panel.dart): the visual layers at the playhead (or all of them) as one strip, front on the left,
  //    whatever their kind. A tile selects its item, a drag puts it where it is dropped, Front / Back send the selected layer to that end,
  //    the ⋯ of a tile hides, locks, duplicates or deletes it. The panel follows the playhead and the selection while it is open. ──
  var lay = null;   // the open Layers panel
  function resync() { pBefore = VE.snap(); pLink = VE.linkPos(); }   // after a step recorded by VE.act inside a panel
  P.layers = function () {
    var all = false, holder = null, frozen = null, drag = null, sig = '', stale = false, touchy = !VE.desk;
    function kindLabel(e) { return e.type === 'text' ? (e.sid != null ? 'Captions' : 'Text') : e.type === 'shape' ? 'Shape' : 'Overlay'; }
    function list() { return frozen || VE.layers(st.pos, all); }
    function selIdx(L) { var s = st.sel; if (!s) return -1; for (var i = 0; i < L.length; i++) if (L[i].type === s.type && L[i].id === s.id) return i; return -1; }
    function content(e) {   // what fills a tile: the text itself in its own font and colour, the shape's colour, the photo, or the video frame at the playhead
      var it = e.it;
      if (e.type === 'text') {
        var tx = (it.text || '').replace(/\n/g, ' ').trim(), w = it.weight || '', d = h('<span class="tx"></span>'); d.textContent = tx || kindLabel(e); VE.loadFont(it.font);
        d.style.cssText = 'font-family:' + VE.fontCss(it.font).replace(/"/g, "'") + ';font-weight:' + (/bold/.test(w) ? 700 : 400) + ';font-style:' + (/italic/.test(w) ? 'italic' : 'normal') + ';color:' + (it.color && it.color !== 'transparent' ? it.color : '#fff');
        return d;
      }
      if (e.type === 'shape') { var s = h('<span class="sh"></span>'); if (it.fill && it.fill !== 'transparent' && it.fillOp !== 0) s.style.background = it.fill; return s; }
      var m = VE.media[it.mid]; if (!m) return h(ic('movie'));
      var c = frameThumb(it, 120); if (!c.ok) { stale = true; return h(ic(m.kind === 'photo' ? 'image' : 'movie')); } return c;
    }
    function move(L, from, to) {   // one undo step per reorder
      if (to === from || from < 0) return; if (VE.layerMove(L, from, to)) resync(); VE.tl.draw(); VE.pv.req(); paint(true);
    }
    function pick(e) {   // the item becomes the selection (the playhead goes onto it when it is elsewhere)
      var it = e.it; VE.seek(VE.clamp(st.pos, it.start, it.start + VE.idur(it) - 1), true); st.sel = { type: e.type, id: it.id }; st.mode = e.type; st.transform = false; VE.tl.draw(); VE.pv.req(); paint(true);
    }
    function menu(e, anchor) {
      var it = e.it, r = VE.root.getBoundingClientRect(), a = anchor.getBoundingClientRect(), m = h('<div class="ve-menu ve-lmenu"></div>'), back = h('<div class="ve-menuback ve-lmback"></div>');
      function close() { back.remove(); }
      [[it.hidden ? 'visibility' : 'visibility_off', it.hidden ? 'Show' : 'Hide', function () { if (VE.layerFlag(it.id, 'hidden', !it.hidden)) resync(); VE.pv.req(); paint(true); }],
        [it.locked ? 'lock_open' : 'lock', it.locked ? 'Unlock' : 'Lock', function () { if (VE.layerFlag(it.id, 'locked', !it.locked)) resync(); paint(true); }],
        ['opacity', 'Opacity', function () { pick(e); VE.panels.opacity(); }],
        ['content_copy', 'Duplicate', function () { pick(e); VE.ops.dup(); resync(); paint(true); }],
        ['delete', 'Delete', function () { pick(e); VE.ops.del(); resync(); paint(true); }, 'red']].forEach(function (x) {
        var b = h('<button' + (x[3] ? ' class="red"' : '') + '>' + ic(x[0]) + '<em>' + x[1] + '</em></button>'); b.addEventListener('click', function () { close(); x[2](); }); m.appendChild(b);
      });
      back.addEventListener('pointerdown', function (ev) { if (ev.target === back) close(); }); back.appendChild(m); $('.ve-ed').appendChild(back);
      var er = $('.ve-ed').getBoundingClientRect(), mw = m.offsetWidth, mh = m.offsetHeight, top = a.top - er.top - mh - 6; if (top < 8) top = Math.min(er.height - mh - 8, a.bottom - er.top + 6);
      m.style.left = VE.clamp(a.right - er.left - mw, 8, Math.max(8, er.width - mw - 8)) + 'px'; m.style.top = Math.max(8, top) + 'px';
    }
    function tile(e, on) {
      var it = e.it, t = h('<div class="ve-ltile' + (on ? ' on' : '') + (it.hidden ? ' hid' : '') + '" data-id="' + it.id + '" data-type="' + e.type + '"><div class="th"><span class="ct"></span>' +
        (it.hidden || it.locked ? '<span class="fl">' + (it.hidden ? ic('visibility_off') : '') + (it.locked ? ic('lock') : '') + '</span>' : '') +
        '<button class="mn" aria-label="Layer options" title="Layer options">' + ic('more_horiz') + '</button></div><em>' + kindLabel(e) + '</em></div>');
      t.querySelector('.ct').appendChild(content(e));
      t.querySelector('.mn').addEventListener('click', function (ev) { ev.stopPropagation(); menu(e, ev.currentTarget); });
      t.addEventListener('click', function () { if (t.noClick) { t.noClick = false; return; } pick(e); });
      return t;
    }
    function signature(L) { var s = st.sel; return (all ? 'a' : 'p') + L.map(function (e) { var it = e.it; return e.type + it.id + ':' + e.z + (it.hidden ? 'h' : '') + (it.locked ? 'l' : '') + (e.type === 'text' ? it.text + it.color + it.font : e.type === 'shape' ? it.fill : st.playing || it.kind === 'photo' ? '' : Math.round(st.pos / 200)); }).join('|') + '#' + (s ? s.type + s.id : ''); }
    function paint(force) {
      if (!holder || drag) return; var L = list(), sg = signature(L); if (!force && sg === sig && !stale) return; sig = sg; stale = false;
      var keep = holder.querySelector('.ve-lstrip'), sx = keep ? keep.scrollLeft : 0; holder.innerHTML = '';
      if (!L.length) { holder.appendChild(h('<p class="ve-info center ve-lempty">' + (all ? 'No layers yet. Add text, shapes or overlays.' : 'No layers here. Move the playhead over text, shapes or overlays.') + '</p>')); return; }
      var sel = selIdx(L), rowEl = h('<div class="ve-lrow"></div>'), strip = h('<div class="ve-lstrip"></div>');
      function end(icon, labelT, k, okTo, to) { var b = h('<button class="ve-lend' + (okTo ? '' : ' off') + '" data-l="' + k + '"' + (okTo ? '' : ' aria-disabled="true"') + '>' + ic(icon) + '<em>' + labelT + '</em></button>'); b.addEventListener('click', function () { if (okTo) move(L, sel, to); }); return b; }
      rowEl.appendChild(end('flip_to_front', 'Front', 'front', sel > 0, 0));   // selected and not already in front
      L.forEach(function (e, i) { strip.appendChild(tile(e, i === sel)); });
      rowEl.appendChild(strip); rowEl.appendChild(end('flip_to_back', 'Back', 'back', sel >= 0 && sel < L.length - 1, L.length - 1));
      holder.appendChild(rowEl); strip.scrollLeft = sx; gestures(strip, L);
    }
    // drag to reorder: a mouse drags a tile at once, a finger after a long press (a swipe before that scrolls the strip)
    function gestures(strip, L) {
      var lp = 0, pend = null;
      function tiles() { return Array.prototype.slice.call(strip.children); }
      function begin(p) {
        VE.pause(); frozen = L.slice();   // the list holds still while a tile is carried
        var ts = tiles(), from = ts.indexOf(p.t), rects = ts.map(function (x) { return x.getBoundingClientRect(); });
        drag = { t: p.t, from: from, to: from, x0: p.x, id: p.id, rects: rects, step: ts.length > 1 ? rects[1].left - rects[0].left : rects[0].width, sc0: strip.scrollLeft }; p.t.classList.add('drag'); strip.classList.add('dragging');
        try { strip.setPointerCapture(p.id); } catch (er) {}
      }
      function carry(x) {
        var d = drag, ts = tiles(), dx = x - d.x0 + (strip.scrollLeft - d.sc0), c = d.rects[d.from].left + d.rects[d.from].width / 2 + dx, to = d.from, i;
        for (i = 0; i < ts.length; i++) { var mid = d.rects[i].left + d.rects[i].width / 2; if (i < d.from && c < mid) { to = i; break; } if (i > d.from && c > mid) to = i; }
        d.to = to; d.t.style.transform = 'translateX(' + dx + 'px) scale(1.06)';
        ts.forEach(function (x2, k) { if (x2 === d.t) return; x2.style.transform = k >= to && k < d.from ? 'translateX(' + d.step + 'px)' : k <= to && k > d.from ? 'translateX(' + -d.step + 'px)' : ''; });
        var sr = strip.getBoundingClientRect(); if (x > sr.right - 24) strip.scrollLeft += 8; else if (x < sr.left + 24) strip.scrollLeft -= 8;
      }
      function finish(cancel) {
        clearTimeout(lp); pend = null; if (!drag) return; var d = drag; drag = null; frozen = null; d.t.noClick = true; setTimeout(function () { d.t.noClick = false; }, 350);
        strip.classList.remove('dragging'); try { strip.releasePointerCapture(d.id); } catch (er) {}
        if (!cancel && d.to !== d.from) move(L, d.from, d.to); else paint(true);
      }
      strip.addEventListener('pointerdown', function (ev) {
        if (ev.button > 0 || drag) return; var t = ev.target.closest('.ve-ltile'); if (!t || ev.target.closest('.mn')) return;
        pend = { t: t, x: ev.clientX, y: ev.clientY, id: ev.pointerId, mouse: ev.pointerType === 'mouse' }; clearTimeout(lp);
        if (!pend.mouse) lp = setTimeout(function () { if (pend) { var p = pend; pend = null; begin(p); carry(p.x); if (navigator.vibrate) { try { navigator.vibrate(8); } catch (er) {} } } }, 420);
      });
      strip.addEventListener('pointermove', function (ev) {
        if (drag) { if (ev.pointerId === drag.id) carry(ev.clientX); return; }
        if (!pend || ev.pointerId !== pend.id) return; var far = Math.hypot(ev.clientX - pend.x, ev.clientY - pend.y);
        if (pend.mouse) { if (far > 5) { var p = pend; pend = null; begin(p); carry(ev.clientX); } } else if (far > 8) { clearTimeout(lp); pend = null; }   // a swipe: the strip scrolls
      });
      strip.addEventListener('pointerup', function (ev) { if (drag && ev.pointerId !== drag.id) return; finish(false); });
      strip.addEventListener('pointercancel', function () { finish(true); });
      strip.addEventListener('touchmove', function (ev) { if (drag && ev.cancelable) ev.preventDefault(); }, { passive: false });   // while a tile is carried the strip does not scroll under the finger
      strip.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });
      strip.addEventListener('dragstart', function (ev) { ev.preventDefault(); });
    }
    open({ title: 'Layers', name: 'Layers', hint: touchy ? 'Front on the left. Long-press and drag to reorder.' : 'Front on the left. Drag to reorder.', onClose: function () { lay = null; holder = null; }, body: function (b) {
      b.innerHTML = ''; holder = h('<div class="ve-layers"></div>'); sig = '';
      b.appendChild(seg([['now', 'At playhead'], ['all', 'All layers']], all ? 'all' : 'now', function (v) { all = v === 'all'; paint(true); }, 'half')); b.appendChild(holder); paint(true);
    } });
    lay = { paint: paint };
  };
  ['seek', 'change', 'change0', 'painted'].forEach(function (n) { VE.on(n, function () { if (lay) lay.paint(false); }); });
  VE.layersOpen = function () { return !!lay; }; VE.layersRefresh = function () { if (lay) lay.paint(true); };
  // ── Record with the microphone ──
  P.record = function () {
    var rec = null, stream = null, chunks = [], t0 = 0, timer = 0, startPos = st.pos;
    VE.recActive = function () { return !!rec && rec.state === 'recording'; };   // the page warns before it is left while this is true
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
  // ── text templates (data/caption_templates.dart: the built-in looks that are a style only; the 12 that need per-letter animation are left out) ──
  // [id, name, sample, font, size, weight, italic, align, color, stroke color, stroke width, background, its opacity, radius, pad H, pad V, letter spacing, line height]
  // Three app looks name faces Google Fonts lacks (the app draws them with the iOS system face or Android's fallback): Copperplate -> Marcellus SC, cursive -> Dancing Script
  // (Android's cursive face), Didot -> Bodoni Moda. VE.FONTALIAS maps the app names the same way for projects that still carry them.
  var TPL = [["classic_white_on_black","White on Black","Caption","Inter",40.0,600,0,"center","#FFFFFF",null,0,"#000000",1.0,0.0,12.0,6.0,0,1.2],
    ["classic_black_on_white","Black on White","Subtitle","Inter",40.0,600,0,"center","#000000",null,0,"#FFFFFF",1.0,0.0,12.0,6.0,0,1.2],
    ["classic_white_black_outline","White Outline","Hello","Archivo Black",40.0,700,0,"center","#FFFFFF","#000000",5.0,null,1.0,4,0,0,0,1.2],
    ["classic_black_white_outline","Black Outline","Quote","Archivo Black",40.0,700,0,"center","#000000","#FFFFFF",5.0,null,1.0,4,0,0,0,1.2],
    ["clean_01","Whisper","whisper","Cormorant Garamond",40.0,300,0,"center","#FFFFFF",null,0,null,1.0,4,0,0,4.0,1.5],
    ["clean_02","Subtitle Classic","Subtitle","Roboto",40.0,500,0,"center","#FFFFFF",null,0,"#000000",0.72,3.0,12.0,6.0,0,1.2],
    ["clean_03","Frosted Glass","frosted","Roboto",40.0,600,0,"center","#FFFFFF",null,0,"#90A4AE",0.3,20.0,22.0,10.0,0.5,1],
    ["clean_04","Thin Caps","MINIMAL","Bebas Neue",40.0,200,0,"center","#E0E0E0",null,0,null,1.0,4,0,0,8.0,1.6],
    ["clean_05","Ivory Pill","modern","Roboto",40.0,600,0,"center","#212121",null,0,"#FFFDE7",0.92,50.0,24.0,8.0,0,1],
    ["clean_06","Elegant Serif","elegant","Cormorant Garamond",40.0,400,1,"center","#FFFFFF",null,0,null,1.0,4,0,0,1.0,1.4],
    ["clean_07","Block","calm","Roboto",40.0,500,0,"center","#FFFFFF",null,0,"#000000",0.65,0.0,14.0,6.0,0,1.2],
    ["clean_08","Mono Type","softly","Courier",40.0,500,0,"center","#B0BEC5",null,0,"#1A1A2E",0.75,2.0,14.0,8.0,1.5,1.5],
    ["clean_09","Ghost","Pure","Inter",40.0,300,0,"center","#FFFFFF",null,0,null,1.0,4,0,0,6.0,1],
    ["clean_10","Top Bar","Hush","Roboto",40.0,600,0,"center","#FFFFFF",null,0,"#000000",0.7,0.0,40.0,10.0,3.0,1],
    ["bold_01","Impact White","POWER","Russo One",40.0,900,0,"center","#FFFFFF","#000000",3.5,null,1.0,4,0,0,0,1],
    ["bold_02","Electric Yellow","IMPACT","Roboto",40.0,900,0,"center","#FFEB3B","#000000",3.0,null,1.0,4,0,0,1.0,1],
    ["bold_03","Fire Red","STRONG","Bebas Neue",40.0,900,0,"center","#FF1744","#4A0000",3.0,"#FF1744",0.15,4.0,12.0,4.0,0,1],
    ["bold_04","Mega XL","LOUD","Roboto",40.0,900,0,"center","#FFFFFF","#000000",4.0,null,1.0,4,0,0,3.0,1],
    ["bold_05","Neon Cyan","MAX","Roboto",40.0,800,0,"center","#00E5FF","#006064",2.5,null,1.0,4,0,0,2.0,1],
    ["bold_06","Hot Pink Box","BOOM","Black Ops One",40.0,900,0,"center","#FFFFFF",null,0,"#E91E63",0.95,0.0,16.0,8.0,2.0,1],
    ["bold_07","Toxic Green","HUGE","Roboto",40.0,900,0,"center","#76FF03","#1B5E20",3.0,null,1.0,4,0,0,0,1],
    ["bold_08","Gold Banner","BIG","Roboto",40.0,900,0,"center","#212121",null,0,"#FFD600",0.95,2.0,20.0,6.0,3.0,1],
    ["bold_09","Purple Glow","GO!","Bungee",40.0,900,0,"center","#E040FB","#4A148C",3.0,"#E040FB",0.1,8.0,16.0,6.0,0,1],
    ["bold_10","Stacked","YES","Roboto",40.0,900,0,"center","#FFFFFF","#000000",4.0,null,1.0,4,0,0,0,0.9],
    ["cine_01","Film Title","Story","Cormorant Garamond",40.0,700,0,"center","#FFFFFF",null,0,null,1.0,4,0,0,6.0,1.3],
    ["cine_02","Lower Third","Drama","Roboto",40.0,600,0,"center","#FFFFFF",null,0,"#1565C0",0.85,0.0,16.0,6.0,0,1],
    ["cine_03","Documentary","Hero","Cinzel",40.0,400,1,"center","#FFF9C4",null,0,"#000000",0.68,0.0,18.0,8.0,0,1.4],
    ["cine_04","Vintage Cream","Title","Marcellus SC",40.0,500,0,"center","#D7CCC8","#3E2723",1.5,null,1.0,4,0,0,4.0,1],
    ["cine_05","News Ticker","Scene","Roboto",40.0,700,0,"center","#FFFFFF",null,0,"#B71C1C",0.95,0.0,30.0,8.0,0,1],
    ["cine_06","Silent Film","Frame","Cinzel",40.0,700,1,"center","#FFECB3",null,0,"#1A1A1A",0.9,12.0,28.0,14.0,0,1],
    ["cine_07","Widescreen","Mood","Roboto",40.0,400,0,"center","#FFFFFF",null,0,null,1.0,4,0,0,10.0,1.8],
    ["cine_08","Noir","Echo","Roboto",40.0,700,0,"center","#FFFFFF","#212121",2.5,"#000000",0.55,0.0,20.0,10.0,0,1],
    ["cine_09","Opening Credits","Noir","DM Serif Display",40.0,400,1,"center","#FFFFFF",null,0,null,1.0,4,0,0,3.0,1.6],
    ["cine_10","Sci-Fi HUD","Epic","Courier",40.0,700,0,"center","#00E5FF",null,0,"#00E5FF",0.08,2.0,14.0,8.0,2.0,1.4],
    ["social_01","Story Pop","Like","Roboto",40.0,900,0,"center","#FFFFFF","#000000",2.5,null,1.0,4,0,0,0,1.1],
    ["social_02","Highlight Pill","Share","Roboto",40.0,700,0,"center","#FFFFFF",null,0,"#6200EA",0.9,50.0,22.0,8.0,0,1],
    ["social_03","Meme Bold","Follow","Fredoka",40.0,900,0,"center","#FFFFFF","#000000",3.5,null,1.0,4,0,0,1.0,1],
    ["social_04","Pastel Tag","Repost","Roboto",40.0,700,0,"center","#37474F",null,0,"#B2EBF2",0.9,8.0,16.0,6.0,0,1],
    ["social_05","Gradient Box","Tag","Roboto",40.0,800,0,"center","#FFFFFF",null,0,"#FF6D00",0.9,12.0,18.0,10.0,0,1],
    ["social_06","Quote","DM me","Quicksand",40.0,400,1,"center","#FFFFFF",null,0,"#000000",0.35,0.0,24.0,16.0,0,1.5],
    ["social_07","Dark Chip","Vibe","Roboto",40.0,600,0,"center","#FFFFFF",null,0,"#263238",0.85,50.0,18.0,6.0,0.5,1],
    ["social_08","Rose Label","Trend","Fredoka",40.0,700,0,"center","#FFFFFF",null,0,"#C2185B",0.9,4.0,14.0,5.0,1.5,1],
    ["social_09","White Card","Story","Roboto",40.0,600,0,"center","#1A1A1A",null,0,"#FFFFFF",0.92,16.0,22.0,14.0,0,1.3],
    ["social_10","Teal Accent","Live","Roboto",40.0,800,0,"center","#FFFFFF",null,0,"#00897B",0.9,0.0,16.0,6.0,0,1],
    ["creative_01","Ultra Wide","Spark","Pacifico",40.0,300,0,"center","#FFFFFF",null,0,null,1.0,4,0,0,16.0,1],
    ["creative_02","Handwritten","Dream","Dancing Script",40.0,700,0,"center","#FFFFFF","#880E4F",2.0,null,1.0,4,0,0,0,1.3],
    ["creative_03","Typewriter","Magic","Lobster",40.0,500,0,"center","#ECEFF1",null,0,"#263238",0.85,0.0,16.0,10.0,1.5,1.6],
    ["creative_04","Invert","Shine","Roboto",40.0,900,0,"center","#000000",null,0,"#FFFFFF",1.0,0.0,8.0,2.0,0,1],
    ["creative_05","Retro Gold","Wild","Bungee Shade",40.0,700,0,"center","#FFD54F","#4E342E",2.5,null,1.0,4,0,0,3.0,1],
    ["creative_06","Blueprint","Glow","Courier",40.0,700,0,"center","#82B1FF",null,0,"#0D47A1",0.7,0.0,14.0,10.0,2.0,1.5],
    ["creative_07","Neon Sign","Bloom","Sacramento",40.0,900,0,"center","#FF4081","#FF4081",1.0,null,1.0,4,0,0,2.0,1],
    ["creative_08","Chalk","Rise","Roboto",40.0,400,1,"center","#FFFFFF","#FFFFFF",1.0,null,1.0,4,0,0,0,1.4],
    ["creative_09","Comic","Beats","Roboto",40.0,900,0,"center","#FFEB3B","#000000",3.0,"#FFFFFF",0.9,24.0,20.0,12.0,0,1],
    ["creative_10","Elegant Center","Flow","Bodoni Moda",40.0,400,0,"center","#FFFFFF",null,0,"#000000",0.3,0.0,30.0,18.0,5.0,1.5]];
  // the 12 "featured" looks (data/caption_templates.dart, _kFeaturedTemplates): a display font and a per-letter animation each. They come first in Text > Templates;
  // Auto Captions leaves out the looks that carry an animation, as the app does.
  // [id, name, sample, font, size, bold, italic, colour, stroke colour, stroke width, letter spacing, [letter animation, ms, stagger] in, the same out, background [colour, opacity, radius, pad h, pad v]]
  var FEAT = [["feat_typewriter", "Typewriter", "TYPING…", "JetBrains Mono", 38, 1, 0, "#00E5FF", "#001A20", 3, 2, [0, 900, 0.6]], ["feat_neon_pop", "Neon Pop", "GLOW UP", "Bungee", 44, 0, 0, "#FF4081", "#1A0010", 6, 1.5, [4, 700, 0.25]],
    ["feat_trending_yellow", "Trending", "VIRAL", "Anton", 50, 0, 0, "#FFD600", "#000000", 5, 1, [1, 600, 0.18]], ["feat_cinematic_slide", "Cinematic", "EPIC", "Playfair Display", 48, 1, 1, "#FFFFFF", null, 0, 1.8, [3, 900, 0.22], [2, 600, 0.15]],
    ["feat_karaoke_fill", "Karaoke", "SING IT", "Oswald", 46, 1, 0, "#FFEB3B", "#1A1A1A", 5, 1, [19, 1100, 0]], ["feat_wave_pastel", "Wave", "vibes", "Pacifico", 46, 0, 0, "#B388FF", null, 0, 1, [5, 1200, 0.05]],
    ["feat_drop_serif", "Drop", "FALL", "Abril Fatface", 50, 0, 0, "#FF6E40", "#000000", 3, 0, [10, 800, 0.2]], ["feat_wipe_chrome", "Wipe", "REVEAL", "Black Ops One", 44, 0, 0, "#FFFFFF", "#00B0FF", 3, 2, [15, 900, 0.3]],
    ["feat_shake_punk", "Shake", "HYPE!", "Bowlby One SC", 46, 0, 0, "#E91E63", "#000000", 4, 0, [12, 700, 0]], ["feat_spin_disco", "Spin", "GROOVE", "Monoton", 42, 0, 0, "#9C27B0", "#FFD700", 2.5, 3, [14, 1000, 0.2]],
    ["feat_rise_mint", "Rise", "UP", "Righteous", 52, 0, 0, "#00E676", "#003912", 3, 0, [11, 800, 0.15]], ["feat_snap_mono", "Snap", "click.", "Major Mono Display", 38, 0, 0, "#FFFFFF", null, 0, 2, [20, 700, 0.55], null, ["#111111", 0.85, 6, 12, 6]]];
  function tplFeat(a) {
    var la = function (q) { return q ? { type: '', dur: q[1], fade: false, letter: q[0], stag: q[2] } : null; }, bg = a[13];
    return { id: a[0], name: a[1], sample: a[2], style: { font: a[3], size: a[4], weight: ((a[5] ? 'bold' : '') + (a[6] ? 'italic' : '')) || 'normal', align: 'center', color: a[7], grad: null, spacing: a[10], lineH: 1,
      stroke: { on: !!a[8] && a[9] > 0, color: a[8] || '#000000', width: a[9] || 3 }, shadow: { on: false, color: '#000000', opacity: 0.6, blur: 4, dist: 4, angle: 45 },
      bgc: bg ? { on: true, color: bg[0], opacity: bg[1], radius: bg[2], padL: bg[3], padR: bg[3], padT: bg[4], padB: bg[4], perLine: false } : { on: false, color: '#000000', opacity: 0.6, radius: 4, padL: 0, padR: 0, padT: 0, padB: 0, perLine: false }, animIn: la(a[11]), animOut: la(a[12]) } };
  }
  var TSTYLE = ['font', 'size', 'weight', 'align', 'color', 'grad', 'spacing', 'lineH', 'stroke', 'shadow', 'bgc', 'animIn', 'animOut'], TPLKEY = 've_text_templates', tplApplied = null;
  function jc(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
  function tplBuiltin(a) {
    return { id: a[0], name: a[1], sample: a[2], style: { font: a[3], size: VE.clamp(a[4], 12, 150), weight: ((a[5] >= 600 ? 'bold' : '') + (a[6] ? 'italic' : '')) || 'normal', align: a[7], color: a[8] || '#FFFFFF', grad: null, spacing: a[16], lineH: a[17],
      stroke: { on: !!a[9] && a[10] > 0, color: a[9] || '#000000', width: a[10] || 3 }, shadow: { on: false, color: '#000000', opacity: 0.6, blur: 4, dist: 4, angle: 45 },
      bgc: { on: !!a[11] && a[12] > 0, color: a[11] || '#000000', opacity: a[11] ? a[12] : 0.6, radius: a[13], padL: a[14], padR: a[14], padT: a[15], padB: a[15], perLine: false }, animIn: null, animOut: null } };
  }
  function tplCustom() { try { var v = JSON.parse(localStorage.getItem(TPLKEY)); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
  function tplSave(l) { try { localStorage.setItem(TPLKEY, JSON.stringify(l.slice(0, 200))); } catch (e) {} }
  function tplCompose(it, id, name, inc) {   // _composeTemplate: the style is always kept (the tile needs it); position / size / rotation only when asked
    var st2 = {}; TSTYLE.forEach(function (k) { st2[k] = jc(it[k]); });
    var t = { id: id, name: name, custom: true, sample: (it.text || '').split('\n')[0].slice(0, 14) || 'Aa', style: st2, incStyle: !!inc.style, inc: inc };
    if (inc.pos) { t.x = it.x; t.y = it.y; } if (inc.size) t.scale = it.scale; if (inc.rot) t.rot = it.rot; return t;
  }
  var tplLive = [], tplTimer = 0;   // the tiles whose look carries a letter animation play it in a loop (TemplatePreview): 1.1 s, then 0.5 s at rest
  function tplCanvas(tp) {   // the tile: the sample text drawn with the look, fitted to the tile
    var S = 192, c = document.createElement('canvas'); c.width = c.height = S; var A = tp.style.animIn, live = A && A.letter != null, sc = 0;
    c.paint = function (prog) {
      var n0 = VE.P.nid, g = c.getContext('2d'), t = Object.assign(VE.newText(0), jc(tp.style), { text: tp.sample || 'Aa', x: 0.5, y: 0.5, scale: 1, rot: 0, opacity: 1, animIn: null, animOut: null }); VE.P.nid = n0;   // a tile is not an item: the project's id counter stays as it was
      VE.padFix(t.bgc);
      if (!sc || prog == null) { var m = document.createElement('canvas'); m.width = m.height = 4; var b = VE.drawText(m.getContext('2d'), 700, 700, t, 1); sc = Math.min(700 * 0.88 / b.w, 700 * 0.62 / b.h, 4); }
      t.scale = sc; g.clearRect(0, 0, S, S); VE.drawText(g, S, S, t, 1, null, live && prog != null && prog < 1 ? { ia: A.letter, ip: prog, is: A.stag } : null);
    };
    c.paint(); VE.loadFont(tp.style.font).then(function () { c.paint(); });
    if (live) {
      tplLive.push(c);
      if (!tplTimer) tplTimer = setInterval(function () { tplLive = tplLive.filter(function (x) { return x.isConnected || performance.now() - x.born < 2000; }); if (!tplLive.length) { clearInterval(tplTimer); tplTimer = 0; return; } var ph = Math.min(1, (performance.now() % 1600) / 1100); tplLive.forEach(function (x) { if (x.isConnected) x.paint(ph); }); }, 50);
      c.born = performance.now();
    }
    return c;
  }
  P.text = function (focus, tab) {
    var s = VE.sel(); if (!s || s.type !== 'text') return; var it = s.it, tanim = null; if (tab) textTab = tab; VE.padFix(it.bgc);
    open({ title: 'Text', name: 'Edit text', onClose: function () { if (tanim) tanim.stop(); if (!it.text.trim()) { var f = VE.find('text', it.id); if (f) VE.P.texts[f.track].splice(f.index, 1); st.sel = null; if (VE.hist.undo.some(function (e) { return e.name === 'Add text'; }) && f && f.it.fresh) this.dropAdd = true; } else delete it.fresh; }, body: function (b) {
      b.innerHTML = ''; var holder = h('<div></div>');
      var ta = h('<textarea class="ve-tin wide" rows="1" placeholder="Enter text..." aria-label="Text"></textarea>'); ta.value = it.text;
      ta.addEventListener('input', function () { it.text = ta.value; ta.style.height = 'auto'; ta.style.height = Math.min(96, ta.scrollHeight) + 'px'; upd(); });
      function style() {
        holder.innerHTML = '';
        if (styleTab === 'hl' && !it.cap) styleTab = 'text';   // Highlight exists only for auto-captions
        holder.appendChild(seg([['text', 'Text', 'text_fields'], ['stroke', 'Stroke', 'border_color'], ['shadow', 'Shadow', 'filter_none'], ['bg', 'Background', 'format_color_fill']].concat(it.cap ? [['hl', 'Highlight', 'closed_caption']] : []), styleTab, function (v) { styleTab = v; style(); }, 'tabs'));
        var A = function (e) { holder.appendChild(e); };
        if (styleTab === 'hl') {   // _buildHighlightSubTab: the spoken word in its own colour, with an optional box behind it
          var Kr = it.kar = it.kar || { on: false, color: '#FFE600', bg: null, bgOp: 1, radius: 6, pad: 5 };
          A(sw('Highlight spoken word', Kr.on, function (v) { Kr.on = v; upd(); style(); }));
          if (Kr.on) {
            A(label('Word color')); A(colors(Kr.color, function (c) { Kr.color = c; upd(); }));
            A(label('Word background')); A(colorsNone(Kr.bg, function (c) { Kr.bg = c; upd(); style(); }));
            if (Kr.bg) {
              A(slider({ label: 'Opacity', min: 0, max: 100, val: Math.round(Kr.bgOp * 100), fmt: function (v) { return v + '%'; }, on: function (v) { Kr.bgOp = v / 100; upd(); } }));
              A(slider({ label: 'Radius', min: 0, max: 20, val: Kr.radius, on: function (v) { Kr.radius = v; upd(); } })); A(slider({ label: 'Padding', min: 0, max: 20, val: Kr.pad, on: function (v) { Kr.pad = v; upd(); } }));
            }
          }
          return;
        }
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
          var wr = h('<div class="ve-seg vsm" data-weight></div>');   // Normal clears both; Bold and Italic are separate toggles (_buildWeightRow)
          [['normal', 'Normal'], ['bold', 'Bold'], ['italic', 'Italic']].forEach(function (q) {
            var bt = h('<button>' + q[1] + '</button>'); wr.appendChild(bt);
            bt.addEventListener('click', function () { var w = it.weight || 'normal', bo = /bold/.test(w), ita = /italic/.test(w); if (q[0] === 'normal') bo = ita = false; else if (q[0] === 'bold') bo = !bo; else ita = !ita; it.weight = ((bo ? 'bold' : '') + (ita ? 'italic' : '')) || 'normal'; wmark(); upd(); });
          });
          var wmark = function () { var w = it.weight || 'normal'; wr.children[0].classList.toggle('on', w === 'normal'); wr.children[1].classList.toggle('on', /bold/.test(w)); wr.children[2].classList.toggle('on', /italic/.test(w)); }; wmark();
          A(row(wr, seg([['left', '', 'format_align_left'], ['center', '', 'format_align_center'], ['right', '', 'format_align_right']], it.align, function (v) { it.align = v; upd(); }, 'vsm icons')));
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
          A(slider({ label: 'Radius', min: 0, max: 20, val: B.radius, on: function (v) { B.radius = v; onb(); } })); [['Left', 'padL', 40], ['Right', 'padR', 40], ['Top', 'padT', 20], ['Bottom', 'padB', 20]].forEach(function (q) { A(slider({ label: q[0], min: 0, max: q[2], val: Math.round(B[q[1]]), on: function (v) { B[q[1]] = v; onb(); } })); });   // veTextPadLeft / Right / Top / Bottom
          A(sw('Per-line background', !!B.perLine, function (v) { B.perLine = v; if (v) B.on = true; upd(); style(); }));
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
      function anims() { if (tanim) tanim.stop(); holder.innerHTML = ''; tanim = textAnimUI(holder, it, st.pos - it.start > it.dur / 2 ? 'animOut' : 'animIn'); }
      function templates() {   // _buildTemplatesTab: "Save as template", the user's own (newest first), then the built-in looks
        holder.innerHTML = ''; var grid = h('<div class="ve-tpls"></div>'), add = h('<button class="ve-tpl add" data-tpl="new">' + ic('add') + '<em>Save as template</em></button>');
        add.addEventListener('click', createDialog); grid.appendChild(add);
        tplCustom().concat(FEAT.map(tplFeat), TPL.map(tplBuiltin)).forEach(function (tp) {
          var t = h('<button class="ve-tpl' + (tplApplied === tp.id ? ' on' : '') + (tp.custom ? ' own' : '') + '" data-tpl="' + esc(tp.id) + '" title="' + esc(tp.name) + '" aria-label="' + esc(tp.name) + '"></button>'), lp = 0, held = false;
          t.appendChild(tplCanvas(tp)); if (tp.custom) t.appendChild(h('<em>' + esc(tp.name) + '</em>')); if (tplApplied === tp.id) t.appendChild(h('<i class="ms ck">check</i>'));
          t.addEventListener('click', function () { if (held) { held = false; return; } applyTpl(tp); });
          if (tp.custom) {   // long-press (or right-click): Update with current settings / Delete
            var acts = function (x, y) { VE.menu(tp.name, [{ t: 'Update with current settings', fn: function () { VE.dialog({ title: 'Update with current settings', text: 'Overwrite this template with the current text settings?', buttons: [{ t: 'Cancel' }, { t: 'Save', grad: true, fn: function () { var l = tplCustom(), i = l.map(function (q) { return q.id; }).indexOf(tp.id); if (i < 0) return; l[i] = tplCompose(it, tp.id, tp.name, tp.inc || { style: true, pos: true, size: true, rot: true }); tplSave(l); VE.toast('Template updated'); templates(); } }] }); } },
              { t: 'Delete', fn: function () { VE.dialog({ title: 'Delete this template?', buttons: [{ t: 'Cancel' }, { t: 'Delete', red: true, fn: function () { tplSave(tplCustom().filter(function (q) { return q.id !== tp.id; })); if (tplApplied === tp.id) tplApplied = null; templates(); } }] }); } }], { x: x, y: y }); };
            t.addEventListener('pointerdown', function (e) { held = false; if (e.button > 0) return; var x = e.clientX, y = e.clientY; lp = setTimeout(function () { held = true; acts(x, y); }, 500); });
            ['pointerup', 'pointerleave', 'pointercancel', 'pointermove'].forEach(function (n) { t.addEventListener(n, function (e) { if (n === 'pointermove' && Math.abs(e.movementX) + Math.abs(e.movementY) < 6) return; clearTimeout(lp); }); });
            t.addEventListener('contextmenu', function (e) { e.preventDefault(); clearTimeout(lp); acts(e.clientX, e.clientY); });
          }
          grid.appendChild(t);
        });
        holder.appendChild(grid);
      }
      function applyTpl(tp) {   // _applyTemplate: the style (when the template carries one), then its position / size / rotation
        tplApplied = tp.id; if (it.kf) VE.kfLoad('text', it);
        if (tp.incStyle !== false) { TSTYLE.forEach(function (k) { it[k] = jc(tp.style[k]); }); VE.padFix(it.bgc); }
        if (tp.x != null) { it.x = tp.x; it.y = tp.y; } if (tp.scale != null) it.scale = tp.scale; if (tp.rot != null) it.rot = tp.rot;
        VE.kfSync('text', it); VE.loadFont(it.font).then(function () { upd(); }); upd(); templates();
      }
      function createDialog() {   // _openCreateTemplateDialog
        var sws = [['style', 'Style'], ['pos', 'Position'], ['size', 'Size'], ['rot', 'Rotation']];
        VE.dialog({ title: 'Save as template', html: '<input class="ve-tin wide" maxlength="24" placeholder="Template name" aria-label="Template name" data-tname>' + sws.map(function (q) { return '<label class="ve-sw"><span>' + q[1] + '</span><input type="checkbox" checked data-tinc="' + q[0] + '"><i></i></label>'; }).join(''),
          buttons: [{ t: 'Cancel' }, { t: 'Save', grad: true, fn: function () {
            var inc = {}; sws.forEach(function (q) { inc[q[0]] = dl.querySelector('[data-tinc="' + q[0] + '"]').checked; }); if (!inc.style && !inc.pos && !inc.size && !inc.rot) return;
            var l = tplCustom(); l.unshift(tplCompose(it, 'custom_' + Date.now(), nm.value.trim() || 'Save as template', inc)); tplSave(l); templates();
          } }] });
        var dl = $('.ve-dialog'), nm = dl.querySelector('[data-tname]'), sv = dl.querySelector('.ve-btn.grad'); sv.disabled = true; nm.addEventListener('input', function () { sv.disabled = !nm.value.trim(); }); setTimeout(function () { nm.focus(); }, 30);
      }
      function show() { if (tanim) { tanim.stop(); tanim = null; } ta.hidden = textTab === 'anim'; textTab === 'style' ? style() : textTab === 'fonts' ? fonts() : textTab === 'tpl' ? templates() : anims(); }
      b.appendChild(seg([['style', 'Style'], ['fonts', 'Fonts'], ['anim', 'Animations'], ['tpl', 'Templates']], textTab, function (v) { textTab = v; show(); }, 'tabs4'));
      b.appendChild(ta); b.appendChild(holder); show();
      var ps = [].concat.apply([], VE.P.texts);
      if (ps.length > 1) b.appendChild(row(applyAll(function () { ps.forEach(function (o) { if (o === it) return; ['size', 'color', 'opacity', 'weight', 'align', 'spacing', 'lineH', 'font'].forEach(function (k) { o[k] = it[k]; }); ['grad', 'stroke', 'shadow', 'bgc'].forEach(function (k) { o[k] = JSON.parse(JSON.stringify(it[k])); }); }); })));
      if (focus) setTimeout(function () { ta.focus(); }, 60);
    } });
  };
  // ── Crop: presets + a draggable frame over the clip's own picture ──
  var CROPS = [['orig', 'Original'], ['free', 'Freeform'], ['9:16', '9:16'], ['16:9', '16:9'], ['1:1', '1:1'], ['4:3', '4:3'], ['3:4', '3:4'], ['2:1', '2:1'], ['4:5', '4:5'], ['21:9', '21:9']];
  P.crop = function () {
    var s = VE.sel(); if (!s || (s.type !== 'clip' && s.type !== 'overlay')) return; var it = s.it, m = VE.media[it.mid], scr = $('.ve-screen'), cr = Object.assign({ rot: 0 }, it.crop), preset = 'free', all = false;
    var base = document.createElement('canvas'), src = m.kind === 'photo' ? m.img : null; if (!src) { var pl = VE.pv.players, k; for (k in pl) if (pl[k].mid === m.id && pl[k].el.videoWidth) src = pl[k].el; }
    base.width = m.w; base.height = m.h; if (src) try { base.getContext('2d').drawImage(src, 0, 0, m.w, m.h); } catch (e) {}
    scr.innerHTML = '<div class="ve-shead"><button class="ve-x" data-c="close" aria-label="Close">' + ic('close') + '</button><b>Crop</b><span class="grow"></span><button class="ve-rb" data-c="reset" title="Reset" aria-label="Reset">' + ic('restart_alt') + '</button><button class="ve-done" data-c="done">Done</button></div><div class="ve-cropwrap"><div class="ve-cropimg"><div class="ve-cropbox"><i data-h="nw"></i><i data-h="ne"></i><i data-h="sw"></i><i data-h="se"></i></div></div></div><div class="ve-cropfoot"></div>';
    var img = scr.querySelector('.ve-cropimg'), box = scr.querySelector('.ve-cropbox'), foot = scr.querySelector('.ve-cropfoot'), wrapEl = scr.querySelector('.ve-cropwrap'); img.insertBefore(base, box);
    function fit() { var aw = wrapEl.clientWidth - 32, ah = wrapEl.clientHeight - 32, k = Math.min(aw / m.w, ah / m.h); img.style.width = m.w * k + 'px'; img.style.height = m.h * k + 'px'; }
    function paint() {
      box.style.left = cr.l * 100 + '%'; box.style.top = cr.t * 100 + '%'; box.style.width = (cr.r - cr.l) * 100 + '%'; box.style.height = (cr.b - cr.t) * 100 + '%';
      // the picture under the frame turns about the crop's centre and grows to fill it, exactly as it will be drawn
      var th = (cr.rot || 0) * Math.PI / 180, dar = (cr.r - cr.l) * m.w / ((cr.b - cr.t) * m.h), fs = Math.cos(th) + Math.max(dar, 1 / dar) * Math.abs(Math.sin(th));
      base.style.transformOrigin = (cr.l + cr.r) * 50 + '% ' + (cr.t + cr.b) * 50 + '%'; base.style.transform = cr.rot ? 'rotate(' + (-cr.rot) + 'deg) scale(' + fs + ')' : '';
      if (rdeg) { rdeg.textContent = (cr.rot || 0).toFixed(1) + '°'; rdeg.hidden = Math.abs(cr.rot || 0) < 0.01; }
    }
    function ratioOf() { if (preset === 'free' || preset === 'orig') return 0; var p = preset.split(':'); return (p[0] / p[1]) / (m.w / m.h); }   // in normalised units
    function setPreset(v) {
      preset = v; if (v === 'orig') { cr = { l: 0, t: 0, r: 1, b: 1, rot: 0 }; if (rset) rset(0); }   // Original also puts the rotation back to 0
      var ar = ratioOf(); if (ar) { var w = Math.min(1, ar), hh = w / ar; cr = { l: (1 - w) / 2, t: (1 - hh) / 2, r: (1 + w) / 2, b: (1 + hh) / 2, rot: cr.rot || 0 }; } paint();
    }
    var chips = h('<div class="ve-seg scroll"></div>'); CROPS.forEach(function (c) { var bt = h('<button' + (c[0] === preset ? ' class="on"' : '') + '>' + c[1] + '</button>'); bt.addEventListener('click', function () { Array.prototype.forEach.call(chips.children, function (x) { x.classList.toggle('on', x === bt); }); setPreset(c[0]); }); chips.appendChild(bt); });
    // Rotate ruler: -30..30 degrees, one tick per degree, labels every 10, 0.1 degree steps, snaps to 0
    var rdeg = h('<b class="ve-cropdeg" hidden></b>'), rul = h('<div class="ve-ruler rot"><input type="range" min="-30" max="30" step="0.1" aria-label="Rotate"><div class="tk"></div><div class="lb"></div></div>'), rin = rul.querySelector('input'), tk = '', lb = '';
    for (var d0 = -30; d0 <= 30; d0++) { var pp = (d0 + 30) / 60 * 100; tk += '<i class="' + (d0 % 10 === 0 ? 'd10' : d0 % 5 === 0 ? 'd5' : '') + '" style="left:' + pp + '%"></i>'; if (d0 % 10 === 0) lb += '<span style="left:' + pp + '%">' + d0 + '°</span>'; }
    rul.querySelector('.tk').innerHTML = tk; rul.querySelector('.lb').innerHTML = lb; wrapEl.appendChild(rdeg);
    function rset(v) { rin.value = v; rul.style.setProperty('--p', (v + 30) / 60 * 100 + '%'); }
    rin.addEventListener('input', function () { var v = +rin.value; if (Math.abs(v) < 0.75) v = 0; cr.rot = v; rset(v); paint(); }); rset(cr.rot || 0);
    foot.appendChild(h('<b class="ve-lbl">Rotate</b>')); foot.appendChild(rul); foot.appendChild(h('<b class="ve-lbl">Aspect ratio</b>'));
    foot.appendChild(chips); if (s.type === 'clip' && VE.P.clips.length > 1) foot.appendChild(sw('Apply to all clips', false, function (v) { all = v; }));
    var d = null;
    box.addEventListener('pointerdown', function (e) { box.setPointerCapture(e.pointerId); var r = img.getBoundingClientRect(); d = { hd: e.target.getAttribute('data-h') || 'move', x: e.clientX, y: e.clientY, c: Object.assign({}, cr), w: r.width, h: r.height }; e.preventDefault(); });
    box.addEventListener('pointermove', function (e) {
      if (!d) return; var dx = (e.clientX - d.x) / d.w, dy = (e.clientY - d.y) / d.h, c = d.c, MIN = 0.05, ar = ratioOf();
      if (d.hd === 'move') { var w = c.r - c.l, hh = c.b - c.t, l = VE.clamp(c.l + dx, 0, 1 - w), t = VE.clamp(c.t + dy, 0, 1 - hh); cr = { l: l, t: t, r: l + w, b: t + hh, rot: c.rot || 0 }; }
      else {
        var n = Object.assign({}, c); if (d.hd[1] === 'w') n.l = VE.clamp(c.l + dx, 0, c.r - MIN); else n.r = VE.clamp(c.r + dx, c.l + MIN, 1); n.rot = c.rot || 0; if (d.hd[0] === 'n') n.t = VE.clamp(c.t + dy, 0, c.b - MIN); else n.b = VE.clamp(c.b + dy, c.t + MIN, 1);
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
  // ── Shape: chooser (tap a shape to add it) and Edit shape (Fill / Border / Shadow) ──
  P.shapeAdd = function () {
    open({ title: 'Shape', name: 'Shape', hint: 'Tap a shape to add it.', body: function (b) {
      b.innerHTML = ''; var strip = h('<div class="ve-strip"></div>');
      VE.SHAPES.forEach(function (sp) {
        var t = h('<button class="ve-opt" aria-label="' + sp[1] + '" title="' + sp[1] + '" data-shape="' + sp[0] + '"><span>' + ic(sp[2]) + '</span></button>');
        t.addEventListener('click', function () { close(true); var it = null; VE.act('Add shape', function () { it = VE.newShape(sp[0], st.pos); VE.place('shape', it); }); VE.select('shape', it.id); });
        strip.appendChild(t);
      });
      b.appendChild(strip);
    } });
  };
  function colorsNone(val, on) {   // the 16 presets with a "none" first
    var e = colors(val || '#FFFFFF', on), n = h('<button class="none' + (val ? '' : ' on') + '" data-c="none" aria-label="None">' + ic('block') + '</button>');
    n.addEventListener('click', function () { Array.prototype.forEach.call(e.querySelectorAll('button'), function (x) { x.classList.toggle('on', x === n); }); on(null); });
    e.insertBefore(n, e.children[1]); if (!val) Array.prototype.forEach.call(e.querySelectorAll('button'), function (x) { x.classList.toggle('on', x === n); });
    e.addEventListener('click', function (ev) { if (ev.target.closest('button') && ev.target.closest('button') !== n) n.classList.remove('on'); });
    return e;
  }
  var shapeTab = 'fill';
  P.shapeEdit = function () {
    var s = VE.sel(); if (!s || s.type !== 'shape') return; var it = s.it;
    function apply(fn) {   // border and shadow need room around the shape: the box grows so the shape itself keeps its size
      var f0 = VE.shapeDeco(it); fn(); var f1 = VE.shapeDeco(it); if (f1 !== f0) { var k = (1 + 2 * f1) / (1 + 2 * f0); it.w = VE.clamp(it.w * k, 0.01, 4); it.h = VE.clamp(it.h * k, 0.01, 4); } upd();
    }
    open({ title: 'Edit shape', name: 'Edit shape', body: function (b) {
      b.innerHTML = ''; var holder = h('<div></div>'), A = function (e) { holder.appendChild(e); };
      function body() {
        holder.innerHTML = '';
        if (shapeTab === 'fill') {
          var G = it.grad, r = h('<div class="ve-row"></div>'); r.appendChild(seg([[false, 'Solid'], [true, 'Gradient']], G.on, function (v) { apply(function () { G.on = v; }); body(); }, 'vsm'));
          if (G.on) r.appendChild(seg([['linear', 'Linear'], ['radial', 'Radial']], G.kind, function (v) { apply(function () { G.kind = v; }); body(); }, 'vsm')); A(r);
          A(label(G.on ? 'Start color' : 'Color')); A(colors(it.fill, function (c) { apply(function () { it.fill = c; }); }));
          if (G.on) { A(label('End color')); A(colors(G.c2, function (c) { apply(function () { G.c2 = c; }); })); if (G.kind === 'linear') A(slider({ label: 'Angle', min: 0, max: 360, val: Math.round(G.angle), fmt: function (v) { return v + '°'; }, on: function (v) { apply(function () { G.angle = v; }); } })); }
          A(slider({ label: 'Opacity', min: 0, max: 100, val: Math.round(it.fillOp * 100), fmt: function (v) { return v + '%'; }, on: function (v) { apply(function () { it.fillOp = v / 100; }); } }));
        } else if (shapeTab === 'border') {
          A(label('Color')); A(colorsNone(it.border.color, function (c) { apply(function () { it.border.color = c; }); }));
          A(slider({ label: 'Width', min: 0, max: 30, val: Math.round(it.border.width * 100), on: function (v) { apply(function () { it.border.width = v / 100; }); } }));
        } else {
          var S = it.shadow;
          A(label('Color')); A(colorsNone(S.color, function (c) { apply(function () { var was = S.color && S.opacity > 0 && (S.blur > 0 || S.dist > 0); S.color = c; if (c && !was) { if (S.blur <= 0 && S.dist <= 0) { S.blur = 0.10; S.dist = 0.06; } if (S.opacity <= 0) S.opacity = 0.6; } }); body(); }));
          A(slider({ label: 'Opacity', min: 0, max: 100, val: Math.round(S.opacity * 100), fmt: function (v) { return v + '%'; }, on: function (v) { apply(function () { S.opacity = v / 100; }); } }));
          A(slider({ label: 'Blur', min: 0, max: 40, val: Math.round(S.blur * 100), on: function (v) { apply(function () { S.blur = v / 100; }); } }));
          A(slider({ label: 'Distance', min: 0, max: 40, val: Math.round(S.dist * 100), on: function (v) { apply(function () { S.dist = v / 100; }); } }));
          A(slider({ label: 'Angle', min: 0, max: 360, step: 5, val: Math.round(S.angle), fmt: function (v) { return v + '°'; }, on: function (v) { apply(function () { S.angle = v; }); } }));
        }
      }
      b.appendChild(seg([['fill', 'Fill'], ['border', 'Border'], ['shadow', 'Shadow']], shapeTab, function (v) { shapeTab = v; body(); })); b.appendChild(holder); body();
    } });
  };
  // ── Background Image (background_image_sheet.dart): a photo behind the clips ──
  P.bgImageSet = function (m) { var bg = VE.P.bg; bg.img = Object.assign({ fit: 'cover', rot: 0, flipH: false, flipV: false, blur: 0 }, bg.img || {}, { mid: m.id }); bg.type = 'image'; upd(); P.reopen(); VE.bar(); };
  P.bgImage = function () {
    var bg = VE.P.bg;
    open({ title: 'Background Image', name: 'Background', hint: 'Puts a photo behind the clip.', body: function (b) {
      b.innerHTML = ''; var I = bg.type === 'image' ? bg.img : null, m = I && VE.media[I.mid];
      function qa(icon, lbl, fn, on, cls) { var e = h('<button class="ve-all' + (on ? ' on' : '') + '">' + ic(icon).replace('class="ms"', 'class="ms ' + (cls || '') + '"') + esc(lbl) + '</button>'); e.addEventListener('click', fn); return e; }
      if (!m) { b.appendChild(row(qa('add_photo_alternate', 'Choose a photo', function () { VE.pick('bgimage', 'image/*'); }))); return; }
      var th = h('<i class="ve-bgthumb"></i>'); th.style.backgroundImage = 'url(' + m.url + ')';
      b.appendChild(row(th, qa('image', 'Change photo', function () { VE.pick('bgimage', 'image/*'); }), qa('delete', 'Remove', function () { bg.type = 'none'; bg.img = null; upd(); P.reopen(); VE.bar(); })));
      b.appendChild(seg([['contain', 'Fit', 'fit_screen'], ['cover', 'Fill', 'crop']], I.fit, function (v) { I.fit = v; upd(); }, 'half'));
      b.appendChild(row(qa('rotate_right', 'Rotate', function () { I.rot = (I.rot + 90) % 360; upd(); }), qa('flip', 'Flip H', function (e) { I.flipH = !I.flipH; upd(); P.reopen(); }, I.flipH), qa('flip', 'Flip V', function () { I.flipV = !I.flipV; upd(); P.reopen(); }, I.flipV, 'r90')));
      b.appendChild(label('Blur')); var strip = h('<div class="ve-strip"></div>');
      ['None', 'Light', 'Medium', 'Heavy', 'Max'].forEach(function (n, i) { var t = tile(n, ic(i ? 'image' : 'block'), (I.blur || 0) === i); t.addEventListener('click', function () { I.blur = i; Array.prototype.forEach.call(strip.children, function (x) { x.classList.toggle('on', x === t); }); upd(); }); strip.appendChild(t); });
      b.appendChild(strip);
    } });
  };
  // ── Interpolation: the curve from the keyframe on the left of the playhead to the next one ──
  P.interpolation = function () {
    var s = VE.sel(); if (!s) return; var k = VE.kfLeft(s.it, VE.kfLocal(s.type, s.it)); if (!k) return;
    open({ title: 'Interpolation', name: 'Interpolation', body: function (b) {
      b.innerHTML = ''; var grid = h('<div class="ve-grid4"></div>');
      VE.INTERP.forEach(function (name, i) {
        var t = tile(name, '', (k.ip || 0) === i), c = document.createElement('canvas'), d = 2; c.width = c.height = 56 * d; var g = c.getContext('2d'); g.scale(d, d);
        g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 1; g.strokeRect(12.5, 14.5, 31, 27); g.strokeStyle = '#fff'; g.lineWidth = 1.8; g.lineJoin = 'round'; g.beginPath();
        for (var q = 0; q <= 40; q++) { var v = VE.clamp(VE.applyCurve(q / 40, i), -0.3, 1.3), px = 12.5 + q / 40 * 31, py = 41.5 - v * 27; if (q) g.lineTo(px, py); else g.moveTo(px, py); } g.stroke();
        t.firstChild.appendChild(c); t.setAttribute('data-ip', i);
        t.addEventListener('click', function () { k.ip = i; upd(); close(); });
        grid.appendChild(t);
      });
      b.appendChild(grid);
    } });
  };
  VE.pk = { open: open, page: page, close: close, slider: slider, seg: seg, sw: sw, row: row, label: label, tile: tile, colors: colors, colorsNone: colorsNone, upd: upd, panels: P, tplCanvas: tplCanvas,
    tpls: function () { return tplCustom().filter(function (t) { return t.incStyle; }).concat(TPL.map(tplBuiltin)); } };   // tpls: the looks Auto Captions offers (the user's own that carry a style, then the built-in ones)
})();
