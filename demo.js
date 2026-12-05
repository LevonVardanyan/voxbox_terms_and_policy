// Real-result players on the home page: several aligned audio parts played
// together, with mode buttons choosing which parts are heard (switchable while
// playing). Only one player sounds at a time. Plus live captions on the video.
(function () {
  var PLAY = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
  var PAUSE = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>';
  var players = [];

  function stopOthers(except) {
    players.forEach(function (p) { if (p !== except) p.pause(); });
    document.querySelectorAll('video').forEach(function (v) { if (!v.muted) v.pause(); });
  }

  document.querySelectorAll('[data-player]').forEach(function (el) {
    var auds = Array.prototype.slice.call(el.querySelectorAll('audio'));
    var btn = el.querySelector('.play');
    var bar = el.querySelector('.bar');
    var fill = el.querySelector('.bar i');
    var modes = el.querySelectorAll('.mode');
    var on = modes[0] ? modes[0].getAttribute('data-on').split(',') : auds.map(function (a) { return a.getAttribute('data-k'); });
    var playing = false, raf = 0;
    var main = auds[0];

    function applyMode() {
      auds.forEach(function (a) { a.muted = on.indexOf(a.getAttribute('data-k')) < 0; });
    }
    function tick() {
      if (main.duration) fill.style.width = (main.currentTime / main.duration * 100) + '%';
      // keep the parts aligned
      auds.forEach(function (a) { if (a !== main && Math.abs(a.currentTime - main.currentTime) > 0.08) a.currentTime = main.currentTime; });
      if (playing) raf = requestAnimationFrame(tick);
    }
    var p = {
      play: function () {
        stopOthers(p); applyMode();
        auds.forEach(function (a) { a.currentTime = main.currentTime; var r = a.play(); if (r && r.catch) r.catch(function () {}); });
        playing = true; btn.innerHTML = PAUSE; btn.setAttribute('aria-label', 'Pause'); el.classList.add('is-playing'); tick();
      },
      pause: function () {
        if (!playing) return;
        auds.forEach(function (a) { a.pause(); });
        playing = false; btn.innerHTML = PLAY; btn.setAttribute('aria-label', 'Play'); el.classList.remove('is-playing'); cancelAnimationFrame(raf);
      }
    };
    players.push(p);
    btn.addEventListener('click', function () { playing ? p.pause() : p.play(); });
    main.addEventListener('ended', function () { p.pause(); auds.forEach(function (a) { a.currentTime = 0; }); fill.style.width = '0%'; });
    modes.forEach(function (m) {
      m.addEventListener('click', function () {
        modes.forEach(function (x) { x.classList.remove('on'); });
        m.classList.add('on'); on = m.getAttribute('data-on').split(','); applyMode();
        if (!playing && modes.length > 1) p.play();
      });
    });
    bar.addEventListener('click', function (e) {
      var r = bar.getBoundingClientRect(); var f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      var go = function () { auds.forEach(function (a) { a.currentTime = f * main.duration; }); tick(); };
      if (main.duration) go(); else { auds.forEach(function (a) { a.preload = 'auto'; a.load(); }); main.addEventListener('loadedmetadata', go, { once: true }); }
    });
  });

  // Videos with sound: stop the audio players when one starts.
  document.querySelectorAll('.vdemo video').forEach(function (v) {
    v.addEventListener('play', function () {
      players.forEach(function (p) { p.pause(); });
      document.querySelectorAll('.vdemo video').forEach(function (o) { if (o !== v) o.pause(); });
    });
  });

  // Live captions from the real transcription (word timings).
  var vid = document.getElementById('capvid'), cap = document.getElementById('cap'), words = window.CAP_WORDS || [];
  if (vid && cap && words.length) {
    // group into short lines of up to 4 words
    var lines = []; for (var i = 0; i < words.length; i += 4) lines.push(words.slice(i, i + 4));
    function draw() {
      var t = vid.currentTime, line = null;
      for (var j = 0; j < lines.length; j++) { var L = lines[j]; if (t >= L[0][1] - 0.1 && t <= L[L.length - 1][2] + 0.5) { line = L; break; } }
      if (!line) { cap.hidden = true; return; }
      cap.hidden = false;
      cap.innerHTML = line.map(function (w) { return '<span' + (t >= w[1] ? ' class="said"' : '') + '>' + w[0] + '</span>'; }).join(' ');
    }
    vid.addEventListener('timeupdate', draw);
    vid.addEventListener('seeked', draw);
    (function loop() { if (!vid.paused) draw(); requestAnimationFrame(loop); })();
  }
})();
