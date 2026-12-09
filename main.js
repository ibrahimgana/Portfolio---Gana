(() => {
  'use strict';

  /* Admin mode check for book adding */
  if (window.location.search.includes('admin')) {
    document.body.classList.add('is-admin');
  }

  /* ══════════════════════════════════════════════════
     DATA & STATE
     ══════════════════════════════════════════════════ */
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isTouch = matchMedia('(hover: none)').matches;
  document.documentElement.classList.add(isTouch ? 'is-touch' : 'is-desktop');
  document.getElementById('stageHint').textContent = isTouch ? 'Tap a node to explore' : 'Hover to read · Click to enter';

  /* ══════════════════════════════════════════════════
     THEME — LIGHT / DARK
     The initial theme is always light, applied pre-paint
     by an inline script in index.html. Here we own the
     toggle and canvas colours.
     ══════════════════════════════════════════════════ */
  const htmlEl = document.documentElement;
  const themeToggle = document.getElementById('themeToggle');
  const themeMeta = document.querySelector('meta[name="theme-color"]');

  let canvasInk = '28,27,26';
  let canvasAccent = '114,47,55';

  const themeIsDark = () => htmlEl.dataset.theme === 'dark';

  function refreshCanvasTheme() {
    canvasInk = themeIsDark() ? '237,232,224' : '28,27,26';
    canvasAccent = themeIsDark() ? '192,119,128' : '114,47,55';
  }

  function applyTheme(dark) {
    htmlEl.dataset.theme = dark ? 'dark' : 'light';
    if (themeMeta) themeMeta.setAttribute('content', dark ? '#1A1714' : '#F9F8F6');
    if (themeToggle) {
      themeToggle.setAttribute('aria-pressed', dark ? 'true' : 'false');
      themeToggle.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
    }
    refreshCanvasTheme();
  }

  const THEME_KEY = 'ibrahim-gana:theme';

  if (themeToggle) {
    themeToggle.addEventListener('click', () => {
      const dark = !themeIsDark();
      applyTheme(dark);
      try { localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light'); } catch (err) { /* storage unavailable */ }
    });
  }

  applyTheme(themeIsDark());

  const NS = 'http://www.w3.org/2000/svg';

  /* ══════════════════════════════════════════════════
     ROUTING
     ══════════════════════════════════════════════════ */
  const ROUTES = {
    home: { path: '/', label: 'Home' },
    about: { path: '/who-am-i', label: 'Who Am I?' },
    featured: { path: '/featured', label: 'Featured' },
    notes: { path: '/notes', label: 'Notes' },
    work: { path: '/work', label: 'Work' },
    reading: { path: '/the-shelf', label: 'The Shelf' },
    hello: { path: '/say-hello', label: 'Say Hello' },
    notfound: { path: null, label: 'Not found' }
  };

  const APP_BASE = (() => {
    try {
      const script = document.currentScript || Array.from(document.scripts).find(s => /(?:^|\/)main\.js(?:\?|$)/.test(s.src));
      if (script && script.src) {
        const dir = new URL('.', script.src).pathname;
        return dir.endsWith('/') ? dir : dir + '/';
      }
    } catch (err) { /* fall through */ }
    return '/';
  })();

  const LEGACY_HASHES = {
    '#about': 'about',
    '#work': 'work',
    '#notes': 'notes',
    '#reading': 'reading'
  };

  function pathForRoute(id) {
    const route = ROUTES[id] && ROUTES[id].path ? ROUTES[id] : ROUTES.home;
    return APP_BASE.replace(/\/$/, '') + route.path;
  }

  function routeFromPath(pathname) {
    let path = pathname || '/';
    if (APP_BASE !== '/' && path.startsWith(APP_BASE)) {
      path = '/' + path.slice(APP_BASE.length);
    } else if (APP_BASE !== '/' && path === APP_BASE.slice(0, -1)) {
      path = '/';
    }
    path = path.replace(/\/(index\.html)?$/, '') || '/';
    return Object.keys(ROUTES).find(id => ROUTES[id].path === path) || 'notfound';
  }

  // 6 Orbiting Nodes (Who Am I, Featured, Work, The Shelf, Notes, Say Hello)
  const NODES = [
    { id: 'about', label: 'Who Am I?', angle: -1.90, rad: 0.80, speed: 0.038, size: 7.5, title: 'Who Am I?', desc: 'My story, systems thinking philosophy, background and engineering values.' },
    { id: 'featured', label: 'Featured', angle: -0.85, rad: 0.82, speed: -0.035, size: 7.2, title: 'Featured', desc: 'Interviews, videos, podcasts and written features about my work.' },
    { id: 'work', label: 'Work', angle: 0.19, rad: 0.86, speed: -0.032, size: 8.0, title: 'Work', desc: 'Selected projects, products, architectures and experiments I have built.' },
    { id: 'reading', label: 'The Shelf', angle: 1.24, rad: 0.78, speed: 0.035, size: 7.0, title: 'The Shelf', desc: 'Books I am reading, library archive, and distilled margin notes.' },
    { id: 'notes', label: 'Notes', angle: 2.29, rad: 0.82, speed: -0.034, size: 7.0, title: 'Notes', desc: 'Writings on interaction design, dependencies, and cognitive topology.' },
    { id: 'hello', label: 'Say Hello', angle: -2.95, rad: 0.80, speed: 0.036, size: 7.3, title: 'Say Hello', desc: 'Get in touch for collaborations, questions, or a good conversation.' }
  ];

  // Six-node ring, with the original four cross-connections preserved
  const NODE_LINKS = [
    [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0],
    [0, 2], [0, 3], [2, 4], [0, 4]
  ];

  const PARTICLES = [];
  NODES.forEach((n, i) => {
    for (let k = 0; k < 3; k++) {
      PARTICLES.push({
        parent: i,
        angle: (k / 3) * Math.PI * 2 + i * 1.7,
        speed: (i % 2 ? -1 : 1) * (0.22 + k * 0.11),
        dist: 28 + k * 15,
        size: 1.4 + (k % 2) * 0.6,
        phase: i * 2.1 + k * 1.9,
        x: 0, y: 0, a: 0.5
      });
    }
  });

  const WORK_PROJECTS = [
    {
      slug: 'ubec',
      index: '01',
      title: 'UBEC',
      category: 'Digital product · System',
      description: 'A digital product and system built for UBEC. The full case study is being written.',
      note: 'Project details, users, role and outcomes to follow.',
      layout: 'lead'
    },
    {
      slug: 'syteboxx',
      index: '02',
      title: 'Syteboxx',
      category: 'Construction management system',
      description: 'A construction management system. The full case study is being written.',
      note: 'Product context, functionality and role to follow.',
      layout: 'split'
    },
    {
      slug: 'orbit',
      index: '03',
      title: 'Orbit',
      category: 'Internal workspace · TRI AI',
      description: 'An internal digital workspace and navigation layer for TRI AI that brings Google Workspace tools, documents, activities and workflows into a more discoverable, organised experience.',
      note: 'Interface, navigation model and case study to follow.',
      layout: 'wide'
    }
  ];

  const WORK_LOCK_ICON = `<svg class="work-lock-icon" viewBox="0 0 16 16" aria-hidden="true"><rect x="3.2" y="7" width="9.6" height="6.6" rx="1.1"></rect><path d="M5.6 7V5.3a2.4 2.4 0 0 1 4.8 0V7"></path></svg>`;

  const FEATURED_VIDEOS = [
    {
      id: 'pObzfHL4GHc',
      title: 'Ibrahim Gana, Co-founder of Stylebitt on building solutions for the global fashion industry',
      meta: 'Video interview'
    },
    {
      id: 'A3yczS0rTbQ',
      title: 'From Facility Management to Fashion Tech: The Story of Stylebitt’s Ibrahim Gana',
      meta: 'Video feature'
    }
  ];

  const FEATURED_WRITTEN = [
    {
      publication: 'Africa Fashion Tour',
      title: 'Ibrahim Gana, fondateur de Stylebitt',
      date: '28 June 2025',
      url: 'https://africafashiontour.com/ibrahim-gana-stylebitt',
      image: 'https://africafashiontour.com/wp-content/uploads/2025/06/Format-Portrait-AFT-New-2-1-768x960.png',
      imageAlt: 'Portrait of Ibrahim Gana for Africa Fashion Tour'
    },
    {
      publication: 'TechCabal',
      title: "Nigeria's fashion industry needs software",
      date: '10 May 2025',
      url: 'https://techcabal.com/2025/05/10/nigeria-fashion-industry-software/',
      image: 'https://www.google.com/s2/favicons?domain=techcabal.com&sz=128',
      imageAlt: 'TechCabal logo',
      logo: true
    },
    {
      publication: 'TechCabal',
      title: 'Startups on Our Radar: Issue 001',
      date: '23 April 2025',
      url: 'https://techcabal.com/2025/04/23/startups-on-our-radar-issue-001/',
      image: 'https://www.google.com/s2/favicons?domain=techcabal.com&sz=128',
      imageAlt: 'TechCabal logo',
      logo: true
    }
  ];

  /* ══════════════════════════════════════════════════
     NOTES — MINDLINES SUBSTACK INTEGRATION
     substack-articles.js is the bundled fallback snapshot.
     The password-protected "Refresh Notes" button updates
     the stored snapshot, and /api/notes provides the latest
     articles. The Notes page shows the earliest 2026
     LifeNotes post and every Mindlines article after it.
     ══════════════════════════════════════════════════ */
  const SUBSTACK_FEED_URL = 'https://mindlines.substack.com/feed';
  /* Articles are loaded on demand, the first time the Notes page opens:
     the bundled snapshot (substack-articles.js) and the latest stored
     snapshot (/api/notes) are fetched in parallel and merged by slug. */
  let SUBSTACK_ARTICLES = [];
  let bundledArticles = [];
  let remoteArticles = [];
  let notesSnapshotGeneration = 0;
  let notesLoad = null;
  let notesReady = false;
  const SUBSTACK_START_FALLBACK = '2026-01-11T00:00:00.000Z';
  const SUBSTACK_ANCHOR_PATTERN = /^lifenote\b/i;

  /* ══════════════════════════════════════════════════
     WHO AM I? — EDITORIAL JOURNEY
     To use your own photographs, add `src` (and optionally
     `alt`) to any artefact below. An empty `src` renders a
     clearly labelled placeholder.
       { label: 'Conference photograph', src: 'images/smw-2018.jpg', alt: '...' }
     ══════════════════════════════════════════════════ */
  const ABOUT_PORTRAIT = {
    src: 'https://res.cloudinary.com/ibrahimygana/image/upload/v1794010258/oi462t9x0wyopwryvfgc.jpg',
    alt: 'Portrait of Ibrahim Gana'
  };

  const ABOUT_CHAPTERS = [
    {
      num: '01',
      title: 'The Wake-up Call',
      tag: '2018 · Social Media Week Lagos',
      intro: 'I took leave from my facilities management job to attend Social Media Week Lagos. The experience exposed me to young people doing interesting things with technology, business and creativity. I returned with a different perspective and resigned from my job.',
      artefacts: [
        { label: 'Conference photograph', src: '' },
        { label: 'Event badge or ticket', src: '' },
        { label: 'Memorabilia', src: '' }
      ]
    },
    {
      num: '02',
      title: 'A New Beginning',
      tag: 'Code Lagos',
      intro: 'At Social Media Week, I came across Code Lagos and applied. After resigning, I spent some time figuring out my next move. Then an email arrived inviting me to begin the programme. I returned to Lagos and started learning to code.',
      artefacts: [
        { label: 'Code Lagos photograph', src: '' },
        { label: 'Computer and code snippet', src: '' },
        { label: 'Early learning material', src: '' }
      ]
    },
    {
      num: '03',
      title: 'Learning and Sharing',
      tag: 'From learning to teaching',
      intro: 'I started teaching others to code, including blind learners. This was an important part of my journey from being a student to helping other people access technology.',
      artefacts: [
        { label: 'Teaching photograph', src: '' },
        { label: 'Workshop or learning session', src: '' },
        { label: 'Community moment', src: '' }
      ]
    },
    {
      num: '04',
      title: 'Building a Startup',
      tag: 'Stylebitt',
      intro: 'I moved from learning about technology to building with it. Through Stylebitt, I worked on using technology to solve practical problems in the fashion industry.',
      artefacts: [
        { label: 'Stylebitt interface', src: '' },
        { label: 'Team photograph', src: '' },
        { label: 'Fashion production artefact', src: '' }
      ]
    },
    {
      num: '05',
      title: 'Exploring Artificial Intelligence',
      tag: 'AI Saturdays Lagos → TRI AI',
      intro: 'My journey into technology continued into artificial intelligence. I joined AI Saturdays Lagos, which has since become TRI AI, and became involved in building a learning and research community around AI.',
      artefacts: [
        { label: 'TRI AI community photograph', src: '' },
        { label: 'Event or cohort', src: '' },
        { label: 'Project or learning material', src: '' }
      ]
    },
    {
      num: '06',
      title: 'Still Becoming',
      tag: 'Present day',
      intro: 'I continue to explore the intersections of design, technology, systems thinking, research and building.',
      artefacts: [
        { label: 'Current portrait', src: '' },
        { label: 'Workspace, books or sketches', src: '' },
        { label: 'Current project', src: '' }
      ]
    }
  ];

  // READING PAGE DATA
  let books = [
    {
      id: '1',
      title: 'On Writing Well',
      author: 'William Zinsser',
      cover: 'https://covers.openlibrary.org/b/isbn/9780060891541-L.jpg',
      status: 'reading',
      progress: 65,
      takeaway: 'Clutter is the disease of writing. Simplify, prune every word that serves no function, and let the underlying idea breathe.'
    },
    {
      id: '2',
      title: 'Moonwalking with Einstein',
      author: 'Joshua Foer',
      cover: 'https://covers.openlibrary.org/b/isbn/9780143120537-L.jpg',
      status: 'read',
      takeaway: 'Memory is an architecture. The more we know, the more hooks we have to hang new knowledge upon.'
    },
    {
      id: '3',
      title: 'Secrets of Mental Math',
      author: 'Arthur Benjamin',
      cover: 'https://covers.openlibrary.org/b/isbn/9780307338402-L.jpg',
      status: 'read',
      takeaway: 'Math is pattern recognition and modular representation. When you understand the symmetry of numbers, calculation dissolves.'
    },

  ];

  const BOOKS_KEY = 'ibrahim-gana:shelf';
  try {
    const savedBooks = JSON.parse(localStorage.getItem(BOOKS_KEY) || 'null');
    if (Array.isArray(savedBooks) && savedBooks.length) books = savedBooks;
  } catch (err) { /* keep the default shelf */ }

  function saveBooks() {
    try { localStorage.setItem(BOOKS_KEY, JSON.stringify(books)); } catch (err) { /* storage unavailable */ }
  }

  /* ══════════════════════════════════════════════════
     DOM ELEMENTS
     ══════════════════════════════════════════════════ */
  const stage = document.getElementById('stage');
  const canvas = document.getElementById('network');
  const ctx = canvas.getContext('2d');
  const labelsEl = document.getElementById('labels');
  const portrait = document.querySelector('.portrait');
  const tooltip = document.getElementById('tooltip');
  const ttTitle = document.getElementById('ttTitle');
  const ttDesc = document.getElementById('ttDesc');
  const ttCta = document.getElementById('ttCta');
  const loader = document.getElementById('loader');
  const countEl = document.getElementById('count');
  const ruleEl = document.getElementById('rule');
  const page = document.getElementById('page');
  const pageInner = document.getElementById('pageInner');
  const homeView = document.getElementById('homeView');

  /* Portrait: fall back to the local copy, then to initials. */
  const portraitImg = document.getElementById('portraitImg');
  if (portraitImg) {
    portraitImg.addEventListener('error', function onPortraitError() {
      if (!/portrait\.jpg$/.test(portraitImg.src)) {
        portraitImg.src = APP_BASE + 'portrait.jpg';
        return;
      }
      portraitImg.removeEventListener('error', onPortraitError);
      portraitImg.hidden = true;
      const fallback = portraitImg.nextElementSibling;
      if (fallback) fallback.hidden = false;
    });
    /* The image may already have failed before this script ran. */
    if (portraitImg.complete && !portraitImg.naturalWidth) {
      portraitImg.dispatchEvent(new Event('error'));
    }
  }
  const skipLink = document.getElementById('skipLink');

  let W = 0, H = 0, DPR = 1, cx = 0, cy = 0, pr = 0, R = 0, T = 0;
  let appear = 0, appearStart = 0, loaded = false;
  let activeNode = null, tooltipW = 240, tooltipH = 120;
  let currentRoute = null, lastFocusedNode = null;
  let pointer = { x: -9999, y: -9999, active: false, nx: 0, ny: 0 };
  let parallax = { x: 0, y: 0 }, rotOffset = 0, rotTarget = 0;

  /* ══════════════════════════════════════════════════
     LOADER LOGIC
     ══════════════════════════════════════════════════ */
  const markLinks = document.getElementById('loaderLinks');
  const markDots = document.getElementById('loaderDots');
  const LINES = [], DOTS = [];

  (function buildMark() {
    for (let k = 0; k < 6; k++) {
      const a = k * Math.PI / 3 - Math.PI / 2;
      const x = 60 + Math.cos(a) * 40;
      const y = 60 + Math.sin(a) * 40;
      const line = document.createElementNS(NS, 'line');
      line.setAttribute('x1', 60); line.setAttribute('y1', 60);
      line.setAttribute('x2', x); line.setAttribute('y2', y);
      line.setAttribute('stroke-dasharray', 40);
      line.setAttribute('stroke-dashoffset', 40);
      markLinks.appendChild(line); LINES.push(line);
      const dot = document.createElementNS(NS, 'circle');
      dot.setAttribute('cx', x); dot.setAttribute('cy', y);
      dot.setAttribute('r', 2.8); dot.style.fill = 'var(--loader-dot)'; dot.setAttribute('opacity', 0);
      markDots.appendChild(dot); DOTS.push(dot);
    }
    const core = document.createElementNS(NS, 'circle');
    core.setAttribute('cx', 60); core.setAttribute('cy', 60);
    core.setAttribute('r', 3.6); core.style.fill = 'var(--accent)'; core.setAttribute('opacity', 0);
    markDots.appendChild(core); DOTS.push(core);
  })();

  function renderLoader(p) {
    countEl.textContent = String(Math.floor(p)).padStart(2, '0');
    ruleEl.style.transform = 'scaleX(' + (p / 100) + ')';
    LINES.forEach((line, k) => {
      const lp = clamp((p / 100) * 6 - k, 0, 1);
      line.setAttribute('stroke-dashoffset', 40 * (1 - lp));
    });
    DOTS.forEach((dot, k) => {
      const lp = clamp((p / 100) * 6 - (k - 1), 0, 1);
      dot.setAttribute('opacity', lp);
      const base = k === DOTS.length - 1 ? 3.6 : 2.8;
      dot.setAttribute('r', base * (0.4 + lp * 0.6));
    });
  }

  function startLoader() {
    const duration = RM ? 160 : 1200;
    const t0 = performance.now();
    function step(now) {
      const t = Math.min((now - t0) / duration, 1);
      const e = 1 - Math.pow(1 - t, 2.4);
      renderLoader(e * 100);
      if (t < 1) requestAnimationFrame(step);
      else finishLoader();
    }
    requestAnimationFrame(step);
  }

  function finishLoader() {
    renderLoader(100);
    setTimeout(() => {
      loader.classList.add('done');
      document.body.classList.add('loaded');
      loaded = true;
      appearStart = performance.now();
      setTimeout(() => { loader.remove(); }, 1000);
    }, RM ? 0 : 240);
  }

  /* ══════════════════════════════════════════════════
     NETWORK LOGIC
     ══════════════════════════════════════════════════ */
  function resize() {
    const rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    DPR = Math.min(window.devicePixelRatio || 1, isTouch ? 1.5 : 2);
    W = rect.width; H = rect.height;
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    cx = W / 2; cy = H / 2;
    pr = (portrait.getBoundingClientRect().width / 2) || (W < 500 ? 44 : 54);
    R = W < 500
      ? Math.max(pr + 42, Math.min(W * 0.30, H * 0.36))
      : Math.min(W * 0.42, H * 0.44);
    NODES.forEach(n => { if (n.el) n.lw = n.el.offsetWidth || 70; });
  }

  /* Phones: the network unrolls into a path. A line runs out of the portrait
     through the six sections; the desktop network's cross-links become arcs
     that light up once you have scrolled past both of their ends. */
  const HOME_MENU_ORDER = ['about', 'work', 'notes', 'featured', 'reading', 'hello'];
  const SVG_NS = 'http://www.w3.org/2000/svg';
  let homeMenuLinks = [];
  let homeMenuQueued = false;

  function buildHomeMenu() {
    const menu = document.getElementById('homeMenu');
    if (!menu) return;
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'home-path');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = '<path class="home-path-arc-base"/><g class="home-path-arcs"></g>'
      + '<path class="home-path-spine"/><path class="home-path-spine-lit"/>';
    menu.appendChild(svg);

    const list = document.createElement('ul');
    HOME_MENU_ORDER.forEach(id => {
      const n = NODES.find(node => node.id === id);
      if (!n) return;
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.className = 'home-menu-link';
      link.href = routeUrl(id);
      link.innerHTML = '<span class="home-menu-dot" aria-hidden="true"></span>'
        + `<span class="home-menu-text"><span class="home-menu-title">${escapeHtml(n.title)}</span>`
        + `<span class="home-menu-desc">${escapeHtml(n.desc)}</span></span>`
        + '<span class="home-menu-arrow" aria-hidden="true">→</span>';
      link.addEventListener('click', event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
        event.preventDefault();
        navigate(id);
      });
      item.appendChild(link);
      list.appendChild(item);
    });
    menu.appendChild(list);

    /* Same connections as the desktop network, re-indexed to the list order;
       neighbours are already joined by the spine. */
    const pos = id => HOME_MENU_ORDER.indexOf(id);
    homeMenuLinks = NODE_LINKS
      .map(([a, b]) => [pos(NODES[a].id), pos(NODES[b].id)].sort((x, y) => x - y))
      .filter(([a, b]) => a >= 0 && b - a > 1)
      .filter((pair, i, all) => all.findIndex(o => o[0] === pair[0] && o[1] === pair[1]) === i);

    layoutHomeMenu();
    window.addEventListener('resize', layoutHomeMenu);
    window.addEventListener('scroll', queueHomeMenu, { passive: true });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(layoutHomeMenu);
  }

  function homeMenuGeometry() {
    const menu = document.getElementById('homeMenu');
    if (!menu || menu.offsetParent === null) return null;
    const box = menu.getBoundingClientRect();
    const dots = Array.from(menu.querySelectorAll('.home-menu-dot')).map(d => {
      const r = d.getBoundingClientRect();
      return { x: r.left - box.left + r.width / 2, y: r.top - box.top + r.height / 2, el: d };
    });
    return { menu, box, dots };
  }

  function layoutHomeMenu() {
    const g = homeMenuGeometry();
    if (!g || !g.dots.length) return;
    const { menu, box, dots } = g;
    const svg = menu.querySelector('.home-path');
    svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
    const sx = dots[0].x, first = dots[0].y, last = dots[dots.length - 1].y;
    /* From the centre of the intro, curve down onto the spine, then straight through every node. */
    const spine = `M${box.width / 2} 0 C${box.width / 2} ${first * 0.55} ${sx} ${first * 0.45} ${sx} ${first} L${sx} ${last}`;
    svg.querySelector('.home-path-spine').setAttribute('d', spine);
    svg.querySelector('.home-path-spine-lit').setAttribute('d', spine);
    const arcs = svg.querySelector('.home-path-arcs');
    arcs.innerHTML = '';
    const sameSpan = {};
    homeMenuLinks.forEach(([a, b]) => {
      const span = b - a;
      const nth = (sameSpan[span] = (sameSpan[span] || 0) + 1) - 1;
      /* Longer links swing further out, so each one reads as its own curve. */
      const bulge = Math.max(6, sx - 16 - (span - 2) * 13 - nth * 6);
      const ya = dots[a].y, yb = dots[b].y, k = (yb - ya) * 0.22;
      const p = document.createElementNS(SVG_NS, 'path');
      p.setAttribute('d', `M${sx} ${ya} C${bulge} ${ya + k} ${bulge} ${yb - k} ${sx} ${yb}`);
      p.setAttribute('class', 'home-path-arc');
      p.dataset.a = a; p.dataset.b = b;
      arcs.appendChild(p);
    });
    const lit = svg.querySelector('.home-path-spine-lit');
    const len = lit.getTotalLength();
    lit.style.strokeDasharray = `${len} ${len}`;
    menu.dataset.len = len;
    updateHomeMenu();
  }

  function queueHomeMenu() {
    if (homeMenuQueued) return;
    homeMenuQueued = true;
    requestAnimationFrame(() => { homeMenuQueued = false; updateHomeMenu(); });
  }

  function updateHomeMenu() {
    const g = homeMenuGeometry();
    if (!g || !g.dots.length) return;
    const { menu, box, dots } = g;
    /* The path is "lit" down to a line 65% of the way down the screen. */
    const reach = window.innerHeight * 0.65 - box.top;
    const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
    let reached = -1;
    dots.forEach((d, i) => {
      const on = atEnd || d.y <= reach;
      if (on) reached = i;
      d.el.classList.toggle('is-lit', on);
    });
    const lit = menu.querySelector('.home-path-spine-lit');
    const len = Number(menu.dataset.len) || 0;
    if (len) {
      const lastY = dots[dots.length - 1].y;
      const frac = atEnd ? 1 : clamp(reach / lastY, 0, 1);
      lit.style.strokeDashoffset = String(len * (1 - frac));
    }
    menu.querySelectorAll('.home-path-arc').forEach(p => {
      p.classList.toggle('is-lit', Number(p.dataset.b) <= reached);
    });
    menu.classList.toggle('is-complete', reached === dots.length - 1);
  }

  function buildLabels() {
    NODES.forEach(n => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'node'; b.textContent = n.label;
      b.setAttribute('aria-label', n.label + ' — ' + n.desc);
      b.addEventListener('pointerenter', () => { if (!isTouch) setActive(n); });
      b.addEventListener('pointerleave', () => { if (!isTouch && activeNode === n) setActive(null); });
      b.addEventListener('focus', () => { lastFocusedNode = n; setActive(n); });
      b.addEventListener('blur', () => { if (!isTouch && activeNode === n) setActive(null); });
      b.addEventListener('click', e => {
        e.preventDefault(); e.stopPropagation();
        if (isTouch) onNodeTap(n); else navigate(n.id);
      });
      labelsEl.appendChild(b); n.el = b; n.lw = b.offsetWidth || 70;
    });
  }

  function updateLabels() {
    NODES.forEach((n, i) => {
      const el = n.el; if (!el) return;
      const a = easeOut(clamp((appear - i * 0.12) / 0.64, 0, 1));
      el.style.opacity = a.toFixed(3);
      const gap = n.size + (W < 500 ? 6 : 14);

      // Position label away from center towards outer edges
      let side = 1;
      if (n.x > cx) {
        side = (n.x + gap + n.lw > W - 12) ? -1 : 1;
      } else {
        side = (n.x - gap - n.lw < 12) ? 1 : -1;
      }
      const lx = n.x + side * gap;
      el.style.transform = 'translate3d(' + lx.toFixed(1) + 'px,' + n.y.toFixed(1) + 'px,0) translate(' + (side > 0 ? '0' : '-100%') + ',-50%)';
      el.classList.toggle('is-hover', activeNode === n);
    });
  }

  function setActive(n) {
    if (activeNode === n) return;
    activeNode = n;
    canvas.style.cursor = n && !isTouch ? 'pointer' : 'default';
    if (n) {
      ttTitle.textContent = n.title;
      ttDesc.textContent = n.desc;
      ttCta.querySelector('span').textContent = 'Explore ' + n.label;
      tooltip.classList.add('on');
      tooltipW = tooltip.offsetWidth;
      tooltipH = tooltip.offsetHeight;
    } else {
      tooltip.classList.remove('on');
    }
  }

  function updateTooltip() {
    if (!activeNode || isTouch) return;
    const n = activeNode;
    let x = n.x + n.size + 26;
    let y = n.y - tooltipH / 2;
    if (x + tooltipW > W - 14) x = n.x - n.size - 26 - tooltipW;
    x = clamp(x, 14, Math.max(14, W - tooltipW - 14));
    y = clamp(y, 14, Math.max(14, H - tooltipH - 14));
    tooltip.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
  }

  function updateNodes() {
    for (let i = 0; i < NODES.length; i++) {
      const n = NODES[i];
      const ang = n.angle + T * n.speed + Math.sin(T * 0.47 + i * 1.7) * 0.10 + rotOffset;
      const breathe = Math.sin(T * 0.8 + i * 2.1) * 0.035;
      const rad = R * (n.rad + breathe);
      let x = cx + Math.cos(ang) * rad + parallax.x * (14 + i * 4);
      let y = cy + Math.sin(ang) * rad * 0.94 + parallax.y * (14 + i * 4);
      n.x = clamp(x, 28, W - 28);
      n.y = clamp(y, 28, H - 28);
    }
  }

  function updateParticles() {
    for (const p of PARTICLES) {
      const parent = NODES[p.parent];
      const a = p.angle + T * p.speed;
      p.x = parent.x + Math.cos(a) * p.dist;
      p.y = parent.y + Math.sin(a) * p.dist * 0.9;
      p.a = 0.35 + 0.5 * (0.5 + 0.5 * Math.sin(T * 1.3 + p.phase));
    }
  }

  function draw() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (appear <= 0.001) return;

    const hv = activeNode;
    const related = hv ? new Set([hv.id]) : null;
    if (hv) {
      const idx = NODES.indexOf(hv);
      NODE_LINKS.forEach(([a, b]) => {
        if (a === idx) related.add(NODES[b].id);
        if (b === idx) related.add(NODES[a].id);
      });
    }
    const nodeAlpha = (n) => { if (!related) return 1; return related.has(n.id) ? 1 : 0.22; };

    // Dashed orbit ring around portrait centre
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(RM ? 0 : T * 0.08);
    ctx.beginPath();
    ctx.arc(0, 0, pr + 14, 0, Math.PI * 2);
    ctx.setLineDash([1.5, 7]);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(' + canvasInk + ',' + (0.20 * appear) + ')';
    ctx.stroke();
    ctx.restore();
    ctx.setLineDash([]);

    // Particle trails
    for (const p of PARTICLES) {
      const fade = nodeAlpha(NODES[p.parent]) * appear;
      ctx.beginPath();
      ctx.moveTo(NODES[p.parent].x, NODES[p.parent].y);
      ctx.lineTo(p.x, p.y);
      ctx.strokeStyle = 'rgba(' + canvasInk + ',' + (0.075 * fade) + ')';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Node-to-node links
    for (const [a, b] of NODE_LINKS) {
      const A = NODES[a], B = NODES[b];
      const hot = hv && (hv === A || hv === B);
      const fade = Math.min(nodeAlpha(A), nodeAlpha(B));
      ctx.beginPath();
      ctx.moveTo(A.x, A.y);
      ctx.lineTo(B.x, B.y);
      ctx.strokeStyle = hot ? 'rgba(' + canvasAccent + ',0.45)' : 'rgba(' + canvasInk + ',' + (0.085 * fade * appear) + ')';
      ctx.lineWidth = hot ? 1.2 : 1;
      ctx.stroke();
    }

    // Lines from portrait edge to each node
    for (const n of NODES) {
      const dx = n.x - cx, dy = n.y - cy;
      const d = Math.hypot(dx, dy) || 1;
      const x1 = cx + (dx / d) * (pr + 9);
      const y1 = cy + (dy / d) * (pr + 9);
      const hot = hv === n;
      const fade = nodeAlpha(n);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(n.x, n.y);
      ctx.strokeStyle = hot ? 'rgba(' + canvasAccent + ',0.78)' : 'rgba(' + canvasInk + ',' + (0.115 * fade * appear) + ')';
      ctx.lineWidth = hot ? 1.4 : 1;
      ctx.stroke();
    }

    // Particle dots
    for (const p of PARTICLES) {
      const fade = nodeAlpha(NODES[p.parent]) * appear;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(' + canvasInk + ',' + (p.a * 0.5 * fade) + ')';
      ctx.fill();
    }

    // Node dots
    for (let i = 0; i < NODES.length; i++) {
      const n = NODES[i];
      const na = easeOut(clamp((appear - i * 0.12) / 0.64, 0, 1));
      if (na <= 0.001) continue;
      const hot = hv === n;
      const fade = nodeAlpha(n);
      const r = n.size * na * (hot ? 1.55 : 1);
      if (hot) {
        ctx.beginPath(); ctx.arc(n.x, n.y, r + 12, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(' + canvasAccent + ',0.085)'; ctx.fill();
        ctx.beginPath(); ctx.arc(n.x, n.y, r + 7, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(' + canvasAccent + ',0.35)'; ctx.lineWidth = 1; ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
      ctx.fillStyle = hot ? 'rgba(' + canvasAccent + ',1)' : 'rgba(' + canvasInk + ',' + (na * (0.55 + 0.45 * fade)) + ')';
      ctx.fill();
    }
  }

  let lastTs = 0;
  function loop(now) {
    if (!lastTs) lastTs = now;
    const dt = Math.min((now - lastTs) / 1000, 0.05); lastTs = now;
    if (!RM) T += dt * (isTouch ? (activeNode ? 0 : 0.55) : 1);
    appear = (loaded && appearStart) ? clamp((now - appearStart) / 1200, 0, 1) : 0;

    const canParallax = pointer.active && !RM && !isTouch;
    const tpx = canParallax ? pointer.nx : 0;
    const tpy = canParallax ? pointer.ny : 0;
    parallax.x += (tpx - parallax.x) * 0.06;
    parallax.y += (tpy - parallax.y) * 0.06;
    rotTarget = canParallax ? pointer.nx * 0.12 : 0;
    rotOffset += (rotTarget - rotOffset) * 0.04;

    if (currentRoute === 'home' && !document.hidden && W > 0 && stage.offsetParent !== null) {
      updateNodes(); updateParticles(); draw(); updateLabels(); updateTooltip();
    }
    requestAnimationFrame(loop);
  }

  function hitTest(x, y) {
    const pad = isTouch ? 44 : 32;
    let best = null, bestD = pad;
    for (const n of NODES) {
      const d = Math.hypot(n.x - x, n.y - y);
      if (d < bestD) { best = n; bestD = d; }
    }
    return best;
  }

  /* ══════════════════════════════════════════════════
     POINTER EVENTS
     ══════════════════════════════════════════════════ */
  canvas.addEventListener('pointermove', e => {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    pointer.x = x; pointer.y = y; pointer.active = true;
    pointer.nx = (x / W - 0.5) * 2;
    pointer.ny = (y / H - 0.5) * 2;
    if (!isTouch) setActive(hitTest(x, y));
  }, { passive: true });

  canvas.addEventListener('pointerleave', () => {
    pointer.active = false; pointer.x = -9999; pointer.y = -9999;
    if (!isTouch) setActive(null);
  });

  canvas.addEventListener('click', e => {
    if (isTouch) return;
    const rect = canvas.getBoundingClientRect();
    const hit = hitTest(e.clientX - rect.left, e.clientY - rect.top);
    if (hit) navigate(hit.id);
  });

  let tapStart = null;
  canvas.addEventListener('pointerdown', e => { if (isTouch) tapStart = { x: e.clientX, y: e.clientY }; }, { passive: true });
  canvas.addEventListener('pointerup', e => {
    if (!isTouch || !tapStart) return;
    const dx = e.clientX - tapStart.x, dy = e.clientY - tapStart.y;
    tapStart = null;
    pointer.active = false;
    if (Math.hypot(dx, dy) > 12) return;
    const rect = canvas.getBoundingClientRect();
    onNodeTap(hitTest(e.clientX - rect.left, e.clientY - rect.top));
  }, { passive: true });
  canvas.addEventListener('pointercancel', () => { tapStart = null; pointer.active = false; }, { passive: true });

  function onNodeTap(node) {
    if (!node) { setActive(null); return; }
    if (activeNode === node) { navigate(node.id); return; }
    setActive(node);
    if (navigator.vibrate) navigator.vibrate(8);
  }

  ttCta.addEventListener('click', e => { e.stopPropagation(); if (activeNode) navigate(activeNode.id); });

  /* ══════════════════════════════════════════════════
     WHO AM I? — RENDERING & INTERACTIONS
     ══════════════════════════════════════════════════ */
  let aboutRail = null;
  let aboutRevealObserver = null;

  function aboutMedia(art) {
    const hasSrc = !!art.src;
    const inner = hasSrc
      ? `<img src="${escapeHtml(art.src)}" alt="${escapeHtml(art.alt || art.label)}" loading="lazy" decoding="async">`
      : `<div class="media-placeholder"><span class="media-plus" aria-hidden="true">+</span><span class="media-note">Image placeholder</span></div>`;
    return `
      <figure class="about-media${hasSrc ? '' : ' is-placeholder'}" data-reveal>
        <div class="about-media-frame">${inner}</div>
        <figcaption><span>${escapeHtml(art.label)}</span>${hasSrc ? '' : '<span class="media-replace">Replace</span>'}</figcaption>
      </figure>`;
  }

  function aboutChapterHTML(ch) {
    const detailsId = 'aboutDetails' + ch.num;
    const primary = ch.artefacts[0];
    const rest = ch.artefacts.slice(1);
    return `
      <li class="about-chapter">
        <span class="about-chapter-dot" aria-hidden="true"></span>
        <button class="about-chapter-head" id="aboutChapter${ch.num}" type="button" aria-expanded="false" aria-controls="${detailsId}">
          <span class="about-chapter-num">${ch.num}</span>
          <span class="about-chapter-heading">
            <span class="about-chapter-title">${escapeHtml(ch.title)}</span>
            <span class="about-chapter-tag">${escapeHtml(ch.tag)}</span>
          </span>
          <span class="about-chapter-toggle" aria-hidden="true">
            <span class="about-chapter-toggle-label">Explore</span>
            <span class="about-chapter-plus"></span>
          </span>
        </button>
        <div class="about-chapter-body">
          <div class="about-chapter-text">
            <p class="about-chapter-intro">${escapeHtml(ch.intro)}</p>
            <div class="about-chapter-details" id="${detailsId}" role="region" aria-labelledby="aboutChapter${ch.num}" inert>
              <div class="about-chapter-details-inner">
                <div class="about-media-grid">${rest.map(aboutMedia).join('')}</div>
              </div>
            </div>
          </div>
          <div class="about-chapter-media">${aboutMedia(primary)}</div>
        </div>
      </li>`;
  }

  function aboutPortraitHTML() {
    const hasSrc = !!ABOUT_PORTRAIT.src;
    const inner = hasSrc
      ? `<img src="${escapeHtml(ABOUT_PORTRAIT.src)}" alt="${escapeHtml(ABOUT_PORTRAIT.alt)}" decoding="async">`
      : `<div class="media-placeholder"><span class="media-plus" aria-hidden="true">+</span><span class="media-note">Portrait placeholder</span></div>`;
    return `
      <figure class="about-portrait-figure" data-reveal>
        <div class="about-media-frame about-portrait-frame${hasSrc ? '' : ' is-placeholder'}">${inner}</div>
        ${hasSrc ? '' : '<figcaption><span>Portrait</span><span class="media-replace">Replace</span></figcaption>'}
      </figure>`;
  }

  function renderAboutPage() {
    return `
      <button class="page-back" type="button" data-action="back">← Back to the network</button>

      <header class="about-intro">
        <div class="about-identity">
          <p class="page-kicker">01 — Who Am I?</p>
          <h1 class="about-title">Who Am I?</h1>
          <div class="about-identity-block">
            <h2 class="about-name">Ibrahim Gana</h2>
            <p class="roles about-roles">Design Engineer · Systems Thinker · Builder</p>
          </div>
          <p class="about-lede">I build at the intersection of design, technology, research, and systems thinking. I am interested in how things work, how ideas connect, and how different disciplines come together to shape what we create.</p>
        </div>
        ${aboutPortraitHTML()}
      </header>

      <div class="about-connector" aria-hidden="true">
        <svg viewBox="0 0 160 140" preserveAspectRatio="xMidYMid meet">
          <path class="connector-line" d="M80 0 V56 C80 92 44 92 44 140" />
          <path class="connector-line is-accent" d="M80 0 V56 C80 92 116 92 116 140" />
          <circle cx="80" cy="4" r="3.5" />
        </svg>
      </div>

      <section class="about-journey" aria-labelledby="aboutJourneyTitle">
        <div class="about-journey-head" data-reveal>
          <p class="page-kicker">02 — The Journey</p>
          <h2 class="about-section-title" id="aboutJourneyTitle">A life in <em>connections.</em></h2>
        </div>
        <div class="about-journey-track" id="aboutJourneyTrack">
          <div class="about-rail" aria-hidden="true"><div class="about-rail-fill" id="aboutRailFill"></div></div>
          <ol class="about-chapters">
            ${ABOUT_CHAPTERS.map(aboutChapterHTML).join('')}
          </ol>
        </div>
      </section>

      <section class="about-closing" aria-labelledby="aboutClosingTitle">
        <h2 class="about-closing-quote" id="aboutClosingTitle">Eventually, <em>everything</em> connects.</h2>
        <p class="about-closing-text">What started as a decision to attend a conference became a journey through technology, teaching, entrepreneurship and research. I am still exploring. Still learning. Still building.</p>
      </section>
    `;
  }

  function updateAboutRail() {
    if (!aboutRail) return;
    const rect = aboutRail.track.getBoundingClientRect();
    const focus = window.innerHeight * 0.55;
    const p = clamp((focus - rect.top) / Math.max(rect.height, 1), 0, 1);
    aboutRail.fill.style.transform = 'scaleY(' + p.toFixed(4) + ')';
  }

  function initAboutPage() {
    const track = document.getElementById('aboutJourneyTrack');
    const fill = document.getElementById('aboutRailFill');
    aboutRail = (track && fill) ? { track, fill } : null;
    updateAboutRail();

    page.querySelectorAll('.about-chapter-head').forEach(btn => {
      btn.addEventListener('click', () => {
        const chapter = btn.closest('.about-chapter');
        const details = chapter.querySelector('.about-chapter-details');
        const open = !chapter.classList.contains('is-open');
        chapter.classList.toggle('is-open', open);
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (details) details.inert = !open;
        const label = btn.querySelector('.about-chapter-toggle-label');
        if (label) label.textContent = open ? 'Close' : 'Explore';
      });
    });

    if (aboutRevealObserver) aboutRevealObserver.disconnect();
    const reveals = page.querySelectorAll('[data-reveal]');
    if (!RM && 'IntersectionObserver' in window) {
      aboutRevealObserver = new IntersectionObserver(entries => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-revealed');
            aboutRevealObserver.unobserve(entry.target);
          }
        }
      }, { root: null, threshold: 0.12 });
      reveals.forEach(el => aboutRevealObserver.observe(el));
    } else {
      reveals.forEach(el => el.classList.add('is-revealed'));
    }
  }

  let aboutRailRaf = 0;
  window.addEventListener('scroll', () => {
    if (!aboutRail || aboutRailRaf) return;
    aboutRailRaf = requestAnimationFrame(() => { aboutRailRaf = 0; updateAboutRail(); });
  }, { passive: true });
  window.addEventListener('resize', () => { if (aboutRail) updateAboutRail(); });

  /* ══════════════════════════════════════════════════
     PAGE NAVIGATION & RENDERING
     ══════════════════════════════════════════════════ */
  const PAGE_TITLES = {
    home: 'Ibrahim Gana — Eventually, everything connects',
    about: 'Who Am I? — Ibrahim Gana',
    featured: 'Featured — Ibrahim Gana',
    notes: 'Notes — Ibrahim Gana',
    work: 'Selected Work — Ibrahim Gana',
    reading: 'The Shelf — Ibrahim Gana',
    hello: 'Say Hello — Ibrahim Gana',
    notfound: 'Page not found — Ibrahim Gana'
  };

  function plainTextLength(html) {
    return String(html || '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&[a-z#0-9]+;/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .length;
  }

  function visibleSubstackArticles() {
    const articles = SUBSTACK_ARTICLES
      .filter(article => article && article.slug && article.title && article.dateISO)
      .filter(article => !Number.isNaN(Date.parse(article.dateISO)))
      .filter(article => Date.parse(article.dateISO) <= Date.now());

    const anchor = articles
      .filter(article => article.dateISO.startsWith('2026') && SUBSTACK_ANCHOR_PATTERN.test(article.title))
      .sort((a, b) => Date.parse(a.dateISO) - Date.parse(b.dateISO))[0];

    const start = anchor ? Date.parse(anchor.dateISO) : Date.parse(SUBSTACK_START_FALLBACK);

    return articles
      .filter(article => Date.parse(article.dateISO) >= start)
      .sort((a, b) => Date.parse(b.dateISO) - Date.parse(a.dateISO));
  }

  function noteFromSubstack(article) {
    const content = article.content || '';
    const hasFullContent = article.hasFullContent !== undefined
      ? Boolean(article.hasFullContent)
      : plainTextLength(content) >= 200;
    return {
      slug: article.slug,
      title: article.title,
      meta: article.dateLabel || 'Mindlines',
      desc: article.description || '',
      url: article.url,
      image: article.image,
      content,
      hasFullContent,
      source: 'substack'
    };
  }

  function readingMinutes(content) {
    const text = String(content || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (!text) return 0;
    return Math.max(1, Math.round(text.split(' ').length / 220));
  }

  function visibleNotes() {
    return visibleSubstackArticles().map(article => {
      const note = noteFromSubstack(article);
      const minutes = readingMinutes(article.content);
      if (minutes) note.meta = note.meta + ' · ' + minutes + ' min read';
      return note;
    });
  }

  const findNote = slug => {
    if (!slug) return null;
    const article = visibleSubstackArticles().find(item => item.slug === slug);
    return article ? noteFromSubstack(article) : null;
  };

  function updateNav(id) {
    if (skipLink) skipLink.setAttribute('href', id === 'home' ? '#homeView' : '#page');
  }

  const BOTTOM_NAV_ITEMS = [
    { route: 'home', label: 'Home' },
    { route: 'about', label: 'Who Am I?' },
    { route: 'featured', label: 'Featured' },
    { route: 'notes', label: 'Notes' },
    { route: 'work', label: 'Work' },
    { route: 'reading', label: 'The Shelf' },
    { route: 'hello', label: 'Say Hello' }
  ];

  function bottomNavHTML(activeRoute) {
    return `
      <div class="page-nav">
        <nav class="about-closing-links" aria-label="Page navigation">
          ${BOTTOM_NAV_ITEMS.map(item => `
            <a href="${pathForRoute(item.route)}" data-route="${item.route}"${item.route === activeRoute ? ' aria-current="page"' : ''}>${item.label} <span class="closing-arrow" aria-hidden="true">↗</span></a>
          `).join('')}
        </nav>
      </div>
    `;
  }

  function detailForRoute(route) {
    const params = new URLSearchParams(window.location.search);
    if (route === 'notes') return params.get('note');
    return null;
  }

  function routeUrl(route, detail) {
    const key = route === 'notes' ? 'note' : null;
    return pathForRoute(route) + (key && detail ? '?' + key + '=' + encodeURIComponent(detail) : '');
  }

  function workVisualHTML(project) {
    const hasImage = Boolean(project.image);
    const inner = hasImage
      ? `<img src="${escapeHtml(project.image)}" alt="${escapeHtml(project.imageAlt || project.title + ' project visual')}" loading="lazy" decoding="async">`
      : `
          <span class="work-visual-index" aria-hidden="true">${escapeHtml(project.index)}</span>
          <span class="work-visual-mark" aria-hidden="true"></span>
          <span class="work-visual-label">Project visual</span>
          <span class="work-visual-note">Screenshot or mockup to be added</span>
        `;
    return `
      <figure class="work-feature-visual">
        <div class="work-visual-frame${hasImage ? ' has-image' : ''}"${hasImage ? '' : ` role="img" aria-label="${escapeHtml(project.title)} project visual placeholder"`}>
          ${inner}
        </div>
      </figure>
    `;
  }

  function renderWorkIndex() {
    return `
      <button class="page-back" type="button" data-action="back">← Back to the network</button>
      <header class="route-head work-head">
        <p class="page-kicker">04 — Selected Work</p>
        <h1 class="page-title work-page-title">Selected <em>Work</em></h1>
        <p class="page-desc">A collection of products, systems and experiments I have worked on. Each case study traces the context, the thinking and the decisions behind the work.</p>
        <p class="work-access-note">${WORK_LOCK_ICON} Case studies are password protected</p>
      </header>
      <section class="work-editorial" aria-label="Featured projects">
        ${WORK_PROJECTS.map(project => `
          <article class="work-feature work-feature--${project.layout}">
            ${project.layout === 'lead' ? workVisualHTML(project) : ''}
            <div class="work-feature-copy">
              <div class="work-feature-top">
                <span class="work-feature-index">${escapeHtml(project.index)} / 03</span>
                <span class="work-feature-category">${escapeHtml(project.category)}</span>
              </div>
              <h2 class="work-feature-title">${escapeHtml(project.title)}</h2>
              <p class="work-feature-desc">${escapeHtml(project.description)}</p>
              <p class="work-feature-note">${escapeHtml(project.note)}</p>
              <div class="work-feature-foot">
                <span class="work-lock">${WORK_LOCK_ICON} Password protected</span>
                <a class="work-feature-link" href="/work/${escapeHtml(project.slug)}">View case study <span aria-hidden="true">→</span></a>
              </div>
            </div>
            ${project.layout !== 'lead' ? workVisualHTML(project) : ''}
          </article>
        `).join('')}
      </section>
    `;
  }

  function notesListHTML() {
    const notes = visibleNotes();
    return notes.length ? notes.map(note => `
      <article class="note-item">
        <button class="note-open" type="button" data-note="${escapeHtml(note.slug)}" aria-label="Read ${escapeHtml(note.title)}">
          <span class="note-meta">${escapeHtml(note.meta)}</span>
          <span class="note-title">${escapeHtml(note.title)}</span>
          ${note.desc ? `<span class="note-desc">${escapeHtml(note.desc)}</span>` : ''}
          <span class="note-action">Read note <span aria-hidden="true">→</span></span>
        </button>
      </article>
    `).join('') : (notesReady
      ? '<p class="notes-empty">New writing from Mindlines is on its way.</p>'
      : '<p class="notes-empty" role="status">Loading notes…</p>');
  }

  function renderNotesIndex() {
    return `
      <button class="page-back" type="button" data-action="back">← Back to the network</button>
      <header class="route-head">
        <p class="page-kicker">03 — Writings</p>
        <h1 class="page-title">Notes &amp; Reflections</h1>
        <p class="page-desc">Essays and reflections from Mindlines, on books, ideas, history, curiosity, and lived experience.</p>
        <div class="notes-refresh">
          <button class="notes-refresh-toggle" type="button" id="notesRefreshToggle" aria-expanded="false" aria-controls="notesRefreshPanel">Refresh Notes</button>
          <div class="notes-refresh-panel" id="notesRefreshPanel" hidden>
            <form class="notes-refresh-form" id="notesRefreshForm">
              <label class="case-field-label" for="notesRefreshPassword">Password</label>
              <div class="case-password-field">
                <input id="notesRefreshPassword" name="password" type="password" autocomplete="current-password" required maxlength="1024">
              </div>
              <div class="notes-refresh-actions">
                <button class="notes-refresh-submit" id="notesRefreshSubmit" type="submit"><span class="notes-refresh-spinner" aria-hidden="true"></span><span class="notes-refresh-submit-label">Refresh</span></button>
                <button class="notes-refresh-cancel" id="notesRefreshCancel" type="button">Cancel</button>
              </div>
              <p class="notes-refresh-status" id="notesRefreshStatus" role="status" aria-live="polite"></p>
            </form>
          </div>
        </div>
      </header>
      <div class="notes-list">
        ${notesListHTML()}
      </div>
    `;
  }

  function renderNoteDetail(note) {
    return `
      <button class="page-back" type="button" data-action="all-notes">← All notes</button>
      <article class="article-page">
        <header class="route-head">
          <p class="page-kicker">${escapeHtml(note.meta)}</p>
          <h1 class="page-title article-title">${escapeHtml(note.title)}</h1>
        </header>
        ${note.desc ? `<p class="article-lede">${escapeHtml(note.desc)}</p>` : ''}
        <div class="article-rule" aria-hidden="true"></div>
        <div class="article-body" id="articleBody"></div>
        <div class="article-end">
          <a class="article-source" href="${escapeHtml(safeExternalUrl(note.url) || 'https://mindlines.substack.com')}" target="_blank" rel="noopener noreferrer">Read on Mindlines <span aria-hidden="true">↗</span></a>
          <button type="button" data-action="all-notes">Back to all notes <span aria-hidden="true">↗</span></button>
        </div>
      </article>
    `;
  }

  const ARTICLE_ALLOWED_TAGS = [
    'P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'LI',
    'B', 'STRONG', 'EM', 'I', 'U', 'S', 'BR', 'HR', 'BLOCKQUOTE',
    'A', 'IMG', 'FIGURE', 'FIGCAPTION', 'SPAN', 'PRE', 'CODE',
    'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD', 'SUP', 'SUB', 'VIDEO',
    'AUDIO'
  ];

  const ARTICLE_REMOVE_SELECTOR = [
    'script', 'style', 'iframe', 'object', 'embed', 'form', 'input',
    'button', 'textarea', 'select', 'link', 'meta', 'source', 'svg',
    '[class*="subscription-widget"]', '[class*="subscribe-widget"]',
    '[class*="paywall"]', '[class*="post-cta"]', '.twitter-embed',
    '.image-link-expand', '[class*="share"]'
  ].join(',');

  const SAFE_LINK_PROTOCOLS = ['http:', 'https:', 'mailto:', 'tel:'];
  const SAFE_MEDIA_PROTOCOLS = ['http:', 'https:'];

  /* Resolve a URL from article content and return it only if its final,
     browser-normalised protocol is allowed. Returns '' otherwise. */
  function safeArticleUrl(value, protocols) {
    const raw = String(value || '').trim();
    if (!raw) return '';
    if (raw.startsWith('#')) return protocols === SAFE_LINK_PROTOCOLS ? raw : '';
    let url;
    try {
      url = new URL(raw, 'https://mindlines.substack.com');
    } catch (err) {
      return '';
    }
    return protocols.includes(url.protocol) ? url.href : '';
  }

  function safeExternalUrl(value) {
    return safeArticleUrl(value, SAFE_MEDIA_PROTOCOLS);
  }

  function sanitizeArticleHtml(raw) {
    if (!raw) return '';
    const doc = new DOMParser().parseFromString('<div id="articleRoot">' + raw + '</div>', 'text/html');
    const root = doc.getElementById('articleRoot');
    if (!root) return '';

    root.querySelectorAll(ARTICLE_REMOVE_SELECTOR).forEach(el => el.remove());

    /* Substack wraps images in links to the full-size file; unwrap them so
       they don't become empty, unlabelled links. */
    root.querySelectorAll('a').forEach(el => {
      if (!el.textContent.trim() && el.querySelector('img')) {
        el.replaceWith.apply(el, Array.from(el.childNodes));
      }
    });

    root.querySelectorAll('.pullquote').forEach(el => {
      const quote = doc.createElement('blockquote');
      quote.append.apply(quote, Array.from(el.childNodes));
      el.replaceWith(quote);
    });

    root.querySelectorAll('*').forEach(el => {
      if (!ARTICLE_ALLOWED_TAGS.includes(el.tagName)) {
        el.replaceWith.apply(el, Array.from(el.childNodes));
      }
    });

    root.querySelectorAll('*').forEach(el => {
      Array.from(el.attributes).forEach(attr => {
        const name = attr.name.toLowerCase();
        if (name.startsWith('on') || name === 'style' || name === 'class' || name === 'id' ||
          name === 'srcset' || name === 'sizes' || name === 'data-attrs' ||
          name === 'fetchpriority' || name === 'loading' || name === 'poster' ||
          name === 'action' || name === 'formaction' || name === 'xlink:href') {
          el.removeAttribute(attr.name);
        }
      });

      if (el.hasAttribute('href')) {
        const href = safeArticleUrl(el.getAttribute('href'), SAFE_LINK_PROTOCOLS);
        if (!href || el.tagName !== 'A') {
          el.removeAttribute('href');
        } else {
          el.setAttribute('href', href);
          if (!href.startsWith('#')) {
            el.setAttribute('target', '_blank');
            el.setAttribute('rel', 'noopener noreferrer');
          }
        }
      }

      if (el.hasAttribute('src')) {
        const src = safeArticleUrl(el.getAttribute('src'), SAFE_MEDIA_PROTOCOLS);
        if (src) el.setAttribute('src', src);
        else el.removeAttribute('src');
      }

      if (el.tagName === 'IMG') {
        if (!el.hasAttribute('alt')) el.setAttribute('alt', '');
        el.setAttribute('loading', 'lazy');
        el.setAttribute('decoding', 'async');
      }

      if (el.tagName === 'VIDEO' || el.tagName === 'AUDIO') {
        el.setAttribute('controls', '');
      }
    });

    root.querySelectorAll('p,h1,h2,h3,h4,h5,h6').forEach(el => {
      if (!el.textContent.trim() && !el.querySelector('img,video,audio')) el.remove();
    });

    return root.innerHTML;
  }

  function initNoteDetail(note) {
    const body = document.getElementById('articleBody');
    if (!body) return;

    const contentHtml = note && note.content ? sanitizeArticleHtml(note.content) : '';
    body.innerHTML = contentHtml;

    /* Some Substack CDN resizes 404. Fall back to the original image the
       CDN URL wraps, and hide the image if that fails too. */
    body.querySelectorAll('img').forEach(img => {
      img.addEventListener('error', function onArticleImageError() {
        const match = img.src.match(/^https:\/\/substackcdn\.com\/image\/fetch\/[^/]*\/(https%3A%2F%2F.+)$/i);
        const original = match ? safeExternalUrl(decodeURIComponent(match[1])) : '';
        if (original && img.src !== original) {
          img.src = original;
          return;
        }
        img.removeEventListener('error', onArticleImageError);
        const figure = img.closest('figure');
        (figure || img).hidden = true;
      });
    });

    if (!note || !note.hasFullContent || !contentHtml.trim()) {
      const url = (note && safeExternalUrl(note.url)) || 'https://mindlines.substack.com';
      body.insertAdjacentHTML('beforeend',
        `<p class="article-fallback">Only an excerpt of this article is available here. <a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">Read the full article on Mindlines <span aria-hidden="true">↗</span></a>.</p>`);
    }
  }

  function renderFeaturedPage() {
    return `
      <button class="page-back" type="button" data-action="back">← Back to the network</button>
      <header class="route-head featured-head">
        <p class="page-kicker">02 — Featured</p>
        <h1 class="page-title">In conversation &amp; in print.</h1>
        <p class="page-desc">Interviews, profiles, and features that trace the work behind Stylebitt and the ideas that shape it.</p>
      </header>
      <section class="featured-section" aria-labelledby="featuredVideoHeading">
        <div class="featured-section-head">
          <h2 id="featuredVideoHeading">Video &amp; Podcast</h2>
          <span class="featured-count" aria-hidden="true">${String(FEATURED_VIDEOS.length).padStart(2, '0')}</span>
        </div>
        <div class="featured-video-grid">
          ${FEATURED_VIDEOS.map(video => `
            <article class="featured-video-card">
              <div class="featured-video-frame">
                <button class="featured-video-play" type="button" data-video-id="${escapeHtml(video.id)}" data-video-title="${escapeHtml(video.title)}" aria-label="Play ${escapeHtml(video.title)}">
                  <img src="https://i.ytimg.com/vi/${escapeHtml(video.id)}/maxresdefault.jpg" alt="" loading="lazy" decoding="async">
                  <span class="featured-video-overlay" aria-hidden="true">
                    <span class="featured-video-play-icon"></span>
                    <span class="featured-video-play-label">Play video</span>
                  </span>
                </button>
              </div>
              <div class="featured-video-copy">
                <p class="featured-video-meta">${escapeHtml(video.meta)}</p>
                <h3 class="featured-video-title">${escapeHtml(video.title)}</h3>
                <a class="featured-external-link" href="https://youtu.be/${escapeHtml(video.id)}" target="_blank" rel="noopener noreferrer">Watch on YouTube <span aria-hidden="true">↗</span></a>
              </div>
            </article>
          `).join('')}
        </div>
      </section>
      <section class="featured-section" aria-labelledby="featuredWrittenHeading">
        <div class="featured-section-head">
          <h2 id="featuredWrittenHeading">Written Features</h2>
          <span class="featured-count" aria-hidden="true">${String(FEATURED_WRITTEN.length).padStart(2, '0')}</span>
        </div>
        <div class="featured-written-list">
          ${FEATURED_WRITTEN.map(feature => `
            <article class="featured-written-item">
              <a class="featured-written-link" href="${escapeHtml(feature.url)}" target="_blank" rel="noopener noreferrer">
                <span class="featured-written-media${feature.logo ? ' is-logo' : ''}">
                  <img src="${escapeHtml(feature.image)}" alt="${escapeHtml(feature.imageAlt)}" loading="lazy" decoding="async">
                </span>
                <span class="featured-written-copy">
                  <span class="featured-written-meta">${escapeHtml(feature.publication)} · ${escapeHtml(feature.date)}</span>
                  <span class="featured-written-title">${escapeHtml(feature.title)}</span>
                  <span class="featured-external-link">Read feature <span aria-hidden="true">↗</span></span>
                </span>
              </a>
            </article>
          `).join('')}
        </div>
      </section>
    `;
  }

  function initFeaturedPage() {
    pageInner.querySelectorAll('.featured-video-play').forEach(button => {
      button.addEventListener('click', () => {
        const frame = button.closest('.featured-video-frame');
        const id = button.dataset.videoId;
        const title = button.dataset.videoTitle || 'Video';
        if (!frame || !id) return;
        frame.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0" title="${escapeHtml(title)}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>`;
      }, { once: true });
    });
  }

  function renderShelfPage() {
    return `
      <button class="page-back" type="button" data-action="back">← Back to the network</button>
      <header class="reading-header route-head">
        <p class="page-kicker">05 — Library</p>
        <h1 class="page-title">The Shelf.</h1>
        <p class="page-desc">Books that shaped how I think about craft, systems, and cognition. Currently reading and selected library additions.</p>
      </header>
      <section id="currentSection" class="current-reading" aria-label="Currently reading"></section>
      <section class="shelf-section">
        <div class="reading-section-header">
          <h2>Read</h2>
          <button class="add-btn" id="openAddModal" type="button">+ Add a book</button>
        </div>
        <div class="book-grid" id="readGrid"></div>
      </section>
      <section class="shelf-section">
        <div class="reading-section-header">
          <h2>Want to Read</h2>
        </div>
        <div class="book-grid" id="wantGrid"></div>
      </section>
    `;
  }

  function renderNotFoundPage() {
    return `
      <button class="page-back" type="button" data-action="back">← Back to the network</button>
      <header class="route-head">
        <p class="page-kicker">404 — Not found</p>
        <h1 class="page-title">Nothing connects here.</h1>
        <p class="page-desc">This page doesn’t exist, or it has moved. Choose a destination below, or head back to the network.</p>
      </header>
    `;
  }

  function renderHelloPage() {
    return `
      <button class="page-back" type="button" data-action="back">← Back to the network</button>
      <div class="hello-layout">
        <div class="hello-copy">
          <p class="page-kicker">06 — Contact</p>
          <h1 class="page-title">Say Hello.</h1>
          <p class="page-desc">For collaborations, questions, or just a good conversation, send a note. I read everything that arrives with care.</p>
          <a class="hello-email" href="mailto:hello@ibrahimgana.com">hello@ibrahimgana.com <span aria-hidden="true">↗</span></a>
        </div>
        <form class="hello-form" id="helloForm">
          <div class="form-group">
            <label for="helloName">Name</label>
            <input id="helloName" name="name" type="text" autocomplete="name" required>
          </div>
          <div class="form-group">
            <label for="helloEmail">Email</label>
            <input id="helloEmail" name="email" type="email" autocomplete="email" required>
          </div>
          <div class="form-group">
            <label for="helloMessage">Message</label>
            <textarea id="helloMessage" name="message" rows="5" required></textarea>
          </div>
          <button class="form-submit" type="submit">Open email draft <span aria-hidden="true">↗</span></button>
        </form>
      </div>
    `;
  }

  function initHelloForm() {
    const form = document.getElementById('helloForm');
    if (!form) return;
    form.addEventListener('submit', event => {
      event.preventDefault();
      const name = document.getElementById('helloName').value.trim();
      const email = document.getElementById('helloEmail').value.trim();
      const message = document.getElementById('helloMessage').value.trim();
      const subject = 'Hello from ' + (name || 'your site');
      const body = message + (name || email ? '\n\n— ' + name + (email ? ' (' + email + ')' : '') : '');
      window.location.href = 'mailto:hello@ibrahimgana.com?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
    });
  }

  function mergeArticleLists(...lists) {
    const bySlug = new Map();
    lists.forEach(list => {
      (Array.isArray(list) ? list : []).forEach(article => {
        if (article && article.slug) bySlug.set(article.slug, article);
      });
    });
    return Array.from(bySlug.values());
  }

  function setArticles() {
    SUBSTACK_ARTICLES = mergeArticleLists(bundledArticles, remoteArticles);
  }

  /* Re-render the Notes view after new article data arrives, without
     moving focus or adding a history entry. */
  function refreshNotesView() {
    if (currentRoute !== 'notes') return;
    const detail = detailForRoute('notes');
    const showingDetail = Boolean(pageInner.querySelector('.article-page'));
    if (detail && !showingDetail && findNote(detail)) {
      renderRoute('notes', { push: false, detail, quiet: true });
      return;
    }
    const list = pageInner.querySelector('.notes-list');
    if (list) list.innerHTML = notesListHTML();
  }

  function loadBundledNotes() {
    return new Promise(resolve => {
      const script = document.createElement('script');
      script.src = APP_BASE + 'substack-articles.js';
      script.async = true;
      script.onload = () => {
        bundledArticles = Array.isArray(window.SUBSTACK_ARTICLES) ? window.SUBSTACK_ARTICLES : [];
        resolve();
      };
      script.onerror = () => resolve();
      document.head.appendChild(script);
    });
  }

  async function loadRemoteNotes() {
    const generation = notesSnapshotGeneration;
    try {
      const response = await fetch(APP_BASE + 'api/notes', { headers: { Accept: 'application/json' } });
      if (!response.ok) return;
      const data = await response.json();
      if (generation !== notesSnapshotGeneration) return;
      if (Array.isArray(data.articles) && data.articles.length) remoteArticles = data.articles;
    } catch (error) {
      /* keep the bundled snapshot */
    }
  }

  function ensureNotes() {
    if (notesLoad) return notesLoad;
    const step = promise => promise.then(() => { setArticles(); refreshNotesView(); });
    notesLoad = Promise.all([step(loadBundledNotes()), step(loadRemoteNotes())]).then(() => {
      notesReady = true;
      if (!SUBSTACK_ARTICLES.length) {
        console.warn('No Substack articles loaded. Run "node sync-substack.js" to fetch ' + SUBSTACK_FEED_URL);
      }
      refreshNotesView();
    });
    return notesLoad;
  }

  function initNotesPage() {
    const toggle = document.getElementById('notesRefreshToggle');
    const panel = document.getElementById('notesRefreshPanel');
    const form = document.getElementById('notesRefreshForm');
    const input = document.getElementById('notesRefreshPassword');
    const submit = document.getElementById('notesRefreshSubmit');
    const submitLabel = submit ? submit.querySelector('.notes-refresh-submit-label') : null;
    const cancel = document.getElementById('notesRefreshCancel');
    const status = document.getElementById('notesRefreshStatus');
    if (!toggle || !panel || !form || !input || !submit || !status) return;

    const setStatus = (message, type) => {
      status.textContent = message;
      status.classList.toggle('is-error', type === 'error');
      status.classList.toggle('is-success', type === 'success');
    };
    const setLoading = loading => {
      submit.disabled = loading;
      input.disabled = loading;
      submit.classList.toggle('is-loading', loading);
      if (submitLabel) submitLabel.textContent = loading ? 'Refreshing…' : 'Refresh';
    };
    const close = () => {
      panel.hidden = true;
      toggle.setAttribute('aria-expanded', 'false');
      setStatus('', '');
    };
    const open = () => {
      panel.hidden = false;
      toggle.setAttribute('aria-expanded', 'true');
      setStatus('', '');
      input.focus();
    };

    toggle.addEventListener('click', () => {
      if (panel.hidden) open();
      else close();
    });
    if (cancel) cancel.addEventListener('click', close);
    input.addEventListener('input', () => {
      if (status.textContent) setStatus('', '');
    });

    form.addEventListener('submit', async event => {
      event.preventDefault();
      const password = input.value;
      if (!password) {
        setStatus('Enter the password.', 'error');
        input.focus();
        return;
      }

      setLoading(true);
      setStatus('Refreshing notes…', '');
      try {
        const response = await fetch('/api/refresh-notes', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Accept: 'application/json'
          },
          body: new URLSearchParams({ password }).toString()
        });
        let data = null;
        try {
          data = await response.json();
        } catch (error) {
          data = null;
        }

        if (!response.ok || !data || !data.ok) {
          setStatus((data && data.error) || 'Could not refresh notes. Try again.', 'error');
          return;
        }

        if (Array.isArray(data.articles)) {
          remoteArticles = data.articles;
          notesSnapshotGeneration += 1;
          setArticles();
        }
        const list = pageInner.querySelector('.notes-list');
        if (list) list.innerHTML = notesListHTML();
        input.value = '';

        const added = Number(data.added) || 0;
        if (added > 0) {
          setStatus('Notes refreshed. ' + added + ' new ' + (added === 1 ? 'article' : 'articles') + ' added.', 'success');
        } else {
          setStatus('Notes are already up to date.', 'success');
        }
      } catch (error) {
        setStatus('Could not reach the server. Check your connection and try again.', 'error');
      } finally {
        setLoading(false);
      }
    });
  }

  function renderRoute(id, options = {}) {
    const route = ROUTES[id] ? id : 'home';
    const detail = options.detail || null;
    const isHome = route === 'home';
    const previous = currentRoute;

    if (!options.initial) {
      if (options.replace) {
        history.replaceState({ route, detail }, '', routeUrl(route, detail));
      } else if (options.push !== false) {
        history.pushState({ route, detail }, '', routeUrl(route, detail));
      }
    }

    currentRoute = route;

    document.body.classList.toggle('page-open', !isHome);
    if (homeView) homeView.hidden = !isHome;
    if (page) page.hidden = isHome;
    if (page) page.dataset.current = route;
    updateNav(route);

    if (isHome) {
      if (page) {
        page.classList.remove('is-open');
        page.classList.remove('about-mode', 'reading-mode', 'work-mode', 'notes-mode', 'featured-mode', 'hello-mode', 'notfound-mode');
      }
      pageInner.innerHTML = '';
      aboutRail = null;
      setActive(null);
      closeModals();
      document.title = PAGE_TITLES.home;
      window.scrollTo(0, 0);
      if (previous && previous !== 'home') homeView.focus({ preventScroll: true });
      requestAnimationFrame(() => { resize(); layoutHomeMenu(); });
      return;
    }

    closeModals();
    setActive(null);
    if (route !== 'about') aboutRail = null;

    page.classList.remove('is-open');
    page.classList.toggle('about-mode', route === 'about');
    page.classList.toggle('reading-mode', route === 'reading');
    page.classList.toggle('work-mode', route === 'work');
    page.classList.toggle('notes-mode', route === 'notes');
    page.classList.toggle('featured-mode', route === 'featured');
    page.classList.toggle('hello-mode', route === 'hello');
    page.classList.toggle('notfound-mode', route === 'notfound');

    let note = null;
    if (route === 'notes') note = findNote(detail);

    let title = PAGE_TITLES[route];
    if (note) title = note.title + ' — Ibrahim Gana';
    document.title = title;

    if (route === 'about') {
      pageInner.innerHTML = renderAboutPage();
    } else if (route === 'work') {
      pageInner.innerHTML = renderWorkIndex();
    } else if (route === 'notes') {
      pageInner.innerHTML = note ? renderNoteDetail(note) : renderNotesIndex();
    } else if (route === 'featured') {
      pageInner.innerHTML = renderFeaturedPage();
    } else if (route === 'reading') {
      pageInner.innerHTML = renderShelfPage();
    } else if (route === 'hello') {
      pageInner.innerHTML = renderHelloPage();
    } else if (route === 'notfound') {
      pageInner.innerHTML = renderNotFoundPage();
    }
    pageInner.insertAdjacentHTML('beforeend', bottomNavHTML(route));

    if (!options.quiet) window.scrollTo(0, 0);
    if (route === 'about') initAboutPage();
    if (route === 'reading') renderBooks();
    if (route === 'featured') initFeaturedPage();
    if (route === 'hello') initHelloForm();
    if (route === 'notes' && note) initNoteDetail(note);
    if (route === 'notes' && !note) initNotesPage();
    if (route === 'notes') ensureNotes();

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (currentRoute !== route) return;
        page.classList.add('is-open');
        if (route === 'about') updateAboutRail();
      });
    });

    if (!options.initial && !options.quiet) {
      setTimeout(() => {
        if (currentRoute === route && page) page.focus({ preventScroll: true });
      }, RM ? 0 : 60);
    }
  }

  function navigate(id, options = {}) {
    const route = ROUTES[id] ? id : 'home';
    if (route === currentRoute && !options.detail && !detailForRoute(route)) {
      window.scrollTo({ top: 0, behavior: RM ? 'auto' : 'smooth' });
      return;
    }
    renderRoute(route, options);
  }

  window.goToPage = function (id) { navigate(id); };
  window.openNote = function (slug) { navigate('notes', { detail: slug }); };
  window.closeNoteDetail = function () { navigate('notes'); };
  window.goBack = function () { if (currentRoute !== 'home') navigate('home'); };

  pageInner.addEventListener('click', event => {
    const action = event.target.closest('[data-action]');
    if (action) {
      if (action.dataset.action === 'back') goBack();
      else if (action.dataset.action === 'all-notes') closeNoteDetail();
      return;
    }
    const noteButton = event.target.closest('[data-note]');
    if (noteButton) {
      openNote(noteButton.dataset.note);
      return;
    }
    const link = event.target.closest('.page-nav a[data-route]');
    if (!link) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(link.dataset.route);
  });

  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    if (openModal) {
      event.preventDefault();
      closeModals();
      return;
    }
    const target = event.target;
    if (target && target.closest && target.closest('input, textarea, select, [contenteditable="true"]')) return;
    if (currentRoute && currentRoute !== 'home') goBack();
  });

  window.addEventListener('popstate', () => {
    const route = routeFromPath(window.location.pathname);
    renderRoute(route, { push: false, detail: detailForRoute(route) });
  });

  /* ══════════════════════════════════════════════════
     READING PAGE LOGIC
     ══════════════════════════════════════════════════ */
  const FALLBACK_COVER = 'https://images.unsplash.com/photo-1544947950-fa07a98d237f?q=80&w=400&auto=format&fit=crop';
  let openModal = null;
  let modalReturnFocus = null;

  const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  function showModal(modal) {
    if (!modal) return;
    if (openModal && openModal !== modal) openModal.classList.remove('active');
    modalReturnFocus = openModal ? modalReturnFocus : document.activeElement;
    openModal = modal;
    modal.inert = false;
    modal.setAttribute('aria-hidden', 'false');
    modal.classList.add('active');
    const first = modal.querySelector('input, select, textarea') || modal.querySelector(FOCUSABLE);
    if (first) first.focus({ preventScroll: true });
  }

  window.closeModals = () => {
    document.querySelectorAll('.modal-overlay').forEach(m => {
      m.classList.remove('active');
      m.inert = true;
      m.setAttribute('aria-hidden', 'true');
    });
    const wasOpen = openModal;
    openModal = null;
    if (wasOpen && modalReturnFocus && document.contains(modalReturnFocus)) {
      modalReturnFocus.focus({ preventScroll: true });
    }
    modalReturnFocus = null;
  };

  /* Keep keyboard focus inside the open dialog. */
  document.addEventListener('keydown', event => {
    if (event.key !== 'Tab' || !openModal) return;
    const items = Array.from(openModal.querySelectorAll(FOCUSABLE)).filter(el => el.offsetParent !== null);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && (document.activeElement === first || !openModal.contains(document.activeElement))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (document.activeElement === last || !openModal.contains(document.activeElement))) {
      event.preventDefault();
      first.focus();
    }
  });

  window.openDetail = (id) => {
    const book = books.find(b => b.id === id);
    if (!book) return;
    document.getElementById('modalCover').src = safeExternalUrl(book.cover) || FALLBACK_COVER;
    document.getElementById('modalTitle').textContent = book.title;
    document.getElementById('modalAuthor').textContent = book.author;
    const takeawayEl = document.getElementById('modalTakeaway');
    if (takeawayEl) {
      takeawayEl.textContent = book.takeaway || 'A book from my reading collection. Eventually, everything connects.';
    }
    showModal(document.getElementById('detailModal'));
  };

  document.querySelectorAll('.modal-overlay').forEach(modal => {
    modal.inert = true;
    modal.setAttribute('aria-hidden', 'true');
    modal.addEventListener('click', (e) => { if (e.target === modal) closeModals(); });
  });

  document.querySelectorAll('.modal-close').forEach(button => {
    button.addEventListener('click', () => closeModals());
  });

  /* Broken cover images fall back to a neutral placeholder. Image errors
     don't bubble, so listen in the capture phase. */
  document.addEventListener('error', event => {
    const img = event.target;
    if (!img || img.tagName !== 'IMG' || !img.closest('.book-card, .current-cover, .detail-cover')) return;
    if (img.src !== FALLBACK_COVER) img.src = FALLBACK_COVER;
  }, true);

  document.addEventListener('click', (e) => {
    if (e.target.closest('#openAddModal')) {
      showModal(document.getElementById('addModal'));
      return;
    }
    const card = e.target.closest('[data-book]');
    if (card) openDetail(card.dataset.book);
  });

  document.getElementById('addBookForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const title = document.getElementById('inputTitle').value.trim();
    const author = document.getElementById('inputAuthor').value.trim();
    const cover = safeExternalUrl(document.getElementById('inputCover').value) || FALLBACK_COVER;
    const status = document.getElementById('inputStatus').value;
    books.push({ id: Date.now().toString(), title, author, cover, status });
    saveBooks();
    renderBooks();
    e.target.reset();
    closeModals();
  });

  function renderBooks() {
    const currentBook = books.find(b => b.status === 'reading');
    const currentSection = document.getElementById('currentSection');

    if (currentSection) {
      if (currentBook) {
        const progress = clamp(Math.round(Number(currentBook.progress) || 0), 0, 100);
        currentSection.style.display = 'flex';
        currentSection.innerHTML = `
          <button class="current-cover" type="button" data-book="${escapeHtml(currentBook.id)}" aria-label="${escapeHtml(currentBook.title)} — view details">
            <img src="${escapeHtml(safeExternalUrl(currentBook.cover) || FALLBACK_COVER)}" alt="">
          </button>
          <div class="current-details">
            <span class="status-badge">Currently Reading</span>
            <h2 class="current-title">${escapeHtml(currentBook.title)}</h2>
            <p class="current-author">${escapeHtml(currentBook.author)}</p>
            ${progress ? `
            <div class="progress-container">
              <div class="progress-label"><span>Progress</span><span>${progress}%</span></div>
              <div class="progress-track"><div class="progress-fill" style="width: ${progress}%"></div></div>
            </div>` : ''}
          </div>
        `;
      } else {
        currentSection.style.display = 'none';
        currentSection.innerHTML = '';
      }
    }

    const bookCard = book => `
      <button class="book-card" type="button" data-book="${escapeHtml(book.id)}">
        <span class="book-card-cover">
          <img src="${escapeHtml(safeExternalUrl(book.cover) || FALLBACK_COVER)}" alt="">
        </span>
        <span class="book-card-title">${escapeHtml(book.title)}</span>
        <span class="book-card-author">${escapeHtml(book.author)}</span>
      </button>
    `;

    const readGrid = document.getElementById('readGrid');
    if (readGrid) {
      const readBooks = books.filter(b => b.status === 'read');
      readGrid.innerHTML = readBooks.length
        ? readBooks.map(bookCard).join('')
        : '<p class="shelf-empty">No books marked as read yet.</p>';
    }

    const wantGrid = document.getElementById('wantGrid');
    if (wantGrid) {
      const wantBooks = books.filter(b => b.status === 'want');
      wantGrid.innerHTML = wantBooks.length
        ? wantBooks.map(bookCard).join('')
        : '<p class="shelf-empty">Nothing queued yet. The next book will find its way here.</p>';
    }
  }

  /* ══════════════════════════════════════════════════
     BOOT
     ══════════════════════════════════════════════════ */
  function resolveInitialRoute() {
    try {
      const redirect = sessionStorage.getItem('spa:redirect');
      if (redirect) {
        sessionStorage.removeItem('spa:redirect');
        const target = new URL(redirect, window.location.origin);
        window.history.replaceState(null, '', target.pathname + target.search + target.hash);
      }
    } catch (err) { /* ignore unavailable session storage */ }

    if (LEGACY_HASHES[window.location.hash]) {
      const id = LEGACY_HASHES[window.location.hash];
      window.history.replaceState(null, '', pathForRoute(id));
      return id;
    }

    return routeFromPath(window.location.pathname);
  }

  buildLabels(); buildHomeMenu(); resize();
  if ('ResizeObserver' in window) new ResizeObserver(() => resize()).observe(stage);
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 150));

  const initialRoute = resolveInitialRoute();
  renderRoute(initialRoute, { initial: true, detail: detailForRoute(initialRoute) });

  startLoader();
  requestAnimationFrame(loop);
})();
