// The account and credits layer of the editor's AI tools (the web twin of the app's CreditManager).
// A run is paid with credits from the visitor's VoxBox account and happens on our server; the only credential
// here is the visitor's own Firebase sign-in token (the same flow as /ai/, see ai.js in the site root):
// POST /api/account/session → wallet; POST /api/credits/charge → chargeId; the tool's own route; on any failure
// POST /api/credits/refund. There are no free runs: the price is shown before every run.
(function () {
  var VE = window.VE; if (!VE || !VE.pk) return;
  var $ = VE.$, h = VE.h, esc = VE.esc;
  var API = String(window.VE_AI_BASE || window.VB_API || 'https://multitrack.bolola.org').replace(/\/+$/, '');
  var FB = 'https://www.gstatic.com/firebasejs/10.14.1/';
  var CFG = { apiKey: 'AIzaSyCTxIC36K2DGT_II4pD4eVOsMAUXghMxRg', authDomain: 'zazabeatbox-209612.firebaseapp.com', projectId: 'zazabeatbox-209612', appId: '1:541942196400:web:c2c784f91a91aa1c46f375' };   // the public web config of /account/
  var PRICES_URL = window.VB_PRICES || 'https://firestore.googleapis.com/v1/projects/' + CFG.projectId + '/databases/(default)/documents/pricing/ai_tools?key=' + CFG.apiKey;
  var A = VE.ai = { api: API, ready: false, error: false, user: null, wallet: null, credits: null, sessErr: '' }, subs = [];
  A.on = function (f) { subs.push(f); }; A.off = function (f) { var i = subs.indexOf(f); if (i >= 0) subs.splice(i, 1); };
  function changed() { pill(); subs.slice().forEach(function (f) { try { f(); } catch (e) {} }); }

  // ── prices: the arithmetic of the server's lib/ai_pricing.js (and the app's CreditManager) ──
  var D = { separation_0_3min_2stems: 3, separation_0_3min_4stems: 4, separation_0_3min_6stems: 5, separation_3_5min_2stems: 4, separation_3_5min_4stems: 6, separation_3_5min_6stems: 7,
    separation_5_10min_2stems: 7, separation_5_10min_4stems: 9, separation_5_10min_6stems: 12, separation_10_15min_2stems: 10, separation_10_15min_4stems: 15, separation_10_15min_6stems: 19,
    denoise_0_2min: 5, denoise_2_5min: 12, denoise_5_10min: 20, ttsStandardCoinsPer1k: 5, ttsPremiumCoinsPer1k: 25, autoCaptionsCoinsPerMinute: 2, elevenlabsSfxCoinsPerSecond: 6, musicGenFlatCost: 20 };
  var PR = {};
  function int(k) { var n = Math.trunc(Number(PR[k])); return isFinite(n) && PR[k] != null && PR[k] !== '' ? n : D[k]; }
  A.rate = int;
  A.price = {
    captions: function (sec) { return sec > 0 ? Math.max(1, Math.ceil(sec / 60 * int('autoCaptionsCoinsPerMinute'))) : 0; },
    denoise: function (sec) { var m = sec / 60; return int(m <= 2 ? 'denoise_0_2min' : m <= 5 ? 'denoise_2_5min' : 'denoise_5_10min'); },
    split: function (sec, stems) { var m = sec / 60; return int('separation_' + (m <= 3 ? '0_3min' : m <= 5 ? '3_5min' : m <= 10 ? '5_10min' : '10_15min') + '_' + (stems === 4 ? '4stems' : stems === 6 ? '6stems' : '2stems')); },
    tts: function (n, premium) { return n > 0 ? Math.max(1, Math.ceil(n * int(premium ? 'ttsPremiumCoinsPer1k' : 'ttsStandardCoinsPer1k') / 1000)) : 0; },
    sfx: function (sec) { return Math.max(1, Math.round(sec) * int('elevenlabsSfxCoinsPerSecond')); },
    music: function () { return int('musicGenFlatCost'); }
  };
  function loadPrices() {
    return fetch(PRICES_URL).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !j.fields) return; Object.keys(j.fields).forEach(function (k) { var f = j.fields[k], v = f.integerValue != null ? f.integerValue : f.doubleValue != null ? f.doubleValue : f.stringValue; if (v != null) PR[k] = v; }); changed();
    }).catch(function () {});
  }

  // ── talking to the server ──
  function store(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} return null; }
  A.uuid = function () { return (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2); };
  function token() { return A.user ? Promise.resolve(A.user.token()) : Promise.reject(new Error('signed out')); }
  // → Response; throws { net: true } when the server could not be reached. ctl (optional) gets abort().
  function call(path, opt, ctl) {
    opt = opt || {};
    return token().then(function (tok) {
      var hd = { Authorization: 'Bearer ' + tok }, body, ac = window.AbortController ? new AbortController() : null;
      if (opt.json) { hd['Content-Type'] = 'application/json'; body = JSON.stringify(opt.json); }
      if (ctl && ac) ctl.abort = function () { ac.abort(); };
      return fetch(/^https?:/.test(path) ? path : API + path, { method: opt.method || (body ? 'POST' : 'GET'), headers: hd, body: body, signal: ac ? ac.signal : undefined });
    }).catch(function () { throw { net: true }; });
  }
  A.call = call;
  A.ask = function (path, opt, ctl) {   // → { ok, status, j }
    return call(path, opt, ctl).then(function (r) { return r.text().then(function (t) { var j = {}; try { j = JSON.parse(t) || {}; } catch (e) {} return { ok: r.ok, status: r.status, j: j }; }, function () { throw { net: true }; }); });
  };
  A.sound = function (path, body, ctl) {   // a JSON request that answers with sound → { ok, status, j, blob }
    return call(path, { json: body }, ctl).then(function (r) {
      if (r.ok) return r.blob().then(function (b) { return { ok: true, status: r.status, j: {}, blob: b }; }, function () { throw { net: true }; });
      return r.json().catch(function () { return {}; }).then(function (j) { return { ok: false, status: r.status, j: j || {} }; });
    });
  };
  // A file upload with real progress (the site's xfer.js). onProgress gets { phase: 'up' | 'wait', loaded, total }; ctl gets abort() (any time)
  // and cancel() (only while the file is still being sent → true). → { ok, status, j }; throws { net: true, sent, aborted }
  A.upload = function (path, form, onProgress, ctl) {
    return token().catch(function () { throw { net: true, sent: false }; }).then(function (tok) {
      return window.vbXfer.upload({ url: API + path, token: tok, form: form, onProgress: onProgress, ctl: ctl });
    });
  };
  A.fetchBlob = function (url, onProgress) { return window.vbXfer.download(url, onProgress); };   // a result file (public link on our server); onProgress gets 'down' states
  // A transfer state on a working view (A.work): "Uploading 3.1 / 7.0 MB · 44%" / "Processing…" / "Downloading …", with the bar. sub: the line under it.
  A.show = function (w, s, sub) { var X = window.vbXfer; w.say(X.label(s), sub); w.bar(X.frac(s)); };
  // Plain words for an answer that is not a success.
  A.why = function (r) {
    var c = r.j.code, s = r.status, reason = r.j.reason;
    if (s === 401) return 'Your sign-in has expired. Open the Account page and sign in again.';
    if (c === 'blocked') return 'This account cannot use the AI tools.';
    if (reason === 'too_short' || reason === 'too_long') return (r.j.error || 'This file has the wrong length') + '.';
    if (reason === 'daily_limit') return 'You reached today\'s limit for this tool. Try again tomorrow.';
    if (reason === 'too_many_running') return 'Wait for your other run to finish first.';
    if (c === 'content_rejected') return 'This was not allowed by the safety check. Try different words.';
    if (c === 'no_speech') return 'No speech detected in audio. Make sure the clip contains audible speech.';
    if (c === 'file_too_large' || s === 413) return 'This is too large for the tool.';
    if (c === 'unsupported_format' || s === 415) return 'Failed to prepare audio. The file may be corrupted or in an unsupported format.';
    if (c === 'rate_limit_exceeded' || s === 429) return 'Too many requests right now. Wait a minute and try again.';
    if (c === 'tool_unavailable' || c === 'insufficient_quota' || c === 'payment_unconfirmed' || s === 503) return 'The service is busy right now. Try again in a few minutes.';
    if (s === 404) return 'This tool is not available right now.';
    return 'Something went wrong on our side.';
  };
  function setCredits(j) { if (j && j.balance != null) { A.credits = (+j.balance || 0) + (+j.bonusBalance || 0); changed(); } }
  A.setCredits = setCredits;
  A.balance = function () {
    if (!A.user || !A.wallet) return Promise.resolve();
    return A.ask('/api/credits/status', { json: { deviceId: A.wallet } }).then(function (r) { if (r.ok) setCredits(r.j); }, function () {});
  };

  // ── credits that must come back: a charge is remembered until its run is settled, so a closed tab still ends in a refund
  //    request the next time a page of the site opens (the list is shared with /ai/) ──
  //    hold: a run whose request is remembered with the project (aitools.js) and asked again when the project is opened next — its charge waits in the
  //    editor's own list for as long as the server keeps the answer (30 minutes), then it joins the refund list.
  var HOLD = 30 * 60 * 1000;
  function owed(id, add, hold) {
    var q = (store('vb_ai_refunds') || []).filter(function (x) { return x.id !== id; }), hq = (store('ve_ai_held') || []).filter(function (x) { return x.id !== id; });
    if (add && A.user) (hold ? hq : q).push({ id: id, uid: A.user.uid, t: Date.now() });
    store('vb_ai_refunds', q.length ? q : null); store('ve_ai_held', hq.length ? hq : null);
  }
  function unhold(id) { if ((store('ve_ai_held') || []).some(function (x) { return x.id === id; })) owed(id, true); }
  A.settled = function (id) { owed(id, false); };   // the remembered run ended with its result
  function refund(id) {   // → 'yes' | 'pending' | 'no' | 'later'
    return A.ask('/api/credits/refund', { json: { deviceId: A.wallet, chargeId: id } }).then(function (r) {
      if (!r.ok || typeof r.j.refunded !== 'boolean') { unhold(id); return 'later'; }
      owed(id, false); setCredits(r.j); return r.j.refunded ? 'yes' : r.j.pending ? 'pending' : 'no';
    }, function () { unhold(id); return 'later'; });
  }
  A.refund = refund;
  var REFUND = A.REFUND = {
    yes: 'Your credits were refunded.',
    pending: 'Your credits come back as soon as the server has checked this run.',
    no: 'The server did not return the credits. Write to us on the Support page and we will fix it.',
    later: 'We could not reach the server to return your credits yet. We try again when this page opens next.'
  };
  // ── a charge that is taken at most once: the server keeps one charge per idempotencyKey. The key is written to
  //    vb_ai_pending (shared with /ai/, see ai.js) BEFORE the request goes out; a lost answer is asked again with the
  //    same key, and a key that never got an answer is looked up (POST /api/credits/charge-status) when a page opens next ──
  var PENDING = 'vb_ai_pending', PEND_MAX = 6 * 3600 * 1000;
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function pend(k, add, extra) {
    var q = store(PENDING) || [], was = q.filter(function (x) { return x.k === k; })[0];
    q = q.filter(function (x) { return x.k !== k && Date.now() - x.t < PEND_MAX; });
    var x = add ? was || (A.user ? { k: k, uid: A.user.uid, t: Date.now() } : null) : null;
    if (x) { for (var n in extra || {}) x[n] = extra[n]; q.push(x); }
    store(PENDING, q.length ? q : null);
  }
  function chargeOnce(body, hold) {   // → { ok, status, j }; throws { net, key } when no answer came
    var k = A.uuid(); body.idempotencyKey = k;
    pend(k, true, { tool: body.tool });
    function attempt(n) {
      return A.ask('/api/credits/charge', { json: body }).then(function (r) {
        if (r.status === 409 && r.j.code === 'charge_in_progress' && n < 4) return sleep(1500 * n).then(function () { return attempt(n + 1); });
        if (r.ok && r.j.chargeId) { owed(r.j.chargeId, true, hold); pend(k, false); }
        else if (r.status < 500 && r.status !== 409) pend(k, false);
        else { pend(k, true, { lost: true }); if (r.status === 409) throw { net: true, key: k }; }
        return r;
      }, function (e) {
        if (e && e.key) throw e;
        if (n < 3 && A.user) return sleep(1200 * n).then(function () { return attempt(n + 1); });
        pend(k, true, { lost: true }); throw { net: true, key: k };
      });
    }
    return attempt(1);
  }
  // only: one key (this page's own lost charge); otherwise every key of this account that is no longer in use.
  // → the chargeIds found charged (now on the refund list).
  function reconcile(only) {
    var found = [];
    var mine = (store(PENDING) || []).filter(function (x) { return A.user && x.uid === A.user.uid && Date.now() - x.t < PEND_MAX && (only ? x.k === only : x.lost || Date.now() - x.t > 120000); });
    return mine.reduce(function (p, x) {
      return p.then(function () {
        return A.ask('/api/credits/charge-status', { json: { deviceId: A.wallet, idempotencyKey: x.k } }).then(function (r) {
          if (!r.ok || r.j.inProgress) return;
          if (r.j.charged && !r.j.refunded && r.j.chargeId) { owed(r.j.chargeId, true); found.push(r.j.chargeId); }
          pend(x.k, false);
        }, function () {});
      });
    }, Promise.resolve()).then(function () { return found; });
  }
  function flushRefunds() { return reconcile().then(flushOwed); }
  function flushOwed() {
    if (!A.user) return Promise.resolve();
    var held = store('ve_ai_held') || [], old = held.filter(function (x) { return Date.now() - x.t >= HOLD; });   // held runs nobody came back for
    if (old.length) { store('vb_ai_refunds', (store('vb_ai_refunds') || []).concat(old)); held = held.filter(function (x) { return old.indexOf(x) < 0; }); store('ve_ai_held', held.length ? held : null); }
    var all = (store('vb_ai_refunds') || []).filter(function (x) { return Date.now() - x.t < 6 * 3600 * 1000; }), mine = all.filter(function (x) { return x.uid === A.user.uid; });
    store('vb_ai_refunds', all.length ? all : null);
    return mine.reduce(function (p, x) { return p.then(function () { return refund(x.id); }); }, Promise.resolve());
  }
  // The charge → run → refund-on-failure flow for the tools of routes/ai_tools.js (captions, text to speech, sound effect, music).
  // o: { tool, cost, detail, ctl, hold (the request is remembered with the project and asked again there, see owed()), send(chargeId) → { ok, status, j, blob } }
  // → the answer; rejects { kind: 'need' | 'cancel' | 'fail', msg, cost }
  A.ticket = function (o) {
    var ctl = o.ctl || {};
    return chargeOnce({ deviceId: A.wallet, platform: 'web', tool: o.tool, cost: o.cost, detail: o.detail }, o.hold).then(function (ch) {
      if (ch.status === 402) { setCredits(ch.j); throw { kind: 'need', cost: o.cost }; }
      if (!ch.ok || !ch.j.chargeId) throw { kind: 'fail', msg: A.why(ch) + ' No credits were taken.' };
      setCredits(ch.j); var id = ch.j.chargeId;   // already remembered by chargeOnce
      if (ctl.cancelled) return refund(id).then(function (rf) { throw { kind: 'cancel', msg: REFUND[rf] }; });
      return o.send(id).then(function (res) {
        // keepDone: a result that arrived before the cancel took effect is used, not refunded
        if (ctl.cancelled && !(o.keepDone && res.ok)) return refund(id).then(function (rf) { throw { kind: 'cancel', msg: REFUND[rf] }; });
        if (res.ok) { owed(id, false); if (res.j && res.j.balance != null) setCredits(res.j); else A.balance(); return res; }
        return refund(id).then(function (rf) {
          if (res.status === 402 && res.j.cost > o.cost) throw { kind: 'fail', cost: res.j.cost, msg: 'The price for this run is ' + res.j.cost + ' credits. ' + REFUND[rf] };
          throw { kind: 'fail', res: res, code: res.j.code, msg: A.why(res) + ' ' + REFUND[rf] };
        });
      }, function (e) {
        if (e && e.kind) throw e;
        return refund(id).then(function (rf) { throw ctl.cancelled ? { kind: 'cancel', msg: REFUND[rf] } : { kind: 'fail', msg: (e && e.msg ? e.msg : 'The connection dropped before the result arrived.') + ' ' + REFUND[rf] }; });
      });
    }, function (e) {
      if (e && e.kind) throw e;
      // No answer to the charge: ask the server whether it went through and return the credits if it did.
      return reconcile(e && e.key).then(function (ids) {
        return ids.reduce(function (p, id) { return p.then(function () { return refund(id); }); }, Promise.resolve());
      }).then(function () { throw { kind: 'fail', msg: A.user ? 'The connection dropped before the run started. If credits were taken, they are returned automatically, now or the next time this page opens.' : 'You were signed out. Sign in again to run it.' }; });
    });
  };

  // ── account ──
  A.gate = function () { return !A.ready ? 'checking' : A.error ? 'offline' : !A.user ? 'signin' : A.sessErr ? 'offline' : A.credits == null ? 'checking' : 'ok'; };
  function openSession() {   // POST /api/account/session → { walletId, balance, bonusBalance }
    A.sessErr = ''; A.credits = null; A.wallet = null; changed();
    return A.ask('/api/account/session', { method: 'POST', json: {} }).then(function (r) {
      if (!r.ok || !r.j.walletId) throw r;
      A.wallet = r.j.walletId; setCredits(r.j); if (window.vbSetPro) window.vbSetPro(r.j.pro); return flushRefunds();
    }).catch(function (e) {
      A.sessErr = e && e.net ? 'Check your internet connection.' : e && e.status === 401 ? 'Your sign-in has expired. Sign in again on the Account page.' : 'The server did not answer. Try again in a minute.'; changed();
    });
  }
  function setUser(u) { A.ready = true; A.error = false; A.user = u; A.wallet = null; A.credits = null; A.sessErr = ''; changed(); if (u) openSession(); }
  function script(src) { return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }
  var started = false;
  function startAuth() {
    started = true;
    // Tests: window.__aiAuth = { uid, token: async () => '…' } or null (signed out) replaces the real sign-in.
    if (window.__aiAuth !== undefined) return setUser(window.__aiAuth ? { uid: window.__aiAuth.uid, token: window.__aiAuth.token } : null);
    A.ready = false; A.error = false; changed();
    script(FB + 'firebase-app-compat.js').then(function () { return script(FB + 'firebase-auth-compat.js'); }).then(function () {
      if (!window.firebase.apps.length) window.firebase.initializeApp(CFG);
      window.firebase.auth().onAuthStateChanged(function (u) { setUser(u ? { uid: u.uid, token: function () { return u.getIdToken(); } } : null); });
    }).catch(function () { A.ready = true; A.error = true; A.sessErr = 'The sign-in service could not be loaded. Check your internet connection.'; changed(); });
  }
  A.start = function () { if (!started) { startAuth(); loadPrices(); } };
  A.retry = function () { if (A.error || !A.ready) startAuth(); else if (A.user) openSession(); };

  // ── the pieces every AI panel shows ──
  var GEM = '<img class="ve-gem" src="/icons/credit.svg" alt="credits">';
  A.GEM = GEM;
  function pill() {   // the top bar's balance (gem + number), shown while signed in
    var el = $('.ve-cred'); if (!el) return; el.hidden = !(A.user && A.credits != null); if (!el.hidden) el.querySelector('b').textContent = A.credits;
  }
  A.words = function (n) { return n + (n === 1 ? ' credit' : ' credits'); };
  // Is buying open on the website (server routes/web_pay.js)? Until the catalog says so, credits are bought in the app.
  A.payOn = false;
  fetch(API + '/api/web-pay/catalog').then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { A.payOn = !!(j && j.enabled === true); }, function () {});
  // "You need N more credits": a Buy button to the account page when buying is open; otherwise they are bought in the app with the same account.
  A.needCredits = function (cost) {
    var have = A.credits || 0, n = Math.max(1, cost - have);
    if (A.payOn) return VE.dialog({ title: n === 1 ? 'You need 1 more credit' : 'You need ' + n + ' more credits', column: true,
      html: '<p class="ve-need" data-need>This costs ' + cost + '. You have ' + have + '.</p><p class="ve-need">Buy credits on your account page. Your project is kept in this browser: come back to this page after you pay.</p>',
      buttons: [{ t: 'Buy credits', grad: 1, href: '/account/#buy' }, { t: 'OK' }] });
    VE.dialog({ title: n === 1 ? 'You need 1 more credit' : 'You need ' + n + ' more credits', column: true,
      html: '<p class="ve-need" data-need>This costs ' + cost + '. You have ' + have + '.</p><p class="ve-need">Credits are bought in the VoxBox app. Sign in there with this same account, buy a pack, and the credits are here too.</p>',
      buttons: [{ t: 'Get the app', grad: 1, href: '/#download' }, { t: 'OK' }] });
  };
  A.fail = function (title, msg) { VE.dialog({ title: title, text: msg, buttons: [{ t: 'OK', grad: 1 }] }); };
  // The run button of a panel, by account state. o: { label, cost (null = nothing to price yet), off, note, run() } → element
  A.runRow = function (o) {
    var g = A.gate(), w = h('<div class="ve-run" data-gate="' + g + '"></div>');
    if (g === 'signin') {
      var a = h('<a class="ve-btn grad wide" data-signin href="/account/">Sign in to use this tool</a>'); a.addEventListener('click', function () { try { VE.store.save(); } catch (e) {} });
      w.appendChild(a); w.appendChild(h('<p class="ve-info center">It runs on our server and is paid with credits from your VoxBox account. Your project is kept in this browser: sign in, then come back to this page.</p>'));
    } else if (g === 'offline') {
      w.appendChild(h('<p class="ve-info center amber">' + esc(A.sessErr || 'The server did not answer.') + '</p>')); var rb = h('<button class="ve-btn wide" data-retry>Try again</button>'); rb.addEventListener('click', A.retry); w.appendChild(rb);
    } else if (g === 'checking') {
      w.appendChild(h('<button class="ve-btn wide" disabled>Checking your account…</button>'));
    } else {
      var b = h('<button class="ve-btn grad wide" data-run' + (o.off ? ' disabled' : '') + '><span>' + esc(o.label) + '</span>' + (o.cost != null ? '<span class="ve-cost" data-cost>' + GEM + o.cost + '</span>' : '') + '</button>');
      b.addEventListener('click', function () { if (o.cost != null && o.cost > A.credits) return A.needCredits(o.cost); o.run(); });
      w.appendChild(b);
      w.appendChild(h('<p class="ve-info center two"><span data-bal>You have ' + GEM + '<b>' + A.credits + '</b></span>' + (o.cost != null && o.cost > A.credits ? '<span class="amber" data-short>Not Enough Credits</span>' : '<span>' + esc(o.note || '') + '</span>') + '</p>'));
    }
    return w;
  };
  // The "working" view of a panel: spinner, what is happening, Cancel. → { el, say(text, sub), bar(0..1 | null), cancel(fn | null) (offer Cancel now, or take it away) }
  A.work = function (o) {
    var el = h('<div class="ve-work"><i class="ve-spin"></i><b data-wmsg></b><span data-wsub></span><div class="ve-wbar" hidden><i></i></div><span class="keep">Please keep this screen open.</span><button class="ve-btn" data-cancel>Cancel</button></div>'), cb = el.querySelector('[data-cancel]'), onCancel = o.cancel || null;
    cb.hidden = !onCancel; cb.addEventListener('click', function () { if (!onCancel) return; cb.disabled = true; el.querySelector('[data-wmsg]').textContent = 'Cancelling…'; el.querySelector('.keep').hidden = true; onCancel(); });
    return { el: el, say: function (t, sub) { if (!cb.disabled) el.querySelector('[data-wmsg]').textContent = t; el.querySelector('[data-wsub]').textContent = sub || ''; },
      cancel: function (fn) { onCancel = fn || null; cb.hidden = !onCancel; cb.disabled = false; el.querySelector('.keep').hidden = false; },
      bar: function (p) { var b = el.querySelector('.ve-wbar'); b.hidden = p == null; if (p != null) b.firstChild.style.width = Math.round(VE.clamp(p, 0, 1) * 100) + '%'; } };
  };
  // A sound of the project (a clip's or an item's playing part) as a file for the server. src: { mid, a, b } in source ms.
  // rate/channels: 16000 mono for speech recognition, 44100 stereo for the sound tools. → Promise<Blob (WAV)>
  A.cut = function (src, rate, channels) {
    return VE.abuf(src.mid).then(function (buf) {
      var sr = buf.sampleRate, i0 = Math.max(0, Math.round(src.a / 1000 * sr)), i1 = Math.min(buf.length, Math.round(src.b / 1000 * sr)), n = i1 - i0; if (n < sr * 0.05) throw new Error('empty');
      var OC = window.OfflineAudioContext || window.webkitOfflineAudioContext, oc = new OC(channels, Math.max(1, Math.ceil(n / sr * rate)), rate), part = oc.createBuffer(2, n, sr);
      part.getChannelData(0).set(buf.getChannelData(0).subarray(i0, i1)); part.getChannelData(1).set(buf.getChannelData(buf.numberOfChannels > 1 ? 1 : 0).subarray(i0, i1));
      var s = oc.createBufferSource(); s.buffer = part; s.connect(oc.destination); s.start(); return oc.startRendering();
    }).then(function (b) { return window.VB.wav(b); });
  };

  VE.on('change', pill);
  setTimeout(A.start, window.__aiAuth !== undefined ? 0 : 1200);   // after the editor itself is up
})();
