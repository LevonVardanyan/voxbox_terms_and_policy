// VoxBox account (Firebase Authentication). The Firebase scripts load only on this page.
(function () {
  var root = document.getElementById('acct'); if (!root) return;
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
  function say(t, good) { var e = $('[data-note]'); e.textContent = t || ''; e.classList.toggle('good', !!good); }
  function fail(e) { if (e && (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request')) return say(''); say((e && MSG[e.code]) || 'Something went wrong. Try again.'); }
  function busy(b) { root.classList.toggle('busy', !!b); root.querySelectorAll('button').forEach(function (x) { x.disabled = !!b; }); }
  function remember(u) { try { if (u) localStorage.setItem('vb_user', JSON.stringify({ n: (u.displayName || u.email || '?').trim().charAt(0).toUpperCase() })); else localStorage.removeItem('vb_user'); } catch (e) {} if (window.vbUser) window.vbUser(); }
  function paint(u) {
    remember(u); say('');
    if (!u) return show('out');
    var name = u.displayName || (u.email || '').split('@')[0];
    $('[data-ava]').textContent = name.charAt(0).toUpperCase(); $('[data-uname]').textContent = name; $('[data-uemail]').textContent = u.email || '';
    var pw = u.providerData.some(function (p) { return p.providerId === 'password'; });
    $('.verify').hidden = !(pw && !u.emailVerified); $('.del-ask').hidden = true;
    show('in');
  }
  function setMode(m) {
    mode = m; root.setAttribute('data-mode', m);
    $('[data-submit]').textContent = m === 'up' ? 'Create account' : m === 'reset' ? 'Send reset link' : 'Sign in';
    $('[data-title]').textContent = m === 'up' ? 'Create your account' : m === 'reset' ? 'Reset your password' : 'Sign in';
    $('input[name=password]').autocomplete = m === 'up' ? 'new-password' : 'current-password'; say('');
  }
  function script(src) { return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }

  script(V + 'firebase-app-compat.js').then(function () { return script(V + 'firebase-auth-compat.js'); }).then(function () {
    firebase.initializeApp(CFG); auth = firebase.auth(); auth.useDeviceLanguage(); auth.onAuthStateChanged(paint);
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
    if (t.hasAttribute('data-del')) { $('.del-ask').hidden = false; return; }
    if (t.hasAttribute('data-del-no')) { $('.del-ask').hidden = true; return; }
    if (t.hasAttribute('data-del-yes')) { busy(true); auth.currentUser.delete().catch(fail).then(function () { busy(false); }); }
  });
  setMode('in');
  window.__acct = { auth: function () { return auth; } };
})();
