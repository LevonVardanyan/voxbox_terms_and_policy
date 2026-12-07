// Projects are kept in the browser (IndexedDB): the project model, the media files themselves, a small picture,
// the name and the times. Saved shortly after every change and when the tab is hidden; Close returns to the list.
(function () {
  var VE = window.VE; if (!VE) return;
  var root = VE.root, st = VE.st, $ = VE.$, esc = VE.esc, h = VE.h, ic = VE.ic;
  var db = null, opening = null, cur = null, list = [], timer = 0, saving = null, dirty = false, loading = false, quota = false;
  var S = VE.store = {};

  // ── database ──
  function open() {
    if (db) return Promise.resolve(db);
    if (opening) return opening;
    return (opening = new Promise(function (ok, no) {
      var r, t = setTimeout(function () { opening = null; no(new Error('storage is busy')); }, 5000); try { r = indexedDB.open('voxbox-video-editor', 1); } catch (e) { opening = null; return no(e); }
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
  S.all = function () { return tx(['projects'], 'readonly', function (p) { return p.getAll(); }).then(function (a) { a = a || []; a.sort(function (x, y) { return y.edited - x.edited; }); list = a; return a; }, function () { list = []; return []; }); };

  // ── what a project uses ──
  function usedMedia() {   // media id -> 1 for everything the model points at (and the processed sounds of audio items)
    var P = VE.P, u = {};
    function ai(it) { if (VE.aiMedia) VE.aiMedia(it).forEach(function (id) { u[id] = 1; }); }   // the sounds the AI tools made for it (kept, so switching back costs nothing)
    P.clips.forEach(function (c) { u[c.mid] = 1; ai(c); }); P.overlays.forEach(function (t) { t.forEach(function (o) { u[o.mid] = 1; ai(o); }); });
    P.audio.forEach(function (t) { t.forEach(function (a) { u[a.mid] = 1; ai(a); if (a.apk && VE.aproc && VE.aproc[a.apk]) u[VE.aproc[a.apk]] = 1; }); });
    if (P.bg.img && P.bg.img.mid) u[P.bg.img.mid] = 1;
    return Object.keys(u).map(Number).filter(function (id) { return VE.media[id]; });
  }
  function thumb() {
    try { var cv = $('.ve-prev canvas'); if (!cv.width || root.getAttribute('data-state') !== 'editor') return null; var c = document.createElement('canvas'), k = 240 / Math.max(cv.width, cv.height); c.width = Math.max(2, Math.round(cv.width * k)); c.height = Math.max(2, Math.round(cv.height * k)); c.getContext('2d').drawImage(cv, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.72); } catch (e) { return null; }
  }
  function mark(t, cls) { var el = $('.ve-saved'); if (!el) return; el.textContent = t; el.className = 've-saved ' + (cls || ''); el.title = cls === 'bad' ? 'The browser has no room left for this project. Export your video before closing.' : 'Projects are kept in this browser on this device'; }

  // ── save ──
  function saveNow() {
    if (!cur || loading || VE.clipExporting) return Promise.resolve(); if (saving) { dirty = true; return saving; }
    clearTimeout(timer); timer = 0; dirty = false; var pid = cur.id, P = VE.P, ids = usedMedia(), mm = {}, puts = [];
    ids.forEach(function (id) { var m = VE.media[id]; if (!m.pk || m.pid !== pid) { m.pk = cur.nk++; m.pid = pid; m.stored = false; } mm[id] = m.pk; if (!m.stored) puts.push(m); });
    var proc = []; if (VE.aproc) Object.keys(VE.aproc).forEach(function (k) { var id = VE.aproc[k], src = +k.split('#')[0]; if (mm[id] && mm[src]) proc.push({ sig: k.slice(k.indexOf('#') + 1), src: mm[src], pk: mm[id] }); });
    var rec = { id: pid, name: cur.name, created: cur.created, edited: Date.now(), dur: VE.total(), thumb: (!st.playing && thumb()) || cur.thumb || null, P: VE.snap(), mm: mm, proc: proc, nk: cur.nk, ui: { hidden: st.hidden, amuted: st.amuted, pos: Math.round(st.pos), zoom: st.zoom }, n: P.clips.length,
      aiw: JSON.parse(JSON.stringify(VE.aiw || {})) };   // paid AI runs that are not settled yet (aitools.js): beside P, because P is what Undo puts back
    cur.thumb = rec.thumb; mark('Saving…');
    saving = puts.reduce(function (p, m) {   // one file per transaction: a big file does not hold the others back
      return p.then(function () { return tx(['media'], 'readwrite', function (s) { s.put({ key: pid + ':' + m.pk, blob: m.file, name: m.name, type: m.file.type, kind: m.kind, isRev: !!m.isRev }); }).then(function () { m.stored = true; }); });
    }, Promise.resolve()).then(function () { return tx(['projects'], 'readwrite', function (s) { s.put(rec); }); }).then(function () {
      saving = null; quota = false; mark('Saved', 'ok'); if (dirty) return saveNow();
    }, function (e) {
      saving = null; var full = e && (e.name === 'QuotaExceededError' || /quota/i.test(e.message || '')); mark('Not saved', 'bad');
      if (!quota) { quota = true; VE.toast(full ? 'The browser has no room left to keep this project' : 'This browser could not save the project'); }
    });
    return saving;
  }
  S.save = saveNow;
  function touch() { if (!cur || loading) return; clearTimeout(timer); timer = setTimeout(saveNow, 700); }
  function begin() {   // the first clip of a new project
    var n = 0; list.forEach(function (p) { var m = /^Project (\d+)$/.exec(p.name); if (m) n = Math.max(n, +m[1]); });
    cur = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: 'Project ' + (n + 1), created: Date.now(), nk: 1, thumb: null };
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {}); } catch (e) {}
  }
  ['change', 'hist'].forEach(function (n) { VE.on(n, function () { if (loading) return; if (!cur && VE.P.clips.length && root.getAttribute('data-state') === 'editor') begin(); touch(); }); });
  VE.on('painted', function () { if (cur && !cur.thumb && !timer) touch(); });   // the first picture of a new project
  document.addEventListener('visibilitychange', function () { if (document.hidden && cur) { VE.flush(); saveNow(); } });
  window.addEventListener('pagehide', function () { if (cur) { VE.flush(); saveNow(); } });

  // ── close / open ──
  function dropMedia() { Object.keys(VE.media).forEach(function (id) { var m = VE.media[id]; try { URL.revokeObjectURL(m.url); } catch (e) {} delete VE.media[id]; }); if (VE.aproc) Object.keys(VE.aproc).forEach(function (k) { delete VE.aproc[k]; }); }
  S.close = function (discard) {   // back to the list; nothing is lost
    VE.pause(); if (st.panelOpen) VE.closePanel(); if (st.slip) VE.panels.slipEnd(true); if (st.reorder) VE.tl.reorder(false); VE.closeSheet();
    var was = cur, p = discard || !cur ? Promise.resolve() : saveNow();
    return p.then(function () {
      cur = null; clearTimeout(timer); timer = 0; VE.reset(); VE.aiw = {}; st.hidden = { text: {}, overlay: {}, shape: {} }; st.amuted = {}; if (VE.pv.fitView) VE.pv.fitView(); VE.setState('picker'); dropMedia(); mark('');
      return discard && was ? S.remove(was.id) : null;
    }).then(render);
  };
  S.remove = function (id) { return tx(['projects', 'media'], 'readwrite', function (p, m) { p.delete(id); m.delete(range(id)); }); };
  S.rename = function (id, name) { return tx(['projects'], 'readwrite', function (p) { var r = p.get(id); r.onsuccess = function () { if (r.result) { r.result.name = name; p.put(r.result); } }; }); };
  S.duplicate = function (id) {
    var nid = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    return tx(['projects'], 'readonly', function (p) { return p.get(id); })
      .then(function (rec) { if (!rec) return; return tx(['media'], 'readonly', function (m) { return m.getAll(range(id)); }).then(function (ms) {
        var names = {}; list.forEach(function (x) { names[x.name] = 1; }); var nm = rec.name + ' copy', i = 2; while (names[nm]) nm = rec.name + ' copy ' + i++;
        rec = Object.assign({}, rec, { id: nid, name: nm, created: Date.now(), edited: Date.now(), aiw: {} });   // a waiting run belongs to the project it was started in
        return (ms || []).reduce(function (p, x) { return p.then(function () { return tx(['media'], 'readwrite', function (m) { m.put(Object.assign({}, x, { key: nid + x.key.slice(x.key.indexOf(':')) })); }); }); }, Promise.resolve()).then(function () { return tx(['projects'], 'readwrite', function (p) { p.put(rec); }); });
      }); });
  };
  S.open = function (id) {
    if (loading) return Promise.resolve(); loading = true; var note = $('.ve-picker [data-note]'); note.textContent = 'Opening…';
    return tx(['projects'], 'readonly', function (p) { return p.get(id); }).then(function (rec) {
      if (!rec) throw new Error('gone');
      return tx(['media'], 'readonly', function (m) { return m.getAll(range(id)); }).then(function (ms) {
        var byPk = {}, map = {}; (ms || []).forEach(function (x) { byPk[x.key.slice(x.key.indexOf(':') + 1)] = x; });
        return Promise.all(Object.keys(rec.mm).map(function (old) {
          var x = byPk[rec.mm[old]]; if (!x) return null;
          return VE.addMedia(new File([x.blob], x.name, { type: x.type || x.blob.type }), x.kind).then(function (m) { m.pk = rec.mm[old]; m.pid = id; m.stored = true; if (x.isRev) m.isRev = true; map[old] = m.id; }, function () {});
        })).then(function () {
          var P = JSON.parse(rec.P), lost = 0, ok = function (it) { if (map[it.mid]) { it.mid = map[it.mid]; if (it.ai && VE.aiRemap) VE.aiRemap(it, map); return true; } lost++; return false; };
          var pkToNew = {}; Object.keys(rec.mm).forEach(function (old) { if (map[old]) pkToNew[rec.mm[old]] = map[old]; });
          P.clips = P.clips.filter(ok); P.overlays = P.overlays.map(function (t) { return t.filter(ok); });
          (P.texts || []).forEach(function (tr) { tr.forEach(function (t) { VE.padFix(t.bgc); }); });   // saves made before the four padding sliders carried two values
          P.audio = P.audio.map(function (t) { return t.filter(function (a) {
            var sig = a.apk ? a.apk.slice(a.apk.indexOf('#') + 1) : null, oldSrc = a.mid; if (!ok(a)) return false;
            if (sig) { var pr = (rec.proc || []).filter(function (q) { return q.sig === sig && q.src === rec.mm[oldSrc]; })[0]; if (pr && pkToNew[pr.pk] && VE.aproc) { a.apk = a.mid + '#' + sig; VE.aproc[a.apk] = pkToNew[pr.pk]; VE.media[pkToNew[pr.pk]].isProc = true; } else delete a.apk; }
            return true; }); });
          if (P.bg.img && P.bg.img.mid) { if (map[P.bg.img.mid]) P.bg.img.mid = map[P.bg.img.mid]; else { P.bg.img = null; if (P.bg.type === 'image') P.bg.type = 'none'; } }
          if (!P.clips.length) throw new Error('media');
          VE.reset(); VE.P = P; VE.aiw = rec.aiw || {}; VE.prune(); cur = { id: id, name: rec.name, created: rec.created, nk: rec.nk || 1, thumb: rec.thumb };
          st.hidden = (rec.ui && rec.ui.hidden) || { text: {}, overlay: {}, shape: {} }; st.amuted = (rec.ui && rec.ui.amuted) || {};
          note.textContent = ''; VE.setState('editor'); loading = false; if (rec.ui && rec.ui.zoom) VE.tl.zoomTo(rec.ui.zoom); VE.changed(); VE.seek((rec.ui && rec.ui.pos) || 0, true); mark('Saved', 'ok'); clearTimeout(timer); timer = 0;
          if (lost) VE.toast(lost + ' item' + (lost > 1 ? 's' : '') + ' could not be opened');
          if (VE.aiResume) setTimeout(function () { VE.aiResume(true); }, 0);   // runs that were paid for and not settled when the project was closed
        });
      });
    }).catch(function (e) { loading = false; dropMedia(); note.textContent = e && e.message === 'media' ? 'The files of this project could not be read from this browser.' : 'This project could not be opened.'; });
  };
  S.cur = function () { return cur; };
  // A run of a project that is not the open one ended: its note goes straight into that project's record (rec = null removes it).
  S.patchAiw = function (pid, key, rec) {
    return tx(['projects'], 'readwrite', function (p) { var r = p.get(pid); r.onsuccess = function () { var x = r.result; if (!x) return; x.aiw = x.aiw || {}; if (rec) x.aiw[key] = rec; else delete x.aiw[key]; p.put(x); }; }).catch(function () {});
  };

  // ── start screen: Your projects above the New project card ──
  // (on a wide screen the projects sit as cards beside the New project column: ve.css)
  var pk = $('.ve-picker'), box = h('<div class="ve-projects" hidden><b class="ve-pt">Your projects</b><div class="ve-plist"></div></div>'), nph = h('<b class="ve-pt ve-nph" hidden>New project</b>');
  pk.insertBefore(box, pk.firstChild); pk.insertBefore(nph, $('.ve-drop'));
  var keep = h('<span class="ve-keep">Projects are saved automatically and kept in this browser on this device.</span>'); pk.appendChild(keep);
  function ago(t) {
    var s = Math.max(0, (Date.now() - t) / 1000), m = Math.floor(s / 60), hr = Math.floor(m / 60), d = Math.floor(hr / 24);
    if (m < 1) return 'Edited just now'; if (m < 60) return 'Edited ' + m + ' minute' + (m > 1 ? 's' : '') + ' ago'; if (hr < 24) return 'Edited ' + hr + ' hour' + (hr > 1 ? 's' : '') + ' ago';
    if (d === 1) return 'Edited yesterday'; if (d < 30) return 'Edited ' + d + ' days ago'; return 'Edited ' + new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function render() {
    return S.all().then(function (a) {
      box.hidden = nph.hidden = !a.length; pk.classList.toggle('has', !!a.length);
      box.querySelector('.ve-plist').innerHTML = a.map(function (p) {
        return '<div class="ve-pcard" role="button" tabindex="0" data-id="' + esc(p.id) + '" aria-label="Open ' + esc(p.name) + '"><span class="ve-pthumb"' + (p.thumb ? ' style="background-image:url(' + p.thumb + ')"' : '') + '>' + (p.thumb ? '' : ic('movie')) + '</span>' +
          '<span class="ve-pinfo"><b>' + esc(p.name) + '</b><em>' + VE.fmtClock(p.dur || 0) + ' · ' + ago(p.edited) + '</em></span><button class="ve-pmore" data-more aria-label="More" title="More">' + ic('more_horiz') + '</button></div>';
      }).join('');
    });
  }
  S.render = render;
  function menu(id, btn) {
    var p = list.filter(function (x) { return x.id === id; })[0]; if (!p) return; var r = root.getBoundingClientRect(), b = btn.getBoundingClientRect();
    var back = h('<div class="ve-menuback top"></div>'), m = h('<div class="ve-menu"></div>'); function close() { back.remove(); }
    [['Rename', function () {
      VE.dialog({ title: 'Rename', html: '<input class="ve-tin wide" maxlength="60" aria-label="Project name" value="' + esc(p.name) + '">', buttons: [{ t: 'Cancel' }, { t: 'Save', grad: 1, fn: function () { var v = $('.ve-dialog input').value.trim(); if (v && v !== p.name) S.rename(id, v).then(render); } }] });
      var inp = $('.ve-dialog input'); inp.focus(); inp.select(); inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { var bs = root.querySelectorAll('.ve-dialog .ve-btn'); bs[bs.length - 1].click(); } });
    }], ['Duplicate', function () { S.duplicate(id).then(render, function () { $('.ve-picker [data-note]').textContent = 'The browser has no room left for a copy.'; render(); }); }],
    ['Delete project', function () { VE.dialog({ title: 'Delete project', text: 'Delete "' + p.name + '"? It will be removed from this browser.', buttons: [{ t: 'Keep' }, { t: 'Delete', red: 1, fn: function () { S.remove(id).then(render); } }] }); }]].forEach(function (x) {
      var el = h('<button' + (x[0] === 'Delete project' ? ' class="red"' : '') + '>' + x[0] + '</button>'); el.addEventListener('click', function () { close(); x[1](); }); m.appendChild(el);
    });
    back.addEventListener('pointerdown', function (e) { if (e.target === back) close(); }); back.appendChild(m); root.appendChild(back);
    m.style.left = Math.max(8, Math.min(b.right - r.left - m.offsetWidth, r.width - m.offsetWidth - 8)) + 'px'; m.style.top = Math.min(b.bottom - r.top + 4, r.height - m.offsetHeight - 8) + 'px';
  }
  box.addEventListener('click', function (e) { var c = e.target.closest('.ve-pcard'); if (!c) return; var id = c.getAttribute('data-id'); if (e.target.closest('[data-more]')) menu(id, e.target.closest('[data-more]')); else S.open(id); });
  box.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('ve-pcard')) { e.preventDefault(); S.open(e.target.getAttribute('data-id')); } });
  // the Saved mark next to Undo / Redo
  var top = $('.ve-top'), sv = h('<span class="ve-saved" aria-live="polite"></span>'); top.insertBefore(sv, top.querySelector('.grow'));
  render();

  // ── "Open in Video editor" from the small online tools: /online/video-editor/#import ──
  // The tool leaves one file in IndexedDB vb_handoff / files / "import" ({name, type, blob}); it is read once, removed, and opened as a picked file would be.
  // A sound needs a picture to go with: with clips it becomes an audio item, otherwise it waits for the first clip.
  var pendingAudio = null;
  function takeHandoff() {
    return new Promise(function (ok) {
      var r; try { r = indexedDB.open('vb_handoff'); } catch (e) { return ok(null); }
      r.onupgradeneeded = function () { try { r.transaction.abort(); } catch (e) {} };   // no such database: nothing was handed over (and none is left behind)
      r.onerror = function () { ok(null); }; r.onblocked = function () { ok(null); };
      r.onsuccess = function () {
        var d = r.result; if (!d.objectStoreNames.contains('files')) { d.close(); return ok(null); }
        try {
          var t = d.transaction(['files'], 'readwrite'), os = t.objectStore('files'), g = os.get('import'), v = null;
          g.onsuccess = function () { v = g.result || null; if (v) os.delete('import'); };
          t.oncomplete = function () { d.close(); ok(v); }; t.onerror = t.onabort = function () { d.close(); ok(v); };
        } catch (e) { d.close(); ok(null); }
      };
    });
  }
  function importHandoff() {
    if (location.hash !== '#import') return;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    takeHandoff().then(function (v) {
      var note = $('.ve-picker [data-note]');
      if (!v || !v.blob) { note.textContent = 'The file from the tool was not found. Choose it again below.'; return; }
      var type = v.type || v.blob.type || '', f = new File([v.blob], v.name || 'file', { type: type });
      var isAudio = /^audio\//.test(type) || (!/^(video|image)\//.test(type) && /\.(mp3|wav|m4a|aac|ogg|oga|opus|flac|aif|aiff)$/i.test(f.name));
      var go = function () {
        if (isAudio) {
          if (VE.P.clips.length && root.getAttribute('data-state') === 'editor') return VE.addAudioFile(f);
          pendingAudio = f; note.textContent = 'Add a video or photo — "' + f.name + '" will be added as its sound.'; return;
        }
        if (!/^(video|image)\//.test(type)) { note.textContent = 'This file could not be opened. Try MP4, MOV, WebM, JPG or PNG.'; return; }
        return VE.openFiles([f]);
      };
      return go();   // with a project open the file joins it, as a picked file would
    });
  }
  VE.on('change', function () {
    if (!pendingAudio || !VE.P.clips.length || root.getAttribute('data-state') !== 'editor') return;
    var f = pendingAudio; pendingAudio = null; setTimeout(function () { VE.addAudioFile(f); }, 0);
  });
  S.importHandoff = importHandoff;
  window.addEventListener('hashchange', importHandoff); importHandoff();
})();
