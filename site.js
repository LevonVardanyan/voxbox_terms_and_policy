// VoxBox site: mobile menu, header shadow, store link for the visitor's phone,
// tool cover loops that play only while on screen, reveal on scroll, copy email.
(function () {
  document.documentElement.classList.add('js');
  var head = document.querySelector('.site-head');
  var nav = document.querySelector('.nav');
  var btn = document.querySelector('.menu-btn');
  if (btn && nav) {
    btn.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    nav.addEventListener('click', function (e) { if (e.target.tagName === 'A') nav.classList.remove('open'); });
  }
  function onScroll() { if (head) head.classList.toggle('scrolled', window.scrollY > 8); }
  window.addEventListener('scroll', onScroll, { passive: true }); onScroll();

  // One "Get the app" button: the right store for the visitor's device.
  var ua = navigator.userAgent || '';
  var isIOS = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && 'ontouchend' in document);
  var isAndroid = /Android/i.test(ua);
  var PLAY = 'https://play.google.com/store/apps/details?id=com.zaza.beatbox&referrer=utm_source%3Dwebsite%26utm_medium%3Dsite';
  var IOS = 'https://apps.apple.com/app/voxbox-ai-video-audio-editor/id6758082200';
  document.querySelectorAll('[data-get]').forEach(function (a) {
    a.href = isIOS ? IOS : isAndroid ? PLAY : '/#download';
  });
  document.querySelectorAll('a[data-store="play"]').forEach(function (a) { a.href = PLAY; });
  // On a phone, show its own store first.
  if (isIOS) document.querySelectorAll('.stores').forEach(function (s) {
    var ios = s.querySelector('[data-store="ios"]'); if (ios) s.insertBefore(ios, s.firstChild);
  });

  // Cover loops: load and play only while visible (saves data on phones).
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var vids = document.querySelectorAll('video[data-src]');
  if ('IntersectionObserver' in window && !reduce) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        var v = en.target;
        if (en.isIntersecting) {
          if (!v.src) { v.src = v.getAttribute('data-src'); v.load(); }
          var p = v.play(); if (p && p.catch) p.catch(function () {});
        } else { v.pause(); }
      });
    }, { rootMargin: '120px' });
    vids.forEach(function (v) {
      v.muted = true;
      v.addEventListener('playing', function () { v.classList.add('playing'); });
      io.observe(v);
    });
  }

  // Reveal on scroll.
  var rv = document.querySelectorAll('.rv');
  if ('IntersectionObserver' in window) {
    var ro = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); ro.unobserve(e.target); } });
    }, { threshold: 0.12 });
    rv.forEach(function (el) { ro.observe(el); });
  } else rv.forEach(function (el) { el.classList.add('in'); });

  // Copy buttons.
  document.querySelectorAll('[data-copy]').forEach(function (b) {
    b.addEventListener('click', function () {
      var text = b.getAttribute('data-copy');
      function done(msg) { var t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(function () { t.remove(); }, 1800); }
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { done('Copied'); }, function () { done(text); });
      else done(text);
    });
  });

  var y = document.getElementById('year'); if (y) y.textContent = new Date().getFullYear();
})();
