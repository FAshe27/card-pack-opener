/* FitLock (2026-12-25): phone-only "window never moves" mode for Open Packs.
   While the packs view is active on a phone-class viewport:
     - the packs panel is sized to exactly the visible window (JS sets its
       height from the live viewport), the page cannot scroll, and the
       Open / Quick Open strip sits in a fixed place;
     - the reveal grid is re-solved against the REAL stage box: balanced
       rows first (a column count that divides the pack, then smallest
       orphan), card width = min(width fit, height fit, today's cap);
     - a shrink-to-fit pass then measures the grid's true rect against the
       stage and keeps shaving the width until it genuinely fits — the
       guarantee the HTML mockup was missing (it measured a flex-clamped
       container instead of the content).
     - the staged/idle pack shrinks via its --pw variable to fit too.
   It post-corrects after app.js's own solver (which keeps its desktop
   behaviour); removing this file + fitlock.css + their two tags in
   index.html fully reverts the feature. */
(function () {
  'use strict';
  function $(s, r) { return (r || document).querySelector(s); }
  function phone() { return window.innerWidth <= 900 || window.innerHeight <= 500; }

  var view, panel, stage, grid, controls, stageControls, stagePack, stageIdle;
  var engaged = false, rafPending = false;
  /* v4 (2026-12-27, Android reports from Elliott + Amanda): FitLock
     re-measured the panel top and stage on every tap, and on Android
     browsers those measurements move mid-interaction (URL bar
     show/hide, rubber-band overscroll) — solves chased the noise:
     cards jumping around, a 2-column stamp layout after the first
     flip, and no way to scroll out of it. Defences: the panel top is
     measured ONCE per engage (the page cannot scroll while engaged,
     so it cannot legitimately move) and only re-measured when the
     viewport WIDTH changes; panel height uses visualViewport (the
     truly visible height, URL bar excluded); a solve whose stage
     width is implausibly small for the window is skipped as a
     mid-transition sample; and a solve may not shrink cards by more
     than 30% for the same card count at the same viewport size —
     the last good layout stands instead. */
  var panelTop = null, topVW = 0, lastGood = null;

  function els() {
    view = $('#view-packs'); panel = $('#view-packs .packs-panel');
    stage = $('#stage'); grid = $('#revealGrid');
    controls = $('#view-packs .packs-controls');
    stageControls = $('#stageControls'); stagePack = $('#stagePack'); stageIdle = $('#stageIdle');
    return !!(view && panel && stage && grid && controls);
  }

  function isActive() { return phone() && view && view.classList.contains('active'); }

  function visH() { return (window.visualViewport && window.visualViewport.height) || window.innerHeight; }
  function sizePanel() {
    if (panelTop === null || window.innerWidth !== topVW) {
      panelTop = panel.getBoundingClientRect().top;
      topVW = window.innerWidth;
    }
    panel.style.height = Math.max(300, Math.round(visH() - panelTop)) + 'px';
  }

  function stageBox() {
    var st = getComputedStyle(stage);
    var padT = parseFloat(st.paddingTop) || 0, padB = parseFloat(st.paddingBottom) || 0;
    var padL = parseFloat(st.paddingLeft) || 0, padR = parseFloat(st.paddingRight) || 0;
    var scH = 0;
    if (stageControls && !stageControls.classList.contains('hidden')) scH = stageControls.offsetHeight + 22; /* gap */
    /* Android first-solve transient (Elliott, 2026-12-31): the solve that
       runs the instant a reveal is built can catch the controls block
       still toggled off, budget the whole stage for cards, and deal a
       grid that clips the summary + Reveal All off the bottom — any tap
       re-solved correctly. If the grid is up, the controls WILL be
       shown, so reserve their measured estimate either way. */
    else if (stageControls && grid && !grid.classList.contains('hidden') && grid.querySelector('.card')) scH = 98;
    return {
      w: stage.clientWidth - padL - padR,
      h: stage.clientHeight - padT - padB - scH - 10, /* 10: NEW-badge overhang headroom */
      padT: padT, padB: padB
    };
  }

  function cardRatio() {
    var c = grid.querySelector('.card');
    if (!c) return 7 / 5;
    var ar = getComputedStyle(c).aspectRatio || '';
    var m = ar.match(/([\d.]+)\s*\/\s*([\d.]+)/);
    if (m) return parseFloat(m[2]) / parseFloat(m[1]);
    return 7 / 5;
  }

  function capFor(gridW, playing) {
    if (playing) {
      if (window.innerWidth <= 560) return gridW * 0.333 - 8;
      return (Math.min(gridW, 584) - 32) / 3;
    }
    if (window.innerWidth <= 560) return gridW * 0.333 - 8;
    return Math.max(108, Math.min(184, (gridW - 64) / 5));
  }

  function solve(revealOk) {
    var cards = grid.querySelectorAll('.card');
    var n = cards.length; if (!n) return;
    var box = stageBox(); if (box.w <= 0 || box.h <= 0) return;
    /* Mid-transition sample (view switching, browser chrome moving):
       the stage cannot legitimately be a sliver of the window. Skip
       and let the settle pass re-solve from a stable layout. */
    if (box.w < window.innerWidth * 0.55) { refitSoon(); return; }
    var gap = parseFloat(getComputedStyle(grid).columnGap) || 16;
    var ratio = cardRatio();
    var playing = grid.classList.contains('playing-3x3');
    var cap = capFor(box.w, playing);
    /* Width leads: a layout only earns the balanced/orphan tiebreak when
       it is within 6px of the widest option. (v2 let orphan-count outrank
       width entirely, so 13- and 14-card packs picked 2 columns — 14 is
       divisible by 2, 13's orphan is smallest there — and dealt stamps.) */
    var cands = [];
    for (var cols = 2; cols <= 5; cols++) {
      if (playing && cols !== 3) continue;
      var rows = Math.ceil(n / cols);
      var w = Math.min((box.w - (cols - 1) * gap) / cols, ((box.h - (rows - 1) * gap) / rows) / ratio, cap);
      var orphan = (cols - (n % cols)) % cols;
      cands.push({ w: w, cols: cols, rows: rows, orphan: orphan, balanced: orphan === 0 });
    }
    if (!cands.length) return;
    var maxW = Math.max.apply(null, cands.map(function (c) { return c.w; }));
    var near = cands.filter(function (c) { return c.w >= maxW - 6; });
    var best = null;
    for (var i = 0; i < near.length; i++) {
      var cand = near[i];
      if (!best) { best = cand; continue; }
      if (cand.balanced !== best.balanced) { if (cand.balanced) best = cand; }
      else if (cand.orphan !== best.orphan) { if (cand.orphan < best.orphan) best = cand; }
      else if (cand.w > best.w + 0.5) best = cand;
    }
    var w = best.w;
    /* Same pack, same viewport, wildly smaller answer = bad sample,
       not a real resize. Keep the last good layout (its --cardw and
       maxWidth are still on the grid) and just reveal the cards. */
    if (lastGood && lastGood.n === n && lastGood.vw === window.innerWidth &&
        lastGood.vh === window.innerHeight && w < lastGood.w * 0.7) {
      if (revealOk) grid.classList.add('fitlock-in');
      return;
    }
    function apply(width) {
      grid.style.setProperty('--cardw', width.toFixed(1) + 'px');
      grid.style.maxWidth = Math.ceil(best.cols * width + (best.cols - 1) * gap) + 'px';
    }
    apply(w);
    /* Shrink-to-fit guarantee, measured on LAYOUT size (scrollHeight),
       never getBoundingClientRect: the deal animation translates cards
       140px down, and a rect measured mid-animation inflates the grid and
       makes this loop shave cards toward the floor. scrollHeight ignores
       transforms, so the guarantee holds without chasing the animation. */
    var allowedH = box.h + 10; /* stageBox.h already holds back 10px headroom */
    for (var i = 0; i < 90 && w > 30; i++) {
      if (Math.max(grid.scrollHeight, grid.offsetHeight) <= allowedH + 1) break;
      w -= 2; apply(w);
    }
    grid.dataset.fitlock = best.cols + 'x' + best.rows + '@' + Math.round(w);
    /* Reveal only on a SETTLE solve (double-rAF / burst pass), never on
       the mutation-microtask solve: on Android the first measurement of
       a fresh reveal is taken mid-transient (viewport and controls
       heights still moving) and deals cards too big — clipped top row,
       controls pushed off the stage — until any tap re-solves. The
       deal animation runs ~550ms+, so holding the grid the extra
       couple of frames costs nothing. */
    if (revealOk) grid.classList.add('fitlock-in');
    lastGood = { n: n, w: w, vw: window.innerWidth, vh: window.innerHeight };
  }

  function fitPackIn(container) {
    if (!container || container.classList.contains('hidden')) return;
    var pack = container.querySelector('.pack'); if (!pack) return;
    var box = stageBox();
    var availH = box.h + 10; /* pack state has no stageControls */
    var cur = parseFloat(getComputedStyle(pack).getPropertyValue('--pw')) || 200;
    if (!pack.dataset.fitPw0) pack.dataset.fitPw0 = cur;
    var natural = parseFloat(pack.dataset.fitPw0);
    var pw = natural;
    /* pack height = pw * 8/5; the rest of the container is the hint /
       idle message etc. Measure those elements directly: the container's
       own offsetHeight is flex-clamped to the stage, so it reports
       "fits" even while the hint is being clipped off the bottom
       (Franklin's recording, 2026-12-30: tear-hint half-cut by the
       control strip on the staged pack). */
    var rest = 14; /* stage row gap + breathing room */
    var wrap = pack.parentElement;
    var kids = container.children;
    for (var i = 0; i < kids.length; i++) {
      var k = kids[i];
      if (k === wrap) continue;
      var ks = getComputedStyle(k);
      rest += k.offsetHeight + (parseFloat(ks.marginTop) || 0) + (parseFloat(ks.marginBottom) || 0);
    }
    if (wrap) {
      var ws = getComputedStyle(wrap);
      rest += (parseFloat(ws.marginTop) || 0) + (parseFloat(ws.marginBottom) || 0);
    }
    var maxPw = (availH - rest) / 1.6;
    if (maxPw > 0) pw = Math.min(natural, maxPw);
    pw = Math.max(90, pw);
    if (Math.abs(pw - cur) > 0.6) pack.style.setProperty('--pw', pw.toFixed(1) + 'px');
  }

  function refit(revealOk) {
    if (!engaged) return;
    sizePanel();
    if (grid && !grid.classList.contains('hidden') && grid.querySelector('.card')) solve(revealOk);
    else { fitPackIn(stagePack); fitPackIn(stageIdle); }
  }
  function refitSoon() {
    if (rafPending) return; rafPending = true;
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { rafPending = false; refit(true); });
    });
  }
  function refitBurst() { refitSoon(); setTimeout(function () { refit(true); }, 450); setTimeout(function () { refit(true); }, 1100); }

  function engage() {
    if (!els()) return;
    var on = isActive();
    if (on && !engaged) { engaged = true; document.body.classList.add('fitlock'); }
    if (!on && engaged) {
      engaged = false; document.body.classList.remove('fitlock');
      panelTop = null; lastGood = null;
      panel.style.height = '';
      grid.style.removeProperty('--cardw'); grid.style.maxWidth = '';
      grid.classList.remove('fitlock-in');
      [stagePack, stageIdle].forEach(function (c) {
        if (!c) return; var p = c.querySelector('.pack');
        if (p) p.style.removeProperty('--pw');
      });
      return;
    }
    if (engaged) { refitBurst(); setTimeout(function () { if (engaged) grid.classList.add('fitlock-in'); }, 700); }
  }

  document.addEventListener('click', function () { if (engaged) refitBurst(); }, true);
  window.addEventListener('resize', function () { engage(); });
  window.addEventListener('orientationchange', function () { setTimeout(engage, 250); });
  if (window.visualViewport) visualViewport.addEventListener('resize', function () { if (engaged) refitSoon(); });

  var mo = new MutationObserver(function (records) {
    var fresh = false;
    for (var i = 0; i < records.length; i++) {
      if (records[i].target === grid) { fresh = true; break; }
    }
    if (fresh && engaged) grid.classList.remove('fitlock-in');
    engage();
    if (engaged) { refit(false); refitSoon(); }  /* provisional solve now (grid stays hidden), settle pass reveals it */
  });
  function watch() {
    if (!els()) { setTimeout(watch, 300); return; }
    mo.observe(view, { attributes: true, attributeFilter: ['class'], subtree: true, childList: true });
    document.querySelectorAll('.view').forEach(function (v) {
      mo.observe(v, { attributes: true, attributeFilter: ['class'] });
    });
    engage();
  }
  watch();
})();
