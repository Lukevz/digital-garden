/* Full-screen scrolling layout (index.html, deck.css).
 *
 * Full-bleed scrolling sections with a full-viewport split hero. Every section
 * and overlay has a hash, so anything on the page can be linked to:
 *   #work … #contact       a section (the hero is the bare URL)
 *   #work/<slug>           a case study, from content/work.json
 *   #writing               the posts
 *   #bookshelf             the bookshelf
 *   #chat                  the hero, with the cursor in the question box; Cmd+K goes there
 */
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const wide = matchMedia('(min-width: 1240px)');
  // Phones get the fullscreen chat sheet; under 1040px uses the hamburger drawer.
  const flat = matchMedia('(max-width: 759px), (max-width: 1239px) and (max-height: 500px)');
  const hasDrawer = matchMedia('(max-width: 1039px), (max-width: 1239px) and (max-height: 500px)');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const cards = $$('.card');
  const keys = cards.map((c) => c.dataset.card);
  const views = [$('.hero-main'), ...cards.slice(1)];
  const deckEl = $('#deck');
  const dNav = $$('.d-nav a[data-go]');
  const mNav = $$('.m-nav a');
  const chipNav = $$('#chips a[data-go]');
  const desk = $('#desk');
  let idx = 0;
  let over = null;      // the open overlay element
  let pushed = false;   // it was opened from this page, so Back returns to the page
  let subNav = false;   // navigated inside an overlay, so Back shouldn't bounce back into it

  const h = (tag, props = {}, ...kids) => {
    const el = Object.assign(document.createElement(tag), props);
    el.append(...kids);
    return el;
  };

  /* ---- Compact CLI widget helpers (status banners + inline icons) ---- */
  const W_ICONS = {
    check: '<circle cx="12" cy="12" r="9"/><path d="M8.5 12.2l2.3 2.3 4.7-5"/>',
    arrow: '<path d="M7 17L17 7"/><path d="M9 7h8v8"/>',
    alert: '<circle cx="12" cy="12" r="9"/><path d="M12 8v4.5"/><circle cx="12" cy="16" r=".8" fill="currentColor" stroke="none"/>',
    spark: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2.5 12h2M19.5 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 5.5V21.5"/>',
    coffee: '<path d="M4 8h12v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z"/><path d="M16 9.5h2a2.5 2.5 0 0 1 0 5h-2"/><path d="M7 4v2M11 4v2"/>',
    user: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 19.5a7 7 0 0 1 14 0"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  };
  const wIcon = (name) => {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('fill', 'none');
    s.setAttribute('stroke', 'currentColor');
    s.setAttribute('stroke-width', '1.9');
    s.setAttribute('stroke-linecap', 'round');
    s.setAttribute('stroke-linejoin', 'round');
    s.setAttribute('aria-hidden', 'true');
    s.innerHTML = W_ICONS[name] || W_ICONS.check;
    return s;
  };
  const setBanner = (el, kind, text, icon) => {
    const isReact = !!el.dataset.react;
    const base = isReact ? 'w-react' : 'w-banner';
    const iconOnly = isReact && !text;
    el.className = `${base} is-${kind}${iconOnly ? ' is-icon' : ''}`;
    const lead = kind === 'load'
      ? (isReact ? h('span', { className: 'w-dots', ariaHidden: 'true' }, h('i'), h('i'), h('i')) : h('span', { className: 'w-dot', ariaHidden: 'true' }))
      : wIcon(icon || (kind === 'ok' ? 'check' : kind === 'info' ? 'arrow' : 'alert'));
    el.replaceChildren(...(text ? [lead, h('span', { textContent: text })] : [lead]));
    return el;
  };
  const makeBanner = (kind, text, icon) => setBanner(document.createElement('div'), kind, text, icon);
  const attachReact = (targetEl, kind, text, icon) => {
    if (!targetEl) return null;
    targetEl.classList.add('has-react');
    let badge = targetEl.querySelector('.w-react');
    if (!badge) {
      badge = document.createElement('span');
      badge.dataset.react = '1';
      targetEl.append(badge);
    }
    return setBanner(badge, kind, text, icon);
  };
  let lastUserEl = null;

  /* ---- Sections & scroll sync ---- */

  function paint() {
    views.forEach((v, i) => v?.classList.toggle('is-view-active', i === idx));
    deckEl?.classList.toggle('is-home', idx === 0);
    dNav.forEach((a) => (Number(a.dataset.go) === idx ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
    mNav.forEach((a, i) => (i === idx ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
    chipNav.forEach((a) => (Number(a.dataset.go) === idx ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
  }

  // Where the viewport is, for js/light.js, which tints the light to the current section.
  function tell(p) {
    window.deckPos = p;
    dispatchEvent(new Event('deckpos'));
  }

  function syncLightPos() {
    if (wide.matches) { tell(idx); return; }
    const y = scrollY + innerHeight * 0.4;
    let p = 0;
    for (let i = 0; i < cards.length - 1; i++) {
      const a = cards[i].offsetTop;
      const b = cards[i + 1].offsetTop;
      if (y >= b) { p = i + 1; continue; }
      if (y > a) p = i + Math.min(1, Math.max(0, (y - a) / Math.max(1, b - a)));
      break;
    }
    tell(p);
  }

  let lightRaf = 0;
  addEventListener('scroll', () => {
    if (wide.matches || lightRaf) return;
    lightRaf = requestAnimationFrame(() => {
      lightRaf = 0;
      syncLightPos();
    });
  }, { passive: true });
  addEventListener('resize', syncLightPos, { passive: true });

  const secSkel = $('#sec-skel');
  let skelTimer = 0;
  let skelCard = null;
  let pendingSkelStatus = null;

  const skBar = (w, cls = '') => h('div', { className: `sk-bar ${cls}`.trim(), style: w ? `width:${w}` : '' });
  function buildSkeletonBody(key) {
    const top = h('div', { className: 'sk-eyebrow' }, h('span', { className: 'sk-dot' }), skBar('', 'sk-bar--eyebrow'));
    if (key === 'work') {
      const row = () => h('div', { className: 'sk-row' }, skBar('28%'), skBar('42%', 'sk-bar--title'), skBar('74%'));
      return [top, skBar('24rem', 'sk-bar--title'), h('div', { className: 'sk-stack' }, row(), row(), row())];
    }
    if (key === 'about') {
      return [top, h('div', { className: 'sk-about' },
        h('div', { className: 'sk-square' }),
        h('div', { className: 'sk-stack' }, skBar('', 'sk-bar--title'), skBar('92%'), skBar('86%'), skBar('64%'), skBar('18rem')),
      )];
    }
    if (key === 'capabilities') {
      return [top, skBar('', 'sk-bar--title'), skBar('68%'),
        h('div', { className: 'sk-stack' }, skBar('96%'), skBar('88%'), skBar('92%'))];
    }
    if (key === 'how-i-operate') {
      const item = () => h('div', { className: 'sk-row' }, skBar('48%'), skBar('94%'), skBar('78%'));
      return [top, skBar('', 'sk-bar--title'), h('div', { className: 'sk-grid-2' }, item(), item(), item(), item())];
    }
    if (key === 'experience') {
      const role = () => h('div', { className: 'sk-row' }, skBar('40%'), skBar('72%'), skBar('88%'));
      return [top, skBar('', 'sk-bar--title'), h('div', { className: 'sk-exp' },
        h('div', { className: 'sk-stack' }, role(), role()),
        h('div', { className: 'sk-stack' }, skBar('95%'), skBar('90%'), skBar('84%'), skBar('45%')),
      )];
    }
    return [top, skBar('', 'sk-bar--display'), h('div', { className: 'sk-stack' }, skBar('54%'), skBar('42%'))];
  }

  function clearSectionSkeleton(labelDone) {
    clearTimeout(skelTimer);
    skelTimer = 0;
    if (skelCard) {
      skelCard.classList.remove('is-skel-loading');
      skelCard = null;
    }
    if (secSkel) secSkel.hidden = true;
    if (pendingSkelStatus) {
      setBanner(pendingSkelStatus, 'ok', '', 'check');
      pendingSkelStatus = null;
    }
  }

  function goTo(i, keepHash, smooth) {
    i = Math.max(0, Math.min(cards.length - 1, i));
    clearSectionSkeleton();
    if (i !== 0 && typeof settleHeroBuild === 'function') settleHeroBuild(true);
    if (wide.matches) {
      if (i !== idx && views[i]) views[i].scrollTop = 0;
    } else if (i !== idx || smooth) {
      if (i === 0) window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'instant' });
      else cards[i].scrollIntoView({ behavior: smooth ? 'smooth' : 'instant' });
    }
    idx = i;
    paint();
    syncLightPos();
    if (!keepHash) history.replaceState(history.state, '', cardURL());
  }
  const cardURL = () => (idx ? '#' + keys[idx] : location.pathname + location.search);

  // Scroll decides which section is current on mobile/tablet, and the URL follows.
  const spy = new IntersectionObserver((seen) => {
    if (wide.matches || over || document.documentElement.classList.contains('chat-open') || document.documentElement.classList.contains('menu-open')) return;
    const hit = seen.find((s) => s.isIntersecting);
    if (!hit || /^#(work\/|writing|bookshelf|resume)/.test(location.hash)) return;
    const next = cards.indexOf(hit.target);
    if (next === 0 && location.hash === '#chat') return;
    idx = next;
    paint();
    history.replaceState(history.state, '', cardURL());
  }, { rootMargin: '-45% 0px -54% 0px' });

  wide.addEventListener('change', () => {
    if (wide.matches) {
      window.scrollTo(0, 0);
      paint();
      syncLightPos();
    } else {
      if (typeof setCliCollapsed === 'function') setCliCollapsed(false);
      paint();
      if (idx) cards[idx].scrollIntoView({ behavior: 'instant' });
    }
  });

  flat.addEventListener('change', () => {
    if (!flat.matches && typeof closeChat === 'function') closeChat();
  });
  hasDrawer.addEventListener('change', () => {
    if (!hasDrawer.matches && typeof closeMenu === 'function') closeMenu();
  });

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
      e.preventDefault();
      const to = b.dataset.go;
      return goTo(to === 'next' ? idx + 1 : to === 'top' ? 0 : +to, false, true);
    }
  });

  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey) {
      if (e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (location.hash === '#chat') route(); else location.hash = '#chat';
        return;
      }
      if ((e.key === '\\' || e.code === 'Backslash') && wide.matches) {
        e.preventDefault();
        if (typeof setCliCollapsed === 'function' && askBox) {
          const next = !askBox.classList.contains('is-collapsed');
          setCliCollapsed(next);
          if (!next) $('#q')?.focus({ preventScroll: true });
        }
        return;
      }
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
  });

  /* ---- Overlays ---- */

  // Each one grows out of whatever was clicked to open it.
  let from = null;
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (a) from = a;
    if (e.target.closest('[data-close]')) close();
  }, true);

  function show(el, beforeOn) {
    if (over === el) return;
    if (over) hide();
    const r = from && from.isConnected && from.getBoundingClientRect();
    const morph = el.id === 'case' && r && r.width > 0 && r.height > 0;
    clearTimeout(el.hideTimer);
    el.hidden = false;
    beforeOn?.();
    if (morph) {
      el.classList.add('over--morph');
      el.style.setProperty('--clip-t', Math.max(0, r.top) + 'px');
      el.style.setProperty('--clip-r', Math.max(0, innerWidth - r.right) + 'px');
      el.style.setProperty('--clip-b', Math.max(0, innerHeight - r.bottom) + 'px');
      el.style.setProperty('--clip-l', Math.max(0, r.left) + 'px');
      el.style.setProperty('--clip-rad', getComputedStyle(from).borderRadius || '2px');
    } else {
      el.classList.remove('over--morph');
      el.style.setProperty('--ox', r ? r.left + r.width / 2 + 'px' : '50%');
      el.style.setProperty('--oy', r ? r.top + r.height / 2 + 'px' : '50%');
    }
    el.offsetWidth;               // commit the clipped card frame + camera layout first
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
    if (el.classList.contains('over--morph') && el.opener && el.opener.isConnected) {
      const r = el.opener.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        el.style.setProperty('--clip-t', Math.max(0, r.top) + 'px');
        el.style.setProperty('--clip-r', Math.max(0, innerWidth - r.right) + 'px');
        el.style.setProperty('--clip-b', Math.max(0, innerHeight - r.bottom) + 'px');
        el.style.setProperty('--clip-l', Math.max(0, r.left) + 'px');
      }
    }
    el.classList.remove('on');
    el.hideTimer = setTimeout(() => { el.hidden = true; }, el.classList.contains('over--morph') ? 580 : 450);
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
      if (g.layout) el.classList.add('gal--' + g.layout);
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

  // The third tile under the hero is the newest post, whatever is pinned in the list.
  const latestTile = $('.tile--writing');
  if (latestTile) {
    const when = (x) => Date.parse(x.isoDate || x.date) || 0;
    getPosts().then((list) => {
      const x = [...list].sort((a, b) => when(b) - when(a))[0];
      if (!x) return;
      const hasBody = !!(x.slug && x.html);
      latestTile.href = hasBody ? `#writing/${x.slug}` : x.url;
      if (hasBody) { latestTile.removeAttribute('target'); latestTile.removeAttribute('rel'); }
      else { latestTile.target = '_blank'; latestTile.rel = 'noopener'; }
      $('.tile-meta', latestTile).textContent = `LATEST POST · ${x.date}`;
      $('.tile-name', latestTile).textContent = x.title;
      const yr = $('.fl--wide code', latestTile);
      if (yr && x.isoDate) yr.textContent = x.isoDate.slice(0, 4);
    }).catch(() => {});
  }

  let books;
  const getBooks = () => (books ||= load('/content/more/bookshelf.json')
    .catch((e) => { books = null; throw e; }));

  function groupBooksByYear(list) {
    const dated = list.filter((b) => b.read).sort((a, b) => b.read.localeCompare(a.read));
    const undated = list.filter((b) => !b.read);
    const groups = [];
    for (const b of dated) {
      const year = b.read.slice(0, 4);
      const last = groups[groups.length - 1];
      if (last && last.year === year) last.books.push(b);
      else groups.push({ year, books: [b] });
    }
    if (undated.length) {
      const oldest = groups.length ? groups[groups.length - 1].year : '';
      groups.push({ year: oldest ? `Before ${oldest}` : 'Earlier', books: undated });
    }
    return groups;
  }

  function showBookshelf(list) {
    if (!list) {
      $('#books').replaceChildren(h('a', { className: 'ul', href: 'https://www.goodreads.com/user/show/166896422-luke-van-zyl', target: '_blank', rel: 'noopener', textContent: 'See them on Goodreads ↗' }));
      return;
    }
    $('#bookshelf-sub').textContent = `${list.length} books read, grouped by year.`;
    $('#books').replaceChildren(...groupBooksByYear(list).map((g) =>
      h('section', { className: 'shelf-group' },
        h('header', { className: 'shelf-year' },
          h('h3', { textContent: g.year }),
          h('span', { textContent: `${g.books.length} ${g.books.length === 1 ? 'BOOK' : 'BOOKS'}` })),
        ...g.books.map((b) => {
          const tag = b.url ? 'a' : 'div';
          const attrs = b.url
            ? { className: 'book-row', href: b.url, target: '_blank', rel: 'noopener' }
            : { className: 'book-row' };
          const metaParts = [b.author, b.series].filter(Boolean).join(' · ');
          const img = h('img', {
            className: 'book-cover',
            src: b.cover,
            alt: b.title,
            loading: 'lazy',
            style: `aspect-ratio:${b.ratio || 0.66}`,
          });
          const body = h('div', {},
            h('p', { className: 'book-meta', textContent: metaParts }),
            h('h4', { textContent: b.title }),
            ...(b.desc ? [p(b.desc)] : []));
          return b.url
            ? h(tag, attrs, img, body, h('span', { className: 'go', textContent: 'GOODREADS ↗' }))
            : h(tag, attrs, img, body);
        }))));
    $('#bookshelf-scroll').scrollTop = 0;
  }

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
    back.textContent = '← BACK';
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
    if (typeof closeMenu === 'function') closeMenu();
    const hash = location.hash;
    const [key, slug] = hash.slice(1).split('/');
    const overlay = (key === 'work' && slug) || key === 'writing' || key === 'bookshelf' || key === 'resume';
    if (!overlay) {
      pushed = false;
      subNav = false;
      hide();
      if (key === 'chat') {
        if (wide.matches && typeof setCliCollapsed === 'function') setCliCollapsed(false);
        if (!wide.matches) goTo(0, true, !first);
        if (typeof finishCli === 'function') finishCli(false);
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
      show($('#case'), () => look(0, true));
    } else if (key === 'resume') {
      const frame = $('#resume-frame');
      if (frame && !frame.getAttribute('src')) frame.src = frame.dataset.src;
      show($('#resume'));
    } else if (key === 'bookshelf') {
      const list = await getBooks().catch(() => null);
      if (location.hash !== hash) return;
      showBookshelf(list);
      show($('#bookshelf'));
    } else {
      const list = await getPosts().catch(() => null);
      if (location.hash !== hash) return;
      if (slug) {
        const post = list && list.find((p) => p.slug === slug);
        if (post && post.html) {
          showWritingArticle(post);
          show($('#writing'));
        } else {
          history.replaceState(null, '', '#writing');
          showWritingList(list);
          show($('#writing'));
        }
        return;
      }
      showWritingList(list);
      show($('#writing'));
    }
  }
  addEventListener('hashchange', () => route());

  /* ---- Sticky site header + mobile hamburger menu ---- */
  const mHead = $('.m-head');
  const burger = $('#m-burger');
  const mMenu = $('#m-menu');
  const mLogo = $('.m-logo');
  const heroLogo = $('.card--hero .mono-mark');
  let menuTimer = 0;
  if (mHead && heroLogo) {
    new IntersectionObserver(([entry]) => {
      mHead.classList.toggle('is-stuck', !entry.isIntersecting && entry.boundingClientRect.top < 0);
    }, { threshold: 0 }).observe(heroLogo);
  }
  function openMenu() {
    if (!mMenu || !hasDrawer.matches) return;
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
    });
    mMenu.addEventListener('click', (e) => {
      if (e.target.closest('a')) closeMenu();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !mMenu.hidden) { e.stopPropagation(); closeMenu(); }
    });
  }

  /* ---- Ask Luke: /api/chat, streamed (the transport is v2's js/chat.js) ---- */

  const heroCard = $('.card--hero');
  const heroMain = $('.hero-main');
  const heroSpec = $('.hero-main .spec');
  const specDimW = $('#spec-dim-w');
  const specDimH = $('#spec-dim-h');
  const heroTextNodes = [$('.intro .kicker'), $('.intro h1'), $('.intro .lede')].filter(Boolean);
  const heroSnapshots = heroTextNodes.map((el) => Array.from(el.childNodes, (n) => n.cloneNode(true)));
  const askBox = $('#ask-luke');
  const askSlot = $('.ask-slot');
  const askTitle = $('#ask-title');
  const cliBoot = $('#cli-boot');
  const cliTyped = $('#cli-typed');
  const cliCaret = $('#cli-caret');
  const cliStatus = $('#cli-status');
  const log = $('#log');
  const starterNodes = log ? Array.from(log.children, (n) => n.cloneNode(true)) : [];
  let startersShown = false;
  let cliState = 'idle';
  let autoTyped = false;
  let pendingHeroStatus = null;
  const cliTimers = [];
  const heroTimers = [];

  function appendStarters() {
    if (startersShown || !log || !starterNodes.length) return;
    startersShown = true;
    log.append(...starterNodes.map((n) => n.cloneNode(true)));
    log.scrollTop = log.scrollHeight;
  }

  heroSpec?.addEventListener('animationend', (e) => {
    if (e.target === heroSpec && e.animationName === 'intro-out') {
      heroCard?.classList.add('is-spec-done');
    }
  });

  function restoreHeroText() {
    heroTextNodes.forEach((el, i) => {
      el.replaceChildren(...heroSnapshots[i].map((n) => n.cloneNode(true)));
    });
    heroCard?.classList.remove('is-streaming', 'is-typing-h1');
  }

  function settleHeroBuild(markLaunched) {
    while (heroTimers.length) clearTimeout(heroTimers.pop());
    restoreHeroText();
    if (heroCard) {
      if (markLaunched) heroCard.classList.add('is-launched');
      heroCard.classList.remove('is-spec-fade');
      heroCard.classList.add('is-spec-done');
    }
    if (pendingHeroStatus) {
      setBanner(pendingHeroStatus, 'ok', '', 'check');
      pendingHeroStatus = null;
      appendStarters();
    }
  }

  function buildStreamTokens(el, snapshotNodes) {
    el.textContent = '';
    const tokens = [];
    const appendPart = (parent, srcNodes, hostLink) => {
      for (const src of srcNodes) {
        if (src.nodeType === 3) {
          const text = src.nodeValue || '';
          for (const part of text.match(/([^ \t\r\n]+|[ \t\r\n]+)/g) || []) {
            if (/^[ \t\r\n]+$/.test(part)) {
              parent.append(document.createTextNode(part));
            } else {
              const sp = h('span', { className: 'st-tok', textContent: part });
              parent.append(sp);
              tokens.push([sp, hostLink]);
            }
          }
        } else if (src.nodeType === 1) {
          if (src.classList?.contains('link-fav')) {
            parent.append(src.cloneNode(true));
            continue;
          }
          if (src.tagName.toLowerCase() === 'svg') {
            const copy = src.cloneNode(true);
            copy.classList.add('st-tok');
            parent.append(copy);
            tokens.push([copy, hostLink]);
            continue;
          }
          const copy = src.cloneNode(false);
          const host = src.tagName === 'A' || src.classList?.contains('hl');
          if (host) copy.classList.add('st-tok');
          parent.append(copy);
          appendPart(copy, Array.from(src.childNodes), host ? copy : hostLink);
        }
      }
    };
    appendPart(el, snapshotNodes, null);
    return tokens;
  }

  function runHeroBuild(statusEl, onDone) {
    while (heroTimers.length) clearTimeout(heroTimers.pop());
    pendingHeroStatus = statusEl || pendingHeroStatus;
    if (!heroCard || still.matches || flat.matches) {
      settleHeroBuild(true);
      onDone?.();
      return;
    }
    heroCard.classList.remove('is-spec-fade', 'is-spec-done', 'is-launched');
    void heroCard.offsetWidth;
    heroCard.classList.add('is-launched', 'is-streaming', 'is-typing-h1');

    if (heroMain) {
      const r = heroMain.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        if (specDimW) specDimW.textContent = Math.round(r.width) + 'PX';
        if (specDimH) specDimH.textContent = Math.round(r.height) + 'PX';
      }
    }

    const caret = h('span', { className: 'stream-caret', ariaHidden: 'true' });
    const plans = [
      { el: heroTextNodes[0], snap: heroSnapshots[0], start: 220, step: 80 },
      { el: heroTextNodes[1], snap: heroSnapshots[1], start: 480, step: 78, after: () => heroCard?.classList.remove('is-typing-h1') },
      { el: heroTextNodes[2], snap: heroSnapshots[2], start: 1720, step: 46 },
    ].filter((p) => p.el && p.snap);

    let endAt = 2900;
    for (const p of plans) {
      const tokens = buildStreamTokens(p.el, p.snap);
      tokens.forEach(([tok, hostLink], ti) => {
        const at = p.start + ti * p.step;
        endAt = Math.max(endAt, at);
        heroTimers.push(setTimeout(() => {
          if (hostLink) hostLink.classList.add('is-on');
          tok.classList.add('is-on');
          tok.after(caret);
        }, at));
      });
      if (p.after) {
        const doneAt = p.start + tokens.length * p.step + 20;
        endAt = Math.max(endAt, doneAt);
        heroTimers.push(setTimeout(p.after, doneAt));
      }
    }

    heroTimers.push(setTimeout(() => {
      caret.remove();
      restoreHeroText();
      heroCard?.classList.add('is-spec-fade');
      if (pendingHeroStatus) {
        setBanner(pendingHeroStatus, 'ok', '', 'check');
        pendingHeroStatus = null;
        appendStarters();
      }
      botFace('happy', 1400);
      onDone?.();
    }, endAt + 120));
  }

  const cliCollapse = $('#cli-collapse');
  const cliExpand = $('#cli-expand');

  function setCliCollapsed(on) {
    if (!askBox || !deckEl) return;
    const collapsed = !!(on && wide.matches);
    if (collapsed && cliState !== 'ready') finishCli(false);
    deckEl.classList.toggle('is-cli-collapsed', collapsed);
    askBox.classList.toggle('is-collapsed', collapsed);
    if (cliExpand) cliExpand.hidden = !collapsed;
  }

  cliCollapse?.addEventListener('click', (e) => {
    e.stopPropagation();
    setCliCollapsed(true);
  });
  cliExpand?.addEventListener('click', () => {
    setCliCollapsed(false);
    $('#q')?.focus({ preventScroll: true });
  });

  function finishCli(focusInput) {
    while (cliTimers.length) clearTimeout(cliTimers.pop());
    if (!askBox) return;
    if (autoTyped) {
      const inp = $('#q');
      if (inp) inp.value = '';
      autoTyped = false;
    }
    settleHeroBuild(true);
    if (log && !log.children.length) appendStarters();
    else startersShown = true;
    if (cliState === 'ready') {
      if (focusInput) $('#q').focus({ preventScroll: true });
      return;
    }
    cliState = 'ready';
    askBox.classList.remove('is-booting', 'is-compact', 'is-launching');
    askBox.style.removeProperty('height');
    if (askTitle) askTitle.textContent = '$ lvz cli';
    if (cliBoot) cliBoot.hidden = true;
    if (focusInput) $('#q').focus({ preventScroll: true });
  }

  function typeLaunchHero() {
    if (!askBox || cliState !== 'expanding') return;
    if (idx !== 0) return finishCli(false);
    cliState = 'typing-cmd';
    askBox.classList.remove('is-launching');
    askBox.style.removeProperty('height');
    const inp = $('#q');
    const cmd = 'launch hero';
    if (!inp) return finishCli(false);
    autoTyped = true;
    for (let i = 1; i <= cmd.length; i++) {
      cliTimers.push(setTimeout(() => { inp.value = cmd.slice(0, i); }, i * 52));
    }
    cliTimers.push(setTimeout(() => {
      autoTyped = false;
      inp.value = '';
      const cmdEl = h('p', { className: 'you', textContent: 'launch hero' });
      log.append(cmdEl);
      const statusEl = attachReact(cmdEl, 'load', '');
      log.scrollTop = log.scrollHeight;
      cliState = 'building';
      runHeroBuild(statusEl, () => { cliState = 'ready'; });
    }, cmd.length * 52 + 240));
  }

  function expandCli() {
    if (!askBox || cliState !== 'booting') return;
    cliState = 'expanding';
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 10;
    const endH = wide.matches && askSlot ? askSlot.clientHeight : Math.round(52 * rem);
    askBox.style.height = askBox.offsetHeight + 'px';
    askBox.offsetHeight;
    askBox.classList.remove('is-booting', 'is-compact');
    askBox.classList.add('is-launching');
    if (askTitle) askTitle.textContent = '$ lvz cli';
    if (cliBoot) cliBoot.hidden = true;
    askBox.style.height = endH + 'px';
    let done = false;
    const next = () => {
      if (done) return;
      done = true;
      askBox.removeEventListener('transitionend', onEnd);
      typeLaunchHero();
    };
    const onEnd = (e) => { if (e.propertyName === 'height') next(); };
    askBox.addEventListener('transitionend', onEnd);
    cliTimers.push(setTimeout(next, 700));
  }

  function startCli() {
    if (!askBox) return;
    if (restoreChat()) {
      finishCli(location.hash === '#chat');
      return;
    }
    if (still.matches || location.hash === '#chat' || idx !== 0) {
      finishCli(location.hash === '#chat');
      return;
    }
    cliState = 'booting';
    startersShown = false;
    log?.replaceChildren();
    askBox.classList.add('is-compact', 'is-booting');
    if (askTitle) askTitle.textContent = '~ — zsh';
    if (cliTyped) cliTyped.textContent = '';
    if (cliStatus) { cliStatus.hidden = true; cliStatus.textContent = ''; }
    if (cliCaret) cliCaret.hidden = false;

    const steps = [
      [440, () => { if (cliTyped) cliTyped.textContent = 'l'; }],
      [570, () => { if (cliTyped) cliTyped.textContent = 'lv'; }],
      [700, () => { if (cliTyped) cliTyped.textContent = 'lvz'; }],
      [960, () => {
        if (cliCaret) cliCaret.hidden = true;
        if (cliStatus) {
          cliStatus.textContent = '> launching lvz cli...';
          cliStatus.hidden = false;
        }
        if (askTitle) askTitle.textContent = '$ lvz cli';
      }],
      [1340, expandCli],
    ];
    for (const [ms, fn] of steps) cliTimers.push(setTimeout(fn, ms));
    askBox.addEventListener('pointerdown', () => {
      if (cliState !== 'ready') finishCli(true);
    }, { once: true });
    $('#q')?.addEventListener('focus', () => {
      if (cliState !== 'ready') finishCli(true);
    }, { once: true });
  }

  const TURNSTILE_SITE_KEY = '0x4AAAAAAD4EHF7zNz6Hs47_';
  const CHAT_STORE_KEY = 'lvz_chat_v1';
  const talk = [];
  let turnstile;
  let offlineMode = false;

  function saveChat() {
    try {
      if (!talk.length) localStorage.removeItem(CHAT_STORE_KEY);
      else localStorage.setItem(CHAT_STORE_KEY, JSON.stringify(talk.slice(-40)));
    } catch {}
  }

  function clearChat() {
    try { localStorage.removeItem(CHAT_STORE_KEY); } catch {}
  }

  function restoreChat() {
    if (!log) return false;
    let saved;
    try { saved = JSON.parse(localStorage.getItem(CHAT_STORE_KEY) || 'null'); } catch { return false; }
    if (!Array.isArray(saved) || !saved.length) return false;
    const valid = saved.filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content);
    if (!valid.length) return false;
    talk.length = 0;
    log.replaceChildren();
    for (const m of valid) {
      talk.push(m);
      if (m.role === 'user') {
        say('you', m.display || m.content);
      } else {
        const line = say('me', '');
        const body = h('span');
        line.append(body);
        rich(body, m.content);
      }
    }
    log.scrollTop = log.scrollHeight;
    return true;
  }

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
  /* The chips strip sits right under the collapsed chat bar, whose height shifts
     while the boot animation runs. */
  function syncChipsTop() {
    if (!askBox || !flat.matches || rootEl.classList.contains('chat-open')) return;
    const bar = askBox.querySelector('.bar');
    if (!bar || !bar.offsetHeight) return;
    rootEl.style.setProperty('--chips-top', `${Math.round(bar.getBoundingClientRect().bottom)}px`);
  }
  addEventListener('resize', syncChipsTop, { passive: true });
  cliBoot?.addEventListener('transitionend', syncChipsTop);
  askBox && new MutationObserver(syncChipsTop).observe(askBox, { attributes: true, attributeFilter: ['class', 'style'] });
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
        messages: talk.slice(-12).map(({ role, content }) => ({ role, content })),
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

  // Unambiguous named site content that should always be linked on first mention
  // even if the model outputs it as plain text.
  const AUTO_LINKS = [
    { re: /\bAxon Labs\b/gi, href: '#work/axon-labs' },
    { re: /\bPuffin(?:['’])?(?=\s|[.,!?;:)\]]|$)/g, href: '#work/puffin' },
    { re: /\bAppKit\b/g, href: '#work/pwc-design-system' },
  ];
  const BARE_ROUTE_RE = /(^|[^\w/])(\/#(?:work|writing|photos|career|resume|bookshelf|gear|appstack|resources|places|experience|capabilities|how-i-operate|about|contact)(?:\/[a-z0-9-]+)?)(?=$|[\s.,!?;:)\]])/gi;

  // Auto-link first plain-text mention of canonical site content (skipping routes already linked).
  function linkPlain(text, linked) {
    let parts = [text];
    // Turn any bare /#... site routes into links first.
    parts = parts.flatMap((part) => {
      if (typeof part !== 'string') return [part];
      const segs = [];
      let at = 0;
      for (const m of part.matchAll(BARE_ROUTE_RE)) {
        const start = m.index + m[1].length;
        const route = m[2];
        const href = route.slice(1).toLowerCase();
        segs.push(part.slice(at, start));
        segs.push(h('a', { href, textContent: route }));
        linked.add(href);
        at = start + route.length;
      }
      segs.push(part.slice(at));
      return segs;
    });
    for (const rule of AUTO_LINKS) {
      if (linked.has(rule.href)) continue;
      let matched = false;
      parts = parts.flatMap((part) => {
        if (matched || typeof part !== 'string') return [part];
        rule.re.lastIndex = 0;
        const m = rule.re.exec(part);
        if (!m) return [part];
        matched = true;
        linked.add(rule.href);
        return [
          part.slice(0, m.index),
          h('a', { href: rule.href, textContent: m[0] }),
          part.slice(m.index + m[0].length),
        ];
      });
    }
    return parts;
  }

  // Markdown links, bare URLs and site routes become links; all else stays text.
  function rich(el, text, tail) {
    const re = /\[([^\]]+)\]\((https?:\/\/[^\s)]+|\/?#[^\s)]+)\)|(https?:\/\/[^\s)]+[^\s).,!?])/g;
    const tokens = [];
    const linked = new Set();
    let at = 0;
    const src = text.replace(/\*\*(.+?)\*\*/g, '$1');
    for (const m of src.matchAll(re)) {
      if (m.index > at) tokens.push(src.slice(at, m.index));
      const url = (m[2] || m[3]).replace(/^https?:\/\/(www\.)?lukevz\.com\/?(?=#)/, '').replace(/^\/(?=#)/, '');
      const a = h('a', { href: url, textContent: m[1] || m[3] });
      if (!url.startsWith('#')) { a.target = '_blank'; a.rel = 'noopener'; }
      else linked.add(url.toLowerCase());
      tokens.push(a);
      at = m.index + m[0].length;
    }
    if (at < src.length) tokens.push(src.slice(at));
    const out = tokens.flatMap((t) => (typeof t === 'string' ? linkPlain(t, linked) : [t]));
    el.replaceChildren(...out, ...(tail ? [tail] : []));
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

  const BOLT_INK = { w: 'var(--bolt-w)', s: 'var(--bolt-s)', d: 'var(--bolt-d)', k: 'var(--bolt-k)', E: 'var(--bolt-eye)', A: 'var(--v-blue)', R: 'var(--v-red)' };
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

  // The headline's phrases are questions: pick one and it is asked in the chat.
  function askFromHero(b) {
    if (typeof finishCli === 'function' && cliState !== 'ready') finishCli(false);
    if (flat.matches && typeof openChat === 'function') openChat();
    $('#q').value = b.dataset.ask;
    $('#ask').requestSubmit();
  }
  heroMain?.addEventListener('click', (e) => {
    const b = e.target.closest('.hl[data-ask]');
    if (b) askFromHero(b);
  });
  heroMain?.addEventListener('keydown', (e) => {
    const b = e.target.closest?.('.hl[data-ask]');
    if (b && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); askFromHero(b); }
  });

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
    '/advice': ['one thing for junior designers', 'What’s one piece of advice you’d give a junior designer?'],
  };
  const VIEWS = {
    '/hero': ['the intro & overview', 'hero'],
    '/work': ['selected work & case studies', 'work'],
    '/about': ['bio & what I’m doing now', 'about'],
    '/capabilities': ['capabilities & core skills', 'capabilities'],
    '/operate': ['how I operate', 'how-i-operate'],
    '/experience': ['roles & colleague testimonials', 'experience'],
    '/contact': ['get in touch', 'contact'],
  };
  const OVERLAYS = {
    '/writing': ['essays & notes', '#writing'],
    '/bookshelf': ['books read & favorites', '#bookshelf'],
    '/resume': ['the 2026 CV', '#resume'],
  };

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
    ...Object.entries(VIEWS).map(([c, [what]]) => [c, what]),
    ...Object.entries(OVERLAYS).map(([c, [what]]) => [c, what]),
    ['/theme', 'morning, afternoon, night, or auto'],
    ['/reading', 'the last book I finished'],
    ['/clear', 'clear the screen'],
  ];
  const EXTRAS = [['/bolt', 'meet Bolt Jr'], ['/bolt pet', 'be nice to Bolt Jr'], ['/coffee', 'brew a cup'], ['/sudo hire luke', 'the shortcut'], ['/exit', 'leave']];
  const promptRows = () => Object.entries(PROMPTS).map(([c, [what]]) => [c, what]);

  const appendW = (el) => {
    log.append(el);
    log.scrollTop = log.scrollHeight;
    return el;
  };
  const statusBanner = (kind, text, icon) => appendW(makeBanner(kind, text, icon));
  const react = (kind, text, icon) => (lastUserEl ? attachReact(lastUserEl, kind, text, icon) : statusBanner(kind, text, icon));
  const pillBtn = (label, runCmd, extra = '') => {
    const b = h('button', { type: 'button', className: `w-pill ${extra}`.trim(), textContent: label });
    if (runCmd) b.dataset.run = runCmd;
    return b;
  };

  function help(all) {
    const navPills = [
      ...Object.keys(VIEWS).map((c) => pillBtn(c, c)),
      ...Object.keys(OVERLAYS).map((c) => pillBtn(c, c)),
    ];
    const toolPills = ['/whoami', '/theme', '/reading', '/clear'].map((c) => pillBtn(c, c));
    const promptPills = Object.keys(PROMPTS).map((c) => pillBtn(c, c));
    const extraWrap = h('div', { className: 'w-pills', hidden: !all }, ...EXTRAS.map(([c]) => pillBtn(c, c)));
    const toggle = all ? null : h('button', {
      type: 'button', className: 'w-pill', textContent: '+ easter eggs',
      onclick() { extraWrap.hidden = false; toggle.remove(); log.scrollTop = log.scrollHeight; },
    });
    appendW(h('div', { className: 'w-card' },
      h('div', { className: 'w-head' }, wIcon('compass'), h('span', { textContent: 'Quick navigation & commands' })),
      h('div', { className: 'w-sec-lbl', textContent: 'Navigate' }),
      h('div', { className: 'w-pills' }, ...navPills),
      h('div', { className: 'w-sec-lbl', textContent: 'Tools & prompts' }),
      h('div', { className: 'w-pills' }, ...toolPills, ...promptPills, ...(toggle ? [toggle] : [])),
      ...(all ? [h('div', { className: 'w-sec-lbl', textContent: 'Easter eggs' })] : []),
      extraWrap,
    ));
  }

  function whoami() {
    const items = [
      ['role', 'Manager, Product Design · Instinct'],
      ['team', '5 designers · 65+ engineers'],
      ['location', 'Atlanta, GA'],
      ['uptime', '10+ years in design'],
      ['stack', 'Figma + Next.js + AI'],
      ['building', 'Puffin’ (iOS fitness app)'],
    ];
    const dl = h('dl', { className: 'w-kv' }, ...items.flatMap(([k, v]) => [
      h('div', {}, h('dt', { textContent: k }), h('dd', { textContent: v })),
    ]));
    appendW(h('div', { className: 'w-card' },
      h('div', { className: 'w-head' },
        wIcon('user'),
        h('span', { textContent: 'luke@lukevz.com' }),
        h('span', { className: 'w-tag is-ok', textContent: 'online' }),
      ),
      dl,
      h('div', { className: 'w-foot' },
        pillBtn('Work →', '/work'),
        pillBtn('Resume →', '/resume'),
        pillBtn('Contact →', '/contact'),
      ),
    ));
  }

  function themeCmd(arg) {
    const t = window.deckTheme;
    if (!t) return statusBanner('warn', 'Theme controller unavailable.', 'alert');
    const a = arg.trim().toLowerCase();
    const valid = ['morning', 'afternoon', 'night', 'auto'];
    if (a && !valid.includes(a)) {
      return react('warn', `unknown: ${a}`, 'alert');
    }
    if (a) {
      const next = t.set(a);
      react('ok', a === 'auto' ? `${next} (auto)` : next, 'check');
      botFace('happy', 1400);
      return;
    }
    const meta = h('div', { className: 'w-meta' });
    const pills = valid.map((mode) => {
      const b = h('button', { type: 'button', className: 'w-pill', textContent: mode });
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        t.set(mode);
        sync();
        botFace('happy', 1200);
      });
      return [mode, b];
    });
    const sync = () => {
      const active = t.forced ? t.current : 'auto';
      meta.textContent = `${t.current} · ${t.forced ? 'manual' : `auto · Atlanta ${t.atlantaTime()}`}`;
      pills.forEach(([m, b]) => b.classList.toggle('is-active', m === active));
    };
    sync();
    appendW(h('div', { className: 'w-card' },
      h('div', { className: 'w-head' }, wIcon('sun'), h('span', { textContent: 'Theme & lighting' })),
      meta,
      h('div', { className: 'w-pills' }, ...pills.map(([, b]) => b)),
    ));
  }

  async function reading() {
    try {
      const books = await fetch('/content/more/bookshelf.json').then((r) => r.json());
      const b = books.filter((x) => x.read && x.readSource === 'read').sort((x, y) => (x.read < y.read ? 1 : -1))[0];
      if (!b) throw new Error('no dates');
      const when = new Date(b.read + 'T12:00').toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
      appendW(h('div', { className: 'w-card' },
        h('div', { className: 'w-head' },
          wIcon('book'),
          h('span', { textContent: b.title }),
          h('span', { className: 'w-tag', textContent: when }),
        ),
        h('div', { className: 'w-meta', textContent: `by ${b.author}` }),
        h('div', { className: 'w-foot' },
          h('a', { className: 'w-pill', href: '#bookshelf', textContent: 'Browse bookshelf →' }),
        ),
      ));
    } catch {
      statusBanner('warn', 'The shelf is out of reach right now.', 'alert');
    }
  }

  async function bolt(pet) {
    react(pet ? 'ok' : 'info', pet ? 'beep boop <3' : 'at your service', 'spark');
    if (pet) return botFace('happy', 2400);
    for (const f of ['think', 'search', 'talk', 'happy', 'error']) { botFace(f); await wait(800); }
    botFace('idle');
  }

  async function coffee() {
    const pct = h('span', { className: 'w-tag', textContent: '0%' });
    const fill = h('div', { className: 'w-bar-fill' });
    const meta = h('div', { className: 'w-meta', textContent: 'grinding beans...' });
    const card = appendW(h('div', { className: 'w-card' },
      h('div', { className: 'w-head' }, wIcon('coffee'), h('span', { textContent: 'Pour-over brewer' }), pct),
      h('div', { className: 'w-bar-track' }, fill),
      meta,
    ));
    for (let i = 1; i <= 9; i++) {
      fill.style.width = `${i * 10}%`;
      pct.textContent = `${i * 10}%`;
      if (i === 4) meta.textContent = 'blooming...';
      if (i === 7) meta.textContent = 'pouring...';
      await wait(i === 9 ? 800 : 170);
    }
    fill.classList.add('is-err');
    pct.textContent = 'stalled';
    meta.textContent = 'Out of beans. Ask me about Puffin’ instead.';
    card.append(h('div', { className: 'w-foot' }, pillBtn('What is Puffin’? →', 'What is Puffin?')));
    log.scrollTop = log.scrollHeight;
    botFace('error', 2400);
  }

  async function sudo(arg) {
    react('load', '');
    await wait(650);
    if (arg !== 'hire luke') return react('err', 'not in sudoers', 'alert');
    react('ok', '', 'check');
    botFace('happy', 2400);
    await wait(800);
    open('#contact');
  }

  async function launchSection(key, label) {
    const i = keys.indexOf(key);
    if (i < 0) return;
    if (wide.matches) {
      goTo(i, false, true);
      if (key === 'hero' && !still.matches) {
        const statusEl = react('load', '');
        runHeroBuild(statusEl);
        return;
      }
      if (key === 'hero') settleHeroBuild(true);
      else if (!still.matches && secSkel && cards[i]) {
        const statusEl = react('load', '');
        pendingSkelStatus = statusEl;
        skelCard = cards[i];
        skelCard.classList.add('is-skel-loading');
        secSkel.replaceChildren(...buildSkeletonBody(key));
        secSkel.hidden = false;
        skelTimer = setTimeout(() => {
          clearSectionSkeleton(label);
          botFace('happy', 1400);
        }, 280);
        return;
      }
      react('ok', '', 'check');
      botFace('happy', 1400);
    } else {
      if (key === 'hero') settleHeroBuild(true);
      react('info', '', 'arrow');
      await wait(300);
      if (flat.matches && typeof closeChat === 'function') closeChat();
      goTo(i, false, true);
    }
  }

  // Returns true when the line was a command (handled here), false to send it to the chat.
  async function run(q) {
    if (/^(sudo\s+)?rm\s+-rf\b/i.test(q)) {
      react('err', 'nice try', 'alert');
      botFace('error', 6000);
      return true;
    }
    const launchMatch = q.trim().match(/^\/?launch\s+([a-z-]+)$/i);
    if (launchMatch) {
      const target = '/' + launchMatch[1].toLowerCase().replace(/^how-i-operate$/, 'operate');
      if (VIEWS[target]) { await launchSection(VIEWS[target][1], target.slice(1)); return true; }
      if (OVERLAYS[target]) { react('info', '', 'arrow'); await wait(300); open(OVERLAYS[target][1]); return true; }
      react('warn', `unknown: ${launchMatch[1]}`, 'alert');
      return true;
    }
    if (!q.startsWith('/')) return false;
    const [cmd, ...rest] = q.toLowerCase().split(/\s+/);
    const arg = rest.join(' ');
    if (PROMPTS[cmd]) return false;
    const viewCmd = cmd === '/how-i-operate' ? '/operate' : cmd;
    if (VIEWS[viewCmd]) { await launchSection(VIEWS[viewCmd][1], viewCmd.slice(1)); return true; }
    if (OVERLAYS[cmd]) { react('info', '', 'arrow'); await wait(300); open(OVERLAYS[cmd][1]); return true; }
    switch (cmd) {
      case '/help': help(arg === '--all' || arg === '-a'); break;
      case '/whoami': whoami(); break;
      case '/theme': themeCmd(arg); break;
      case '/reading': await reading(); break;
      case '/bolt': await bolt(arg === 'pet'); break;
      case '/coffee': await coffee(); break;
      case '/sudo': await sudo(arg); break;
      case '/exit': react('warn', 'no exit — scroll ↓', 'alert'); break;
      case '/clear':
        talk.length = 0;
        clearChat();
        offlineMode = false;
        q$.placeholder = 'ask about my work, or /help';
        log.replaceChildren();
        botFace('idle');
        break;
      default: react('warn', 'unknown — try /help', 'alert');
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
  const slashBtn = $('#slash-btn');
  slashBtn?.addEventListener('pointerdown', (e) => { e.preventDefault(); });
  slashBtn?.addEventListener('click', () => {
    if (!slash.hidden) {
      if (q$.value === '/') q$.value = '';
      closeSlash();
      q$.focus();
      return;
    }
    if (!q$.value.startsWith('/')) q$.value = '/';
    pick = 0;
    paintSlash();
    q$.focus();
  });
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
    const send = $('#ask button[type="submit"]');
    closeSlash();
    if (!typed || send.disabled) return;
    send.disabled = true;
    $('#q').value = '';
    log.querySelectorAll('.ai-caret').forEach((n) => n.remove());
    lastUserEl = say('you', typed);
    if (typed.startsWith('/') || /^(sudo\s+)?rm\s|^launch\s/i.test(typed)) {
      const done = await run(typed).catch((err) => { console.error('[chat]', err); return true; });
      if (done) { send.disabled = false; log.scrollTop = log.scrollHeight; return; }
    }
    const q = PROMPTS[typed.toLowerCase()]?.[1] || typed;
    talk.push(typed !== q ? { role: 'user', content: q, display: typed } : { role: 'user', content: q });
    saveChat();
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
      saveChat();
      botFace('happy', 1800);
    } catch (err) {
      if (timer) { clearInterval(timer); timer = null; }
      console.error('[chat]', err);
      botFace('error', 6000);
      if (text) {
        rich(body, text);
        talk.push({ role: 'assistant', content: text });
        saveChat();
      } else {
        talk.pop();
        saveChat();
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

  /* ---- Location kicker: hold-to-hover decodes to Atlanta's coordinates ---- */
  // runHeroBuild() rebuilds the kicker's children a few seconds after load,
  // detaching any span grabbed at boot — so resolve the label from the DOM
  // on every touch instead of holding a reference to it.
  const locLabel = $('#loc-label');
  if (locLabel) {
    const LOC_TEXT = locLabel.textContent;
    const LOC_FINAL = '33.7490° N, 84.3880° W';
    const POOL = '0123456789.°NWSE';
    const live = () => $('#loc-label');
    let hoverTimer = 0;
    let decodeTimer = 0;
    let lockTimer = 0;
    const stop = () => {
      clearTimeout(hoverTimer);
      clearInterval(decodeTimer);
      clearTimeout(lockTimer);
      const el = live();
      if (!el) return;
      el.classList.remove('is-encoding', 'is-locked');
      el.textContent = LOC_TEXT;
    };
    const decode = () => {
      if (still.matches || !live()) return;
      clearTimeout(lockTimer);
      const t0 = performance.now();
      const DUR = 3600;
      decodeTimer = setInterval(() => {
        const el = live();
        if (!el) { clearInterval(decodeTimer); return; }
        const t = Math.min(1, (performance.now() - t0) / DUR);
        // Smootherstep: the lock-in creeps in from both ends instead of
        // sweeping at a constant clip.
        const eased = t * t * t * (t * (t * 6 - 15) + 10);
        // Characters lock in from the left as the scramble settles. The
        // thresholds stop short of 1 so the last characters settle before
        // the final tick rather than snapping on it.
        el.textContent = Array.from(LOC_FINAL, (ch, i) => {
          if (ch === ' ' || ch === ',') return ch;
          const at = (i + 1) / (LOC_FINAL.length + 3);
          return eased >= at ? ch : POOL[(Math.random() * POOL.length) | 0];
        }).join('');
        el.classList.add('is-encoding');
        if (t >= 1) {
          clearInterval(decodeTimer);
          el.textContent = LOC_FINAL;
          el.classList.remove('is-encoding');
          el.classList.add('is-locked');
          lockTimer = setTimeout(stop, 4000);
        }
      }, 60);
    };
    const locKicker = locLabel.closest('.kicker--loc');
    locKicker.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse' || still.matches) return;
      clearTimeout(hoverTimer);
      hoverTimer = setTimeout(decode, 1000);
    });
    locKicker.addEventListener('pointerleave', () => {
      clearTimeout(hoverTimer);
      if (!live()?.classList.contains('is-locked')) stop();
    });
    // Touch has no hover, so a tap decodes right away.
    locKicker.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' || still.matches) return;
      clearTimeout(hoverTimer);
      decode();
    });
  }

  /* ---- Start ---- */

  // The lit rim of every piece of glass (deck.css, "Glass").
  $$('.glass').forEach((el) => el.append(h('span', { className: 'rim' }, h('i'))));
  if (!/Mac|iPhone|iPad/.test(navigator.platform)) {
    $$('#ask kbd').forEach((k) => { k.textContent = 'Ctrl K'; });
    $$('#cli-expand kbd').forEach((k) => { k.textContent = 'Ctrl \\'; });
  }
  // A deep link opens directly on its section.
  paint();
  route(true);
  startCli();
  cards.forEach((c) => spy.observe(c));
  syncLightPos();
  // The fonts reflow the sections above a deep link; land on it again, unless
  // the reader has already moved.
  const landed = scrollY;
  const at = cards[idx];
  if (idx && !wide.matches) document.fonts.ready.then(() => {
    if (Math.abs(scrollY - landed) < 120) at.scrollIntoView({ behavior: 'instant' });
  });
  getWork().catch(() => {});
})();
