/* The card deck (index.html, deck.css).
 *
 * Seven cards in a stack, dealt off the top by the scroll itself. Every card and every
 * overlay has a hash, so anything on the page can be linked to:
 *   #about … #contact      a card (the hero is the bare URL)
 *   #work/<slug>           a case study, from content/work.json
 *   #writing               the posts
 *   #chat                  the hero, with the cursor in the question box
 * Hashes belonging to the paper site go to /paper.html (toPaper, in index.html).
 */
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const wide = matchMedia('(min-width: 1240px)');
  // Phones have no deck: the same sections, full-bleed, on a page that scrolls.
  // The same query is in deck.css ("Phones").
  const flat = matchMedia('(max-width: 759px), (max-width: 1239px) and (max-height: 500px)');
  const cards = $$('.card');
  const keys = cards.map((c) => c.dataset.card);
  const rail = $$('.rail button');
  const mNav = $$('.m-nav a');
  const desk = $('#desk');
  let idx = 0;
  let over = null;      // the open overlay element
  let pushed = false;   // it was opened from this page, so Back returns to the desk
  let subNav = false;   // navigated inside an overlay, so Back shouldn't bounce back into it

  const h = (tag, props = {}, ...kids) => {
    const el = Object.assign(document.createElement(tag), props);
    el.append(...kids);
    return el;
  };

  /* ---- The deck ---- */

  function paint() {
    cards.forEach((c, i) => {
      const r = i - idx;
      c.dataset.pos = r < 0 ? 'past' : r > 2 ? 'rest' : r;
      // On the inside, not the card: a click on a waiting card must still land.
      $('.card-in', c).inert = !flat.matches && r !== 0;
    });
    rail.forEach((b, i) => (i === idx ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')));
    mNav.forEach((a, i) => (i === idx ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
    if (flat.matches) tell(idx);
  }

  // Where the deck is, for js/light.js, which tints the light to the top card.
  // Desktop tells it from pose() and atRest(); a phone has no pos, only the section.
  function tell(p) {
    window.deckPos = p;
    dispatchEvent(new Event('deckpos'));
  }

  function goTo(i, keepHash, smooth) {
    i = Math.max(0, Math.min(cards.length - 1, i));
    if (flat.matches) {
      // Same section: an overlay just closed over it, so leave the scroll alone.
      if (i !== idx) cards[i].scrollIntoView({ behavior: smooth ? 'smooth' : 'instant' });
      idx = i;
      paint();
    } else {
      target = i;
      scrubbed = false;
      clearTimeout(restT);
      follow(10);
    }
    if (!keepHash) history.replaceState(history.state, '', cardURL());
  }
  const cardURL = () => (idx ? '#' + keys[idx] : location.pathname + location.search);

  // On a phone the scroll decides which section is current, and the URL follows.
  const spy = new IntersectionObserver((seen) => {
    if (!flat.matches || over || document.documentElement.classList.contains('chat-open') || document.documentElement.classList.contains('menu-open')) return;
    const hit = seen.find((s) => s.isIntersecting);
    if (!hit || /^#(work\/|writing|chat)/.test(location.hash)) return;
    idx = cards.indexOf(hit.target);
    paint();
    history.replaceState(history.state, '', cardURL());
  }, { rootMargin: '-45% 0px -54% 0px' });

  flat.addEventListener('change', () => {
    if (!flat.matches && typeof closeChat === 'function') closeChat();
    if (!flat.matches && typeof closeMenu === 'function') closeMenu();
    clearTimeout(restT);
    target = idx;
    atRest();
    paint();
    if (flat.matches) cards[idx].scrollIntoView({ behavior: 'instant' });
    else scrollTo(0, 0);
  });

  const canScroll = (dir) => {
    const s = $('.card-scroll', cards[idx]);
    return dir > 0 ? s.scrollTop + s.clientHeight < s.scrollHeight - 2 : s.scrollTop > 2;
  };

  // Nested scrollables (chat log, quote reader, editor pane) scroll before the deck moves.
  const inLog = (el, dir) => {
    const l = el.closest('.log, .quote-body, .pane');
    return l && (dir > 0 ? l.scrollTop + l.clientHeight < l.scrollHeight - 2 : l.scrollTop > 2);
  };

  /* ---- Scrolling through the deck ----
   * `pos` is where the deck is, in cards: 2.4 is the third card 40% dealt. The
   * scroll moves `target` and pos runs after it, so a card goes exactly as far as
   * it is pushed, and comes back if it is pulled. Nothing plays by itself except
   * the last bit, squaring the deck up once the scrolling stops. */

  let pos = 0, target = 0;
  let raf = 0, tickT = 0, rate = 10, restT = 0;
  let scrubbed = false;   // the scroll moved it, so the URL is owed an update
  let ready = false;      // until then a move is a jump: deep links aren't dealt to
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const perCard = () => Math.max(380, Math.min(640, innerHeight * 0.6));   // px of scroll

  // The waiting places: down (% of height), scale, brightness, opacity. At rest the
  // data-pos rules in deck.css hold the cards, so the two have to agree.
  const PLACES = [[0, 1, 1, 1], [3.5, 0.965, 0.78, 1], [7, 0.93, 0.56, 1], [10, 0.9, 0.4, 0]];

  function pose() {
    const base = Math.floor(pos);
    // Slow off the mark, then away: squared, so the card accelerates as it leaves
    // and there is a little give around every card that is sitting square.
    const gone = (pos - base) ** 2;
    cards.forEach((c, i) => {
      const s = c.style;
      const r = i - base - gone;
      s.zIndex = 100 - i;
      // The card being gone to is never hidden, or it couldn't take the focus yet.
      s.visibility = i !== idx && (i < base || r >= 3) ? 'hidden' : 'visible';
      if (i <= base) {
        const t = i < base ? 1 : gone;
        s.transform = `translateY(${-112 * t}%) rotate(${-2.4 * t}deg)`;
        s.filter = 'none';
        s.opacity = 1;
        return;
      }
      const a = Math.min(2, Math.floor(r)), k = Math.min(1, r - a);
      const [y, scale, light, op] = PLACES[a].map((v, n) => v + (PLACES[a + 1][n] - v) * k);
      const peek = (n) => (n ? `var(--peek-${n})` : '0rem');
      s.transform = `translateY(calc(${y}% + ${peek(a)} * ${1 - k} + ${peek(a + 1)} * ${k})) scale(${scale})`;
      // Greyscale while it waits; colour comes in as it is brought up (deck.css says so too).
      s.filter = `brightness(${light}) grayscale(${Math.min(1, r)})`;
      s.opacity = op;
    });
    tell(pos);
  }

  const unpose = () => cards.forEach((c) => ['z-index', 'visibility', 'transform', 'filter', 'opacity'].forEach((p) => c.style.removeProperty(p)));

  function atRest() {
    cancelAnimationFrame(raf);
    raf = 0;
    pos = target;
    desk.classList.remove('moving');
    unpose();
    if (!flat.matches) tell(pos);
    // Coming back up, a card shows its end; going on, its beginning.
    cards.forEach((c, i) => {
      const sc = $('.card-scroll', c);
      if (i !== idx) sc.scrollTop = i < idx && i !== 0 ? sc.scrollHeight : 0;
    });
    if (scrubbed && !over) history.replaceState(history.state, '', cardURL());
    scrubbed = false;
  }

  function follow(speed) {
    rate = speed;
    const i = Math.round(target);
    if (i !== idx || !ready) { idx = i; paint(); }
    if (!ready || still.matches) { if (target === i) atRest(); return; }
    if (pos === target && target === i) return;
    if (raf) return pose();
    desk.classList.add('moving');
    pose();
    tickT = performance.now();
    raf = requestAnimationFrame(tick);
  }

  function tick() {
    const now = performance.now();
    pos += (target - pos) * (1 - Math.exp(-rate * Math.min(50, now - tickT) / 1000));
    tickT = now;
    if (Math.abs(target - pos) < 0.002) {
      pos = target;
      if (Number.isInteger(target)) return atRest();
    }
    pose();
    raf = requestAnimationFrame(tick);
  }

  // `need` is how much of a card has to be dealt for it to carry on when let go.
  let way = 1;
  function settle(need) {
    const base = Math.floor(target), part = target - base;
    target = part && (way > 0 ? part > need : part > 1 - need) ? base + 1 : base;
    follow(10);
  }

  function scrub(px, min, max) {
    way = Math.sign(px);
    let to = target + px / perCard();
    if (min !== undefined) to = Math.max(min, to);
    if (max !== undefined) to = Math.min(max, to);
    target = Math.max(0, Math.min(cards.length - 1, to));
    scrubbed = true;
    follow(20);
  }

  // One card per scroll gesture: absorbs trackpad inertia and inner-scroll
  // spillover so a flick never skips past a card, while still playing the full
  // pose() reveal transition.
  let lastWheelT = 0, lastAbs = 0, accum = 0, accumDir = 0;
  let locked = false, lockedDir = 0, triggerT = 0, innerLocked = false;
  desk.addEventListener('wheel', (e) => {
    if (flat.matches || e.ctrlKey || over || !e.deltaY) return;
    const px = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? innerHeight : 1);
    const now = performance.now(), abs = Math.abs(px), dir = Math.sign(px);
    const gap = now - lastWheelT;
    const spike = abs > lastAbs * 1.6 + 12;

    if (gap > 140) {
      locked = false;
      innerLocked = false;
      accum = 0;
    }
    lastWheelT = now;

    // Let the chat log or a tall card scroll natively before moving the deck.
    if (!raf && Number.isInteger(target) && (inLog(e.target, dir) || (e.target.closest('.card-scroll') && canScroll(dir)))) {
      innerLocked = true;
      accum = 0;
      lastAbs = abs;
      return;
    }

    e.preventDefault();

    // Absorb leftover inertia after hitting the end of an inner scroll area.
    if (innerLocked) {
      if (spike && dir === accumDir) innerLocked = false;
      else { lastAbs = abs; return; }
    }

    // Absorb the coasting tail of a swipe that already dealt a card.
    if (locked) {
      const canFlip = dir !== lockedDir && now - triggerT > 260;
      const newSwipe = dir === lockedDir && now - triggerT > 380 && spike;
      if (!canFlip && !newSwipe) { lastAbs = abs; return; }
      locked = false;
      accum = 0;
    }
    lastAbs = abs;

    if (dir !== accumDir) { accum = 0; accumDir = dir; }
    accum += px;
    if (Math.abs(accum) < 35) return;

    const next = idx + dir;
    accum = 0;
    if (next < 0 || next >= cards.length) return;
    locked = true;
    lockedDir = dir;
    triggerT = now;
    goTo(next);
  }, { passive: false });

  // Touch: the finger has hold of the card, clamped to one card per drag, and
  // only if the card was already at that end when it went down.
  let touch = null;
  desk.addEventListener('touchstart', (e) => {
    touch = !flat.matches && !over && !inLog(e.target, 1) && !inLog(e.target, -1) && e.touches.length === 1
      ? { x: e.touches[0].clientX, y: e.touches[0].clientY, from: idx, down: !!raf || !canScroll(1), up: !!raf || !canScroll(-1), has: false } : null;
  }, { passive: true });
  desk.addEventListener('touchmove', (e) => {
    if (!touch) return;
    const { clientX: x, clientY: y } = e.touches[0];
    const dy = touch.y - y;
    if (!touch.has) {
      if (Math.hypot(dy, touch.x - x) < 8) return;
      if (Math.abs(dy) < Math.abs(touch.x - x) || !(dy > 0 ? touch.down : touch.up)) { touch = null; return; }
      touch.has = true;
      clearTimeout(restT);
    }
    if (e.cancelable) e.preventDefault();
    touch.y = y;
    if (dy) scrub(dy, touch.from - 1, touch.from + 1);
  }, { passive: false });
  const letGo = () => { if (touch?.has) settle(0.15); touch = null; };
  desk.addEventListener('touchend', letGo);
  desk.addEventListener('touchcancel', letGo);

  let quoteIdx = 0;
  function showQuote(n) {
    const panels = $$('[data-quote-panel]');
    if (!panels.length) return;
    quoteIdx = (n + panels.length) % panels.length;
    panels.forEach((p, i) => { p.hidden = i !== quoteIdx; });
    $$('[data-quote-tab]').forEach((t, i) => t.setAttribute('aria-selected', i === quoteIdx ? 'true' : 'false'));
    const count = $('#quote-count');
    if (count) count.textContent = `${String(quoteIdx + 1).padStart(2, '0')} / ${String(panels.length).padStart(2, '0')}`;
    const body = $('.quote-body', panels[quoteIdx]);
    if (body) body.scrollTop = 0;
  }

  desk.addEventListener('click', (e) => {
    const qt = e.target.closest('[data-quote-tab]');
    if (qt) return showQuote(+qt.dataset.quoteTab);
    const qs = e.target.closest('[data-quote-step]');
    if (qs) return showQuote(quoteIdx + +qs.dataset.quoteStep);
    const b = e.target.closest('[data-go]');
    if (b) {
      const to = b.dataset.go;
      return goTo(to === 'next' ? idx + 1 : to === 'top' ? 0 : +to);
    }
    const c = e.target.closest('.card');
    if (c && !flat.matches && cards.indexOf(c) > idx) goTo(cards.indexOf(c));
  });

  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (location.hash === '#chat') route(); else location.hash = '#chat';
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (over) {
      if (e.key === 'Escape') {
        if (over.id === 'writing' && !$('#article').hidden) location.hash = '#writing';
        else close();
      }
      else if (over.id === 'case' && e.key === 'ArrowRight') look(step + 1);
      else if (over.id === 'case' && e.key === 'ArrowLeft') look(step - 1);
      else if (over.id === 'case' && wide.matches && /^[-+=0]$/.test(e.key)) {
        if (e.key === '0') look(step);
        else zoomAt(e.key === '-' ? 0.8 : 1.25, view.clientWidth / 2, view.clientHeight / 2);
      }
      return;
    }
    if (e.target.closest('input')) { if (e.key === 'Escape') e.target.blur(); return; }
    if (flat.matches) return;
    if (e.key === ' ' && e.target.closest('button, a')) return;
    const dir = { ArrowDown: 1, PageDown: 1, ' ': e.shiftKey ? -1 : 1, ArrowUp: -1, PageUp: -1 }[e.key];
    if (dir) {
      e.preventDefault();
      if (canScroll(dir)) {
        const s = $('.card-scroll', cards[idx]);
        s.scrollBy({ top: dir * (e.key.startsWith('Arrow') ? 90 : s.clientHeight * 0.85), behavior: 'smooth' });
      } else if (!e.repeat) goTo(idx + dir);
    } else if (e.key === 'Home') goTo(0);
    else if (e.key === 'End') goTo(cards.length - 1);
  });

  /* ---- Overlays ---- */

  // Each one grows out of whatever was clicked to open it.
  let from = null;
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (a) from = a;
    if (e.target.closest('[data-close]')) close();
  }, true);

  function show(el) {
    if (over === el) return;
    if (over) hide();
    const r = from && from.isConnected && from.getBoundingClientRect();
    el.style.setProperty('--ox', r ? r.left + r.width / 2 + 'px' : '50%');
    el.style.setProperty('--oy', r ? r.top + r.height / 2 + 'px' : '50%');
    clearTimeout(el.hideTimer);
    el.hidden = false;
    el.offsetWidth;               // the small state has to be laid out first
    el.classList.add('on');
    el.opener = from;
    over = el;
    desk.inert = true;
    document.documentElement.classList.add('locked');
    el.focus({ preventScroll: true });
  }

  function hide() {
    const el = over;
    if (!el) return;
    over = null;
    desk.inert = false;
    document.documentElement.classList.remove('locked');
    el.classList.remove('on');
    el.hideTimer = setTimeout(() => { el.hidden = true; }, 450);
    if (el.opener && el.opener.isConnected) el.opener.focus({ preventScroll: true });
    from = null;
  }

  function close() {
    if (pushed && !subNav) return history.back();
    subNav = false;
    history.replaceState(null, '', cardURL());
    hide();
  }

  /* ---- Case studies ---- */

  const load = (url) => fetch(url).then((r) => { if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); });
  let work;
  const getWork = () => (work ||= load('/content/work.json').catch((e) => { work = null; throw e; }));

  const world = $('#world');
  const view = $('#view');
  // What the camera frames at each step, in rem on the board: x, y, w, h, fill.
  const BOARD = { w: 284, h: 86 };
  const STEPS = [
    ['OVERVIEW', 0, 0, BOARD.w, BOARD.h, 1],
    ['SUMMARY', 12, 8, 54, 70, 0.88],
    ['PROBLEM', 78, 8, 58, 70, 0.88],
    ['DECISIONS', 148, 8, 54, 70, 0.88],
    ['OUTCOME', 214, 8, 58, 70, 0.88],
    ['ARTIFACTS', 12, 84, 260, 74, 0.92],
  ];
  const ANCHOR = ['.sum', '.sum', '.prob', '.dec', '.out', '.gal'];
  let step = 0;
  /* The sidebar, Figma's pages and layers: PAGES are the steps; LAYERS are the panels on
     the current page (all of them on Overview) and, on the others, what's inside each panel.
     A layer zooms the camera to its element and outlines it; hovering one highlights it.
     Narrower than the desk only the pages show, as a bar along the bottom. */
  const title = (t) => t.charAt(0) + t.slice(1).toLowerCase();
  const ON_PAGE = [['.panel'], ['.sum'], ['.prob', '.viz'], ['.dec'], ['.out', '.hind'], ['.gal']];
  const PANEL_NAME = { sum: 'Summary', prob: 'The problem', out: 'The outcome', hind: 'In hindsight', gal: 'Artifacts' };
  const ICON = {
    frame: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 1.5v13M11 1.5v13M1.5 5h13M1.5 11h13"/></svg>',
    text: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3.5h10M8 3.5v9.5"/></svg>',
    rect: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2.5" y="3.5" width="11" height="9"/></svg>',
  };
  const pagesEl = h('div', { className: 'pages', role: 'list' });
  const layersEl = h('div', { className: 'layers', role: 'list' });
  const hint = h('p', { className: 'canvas-hint', textContent: `Drag to pan · ${/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'} + scroll or pinch to zoom · 0 to fit` });
  $('#steps').append(h('h4', { className: 'side-h', textContent: 'Pages' }), pagesEl,
    h('h4', { className: 'side-h', textContent: 'Layers' }), layersEl, hint);
  STEPS.forEach(([label], i) => pagesEl.append(h('button', { className: 'pg', textContent: title(label), onclick: () => look(i) })));

  let selected = null;
  const select = (el, row) => {
    selected?.classList.remove('is-sel');
    $$('.layer[aria-current]', layersEl).forEach((r) => r.removeAttribute('aria-current'));
    selected = el;
    if (el) { el.classList.add('is-sel'); row?.setAttribute('aria-current', 'true'); }
  };
  function layerRow(el, name, icon, depth) {
    const row = h('button', { className: 'layer', type: 'button' });
    row.style.setProperty('--d', depth);
    row.innerHTML = ICON[icon];
    row.append(h('span', { textContent: name }));
    row.onclick = () => { select(el, row); frameEl(el); };
    row.onmouseenter = () => el.classList.add('is-hl');
    row.onmouseleave = () => el.classList.remove('is-hl');
    return row;
  }
  function paintLayers() {
    select(null);
    $$('.is-hl', world).forEach((x) => x.classList.remove('is-hl'));
    const rows = [];
    $$(ON_PAGE[step].join(','), world).forEach((pn) => {
      const kind = [...pn.classList].find((c) => c !== 'panel');
      const name = kind === 'gal'
        ? ($('h4', pn)?.textContent || title($('h3', pn)?.textContent || 'Artifacts'))
        : (PANEL_NAME[kind] || title($('h3', pn)?.textContent || kind));
      rows.push(layerRow(pn, name, 'frame', 0));
      if (step === 0) return;
      $$(':scope > h2, :scope > h4, :scope > p, :scope > dl > div, :scope > strong, :scope > ul > li, :scope > .viz-part, :scope > .case-ext, :scope > .gal-grid > .media-fig', pn).forEach((c) => {
        const box = c.matches('.viz-part, .media-fig');
        const nm = c.matches('dl > div')
          ? title($('dt', c).textContent)
          : box
            ? (c.dataset.layer || $('figcaption', c)?.textContent || 'Visual')
            : c.textContent;
        rows.push(layerRow(c, nm, box ? 'rect' : 'text', 1));
      });
    });
    layersEl.replaceChildren(...rows);
  }

  /* The case study is a canvas on the desk: the steps fly the camera to a framing, and in
     between it is free to pan (wheel, trackpad, drag) and zoom (pinch, Cmd/Ctrl + wheel,
     + and -, 0 to refit). ZOOM bounds the scale against the board fitted to the view, and
     the board can't be pushed more than 3/4 of the view out of sight. The dot grid is the
     view's background, kept in step with the camera, so it never runs out. */
  const ZOOM = { min: 0.6, max: 6 };   // x the scale that fits the whole board
  const cam = { x: 0, y: 0, s: 1 };
  const remPx = () => parseFloat(getComputedStyle(document.documentElement).fontSize);
  const fitScale = () => Math.min(view.clientWidth / (BOARD.w * remPx()), view.clientHeight / (BOARD.h * remPx()));
  function place(animate) {
    world.classList.toggle('move', !!animate);
    view.classList.toggle('move', !!animate);
    world.style.transform = `translate(${cam.x.toFixed(1)}px,${cam.y.toFixed(1)}px) scale(${cam.s.toFixed(4)})`;
    const pitch = 2.4 * remPx() * cam.s;
    view.style.backgroundSize = `${pitch.toFixed(2)}px ${pitch.toFixed(2)}px`;
    view.style.backgroundPosition = `${cam.x.toFixed(1)}px ${cam.y.toFixed(1)}px`;
  }
  function clampCam() {
    const fit = fitScale();
    const maxS = Math.max(fit * ZOOM.max, 2.5);
    cam.s = Math.min(maxS, Math.max(fit * ZOOM.min, cam.s));
    const r = remPx(), W = BOARD.w * r * cam.s, H = BOARD.h * r * cam.s, vw = view.clientWidth, vh = view.clientHeight;
    cam.x = Math.min(vw * 0.75, Math.max(vw * 0.25 - W, cam.x));
    cam.y = Math.min(vh * 0.75, Math.max(vh * 0.25 - H, cam.y));
  }
  function zoomAt(f, px, py) {
    const s0 = cam.s;
    cam.s *= f;
    clampCam();
    const k = cam.s / s0;
    cam.x = px - (px - cam.x) * k;
    cam.y = py - (py - cam.y) * k;
    clampCam();
    place();
  }

  function frameEl(el) {
    if (!wide.matches) return el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    let x = 0, y = 0;
    for (let n = el; n && n !== world; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
    const w = el.offsetWidth, ht = el.offsetHeight;
    // A small layer (one line of text) would fill the screen: stop a little past life size.
    // Media figures can zoom closer so detailed spreadsheets and UI are crisp and readable.
    const isMedia = el.matches('.media-fig');
    const maxS = Math.max(fitScale() * ZOOM.max, 2.5);
    cam.s = Math.min(maxS, isMedia ? 2.2 : 1.25, Math.min(view.clientWidth / w, view.clientHeight / ht) * (isMedia ? 0.86 : 0.8));
    cam.x = (view.clientWidth - w * cam.s) / 2 - x * cam.s;
    cam.y = (view.clientHeight - ht * cam.s) / 2 - y * cam.s;
    place(true);
  }

  function look(i, jump) {
    const maxStep = world.classList.contains('has-gal') ? STEPS.length - 1 : STEPS.length - 2;
    step = Math.max(0, Math.min(maxStep, i));
    $$('.pg', pagesEl).forEach((b, j) => (j === step ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')));
    paintLayers();
    if (!wide.matches) {
      world.style.transform = '';
      view.style.backgroundSize = view.style.backgroundPosition = '';
      if (jump) view.scrollTop = 0;
      else $(ANCHOR[step], world)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    view.scrollTop = 0;
    const rem = remPx();
    const [, x, y, w, ht, fill] = STEPS[step];
    cam.s = Math.min(view.clientWidth / (w * rem), view.clientHeight / (ht * rem)) * fill;
    cam.x = (view.clientWidth - w * rem * cam.s) / 2 - x * rem * cam.s;
    cam.y = (view.clientHeight - ht * rem * cam.s) / 2 - y * rem * cam.s;
    place(!jump);
  }
  addEventListener('resize', () => { if (over && over.id === 'case' && wide.matches) look(step, true); });
  wide.addEventListener('change', () => { if (over && over.id === 'case') look(step, true); });

  // Wheel: pan; with Ctrl/Cmd (a trackpad pinch arrives as Ctrl + wheel) zoom at the pointer.
  view.addEventListener('wheel', (e) => {
    if (!wide.matches) return;
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? view.clientHeight : 1;
    const box = view.getBoundingClientRect();
    if (e.ctrlKey || e.metaKey) {
      const d = Math.max(-60, Math.min(60, e.deltaY * unit));
      return zoomAt(Math.exp(-d * 0.01), e.clientX - box.left, e.clientY - box.top);
    }
    let dx = e.deltaX * unit, dy = e.deltaY * unit;
    if (e.shiftKey && !dx) [dx, dy] = [dy, 0];
    cam.x -= dx;
    cam.y -= dy;
    clampCam();
    place();
  }, { passive: false });

  // Drag to pan with one pointer, pinch to zoom with two. A drag only starts past a few
  // pixels, so a click on a link inside a panel still lands.
  const pts = new Map();
  let drag = null;
  view.addEventListener('pointerdown', (e) => {
    if (!wide.matches || (e.pointerType === 'mouse' && e.button !== 0)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    drag = { moved: false, pinch: null };
    view.classList.add('grabbing');
  });
  view.addEventListener('pointermove', (e) => {
    const p0 = pts.get(e.pointerId);
    if (!p0 || !drag) return;
    const p1 = { x: e.clientX, y: e.clientY };
    pts.set(e.pointerId, p1);
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const box = view.getBoundingClientRect();
      if (drag.pinch) zoomAt(dist / drag.pinch, (a.x + b.x) / 2 - box.left, (a.y + b.y) / 2 - box.top);
      drag.pinch = dist;
      drag.moved = true;
      return;
    }
    if (!drag.moved) {
      const start = drag.start ||= p0;
      if (Math.hypot(p1.x - start.x, p1.y - start.y) < 4) { pts.set(e.pointerId, start); return; }
      drag.moved = true;
      view.setPointerCapture(e.pointerId);
    }
    cam.x += p1.x - p0.x;
    cam.y += p1.y - p0.y;
    clampCam();
    place();
  });
  const lift = (e) => {
    pts.delete(e.pointerId);
    if (pts.size < 2 && drag) drag.pinch = null;
    if (!pts.size) view.classList.remove('grabbing');
  };
  view.addEventListener('pointerup', lift);
  view.addEventListener('pointercancel', lift);
  // Safari's trackpad pinch is a gesture event, not a Ctrl + wheel.
  let gesture = 1;
  view.addEventListener('gesturestart', (e) => { if (wide.matches) { e.preventDefault(); gesture = 1; } });
  view.addEventListener('gesturechange', (e) => {
    if (!wide.matches) return;
    e.preventDefault();
    const box = view.getBoundingClientRect();
    zoomAt(e.scale / gesture, e.clientX - box.left, e.clientY - box.top);
    gesture = e.scale;
  });
  // A drag that ends over a link must not follow it.
  view.addEventListener('click', (e) => { if (drag?.moved) { e.preventDefault(); e.stopPropagation(); } drag = null; }, true);

  const panel = (cls, title, ...kids) => h('section', { className: 'panel ' + cls }, h('h3', { textContent: title }), ...kids);
  const p = (text) => h('p', { textContent: text });
  const vizPart = (cls, layer, ...kids) => {
    const el = h('div', { className: 'viz-part ' + cls }, ...kids);
    el.dataset.layer = layer;
    return el;
  };
  function arrow(left) {
    const t = document.createElement('template');
    t.innerHTML = `<svg viewBox="0 0 80 24" aria-hidden="true" style="left:${left}rem"><path d="M0 12h70M60 4l10 8-10 8"/></svg>`;
    return t.content;
  }

  function buildVisual(v) {
    const type = v?.type;
    const kids = [];

    if (type === 'axon-labs-flow') {
      const stages = [
        ['01', 'FIGJAM', 'Flows & logic', 'Align before pixels', 'muted'],
        ['02', 'AXON LABS', 'Next.js · MUI · Vercel', 'Live branch URLs', 'sage'],
        ['03', 'PRODUCTION', 'Inspectable tokens', 'AI-assisted tickets', 'violet'],
      ];
      const flow = vizPart('viz-flow', '3-surface flow', ...stages.flatMap(([n, name, sub, note, tone], i) => {
        const card = h('div', { className: 'viz-node tone-' + tone },
          h('span', { className: 'vn-k', textContent: n }),
          h('strong', { textContent: name }),
          h('span', { className: 'vn-s', textContent: sub }),
          h('em', { textContent: note }));
        return i < stages.length - 1 ? [card, h('span', { className: 'viz-arr', textContent: '→', 'aria-hidden': 'true' })] : [card];
      }));
      const bars = vizPart('viz-compare', 'Cycle time comparison',
        h('div', { className: 'vc-row' },
          h('span', { className: 'vc-lbl', textContent: 'OLD · FIGMA SPECS' }),
          h('div', { className: 'vc-track' }, h('i', { className: 'vc-old', style: 'width:92%' })),
          h('span', { className: 'vc-val', textContent: 'WEEKS' })),
        h('div', { className: 'vc-row' },
          h('span', { className: 'vc-lbl', textContent: 'NEW · AXON LABS' }),
          h('div', { className: 'vc-track' }, h('i', { className: 'vc-new', style: 'width:18%' })),
          h('span', { className: 'vc-val sage', textContent: 'HOURS' })));
      kids.push(flow, bars);
    } else if (type === 'pwc-architecture') {
      const legacy = h('div', { className: 'viz-chips' },
        ...['Sketch', 'Abstract', 'InVision', 'Zeplin'].map((t) => h('span', { className: 'viz-chip is-old', textContent: t })));
      const hub = h('div', { className: 'viz-node tone-sage viz-hub' },
        h('strong', { textContent: 'FIGMA · APPKIT' }),
        h('span', { className: 'vn-s', textContent: '120+ designers · -3.5 hrs/wk' }));
      const migrate = vizPart('viz-migrate', 'Tool consolidation', legacy, h('span', { className: 'viz-arr', textContent: '→', 'aria-hidden': 'true' }), hub);
      const pillars = vizPart('viz-pillars', 'Governance pillars',
        ...[
          ['PATTERNS', '12 shipped · 86 reqs', 'violet'],
          ['PLAYBOOKS', '30–40 SOPs · 5 GPTs', 'sky'],
          ['A11Y TOKENS', 'Glass + high-contrast', 'sage'],
        ].map(([k, s, tone]) => h('div', { className: 'viz-node tone-' + tone },
          h('strong', { textContent: k }),
          h('span', { className: 'vn-s', textContent: s }))));
      kids.push(migrate, pillars);
    } else if (type === 'axon-adoption') {
      const head = vizPart('viz-stat', 'Codebase adoption',
        h('div', { className: 'vs-head' },
          h('span', { className: 'vs-k', textContent: '1M+ LOC CODEBASE · 4-LIBRARY DASHBOARD' }),
          h('strong', { className: 'vs-n', textContent: '0% → 57%' })),
        h('div', { className: 'vc-track vs-main' }, h('i', { className: 'tone-sage', style: 'width:57%' })),
        h('div', { className: 'viz-chips' },
          ...['Tokens-first MUI', 'Prioritization tiering', '57 hospitals', 'Clinical calculators'].map((t) =>
            h('span', { className: 'viz-chip', textContent: t }))));
      const ai = vizPart('viz-ai', 'Human & agent layer',
        h('div', { className: 'viz-node tone-violet' }, h('strong', { textContent: 'ASK AXON' }), h('span', { className: 'vn-s', textContent: 'System guidance' })),
        h('div', { className: 'viz-node tone-sage' }, h('strong', { textContent: 'CLAUDE SKILLS' }), h('span', { className: 'vn-s', textContent: 'Agent-ready rules' })),
        h('span', { className: 'viz-arr', textContent: '→', 'aria-hidden': 'true' }),
        h('div', { className: 'viz-node tone-sky' }, h('strong', { textContent: '65+ ENGS' }), h('span', { className: 'vn-s', textContent: '+ Coding agents' })));
      kids.push(head, ai);
    } else if (type === 'puffin-pipeline') {
      const top = vizPart('viz-pipe', 'Worktree pipeline',
        h('div', { className: 'viz-node tone-muted' }, h('span', { className: 'vn-k', textContent: '01' }), h('strong', { textContent: 'SPEC' }), h('span', { className: 'vn-s', textContent: 'Constraints & states' })),
        h('span', { className: 'viz-arr', textContent: '→', 'aria-hidden': 'true' }),
        h('div', { className: 'viz-node tone-sky' }, h('span', { className: 'vn-k', textContent: '02' }), h('strong', { textContent: 'WORKTREES' }), h('span', { className: 'vn-s', textContent: 'Isolated parallel branches' })),
        h('span', { className: 'viz-arr', textContent: '→', 'aria-hidden': 'true' }),
        h('div', { className: 'viz-node tone-sage' }, h('span', { className: 'vn-k', textContent: '04' }), h('strong', { textContent: 'APP STORE' }), h('span', { className: 'vn-s', textContent: 'iOS · WatchOS · Live' })));
      const review = vizPart('viz-roundtable', 'Cross-model diff review',
        h('span', { className: 'vr-k', textContent: '03 · CROSS-MODEL DIFF REVIEW' }),
        h('div', { className: 'viz-chips' },
          ...[['Claude', 'violet'], ['ChatGPT', 'sage'], ['Gemini', 'sky'], ['Grok', 'coral']].map(([m, tone]) =>
            h('span', { className: 'viz-chip tone-' + tone, textContent: m }))));
      kids.push(top, review);
    }

    return panel('viz', v?.label || 'DIAGRAM', ...kids, h('small', { textContent: v?.caption || '' }));
  }

  function paintCase(c) {
    $('#crumb').textContent = `${c.tag} / ${c.crumb}`;
    const sumKids = [h('h2', { textContent: c.headline })];
    if (c.lede) sumKids.push(h('p', { className: 'sum-lede', textContent: c.lede }));
    sumKids.push(h('dl', {}, ...c.rows.map(([k, v]) => h('div', {}, h('dt', { textContent: k }), h('dd', { textContent: v })))));
    if (c.link) {
      sumKids.push(h('a', { className: 'case-ext', href: c.link.href, target: '_blank', rel: 'noopener', textContent: c.link.label }));
    }
    const decisions = c.decisions.map((d, i) => {
      const kids = typeof d === 'string'
        ? [p(d)]
        : [h('h4', { textContent: d.title }), p(d.body)];
      const el = panel('dec', `DECISION 0${i + 1}`, ...kids);
      el.style.setProperty('--i', i);
      return el;
    });
    const galleries = (c.galleries || []).map((g, i) => {
      const figs = g.items.map((it) => {
        const fig = h('figure', { className: 'media-fig' },
          h('div', { className: 'media-frame' },
            h('img', { src: it.src, alt: it.alt, width: it.w, height: it.h, loading: 'lazy', decoding: 'async' })),
          h('figcaption', { textContent: it.caption }));
        fig.dataset.layer = it.alt;
        fig.onclick = () => { if (wide.matches) frameEl(fig); };
        return fig;
      });
      const el = panel('gal', g.kicker, h('h4', { textContent: g.title }), h('div', { className: 'gal-grid' }, ...figs));
      el.style.setProperty('--g', i);
      return el;
    });
    const hasGal = galleries.length > 0;
    BOARD.h = hasGal ? 164 : 86;
    STEPS[0][4] = BOARD.h;
    world.classList.toggle('has-gal', hasGal);
    const artBtn = $$('.pg', pagesEl)[5];
    if (artBtn) artBtn.hidden = !hasGal;
    world.replaceChildren(
      panel('sum', c.eyebrow, ...sumKids),
      arrow(68), panel('prob', 'THE PROBLEM', p(c.problem)), buildVisual(c.visual),
      arrow(138), ...decisions,
      arrow(204), panel('out', 'THE OUTCOME',
        h('strong', { className: 'gr' + (c.metric.length > 6 ? ' long' : ''), textContent: c.metric }),
        h('ul', {}, ...c.outcomes.map((t) => h('li', { textContent: t })))),
      panel('hind', 'IN HINDSIGHT', p(c.hind)),
      ...galleries);
  }

  /* ---- Writing ---- */

  let posts;
  const getPosts = () => (posts ||= load('/api/writing')
    .catch(() => load('/content/hey-world.json'))
    .catch((e) => { posts = null; throw e; }));

  function paintPostList(list) {
    $('#posts').replaceChildren(...list.map((x) => {
      const hasBody = !!(x.slug && x.html);
      const attrs = hasBody
        ? { className: 'post', href: `#writing/${x.slug}` }
        : { className: 'post', href: x.url, target: '_blank', rel: 'noopener' };
      return h('a', attrs,
        h('time', {},
          x.date,
          ...(x.minutes ? [h('span', { textContent: `${x.minutes} MIN READ` })] : []),
          ...(x.pinned ? [h('b', { textContent: 'PINNED' })] : [])),
        h('div', {}, h('h3', { textContent: x.title }), p(x.blurb)),
        h('span', { className: 'go', textContent: hasBody ? 'READ →' : 'READ ↗' }));
    }));
  }

  function showWritingList(list) {
    const back = $('#writing-back');
    back.textContent = 'BACK TO DESK';
    back.setAttribute('data-close', '');
    back.onclick = null;
    $('#writing-crumb').textContent = 'WRITING';
    const ext = $('#writing-ext');
    ext.textContent = 'HEY WORLD ↗';
    ext.href = 'https://world.hey.com/ldvz';
    $('#article').hidden = true;
    $('#writing-list').hidden = false;
    if (list) paintPostList(list);
    else $('#posts').replaceChildren(h('a', { className: 'ul', href: 'https://world.hey.com/ldvz', target: '_blank', rel: 'noopener', textContent: 'Read them on HEY World ↗' }));
    $('#writing-scroll').scrollTop = 0;
  }

  function showWritingArticle(post) {
    const back = $('#writing-back');
    back.textContent = '← ALL WRITING';
    back.removeAttribute('data-close');
    back.onclick = () => { location.hash = '#writing'; };
    $('#writing-crumb').textContent = post.date ? `WRITING · ${post.date}` : 'WRITING';
    const ext = $('#writing-ext');
    ext.textContent = 'ORIGINAL ↗';
    ext.href = post.url;

    const meta = h('p', { className: 'article-meta' },
      ...(post.date ? [h('span', { textContent: post.date })] : []),
      ...(post.minutes ? [h('span', { textContent: `${post.minutes} MIN READ` })] : []),
      ...(post.pinned ? [h('b', { textContent: 'PINNED' })] : []));
    const body = h('div', { className: 'article-body' });
    body.innerHTML = post.html;
    const foot = h('footer', { className: 'article-foot' },
      h('a', { className: 'ul', href: '#writing', textContent: '← ALL WRITING' }),
      h('a', { className: 'ul', href: post.url, target: '_blank', rel: 'noopener', textContent: 'READ ON HEY WORLD ↗' }));

    $('#article').replaceChildren(
      h('header', { className: 'article-head' }, meta, h('h1', { textContent: post.title })),
      body,
      foot);
    $('#writing-list').hidden = true;
    $('#article').hidden = false;
    $('#writing-scroll').scrollTop = 0;
  }

  /* ---- Routes ---- */

  async function route(first) {
    if (flat.matches && typeof closeMenu === 'function') closeMenu();
    const hash = location.hash;
    if (window.toPaper(hash)) return;
    const [key, slug] = hash.slice(1).split('/');
    const overlay = (key === 'work' && slug) || key === 'writing' || key === 'resume';
    if (!overlay) {
      pushed = false;
      subNav = false;
      hide();
      if (key === 'chat') {
        goTo(0);
        if (flat.matches && typeof openChat === 'function') openChat();
        return $('#q').focus({ preventScroll: true });
      }
      if (flat.matches && typeof closeChat === 'function') closeChat();
      return goTo(Math.max(0, keys.indexOf(key)), false, !first);
    }
    if (flat.matches && typeof closeChat === 'function') closeChat();
    if (over) subNav = true;
    else pushed = !first;
    if (key === 'work') {
      if (first) goTo(keys.indexOf('work'), true);
      const c = await getWork().then((w) => w[slug]).catch(() => null);
      if (location.hash !== hash) return;
      if (!c || c.soon) { history.replaceState(null, '', '#work'); return route(); }
      paintCase(c);
      show($('#case'));
      look(0, true);
    } else if (key === 'resume') {
      const frame = $('#resume-frame');
      if (frame && !frame.getAttribute('src')) frame.src = frame.dataset.src;
      show($('#resume'));
    } else {
      const list = await getPosts().catch(() => null);
      if (location.hash !== hash) return;
      if (slug) {
        const post = list && list.find((p) => p.slug === slug);
        if (post && post.html) {
          showWritingArticle(post);
          show($('#writing'));
        } else {
          location.replace('/paper.html' + hash);
        }
        return;
      }
      showWritingList(list);
      show($('#writing'));
    }
  }
  addEventListener('hashchange', () => route());

  /* ---- Mobile sticky header + hamburger menu ---- */
  const mHead = $('.m-head');
  const burger = $('#m-burger');
  const mMenu = $('#m-menu');
  const mLogo = $('.m-logo');
  const heroLogo = $('.card--hero .mono-mark');
  let menuTimer = 0;
  if (mHead && heroLogo) {
    new IntersectionObserver(([entry]) => {
      mHead.classList.toggle('is-stuck', flat.matches && !entry.isIntersecting && entry.boundingClientRect.top < 0);
    }, { threshold: 0 }).observe(heroLogo);
  }
  function openMenu() {
    if (!mMenu || !flat.matches) return;
    clearTimeout(menuTimer);
    mMenu.hidden = false;
    document.documentElement.classList.add('menu-open');
    burger.setAttribute('aria-expanded', 'true');
    burger.setAttribute('aria-label', 'Close menu');
    requestAnimationFrame(() => mMenu.classList.add('on'));
  }
  function closeMenu() {
    if (!mMenu || mMenu.hidden) return;
    clearTimeout(menuTimer);
    mMenu.classList.remove('on');
    document.documentElement.classList.remove('menu-open');
    burger.setAttribute('aria-expanded', 'false');
    burger.setAttribute('aria-label', 'Open menu');
    menuTimer = setTimeout(() => { mMenu.hidden = true; }, 220);
  }
  if (burger && mMenu) {
    burger.addEventListener('click', () => (mMenu.hidden ? openMenu() : closeMenu()));
    mLogo?.addEventListener('click', (e) => {
      e.preventDefault();
      closeMenu();
      goTo(0, false, true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    mMenu.addEventListener('click', (e) => {
      const a = e.target.closest('a');
      if (!a) return;
      closeMenu();
      if (a.dataset.go != null) {
        e.preventDefault();
        goTo(Number(a.dataset.go), false, true);
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !mMenu.hidden) { e.stopPropagation(); closeMenu(); }
    });
  }

  /* ---- Ask Luke: /api/chat, streamed (the transport is v2's js/chat.js) ---- */

  const TURNSTILE_SITE_KEY = '0x4AAAAAAD4EHF7zNz6Hs47_';
  const log = $('#log');
  const talk = [];
  let turnstile;
  let offlineMode = false;

  /* ---- Mobile chat sheet: pin .ask to visualViewport when expanded without
     setting body to position:fixed (which clips and breaks input focus on iOS). ---- */
  const askToggle = $('#ask-toggle');
  const rootEl = document.documentElement;
  function syncChatViewport() {
    if (!rootEl.classList.contains('chat-open')) return;
    const vv = window.visualViewport;
    const h = vv ? vv.height : window.innerHeight;
    const top = vv ? vv.offsetTop : 0;
    const kbOpen = vv ? (window.innerHeight - vv.height > 120) : false;
    rootEl.style.setProperty('--vv-h', `${Math.round(h)}px`);
    rootEl.style.setProperty('--vv-top', `${Math.round(top)}px`);
    rootEl.style.setProperty('--kb-closed', kbOpen ? '0' : '1');
    log.scrollTop = log.scrollHeight;
  }
  function openChat() {
    if (!flat.matches || rootEl.classList.contains('chat-open')) return;
    rootEl.classList.add('chat-open');
    if (askToggle) {
      askToggle.textContent = 'DONE';
      askToggle.setAttribute('aria-expanded', 'true');
      askToggle.setAttribute('aria-label', 'Close fullscreen chat');
    }
    syncChatViewport();
    requestAnimationFrame(syncChatViewport);
  }
  function closeChat() {
    if (!rootEl.classList.contains('chat-open')) return;
    rootEl.classList.remove('chat-open');
    rootEl.style.removeProperty('--vv-h');
    rootEl.style.removeProperty('--vv-top');
    rootEl.style.removeProperty('--kb-closed');
    if (askToggle) {
      askToggle.textContent = 'EXPAND';
      askToggle.setAttribute('aria-expanded', 'false');
      askToggle.setAttribute('aria-label', 'Expand chat');
    }
    $('#q').blur();
  }
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', syncChatViewport);
    window.visualViewport.addEventListener('scroll', syncChatViewport);
  }
  if (askToggle) {
    askToggle.addEventListener('click', () => {
      if (rootEl.classList.contains('chat-open')) closeChat();
      else openChat();
    });
  }

  function getToken() {
    turnstile ||= new Promise((ok, no) => {
      document.head.append(h('script', {
        src: 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit',
        onload: ok, onerror: () => { turnstile = null; no(new Error('turnstile')); },
      }));
    });
    return turnstile.then(() => new Promise((done) => {
      const box = h('div');
      box.style.cssText = 'position:fixed;bottom:16px;right:16px;z-index:1000';
      document.body.append(box);
      const end = (token) => { box.remove(); done(token); };
      window.turnstile.render(box, {
        sitekey: TURNSTILE_SITE_KEY, appearance: 'interaction-only',
        callback: end, 'error-callback': () => end(null), 'unsupported-callback': () => end(null),
      });
    })).catch(() => null);
  }

  /* Warming up (api/chat.js, "warm-up"). When the page lands, one quiet request wakes
     the chat's function and puts the model's standing prompt in its cache, and says
     whether this visitor still has the bot gate to pass. If so, the first sign of a
     question (pointer over the window, focus, a keystroke) solves Turnstile there and
     then, so the question itself goes straight through instead of being bounced. */
  const warm = (turnstileToken) => fetch('/api/chat', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode: 'warm', ...(turnstileToken && { turnstileToken }) }),
  }).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  let landing;
  let pass;
  (window.requestIdleCallback || ((f) => setTimeout(f, 600)))(() => { landing ||= warm(); });
  function prepass() {
    pass ||= (landing ||= warm())
      .then((w) => w.pass === false && getToken().then((token) => token && warm(token)));
  }

  // The first message of a session has to carry a token; a cookie covers the rest.
  async function ask(turnstileToken) {
    // A pass on its way is worth a short wait: it saves sending the question twice.
    if (pass && !turnstileToken) await Promise.race([pass, new Promise((r) => setTimeout(r, 4000))]);
    const res = await fetch('/api/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: talk.slice(-12),
        ...(offlineMode && { mode: 'message' }),
        ...(turnstileToken && { turnstileToken }),
      }),
    });
    if (res.status === 403 && !turnstileToken) {
      const token = await getToken();
      if (token) return ask(token);
    }
    return res;
  }

  // Hide unfinished [label](url... markdown syntax while streaming text in.
  function cleanPartial(shown, full) {
    let out = shown.replace(/\[([^\]]+)\]\([^)]*$/, '$1');
    const open = out.lastIndexOf('[');
    if (open !== -1 && out.indexOf(']', open) === -1 && /^\[[^\]]+\]\(/.test(full.slice(open))) {
      out = out.slice(0, open) + out.slice(open + 1);
    }
    return out;
  }

  // Markdown links, bare URLs and site routes become links; all else stays text.
  function rich(el, text, tail) {
    const re = /\[([^\]]+)\]\((https?:\/\/[^\s)]+|\/?#[^\s)]+)\)|(https?:\/\/[^\s)]+[^\s).,!?])/g;
    const out = [];
    let at = 0;
    const src = text.replace(/\*\*(.+?)\*\*/g, '$1');
    for (const m of src.matchAll(re)) {
      out.push(src.slice(at, m.index));
      const url = (m[2] || m[3]).replace(/^https?:\/\/(www\.)?lukevz\.com\/?(?=#)/, '').replace(/^\/(?=#)/, '');
      const a = h('a', { href: url, textContent: m[1] || m[3] });
      if (!url.startsWith('#')) { a.target = '_blank'; a.rel = 'noopener'; }
      out.push(a);
      at = m.index + m[0].length;
    }
    el.replaceChildren(...out, src.slice(at), ...(tail ? [tail] : []));
  }

  const say = (cls, text) => {
    const el = h('p', { className: cls, textContent: text });
    log.append(el);
    log.scrollTop = log.scrollHeight;
    return el;
  };

  /* ---- Bolt Jr: the chat's mascot (deck.css, "Bolt Jr") ----
     A 16 x 10 sprite, drawn as SVG rects so it needs no font. It stays big in the
     header (.ask-head), top-left like a CLI's welcome banner, and its visor acts
     out what the chat is doing. Rows 4 to 7 are the visor: VISOR holds a face per state. */

  const BOLT_INK = { w: '#EDEDEF', s: '#9A9AA2', d: '#5A5A62', k: '#0A0A0B', E: '#9CC7B8', A: '#BFB2FF', R: '#D2B9C5' };
  const BOLT_CLS = { E: 'eye', A: 'lt', 1: 'dot', 2: 'dot d2', 3: 'dot d3', 4: 'eq', 5: 'eq q2', 6: 'eq q3' };
  const K = 'kkkkkkkkkk';
  const VISOR = {
    idle: [K, 'kkEEkkEEkk', 'kkEEkkEEkk', K],
    think: ['kkkEEkkEEk', 'kkkEEkkEEk', K, 'kkk1k2k3kk'],
    search: [K, K, K, K],  // the server is running search_notes: a bar sweeps the visor (S)
    talk: [K, 'kkEEkkEEkk', K, 'kkk4564kkk'],
    happy: [K, 'kkEkkkkEkk', 'kEkEkkEkEk', K],
    error: ['kRkRkkRkRk', 'kkRkkkkRkk', 'kRkRkkRkRk', K],
  };
  const boltSVG = (face) => {
    const v = VISOR[face];
    const ant = face === 'error' ? 'd' : 'A';
    const rows = [`.......${ant}${ant}.......`, '.......dd.......', '..ssssssssssss..', '.swwwwwwwwwwwws.',
      '.sw' + v[0] + 'ws.', 'dsw' + v[1] + 'wsd', 'dsw' + v[2] + 'wsd', '.sw' + v[3] + 'ws.',
      '.swwwwwwwwwwwws.', '..ssssssssssss..'];
    // Runs of one colour become one rect; eyes and the antenna go in groups that animate.
    const groups = {};
    rows.forEach((row, y) => row.replace(/(.)\1*/g, (run, ch, x) => {
      if (ch === '.') return run;
      const key = /[1-6]/.test(ch) ? ch : ch === 'E' || ch === 'A' ? ch : 'base';
      const fill = BOLT_INK[ch] || BOLT_INK.E;
      (groups[key] ||= []).push(`<rect x="${x}" y="${y}" width="${run.length}" height="1" fill="${fill}"/>`);
      return run;
    }));
    const g = Object.entries(groups).map(([k, r]) => (k === 'base' ? r.join('') : `<g class="${BOLT_CLS[k]}">${r.join('')}</g>`));
    if (face === 'search') g.push(`<rect class="scan" x="3" y="5" width="2" height="2" fill="${BOLT_INK.E}"/>`);
    return `<svg viewBox="0 0 16 10" shape-rendering="crispEdges">${g.join('')}</svg>`;
  };

  const bot = h('span', { className: 'bolt' });
  bot.setAttribute('aria-hidden', 'true');
  let botTimer = 0;
  function botFace(face, then) {
    clearTimeout(botTimer);
    if (bot.dataset.face !== face) { bot.dataset.face = face; bot.innerHTML = boltSVG(face); }
    if (then) botTimer = setTimeout(() => botFace('idle'), then);
  }
  botFace('idle');
  $('.ask-head').prepend(bot);

  // A suggested prompt asks itself; a row of /help runs its command.
  log.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ask], [data-run]');
    if (!b) return;
    $('#q').value = b.dataset.run || b.textContent;
    $('#ask').requestSubmit();
  });

  /* ---- Slash commands ----
     Typed into the chat box. They run in the page, with no call to the API (the chat has
     a daily token ceiling), except the PROMPTS, which are canned questions sent like a
     typed one. /help lists the everyday ones; /help --all adds the easter eggs. Output is
     ordinary numbered lines (`.o-line`), so it reads as the same terminal. ⚠️ The log is set in
     JetBrains Mono, whose glyph subset has ↑↓→↗ and ─│└├ but no ♥, › or …: keep to those. */

  const PROMPTS = {
    '/hot-take': ['one design opinion, held loosely', 'Give me one design hot take you actually believe. Keep it short.'],
    '/roast': ['I roast my own portfolio', 'Roast your own portfolio site. Be honest and keep it short.'],
    '/eli5': ['design systems, for a five-year-old', 'Explain design systems like I’m five.'],
    '/advice': ['one thing for junior designers', 'What’s one piece of advice you’d give a junior designer?'],
  };
  const GO = { '/work': ['the selected work', '#work'], '/writing': ['the posts', '#writing'], '/resume': ['the CV', '#resume'], '/contact': ['get in touch', '#contact'] };

  // A hash that is already current fires no hashchange, so route it by hand.
  const open = (hash) => (location.hash === hash ? route() : (location.hash = hash));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  // One numbered line of output; parts are strings, or [text, className] for a span.
  const out = (...parts) => {
    const el = h('p', { className: 'o-line' }, ...parts.map((x) => (Array.isArray(x) ? h('span', { className: x[1], textContent: x[0] }) : x)));
    log.append(el);
    log.scrollTop = log.scrollHeight;
    return el;
  };
  // A /help row: a button that runs it, laid out like the suggested prompts.
  const row = (cmd, what) => {
    const el = h('p', { className: 'cmd' }, h('button', { type: 'button' }, h('b', { textContent: cmd }), h('span', { textContent: what })));
    el.firstChild.dataset.run = cmd;
    log.append(el);
    return el;
  };

  // The commands, in /help's order; the popup over the box lists the same ones.
  const COMMANDS = [
    ['/whoami', 'who is on the other end'],
    ...Object.entries(GO).map(([c, [what]]) => [c, what]),
    ['/reading', 'the last book I finished'],
    ['/lights', 'new light (or /lights off, /lights on)'],
    ['/clear', 'clear the screen'],
  ];
  const EXTRAS = [['/bolt', 'meet Bolt Jr'], ['/bolt pet', 'be nice to Bolt Jr'], ['/coffee', 'brew a cup'], ['/sudo hire luke', 'the shortcut'], ['/exit', 'leave']];
  const promptRows = () => Object.entries(PROMPTS).map(([c, [what]]) => [c, what]);

  function help(all) {
    out(['Commands:', 'o-dim']);
    COMMANDS.forEach(([c, what]) => row(c, what));
    out(['Prompts:', 'o-dim']);
    promptRows().forEach(([c, what]) => row(c, what));
    if (all) {
      out(['Also:', 'o-dim']);
      EXTRAS.forEach(([c, what]) => row(c, what));
    } else out(['/help --all for the rest.', 'o-dim']);
  }

  const LOGO = [' _    __   __ ____', '| |   \\ \\ / /|_  /', '| |__  \\ V /  / / ', '|____|  \\_/  /___|'];
  function whoami() {
    LOGO.forEach((l) => out([l, 'o-art']));
    out(['luke', 'o-key'], '@', ['lukevz.com', 'o-key']);
    [['role', 'manager, product design at Instinct'], ['team', '5 designers, 75 engineers'], ['location', 'atlanta, ga'],
      ['uptime', '10+ years in design'], ['shell', 'figma + code'], ['building', 'Puffin, an iOS fitness app']]
      .forEach(([k, v]) => out([k.padEnd(10), 'o-key'], v));
  }

  async function reading() {
    try {
      const books = await fetch('/content/more/bookshelf.json').then((r) => r.json());
      const b = books.filter((x) => x.read && x.readSource === 'read').sort((x, y) => (x.read < y.read ? 1 : -1))[0];
      if (!b) throw new Error('no dates');
      const when = new Date(b.read + 'T12:00').toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
      out(['last finished  ', 'o-key'], b.title);
      out(['by             ', 'o-key'], b.author);
      out(['in             ', 'o-key'], when);
    } catch {
      out(['The shelf is out of reach right now.', 'o-dim']);
    }
  }

  async function bolt(pet) {
    out(pet ? 'beep boop <3' : 'Bolt Jr, at your service.');
    if (pet) return botFace('happy', 2400);
    for (const f of ['think', 'search', 'talk', 'happy', 'error']) { botFace(f); await wait(800); }
    botFace('idle');
  }

  async function coffee() {
    const line = out('');
    for (let i = 0; i <= 10; i++) {
      line.textContent = `brewing [${'#'.repeat(i)}${'.'.repeat(10 - i)}] ${i * 10}%`;
      await wait(i === 9 ? 900 : 180);
      if (i === 9) break;   // it never quite gets there
    }
    out('Out of beans. Ask me about Puffin instead.');
    botFace('error', 2400);
  }

  function lights(arg) {
    const L = window.deckLight;
    if (!L) return out(['No light to change here: this browser has no WebGL.', 'o-dim']);
    if (arg === 'off') { L.set(false); return out('Lights off.'); }
    if (arg === 'on' || !L.on) { L.set(true); if (arg === 'on') return out('Lights on.'); }
    out('New light. Seed ', [L.reseed().toFixed(2), 'o-key'], '.');
  }

  async function sudo(arg) {
    out(['[sudo] password for visitor: ********', 'o-dim']);
    await wait(700);
    if (arg !== 'hire luke') return out('visitor is not in the sudoers file. This incident will be reported.');
    out('Permission granted.');
    botFace('happy', 2400);
    await wait(900);
    open('#contact');
  }

  // Returns true when the line was a command (handled here), false to send it to the chat.
  async function run(q) {
    if (/^(sudo\s+)?rm\s+-rf\b/i.test(q)) {
      out('Nice try.');
      botFace('error', 6000);
      return true;
    }
    if (!q.startsWith('/')) return false;
    const [cmd, ...rest] = q.toLowerCase().split(/\s+/);
    const arg = rest.join(' ');
    if (PROMPTS[cmd]) return false;
    if (GO[cmd]) { out('opening ', [cmd.slice(1), 'o-key'], ' →'); await wait(400); open(GO[cmd][1]); return true; }
    switch (cmd) {
      case '/help': help(arg === '--all' || arg === '-a'); break;
      case '/whoami': whoami(); break;
      case '/reading': await reading(); break;
      case '/lights': lights(arg); break;
      case '/bolt': await bolt(arg === 'pet'); break;
      case '/coffee': await coffee(); break;
      case '/sudo': await sudo(arg); break;
      case '/exit': out('There is no exit. Scroll ↓'); break;
      case '/clear':
        talk.length = 0;
        offlineMode = false;
        q$.placeholder = 'ask about my work, or /help';
        log.replaceChildren();
        botFace('idle');
        break;
      default: out([cmd + ': command not found. Try /help', 'o-dim']);
    }
    return true;
  }

  /* ---- The slash popup ----
     Typing "/" opens a list of the commands over the box (#slash, a listbox; the input is
     its combobox), filtered as you type. Up and down pick, Enter runs, Tab completes,
     Escape closes it (and only it: the deck's own Escape would blur the box). It closes
     once there is a space, since what follows is an argument. The easter eggs stay out of
     it: those are for /help --all to give away. */
  const q$ = $('#q');
  const slash = $('#slash');
  const MENU = [['/help', 'list everything'], ...COMMANDS, ...promptRows()];
  let picks = [], pick = 0;
  function paintSlash() {
    const v = q$.value.toLowerCase();
    picks = v.startsWith('/') && !/\s/.test(v) ? MENU.filter(([c]) => c.startsWith(v)) : [];
    const open = picks.length > 0;
    slash.hidden = !open;
    q$.setAttribute('aria-expanded', open);
    if (!open) return q$.removeAttribute('aria-activedescendant');
    pick = Math.min(pick, picks.length - 1);
    slash.replaceChildren(...picks.map(([c, what], i) => {
      const li = h('li', { id: 'slash-' + i, role: 'option' }, h('b', { textContent: c }), h('span', { textContent: what }));
      li.setAttribute('aria-selected', i === pick);
      li.dataset.cmd = c;
      return li;
    }));
    q$.setAttribute('aria-activedescendant', 'slash-' + pick);
    slash.children[pick].scrollIntoView({ block: 'nearest' });
  }
  const closeSlash = () => { picks = []; slash.hidden = true; q$.setAttribute('aria-expanded', false); q$.removeAttribute('aria-activedescendant'); };
  // Enter runs the pick; Tab only writes it into the box (with a space, for /lights off).
  function choose(c, go) {
    q$.value = go ? c : c + ' ';
    closeSlash();
    if (go) $('#ask').requestSubmit();
  }
  q$.addEventListener('focus', () => { if (flat.matches) rootEl.classList.add('chat-focused'); });
  q$.addEventListener('input', () => { pick = 0; paintSlash(); });
  q$.addEventListener('focus', prepass, { once: true });
  q$.addEventListener('input', prepass, { once: true });
  $('.ask').addEventListener('pointerenter', prepass, { once: true });
  q$.addEventListener('blur', () => {
    rootEl.classList.remove('chat-focused');
    setTimeout(closeSlash, 120);
  });
  q$.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && slash.hidden && rootEl.classList.contains('chat-open')) {
      e.stopPropagation();
      closeChat();
      return;
    }
    if (slash.hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      pick = (pick + (e.key === 'ArrowDown' ? 1 : -1) + picks.length) % picks.length;
      paintSlash();
    } else if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      choose(picks[pick][0], e.key === 'Enter');
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      closeSlash();
    }
  });
  // mousedown, not click: the box must keep the focus, or blur closes the list first.
  slash.addEventListener('mousedown', (e) => {
    const li = e.target.closest('li');
    if (!li) return;
    e.preventDefault();
    choose(li.dataset.cmd, true);
  });

  $('#ask').addEventListener('submit', async (e) => {
    e.preventDefault();
    const typed = $('#q').value.trim();
    const send = $('#ask button');
    closeSlash();
    if (!typed || send.disabled) return;
    send.disabled = true;
    $('#q').value = '';
    log.querySelectorAll('.ai-caret').forEach((n) => n.remove());
    say('you', typed);
    if (typed.startsWith('/') || /^(sudo\s+)?rm\s/i.test(typed)) {
      const done = await run(typed).catch((err) => { console.error('[chat]', err); return true; });
      if (done) { send.disabled = false; log.scrollTop = log.scrollHeight; return; }
    }
    const q = PROMPTS[typed.toLowerCase()]?.[1] || typed;
    talk.push({ role: 'user', content: q });
    const line = say('me', '');
    // The wait is a small Bolt Jr of its own beside "Thinking", not the big one in the
    // header; rich() replaces the body's children, so the first words take it away.
    const mini = h('span', { className: 'bolt bolt--sm', ariaHidden: 'true', innerHTML: boltSVG('think') });
    const think = h('span', { className: 'ai-think', role: 'status', textContent: 'Thinking' });
    const body = h('span', {}, mini, think);
    line.append(body);
    botFace('idle');
    const caret = h('span', { className: 'ai-caret is-streaming', ariaHidden: 'true' });
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let text = '';
    let shown = 0;
    let streamDone = false;
    let timer = null;
    let finishReveal;
    const revealed = new Promise((r) => { finishReveal = r; });

    const stepReveal = () => {
      if (shown < text.length) {
        const step = reduced ? text.length : Math.max(2, Math.ceil((text.length - shown) / 14));
        shown = Math.min(text.length, shown + step);
        const partial = !streamDone || shown < text.length;
        rich(body, partial ? cleanPartial(text.slice(0, shown), text) : text, caret);
        log.scrollTop = log.scrollHeight;
      }
      if (streamDone && shown >= text.length) {
        clearInterval(timer);
        timer = null;
        rich(body, text, caret);
        caret.classList.remove('is-streaming');
        finishReveal();
      }
    };

    try {
      const res = await ask();
      if (!res.ok || !res.body) throw Object.assign(new Error('chat ' + res.status), { status: res.status });
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buf = '';
      for (;;) {
        const { value, done } = await reader.read();
        buf += done ? '\n' : value;
        const lines = buf.split('\n');
        buf = lines.pop();
        for (const l of lines) {
          if (!l.startsWith('data:') || l.includes('[DONE]')) continue;
          let ev;
          try { ev = JSON.parse(l.slice(5)); } catch { continue; /* not ours */ }
          // api/chat.js sends {status} while it searches the notes, and {error} for a
          // failure after the stream has opened (it can't be an HTTP status by then).
          if (ev.error) throw Object.assign(new Error('chat ' + ev.error.status), { status: ev.error.status });
          if (ev.status === 'searching' && !text && mini.dataset.face !== 'search') {
            mini.dataset.face = 'search';
            mini.innerHTML = boltSVG('search');
            think.textContent = 'Searching my notes';
          }
          text += ev.choices?.[0]?.delta?.content || '';
        }
        if (text && !timer) {
          botFace('talk');
          stepReveal();
          if (!streamDone || shown < text.length) timer = setInterval(stepReveal, 10);
        }
        if (done) break;
      }
      if (!text) throw new Error('empty reply');
      streamDone = true;
      if (timer) await revealed;
      else {
        rich(body, text, caret);
        caret.classList.remove('is-streaming');
      }
      talk.push({ role: 'assistant', content: text });
      botFace('happy', 1800);
    } catch (err) {
      if (timer) { clearInterval(timer); timer = null; }
      console.error('[chat]', err);
      botFace('error', 6000);
      if (text) {
        rich(body, text);
        talk.push({ role: 'assistant', content: text });
      } else {
        talk.pop();
        if (err.status === 429) {
          rich(body, 'Too many questions at once. Give it a minute and try again.');
        } else {
          offlineMode = true;
          q$.placeholder = 'leave a message for Luke...';
          rich(body, 'My personal AI server is down right now, but you can [drop me a message on X](https://x.com/lukevz) or leave a note here.');
        }
        line.classList.replace('me', 'sys');
      }
    }
    send.disabled = false;
    log.scrollTop = log.scrollHeight;
  });

  /* ---- The work panels (deck.css, "Expanding panels") ----
     On the desk one case is open and the rest are folded; a mouse over a panel, or focus,
     opens it. A tap on a folded panel opens it instead of following the link (there's no
     hover to do it first), so the second tap reads the case. Narrower, they're all open. */
  const openCase = (c) => {
    if (!c || c.hasAttribute('data-open')) return;
    $$('.case').forEach((x) => x.toggleAttribute('data-open', x === c));
  };
  const cases = $('.cases');
  cases.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') openCase(e.target.closest('.case')); });
  cases.addEventListener('focusin', (e) => openCase(e.target.closest('.case')));
  // Decided at pointerdown: the tap's own focus opens the panel before the click lands.
  let tapped = null;
  cases.addEventListener('pointerdown', (e) => {
    const c = e.target.closest('.case');
    tapped = e.pointerType !== 'mouse' && wide.matches && !flat.matches && c && !c.hasAttribute('data-open') ? c : null;
  });
  cases.addEventListener('click', (e) => {
    const c = e.target.closest('.case');
    if (!c || c !== tapped) return;
    tapped = null;
    e.preventDefault();
    openCase(c);
  });

  /* ---- Start ---- */

  // The lit rim of every piece of glass (deck.css, "Glass").
  $$('.card, .glass').forEach((el) => el.append(h('span', { className: 'rim' }, h('i'))));
  if (!/Mac|iPhone|iPad/.test(navigator.platform)) $('#ask kbd').textContent = 'Ctrl K';
  // A deep link opens on its card; it isn't dealt to from the top.
  paint();
  route(true);
  ready = true;
  cards.forEach((c) => spy.observe(c));
  // The fonts reflow the sections above a deep link; land on it again, unless
  // the reader has already moved.
  const landed = scrollY;
  const at = cards[idx];
  if (flat.matches && idx) document.fonts.ready.then(() => {
    if (Math.abs(scrollY - landed) < 120) at.scrollIntoView({ behavior: 'instant' });
  });
  getWork().catch(() => {});
})();
