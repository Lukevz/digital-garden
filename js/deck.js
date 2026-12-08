/* The card deck (index.html, deck.css).
 *
 * Seven cards in a stack; one step deals the top one off. Every card and every
 * overlay has a hash, so anything on the page can be linked to:
 *   #about … #contact      a card (the hero is the bare URL)
 *   #work/<slug>           a case study, from content/work.json
 *   #writing, #chat        the other two overlays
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
  const desk = $('#desk');
  let idx = 0;
  let over = null;      // the open overlay element
  let pushed = false;   // it was opened from this page, so Back returns to the desk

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
  }

  function goTo(i, keepHash, smooth) {
    i = Math.max(0, Math.min(cards.length - 1, i));
    if (flat.matches) {
      // Same section: an overlay just closed over it, so leave the scroll alone.
      if (i !== idx) cards[i].scrollIntoView({ behavior: smooth ? 'smooth' : 'instant' });
      idx = i;
      paint();
    } else if (i !== idx) {
      // Coming back up, a card shows its end; going on, its beginning.
      const sc = $('.card-scroll', cards[i]);
      sc.scrollTop = i < idx && i !== 0 ? sc.scrollHeight : 0;
      idx = i;
      paint();
    }
    if (!keepHash) history.replaceState(history.state, '', cardURL());
  }
  const cardURL = () => (idx ? '#' + keys[idx] : location.pathname + location.search);

  // On a phone the scroll decides which section is current, and the URL follows.
  const spy = new IntersectionObserver((seen) => {
    if (!flat.matches || over) return;
    const hit = seen.find((s) => s.isIntersecting);
    if (!hit || /^#(work\/|writing|chat)/.test(location.hash)) return;
    idx = cards.indexOf(hit.target);
    paint();
    history.replaceState(history.state, '', cardURL());
  }, { rootMargin: '-45% 0px -54% 0px' });

  flat.addEventListener('change', () => {
    paint();
    if (flat.matches) cards[idx].scrollIntoView({ behavior: 'instant' });
    else scrollTo(0, 0);
  });

  const canScroll = (dir) => {
    const s = $('.card-scroll', cards[idx]);
    return dir > 0 ? s.scrollTop + s.clientHeight < s.scrollHeight - 2 : s.scrollTop > 2;
  };

  // One flick is one card. A trackpad keeps sending events long after the
  // fingers lift, always shrinking, so a step needs a FRESH push: a pause
  // before it, or a delta that grew. A held mouse wheel (steady, large) counts.
  let lastT = 0, lastAbs = 0, movedT = 0;
  function push(e) {
    const now = performance.now();
    const abs = Math.abs(e.deltaY) * (e.deltaMode === 1 ? 33 : 1);
    const fresh = now - lastT > 140 || abs > lastAbs * 1.6 + 8 || (abs >= 80 && abs >= lastAbs);
    lastT = now; lastAbs = abs;
    if (abs < 12 || !fresh || now - movedT < 850) return 0;
    return e.deltaY > 0 ? 1 : -1;
  }
  desk.addEventListener('wheel', (e) => {
    if (flat.matches || e.ctrlKey || over) return;
    const inCard = e.target.closest('.card-scroll');
    if (inCard && canScroll(e.deltaY)) { lastT = performance.now(); lastAbs = Math.abs(e.deltaY); return; }
    const dir = push(e);
    if (dir) { movedT = performance.now(); goTo(idx + dir); }
  }, { passive: true });

  // Touch: a swipe deals a card only if the card was already at that end when
  // the finger went down, so reading to the bottom never overshoots.
  let touch = null;
  desk.addEventListener('touchstart', (e) => {
    touch = !flat.matches && e.touches.length === 1
      ? { x: e.touches[0].clientX, y: e.touches[0].clientY, down: !canScroll(1), up: !canScroll(-1) } : null;
  }, { passive: true });
  desk.addEventListener('touchend', (e) => {
    if (!touch || over) return;
    const dy = touch.y - e.changedTouches[0].clientY;
    const dx = touch.x - e.changedTouches[0].clientX;
    if (Math.abs(dy) > 50 && Math.abs(dy) > Math.abs(dx) && (dy > 0 ? touch.down : touch.up)) goTo(idx + Math.sign(dy));
    touch = null;
  }, { passive: true });

  desk.addEventListener('click', (e) => {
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
      if (over !== $('#chat')) location.hash = '#chat';
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (over) {
      if (e.key === 'Escape') close();
      else if (over.id === 'case' && e.key === 'ArrowRight') look(step + 1);
      else if (over.id === 'case' && e.key === 'ArrowLeft') look(step - 1);
      return;
    }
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
    if (e.target.closest('[data-close]') || e.target.id === 'chat') close();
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
    if (pushed) return history.back();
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
  const STEPS = [
    ['OVERVIEW', 0, 0, 276, 76, 1],
    ['SUMMARY', 12, 8, 52, 60, 0.88],
    ['PROBLEM', 76, 8, 56, 60, 0.88],
    ['DECISIONS', 144, 8, 52, 60, 0.88],
    ['OUTCOME', 208, 8, 56, 60, 0.88],
  ];
  const ANCHOR = ['.sum', '.sum', '.prob', '.dec', '.out'];
  let step = 0;
  STEPS.forEach(([label], i) => $('#steps').append(h('button', { textContent: label, onclick: () => look(i) })));

  function look(i, jump) {
    step = Math.max(0, Math.min(STEPS.length - 1, i));
    $$('#steps button').forEach((b, j) => (j === step ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')));
    if (!wide.matches) {
      world.style.transform = '';
      if (jump) view.scrollTop = 0;
      else $(ANCHOR[step], world)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    view.scrollTop = 0;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const [, x, y, w, ht, fill] = STEPS[step];
    const s = Math.min(view.clientWidth / (w * rem), view.clientHeight / (ht * rem)) * fill;
    const tx = (view.clientWidth - w * rem * s) / 2 - x * rem * s;
    const ty = (view.clientHeight - ht * rem * s) / 2 - y * rem * s;
    world.classList.toggle('move', !jump);
    world.style.transform = `translate(${tx.toFixed(1)}px,${ty.toFixed(1)}px) scale(${s.toFixed(4)})`;
  }
  addEventListener('resize', () => { if (over && over.id === 'case' && wide.matches) look(step, true); });
  wide.addEventListener('change', () => { if (over && over.id === 'case') look(step, true); });

  view.addEventListener('wheel', (e) => {
    if (!wide.matches || e.ctrlKey) return;
    const dir = push(e);
    if (dir) { movedT = performance.now(); look(step + dir); }
  }, { passive: true });

  const panel = (cls, title, ...kids) => h('section', { className: 'panel ' + cls }, h('h3', { textContent: title }), ...kids);
  const p = (text) => h('p', { textContent: text });
  const blocks = (cls, n) => h('div', { className: cls }, ...Array.from({ length: n }, () => h('i')));
  function arrow(left) {
    const t = document.createElement('template');
    t.innerHTML = `<svg viewBox="0 0 80 24" aria-hidden="true" style="left:${left}rem"><path d="M0 12h70M60 4l10 8-10 8"/></svg>`;
    return t.content;
  }

  function paintCase(c) {
    $('#crumb').textContent = `${c.tag} / ${c.crumb}`;
    const ba = h('section', { className: 'panel ba' },
      h('span', { className: 'cap', textContent: 'BEFORE' }), h('span', { className: 'cap', textContent: 'AFTER' }),
      blocks('ba-before', 5), blocks('ba-after', 6), h('small', { textContent: 'Illustrative.' }));
    const decisions = c.decisions.map((t, i) => {
      const el = panel('dec', `DECISION 0${i + 1}`, p(t));
      el.style.setProperty('--i', i);
      return el;
    });
    world.replaceChildren(
      panel('sum', c.eyebrow, h('h2', { textContent: c.headline }),
        h('dl', {}, ...c.rows.map(([k, v]) => h('div', {}, h('dt', { textContent: k }), h('dd', { textContent: v }))))),
      arrow(66), panel('prob', 'THE PROBLEM', p(c.problem)), ba,
      arrow(134), ...decisions,
      arrow(198), panel('out', 'THE OUTCOME',
        h('strong', { className: 'gr' + (c.metric.length > 6 ? ' long' : ''), textContent: c.metric }),
        h('ul', {}, ...c.outcomes.map((t) => h('li', { textContent: t })))),
      panel('hind', 'IN HINDSIGHT', p(c.hind)));
  }

  /* ---- Writing ---- */

  let posts;
  function paintPosts() {
    posts ||= load('/content/hey-world.json').then((list) => {
      $('#posts').replaceChildren(...list.map((x) => h('a', { className: 'post', href: x.url, target: '_blank', rel: 'noopener' },
        h('time', {}, x.date, ...(x.pinned ? [h('b', { textContent: 'PINNED' })] : [])),
        h('div', {}, h('h3', { textContent: x.title }), p(x.blurb)),
        h('span', { className: 'go', textContent: 'READ ↗' }))));
    }).catch(() => {
      posts = null;
      $('#posts').replaceChildren(h('a', { className: 'ul', href: 'https://world.hey.com/ldvz', textContent: 'Read them on HEY World ↗' }));
    });
  }

  /* ---- Routes ---- */

  async function route(first) {
    const hash = location.hash;
    if (window.toPaper(hash)) return;
    const [key, slug] = hash.slice(1).split('/');
    const overlay = (key === 'work' && slug) || key === 'writing' || key === 'chat';
    if (!overlay) {
      pushed = false;
      hide();
      return goTo(Math.max(0, keys.indexOf(key)), false, !first);
    }
    pushed = !first;
    if (key === 'work') {
      if (first) goTo(keys.indexOf('work'), true);
      const c = await getWork().then((w) => w[slug]).catch(() => null);
      if (location.hash !== hash) return;
      if (!c) { history.replaceState(null, '', '#work'); return route(); }
      paintCase(c);
      show($('#case'));
      look(0, true);
    } else if (key === 'writing') {
      paintPosts();
      show($('#writing'));
    } else {
      show($('#chat'));
      $('#q').focus({ preventScroll: true });
    }
  }
  addEventListener('hashchange', () => route());

  /* ---- Ask Luke: /api/chat, streamed (the transport is v2's js/chat.js) ---- */

  const TURNSTILE_SITE_KEY = '0x4AAAAAAD4EHF7zNz6Hs47_';
  const log = $('#log');
  const talk = [];
  let turnstile;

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

  // The first message of a session has to carry a token; a cookie covers the rest.
  async function ask(turnstileToken) {
    const res = await fetch('/api/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: talk.slice(-12), ...(turnstileToken && { turnstileToken }) }),
    });
    if (res.status === 403 && !turnstileToken) {
      const token = await getToken();
      if (token) return ask(token);
    }
    return res;
  }

  // Markdown links, bare URLs and site routes become links; all else stays text.
  function rich(el, text) {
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
    el.replaceChildren(...out, src.slice(at));
  }

  const say = (cls, text) => {
    const el = h('p', { className: cls, textContent: text });
    log.append(el);
    log.scrollTop = log.scrollHeight;
    return el;
  };

  $('#ask').addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = $('#q').value.trim();
    const send = $('#ask button');
    if (!q || send.disabled) return;
    send.disabled = true;
    $('#q').value = '';
    say('you', q);
    talk.push({ role: 'user', content: q });
    const line = say('me', '');
    line.append(h('i', { className: 'cur' }));
    let text = '';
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
          try { text += JSON.parse(l.slice(5)).choices?.[0]?.delta?.content || ''; } catch { /* not ours */ }
        }
        if (text) { rich(line, text); log.scrollTop = log.scrollHeight; }
        if (done) break;
      }
      if (!text) throw new Error('empty reply');
      talk.push({ role: 'assistant', content: text });
    } catch (err) {
      console.error('[chat]', err);
      if (text) talk.push({ role: 'assistant', content: text });
      else {
        talk.pop();
        rich(line, err.status === 429
          ? 'Too many questions at once. Give it a minute and try again.'
          : 'The chat isn’t answering right now. Try again in a bit, or [message me on LinkedIn](https://www.linkedin.com/in/lukevz/).');
        line.className = 'sys';
      }
    }
    send.disabled = false;
    log.scrollTop = log.scrollHeight;
  });

  /* ---- Start ---- */

  if (!/Mac|iPhone|iPad/.test(navigator.platform)) $('.prompt kbd').textContent = 'Ctrl K';
  // A deep link opens on its card; it isn't dealt to from the top.
  if (!flat.matches) desk.style.display = 'none';
  paint();
  route(true);
  desk.offsetWidth;
  desk.style.display = '';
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
