'use strict';

const crypto = require('crypto');

const PROJECTS = {
  ubec: {
    slug: 'ubec',
    index: '01',
    name: 'UBEC',
    category: 'Digital product · System',
    lede: 'A digital product and system built for UBEC. The full case study is being written.'
  },
  syteboxx: {
    slug: 'syteboxx',
    index: '02',
    name: 'Syteboxx',
    category: 'Construction management system',
    lede: 'A construction management system. The full case study is being written.'
  },
  orbit: {
    slug: 'orbit',
    index: '03',
    name: 'Orbit',
    category: 'Internal workspace · TRI AI',
    lede: 'An internal digital workspace and navigation layer for TRI AI that brings Google Workspace tools, documents, activities and workflows into a more discoverable, organised experience.'
  }
};

const CASE_SECTIONS = [
  {
    id: 'overview',
    num: '01',
    title: 'Project overview',
    placeholder: 'A concise introduction to the project, what it is, who it serves and why it matters.'
  },
  {
    id: 'problem',
    num: '02',
    title: 'The problem',
    placeholder: 'The problem, need or opportunity that prompted the work.'
  },
  {
    id: 'context',
    num: '03',
    title: 'Context and background',
    placeholder: 'The organisational, technical and human context around the project.'
  },
  {
    id: 'role',
    num: '04',
    title: 'My role',
    placeholder: 'My responsibilities, collaborators and the boundaries of my contribution.'
  },
  {
    id: 'approach',
    num: '05',
    title: 'The approach',
    placeholder: 'How the work was framed and approached, from first principles to delivery.'
  },
  {
    id: 'research',
    num: '06',
    title: 'Research and thinking',
    placeholder: 'Research, interviews, observations and the thinking that shaped decisions.'
  },
  {
    id: 'design',
    num: '07',
    title: 'Design and implementation',
    placeholder: 'Design decisions, systems, prototypes and implementation details.'
  },
  {
    id: 'features',
    num: '08',
    title: 'Key features',
    placeholder: 'The parts of the product or system that matter most, and why.'
  },
  {
    id: 'challenges',
    num: '09',
    title: 'Challenges and decisions',
    placeholder: 'Trade-offs, constraints, challenges and the decisions made along the way.'
  },
  {
    id: 'outcomes',
    num: '10',
    title: 'Outcomes and learnings',
    placeholder: 'What changed, what was learned and what I would carry forward.'
  },
  {
    id: 'visuals',
    num: '11',
    title: 'Project visuals and screenshots',
    placeholder: 'Screenshots, mockups and artefacts will be added here.'
  }
];

const NAV_ITEMS = [
  { path: '/', label: 'Home' },
  { path: '/who-am-i', label: 'Who Am I?' },
  { path: '/featured', label: 'Featured' },
  { path: '/notes', label: 'Notes' },
  { path: '/work', label: 'Work' },
  { path: '/the-shelf', label: 'The Shelf' },
  { path: '/say-hello', label: 'Say Hello' }
];

const COOKIE_PREFIX = 'work_session_';
const DEFAULT_TTL_SECONDS = 30 * 60;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 10;
const MAX_PASSWORD_LENGTH = 1024;
const MAX_BODY_BYTES = 16 * 1024;

const attemptBuckets = new Map();

