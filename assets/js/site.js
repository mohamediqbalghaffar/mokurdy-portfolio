/* mokurdy: shared page behaviour.
   Night desk switch, Sulaimaniyah clock, copy buttons, phone menu, section marker, certificate viewer.
   Every part checks that its elements exist, so one file serves the home page, case studies and the 404. */
(function () {
  'use strict';
  var root = document.documentElement;
  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return [].slice.call((ctx || document).querySelectorAll(sel)); }

  /* ---------- night desk ---------- */
  var deskBtns = $$('[data-desk-toggle]');
  var themeMeta = $('meta[name="theme-color"]');
  function setDesk(mode, save) {
    root.setAttribute('data-desk', mode);
    deskBtns.forEach(function (b) { b.setAttribute('aria-pressed', mode === 'night' ? 'true' : 'false'); });
    if (themeMeta) themeMeta.setAttribute('content', mode === 'night' ? '#0C111D' : '#EEF0F4');
    if (save) { try { localStorage.setItem('mk-desk', mode); } catch (e) { /* private mode: keep it for this visit only */ } }
    document.dispatchEvent(new CustomEvent('deskchange'));
  }
  deskBtns.forEach(function (b) {
    b.addEventListener('click', function () { setDesk(root.getAttribute('data-desk') === 'night' ? 'day' : 'night', true); });
  });
  setDesk(root.getAttribute('data-desk') === 'night' ? 'night' : 'day', false);

  /* ---------- Sulaimaniyah clock (Asia/Baghdad, UTC+3 all year) ---------- */
  var clocks = $$('[data-clock]');
  function tick() {
    var t;
    try {
      t = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Baghdad', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
    } catch (e) {
      var d = new Date(Date.now() + 3 * 3600e3);
      t = ('0' + d.getUTCHours()).slice(-2) + ':' + ('0' + d.getUTCMinutes()).slice(-2);
    }
    clocks.forEach(function (el) { el.textContent = t; });
  }
  if (clocks.length) { tick(); setInterval(tick, 20000); }

  /* ---------- copy buttons ---------- */
  $$('[data-copy]').forEach(function (btn) {
    var label = btn.textContent;
    btn.addEventListener('click', function () {
      var text = btn.getAttribute('data-copy');
      function done(ok) {
        btn.textContent = ok ? 'Copied' : 'Copy failed: select the address';
        setTimeout(function () { btn.textContent = label; }, 1800);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); });
      } else { done(false); }
    });
  });

  /* ---------- phone menu ---------- */
  var menu = $('#menu'), openers = $$('[data-menu-open]');
  if (menu && openers.length) {
    openers.forEach(function (b) {
      b.addEventListener('click', function () {
        if (typeof menu.showModal === 'function') menu.showModal(); else menu.setAttribute('open', '');
        b.setAttribute('aria-expanded', 'true');
      });
    });
    function closeMenu() { if (typeof menu.close === 'function') menu.close(); else menu.removeAttribute('open'); }
    menu.addEventListener('close', function () { openers.forEach(function (b) { b.setAttribute('aria-expanded', 'false'); }); });
    $$('[data-menu-close]', menu).forEach(function (b) { b.addEventListener('click', closeMenu); });
    $$('a', menu).forEach(function (a) { a.addEventListener('click', closeMenu); });
    // the menu is for narrow screens: close it if the window grows past the breakpoint
    var wideMq = window.matchMedia('(min-width: 861px)');
    var onWide = function () { if (wideMq.matches && menu.open) closeMenu(); };
    if (wideMq.addEventListener) wideMq.addEventListener('change', onWide); else if (wideMq.addListener) wideMq.addListener(onWide);
  }

  /* ---------- mark the section in view in the bar ---------- */
  var navLinks = $$('.bar__nav a[href*="#"]');
  if (window.IntersectionObserver && navLinks.length) {
    var byId = {};
    navLinks.forEach(function (a) {
      var id = a.getAttribute('href').split('#')[1], el = id && document.getElementById(id);
      if (el) { byId[id] = a; }
    });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        navLinks.forEach(function (a) { a.removeAttribute('aria-current'); });
        if (byId[en.target.id]) byId[en.target.id].setAttribute('aria-current', 'true');
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    Object.keys(byId).forEach(function (id) { io.observe(document.getElementById(id)); });
    var stage = document.getElementById('story');
    if (stage) {
      new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting) navLinks.forEach(function (a) { a.removeAttribute('aria-current'); });
      }, { rootMargin: '-45% 0px -50% 0px' }).observe(stage);
    }
  }

  /* ---------- certificate viewer ---------- */
  var viewer = $('#viewer'), rows = $$('.certs li[data-src]');
  if (viewer && rows.length) {
    var img = $('#viewer-img'), count = $('#viewer-count'), title = $('#viewer-title'), meta = $('#viewer-meta'),
        full = $('#viewer-full'), pdf = $('#viewer-pdf'), cur = 0, opener = null;
    function show(n) {
      cur = (n + rows.length) % rows.length;
      var r = rows[cur].dataset;
      count.textContent = (cur + 1) + ' of ' + rows.length;
      title.textContent = r.title;
      meta.textContent = r.issuer + ' · ' + r.date;
      img.classList.add('is-loading');
      img.alt = 'Certificate: ' + r.title + ', ' + r.issuer;
      img.src = r.src;
      full.href = r.full || r.src;
      if (r.pdf) { pdf.hidden = false; pdf.href = r.pdf; } else { pdf.hidden = true; pdf.removeAttribute('href'); }
    }
    img.addEventListener('load', function () { img.classList.remove('is-loading'); });
    // each View is a plain link to the scan; with this script it opens the viewer instead
    rows.forEach(function (li, n) {
      var btn = $('[data-view]', li);
      if (!btn) return;
      btn.addEventListener('click', function (e) {
        e.preventDefault(); opener = btn; show(n);
        if (typeof viewer.showModal === 'function') viewer.showModal(); else viewer.setAttribute('open', '');
      });
    });
    function closeViewer() { if (typeof viewer.close === 'function') viewer.close(); else viewer.removeAttribute('open'); }
    $('[data-viewer-close]', viewer).addEventListener('click', closeViewer);
    $('[data-viewer-prev]', viewer).addEventListener('click', function () { show(cur - 1); });
    $('[data-viewer-next]', viewer).addEventListener('click', function () { show(cur + 1); });
    viewer.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); show(cur - 1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); show(cur + 1); }
    });
    viewer.addEventListener('click', function (e) { if (e.target === viewer) closeViewer(); });   // a click on the backdrop
    viewer.addEventListener('close', function () { var b = rows[cur] && $('[data-view]', rows[cur]); if (b || opener) (b || opener).focus(); });
  }

  /* ---------- safety net: if the 3D stage never started, show the chapters as plain sections ---------- */
  if (document.getElementById('story')) {
    window.addEventListener('load', function () {
      if (!root.classList.contains('has-gl')) root.classList.add('no-gl');
    });
  }
})();
