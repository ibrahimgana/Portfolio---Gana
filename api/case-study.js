'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PROJECTS = {
  ubec: {
    slug: 'ubec',
    index: '03',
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
    index: '01',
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
     { type: 'gallery', items: [image] }   a row of phone screens
     { type: 'video', src, poster, title, caption }   left out until src is set
   An image without `src` renders a labelled placeholder describing
   exactly what to capture.
   ══════════════════════════════════════════════════ */
const MEDIA_DIR = path.join(__dirname, '_media');
const MEDIA_TYPES = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4' };
const media = (project, file) => '/work/' + project + '/media/' + file;

const STORIES = {
  orbit: {
    hook: {
      html: 'TRI AI already had Google Workspace. What it didn’t have was one place to start the day: where my tasks are, what my unit is working on, and which document is the right one.'
    },
    facts: [
      { label: 'Role', value: 'Product design & build' },
      { label: 'Timeline', value: 'Nov – Dec 2026' },
      { label: 'Platforms', value: 'Web · installable phone app' },
      { label: 'Built with', value: 'Google Workspace · Supabase' }
    ],
    hero: {
      src: media('orbit', 'web-home.webp'),
      alt: 'Orbit Home on a laptop: a greeting, folder shortcuts, My tasks with two overdue items, and Your day with the next meeting and a Join button.',
      caption: 'Home: tasks first, then the day’s calendar, one click from the right Drive folder.'
    },
    chapters: [
      {
        id: 'lost',
        title: 'Where things got lost',
        blocks: [
          { type: 'text', html: '<p>TRI AI runs on Google Workspace. Policies, templates, MOUs and handbooks sit in Drive; meetings live in Calendar; work is split across units like Research &amp; Innovation, Programmes and Management.</p><p>Every one of those tools works. The trouble was between them. A new member didn’t know which folder was theirs. The current template lived next to three old copies. Tasks lived in chats and people’s heads, so a deadline was only visible to whoever remembered it. Finding the right thing depended on knowing who to ask.</p>' }
        ]
      },
      {
        id: 'why',
        title: 'Why it kept happening',
        blocks: [
          { type: 'text', html: '<p>Workspace is organised around <em>files</em> and <em>owners</em>. TRI AI is organised around <em>people</em> and <em>units</em>. Nothing translated one into the other: no shared view of which documents a unit relies on, who should be able to see them, or what the team is meant to be doing this week.</p><p>Adding another tool on top would have made the problem worse. People already had their documents where they were. What was missing was a map.</p>' }
        ]
      },
      {
        id: 'shape',
        title: 'Finding the shape',
        blocks: [
          { type: 'text', html: '<p>I framed Orbit around one person’s day rather than around features. In the morning you want to know what’s overdue and what’s next. During the day you want your unit’s files and the right template. When you give someone work, you want to choose exactly who sees it.</p><p>That gave Orbit four places and no more: <strong>Home</strong>, <strong>My Units</strong>, <strong>Resources</strong> and <strong>Tasks</strong>. Everything else, like notifications and search, sits around them.</p>' },
          { type: 'quote', text: 'TRI AI didn’t need another place to store things. It needed a map of the places it already had.' },
          { type: 'image', src: media('orbit', 'web-signin.webp'), alt: 'The Orbit sign-in card: Continue with Google, only invited tri-ai.org accounts can sign in.', caption: 'One door in: the TRI AI Google account people already have. Only invited accounts get through.' }
        ]
      },
      {
        id: 'building',
        title: 'Building Orbit',
        blocks: [
          { type: 'text', html: '<p>Orbit is a lightweight web app in plain HTML, CSS and JavaScript, with no framework. Google handles sign-in, Calendar and Drive. Supabase holds units, roles, resources and tasks, and enforces who can see what in the database itself, not just on screen. There are three roles: Super Admin, Unit Admin and Member.</p>' },
          { type: 'decisions', items: [
            {
              title: 'Build on Google Workspace, don’t replace it',
              why: 'People’s documents already live in Drive and their meetings in Calendar. Orbit shows them in context, like a unit’s Drive folder on its unit page or today’s next meeting with a Join button, and opens the real file in Google.',
              tradeoff: 'Orbit asks for the narrowest permissions it can: Calendar read-only and Drive file details only. It can’t edit or preview content itself, and the Google connection lasts for the browser tab, so people reconnect more often.',
              image: { src: media('orbit', 'web-units.webp'), alt: 'My Units for Research & Innovation: the unit’s Drive folder listed with Docs, Sheets and Slides filters, plus unit documents below.', caption: 'My Units: the unit’s own Drive folder, filtered by type, beside its curated documents.' }
            },
            {
              title: 'Every resource says who it’s for',
              why: 'The real question behind “where is…?” is usually “which one is right for me?”. Each resource is a Drive link with tags and an explicit audience: everyone at TRI AI, one unit, or Management only.',
              tradeoff: 'Someone has to curate it. Only Super Admins and Unit Admins can add resources, which keeps the list trustworthy but slower to grow.',
              image: { src: media('orbit', 'web-resources-list.webp'), alt: 'Resources in list view with tag filters and a Visible to column showing Management, Everyone, or one unit.', caption: 'Resources in list view: tags to filter, and a “Visible to” column so nobody has to guess.' }
            },
            {
              title: 'Tasks with an audience, in a list or a timeline',
              why: 'Work at TRI AI ranges from private to-dos to board deadlines. A task can be just me, me plus people I add, my team, Management, or everyone, and the form says in plain words who will see it before you save.',
              tradeoff: 'Five visibility levels is more to learn than a single shared board. Orbit spells out the result in a sentence on the form rather than hiding it.',
              image: { src: media('orbit', 'web-task-new.webp'), alt: 'The New task form: Q1 board pack, visible to Management, assigned to Daniel Okafor and Folake Adeyemi, 2 to 11 December.', caption: 'New task: choose who can see it, assign people from any unit, set dates.' }
            },
            {
              title: 'Made for the phone in someone’s hand',
              why: 'Much of TRI AI’s work happens away from a desk. Orbit installs to the home screen like an app and sends alerts for new tasks and due dates.',
              tradeoff: 'An installable web app rather than a native one: faster to build and update for everyone at once, with fewer device features.',
              image: { src: media('orbit', 'phone-home.webp'), alt: 'Orbit Home on a phone.', caption: 'The same Home on a phone.', phone: true }
            }
          ] },
          { type: 'image', src: media('orbit', 'web-timeline.webp'), alt: 'Tasks timeline: bars from start to due date across November to January, a Today line, overdue tasks outlined in red.', caption: 'Timeline view: each task from start to due date, with a Today line. Overdue work is outlined in red.', wide: true }
        ]
      },
      {
        id: 'phone',
        title: 'Orbit on the phone',
        blocks: [
          { type: 'text', html: '<p>Every screen works at phone size, not as a shrunken desktop: the sidebar folds into a menu, tables become cards, and the timeline scrolls sideways.</p>' },
          { type: 'gallery', items: [
            { src: media('orbit', 'phone-tasks.webp'), alt: 'Tasks on a phone, grouped into Overdue, Next 7 days and Later.', caption: 'Tasks' },
            { src: media('orbit', 'phone-units.webp'), alt: 'My Units on a phone with the unit’s Drive files.', caption: 'My Units' },
            { src: media('orbit', 'phone-notifications.webp'), alt: 'Notifications panel on a phone.', caption: 'Notifications' }
          ] }
        ]
      },
      {
        id: 'changed',
        title: 'What changed',
        blocks: [
          { type: 'text', html: '<p>Orbit gives TRI AI one starting point. You sign in once and see what’s overdue, what’s next today and where your unit’s files are. The current template is the one in Resources, labelled with who it’s for. A task given to Management stays with Management, and the people assigned hear about it straight away.</p>' },
          { type: 'image', src: media('orbit', 'web-notifications.webp'), alt: 'Home with the notifications panel open: a due-tomorrow reminder, a new task, and a completed task.', caption: 'The bell: due dates, new tasks and finished work, without anyone having to chase.' },
          { type: 'text', html: '<p>It doesn’t solve everything. Orbit only maps what people put in it, so it depends on admins keeping resources current. And because it links to Google rather than copying from it, the quality of a unit’s Drive folder is still the quality of that unit’s Drive folder.</p>' },
          { type: 'video', src: '', poster: media('orbit', 'web-home.webp'), title: 'A day in ORBIT', caption: 'A day in ORBIT: one person’s Wednesday, from sign-in to the last notification. 70 seconds.' }
        ]
      },
      {
        id: 'forward',
        title: 'What I’d carry forward',
        blocks: [
          { type: 'text', html: '<p><strong>Map, don’t migrate.</strong> Orbit worked because nobody had to move their files. Meeting people where their work already lives is a better start than asking them to move.</p><p><strong>Say who will see it.</strong> Visibility written out in plain words did more for trust than any permission setting hidden in a menu.</p><p><strong>Design for one person’s day.</strong> Starting from “what does Amina need at 9am?” kept the product small. Next for Orbit: filling the Onboarding space, so a new member’s first week starts there too.</p>' }
        ]
      }
    ]
  }
};

function storyImageHTML(image, extraClass) {
  const cls = 'story-figure' + (image.wide ? ' is-wide' : '') + (image.phone ? ' is-phone' : '') + (extraClass ? ' ' + extraClass : '');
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
    case 'gallery':
      return `<div class="story-gallery">${block.items.map(item => storyImageHTML(Object.assign({ phone: true }, item))).join('')}</div>`;
    case 'video':
      if (!block.src) return '';
      return `<figure class="story-figure story-video">
        <video controls playsinline preload="none" poster="${escapeHtml(block.poster || '')}" aria-label="${escapeHtml(block.title || 'Video')}">
          <source src="${escapeHtml(block.src)}" type="video/mp4">
        </video>
        ${block.caption ? `<figcaption>${escapeHtml(block.caption)}</figcaption>` : ''}
      </figure>`;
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
    "media-src 'self'",
    "style-src 'self' https://fonts.googleapis.com",
    "font-src https://fonts.gstatic.com",
    "script-src 'self'",
    "connect-src 'self' https://fonts.googleapis.com https://fonts.gstatic.com"
  ].join('; '));
  res.end(html);
}

// Screens and video for a case study, only to someone who has unlocked it.
function sendMedia(req, res, project, name, configured) {
  const cookies = parseCookies(req.headers.cookie);
  const unlocked = configured && verifySessionToken(cookies[COOKIE_PREFIX + project.slug], project.slug);
  const file = /^[a-z0-9-]+\.(webp|png|jpg|mp4)$/.test(name || '') ? path.join(MEDIA_DIR, project.slug, name) : '';
  if (req.method !== 'GET' || !unlocked || !file || !fs.existsSync(file)) {
    sendNotFound(res);
    return;
  }
  res.statusCode = 200;
  res.setHeader('Content-Type', MEDIA_TYPES[path.extname(file)]);
  res.setHeader('Cache-Control', 'private, max-age=1800');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(fs.readFileSync(file));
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

  if (url.searchParams.has('media')) {
    sendMedia(req, res, project, url.searchParams.get('media'), configured);
    return;
  }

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
