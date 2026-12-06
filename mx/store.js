// VoxBox Audio Mixer for the web — saved projects.
// Projects are kept in the browser (IndexedDB): the tracks and clips with every tool setting, the sounds themselves
// (the original file bytes; a WAV for a sound that has no file), a small picture of the mix, the name and the times.
// Saved shortly after every change and when the tab is hidden. Home saves and returns to the list of projects.
(function () {
  var MX = window.MX; if (!MX) return; var S = MX.S, root = MX.root, srcs = MX.srcs;
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var h = function (html) { var d = document.createElement('div'); d.innerHTML = html; return d.firstChild; };
  var mi = function (n) { return '<i class="mi">' + n + '</i>'; };
  var db = null, opening = null, cur = null, list = [], timer = 0, saving = null, dirty = false, loading = false, quota = false, lastSig = '';
  var St = MX.store = {};

  // ── database ──
  function open() {
    if (db) return Promise.resolve(db);
    if (opening) return opening;
    return (opening = new Promise(function (ok, no) {
      var r, t = setTimeout(function () { opening = null; no(new Error('storage is busy')); }, 5000); try { r = indexedDB.open('voxbox-audio-mixer', 1); } catch (e) { opening = null; return no(e); }
      r.onupgradeneeded = function () { var d = r.result; if (!d.objectStoreNames.contains('projects')) d.createObjectStore('projects', { keyPath: 'id' }); if (!d.objectStoreNames.contains('media')) d.createObjectStore('media', { keyPath: 'key' }); };
      r.onsuccess = function () { clearTimeout(t); db = r.result; db.onversionchange = function () { db.close(); db = null; opening = null; }; db.onclose = function () { db = null; opening = null; }; ok(db); }; r.onerror = function () { clearTimeout(t); opening = null; no(r.error); };
    }));
  }
  function tx(names, mode, fn) {   // fn(stores…) may return a request whose result is the answer
    return open().then(function (d) { return new Promise(function (ok, no) {
      var t = d.transaction(names, mode), out, r = fn.apply(null, names.map(function (n) { return t.objectStore(n); }));
      if (r && 'onsuccess' in r) r.onsuccess = function () { out = r.result; };
      t.oncomplete = function () { ok(out); }; t.onerror = t.onabort = function () { no(t.error || new Error('storage')); };
    }); });
  }
  function range(pid) { return IDBKeyRange.bound(pid + ':', pid + ':￿'); }
  St.all = function () { return tx(['projects'], 'readonly', function (p) { return p.getAll(); }).then(function (a) { a = a || []; a.sort(function (x, y) { return y.edited - x.edited; }); list = a; return a; }, function () { list = []; return []; }); };

  // ── what a project uses, its picture ──
  function used() { var u = {}; S.tracks.forEach(function (t) { t.clips.forEach(function (c) { if (srcs[c.src] && srcs[c.src].buf) u[c.src] = 1; }); }); return Object.keys(u); }
  function thumb() {   // the tracks as small waveform strips, in the clips' own colours
    try {
      var W = 128, c = document.createElement('canvas'), g = c.getContext('2d'), end = MX.end(), tr = S.tracks.filter(function (t) { return t.clips.length; }); if (!end || !tr.length) return null;
      c.width = c.height = W; g.fillStyle = '#1C1C1F'; g.fillRect(0, 0, W, W); var lane = Math.min(44, (W - 12) / tr.length), y0 = (W - lane * tr.length) / 2, k = (W - 8) / end;
      tr.forEach(function (t, ti) {
        var y = y0 + ti * lane + 2, hh = lane - 4;
        t.clips.forEach(function (cl) {
          var col = MX.TYPE[cl.type] || MX.TYPE.file, b = MX.bufOf(cl), d = MX.dur(cl);
          for (var r = 0; r <= cl.rep; r++) {
            var x = 4 + (MX.vs(cl) + r * (d + cl.repInt)) * k, w = Math.max(1, d * k); g.fillStyle = col[1]; g.fillRect(x, y, w, hh); if (!b || !b.gains) continue;
            g.fillStyle = col[2]; var gn = b.gains, vol = Math.min(1, cl.volume / 100);
            for (var px = 0; px < w; px++) { var t0 = cl.so + px / k, i0 = Math.floor(t0 / gn.per), i1 = Math.min(gn.g.length, Math.max(i0 + 1, Math.ceil((t0 + 1 / k) / gn.per))), m = 0, st = Math.max(1, Math.floor((i1 - i0) / 32)); for (var i = i0; i < i1; i += st) if (gn.g[i] > m) m = gn.g[i];
              var v = Math.max(0.06, Math.min(1, (m - gn.lo) / (gn.hi - gn.lo))) * vol, bh = Math.max(1, v * (hh - 2)); g.fillRect(x + px, y + (hh - bh) / 2, 1, bh); }
          }
        });
      });
      return c.toDataURL('image/png');
    } catch (e) { return null; }
  }
  var savedEl = h('<span class="mx-saved" aria-live="polite"></span>');
  function mark(t, cls) { savedEl.textContent = t; savedEl.className = 'mx-saved ' + (cls || ''); savedEl.title = cls === 'bad' ? 'The browser has no room left for this project. Export your mix before closing.' : 'Projects are kept in this browser on this device'; }

  // ── save ──
  function saveNow() {
    if (!cur || loading) return Promise.resolve(); if (saving) { dirty = true; return saving; }
    clearTimeout(timer); timer = 0; dirty = false; var pid = cur.id, ids = used(), puts = ids.filter(function (id) { return srcs[id].stored !== pid; });
    var tracks = JSON.stringify(S.tracks), sig = cur.name + '\n' + tracks;
    if (sig === lastSig && !puts.length) { mark('Saved', 'ok'); return Promise.resolve(); }
    var rec = { id: pid, name: cur.name, created: cur.created, edited: Date.now(), dur: MX.end(), n: MX.count(), thumb: thumb() || cur.thumb || null, tracks: tracks, ui: { zoom: S.zoom, ph: MX.playhead() } };
    cur.thumb = rec.thumb; mark('Saving…');
    saving = puts.reduce(function (p, id) {   // one sound per transaction: a big file does not hold the others back
      return p.then(function () { var s = srcs[id]; if (!s) return; var blob = s.blob || MX.wavFloat(s.buf); return tx(['media'], 'readwrite', function (m) { m.put({ key: pid + ':' + id, blob: blob, name: s.name, type: blob.type || '' }); }).then(function () { s.stored = pid; }); });
    }, Promise.resolve()).then(function () { return tx(['projects'], 'readwrite', function (p) { p.put(rec); }); }).then(function () {
      saving = null; quota = false; lastSig = sig; mark('Saved', 'ok'); unstash(pid, tracks); if (dirty) return saveNow();
    }, function (e) {
      saving = null; var full = e && (e.name === 'QuotaExceededError' || /quota/i.test(e.message || '')); mark('Not saved', 'bad');
      if (!quota) { quota = true; MX.toast(full ? 'The browser has no room left to keep this project' : 'This browser could not save the project', 'err'); }
    });
    return saving;
  }
  St.save = saveNow;
  St.flush = function () { if (cur) stash(); return saveNow(); };   // before leaving the page on purpose (Get Pro)
  function touch() { if (!cur || loading) return; clearTimeout(timer); timer = setTimeout(saveNow, 700); }
  function begin() {   // the first sound of a new project
    var n = 0; list.forEach(function (p) { var m = /^Project (\d+)$/.exec(p.name); if (m) n = Math.max(n, +m[1]); });
    cur = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: 'Project ' + (n + 1), created: Date.now(), thumb: null }; lastSig = '';
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {}); } catch (e) {}
  }
  MX.on(function (what) {
    if (loading || what === 'scroll' || what === 'sel' || what === 'play' || what === 'top' || home()) return;
    if (!cur) { if (!MX.count()) return; begin(); }
    touch();
  });
  // The database write started while the page closes does not always get through. So the small part of the project (the
  // tracks, without the sounds) also goes to localStorage at that moment and is put into the database on the next visit.
  var PEND = 'vb_mx_pending';
  function stash() {
    if (!cur || loading || !MX.count() || home()) return; var tracks = JSON.stringify(S.tracks); if (cur.name + '\n' + tracks === lastSig && !saving) return;
    try { localStorage.setItem(PEND, JSON.stringify({ id: cur.id, name: cur.name, created: cur.created, edited: Date.now(), dur: MX.end(), n: MX.count(), tracks: tracks, ui: { zoom: S.zoom, ph: MX.playhead() } })); } catch (e) {}
  }
  function unstash(pid, tracks) { try { var pd = JSON.parse(localStorage.getItem(PEND) || 'null'); if (pd && pd.id === pid && (tracks == null || pd.tracks === tracks)) localStorage.removeItem(PEND); } catch (e) {} }
  function replay() {
    var pd = null; try { pd = JSON.parse(localStorage.getItem(PEND) || 'null'); } catch (e) {} if (!pd || !pd.id || !pd.tracks) return Promise.resolve();
    var drop = function () { try { localStorage.removeItem(PEND); } catch (e) {} };
    return tx(['projects'], 'readonly', function (p) { return p.get(pd.id); }).then(function (rec) {
      if (rec && rec.edited >= pd.edited) return drop();
      return tx(['media'], 'readonly', function (m) { return m.getAllKeys(range(pd.id)); }).then(function (keys) {
        var have = {}, ok = true; (keys || []).forEach(function (k) { have[k] = 1; });
        JSON.parse(pd.tracks).forEach(function (t) { t.clips.forEach(function (c) { if (!c.failed && !have[pd.id + ':' + c.src]) ok = false; }); });
        if (!ok) return drop();   // a sound of that last change never reached the database: the earlier save stays
        return tx(['projects'], 'readwrite', function (p) { p.put(Object.assign({}, rec || {}, pd, { thumb: rec ? rec.thumb : null })); }).then(drop);
      });
    }).catch(function () {});
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden && cur) { stash(); saveNow(); } });
  window.addEventListener('pagehide', function () { if (cur) { stash(); saveNow(); } });

  // ── the list ──
  St.remove = function (id) { unstash(id); return tx(['projects', 'media'], 'readwrite', function (p, m) { p.delete(id); m.delete(range(id)); }); };
  St.rename = function (id, name) { return tx(['projects'], 'readwrite', function (p) { var r = p.get(id); r.onsuccess = function () { if (r.result) { r.result.name = name; p.put(r.result); } }; }); };
  St.duplicate = function (id) {
    var nid = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    return tx(['projects'], 'readonly', function (p) { return p.get(id); }).then(function (rec) {
      if (!rec) return; return tx(['media'], 'readonly', function (m) { return m.getAllKeys(range(id)); }).then(function (keys) {
        var names = {}; list.forEach(function (x) { names[x.name] = 1; }); var nm = rec.name + ' copy', i = 2; while (names[nm]) nm = rec.name + ' copy ' + i++;
        rec = Object.assign({}, rec, { id: nid, name: nm, created: Date.now(), edited: Date.now() });
        return (keys || []).reduce(function (p, key) {   // one sound at a time, so a long project does not sit in memory twice
          return p.then(function () { return tx(['media'], 'readonly', function (m) { return m.get(key); }); }).then(function (x) { if (!x) return; return tx(['media'], 'readwrite', function (m) { m.put(Object.assign({}, x, { key: nid + key.slice(key.indexOf(':')) })); }); });
        }, Promise.resolve()).then(function () { return tx(['projects'], 'readwrite', function (p) { p.put(rec); }); }, function (e) { return St.remove(nid).then(function () { throw e; }); });
      });
    });
  };
  function prune(pid) {   // sounds no clip uses any more leave the browser's store
    var keep = {}; used().forEach(function (id) { keep[pid + ':' + id] = 1; });
    return tx(['media'], 'readwrite', function (m) { var r = m.getAllKeys(range(pid)); r.onsuccess = function () { (r.result || []).forEach(function (k) { if (!keep[k]) { m.delete(k); var s = srcs[k.slice(k.indexOf(':') + 1)]; if (s) s.stored = null; } }); }; }).catch(function () {});
  }

  // ── Home: save and go back to the list ──
  function home() { return root.classList.contains('home'); }
  function show(on) { root.classList.toggle('home', on); homeEl.hidden = !on; if (on) homeEl.scrollTop = 0; }
  function tidy() { if (MX.closeSheet) MX.closeSheet(); if (S.floating) MX.cancelFloating(); if (MX.closeExport) MX.closeExport(); if (MX.settings) MX.settings(false); MX.stop(); }
  St.close = function () {
    if (S.recording) return MX.toast('Stop recording first', 'warn'); if (S.busy || loading) return;
    tidy(); var was = cur, empty = !MX.count(), p = !cur ? Promise.resolve() : empty ? St.remove(cur.id).catch(function () {}) : saveNow().then(function () { return prune(was.id); });
    var leave = function () {
      return St.all().then(function (a) {
        if (!a.length && !was) { location.href = '/online/'; return; }   // nothing to list: Home leaves the mixer, as before
        cur = null; lastSig = ''; clearTimeout(timer); timer = 0; loading = true; MX.reset(); loading = false; mark(''); note(''); show(true); return render();
      });
    };
    return Promise.resolve(p).then(function () {
      if (cur && !empty && savedEl.classList.contains('bad')) {   // it could not be saved: the mix stays open unless the person chooses to leave
        return MX.dialog('<h3>Project not saved</h3><p>This browser could not keep the project. Export your mix first, or leave without it.</p><div class="btns"><button class="mx-quiet" data-d="x">Stay</button><button class="mx-prim sm red" data-d="ok">Leave</button></div>', { ok: function () { MX.closeDlg(); leave(); } });
      }
      return leave();
    });
  };
  St.fresh = function () { cur = null; lastSig = ''; loading = true; MX.reset(); loading = false; mark(''); show(false); };   // New project: an empty mixer; it is kept from its first sound on
  St.open = function (id) {
    if (loading) return Promise.resolve(); loading = true; note(''); MX.busy('Opening…');
    return tx(['projects'], 'readonly', function (p) { return p.get(id); }).then(function (rec) {
      if (!rec) throw new Error('gone');
      return tx(['media'], 'readonly', function (m) { return m.getAll(range(id)); }).then(function (ms) {
        var tracks = JSON.parse(rec.tracks), need = {}, mx = 0, clips = [];
        rec.tracks.replace(/"(?:id|src)":"[a-z](\d+)"/g, function (_, n) { if (+n > mx) mx = +n; return _; });
        tracks.forEach(function (t) { t.clips.forEach(function (c) { need[c.src] = c.name; clips.push(c); }); });
        MX.reset(); MX.bump(mx);
        return (ms || []).reduce(function (p, x) {   // one after another: decoding is the heavy part
          var sid = x.key.slice(x.key.indexOf(':') + 1); if (!need[sid]) return p;
          return p.then(function () { return x.blob.arrayBuffer(); }).then(MX.decode).then(function (b) { MX.addSource(b, x.name, x.blob, sid); srcs[sid].stored = id; }, function () {});
        }, Promise.resolve()).then(function () {
          var lost = 0; clips.forEach(function (c) { if (!srcs[c.src] || !srcs[c.src].buf) { if (!c.failed) lost++; MX.failedSource(c.src, c.name); c.failed = true; c.pk = ''; } });
          if (lost === clips.length && clips.length) throw new Error('media');
          cur = { id: id, name: rec.name, created: rec.created, thumb: rec.thumb }; lastSig = rec.name + '\n' + rec.tracks;
          MX.reset(tracks); show(false);
          var fx = clips.filter(function (c) { return !c.failed && MX.chain(c); });   // the effects are rendered again
          return (fx.length ? MX.applyFx(fx, null, true) : Promise.resolve(true)).then(function (ok) {
            MX.busy(null); MX.hist.st = []; MX.hist.i = -1; MX.hist.push('Initialize');
            if (rec.ui && rec.ui.zoom) MX.zoomTo(rec.ui.zoom); else MX.zoomFit(); MX.setPlayhead((rec.ui && rec.ui.ph) || 0); MX.changed();
            loading = false; mark('Saved', 'ok'); clearTimeout(timer); timer = 0; if (!lost) prune(id);
            if (lost) MX.toast(lost + ' sound' + (lost > 1 ? 's' : '') + ' could not be opened', 'err');
          });
        });
      });
    }).catch(function (e) {
      loading = true; MX.reset(); loading = false; cur = null; MX.busy(null); show(true); render();
      note(e && e.message === 'media' ? 'The sounds of this project could not be read from this browser.' : 'This project could not be opened.');
    });
  };
  St.cur = function () { return cur; };

  // ── start screen: Your projects above New project (the look of the app's Projects list) ──
  var homeEl = h('<div class="mx-home" hidden><div class="mx-hin"><b class="mx-pt">Your projects</b><div class="mx-plist"></div><b class="mx-pt">New project</b>' +
    '<button class="mx-newp" data-new>' + mi('add') + '<span><b>New project</b><em>Start an empty mix, then add songs, sounds or your voice</em></span></button>' +
    '<span class="mx-hnote" data-note></span><span class="mx-keep">Projects are saved automatically and kept in this browser on this device.</span></div></div>');
  root.appendChild(homeEl);
  function note(t) { homeEl.querySelector('[data-note]').textContent = t; }
  function clock(ms) { var s = Math.round(ms / 1000); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
  function ago(t) {
    var s = Math.max(0, (Date.now() - t) / 1000), m = Math.floor(s / 60), hr = Math.floor(m / 60), d = Math.floor(hr / 24);
    if (m < 1) return 'Edited just now'; if (m < 60) return 'Edited ' + m + ' minute' + (m > 1 ? 's' : '') + ' ago'; if (hr < 24) return 'Edited ' + hr + ' hour' + (hr > 1 ? 's' : '') + ' ago';
    if (d === 1) return 'Edited yesterday'; if (d < 30) return 'Edited ' + d + ' days ago'; return 'Edited ' + new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function render() {
    return St.all().then(function (a) {
      homeEl.classList.toggle('has', !!a.length);
      homeEl.querySelector('.mx-plist').innerHTML = a.map(function (p) {
        return '<div class="mx-pcard" role="button" tabindex="0" data-id="' + esc(p.id) + '" aria-label="Open ' + esc(p.name) + '"><span class="mx-pthumb"' + (p.thumb ? ' style="background-image:url(' + p.thumb + ')"' : '') + '>' + (p.thumb ? '' : mi('graphic_eq')) + '</span>' +
          '<span class="mx-pinfo"><b>' + esc(p.name) + '</b><em>' + clock(p.dur || 0) + ' · ' + (p.n || 0) + (p.n === 1 ? ' clip' : ' clips') + ' · ' + ago(p.edited) + '</em></span><button class="mx-pmore" data-more aria-label="More" title="More">' + mi('more_horiz') + '</button></div>';
      }).join('');
      return a;
    });
  }
  St.render = render;
  function menu(id, btn) {
    var p = list.filter(function (x) { return x.id === id; })[0]; if (!p) return; var r = root.getBoundingClientRect(), b = btn.getBoundingClientRect(), k = r.width / (root.offsetWidth || 1) || 1;
    var back = h('<div class="mx-menuback"></div>'), m = h('<div class="mx-menu"></div>'); function close() { back.remove(); }
    [['Rename', function () {
      var save = function () { var v = root.querySelector('.mx-dlg input').value.trim(); MX.closeDlg(); if (v && v !== p.name) St.rename(id, v).then(render); };
      MX.dialog('<h3>Rename</h3><div class="inp txt"><input maxlength="60" aria-label="Project name" value="' + esc(p.name) + '"></div><div class="btns"><button class="mx-quiet" data-d="x">Cancel</button><button class="mx-prim sm" data-d="ok">Save</button></div>', { ok: save });
    }], ['Duplicate', function () { note(''); St.duplicate(id).then(render, function () { note('The browser has no room left for a copy.'); render(); }); }],
    ['Delete project', function () {
      MX.dialog('<h3>Delete project</h3><p>Delete "' + esc(p.name) + '"? It will be removed from this browser.</p><div class="btns"><button class="mx-quiet" data-d="x">Keep</button><button class="mx-prim sm red" data-d="ok">Delete</button></div>', { ok: function () { MX.closeDlg(); St.remove(id).then(render); } });
    }]].forEach(function (x) { var el = h('<button' + (x[0] === 'Delete project' ? ' class="red"' : '') + '>' + x[0] + '</button>'); el.addEventListener('click', function () { close(); x[1](); }); m.appendChild(el); });
    var esc2 = function (e) { if (e.key === 'Escape') close(); }; document.addEventListener('keydown', esc2); var close0 = close; close = function () { document.removeEventListener('keydown', esc2); close0(); };
    back.addEventListener('pointerdown', function (e) { if (e.target === back) close(); }); back.appendChild(m); root.appendChild(back);
    m.style.left = Math.max(8, Math.min((b.right - r.left) / k - m.offsetWidth, root.offsetWidth - m.offsetWidth - 8)) + 'px'; m.style.top = Math.min((b.bottom - r.top) / k + 4, root.offsetHeight - m.offsetHeight - 8) + 'px';
  }
  homeEl.addEventListener('click', function (e) {
    if (e.target.closest('[data-new]')) return St.fresh();
    var c = e.target.closest('.mx-pcard'); if (!c) return; var id = c.getAttribute('data-id'); if (e.target.closest('[data-more]')) menu(id, e.target.closest('[data-more]')); else St.open(id);
  });
  homeEl.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('mx-pcard')) { e.preventDefault(); St.open(e.target.getAttribute('data-id')); } });
  // the Saved mark: after Undo / Redo on a computer, at the start of the second row on a phone
  var top = root.querySelector('.mx-top'), brk = top.querySelector('.brk'); top.insertBefore(savedEl, brk.nextSibling);
  // with projects in the browser the page starts on the list; without any it starts in an empty mixer, as before
  replay().then(render).then(function (a) { if (a.length && !cur && !MX.count()) show(true); });
})();
