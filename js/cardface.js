/* Card rendering: procedural placeholder art, card front/back, silhouettes. */
(function (CPS) {
  var U = CPS.util, R = window.CPSRarities, esc = U.esc;
  var uid = 0;

  function art(set, card) {
    var rng = U.seeded(U.hashStr(set.id + ':' + card.id));
    var h1 = Math.floor(rng() * 360), h2 = (h1 + 60 + Math.floor(rng() * 180)) % 360;
    var g = 'cg' + (++uid), s = '';
    var type = Math.floor(rng() * 5), n = 6 + Math.floor(rng() * 5);
    for (var i = 0; i < n; i++) {
      var x = (rng() * 100).toFixed(1), y = (rng() * 72).toFixed(1), r = (5 + rng() * 22).toFixed(1);
      var hue = ((rng() < 0.5 ? h1 : h2) + Math.floor(rng() * 40 - 20) + 360) % 360;
      var fill = 'hsla(' + hue + ',90%,' + (55 + Math.floor(rng() * 25)) + '%,' + (0.14 + rng() * 0.32).toFixed(2) + ')';
      var rot = Math.floor(rng() * 360);
      if (type === 0) s += '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + fill + '"/>';
      else if (type === 1) s += '<rect x="' + (x - r / 2) + '" y="' + (y - r / 2) + '" width="' + r + '" height="' + r + '" rx="3" fill="' + fill + '" transform="rotate(' + rot + ' ' + x + ' ' + y + ')"/>';
      else if (type === 2) s += '<polygon points="' + x + ',' + (y - r) + ' ' + (+x + +r) + ',' + (+y + r * 0.8) + ' ' + (x - r) + ',' + (+y + r * 0.8) + '" fill="' + fill + '" transform="rotate(' + rot + ' ' + x + ' ' + y + ')"/>';
      else if (type === 3) s += '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="none" stroke="' + fill + '" stroke-width="' + (2 + rng() * 5).toFixed(1) + '"/>';
      else s += '<rect x="-20" y="' + y + '" width="140" height="' + (3 + rng() * 9).toFixed(1) + '" fill="' + fill + '" transform="rotate(' + (rot % 60 - 30) + ' 50 36)"/>';
    }
    var ri = R.INDEX[card.rarity], extra = '';
    if (ri >= 4) { // sunburst for legendary / chase
      for (var k = 0; k < 16; k++) extra += '<polygon points="50,36 ' + (50 + 90 * Math.cos(k * Math.PI / 8)).toFixed(1) + ',' + (36 + 90 * Math.sin(k * Math.PI / 8)).toFixed(1) + ' ' + (50 + 90 * Math.cos(k * Math.PI / 8 + 0.12)).toFixed(1) + ',' + (36 + 90 * Math.sin(k * Math.PI / 8 + 0.12)).toFixed(1) + '" fill="rgba(255,255,255,.10)"/>';
    }
    if (ri >= 2) { // sparkles for rare+
      for (var m = 0; m < ri * 2; m++) {
        var sx = (rng() * 100).toFixed(1), sy = (rng() * 72).toFixed(1), sz = (1 + rng() * 2).toFixed(1);
        extra += '<path d="M' + sx + ' ' + (sy - sz * 2) + 'L' + (+sx + +sz * 0.5) + ' ' + (sy - sz * 0.5) + 'L' + (+sx + sz * 2) + ' ' + sy + 'L' + (+sx + +sz * 0.5) + ' ' + (+sy + sz * 0.5) + 'L' + sx + ' ' + (+sy + sz * 2) + 'L' + (sx - sz * 0.5) + ' ' + (+sy + sz * 0.5) + 'L' + (sx - sz * 2) + ' ' + sy + 'L' + (sx - sz * 0.5) + ' ' + (sy - sz * 0.5) + 'Z" fill="rgba(255,255,255,.85)"/>';
      }
    }
    var num = '#' + U.pad(card.num, set.numWidth);
    return '<svg class="art-svg" viewBox="0 0 100 72" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
      '<defs><linearGradient id="' + g + '" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="hsl(' + h1 + ',70%,32%)"/><stop offset="1" stop-color="hsl(' + h2 + ',70%,18%)"/></linearGradient></defs>' +
      '<rect width="100" height="72" fill="url(#' + g + ')"/>' + extra + s +
      '<text x="50" y="44" text-anchor="middle" font-family="system-ui,-apple-system,Segoe UI,sans-serif" font-size="' + (num.length > 5 ? 20 : 25) + '" font-weight="900" fill="#fff" fill-opacity=".92" stroke="rgba(0,0,0,.25)" stroke-width=".6">' + num + '</text>' +
      '<text x="50" y="66" text-anchor="middle" font-family="system-ui,sans-serif" font-size="4.2" letter-spacing="1.2" fill="#fff" fill-opacity=".55">PLACEHOLDER ART</text>' +
      '</svg>';
  }

  /* Grid thumbnail (Wikimedia only). Direct thumbor URLs refuse widths
     that were never pre-generated (HTTP 400), but Special:FilePath
     generates any width on demand — the pattern the Trains set files
     already use at width=1024. Grid cells (cards shown ~100-160px wide)
     ask it for 400px: ~70 KB and ~0.7 MP decoded instead of the 1024-
     1280px art's ~5 MB, which is what wedged phone browsers on the
     Collection page (2026-10-21 freeze). Full art is untouched in
     every other context; a failed thumb falls back to the original. */
  function thumbUrl(u) {
    if (!u) return u;
    var clean = u.split('?')[0], file = null, host = 'commons.wikimedia.org', m;
    if ((m = clean.match(/commons\.wikimedia\.org\/wiki\/Special:FilePath\/(.+)$/))) file = m[1];
    else if ((m = clean.match(/en\.wikipedia\.org\/wiki\/Special:FilePath\/(.+)$/))) { file = m[1]; host = 'en.wikipedia.org'; }
    else if (/^(https?:)?\/\/(upload|thumb)\.wikimedia\.org\//.test(clean)) {
      var parts = clean.split('/'), last = parts[parts.length - 1];
      file = /^\d+px-/.test(last) ? parts[parts.length - 2] : last;
      /* Fair-use files live ONLY on en.wikipedia — asking Commons for
         them 404s (283 Movies/Broadway grid thumbs, 2026-10-24). */
      if (clean.indexOf('/wikipedia/en/') !== -1) host = 'en.wikipedia.org';
    }
    if (!file) return u;
    return 'https://' + host + '/wiki/Special:FilePath/' + file + '?width=400';
  }

  function artOrImage(set, card, thumb) {
    if (card.image) {
      if (thumb) {
        var t = thumbUrl(card.image);
        if (t !== card.image) return '<img src="' + esc(t) + '" data-o="' + esc(card.image) + '" onerror="if(this.dataset.o){var s=this.dataset.o;delete this.dataset.o;this.src=s}" alt="' + esc(card.name) + '" loading="lazy" decoding="async" draggable="false">';
      }
      return '<img src="' + esc(card.image) + '" alt="' + esc(card.name) + '" loading="lazy" decoding="async" draggable="false">';
    }
    return art(set, card);
  }

  /* Details box: text, a brand logo, or both (small logo beside the text). */
  function detailsBox(card) {
    var text = String(card.details || '').trim();
    if (!card.logo) return '<div class="cf-details">' + esc(card.details) + '</div>';
    var img = '<img src="' + esc(card.logo) + '" alt="" loading="lazy" draggable="false">';
    if (!text) return '<div class="cf-details cf-logo-strip"><div class="cf-logo">' + img + '</div></div>';
    return '<div class="cf-details cf-with-logo"><span class="cf-logo cf-logo-sm">' + img + '</span>' + esc(card.details) + '</div>';
  }

  /* Header name fit. Every card measurement is in cqw (a % of the card's width), so how much
     room a name needs relative to the card is the same at every card size. We measure the name
     once with canvas (no DOM layout, no reflow) and bake a cqw font-size into the markup:
       1) fits at the normal size            -> unchanged
       2) shrink to fit one line, down to 70% of normal
       3) still too long                     -> two lines at the 70% size
       4) longer than two lines can hold     -> CSS line-clamp adds an ellipsis (only then) */
  var NAME_PX = 7.2, NAME_MIN = 7.2 * 0.7, NAME_ROOM = 80;   // room: 88cqw inner width - 4.6cqw gem - 2cqw gap, minus a small safety margin
  var fitCache = {}, measureCtx = null;
  function nameWidth(name) {                      // width in cqw at font-size 1cqw
    if (typeof document === 'undefined') return 0;
    if (!measureCtx) {
      measureCtx = document.createElement('canvas').getContext('2d');
      var fam = (window.getComputedStyle && getComputedStyle(document.body || document.documentElement).fontFamily) ||
        'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
      measureCtx.font = '800 100px ' + fam;
    }
    return measureCtx ? measureCtx.measureText(name).width / 100 : 0;
  }
  function nameFit(name) {
    name = String(name || '');
    if (fitCache[name]) return fitCache[name];
    var w = nameWidth(name), res;
    if (!w || w * NAME_PX <= NAME_ROOM) res = { cls: '', size: 0 };
    else if (w * NAME_MIN <= NAME_ROOM) res = { cls: ' cf-name-fit', size: Math.floor(NAME_ROOM / w * 100) / 100 };
    else res = { cls: ' cf-name-wrap', size: Math.round(NAME_MIN * 100) / 100 };
    return (fitCache[name] = res);
  }
  function nameHtml(name) {
    var f = nameFit(name);
    return '<span class="cf-name' + f.cls + '"' + (f.size ? ' style="font-size:' + f.size + 'cqw"' : '') + '>' + esc(name) + '</span>';
  }

  function front(set, card, holo, thumb) {
    var r = R.RARITIES[R.INDEX[card.rarity]];
    var layout = card.logo ? (String(card.details || '').trim() ? ' cf-has-logo' : ' cf-logo-only') : '';
    return '<div class="face front"><div class="cf' + layout + '">' +
      '<div class="cf-top">' + nameHtml(card.name) + '<span class="cf-gem" title="' + r.label + '"></span></div>' +
      '<div class="cf-art">' + artOrImage(set, card, thumb) + '</div>' +
      '<div class="cf-type"><span class="cf-sub">' + esc(card.subtitle) + '</span><span class="cf-rar">' + r.label + '</span></div>' +
      detailsBox(card) +
      '<div class="cf-foot"><span' + (codeCls(set) ? ' class="cf-code' + codeCls(set) + '"' : '') + '>' + esc(set.code) + '</span>' + (holo ? '<span class="foil">HOLO</span>' : '') +
      '<span>' + U.pad(card.num, set.numWidth) + '/' + U.pad(set.cards.length, set.numWidth) + '</span></div>' +
      '</div></div>';
  }

  function back(set) {
    return '<div class="face back"><div class="cb"><div class="cb-emblem"><span' + (codeCls(set) ? ' class="' + codeCls(set).trim() + '"' : '') + '>' + esc(set.code) + '</span></div>' +
      '<div class="cb-name">' + esc(set.name) + '</div></div></div>';
  }

  /* Set codes are 1-6 chars. 5-6 char codes (e.g. SPACE) get a class that tightens the
     letter-spacing/size wherever the code is printed; 1-4 char codes are untouched. */
  function codeCls(set) { var n = String(set.code || '').length; return n >= 6 ? ' code-l6' : n === 5 ? ' code-l5' : ''; }

  /* Set swatch (Sets lists). 5-6 char codes made of wide letters (e.g. WWWWWW) get a
     measured font-size so they always fit the 46px tile; 1-4 char codes are untouched. */
  function swatch(set) {
    var code = String(set.code || ''), cls = codeCls(set), style = themeStyle(set);
    if (cls && typeof document !== 'undefined') {
      var base = cls === ' code-l6' ? 8.64 : 9.92,             // .54rem / .62rem from the CSS
          w = (nameWidth(code) || 0) * 1.04;                    // text width per 1px of font (measured at weight 800; 900 is a bit wider)
      if (w && w * base > 38) style += 'font-size:' + Math.max(6, Math.floor(38 / w * 10) / 10) + 'px;';
    }
    return '<div class="swatch' + cls + '" style="' + style + '">' + esc(code) + '</div>';
  }

  function themeStyle(set) {
    var t = set.theme;
    return '--p1:' + t.primary + ';--p2:' + t.secondary + ';' +
      (t.artBackground ? '--art-bg:' + t.artBackground + ';' : '') + (t.artFit ? '--art-fit:' + t.artFit + ';' : '');
  }

  /* Numbered variant tiers: print run + display name. */
  var VARIANTS = {
    rainbow:  { name: 'Rainbow',    run: 50, emoji: '🌈' },
    prism:    { name: 'Prism',      run: 10, emoji: '💠' },
    obsidian: { name: 'Obsidian',   run: 5,  emoji: '🌑' },
    oneofone: { name: 'One-of-One', run: 1,  emoji: '👑' }
  };
  function variantLabel(tier, serial) {
    var t = VARIANTS[tier]; if (!t) return '';
    return t.name + ' #' + serial + '/' + t.run;
  }

  /* opts: {holo, flippable, isNew, count, holoCount, cls, variant:{tier, serial}} */
  function render(set, card, opts) {
    opts = opts || {};
    var cls = ['card', 'r-' + card.rarity];
    if (opts.holo) cls.push('holo');
    if (opts.variant && VARIANTS[opts.variant.tier]) cls.push('variant', 'vt-' + opts.variant.tier);
    if (opts.flippable) cls.push('flippable');
    if (opts.cls) cls.push(opts.cls);
    var badges = '';
    if (opts.isNew) badges += '<span class="badge-new">NEW</span>';
    if (opts.count > 1) badges += '<span class="badge-count">×' + opts.count + '</span>';
    if (opts.holoCount > 0) badges += '<span class="badge-holo" title="' + opts.holoCount + ' holo">✦' + (opts.holoCount > 1 ? opts.holoCount : '') + '</span>';
    if (opts.variant && VARIANTS[opts.variant.tier])
      badges += '<span class="badge-variant" title="' + variantLabel(opts.variant.tier, opts.variant.serial) + '">' + VARIANTS[opts.variant.tier].emoji + ' ' + opts.variant.serial + '/' + VARIANTS[opts.variant.tier].run + '</span>';
    // Misprints: numbered variants sitting on Common/Uncommon cards — minted
    // by the pre-134 lottery index bug, which aimed the variant at the pack's
    // first cards instead of its rare+ cards. 134 fixed the lottery, so the
    // sub-Rare variants already in the wild are a closed set; flag them.
    if (opts.variant && VARIANTS[opts.variant.tier] && (card.rarity === 'common' || card.rarity === 'uncommon'))
      badges += '<span class="misprint-void" title="Misprint — a numbered variant on a ' + (card.rarity === 'common' ? 'Common' : 'Uncommon') + ' card, minted by the old lottery bug. No new Misprints can be made.">MISPRINT</span>';
    return '<div class="' + cls.join(' ') + '" data-set="' + esc(set.id) + '" data-card="' + esc(card.id) + '" style="' + themeStyle(set) + '">' +
      '<div class="card-inner">' + front(set, card, opts.holo, opts.thumb) + (opts.flippable ? back(set) : '') + '</div>' + badges + '</div>';
  }

  function silhouette(set, card) {
    var r = R.RARITIES[R.INDEX[card.rarity]];
    return '<div class="card missing r-' + card.rarity + '" data-set="' + esc(set.id) + '" data-card="' + esc(card.id) + '" style="' + themeStyle(set) + '">' +
      '<div class="card-inner"><div class="face sil"><div class="sil-q">?</div>' +
      '<div class="sil-num">#' + U.pad(card.num, set.numWidth) + '</div><div class="sil-r">' + r.label + '</div></div></div></div>';
  }

  /* Collection grid cell: the card (or silhouette) with its holo "✦n" and duplicate "×n" badges pinned to the
     card's top-right corner like a notification badge. The badges sit in .coll-card (a plain, non-clipping wrapper
     around the card) rather than inside the card faces (overflow: hidden), sit just above the top edge so they
     never cover the rarity gem or the name, and the cell has room (padding) so its containment never clips them. */
  function collected(set, card, n, h, x) {
    x = x || {};
    var b = (h > 0 ? '<span class="badge-holo" title="' + h + ' holo on hand">✦' + (h > 1 ? h : '') + '</span>' : '') +
      (n > 1 ? '<span class="badge-count" title="You have ' + n + ' copies on hand">×' + n + '</span>' : '') +
      (x.turned ? '<span class="badge-turned" title="Turned in — permanently collected">✓</span>' : '') +
      (x.v > 0 ? '<span class="badge-vault" title="' + x.v + ' in your Vault">🔒' + (x.v > 1 ? x.v : '') + '</span>' : '');
    var cls = 'coll-item' + (x.turned ? ' turned' : '') + ((x.total || 0) > 0 && n === 0 ? ' vaulted' : '');
    return '<div class="' + cls + '"><div class="coll-card">' + (n > 0 ? render(set, card, { holo: h > 0, thumb: true }) : render(set, card, { cls: 'unowned', thumb: true })) +
      (b ? '<div class="coll-badges">' + b + '</div>' : '') + '</div></div>';
  }

  /* Pack wrapper art */
  function pack(set, extraCls) {
    var skin = set.pack.skin ? ' pack-skin-' + set.pack.skin : '';   // optional look, e.g. pack: { skin: 'space' }
    return '<div class="pack ' + (extraCls || '') + skin + '" style="' + themeStyle(set) + '">' +
      '<div class="pack-top"><div class="pack-shine-top"></div><div class="crimp"></div></div>' +
      '<div class="pack-body"><div class="pack-shine"></div>' +
      '<div class="pack-emblem">' + esc(set.pack.emblem || '✦') + '</div>' +
      '<div class="pack-name">' + esc(set.name) + '</div>' +
      '<div class="pack-sub">' + set.pack.size + ' ' + (set.pack.unit || 'cards') + '</div>' +
      '<div class="crimp bottom"></div></div></div>';
  }

  CPS.cards = { codeCls: codeCls, swatch: swatch, nameFit: nameFit, render: render, silhouette: silhouette, collected: collected, pack: pack, art: art, themeStyle: themeStyle, VARIANTS: VARIANTS, variantLabel: variantLabel, back: back };
})(window.CPS);
