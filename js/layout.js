/* Shared Virtual Labs Shell Injector (works offline via file:// and HTTP) */
(function (global) {
  'use strict';

  var RATING_KEY = 'vlab_mips_rating';
  var DEFAULT_RATING = 4;


  var NAV_ITEMS = [
    { id: 'aim', label: 'Aim', href: 'index.html' },
    { id: 'theory', label: 'Theory', href: 'theory.html' },
    { id: 'pretest', label: 'Pretest', href: 'pretest.html' },
    { id: 'procedure', label: 'Procedure', href: 'procedure.html' },
    { id: 'simulation', label: 'Simulation', href: 'simulation.html' },
    { id: 'posttest', label: 'Posttest', href: 'posttest.html' },
    { id: 'references', label: 'References', href: 'references.html' },
    { id: 'contributors', label: 'Contributors', href: 'contributors.html' },
    { id: 'feedback', label: 'Feedback', href: 'feedback.html' }
  ];

  function detectActiveId() {
    var attr = document.body.getAttribute('data-page');
    if (attr) return attr;
    var path = window.location.pathname || '';
    var file = path.split('/').pop() || 'index.html';
    for (var i = 0; i < NAV_ITEMS.length; i++) {
      if (NAV_ITEMS[i].href === file) return NAV_ITEMS[i].id;
    }
    return 'aim';
  }

  /* Load the Raleway font on every page (no need to edit each HTML head) */
  function ensureFont() {
    if (document.getElementById('vlab-font-raleway')) return;
    var link = document.createElement('link');
    link.id = 'vlab-font-raleway';
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Raleway:wght@400;500;600;700&display=swap';
    document.head.appendChild(link);
  }

  function buildHeader() {
    var header = document.createElement('header');
    header.className = 'vlab-header';
    header.innerHTML =
      '<a class="skip-link" href="#main-content">Skip to main content</a>' +
      '<div class="vlab-topbar">' +
        '<div class="vlab-topbar-left">' +
          '<button type="button" class="vlab-menu-toggle" aria-expanded="true" aria-controls="vlab-sidebar-nav" aria-label="Toggle navigation sidebar">' +
            '<span class="vlab-hamburger" aria-hidden="true">' +
              '<span></span><span></span><span></span>' +
            '</span>' +
          '</button>' +
          '<a class="vlab-brand" href="index.html" aria-label="Virtual Labs Home">' +
            '<img src="assets/images/vlabs-logo.jpg" alt="Virtual Labs — An MoE Govt of India Initiative" width="240" height="86">' +
          '</a>' +
        '</div>' +
        '<div class="vlab-topbar-right">' +
          '<div class="vlab-stars"></div>' +
          '<a class="vlab-pill-btn" href="feedback.html" aria-label="Rate Me — go to Feedback page">Rate Me</a>' +
          '<a class="vlab-pill-btn" href="mailto:support@vlabs.ac.in?subject=Bug%20Report%20-%20MIPS%20Assembly%20Simulator" aria-label="Report a Bug via email">Report a Bug</a>' +
        '</div>' +
      '</div>' +
      '<div class="vlab-orange-strip" aria-hidden="true"></div>';
    return header;
  }

  /* Clickable 5-star rating (same look as before: gold text stars) */
  function initStars(header) {
    var box = header.querySelector('.vlab-stars');
    if (!box) return;

    var rating = DEFAULT_RATING;
    try {
      var saved = parseInt(localStorage.getItem(RATING_KEY), 10);
      if (saved >= 1 && saved <= 5) rating = saved;
    } catch (e) {}

    var hover = 0;
    var stars = [];

    box.setAttribute('role', 'radiogroup');
    box.setAttribute('aria-label', 'Rate this experiment');

    function render() {
      var shown = hover || rating;
      for (var i = 0; i < stars.length; i++) {
        var on = (i + 1) <= shown;
        stars[i].textContent = on ? '\u2605' : '\u2606';
        stars[i].className = on ? 'star-filled' : 'star-empty';
        stars[i].setAttribute('aria-checked', (i + 1) === rating ? 'true' : 'false');
      }
      box.title = rating + ' out of 5 stars';
    }

    function setRating(n) {
      rating = n;
      try { localStorage.setItem(RATING_KEY, String(n)); } catch (e) {}
      render();
    }

    for (var i = 1; i <= 5; i++) {
      (function (n) {
        var st = document.createElement('span');
        st.setAttribute('role', 'radio');
        st.setAttribute('tabindex', '0');
        st.setAttribute('aria-label', n + (n === 1 ? ' star' : ' stars'));
        st.style.cursor = 'pointer';
        st.style.color = '#f5c518';
        st.addEventListener('click', function () { setRating(n); });
        st.addEventListener('mouseenter', function () { hover = n; render(); });
        st.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setRating(n); }
        });
        stars.push(st);
        box.appendChild(st);
      })(i);
    }

    box.addEventListener('mouseleave', function () { hover = 0; render(); });
    render();
  }

  function buildSidebar(activeId) {
    var aside = document.createElement('aside');
    aside.className = 'vlab-sidebar';
    aside.id = 'vlab-sidebar-nav';
    aside.setAttribute('aria-label', 'Experiment navigation');

    var nav = document.createElement('nav');
    var ul = document.createElement('ul');
    ul.className = 'vlab-nav-list';

    for (var i = 0; i < NAV_ITEMS.length; i++) {
      var item = NAV_ITEMS[i];
      var li = document.createElement('li');
      var a = document.createElement('a');
      a.href = item.href;
      a.className = 'vlab-nav-link' + (item.id === activeId ? ' active' : '');
      a.textContent = item.label;
      if (item.id === activeId) {
        a.setAttribute('aria-current', 'page');
      }
      li.appendChild(a);
      ul.appendChild(li);
    }

    nav.appendChild(ul);
    aside.appendChild(nav);
    return aside;
  }

  function ensureExperimentBanner(mainEl) {
    if (mainEl.querySelector('.vlab-exp-banner')) return;
    var banner = document.createElement('div');
    banner.className = 'vlab-exp-banner';
    banner.textContent = 'MIPS Assembly Simulator';
    mainEl.insertBefore(banner, mainEl.firstChild);
  }

  function initShell() {
    var mainEl = document.getElementById('main-content');
    if (!mainEl) return;

    ensureFont();

    var activeId = detectActiveId();
    ensureExperimentBanner(mainEl);

    var header = buildHeader();
    var sidebar = buildSidebar(activeId);

    var shell = document.createElement('div');
    shell.className = 'vlab-shell';

    mainEl.parentNode.insertBefore(header, mainEl);
    mainEl.parentNode.insertBefore(shell, mainEl);
    shell.appendChild(sidebar);
    shell.appendChild(mainEl);

    initStars(header);

    var bottomBorder = document.createElement('footer');
    bottomBorder.className = 'vlab-footer-border';
    bottomBorder.setAttribute('aria-hidden', 'true');
    shell.parentNode.insertBefore(bottomBorder, shell.nextSibling);

    var toggleBtn = header.querySelector('.vlab-menu-toggle');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', function () {
        var collapsed = sidebar.classList.toggle('collapsed');
        toggleBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initShell);
  } else {
    initShell();
  }

  global.VLabLayout = { NAV_ITEMS: NAV_ITEMS };
})(window);