const escapeHtml = value => String(value).replace(/[&<>"']/g, character => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[character]));

const lockIcon = `<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3.2" y="7" width="9.6" height="6.6" rx="1.1"></rect><path d="M5.6 7V5.3a2.4 2.4 0 0 1 4.8 0V7"></path></svg>`;

function sessionTtlSeconds() {
  const configured = Number(process.env.WORK_SESSION_TTL_SECONDS);
  if (!Number.isFinite(configured) || configured < 60) return DEFAULT_TTL_SECONDS;
  return Math.min(Math.floor(configured), 24 * 60 * 60);
}

function sessionSecret() {
  const secret = process.env.WORK_SESSION_SECRET || '';
  return secret.length >= 32 ? secret : '';
}

function passwordHashFor(project) {
  return process.env['WORK_PASSWORD_HASH_' + project.toUpperCase()] || '';
}

function isConfigured(project) {
  return Boolean(sessionSecret() && passwordHashFor(project));
}

function sign(value, secret) {
  return crypto.createHmac('sha256', secret).update(value).digest('base64url');
}

function createSessionToken(project) {
  const secret = sessionSecret();
  const payload = Buffer.from(JSON.stringify({
    project,
    issuedAt: Date.now(),
    expiresAt: Date.now() + sessionTtlSeconds() * 1000
  })).toString('base64url');
  return payload + '.' + sign(payload, secret);
}

function verifySessionToken(token, project) {
  if (!token || typeof token !== 'string') return false;
  const secret = sessionSecret();
  if (!secret) return false;

  const parts = token.split('.');
  if (parts.length !== 2) return false;

  const [payload, signature] = parts;
  const expected = sign(payload, secret);
  const providedBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);

  if (providedBuffer.length !== expectedBuffer.length) return false;
  if (!crypto.timingSafeEqual(providedBuffer, expectedBuffer)) return false;

  let data;
  try {
    data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch (error) {
    return false;
  }

  if (!data || data.project !== project) return false;
  if (!Number.isFinite(data.expiresAt) || data.expiresAt <= Date.now()) return false;
  return true;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;

  const N = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  if (!Number.isInteger(N) || N < 1024 || N > 1048576) return false;
  if (!Number.isInteger(r) || r < 1 || r > 32) return false;
  if (!Number.isInteger(p) || p < 1 || p > 16) return false;

  let salt;
  let expected;
  try {
    salt = Buffer.from(parts[4], 'base64url');
    expected = Buffer.from(parts[5], 'base64url');
  } catch (error) {
    return false;
  }

  if (salt.length < 16 || salt.length > 64) return false;
  if (expected.length < 32 || expected.length > 128) return false;

  let derived;
  try {
    derived = crypto.scryptSync(password, salt, expected.length, {
      N,
      r,
      p,
      maxmem: 128 * 1024 * 1024
    });
  } catch (error) {
    return false;
  }

  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function parseCookies(header) {
  const cookies = Object.create(null);
  if (!header) return cookies;
  String(header).split(';').forEach(part => {
    const separator = part.indexOf('=');
    if (separator < 0) return;
    const name = part.slice(0, separator).trim();
    if (!name) return;
    const rawValue = part.slice(separator + 1).trim();
    try {
      cookies[name] = decodeURIComponent(rawValue);
    } catch (error) {
      cookies[name] = rawValue;
    }
  });
  return cookies;
}

function isSecureRequest(req) {
  return Boolean(process.env.VERCEL) ||
    process.env.NODE_ENV === 'production' ||
    req.headers['x-forwarded-proto'] === 'https';
}

function sessionCookie(project, token, maxAge, secure) {
  return COOKIE_PREFIX + project + '=' + token +
    '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + maxAge +
    (secure ? '; Secure' : '');
}

function clearSessionCookie(project, secure) {
  return COOKIE_PREFIX + project + '=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0' +
    (secure ? '; Secure' : '');
}

function normalizedHost(value) {
  if (!value) return '';
  const first = String(value).split(',')[0].trim();
  if (!first) return '';
  try {
    return new URL('https://' + first).host.toLowerCase();
  } catch (error) {
    return '';
  }
}

function isSameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;

  let originHost;
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch (error) {
    return false;
  }

  const hosts = [
    req.headers.host,
    req.headers['x-forwarded-host'],
    req.headers['x-vercel-forwarded-host']
  ];

  return hosts.some(host => normalizedHost(host) === originHost);
}

function clientKey(req, project) {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const address = forwarded || (req.socket && req.socket.remoteAddress) || 'unknown';
  return project + ':' + address;
}

function pruneAttempts() {
  const now = Date.now();
  for (const [key, bucket] of attemptBuckets) {
    if (now > bucket.resetAt) attemptBuckets.delete(key);
  }
}

function isRateLimited(key) {
  const bucket = attemptBuckets.get(key);
  if (!bucket) return false;
  if (Date.now() > bucket.resetAt) {
    attemptBuckets.delete(key);
    return false;
  }
  return bucket.count >= MAX_ATTEMPTS;
}

function recordFailure(key) {
  const now = Date.now();
  let bucket = attemptBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    bucket = { count: 0, resetAt: now + RATE_WINDOW_MS };
    attemptBuckets.set(key, bucket);
  }
  bucket.count += 1;
}

function readBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') return Promise.resolve(req.body);
    if (Buffer.isBuffer(req.body)) return Promise.resolve(req.body.toString('utf8'));
    if (typeof req.body === 'object') return Promise.resolve(new URLSearchParams(req.body).toString());
  }

  return new Promise((resolve, reject) => {
    let body = '';
    let size = 0;

    req.on('data', chunk => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      body += chunk;
    });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

function head(title) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#F9F8F6">
  <meta name="robots" content="noindex, nofollow, noarchive">
  <title>${escapeHtml(title)}</title>
  <script src="/theme-init.js"></script>
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='14' fill='%23722F37'/%3E%3Ccircle cx='16' cy='16' r='4' fill='%23F9F8F6'/%3E%3C/svg%3E">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Inter:wght@300;400;500&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/style.css">
</head>`;
}

function bottomNavHTML() {
  return `<div class="page-nav">
    <nav class="about-closing-links" aria-label="Page navigation">
      ${NAV_ITEMS.map(item => {
        const current = item.path === '/work' ? ' aria-current="page"' : '';
        return `<a href="${item.path}"${current}>${escapeHtml(item.label)} <span class="closing-arrow" aria-hidden="true">↗</span></a>`;
      }).join('')}
    </nav>
  </div>`;
}

function shell(title, body) {
  return `${head(title)}
<body class="page-open">
  <a class="skip-link" href="#page">Skip to content</a>
  <main class="page case-mode is-open" id="page" tabindex="-1">
    <div class="page-inner">
      ${body}
      ${bottomNavHTML()}
    </div>
  </main>
  <script src="/case-study.js" defer></script>
</body>
</html>`;
}

function renderGate(project, options) {
  const error = options && options.error ? options.error : '';
  const notConfigured = Boolean(options && options.notConfigured);
  const ttlMinutes = Math.max(1, Math.round(sessionTtlSeconds() / 60));
  const ttlLabel = ttlMinutes === 1 ? '1 minute' : ttlMinutes + ' minutes';

  return shell(project.name + ' — Protected case study — Ibrahim Gana', `
    <a class="page-back" href="/work">← Selected Work</a>
    <header class="case-gate">
      <div class="case-gate-intro">
        <p class="page-kicker">Protected case study · ${escapeHtml(project.index)} / 03</p>
        <h1 class="page-title case-gate-title">${escapeHtml(project.name)}</h1>
        <p class="case-gate-category">${escapeHtml(project.category)}</p>
        <p class="case-gate-lede">${escapeHtml(project.lede)}</p>
        <p class="case-gate-lock">${lockIcon} Password protected</p>
      </div>
      <div class="case-gate-panel">
        <h2 class="case-gate-panel-title">Enter the password</h2>
        ${notConfigured ? `
          <p class="case-gate-note">This case study is protected, but its password has not been configured yet.</p>
        ` : `
          <form class="case-gate-form" method="post" action="/work/${escapeHtml(project.slug)}">
            <label class="case-field-label" for="casePassword">Password</label>
            <div class="case-password-field">
              <input id="casePassword" name="password" type="password" autocomplete="current-password" maxlength="${MAX_PASSWORD_LENGTH}" required autofocus${error ? ' aria-invalid="true" aria-describedby="casePasswordError"' : ''}>
              <button class="case-password-toggle" type="button" data-password-toggle aria-controls="casePassword" aria-pressed="false">Show</button>
            </div>
            ${error ? `<p class="case-gate-error" id="casePasswordError" role="alert">${escapeHtml(error)}</p>` : ''}
            <button class="case-gate-submit" type="submit">Open case study <span aria-hidden="true">→</span></button>
          </form>
          <p class="case-gate-hint">Access is limited to invited readers. Sessions expire after ${ttlLabel}.</p>
        `}
      </div>
    </header>
  `);
}

function renderSection(section) {
  const isVisuals = section.id === 'visuals';
  const visuals = isVisuals ? `
    <div class="case-visual-grid" aria-label="Project visual placeholders">
      ${['Interface overview', 'Key screen', 'Workflow detail', 'Supporting visual'].map(label => `
        <div class="case-visual"><span>${escapeHtml(label)}</span></div>
      `).join('')}
    </div>
  ` : '';

  const body = section.content
    ? `<div class="case-section-content">${section.content}</div>`
    : `<div class="case-placeholder">
        <span class="case-placeholder-label">Content placeholder</span>
        <p>${escapeHtml(section.placeholder)} The full case study will be added here.</p>
      </div>`;

  return `
    <section class="case-section" id="${escapeHtml(section.id)}">
      <p class="case-section-kicker">Section ${escapeHtml(section.num)}</p>
      <h2 class="case-section-title">${escapeHtml(section.title)}</h2>
      <div class="case-section-body">
        ${body}
        ${visuals}
      </div>
    </section>`;
}


/* ══════════════════════════════════════════════════
   STORY FORMAT
   A case study told as chapters. Each chapter is a list of blocks:
     { type: 'text', html }            finished prose (trusted, authored here)
     { type: 'draft', prompt }         what to write here (shown as a placeholder)
     { type: 'image', label, show, caption, src?, alt?, wide? }
     { type: 'decisions', items: [{ title, why, tradeoff, image }] }
     { type: 'metrics', items: [{ value, label }] }
     { type: 'quote', text, cite }
   An image without `src` renders a labelled placeholder describing
   exactly what to capture.
   ══════════════════════════════════════════════════ */
const STORIES = {
  orbit: {
    hook: {
      draft: 'One or two sentences that open on a real moment: someone at TRI AI hunting for a document, form or link they know exists, and not finding it.'
    },
    facts: [
      { label: 'Role', value: 'To confirm' },
      { label: 'Timeline', value: 'To confirm' },
      { label: 'Team', value: 'To confirm' },
      { label: 'Built with', value: 'Google Workspace · To confirm' }
    ],
    hero: {
      label: 'Orbit — main screen',
      show: 'The first screen people see when they open Orbit, at full width. Use a real (or realistic) state, not an empty one.',
      caption: 'Orbit, the front door to TRI AI’s tools, documents and workflows.'
    },
    chapters: [
      {
        id: 'lost',
        title: 'Where things got lost',
        blocks: [
          { type: 'draft', prompt: 'Tell the moment. Who was looking for what, where did they look, how long did it take, and what happened because they couldn’t find it? Keep it concrete — one person, one task.' },
          { type: 'image', label: 'Before Orbit', show: 'The mess as it was: a crowded Drive folder, links scattered in a chat, or several tabs open to find one thing. Blur names if needed.', caption: 'Before: the same answer lived in five places.' },
          { type: 'draft', prompt: 'What this cost: time, repeated questions, missed deadlines, new members feeling lost. A number helps if you have one.' }
        ]
      },
      {
        id: 'why',
        title: 'Why it kept happening',
        blocks: [
          { type: 'draft', prompt: 'The root cause. What is TRI AI (community, cohorts, volunteers)? Why did Google Workspace on its own not solve it — powerful tools, but no shared map of where things are and which one to use?' },
          { type: 'image', label: 'The landscape before', show: 'A simple diagram of the tools and workflows before Orbit: Drive, Docs, Sheets, Forms, Calendar, Meet, chats — and who used which.', caption: 'Many good tools, no map between them.', wide: true }
        ]
      },
      {
        id: 'shape',
        title: 'Finding the shape',
        blocks: [
          { type: 'draft', prompt: 'How you learned what people needed: conversations, watching how people worked, an inventory of documents. What surprised you?' },
          { type: 'quote', text: 'The insight, in one sentence — for example: “We didn’t need another tool. We needed a map of the ones we already had.”', cite: 'Replace with your real insight' },
          { type: 'image', label: 'Early thinking', show: 'Sketches, whiteboard photos, sticky notes, or the first information architecture / site map.', caption: 'Early sketches of how everything could connect.' }
        ]
      },
      {
        id: 'building',
        title: 'Building Orbit',
        blocks: [
          { type: 'draft', prompt: 'One short paragraph on how Orbit is built and what it connects to, then the decisions below. For each: what you decided, why, and what you gave up.' },
          { type: 'decisions', items: [
            { title: 'Decision 1 — e.g. organise by activity, not by file type', why: 'Why this choice made sense for TRI AI.', tradeoff: 'What it cost or what you chose not to do.', image: { label: 'Navigation', show: 'The main navigation or home layout that shows this decision.' } },
            { title: 'Decision 2 — e.g. one search across everything', why: 'Why this choice made sense for TRI AI.', tradeoff: 'What it cost or what you chose not to do.', image: { label: 'Search / discovery', show: 'Searching or browsing to find a document or workflow.' } },
            { title: 'Decision 3 — e.g. build on Workspace, don’t replace it', why: 'Why this choice made sense for TRI AI.', tradeoff: 'What it cost or what you chose not to do.', image: { label: 'Workspace integration', show: 'Orbit opening or embedding a Doc, Sheet, Form or Calendar.' } },
            { title: 'Decision 4 — e.g. a home for each programme or team', why: 'Why this choice made sense for TRI AI.', tradeoff: 'What it cost or what you chose not to do.', image: { label: 'A team or programme page', show: 'One page that gathers everything for a team, cohort or activity.' } }
          ] }
        ]
      },
      {
        id: 'changed',
        title: 'What changed',
        blocks: [
          { type: 'metrics', items: [
            { value: '—', label: 'Number to confirm: e.g. people using Orbit' },
            { value: '—', label: 'Number to confirm: e.g. time to find a document' },
            { value: '—', label: 'Number to confirm: e.g. “where is…?” questions' }
          ] },
          { type: 'draft', prompt: 'What is different now, for whom. Include one honest limit: what Orbit still doesn’t solve.' },
          { type: 'image', label: 'Before / after', show: 'The same task before and after Orbit, side by side.', caption: 'The same task, before and after.', wide: true },
          { type: 'quote', text: 'A short quote from someone who uses Orbit.', cite: 'Name, role' }
        ]
      },
      {
        id: 'forward',
        title: 'What I’d carry forward',
        blocks: [
          { type: 'draft', prompt: 'Two or three lessons in your own voice — about systems, people, or building inside an organisation. End on what’s next for Orbit.' }
        ]
      }
    ]
  }
};

function storyImageHTML(image, extraClass) {
  const cls = 'story-figure' + (image.wide ? ' is-wide' : '') + (extraClass ? ' ' + extraClass : '');
  const frame = image.src
    ? `<img src="${escapeHtml(image.src)}" alt="${escapeHtml(image.alt || '')}" loading="lazy" decoding="async">`
    : `<div class="story-image-slot" role="img" aria-label="${escapeHtml('Image placeholder: ' + image.label)}">
        <span class="story-slot-tag">Image</span>
        <span class="story-slot-label">${escapeHtml(image.label)}</span>
        ${image.show ? `<span class="story-slot-show">${escapeHtml(image.show)}</span>` : ''}
      </div>`;
  return `<figure class="${cls}">${frame}${image.caption ? `<figcaption>${escapeHtml(image.caption)}</figcaption>` : ''}</figure>`;
}

function storyDraftHTML(prompt) {
  return `<div class="case-placeholder story-draft"><span class="case-placeholder-label">To write</span><p>${escapeHtml(prompt)}</p></div>`;
}

function storyBlockHTML(block) {
  switch (block.type) {
    case 'text':
      return `<div class="case-section-content">${block.html}</div>`;
    case 'draft':
      return storyDraftHTML(block.prompt);
    case 'image':
      return storyImageHTML(block);
    case 'quote':
      return `<blockquote class="story-quote"><p>${escapeHtml(block.text)}</p>${block.cite ? `<cite>${escapeHtml(block.cite)}</cite>` : ''}</blockquote>`;
    case 'metrics':
      return `<dl class="story-metrics">${block.items.map(item => `
        <div><dt>${escapeHtml(item.label)}</dt><dd>${escapeHtml(item.value)}</dd></div>`).join('')}
      </dl>`;
    case 'decisions':
      return `<ol class="story-decisions">${block.items.map((item, i) => `
        <li class="story-decision">
          <p class="story-decision-num">Decision ${String(i + 1).padStart(2, '0')}</p>
          <h3 class="story-decision-title">${escapeHtml(item.title)}</h3>
          <div class="story-decision-grid">
            <div><span class="story-decision-label">Why</span><p>${escapeHtml(item.why)}</p></div>
            <div><span class="story-decision-label">Trade-off</span><p>${escapeHtml(item.tradeoff)}</p></div>
          </div>
          ${item.image ? storyImageHTML(item.image, 'is-compact') : ''}
        </li>`).join('')}
      </ol>`;
    default:
      return '';
  }
}

function renderStoryCaseStudy(project, story) {
  const chapters = story.chapters.map((chapter, i) => Object.assign({ num: String(i + 1).padStart(2, '0') }, chapter));
  const hook = story.hook.html
    ? `<p class="case-study-lede story-hook">${story.hook.html}</p>`
    : storyDraftHTML(story.hook.draft);

  return shell(project.name + ' — Selected Work — Ibrahim Gana', `
    <a class="page-back" href="/work">← Selected Work</a>
    <header class="case-study-header story-header">
      <p class="page-kicker">Selected Work · Case Study ${escapeHtml(project.index)} / 03</p>
      <h1 class="page-title case-study-title">${escapeHtml(project.name)}</h1>
      <p class="story-category">${escapeHtml(project.category)}</p>
      <div class="story-hook-wrap">${hook}</div>
      <dl class="story-facts">${story.facts.map(fact => `
        <div><dt>${escapeHtml(fact.label)}</dt><dd>${escapeHtml(fact.value)}</dd></div>`).join('')}
      </dl>
    </header>
    ${storyImageHTML(Object.assign({ wide: true }, story.hero), 'story-hero')}
    <div class="case-study-layout story-layout">
      <nav class="case-toc" aria-label="Case study chapters">
        <p class="case-toc-title">The story</p>
        <ol>
          ${chapters.map(chapter => `
            <li><a href="#${escapeHtml(chapter.id)}"><span class="case-toc-num">${escapeHtml(chapter.num)}</span><span>${escapeHtml(chapter.title)}</span></a></li>
          `).join('')}
        </ol>
      </nav>
      <article class="case-article">
        ${chapters.map(chapter => `
          <section class="case-section story-chapter" id="${escapeHtml(chapter.id)}">
            <p class="case-section-kicker">Chapter ${escapeHtml(chapter.num)}</p>
            <h2 class="case-section-title">${escapeHtml(chapter.title)}</h2>
            <div class="case-section-body">${chapter.blocks.map(storyBlockHTML).join('')}</div>
          </section>`).join('')}
        <footer class="case-study-footer">
          <span>Private case study · ${escapeHtml(project.name)}</span>
          <form class="case-lock-form" method="post" action="/work/${escapeHtml(project.slug)}">
            <input type="hidden" name="action" value="logout">
            <button type="submit">Lock case study <span aria-hidden="true">↗</span></button>
          </form>
        </footer>
      </article>
    </div>
  `);
}

function renderCaseStudy(project) {
  if (STORIES[project.slug]) return renderStoryCaseStudy(project, STORIES[project.slug]);
  return shell(project.name + ' — Selected Work — Ibrahim Gana', `
    <a class="page-back" href="/work">← Selected Work</a>
    <header class="case-study-header">
      <p class="page-kicker">Selected Work · Case Study ${escapeHtml(project.index)} / 03</p>
      <h1 class="page-title case-study-title">${escapeHtml(project.name)}</h1>
      <p class="case-study-lede">${escapeHtml(project.lede)}</p>
      <div class="case-study-meta">
        <span><span class="case-meta-label">Project</span>${escapeHtml(project.name)}</span>
        <span><span class="case-meta-label">Category</span>${escapeHtml(project.category)}</span>
        <span><span class="case-meta-label">Status</span>Case study in progress</span>
      </div>
    </header>
    <div class="case-draft-note">
      <span class="case-draft-label">Draft structure</span>
      <p>This case study is password protected and its content is being written. The sections below are clearly labelled placeholders.</p>
    </div>
    <div class="case-study-layout">
      <nav class="case-toc" aria-label="Case study contents">
        <p class="case-toc-title">Contents</p>
        <ol>
          ${CASE_SECTIONS.map(section => `
            <li><a href="#${escapeHtml(section.id)}"><span class="case-toc-num">${escapeHtml(section.num)}</span><span>${escapeHtml(section.title)}</span></a></li>
          `).join('')}
        </ol>
      </nav>
      <article class="case-article">
        ${CASE_SECTIONS.map(renderSection).join('')}
        <footer class="case-study-footer">
          <span>Private case study · ${escapeHtml(project.name)}</span>
          <form class="case-lock-form" method="post" action="/work/${escapeHtml(project.slug)}">
            <input type="hidden" name="action" value="logout">
            <button type="submit">Lock case study <span aria-hidden="true">↗</span></button>
          </form>
        </footer>
      </article>
    </div>
  `);
}

function sendHtml(res, status, html) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Content-Security-Policy', [
    "default-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "img-src 'self' data:",
    "style-src 'self' https://fonts.googleapis.com",
    "font-src https://fonts.gstatic.com",
    "script-src 'self'",
    "connect-src 'self' https://fonts.googleapis.com https://fonts.gstatic.com"
  ].join('; '));
  res.end(html);
}

function sendNotFound(res) {
  res.statusCode = 404;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.end('Case study not found.');
}

module.exports = async function handler(req, res) {
  pruneAttempts();

  const url = new URL(req.url, 'http://localhost');
  const projectKey = url.searchParams.get('project') || '';
  const project = Object.prototype.hasOwnProperty.call(PROJECTS, projectKey) ? PROJECTS[projectKey] : null;
  if (!project) {
    sendNotFound(res);
    return;
  }

  if (req.method !== 'GET' && req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Allow', 'GET, POST');
    res.setHeader('Cache-Control', 'no-store');
    res.end('Method not allowed.');
    return;
  }

  const secure = isSecureRequest(req);
  const configured = isConfigured(project.slug);

  if (req.method === 'GET') {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[COOKIE_PREFIX + project.slug];

    if (configured && verifySessionToken(token, project.slug)) {
      sendHtml(res, 200, renderCaseStudy(project));
      return;
    }

    sendHtml(res, configured ? 200 : 503, renderGate(project, { notConfigured: !configured }));
    return;
  }

  if (!isSameOrigin(req)) {
    sendHtml(res, 403, renderGate(project, { error: 'This request could not be verified. Please try again.' }));
    return;
  }

  const contentType = String(req.headers['content-type'] || '').toLowerCase();
  if (!contentType.includes('application/x-www-form-urlencoded')) {
    sendHtml(res, 400, renderGate(project, { error: 'Something went wrong. Please try again.' }));
    return;
  }

  let body;
  try {
    body = await readBody(req);
  } catch (error) {
    sendHtml(res, 413, renderGate(project, { error: 'Something went wrong. Please try again.' }));
    return;
  }

  const params = new URLSearchParams(body);

  if (params.get('action') === 'logout') {
    res.statusCode = 303;
    res.setHeader('Location', '/work/' + project.slug);
    res.setHeader('Set-Cookie', clearSessionCookie(project.slug, secure));
    res.setHeader('Cache-Control', 'no-store');
    res.end();
    return;
  }

  if (!configured) {
    sendHtml(res, 503, renderGate(project, { notConfigured: true }));
    return;
  }

  const key = clientKey(req, project.slug);
  if (isRateLimited(key)) {
    res.setHeader('Retry-After', String(Math.ceil(RATE_WINDOW_MS / 1000)));
    sendHtml(res, 429, renderGate(project, { error: 'Too many attempts. Please wait a few minutes and try again.' }));
    return;
  }

  const password = params.get('password') || '';
  if (!password) {
    sendHtml(res, 400, renderGate(project, { error: 'Please enter a password.' }));
    return;
  }

  if (password.length > MAX_PASSWORD_LENGTH) {
    recordFailure(key);
    sendHtml(res, 401, renderGate(project, { error: 'That password is incorrect. Please try again.' }));
    return;
  }

  if (!verifyPassword(password, passwordHashFor(project.slug))) {
    recordFailure(key);
    sendHtml(res, 401, renderGate(project, { error: 'That password is incorrect. Please try again.' }));
    return;
  }

  attemptBuckets.delete(key);
  const token = createSessionToken(project.slug);
  res.statusCode = 303;
  res.setHeader('Location', '/work/' + project.slug);
  res.setHeader('Set-Cookie', sessionCookie(project.slug, token, sessionTtlSeconds(), secure));
  res.setHeader('Cache-Control', 'no-store');
  res.end();
};
