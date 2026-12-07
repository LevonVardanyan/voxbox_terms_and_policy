// VoxBox Audio Mixer for the web — top bar, tool row, tool sheets, dialogs, settings, export.
(function () {
  var MX = window.MX; if (!MX) return; var S = MX.S, root = MX.root, H = MX.has;
  var $ = function (s) { return root.querySelector(s); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var mi = function (n) { return '<i class="mi">' + n + '</i>'; }, sv = function (n) { return '<i class="sv" style="--i:url(/mx/icons/' + n + '.svg)"></i>'; };
  var pro = function () { return !!(window.vbPro && window.vbPro()); };
  var fmtT = MX.fmtT = function (ms) { var tn = Math.round(Math.max(0, ms) / 100), m = Math.floor(tn / 600); return m + ':' + ('0' + Math.floor(tn % 600 / 10)).slice(-2) + '.' + tn % 10; };
  var parseT = function (s) { s = String(s).trim().replace(',', '.'); var m = /^(\d+):(\d+(?:\.\d+)?)$/.exec(s); var v = m ? +m[1] * 60 + +m[2] : parseFloat(s); return isNaN(v) ? NaN : Math.round(v * 1000); };
  var clone = function (o) { return JSON.parse(JSON.stringify(o)); };

  // ── toast, busy ──
  var toastEl = $('.mx-toast'), toastT = 0;
  MX.toast = function (t, kind) { toastEl.className = 'mx-toast on ' + (kind === 'err' ? 'err' : kind === 'warn' ? '' : 'plain'); toastEl.querySelector('.mi').textContent = kind === 'err' ? 'error' : 'warning'; toastEl.querySelector('span').textContent = t; clearTimeout(toastT); toastT = setTimeout(function () { toastEl.classList.remove('on'); }, 2400); MX.lastToast = t; };
  MX.busy = function (t) {
    var b = $('.mx-busy'), ring = t && dl.querySelector('.ring');
    if (ring) { var hh = dl.querySelector('.mx-dlg h3'); if (hh) hh.textContent = t; b.classList.remove('on'); return; }   // while exporting, the message goes into the export dialog: its Cancel stays reachable
    b.classList.toggle('on', !!t); if (t) b.querySelector('span').textContent = t;
  };

  // ── dialogs ──
  var dl = $('.mx-dlgs'), dlAct = null;
  function dialog(html, acts) { inView(); dl.innerHTML = '<div class="mx-dlg">' + html + '</div>'; dl.classList.add('on'); dlAct = acts || {}; var i = dl.querySelector('input'); if (i) { i.focus(); i.select(); } }
  function closeDlg() { dl.classList.remove('on'); dl.innerHTML = ''; dlAct = null; }
  dl.addEventListener('click', function (e) { var b = e.target.closest('[data-d]'); if (e.target === dl && dlAct && dlAct.shade) return dlAct.shade(); if (!b || !dlAct) return; var k = b.getAttribute('data-d'), f = dlAct[k]; if (k === 'x') closeDlg(); else if (f) f(b); });
  dl.addEventListener('keydown', function (e) { if (e.key === 'Enter' && dlAct && dlAct.ok) dlAct.ok(); if (e.key === 'Escape') closeDlg(); e.stopPropagation(); });
  // the app's premium dialog. Pro is bought on the website when the server's catalog says buying is open
  // (pay.js): Get Pro keeps the project first, then opens the account page's shop. Otherwise it sends people to the app.
  function payOn() {
    if (!window.vbPay) return Promise.resolve(false);
    return Promise.race([window.vbPay.catalog().then(function (c) { return !!(c && c.enabled); }, function () { return false; }), new Promise(function (ok) { setTimeout(function () { ok(false); }, 3000); })]);
  }
  payOn();   // asked once, early: the answer is ready when a Pro feature is used
  function keepThenGo(url) {
    var go = function () { location.href = url; }, p = null;
    try { p = MX.store && MX.store.flush ? MX.store.flush() : null; } catch (e) {}
    Promise.race([Promise.resolve(p), new Promise(function (ok) { setTimeout(ok, 4000); })]).then(go, go);
  }
  function premium(feats, hard) {
    payOn().then(function (on) {
      var what = hard ? esc(feats[0][0]) + ' is a Pro feature. ' + (on ? 'Get Pro for your VoxBox account to use it.' : 'Get the VoxBox app to use it.') : 'Your project uses ' + (feats.length === 1 ? '1 premium feature' : feats.length + ' premium features') + '. Subscribe to export with all effects.';
      dialog('<div class="mi star">star</div><h3>Premium Features Used</h3><p>' + what + (on ? ' Your project is kept in this browser.' : '') + '</p>' +
        '<div class="feats">' + feats.map(function (f) { return '<span>' + mi(f[1]) + esc(f[0]) + '</span>'; }).join('') + '</div><div class="col">' +
        (on ? '<button class="mx-prim" data-d="pro">Get Pro</button><a class="mx-quiet" data-get href="/#download">Get the app</a>' : '<a class="mx-prim" data-get href="/#download">Get the app</a>') +
        '<button class="mx-quiet" data-d="x">Back to editor</button></div>', { pro: function () { closeDlg(); keepThenGo('/account/#buy'); } });
    });
  }
  MX.gate = function (name, icon) { if (pro()) return true; premium([[name, icon || 'star']], true); return false; };

  // ── tools ──
  var TOOLS = [['split', 'Split', 'ic_split'], ['cut', 'Cut', 'ic_tool_cut'], ['effects', 'Effects', 'ic_tool_effects', 1], ['volume', 'Volume', 'ic_tool_volume'], ['gain', 'Gain', '@tune', 1, 1], ['beats', 'Beats', '@flag', 1, 1],
    ['speed', 'Speed', 'ic_tool_speed'], ['equalizer', 'Equalizer', 'ic_tool_equalizer', 1], ['loop', 'Loop', 'ic_repeat'], ['pan', 'Pan', 'ic_pan', 1], ['duplicate', 'Duplicate', 'ic_duplicate'], ['delete', 'Delete', 'ic_delete'],
    ['denoise', 'Denoise', 'ic_denoise', 1], ['reverse', 'Reverse', 'ic_reverse', 1], ['voice', 'VoiceFX', 'ic_voice_changer', 1], ['merge', 'Merge', 'ic_merge', 1]];
  var TI = {}; TOOLS.forEach(function (t) { TI[t[0]] = t; });
  var tic = function (t) { return t[2][0] === '@' ? mi(t[2].slice(1)) : sv(t[2]); };
  var ACTIVE = { cut: function (c) { return c.so > 0 || c.eo > 0; }, effects: MX.hasEffects, volume: function (c) { return c.volume !== 100 || c.fadeIn > 0 || c.fadeOut > 0; }, gain: H.gain, beats: function (c) { return !!(c.beats && c.beats.length); }, speed: H.speed, equalizer: H.equalizer,
    loop: function (c) { return c.rep > 0; }, pan: function (c) { return H.pan(c) || H.autoPan(c); }, denoise: H.denoise, reverse: H.reverse, voice: H.voice };
  var rowEl = $('.mx-tools .row');
  function paintTools() {
    var c = MX.first(), n = S.sel.length;
    rowEl.innerHTML = order().map(function (id) {
      var t = TI[id], act = c && ACTIVE[t[0]] && ACTIVE[t[0]](c), dis = !reo && (t[0] === 'merge' ? n < 2 : n < 1);
      return '<button class="mx-tool' + (act ? ' act' : '') + (dis ? ' dis' : '') + '" data-tool="' + t[0] + '"' + (TOOL_KEYS[t[0]] ? ' title="' + t[1] + ' (' + TOOL_KEYS[t[0]] + ')"' : '') + '><span class="ic">' + tic(t) + '</span>' + (t[0] === 'reverse' && act ? 'Reversed' : t[1]) + (t[3] ? '<i class="mi st">star</i>' : '') + (t[4] ? '<i class="nw"></i>' : '') + '</button>';
    }).join('') + '<button class="mx-tool cz" data-a="reorder"><span class="ic">' + mi(reo ? 'check' : 'swap_horiz') + '</span>' + (reo ? 'Done' : 'Customize') + '</button>';
    $('.mx-tools').classList.toggle('off', !reo && (S.playing || !!S.recording)); $('.mx-tools').classList.toggle('reo', reo);
  }
  // Customize / Done: the tools wiggle and a 200 ms long-press drags one to a new place; the order is kept in localStorage
  var reo = false, rd = null;
  function order() { var o = (S.order || []).filter(function (id) { return TI[id]; }); TOOLS.forEach(function (t) { if (o.indexOf(t[0]) < 0) o.push(t[0]); }); return o; }
  rowEl.addEventListener('pointerdown', function (e) {
    if (!reo) return; var b = e.target.closest('.mx-tool[data-tool]'); if (!b) return; var land = root.classList.contains('land');
    rd = { b: b, id: e.pointerId, x: e.clientX, y: e.clientY, on: false, land: land, sc: land ? rowEl.scrollTop : rowEl.scrollLeft };
    rd.t = setTimeout(function () { if (rd && !rd.moved) { rd.on = true; b.classList.add('dragging'); try { rowEl.setPointerCapture(e.pointerId); } catch (x) {} } }, 200);
  });
  rowEl.addEventListener('pointermove', function (e) {
    if (!rd || e.pointerId !== rd.id) return; var d = rd.land ? e.clientY - rd.y : e.clientX - rd.x, pos = rd.land ? e.clientY : e.clientX;
    if (!rd.on) { if (Math.abs(d) > 8) { rd.moved = true; clearTimeout(rd.t); if (rd.land) rowEl.scrollTop = rd.sc - d; else rowEl.scrollLeft = rd.sc - d; } return; }
    e.preventDefault(); var sibs = rowEl.querySelectorAll('.mx-tool[data-tool]');
    for (var i = 0; i < sibs.length; i++) { var k = sibs[i]; if (k === rd.b) continue; var r = k.getBoundingClientRect(), a = rd.land ? r.top : r.left, z = rd.land ? r.bottom : r.right; if (pos > a && pos < z) { rowEl.insertBefore(rd.b, pos < (a + z) / 2 ? k : k.nextSibling); break; } }
    var rr = rowEl.getBoundingClientRect(); if (rd.land) { if (pos > rr.bottom - 30) rowEl.scrollTop += 8; else if (pos < rr.top + 30) rowEl.scrollTop -= 8; } else { if (pos > rr.right - 30) rowEl.scrollLeft += 8; else if (pos < rr.left + 30) rowEl.scrollLeft -= 8; }
  });
  function reoEnd(e) {
    if (!rd || e.pointerId !== rd.id) return; clearTimeout(rd.t); if (rd.on) { rd.b.classList.remove('dragging'); S.order = [].map.call(rowEl.querySelectorAll('.mx-tool[data-tool]'), function (b) { return b.getAttribute('data-tool'); }); MX.savePrefs(); } rd = null;
  }
  rowEl.addEventListener('pointerup', reoEnd); rowEl.addEventListener('pointercancel', reoEnd);
  function runTool(id) {
    if (S.recording) return MX.toast('Stop recording first', 'warn'); if (S.playing) MX.stop();
    if (S.floating || S.busy) return; var n = S.sel.length;
    if (id === 'merge') { if (n < 2) return MX.toast('Select two or more clips first', 'warn'); if (!MX.gate('Merge Samples', 'merge')) return; closeSheet(); return MX.merge(); }
    if (n < 1) return MX.toast('Tap a clip on the timeline first', 'warn');
    if (id !== 'delete' && MX.selClips().some(function (c) { return c.failed; })) return MX.toast('Could not load. Tap to fix', 'warn');
    if (id === 'split') return MX.split(); if (id === 'duplicate') { closeSheet(); return MX.duplicate(); }
    if (id === 'delete') { if (n < 2) return MX.del(); return dialog('<h3>Delete ' + n + ' clips?</h3><p>You can bring them back with Undo.</p><div class="btns"><button class="mx-quiet" data-d="x">Cancel</button><button class="mx-prim sm" data-d="ok">Delete</button></div>', { ok: function () { closeDlg(); MX.del(); } }); }
    if (id === 'reverse') { closeSheet(); return MX.reverse(); }
    openSheet(SHEETS[id]());
  }
  MX.runTool = runTool;

  // ── quick actions under the selected clip ──
  var quick = $('.mx-quick');
  function paintQuick() { quick.innerHTML = S.quick.map(function (id) { return '<button data-tool="' + id + '" title="' + TI[id][1] + (TOOL_KEYS[id] ? ' (' + TOOL_KEYS[id] + ')' : '') + '" aria-label="' + TI[id][1] + '"' + (id === 'split' && !MX.canSplit() ? ' class="off"' : '') + '>' + tic(TI[id]) + '</button>'; }).join('') + '<s></s><button data-q="customize" title="Customize" aria-label="Customize">' + mi('tune') + '</button>'; }
  quick.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; if (b.hasAttribute('data-q')) return openSheet(customizeSheet()); var id = b.getAttribute('data-tool'); if (id === 'split' && !MX.canSplit()) return; runTool(id); });
  function customizeSheet() {
    var order = ['split', 'duplicate', 'delete', 'cut', 'volume', 'speed', 'reverse', 'loop', 'effects', 'equalizer', 'voice', 'gain', 'pan', 'denoise', 'merge', 'beats'];
    return { title: 'Customize Quick Actions', keep: true, extra: function () { return '<b style="color:#ABABB3;font-size:16px">' + S.quick.length + '/5</b>'; }, body: function () { return '<p class="intro">Select up to 5 tools</p><div class="mx-grid c4">' + order.map(function (id) { return '<button class="mx-tile' + (S.quick.indexOf(id) >= 0 ? ' on' : '') + '" data-act="pick" data-v="' + id + '">' + tic(TI[id]) + TI[id][1] + (S.quick.indexOf(id) >= 0 ? '<i class="mi ck">check_circle</i>' : '') + '</button>'; }).join('') + '</div>'; },
      foot: function () { return '<button class="mx-prim" data-k="close">Done</button>'; }, act: { pick: function (v) { var i = S.quick.indexOf(v); if (i >= 0) S.quick.splice(i, 1); else if (S.quick.length < 5) S.quick.push(v); MX.savePrefs(); paintQuick(); } } };
  }

  // ── the shared sheet ──
  var sheetEl = $('.mx-sheet'), sheet = null;
  function clipsOf(d) { return d.ids.map(function (id) { var x = MX.find(id); return x && x.c; }).filter(Boolean); }
  function openSheet(d) {
    if (sheet) closeSheet(); sheet = d; d.ids = d.multi ? S.sel.slice() : S.sel.slice(0, 1); d.sig = S.sel.join(','); d.before = JSON.stringify(clipsOf(d)); d.p = d.p || {}; d.act = d.act || {};
    sheetEl.classList.toggle('fix', !!d.fix); renderSheet(); sheetEl.classList.add('on'); inView();
  }
  function closeSheet() {
    if (!sheet) return; var d = sheet; sheet = null; MX.preview = null; sheetEl.classList.remove('on');
    if (d.label && (d.dirty || (d.live && JSON.stringify(clipsOf(d)) !== d.before))) MX.hist.push(d.label); renderIdle(); MX.changed();
  }
  // the sheet sits at the bottom of the mixer: bring the whole mixer on screen when part of it is scrolled away
  function inView() { if (root.classList.contains('desk')) return; var r = root.getBoundingClientRect(); if (r.bottom > innerHeight + 4 || r.top < 0) root.scrollIntoView({ block: 'start', behavior: MX.motion() }); }
  // desktop: the sheet is a docked inspector. With no tool open it shows a hint, or the selected clip and its quick actions
  var KEYHINT = '<button class="mx-keyhint" data-a="keys">Keyboard shortcuts <kbd>?</kbd></button>';
  var TYPE_NAME = { file: 'Audio file', record: 'Recording', merge: 'Merged', videoExtract: 'Sound of a video', beat: 'Beat', audioSeparator: 'Separated part', aiGen: 'AI sound', soundsLibrary: 'Sound' };
  function renderIdle() {
    if (sheet || !root.classList.contains('desk')) return; var cs = MX.selClips(), c = cs[0];
    if (!c) {
      var any = S.tracks.some(function (t) { return (t.samples || t.clips || []).length; });
      sheetEl.innerHTML = any
        ? '<div class="mx-idle">' + mi('tune') + '<b>Select a clip, then pick a tool</b><span>Click a clip on the timeline. Its tools open here.</span>' + KEYHINT + '</div>'
        : '<div class="mx-idle">' + mi('library_music') + '<b>Start your mix</b><span>Click + Audio to add a song or a sound, or the microphone to record your voice.</span>' + KEYHINT + '</div>';
      return;
    }
    var col = (MX.TYPE[c.type] || MX.TYPE.file)[2];
    sheetEl.innerHTML = '<div class="sh"><h3>' + (cs.length > 1 ? cs.length + ' clips selected' : 'Clip') + '</h3></div><div class="sb">' + (cs.length > 1 ? '' : '<div class="mx-card"><div class="mx-row"><i class="mx-dot" style="background:' + col + '"></i><div class="t"><b>' + esc(c.name) + '</b><span>' + (c.failed ? 'Could not load' : MX.fmtDur(MX.dur(c)) + ' · ' + (TYPE_NAME[c.type] || 'Audio')) + '</span></div></div></div>') +
      '<div class="mx-sub">Quick actions</div><div class="mx-qlist">' + S.quick.map(function (id) { return '<button data-qt="' + id + '"' + (id === 'split' && !MX.canSplit() ? ' class="off"' : '') + '><span class="ic">' + tic(TI[id]) + '</span>' + (id === 'reverse' && c.isReverse ? 'Reversed' : TI[id][1]) + '</button>'; }).join('') + '<button data-qt="customize"><span class="ic">' + mi('tune') + '</span>Customize</button></div></div>';
  }
  MX.layout = function (desk) {   // desktop: Record, Play and the time readout get their own transport row over the timeline; the workspace fills the window under the page header
    var fabs = $('.mx-fabs'), stage = $('.mx-stage'); if (desk && fabs.parentNode !== root) root.insertBefore(fabs, stage); else if (!desk && fabs.parentNode !== stage) stage.appendChild(fabs);
    if (desk) { var y = root.getBoundingClientRect().top + window.scrollY, h = Math.max(520, Math.round(innerHeight - y - 10)); if (root.style.height !== h + 'px') root.style.height = h + 'px'; renderIdle(); } else if (root.style.height) { root.style.height = ''; if (!sheet) sheetEl.innerHTML = ''; }
  };
  MX.setTimeEl($('.mx-time'));
  MX.closeSheet = closeSheet; MX.sheet = function () { return sheet; };
  function renderSheet() {
    var d = sheet; if (!d) return; var sb = sheetEl.querySelector('.sb'), st = sb ? sb.scrollTop : 0, n = d.ids.length, sw = d.sw && d.sw.show();
    sheetEl.innerHTML = '<div class="hd"></div><div class="sh">' + (d.back ? '<button class="mx-back" data-k="back" aria-label="Back" title="Back">' + mi('arrow_back') + '</button>' : '') + '<h3>' + d.title + '</h3>' + (d.extra ? d.extra() : '') +
      (sw ? '<button class="mx-sw' + (d.sw.on() ? ' on' : '') + '" data-k="sw" aria-label="On" title="On / off"></button>' : '') + (d.back ? '' : '<button class="mx-x" data-k="close" aria-label="Close" title="Close (Esc)">' + mi('close') + '</button>') + '</div>' +
      '<div class="sb">' + (n > 1 ? '<div class="multi">Applies to ' + n + ' clips</div>' : '') + (d.intro ? '<p class="intro">' + d.intro + '</p>' : '') + d.body() + '</div>' +
      '<div class="sf">' + (d.foot ? d.foot() : (d.reset ? '<button class="mx-quiet" data-k="reset">Reset</button>' : '') + '<button class="mx-sf-play" data-k="play" aria-label="' + (S.playing ? 'Stop' : 'Play') + '" title="' + (S.playing ? 'Stop' : 'Play') + ' (Space)">' + mi(S.playing ? 'stop' : 'play_arrow') + '</button><button class="mx-prim' + (d.apply && !d.canApply() ? ' dim' : '') + '" data-k="' + (d.apply ? 'apply' : 'close') + '">' + (d.apply ? 'Apply' : 'Done') + '</button>') + '</div>';
    sheetEl.querySelector('.sb').scrollTop = st;
  }
  var num = function (x) { return typeof x === 'function' ? x() : x; };
  function frac(p, v) { var a = num(p.min), z = num(p.max); if (z <= a) return 0; if (p.middle != null) return v <= p.middle ? 0.5 * (v - a) / (p.middle - a) : 0.5 + 0.5 * (v - p.middle) / (z - p.middle); return Math.max(0, Math.min(1, (v - a) / (z - a))); }
  function unfrac(p, f) { var a = num(p.min), z = num(p.max); f = Math.max(0, Math.min(1, f)); if (p.middle != null) return f <= 0.5 ? a + (p.middle - a) * f * 2 : p.middle + (z - p.middle) * (f - 0.5) * 2; return a + (z - a) * f; }
  function setP(id, v, free) {
    var d = sheet, p = d && d.p[id]; if (!p || isNaN(v)) return; if (!free) v = +(Math.round(v / p.step) * p.step).toFixed(4); v = Math.max(num(p.min), Math.min(num(p.max), v));
    if (v === p.get()) return; p.set(v); if (d.live) { MX.changed('clip'); replay(); } if (d.onChange) d.onChange(); renderSheet();
  }
  var replayT = 0; function replay() { if (!S.playing) return; clearTimeout(replayT); replayT = setTimeout(function () { if (S.playing) MX.play(); }, 180); }
  // a slider card: label, typed value, − slider +
  function P(id, label) {
    var p = sheet.p[id], v = p.get(), f = frac(p, v) * 100;
    return '<div class="mx-card"><div class="ch"><b>' + label + '</b>' + (p.plain ? '<b>' + p.fmt(v) + '</b>' : '<button class="mx-val" data-type="' + id + '" data-label="' + label + '">' + p.fmt(v) + mi('edit') + '</button>') + '</div><div class="cr">' +
      (p.plain ? '' : '<button class="mx-pm' + (v <= num(p.min) ? ' dim' : '') + '" data-step="' + id + '" data-dir="-1" aria-label="Less" title="Less">' + mi('remove') + '</button>') + '<div class="mx-sl" data-sl="' + id + '"><i style="width:' + f + '%"></i><u style="left:' + f + '%"></u></div>' +
      (p.plain ? '' : '<button class="mx-pm' + (v >= num(p.max) ? ' dim' : '') + '" data-step="' + id + '" data-dir="1" aria-label="More" title="More">' + mi('add') + '</button>') + '</div>' + (p.caps ? '<div class="mx-cap"><span>' + p.caps[0] + '</span><span>' + p.caps[1] + '</span></div>' : '') + (p.under ? p.under() : '') + '</div>';
  }
  function ST(id, label, typed) {   // a stepper card
    var p = sheet.p[id], v = p.get();
    return '<div class="mx-card"><div class="mx-row"><div class="t"><b style="font-weight:600">' + label + '</b>' + (p.sub ? '<span>' + p.sub + '</span>' : '') + '</div><div class="mx-step"><button class="mx-pm' + (v <= num(p.min) ? ' dim' : '') + '" data-step="' + id + '" data-dir="-1" aria-label="Less" title="Less">' + mi('remove') + '</button>' +
      (typed ? '<button class="mx-val" data-type="' + id + '" data-label="' + label + '">' + p.fmt(v) + mi('edit') + '</button>' : '<b>' + p.fmt(v) + '</b>') + '<button class="mx-pm' + (v >= num(p.max) ? ' dim' : '') + '" data-step="' + id + '" data-dir="1" aria-label="More" title="More">' + mi('add') + '</button></div></div></div>';
  }
  function chips(act, items, cur, cls) { return '<div class="mx-chips ' + (cls || '') + '">' + items.map(function (it) { return '<button class="mx-chip' + (it[0] === cur ? ' on' : '') + '" data-act="' + act + '" data-v="' + it[0] + '">' + (it[2] || '') + it[1] + '</button>'; }).join('') + '</div>'; }
  function info(label, val, small) { return '<div class="mx-card"><div class="ch"><span class="lb">' + label + '</span>' + (small ? '<small>' + small + '</small>' : '') + val + '</div></div>'; }
  function typeDialog(id, label) {
    var p = sheet.p[id], sc = p.scale || 1, raw = p.raw ? p.raw(p.get()) : +(p.get() / sc).toFixed(3), a = num(p.min), z = num(p.max);
    dialog('<h3>' + label + '</h3><div class="inp"><input inputmode="decimal" value="' + raw + '"><span>' + (p.unit || '') + '</span></div><div class="hint"><b>' + p.fmt(p.get()) + '</b><span>' + p.fmt(a) + ' – ' + p.fmt(z) + '</span></div><div class="btns"><button class="mx-quiet" data-d="x">Cancel</button><button class="mx-prim sm" data-d="ok">Done</button></div>',
      { ok: function () { var s = dl.querySelector('input').value, v = p.parse ? p.parse(s) : parseFloat(String(s).replace(',', '.')) * sc; closeDlg(); if (!isNaN(v)) setP(id, v, true); } });
  }
  function applyNow(d, mutate) {   // change the clips, render them again, keep the sheet
    var cs = clipsOf(d); if (mutate) cs.forEach(mutate);
    return MX.applyFx(cs).then(function (ok) { d.dirty = true; if (sheet === d) { if (d.sync) d.sync(); renderSheet(); } return ok; });
  }
  // sheet events
  sheetEl.addEventListener('click', function (e) {
    var d = sheet; if (!d) { var qb = e.target.closest('[data-qt]'); if (qb) { var qt = qb.getAttribute('data-qt'); if (qt === 'customize') openSheet(customizeSheet()); else if (!(qt === 'split' && !MX.canSplit())) runTool(qt); } return; }
    var b = e.target.closest('[data-k],[data-act],[data-type]'); if (!b) return;
    if (b.hasAttribute('data-type')) return typeDialog(b.getAttribute('data-type'), b.getAttribute('data-label'));
    if (b.hasAttribute('data-act')) { var f = d.act[b.getAttribute('data-act')]; if (f) { f(b.getAttribute('data-v'), b); if (d.live) { MX.changed('clip'); replay(); } if (d.onChange) d.onChange(); if (sheet === d) renderSheet(); } return; }
    var k = b.getAttribute('data-k');
    if (k === 'close') closeSheet(); else if (k === 'back') d.back(); else if (k === 'sw') d.sw.set(!d.sw.on()); else if (k === 'reset') d.reset(); else if (k === 'apply') { if (d.canApply()) d.apply(); }
    else if (k === 'play') { if (S.playing) MX.stop(); else if (d.apply && d.canApply()) d.apply().then(function (ok) { if (ok) MX.play(); }); else MX.play(); }
  });
  var hold = null;
  function holdStop() { if (hold) { clearTimeout(hold.t); clearInterval(hold.i); hold = null; } }
  root.addEventListener('pointerdown', function (e) {
    var b = e.target.closest('[data-step]'), d = mdlg || sheet; if (b && d) {   // hold-to-repeat: at once, then after 400 ms every 50 ms
      var id = b.getAttribute('data-step'), dir = +b.getAttribute('data-dir'), step = function () { var p = d.p[id]; if (!p) return holdStop(); if (d === mdlg) mdlg.step(id, dir); else setP(id, p.get() + dir * p.step); };
      holdStop(); step(); hold = { t: setTimeout(function () { hold.i = setInterval(step, 50); }, 400) }; e.preventDefault(); return;
    }
    var s = e.target.closest('[data-sl],[data-vs]'); if (!s || !d) return; e.preventDefault();
    var r = s.getBoundingClientRect(), vert = s.hasAttribute('data-vs'), id2 = s.getAttribute(vert ? 'data-vs' : 'data-sl');
    var mv = function (ev) { var f = vert ? 1 - (ev.clientY - r.top) / r.height : (ev.clientX - r.left - 11) / (r.width - 22); if (d === mdlg) mdlg.slide(id2, f); else if (vert) d.vset(+id2, f); else setP(id2, unfrac(d.p[id2], f)); };
    var end = function () { document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', end); document.removeEventListener('pointercancel', end); };
    document.addEventListener('pointermove', mv); document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end); mv(e);
  });
  document.addEventListener('pointerup', holdStop); document.addEventListener('pointercancel', holdStop);

  // ── tool sheets ──
  var CURVE_SVG = ['M1 11L19 1', 'M1 11Q14 11 19 1', 'M1 11Q6 1 19 1', 'M1 11C8 11 12 1 19 1', 'M1 11Q2 3 19 1'].map(function (p) { return '<svg viewBox="0 0 20 12"><path d="' + p + '" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>'; });
  var CURVES = ['Linear', 'Ease In', 'Ease Out', 'Smooth', 'Equal Power'];
  var pct = function (v) { return Math.round(v) + '%'; }, msf = function (v) { return v + ' ms'; }, secf = function (v) { return (v / 1000).toFixed(1) + ' s'; };
  var dbf = function (v) { return v === 0 ? '0 dB' : (v > 0 ? '+' : '−') + Math.abs(v) + ' dB'; };
  var SHEETS = {};
  SHEETS.cut = function () {
    var c = MX.first(), full = c.real;
    return { title: 'Cut / Trim', live: true, label: 'Cut Sample',
      p: { start: { min: 0, max: function () { return c.real - c.eo - 50; }, step: 100, get: function () { return c.so; }, set: function (v) { MX.trimStart(c, v, true); }, fmt: fmtT, parse: parseT, raw: function (v) { return +(v / 1000).toFixed(2); }, unit: 's' },
        end: { min: function () { return c.so + 50; }, max: full, step: 100, get: function () { return c.real - c.eo; }, set: function (v) { MX.trimEnd(c, c.real - v, true); }, fmt: fmtT, parse: parseT, raw: function (v) { return +(v / 1000).toFixed(2); }, unit: 's' } },
      body: function () { return P('start', 'Start') + P('end', 'End') + info('New length', '<span><b>' + fmtT(MX.dur(c)) + '</b>' + (full - MX.dur(c) > 0 ? ' &nbsp;<span class="lb">' + fmtT(full - MX.dur(c)) + ' shorter</span>' : '') + '</span>'); } };
  };
  SHEETS.volume = function () {
    var cs = MX.selClips(), c = cs[0], each = function (f) { cs.forEach(f); }, lim = function (k) { return Math.floor(MX.dur(k) / 200) * 100; };
    var fade = function (key) { return { min: 0, max: function () { return lim(c); }, step: 100, scale: 1000, unit: 's', get: function () { return c[key]; }, set: function (v) { each(function (k) { k[key] = Math.min(v, lim(k)); }); }, fmt: secf,
      under: function () { return c[key] > 0 ? '<div class="mx-chips">' + CURVES.map(function (n, i) { return '<button class="mx-chip' + (c[key + 'Curve'] === i ? ' on' : '') + '" data-act="curve" data-v="' + i + '" data-f="' + key + 'Curve">' + CURVE_SVG[i] + n + '</button>'; }).join('') + '</div>' : ''; } }; };
    return { title: 'Volume', intro: 'Makes the sound louder or quieter. A fade lets it start or end softly.', live: true, multi: true, label: 'Change Volume',
      p: { volume: { min: 0, max: 500, middle: 100, step: 1, unit: '%', get: function () { return c.volume; }, set: function (v) { each(function (k) { k.volume = Math.round(v); }); }, fmt: pct }, fadeIn: fade('fadeIn'), fadeOut: fade('fadeOut') },
      act: { curve: function (v, b) { each(function (k) { k[b.getAttribute('data-f')] = +v; }); } },
      body: function () { var v = c.volume; return P('volume', 'Volume') + info('Level', '<b>' + (v === 0 ? 'Silent' : v < 100 ? 'Quieter than the original' : v === 100 ? 'Same as the original' : v <= 200 ? 'Louder than the original' : 'Very loud, it may distort') + '</b>') + P('fadeIn', 'Fade In') + P('fadeOut', 'Fade Out'); } };
  };
  SHEETS.speed = function () {
    var cs = MX.selClips(), c = cs[0], d = { tempo: c.tempo, pitch: c.pitch }, base = function () { return MX.dur(c) * (H.speed(c) ? c.tempo : 1); }, len = function () { return Math.round(base() / d.tempo); };
    var self = { title: 'Change speed', intro: 'Makes the sound faster or slower without changing how high it sounds. Pitch makes it higher or lower.', multi: true, label: 'Change Speed', reset: function () { d.tempo = 1; d.pitch = 0; self.apply(); },
      p: { speed: { min: 0.25, max: 3, step: 0.05, unit: '×', get: function () { return d.tempo; }, set: function (v) { d.tempo = v; }, fmt: function (v) { return +v.toFixed(2) + '×'; } },
        pitch: { min: -12, max: 12, step: 1, get: function () { return d.pitch; }, set: function (v) { d.pitch = v; }, fmt: function (v) { return String(v).replace('-', '−'); } },
        target: { min: function () { return Math.ceil(base() / 3); }, max: function () { return Math.floor(base() / 0.25); }, step: 100, get: len, set: function (v) { d.tempo = Math.max(0.25, Math.min(3, base() / v)); }, fmt: fmtT, parse: parseT, raw: function (v) { return +(v / 1000).toFixed(2); }, unit: 's' } },
      act: { preset: function (v) { d.tempo = +v; } }, onChange: function () { MX.preview = d.tempo !== (H.speed(c) ? c.tempo : 1) ? { id: c.id, ms: len() } : null; MX.changed('clip'); },
      sw: { show: function () { return c.tempo !== 1 || c.pitch !== 0; }, on: function () { return c.speedEnabled; }, set: function (v) { applyNow(self, function (k) { k.speedEnabled = v; }); } },
      canApply: function () { return d.tempo !== c.tempo || d.pitch !== c.pitch || ((c.tempo !== 1 || c.pitch !== 0) && !c.speedEnabled); }, apply: function () { MX.preview = null; return applyNow(self, function (k) { k.tempo = d.tempo; k.pitch = d.pitch; k.speedEnabled = true; }); },
      body: function () { var diff = len() - Math.round(base()), dt = diff ? fmtT(Math.abs(diff)) + (diff < 0 ? ' shorter' : ' longer') : '';
        return P('speed', 'Speed') + chips('preset', [0.5, 0.75, 1, 1.25, 1.5, 2].map(function (v) { return [v, v + '×']; }), d.tempo) +
          (cs.length > 1 ? info('New length', '<span class="lb">Target length works on one clip at a time</span>') : info('New length', '<button class="mx-val" data-type="target" data-label="Target length">' + fmtT(len()) + mi('edit') + '</button>', dt)) + P('pitch', 'Pitch (semitones)'); } };
    return self;
  };
  SHEETS.loop = function () {
    var c = MX.first();
    return { title: 'Loop / Repeat', intro: 'Plays the clip again right after it ends, as many times as you set.', live: true, label: 'Repeat Sample',
      p: { count: { min: 0, max: 100, step: 1, get: function () { return c.rep; }, set: function (v) { c.rep = v; }, fmt: String }, delay: { min: 0, max: 60000, step: 100, scale: 1000, unit: 's', get: function () { return c.repInt; }, set: function (v) { c.repInt = Math.round(v); }, fmt: secf } },
      body: function () { var tot = MX.endOf(c) - MX.vs(c); return ST('count', 'Repeat Count') + (c.rep > 0 ? ST('delay', 'Loop Delay', true) : '') + info('New length', '<span><b>' + fmtT(tot) + '</b>' + (c.rep > 0 ? ' &nbsp;<span class="lb">' + fmtT(tot - MX.dur(c)) + ' longer</span>' : '') + '</span>'); } };
  };
  SHEETS.gain = function () {
    var c = MX.first(), d = { g: c.gainDb };
    var self = { title: 'Gain', intro: 'Boosts or cuts the recording itself, before the effects. Use Volume for how loud it plays in the mix.', multi: true, label: 'Gain', reset: function () { d.g = 0; renderSheet(); },
      p: { gain: { min: -24, max: 24, step: 0.5, unit: 'dB', get: function () { return d.g; }, set: function (v) { d.g = v; }, fmt: dbf } },
      sw: { show: function () { return c.gainDb !== 0; }, on: function () { return c.gainEnabled; }, set: function (v) { applyNow(self, function (k) { k.gainEnabled = v; }); } },
      canApply: function () { return d.g !== c.gainDb || (c.gainDb !== 0 && !c.gainEnabled); }, apply: function () { return applyNow(self, function (k) { k.gainDb = d.g; k.gainEnabled = true; }); },
      body: function () { return P('gain', 'Gain') + info('Level', '<b>' + (d.g > 0 ? 'Louder than the original' : d.g < 0 ? 'Quieter than the original' : 'Same as the original') + '</b>'); } };
    return self;
  };
  SHEETS.pan = function () {
    var c = MX.first(), d = { pan: c.pan, auto: c.autoPanEnabled, mode: c.autoPanMode, speed: c.autoPanSpeed }, cur = function () { return JSON.stringify({ pan: c.pan, auto: c.autoPanEnabled, mode: c.autoPanMode, speed: c.autoPanSpeed }); };
    var self = { title: 'Pan', intro: 'Moves the sound to the left or the right ear.', multi: true, label: 'Change Pan', reset: function () { d = { pan: 0, auto: false, mode: 'sine', speed: 1 }; self.apply(); },
      p: { pan: { min: -100, max: 100, step: 1, caps: ['L', 'R'], get: function () { return d.pan; }, set: function (v) { d.pan = v; }, fmt: function (v) { v = Math.round(v); return v === 0 ? 'Center' : v < 0 ? -v + '% L' : v + '% R'; } },
        aspeed: { min: 0.1, max: 4, step: 0.1, unit: 's', get: function () { return d.speed; }, set: function (v) { d.speed = v; }, fmt: function (v) { return v.toFixed(1) + ' s'; } } },
      act: { auto: function () { d.auto = !d.auto; }, mode: function (v) { d.mode = v; } },
      sw: { show: function () { return c.pan !== 0; }, on: function () { return c.panEnabled; }, set: function (v) { applyNow(self, function (k) { k.panEnabled = v; }); } },
      canApply: function () { return JSON.stringify(d) !== cur() || (c.pan !== 0 && !c.panEnabled); }, apply: function () { return applyNow(self, function (k) { k.pan = d.pan; k.panEnabled = true; k.autoPanEnabled = d.auto; k.autoPanMode = d.mode; k.autoPanSpeed = d.speed; }); },
      body: function () { return P('pan', 'Pan') + '<div class="mx-card"><div class="mx-row"><div class="t"><b>Auto Pan</b><span>Automatically moves the sound between left and right channels, creating a dynamic stereo movement effect.</span></div><button class="mx-sw' + (d.auto ? ' on' : '') + '" data-act="auto" aria-label="Auto Pan"></button></div></div>' +
        (d.auto ? chips('mode', [['sine', 'Sine'], ['triangle', 'Triangle'], ['square', 'Square']], d.mode) + P('aspeed', 'Speed') : ''); } };
    return self;
  };
  SHEETS.equalizer = function () {
    var c = MX.first(), F = MX.EQ_FREQS, LB = ['65', '131', '262', '523', '1k', '2.1k', '4.2k', '8.4k', '16.7k'], arr = function (m) { return F.map(function (f) { return m && m[f] != null ? m[f] : 10; }); }, d = arr(c.equalizerBandMap);
    var match = function () { var p = MX.EQ_PRESETS.filter(function (q) { return q[2].join() === d.join(); })[0]; return p ? p[0] : 'custom'; };
    var self = { title: 'Equalizer', intro: 'Makes low, middle and high sounds louder or quieter. Start with a preset, then move any band.', multi: true, label: 'Equalizer',
      reset: function () { d = arr(null); applyNow(self, function (k) { k.equalizerBandMap = null; }); }, vset: function (i, f) { var v = Math.max(0, Math.min(20, Math.round(f * 20))); if (d[i] !== v) { d[i] = v; renderSheet(); } },
      act: { preset: function (v) { var p = MX.EQ_PRESETS.filter(function (q) { return q[0] === v; })[0]; if (p) d = p[2].slice(); } },
      sw: { show: function () { return !!c.equalizerBandMap; }, on: function () { return c.equalizerEnabled; }, set: function (v) { applyNow(self, function (k) { k.equalizerEnabled = v; }); } },
      canApply: function () { return d.join() !== arr(c.equalizerBandMap).join() || (!!c.equalizerBandMap && !c.equalizerEnabled); }, apply: function () { return applyNow(self, function (k) { var m = {}; F.forEach(function (f, i) { m[f] = d[i]; }); k.equalizerBandMap = m; k.equalizerEnabled = true; }); },
      body: function () { var m = match(); return chips('preset', MX.EQ_PRESETS.map(function (p) { return [p[0], p[1]]; }).concat(m === 'custom' ? [['custom', 'Custom']] : []), m) + '<div class="mx-card"><div class="mx-sub" style="margin:0 0 6px">−10 dB … +10 dB</div><div class="mx-eq">' +
        d.map(function (v, i) { var g = v - 10, top = (1 - v / 20) * 100; return '<div><b' + (g ? '' : ' class="z"') + '>' + (g > 0 ? '+' + g : g < 0 ? '−' + -g : '0') + '</b><div class="mx-vs" data-vs="' + i + '"><i style="top:' + Math.min(top, 50) + '%;height:' + Math.abs(top - 50) + '%"></i><u style="top:' + top + '%"></u></div>' + LB[i] + '</div>'; }).join('') + '</div></div>'; } };
    return self;
  };
  var FXI = { bass: ['Bass', 'speaker'], reverb: ['Reverb', 'waves'], delay: ['Delay', 'timer'], echo: ['Echo', 'graphic_eq'], chorus: ['Chorus', 'blur_on'], tremolo: ['Tremolo', 'vibration'], flanger: ['Flanger', 'track_changes'], vibrato: ['Vibrato', 'equalizer'], phaser: ['Phaser', 'surround_sound'] };
  SHEETS.effects = function () {
    var c = MX.first();
    return { title: 'Effects', intro: 'Adds studio effects like reverb and echo. Tap one to set it. You can use several at once.', fix: true, multi: true,
      act: { open: function (v) { openSheet(effectSheet(v)); } },
      body: function () { return '<div class="mx-grid">' + MX.EFFECTS.map(function (k) { var on = H[k](c); return '<button class="mx-tile' + (on ? ' on' : '') + '" data-act="open" data-v="' + k + '">' + mi(FXI[k][1]) + FXI[k][0] + (on ? '<i class="mi ck">check_circle</i>' : '') + '</button>'; }).join('') + '</div>'; } };
  };
  var FXF = { bass: ['bass', 'bassPreset', 'bassAdvancedMode', 'bassWidth', 'bassFrequency'], reverb: ['reverberance', 'reverbImpulseFile'], delay: ['leftDelay', 'rightDelay'], echo: ['echoPreset', 'echoDelay', 'echoDecay', 'echoAdvancedMode', 'echoDelays', 'echoDecays'],
    chorus: ['chorusPreset', 'chorusIntensity', 'chorusAdvancedMode', 'chorusDelay', 'chorusDecay', 'chorusSpeed', 'chorusDepth'], tremolo: ['tremoloFreq', 'tremoloDepth'], vibrato: ['vibratoFreq', 'vibratoDepth'], flanger: ['flangerPreset', 'flangerIntensity'], phaser: ['phaserPreset', 'phaserIntensity'] };
  function effectSheet(key) {
    var c = MX.first(), en = key + 'Enabled', pick = function (o) { var r = {}; FXF[key].forEach(function (f) { r[f] = clone(o[f]); }); return r; }, d = pick(c), fresh = function () { ['chorusIntensity', 'flangerIntensity', 'phaserIntensity'].forEach(function (f) { if (f in d && !d[f]) d[f] = 50; }); };
    fresh();
    var derive = function (k) {   // the preset × intensity values the filter is built from
      if (key === 'flanger') { var p = MX.FLANGER[k.flangerPreset] || MX.FLANGER.jet, q = k.flangerIntensity / 100; k.flangerDelay = p[0]; k.flangerDepth = Math.max(q > 0 ? 1 : 0, Math.min(p[1], Math.round(p[1] * q))); k.flangerRegen = Math.round(p[2] * q); k.flangerWidth = p[3]; k.flangerSpeed = p[4]; k.flangerPhase = p[5]; k.flangerShape = p[6]; k.flangerInterp = p[7]; }
      if (key === 'phaser') { var h = MX.PHASER[k.phaserPreset] || MX.PHASER.swirl, w = k.phaserIntensity / 100; k.phaserDelay = +(h[0] * w).toFixed(4); k.phaserDecay = +(h[1] * w).toFixed(4); k.phaserSpeed = h[2]; k.phaserType = h[3]; }
    };
    var fld = function (f, min, max, step, fmt, sc, unit) { sc = sc || 1; return { min: min, max: max, step: step, unit: unit, get: function () { return Math.round(d[f] * sc * 1000) / 1000; }, set: function (v) { d[f] = v / sc; }, fmt: fmt }; };
    var hz = function (v) { return v + ' Hz'; }, P_ = {}, body;
    var preset = function (table, f, extra) { var cur = extra && extra() ? 'custom' : d[f]; return chips('preset', Object.keys(table).map(function (k) { return [k, k[0].toUpperCase() + k.slice(1)]; }).concat(cur === 'custom' ? [['custom', 'Custom']] : []), cur); };
    var act = { preset: function (v) { if (v !== 'custom') d[FXF[key][key === 'bass' ? 1 : 0]] = v; } };
    if (key === 'bass') {
      P_ = { boost: fld('bass', -20, 20, 1, dbf, 1, 'dB'), freq: fld('bassFrequency', 20, 1000, 10, hz, 1, 'Hz'), width: fld('bassWidth', 10, 300, 10, hz, 1, 'Hz') };
      var custom = function () { return d.bassAdvancedMode && !Object.keys(MX.BASS).some(function (k) { return MX.BASS[k][0] === d.bassFrequency && MX.BASS[k][1] === d.bassWidth; }); };
      act.preset = function (v) { if (v === 'custom') return; d.bassPreset = v; d.bassFrequency = MX.BASS[v][0]; d.bassWidth = MX.BASS[v][1]; };
      act.adv = function () { d.bassAdvancedMode = !d.bassAdvancedMode; if (d.bassAdvancedMode && !d.bassFrequency) { d.bassFrequency = MX.BASS[d.bassPreset][0]; d.bassWidth = MX.BASS[d.bassPreset][1]; } };
      body = function () { return preset(MX.BASS, 'bassPreset', custom) + P('boost', 'Bass Boost') + '<div class="mx-chips"><button class="mx-chip' + (d.bassAdvancedMode ? ' on' : '') + '" data-act="adv">' + mi('tune') + 'Advanced</button></div>' + (d.bassAdvancedMode ? P('freq', 'Frequency') + P('width', 'Width') : ''); };
    } else if (key === 'reverb') {
      P_ = { rev: fld('reverberance', 0, 100, 1, pct, 100, '%') }; act.room = function (v) { d.reverbImpulseFile = v; };
      body = function () { return '<div class="mx-sub">Room Type</div><div class="mx-rooms">' + MX.ROOMS.map(function (r) { var on = d.reverbImpulseFile === r[0]; return '<button class="mx-tile' + (on ? ' on' : '') + '" data-act="room" data-v="' + r[0] + '">' + mi(r[2]) + r[1] + (on ? '<i class="mi ck">check_circle</i>' : '') + '</button>'; }).join('') + '</div>' + P('rev', 'Reverberance'); };
    } else if (key === 'delay') {
      P_ = { left: fld('leftDelay', 0, 1000, 10, msf, 1, 'ms'), right: fld('rightDelay', 0, 1000, 10, msf, 1, 'ms') };
      body = function () { return '<p class="mx-note">Stereo delay shifts audio between left and right channels</p>' + P('left', 'Left Channel') + P('right', 'Right Channel'); };
    } else if (key === 'echo') {
      P_ = { delay: fld('echoDelay', 0, 1000, 10, msf, 1, 'ms'), decay: fld('echoDecay', 0, 100, 1, pct, 100, '%') };
      for (var i = 0; i < 5; i++) (function (i) { P_['d' + i] = { min: 0, max: 1000, step: 10, unit: 'ms', get: function () { return d.echoDelays[i] || 0; }, set: function (v) { d.echoDelays[i] = v; }, fmt: msf }; P_['c' + i] = { min: 0, max: 100, step: 1, unit: '%', get: function () { return Math.round((d.echoDecays[i] || 0) * 100); }, set: function (v) { d.echoDecays[i] = v / 100; }, fmt: pct }; })(i);
      var ecustom = function () { return (d.echoDelay > 0 || d.echoDecay > 0) && !Object.keys(MX.ECHO).some(function (k) { return MX.ECHO[k][0] === d.echoDelay && Math.abs(MX.ECHO[k][1] - d.echoDecay) < 1e-6; }); };
      act.preset = function (v) { if (v === 'custom') return; d.echoPreset = v; d.echoDelay = MX.ECHO[v][0]; d.echoDecay = MX.ECHO[v][1]; };
      act.mode = function () { d.echoAdvancedMode = !d.echoAdvancedMode; if (d.echoAdvancedMode && !(d.echoDelays[0] > 0)) { d.echoDelays = [d.echoDelay || 200]; d.echoDecays = [d.echoDecay || 0.5]; } };
      act.addEcho = function () { if (d.echoDelays.length < 5) { d.echoDelays.push(200); d.echoDecays.push(0.5); } }; act.delEcho = function (v) { d.echoDelays.splice(+v, 1); d.echoDecays.splice(+v, 1); };
      body = function () {
        var h = '<div class="mx-chips"><button class="mx-chip" data-act="mode">' + mi(d.echoAdvancedMode ? 'tune' : 'auto_awesome') + (d.echoAdvancedMode ? 'Switch to Simple' : 'Switch to Advanced') + '</button></div>';
        if (!d.echoAdvancedMode) return h + preset(MX.ECHO, 'echoPreset', ecustom) + P('delay', 'Delay') + P('decay', 'Decay');
        return h + d.echoDelays.map(function (x, i) { return '<div class="ch" style="display:flex;align-items:center;justify-content:space-between;margin:2px 2px 6px"><span class="mx-sub" style="margin:0">Echo ' + (i + 1) + '</span>' + (d.echoDelays.length > 1 ? '<button class="mx-x" data-act="delEcho" data-v="' + i + '" aria-label="Remove">' + mi('close') + '</button>' : '') + '</div>' + P('d' + i, 'Delay') + P('c' + i, 'Decay'); }).join('') +
          (d.echoDelays.length < 5 ? '<div class="mx-chips"><button class="mx-chip" data-act="addEcho">' + mi('add') + 'Add Echo</button></div>' : '');
      };
    } else if (key === 'chorus') {
      P_ = { intensity: fld('chorusIntensity', 0, 100, 1, pct, 1, '%'), delay: fld('chorusDelay', 0, 60, 1, msf, 1, 'ms'), decay: fld('chorusDecay', 0, 100, 1, pct, 100, '%'), speed: fld('chorusSpeed', 0, 10, 1, String), depth: fld('chorusDepth', 0, 16, 1, String) };
      act.adv = function () { d.chorusAdvancedMode = !d.chorusAdvancedMode; };
      body = function () { return preset(MX.CHORUS, 'chorusPreset') + P('intensity', 'Intensity') + '<div class="mx-chips"><button class="mx-chip' + (d.chorusAdvancedMode ? ' on' : '') + '" data-act="adv">' + mi('tune') + 'Advanced</button></div>' + (d.chorusAdvancedMode ? P('delay', 'Delay') + P('decay', 'Decay') + P('speed', 'Speed') + P('depth', 'Depth') : ''); };
    } else if (key === 'tremolo' || key === 'vibrato') {
      P_ = { freq: fld(key + 'Freq', 0, 20, 1, hz, 1, 'Hz'), depth: fld(key + 'Depth', 0, 100, 1, pct, 100, '%') }; body = function () { return P('freq', 'Frequency') + P('depth', 'Depth'); };
    } else {
      P_ = { intensity: fld(key + 'Intensity', 0, 100, 1, pct, 1, '%') }; body = function () { return preset(key === 'flanger' ? MX.FLANGER : MX.PHASER, key + 'Preset') + P('intensity', 'Intensity'); };
    }
    var applied = function () { var t = clone(c); t[en] = true; return H[key](t); };
    var self = { title: FXI[key][0], multi: true, label: 'Effects', p: P_, act: act, body: body, sync: function () { },
      back: function () { var dirty = self.dirty; self.dirty = false; sheet = null; if (dirty) MX.hist.push('Effects'); openSheet(SHEETS.effects()); },
      reset: function () { var def = pick(MX.fxDefaults()); applyNow(self, function (k) { Object.assign(k, clone(def)); derive(k); }).then(function () { d = pick(c); fresh(); renderSheet(); }); },
      sw: { show: applied, on: function () { return c[en]; }, set: function (v) { applyNow(self, function (k) { k[en] = v; }); } },
      canApply: function () { return JSON.stringify(d) !== JSON.stringify(pick(c)) || (applied() && !c[en]); },
      apply: function () { return applyNow(self, function (k) { Object.assign(k, clone(d)); derive(k); k[en] = true; }); } };
    return self;
  }
  SHEETS.voice = function () {
    var c = MX.first(), d = { v: c.voiceChangeType };
    var self = { title: 'Voice effects', intro: 'Changes how a voice sounds. Pick a voice, then listen.', multi: true, label: 'Voice Change', act: { pick: function (v) { d.v = v; } },
      reset: function () { d.v = 'none'; self.apply(); }, sw: { show: function () { return c.voiceChangeType !== 'none'; }, on: function () { return c.voiceChangeEnabled; }, set: function (v) { applyNow(self, function (k) { k.voiceChangeEnabled = v; }); } },
      canApply: function () { return d.v !== c.voiceChangeType || (c.voiceChangeType !== 'none' && !c.voiceChangeEnabled); }, apply: function () { return applyNow(self, function (k) { k.voiceChangeType = d.v; k.voiceChangeEnabled = true; }); },
      body: function () { return '<div class="mx-grid c4">' + MX.VOICES.map(function (v) { return '<button class="mx-tile' + (d.v === v[0] ? ' on' : '') + '" data-act="pick" data-v="' + v[0] + '">' + mi(v[3]) + v[1] + '</button>'; }).join('') + '</div>'; } };
    return self;
  };
  SHEETS.denoise = function () {
    var c = MX.first(), d = { p: c.noisePreset, i: c.noiseIntensity }, N = [['off', 'Off', 'volume_off', 'No noise reduction'], ['light', 'Light', 'volume_down', 'Subtle noise reduction for clean audio'], ['background', 'Background', 'home', 'Removes ambient room noise'], ['hum', 'Hum', 'electrical_services', 'Removes electrical hum (50/60Hz)'], ['vinyl', 'Vinyl', 'album', 'Removes vinyl crackle and hiss'], ['heavy', 'Heavy', 'volume_up', 'Aggressive noise removal']];
    var self = { title: 'Noise Reduction', label: 'Noise Remove', act: { pick: function (v) { d.p = v === 'off' ? null : v; } }, p: { intensity: { plain: true, min: 0, max: 100, step: 1, get: function () { return d.i; }, set: function (v) { d.i = v; }, fmt: pct } },
      reset: function () { d = { p: null, i: 50 }; self.apply(); }, sw: { show: function () { return !!c.noisePreset; }, on: function () { return c.noiseRemoveEnabled; }, set: function (v) { applyNow(self, function (k) { k.noiseRemoveEnabled = v; }); } },
      canApply: function () { return d.p !== c.noisePreset || (d.p && d.i !== c.noiseIntensity) || (!!c.noisePreset && !c.noiseRemoveEnabled); }, apply: function () { return applyNow(self, function (k) { k.noisePreset = d.p; k.noiseIntensity = d.i; k.noiseRemoveEnabled = true; }); },
      body: function () { var cur = N.filter(function (n) { return n[0] === (d.p || 'off'); })[0]; return chips('pick', N.map(function (n) { return [n[0], n[1], mi(n[2])]; }), d.p || 'off', 'wrap') + '<p class="mx-note">' + mi(cur[2]) + cur[3] + '</p>' + (d.p ? P('intensity', 'Intensity') : ''); } };
    return self;
  };
  SHEETS.beats = function () {
    var c = MX.first(), COL = ['#4DD0E1', '#80DEEA', '#80CBC4', '#A5D6A7', '#C5E1A5', '#E6EE9C', '#FFF59D', '#FFE082', '#FFCC80', '#FFAB91', '#EF9A9A', '#F48FB1'], SN = [[0.2, 'Low'], [0.5, 'Medium'], [0.8, 'High']];
    var nearBeat = function () { var l = MX.localTime(c, MX.playhead()); if (l < 0 || !c.beats) return -1; var t = c.so + l; for (var i = 0; i < c.beats.length; i++) if (Math.abs(c.beats[i] - t) < 80) return i; return -1; };
    var self = { title: 'Beats',
      p: { bpm: { min: 40, max: 240, step: 1, sub: 'Hold for quick change', get: function () { return Math.round(c.bpm || 120); }, set: function (v) { c.bpm = v; MX.gridBeats(c); MX.changed('clip'); }, fmt: function (v) { return v + ' BPM'; } },
        sens: { plain: true, min: 0, max: 2, step: 1, caps: ['Low', 'High'], get: function () { return SN.map(function (s) { return s[0]; }).indexOf(c.beatSens); }, set: function (v) { c.beatSens = SN[v][0]; }, fmt: function (v) { return SN[v][1]; } } },
      act: { auto: function () { c.autoBeats = !c.autoBeats; if (c.autoBeats) { c.bpm = Math.round(c.bpm || 120); MX.gridBeats(c); } }, every: function (v) { c.beatSub = +v; }, color: function (v) { c.beatColor = v; }, clear: function () { c.beats = null; c.autoBeats = false; },
        detect: function () { MX.detectBeats(c); if (!c.beats.length) MX.toast('No beats found', 'warn'); },
        add: function () { var i = nearBeat(); if (i >= 0) c.beats.splice(i, 1); else { var l = MX.localTime(c, MX.playhead()); if (l < 0) return MX.toast('Place the playhead inside the sample', 'warn'); c.beats = (c.beats || []).concat([Math.round(c.so + l)]).sort(function (a, b) { return a - b; }); } } },
      onChange: function () { MX.changed('clip'); },
      body: function () { var n = c.beats ? c.beats.length : 0, vis = Math.ceil(n / (c.beatSub || 1));
        return (n ? '<div class="mx-card"><div class="mx-row">' + mi('music_note') + '<div class="t"><b>' + (c.bpm ? c.bpm.toFixed(1) : '—') + ' BPM</b><span>' + vis + '/' + n + ' beats shown</span></div><button class="mx-chip" data-act="clear">Clear beats</button></div></div>' : '') +
          '<div class="mx-card"><div class="mx-row"><div class="t"><b>Auto-generate</b></div><button class="mx-sw' + (c.autoBeats ? ' on' : '') + '" data-act="auto" aria-label="Auto-generate"></button></div></div>' + (c.autoBeats ? '<div class="mx-card"><div class="mx-row"><button class="mx-pm" data-step="bpm" data-dir="-1">' + mi('remove') + '</button><div class="t" style="text-align:center"><b style="font-size:20px">' + Math.round(c.bpm || 120) + ' BPM</b><span>Hold for quick change</span></div><button class="mx-pm" data-step="bpm" data-dir="1">' + mi('add') + '</button></div></div>' : P('sens', 'Sensitivity')) +
          '<div class="mx-sub">Show every</div>' + chips('every', [[1, '1'], [2, '2nd'], [4, '4th'], [8, '8th']], c.beatSub || 1) + '<div class="mx-sub">Marker color</div><div class="mx-colors">' + COL.map(function (k) { return '<button data-act="color" data-v="' + k + '" style="background:' + k + '"' + (c.beatColor === k ? ' class="on"' : '') + ' aria-label="' + k + '"></button>'; }).join('') + '</div>'; },
      foot: function () { var del = nearBeat() >= 0; return '<button class="mx-quiet" data-act="add"' + (c.autoBeats ? ' style="flex:1"' : '') + '>' + mi('add_circle') + '&nbsp;' + (del ? 'Delete Beat' : 'Add Beat') + '</button>' + (c.autoBeats ? '' : '<button class="mx-prim" data-act="detect">' + (c.beats && c.beats.length ? 'Re-detect Beats' : 'Detect Beats') + '</button>'); } };
    return self;
  };

  // ── settings panel (from the left) ──
  var setEl = $('.mx-set'), shade = $('.mx-shade');
  function swRow(k, title, desc) { return '<div class="mx-card"><div class="mx-row"><div class="t"><b>' + title + '</b><span>' + desc + '</span></div><button class="mx-sw' + (S.settings[k] ? ' on' : '') + '" data-set="' + k + '" aria-label="' + title + '"></button></div></div>'; }
  function paintSettings() {
    var s = S.settings;
    setEl.innerHTML = '<div class="sh"><h3>Settings</h3><button class="mx-x" data-set="close" aria-label="Close">' + mi('close') + '</button></div><div class="sb"><div class="mx-sub">Timeline</div>' +
      swRow('snap', 'Magnetic Snap', 'Automatically align samples to nearby edges when dragging') + swRow('grid', 'Grid Lines', 'Show vertical grid lines aligned with the timeline') + swRow('names', 'Show Names', 'Show sample original file names on tracks') + swRow('quick', 'Show Quick Actions', 'Show quick actions under selected sample') +
      '<div class="mx-sub">Recording</div>' + swRow('playRec', 'Play while recording', 'Play mixer audio while recording') + (s.playRec ? swRow('playRecHead', 'Only with headphones', 'Require headphones to prevent audio feedback') + (s.playRecHead ? '' : '<p class="mx-note">' + mi('warning') + 'Warning: Without headphones, recorded audio may contain feedback from speakers</p>') : '') +
      '<div class="mx-sub">Customization</div><div class="mx-card"><div class="ch"><b>Track Size <i class="mi" style="font-size:14px;color:#FFC83D">star</i></b></div>' + chips('', [[0.7, 'Small'], [1, 'Medium'], [1.3, 'Big']], s.trackSize).replace(/data-act=""/g, 'data-set="size"') + '</div>' +
      '<div class="mx-sub">Help</div><div class="mx-card"><a class="mx-row" href="/support/" target="_blank" style="color:inherit;text-decoration:none">' + mi('mail') + '<div class="t"><b>Contact Us</b><span>Send us your feedback or report an issue</span></div></a></div></div>';
  }
  function settings(on) { if (on) paintSettings(); setEl.classList.toggle('on', on); shade.classList.toggle('on', on); }
  shade.addEventListener('click', function () { settings(false); });
  setEl.addEventListener('click', function (e) {
    var b = e.target.closest('[data-set]'); if (!b) return; var k = b.getAttribute('data-set'); if (k === 'close') return settings(false);
    if (k === 'size') { var v = +b.getAttribute('data-v'); if (v !== 1 && !MX.gate('Track Size', 'tune')) return; S.settings.trackSize = v; } else S.settings[k] = !S.settings[k];
    MX.savePrefs(); paintSettings(); MX.changed();
  });

  // ── metronome dialog (long-press) ──
  var mdlg = null;
  function metroDialog() {
    var d = { bpm: S.metro.bpm, beats: S.metro.beats, p: { bpm: 1, beats: 1 } };
    var paint = function () { var f = (d.bpm - 40) / 2; dl.querySelector('.mx-dlg').innerHTML = '<h3>Metronome</h3><div class="big"><button class="mx-pm" data-step="bpm" data-dir="-1">' + mi('remove') + '</button><b>' + d.bpm + '</b><button class="mx-pm" data-step="bpm" data-dir="1">' + mi('add') + '</button></div><div class="cap">BPM</div>' +
      '<div class="mx-sl" data-sl="bpm"><i style="width:' + f + '%"></i><u style="left:' + f + '%"></u></div><div class="mx-cap"><span>40</span><span>240</span></div><div class="mx-card" style="margin-top:12px"><div class="mx-row"><div class="t"><b style="font-weight:600">Beats per bar</b></div><div class="mx-step"><button class="mx-pm" data-step="beats" data-dir="-1">' + mi('remove') + '</button><b>' + d.beats + '</b><button class="mx-pm" data-step="beats" data-dir="1">' + mi('add') + '</button></div></div></div>' +
      '<div class="btns"><button class="mx-quiet" data-d="x">Cancel</button><button class="mx-prim sm" data-d="ok">Done</button></div>'; };
    d.step = function (id, dir) { if (id === 'bpm') d.bpm = Math.max(40, Math.min(240, d.bpm + dir)); else d.beats = Math.max(1, Math.min(8, d.beats + dir)); paint(); };
    d.slide = function (id, f) { d.bpm = Math.round(40 + 200 * Math.max(0, Math.min(1, f))); paint(); };
    dialog('', { ok: function () { S.metro.bpm = d.bpm; S.metro.beats = d.beats; MX.savePrefs(); closeDlg(); } }); mdlg = d; paint();
  }
  var _close = closeDlg; closeDlg = function () { mdlg = null; _close(); };
  MX.dialog = dialog; MX.closeDlg = function () { closeDlg(); }; MX.settings = function (on) { settings(on); }; MX.closeExport = function () { exEl.classList.remove('on'); EX = null; dropUrl(); };

  // ── export ──
  var exEl = $('.mx-export'), EX = null, exUrl = null, exporting = false;
  function dropUrl() { if (exUrl) { try { URL.revokeObjectURL(exUrl); } catch (e) {} exUrl = null; } }   // the previous file's object URL is let go
  var VBR = [[64, 9], [96, 7], [128, 5], [160, 3], [192, 3], [256, 1]], CBR = [32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], RATES = [8000, 11025, 16000, 22050, 24000, 32000, 44100, 48000];
  var FORMATS = [['wav', 'WAV', 1], ['mp3', 'MP3', 0], ['aac', 'AAC', 1], ['flac', 'FLAC', 1]], LAME = [['Best', 'Slowest — highest fidelity', 2], ['Good', 'Balanced speed & quality', 5], ['Fast', 'Quick export, good quality', 7], ['Fastest', 'Minimal processing', 9]];
  var PRE = { compact: ['Compact', 'Smaller file size', 'mp3', 128, 'VBR', 44100], standard: ['Standard', 'Balanced quality', 'mp3', 192, 'CBR', 44100], high: ['High', 'Best quality', 'aac', 256, 'VBR', 48000] };
  function kb(bytes) { return bytes > 1048576 ? (bytes / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(bytes / 1024)) + ' KB'; }
  function exSize(fmt, kbps, mono, rate) { var s = MX.end() / 1000; return fmt === 'wav' ? s * rate * (mono ? 2 : 4) : fmt === 'flac' ? s * rate * (mono ? 2 : 4) * 0.6 : s * kbps * 125; }
  function exPremium() { return FORMATS.filter(function (f) { return f[0] === EX.format; })[0][2] || EX.kbps >= 256 || EX.rate === 48000 || EX.preset === 'high'; }
  function paintExport() {
    var e = EX, sec = Math.round(MX.end() / 1000), durT = Math.floor(sec / 60) + ':' + ('0' + sec % 60).slice(-2), lossy = e.format === 'mp3' || e.format === 'aac';
    if (e.done) { exEl.innerHTML = '<div class="sh"><button class="mx-back" data-x="back" aria-label="Back" title="Back">' + mi('arrow_back') + '</button><h3>Save</h3></div><div class="sb"><div class="mx-done">' + mi('check_circle') + '<h3>Audio saved successfully</h3><a class="dl" href="' + e.done.url + '" download="' + esc(e.done.name) + '">' + esc(e.done.name) + ' · ' + kb(e.done.size) + '</a><audio controls src="' + e.done.url + '" style="width:100%"></audio></div></div><div class="sf"><button class="mx-prim" data-x="back">Back to editor</button></div>'; return; }
    exEl.innerHTML = '<div class="sh"><button class="mx-back" data-x="back" aria-label="Back" title="Back">' + mi('arrow_back') + '</button><h3>Save</h3></div><div class="sb"><div class="proj">' + mi('graphic_eq') + '<div><b>' + esc(MX.store && MX.store.cur() ? MX.store.cur().name : 'Mixer project') + '</b><span>' + durT + ' · ' + kb(exSize(e.format, e.kbps, e.mono, e.rate)) + '</span></div></div>' +
      '<label>Name</label><input class="name" value="' + esc(e.name) + '" maxlength="80"><label>Quality</label><div class="mx-pre">' + Object.keys(PRE).map(function (k) { var p = PRE[k]; return '<button data-x="pre" data-v="' + k + '"' + (e.preset === k ? ' class="on"' : '') + '><b>' + p[0] + '</b><span>' + p[1] + '</span><em>' + p[2].toUpperCase() + ' · ' + kb(exSize(p[2], p[3], e.mono, p[5])) + '</em>' + (k === 'high' ? '<i class="mi">star</i>' : '') + '</button>'; }).join('') + '</div>' +
      '<label>More settings</label><div class="mx-opts"><button data-x="opt" data-v="format">Output Format<span>' + e.format.toUpperCase() + mi('chevron_right') + '</span></button><button data-x="opt" data-v="channel">Channel<span>' + (e.mono ? 'Mono' : 'Stereo') + mi('chevron_right') + '</span></button>' +
      (lossy ? '<button data-x="opt" data-v="bitrate">Bitrate<span>' + e.kbps + ' kb/s ' + e.mode + mi('chevron_right') + '</span></button>' : '') + '<button data-x="opt" data-v="rate">Sample Rate<span>' + e.rate + 'Hz' + mi('chevron_right') + '</span></button>' +
      (e.format === 'mp3' ? '<button data-x="opt" data-v="lame">Encoding Quality<span>' + LAME.filter(function (l) { return l[2] === e.lame; })[0][0] + mi('chevron_right') + '</span></button>' : '') + '</div></div><div class="sf"><button class="mx-prim" data-x="save">Save</button></div>';
  }
  function openExport() {
    if (S.recording) return MX.toast('Stop recording first', 'warn'); if (S.playing) return MX.toast('Stop playback first', 'warn');
    if (!MX.count()) return MX.toast('Add audio first. There is nothing to export yet.', 'warn');
    var mp = MX.muteProblem(); if (mp) return MX.toast(mp === 'all' ? 'All tracks are muted. Unmute at least one track to export.' : 'All solo tracks are muted or empty. Unmute a solo track or remove solo to export audio.', 'warn');
    var used = MX.proUsed(); if (used.length && !pro()) return premium(used);
    closeSheet(); dropUrl(); EX = { name: (MX.store && MX.store.cur() ? MX.store.cur().name : 'Mixer project') + ' mixer', preset: 'standard', format: 'mp3', mono: false, kbps: 192, mode: 'CBR', rate: 44100, lame: 7 }; paintExport(); exEl.classList.add('on');
  }
  function exList(kind) {
    var e = EX, items = kind === 'format' ? FORMATS.map(function (f) { return [f[0], f[1], f[2], e.format === f[0]]; }) : kind === 'channel' ? [['1', 'Mono', 0, e.mono], ['2', 'Stereo', 0, !e.mono]] :
      kind === 'bitrate' ? VBR.map(function (b) { return [b[0] + 'VBR', b[0] + ' kb/s VBR', b[0] >= 256, e.mode === 'VBR' && e.kbps === b[0]]; }).concat(CBR.map(function (b) { return [b + 'CBR', b + ' kb/s CBR', b >= 256, e.mode === 'CBR' && e.kbps === b]; })) :
      kind === 'rate' ? RATES.map(function (r) { return [r, r + 'Hz', r === 48000, e.rate === r]; }) : LAME.map(function (l) { return [l[2], l[0] + ' <span style="color:#ABABB3;font-size:13px">' + l[1] + '</span>', 0, e.lame === l[2]]; });
    dialog('<h3>' + { format: 'Output Format', channel: 'Channel', bitrate: 'Bitrate', rate: 'Sample Rate', lame: 'Encoding Quality' }[kind] + '</h3><div class="mx-list">' + items.map(function (it) { return '<button data-d="pick" data-v="' + it[0] + '">' + it[1] + (it[2] ? '<i class="mi s">star</i>' : '') + (it[3] ? '<i class="mi c">check</i>' : '') + '</button>'; }).join('') + '</div>',
      { shade: closeDlg, pick: function (b) { var v = b.getAttribute('data-v'); if (kind === 'format') { e.format = v; if (FORMATS.filter(function (f) { return f[0] === v; })[0][2]) e.preset = 'high'; } else if (kind === 'channel') e.mono = v === '1'; else if (kind === 'bitrate') { e.kbps = parseInt(v, 10); e.mode = v.slice(-3); } else if (kind === 'rate') e.rate = +v; else e.lame = +v; if (kind === 'bitrate' || kind === 'rate') e.preset = Object.keys(PRE).filter(function (k) { var p = PRE[k]; return p[2] === e.format && p[3] === e.kbps && p[4] === e.mode && p[5] === e.rate; })[0] || (exPremium() ? 'high' : ''); closeDlg(); paintExport(); } });
  }
  function saveExport() {
    var e = EX; e.name = (exEl.querySelector('input.name').value || '').trim(); if (!e.name) return MX.toast('Please enter a file name', 'warn');
    if (exPremium() && !MX.gate('High quality export', 'star')) return;
    var cancelled = false, ring = function (p) { var r = dl.querySelector('.ring'); if (r) { r.style.setProperty('--p', Math.round(p * 100)); r.querySelector('span').textContent = Math.round(p * 100) + '%'; var hh = dl.querySelector('.mx-dlg h3'); if (hh && p > 0 && hh.textContent !== 'Exporting audio…') hh.textContent = 'Exporting audio…'; } };
    dialog('<div class="ring" style="--p:0"><span>0%</span></div><h3 style="text-align:center;font-size:17px">Exporting audio…</h3><div class="btns"><button class="mx-quiet" data-d="cancel">Cancel</button></div>', { cancel: function () { cancelled = true; exporting = false; MX.ffKill(); closeDlg(); } });   // Cancel stops the encoder: its worker is terminated
    exporting = true; var vb = e.mode === 'VBR' ? VBR.filter(function (b) { return b[0] === e.kbps; })[0] : null, ext = { mp3: 'mp3', aac: 'm4a', flac: 'flac', wav: 'wav' }[e.format];
    MX.exportMix({ format: e.format, mono: e.mono, rate: e.rate, kbps: e.kbps, vbr: e.format === 'mp3' && vb ? vb[1] : null, lame: e.lame }, function (p) { if (!cancelled) ring(Math.min(0.99, p)); }).then(function (blob) {
      exporting = false; MX.busy(null); if (cancelled) return; closeDlg(); dropUrl(); exUrl = URL.createObjectURL(blob); e.done = { url: exUrl, name: e.name.replace(/[\\/:*?"<>|]/g, '_') + '.' + ext, size: blob.size, blob: blob }; paintExport(); var a = exEl.querySelector('a.dl'); if (a && !MX.noDownload) a.click();
    }, function (err) { exporting = false; MX.busy(null); if (window.console) console.warn(err); if (cancelled) return; closeDlg(); MX.toast('Export failed: conversion error.', 'err'); });
  }
  exEl.addEventListener('click', function (e) {
    var b = e.target.closest('[data-x]'); if (!b) return; var k = b.getAttribute('data-x'), v = b.getAttribute('data-v');
    if (k === 'back') { exEl.classList.remove('on'); EX = null; dropUrl(); } else if (k === 'pre') { var p = PRE[v]; EX.name = exEl.querySelector('input.name').value; EX.preset = v; EX.format = p[2]; EX.kbps = p[3]; EX.mode = p[4]; EX.rate = p[5]; paintExport(); }
    else if (k === 'opt') { EX.name = exEl.querySelector('input.name').value; exList(v); } else if (k === 'save') saveExport();
  });
  MX.exportState = function () { return EX; };

  // ── top bar, play / record, files ──
  function paintTop() {
    var block = S.playing || !!S.recording || !!S.floating, empty = !MX.count();
    $('[data-a="undo"]').classList.toggle('dim', block || !MX.hist.can(-1)); $('[data-a="redo"]').classList.toggle('dim', block || !MX.hist.can(1));
    $('[data-a="metro"]').classList.toggle('on', S.metro.on); $('[data-a="export"]').classList.toggle('dim', empty || S.playing || !!S.recording);
    $('[data-a="play"]').classList.toggle('dim', empty || !!S.recording); $('[data-a="play"] .mi').textContent = S.playing && !S.recording ? 'stop' : 'play_arrow';
    $('[data-a="rec"]').classList.toggle('dim', S.playing && !S.recording); $('[data-a="rec"] .mi').textContent = S.recording ? 'stop' : 'mic';
    tip($('[data-a="play"]'), S.playing && !S.recording ? 'Stop (Space)' : 'Play (Space)'); tip($('[data-a="rec"]'), S.recording ? 'Stop recording' : 'Record');
    root.classList.toggle('empty', empty); root.classList.toggle('recording', !!S.recording); root.classList.toggle('floating', !!S.floating); if (!empty) root.classList.remove('fresh');
  }
  var file = $('input[type=file]'), lp = 0, lpFired = false;
  var fixId = null; MX.fixClip = function (id) { fixId = id; file.multiple = false; file.click(); };
  file.addEventListener('change', function () { if (fixId) MX.fixFile(fixId, file.files[0]); else MX.addFiles(file.files); fixId = null; file.multiple = true; file.value = ''; });
  file.addEventListener('cancel', function () { fixId = null; file.multiple = true; });
  ['dragover', 'dragenter'].forEach(function (n) { root.addEventListener(n, function (e) { e.preventDefault(); root.classList.add('mx-over'); }); });
  ['dragleave', 'drop'].forEach(function (n) { root.addEventListener(n, function (e) { e.preventDefault(); root.classList.remove('mx-over'); }); });
  root.addEventListener('drop', function (e) { if (e.dataTransfer && e.dataTransfer.files.length) { if (root.classList.contains('home') && MX.store) MX.store.fresh(); MX.addFiles(e.dataTransfer.files); } });
  var metroBtn = $('[data-a="metro"]');
  metroBtn.addEventListener('pointerdown', function () { lpFired = false; clearTimeout(lp); lp = setTimeout(function () { lpFired = true; metroDialog(); }, 500); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (n) { metroBtn.addEventListener(n, function () { clearTimeout(lp); }); });
  metroBtn.addEventListener('contextmenu', function (e) { e.preventDefault(); clearTimeout(lp); if (!lpFired) { lpFired = true; metroDialog(); } });
  root.addEventListener('click', function (e) {
    var t = e.target.closest('[data-tool]'); if (t && t.closest('.mx-tools')) return reo ? null : runTool(t.getAttribute('data-tool'));
    var b = e.target.closest('[data-a]'); if (!b) return; var a = b.getAttribute('data-a'), why = S.recording ? 'Stop recording first' : 'Stop playback first';
    if (a === 'home') { if (MX.store) MX.store.close(); else location.href = '/online/'; }
    else if (a === 'undo' || a === 'redo') { if (S.playing || S.recording) return MX.toast(why, 'warn'); closeSheet(); MX.hist.go(a === 'undo' ? -1 : 1); }
    else if (a === 'metro') { if (lpFired) { lpFired = false; return; } MX.metronome(!S.metro.on); }
    else if (a === 'settings') settings(true); else if (a === 'export') openExport();
    else if (a === 'add') { if (S.playing || S.recording) return MX.toast(why, 'warn'); file.click(); }
    else if (a === 'keys') keysDialog(); else if (a === 'demo') MX.demo(); else if (a === 'demo-x') root.classList.remove('fresh');
    else if (a === 'play') { if (S.recording) return MX.toast('Stop recording first', 'warn'); MX.playToggle(); } else if (a === 'rec') { if (S.playing && !S.recording) return MX.toast('Stop playback first', 'warn'); closeSheet(); MX.record(); }
    else if (a === 'zin' || a === 'zout') MX.zoomTo(S.zoom * (a === 'zin' ? 1.5 : 1 / 1.5)); else if (a === 'zfit') MX.zoomFit();
    else if (a === 'reorder') { reo = !reo; closeSheet(); paintTools(); }
    else if (a === 'chev') { var r = rowEl; if (root.classList.contains('land')) r.scrollBy({ top: r.scrollTop + r.clientHeight >= r.scrollHeight - 4 ? -r.scrollHeight : 180, behavior: MX.motion() }); else r.scrollBy({ left: r.scrollLeft + r.clientWidth >= r.scrollWidth - 4 ? -r.scrollWidth : 220, behavior: MX.motion() }); }
  });
  // ── keyboard (as in the web video editor): Space, ⌘/Ctrl+Z / Y / D, Delete, S, arrows, Home / End, + / −, Esc, ? ──
  var MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent), MOD = MAC ? '⌘' : 'Ctrl+';
  var KEYS = [['Space', 'Play / Stop'], [MOD + 'Z', 'Undo'], [MAC ? '⇧⌘Z' : 'Ctrl+Y', 'Redo'], ['S', 'Split the selected clip at the playhead'], [MOD + 'D', 'Duplicate the selected clips'],
    ['Delete', 'Delete the selected clips'], ['← →', 'Move the playhead (Shift: 1 second)'], ['Home / End', 'Go to the start / the end'], ['+ / −', 'Zoom in / out'], ['Esc', 'Close the tool, cancel placing a clip'], ['?', 'Keyboard shortcuts']];
  function keysDialog() { dialog('<h3>Keyboard shortcuts</h3><div class="mx-keys">' + KEYS.map(function (k) { return '<div><kbd>' + esc(k[0]) + '</kbd><span>' + esc(k[1]) + '</span></div>'; }).join('') + '</div><div class="btns"><button class="mx-prim sm" data-d="x">Done</button></div>', { shade: closeDlg }); var d = dl.querySelector('[data-d="x"]'); if (d) d.focus({ preventScroll: true }); }   // focus inside: Esc closes it
  MX.keys = keysDialog;
  function seekTo(t) {   // the same move as the first-page / last-page buttons and a ruler tap
    if (S.recording || S.floating) return; if (S.playing) MX.stop(); t = Math.max(0, Math.round(t));
    if (MX.desk()) MX.animateTo(t); else { MX.tl.stop(); MX.seekPos = null; MX.setPlayhead(t); MX.changed('scroll'); }
  }
  document.addEventListener('keydown', function (e) {
    var tg = e.target, typing = tg.tagName === 'TEXTAREA' || tg.tagName === 'SELECT' || tg.isContentEditable || (tg.tagName === 'INPUT' && !/^(range|checkbox|radio|button|color|file)$/.test(tg.type));
    if (typing || dl.classList.contains('on') || exEl.classList.contains('on') || root.classList.contains('home')) return; var r = root.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return;
    var k = e.key, mod = e.metaKey || e.ctrlKey, edit = !S.playing && !S.recording && !S.floating;
    if (e.code === 'Space') { e.preventDefault(); if (!S.recording) MX.playToggle(); }
    else if (mod && (k === 'z' || k === 'Z' || k === 'y' || k === 'Y')) { e.preventDefault(); if (S.playing || S.recording) return MX.toast(S.recording ? 'Stop recording first' : 'Stop playback first', 'warn'); closeSheet(); MX.hist.go(e.shiftKey || k === 'y' || k === 'Y' ? 1 : -1); }
    else if (mod && (k === 'd' || k === 'D')) { e.preventDefault(); if (S.sel.length && !S.floating) runTool('duplicate'); }
    else if (mod || e.altKey) return;
    else if ((k === 'Delete' || k === 'Backspace') && S.sel.length && edit) { e.preventDefault(); runTool('delete'); }
    else if ((k === 's' || k === 'S') && !e.repeat) { if (S.sel.length) runTool('split'); else MX.toast('Tap a clip on the timeline first', 'warn'); }
    else if (k === 'ArrowLeft' || k === 'ArrowRight') { e.preventDefault(); seekTo(MX.playhead() + (k === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 1000 : 100)); }
    else if (k === 'Home' || k === 'End') { e.preventDefault(); seekTo(k === 'Home' ? 0 : MX.end()); }
    else if (k === '+' || k === '=' || k === '-' || k === '_') { e.preventDefault(); MX.zoomTo(S.zoom * (k === '+' || k === '=' ? 1.5 : 1 / 1.5)); }
    else if (k === '?') { e.preventDefault(); keysDialog(); }
    else if (k === 'Escape') { if (S.floating) MX.cancelFloating(); else if (sheet) closeSheet(); }
  });
  // leaving the page while a take is being recorded or a file is being made loses it: the browser asks first
  window.addEventListener('beforeunload', function (e) { if (S.recording || exporting) { e.preventDefault(); e.returnValue = ''; return ''; } });

  // tooltips: every icon-only button says its name and its key
  var TIPS = { home: 'Home', undo: 'Undo (' + MOD + 'Z)', redo: 'Redo (' + (MAC ? '⇧⌘Z' : 'Ctrl+Y') + ')', metro: 'Metronome (hold for tempo)', settings: 'Settings', zin: 'Zoom in (+)', zout: 'Zoom out (−)', zfit: 'Fit the whole mix', chev: 'More tools', 'demo-x': 'Close' };
  Object.keys(TIPS).forEach(function (a) { var b = $('[data-a="' + a + '"]'); if (!b) return; b.title = TIPS[a]; var own = [].filter.call(b.childNodes, function (n) { return n.nodeType === 3; }).map(function (n) { return n.textContent; }).join('').trim(); if (!own) b.setAttribute('aria-label', TIPS[a].replace(/ \(.*\)$/, '')); });
  var TOOL_KEYS = { split: 'S', duplicate: MOD + 'D', delete: 'Delete' };
  function tip(b, name) { if (b.title !== name) { b.title = name; b.setAttribute('aria-label', name); } }

  // repaint on every change; a sheet closes itself when the selection is cleared or becomes a different set
  MX.on(function (what) {
    if (what === 'scroll') { if (sheet && sheet.title === 'Beats') renderSheet(); if (S.sel.length === 1) { paintQuick(); if (!sheet && !S.playing) renderIdle(); } return; }
    if (sheet && !sheet.keep && S.sel.join(',') !== sheet.sig) closeSheet(); else if (sheet && sheet.keep && !S.sel.length) closeSheet();
    paintTop(); paintTools(); paintQuick(); if (sheet && (what === 'play' || what === 'all')) renderSheet(); if (!sheet) renderIdle();
  });
  paintTop(); paintTools(); paintQuick();

  // test API
  window.__mx = { MX: MX, S: S, tracks: function () { return S.tracks; }, state: function () { return { playing: S.playing, recording: !!S.recording, sel: S.sel.slice(), zoom: S.zoom, playhead: MX.playhead(), end: MX.end(), hist: MX.hist.i, histLen: MX.hist.st.length, floating: !!S.floating, sheet: sheet ? sheet.title : '', toast: MX.lastToast || '', busy: S.busy, geom: MX.geom() }; },
    demo: MX.demo, select: function (ids) { S.sel = [].concat(ids); MX.changed(); }, seek: function (ms) { MX.tl.stop(); MX.setPlayhead(ms); MX.changed('scroll'); }, tool: runTool, render: MX.renderMix, chain: function (id) { var p = MX.chain(MX.find(id).c); return p && (p.voice ? p.voice + ' ; ' : '') + p.chain; },
    addTone: function (name, sec, hz, at, type) { var c = MX.ac(), b = c.createBuffer(2, Math.round(44100 * sec), 44100), L = b.getChannelData(0), R = b.getChannelData(1); for (var i = 0; i < L.length; i++) L[i] = R[i] = 0.5 * Math.sin(2 * Math.PI * (hz || 440) * i / 44100); var k = MX.newClip(MX.addSource(b, name), name, type || 'file', at || 0); MX.place(k, 'Add Sample'); return k.id; },
    addBuffer: function (name, b, at) { var k = MX.newClip(MX.addSource(b, name), name, 'file', at || 0); MX.place(k, 'Add Sample'); return k.id; } };
})();
