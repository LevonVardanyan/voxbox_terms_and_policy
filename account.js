// VoxBox account (Firebase Authentication). The Firebase scripts load only on this page.
// Signed in, it shows the account's credits and Pro (POST /api/account/session) and, while the
// server's catalog says buying is open, the shop (pay.js + the server's routes/web_pay.js):
// packs and plans → POST /api/web-pay/checkout → Dodo Payments' checkout page → back here with ?paid=1,
// where the balance is asked again until the payment shows.
(function () {
  var root = document.getElementById('acct'); if (!root) return;
  window.vbSessionPage = true;   // site.js: this page reports the balance in the top bar itself (vbCredits)
  var $ = function (s) { return root.querySelector(s); };
  var V = 'https://www.gstatic.com/firebasejs/10.14.1/';
  var CFG = { apiKey: 'AIzaSyCTxIC36K2DGT_II4pD4eVOsMAUXghMxRg', authDomain: 'zazabeatbox-209612.firebaseapp.com', projectId: 'zazabeatbox-209612', appId: '1:541942196400:web:c2c784f91a91aa1c46f375' };
  var auth = null, mode = 'in';
  var MSG = {
    'auth/invalid-email': 'This email address does not look right.',
    'auth/missing-password': 'Type your password.',
    'auth/weak-password': 'Use a password with at least 6 characters.',
    'auth/email-already-in-use': 'There is already an account with this email. Sign in instead.',
    'auth/invalid-credential': 'The email or password is wrong.',
    'auth/wrong-password': 'The email or password is wrong.',
    'auth/user-not-found': 'The email or password is wrong.',
    'auth/too-many-requests': 'Too many tries. Wait a few minutes and try again.',
    'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups for this site and try again.',
    'auth/network-request-failed': 'No connection. Check your internet and try again.',
    'auth/requires-recent-login': 'For your safety, sign out, sign in again, and then delete the account.',
    'auth/unauthorized-domain': 'Sign-in is not set up for this address yet.'
  };
  function show(s) { root.setAttribute('data-state', s); }
  // Both the signed-out and the signed-in part have a note line; only the one on screen is seen.
  function say(t, good) { root.querySelectorAll('[data-note]').forEach(function (e) { e.textContent = t || ''; e.classList.toggle('good', !!good); }); }
  function fail(e) { if (e && (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request')) return say(''); say((e && MSG[e.code]) || 'Something went wrong. Try again.'); }
  function busy(b) { root.classList.toggle('busy', !!b); root.querySelectorAll('button').forEach(function (x) { x.disabled = !!b; }); }
  function remember(u) { if (!u && window.vbSetPro) window.vbSetPro(null); try { if (u) localStorage.setItem('vb_user', JSON.stringify({ n: (u.displayName || u.email || '?').trim().charAt(0).toUpperCase() })); else localStorage.removeItem('vb_user'); } catch (e) {} if (window.vbUser) window.vbUser(); }
  function paint(u) {
    remember(u); say('');
    if (!u) { signedOut(); return show('out'); }
    var name = u.displayName || (u.email || '').split('@')[0];
    $('[data-ava]').textContent = name.charAt(0).toUpperCase(); $('[data-uname]').textContent = name; $('[data-uemail]').textContent = u.email || '';
    var pw = u.providerData.some(function (p) { return p.providerId === 'password'; });
    $('.verify').hidden = !(pw && !u.emailVerified); $('.del-ask').hidden = true;
    show('in');
    if (S.uid !== u.uid) account(u);
  }

  // ── credits, Pro and the shop ──
  var API = window.vbPay ? window.vbPay.api : '', shop = document.getElementById('buy');
  var S = { uid: null, credits: null, pro: null, cat: null, me: null, busy: false };
  var q = function (s) { return shop.querySelector(s); };
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function usd(cents) { return '$' + (cents / 100).toFixed(2); }
  function day(ms) { return new Date(ms).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' }); }
  function words(n) { return n.toLocaleString('en') + (n === 1 ? ' credit' : ' credits'); }
  function call(path, opt) {   // → { ok, status, j }; signed with the visitor's own sign-in token
    opt = opt || {};
    var u = auth && auth.currentUser; if (!u) return Promise.resolve({ ok: false, status: 401, j: {} });
    return u.getIdToken().then(function (t) {
      return fetch(API + path, { method: opt.method || 'POST', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: opt.method === 'GET' ? undefined : JSON.stringify(opt.json || {}) });
    }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, status: r.status, j: j || {} }; }); }, function () { return { ok: false, status: 0, j: {} }; });
  }
  function session() {
    return call('/api/account/session').then(function (r) {
      if (!r.ok) { if (window.vbCredits && S.credits == null) window.vbCredits(null); return null; }
      S.credits = (+r.j.balance || 0) + (+r.j.bonusBalance || 0); S.pro = r.j.pro || { active: false };
      if (window.vbSetPro) window.vbSetPro(S.pro);
      if (window.vbCredits) window.vbCredits(S.credits);
      stats(); return r.j;
    });
  }
  var PERIOD = { week: ['Weekly', 'every week'], month: ['Monthly', 'every month'], year: ['Yearly', 'every year'], lifetime: ['Lifetime', 'one payment'] };
  function proLine() {
    var p = S.pro, sub = S.me && S.me.subscription;
    if (!p) return '…';
    if (!p.active) return 'Not active';
    if (p.lifetime) return 'Lifetime';
    if (!p.expiresAtMs) return 'Active';
    return (p.platform === 'web' && sub && !sub.ending ? 'Renews ' : 'Active until ') + day(p.expiresAtMs);
  }
  function stats() {
    $('[data-credits]').textContent = S.credits == null ? '…' : S.credits.toLocaleString('en');
    $('[data-pro]').textContent = proLine();
    if (S.cat && S.cat.enabled) plans();
  }
  function packs() {
    var box = q('[data-packs]'); box.textContent = '';
    S.cat.packs.forEach(function (p) {
      var c = el('div', 'pk'), n = el('span', 'pk-n'); n.innerHTML = '<img src="/icons/credit.svg" alt="">'; n.appendChild(document.createTextNode(p.credits.toLocaleString('en')));
      c.appendChild(n); c.appendChild(el('span', 'pk-s', 'credits')); c.appendChild(el('b', 'pk-p', usd(p.priceCents)));
      c.appendChild(el('span', 'pk-u', (p.priceCents / p.credits).toFixed(1) + '¢ for a credit'));
      var b = el('button', 'btn btn-grad wide', 'Buy'); b.setAttribute('data-buy', p.id); b.setAttribute('aria-label', 'Buy ' + words(p.credits) + ' for ' + usd(p.priceCents)); c.appendChild(b);
      box.appendChild(c);
    });
  }
  function plans() {
    var has = !!(S.pro && S.pro.active), web = has && S.pro.platform === 'web';
    q('[data-pro-shop]').hidden = has || !S.cat.plans.length;
    var line = q('[data-has-pro]'); line.hidden = !has;
    line.textContent = !has ? '' : S.pro.lifetime ? 'This account has Pro for life.' : web ? 'This account has Pro. ' + (S.me && S.me.subscription && S.me.subscription.ending ? 'It will not renew.' : 'It renews automatically until you cancel.')
      : 'This account has Pro from the VoxBox app. It is managed in the App Store or Google Play on your phone.';
    q('[data-manage]').hidden = !(S.me && S.me.canManage);
    if (has) return;
    var box = q('[data-plans]'); box.textContent = '';
    S.cat.plans.forEach(function (p) {
      var w = PERIOD[p.period] || [p.id, ''], c = el('div', 'pk'), n = el('span', 'pk-n'); n.innerHTML = '<img src="/icons/star.svg" alt="">'; n.appendChild(document.createTextNode(w[0]));
      c.appendChild(n); c.appendChild(el('b', 'pk-p', usd(p.priceCents))); c.appendChild(el('span', 'pk-u', w[1]));
      var b = el('button', 'btn btn-white wide', 'Get Pro'); b.setAttribute('data-buy', p.id); b.setAttribute('aria-label', 'Get Pro, ' + w[0].toLowerCase() + ', ' + usd(p.priceCents)); c.appendChild(b);
      box.appendChild(c);
    });
  }
  var NAMES = { credit: 'credits', subscription: 'VoxBox Pro', lifetime: 'VoxBox Pro, lifetime' };
  function bought() {
    var list = (S.me && S.me.purchases) || [], box = q('[data-history]'); box.textContent = '';
    q('[data-history-wrap]').hidden = !list.length;
    list.forEach(function (p) {
      var r = el('div', 'row'), sq = el('span', 'sq'), t = el('span', 't');
      sq.innerHTML = '<img src="/icons/' + (p.kind === 'credit' ? 'credit' : 'star') + '.svg" alt="">';
      t.appendChild(el('b', '', p.kind === 'credit' ? words(p.credits || 0) : NAMES[p.kind] || p.product));
      t.appendChild(el('span', '', day(p.timeMs) + ' · ' + usd(p.paidCents || p.priceCents) + (p.refunded ? ' · refunded' : '')));
      r.appendChild(sq); r.appendChild(t); box.appendChild(r);
    });
  }
  function shopSay(t) { q('[data-shop-note]').textContent = t || ''; }
  // Before deleting: does this account have a website subscription that will renew? → 'renews' | 'ok' | 'unknown'
  function renewing() {
    return call('/api/web-pay/me', { method: 'GET' }).then(function (r) {
      if (r.ok) { S.me = r.j; bought(); stats(); return S.me.subscription && !S.me.subscription.ending ? 'renews' : 'ok'; }
      if (r.j.error !== 'payments_off') return 'unknown';
      // Buying is off on the server, so its subscription list cannot be read: judge by the account's own Pro.
      return session().then(function (j) { return !j ? 'unknown' : S.pro && S.pro.active && S.pro.platform === 'web' && !S.pro.lifetime ? 'renews' : 'ok'; });
    });
  }
  function me() { return call('/api/web-pay/me', { method: 'GET' }).then(function (r) { S.me = r.ok ? r.j : null; bought(); stats(); }); }
  function account(u) {
    S.uid = u.uid; S.credits = null; S.pro = null; S.me = null; stats();
    // The way back from a payment is handled on its own: it needs only the balance, not the catalog.
    var ret = returned();
    if (ret) paid(ret);
    if (!window.vbPay) { $('[data-app-only]').hidden = false; return session(); }
    var tries = 0;
    function shopUp(c) {
      if (S.uid !== u.uid) return;
      // The catalog could not be reached: ask again a little later instead of saying "bought in the app".
      if (c.failed) { if (++tries <= 3) setTimeout(function () { window.vbPay.catalog().then(shopUp); }, 4000 * tries); return; }
      S.cat = c;
      $('[data-app-only]').hidden = S.cat.enabled; $('[data-to-buy]').hidden = !S.cat.enabled; shop.hidden = !S.cat.enabled;
      if (!S.cat.enabled) return;
      packs(); plans();
      if (!ret && location.hash === '#buy') shop.scrollIntoView();
      return me();
    }
    return Promise.all([window.vbPay.catalog(), session()]).then(function (a) { return shopUp(a[0]); });
  }
  function signedOut() { if (window.vbCredits) window.vbCredits(null); S.uid = null; shop.hidden = true; $('[data-app-only]').hidden = true; $('[data-to-buy]').hidden = true; }

  function buy(product) {
    if (S.busy) return; S.busy = true; shopSay('');
    shop.querySelectorAll('[data-buy]').forEach(function (b) { b.disabled = true; });
    var free = function () { S.busy = false; shop.querySelectorAll('[data-buy]').forEach(function (b) { b.disabled = false; }); };
    call('/api/web-pay/checkout', { json: { product: product } }).then(function (r) {
      if (r.ok && /^https:\/\//.test(r.j.url || '')) {
        // What the account held before paying, so the way back can tell when the payment has arrived.
        try { sessionStorage.setItem('vb_pay_before', JSON.stringify({ c: S.credits, p: !!(S.pro && S.pro.active), k: product, t: Date.now() })); } catch (e) {}
        location.href = r.j.url; return;
      }
      free();
      var c = r.j.error;
      shopSay(c === 'already_pro' ? 'This account already has Pro.' : c === 'purchases_blocked' || c === 'blocked' ? 'Buying is not available for this account. Write to us on the Support page.'
        : c === 'payments_off' ? 'Buying is not available right now. Try again later.' : r.status === 401 ? 'Your sign-in has expired. Sign out, sign in again and try once more.'
        : r.status === 0 ? 'No connection. Check your internet and try again.' : 'The payment page could not be opened. Nothing was charged. Try again.');
      if (c === 'already_pro') session();
    });
  }
  // Back from Dodo Payments' checkout (?paid=1; Dodo adds payment_id or subscription_id and status,
  // docs.dodopayments.com/developer-resources/checkout-session "Handle the return"). The credits arrive by
  // Dodo's message to our server, usually within seconds: ask until the account shows them.
  // The address keeps ?paid=… until the outcome has been shown (handled()), so a reload or a slow
  // answer never loses it.
  function returned() {
    var sp = new URLSearchParams(location.search); if (!sp.has('paid') && !sp.has('payment_id') && !sp.has('subscription_id')) return null;
    var before = null; try { before = JSON.parse(sessionStorage.getItem('vb_pay_before')); } catch (e) {}
    if (/^(failed|cancelled)$/.test(sp.get('status') || '')) return { failed: true };
    return before && Date.now() - before.t < 3 * 3600000 ? before : {};
  }
  function handled() {
    try { sessionStorage.removeItem('vb_pay_before'); } catch (e) {}
    try { history.replaceState(null, '', location.pathname + '#buy'); } catch (e) {}
  }
  function banner(title, text, done) {
    var b = $('[data-paid]'); b.hidden = false; b.classList.toggle('done', !!done);
    $('[data-paid-spin]').hidden = !!done; $('[data-paid-ok]').hidden = !done;
    $('[data-paid-title]').textContent = title; $('[data-paid-text]').textContent = text;
  }
  function paid(before) {
    if (before.failed) { handled(); banner('The payment did not go through', 'Nothing was charged. You can try again with the same or another card.', true); $('[data-paid-ok]').hidden = true; $('[data-paid]').scrollIntoView(); return; }
    var known = before.c != null, tries = 0, uid = S.uid;
    function arrived() {
      if (!known) return null;
      if (S.credits > before.c) return ['Payment received', words(S.credits - before.c) + ' were added. You have ' + words(S.credits) + ' now.'];
      if (!before.p && S.pro && S.pro.active) return ['Payment received', 'This account has Pro now.'];
      return null;
    }
    function finish(a) { handled(); banner(a[0], a[1], true); if (S.cat && S.cat.enabled) me(); }
    function step() {
      if (S.uid !== uid) return;
      var a = arrived(); if (a) return finish(a);
      if (!known && tries >= 2) return finish(['Thank you', 'Your payment was sent. Your credits and Pro are shown above; a new purchase can take a minute to appear.']);
      if (++tries > 30) return banner('Still confirming your payment', 'It is taking longer than usual. Reload this page in a minute. If it still does not show, write to us on the Support page: nothing is lost.', false), $('[data-paid-spin]').hidden = true;
      setTimeout(function () { session().then(step); }, 2500);
    }
    banner('Confirming your payment…', 'This takes a few seconds. Keep this page open.', false);
    $('[data-paid]').scrollIntoView();
    step();
  }
  shop.addEventListener('click', function (e) {
    var b = e.target.closest('[data-buy],[data-manage]'); if (!b) return;
    if (b.hasAttribute('data-buy')) return buy(b.getAttribute('data-buy'));
    b.disabled = true; shopSay('');
    call('/api/web-pay/portal').then(function (r) {
      b.disabled = false;
      if (r.ok && /^https:\/\//.test(r.j.url || '')) { location.href = r.j.url; return; }
      shopSay('The subscription page could not be opened. Try again, or write to us on the Support page.');
    });
  });
  function setMode(m) {
    mode = m; root.setAttribute('data-mode', m);
    $('[data-submit]').textContent = m === 'up' ? 'Create account' : m === 'reset' ? 'Send reset link' : 'Sign in';
    $('[data-title]').textContent = m === 'up' ? 'Create your account' : m === 'reset' ? 'Reset your password' : 'Sign in';
    $('input[name=password]').autocomplete = m === 'up' ? 'new-password' : 'current-password'; say('');
  }
  function script(src) { return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }

  // Tests: window.__aiAuth = { uid, token: async () => '…', email?, name? } or null (signed out) replaces the real sign-in.
  if (window.__aiAuth !== undefined) {
    var T = window.__aiAuth, fake = T ? { uid: T.uid, email: T.email || 'test@example.com', displayName: T.name || 'Test', emailVerified: true, providerData: [], getIdToken: T.token, delete: function () { return Promise.resolve(); } } : null;
    auth = { currentUser: fake, signOut: function () { auth.currentUser = null; paint(null); return Promise.resolve(); } };
    paint(fake);
  } else script(V + 'firebase-app-compat.js').then(function () { return script(V + 'firebase-auth-compat.js'); }).then(function () {
    if (!firebase.apps.length) firebase.initializeApp(CFG); auth = firebase.auth(); auth.useDeviceLanguage(); auth.onAuthStateChanged(paint);
  }).catch(function () { show('out'); say('The sign-in service could not be loaded. Check your connection and reload the page.'); });

  $('form').addEventListener('submit', function (e) {
    e.preventDefault(); if (!auth) return;
    var em = $('input[name=email]').value.trim(), pw = $('input[name=password]').value; busy(true); say('');
    var job = mode === 'up' ? auth.createUserWithEmailAndPassword(em, pw).then(function (c) { return c.user.sendEmailVerification().catch(function () {}); })
      : mode === 'reset' ? auth.sendPasswordResetEmail(em).then(function () { setMode('in'); say('We sent a link to ' + em + '. Open it to choose a new password.', true); })
      : auth.signInWithEmailAndPassword(em, pw);
    job.catch(fail).then(function () { busy(false); });
  });
  root.addEventListener('click', function (e) {
    var t = e.target.closest('[data-google],[data-mode-to],[data-out],[data-resend],[data-del],[data-del-yes],[data-del-no]'); if (!t || !auth) return;
    if (t.hasAttribute('data-mode-to')) return setMode(t.getAttribute('data-mode-to'));
    if (t.hasAttribute('data-google')) { say(''); return auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()).catch(fail); }
    if (t.hasAttribute('data-out')) return auth.signOut();
    if (t.hasAttribute('data-resend')) return auth.currentUser.sendEmailVerification().then(function () { say('We sent the email again.', true); }, fail);
    if (t.hasAttribute('data-del')) {
      // Always ask the server now: S.me may be missing (not loaded yet, failed, or the shop is off).
      t.disabled = true; say('Checking your account…');
      return renewing().then(function (st) {
        t.disabled = false;
        if (st === 'renews') return say('This account has a Pro subscription that renews. Cancel it first with Manage subscription: deleting the account does not stop the payments.');
        if (st === 'unknown') return say('We could not check whether this account has a subscription that renews. Check your connection and press Delete account again.');
        say(''); $('.del-ask').hidden = false;
      });
    }
    if (t.hasAttribute('data-del-no')) { $('.del-ask').hidden = true; return; }
    if (t.hasAttribute('data-del-yes')) { busy(true); auth.currentUser.delete().catch(fail).then(function () { busy(false); }); }
  });
  setMode('in');
  window.__acct = { auth: function () { return auth; } };
})();
