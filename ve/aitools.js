// The credit-paid sound tools that run on our server (the app's new-look sheets):
//   Remove noise (ai_denoise_tool_sheet.dart → POST /api/denoise/process, charged by the server),
//   Isolate voice (voice_isolation_tool_sheet.dart → the 2-part split of /api/spleeter/process, async with progress and Stop),
//   Audio separator (audio_separator_tool_sheet.dart → the same route with 2 / 4 / 6 parts),
//   Text to speech, AI sound effect, AI music (nl_gen_sheet.dart + nl_create_audio_panels.dart + nl_voices.dart → /api/ai/tts|sfx|music, paid with a charge ticket).
// A cleaned or isolated sound takes the place of the item's own sound and every result is kept with the item, so going back
// to the original and on again never costs a second run. Only the part of the sound that is used is sent (and priced); what
// comes back is put into the full-length sound where it came from (the app's spliceProcessedIntoOriginal), so a clip that is
// trimmed wider later plays its earlier sound there, never silence.
// A paid run that is not settled (a job on the server, a result that could not be downloaded, a request whose answer did not
// arrive) is noted with the project (VE.aiw, saved by store.js) and picked up when the project is opened again.
// Left out: "Inspire me" for music (it needs /api/ai/text, which website callers may not use).
(function () {
  var VE = window.VE; if (!VE || !VE.pk || !VE.ai) return;
  var st = VE.st, h = VE.h, ic = VE.ic, esc = VE.esc, K = VE.pk, A = VE.ai, MB = 1048576;
  var PH = { prep: 'Getting the file ready', up: 'Uploading', work: 'Working on it', down: 'Downloading the result', fin: 'Finishing' };
  var BUSY = 'Another AI tool is working on this clip. You can use this one when it finishes.', APPLIED = 'Applied to the clip. Undo brings the original back.';
  var REUSE = 'Your earlier result for this clip is used again. No credits are taken.';
  var PREP_FAIL = 'Failed to prepare audio. The file may be corrupted or in an unsupported format. No credits were taken.';
  var GET_FAIL = 'The result was made, but it could not be downloaded. Write to us on the Support page and we will fix it.';
  var WAIT = 'Your result is ready, but it could not be downloaded.', WAIT_NOTE = 'It stays on the server for about an hour. Trying again takes no credits.';
  var WAIT_OTHER = 'Another AI tool has a result waiting for this clip. Open that tool to get it first.';
  var TOOL = { dn: 'Remove noise', vi: 'Isolate voice', sep: 'Audio separator' };
  function limitNote(min) { return 'Works on files up to ' + min + ' minutes. The price follows the length.'; }
  function tooLong(min) { return 'Audio longer than ' + min + ' min is not supported'; }
  function taken(r) { return r.status >= 500 ? ' If credits were taken, they were returned.' : ' No credits were taken.'; }

  // ── the model: it.ai = { chain: ['dn', 'kv' | 'rv'] (what is applied, in the order it was applied), m: { 'dn>kv': { mid, off, a, b } }
  //    (every sound that was made, by the chain that made it; off = where it starts in the item's first source, ms; a..b = the part
  //    the tool worked on), src (audio items: the media the item had before the first tool), s: { '<chain>|<parts>': [{ n, mid }] } (separator results) }.
  //    A clip or an overlay keeps its picture's media and plays the sound of its chain; an audio item's own media is switched.
  function key(chain) { return chain.join('>'); }
  function chainOf(it) { return (it.ai && it.ai.chain) || []; }
  function res(it, chain) { var r = it.ai && it.ai.m && chain.length ? it.ai.m[key(chain)] : null; return r && VE.media[r.mid] ? r : null; }
  VE.csound = function (it) { var r = res(it, chainOf(it)); return r ? { m: VE.media[r.mid], off: r.off } : null; };   // what a clip / overlay plays in place of its own sound
  VE.aiMedia = function (it) {
    var ai = it.ai, o = []; if (!ai) return o; if (ai.src != null) o.push(ai.src);
    Object.keys(ai.m || {}).forEach(function (k) { o.push(ai.m[k].mid); }); Object.keys(ai.s || {}).forEach(function (k) { ai.s[k].forEach(function (x) { o.push(x.mid); }); }); return o;
  };
  VE.aiRemap = function (it, map) {   // a project is opened: the media have new ids
    var ai = it.ai; if (ai.src != null) { if (!map[ai.src]) { delete it.ai; return; } ai.src = map[ai.src]; }
    Object.keys(ai.m || {}).forEach(function (k) { var r = ai.m[k]; if (map[r.mid]) r.mid = map[r.mid]; else delete ai.m[k]; });
    Object.keys(ai.s || {}).forEach(function (k) { ai.s[k] = ai.s[k].filter(function (x) { if (!map[x.mid]) return false; x.mid = map[x.mid]; return true; }); if (!ai.s[k].length) delete ai.s[k]; });
    if (ai.chain && ai.chain.length && !(ai.m || {})[key(ai.chain)]) ai.chain = [];
  };
  function curOff(it) { var r = res(it, chainOf(it)); return r ? r.off : 0; }
  function firstMid(type, it) { return type === 'audio' && it.ai && it.ai.src != null ? it.ai.src : it.mid; }   // the item's sound from before every tool
  // The part of the sound of chain `base` that the item uses: what a tool is given. off = where that part starts in the item's first source.
  function input(type, it, base) {
    var o0 = type === 'audio' ? curOff(it) : 0, r = res(it, base), m = r ? VE.media[r.mid] : VE.media[firstMid(type, it)], ob = r ? r.off : 0;
    var a = VE.clamp(it.a + o0 - ob, 0, m.dur), b = VE.clamp(it.b + o0 - ob, a, m.dur); return { mid: m.id, a: a, b: b, off: ob + a, sec: (b - a) / 1000 };
  }
  function change(fn) { if (st.panelOpen) { fn(); K.upd(true); VE.flush(); VE.emit('hist'); } else VE.act('AI sound', fn); }   // one undo step, inside or outside a panel
  // The item plays the sound of `chain` (add: sounds that were just made). → Promise<bool>
  function setChain(type, id, chain, add) {
    var f = VE.find(type, id); if (!f) return Promise.resolve(false); var it = f.it, r = chain.length ? ((add && add[key(chain)]) || res(it, chain)) : null; if (chain.length && !r) return Promise.resolve(false);
    var fx = type === 'audio' && it.afx ? VE.afxRender(r ? r.mid : it.ai.src, VE.afxOf(it)).catch(function () { return ''; }) : Promise.resolve('');   // an audio item's effects are put on the new sound
    return fx.then(function (pk) {
      var f2 = VE.find(type, id); if (!f2) return false; it = f2.it;
      change(function () {
        var ai = it.ai = it.ai || { chain: [], m: {} }; ai.m = ai.m || {}; if (type === 'audio' && ai.src == null) ai.src = it.mid;
        var o0 = curOff(it); if (add) Object.keys(add).forEach(function (k) { ai.m[k] = add[k]; });
        if (type === 'audio') {
          var m = VE.media[r ? r.mid : ai.src], o1 = r ? r.off : 0, a = it.a + o0 - o1, b = it.b + o0 - o1;
          it.mid = m.id; delete it.apk; it.a = VE.clamp(a, 0, Math.max(0, m.dur - 50)); it.b = VE.clamp(b, it.a + 50, Math.max(it.a + 50, m.dur)); VE.afxSet(it, null, pk);
        }
        ai.chain = chain.slice();
      });
      return true;
    });
  }
  // Taking one tool off: the others stay when their sound exists without it, otherwise the item goes back to the sound from before that tool.
  function without(it, chain, e) { var i = chain.indexOf(e); if (i < 0) return chain; var c = chain.slice(0, i).concat(chain.slice(i + 1)); return !c.length || res(it, c) ? c : chain.slice(0, i); }

  // ── files for the server and from it ──
  function loadLame() { return new Promise(function (ok, no) { if (window.lamejs) return ok(); var s = document.createElement('script'); s.src = '/vendor/lame.min.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }
  function i16(f) { var o = new Int16Array(f.length); for (var i = 0; i < f.length; i++) { var v = Math.max(-1, Math.min(1, f[i])); o[i] = v < 0 ? v * 32768 : v * 32767; } return o; }
  function mp3(src) {   // long stereo sound: WAV would be over the server's 100 MB, so MP3 as the app sends
    return Promise.all([VE.abuf(src.mid), loadLame()]).then(function (x) {
      var buf = x[0], sr = buf.sampleRate, i0 = Math.round(src.a / 1000 * sr), i1 = Math.min(buf.length, Math.round(src.b / 1000 * sr)), enc = new window.lamejs.Mp3Encoder(2, sr, 160), out = [], pos = i0, step = 1152 * 40;
      return new Promise(function (ok) { (function go() {
        var end = Math.min(i1, pos + step), d = enc.encodeBuffer(i16(buf.getChannelData(0).subarray(pos, end)), i16(buf.getChannelData(1).subarray(pos, end))); if (d.length) out.push(new Uint8Array(d)); pos = end;
        if (pos < i1) setTimeout(go, 0); else { var f = enc.flush(); if (f.length) out.push(new Uint8Array(f)); ok(new Blob(out, { type: 'audio/mpeg' })); }
      })(); });
    });
  }
  function fileFor(src, mono) {   // → { blob, name }
    if (src.sec < 0.05) return Promise.reject(new Error('empty'));
    if (src.sec * 44100 * (mono ? 2 : 4) <= 95 * MB) return A.cut(src, 44100, mono ? 1 : 2).then(function (b) { return { blob: b, name: 'sound.wav' }; });
    return mp3(src).then(function (b) { return { blob: b, name: 'sound.mp3' }; });
  }
  function fetchSound(url, name, onProgress) {   // a result file → a media of the project
    var u = /^https?:/.test(url) ? url : A.api + (String(url)[0] === '/' ? '' : '/') + url, ext = (String(url).split('?')[0].match(/\.(mp3|wav|m4a|flac|ogg)$/i) || ['.wav'])[0];
    return A.fetchBlob(u, onProgress).then(function (b) { return VE.addBlobMedia(b, name + ext, 'audio'); });
  }
  // The download of several result files as one line: "Downloading 2.0 / 5.1 MB · 39%" (the total once every file has told its size).
  function downLine(w, n) {
    var got = [], tot = [];
    return function (i) { return function (s) {
      got[i] = s.loaded; tot[i] = s.total; var L = 0, T = 0;
      for (var k = 0; k < n; k++) { L += got[k] || 0; T = T >= 0 && tot[k] > 0 ? T + tot[k] : -1; }
      A.show(w, { phase: 'down', loaded: L, total: T > 0 ? T : 0 }, '');
    }; };
  }
  function dropMedia(m) { try { URL.revokeObjectURL(m.url); } catch (e) {} delete VE.media[m.id]; }
  // The app's spliceProcessedIntoOriginal: the tool was given only the part a..b (ms) of the sound `baseMid`; what came back (`got`) is put
  // into a copy of the whole sound at that place, with a 5 ms blend at both joins. The sound keeps its length, so the item's trims still fit
  // and a wider trim plays the sound from before the tool. → Promise<{ m, whole }> (whole: the tool had the whole sound and gave it back at the same length, nothing to splice)
  function splice(baseMid, a, b, got, name) {
    var base = VE.media[baseMid]; if (!base || (a <= 30 && b >= base.dur - 30 && Math.abs(got.dur - (b - a)) <= 150)) return Promise.resolve({ m: got, whole: true });   // the whole sound came back at its own length
    return VE.abuf(baseMid).then(function (bb) { return VE.abuf(got.id).then(function (rb) {
      var n = bb.length, sr = bb.sampleRate, i0 = Math.min(n, Math.max(0, Math.round(a / 1000 * sr))), rn = Math.min(rb.length, Math.round(b / 1000 * sr) - i0, n - i0), F = Math.min(220, rn >> 1), big = n * 4 > 120 * MB;
      var BL = bb.getChannelData(0), BR = bb.getChannelData(1), RL = rb.getChannelData(0), RR = rb.getChannelData(rb.numberOfChannels > 1 ? 1 : 0);
      function part(pos, end) {   // → [left, right] of the spliced sound, 16-bit
        var l = new Int16Array(end - pos), r = new Int16Array(end - pos);
        for (var i = pos; i < end; i++) {
          var x = BL[i], y = BR[i], j = i - i0;
          if (j >= 0 && j < rn) { var w = 1; if (i0 > 0 && j < F) w = j / F; if (i0 + rn < n && rn - 1 - j < F) w = Math.min(w, (rn - 1 - j) / F); x = x * (1 - w) + RL[j] * w; y = y * (1 - w) + RR[j] * w; }
          x = x > 1 ? 1 : x < -1 ? -1 : x; y = y > 1 ? 1 : y < -1 ? -1 : y; l[i - pos] = x < 0 ? x * 32768 : x * 32767; r[i - pos] = y < 0 ? y * 32768 : y * 32767;
        }
        return [l, r];
      }
      if (!big) {   // 16-bit WAV, as the app keeps it
        var hd = new DataView(new ArrayBuffer(44)), out = [hd], pos = 0, W = function (o, s) { for (var i = 0; i < s.length; i++) hd.setUint8(o + i, s.charCodeAt(i)); };
        W(0, 'RIFF'); hd.setUint32(4, 36 + n * 4, true); W(8, 'WAVEfmt '); hd.setUint32(16, 16, true); hd.setUint16(20, 1, true); hd.setUint16(22, 2, true); hd.setUint32(24, sr, true); hd.setUint32(28, sr * 4, true); hd.setUint16(32, 4, true); hd.setUint16(34, 16, true); W(36, 'data'); hd.setUint32(40, n * 4, true);
        while (pos < n) { var end = Math.min(n, pos + 441000), p = part(pos, end), x = new Int16Array((end - pos) * 2); for (var k = 0; k < end - pos; k++) { x[2 * k] = p[0][k]; x[2 * k + 1] = p[1][k]; } out.push(x); pos = end; }
        return { blob: new Blob(out, { type: 'audio/wav' }), ext: '.wav' };
      }
      return loadLame().then(function () { return new Promise(function (ok) {   // a very long sound: MP3, or the project would not fit in the browser
        var enc = new window.lamejs.Mp3Encoder(2, sr, 160), out = [], pos = 0, turn = 0;
        (function go() {
          var end = Math.min(n, pos + 1152 * 40), p = part(pos, end), d = enc.encodeBuffer(p[0], p[1]); if (d.length) out.push(new Uint8Array(d)); pos = end;
          if (pos < n) { if (++turn % 20) go(); else setTimeout(go, 0); } else { var f = enc.flush(); if (f.length) out.push(new Uint8Array(f)); ok({ blob: new Blob(out, { type: 'audio/mpeg' }), ext: '.mp3' }); }
        })();
      }); });
    }); }).then(function (o) { return VE.addBlobMedia(o.blob, name + o.ext, 'audio'); }).then(function (m) { dropMedia(got); return { m: m, whole: false }; });
  }

  // ── paid runs that are not settled: VE.aiw = { 'i<item id>': { tool: 'dn' | 'vi' | 'sep', type, base, a, b, off, mode, parts, sk, uid, t,
  //    run (the one long request of Remove noise is on its way) | jobId (the split job on the server) | urls: [{ k, n, url }] (the result
  //    files, charged for, not downloaded yet), tries }, 'g<request id>': { kind, rid, cid, body, at, uid, t } (Text to speech / sound effect / music) }.
  //    It is saved with the project, beside VE.P: P is what Undo puts back, and an undo must not drop a paid result.
  VE.aiw = VE.aiw || {};
  function pidNow() { var c = VE.store && VE.store.cur && VE.store.cur(); return c ? c.id : ''; }
  function wkey(id) { return 'i' + id; }
  function wget(id) { return (VE.aiw || {})[wkey(id)] || null; }
  function wput(pid, k, rec) {   // into the open project, or straight into the saved record of the project the run belongs to
    if (pid === pidNow()) { if (rec) VE.aiw[k] = rec; else delete VE.aiw[k]; try { if (VE.store) VE.store.save(); } catch (e) {} }
    else if (pid && VE.store && VE.store.patchAiw) VE.store.patchAiw(pid, k, rec);
  }
  function uid() { return A.user ? A.user.uid : ''; }
  // The page is going away: its requests are cut off by the browser, which is not a failed run — the notes stay as they are and nothing is refunded from here.
  var leaving = false; window.addEventListener('pagehide', function () { leaving = true; }); window.addEventListener('pageshow', function () { leaving = false; });

  // ── runs: one at a time per item; a run goes on when its panel (or its project) is closed and its result is applied when it arrives ──
  var jobs = {}, live = null;   // jobs: by project + item; live: repaints the open tool panel
  function refresh() { if (live) live(); }
  function jobOf(id) { return jobs[pidNow() + ':' + id]; }
  function newJob(id, tool) {
    var w = A.work({}); w.el.querySelector('.keep').textContent = 'You can close this panel. Keep this page open: we will tell you when it is ready.';
    var j = { tool: tool, work: w, ctl: {}, pid: pidNow(), id: id }; j.key = j.pid + ':' + id; jobs[j.key] = j; VE.pause(); w.say(PH.prep + '…'); refresh(); return j;
  }
  function endJob(j) { if (jobs[j.key] === j) delete jobs[j.key]; }
  function failed(job, e) {
    endJob(job); refresh(); e = e || {}; A.balance(); if (job.pid !== pidNow()) return;
    if (e.kind === 'need') return A.needCredits(e.cost || 1);
    if (e.kind === 'cancel') return VE.toast('Stopped. ' + (e.msg || ''));
    A.fail('It did not work', e.msg || 'Something went wrong on our side.');
  }
  function pct(text, p) { return text + ' · ' + Math.round(VE.clamp(p, 0, 1) * 100) + '%'; }
  // The upload of a run that the server charges itself: "Uploading 3.1 / 7.0 MB · 44%", then "Processing…". Cancel is offered while the
  // file is still being sent (the server has charged nothing yet); once it is all there the answer is awaited and used.
  function send(path, fd, job) {
    var w = job.work, ctl = job.ctl;
    w.cancel(function () { if (!ctl.cancel || !ctl.cancel()) w.cancel(null); });
    return A.upload(path, fd, function (s) {
      if (s.phase === 'wait') w.cancel(null);
      A.show(w, s, s.phase === 'wait' ? 'This can take a minute or two.' : '');
    }, ctl).then(function (r) { w.cancel(null); return r; }, function (e) {
      w.cancel(null);
      if (e && e.aborted && !e.sent) throw { kind: 'cancel', msg: 'No credits were taken.' };
      throw { kind: 'fail', msg: e && e.sent ? 'The connection dropped before the result arrived. Check your credits: if they went down, the run finished but the result did not reach you. Write to us on the Support page.' : 'The connection dropped while sending the file. No credits were taken. Try again.' };
    });
  }
  // POST /api/spleeter/process (multipart: audio, stems, engine=demucs, async=true, deviceId, platform, clientRequestId) → { jobId }.
  // The job id is noted with the project the moment it is known: the job goes on without this page.
  function submit(file, parts, job, rec) {
    var fd = new FormData(), w = job.work; fd.append('stems', String(parts)); fd.append('engine', 'demucs'); fd.append('async', 'true'); fd.append('deviceId', A.wallet); fd.append('platform', 'web');
    fd.append('clientRequestId', A.uuid()); fd.append('audio', file.blob, file.name);
    return send('/api/spleeter/process', fd, job).then(function (r) {
      if (r.status === 402) { A.setCredits(r.j); throw { kind: 'need', cost: r.j.cost }; }
      if (!r.ok || !r.j.jobId) throw { kind: 'fail', msg: A.why(r) + taken(r) };
      job.jobId = rec.jobId = r.j.jobId; wput(job.pid, wkey(job.id), rec); A.balance(); w.say(pct(PH.work, 0.1), ''); w.bar(0.1); refresh();
    });
  }
  // GET /api/spleeter/progress/:id → { status, progress, phase, result: { files: [{ name, url }] } | error } (the server keeps a note of a finished
  // job, lib/separator_jobs.js, so this also answers for a job that ended while the page was closed); POST /api/spleeter/cancel/:id.
  // → Promise<files>; rejects { kind: 'cancel' | 'fail', msg, keep (the job may still finish: its note stays) }
  function poll(job) {
    var w = job.work, path = '/api/spleeter/progress/' + encodeURIComponent(job.jobId), miss = 0, over = false;
    return new Promise(function (ok, no) {
      function end(j) {
        var f = j.status === 'completed' ? ((j.result || {}).files || []).filter(function (x) { return x && x.url; }) : null;
        if (f) { over = true; if (f.length) ok(f); else no({ kind: 'fail', msg: 'Something went wrong on our side. If credits were taken, they were returned.' }); return true; }
        if (j.status === 'failed') { over = true; no({ kind: 'fail', msg: 'It did not work this time. Your credits were returned.' }); return true; }
        if (j.status === 'cancelled') { over = true; no({ kind: 'cancel', msg: 'Your credits were returned.' }); return true; }
        if (j.status === 'unknown') { over = true; no({ kind: 'fail', msg: 'The server no longer has this run. If you got no result, your credits were returned.' }); return true; }
        return false;
      }
      job.stop = function () {   // the server returns the credits unless the run already finished (then its result is used)
        if (over || job.halt) return; job.halt = true; w.say('Stopping…', ''); refresh();
        A.ask('/api/spleeter/cancel/' + encodeURIComponent(job.jobId), { method: 'POST', json: {} }).then(function (c) { return A.ask(path).then(function (r) { r.stopped = c.ok && c.j.status === 'cancelled'; return r; }); }).then(function (r) {
          if (r.ok && r.j.status === 'completed') return end(r.j);
          if (r.stopped) { over = true; return no({ kind: 'cancel', msg: 'Your credits were returned.' }); }
          if (r.ok && end(r.j)) return;
          job.halt = false; w.say(PH.work + '…', 'We could not stop it. It is still working.'); refresh(); loop();
        }, function () { job.halt = false; w.say(PH.work + '…', 'No connection. It is still working.'); refresh(); loop(); });
      };
      function loop() {
        if (job.halt || over) return;
        A.ask(path).then(function (r) {
          if (job.halt || over) return;
          if (r.status === 401) { over = true; return no({ kind: 'fail', keep: true, msg: 'Your sign-in has expired. Sign in again on the Account page, then open this project: your run keeps going.' }); }
          if (!r.ok) return setTimeout(loop, 3000);
          miss = 0; if (end(r.j)) return;
          var p = VE.clamp((+r.j.progress || 0) / 100, 0.1, 1); w.say(pct(p < 0.85 ? PH.work : PH.down, p), ''); w.bar(p); setTimeout(loop, 1500);
        }, function () { if (job.halt || over) return; miss++; w.say(PH.work + '…', 'Connection lost. Trying again…'); setTimeout(loop, Math.min(8000, 2000 + miss * 500)); });
      }
      loop();
    });
  }
  var STEM = { vocals: 'Vocals', no_vocals: 'Music', drums: 'Drums', bass: 'Bass', guitar: 'Guitar', piano: 'Piano', other: 'Other' }, STEM_ORDER = ['vocals', 'drums', 'bass', 'guitar', 'piano', 'no_vocals', 'other'];
  function stemKind(name) { var l = String(name).toLowerCase(); return /no_vocal|accompaniment|music/.test(l) ? 'rv' : /vocal/.test(l) ? 'kv' : ''; }
  // The job ended with its files: they are charged for, so their links are noted before anything is downloaded.
  function gotFiles(job, rec, files) {
    var urls;
    if (rec.tool === 'vi') {
      var by = {}; files.forEach(function (f) { var k = stemKind(f.name); if (k && !by[k]) by[k] = f; }); if (!by[rec.mode]) throw { kind: 'fail', msg: GET_FAIL };
      urls = ['kv', 'rv'].filter(function (k) { return by[k]; }).map(function (k) { return { k: k, n: VI[k][1], url: by[k].url }; });
    } else urls = files.map(function (f) { var k = String(f.name || '').replace(/\.[^.]+$/, '').toLowerCase(); return { k: k, n: STEM[k] || k, url: f.url }; }).sort(function (x, y) { return (STEM_ORDER.indexOf(x.k) + 99) % 99 - (STEM_ORDER.indexOf(y.k) + 99) % 99; });
    rec.urls = urls; delete rec.jobId; wput(job.pid, wkey(job.id), rec);
    if (job.pid !== pidNow()) return endJob(job);   // its project is closed: the links wait in the project
    return collect(rec.type, job.id);
  }
  function startSplit(job, rec, src, parts) {   // file → job → files → the project
    fileFor(src, false).then(null, function () { throw { kind: 'fail', msg: PREP_FAIL }; }).then(function (f) { return submit(f, parts, job, rec); }).then(function () { return poll(job); })
      .then(function (files) { return gotFiles(job, rec, files); }).catch(function (e) { if (leaving) return; if (!rec.urls && !(e && e.keep)) wput(job.pid, wkey(job.id), null); failed(job, e); });
  }
  function attach(id, rec) {   // a job that was started before this page was opened
    var job = newJob(id, rec.tool); job.mode = rec.mode; job.parts = rec.parts; job.jobId = rec.jobId; job.work.say(pct(PH.work, 0.1), 'This was started earlier. We are picking it up.'); job.work.bar(0.1); refresh();
    poll(job).then(function (files) { return gotFiles(job, rec, files); }).catch(function (e) { if (leaving) return; if (!rec.urls && !(e && e.keep)) wput(job.pid, wkey(job.id), null); failed(job, e); });
  }
  // The noted result files of an item → downloaded, put into the item's sound, applied. Nothing is asked from the server but the files,
  // so no credits are taken however often this runs. A failed download leaves the note (and the panel offers "Try again"). → Promise (never rejects)
  function collect(type, id) {
    var pid = pidNow(), k = wkey(id), rec = wget(id), old = jobOf(id); if (!rec || !rec.urls) return Promise.resolve();
    var f = VE.find(rec.type, id); if (!f) { wput(pid, k, null); if (old) endJob(old); refresh(); return Promise.resolve(); }
    var job = old || newJob(id, rec.tool), w = job.work; job.jobId = null; job.stop = null; job.mode = rec.mode; if (rec.parts) job.parts = rec.parts; w.bar(null); w.say(PH.down + '…', ''); refresh();
    var it = f.it, br = res(it, rec.base), bm = br ? br.mid : firstMid(rec.type, it), lost = rec.base.length && !br;   // lost: the sound it was made from is gone — the result is used as it is
    var dl = downLine(w, rec.urls.length);
    return Promise.all(rec.urls.map(function (u, i) {
      return fetchSound(u.url, u.n || TOOL[rec.tool], dl(i)).then(function (m) {
        if (rec.tool === 'sep' || lost) return { u: u, m: m, off: rec.off };
        return splice(bm, rec.a, rec.b, m, u.n || TOOL[rec.tool]).then(function (x) { return { u: u, m: x.m, off: x.whole ? rec.off : rec.off - rec.a }; });
      }, function (e) { if (rec.tool === 'vi' && u.k !== rec.mode) return null; throw e; });   // the other half of Isolate voice is a bonus
    })).then(function (got) {
      if (pid !== pidNow()) return endJob(job);
      var f2 = VE.find(rec.type, id), fin = function (msg) { wput(pid, k, null); endJob(job); refresh(); if (msg) VE.toast(msg); };
      if (!f2) return fin(''); w.say(PH.fin + '…', '');
      if (rec.tool === 'sep') {
        change(function () { var ai = f2.it.ai = f2.it.ai || { chain: [], m: {} }; if (ai.src == null) ai.src = f2.it.mid; (ai.s = ai.s || {})[rec.sk] = got.map(function (x) { return { n: x.u.n, mid: x.m.id }; }); });
        return fin('Audio separation is ready!');
      }
      var add = {}; got.forEach(function (x) { if (x) add[key(rec.base.concat([x.u.k]))] = { mid: x.m.id, off: x.off, a: rec.a, b: rec.b }; });
      return setChain(rec.type, id, rec.base.concat([rec.tool === 'dn' ? 'dn' : rec.mode]), add).then(function (ok) { fin(ok ? APPLIED : ''); });
    }).catch(function () {
      if (leaving) return; endJob(job); if (pid !== pidNow()) return; rec.tries = (rec.tries || 0) + 1; auto[pid + k] = 1; wput(pid, k, rec); refresh();
      if (!live) VE.toast('A result is ready but could not be downloaded. Open ' + TOOL[rec.tool] + ' on the clip to try again.');
    });
  }
  function stopBtn(job) {   // Stop is offered only while the server run can really be cancelled
    var b = h('<button class="ve-btn wide" data-ai="stop"' + (job.halt ? ' disabled' : '') + '>Stop</button>');
    b.addEventListener('click', function () { VE.dialog({ title: 'Stop this?', text: 'The work stops and your credits are returned.', buttons: [{ t: 'Keep waiting' }, { t: 'Stop', red: 1, fn: function () { if (job.stop) job.stop(); } }] }); });
    return b;
  }

  // ── sheet pieces (nl_ai_tool_parts.dart) ──
  function card(icon, text) { return h('<div class="ve-aicard">' + ic(icon) + '<span>' + esc(text) + '</span></div>'); }
  function option(o) {   // { k, icon, title, sub, on, cost, done }
    return h('<button class="ve-aiopt' + (o.on ? ' on' : '') + '" data-opt="' + o.k + '">' + ic(o.icon) + '<span><b>' + esc(o.title) + '</b><em>' + esc(o.sub) + '</em></span>' +
      (o.done ? '<i class="done">Done</i>' : '') + (o.cost != null ? '<i class="cost" data-cost>' + A.GEM + o.cost + '</i>' : '') + '</button>');
  }
  function plainBtn(label, attr, off) { return h('<button class="ve-btn grad wide" data-ai="' + attr + '"' + (off ? ' disabled' : '') + '>' + esc(label) + '</button>'); }
  function note(t) { return h('<p class="ve-info center dim">' + esc(t) + '</p>'); }
  function target(types) {
    var s = VE.sel(); if (!s || types.indexOf(s.type) < 0) return null;
    if (s.type !== 'audio' && VE.noAudio(s.it)) { VE.toast('No audio attached to this clip'); return null; } return s;
  }
  function panel(o, body) {   // a tool panel that repaints on account changes and on the progress of its run
    var el = null, rep = function () { if (el && st.panelOpen) K.panels.reopen(); };
    live = rep; A.on(rep);
    K.open(Object.assign(o, { onClose: function () { A.off(rep); if (live === rep) live = null; el = null; if (o.closed) o.closed(); }, body: function (b) { el = b; b.innerHTML = ''; b.classList.add('ve-aip'); body(b); } }));
    return rep;
  }
  // What a tool panel shows in place of its run button while the item has an unsettled run. → true when it showed something
  function unsettled(b, type, id, tool) {
    var rec = wget(id); if (!rec) return false;
    if (rec.tool !== tool) { b.appendChild(card('hourglass_top', rec.urls ? WAIT_OTHER : BUSY)); return true; }
    if (!rec.urls) {   // a job on the server from before; it is picked up as soon as the account is there
      b.appendChild(card('cloud_sync', 'This was started earlier and is still with the server.')); b.appendChild(A.runRow({ label: 'Get the result', cost: null, run: function () { auto = {}; VE.aiResume(); } })); return true;
    }
    b.appendChild(h('<div class="ve-aicard" data-ai="waiting">' + ic('cloud_download') + '<span>' + esc(WAIT) + '</span></div>')); b.appendChild(note(WAIT_NOTE));
    var tb = plainBtn('Try again', 'retry'); tb.addEventListener('click', function () { collect(type, id); }); b.appendChild(tb);
    if (rec.tries > 1) {
      var fb = h('<button class="ve-btn wide" data-ai="forget">Forget this result</button>');
      fb.addEventListener('click', function () { VE.dialog({ title: 'Forget this result?', text: 'The result that was made for this clip is given up. The credits for it are not returned.', buttons: [{ t: 'Keep it' }, { t: 'Forget', red: 1, fn: function () { wput(pidNow(), wkey(id), null); refresh(); } }] }); });
      b.appendChild(fb);
    }
    return true;
  }

  // ── Remove noise ──
  K.panels.denoise = function () {
    var s = target(['clip', 'overlay', 'audio']); if (!s) return; var type = s.type, id = s.it.id, rep;
    function item() { var f = VE.find(type, id); return f ? f.it : s.it; }
    function isOn() { return chainOf(item()).indexOf('dn') >= 0; }
    function saved() { var it = item(); return !isOn() && !!res(it, chainOf(it).concat(['dn'])); }
    function turn(on) {   // the switch: the original back, or the saved result on again — nothing is sent, nothing is charged
      var it = item(), ch = chainOf(it); VE.pause();
      setChain(type, id, on ? ch.concat(['dn']) : without(it, ch, 'dn')).then(function (ok) { if (ok && on) VE.toast(APPLIED); rep(); });
    }
    function run() {
      var it = item(), base = chainOf(it).slice(), src = input(type, it, base), cost = A.price.denoise(src.sec), job = newJob(id, 'dn'), k = wkey(id);
      var rec = { tool: 'dn', type: type, base: base, a: src.a, b: src.b, off: src.off, uid: uid(), t: Date.now() };
      fileFor(src, true).then(null, function () { throw { kind: 'fail', msg: PREP_FAIL }; }).then(function (f) {
        var fd = new FormData(); fd.append('deviceId', A.wallet); fd.append('platform', 'web'); fd.append('audio', f.blob, f.name);   // → { files: [{ name, url }] }; one long request
        wput(job.pid, k, Object.assign({ run: 1 }, rec));   // the server has no way to ask for this run again: a page that closes now is told so when it opens next
        return send('/api/denoise/process', fd, job);
      }).then(function (r) {
        if (r.status === 402) { A.setCredits(r.j); throw { kind: 'need', cost: r.j.cost || cost }; }
        var f = r.ok && r.j.files && r.j.files[0];
        if (!f || !f.url) throw { kind: 'fail', msg: (r.ok ? 'Something went wrong on our side.' : A.why(r)) + taken(r.ok ? { status: 500 } : r) };
        rec.urls = [{ k: 'dn', n: 'Remove noise', url: f.url }]; wput(job.pid, k, rec); A.balance();   // charged: the link is kept until the file is in the project
        if (job.pid !== pidNow()) return endJob(job);
        return collect(type, id);
      }).catch(function (e) { if (leaving) return; if (!rec.urls) wput(job.pid, k, null); failed(job, e); });
    }
    rep = panel({ title: 'Remove noise', name: 'Remove noise', hint: 'Removes hiss, hum and room noise from this clip. Best for speech, not music.',
      sw: function () { return !jobOf(id) && !wget(id) && (isOn() || saved()) ? { on: isOn(), set: turn } : null; } }, function (b) {
      var it = item(), job = jobOf(id), src = input(type, it, chainOf(it));
      if (job && job.tool === 'dn') return b.appendChild(job.work.el);
      if (job) return b.appendChild(card('hourglass_top', BUSY));
      if (unsettled(b, type, id, 'dn')) return;
      if (isOn()) {
        b.appendChild(h('<p class="ve-aiget" data-ai="on">' + ic('check_circle') + '<span>Noise is cleaned on this clip</span></p>'));
        var rb = h('<button class="ve-btn wide" data-ai="restore">Bring back the original</button>'); rb.addEventListener('click', function () { turn(false); }); b.appendChild(rb); return;
      }
      if (saved()) { b.appendChild(note(REUSE)); var ab = plainBtn('Clean it', 'reapply'); ab.addEventListener('click', function () { turn(true); }); b.appendChild(ab); return; }
      if (src.sec > 600) return b.appendChild(card('info', tooLong(10)));
      b.appendChild(note(limitNote(10)));
      b.appendChild(A.runRow({ label: 'Clean it', cost: A.price.denoise(src.sec), note: VE.fmtDur(src.sec * 1000) + ' of sound', run: run }));
    });
  };

  // ── Isolate voice: the voice alone, or everything but the voice; both parts come from one run and both are kept ──
  var VI = { kv: ['mic', 'Isolate voice', 'Keeps the voice, removes music and background'], rv: ['mic_off', 'Remove vocals', 'Keeps the music, removes the voice'], none: ['undo', 'Original', 'The clip\'s sound as it was'] };
  K.panels.isolate = function () {
    var s = target(['clip', 'overlay', 'audio']); if (!s) return; var type = s.type, id = s.it.id, pick = null, rep;
    function item() { var f = VE.find(type, id); return f ? f.it : s.it; }
    function applied() { var ch = chainOf(item()); return ch.indexOf('kv') >= 0 ? 'kv' : ch.indexOf('rv') >= 0 ? 'rv' : 'none'; }
    function plan(mode) {   // → { chain } when its sound exists already, { base } when a run is needed
      var it = item(), ch = chainOf(it), i = Math.max(ch.indexOf('kv'), ch.indexOf('rv'));
      if (mode === 'none') return { chain: i < 0 ? ch : without(it, ch, ch[i]) };
      if (i < 0) { var c = ch.concat([mode]); return res(it, c) ? { chain: c } : { base: ch }; }
      var c1 = ch.slice(); c1[i] = mode; if (res(it, c1)) return { chain: c1 };
      var c2 = ch.slice(0, i).concat([mode]); return res(it, c2) ? { chain: c2 } : { base: ch.slice(0, i) };
    }
    function run(mode) {
      var it = item(), base = plan(mode).base, src = input(type, it, base), job = newJob(id, 'vi'); job.mode = mode; pick = null;
      startSplit(job, { tool: 'vi', type: type, mode: mode, base: base, a: src.a, b: src.b, off: src.off, uid: uid(), t: Date.now() }, src, 2);
    }
    function apply(mode) { var p = plan(mode); VE.pause(); if (p.chain) setChain(type, id, p.chain).then(function (ok) { pick = null; if (ok && mode !== 'none') VE.toast(APPLIED); rep(); }); else run(mode); }
    rep = panel({ title: 'Isolate voice', name: 'Isolate voice', hint: 'Keep only the voice of this clip, or only the music. The clip\'s sound is replaced.' }, function (b) {
      var it = item(), job = jobOf(id), on = applied(), busy = job && job.tool === 'vi', rec = wget(id), shown = (busy && job.mode) || (rec && rec.tool === 'vi' && rec.mode) || pick || on;
      if (job && !busy) return b.appendChild(card('hourglass_top', BUSY));
      if (!busy && rec && rec.tool !== 'vi') { unsettled(b, type, id, 'vi'); return; }
      var p = plan(shown), src = input(type, it, p.base || chainOf(it)), cost = A.price.split(src.sec, 2), opts = h('<div class="ve-aiopts' + (busy || rec ? ' off' : '') + '"></div>');
      if (!busy && !rec && src.sec > 900 && on === 'none' && !plan('kv').chain) return b.appendChild(card('info', tooLong(15)));
      ['kv', 'rv', 'none'].forEach(function (k) {
        var o = option({ k: k, icon: VI[k][0], title: VI[k][1], sub: VI[k][2], on: shown === k, cost: busy || rec || k === 'none' || plan(k).chain ? null : cost, done: k === on && k !== 'none' && !busy });
        o.addEventListener('click', function () { if (jobOf(id) || wget(id)) return; pick = k === on ? null : k; rep(); }); opts.appendChild(o);
      });
      b.appendChild(opts);
      if (busy) { b.appendChild(job.work.el); if (job.jobId) b.appendChild(stopBtn(job)); return; }
      if (unsettled(b, type, id, 'vi')) return;
      b.appendChild(note(p.chain && shown !== on && shown !== 'none' ? REUSE : limitNote(15)));
      if (p.chain || shown === on) { var ab = plainBtn('Apply', 'apply', shown === on); ab.addEventListener('click', function () { apply(shown); }); b.appendChild(ab); }
      else b.appendChild(A.runRow({ label: 'Apply', cost: cost, note: VE.fmtDur(src.sec * 1000) + ' of sound', run: function () { apply(shown); } }));
    });
  };

  // ── Audio separator (audio items): the parts are kept with the item and added to the project one by one ──
  var SEP = [[2, 'Vocals + music', 'The song without vocals, and the vocals alone', 'mic'], [4, '4 parts', 'Vocals, drums, bass, other', 'graphic_eq'], [6, '6 parts', 'Vocals, drums, bass, guitar, piano, other', 'equalizer']];
  var player = null;
  function stopPlayer() { if (player) { player.pause(); player = null; } }
  K.panels.separator = function () {
    var s = target(['audio']); if (!s) return; var id = s.it.id, parts = 2, withFx = false, rep;   // withFx: _sendWithEffects of audio_separator_tool_sheet.dart
    function item() { var f = VE.find('audio', id); return f ? f.it : s.it; }
    function edited() { var it = item(); return !!(it.apk && VE.aproc && VE.media[VE.aproc[it.apk]]); }   // the item has effects (the app's editFileExists)
    function fx() { return withFx && edited(); }
    // What is sent: the item's playing part — of its own sound, or with the switch on of its sound with its effects (_resolveSourceFile).
    function source() { var it = item(); if (!fx()) return input('audio', it, chainOf(it)); var m = VE.amedia(it), a = VE.clamp(it.a, 0, m.dur), b = VE.clamp(it.b, a, m.dur); return { mid: m.id, a: a, b: b, off: a, sec: (b - a) / 1000 }; }
    function skey(n) { var it = item(); return key(chainOf(it)) + '|' + n + (fx() ? '|fx:' + it.apk.slice(it.apk.indexOf('#') + 1) : ''); }
    function got(n) { var it = item(), l = it.ai && it.ai.s && it.ai.s[skey(n)]; l = (l || []).filter(function (x) { return VE.media[x.mid]; }); return l.length ? l : null; }
    function run() {
      var it = item(), n = parts, src = source(), job = newJob(id, 'sep'); job.parts = n;
      startSplit(job, { tool: 'sep', type: 'audio', parts: n, sk: skey(n), fx: fx(), base: chainOf(it).slice(), a: src.a, b: src.b, off: src.off, uid: uid(), t: Date.now() }, src, n);
    }
    rep = panel({ title: 'Audio separator', name: 'Audio separator', hint: 'Removes the vocals from a song, or splits it into its instruments. Choose what you want and get one file for each part.', closed: stopPlayer }, function (b) {
      var job = jobOf(id), busy = job && job.tool === 'sep', rec = wget(id), src = source();
      if (job && !busy) return b.appendChild(card('hourglass_top', BUSY));
      if (!busy && rec && rec.tool !== 'sep') { unsettled(b, 'audio', id, 'sep'); return; }
      if (busy) parts = job.parts; else if (rec) { parts = rec.parts; withFx = !!rec.fx; }
      if (!busy && !rec && src.sec > 900 && !got(2) && !got(4) && !got(6)) return b.appendChild(card('info', tooLong(15)));
      b.appendChild(K.label('Choose what you get')); var opts = h('<div class="ve-aiopts' + (busy || rec ? ' off' : '') + '"></div>');
      SEP.forEach(function (x) {
        var o = option({ k: x[0], icon: x[3], title: x[1], sub: x[2], on: parts === x[0], cost: got(x[0]) || rec ? null : A.price.split(src.sec, x[0]), done: !!got(x[0]) });
        o.addEventListener('click', function () { if (jobOf(id)) return VE.toast('Please wait, processing in progress'); if (wget(id)) return; parts = x[0]; stopPlayer(); rep(); }); opts.appendChild(o);
      });
      b.appendChild(opts);
      if (busy) { b.appendChild(job.work.el); if (job.jobId) b.appendChild(stopBtn(job)); return; }
      if (unsettled(b, 'audio', id, 'sep')) return;
      if (edited()) { var sw = K.sw('Use the clip with its effects', withFx, function (v) { withFx = v; stopPlayer(); rep(); }); sw.classList.add('ve-aicard'); sw.setAttribute('data-ai', 'withfx'); b.appendChild(sw); }
      var list = got(parts);
      if (!list) {
        b.appendChild(note(limitNote(15)));
        return b.appendChild(A.runRow({ label: parts === 2 ? 'Remove vocals' : 'Split into ' + parts + ' parts', cost: A.price.split(src.sec, parts), note: VE.fmtDur(src.sec * 1000) + ' of sound', run: run }));
      }
      b.appendChild(K.label('Add to project')); var rows = h('<div class="ve-airows"></div>');
      list.forEach(function (x) {
        var m = VE.media[x.mid], r = h('<div class="ve-airow" data-stem="' + esc(x.n) + '"><button class="pl" aria-label="Play">' + ic('play_arrow') + '</button><b>' + esc(x.n) + '</b><em>' + VE.fmtDur(m.dur) + '</em><button class="add" aria-label="Add to project" title="Add to project">' + ic('add') + '</button></div>');
        r.querySelector('.pl').addEventListener('click', function () {
          var mine = player && player.mid === x.mid; stopPlayer(); Array.prototype.forEach.call(rows.querySelectorAll('.pl .ms'), function (i) { i.textContent = 'play_arrow'; }); if (mine) return;
          VE.pause(); player = new Audio(m.url); player.mid = x.mid; var me = player, icn = r.querySelector('.pl .ms'); icn.textContent = 'pause'; me.onended = function () { if (player === me) player = null; icn.textContent = 'play_arrow'; }; var pr = me.play(); if (pr && pr.catch) pr.catch(function () {});
        });
        r.querySelector('.add').addEventListener('click', function () { var at = st.pos; K.close(); VE.addAudioItem(m, x.n, at); VE.toast(x.n + ' added as a new clip'); });
        rows.appendChild(r);
      });
      b.appendChild(rows);
    });
  };

  // ── Text to speech, AI sound effect, AI music: one sheet (NlGenSheet) — the text, the options, Generate with its price;
  //    the sound that comes back is added at the playhead ──
  var GEN = {
    tts: { title: 'Text to speech', intro: 'Text to speech: type the words and pick a voice.', ph: 'Type what the voice should say…', max: 5000, rows: 5, item: 'TTS', empty: 'Please enter text to generate', tool: 'tts', path: '/api/ai/tts' },
    sfx: { title: 'AI sound effect', intro: 'Describe any sound: a door, rain, a whoosh.', ph: 'Describe the sound, for example: heavy rain on a tin roof…', max: 2000, rows: 3, item: 'SFX', empty: 'Please enter a description', tool: 'sfx', path: '/api/ai/sfx', lens: [2, 5, 10],
      ideas: [['Whoosh', 'A fast cinematic whoosh passing by'], ['Applause', 'A small audience applauding and cheering'], ['Rain', 'Steady rain on a window with distant thunder'], ['Footsteps', 'Slow footsteps on a wooden floor'], ['Explosion', 'A deep distant explosion with a rumbling tail']] },
    music: { title: 'AI music', intro: 'Describe the music you want. Instrumental, no singing.', ph: 'Describe the music: style, instruments, mood…', max: 2000, rows: 3, item: 'MusicGen', empty: 'Please enter a prompt', tool: 'music_gen', path: '/api/ai/music', lens: [30, 60, 120, 180],
      ideas: [['Lo-fi', 'Warm lo-fi beat with soft piano and vinyl crackle'], ['Pop', 'Upbeat pop track with bright synths, claps and a catchy melody'], ['Hip-hop', 'Laid-back hip-hop beat with deep bass and crisp drums'], ['Cinematic', 'Epic cinematic score with strings, brass and big drums, slowly building'],
        ['Acoustic', 'Gentle acoustic guitar with soft percussion, warm and hopeful'], ['Electronic', 'Driving electronic track with pulsing bass and shimmering arpeggios']] }
  };
  var draft = { tts: '', sfx: '', music: '' }, lenOf = { sfx: 5, music: 30 };
  function lenLabel(n) { return n < 60 ? n + ' sec' : n / 60 + ' min'; }
  function pref(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} return null; }

  // ── the voices (nl_voices.dart, NlVoiceCatalog). GET /api/ai/tts/voices → { standard: [{ id, name, style, previewUrl }], google: [the same],
  //    premium: [{ voice_id, name, description, preview_url, labels: { description, accent, gender, language } }],
  //    characters: [{ id, voice (a Google voice), style (how it speaks), name: { en, … }, about: { en, … }, previewUrl }] } ──
  var voices = null, voicesState = '', feel = 'plain', voiceLang = null, curVoice = null, quick = [];   // voiceLang: the language the chip row's voices were sorted for
  var FEEL = [['plain', 'Plain', ''], ['calm', 'Calm', 'calm and warm'], ['excited', 'Excited', 'excited and energetic'], ['sad', 'Sad', 'sad and quiet'], ['whisper', 'Whisper', 'whispering softly']];
  var TAGS = ['excited', 'whispers', 'laughs', 'sighs', 'sad', 'angry', 'curious', 'sarcastic'], TAG_RE = /\s*\[(excited|whispers|laughs|sighs|sad|angry|curious|sarcastic)\]/g;
  // Languages the premium and OpenAI voices read badly (GoogleSTTService.lowResourceLanguages): only the Google voices are offered for them.
  var LOW = 'am as ast hy ba br my ceb ckb ff fil lg ka ht ha haw ig ga km ky lo ln lb mi mn ne ny oc or om ps sa nso sn sd si so su bo tk wo cy xh yi yo zu'.split(' ');
  // Writing systems that belong to one language of the list (NlVoiceCatalog._scripts): first and last code point, the language.
  var SCRIPTS = [[0x0530, 0x058F, 'hy'], [0x10A0, 0x10FF, 'ka'], [0x0370, 0x03FF, 'el'], [0x0590, 0x05FF, 'he'], [0x0E00, 0x0E7F, 'th'], [0x0E80, 0x0EFF, 'lo'], [0x1780, 0x17FF, 'km'], [0x1000, 0x109F, 'my'], [0x1200, 0x137F, 'am'],
    [0xAC00, 0xD7AF, 'ko'], [0x3040, 0x30FF, 'ja'], [0x0B80, 0x0BFF, 'ta'], [0x0C00, 0x0C7F, 'te'], [0x0C80, 0x0CFF, 'kn'], [0x0D00, 0x0D7F, 'ml'], [0x0D80, 0x0DFF, 'si'], [0x0A80, 0x0AFF, 'gu'], [0x0A00, 0x0A7F, 'pa']];
  var LETTER = /\p{L}/u;
  function langOf(code) { var l = VE.STT_LANGS || []; for (var i = 0; i < l.length; i++) if (l[i][0] === code) return l[i]; return null; }   // [code, native name, English name]
  function langName(code) { var l = langOf(code); return l ? l[2] : code; }
  function langLabel(code) { var l = langOf(code); return !l ? code : l[1] === l[2] ? l[2] : l[2] + ' · ' + l[1]; }
  function bestOnGoogle(code) { return LOW.indexOf(code) >= 0; }
  // languageWrittenIn: the language the letters of a text say beyond doubt (at least 6 letters, 70% of them in one such writing system), or null.
  function writtenIn(text) {
    var counts = {}, letters = 0, best = null;
    Array.from(text).forEach(function (c) {
      var r = c.codePointAt(0), code = null; if (r < 0x41) return;
      for (var i = 0; i < SCRIPTS.length; i++) if (r >= SCRIPTS[i][0] && r <= SCRIPTS[i][1]) { code = SCRIPTS[i][2]; break; }
      if (!code && !LETTER.test(c)) return; letters++; if (code) counts[code] = (counts[code] || 0) + 1;
    });
    Object.keys(counts).forEach(function (k) { if (!best || counts[k] > counts[best]) best = k; });
    return letters < 6 || !best || counts[best] / letters < 0.7 || !langOf(best) ? null : best;
  }
  function lang() { var sv = pref('ve_tts_lang'); return sv && langOf(sv) ? sv : 'en'; }   // the one picked last, else the page's language
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function parseVoices(j) {   // NlVoiceCatalog.load: characters, premium, standard (OpenAI), Google
    var l = [];
    (j.characters || []).forEach(function (c) { if (c && c.id && c.voice && c.style) l.push({ id: 'character:' + c.id, provider: 'google', vid: c.voice, name: (c.name && c.name.en) || c.id, desc: (c.about && c.about.en) || '', premium: false, url: c.previewUrl || '', lang: '', ch: c.id, style: c.style }); });
    (j.premium || []).forEach(function (v) {
      if (!v || !v.voice_id) return; var lb = v.labels || {}, about = [lb.description, lb.accent, lb.gender].filter(Boolean).map(cap).join(' · ');
      l.push({ id: 'elevenlabs:' + v.voice_id, provider: 'elevenlabs', vid: v.voice_id, name: v.name || 'Voice', desc: about || v.description || '', premium: true, url: v.preview_url || '', lang: String(lb.language || '').split(/[_-]/)[0].toLowerCase() });
    });
    [['standard', 'openai'], ['google', 'google']].forEach(function (g) { (j[g[0]] || []).forEach(function (v) { if (v && v.id) l.push({ id: g[1] + ':' + v.id, provider: g[1], vid: v.id, name: v.name || v.id, desc: v.style || '', premium: false, url: v.previewUrl || '', lang: '' }); }); });
    return l;
  }
  function byId(id) { return (voices || []).filter(function (v) { return v.id === id; })[0] || null; }
  // groupsFor: the blocks of the list for a language → [[kind, voices]] with kind 'characters' | 'best' | 'premium' | 'standard'
  function groupsFor(code) {
    var V = voices || [], of = function (p) { return V.filter(function (v) { return v.provider === p && !v.ch; }); }, pre = of('elevenlabs'), oa = of('openai'), go = of('google');
    var sp = pre.filter(function (v) { return v.lang === code; }).concat(pre.filter(function (v) { return v.lang !== code; }));
    var g = bestOnGoogle(code) ? (go.length ? [['best', go]] : [['premium', sp], ['standard', oa]]) : [['premium', sp], ['standard', oa.concat(go)]];
    return [['characters', V.filter(function (v) { return v.ch; })]].concat(g).filter(function (x) { return x[1].length; });
  }
  function plainGroups(code) { return groupsFor(code).filter(function (g) { return g[0] !== 'characters'; }); }
  function defaultVoice(code) {   // a character is never picked for the user; for a language read best by Google, "Kore" when it is there
    var g = plainGroups(code); if (!g.length) return null;
    return (g[0][0] === 'best' && g[0][1].filter(function (v) { return v.vid === 'Kore'; })[0]) || g[0][1][0];
  }
  function quickPicks(code) {   // up to 3 for the chip row: used last for the language, its default, the recent ones, then the top of the list
    var out = [], add = function (v) { if (v && out.length < 3 && out.indexOf(v) < 0) out.push(v); }, g = plainGroups(code);
    add(byId(pref('ve_tts_last_' + code))); add(defaultVoice(code));
    if (!bestOnGoogle(code)) (pref('ve_tts_recent') || []).forEach(function (id) { add(byId(id)); });
    if (bestOnGoogle(code) && g.length) g[0][1].forEach(add);
    g.forEach(function (x) { add(x[1][0]); }); g.forEach(function (x) { x[1].forEach(add); });
    return out;
  }
  function rememberUsed(v) { pref('ve_tts_recent', [v.id].concat((pref('ve_tts_recent') || []).filter(function (k) { return k !== v.id; })).slice(0, 3)); pref('ve_tts_last_' + lang(), v.id); }
  function groupOf(v) { var g = groupsFor(lang()).filter(function (x) { return x[1].indexOf(v) >= 0; })[0]; return g ? (g[0] === 'best' ? 'standard' : g[0]) : v.premium ? 'premium' : 'standard'; }
  function groupTitle(kind) {   // nlVoiceTierCharacters / Best / Premium / Standard
    var n = A.rate(kind === 'premium' ? 'ttsPremiumCoinsPer1k' : 'ttsStandardCoinsPer1k');
    return (kind === 'characters' ? 'Characters' : kind === 'best' ? 'Best for ' + langName(lang()) : kind === 'premium' ? 'Premium' : 'Standard') + ' · ' + (n === 1 ? '1 credit' : n + ' credits') + ' per 1,000 characters';
  }
  function setLang(code) { pref('ve_tts_lang', code); voiceLang = code; quick = quickPicks(code); curVoice = quick[0] || defaultVoice(code); }   // _setLanguage: the voices are sorted for it again
  var voicesCb = null;   // the open Text to speech panel repaints its options when the voices arrive
  function loadVoices(then) {
    voicesCb = then; if (voices && voiceLang !== lang()) { voiceLang = lang(); quick = quickPicks(voiceLang); curVoice = quick[0] || defaultVoice(voiceLang); }   // the saved language changed (or was cleared) since the voices were sorted
    if (voices || voicesState === 'loading' || A.gate() !== 'ok') return; voicesState = 'loading';
    A.ask('/api/ai/tts/voices').then(function (r) {
      if (!r.ok) throw 0; var l = parseVoices(r.j); voices = l; voicesState = l.length ? '' : 'none'; voiceLang = lang(); quick = quickPicks(voiceLang); curVoice = quick[0] || defaultVoice(voiceLang); if (voicesCb) voicesCb();
    }).catch(function () { voicesState = 'failed'; if (voicesCb) voicesCb(); });
  }
  function voice() { return voices ? curVoice : null; }
  var sample = null;
  function stopSample() { if (sample) { sample.pause(); sample = null; } Array.prototype.forEach.call(document.querySelectorAll('.ve-vplay .ms'), function (i) { i.textContent = 'play_arrow'; }); }
  function playBtn(v) {
    var b = h('<button class="ve-vplay" aria-label="Hear ' + esc(v.name) + '"' + (v.url ? '' : ' disabled') + '>' + ic('play_arrow') + '</button>');
    b.addEventListener('click', function (e) {
      e.stopPropagation(); var mine = sample && sample.vid === v.id; stopSample(); if (mine || !v.url) return; VE.pause();
      sample = new Audio(v.url); sample.vid = v.id; var me = sample; b.querySelector('.ms').textContent = 'pause'; me.onended = me.onerror = function () { if (sample === me) stopSample(); }; var pr = me.play(); if (pr && pr.catch) pr.catch(function () {});
    });
    return b;
  }
  function langChip(open) {   // NlVoiceLanguageChip: globe + the language of the text; opens the list
    var c = h('<button class="ve-qbtn ve-lchip" data-ai="lang">' + ic('language') + '<span>' + esc(langLabel(lang())) + '</span>' + ic('expand_more') + '</button>'); c.addEventListener('click', open); return c;
  }
  var genLive = {};   // request id → 1 while this page is waiting for its answer
  K.panels.aiGen = function (kind) {
    var G = GEN[kind]; if (!G) return; var gen = null, ta = null, cnt = null, optsEl = null, runEl = null, rep, filter = 'all', seen;   // seen: the language the letters last told us (_writtenIn)
    function text() { return draft[kind].trim(); }
    function cost() { var n = text().length; if (kind === 'tts') { var v = voice(); return n && v ? A.price.tts(n, v.premium) : null; } return kind === 'sfx' ? A.price.sfx(lenOf.sfx) : A.price.music(); }
    function info() { if (kind === 'tts') { var v = voice(), g = v ? groupOf(v) : ''; return v ? v.name + ' · ' + (g === 'characters' ? 'Characters' : g === 'premium' ? 'Premium' : 'Standard') : ''; } if (kind === 'music') return 'Same price for any length'; var n = A.rate('elevenlabsSfxCoinsPerSecond'); return n === 1 ? '1 credit per second' : n + ' credits per second'; }
    function paintRun() { if (!runEl) return; runEl.innerHTML = ''; runEl.appendChild(A.runRow({ label: 'Generate', cost: cost(), note: info(), off: kind === 'tts' && A.gate() === 'ok' && !voice(), run: start })); }
    function counter() { var n = draft[kind].length; cnt.hidden = kind !== 'tts' && n < G.max * 0.9; cnt.textContent = n + ' / ' + G.max + ' characters'; cnt.classList.toggle('amber', n >= G.max); }
    function pickVoice(v) {   // _pickVoice: remembered for the language; emotion tags only work with premium voices
      curVoice = v; rememberUsed(v); if (quick.indexOf(v) < 0) quick = [v].concat(quick.slice(0, 2));
      if (!v.premium && TAG_RE.test(draft.tts)) { draft.tts = draft.tts.replace(TAG_RE, '').replace(/^\s+/, ''); if (ta) ta.value = draft.tts; VE.toast('Emotion tags removed: this voice would read them out loud.'); } TAG_RE.lastIndex = 0;
    }
    function followText() {   // _followTextLanguage: words typed in a writing system of one language move the language, and with it the voices
      var w = writtenIn(draft.tts); if (w === seen) return; seen = w; if (!w || w === lang() || gen || !voices) return;
      stopSample(); setLang(w); VE.toast('Language set to ' + langName(w)); paintOpts();
    }
    function main() { stopSample(); K.page({ title: G.title, hint: G.intro, back: null, body: bodyFn }); }
    function langPage(back) {   // showSttLanguagePicker(allowAuto: false, title: nlVoiceLanguageTitle): search, then every language
      stopSample();
      K.page({ title: 'Language of the text', hint: '', back: back, body: function (b) {
        b.innerHTML = ''; b.classList.add('ve-aip'); var q = h('<input class="ve-tin wide" type="search" placeholder="Search language..." aria-label="Search language" data-ai="langsearch">'), list = h('<div class="ve-langs"></div>');
        function fill() {
          var term = q.value.trim().toLowerCase(); list.innerHTML = '';
          (VE.STT_LANGS || []).filter(function (l) { return !term || l[2].toLowerCase().indexOf(term) >= 0 || l[1].toLowerCase().indexOf(term) >= 0 || l[0] === term; }).forEach(function (l) {
            var r = h('<button class="ve-lang' + (lang() === l[0] ? ' on' : '') + '" data-lang="' + l[0] + '"><span><b>' + esc(l[2]) + '</b><em>' + esc(l[1]) + '</em></span><i></i></button>');
            r.addEventListener('click', function () { if (l[0] !== lang()) setLang(l[0]); back(); }); list.appendChild(r);
          });
          if (!list.children.length) list.appendChild(h('<p class="ve-info center">No language found</p>'));
        }
        q.addEventListener('input', fill); b.appendChild(q); b.appendChild(list); fill();
      } });
    }
    function voicesPage() {   // NlVoicesSheet "Choose a voice": the language, All / Premium / Standard, then the blocks for that language with their price
      K.page({ title: 'Choose a voice', hint: '', back: main, body: function (b) {
        b.innerHTML = ''; b.classList.add('ve-aip'); var cur = voice(), top = h('<div class="ve-vchips"></div>');
        top.appendChild(langChip(function () { langPage(voicesPage); }));
        top.appendChild(K.seg([['all', 'All'], ['premium', 'Premium'], ['standard', 'Standard']], filter, function (v) { filter = v; stopSample(); voicesPage(); }, 'vsm')); b.appendChild(top);
        groupsFor(lang()).forEach(function (g) {
          if (filter !== 'all' && (g[0] === 'premium') !== (filter === 'premium')) return;
          b.appendChild(h('<b class="ve-langh' + (g[0] === 'premium' ? ' gold' : '') + '" data-tier="' + g[0] + '">' + esc(groupTitle(g[0])) + '</b>'));
          if (g[0] === 'best') b.appendChild(h('<p class="ve-info dim" data-ai="bestwhy">' + esc('These voices read ' + langName(lang()) + ' well. The others often do not.') + '</p>'));
          var list = h('<div class="ve-langs"></div>');
          g[1].forEach(function (v) {
            var r = h('<div class="ve-lang ve-vrow' + (v === cur ? ' on' : '') + '" role="button" tabindex="0" data-voice="' + esc(v.id) + '"><span><b>' + esc(v.name) + '</b><em>' + esc(v.desc) + '</em></span><i></i></div>'); r.insertBefore(playBtn(v), r.firstChild);
            r.addEventListener('click', function () { pickVoice(v); main(); }); list.appendChild(r);
          });
          b.appendChild(list);
        });
      } });
    }
    function paintOpts() {   // everything between the text and Generate
      var b = optsEl; if (!b) return; b.innerHTML = '';
      if (kind !== 'tts') {
        b.appendChild(K.label('Ideas')); var ideas = h('<div class="ve-seg vsm scroll" data-ai="ideas"></div>');
        G.ideas.forEach(function (x) { var ib = h('<button>' + esc(x[0]) + '</button>'); ib.addEventListener('click', function () { draft[kind] = x[1]; ta.value = x[1]; counter(); paintRun(); }); ideas.appendChild(ib); });
        b.appendChild(ideas); b.appendChild(K.label('Length'));
        var ls = K.seg(G.lens.map(function (n) { return [n, lenLabel(n)]; }), lenOf[kind], function (v) { lenOf[kind] = v; paintRun(); }, 'vsm'); ls.setAttribute('data-ai', 'length'); b.appendChild(ls);
      } else if (A.gate() === 'ok') {
        b.appendChild(K.label('Language')); var lc = langChip(function () { if (voices) langPage(main); }); if (!voices) lc.disabled = true; b.appendChild(h('<div class="ve-vchips"></div>')).appendChild(lc);
        if (voices && bestOnGoogle(lang())) b.appendChild(h('<p class="ve-info dim" data-ai="bestwhy">' + esc('These voices read ' + langName(lang()) + ' well. The others often do not.') + '</p>'));
        b.appendChild(K.label('Voice')); var v0 = voice();
        if (!voices) b.appendChild(h('<p class="ve-info" data-ai="voices">' + (voicesState === 'failed' ? 'The voices could not be loaded. Close this and open it again.' : voicesState === 'none' ? 'No voices available' : 'Loading the voices…') + '</p>'));
        else {
          var row = h('<div class="ve-vchips"></div>');
          quick.forEach(function (v) {
            var c = h('<div class="ve-vchip' + (v === v0 ? ' on' : '') + '" role="button" tabindex="0" data-voice="' + esc(v.id) + '"><span><b>' + esc(v.name) + '</b><em>' + (v.premium ? 'Premium' : 'Standard') + (v.desc ? ' · ' + esc(v.desc) : '') + '</em></span></div>'); c.insertBefore(playBtn(v), c.firstChild);
            c.addEventListener('click', function () { if (v === voice()) return; pickVoice(v); stopSample(); counter(); paintOpts(); }); row.appendChild(c);
          });
          var all = h('<button class="ve-qbtn" data-ai="allvoices">All voices</button>'); all.addEventListener('click', voicesPage); row.appendChild(all); b.appendChild(row);
          if (v0 && !v0.ch) {   // a character already says how to speak: no feeling to pick
            b.appendChild(K.label('Feeling'));
            if (v0.premium) {
              var tags = h('<div class="ve-seg vsm scroll" data-ai="tags"></div>');
              TAGS.forEach(function (t) {
                var tb = h('<button>[' + t + ']</button>'); tb.addEventListener('pointerdown', function (e) { e.preventDefault(); });   // the cursor stays in the text
                tb.addEventListener('click', function () {
                  var at = document.activeElement === ta ? ta.selectionStart : ta.value.length, pre = ta.value.slice(0, at), ins = (pre && !/\s$/.test(pre) ? ' ' : '') + '[' + t + '] ';
                  if (ta.value.length + ins.length > G.max) return; ta.value = pre + ins + ta.value.slice(at); draft.tts = ta.value; ta.focus(); ta.selectionStart = ta.selectionEnd = at + ins.length; counter(); paintRun();
                });
                tags.appendChild(tb);
              });
              b.appendChild(tags); b.appendChild(h('<p class="ve-info dim">Tap one to put it in the text where the voice should do it.</p>'));
            } else b.appendChild(K.seg(FEEL.map(function (f) { return [f[0], f[1]]; }), feel, function (v) { feel = v; }, 'vsm scroll'));
          }
        }
      }
      paintRun();
    }
    function bodyFn(b) {
      b.innerHTML = ''; b.classList.add('ve-aip'); ta = null; runEl = null; optsEl = null;
      if (gen) return b.appendChild(gen.work.el);
      var box = h('<div class="ve-aibox"><textarea class="ve-tin wide" rows="' + G.rows + '" maxlength="' + G.max + '" placeholder="' + esc(G.ph) + '" aria-label="' + esc(G.title) + '" data-ai="text"></textarea><span class="ve-info" data-ai="count"></span></div>');
      cnt = box.querySelector('span'); ta = box.querySelector('textarea'); ta.value = draft[kind]; counter();
      ta.addEventListener('input', function () { draft[kind] = ta.value; counter(); paintRun(); if (kind === 'tts') followText(); }); b.appendChild(box);
      if (kind === 'tts') loadVoices(paintOpts);
      optsEl = h('<div class="ve-aip" data-ai="opts"></div>'); b.appendChild(optsEl); runEl = h('<div data-ai="run"></div>'); b.appendChild(runEl); paintOpts();
    }
    function start() {
      var t = text(); if (!t) return VE.toast(G.empty);
      var v = kind === 'tts' ? voice() : null, c = cost(), secs = lenOf[kind], ctl = { cancelled: false }, body = { deviceId: A.wallet, platform: 'web' }, pid = pidNow(), rid = A.uuid(), at = st.pos;
      if (kind === 'tts') {   // a character's own instruction, the picked feeling for a standard voice, nothing for a premium one (maxStyleLength 200)
        body.provider = v.provider; body.voice = v.vid; body.text = t; var ins = v.ch ? v.style : v.premium ? '' : (FEEL.filter(function (f) { return f[0] === feel; })[0] || [])[2]; if (ins) body.instructions = ins.slice(0, 200);
      } else if (kind === 'sfx') { body.text = t; body.durationSeconds = secs; } else { body.prompt = t; body.durationSeconds = secs; }
      var work = A.work({ cancel: function () { ctl.cancelled = true; if (ctl.abort) ctl.abort(); } }); gen = { work: work, ctl: ctl, pid: pid, rid: rid }; stopSample(); VE.pause(); rep();
      work.say(PH.work + '…', kind === 'music' ? 'This can take a minute or two.' : '');
      // The request is noted with the project until it is settled: the server answers a repeat with the same clientRequestId from the first run
      // (routes/ai_tools.js _idemBegin), so a page that closed before the sound arrived asks again when the project opens — and is not charged again.
      A.ticket({ tool: G.tool, cost: c, detail: kind === 'tts' ? t.length : secs, ctl: ctl, hold: true, send: function (cid) {
        body.chargeId = cid; body.clientRequestId = rid; genLive[rid] = 1; wput(pid, 'g' + rid, { kind: kind, rid: rid, cid: cid, body: body, at: at, uid: uid(), t: Date.now() }); return A.sound(G.path, body, ctl).then(null, function (e) { if (leaving) return new Promise(function () {}); throw e; });
      } }).then(function (r) {
        return VE.addBlobMedia(r.blob, G.item + '.mp3', 'audio').then(null, function () { throw { kind: 'fail', msg: 'The sound was made, but this browser could not open it. Write to us on the Support page.' }; });
      }).then(function (m) {
        gen = null; delete genLive[rid]; wput(pid, 'g' + rid, null); if (pid !== pidNow()) return;
        if (v) rememberUsed(v); draft[kind] = ''; if (st.panelOpen && runElOpen()) K.close(); VE.addAudioItem(m, G.item, at); VE.toast('Added to your project.');
      }, function (e) {
        gen = null; delete genLive[rid]; wput(pid, 'g' + rid, null); e = e || {}; if (pid !== pidNow()) return; if (runElOpen()) rep();
        if (e.kind === 'need') return A.needCredits(e.cost || c);
        if (e.kind === 'cancel') return VE.toast(e.msg ? 'Cancelled. ' + e.msg : 'Cancelled');
        A.fail(e.code === 'content_rejected' ? 'This one was not accepted' : 'It was not made', e.msg || 'Something went wrong on the way.');
      });
    }
    var open = true; function runElOpen() { return open; }
    rep = panel({ title: G.title, name: G.title, hint: G.intro, done: function () { if (!gen) K.close(); }, closed: function () {
      open = false; optsEl = null; if (voicesCb === paintOpts) voicesCb = null; stopSample(); if (gen) { delete genLive[gen.rid]; wput(gen.pid, 'g' + gen.rid, null); gen.ctl.cancelled = true; if (gen.ctl.abort) gen.ctl.abort(); }   // closing the panel cancels the run: nothing to ask for again
    } }, bodyFn);
  };

  // ── a project is opened (or the account arrives): the runs that were paid for and not settled are picked up ──
  var auto = {};   // what was already tried by itself on this page
  function regen(pid, k, rec) {   // Text to speech / sound effect / music whose answer never reached the project: the same request again
    var G = GEN[rec.kind], n = 0; if (genLive[rec.rid]) return; if (!G) return wput(pid, k, null);
    function fin() { delete genLive[rec.rid]; if (pid === pidNow() && VE.aiw[k]) wput(pid, k, null); }
    function back(why) { fin(); return A.refund(rec.cid).then(function (rf) { A.fail('It was not made', 'Your ' + G.title + ' from earlier ' + why + ' ' + (rf === 'no' ? 'If its credits are not back in your balance, write to us on the Support page.' : A.REFUND[rf])); }); }
    genLive[rec.rid] = 1;
    if (Date.now() - rec.t > 30 * 60 * 1000) return back('is no longer on the server.');   // the server keeps an answer (and a charge ticket) for 30 minutes
    VE.toast('Getting your ' + G.title + ' from earlier…');
    (function ask() {
      A.sound(G.path, rec.body, {}).then(function (r) {
        if (pid !== pidNow()) { delete genLive[rec.rid]; return; }   // the project was closed again: its note stays for the next time
        if (r.ok) return VE.addBlobMedia(r.blob, G.item + '.mp3', 'audio').then(function (m) { A.settled(rec.cid); fin(); A.balance(); VE.addAudioItem(m, G.item, rec.at); VE.toast(G.title + ' from earlier is ready. Added to your project.'); }, function () { back('could not be opened by this browser.'); });
        if (r.status === 409 && r.j.code === 'request_in_progress' && n++ < 200) return setTimeout(ask, 3000);   // the first request is still at work on the server
        if (r.status === 401) { delete genLive[rec.rid]; return; }
        back('did not finish.');
      }, function () { delete genLive[rec.rid]; });   // no connection: the next time the project opens
    })();
  }
  VE.aiResume = function (opened) {   // opened: a project was just opened
    if (opened === true) auto = {}; if (A.gate() !== 'ok' || !VE.P.clips.length) return; var pid = pidNow(), w = VE.aiw || {};
    Object.keys(w).forEach(function (k) {
      var rec = w[k]; if (rec.uid && rec.uid !== uid()) return;   // another account's run
      if (k[0] === 'g') { if (!auto[pid + k]) { auto[pid + k] = 1; regen(pid, k, rec); } return; }
      var id = +k.slice(1); if (jobs[pid + ':' + id]) return;
      if (!VE.find(rec.type, id)) return wput(pid, k, null);   // its item was deleted
      if (auto[pid + k]) return; auto[pid + k] = 1;
      if (rec.urls) return void collect(rec.type, id);
      if (rec.jobId) return attach(id, rec);
      wput(pid, k, null);   // the page closed while the file was on its way or the server was working on the one request: there is nothing to ask for
      A.fail(TOOL[rec.tool] + ' did not finish', 'The page was closed while ' + TOOL[rec.tool] + ' was working, so its result could not be kept. Check your credits: if they went down for it, write to us on the Support page and we will fix it.');
    });
    refresh();
  };
  A.on(function () { if (A.gate() === 'ok') VE.aiResume(); });
})();
