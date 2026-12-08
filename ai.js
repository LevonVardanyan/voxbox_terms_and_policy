// VoxBox AI tools on the web (/ai/). Every run is paid with credits from the visitor's
// VoxBox account and runs on our server. The only credential here is the visitor's own
// Firebase sign-in token; the app's server key is never used on the website.
(function () {
  'use strict';
  var root = document.getElementById('ai'), strip = document.querySelector('[data-ai-index]');
  if (!root && !strip) return;
  window.vbSessionPage = true;   // site.js: this page reports the balance in the top bar itself (vbCredits)
  var box = root ? root.closest('.aibox') : null, key = root ? root.getAttribute('data-tool') : '';
  var isFile = root ? root.getAttribute('data-kind') === 'file' : false;
  function $(s) { return root.querySelector(s); }
  function $$(s) { return Array.prototype.slice.call((root || strip).querySelectorAll(s)); }

  var API = String(window.VB_API || 'https://multitrack.bolola.org').replace(/\/+$/, '');
  var V = 'https://www.gstatic.com/firebasejs/10.14.1/';
  // The same public web config the Account page uses (account.js).
  var CFG = { apiKey: 'AIzaSyCTxIC36K2DGT_II4pD4eVOsMAUXghMxRg', authDomain: 'zazabeatbox-209612.firebaseapp.com', projectId: 'zazabeatbox-209612', appId: '1:541942196400:web:c2c784f91a91aa1c46f375' };
  // The price list the app and the server both read (Firestore pricing/ai_tools, public read).
  var PRICES_URL = window.VB_PRICES || 'https://firestore.googleapis.com/v1/projects/' + CFG.projectId + '/databases/(default)/documents/pricing/ai_tools?key=' + CFG.apiKey;
  var MB = 1024 * 1024, MAX_BYTES = 95 * MB;

  // ── prices: the same arithmetic as the server's lib/ai_pricing.js ──
  var D = { // its DEFAULTS, used until the live list loads
    separation_0_3min_2stems: 3, separation_0_3min_4stems: 4, separation_0_3min_6stems: 5,
    separation_3_5min_2stems: 4, separation_3_5min_4stems: 6, separation_3_5min_6stems: 7,
    separation_5_10min_2stems: 7, separation_5_10min_4stems: 9, separation_5_10min_6stems: 12,
    separation_10_15min_2stems: 10, separation_10_15min_4stems: 15, separation_10_15min_6stems: 19,
    denoise_0_2min: 5, denoise_2_5min: 12, denoise_5_10min: 20,
    ttsStandardCoinsPer1k: 5, ttsPremiumCoinsPer1k: 25, sttCoinsPerMinute: 1, autoCaptionsCoinsPerMinute: 2,
    elevenlabsSfxCoinsPerSecond: 6, musicGenFlatCost: 20,
    voiceChangeCoinsPerMinute: 15, voiceChangeMinCoins: 5, songFlatCost: 30
  };
  var P = {};
  function int(k) { var n = Math.trunc(Number(P[k])); return isFinite(n) && P[k] != null && P[k] !== '' ? n : D[k]; }  // _int()
  function rate(k) { var n = Math.trunc(Number(P[k])); return n > 0 ? n : D[k]; }                                        // _rate()
  function sepBucket(sec) { var m = sec / 60; return m <= 3 ? '0_3min' : m <= 5 ? '3_5min' : m <= 10 ? '5_10min' : '10_15min'; }
  var PRICE = {
    split: function (s) { if (!(s.dur > 0)) return null; var st = +s.opt.stems; return int('separation_' + sepBucket(s.dur) + '_' + (st === 4 ? '4stems' : st === 6 ? '6stems' : '2stems')); },
    denoise: function (s) { if (!(s.dur > 0)) return null; var m = s.dur / 60; return int(m <= 2 ? 'denoise_0_2min' : m <= 5 ? 'denoise_2_5min' : 'denoise_5_10min'); },
    tts: function (s) { var n = text('text').length; if (!n) return null; return Math.max(1, Math.ceil(n * int(premium() ? 'ttsPremiumCoinsPer1k' : 'ttsStandardCoinsPer1k') / 1000)); },
    stt: function (s) { if (!(s.dur > 0)) return null; return Math.max(1, Math.ceil(s.dur / 60 * int('sttCoinsPerMinute'))); },
    sfx: function (s) { return Math.max(1, Math.round(+s.opt.seconds) * int('elevenlabsSfxCoinsPerSecond')); },
    music: function () { return int('musicGenFlatCost'); },
    song: function () { return rate('songFlatCost'); },
    voice: function (s) { if (!(s.dur > 0)) return null; return Math.max(rate('voiceChangeMinCoins'), Math.ceil(s.dur / 60 * rate('voiceChangeCoinsPerMinute') - 1e-6)); },
    karaoke: function (s) {
      if (!(s.dur > 0)) return null;
      var b = s.dur <= 180 ? '0_3min' : s.dur <= 300 ? '3_5min' : s.dur <= 600 ? '5_10min' : '10_15min';
      return rate('separation_' + b + '_2stems') + Math.max(1, Math.ceil(s.dur / 60 * rate('autoCaptionsCoinsPerMinute')));
    }
  };
  function loadPrices() {
    return fetch(PRICES_URL).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !j.fields) return;
      Object.keys(j.fields).forEach(function (k) { var f = j.fields[k], v = f.integerValue != null ? f.integerValue : f.doubleValue != null ? f.doubleValue : f.stringValue; if (v != null) P[k] = v; });
    }).catch(function () {});
  }

  // ── what each tool needs ──
  var JOB = { song: 'song', voice: 'voice_change', karaoke: 'karaoke' };   // tools that run as a server job (routes/tools.js)
  var LIMIT = {
    split: { max: 900, long: 'This song is longer than 15 minutes. Cut it shorter first.' },
    denoise: { max: 600, long: 'This recording is longer than 10 minutes. Cut it shorter first.' },
    voice: { min: 1, max: 300, bytes: 50 * MB, long: 'This recording is longer than 5 minutes. Cut it shorter first.', short: 'This recording is too short.' },
    karaoke: { min: 10, max: 600, long: 'This song is longer than 10 minutes. Cut it shorter first.', short: 'This song is shorter than 10 seconds.' },
    stt: {}
  };
  var NEEDS_MP3 = { split: 1, denoise: 1 };   // those two routes take MP3 or WAV only; other files are turned into MP3 here first

  var A = { ready: false, user: null, error: false };
  var S = { credits: null, wallet: null, sessErr: false, off: false, busy: false, file: null, dur: 0, base: '', over: null, rid: null, uploadId: null,
            opt: { stems: '2', length: '0', seconds: 0, instrumental: false, removeNoise: false }, voices: null, cancel: null, stop: false, pick: 0, uid: null };

  // ── small helpers ──
  function credits(n) { return n + (n === 1 ? ' credit' : ' credits'); }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function uuid() { return (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2); }
  function clock(s) { s = Math.max(0, Math.round(s)); var m = Math.floor(s / 60), r = s % 60; return m + ':' + (r < 10 ? '0' : '') + r; }
  function span(s) { s = Math.round(s); return s < 60 ? s + (s === 1 ? ' second' : ' seconds') : (s % 60 ? Math.floor(s / 60) + ' min ' + (s % 60) + ' s' : (s / 60) + (s === 60 ? ' minute' : ' minutes')); }
  function text(k) { var e = root && $('textarea[data-k="' + k + '"]'); return e ? e.value.trim() : ''; }
  function premium() { var v = $('select[data-k="voice"]'); return !!v && v.value.indexOf('elevenlabs:') === 0; }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function store(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} return null; }
  function leaveGuard(on) { window.onbeforeunload = on ? function (e) { e.preventDefault(); e.returnValue = ''; return ''; } : null; }

  // ── talking to the server ──
  // Signed out (perhaps in another tab) → rejects { signedOut: true }.
  function token() { return A.user ? Promise.resolve(A.user.token()) : Promise.reject({ signedOut: true }); }
  function me() { return A.user ? A.user.uid : S.uid; }
  // → Response. Throws { net: true } when the server could not be reached, { signedOut: true } when nobody is signed in.
  function call(path, opt) {
    opt = opt || {};
    return token().then(function (tok) {
      var h = { Authorization: 'Bearer ' + tok }, body;
      if (opt.json) { h['Content-Type'] = 'application/json'; body = JSON.stringify(opt.json); }
      return fetch(API + path, { method: opt.method || (body ? 'POST' : 'GET'), headers: h, body: body });
    }).catch(function (e) { throw e && e.signedOut ? e : { net: true }; });
  }
  // → { ok, status, j }
  function ask(path, opt) {
    return call(path, opt).then(function (r) {
      return r.text().then(function (t) { var j = {}; try { j = JSON.parse(t) || {}; } catch (e) {} return { ok: r.ok, status: r.status, j: j }; }, function () { throw { net: true }; });
    });
  }
  // A file upload with real progress (xfer.js), shown on the working screen: "Uploading 3.1 / 7.0 MB · 44%", then
  // "Processing…" with `sub` under it. Cancel is offered while the file is still being sent; once it is all on the server
  // the answer is awaited and used. → { ok, status, j }; throws { net: true, sent, aborted (Cancel was pressed) }.
  function upload(path, form, sub) {
    var X = window.vbXfer, ctl = {};
    return token().catch(function (e) { throw { net: true, sent: false, signedOut: !!(e && e.signedOut) }; }).then(function (tok) {
      canCancel(function () { if (ctl.cancel && ctl.cancel()) $('[data-cancel]').disabled = true; else canCancel(null); });
      return X.upload({ url: API + path, token: tok, form: form, ctl: ctl, onProgress: function (s) {
        if (s.phase === 'wait') { canCancel(null); work(X.label(s), null, sub || 'Keep this page open.'); return; }
        var f = X.frac(s); work(X.label(s), f == null ? null : f * 100, 'Keep this page open.'); $('[data-pct]').textContent = '';
      } });
    }).then(function (r) { canCancel(null); return r; }, function (e) { canCancel(null); throw e; });
  }
  // Plain words for an answer that is not a success.
  function why(r) {
    var c = r.j.code, s = r.status, reason = r.j.reason;
    if (s === 401) return 'Your sign-in has expired. Open the Account page and sign in again.';
    if (c === 'blocked') return 'This account cannot use the AI tools.';
    if (reason === 'too_short' || reason === 'too_long') return (r.j.error || 'This file has the wrong length') + '.';
    if (reason === 'daily_limit') return 'You reached today\'s limit for this tool. Try again tomorrow.';
    if (reason === 'too_many_running') return 'Wait for your other run to finish first.';
    if (c === 'content_rejected') return 'This was not allowed by the safety check. Try different words.';
    if (c === 'no_speech') return 'We did not find any speech in this file.';
    if (c === 'file_too_large' || s === 413) return isFile ? 'This file is too large.' : 'This text is too long.';
    if (c === 'unsupported_format' || s === 415) return 'We could not read this file. Try an MP3 or WAV file.';
    if (c === 'rate_limit_exceeded' || s === 429) return 'Too many requests right now. Wait a minute and try again.';
    if (c === 'tool_unavailable' || c === 'insufficient_quota' || c === 'payment_unconfirmed' || s === 503) return 'The service is busy right now. Try again in a few minutes.';
    if (s === 404) return 'This tool is not available right now.';
    return 'Something went wrong on our side.';
  }
  function taken(r) { return r.status >= 500 ? ' If credits were taken, they were returned.' : ' No credits were taken.'; }

  // ── screen ──
  function setState(s) {
    root.setAttribute('data-state', s);
    box.setAttribute('data-step', s === 'empty' || s === 'loading' ? 1 : s === 'ready' ? (isFile || text('text') ? 2 : 1) : 3);
  }
  function setCredits(j) { if (j && j.balance != null) { S.credits = (+j.balance || 0) + (+j.bonusBalance || 0); paint(); if (window.vbCredits) window.vbCredits(S.credits); } }
  function price() { if (!root) return null; var p = PRICE[key](S); return p == null ? null : (S.over != null ? S.over : p); }
  function valid() {
    if (isFile && !S.file) return false;
    if (!isFile && !text('text')) return false;
    if (key === 'tts' || key === 'voice') { var v = $('select[data-k="voice"]'); if (!v.value) return false; }
    return true;
  }
  function gate() {
    if (!A.ready) return 'checking';
    if (A.error) return 'offline';
    if (!A.user) return 'signin';
    if (S.sessErr) return 'offline';
    if (S.credits == null) return 'checking';
    if (S.off) return 'off';
    var p = price();
    return p != null && p > S.credits ? 'need' : 'ok';
  }
  function paint() {
    var g = gate();
    $$('[data-bal]').forEach(function (e) { e.textContent = S.credits == null ? '…' : credits(S.credits); });
    if (strip) strip.setAttribute('data-gate', g === 'ok' || g === 'need' || g === 'off' ? 'in' : g);
    if (!root) return;
    var p = price();
    root.setAttribute('data-gate', g);
    $('[data-price]').textContent = p == null ? '…' : credits(p);
    $('[data-pnote]').textContent = note(p);
    if (g === 'need') $('[data-need]').textContent = (p - S.credits) + ' more ' + (p - S.credits === 1 ? 'credit' : 'credits');
    $('[data-run]').disabled = !(g === 'ok' && p != null && valid() && !S.busy);
    if (root.getAttribute('data-state') === 'ready') setState('ready');
  }
  // One line under the price that says how it is counted.
  function note(p) {
    if (key === 'tts') { var n = text('text').length; return n ? n.toLocaleString('en') + (n === 1 ? ' letter. ' : ' letters. ') + int(premium() ? 'ttsPremiumCoinsPer1k' : 'ttsStandardCoinsPer1k') + ' credits for every 1,000 letters.' : 'Type your text to see the price.'; }
    if (key === 'sfx') return int('elevenlabsSfxCoinsPerSecond') + ' credits for every second.';
    if (key === 'music' || key === 'song') return 'The same price for any length.';
    if (p == null) return '';
    if (key === 'stt') return 'For ' + span(S.dur) + ' of sound.';
    return 'For a file of ' + clock(S.dur) + '.';
  }
  function say(t) { $('[data-msg]').textContent = t || ''; }
  // The "working" screen. pct null = the server gives no progress for this step.
  function work(msg, pct, sub) {
    setState('saving');
    $('[data-wmsg]').textContent = msg;
    var bar = $('.ai-bar');
    bar.classList.toggle('ind', pct == null);
    $('[data-bar]').style.width = pct == null ? '' : Math.max(2, Math.min(100, pct)) + '%';
    $('[data-pct]').textContent = pct == null ? '' : Math.round(pct) + '%';
    if (sub !== undefined) $('[data-wsub]').textContent = sub || '';
  }
  function canCancel(fn) { S.cancel = fn; var b = $('[data-cancel]'); b.hidden = !fn; b.disabled = false; }
  // Back to the settings with a message; the balance is read again from the server.
  function back(msg) {
    S.busy = false; S.stop = false; leaveGuard(false); canCancel(null);
    setState(isFile && !S.file ? 'empty' : 'ready'); say(msg);
    if (isFile && !S.file && msg) $('[data-err]').textContent = msg;
    paint(); balance();
  }
  function done(title, parts, tail) {
    S.busy = false; S.stop = false; leaveGuard(false); canCancel(null);
    var out = $('[data-out]'); clearOut(out);
    parts.forEach(function (p) { if (p) out.appendChild(p); });
    if (tail) out.appendChild(el('p', 'small', tail));
    $('[data-dtitle]').textContent = title;
    setState('done'); balance();
  }
  function balance() {
    if (!A.user || !S.wallet) return Promise.resolve();
    return ask('/api/credits/status', { json: { deviceId: S.wallet } }).then(function (r) { if (r.ok) setCredits(r.j); }, function () {});
  }

  // ── result pieces ──
  var playing = null;
  function save(blob, name) { var a = el('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000); }
  // One sound: play, seek, download. src is a blob or a link on our server / the provider.
  function player(label, src, fileName) {
    var url = typeof src === 'string' ? src : URL.createObjectURL(src);   // a blob's link is let go by row.free()
    var row = el('div', 'ai-pl'), a = new Audio(); a.preload = 'metadata'; a.src = url;
    var btn = el('button', 'play'); btn.type = 'button'; btn.setAttribute('aria-label', 'Play ' + label);
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor" class="i-play"><path d="M8 5v14l11-7z"/></svg><svg viewBox="0 0 24 24" fill="currentColor" class="i-stop"><path d="M7 6h4v12H7zM13 6h4v12h-4z"/></svg>';
    var mid = el('div', 't'), top = el('div', 'h'), name = el('b', '', label), time = el('span', '', '0:00');
    var seek = el('input'); seek.type = 'range'; seek.min = 0; seek.max = 1000; seek.value = 0; seek.setAttribute('aria-label', 'Position in ' + label);
    top.appendChild(name); top.appendChild(time); mid.appendChild(top); mid.appendChild(seek);
    row.appendChild(btn); row.appendChild(mid);
    function t() { var d = isFinite(a.duration) ? a.duration : 0; time.textContent = clock(a.currentTime) + (d ? ' / ' + clock(d) : ''); if (d && !seek.matches(':active')) seek.value = Math.round(a.currentTime / d * 1000); }
    a.addEventListener('loadedmetadata', t); a.addEventListener('timeupdate', t);
    a.addEventListener('play', function () { if (playing && playing !== a) playing.pause(); playing = a; btn.classList.add('on'); });
    a.addEventListener('pause', function () { btn.classList.remove('on'); });
    a.addEventListener('ended', function () { a.currentTime = 0; });
    a.addEventListener('error', function () { time.textContent = 'This sound could not be loaded'; });
    btn.onclick = function () { if (a.paused) a.play().catch(function () {}); else a.pause(); };
    seek.oninput = function () { if (isFinite(a.duration)) a.currentTime = seek.value / 1000 * a.duration; };
    if (fileName) {
      var dl = el('button', 'chip ai-dl'); dl.type = 'button'; dl.innerHTML = '<span class="ms" aria-hidden="true">download</span><span>Save</span>'; dl.setAttribute('aria-label', 'Save ' + label);
      dl.onclick = function () {
        if (typeof src !== 'string') return save(src, fileName);
        dl.disabled = true;
        var X = window.vbXfer, words = dl.lastChild;
        X.download(url, function (s) { words.textContent = X.label(s, true); dl.setAttribute('aria-label', X.label(s)); })
          .then(function (b) { save(b, fileName); }, function () { window.open(url, '_blank', 'noopener'); })
          .then(function () { dl.disabled = false; words.textContent = 'Save'; dl.setAttribute('aria-label', 'Save ' + label); });
      };
      row.appendChild(dl);
    }
    row.stop = function () { a.pause(); };
    row.free = function () { a.pause(); if (typeof src !== 'string') { a.removeAttribute('src'); a.load(); URL.revokeObjectURL(url); } };
    return row;
  }
  // Empty a box of players, stopping them and letting go of their blob links.
  function clearOut(box) {
    Array.prototype.slice.call(box.children).forEach(function (c) { if (c.free) c.free(); else if (c.stop) c.stop(); });
    box.textContent = '';
  }
  function textBox(title, value, files) {
    var w = el('div', 'ai-text'), h = el('div', 'h'), ta = el('textarea'); ta.readOnly = true; ta.value = value; ta.rows = Math.min(14, Math.max(4, Math.ceil(value.length / 60)));
    h.appendChild(el('b', '', title));
    var copy = el('button', 'chip'); copy.type = 'button'; copy.innerHTML = '<span class="ms" aria-hidden="true">content_copy</span><span>Copy</span>'; copy.setAttribute('aria-label', 'Copy ' + title);
    copy.onclick = function () {
      var okFn = function () { copy.lastChild.textContent = 'Copied'; setTimeout(function () { copy.lastChild.textContent = 'Copy'; }, 1600); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(value).then(okFn, function () { ta.select(); document.execCommand('copy'); okFn(); });
      else { ta.select(); document.execCommand('copy'); okFn(); }
    };
    h.appendChild(copy);
    (files || []).forEach(function (f) {
      var b = el('button', 'chip'); b.type = 'button'; b.innerHTML = '<span class="ms" aria-hidden="true">download</span><span></span>'; b.lastChild.textContent = f.label;
      b.onclick = function () { save(new Blob([f.body], { type: 'text/plain;charset=utf-8' }), f.name); };
      h.appendChild(b);
    });
    w.appendChild(h); w.appendChild(ta);
    return w;
  }
  // Subtitle file from word timings: short lines, a new line after a pause.
  function srt(words) {
    var cues = [], cur = null;
    (words || []).forEach(function (w) {
      var t = String(w.word || '').trim(); if (!t) return;
      var s = +w.start || 0, e = Math.max(s, +w.end || 0);
      if (!cur || s - cur.end > 0.8 || cur.n >= 8 || cur.text.length + t.length > 42 || e - cur.start > 6) { cur = { start: s, end: e, text: t, n: 1 }; cues.push(cur); }
      else { cur.text += ' ' + t; cur.end = e; cur.n++; }
    });
    function ts(x) { var ms = Math.round(x * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms % 3600000 / 60000), s = Math.floor(ms % 60000 / 1000), r = ms % 1000; function p(n, l) { return ('000' + n).slice(-l); } return p(h, 2) + ':' + p(m, 2) + ':' + p(s, 2) + ',' + p(r, 3); }
    return cues.map(function (c, i) { return (i + 1) + '\n' + ts(c.start) + ' --> ' + ts(Math.max(c.end, c.start + 0.3)) + '\n' + c.text + '\n'; }).join('\n');
  }
  function wordFiles(textValue, words, base) {
    var f = [{ label: 'Text file', name: base + '.txt', body: textValue }], s = srt(words);
    if (s) f.push({ label: 'Subtitles (.srt)', name: base + '.srt', body: s });
    return f;
  }
  var KEEP = 'Save it now. We keep results for a short time only.';

  // ── choosing a file ──
  function mediaSeconds(file) {
    return new Promise(function (ok) {
      var a = document.createElement('audio'), u = URL.createObjectURL(file), end = function (d) { URL.revokeObjectURL(u); ok(isFinite(d) && d > 0 ? d : 0); };
      a.preload = 'metadata'; a.onloadedmetadata = function () { end(a.duration); }; a.onerror = function () { end(0); };
      setTimeout(function () { end(0); }, 15000); a.src = u;
    });
  }
  function decode(file) {
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return Promise.reject();
    return file.arrayBuffer().then(function (buf) { var ac = new AC(); return new Promise(function (ok, no) { ac.decodeAudioData(buf, ok, no); }).then(function (b) { if (ac.close) ac.close(); return b; }, function (e) { if (ac.close) ac.close(); throw e; }); });
  }
  function loadLame() {
    return new Promise(function (ok, no) { if (window.lamejs) return ok(); var s = document.createElement('script'); s.src = '/vendor/lame.min.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
  }
  function toMp3(b, onp, live) {
    function i16(f) { var o = new Int16Array(f.length); for (var i = 0; i < f.length; i++) { var v = Math.max(-1, Math.min(1, f[i])); o[i] = v < 0 ? v * 32768 : v * 32767; } return o; }
    return loadLame().then(function () {
      var ch = Math.min(2, b.numberOfChannels), enc = new lamejs.Mp3Encoder(ch, b.sampleRate, 160);
      var L = i16(b.getChannelData(0)), R = ch > 1 ? i16(b.getChannelData(1)) : null, out = [], pos = 0, step = 1152 * 40;
      return new Promise(function (ok) {
        (function go() {
          var end = Math.min(L.length, pos + step), d = R ? enc.encodeBuffer(L.subarray(pos, end), R.subarray(pos, end)) : enc.encodeBuffer(L.subarray(pos, end));
          if (d.length) out.push(new Uint8Array(d));
          pos = end; onp(pos / L.length);
          if (live && !live()) return ok(null);   // a newer file was chosen: stop encoding this one
          if (pos < L.length) setTimeout(go, 0); else { var f = enc.flush(); if (f.length) out.push(new Uint8Array(f)); ok(new Blob(out, { type: 'audio/mpeg' })); }
        })();
      });
    });
  }
  function fileError(t) { S.file = null; setState('empty'); $('[data-err]').textContent = t; paint(); }
  function picker(on) { var i = $('input[type=file]'); if (i) i.disabled = !on; var d = $('.drop'); if (d) d.classList.toggle('off', !on); }
  // Only the latest pick is kept: a file still being read when another one is chosen is dropped.
  function takeFile(f) {
    if (!f || S.busy) return;
    var lim = LIMIT[key] || {}, pick = ++S.pick, live = function () { return pick === S.pick; };
    $('[data-err]').textContent = ''; say('');
    if (f.size > 400 * MB) return fileError('This file is too large.');
    setState('loading'); $('[data-lmsg]').textContent = 'Opening…'; picker(false);
    var base = f.name.replace(/\.[^.]+$/, '') || 'sound', convert = NEEDS_MP3[key] && !/\.(mp3|wav)$/i.test(f.name);
    var job = convert
      ? decode(f).then(function (b) {
          if (lim.max && b.duration > lim.max) throw { tell: lim.long };
          if (!live()) throw { stale: true };
          return toMp3(b, function (p) { if (live()) $('[data-lmsg]').textContent = 'Getting your file ready… ' + Math.round(p * 100) + '%'; }, live).then(function (blob) {
            if (!blob) throw { stale: true };
            return { file: new File([blob], base + '.mp3', { type: 'audio/mpeg' }), dur: b.duration };
          });
        }, function () { throw { tell: 'We could not open this file. Try an MP3 or WAV file.' }; })
      : mediaSeconds(f).then(function (d) { return d > 0 ? d : decode(f).then(function (b) { return b.duration; }, function () { return 0; }); }).then(function (d) { return { file: f, dur: d }; });
    job.then(function (r) {
      if (!live()) return;
      picker(true);
      if (!(r.dur > 0)) throw { tell: 'We could not open this file. Try an MP3 or WAV file.' };
      if (lim.max && r.dur > lim.max) throw { tell: lim.long };
      if (lim.min && r.dur < lim.min) throw { tell: lim.short };
      if (r.file.size > (lim.bytes || MAX_BYTES)) throw { tell: 'This file is too large. The limit is ' + Math.round((lim.bytes || MAX_BYTES) / MB) + ' MB.' };
      S.file = r.file; S.dur = r.dur; S.base = base; S.over = null; S.rid = null; S.uploadId = null;
      $('[data-name]').textContent = f.name; $('[data-dur]').textContent = clock(r.dur) + ' · ' + (r.file.size / MB).toFixed(1) + ' MB';
      var o = $('[data-orig]'); clearOut(o); o.appendChild(player('Your file', r.file));
      setState('ready'); paint();
    }).catch(function (e) { if (!live()) return; picker(true); fileError((e && e.tell) || 'We could not open this file. Try an MP3 or WAV file.'); });
  }

  // ── credits that must come back (tts, speech to text, music, sound effect) ──
  // A charge is remembered until its run is settled, so a closed tab or a lost
  // connection still ends in a refund request the next time the page opens.
  function owed(id, add) { var q = store('vb_ai_refunds') || []; q = q.filter(function (x) { return x.id !== id; }); if (add) q.push({ id: id, uid: me(), t: Date.now() }); store('vb_ai_refunds', q.length ? q : null); }
  // → 'yes' | 'pending' | 'no' | 'later'
  function refund(id) {
    return ask('/api/credits/refund', { json: { deviceId: S.wallet, chargeId: id } }).then(function (r) {
      if (!r.ok || typeof r.j.refunded !== 'boolean') return 'later';
      owed(id, false); setCredits(r.j);
      return r.j.refunded ? 'yes' : r.j.pending ? 'pending' : 'no';
    }, function () { return 'later'; });
  }
  var REFUND = {
    yes: 'Your credits were returned.',
    pending: 'Your credits come back as soon as the server has checked this run.',
    no: 'The server did not return the credits. Write to us on the Support page and we will fix it.',
    later: 'We could not reach the server to return your credits yet. We try again when this page opens next.'
  };
  // ── a charge that is taken at most once (the server keeps one charge per idempotencyKey) ──
  // The key is written to vb_ai_pending BEFORE the request goes out, and stays until the answer is known. A
  // request whose answer was lost is asked again with the same key; one that never got an answer is looked up
  // with POST /api/credits/charge-status the next time a page opens, and a charge found there joins the
  // refund list above. The list is shared with the editor (ve/ai.js).
  var PENDING = 'vb_ai_pending', PEND_MAX = 6 * 3600 * 1000;
  function pend(k, add, extra) {
    var q = store(PENDING) || [], was = q.filter(function (x) { return x.k === k; })[0];
    q = q.filter(function (x) { return x.k !== k && Date.now() - x.t < PEND_MAX; });
    if (add) { var x = was || { k: k, uid: me(), t: Date.now() }; for (var n in extra || {}) x[n] = extra[n]; q.push(x); }
    store(PENDING, q.length ? q : null);
  }
  // body: the charge request. → { ok, status, j } like ask(); throws { net } / { signedOut } when no answer came.
  function chargeOnce(body) {
    var k = uuid(); body.idempotencyKey = k;
    pend(k, true, { tool: body.tool });
    function attempt(n) {
      return ask('/api/credits/charge', { json: body }).then(function (r) {
        if (r.status === 409 && r.j.code === 'charge_in_progress' && n < 4) return sleep(1500 * n).then(function () { return attempt(n + 1); });
        if (r.ok && r.j.chargeId) { owed(r.j.chargeId, true); pend(k, false); }
        else if (r.status < 500 && r.status !== 409) pend(k, false);   // a clear "no": nothing was taken
        else { pend(k, true, { lost: true }); if (r.status === 409) throw { net: true, key: k }; }   // unknown: settled by reconcile()
        return r;
      }, function (e) {
        if (e && e.key) throw e;
        if (n < 3 && !(e && e.signedOut)) return sleep(1200 * n).then(function () { return attempt(n + 1); });
        pend(k, true, { lost: true }); e = e || {}; e.key = k; throw e;
      });
    }
    return attempt(1);
  }
  // Charges whose answer never came: was the visitor charged? Then the credits come back through the refund list.
  // A key younger than two minutes may still be in use by another tab, unless its own tab gave up on it.
  // only: one key (this tab's own lost charge). → the chargeIds found charged (now on the refund list).
  function reconcile(only) {
    var found = [];
    var mine = (store(PENDING) || []).filter(function (x) { return x.uid === me() && Date.now() - x.t < PEND_MAX && (only ? x.k === only : x.lost || Date.now() - x.t > 120000); });
    return mine.reduce(function (p, x) {
      return p.then(function () {
        return ask('/api/credits/charge-status', { json: { deviceId: S.wallet, idempotencyKey: x.k } }).then(function (r) {
          if (!r.ok || r.j.inProgress) return;
          if (r.j.charged && !r.j.refunded && r.j.chargeId) { owed(r.j.chargeId, true); found.push(r.j.chargeId); }
          pend(x.k, false);
        }, function () {});
      });
    }, Promise.resolve()).then(function () { return found; });
  }
  function flushRefunds() {
    return reconcile().then(flushOwed);
  }
  function flushOwed() {
    if (!A.user) return Promise.resolve();
    var q = (store('vb_ai_refunds') || []).filter(function (x) { return x.uid === A.user.uid && Date.now() - x.t < 6 * 3600 * 1000; });
    var others = (store('vb_ai_refunds') || []).filter(function (x) { return x.uid !== A.user.uid && Date.now() - x.t < 6 * 3600 * 1000; });
    store('vb_ai_refunds', q.concat(others).length ? q.concat(others) : null);
    return q.reduce(function (p, x) { return p.then(function () { return refund(x.id); }); }, Promise.resolve());
  }
  // o: { tool, detail, send(chargeId) → { ok, status, j, blob }, ok(res) }
  function runTicket(o) {
    var cost = price();
    work('Starting…', null, 'Keep this page open.');
    chargeOnce({ deviceId: S.wallet, platform: 'web', tool: o.tool, cost: cost, detail: o.detail }).then(function (ch) {
      if (ch.status === 402) { setCredits(ch.j); return back(''); }
      if (!ch.ok || !ch.j.chargeId) return back(why(ch) + ' No credits were taken.');
      setCredits(ch.j);
      var id = ch.j.chargeId;   // already on the refund list (chargeOnce)
      return o.send(id).then(function (res) {
        if (res.ok) { owed(id, false); return o.ok(res); }
        return refund(id).then(function (rf) {
          if (res.status === 402 && res.j.cost > cost) { S.over = res.j.cost; return back('The price for this run is ' + credits(res.j.cost) + '. ' + REFUND[rf] + ' Press the button to run it at this price.'); }
          back(why(res) + ' ' + REFUND[rf]);
        });
      }, function (e) {
        if (e && e.signedOut) return back('You were signed out. ' + REFUND.later);
        return refund(id).then(function (rf) { back((e && e.aborted ? 'Stopped.' : 'The connection dropped before the result arrived.') + ' ' + REFUND[rf]); });
      });
    }, function (e) {
      if (e && e.signedOut) return back('You were signed out. Sign in again to run it. If credits were taken, they come back when you do.');
      // No answer to the charge: ask the server whether it went through and return the credits if it did.
      return reconcile(e && e.key).then(function (ids) {
        return ids.reduce(function (p, id) { return p.then(function () { return refund(id); }); }, Promise.resolve());
      }).then(function () {
        back('The connection dropped before the run started. If credits were taken, they are returned automatically, now or the next time this page opens.');
      });
    });
  }
  // A JSON request that answers with sound.
  function soundCall(path, body) {
    return call(path, { json: body }).then(function (r) {
      if (r.ok) return r.blob().then(function (b) { return { ok: true, status: r.status, j: {}, blob: b }; });
      return r.json().catch(function () { return {}; }).then(function (j) { return { ok: false, status: r.status, j: j || {} }; });
    });
  }

  // ── the tools ──
  var RUN = {
    // POST /api/ai/tts { deviceId, platform, provider, voice, text, chargeId, clientRequestId } → audio/mpeg
    tts: function () {
      var v = $('select[data-k="voice"]').value.split(':'), t = text('text');
      runTicket({ tool: 'tts', detail: t.length, send: function (id) {
        work('Making the voice…', null);
        return soundCall('/api/ai/tts', { deviceId: S.wallet, platform: 'web', provider: v[0], voice: v.slice(1).join(':'), text: t, chargeId: id, clientRequestId: uuid() });
      }, ok: function (res) { done('Your voice is ready', [player('Voice', res.blob, 'voxbox-voice.mp3')]); } });
    },
    // POST /api/ai/music { deviceId, platform, prompt, durationSeconds, chargeId, clientRequestId } → audio/mpeg
    music: function () {
      runTicket({ tool: 'music_gen', detail: +S.opt.seconds, send: function (id) {
        work('Making the music…', null, 'This can take a minute or two. Keep this page open.');
        return soundCall('/api/ai/music', { deviceId: S.wallet, platform: 'web', prompt: text('text'), durationSeconds: +S.opt.seconds, chargeId: id, clientRequestId: uuid() });
      }, ok: function (res) { done('Your music is ready', [player('Music', res.blob, 'voxbox-music.mp3')]); } });
    },
    // POST /api/ai/sfx { deviceId, platform, text, durationSeconds, chargeId, clientRequestId } → audio/mpeg
    sfx: function () {
      runTicket({ tool: 'sfx', detail: +S.opt.seconds, send: function (id) {
        work('Making the sound…', null);
        return soundCall('/api/ai/sfx', { deviceId: S.wallet, platform: 'web', text: text('text'), durationSeconds: +S.opt.seconds, chargeId: id, clientRequestId: uuid() });
      }, ok: function (res) { done('Your sound is ready', [player('Sound', res.blob, 'voxbox-sound.mp3')]); } });
    },
    // POST /api/ai/stt (multipart: audio, deviceId, platform, purpose, language?, chargeId, clientRequestId) → { text, words }
    stt: function () {
      runTicket({ tool: 'stt', detail: Math.round(S.dur), send: function (id) {
        var fd = new FormData(), lang = $('select[data-k="language"]').value;
        fd.append('deviceId', S.wallet); fd.append('platform', 'web'); fd.append('purpose', 'stt'); if (lang) fd.append('language', lang);
        fd.append('chargeId', id); fd.append('clientRequestId', uuid()); fd.append('audio', S.file, S.file.name);
        return upload('/api/ai/stt', fd, 'Listening and writing. This can take a minute. Keep this page open.');
      }, ok: function (res) {
        var t = String(res.j.text || '').trim() || (res.j.words || []).map(function (w) { return w.word; }).join(' ');
        done('Your text is ready', [textBox('Text', t, wordFiles(t, res.j.words, S.base))]);
      } });
    },
    // POST /api/spleeter/process (multipart: audio, stems, engine=demucs, async=true, deviceId, platform, clientRequestId) → { jobId }
    split: function () {
      var fd = new FormData();
      if (!S.rid) S.rid = uuid();
      fd.append('stems', S.opt.stems); fd.append('engine', 'demucs'); fd.append('async', 'true'); fd.append('deviceId', S.wallet); fd.append('platform', 'web');
      fd.append('clientRequestId', S.rid); fd.append('audio', S.file, S.file.name);
      upload('/api/spleeter/process', fd, 'Starting the split. Keep this page open.').then(function (r) {
        S.rid = null;
        if (r.status === 402) { if (r.j.cost) S.over = r.j.cost; setCredits(r.j); return back(''); }
        if (!r.ok || !r.j.jobId) return back(why(r) + taken(r));
        store('vb_ai_job_' + key, { id: r.j.jobId, uid: me(), base: S.base, t: Date.now() });
        pollSplit(r.j.jobId);
      }, function (e) { back(e && e.aborted ? 'Stopped. No credits were taken.' : 'The connection dropped while sending the file. Press the button to try again. You are not charged twice.'); });
    },
    // POST /api/denoise/process (multipart: audio, deviceId, platform) → { files: [{ name, url }] }; one long request
    denoise: function () {
      var fd = new FormData();
      fd.append('deviceId', S.wallet); fd.append('platform', 'web'); fd.append('audio', S.file, S.file.name);
      upload('/api/denoise/process', fd, 'Removing the noise. This can take a minute or two. Keep this page open.').then(function (r) {
        if (r.status === 402) { if (r.j.cost) S.over = r.j.cost; setCredits(r.j); return back(''); }
        var f = r.ok && r.j.files && r.j.files[0];
        if (!f || !f.url) return back((r.ok ? 'Something went wrong on our side.' : why(r)) + taken(r.ok ? { status: 500 } : r));
        var ext = (String(f.name || '').match(/\.[a-z0-9]+$/i) || ['.wav'])[0];
        done('The noise is removed', [player('Clean recording', f.url, S.base + ' - clean' + ext)], KEEP);
      }, function (e) {
        if (e.aborted && !e.sent) return back('Stopped. No credits were taken.');
        back(e.sent ? 'The connection dropped before the result arrived. Check your credits below. If they went down, the run finished but the result did not reach you: write to us on the Support page.'
                    : 'The connection dropped while sending the file. No credits were taken. Try again.');
      });
    }
  };
  // Signed out while a server run is going: stop asking, keep the run remembered (vb_ai_job_*) so it is picked up
  // again after the next sign-in (openSession).
  function signedOutMidRun() { back('Sign in again to see the result. Your run keeps going on our server.'); }
  var PART = { vocals: 'Voice', no_vocals: 'Music without the voice', drums: 'Drums', bass: 'Bass', other: 'Other sounds', guitar: 'Guitar', piano: 'Piano' };
  var SPLIT_PHASE = { compressing: 'Getting the song ready…', uploading: 'Getting the song ready…', processing: 'Splitting the song…', finalizing: 'Almost done…', done: 'Almost done…' };
  function splitDone(res, base) {
    var parts = ((res && res.files) || []).filter(function (f) { return f && f.url; }).map(function (f) {
      var id = String(f.name || '').replace(/\.[^.]+$/, ''), ext = (String(f.name || '').match(/\.[a-z0-9]+$/i) || ['.mp3'])[0], label = PART[id] || id;
      return player(label, f.url, (base || 'song') + ' - ' + label.toLowerCase() + ext);
    });
    if (!parts.length) return back('Something went wrong on our side. If credits were taken, they were returned.');
    done('Your song is split', parts, KEEP);
  }
  // GET /api/spleeter/progress/:jobId → { status, progress, phase, result | error }
  function pollSplit(id) {
    var saved = store('vb_ai_job_' + key) || {}, base = saved.base || S.base, miss = 0, path = '/api/spleeter/progress/' + encodeURIComponent(id);
    var halt = false, over = false;   // halt: a cancel is being asked; over: this run has ended
    S.busy = true; paint(); leaveGuard(false);
    function clear() { over = true; store('vb_ai_job_' + key, null); }
    function end(j) {
      if (j.status === 'completed') { clear(); splitDone(j.result, base); return true; }
      if (j.status === 'failed') { clear(); back('It did not work this time. Your credits were returned.'); return true; }
      if (j.status === 'cancelled') { clear(); back('Stopped. Your credits were returned.'); return true; }
      if (j.status === 'unknown') { clear(); back('The server no longer has this run. If you got no result, your credits were returned.'); return true; }
      return false;
    }
    // POST /api/spleeter/cancel/:jobId — the server returns the credits unless the run already finished
    canCancel(function () {
      $('[data-cancel]').disabled = true; halt = true;
      ask('/api/spleeter/cancel/' + encodeURIComponent(id), { method: 'POST', json: {} }).then(function (c) {
        return ask(path).then(function (r) { r.stopped = c.ok && c.j.status === 'cancelled'; return r; });
      }).then(function (r) {
        // A run that finished just before the cancel is not refunded: show its result.
        if (r.ok && r.j.status === 'completed') return end(r.j);
        if (r.stopped) { clear(); return back('Stopped. Your credits were returned.'); }
        if (r.ok && end(r.j)) return;
        halt = false; $('[data-cancel]').disabled = false; $('[data-wsub]').textContent = 'We could not stop it. It is still working.'; loop();
      }, function (e) { halt = false; if (e && e.signedOut) { over = true; return signedOutMidRun(); } $('[data-cancel]').disabled = false; $('[data-wsub]').textContent = 'No connection. It is still working.'; loop(); });
    });
    work('Splitting the song…', 2, 'You can leave this page open in another tab.');
    function loop() {
      if (halt || over) return;
      ask(path).then(function (r) {
        if (halt || over) return;
        if (r.status === 401) { over = true; return back('Your sign-in has expired. Sign in again on the Account page, then come back: your run keeps going.'); }
        if (!r.ok) { miss++; return sleep(3000).then(loop); }
        miss = 0;
        if (end(r.j)) return;
        work(SPLIT_PHASE[r.j.phase] || 'Working…', +r.j.progress || 2, 'You can leave this page open in another tab.');
        return sleep(1500).then(loop);
      }, function (e) {
        if (halt || over) return;
        if (e && e.signedOut) { over = true; return signedOutMidRun(); }
        miss++; $('[data-wsub]').textContent = 'Connection lost. Trying again…';
        return sleep(Math.min(8000, 2000 + miss * 500)).then(loop);
      });
    }
    loop();
  }

  // ── tools that run as a server job: song, voice changer, karaoke (routes/tools.js) ──
  var JOB_PHASE = { queued: 'Waiting to start…', preparing: 'Getting ready…', separating: 'Taking the singer out…', transcribing: 'Writing down the words…',
                    translating: 'Working…', generating: key === 'song' ? 'Making the song…' : key === 'voice' ? 'Changing the voice…' : 'Working…', syncing: 'Working…', finalizing: 'Almost done…', done: 'Almost done…' };
  function jobOptions() {
    if (key === 'song') return { description: text('text'), lyrics: S.opt.instrumental ? '' : text('lyrics'), instrumental: !!S.opt.instrumental, lengthSeconds: +S.opt.length || 0 };
    if (key === 'voice') return { voiceId: $('select[data-k="voice"]').value.split(':')[1], removeNoise: !!S.opt.removeNoise };
    return { lyrics: text('lyrics') };
  }
  function runJob() {
    var shown = price();
    function submit() {
      if (!S.rid) S.rid = uuid();
      work('Starting…', null, 'Keep this page open.');
      // POST /api/tools/jobs { deviceId, tool, clientRequestId, platform, inputs, options, quotedCost }
      ask('/api/tools/jobs', { json: { deviceId: S.wallet, tool: JOB[key], clientRequestId: S.rid, platform: 'web', inputs: isFile ? { audioUploadId: S.uploadId } : {}, options: jobOptions(), quotedCost: price() } }).then(function (r) {
        S.rid = null;
        if (r.status === 402) { if (r.j.cost) S.over = r.j.cost; setCredits(r.j); return back(''); }
        if (r.status === 409 && r.j.code === 'price_changed') { S.over = r.j.cost; return back('The price is now ' + credits(r.j.cost) + '. No credits were taken. Press the button to run it at this price.'); }
        if (r.j.reason === 'upload_not_found') { S.uploadId = null; return back('Your file is no longer on our server. No credits were taken. Press the button to send it again.'); }
        if (r.j.code === 'bad_request' && r.j.error && !r.j.reason && r.status === 400) return back(r.j.error + '. No credits were taken.');
        if (!r.ok || !r.j.jobId) return back(why(r) + taken(r));
        if (r.j.balance != null) setCredits(r.j);
        store('vb_ai_job_' + key, { id: r.j.jobId, uid: me(), base: S.base, t: Date.now() });
        pollJob(r.j.jobId);
      }, function () { back('The connection dropped. Press the button to try again. You are not charged twice.'); });
    }
    if (!isFile || S.uploadId) return submit();
    // POST /api/tools/upload (multipart: file, deviceId, role) → { uploadId, durationSeconds }
    var fd = new FormData(); fd.append('deviceId', S.wallet); fd.append('role', 'audio'); fd.append('file', S.file, S.file.name);
    upload('/api/tools/upload', fd, 'Checking the file. Keep this page open.').then(function (r) {
      if (!r.ok || !r.j.uploadId) return back(why(r) + ' No credits were taken.');
      S.uploadId = r.j.uploadId;
      if (r.j.durationSeconds > 0) S.dur = r.j.durationSeconds;   // the server's own measure: the price it will charge
      var now = price();
      if (now > shown) return back('The price for this file is ' + credits(now) + '. No credits were taken. Press the button to run it at this price.');
      submit();
    }, function (e) { back(e && e.aborted ? 'Stopped. No credits were taken.' : 'The connection dropped while sending the file. No credits were taken. Try again.'); });
  }
  function jobDone(res, base) {
    var d = (res && res.data) || {}, url = res && res.url;
    if (!url) return back('Something went wrong on our side. If credits were taken, they were returned.');
    if (key === 'song') {
      var title = String(d.title || 'Song');
      return done('Your song is ready', [player(title, url, title.replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.mp3'), d.lyrics ? textBox('Words', String(d.lyrics), [{ label: 'Text file', name: title + '.txt', body: String(d.lyrics) }]) : null], KEEP);
    }
    if (key === 'voice') return done('The new voice is ready', [player(d.voiceName ? 'Voice: ' + d.voiceName : 'New voice', url, (base || 'recording') + ' - new voice.mp3')], KEEP);
    var voc = ((res.files || []).filter(function (f) { return f.role === 'vocals' && f.url; })[0] || {}).url, words = d.words || [];
    var t = String(d.text || '').trim() || words.map(function (w) { return w.word; }).join(' ');
    done('Your karaoke is ready', [
      player('Music without the singer', url, (base || 'song') + ' - karaoke.mp3'),
      voc ? player('The singer only', voc, (base || 'song') + ' - singer.mp3') : null,
      t ? textBox('Words', t, wordFiles(t, words, (base || 'song') + ' - words')) : el('p', 'small', 'We did not hear any words in this song.')
    ], KEEP);
  }
  // GET /api/tools/jobs/:jobId?deviceId=… → { status, phase, progress, cancellable, result, code, error, refundState }
  function pollJob(id) {
    var saved = store('vb_ai_job_' + key) || {}, base = saved.base || S.base, miss = 0;
    var path = '/api/tools/jobs/' + encodeURIComponent(id);
    var halt = false, over = false;   // halt: a cancel is being asked; over: this run has ended
    S.busy = true; paint(); leaveGuard(false);
    function clear() { over = true; store('vb_ai_job_' + key, null); }
    function money(v) { return v.refundState === 'refunded' || v.refund ? ' Your credits were returned.' : v.refundState === 'not_charged' ? ' No credits were taken.' : ' Your credits are on their way back.'; }
    function end(v) {
      if (v.status === 'completed') { clear(); jobDone(v.result, base); return true; }
      if (v.status === 'failed') {
        clear();
        var m = v.code === 'content_rejected' ? (v.error && v.error !== 'The request was rejected by content moderation' ? v.error : 'This was not allowed by the safety check. Try different words.')
          : v.code === 'rate_limit_exceeded' || v.code === 'insufficient_quota' ? 'The service is busy right now. Try again in a few minutes.'
          : v.code === 'interrupted' ? 'The run was interrupted.' : 'It did not work this time.';
        back(m + money(v)); return true;
      }
      if (v.status === 'cancelled') { clear(); back('Stopped.' + money(v)); return true; }
      if (v.status === 'expired') { clear(); back('This result is no longer kept on our server.'); return true; }
      if (v.status === 'unknown') { clear(); back('The server has no record of this run. No credits were taken.'); return true; }
      return false;
    }
    function show(v) {
      work(JOB_PHASE[v.phase] || 'Working…', Math.max(2, +v.progress || 0), 'You can leave this page open in another tab.');
      // POST /api/tools/jobs/:jobId/cancel { deviceId } — only while the server says the run can be stopped
      if (v.cancellable && !S.cancel) canCancel(function () {
        $('[data-cancel]').disabled = true; halt = true;
        ask(path + '/cancel', { json: { deviceId: S.wallet } }).then(function (r) {
          if (r.ok && end(r.j)) return;
          halt = false; canCancel(null); $('[data-wsub]').textContent = 'It can no longer be stopped. It is still working.'; loop();
        }, function (e) { halt = false; if (e && e.signedOut) { over = true; return signedOutMidRun(); } $('[data-cancel]').disabled = false; $('[data-wsub]').textContent = 'No connection. It is still working.'; loop(); });
      });
      if (!v.cancellable && S.cancel) canCancel(null);
    }
    work('Starting…', 2, 'You can leave this page open in another tab.');
    function loop() {
      if (halt || over) return;
      ask(path + '?deviceId=' + encodeURIComponent(S.wallet)).then(function (r) {
        if (halt || over) return;
        if (r.status === 401) { over = true; return back('Your sign-in has expired. Sign in again on the Account page, then come back: your run keeps going.'); }
        if (!r.ok) { miss++; return sleep(3000).then(loop); }
        miss = 0;
        if (end(r.j)) return;
        show(r.j);
        return sleep(2000).then(loop);
      }, function (e) {
        if (halt || over) return;
        if (e && e.signedOut) { over = true; return signedOutMidRun(); }
        miss++; $('[data-wsub]').textContent = 'Connection lost. Trying again…';
        return sleep(Math.min(8000, 2000 + miss * 500)).then(loop);
      });
    }
    loop();
  }

  // ── voices (text to speech, voice changer): GET /api/ai/tts/voices ──
  function loadVoices() {
    var sel = $('select[data-k="voice"]');
    return ask('/api/ai/tts/voices').then(function (r) {
      if (!r.ok) throw 0;
      var groups = [], map = {};
      function group(label, list, provider, idKey, nameFn, urlKey) {
        var items = (list || []).filter(function (v) { return v && v[idKey]; }).map(function (v) { var id = provider + ':' + v[idKey]; map[id] = v[urlKey] || ''; return { id: id, name: nameFn(v) }; });
        if (items.length) groups.push({ label: label, items: items });
      }
      var std = function (v) { return v.name + (v.style ? ' · ' + v.style : ''); };
      var pre = function (v) { var l = v.labels || {}, more = [l.gender, l.accent].filter(Boolean).join(', '); return v.name + (more ? ' · ' + more : ''); };
      if (key === 'tts') {
        group('Voices', r.j.standard, 'openai', 'id', std, 'previewUrl');
        group('More voices', r.j.google, 'google', 'id', std, 'previewUrl');
        group('Premium voices (cost more)', r.j.premium, 'elevenlabs', 'voice_id', pre, 'preview_url');
      } else {
        group('Voices', (r.j.premium || []).filter(function (v) { return /^[A-Za-z0-9]{8,64}$/.test(v.voice_id || ''); }), 'elevenlabs', 'voice_id', pre, 'preview_url');
      }
      sel.textContent = '';
      if (!groups.length) { S.off = true; sel.appendChild(new Option('No voices right now', '')); return; }
      groups.forEach(function (g) { var og = document.createElement('optgroup'); og.label = g.label; g.items.forEach(function (i) { og.appendChild(new Option(i.name, i.id)); }); sel.appendChild(og); });
      sel.disabled = false; S.voices = map; sampleBtn();
    });
  }
  var sample = null;
  function sampleBtn() { var b = $('[data-sample]'), v = $('select[data-k="voice"]'); if (!b) return; if (sample) { sample.pause(); sample = null; } b.textContent = 'Hear it'; b.hidden = !(S.voices && S.voices[v.value]); }

  // ── account ──
  // POST /api/account/session → { walletId, balance, bonusBalance }
  function openSession() {
    S.sessErr = false; S.credits = null; S.off = false; paint();
    return ask('/api/account/session', { method: 'POST', json: {} }).then(function (r) {
      if (!r.ok || !r.j.walletId) throw r;
      S.wallet = r.j.walletId; setCredits(r.j); if (window.vbSetPro) window.vbSetPro(r.j.pro);
      if (!root) return;
      var more = [flushRefunds()];
      if (key === 'tts' || key === 'voice') more.push(loadVoices());
      // GET /api/tools/catalog → is this tool switched on, and its live prices
      if (JOB[key]) more.push(ask('/api/tools/catalog').then(function (c) {
        if (!c.ok) throw c;
        var t = (c.j.tools || []).filter(function (x) { return x.id === JOB[key]; })[0], pr = (t && t.pricing) || {};
        if (!t || t.enabled !== true) { S.off = true; return; }
        if (key === 'song' && pr.flat > 0) P.songFlatCost = pr.flat;
        if (key === 'voice') { if (pr.perMinute > 0) P.voiceChangeCoinsPerMinute = pr.perMinute; if (pr.min > 0) P.voiceChangeMinCoins = pr.min; }
        if (key === 'karaoke') {
          (pr.separation2Stems || []).forEach(function (b) { var k = { 180: '0_3min', 300: '3_5min', 600: '5_10min', 900: '10_15min' }[b.maxSeconds]; if (k && b.cost > 0) P['separation_' + k + '_2stems'] = b.cost; });
          if (pr.captionsPerMinute > 0) P.autoCaptionsCoinsPerMinute = pr.captionsPerMinute;
        }
      }));
      return Promise.all(more).then(function () {
        paint();
        var j = store('vb_ai_job_' + key);   // a run that was still going when the page was closed
        if (j && A.user && j.uid === A.user.uid && Date.now() - j.t < 47 * 3600 * 1000 && !S.busy) { say(''); (JOB[key] ? pollJob : pollSplit)(j.id); }
      });
    }).catch(function (e) {
      S.sessErr = true; if (window.vbCredits) window.vbCredits(null);
      var w = root && $('[data-offwhy]');
      if (w) w.textContent = e && e.net ? 'Check your internet connection.' : e && e.status === 401 ? 'Your sign-in has expired. Sign in again on the Account page.' : 'The server did not answer. Try again in a minute.';
      paint();
    });
  }
  function setUser(u) {
    A.ready = true; A.error = false; A.user = u; S.wallet = null; S.credits = null; S.sessErr = false; if (u) S.uid = u.uid;
    if (!u && window.vbCredits) window.vbCredits(null);
    paint();
    if (u) openSession();
  }
  function script(src) { return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }
  function startAuth() {
    // Tests: window.__aiAuth = { uid, token: async () => '…' } or null (signed out) replaces the real sign-in.
    if (window.__aiAuth !== undefined) return setUser(window.__aiAuth ? { uid: window.__aiAuth.uid, token: window.__aiAuth.token } : null);
    A.ready = false; A.error = false; paint();
    script(V + 'firebase-app-compat.js').then(function () { return script(V + 'firebase-auth-compat.js'); }).then(function () {
      if (!firebase.apps.length) firebase.initializeApp(CFG);
      firebase.auth().onAuthStateChanged(function (u) { setUser(u ? { uid: u.uid, token: function () { return u.getIdToken(); } } : null); });
    }).catch(function () {
      A.ready = true; A.error = true;
      var w = root && $('[data-offwhy]'); if (w) w.textContent = 'The sign-in service could not be loaded. Check your internet connection.';
      paint();
    });
  }

  // ── wiring ──
  (root || strip).addEventListener('click', function (e) {
    var t = e.target.closest('[data-retry],[data-run],[data-cancel],[data-change],[data-again],[data-pick],[data-toggle],[data-sample]'); if (!t) return;
    if (t.hasAttribute('data-retry')) { if (A.error) startAuth(); else if (A.user) openSession(); return; }
    if (!root) return;
    if (t.hasAttribute('data-run')) {
      if (t.disabled || S.busy) return;
      S.busy = true; say(''); leaveGuard(true); paint();
      return JOB[key] ? runJob() : RUN[key]();
    }
    if (t.hasAttribute('data-cancel')) { if (S.cancel) S.cancel(); return; }
    if (t.hasAttribute('data-change') || t.hasAttribute('data-again')) {
      if (playing) playing.pause();
      clearOut($('[data-out]'));
      S.over = null; S.rid = null; say('');
      if (isFile) { S.pick++; picker(true); S.file = null; S.uploadId = null; $('input[type=file]').value = ''; $('[data-err]').textContent = ''; clearOut($('[data-orig]')); setState('empty'); } else setState('ready');
      return paint();
    }
    if (t.hasAttribute('data-pick')) {
      $$('[data-pick="' + t.getAttribute('data-pick') + '"]').forEach(function (b) { b.classList.toggle('on', b === t); });
      S.opt[t.getAttribute('data-pick')] = t.getAttribute('data-v'); S.over = null; S.rid = null; return paint();
    }
    if (t.hasAttribute('data-toggle')) {
      var k = t.getAttribute('data-toggle'); S.opt[k] = !S.opt[k]; t.classList.toggle('on', S.opt[k]); S.rid = null;
      if (k === 'instrumental') { var ly = $('textarea[data-k="lyrics"]'); ly.disabled = S.opt[k]; ly.closest('.ai-field').classList.toggle('offf', S.opt[k]); }
      return paint();
    }
    if (t.hasAttribute('data-sample')) {
      if (sample) { sample.pause(); sample = null; t.textContent = 'Hear it'; return; }
      var u = S.voices && S.voices[$('select[data-k="voice"]').value]; if (!u) return;
      if (playing) playing.pause();
      sample = new Audio(u); t.textContent = 'Stop';
      sample.onended = sample.onerror = function () { sample = null; t.textContent = 'Hear it'; };
      sample.play().catch(function () { sample = null; t.textContent = 'Hear it'; });
    }
  });
  if (root) {
    root.addEventListener('input', function (e) {
      var t = e.target, k = t.getAttribute && t.getAttribute('data-k'); if (!k) return;
      S.over = null; S.rid = null;
      if (t.type === 'range') { S.opt[k] = t.value; var o = $('[data-v="' + k + '"]'); if (o) o.textContent = span(+t.value); }
      if (t.tagName === 'TEXTAREA') { var c = $('[data-count="' + k + '"]'); if (c) c.textContent = t.value.trim().length ? t.value.trim().length.toLocaleString('en') + ' / ' + (+t.maxLength).toLocaleString('en') : ''; }
      if (k === 'voice') sampleBtn();
      paint();
    });
    root.addEventListener('change', function (e) { if (e.target.type === 'file' && e.target.files[0]) takeFile(e.target.files[0]); });
    var drop = $('.drop');
    if (drop) {
      ['dragenter', 'dragover'].forEach(function (n) { drop.addEventListener(n, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
      ['dragleave', 'drop'].forEach(function (n) { drop.addEventListener(n, function (e) { e.preventDefault(); drop.classList.remove('over'); }); });
      drop.addEventListener('drop', function (e) { var f = e.dataTransfer && e.dataTransfer.files[0]; if (f) takeFile(f); });
      drop.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target === drop) { e.preventDefault(); var i = $('input[type=file]'); if (!i.disabled) i.click(); } });
    }
    $$('input[type=range][data-k]').forEach(function (r) { S.opt[r.getAttribute('data-k')] = r.value; var o = $('[data-v="' + r.getAttribute('data-k') + '"]'); if (o) o.textContent = span(+r.value); });
    window.__ai = { state: S, take: takeFile };
  }
  paint();
  loadPrices().then(paint);
  startAuth();
})();
