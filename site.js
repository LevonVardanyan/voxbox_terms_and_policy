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
