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
  // Header: the phone menu button, and the "Tools" menu (opens on hover with a mouse, on click/tap,
  // and from the keyboard; Esc closes it and puts the focus back on its button).
  var top = $('.top'), nav = $('.nav'), menu = $('.menu');
  var tw = $('.nav-tools'), tb = tw && $('.nav-btn', tw), wide = window.matchMedia ? matchMedia('(min-width: 861px) and (hover: hover)') : { matches: false };
  function tools(open, focusBtn) {
    if (!tw) return;
    tw.classList.toggle('open', open); tb.setAttribute('aria-expanded', open);
    if (!open && focusBtn) tb.focus();
  }
  function closeNav(focusBtn) { if (!nav || !nav.classList.contains('open')) return; nav.classList.remove('open'); menu.setAttribute('aria-expanded', 'false'); if (focusBtn) menu.focus(); }
  if (menu && nav) {
    menu.addEventListener('click', function () { var o = nav.classList.toggle('open'); menu.setAttribute('aria-expanded', o); if (!o) tools(false); });
    nav.addEventListener('click', function (e) { if (e.target.closest('a')) { closeNav(); tools(false); } });
  }
  if (tw && tb) {
    var hideT = 0, hovered = false;   // a mouse that opened it by hovering: its click keeps it open
    tb.addEventListener('click', function () { var o = tw.classList.contains('open'); if (o && hovered) { hovered = false; return; } tools(!o); });
    tb.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); tools(true); var f = $('.mega a', tw); if (f) f.focus(); }
    });
    tw.addEventListener('mouseenter', function () { if (!wide.matches) return; clearTimeout(hideT); if (!tw.classList.contains('open')) hovered = true; tools(true); });
    tw.addEventListener('mouseleave', function () { if (!wide.matches) return; clearTimeout(hideT); hideT = setTimeout(function () { hovered = false; tools(false); }, 180); });
    tw.addEventListener('focusout', function (e) { if (wide.matches && !tw.contains(e.relatedTarget)) tools(false); });
    document.addEventListener('click', function (e) { if (!tw.contains(e.target) && !(menu && menu.contains(e.target))) tools(false); });
  }
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (tw && tw.classList.contains('open')) { tools(false, true); return; }
    closeNav(true);
  });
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

  // Tool search — the app's tools (name, line, the app's search words) and the online tools
  // (window.ONLINE: name, line, title and search words). Every word of the question counts:
  // tools that match all of them come first, and only the best-matching tools are shown.
  var TOOLS = window.TOOLS || [], ONLINE = window.ONLINE || [];
  function norm(s) { return (s || '').toLowerCase().trim(); }
  var STOP = ['a', 'an', 'the', 'my', 'to', 'of', 'in', 'on', 'from', 'and', 'with', 'for', 'want', 'make', 'i', 'it', 'me', 'do', 'can', 'how', 'into', 'your', 'you', 'is', 'are', 'or', 'at', 'by', 'some', 'this', 'that', 'free', 'online', 'tool', 'tools'];
  var SHORT = ['eq', 'ai', '4k'];   // two-letter words that mean something here
  function words(q) {   // the words of a question: no stop words, no one- or two-letter crumbs
    return norm(q).split(/[^a-z0-9]+/).filter(function (w) { return w && STOP.indexOf(w) < 0 && (w.length > 2 || SHORT.indexOf(w) >= 0); });
  }
  function has(h, w) { return h.indexOf(w) >= 0 || (w.length > 3 && /s$/.test(w) && h.indexOf(w.slice(0, -1)) >= 0); }
  // items: { n: name, l: line, h: everything searchable, href, tag, id?, s? }
  var byOnline = {};
  ONLINE.forEach(function (o) { byOnline[o.s] = o; });
  function appItem(t) {
    var o = t.o && byOnline[t.o];
    return { id: t.id, n: t.n, l: t.l, i: t.i, h: (t.n + ' ' + t.l + ' ' + t.w.join(' ') + (o ? ' ' + o.n + ' ' + o.w : '')).toLowerCase(), w: t.w,
      href: t.o ? '/online/' + t.o + '/' : t.a ? '/ai/' + t.a + '/' : null, k: t.k, web: !!(t.o || t.a) };
  }
  function onlineItem(o) { return { s: o.s, n: o.n, l: o.l, i: o.i, h: (o.n + ' ' + o.l + ' ' + o.w).toLowerCase(), w: [], href: '/online/' + o.s + '/', k: o.p ? 'pro' : '', web: true }; }
  var inApp = {}; TOOLS.forEach(function (t) { if (t.o) inApp[t.o] = 1; });
  var ITEMS = TOOLS.map(appItem).concat(ONLINE.filter(function (o) { return !inApp[o.s]; }).map(onlineItem));
  function rate(it, q, ws) {   // → { m: words matched, s: score }
    var n = norm(it.n), m = 0, s = 0;
    ws.forEach(function (w) { if (has(it.h, w)) { m++; s += 10; if (has(n, w)) s += 4; } });
    if (q.length > 2 && n.indexOf(q) >= 0) s += 8;
    it.w.forEach(function (w) { if (w === q) s += 6; });
    return { m: m, s: s };
  }
  // → the best items for a question, best first: all words matched if any tool does, else the most words
  function search(q, list) {
    var ws = words(q); if (!ws.length) return [];
    var r = list.map(function (it) { var x = rate(it, norm(q), ws); return { it: it, m: x.m, s: x.s }; }).filter(function (x) { return x.m > 0; });
    var best = r.reduce(function (a, x) { return Math.max(a, x.m); }, 0);
    return r.filter(function (x) { return x.m === best; }).sort(function (a, b) { return b.s - a.s; });
  }
  function iconHtml(i) { return i.indexOf('svg:') === 0 ? '<img src="/icons/' + i.slice(4) + '.svg' + (/^(mixer_tool|drum_pad_tool)$/.test(i.slice(4)) ? '?v=2' : '') + '" alt="" width="24" height="24">' : '<span class="ms" aria-hidden="true">' + i + '</span>'; }
  function tagHtml(k) {
    return k === 'ai' ? '<span class="gem"><img src="/icons/credit.svg" alt="">Credits</span>' : k === 'pro' ? '<span class="star"><img src="/icons/star.svg" alt="">Pro</span>' : '';
  }
  function esc(s) { return s.replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function rowHtml(it) {
    return '<a class="row" href="' + (it.href || GET) + '"><span class="sq">' + iconHtml(it.i) + '</span><span class="t"><b>' + esc(it.n) + '</b><span>' + esc(it.l) + '</span></span>'
      + (it.web ? '<span class="need web">Open online</span>' : '') + tagHtml(it.k) + '</a>';
  }

  var ask = $('#ask');
  if (ask && (TOOLS.length || ONLINE.length)) {
    var input = $('input', ask), out = $('.ask-results', ask), filter = input.hasAttribute('data-filter');
    var chips = $$('.ask-chips .chip', ask);
    function run() {
      var q = norm(input.value);
      chips.forEach(function (c) { c.classList.toggle('on', norm(c.textContent) === q); });
      if (filter) { // Tools page: hide the app tools that don't match; list matching online tools above them
        var hits = search(q, ITEMS), ids = {}, any = false, empty = !words(q).length;
        hits.forEach(function (x) { if (x.it.id) ids[x.it.id] = 1; });
        $$('.tg-group').forEach(function (g) {
          var vis = 0;
          $$('.row, .tc', g).forEach(function (r) { var ok = empty || !!ids[r.id]; r.hidden = !ok; if (ok) vis++; });
          g.hidden = vis === 0; if (vis) any = true;
        });
        var oh = $('#online-hits'), ol = hits.filter(function (x) { return !x.it.id; }).slice(0, 6);
        if (oh) { oh.hidden = empty || !ol.length; $('.rows', oh).innerHTML = ol.map(function (x) { return rowHtml(x.it); }).join(''); if (ol.length) any = true; }
        var none = $('#no-tools'); if (none) none.hidden = any || empty;
        return;
      }
      if (!words(q).length) { out.innerHTML = ''; return; }
      var found = search(q, ITEMS).slice(0, 5);
      var TUTS = window.TUTS || [], qw = words(q);
      var guides = TUTS.map(function (g) { var t = g[0].toLowerCase(), s = t.indexOf(q) >= 0 ? 5 : 0; qw.forEach(function (w) { if (has(t, w)) s += 1; }); return { g: g, s: s }; })
        .filter(function (x) { return x.s > 0; }).sort(function (a, b) { return b.s - a.s; }).slice(0, 3);
      var guideHtml = guides.length ? '<p class="small" style="padding:6px 4px 0">How to</p>' + guides.map(function (x) {
        return '<a class="row" href="' + x.g[1] + '"><span class="sq"><span class="ms" aria-hidden="true">school</span></span><span class="t"><b>' + esc(x.g[0]) + '</b><span>' + esc(x.g[2]) + ' tutorial</span></span></a>'; }).join('') : '';
      if (!found.length && guideHtml) { out.innerHTML = guideHtml; return; }
      out.innerHTML = found.length ? found.map(function (x) { return rowHtml(x.it); }).join('')
        + '<p class="small" style="padding:2px 4px">' + (found.every(function (x) { return x.it.web; }) ? '“Open online” tools work right here in your browser.' : found.some(function (x) { return x.it.web; }) ? '“Open online” tools work right here. The others open in the VoxBox app.' : 'These tools are in the VoxBox app. Tap one to get it.') + '</p>' + guideHtml
        : '<p class="ask-none">No tool for that yet. Try “cut a video”, “remove vocals” or “mp3”.</p>';
    }
    input.addEventListener('input', run);
    chips.forEach(function (c) { c.addEventListener('click', function () { input.value = c.textContent; run(); input.focus(); }); });
    if (filter && location.hash) { var r = $(location.hash); if (r) r.style.outline = '1.5px solid var(--accent)'; }
  }

  // /online/: "What do you want to do?" filters the online tools (title, line and the tool's search words);
  // every word must match, and stop words and one- or two-letter crumbs are ignored.
  var oask = $('#oask'), otools = $('#otools');
  if (oask && otools) {
    var oin = $('input', oask), OKW = window.OKW || {};
    var orun = function () {
      var ws = words(oin.value), any = false;
      $$('.tcards', otools).forEach(function (g) {
        var vis = 0;
        $$('a.tc', g).forEach(function (c) {
          var slug = (c.getAttribute('href') || '').split('/')[2] || '', h = (c.textContent + ' ' + (OKW[slug] || '')).toLowerCase();
          var ok = !ws.length || ws.every(function (w) { return has(h, w); });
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
