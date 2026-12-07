// Buying on the website (credits and Pro through Dodo Payments; server routes/web_pay.js).
// Loaded on the pages that can send a visitor to buy. Everything here stays hidden
// while the server's catalog answers `payments_off`.
//
//   vbPay.catalog()   → Promise<{ enabled, packs, plans, … }>  (asked once per page)
//   vbPay.checkPro()  → Promise<bool>: asks the server whether the signed-in account is Pro
//   [data-pay-on] / [data-pay-off] elements are shown by whether buying is open.
// window.vbPro() itself (the Pro lock) lives in site.js, which every page loads.
(function () {
  'use strict';
  var API = String(window.VB_API || 'https://multitrack.bolola.org').replace(/\/+$/, '');
  var V = 'https://www.gstatic.com/firebasejs/10.14.1/';
  // The same public web config the Account page uses (account.js).
  var CFG = { apiKey: 'AIzaSyCTxIC36K2DGT_II4pD4eVOsMAUXghMxRg', authDomain: 'zazabeatbox-209612.firebaseapp.com', projectId: 'zazabeatbox-209612', appId: '1:541942196400:web:c2c784f91a91aa1c46f375' };
  var OFF = { enabled: false };
  var cat = null;

  function catalog() {
    // A failed request is not remembered as "off": the next call asks again. { enabled: false, failed: true } = unknown.
    if (!cat) cat = fetch(API + '/api/web-pay/catalog').then(function (r) {
      if (r.ok) return r.json();
      if (r.status === 503) return r.json().catch(function () { return OFF; });
      throw r;
    }).then(function (j) { return j && j.enabled === true ? j : OFF; }, function () { cat = null; return { enabled: false, failed: true }; });
    return cat;
  }
  // Show the "buy here" pieces or today's "bought in the app" pieces.
  function wire(root) {
    return catalog().then(function (c) {
      (root || document).querySelectorAll('[data-pay-on]').forEach(function (e) { e.hidden = !c.enabled; });
      (root || document).querySelectorAll('[data-pay-off]').forEach(function (e) { e.hidden = c.enabled; });
      document.documentElement.classList.toggle('pay-on', c.enabled);
      return c;
    });
  }

  function script(src) { return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }
  var authP = null;
  // Firebase Auth, loaded only when a signed-in visitor needs an answer from the server.
  function auth() {
    if (!authP) authP = (window.firebase && window.firebase.auth ? Promise.resolve() : script(V + 'firebase-app-compat.js').then(function () { return script(V + 'firebase-auth-compat.js'); })).then(function () {
      if (!firebase.apps.length) firebase.initializeApp(CFG);
      var a = firebase.auth();
      return new Promise(function (ok) { var off = a.onAuthStateChanged(function (u) { off(); ok(u); }); });
    });
    return authP;
  }
  // site.js shares one Firebase load per page (vbAuthUser); the loader below is its fallback.
  function user() { return window.vbAuthUser ? window.vbAuthUser() : auth().then(function (u) { return u ? { uid: u.uid, token: function () { return u.getIdToken(); } } : null; }); }
  function signedIn() { try { return !!localStorage.getItem('vb_user'); } catch (e) { return false; } }
  // Ask the server for the account's Pro state and remember it (site.js: vbSetPro).
  function checkPro() {
    if (!signedIn()) return Promise.resolve(false);
    return user().then(function (u) {
      if (!u) return false;
      return u.token().then(function (t) {
        return fetch(API + '/api/account/session', { method: 'POST', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: '{}' });
      }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
        if (!j) return window.vbPro();
        window.vbSetPro(j.pro);
        return window.vbPro();
      });
    }).catch(function () { return window.vbPro(); });
  }

  window.vbPay = { api: API, catalog: catalog, wire: wire, checkPro: checkPro };
  if (document.querySelector('[data-pay-on],[data-pay-off]')) wire();
})();
