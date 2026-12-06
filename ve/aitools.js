// The credit-paid sound tools that run on our server (the app's new-look sheets):
//   Remove noise (ai_denoise_tool_sheet.dart → POST /api/denoise/process, charged by the server),
//   Isolate voice (voice_isolation_tool_sheet.dart → the 2-part split of /api/spleeter/process, async with progress and Stop),
//   Audio separator (audio_separator_tool_sheet.dart → the same route with 2 / 4 / 6 parts),
//   Text to speech, AI sound effect, AI music (nl_gen_sheet.dart + nl_create_audio_panels.dart → /api/ai/tts|sfx|music, paid with a charge ticket).
// A cleaned or isolated sound takes the place of the item's own sound and every result is kept with the item, so going back
// to the original and on again never costs a second run. Only the part of the sound that is used is sent (and priced).
// Left out: "Inspire me" for music (it needs /api/ai/text, which website callers may not use).
(function () {
  var VE = window.VE; if (!VE || !VE.pk || !VE.ai) return;
  var st = VE.st, h = VE.h, ic = VE.ic, esc = VE.esc, K = VE.pk, A = VE.ai, MB = 1048576;
  var PH = { prep: 'Getting the file ready', up: 'Uploading', work: 'Working on it', down: 'Downloading the result', fin: 'Finishing' };
  var BUSY = 'Another AI tool is working on this clip. You can use this one when it finishes.', APPLIED = 'Applied to the clip. Undo brings the original back.';
  var REUSE = 'Your earlier result for this clip is used again. No credits are taken.';
  var PREP_FAIL = 'Failed to prepare audio. The file may be corrupted or in an unsupported format. No credits were taken.';
  var GET_FAIL = 'The result was made, but it could not be downloaded. Write to us on the Support page and we will fix it.';
  function limitNote(min) { return 'Works on files up to ' + min + ' minutes. The price follows the length.'; }
  function tooLong(min) { return 'Audio longer than ' + min + ' min is not supported'; }
  function taken(r) { return r.status >= 500 ? ' If credits were taken, they were returned.' : ' No credits were taken.'; }

  // ── the model: it.ai = { chain: ['dn', 'kv' | 'rv'] (what is applied, in the order it was applied), m: { 'dn>kv': { mid, off } }
  //    (every sound that was made, by the chain that made it; off = where it starts in the item's first source, ms),
  //    src (audio items: the media the item had before the first tool), s: { '<chain>|<parts>': [{ n, mid }] } (separator results) }.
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
  // The part of the sound of chain `base` that the item uses: what a tool is given. off = where its result will start.
  function input(type, it, base) {
    var o0 = type === 'audio' ? curOff(it) : 0, r = res(it, base), m = r ? VE.media[r.mid] : VE.media[type === 'audio' && it.ai && it.ai.src != null ? it.ai.src : it.mid], ob = r ? r.off : 0;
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
  function mp3(src) {   // long stereo sound: WAV would be over the server's 100 MB, so MP3 as the app sends
    return Promise.all([VE.abuf(src.mid), loadLame()]).then(function (x) {
      var buf = x[0], sr = buf.sampleRate, i0 = Math.round(src.a / 1000 * sr), i1 = Math.min(buf.length, Math.round(src.b / 1000 * sr)), enc = new window.lamejs.Mp3Encoder(2, sr, 160), out = [], pos = i0, step = 1152 * 40;
      function i16(f) { var o = new Int16Array(f.length); for (var i = 0; i < f.length; i++) { var v = Math.max(-1, Math.min(1, f[i])); o[i] = v < 0 ? v * 32768 : v * 32767; } return o; }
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
  function fetchSound(url, name) {   // a result file → a media of the project
    var u = /^https?:/.test(url) ? url : A.api + (String(url)[0] === '/' ? '' : '/') + url, ext = (String(url).split('?')[0].match(/\.(mp3|wav|m4a|flac|ogg)$/i) || ['.wav'])[0];
    return A.fetchBlob(u).then(function (b) { return VE.addBlobMedia(b, name + ext, 'audio'); });
  }

  // ── runs: one at a time per item; a run goes on when its panel is closed and its result is applied when it arrives ──
  var jobs = {}, live = null;   // live: repaints the open tool panel
  function refresh() { if (live) live(); }
  function newJob(id, tool) {
    var w = A.work({}); w.el.querySelector('.keep').textContent = 'You can close this panel. Keep this page open: we will tell you when it is ready.';
    var j = jobs[id] = { tool: tool, work: w, ctl: {} }; VE.pause(); w.say(PH.prep + '…'); refresh(); return j;
  }
  function failed(id, e) {
    delete jobs[id]; refresh(); e = e || {}; A.balance();
    if (e.kind === 'need') return A.needCredits(e.cost || 1);
    if (e.kind === 'cancel') return VE.toast('Stopped. ' + (e.msg || ''));
    A.fail('It did not work', e.msg || 'Something went wrong on our side.');
  }
  function pct(text, p) { return text + ' · ' + Math.round(VE.clamp(p, 0, 1) * 100) + '%'; }
  function send(path, fd, job) {   // the upload of a run that the server charges itself
    var w = job.work; w.say(pct(PH.up, 0)); w.bar(0);
    return A.upload(path, fd, function (p) { if (p < 1) { w.say(pct(PH.up, p)); w.bar(p); } else { w.bar(null); w.say(PH.work + '…', 'This can take a minute or two.'); } }, job.ctl).then(null, function (e) {
      throw { kind: 'fail', msg: e && e.sent ? 'The connection dropped before the result arrived. Check your credits: if they went down, the run finished but the result did not reach you. Write to us on the Support page.' : 'The connection dropped while sending the file. No credits were taken. Try again.' };
    });
  }
  // POST /api/spleeter/process (multipart: audio, stems, engine=demucs, async=true, deviceId, platform, clientRequestId) → { jobId };
  // GET /api/spleeter/progress/:id → { status, progress, phase, result: { files: [{ name, url }] } | error }; POST /api/spleeter/cancel/:id.
  // → Promise<files>; rejects { kind: 'need' | 'cancel' | 'fail', msg, cost }
  function split(file, parts, job) {
    var fd = new FormData(), w = job.work; fd.append('stems', String(parts)); fd.append('engine', 'demucs'); fd.append('async', 'true'); fd.append('deviceId', A.wallet); fd.append('platform', 'web');
    fd.append('clientRequestId', A.uuid()); fd.append('audio', file.blob, file.name);
    return send('/api/spleeter/process', fd, job).then(function (r) {
      if (r.status === 402) { A.setCredits(r.j); throw { kind: 'need', cost: r.j.cost }; }
      if (!r.ok || !r.j.jobId) throw { kind: 'fail', msg: A.why(r) + taken(r) };
      job.jobId = r.j.jobId; A.balance(); w.say(pct(PH.work, 0.1), ''); w.bar(0.1); refresh();
      var path = '/api/spleeter/progress/' + encodeURIComponent(job.jobId), miss = 0, over = false;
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
            if (r.status === 401) { over = true; return no({ kind: 'fail', msg: 'Your sign-in has expired. Sign in again on the Account page. If the run does not finish, your credits are returned.' }); }
            if (!r.ok) return setTimeout(loop, 3000);
            miss = 0; if (end(r.j)) return;
            var p = VE.clamp((+r.j.progress || 0) / 100, 0.1, 1); w.say(pct(p < 0.85 ? PH.work : PH.down, p), ''); w.bar(p); setTimeout(loop, 1500);
          }, function () { if (job.halt || over) return; miss++; w.say(PH.work + '…', 'Connection lost. Trying again…'); setTimeout(loop, Math.min(8000, 2000 + miss * 500)); });
        }
        loop();
      });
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
      var it = item(), base = chainOf(it).slice(), src = input(type, it, base), cost = A.price.denoise(src.sec), job = newJob(id, 'dn'), w = job.work;
      fileFor(src, true).then(null, function () { throw { kind: 'fail', msg: PREP_FAIL }; }).then(function (f) {
        var fd = new FormData(); fd.append('deviceId', A.wallet); fd.append('platform', 'web'); fd.append('audio', f.blob, f.name);   // → { files: [{ name, url }] }; one long request
        return send('/api/denoise/process', fd, job);
      }).then(function (r) {
        if (r.status === 402) { A.setCredits(r.j); throw { kind: 'need', cost: r.j.cost || cost }; }
        var f = r.ok && r.j.files && r.j.files[0];
        if (!f || !f.url) throw { kind: 'fail', msg: (r.ok ? 'Something went wrong on our side.' : A.why(r)) + taken(r.ok ? { status: 500 } : r) };
        A.balance(); w.say(PH.down + '…', '');
        return fetchSound(f.url, 'Remove noise').then(null, function () { throw { kind: 'fail', msg: GET_FAIL }; });
      }).then(function (m) {
        w.say(PH.fin + '…', ''); var add = {}, ch = base.concat(['dn']); add[key(ch)] = { mid: m.id, off: src.off };
        delete jobs[id]; return setChain(type, id, ch, add).then(function (ok) { refresh(); if (ok) VE.toast(APPLIED); });
      }).catch(function (e) { failed(id, e); });
    }
    rep = panel({ title: 'Remove noise', name: 'Remove noise', hint: 'Removes hiss, hum and room noise from this clip. Best for speech, not music.',
      sw: function () { return !jobs[id] && (isOn() || saved()) ? { on: isOn(), set: turn } : null; } }, function (b) {
      var it = item(), job = jobs[id], src = input(type, it, chainOf(it));
      if (job && job.tool === 'dn') return b.appendChild(job.work.el);
      if (job) return b.appendChild(card('hourglass_top', BUSY));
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
  function stemKind(name) { var l = String(name).toLowerCase(); return /no_vocal|accompaniment|music/.test(l) ? 'rv' : /vocal/.test(l) ? 'kv' : ''; }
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
      var it = item(), base = plan(mode).base, src = input(type, it, base), job = newJob(id, 'vi');
      fileFor(src, false).then(null, function () { throw { kind: 'fail', msg: PREP_FAIL }; }).then(function (f) { return split(f, 2, job); }).then(function (files) {
        var by = {}; files.forEach(function (f) { var k = stemKind(f.name); if (k && !by[k]) by[k] = f; });
        if (!by[mode]) throw { kind: 'fail', msg: GET_FAIL };
        job.jobId = null; job.work.say(PH.down + '…', ''); job.work.bar(null); refresh();
        return Promise.all(['kv', 'rv'].map(function (k) { return by[k] ? fetchSound(by[k].url, VI[k][1]).then(function (m) { return [k, m]; }, function () { if (k === mode) throw 0; return null; }) : null; })).then(null, function () { throw { kind: 'fail', msg: GET_FAIL }; });
      }).then(function (got) {
        var add = {}; got.forEach(function (x) { if (x) add[key(base.concat([x[0]]))] = { mid: x[1].id, off: src.off }; });
        delete jobs[id]; pick = null; return setChain(type, id, base.concat([mode]), add).then(function (ok) { refresh(); if (ok) VE.toast(APPLIED); });
      }).catch(function (e) { pick = null; failed(id, e); });
    }
    function apply(mode) { var p = plan(mode); VE.pause(); if (p.chain) setChain(type, id, p.chain).then(function (ok) { pick = null; if (ok && mode !== 'none') VE.toast(APPLIED); rep(); }); else { pick = mode; run(mode); } }
    rep = panel({ title: 'Isolate voice', name: 'Isolate voice', hint: 'Keep only the voice of this clip, or only the music. The clip\'s sound is replaced.' }, function (b) {
      var it = item(), job = jobs[id], on = applied(), shown = pick || on, busy = job && job.tool === 'vi';
      if (job && !busy) return b.appendChild(card('hourglass_top', BUSY));
      var p = plan(shown), src = input(type, it, p.base || chainOf(it)), cost = A.price.split(src.sec, 2), opts = h('<div class="ve-aiopts' + (busy ? ' off' : '') + '"></div>');
      if (!busy && src.sec > 900 && on === 'none' && !plan('kv').chain) return b.appendChild(card('info', tooLong(15)));
      ['kv', 'rv', 'none'].forEach(function (k) {
        var o = option({ k: k, icon: VI[k][0], title: VI[k][1], sub: VI[k][2], on: shown === k, cost: k === 'none' || plan(k).chain ? null : cost, done: k === on && k !== 'none' && !busy });
        o.addEventListener('click', function () { if (jobs[id]) return; pick = k === on ? null : k; rep(); }); opts.appendChild(o);
      });
      b.appendChild(opts);
      if (busy) { b.appendChild(job.work.el); if (job.jobId) b.appendChild(stopBtn(job)); return; }
      b.appendChild(note(p.chain && shown !== on && shown !== 'none' ? REUSE : limitNote(15)));
      if (p.chain || shown === on) { var ab = plainBtn('Apply', 'apply', shown === on); ab.addEventListener('click', function () { apply(shown); }); b.appendChild(ab); }
      else b.appendChild(A.runRow({ label: 'Apply', cost: cost, note: VE.fmtDur(src.sec * 1000) + ' of sound', run: function () { apply(shown); } }));
    });
  };

  // ── Audio separator (audio items): the parts are kept with the item and added to the project one by one ──
  var STEM = { vocals: 'Vocals', no_vocals: 'Music', drums: 'Drums', bass: 'Bass', guitar: 'Guitar', piano: 'Piano', other: 'Other' }, STEM_ORDER = ['vocals', 'drums', 'bass', 'guitar', 'piano', 'no_vocals', 'other'];
  var SEP = [[2, 'Vocals + music', 'The song without vocals, and the vocals alone', 'mic'], [4, '4 parts', 'Vocals, drums, bass, other', 'graphic_eq'], [6, '6 parts', 'Vocals, drums, bass, guitar, piano, other', 'equalizer']];
  var player = null;
  function stopPlayer() { if (player) { player.pause(); player = null; } }
  K.panels.separator = function () {
    var s = target(['audio']); if (!s) return; var id = s.it.id, parts = 2, rep;
    function item() { var f = VE.find('audio', id); return f ? f.it : s.it; }
    function skey(n) { return key(chainOf(item())) + '|' + n; }
    function got(n) { var it = item(), l = it.ai && it.ai.s && it.ai.s[skey(n)]; l = (l || []).filter(function (x) { return VE.media[x.mid]; }); return l.length ? l : null; }
    function run() {
      var it = item(), n = parts, src = input('audio', it, chainOf(it)), sk = skey(n), job = newJob(id, 'sep'); job.parts = n;
      fileFor(src, false).then(null, function () { throw { kind: 'fail', msg: PREP_FAIL }; }).then(function (f) { return split(f, n, job); }).then(function (files) {
        job.jobId = null; job.work.say(PH.down + '…', ''); job.work.bar(null); refresh();
        files = files.map(function (f) { var k = String(f.name || '').replace(/\.[^.]+$/, '').toLowerCase(); return { k: k, n: STEM[k] || k, url: f.url }; }).sort(function (x, y) { return (STEM_ORDER.indexOf(x.k) + 99) % 99 - (STEM_ORDER.indexOf(y.k) + 99) % 99; });
        return Promise.all(files.map(function (f) { return fetchSound(f.url, f.n).then(function (m) { return { n: f.n, mid: m.id }; }); })).then(null, function () { throw { kind: 'fail', msg: GET_FAIL }; });
      }).then(function (list) {
        delete jobs[id]; var f = VE.find('audio', id); if (!f) return refresh();
        change(function () { var ai = f.it.ai = f.it.ai || { chain: [], m: {} }; if (ai.src == null) ai.src = f.it.mid; (ai.s = ai.s || {})[sk] = list; });
        refresh(); VE.toast('Audio separation is ready!');
      }).catch(function (e) { failed(id, e); });
    }
    rep = panel({ title: 'Audio separator', name: 'Audio separator', hint: 'Removes the vocals from a song, or splits it into its instruments. Choose what you want and get one file for each part.', closed: stopPlayer }, function (b) {
      var it = item(), job = jobs[id], busy = job && job.tool === 'sep', src = input('audio', it, chainOf(it));
      if (job && !busy) return b.appendChild(card('hourglass_top', BUSY));
      if (busy) parts = job.parts;
      if (!busy && src.sec > 900 && !got(2) && !got(4) && !got(6)) return b.appendChild(card('info', tooLong(15)));
      b.appendChild(K.label('Choose what you get')); var opts = h('<div class="ve-aiopts' + (busy ? ' off' : '') + '"></div>');
      SEP.forEach(function (x) {
        var o = option({ k: x[0], icon: x[3], title: x[1], sub: x[2], on: parts === x[0], cost: got(x[0]) ? null : A.price.split(src.sec, x[0]), done: !!got(x[0]) });
        o.addEventListener('click', function () { if (jobs[id]) return VE.toast('Please wait, processing in progress'); parts = x[0]; stopPlayer(); rep(); }); opts.appendChild(o);
      });
      b.appendChild(opts);
      if (busy) { b.appendChild(job.work.el); if (job.jobId) b.appendChild(stopBtn(job)); return; }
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
  // voices: GET /api/ai/tts/voices → { standard: [{ id, name, style, previewUrl }], google: [...], premium: [{ voice_id, name, labels, preview_url }] }
  var voices = null, voicesState = '', feel = 'plain';
  var FEEL = [['plain', 'Plain', ''], ['calm', 'Calm', 'calm and warm'], ['excited', 'Excited', 'excited and energetic'], ['sad', 'Sad', 'sad and quiet'], ['whisper', 'Whisper', 'whispering softly']];
  var TAGS = ['excited', 'whispers', 'laughs', 'sighs', 'sad', 'angry', 'curious', 'sarcastic'], TAG_RE = /\s*\[(excited|whispers|laughs|sighs|sad|angry|curious|sarcastic)\]/g;
  function loadVoices(then) {
    if (voices || voicesState === 'loading' || A.gate() !== 'ok') return; voicesState = 'loading';
    A.ask('/api/ai/tts/voices').then(function (r) {
      if (!r.ok) throw 0; var l = [];
      (r.j.premium || []).forEach(function (v) { var lb = v.labels || {}; if (v && v.voice_id) l.push({ id: 'elevenlabs:' + v.voice_id, provider: 'elevenlabs', vid: v.voice_id, name: v.name || 'Voice', desc: [lb.gender, lb.accent].filter(Boolean).join(', '), premium: true, url: v.preview_url || '' }); });
      [['standard', 'openai'], ['google', 'google']].forEach(function (g) { (r.j[g[0]] || []).forEach(function (v) { if (v && v.id) l.push({ id: g[1] + ':' + v.id, provider: g[1], vid: v.id, name: v.name || v.id, desc: v.style || '', premium: false, url: v.previewUrl || '' }); }); });
      voices = l; voicesState = l.length ? '' : 'none'; then();
    }).catch(function () { voicesState = 'failed'; then(); });
  }
  function voiceId() { var v = null; try { v = localStorage.getItem('ve_tts_voice'); } catch (e) {} return voices && voices.some(function (x) { return x.id === v; }) ? v : voices && voices[0] ? voices[0].id : null; }
  function voice() { var id = voiceId(); return voices ? voices.filter(function (x) { return x.id === id; })[0] || null : null; }
  function tierTitle(pre) { var n = A.rate(pre ? 'ttsPremiumCoinsPer1k' : 'ttsStandardCoinsPer1k'); return (pre ? 'Premium' : 'Standard') + ' · ' + (n === 1 ? '1 credit' : n + ' credits') + ' per 1,000 characters'; }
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
  K.panels.aiGen = function (kind) {
    var G = GEN[kind]; if (!G) return; var gen = null, ta = null, runEl = null, rep, inVoices = false, filter = 'all';
    function text() { return draft[kind].trim(); }
    function cost() { var n = text().length; if (kind === 'tts') { var v = voice(); return n && v ? A.price.tts(n, v.premium) : null; } return kind === 'sfx' ? A.price.sfx(lenOf.sfx) : A.price.music(); }
    function info() { if (kind === 'tts') { var v = voice(); return v ? v.name + ' · ' + (v.premium ? 'Premium' : 'Standard') : ''; } if (kind === 'music') return 'Same price for any length'; var n = A.rate('elevenlabsSfxCoinsPerSecond'); return n === 1 ? '1 credit per second' : n + ' credits per second'; }
    function paintRun() { if (!runEl) return; runEl.innerHTML = ''; runEl.appendChild(A.runRow({ label: 'Generate', cost: cost(), note: info(), off: kind === 'tts' && A.gate() === 'ok' && !voice(), run: start })); }
    function counter(el) { var n = draft[kind].length; el.hidden = kind !== 'tts' && n < G.max * 0.9; el.textContent = n + ' / ' + G.max + ' characters'; el.classList.toggle('amber', n >= G.max); }
    function setVoice(v) {
      try { localStorage.setItem('ve_tts_voice', v.id); } catch (e) {}
      if (!v.premium && TAG_RE.test(draft.tts)) { draft.tts = draft.tts.replace(TAG_RE, '').replace(/^\s+/, ''); VE.toast('Emotion tags removed: this voice would read them out loud.'); } TAG_RE.lastIndex = 0;
    }
    function main() { inVoices = false; stopSample(); K.page({ title: G.title, hint: G.intro, back: null, body: bodyFn }); }
    function voicesPage() {   // "Choose a voice": All / Premium / Standard, grouped by tier with the price of each tier
      inVoices = true;
      K.page({ title: 'Choose a voice', hint: '', back: main, body: function (b) {
        b.innerHTML = ''; b.classList.add('ve-aip'); var cur = voiceId();
        b.appendChild(K.seg([['all', 'All'], ['premium', 'Premium'], ['standard', 'Standard']], filter, function (v) { filter = v; stopSample(); rep(); }, 'vsm'));
        [true, false].forEach(function (pre) {
          if ((filter === 'premium' && !pre) || (filter === 'standard' && pre)) return; var l = (voices || []).filter(function (v) { return v.premium === pre; }); if (!l.length) return;
          b.appendChild(h('<b class="ve-langh" data-tier="' + (pre ? 'premium' : 'standard') + '">' + esc(tierTitle(pre)) + '</b>')); var list = h('<div class="ve-langs"></div>');
          l.forEach(function (v) {
            var r = h('<div class="ve-lang ve-vrow' + (v.id === cur ? ' on' : '') + '" role="button" tabindex="0" data-voice="' + esc(v.id) + '"><span><b>' + esc(v.name) + '</b><em>' + esc(v.desc) + '</em></span><i></i></div>'); r.insertBefore(playBtn(v), r.firstChild);
            r.addEventListener('click', function () { setVoice(v); main(); }); list.appendChild(r);
          });
          b.appendChild(list);
        });
      } });
    }
    function bodyFn(b) {
      b.innerHTML = ''; b.classList.add('ve-aip'); ta = null; runEl = null;
      if (gen) return b.appendChild(gen.work.el);
      var box = h('<div class="ve-aibox"><textarea class="ve-tin wide" rows="' + G.rows + '" maxlength="' + G.max + '" placeholder="' + esc(G.ph) + '" aria-label="' + esc(G.title) + '" data-ai="text"></textarea><span class="ve-info" data-ai="count"></span></div>'), cnt = box.querySelector('span');
      ta = box.querySelector('textarea'); ta.value = draft[kind]; counter(cnt); ta.addEventListener('input', function () { draft[kind] = ta.value; counter(cnt); paintRun(); }); b.appendChild(box);
      if (kind === 'tts') {
        loadVoices(function () { rep(); });
        if (A.gate() === 'ok') {
          b.appendChild(K.label('Voice')); var v0 = voice();
          if (!voices) b.appendChild(h('<p class="ve-info" data-ai="voices">' + (voicesState === 'failed' ? 'The voices could not be loaded. Close this and open it again.' : voicesState === 'none' ? 'No voices available' : 'Loading the voices…') + '</p>'));
          else {
            var quick = [v0].concat(voices.filter(function (v) { return v !== v0 && v.premium !== v0.premium; }).slice(0, 1), voices.filter(function (v) { return v !== v0 && v.premium === v0.premium; }).slice(0, 1)).filter(Boolean).slice(0, 3), row = h('<div class="ve-vchips"></div>');
            quick.forEach(function (v) {
              var c = h('<div class="ve-vchip' + (v === v0 ? ' on' : '') + '" role="button" tabindex="0" data-voice="' + esc(v.id) + '"><span><b>' + esc(v.name) + '</b><em>' + (v.premium ? 'Premium' : 'Standard') + (v.desc ? ' · ' + esc(v.desc) : '') + '</em></span></div>'); c.insertBefore(playBtn(v), c.firstChild);
              c.addEventListener('click', function () { if (v === voice()) return; setVoice(v); stopSample(); rep(); }); row.appendChild(c);
            });
            var all = h('<button class="ve-qbtn" data-ai="allvoices">All voices</button>'); all.addEventListener('click', voicesPage); row.appendChild(all); b.appendChild(row);
            b.appendChild(K.label('Feeling'));
            if (v0 && v0.premium) {
              var tags = h('<div class="ve-seg vsm scroll" data-ai="tags"></div>');
              TAGS.forEach(function (t) {
                var tb = h('<button>[' + t + ']</button>'); tb.addEventListener('pointerdown', function (e) { e.preventDefault(); });   // the cursor stays in the text
                tb.addEventListener('click', function () {
                  var at = document.activeElement === ta ? ta.selectionStart : ta.value.length, pre = ta.value.slice(0, at), ins = (pre && !/\s$/.test(pre) ? ' ' : '') + '[' + t + '] ';
                  if (ta.value.length + ins.length > G.max) return; ta.value = pre + ins + ta.value.slice(at); draft.tts = ta.value; ta.focus(); ta.selectionStart = ta.selectionEnd = at + ins.length; counter(cnt); paintRun();
                });
                tags.appendChild(tb);
              });
              b.appendChild(tags); b.appendChild(h('<p class="ve-info dim">Tap one to put it in the text where the voice should do it.</p>'));
            } else if (v0) b.appendChild(K.seg(FEEL.map(function (f) { return [f[0], f[1]]; }), feel, function (v) { feel = v; }, 'vsm scroll'));
          }
        }
      } else {
        b.appendChild(K.label('Ideas')); var ideas = h('<div class="ve-seg vsm scroll" data-ai="ideas"></div>');
        G.ideas.forEach(function (x) { var ib = h('<button>' + esc(x[0]) + '</button>'); ib.addEventListener('click', function () { draft[kind] = x[1]; ta.value = x[1]; counter(cnt); paintRun(); }); ideas.appendChild(ib); });
        b.appendChild(ideas); b.appendChild(K.label('Length'));
        var ls = K.seg(G.lens.map(function (n) { return [n, lenLabel(n)]; }), lenOf[kind], function (v) { lenOf[kind] = v; paintRun(); }, 'vsm'); ls.setAttribute('data-ai', 'length'); b.appendChild(ls);
      }
      runEl = h('<div data-ai="run"></div>'); b.appendChild(runEl); paintRun();
    }
    function start() {
      var t = text(); if (!t) return VE.toast(G.empty);
      var v = kind === 'tts' ? voice() : null, c = cost(), secs = lenOf[kind], ctl = { cancelled: false }, body = { deviceId: A.wallet, platform: 'web' };
      if (kind === 'tts') { body.provider = v.provider; body.voice = v.vid; body.text = t; var ins = (FEEL.filter(function (f) { return f[0] === feel; })[0] || [])[2]; if (!v.premium && ins) body.instructions = ins.slice(0, 200); }
      else if (kind === 'sfx') { body.text = t; body.durationSeconds = secs; } else { body.prompt = t; body.durationSeconds = secs; }
      var work = A.work({ cancel: function () { ctl.cancelled = true; if (ctl.abort) ctl.abort(); } }); gen = { work: work, ctl: ctl }; stopSample(); VE.pause(); rep();
      work.say(PH.work + '…', kind === 'music' ? 'This can take a minute or two.' : '');
      A.ticket({ tool: G.tool, cost: c, detail: kind === 'tts' ? t.length : secs, ctl: ctl, send: function (cid) { body.chargeId = cid; body.clientRequestId = A.uuid(); return A.sound(G.path, body, ctl); } }).then(function (r) {
        return VE.addBlobMedia(r.blob, G.item + '.mp3', 'audio').then(null, function () { throw { kind: 'fail', msg: 'The sound was made, but this browser could not open it. Write to us on the Support page.' }; });
      }).then(function (m) {
        gen = null; draft[kind] = ''; var at = st.pos; if (st.panelOpen && runElOpen()) K.close(); VE.addAudioItem(m, G.item, at); VE.toast('Added to your project.');
      }, function (e) {
        gen = null; e = e || {}; if (runElOpen()) rep();
        if (e.kind === 'need') return A.needCredits(e.cost || c);
        if (e.kind === 'cancel') return VE.toast(e.msg ? 'Cancelled. ' + e.msg : 'Cancelled');
        A.fail(e.code === 'content_rejected' ? 'This one was not accepted' : 'It was not made', e.msg || 'Something went wrong on the way.');
      });
    }
    var open = true; function runElOpen() { return open; }
    rep = panel({ title: G.title, name: G.title, hint: G.intro, done: function () { if (!gen) K.close(); }, closed: function () { open = false; stopSample(); if (gen) { gen.ctl.cancelled = true; if (gen.ctl.abort) gen.ctl.abort(); } } }, bodyFn);
  };
})();
