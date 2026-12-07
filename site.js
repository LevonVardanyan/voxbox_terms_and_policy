// VoxBox site: menu, top bar line, the right store for the visitor's phone,
// "What do you want to do?" (same tool names and search words as the app),
// tools filter, banner dots, floating get pill, reveal, copy email.
(function () {
  document.documentElement.classList.add('js');
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  // signed-in mark in the top bar (set by the account page; no sign-in code loads elsewhere)
  window.vbUser = function () { var b = $('.acct-btn'), u = null; try { u = JSON.parse(localStorage.getItem('vb_user')); } catch (e) {} if (b) { b.classList.toggle('in', !!u); b.querySelector('b').textContent = u ? u.n : ''; } };
  window.vbUser();
  // Pro of the signed-in account. The answer comes from the server's account session
  // (`pro`), is kept for a day at most and never past the paid period; pages that hold
  // a session store it with vbSetPro (pay.js, ai.js, account.js, the editor's ve/ai.js).
  window.vbSetPro = function (pro) {
    try {
      if (pro && pro.active === true) localStorage.setItem('vb_pro', JSON.stringify({ a: 1, e: +pro.expiresAtMs || 0, t: Date.now() }));
      else localStorage.removeItem('vb_pro');
    } catch (e) {}
  };
  window.vbPro = function () {
    try {
      var p = JSON.parse(localStorage.getItem('vb_pro')), now = Date.now();
      return !!(p && p.a === 1 && localStorage.getItem('vb_user') && now - p.t < 86400000 && now >= p.t - 60000 && (!p.e || p.e > now));
    } catch (e) { return false; }
  };
  // Credit balance in the top bar, next to the account button: shown only after the server
  // answered for the signed-in account; hidden while signed out or when the server cannot be
  // reached. Pages that already hold a session (account.js, ai.js) report it through vbCredits;
  // the video editor through its own session (VE.ai); every other page asks here:
  // POST /api/account/session (once per tab: it opens the wallet) → POST /api/credits/status.
  window.vbCredits = function (n) {
    var c = $('.hdr-cred'); if (!c) return;
    var ok = typeof n === 'number' && isFinite(n) && n >= 0;
    c.hidden = !ok; if (c.parentNode) c.parentNode.classList.toggle('has-cred', ok);
    if (ok) { c.querySelector('b').textContent = n.toLocaleString('en'); c.setAttribute('aria-label', n.toLocaleString('en') + (n === 1 ? ' credit' : ' credits')); }
  };
  var API = String(window.VB_API || 'https://multitrack.bolola.org').replace(/\/+$/, '');
  var FB = 'https://www.gstatic.com/firebasejs/10.14.1/';
  // The public web config of /account/ (account.js).
  var CFG = { apiKey: 'AIzaSyCTxIC36K2DGT_II4pD4eVOsMAUXghMxRg', authDomain: 'zazabeatbox-209612.firebaseapp.com', projectId: 'zazabeatbox-209612', appId: '1:541942196400:web:c2c784f91a91aa1c46f375' };
  function script(src) { return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }
  var userP = null;
  // → Promise<{ uid, token() } | null>: the signed-in visitor. Firebase loads once per page;
  // pay.js asks through here too. Tests: window.__aiAuth = { uid, token } or null.
  window.vbAuthUser = function () {
    if (window.__aiAuth !== undefined) return Promise.resolve(window.__aiAuth ? { uid: window.__aiAuth.uid, token: window.__aiAuth.token } : null);
    if (!userP) userP = (window.firebase && window.firebase.auth ? Promise.resolve() : script(FB + 'firebase-app-compat.js').then(function () { return script(FB + 'firebase-auth-compat.js'); })).then(function () {
      if (!window.firebase.apps.length) window.firebase.initializeApp(CFG);
      return new Promise(function (ok) { var off = window.firebase.auth().onAuthStateChanged(function (u) { off(); ok(u ? { uid: u.uid, token: function () { return u.getIdToken(); } } : null); }); });
    });
    return userP;
  };
  function post(tok, path, body) {
    return fetch(API + path, { method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) })
      .then(function (r) { return r.ok ? r.json() : null; });
  }
  function headerCredits() {
    var signed = false; try { signed = !!localStorage.getItem('vb_user'); } catch (e) {}
    if (!signed || !$('.hdr-cred') || window.vbSessionPage) return;
    var ve = window.VE && window.VE.ai;
    if (ve && ve.on && ve.start) {   // the video editor: its own sign-in and balance
      var show = function () { window.vbCredits(ve.user && !ve.sessErr && !ve.error ? ve.credits : null); };
      ve.on(show); ve.start(); return;
    }
    window.vbAuthUser().then(function (u) {
      if (!u) return null;
      return u.token().then(function (tok) {
        var k = 'vb_wallet_' + u.uid, w = null; try { w = sessionStorage.getItem(k); } catch (e) {}
        var wallet = w ? Promise.resolve(w) : post(tok, '/api/account/session').then(function (j) {
          if (!j || !j.walletId) return null;
          if (window.vbSetPro) window.vbSetPro(j.pro);
          try { sessionStorage.setItem(k, j.walletId); } catch (e) {}
          return j.walletId;
        });
        return wallet.then(function (id) { return id ? post(tok, '/api/credits/status', { deviceId: id }) : null; });
      });
    }).then(function (j) {
      window.vbCredits(j && j.balance != null ? (+j.balance || 0) + (+j.bonusBalance || 0) : null);
    }, function () { window.vbCredits(null); });
  }
  headerCredits();
  var top = $('.top'), nav = $('.nav'), menu = $('.menu');
  if (menu && nav) {
    menu.addEventListener('click', function () { var o = nav.classList.toggle('open'); menu.setAttribute('aria-expanded', o); });
    nav.addEventListener('click', function (e) { if (e.target.tagName === 'A') nav.classList.remove('open'); });
  }
  var fl = $('.float-get');
  function onScroll() {
    var y = window.scrollY;
    if (top) top.classList.toggle('scrolled', y > 8);
    if (fl) fl.classList.toggle('show', y > 600 && (window.innerHeight + y) < document.body.scrollHeight - 260);
  }
  window.addEventListener('scroll', onScroll, { passive: true }); onScroll();

  // One "Get" link: the store of the visitor's device.
  var ua = navigator.userAgent || '';
  var isIOS = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && 'ontouchend' in document);
  var isAndroid = /Android/i.test(ua);
  var PLAY = 'https://play.google.com/store/apps/details?id=com.zaza.beatbox&referrer=utm_source%3Dwebsite%26utm_medium%3Dsite';
  var IOS = 'https://apps.apple.com/app/voxbox-ai-video-audio-editor/id6758082200';
  var GET = isIOS ? IOS : isAndroid ? PLAY : '/#download';
  $$('[data-get]').forEach(function (a) { a.href = GET; });
  $$('a[data-store="play"]').forEach(function (a) { a.href = PLAY; });
  if (isIOS) $$('.stores').forEach(function (s) { var i = $('[data-store="ios"]', s); if (i) s.insertBefore(i, s.firstChild); });

  // Tool search — the app's own matching: name, line, or a search word.
  var TOOLS = window.TOOLS || [];
  function norm(s) { return (s || '').toLowerCase().trim(); }
  function hay(t) { return (t.n + ' ' + t.l + ' ' + t.w.join(' ')).toLowerCase(); }
  var STOP = ['a', 'an', 'the', 'my', 'to', 'of', 'in', 'on', 'from', 'and', 'with', 'for', 'want', 'make', 'i', 'it', 'me', 'do', 'can', 'how'];
  // Rare words count more than words many tools share ("video", "audio").
  function df(w) { var c = 0; TOOLS.forEach(function (t) { if (hay(t).indexOf(w) >= 0) c++; }); return c || 1; }
  function score(t, q) {
    if (!q) return 0;
    var n = norm(t.n), l = norm(t.l), s = 0;
    if (n.indexOf(q) >= 0) s += 10;
    if (l.indexOf(q) >= 0) s += 5;
    t.w.forEach(function (w) { if (w === q) s += 12; else if (w.indexOf(q) >= 0 || q.indexOf(w) >= 0) s += 6; });
    q.split(/\s+/).filter(function (w) { return w.length > 1 && STOP.indexOf(w) < 0; }).forEach(function (w) {
      var k = 6 / df(w), h = hay(t);
      if (n.indexOf(w) >= 0) s += 2 * k; else if (h.indexOf(w) >= 0) s += k;
    });
    return s;
  }
  function iconHtml(i) { return i.indexOf('svg:') === 0 ? '<img src="/icons/' + i.slice(4) + '.svg" alt="" width="24" height="24">' : '<span class="ms" aria-hidden="true">' + i + '</span>'; }
  function tagHtml(k) {
    return k === 'ai' ? '<span class="gem"><img src="/icons/credit.svg" alt="">Credits</span>' : k === 'pro' ? '<span class="star"><img src="/icons/star.svg" alt="">Pro</span>' : '';
  }
  function esc(s) { return s.replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  var ask = $('#ask');
  if (ask && TOOLS.length) {
    var input = $('input', ask), out = $('.ask-results', ask), filter = input.hasAttribute('data-filter');
    var chips = $$('.ask-chips .chip', ask);
    function run() {
      var q = norm(input.value);
      chips.forEach(function (c) { c.classList.toggle('on', norm(c.textContent) === q); });
      if (filter) { // Tools page: hide rows that don't match
        var any = false;
        $$('.tg-group').forEach(function (g) {
          var vis = 0;
          $$('.row, .tc', g).forEach(function (r) {
            var t = TOOLS.filter(function (x) { return x.id === r.id; })[0];
            var ok = !q || (t && score(t, q) > 0);
            r.hidden = !ok; if (ok) vis++;
          });
          g.hidden = vis === 0; if (vis) any = true;
        });
        var none = $('#no-tools'); if (none) none.hidden = any;
        return;
      }
      if (!q) { out.innerHTML = ''; return; }
      var hits = TOOLS.map(function (t) { return { t: t, s: score(t, q) }; }).filter(function (x) { return x.s > 0; })
        .sort(function (a, b) { return b.s - a.s; });
      hits = hits.filter(function (x) { return x.s >= hits[0].s * 0.35; }).slice(0, 3);
      var TUTS = window.TUTS || [], qw = q.split(/\s+/).filter(function (w) { return w.length > 2 && STOP.indexOf(w) < 0; });
      var guides = TUTS.map(function (g) { var t = g[0].toLowerCase(), s = t.indexOf(q) >= 0 ? 5 : 0; qw.forEach(function (w) { if (t.indexOf(w) >= 0) s += 1; }); return { g: g, s: s }; })
        .filter(function (x) { return x.s > 0; }).sort(function (a, b) { return b.s - a.s; }).slice(0, 3);
      var guideHtml = guides.length ? '<p class="small" style="padding:6px 4px 0">How to</p>' + guides.map(function (x) {
        return '<a class="row" href="' + x.g[1] + '"><span class="sq"><span class="ms" aria-hidden="true">school</span></span><span class="t"><b>' + esc(x.g[0]) + '</b><span>' + esc(x.g[2]) + ' tutorial</span></span></a>'; }).join('') : '';
      if (!hits.length && guideHtml) { out.innerHTML = guideHtml; return; }
      out.innerHTML = hits.length ? hits.map(function (h) {
        var t = h.t;
        return '<a class="row" href="' + (t.o ? '/online/' + t.o + '/' : GET) + '"><span class="sq">' + iconHtml(t.i) + '</span><span class="t"><b>' + esc(t.n) + '</b><span>' + esc(t.l) + '</span></span>' + (t.o ? '<span class="need web">Open online</span>' : tagHtml(t.k)) + '</a>';
      }).join('') + '<p class="small" style="padding:2px 4px">' + (hits.some(function (h) { return h.t.o; }) ? '“Open online” tools work right here. The others open in the VoxBox app.' : 'Tap a tool to get VoxBox — it opens on Home.') + '</p>' + guideHtml
        : '<p class="ask-none">No tool for that yet. Try “remove vocals”, “song” or “captions”.</p>';
    }
    input.addEventListener('input', run);
    chips.forEach(function (c) { c.addEventListener('click', function () { input.value = c.textContent; run(); }); });
    if (filter && location.hash) { var r = $(location.hash); if (r) r.style.outline = '1.5px solid var(--accent)'; }
  }

  // /online/: "What do you want to do?" filters the online tools (title, line and the tool's search words).
  var oask = $('#oask'), otools = $('#otools');
  if (oask && otools) {
    var oin = $('input', oask), OKW = window.OKW || {};
    var orun = function () {
      var ws = norm(oin.value).split(/[^a-z0-9]+/).filter(function (w) { return w && STOP.indexOf(w) < 0; }), any = false;
      $$('.tcards', otools).forEach(function (g) {
        var vis = 0;
        $$('a.tc', g).forEach(function (c) {
          var slug = (c.getAttribute('href') || '').split('/')[2] || '', h = (c.textContent + ' ' + (OKW[slug] || '')).toLowerCase();
          var ok = !ws.length || ws.every(function (w) { return h.indexOf(w) >= 0 || (w.length > 3 && h.indexOf(w.replace(/s$/, '')) >= 0); });
          c.hidden = !ok; if (ok) vis++;
        });
        g.hidden = !vis; var head = g.previousElementSibling; if (head && head.classList.contains('group-head')) head.hidden = !vis; if (vis) any = true;
      });
      $('#no-otools').hidden = any;
    };
    oin.addEventListener('input', orun);
  }

  // Banner (Home's hero): cross-fading slides, dots, swipe, auto-advance until touched.
  var slides = $('.slides'), dots = $('.dots');
  if (slides && dots) {
    var items = $$('.slide', slides), cur = 0, auto = true;
    items.forEach(function (_, k) {
      var b = document.createElement('button'); b.setAttribute('aria-label', 'Slide ' + (k + 1));
      b.addEventListener('click', function () { auto = false; show(k); }); dots.appendChild(b);
    });
    function show(k) {
      cur = (k + items.length) % items.length;
      items.forEach(function (s, i) { s.classList.toggle('on', i === cur); s.setAttribute('aria-hidden', i !== cur); s.tabIndex = i === cur ? 0 : -1; });
      $$('button', dots).forEach(function (b, i) { b.classList.toggle('on', i === cur); });
      if (window.__syncLoops) window.__syncLoops();
    }
    show(0);
    var x0 = null, y0 = 0, moved = false;
    slides.addEventListener('touchstart', function (e) { auto = false; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; moved = false; }, { passive: true });
    slides.addEventListener('touchend', function (e) {
      if (x0 === null) return;
      var dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) { moved = true; show(cur + (dx < 0 ? 1 : -1)); }
    }, { passive: true });
    slides.addEventListener('click', function (e) { if (moved) { e.preventDefault(); moved = false; } }, true);
    if (!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches))
      setInterval(function () { if (auto && !document.hidden) show(cur + 1); }, 5000);
  }

  // Cover loops: load and play only while on screen (and, in the banner, only the shown slide).
  var loops = $$('video.loop');
  if (loops.length && 'IntersectionObserver' in window && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) {
    var seen = [];
    function sync(v) {
      var sl = v.closest('.slide'), want = seen.indexOf(v) >= 0 && (!sl || sl.classList.contains('on'));
      if (want) { if (!v.src) { v.src = v.getAttribute('data-src'); } var p = v.play(); if (p && p.catch) p.catch(function () {}); }
      else if (!v.paused) v.pause();
    }
    var vo = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        var i = seen.indexOf(e.target);
        if (e.isIntersecting && i < 0) seen.push(e.target);
        if (!e.isIntersecting && i >= 0) seen.splice(i, 1);
        sync(e.target);
      });
    }, { rootMargin: '80px', threshold: 0.25 });
    loops.forEach(function (v) { v.muted = true; v.addEventListener('playing', function () { v.classList.add('playing'); }); vo.observe(v); });
    window.__syncLoops = function () { loops.forEach(sync); };
  }

  // Reveal on scroll.
  var rv = $$('.rv');
  if ('IntersectionObserver' in window) {
    var ro = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); ro.unobserve(e.target); } }); }, { threshold: 0.1 });
    rv.forEach(function (el) { ro.observe(el); });
  } else rv.forEach(function (el) { el.classList.add('in'); });

  // Copy buttons.
  $$('[data-copy]').forEach(function (b) {
    b.addEventListener('click', function () {
      var text = b.getAttribute('data-copy');
      function done(m) { var t = document.createElement('div'); t.className = 'toast'; t.textContent = m; document.body.appendChild(t); setTimeout(function () { t.remove(); }, 1800); }
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { done('Copied'); }, function () { done(text); });
      else done(text);
    });
  });

  var y = $('#year'); if (y) y.textContent = new Date().getFullYear();
})();
