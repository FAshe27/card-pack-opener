/* Global stats box + latest big pull panel on the Stats view.
   Split out of js/app.js (which was outgrowing the push size limit).
   Uses the shared context exposed as CPS.appCtx; registers as CPS.globalStats. */
(function (CPS) {
  var C = CPS.appCtx;
  var S = C.S, $ = C.$, esc = C.esc, U = C.U, R = C.R;
  var isCloud = C.isCloud, rarityOf = C.rarityOf;
  var bigPullTried = {};

  /* Cards-pulled milestones for the modal behind the All players box.
     Puller + date per the Stats counter (slots dealt, Stuffed bonus
     cards included). 1,000,000 stays wwalt — the announced puller —
     per Franklin's ruling 2026-11-30. Future millions fill in as hit. */
  var MILESTONES = [
    [1000, 'Sage', 'Oct 8, 2026'],
    [10000, 'Ciera', 'Oct 10, 2026'],
    [100000, 'Franklin', 'Oct 15, 2026'],
    [200000, 'Jess', 'Oct 18, 2026'],
    [250000, 'Tyler', 'Oct 20, 2026'],
    [500000, 'Frank III', 'Oct 28, 2026'],
    [750000, 'Frank III', 'Nov 10, 2026'],
    [1000000, 'wwalt', 'Nov 28, 2026'],
    [2000000, null, null],
    [3000000, null, null],
    [4000000, null, null],
    [5000000, null, null],
    [6000000, null, null],
    [7000000, null, null],
    [8000000, null, null],
    [9000000, null, null],
    [10000000, null, null]
  ];

  function ensureMsStyles() {
    if (document.getElementById('msStyles')) return;
    var st = document.createElement('style');
    st.id = 'msStyles';
    st.textContent =
      '.ms-row{display:flex;align-items:baseline;gap:10px;padding:9px 2px;border-bottom:1px solid var(--line)}' +
      '.ms-row:last-child{border-bottom:0}' +
      '.ms-num{font-weight:800;min-width:96px}' +
      '.ms-who{flex:1;font-weight:600}' +
      '.ms-when{color:var(--muted);font-size:.9em;white-space:nowrap}' +
      '.ms-row.future{opacity:.45}' +
      '.ms-row.future .ms-who{font-weight:400}' +
      '.ms-hint{margin-top:12px;text-align:center;color:var(--muted);font-size:.88em}';
    document.head.appendChild(st);
  }

  function openMilestones() {
    ensureMsStyles();
    var rows = MILESTONES.map(function (m) {
      var hit = !!m[1];
      return '<div class="ms-row' + (hit ? '' : ' future') + '">' +
        '<span class="ms-num">' + U.fmt(m[0]) + '</span>' +
        '<span class="ms-who">' + (hit ? esc(m[1]) : '???') + '</span>' +
        '<span class="ms-when">' + (hit ? m[2] : '???') + '</span></div>';
    }).join('');
    C.openModal('<button class="modal-x" data-close aria-label="Close">×</button>' +
      '<h2>🏆 Cards pulled milestones</h2>' +
      '<p class="muted small">Who pulled each milestone card — and the millions still up for grabs.</p>' +
      rows,
      function (box) {
        var x = box.querySelector('[data-close]');
        if (x) x.addEventListener('click', function () { C.closeModal(); });
      });
  }

  function wirePanel(gp) {
    if (!gp || gp.dataset.msWired) return;
    gp.dataset.msWired = '1';
    gp.style.cursor = 'pointer';
    gp.title = 'See cards pulled milestones';
    gp.addEventListener('click', openMilestones);
    var hint = document.createElement('div');
    hint.className = 'ms-hint';
    hint.textContent = '🏆 Tap to see pull milestones';
    gp.appendChild(hint);
    ensureMsStyles();
  }

  function hide() {
    var gp = $('#globalStatsPanel'); if (gp) gp.style.display = 'none';
    var bp = $('#bigPullPanel'); if (bp) bp.style.display = 'none';
  }

  async function render() {
    var gp = $('#globalStatsPanel');
    if (!isCloud() || !gp) { hide(); return; }
    gp.style.display = '';
    wirePanel(gp);
    try {
      var g = await CPS.cloud.call('global_pull_stats', {});
      if (S.view !== 'stats') return;
      var br = g.by_rarity || {};
      $('#globalTiles').innerHTML = [['Cards pulled', g.pulled], ['Cards turned in', g.turned_in || 0], ['Holo pulls', g.holos], ['Sets Completed', g.sets_completed || 0]].map(function (t) {
        return '<div class="tile"><span>' + t[0] + '</span><b>' + U.fmt(t[1]) + '</b></div>';
      }).join('');
      var gnum = g.numbered || 0;
      var gmax = Math.max.apply(null, R.RARITIES.map(function (r) { return br[r.key] || 0; }).concat([gnum, 1]));
      $('#globalBars').innerHTML = R.RARITIES.map(function (r) {
        var n = br[r.key] || 0;
        return '<div class="barrow r-' + r.key + '"><span class="bl">' + r.label + '</span><span class="bar"><i style="width:' + (n / gmax * 100).toFixed(1) + '%"></i></span><span class="bn">' + U.fmt(n) + (g.pulled ? ' <em>' + U.pct(n / g.pulled) + '</em>' : '') + '</span></div>';
      }).join('') + '<div class="barrow r-numbered"><span class="bl">Numbered</span><span class="bar"><i style="width:' + (gnum / gmax * 100).toFixed(1) + '%"></i></span><span class="bn">' + U.fmt(gnum) + '</span></div>';
      var lb = g.latest_big, bp = $('#bigPullPanel');
      if (lb && bp) {
        bp.style.display = '';
        var bset = window.CardSets.get(lb.set_id), bcard = bset && bset.byId.get(lb.card_id);
        if (!bcard && bset && bset.stub && window.CardSets.load && !bigPullTried[lb.set_id]) {
          /* The face needs the set file (the caption is built from
             server fields and renders either way). Load just this set
             and repaint — this used to be masked by the Stats view's
             loadAll. One attempt per set per session. */
          bigPullTried[lb.set_id] = 1;
          window.CardSets.load(lb.set_id).then(function () { if (S.view === 'stats') render(); });
        }
        var bvar = lb.variant_tier ? { tier: lb.variant_tier, serial: lb.variant_serial } : null;
        $('#bigPull').innerHTML = bcard ? CPS.cards.render(bset, bcard, { variant: bvar }) : '';
        $('#bigPull').onclick = (bcard && C.openCardModal) ? function () { C.openCardModal(lb.set_id, lb.card_id); } : null;
        $('#bigPullCap').innerHTML = '<span class="bpc-line"><b>' + esc(lb.player) + '</b> pulled</span><b class="rt-' + lb.rarity + '">' + esc(lb.card_name) + '</b>' +
          '<span>' + rarityOf(lb.rarity).label + ' · ' + esc(lb.set_name) + ' · ' + new Date(lb.pulled_at).toLocaleDateString() + '</span>';
      } else if (bp) { bp.style.display = 'none'; }
    } catch (e) {
      var gt = $('#globalTiles'); if (gt) gt.innerHTML = '<div class="muted small">Global stats unavailable right now.</div>';
      var gb = $('#globalBars'); if (gb) gb.innerHTML = '';
      var bpx = $('#bigPullPanel'); if (bpx) bpx.style.display = 'none';
    }
  }

  CPS.globalStats = { render: render };
})(window.CPS);
