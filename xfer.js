// Sending a file to our server and getting a result file back, with real progress (fetch cannot report upload progress).
// Shared by every page that uploads: the AI tool pages (ai.js) and the web video editor's AI tools (ve/ai.js, ve/captions.js, ve/aitools.js).
// A progress state is { phase: 'up' | 'wait' | 'down', loaded, total } (bytes; total 0 = not known):
//   up   → "Uploading 3.1 / 7.0 MB · 44%"
//   wait → "Processing…" (the whole file is on the server, its answer is awaited)
//   down → "Downloading 2.0 / 5.1 MB · 39%"
(function () {
  'use strict';
  var MB = 1048576;
  function mb(n) { return (Math.max(0, n || 0) / MB).toFixed(1); }
  function frac(s) { return s && s.phase !== 'wait' && s.total > 0 ? Math.max(0, Math.min(1, s.loaded / s.total)) : null; }
  // The line for a state; short: the percent alone (or the size so far), for a small button.
  function label(s, short) {
    if (!s || s.phase === 'wait') return 'Processing…';
    var f = frac(s), pct = f == null ? '' : Math.round(f * 100) + '%';
    if (short) return pct || mb(s.loaded) + ' MB';
    var verb = s.phase === 'down' ? 'Downloading ' : 'Uploading ';
    return f == null ? verb + mb(s.loaded) + ' MB' : verb + mb(s.loaded) + ' / ' + mb(s.total) + ' MB · ' + pct;
  }
  function formBytes(form) {   // the size of the files in a form: the total shown before the browser reports the real one
    var n = 0; try { if (form && form.forEach) form.forEach(function (v) { if (v && typeof v === 'object' && v.size) n += v.size; }); } catch (e) {} return n;
  }
  // POST a form. o: { url, token (sent as Authorization: Bearer), form, onProgress(state), ctl }.
  // ctl gets abort() (stops the request at any time) and cancel() (stops it only while the file is still being sent → true;
  // false once the whole file is on the server or the answer is in: then the answer is awaited and used).
  // → { ok, status, j }; rejects { net: true, sent (the whole file had reached the server), aborted (stopped from here) }.
  function upload(o) {
    return new Promise(function (ok, no) {
      var x = new XMLHttpRequest(), sent = false, over = false, aborted = false, tell = o.onProgress || function () {}, total = formBytes(o.form);
      x.open('POST', o.url);
      if (o.token) x.setRequestHeader('Authorization', 'Bearer ' + o.token);
      x.upload.onprogress = function (e) { if (sent) return; if (e.lengthComputable && e.total) total = e.total; tell({ phase: 'up', loaded: e.loaded, total: total }); };
      x.upload.onload = function () { if (sent) return; sent = true; tell({ phase: 'up', loaded: total, total: total }); tell({ phase: 'wait' }); };
      x.onload = function () {
        over = true; if (!sent) { sent = true; tell({ phase: 'wait' }); }
        var j = {}; try { j = JSON.parse(x.responseText) || {}; } catch (e) {}
        ok({ ok: x.status >= 200 && x.status < 300, status: x.status, j: j });
      };
      x.onerror = x.onabort = x.ontimeout = function () { over = true; no({ net: true, sent: sent, aborted: aborted }); };
      if (o.ctl) {
        o.ctl.abort = function () { if (over) return; aborted = true; try { x.abort(); } catch (e) {} };
        o.ctl.cancel = function () { if (over || sent) return false; aborted = true; try { x.abort(); } catch (e) {} return true; };
      }
      tell({ phase: 'up', loaded: 0, total: total });
      x.send(o.form);
    });
  }
  // GET a result file (a public link on our server). → Blob; rejects an Error. onProgress gets 'down' states.
  function download(url, onProgress, ctl) {
    return new Promise(function (ok, no) {
      var x = new XMLHttpRequest(), tell = onProgress || function () {};
      x.open('GET', url); x.responseType = 'blob';
      x.onprogress = function (e) { tell({ phase: 'down', loaded: e.loaded, total: e.lengthComputable ? e.total : 0 }); };
      x.onload = function () { if (x.status >= 200 && x.status < 300 && x.response) ok(x.response); else no(new Error('get')); };
      x.onerror = x.onabort = x.ontimeout = function () { no(new Error('get')); };
      if (ctl) ctl.abort = function () { try { x.abort(); } catch (e) {} };
      tell({ phase: 'down', loaded: 0, total: 0 });
      x.send();
    });
  }
  window.vbXfer = { upload: upload, download: download, label: label, frac: frac };
})();
