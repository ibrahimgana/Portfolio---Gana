/* Orbit — a personal universe. Prototype homepage for ibrahimgana.com.
   Desktop: six sections on three tilted orbits around the portrait.
   Phones: the same system as one dial you swipe to turn. */
{
  const SITE = 'https://ibrahimgana.com';
  const RM = matchMedia('(prefers-reduced-motion: reduce)');
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const ICONS = {
    about: '<circle cx="12" cy="9" r="3.5"/><path d="M5 19.5c1.6-3.6 4-5.2 7-5.2s5.4 1.6 7 5.2"/>',
    work: '<rect x="4" y="4" width="6.5" height="6.5"/><rect x="13.5" y="4" width="6.5" height="6.5"/><rect x="4" y="13.5" width="6.5" height="6.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5"/>',
    notes: '<path d="M6 3.5h8.5L18 7v13.5H6z"/><path d="M9 11h6M9 15h6"/>',
    shelf: '<path d="M5 4v15M9 4v15M13.5 5.5l4 13.5"/><path d="M3 20h18"/>',
    listening: '<path d="M4 11v2M8 8v8M12 4.5v15M16 8.5v7M20 10.5v3"/>',
    hello: '<rect x="3.5" y="6" width="17" height="12"/><path d="M4 7l8 6 8-6"/>'
  };

  /* The system. Orbit 0 is closest to the centre. */
  const NODES = [
    { id: 'about', title: 'Who Am I?', orbit: 0, phase: -2.2, desc: 'My story, my philosophy of systems, and the values I build by.' },
    { id: 'hello', title: 'Say Hello', orbit: 0, phase: 0.95, desc: 'Collaborations, questions, or simply a good conversation.' },
    { id: 'work', title: 'Work', orbit: 1, phase: -0.35, desc: 'Products, systems and experiments I have designed and built.' },
    { id: 'notes', title: 'Notes', orbit: 1, phase: 2.8, desc: 'Writing on design, technology, learning and building.' },
    { id: 'shelf', title: 'The Shelf', orbit: 2, phase: 1.75, desc: 'The books I am reading and the ones that changed my mind.' },
    { id: 'listening', title: 'Listening Room', orbit: 2, phase: -1.4, desc: 'Albums, podcasts and talks that keep me company while I think.' }
  ];
  const ORBITS = [
    { r: .5, tilt: .4, spin: -.16, speed: .055, name: 'Inner orbit' },
    { r: .76, tilt: .36, spin: .1, speed: -.04, name: 'Middle orbit' },
    { r: 1, tilt: .32, spin: -.05, speed: .028, name: 'Outer orbit' }
  ];
  const LINKS = [['about', 'work'], ['about', 'notes'], ['work', 'notes'], ['notes', 'shelf'], ['shelf', 'listening'], ['listening', 'hello'], ['hello', 'about'], ['work', 'shelf']];
  const byId = id => NODES.find(n => n.id === id);
  const related = id => LINKS.filter(l => l.includes(id)).map(l => (l[0] === id ? l[1] : l[0]));

  /* Content each node opens into. Taken from the live site; the Listening Room is new and empty. */
  const CONTENT = {
    about: () => `
      <p class="p-lede">I build at the intersection of design, technology, research and systems thinking. I am interested in how things work, how ideas connect, and how different disciplines come together to shape what we create.</p>
      <ul class="p-list">
        ${item('Design Engineer', 'I shape products from the interface down to the system underneath.')}
        ${item('Systems Thinker', 'I look for the relationships between parts before the parts themselves.')}
        ${item('Builder', 'Still exploring. Still learning. Still building.')}
      </ul>
      <a class="p-more" href="${SITE}/who-am-i">Read the full story <span aria-hidden="true">→</span></a>`,
    work: () => `
      <p class="p-lede">Selected products and systems. Full case studies are being written.</p>
      <ul class="p-list">
        ${item('UBEC', 'A digital product and system built for UBEC.', 'Digital product · System', `${SITE}/work`)}
        ${item('Syteboxx', 'A construction management system.', 'Construction management', `${SITE}/work`)}
        ${item('Orbit', 'An internal workspace for TRI AI that brings Google Workspace tools, documents, activities and workflows into one organised, discoverable place.', 'Internal workspace · TRI AI', `${SITE}/work`)}
      </ul>
      <a class="p-more" href="${SITE}/work">See all work <span aria-hidden="true">→</span></a>`,
    notes: () => `
      <p class="p-lede">Essays and notes, published on Substack.</p>
      <ul class="p-list">
        ${item('LifeNotes #1: Theme for the Year – Motion', '', 'LifeNotes', `${SITE}/notes`)}
        ${item('Welcome to MindLines', '', 'MindLines', `${SITE}/notes`)}
        ${item('The Shopify Story: How a Small Startup Changed E-Commerce', '', 'Issue #11', `${SITE}/notes`)}
        ${item('Play Bigger: Building and Dominating Your Own Category', '', 'Issue #10', `${SITE}/notes`)}
      </ul>
      <a class="p-more" href="${SITE}/notes">Read all notes <span aria-hidden="true">→</span></a>`,
    shelf: () => `
      <p class="p-lede">What I am reading, and what has stayed with me.</p>
      <ul class="p-list">
        ${item('On Writing Well', 'William Zinsser', 'Reading now', `${SITE}/the-shelf`)}
        ${item('Moonwalking with Einstein', 'Joshua Foer', 'Read', `${SITE}/the-shelf`)}
        ${item('Secrets of Mental Math', 'Arthur Benjamin', 'Read', `${SITE}/the-shelf`)}
      </ul>
      <a class="p-more" href="${SITE}/the-shelf">Visit the full shelf <span aria-hidden="true">→</span></a>`,
    listening: () => `
      <p class="p-lede">A new room for the albums, podcasts and talks that keep me company while I think and build.</p>
      <ul class="p-list p-empty">
        ${item('First record', 'To be added.', 'Album')}
        ${item('First podcast', 'To be added.', 'Podcast')}
        ${item('First talk', 'To be added.', 'Talk')}
      </ul>
      <p class="p-note">This section is new in the prototype and has no entries yet.</p>`,
    hello: () => `
      <p class="p-lede">For collaborations, questions, or a good conversation, write to me.</p>
      <p class="p-mail">hello@ibrahimgana.com</p>
      <div class="p-row">
        <a class="p-btn is-primary" href="mailto:hello@ibrahimgana.com">Write an email <span aria-hidden="true">↗</span></a>
        <button class="p-btn" type="button" data-copy="hello@ibrahimgana.com">Copy address</button>
      </div>`
  };
  function item(title, desc, meta, href) {
    const inner = `<span class="p-item-title">${esc(title)}</span>${meta ? `<span class="p-item-meta">${esc(meta)}</span>` : '<span></span>'}${desc ? `<p class="p-item-desc">${esc(desc)}</p>` : ''}`;
    return `<li>${href ? `<a class="p-item" href="${href}">${inner}</a>` : `<div class="p-item">${inner}</div>`}</li>`;
  }

  /* ── Elements ─────────────────────────────── */
  const $ = id => document.getElementById(id);
  const universe = $('universe'), sky = $('sky'), ctx = sky.getContext('2d');
  const core = $('core'), nodesEl = $('nodes'), card = $('card');
  const focus = $('focus'), portal = $('portal'), portalBody = $('portalBody');

  NODES.forEach((n, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'node';
    b.dataset.id = n.id;
    b.setAttribute('aria-label', `${n.title}. ${n.desc}`);
    b.innerHTML = `<span class="node-orb" aria-hidden="true"><svg viewBox="0 0 24 24">${ICONS[n.id]}</svg></span><span class="node-label" aria-hidden="true">${esc(n.title)}</span>`;
    nodesEl.appendChild(b);
    Object.assign(n, { el: b, index: i, x: 0, y: 0, z: 0, s: 1, ox: 0, oy: 0, bob: Math.random() * TAU });
    b.addEventListener('pointerenter', e => { if (!phone && e.pointerType === 'mouse') setActive(n); });
    b.addEventListener('pointerleave', e => { if (!phone && e.pointerType === 'mouse' && active === n) setActive(null); });
    b.addEventListener('focus', () => { if (!phone) setActive(n); });
    b.addEventListener('blur', () => { if (!phone && active === n) setActive(null); });
    b.addEventListener('click', () => {
      if (phone && dial.moved) return;
      if (phone && n !== frontNode()) { turnTo(n.index); return; }
      open(n);
    });
  });

  /* ── State ────────────────────────────────── */
  let W = 0, H = 0, DPR = 1, cx = 0, cy = 0, R = 0, coreR = 68, phone = false;
  let active = null, opened = null, t = 0, timeScale = 1, last = 0;
  const mouse = { x: .5, y: .5, px: -1e4, py: -1e4, sx: 0, sy: 0 };
  const dial = { angle: 0, vel: 0, target: null, dragging: false, moved: false, startX: 0, startAngle: 0, lastX: 0, lastT: 0 };
  let stars = [];

  function makeStars() {
    const count = Math.round(clamp(W * H / 9000, 60, 200));
    stars = Array.from({ length: count }, () => ({ x: Math.random(), y: Math.random(), r: Math.random() * .9 + .25, a: Math.random() * .35 + .08, d: Math.random() * .8 + .2 }));
  }

  function resize() {
    W = innerWidth; H = innerHeight;
    DPR = Math.min(devicePixelRatio || 1, 2);
    sky.width = Math.round(W * DPR); sky.height = Math.round(H * DPR);
    const wasPhone = phone;
    phone = W <= 760;
    document.body.classList.toggle('is-phone', phone);
    if (phone) {
      const top = 110, bottom = 250;
      cx = W / 2; cy = top + (H - top - bottom) / 2 + 10;
      R = Math.min(W * .4, 170, (H - top - bottom) / 2 / .5);
      coreR = clamp(R * .32, 40, 54);
    } else {
      cx = W * .5; cy = H * .52;
      R = Math.min(W * .4, H * .78 / (2 * .4) * .92, 560);
      coreR = clamp(R * .14, 52, 74);
    }
    document.documentElement.style.setProperty('--cx', cx + 'px');
    document.documentElement.style.setProperty('--cy', cy + 'px');
    document.documentElement.style.setProperty('--core', coreR * 2 + 'px');
    makeStars();
    if (phone !== wasPhone) { setActive(null); updateFocus(true); }
    measure();
  }
  function measure() { NODES.forEach(n => { n.w = n.el.offsetWidth; n.h = n.el.offsetHeight; }); }

  /* ── Positions ────────────────────────────── */
  function place(n, angle, orbit) {
    const r = R * orbit.r, tilt = orbit.tilt + (phone ? 0 : (mouse.sy - .5) * .1);
    const spin = orbit.spin + (phone ? 0 : (mouse.sx - .5) * .12);
    const px = r * Math.cos(angle), py = r * tilt * Math.sin(angle);
    n.z = Math.sin(angle);
    n.x = cx + px * Math.cos(spin) - py * Math.sin(spin);
    n.y = cy + px * Math.sin(spin) + py * Math.cos(spin);
  }
  const PHONE_ORBIT = { r: 1, tilt: .62, spin: 0 };
  const step = TAU / NODES.length;
  const frontNode = () => NODES[((Math.round((Math.PI / 2 - dial.angle) / step) % NODES.length) + NODES.length) % NODES.length];

  function update(dt) {
    const still = RM.matches;
    timeScale += ((active ? .12 : 1) - timeScale) * Math.min(1, dt * 4);
    if (!still) t += dt * timeScale;
    mouse.sx += (mouse.x - mouse.sx) * Math.min(1, dt * 2.5);
    mouse.sy += (mouse.y - mouse.sy) * Math.min(1, dt * 2.5);

    if (phone) {
      if (!dial.dragging) {
        if (dial.target !== null) {
          const d = dial.target - dial.angle;
          dial.angle += still ? d : d * Math.min(1, dt * 9);
          if (Math.abs(d) < .001) { dial.angle = dial.target; dial.target = null; }
        } else if (Math.abs(dial.vel) > .4) {
          dial.angle += dial.vel * dt; dial.vel *= Math.pow(.003, dt);
        } else { snap(); }
      }
      NODES.forEach(n => { place(n, dial.angle + n.index * step, PHONE_ORBIT); n.ox = n.oy = 0; });
    } else {
      NODES.forEach(n => {
        const o = ORBITS[n.orbit];
        place(n, n.phase + t * o.speed, o);
        if (!still) n.y += Math.sin(t * .9 + n.bob) * 4;
        let tx = 0, ty = 0;
        const dx = mouse.px - n.x, dy = mouse.py - n.y, dist = Math.hypot(dx, dy);
        if (!still && dist < 150) { const k = (1 - dist / 150) * .16; tx = clamp(dx * k, -18, 18); ty = clamp(dy * k, -18, 18); }
        n.ox += (tx - n.ox) * Math.min(1, dt * 6); n.oy += (ty - n.oy) * Math.min(1, dt * 6);
      });
    }
    NODES.forEach(n => {
      const d01 = (n.z + 1) / 2;
      n.s = phone ? .74 + d01 * .38 : .88 + d01 * .2;
      const x = n.x + n.ox, y = n.y + n.oy;
      const behind = n.z < 0 && Math.hypot(x - cx, y - cy) < coreR + 30 * n.s;
      const el = n.el;
      el.classList.toggle('flip', !phone && x < cx);
      const w = n.w, h = n.h, orb = phone ? 29 : 22;
      const left = phone ? x - w / 2 : (x < cx ? x - w + orb : x - orb);
      el.style.transform = `translate(${left}px, ${y - h / 2}px) scale(${n.s.toFixed(3)})`;
      el.style.transformOrigin = phone ? '50% 50%' : (x < cx ? `calc(100% - ${orb}px) 50%` : `${orb}px 50%`);
      el.style.opacity = (phone ? .45 + d01 * .55 : .55 + d01 * .45).toFixed(3);
      el.style.zIndex = behind ? 1 : 3;
    });
    if (phone) {
      const f = frontNode();
      NODES.forEach(n => n.el.classList.toggle('is-active', n === f));
      if (f !== updateFocus.current) updateFocus();
    }
  }

  /* ── Drawing ──────────────────────────────── */
  function ellipse(orbit, alpha) {
    const r = R * orbit.r, tilt = orbit.tilt + (phone ? 0 : (mouse.sy - .5) * .1), spin = orbit.spin + (phone ? 0 : (mouse.sx - .5) * .12);
    ctx.beginPath(); ctx.ellipse(cx, cy, r, r * tilt, spin, 0, TAU);
    ctx.strokeStyle = `rgba(212,177,122,${alpha})`; ctx.lineWidth = 1; ctx.stroke();
  }
  function draw() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const px = (mouse.sx - .5) * 24, py = (mouse.sy - .5) * 24;
    for (const s of stars) {
      ctx.fillStyle = `rgba(238,231,219,${s.a})`;
      ctx.beginPath(); ctx.arc(s.x * W - px * s.d, s.y * H - py * s.d, s.r, 0, TAU); ctx.fill();
    }
    if (phone) ellipse(PHONE_ORBIT, .22);
    else ORBITS.forEach((o, i) => ellipse(o, .1 + i * .02));

    const lit = active ? new Set([active.id, ...related(active.id)]) : null;
    const front = phone ? frontNode() : null;
    for (const n of NODES) {
      const a = front === n ? .3 : .05 + (n.z + 1) * .03;
      line(cx, cy, n.x + n.ox, n.y + n.oy, `rgba(212,177,122,${a})`, coreR, 0);
    }
    for (const [a, b] of LINKS) {
      const A = byId(a), B = byId(b);
      const on = lit && lit.has(a) && lit.has(b) && (a === active.id || b === active.id);
      const depth = ((A.z + B.z) / 2 + 1) / 2;
      const alpha = on ? .6 : (phone ? .06 : .05 + depth * .1);
      line(A.x + A.ox, A.y + A.oy, B.x + B.ox, B.y + B.oy, `rgba(${on ? '212,177,122' : '238,231,219'},${alpha})`, 0, 0, on ? 1.2 : 1);
    }
  }
  function line(x1, y1, x2, y2, color, skipStart, skipEnd, width = 1) {
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
    ctx.beginPath();
    ctx.moveTo(x1 + dx / len * skipStart, y1 + dy / len * skipStart);
    ctx.lineTo(x2 - dx / len * skipEnd, y2 - dy / len * skipEnd);
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
  }

  /* ── Desktop hover card ───────────────────── */
  function setActive(n) {
    if (active === n) return;
    if (active) active.el.classList.remove('is-active');
    active = n;
    if (!n) { card.classList.remove('is-on'); return; }
    n.el.classList.add('is-active');
    $('cardOrbit').textContent = ORBITS[n.orbit].name;
    $('cardTitle').textContent = n.title;
    $('cardDesc').textContent = n.desc;
    card.classList.add('is-on');
  }
  function placeCard() {
    if (!active || phone) return;
    const x = active.x + active.ox, y = active.y + active.oy, cw = card.offsetWidth, ch = card.offsetHeight;
    /* Sit just past the node's label, on the outside of the orbit. */
    const right = x >= cx, reach = active.w * active.s - 22 + 18;
    let left = right ? x + reach : x - reach - cw;
    if (right && left + cw > W - 16) left = x - 22 * active.s - 18 - cw;
    if (!right && left < 16) left = x + 22 * active.s + 18;
    const top = clamp(y - ch / 2, 16, H - ch - 16);
    card.style.transform = `translate(${left}px, ${top}px)`;
  }

  /* ── Phone dial ───────────────────────────── */
  function snap() {
    const i = Math.round((Math.PI / 2 - dial.angle) / step);
    dial.target = Math.PI / 2 - i * step;
    dial.vel = 0;
  }
  function turnTo(index) {
    const cur = Math.round((Math.PI / 2 - dial.angle) / step);
    const curIndex = ((cur % NODES.length) + NODES.length) % NODES.length;
    let diff = index - curIndex;
    if (diff > NODES.length / 2) diff -= NODES.length;
    if (diff < -NODES.length / 2) diff += NODES.length;
    dial.target = Math.PI / 2 - (cur + diff) * step;
  }
  function turnBy(d) { const f = frontNode(); turnTo((f.index + d + NODES.length) % NODES.length); }

  function updateFocus(instant) {
    if (!phone) return;
    const f = frontNode();
    updateFocus.current = f;
    const write = () => {
      $('focusCount').textContent = `${f.index + 1} / ${NODES.length}`;
      $('focusTitle').textContent = f.title;
      $('focusDesc').textContent = f.desc;
      focus.classList.remove('is-swapping');
    };
    if (instant || RM.matches) { write(); return; }
    focus.classList.add('is-swapping');
    clearTimeout(updateFocus.timer);
    updateFocus.timer = setTimeout(write, 160);
  }

  function startDrag(e) {
    if (!phone || opened) return;
    dial.dragging = true; dial.moved = false; dial.target = null; dial.vel = 0;
    dial.startX = dial.lastX = e.clientX; dial.startAngle = dial.angle; dial.lastT = performance.now();
  }
  nodesEl.addEventListener('pointerdown', startDrag);
  addEventListener('pointermove', e => {
    mouse.x = e.clientX / W; mouse.y = e.clientY / H; mouse.px = e.clientX; mouse.py = e.clientY;
    if (!phone || !dial.dragging) return;
    const dx = e.clientX - dial.startX;
    if (Math.abs(dx) > 6) dial.moved = true;
    dial.angle = dial.startAngle - dx / (R * 1.1);
    const now = performance.now(), dtm = Math.max(1, now - dial.lastT);
    dial.vel = clamp(-((e.clientX - dial.lastX) / (R * 1.1)) / (dtm / 1000), -9, 9);
    dial.lastX = e.clientX; dial.lastT = now;
  });
  addEventListener('pointerup', () => {
    if (!dial.dragging) return;
    dial.dragging = false;
    if (RM.matches || !dial.moved) { dial.vel = 0; snap(); }
    setTimeout(() => { dial.moved = false; }, 0);
  });
  document.addEventListener('pointerleave', () => { mouse.px = mouse.py = -1e4; });
  /* Swipes that start outside the nodes (anywhere on the stage) also turn the dial. */
  universe.addEventListener('pointerdown', e => {
    if (e.target.closest('.node, .focus, button, a')) return;
    startDrag(e);
  });
  universe.addEventListener('touchmove', e => { if (phone && dial.dragging) e.preventDefault(); }, { passive: false });

  $('prevBtn').addEventListener('click', () => turnBy(-1));
  $('nextBtn').addEventListener('click', () => turnBy(1));
  $('enterBtn').addEventListener('click', () => open(frontNode()));

  /* ── Opening a section ────────────────────── */
  function renderPortal(n) {
    portalBody.innerHTML = `
      <p class="p-kicker">${esc(phone ? `${n.index + 1} / ${NODES.length}` : ORBITS[n.orbit].name)}</p>
      <h2 class="p-title" id="portalTitle">${esc(n.title)}</h2>
      <div>${CONTENT[n.id]()}</div>
      <div class="p-links"><p class="p-links-label">Connected to</p>${related(n.id).map(id => `<button class="p-chip" type="button" data-go="${id}">${esc(byId(id).title)}</button>`).join('')}</div>`;
  }
  function open(n) {
    if (opened) return;
    opened = n;
    const x = n.x + n.ox, y = n.y + n.oy;
    const far = Math.hypot(Math.max(x, W - x), Math.max(y, H - y));
    portal.style.setProperty('--px', x + 'px');
    portal.style.setProperty('--py', y + 'px');
    portal.style.setProperty('--pr', far + 40 + 'px');
    universe.style.setProperty('--ox', x + 'px');
    universe.style.setProperty('--oy', y + 'px');
    renderPortal(n);
    portal.hidden = false;
    portal.scrollTop = 0;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      portal.classList.add('is-open');
      universe.classList.add('is-leaving');
    }));
    universe.setAttribute('aria-hidden', 'true');
    universe.inert = true;
    setTimeout(() => $('portalClose').focus({ preventScroll: true }), RM.matches ? 0 : 420);
  }
  function close() {
    if (!opened) return;
    const n = opened;
    portal.classList.remove('is-open');
    universe.classList.remove('is-leaving');
    universe.removeAttribute('aria-hidden');
    universe.inert = false;
    setTimeout(() => { portal.hidden = true; opened = null; }, RM.matches ? 0 : 800);
    if (phone) $('enterBtn').focus({ preventScroll: true }); else n.el.focus({ preventScroll: true });
  }
  $('portalClose').addEventListener('click', close);
  portal.addEventListener('click', e => {
    const go = e.target.closest('[data-go]');
    if (go) {
      const n = byId(go.dataset.go);
      opened = n;
      portalBody.style.opacity = '0';
      setTimeout(() => {
        renderPortal(n); portal.scrollTop = 0; portalBody.style.opacity = '';
        if (phone) turnTo(n.index);
        $('portalTitle').setAttribute('tabindex', '-1'); $('portalTitle').focus({ preventScroll: true });
      }, RM.matches ? 0 : 220);
      return;
    }
    const copy = e.target.closest('[data-copy]');
    if (copy) {
      Promise.resolve().then(() => navigator.clipboard.writeText(copy.dataset.copy))
        .then(() => { copy.textContent = 'Copied'; }, () => { copy.textContent = 'Select the address above to copy'; });
    }
  });
  portalBody.style.transition = 'opacity .2s ease';

  addEventListener('keydown', e => {
    if (e.key === 'Escape' && opened) { close(); return; }
    if (opened) {
      if (e.key === 'Tab') {
        const f = portal.querySelectorAll('button, a[href]');
        const first = f[0], lastEl = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); lastEl.focus(); }
        else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); first.focus(); }
      }
      return;
    }
    if (phone && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); turnBy(e.key === 'ArrowLeft' ? -1 : 1); }
  });

  /* ── Loop ─────────────────────────────────── */
  function frame(now) {
    const dt = Math.min(.05, (now - (last || now)) / 1000); last = now;
    if (!document.hidden && !(opened && portal.classList.contains('is-open'))) {
      update(dt); draw(); placeCard();
    }
    requestAnimationFrame(frame);
  }
  addEventListener('resize', resize);
  resize();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
  dial.angle = Math.PI / 2;
  updateFocus(true);
  requestAnimationFrame(frame);
}
