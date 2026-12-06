// Auto Captions (auto_captions_sheet.dart, edit_captions_sheet.dart, services/auto_caption_words_repo.dart and the
// caption handlers of video_editor_bloc.dart / video_editor_screen.dart). The clip's sound is cut out in the browser,
// sent to POST /api/ai/stt (purpose "captions"), and the words that come back become text items on a new text track:
// grouped by the app's own chunker, styled with the app's caption looks, linked to their clip, with the per-word
// highlight ("karaoke"). "Translate To" is left out: it needs /api/ai/text, which website callers may not use.
(function () {
  var VE = window.VE; if (!VE || !VE.pk || !VE.ai) return;
  var st = VE.st, h = VE.h, ic = VE.ic, esc = VE.esc, K = VE.pk, A = VE.ai;
  function jc(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
  var HINT = 'Turns the speech in this clip into captions.';

  // ── what the sheet remembers (UserLocalPrefs) ──
  function prefs() { var p = null; try { p = JSON.parse(localStorage.getItem('ve_cap_prefs')); } catch (e) {} return Object.assign({ lang: '', recents: [], tpl: -1, mode: 'auto', size: 'short', kar: false }, p || {}); }
  function savePrefs(p) { try { localStorage.setItem('ve_cap_prefs', JSON.stringify(p)); } catch (e) {} }
  var POPULAR = ['en', 'es', 'zh', 'hi', 'hy', 'ar', 'pt', 'fr', 'de', 'ja', 'ko', 'ru', 'it', 'tr', 'id', 'nl', 'pl', 'vi', 'th', 'sv', 'tl'];
  function langs() { return VE.STT_LANGS || []; }
  function langOf(code) { var l = langs(); for (var i = 0; i < l.length; i++) if (l[i][0] === code) return l[i]; return null; }
  function popularFirst(list) { var by = {}, out = []; list.forEach(function (l) { by[l[0]] = l; }); POPULAR.forEach(function (c) { if (by[c]) { out.push(by[c]); delete by[c]; } }); return out.concat(list.filter(function (l) { return by[l[0]]; })); }

  // ── CaptionChunker ──
  var CJK = { zh: 1, ja: 1, ko: 1, th: 1, km: 1, my: 1, lo: 1 }, SENT = '.!?…։।॥۔؟。！？።፧။‼⁇⁈;', CLAUSE = ',;:،؛、，；：՝፣፤၊', CLOSERS = '"\'”’»)]}」』›';
  function lastCh(w) { var t = String(w).replace(/\s+$/, ''); while (t && CLOSERS.indexOf(t[t.length - 1]) >= 0) t = t.slice(0, -1); return t ? t[t.length - 1] : ''; }
  function endsSentence(w) { var c = lastCh(w); return !!c && SENT.indexOf(c) >= 0; }
  function endsClause(w) { var c = lastCh(w); return !!c && CLAUSE.indexOf(c) >= 0; }
  function limits(size, lang) { var c = !!CJK[lang]; return size === 'medium' ? (c ? [12, 15, 3.5] : [5, 38, 3.5]) : size === 'long' ? (c ? [16, 20, 4.5] : [7, 52, 4.5]) : (c ? [8, 10, 2.5] : [3, 26, 2.5]); }   // [words, letters, seconds]
  function splitRun(words, from, to, lim, out) {   // the cheapest way to cut one run (a sentence, or speech up to a pause) into phrases
    var n = to - from + 1; if (n <= 0) return;
    function fits(a, b) { if (a === b) return true; if (b - a + 1 > lim[0]) return false; if (words[b].end - words[a].start > lim[2]) return false; var ch = b - a; for (var k = a; k <= b; k++) ch += words[k].word.trim().length; return ch <= lim[1]; }
    function breakCost(b) { if (b === to) return 0; if (endsClause(words[b].word)) return 0.5; return words[b + 1].start - words[b].end >= 0.12 ? 1.5 : 4; }
    var best = [], back = [], i, j; for (i = 0; i <= n; i++) { best.push(Infinity); back.push(-1); } best[0] = 0;
    for (i = 0; i < n; i++) {
      if (best[i] === Infinity) continue;
      for (j = i; j < n; j++) {
        var a = from + i, b = from + j; if (!fits(a, b)) break;
        var cost = breakCost(b) + 1; if (j === i && n > 1) cost += 3; for (var k = a; k < b; k++) if (endsClause(words[k].word)) cost += 2.5;
        if (best[i] + cost < best[j + 1]) { best[j + 1] = best[i] + cost; back[j + 1] = i; }
      }
    }
    var cuts = []; for (i = n; i > 0; i = back[i]) cuts.push(i); cuts.reverse(); var s0 = 0;
    cuts.forEach(function (e) { var sl = words.slice(from + s0, from + e); out.push({ start: sl[0].start, end: sl[sl.length - 1].end, words: sl }); s0 = e; });
  }
  function chunk(words, mode, lang, size) {
    if (!words.length) return [];
    if (mode === 'wordByWord') return words.map(function (w) { return { start: w.start, end: w.end, words: [w] }; });
    if (mode === 'asOneText') return [{ start: words[0].start, end: words[words.length - 1].end, words: words.slice() }];
    var lim = limits(size, lang), out = [], run = 0;
    for (var i = 0; i < words.length; i++) { var last = i === words.length - 1, gap = last ? 0 : words[i + 1].start - words[i].end; if (last || endsSentence(words[i].word) || gap >= 0.35) { splitRun(words, run, i, lim, out); run = i + 1; } }
    return out;
  }
  function timings(chunks, speed, offset) {   // CaptionChunker.toTimings: at least 200 ms, the last word held 0.15–0.8 s
    var res = []; function at(sec) { return Math.round(sec * 1000 / speed) + offset; }
    chunks.forEach(function (c, i) {
      var text = c.words.map(function (w) { return w.word; }).join(' ').trim(); if (!text) return;
      var s = at(c.start), lw = c.words[c.words.length - 1], capped = lw.start + VE.clamp(lw.end - lw.start, 0.15, 0.8), e = at(Math.min(capped, c.end)), d = e - s;
      if (d < 200) { var want = s + 200; e = i + 1 < chunks.length ? Math.min(want, at(chunks[i + 1].start)) : want; d = e - s; }
      if (d < 25) return;
      res.push({ start: s, dur: d, text: text, kws: c.words.map(function (w) { return Math.max(0, at(w.start) - s); }) });
    });
    return res;
  }
  VE.capChunk = chunk; VE.capTimings = timings;

  // ── the set a caption belongs to ──
  function allTexts() { return [].concat.apply([], VE.P.texts); }
  function capItems(sid) { return allTexts().filter(function (t) { return t.cap && t.cap.sid === sid; }).sort(function (a, b) { return a.start - b.start; }); }
  VE.capItems = capItems; VE.capCount = function (sid) { return capItems(sid).length; };
  function wordsOf(sid) { return (VE.P.capWords || {})[sid] || null; }
  function newSid() { return 'cap' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function removeSet(sid) { VE.P.texts = VE.P.texts.map(function (tr) { return tr.filter(function (t) { return !(t.cap && t.cap.sid === sid); }); }); }
  function addBatch(items, srcType, srcId) {   // _onAddAutoCaptionBatch: a new text track; each caption is linked to the clip it starts over
    var cl = srcType === 'clip' ? VE.clipById(srcId) : null;
    items.forEach(function (t) { if (!cl) return; var o = VE.clipUnder(t.start) || cl; t.link = o.id; t.cap.src = o.id; });
    VE.P.texts.push(items);
  }
  var OFFY = { clean_10: 0.08, bold_04: 0.5, cine_01: 0.5, cine_02: 0.82, cine_05: 0.92, cine_06: 0.5, cine_07: 0.92, cine_09: 0.5, cine_10: 0.75, social_01: 0.45, social_03: 0.12, social_06: 0.5, creative_06: 0.75, creative_07: 0.5, creative_10: 0.5 };   // the looks that are not at the bottom (data/caption_templates.dart)
  function fromTpl(tp, text, start, dur) {   // CaptionTemplate.toTextOverlay + what _runGenerateBody sets
    var t = Object.assign(VE.newText(start), jc(tp.style), { text: text, dur: dur, x: tp.x != null ? tp.x : 0.5, y: tp.y != null ? tp.y : (OFFY[tp.id] || 0.85), align: 'center', animIn: null, animOut: null });
    if (tp.rot != null) t.rot = tp.rot; if (tp.scale != null) t.scale = tp.scale;
    VE.padFix(t.bgc);
    if (!tp.custom) t.size = Math.round(t.size * 0.85 * 10) / 10;
    return t;
  }

  // ── where the speech comes from: the selected clip or sound ──
  function clipSrc(c) { return { type: 'clip', id: c.id, mid: c.mid, a: c.a, b: c.b, speed: c.speed || 1, offset: Math.round(VE.starts()[VE.P.clips.indexOf(c)]) }; }
  function audioSrc(it) { return { type: 'audio', id: it.id, mid: it.mid, a: it.a, b: it.b, speed: it.speed || 1, offset: Math.round(it.start) }; }
  function secs(s) { return (s.b - s.a) / 1000; }

  // ── Auto Captions ──
  K.panels.captions = function () {
    var s = VE.sel(), src = null;
    if (s && s.type === 'clip') { if (VE.noAudio(s.it)) return VE.toast('No audio attached to this clip'); src = clipSrc(s.it); } else if (s && s.type === 'audio') src = audioSrc(s.it);
    if (!src) return;
    var all = VE.P.clips.filter(function (c) { return !VE.noAudio(c); }).map(clipSrc), pf = prefs(), tpls = K.tpls(), gen = null, bEl = null, inLang = false;
    var ti = pf.tpl >= 0 && pf.tpl < tpls.length ? pf.tpl : Math.min(1, tpls.length - 1);
    function repaint() { if (bEl && !gen && !inLang && st.panelOpen) body(bEl); }
    function karOn() { return pf.kar && pf.mode !== 'wordByWord'; }
    function body(b) {
      bEl = b; b.innerHTML = ''; b.classList.add('ve-cap');
      if (gen) { b.appendChild(gen.work.el); return; }
      var lang = langOf(pf.lang);
      var lr = h('<button class="ve-crow" data-cap="lang"><span>Video Language</span><b' + (lang ? '' : ' class="dim"') + '>' + esc(lang ? lang[1] + ' (' + lang[2] + ')' : 'Select language') + '</b>' + ic('chevron_right') + '</button>'); lr.addEventListener('click', langPage); b.appendChild(lr);
      b.appendChild(h('<div class="ve-caplbl"><b>Style</b><span>(you can edit later)</span></div>'));
      var grid = h('<div class="ve-capgrid" data-cap="styles"></div>');
      tpls.forEach(function (tp, i) {
        var t = h('<button class="ve-tpl' + (i === ti ? ' on' : '') + '" data-tpl="' + esc(tp.id) + '" title="' + esc(tp.name) + '" aria-label="' + esc(tp.name) + '"></button>'); t.appendChild(K.tplCanvas(tp));
        t.addEventListener('click', function () { ti = i; pf.tpl = i; savePrefs(pf); Array.prototype.forEach.call(grid.children, function (x) { x.classList.toggle('on', x === t); }); }); grid.appendChild(t);
      });
      b.appendChild(grid); requestAnimationFrame(function () { var on = grid.querySelector('.on'); if (on) grid.scrollLeft = Math.max(0, on.offsetLeft - grid.offsetLeft - 16); });
      b.appendChild(groupUI(pf.mode, pf.size, true, function (m) { pf.mode = m; savePrefs(pf); body(b); }, function (z) { pf.size = z; savePrefs(pf); body(b); }));
      var ks = K.sw('Highlight spoken word', karOn(), function (v) { pf.kar = v; savePrefs(pf); }); ks.setAttribute('data-cap', 'karaoke'); if (pf.mode === 'wordByWord') ks.classList.add('off'); b.appendChild(ks);
      var cost = A.price.captions(secs(src));
      b.appendChild(A.runRow({ label: lang ? 'Generate' : 'Select Language', cost: lang ? cost : null, note: VE.fmtDur(secs(src) * 1000) + ' of sound', run: function () { if (lang) start([src]); else langPage(); } }));
      if (lang && all.length > 1 && A.gate() === 'ok') {
        var tot = all.reduce(function (n, x) { return n + A.price.captions(secs(x)); }, 0), ab = h('<button class="ve-btn wide" data-cap="all">Generate for all ' + all.length + ' clips</button>');
        ab.addEventListener('click', function () { if (tot > A.credits) return A.needCredits(tot); start(all); }); b.appendChild(ab);
        b.appendChild(h('<p class="ve-info center" data-cap="allcost">All ' + all.length + ' clips: ' + tot + ' ' + A.GEM + '</p>'));
      }
      b.appendChild(h('<p class="ve-info center dim">You can generate multiple caption sets for the same clip in different languages or styles.</p>'));
    }
    function backMain() { inLang = false; K.page({ title: 'Auto Captions', hint: HINT, back: null, body: body }); }
    function langPage() {   // _LanguageSelectionSheet: search, Recent, then every language (the common ones first)
      inLang = true;
      K.page({ title: 'Spoken language', hint: '', back: backMain, body: function (b) {
        b.innerHTML = ''; b.classList.add('ve-cap'); var q = h('<input class="ve-tin wide" type="search" placeholder="Search language..." aria-label="Search language" data-cap="search">'), list = h('<div class="ve-langs"></div>');
        function rowOf(l) { var r = h('<button class="ve-lang' + (pf.lang === l[0] ? ' on' : '') + '" data-lang="' + l[0] + '"><span><b>' + esc(l[1]) + '</b><em>' + esc(l[2]) + '</em></span><i></i></button>'); r.addEventListener('click', function () { pf.lang = l[0]; savePrefs(pf); backMain(); }); return r; }
        function fill() {
          var term = q.value.trim().toLowerCase(); list.innerHTML = '';
          var rec = term ? [] : pf.recents.map(langOf).filter(Boolean);
          if (rec.length) { list.appendChild(h('<b class="ve-langh">Recent</b>')); rec.forEach(function (l) { list.appendChild(rowOf(l)); }); list.appendChild(h('<i class="gap"></i>')); }
          popularFirst(langs().filter(function (l) { return !term || l[1].toLowerCase().indexOf(term) >= 0 || l[2].toLowerCase().indexOf(term) >= 0 || l[0] === term; })).forEach(function (l) { list.appendChild(rowOf(l)); });
          if (!list.children.length) list.appendChild(h('<p class="ve-info center">No languages found</p>'));
        }
        q.addEventListener('input', fill); b.appendChild(q); b.appendChild(list); fill();
      } });
    }
    function start(list) {   // _generate / _generateAll
      var batch = list.length > 1, ctl = { cancelled: false }, added = 0, failed = 0, out = false, lastErr = '', back = '', i = 0, tp = tpls[ti], lang = pf.lang;
      var work = A.work({ cancel: function () { ctl.cancelled = true; if (ctl.abort) ctl.abort(); } });
      gen = { work: work, ctl: ctl }; body(bEl); VE.pause();
      pf.recents = [lang].concat(pf.recents.filter(function (c) { return c !== lang; })).slice(0, 5); savePrefs(pf);
      function next() {
        if (i >= list.length || ctl.cancelled || out) return finish();
        var sc = list[i++], sub = batch ? 'Clip ' + i + '/' + list.length : '', cost = A.price.captions(secs(sc));
        if (cost > A.credits) { out = true; return finish(); }
        return one(sc, cost, sub).then(function () { added++; }, function (e) {
          e = e || {}; if (e.kind === 'cancel') { ctl.cancelled = true; back = e.msg || ''; } else if (e.kind === 'need') out = true; else { failed++; lastErr = e.msg || 'Something went wrong on our side.'; }
        }).then(next);
      }
      function one(sc, cost, sub) {
        work.say('Preparing...', sub); work.bar(null);
        return A.cut(sc, 16000, 1).then(null, function () { throw { kind: 'fail', msg: 'Failed to prepare audio. The file may be corrupted or in an unsupported format. No credits were taken.' }; }).then(function (blob) {
          if (ctl.cancelled) throw { kind: 'cancel' };
          if (blob.size > 190 * 1048576) throw { kind: 'fail', msg: 'Audio file too large for transcription. Try trimming the clip. No credits were taken.' };
          var cid = null;
          return A.ticket({ tool: 'auto_captions', cost: cost, detail: Math.round(secs(sc)), ctl: ctl, send: function (id) {
            cid = id; var fd = new FormData(); fd.append('deviceId', A.wallet); fd.append('platform', 'web'); fd.append('purpose', 'captions'); fd.append('language', lang);
            fd.append('chargeId', id); fd.append('clientRequestId', A.uuid()); fd.append('audio', blob, 'captions.wav');
            work.say('Converting audio...', sub); work.bar(0);
            return A.upload('/api/ai/stt', fd, function (p) { if (p < 1) work.bar(p); else { work.bar(null); work.say('Transcribing...', sub); } }, ctl);
          } }).then(function (res) {
            work.say('Creating captions...', sub);
            var words = (res.j.words || []).map(function (w) { return { word: String(w.word == null ? '' : w.word).trim(), start: +w.start || 0, end: +w.end || 0 }; }).filter(function (w) { return w.word; });
            var n = words.length ? addCaptions(sc, words, tp, lang) : 0; if (n) return n;
            return A.refund(cid).then(function (rf) { throw { kind: 'fail', msg: (words.length ? 'No captions generated. The audio may not contain recognizable speech.' : 'No speech detected in audio. Make sure the clip contains audible speech.') + ' ' + A.REFUND[rf] }; });   // nothing to pay for
          });
        });
      }
      function finish() {
        gen = null;
        if (added) { if (batch) VE.toast('Captions added to ' + added + ' of ' + list.length + ' clips'); K.close(); VE.setMode('text'); return; }
        if (!st.panelOpen || !bEl) return; body(bEl);
        if (ctl.cancelled) return VE.toast(back ? 'Cancelled. ' + back : 'Cancelled');
        if (out) return A.needCredits(list.slice(i - 1).reduce(function (n, x) { return n + A.price.captions(secs(x)); }, 0));
        A.fail('Couldn\'t make captions', lastErr || 'No speech detected in audio. Make sure the clip contains audible speech.');
      }
      next();
    }
    function addCaptions(sc, words, tp, lang) {
      var sid = newSid(), items = [], on = karOn();
      timings(chunk(words, pf.mode, lang, pf.size), sc.speed, sc.offset).forEach(function (tm) {
        var t = fromTpl(tp, tm.text, tm.start, tm.dur); t.cap = { sid: sid, src: sc.id, lang: lang }; t.kar = { on: on, color: '#FFE600', bg: null, bgOp: 1, radius: 6, pad: 5 }; t.kws = tm.kws; items.push(t);
      });
      if (!items.length) return 0;
      addBatch(items, sc.type, sc.id);
      (VE.P.capWords = VE.P.capWords || {})[sid] = { src: sc.id, lang: lang, speed: sc.speed, offset: sc.offset, gaps: false, words: words.map(function (w) { return [w.word, w.start, w.end]; }) };
      VE.loadFont(tp.style.font); K.upd(true); VE.flush();   // one undo step per set
      return items.length;
    }
    A.on(repaint);
    K.open({ title: 'Auto Captions', name: 'Auto captions', hint: HINT, done: function () { if (!gen) K.close(); }, back: null,
      onClose: function () { A.off(repaint); if (gen) { gen.ctl.cancelled = true; if (gen.ctl.abort) gen.ctl.abort(); } bEl = null; }, body: body });
  };
  function groupUI(mode, size, enabled, onMode, onSize) {   // CaptionGroupingSelector
    var w = h('<div class="ve-capgroup' + (enabled ? '' : ' off') + '" data-cap="grouping"><b class="ve-lbl">Grouping</b></div>'), shown = mode === 'byTime' ? 'auto' : mode;
    w.appendChild(K.seg([['auto', 'Phrases'], ['wordByWord', 'Word by word'], ['asOneText', 'As one text']], shown, function (v) { if (v !== shown) onMode(v); }, 'half vsm'));
    if (shown === 'auto') w.appendChild(K.seg([['short', 'Short'], ['medium', 'Medium'], ['long', 'Long']], size, function (v) { if (v !== size) onSize(v); }, 'vsm'));
    return w;
  }

  // ── Edit Captions: every caption of the set as a row — play, times, text, split at the cursor, delete; Select → Merge; regroup ──
  var stopAt = null, onPlayPaint = null;
  VE.on('seek', function () { if (stopAt != null && st.playing && st.pos >= stopAt - 20) { stopAt = null; VE.pause(); } });
  VE.on('playing', function () { if (!st.playing) stopAt = null; if (onPlayPaint) onPlayPaint(); });
  function tc(ms) { var s = Math.floor(ms / 1000), m = Math.floor(s / 60), c = Math.floor((ms % 1000) / 10); function p(n) { return (n < 10 ? '0' : '') + n; } return p(m) + ':' + p(s % 60) + '.' + p(c); }
  function wordCount(t) { return (String(t).match(/\S+/g) || []).length; }
  K.panels.editCaptions = function () {
    var s = VE.sel(); if (!s || s.type !== 'text' || !s.it.cap) return;
    var sid = s.it.cap.sid, first = s.it.id, selMode = false, picked = {}, playing = null, pf = prefs(), mode = pf.mode, size = pf.size, bEl = null;
    function find(id) { var f = VE.find('text', id); return f ? f.it : null; }
    function drop(id) { var f = VE.find('text', id); if (f) VE.P.texts[f.track].splice(f.index, 1); }
    function body(b) {
      bEl = b; b.innerHTML = ''; b.classList.add('ve-cap'); var list = capItems(sid), wd = wordsOf(sid), ids = list.map(function (t) { return t.id; });
      Object.keys(picked).forEach(function (id) { if (ids.indexOf(+id) < 0) delete picked[id]; });
      var pk = ids.filter(function (id) { return picked[id]; }), consec = pk.length >= 2 && pk.every(function (id, i) { return !i || ids.indexOf(id) === ids.indexOf(pk[i - 1]) + 1; });
      var acts = h('<div class="ve-capacts"></div>');
      if (selMode) {
        var mb = h('<button class="ve-qbtn' + (consec ? ' on' : ' off') + '" data-cap="merge">Merge' + (pk.length >= 2 ? ' (' + pk.length + ')' : '') + '</button>'), cb = h('<button class="ve-qbtn" data-cap="cancel">Cancel</button>');
        mb.addEventListener('click', function () { if (consec) merge(pk); }); cb.addEventListener('click', function () { picked = {}; selMode = false; body(b); }); acts.appendChild(mb); acts.appendChild(cb);
      } else { var sb = h('<button class="ve-qbtn" data-cap="select">Select</button>'); sb.addEventListener('click', function () { selMode = true; body(b); }); acts.appendChild(sb); }
      b.appendChild(acts);
      if (selMode) b.appendChild(h('<p class="ve-info">Pick captions that are next to each other, then tap Merge.</p>'));
      b.appendChild(groupUI(mode, size, !!wd, function (m) { mode = m; regroup(); }, function (z) { size = z; mode = 'auto'; regroup(); }));
      if (!wd) b.appendChild(h('<p class="ve-info dim">Regrouping isn\'t available for captions generated before this update — generate again to enable it.</p>'));
      var rows = h('<div class="ve-caplist"></div>');
      list.forEach(function (it) {
        var r = h('<div class="ve-caprow' + (it.id === first ? ' hl' : '') + '" data-cap-row="' + it.id + '"><button class="pl" aria-label="Play">' + ic(playing === it.id && st.playing ? 'stop_circle' : 'play_circle') + '</button><span class="tc"><i>' + tc(it.start) + '</i><i>' + tc(it.start + it.dur) + '</i></span><textarea rows="1" aria-label="Caption text"></textarea></div>'), ta = r.querySelector('textarea'); ta.value = it.text;
        function grow() { ta.style.height = 'auto'; ta.style.height = Math.min(120, ta.scrollHeight) + 'px'; }
        r.querySelector('.pl').addEventListener('click', function () { if (playing === it.id && st.playing) { VE.pause(); playing = null; } else { playing = it.id; VE.pause(); VE.seek(it.start, true); stopAt = it.start + it.dur; VE.play(); } icons(); });
        ta.addEventListener('input', function () { it.text = ta.value; if (it.kws && it.kws.length !== wordCount(it.text)) { /* the word times no longer fit: the highlight spreads evenly (karaokeSegments) */ } grow(); K.upd(); mark(); });
        if (selMode) {
          var ck = h('<button class="ck' + (picked[it.id] ? ' on' : '') + '" aria-label="Select">' + ic(picked[it.id] ? 'check_circle' : 'circle') + '</button>'); ck.addEventListener('click', function () { if (picked[it.id]) delete picked[it.id]; else picked[it.id] = 1; if (!Object.keys(picked).length) selMode = false; body(b); }); r.appendChild(ck);
        } else {
          var cut = h('<button class="cut off" aria-label="Split at the cursor" title="Split at the cursor">' + ic('content_cut') + '</button>'), del = h('<button class="del" aria-label="Delete" title="Delete">' + ic('delete') + '</button>');
          var can = function () { if (document.activeElement !== ta) return false; var o = ta.selectionStart, t = ta.value; return o > 0 && o < t.length && !!t.slice(0, o).trim() && !!t.slice(o).trim(); };
          var mark = function () { cut.classList.toggle('off', !can()); };
          ['keyup', 'click', 'focus', 'select'].forEach(function (n) { ta.addEventListener(n, mark); }); ta.addEventListener('blur', function () { setTimeout(mark, 150); });
          cut.addEventListener('pointerdown', function (e) { e.preventDefault(); });   // the cursor stays in the text
          cut.addEventListener('click', function () { if (can()) split(it, ta.selectionStart); });
          del.addEventListener('click', function () { drop(it.id); K.upd(true); if (!capItems(sid).length) return K.close(); body(b); });
          r.appendChild(cut); r.appendChild(del);
        }
        if (!mark) var mark = function () {};
        rows.appendChild(r); requestAnimationFrame(grow);
      });
      b.appendChild(rows);
      if (first != null) requestAnimationFrame(function () { var r0 = rows.querySelector('.hl'); if (r0 && r0.scrollIntoView) r0.scrollIntoView({ block: 'center' }); setTimeout(function () { first = null; if (r0) r0.classList.remove('hl'); }, 1600); });
    }
    function icons() { if (!bEl) return; Array.prototype.forEach.call(bEl.querySelectorAll('.ve-caprow'), function (r) { r.querySelector('.pl .ms').textContent = (+r.getAttribute('data-cap-row') === playing && st.playing) ? 'stop_circle' : 'play_circle'; }); }
    function split(it, off) {   // _onSplitCaptionAtOffset: the time is shared by the letters on each side
      var lt = it.text.slice(0, off).replace(/\s+$/, ''), rt = it.text.slice(off).replace(/^\s+/, ''); if (!lt || !rt || it.dur < 2) return;
      var cutMs = VE.clamp(Math.round(it.dur * lt.length / (lt.length + rt.length)), 1, it.dur - 1), r = jc(it), n = wordCount(it.text), nl = wordCount(lt), f = VE.find('text', it.id);
      r.id = VE.id(); r.start = it.start + cutMs; r.dur = it.dur - cutMs; r.text = rt; r.animIn = null; it.animOut = null; it.dur = cutMs; it.text = lt; delete r.kf; delete r.ko;
      if (it.kws && it.kws.length === n) { var ko = it.ko || 0; r.kws = it.kws.slice(nl).map(function (k) { return Math.max(0, k - ko - cutMs); }); it.kws = it.kws.slice(0, nl); } else { delete it.kws; delete r.kws; }
      VE.P.texts[f.track].push(r); K.upd(true); body(bEl);
    }
    function merge(ids) {   // _onMergeCaptions: the first one takes all the words and lasts to the end of the last one
      var list = ids.map(find).filter(Boolean).sort(function (a, b) { return a.start - b.start; }); if (list.length < 2) return;
      var a = list[0], last = list[list.length - 1], ok = list.every(function (t) { return t.kws && t.kws.length === wordCount(t.text) && !t.ko; }), kws = [];
      if (ok) list.forEach(function (t) { t.kws.forEach(function (k) { kws.push(t.start - a.start + k); }); });
      a.text = list.map(function (t) { return t.text; }).join(' '); a.dur = last.start + last.dur - a.start; if (ok) a.kws = kws; else delete a.kws;
      list.slice(1).forEach(function (t) { drop(t.id); }); picked = {}; selMode = false; K.upd(true); body(bEl);
    }
    function regroup() {   // _onRegroupCaptions: the set is rebuilt from its words (edited text is kept), with the look of its first caption
      var wd = wordsOf(sid), ex = capItems(sid); if (!wd || !ex.length) return;
      pf.mode = mode; if (mode === 'auto') pf.size = size; savePrefs(pf);
      var style = ex[0], lang = style.cap.lang || wd.lang, speed = wd.speed || 1, off = wd.offset || 0, words = [];
      ex.forEach(function (o) {
        var tok = o.text.trim().split(/\s+/).filter(Boolean); if (!tok.length) return;
        var s0 = (o.start - off) * speed / 1000, e0 = (o.start + o.dur - off) * speed / 1000, spoken = wd.words.filter(function (w) { return w[1] >= s0 - 0.02 && w[1] < e0; });
        if (spoken.length === tok.length) return tok.forEach(function (t, i) { words.push({ word: t, start: spoken[i][1], end: spoken[i][2] }); });
        var span = e0 - s0 > 0 ? e0 - s0 : tok.length * 0.05; tok.forEach(function (t, i) { words.push({ word: t, start: s0 + span * i / tok.length, end: s0 + span * (i + 1) / tok.length }); });
      });
      if (!words.length) return;
      var items = timings(chunk(words, mode, lang, size), speed, off).map(function (tm) { var c = jc(style); c.id = VE.id(); c.text = tm.text; c.start = tm.start; c.dur = tm.dur; c.kws = tm.kws; delete c.kf; delete c.ko; delete c.link; c.cap = { sid: sid, src: style.cap.src, lang: lang }; return c; });
      if (!items.length) return;
      removeSet(sid); VE.prune(); addBatch(items, VE.clipById(style.cap.src) ? 'clip' : 'audio', style.cap.src);
      st.sel = { type: 'text', id: items[0].id }; first = null; K.upd(true); body(bEl);
    }
    onPlayPaint = icons;
    K.open({ title: 'Edit Captions', name: 'Edit captions', onClose: function () { onPlayPaint = null; stopAt = null; bEl = null; }, body: body });
  };

  // ── a clip's captions when the clip itself changes afterwards (video_editor_bloc.dart) ──
  VE.capClamp = function (clipId) {   // _onClampAutoCaptionsToClip, at the end of a trim drag on a main clip: its captions are cut down to the clip's
    var i = VE.P.clips.indexOf(VE.clipById(clipId)); if (i < 0) return false;   // new span — none left over the clip (or under 50 ms): removed
    var cs = VE.starts()[i], ce = cs + VE.dur(VE.P.clips[i]), changed = false;
    VE.P.texts.forEach(function (tr) {
      for (var k = tr.length - 1; k >= 0; k--) {
        var o = tr[k]; if (!o.cap || o.cap.src !== clipId) continue;
        var s0 = o.start, e0 = s0 + o.dur; if (e0 <= cs || s0 >= ce) { tr.splice(k, 1); changed = true; continue; }
        var ns = Math.max(s0, cs), nd = Math.min(e0, ce) - ns; if (nd < 50) { tr.splice(k, 1); changed = true; continue; }
        if (ns !== s0 || nd !== o.dur) { if (ns !== s0 && o.kws) o.ko = (o.ko || 0) + (ns - s0); /* the word times stay where they were spoken */ o.start = ns; o.dur = nd; changed = true; }
      }
    });
    if (changed) { VE.prune(); var sl = st.sel; if (sl && sl.type === 'text' && !VE.find('text', sl.id)) st.sel = null; }
    return changed;
  };
  function retarget(opt) {   // _retargetCaptionSources: after a clip is cut up (Split, Freeze, Remove Gaps / Silence) each of its captions names the clip under its start
    var from = {}, to = null, any = false;
    Object.keys(opt.splits || {}).forEach(function (id) { from[id] = 1; any = true; to = to || {}; to[id] = 1; to[opt.splits[id].right] = 1; });   // never the freeze frame between the halves
    Object.keys(opt.relink || {}).forEach(function (id) { from[id] = 1; any = true; to = null; });
    if (!any) return;
    allTexts().forEach(function (o) { if (!o.cap || !from[o.cap.src]) return; var u = VE.clipUnder(o.start); if (!u || u.id === o.cap.src || (to && !to[u.id])) return; o.cap.src = u.id; });
  }
  var follow0 = VE.linkFollow;
  VE.linkFollow = function (old) { var opt = VE.linkOpt, r = follow0(old); if (opt) retarget(opt); return r; };   // after the linked items have moved, so the places are the new ones
  VE.capSpeed = function (type, it, oldSp, newSp) {   // _onChangeClipSpeed / audio speed: the captions made from it keep their place in the speech
    if (!(oldSp > 0) || !(newSp > 0) || oldSp === newSp) return; var ratio = oldSp / newSp, anchor = type === 'clip' ? VE.starts()[VE.P.clips.indexOf(it)] : it.start;
    allTexts().forEach(function (o) {
      if (!o.cap || o.cap.src !== it.id) return;
      o.start = anchor + (o.start - anchor) * ratio; o.dur = o.dur * ratio; if (o.kws) o.kws = o.kws.map(function (k) { return k * ratio; }); if (o.ko) o.ko = o.ko * ratio;
    });
  };

  // ── the set's own tools on a selected caption ──
  VE.capOps = {
    dup: function () {   // _onDuplicateCaptionSet
      var s = VE.sel(); if (!s || s.type !== 'text' || !s.it.cap) return; var old = s.it.cap.sid, list = capItems(old); if (!list.length) return; VE.pause();
      VE.act('Duplicate captions', function () {
        var sid = newSid(), cl = list.map(function (t) { var c = jc(t); c.id = VE.id(); delete c.z; c.cap = Object.assign({}, t.cap, { sid: sid }); return c; }), wd = wordsOf(old);
        VE.P.texts.push(cl); if (wd) VE.P.capWords[sid] = jc(wd); st.sel = null;
      }); VE.emit('sel'); VE.toast('Captions duplicated: ' + list.length);
    },
    removeAll: function () {   // _onRemoveAllCaptions (new look asks first)
      var s = VE.sel(); if (!s || s.type !== 'text' || !s.it.cap) return; var sid = s.it.cap.sid, n = capItems(sid).length; VE.pause();
      VE.dialog({ title: 'Remove all these captions?', text: n === 1 ? 'This removes the 1 caption that was made. You can undo it.' : 'This removes all ' + n + ' captions that were made together. You can undo it.',
        buttons: [{ t: 'Cancel' }, { t: 'Remove', red: true, fn: function () { VE.act('Remove captions', function () { removeSet(sid); st.sel = null; }); VE.emit('sel'); } }] });
    },
    gaps: function () {   // _onRemoveCaptionGaps: the pauses between the spoken words are cut out of the whole project (SilenceRegions.fromWords)
      var s = VE.sel(); if (!s || s.type !== 'text' || !s.it.cap) return; var sid = s.it.cap.sid, wd = wordsOf(sid); VE.pause();
      if (!wd || wd.words.length < 2) return VE.toast('No silence to remove');
      if (wd.gaps) return VE.toast('Gaps already removed for these captions.');
      var P0 = { min: 500, pad: 100 }, info, btn, sp = wd.speed || 1;
      function at(sec) { return Math.round(sec * 1000 / sp) + (wd.offset || 0); }
      function regions() {
        var w = wd.words.filter(function (x) { return x[2] > x[1]; }).sort(function (x, y) { return x[1] - y[1]; }), t = [], m = [];
        for (var i = 0; i < w.length - 1; i++) { var a = at(w[i][2]), b = at(w[i + 1][1]); if (b - a < P0.min) continue; a += P0.pad; b -= P0.pad; if (b > a) t.push([a, b]); }
        t.sort(function (x, y) { return x[0] - y[0]; }); t.forEach(function (c) { var l = m[m.length - 1]; if (l && c[0] <= l[1]) l[1] = Math.max(l[1], c[1]); else m.push(c); }); return m;
      }
      function fmt(ms) { var sec = ms / 1000; if (sec >= 60) { var mm = Math.floor(sec / 60), ss = Math.round(sec % 60); return ('0' + mm).slice(-2) + ':' + ('0' + ss).slice(-2); } return sec.toFixed(1) + 's'; }
      function paint() { var g = regions(), rem = g.reduce(function (n, r) { return n + r[1] - r[0]; }, 0); info.textContent = g.length ? g.length + ' gaps · removes ' + fmt(rem) : 'No silence to remove'; btn.classList.toggle('off', !g.length); }
      K.open({ title: 'Remove Gaps', name: 'Remove gaps', hint: 'Cut the silent gaps between spoken words. Captions stay in sync.', body: function (b) {
        b.innerHTML = '';
        b.appendChild(K.slider({ label: 'Cut pauses longer than', min: 200, max: 3000, step: 100, val: P0.min, fmt: fmt, on: function (v) { P0.min = v; paint(); } })); b.appendChild(h('<p class="ve-info dim">Only pauses longer than this are removed.</p>'));
        b.appendChild(K.slider({ label: 'Keep padding', min: 0, max: 500, step: 25, val: P0.pad, fmt: fmt, on: function (v) { P0.pad = v; paint(); } })); b.appendChild(h('<p class="ve-info dim">Leaves a little silence next to each word so cuts don\'t sound abrupt.</p>'));
        info = h('<p class="ve-info center" data-gaps></p>'); b.appendChild(info);
        var f = h('<div class="ve-afoot"></div>'); btn = h('<button class="ve-btn grad off" data-gaps-apply>Remove Gaps</button>'); f.appendChild(btn); b.appendChild(f);
        btn.addEventListener('click', function () { var g = regions(); if (!g.length) return VE.toast('No silence to remove'); K.close(); var was = VE.P.usedSilence; if (VE.rippleRemove(g, 'Remove Silence') !== false) { var w2 = wordsOf(sid); if (w2) w2.gaps = true; if (!was) delete VE.P.usedSilence; /* not the Pro tool Remove Silence */ VE.changed(); } });
        paint();
      } });
    }
  };
})();
