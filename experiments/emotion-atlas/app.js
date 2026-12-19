(() => {
  'use strict';

  /* ─────────────────────────── helpers ─────────────────────────── */
  const NS = 'http://www.w3.org/2000/svg';
  const $ = (s, r = document) => r.querySelector(s);
  const el = (tag, attrs, parent) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  };
  const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp01 = v => Math.max(0, Math.min(1, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rad = d => d * Math.PI / 180;

  const hexToRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t) => a.map((v, i) => Math.round(lerp(v, b[i], t)));
  const rgbCss = c => `rgb(${c[0]},${c[1]},${c[2]})`;
  const lum = ([r, g, b]) => {
    const f = c => { c /= 255; return c <= .03928 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); };
    return .2126 * f(r) + .7152 * f(g) + .0722 * f(b);
  };
  const INK = [42, 36, 32];
  const PAPER = [244, 238, 225];
  const inkFor = rgb => {
    const l = lum(rgb);
    return (l + .05) / (lum(INK) + .05) >= 1.05 / (l + .05) ? '#2a2420' : '#fffdf7';
  };

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

  /* ─────────────────────────── springs ─────────────────────────── */
  // A tiny damped-spring engine. Every animated number on the wheel is a spring,
  // so interrupting an animation (clicking mid-motion) always feels continuous.
  const allSprings = [];
  function spring(x = 0, k = 170, c = 22, eps = 5e-4) {
    const s = { x, v: 0, t: x, k, c, eps, at: 0 };
    allSprings.push(s);
    return s;
  }
  function setTarget(s, t, delay = 0) { s.t = t; s.at = performance.now() + delay; }
  function stepSpring(s, dt, now) {
    const settled = Math.abs(s.t - s.x) < s.eps && Math.abs(s.v) < s.eps;
    if (now < s.at) return !settled;
    if (settled) { s.x = s.t; s.v = 0; return false; }
    const n = Math.ceil(dt / .006), h = dt / n;
    for (let i = 0; i < n; i++) {
      s.v += (s.k * (s.t - s.x) - s.c * s.v) * h;
      s.x += s.v * h;
    }
    return true;
  }

  /* ─────────────────────────── geometry ─────────────────────────── */
  const C = 400;
  const R_HOLE = 74;
  const R_CORE = [80, 234];
  const R_SEC = [240, 394];
  const K = 4.2;                       // how much bigger the open wedge is vs. a closed one
  const pt = (r, a) => [C + r * Math.cos(rad(a)), C + r * Math.sin(rad(a))];
  const f2 = n => n.toFixed(2);

  function sector(r0, r1, a0, a1) {
    const large = (a1 - a0) > 180 ? 1 : 0;
    const [x0, y0] = pt(r1, a0), [x1, y1] = pt(r1, a1), [x2, y2] = pt(r0, a1), [x3, y3] = pt(r0, a0);
    return `M${f2(x0)} ${f2(y0)}A${f2(r1)} ${f2(r1)} 0 ${large} 1 ${f2(x1)} ${f2(y1)}L${f2(x2)} ${f2(y2)}A${r0} ${r0} 0 ${large} 0 ${f2(x3)} ${f2(y3)}Z`;
  }
  // text that always reads left→right
  function upright(deg) {
    let d = ((deg % 360) + 360) % 360;
    if (d > 270) d -= 360; else if (d > 90) d -= 180;
    return d;
  }

  /* ─────────────────────────── build the wheel ─────────────────────────── */
  const svg = $('#wheel');
  const gSec = el('g', { class: 'secs' }, svg);
  const gCore = el('g', { class: 'cores' }, svg);
  const hub = el('g', { class: 'hub', role: 'button', 'aria-label': 'Start over', tabindex: -1 }, svg);
  el('circle', { cx: C, cy: C, r: R_HOLE }, hub);
  const hEyebrow = el('text', { x: C, y: C - 24, class: 'eyebrow' }, hub);
  const hTitle = el('text', { x: C, y: C + 5, class: 'title' }, hub);
  const hSub = el('text', { x: C, y: C + 26, class: 'sub' }, hub);

  // focus dot: rides the selected feeling wedge (inner = mild, outer = intense)
  const dotG = el('g', { class: 'dot', 'pointer-events': 'none', opacity: 0 }, svg);
  const dotRing = el('circle', { r: 12, class: 'dot-ring' }, dotG);
  const dotCore = el('circle', { r: 5.5, fill: '#2a2420' }, dotG);
  // redirect arc: drawn when hovering a "go deeper" card
  const linkG = el('g', { class: 'link', 'pointer-events': 'none' }, svg);
  const linkPath = el('path', { fill: 'none', 'stroke-width': 3.5, 'stroke-linecap': 'round', pathLength: 1 }, linkG);
  const linkEnd = el('circle', { r: 7 }, linkG);

  const SEC_MID = (R_SEC[0] + R_SEC[1]) / 2;
  const CORE_MID = (R_CORE[0] + R_CORE[1]) / 2;

  const cores = EMOTIONS.map((e, i) => {
    const rgb = hexToRgb(e.color);
    const g = el('g', { class: 'wedge core', 'data-core': i, role: 'button', tabindex: 0, 'aria-label': `${e.name}, core emotion` }, gCore);
    const hit = el('path', { class: 'hit' }, g);            // static hit-area: doesn't move with the pop
    const pop = el('g', { class: 'pop' }, g);               // animated visuals
    const path = el('path', { fill: e.color }, pop);
    const text = el('text', { 'text-anchor': 'middle', dy: '.35em', fill: inkFor(rgb) }, pop);
    text.textContent = e.name;
    return { e, rgb, g, hit, pop, path, text, hv: spring(0, 260, 20), cg: spring(0, 120, 15) };
  });

  const secs = EMOTIONS.map((e, i) => {
    const rgb = hexToRgb(e.color);
    const group = el('g', { class: 'secgroup' }, gSec);
    const items = e.feelings.map((f, j) => {
      const fill = mix(rgb, PAPER, j % 2 ? .6 : .5);
      const ink = inkFor(fill);
      const g = el('g', { class: 'wedge sec', 'data-core': i, 'data-sec': j, role: 'button', tabindex: -1, 'aria-label': `${f.name}, a kind of ${e.name.toLowerCase()}` }, group);
      const hit = el('path', { class: 'hit' }, g);
      const pop = el('g', { class: 'pop' }, g);
      const path = el('path', { fill: rgbCss(fill) }, pop);
      const tIdle = el('text', { class: 'lbl-idle', 'text-anchor': 'middle', dy: '.35em', fill: ink, 'font-size': 10.5 }, pop);
      const tOpen = el('text', { class: 'lbl-open', 'text-anchor': 'middle', dy: '.35em', fill: ink, 'font-size': 14 }, pop);
      tIdle.textContent = tOpen.textContent = f.name;
      return { f, g, hit, pop, path, tIdle, tOpen, gr: spring(0, 150, 17), hv: spring(0, 260, 20) };
    });
    return { group, items };
  });

  /* ─────────────────────────── state ─────────────────────────── */
  const S = {
    core: -1, sec: -1,
    o: EMOTIONS.map(() => spring(0, 110, 15)),   // how "open" each core wedge is
    a: spring(1, 120, 20),                       // idle (no selection) amount
    off: spring(-90, 85, 15, .01),               // wheel rotation, degrees
    compact: false,
    hover: null,                                 // {core, sec}
    word: null,                                  // focused word
    trail: [],                                   // journey: [{core, sec, word}]
    deep: false,                                 // "go deeper" panel open
    dot: spring(0, 150, 16),                     // intensity position of the focused word (0 mild → 1 intense)
    dota: spring(0, 170, 22),                    // dot visibility
    dotRef: null, dotXY: null,
    link: null
  };

  function spans(os) {
    const raw = os.map(v => Math.max(.25, 1 + (K - 1) * v));
    const sum = raw.reduce((x, y) => x + y, 0);
    return raw.map(r => r / sum * 360);
  }
  function targetOffset() {
    if (S.core < 0) return -90;
    const sp = spans(EMOTIONS.map((_, i) => (i === S.core ? 1 : 0)));
    let before = 0;
    for (let i = 0; i < S.core; i++) before += sp[i];
    return -90 - (before + sp[S.core] / 2);
  }

  /* ─────────────────────────── drawing ─────────────────────────── */
  function draw() {
    const sp = spans(S.o.map(s => s.x));
    const idle = clamp01(S.a.x);
    let a = S.off.x;

    cores.forEach((c, i) => {
      const a0 = a, a1 = a + sp[i];
      a = a1;
      const mid = (a0 + a1) / 2;
      c.mid = mid;
      const o = S.o[i].x;
      const cg = Math.max(0, c.cg.x);

      // core wedge grows outward from the hub
      const cd = sector(R_CORE[0], lerp(R_CORE[0] + 4, R_CORE[1], cg), a0, a1);
      c.path.setAttribute('d', cd);
      c.hit.setAttribute('d', cd);
      const [tx, ty] = pt(CORE_MID, mid);
      const radial = upright(mid), tangent = upright(mid + 90);
      const rot = lerp(radial, tangent, clamp01(o));
      c.text.setAttribute('transform', `translate(${f2(tx)} ${f2(ty)}) rotate(${f2(rot)})`);
      c.text.setAttribute('font-size', S.compact ? 24 : f2(14 + 4 * clamp01(o)));
      c.text.setAttribute('opacity', f2(clamp01(cg * 2 - .8)));

      // hover pop
      const pop = c.hv.x * 5;
      c.pop.setAttribute('transform', `translate(${f2(Math.cos(rad(mid)) * pop)} ${f2(Math.sin(rad(mid)) * pop)})`);

      // feelings ring — each wedge grows radially outward, staggered
      const grp = secs[i];
      const n = grp.items.length;
      const span = a1 - a0;
      let anyVisible = false;
      grp.items.forEach((s, j) => {
        const gr = s.gr.x;
        const s0 = a0 + span * j / n, s1 = a0 + span * (j + 1) / n, sm = (s0 + s1) / 2;
        s.mid = sm;
        const vis = gr > .004;
        s.g.style.display = vis ? '' : 'none';
        if (!vis) return;
        anyVisible = true;
        const ro = lerp(R_SEC[0], R_SEC[1], Math.max(0, gr));
        const sd = sector(R_SEC[0], ro, s0, s1);
        s.path.setAttribute('d', sd);
        s.hit.setAttribute('d', sd);
        const [x, y] = pt(SEC_MID, sm);
        s.tIdle.setAttribute('transform', `translate(${f2(x)} ${f2(y)}) rotate(${f2(upright(sm))})`);
        s.tOpen.setAttribute('transform', `translate(${f2(x)} ${f2(y)}) rotate(${f2(upright(sm + 90))})`);
        const late = clamp01((gr - .6) * 2.5);
        s.tIdle.setAttribute('opacity', f2(idle * late));
        s.tOpen.setAttribute('opacity', f2(clamp01(o) * late));
        s.g.style.pointerEvents = gr > .6 ? 'auto' : 'none';
        const p = s.hv.x * 7;
        s.pop.setAttribute('transform', `translate(${f2(Math.cos(rad(sm)) * p)} ${f2(Math.sin(rad(sm)) * p)})`);
      });
      grp.group.style.display = anyVisible ? '' : 'none';
    });

    // focus dot rides its wedge
    let dxy = null;
    const ref = S.dotRef;
    if (ref) {
      const s = secs[ref.i].items[ref.j];
      const vis = s.gr.x > .6 && s.mid !== undefined;
      if (vis) {
        const r = lerp(R_SEC[0] + 20, R_SEC[1] - 20, clamp01(S.dot.x));
        const p = s.hv.x * 7;
        const [x, y] = pt(r, s.mid);
        dxy = [x + Math.cos(rad(s.mid)) * p, y + Math.sin(rad(s.mid)) * p];
        for (const n of [dotRing, dotCore]) { n.setAttribute('cx', f2(dxy[0])); n.setAttribute('cy', f2(dxy[1])); }
      }
      dotG.setAttribute('opacity', f2(vis ? clamp01(S.dota.x) : 0));
    } else dotG.setAttribute('opacity', 0);
    S.dotXY = dxy;
    drawLink();
  }

  function drawLink() {
    const L = S.link;
    if (!L) return;
    const from = S.dotXY || [C, C];
    let to = null;
    if (L.i === S.core) {
      const s = secs[L.i].items[L.j];
      if (s.mid !== undefined && s.gr.x > .3) to = pt(SEC_MID, s.mid);
    } else if (cores[L.i].mid !== undefined) {
      to = pt(R_CORE[1] - 24, cores[L.i].mid);
    }
    if (!to) { linkG.classList.remove('on'); return; }
    linkPath.setAttribute('d', `M${f2(from[0])} ${f2(from[1])}Q${C} ${C} ${f2(to[0])} ${f2(to[1])}`);
    linkEnd.setAttribute('cx', f2(to[0])); linkEnd.setAttribute('cy', f2(to[1]));
  }
  function setLink(i, j) {
    const color = EMOTIONS[i].color;
    linkPath.setAttribute('stroke', color); linkEnd.setAttribute('fill', color);
    S.link = { i, j };
    linkG.classList.remove('on'); void linkG.getBoundingClientRect();
    linkG.classList.add('on');
    drawLink();
  }
  function clearLink() { S.link = null; linkG.classList.remove('on'); }

  /* dot target for the focused word */
  let dotToken = 0;
  function updateDot() {
    const token = ++dotToken;
    if (!S.word || S.sec < 0) { setTarget(S.dota, 0); animate(); return; }
    const f = EMOTIONS[S.core].feelings[S.sec];
    const t = f.words.length > 1 ? f.words.indexOf(S.word) / (f.words.length - 1) : 1;
    const ref = S.dotRef;
    if (!ref || (ref.i === S.core && ref.j === S.sec)) {
      S.dotRef = { i: S.core, j: S.sec };
      setTarget(S.dot, t);
      setTarget(S.dota, 1, ref ? 0 : 500);
    } else {
      setTarget(S.dota, 0);
      setTimeout(() => {
        if (token !== dotToken) return;
        S.dotRef = { i: S.core, j: S.sec };
        S.dot.x = S.dot.t = t; S.dot.v = 0;
        setTarget(S.dota, 1); animate();
      }, 220);
    }
    animate();
  }

  /* ─────────────────────────── animation loop ─────────────────────────── */
  let raf = 0, last = 0;
  function tick(now) {
    const dt = Math.min(.033, Math.max(.001, (now - last) / 1000));
    last = now;
    let moving = false;
    for (const s of allSprings) if (stepSpring(s, dt, now)) moving = true;
    draw();
    raf = moving ? requestAnimationFrame(tick) : 0;
  }
  function animate() {
    if (reduceMotion.matches) {
      for (const s of allSprings) { s.x = s.t; s.v = 0; }
      draw();
      return;
    }
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
  }

  /* retarget every spring to match the current selection */
  function retarget(intro = false) {
    const idle = S.core < 0;
    EMOTIONS.forEach((_, i) => {
      setTarget(S.o[i], S.core === i ? 1 : 0);
      setTarget(cores[i].cg, 1, intro ? 80 + i * 60 : 0);
    });
    setTarget(S.a, idle ? 1 : 0);

    secs.forEach((grp, i) => {
      const want = (idle || S.core === i) ? 1 : 0;
      const n = grp.items.length;
      grp.items.forEach((s, j) => {
        if (intro) setTarget(s.gr, want, 420 + i * 60 + j * 32);
        else if (s.gr.t !== want) setTarget(s.gr, want, want ? 140 + j * 55 : (n - 1 - j) * 22);
      });
    });

    let t = targetOffset();
    while (t - S.off.x > 180) t -= 360;
    while (t - S.off.x < -180) t += 360;
    setTarget(S.off, t);
    animate();
  }

  function refreshPop() {
    cores.forEach((c, i) => {
      const h = S.hover && S.hover.core === i && S.hover.sec < 0;
      setTarget(c.hv, h ? 1 : 0);
    });
    secs.forEach((grp, i) => grp.items.forEach((s, j) => {
      const h = S.hover && S.hover.core === i && S.hover.sec === j;
      const sel = S.core === i && S.sec === j;
      setTarget(s.hv, h || sel ? 1 : 0);
    }));
    animate();
  }

  /* ─────────────────────────── selection ─────────────────────────── */
  const panel = $('#panel');
  const pillsEl = $('#pills');
  const root = document.documentElement;
  const DEFAULT_ACCENT = '#7c86ff';

  function pushTrail() {
    if (S.core < 0 || S.sec < 0) return;
    const en = { core: S.core, sec: S.sec, word: S.word };
    const last = S.trail[S.trail.length - 1];
    if (last && last.core === en.core && last.sec === en.sec) {
      // moving within the same feeling is a step, not a new leg of the journey
      if (en.word || !last.word) S.trail[S.trail.length - 1] = en;
      return;
    }
    S.trail.push(en);
    if (S.trail.length > 10) S.trail.shift();
  }

  function go(core, sec = -1, word = null, opts = {}) {
    S.core = core;
    S.sec = core < 0 ? -1 : sec;
    S.word = S.sec >= 0 ? word : null;
    if (opts.trail === 'keep') pushTrail();
    else if (opts.trail !== 'jump') { S.trail = []; pushTrail(); }
    S.deep = !!opts.deep;
    clearLink();
    renderState(opts);
  }

  function renderState(opts = {}) {
    const e = EMOTIONS[S.core];
    root.style.setProperty('--accent', e ? e.color : DEFAULT_ACCENT);

    svg.classList.toggle('has-core', S.core >= 0);
    svg.classList.toggle('has-sec', S.sec >= 0);
    hub.classList.toggle('active', S.core >= 0);
    hub.setAttribute('tabindex', S.core >= 0 ? 0 : -1);

    cores.forEach((c, i) => {
      c.g.classList.toggle('dim', S.core >= 0 && S.core !== i);
      c.g.setAttribute('aria-pressed', S.core === i);
    });
    secs.forEach((grp, i) => grp.items.forEach((s, j) => {
      const on = S.core === i && S.sec === j;
      s.g.classList.toggle('on', on);
      s.g.setAttribute('tabindex', S.core === i ? 0 : -1);
      s.g.setAttribute('aria-pressed', on);
      if (on) s.g.parentNode.appendChild(s.g);   // bring to front
    }));
    [...pillsEl.children].forEach((b, i) => b.setAttribute('aria-pressed', S.core === i));

    retarget();
    refreshPop();
    updateDot();
    updateCenter(true);
    writeHash();
    renderPanel(opts);
  }

  function reset() { go(-1); }

  /* ─────────────────────────── hub text ─────────────────────────── */
  let centerKey = '';
  function updateCenter(force) {
    let eyebrow, title, sub;
    const h = S.hover;
    if (h) {
      const e = EMOTIONS[h.core];
      if (h.sec >= 0) { eyebrow = e.name; title = e.feelings[h.sec].name; sub = `${e.feelings[h.sec].words.length} words`; }
      else { eyebrow = 'Core emotion'; title = e.name; sub = `${e.ladder[0]} → ${e.ladder[2]}`; }
    } else if (S.core >= 0) {
      const e = EMOTIONS[S.core];
      if (S.word) { eyebrow = e.feelings[S.sec].name; title = S.word; }
      else if (S.sec >= 0) { eyebrow = e.name; title = e.feelings[S.sec].name; }
      else { eyebrow = 'Core emotion'; title = e.name; }
      sub = '↺ start over';
    } else {
      eyebrow = `${EMOTIONS.length} core emotions`; title = 'Feelings'; sub = `${TOTAL_FEELINGS} feelings · ${TOTAL_WORDS} words`;
    }
    const key = eyebrow + '|' + title + '|' + sub;
    if (key === centerKey && !force) return;
    if (key !== centerKey) {
      hub.classList.remove('swap'); void hub.getBoundingClientRect(); hub.classList.add('swap');
    }
    centerKey = key;
    hTitle.style.fontSize = title.length > 12 ? '13.5px' : title.length > 9 ? '16.5px' : '';
    hEyebrow.textContent = eyebrow; hTitle.textContent = title; hSub.textContent = sub;
  }

  const TOTAL_FEELINGS = EMOTIONS.reduce((n, e) => n + e.feelings.length, 0);
  const TOTAL_WORDS = EMOTIONS.reduce((n, e) => n + e.feelings.reduce((m, f) => m + f.words.length, 0), 0);

  /* ─────────────────────────── URL hash ─────────────────────────── */
  function writeHash() {
    const e = EMOTIONS[S.core];
    let h = '';
    if (e) {
      h = e.id;
      if (S.sec >= 0) { h += '/' + slug(e.feelings[S.sec].name); if (S.word) h += '/' + slug(S.word); }
    }
    try { history.replaceState(null, '', h ? '#' + h : location.pathname + location.search); } catch (_) { /* file:// quirks */ }
  }
  function readHash() {
    const [id, fs, ws] = location.hash.slice(1).split('/');
    const i = EMOTIONS.findIndex(e => e.id === id);
    if (i < 0) return [-1, -1, null];
    const j = fs ? EMOTIONS[i].feelings.findIndex(f => slug(f.name) === fs) : -1;
    const w = j >= 0 && ws ? EMOTIONS[i].feelings[j].words.find(x => slug(x) === ws) || null : null;
    return [i, j, w];
  }

  /* ─────────────────────────── panel ─────────────────────────── */
  const SURF = [251, 248, 240];
  const WD = typeof WORDS !== 'undefined' ? WORDS : {};
  const feelData = (i, j) => {
    const e = EMOTIONS[i], c = WD[e.id];
    return (c && c.feelings && c.feelings[e.feelings[j].name]) || null;
  };
  const wordInfo = (i, j, w) => {
    const fd = feelData(i, j);
    return (fd && fd.words && fd.words[w]) || null;
  };
  const parseTo = to => {
    const [cid, fname, word] = String(to).split('/');
    const i = EMOTIONS.findIndex(e => e.id === cid);
    if (i < 0) return null;
    const j = EMOTIONS[i].feelings.findIndex(f => f.name === fname);
    return j < 0 ? null : { i, j, word };
  };
  const reEsc = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // wrap the focused word (or its inflection) in <mark>
  function hl(sentence, word) {
    const safe = esc(sentence);
    let re = new RegExp('\\b' + reEsc(word) + '\\w*', 'i');
    if (!re.test(safe) && word.length >= 6) re = new RegExp('\\b' + reEsc(word.slice(0, -2)) + '\\w*', 'i');
    return safe.replace(re, m => `<mark>${m}</mark>`);
  }
  const letters = w => [...w].map((ch, k) =>
    `<span class="ch" style="--k:${k}">${ch === ' ' ? '&nbsp;' : esc(ch)}</span>`).join('');

  function rowHTML(e, j, ri, on, focus = null) {
    const f = e.feelings[j], rgb = hexToRgb(e.color), n = f.words.length, ci = EMOTIONS.indexOf(e);
    const chips = f.words.map((w, k) => {
      const t = n > 1 ? k / (n - 1) : 1;
      const bg = mix(SURF, rgb, .1 + .85 * t);
      const bd = mix(SURF, rgb, .3 + .6 * t);
      const weight = t < .34 ? 400 : t < .67 ? 500 : 600;
      const d = Math.min(900, 140 + ri * 70 + k * 38);
      return `<li><button class="chip${w === focus ? ' focus' : ''}" data-act="word" data-core="${ci}" data-sec="${j}" data-word="${esc(w)}" title="Explore “${esc(w)}”"
        style="--bg-c:${rgbCss(bg)};--b:${rgbCss(bd)};--ink:${inkFor(bg)};--s:${(.94 + .22 * t).toFixed(3)};--w:${weight};--d:${d}ms">${esc(w)}</button></li>`;
    }).join('');
    return `<section class="row${on ? ' on' : ''}" id="row-${j}" data-sec="${j}" style="--c:${e.color}">
      <div class="row-head">
        <button class="row-title" data-act="sec" data-core="${ci}" data-sec="${j}" aria-pressed="${on}">${esc(f.name)}</button>
        <span class="row-count">${n} words</span>
      </div>
      <div class="track" aria-hidden="true"><span>mild</span><i style="--d:${100 + ri * 70}ms"></i><span>intense</span></div>
      <ul class="words">${chips}</ul>
    </section>`;
  }

  function coreHTML(i) {
    const e = EMOTIONS[i];
    const prev = (i + 7) % 8, next = (i + 1) % 8, opp = (i + 4) % 8;
    const rows = e.feelings.map((_, j) => rowHTML(e, j, j, S.sec === j)).join('');
    const rel = (idx, label, big) =>
      `<button class="rel" data-act="core" data-core="${idx}">${label} <b>${big}</b></button>`;
    return `<article class="card" style="--c:${e.color}">
      <div class="tags"><span class="tag">Plutchik core</span>${e.ekman ? '<span class="tag">Ekman basic</span>' : ''}</div>
      <h2>${esc(e.name)}</h2>
      <ol class="ladder">
        <li><small>mild</small>${esc(e.ladder[0])}</li>
        <li><small>core</small>${esc(e.ladder[1])}</li>
        <li><small>intense</small>${esc(e.ladder[2])}</li>
      </ol>
      <dl class="facts">
        <div><dt>It signals</dt><dd>${esc(e.signal)}</dd></div>
        <div><dt>It often needs</dt><dd>${esc(e.need)}</dd></div>
      </dl>
      <div class="rels">
        ${rel(prev, `${esc(EMOTIONS[prev].name)} + ${esc(e.name)} =`, esc(DYADS[prev]))}
        ${rel(next, `${esc(e.name)} + ${esc(EMOTIONS[next].name)} =`, esc(DYADS[i]))}
        ${rel(opp, 'Opposite:', esc(EMOTIONS[opp].name))}
      </div>
      <div class="rule"></div>
      <div class="rows${S.sec >= 0 ? ' has-sel' : ''}">${rows}</div>
    </article>`;
  }

  function trailHTML() {
    if (S.trail.length < 2) return '';
    const last = S.trail.length - 1;
    const items = S.trail.map((en, n) => {
      const e = EMOTIONS[en.core];
      const label = en.word || e.feelings[en.sec].name;
      return `<li><button class="crumb${n === last ? ' now' : ''}" data-act="trail" data-n="${n}" style="--c:${e.color}"${n === last ? ' aria-current="step"' : ''}><i></i>${esc(label)}</button></li>`;
    }).join('<li class="sep" aria-hidden="true">›</li>');
    return `<nav class="trail" aria-label="Your path through the atlas"><span class="trail-label">Your path</span><ol>${items}</ol></nav>`;
  }

  function wordHTML(i, j, w) {
    const e = EMOTIONS[i], f = e.feelings[j], info = wordInfo(i, j, w), fd = feelData(i, j);
    const n = f.words.length, idx = f.words.indexOf(w);
    const prev = f.words[idx - 1], next = f.words[idx + 1];
    const meter = f.words.map((_, k) => `<i class="${k <= idx ? 'lit' : ''}" style="--k:${k}"></i>`).join('');
    const nudge = (word, label, dir) => word
      ? `<button class="nudge" data-act="word" data-core="${i}" data-sec="${j}" data-word="${esc(word)}">${dir < 0 ? '← ' : ''}<span>${label}</span> <b>${esc(word)}</b>${dir > 0 ? ' →' : ''}</button>`
      : `<span class="nudge off">${dir < 0 ? 'the mildest in this feeling' : 'the strongest in this feeling'}</span>`;

    const writing = info ? `<div class="writing">
        <figure style="--k:0"><figcaption>In your own words</figcaption><blockquote>“${hl(info.me, w)}”</blockquote></figure>
        <figure style="--k:1"><figcaption>On the page</figcaption><blockquote>${hl(info.story, w)}</blockquote></figure>
      </div>` : '';

    let depth = '';
    if (info && info.under && info.under.length) {
      const cards = info.under.map((u, k) => {
        const t = parseTo(u.to); if (!t) return '';
        const te = EMOTIONS[t.i], tf = te.feelings[t.j];
        return `<button class="go" data-act="goto" data-to="${esc(u.to)}" style="--c:${te.color};--k:${k}">
          <span class="go-path"><i></i>${esc(te.name)} › ${esc(tf.name)}${t.i === i ? ' · nearby' : ''}</span>
          <b class="go-word">${esc(t.word)}</b>
          <span class="go-why">${esc(u.why)}</span>
          <span class="go-cta">Follow this thread →</span>
        </button>`;
      }).join('');
      depth = `<div class="depth${S.deep ? ' open' : ''}">
        <button class="deeper" data-act="deeper" aria-expanded="${S.deep}">
          <span class="deeper-t">Go deeper<small>Past a point, more synonyms stop helping. What else could this be?</small></span>
          <span class="deeper-i" aria-hidden="true">↓</span>
        </button>
        <div class="under-wrap"><div class="under-in">
          ${fd && fd.ask ? `<p class="ask"><span>Ask yourself</span>${esc(fd.ask)}</p>` : ''}
          <p class="lead">Where “${esc(w)}” often leads instead of more words:</p>
          <div class="go-grid">${cards}</div>
        </div></div>
      </div>`;
    }

    return `<article class="card word-card" style="--c:${e.color}">
      ${trailHTML()}
      <div class="tags">
        <button class="tag link" data-act="core" data-core="${i}">${esc(e.name)}</button>
        <button class="tag link" data-act="sec" data-core="${i}" data-sec="${j}">${esc(f.name)}</button>
      </div>
      <h2 class="focus-word" aria-label="${esc(w)}">${letters(w)}</h2>
      <div class="meter" role="img" aria-label="Intensity ${idx + 1} of ${n} within ${esc(f.name)}"><span>mild</span><div class="m">${meter}</div><span>intense</span></div>
      ${info ? `<p class="gloss">${esc(info.gloss)}</p>` : ''}
      ${writing}
      <div class="rule"></div>
      <div class="dial">
        <h3>Dial it up or down</h3>
        ${rowHTML(e, j, 0, false, w)}
        <div class="nudges">${nudge(prev, 'a little milder', -1)}${nudge(next, 'a little stronger', 1)}</div>
      </div>
      ${depth ? '<div class="rule"></div>' + depth : ''}
      <div class="actions">
        <button class="act" data-act="copy" data-word="${esc(w)}">Copy word</button>
        <button class="act" data-act="core" data-core="${i}">All ${esc(e.name.toLowerCase())} feelings</button>
      </div>
    </article>`;
  }

  function idleHTML() {
    const ai = EMOTIONS.findIndex(e => e.id === 'anger');
    const aj = EMOTIONS[ai].feelings.findIndex(f => f.name === 'Malevolent');
    return `<article class="card idle">
      <h2>Pick an emotion on the wheel</h2>
      <p>Every feeling has a neighbour that is a little milder and one that is a little stronger. The wheel helps you find the right one.</p>
      <ol class="steps">
        <li><span><b>Inner ring</b> — eight core emotions, opposites facing each other.</span></li>
        <li><span><b>Outer ring</b> — six feelings that grow out of each core emotion.</span></li>
        <li><span><b>Words</b> — each feeling is a ladder, mild to intense. Tap a word to see it in a sentence, then go deeper.</span></li>
      </ol>
      <div class="demo">
        ${rowHTML(EMOTIONS[ai], aj, 0, false)}
        <div class="demo-foot"><span>Example · Anger › Malevolent</span><button data-act="example" data-core="${ai}" data-sec="${aj}">Open it →</button></div>
      </div>
      <p class="why">Why name it? Putting a feeling into words has been linked to a calmer alarm response in the brain (Lieberman et al., 2007), and people who can tell similar feelings apart tend to regulate them better (Barrett et al., 2001; Kashdan et al., 2015).</p>
    </article>`;
  }

  function renderPanel(opts = {}) {
    panel.innerHTML = S.core < 0 ? idleHTML() : S.word ? wordHTML(S.core, S.sec, S.word) : coreHTML(S.core);

    requestAnimationFrame(() => {
      if (opts.fromHash) return;
      const stacked = matchMedia('(max-width: 960px)').matches;
      const row = !S.word && S.sec >= 0 ? panel.querySelector(`#row-${S.sec}`) : null;
      if (row) row.scrollIntoView({ behavior: 'smooth', block: 'center' });
      else if (stacked || panel.getBoundingClientRect().top < 0) pillsEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  /* ─────────────────────────── pills ─────────────────────────── */
  EMOTIONS.forEach((e, i) => {
    const b = document.createElement('button');
    b.className = 'pill'; b.type = 'button'; b.dataset.core = i;
    b.style.setProperty('--c', e.color);
    b.setAttribute('aria-pressed', 'false');
    b.innerHTML = `<i></i>${esc(e.name)}`;
    pillsEl.appendChild(b);
  });
  pillsEl.addEventListener('click', ev => {
    const b = ev.target.closest('.pill'); if (!b) return;
    const i = +b.dataset.core;
    go(S.core === i ? -1 : i);
  });

  /* ─────────────────────────── interaction ─────────────────────────── */
  function activate(w) {
    const i = +w.dataset.core;
    if (w.classList.contains('sec')) {
      const j = +w.dataset.sec;
      go(i, S.core === i && S.sec === j ? -1 : j);
    } else {
      go(S.core === i ? -1 : i);
    }
  }
  svg.addEventListener('click', ev => {
    const w = ev.target.closest('.wedge');
    if (w) return activate(w);
    if (ev.target.closest('.hub') && S.core >= 0) reset();
  });
  svg.addEventListener('keydown', ev => {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    const w = ev.target.closest('.wedge');
    if (w) { ev.preventDefault(); activate(w); }
    else if (ev.target.closest('.hub') && S.core >= 0) { ev.preventDefault(); reset(); }
  });

  function setHover(w) {
    const next = w ? { core: +w.dataset.core, sec: w.classList.contains('sec') ? +w.dataset.sec : -1 } : null;
    const same = (!next && !S.hover) || (next && S.hover && next.core === S.hover.core && next.sec === S.hover.sec);
    if (same) return;
    S.hover = next;
    refreshPop();
    updateCenter();
  }
  svg.addEventListener('pointerover', ev => setHover(ev.target.closest('.wedge')));
  svg.addEventListener('pointerleave', () => setHover(null));
  svg.addEventListener('focusin', ev => setHover(ev.target.closest('.wedge')));
  svg.addEventListener('focusout', () => setHover(null));

  function stepWord(dir) {
    if (S.core < 0 || S.sec < 0 || !S.word) return;
    const ws = EMOTIONS[S.core].feelings[S.sec].words;
    const w = ws[ws.indexOf(S.word) + dir];
    if (w) go(S.core, S.sec, w, { trail: 'keep' });
  }

  panel.addEventListener('click', ev => {
    const b = ev.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act;
    if (act === 'core') go(+b.dataset.core);
    else if (act === 'sec') { const i = +b.dataset.core, j = +b.dataset.sec; go(i, S.core === i && S.sec === j && !S.word ? -1 : j); }
    else if (act === 'example') go(+b.dataset.core, +b.dataset.sec);
    else if (act === 'word') go(+b.dataset.core, +b.dataset.sec, b.dataset.word, { trail: 'keep' });
    else if (act === 'goto') { const t = parseTo(b.dataset.to); if (t) go(t.i, t.j, t.word, { trail: 'keep', deep: true }); }
    else if (act === 'deeper') {
      const d = b.closest('.depth'), open = !d.classList.contains('open');
      d.classList.toggle('open', open); b.setAttribute('aria-expanded', open); S.deep = open;
      if (open) setTimeout(() => d.querySelector('.go-grid').scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 380);
    }
    else if (act === 'trail') { const n = +b.dataset.n, en = S.trail[n]; S.trail = S.trail.slice(0, n + 1); go(en.core, en.sec, en.word, { trail: 'jump' }); }
    else if (act === 'copy') copy(b.dataset.word);
  });
  // hovering a "go deeper" card draws its arc across the wheel
  panel.addEventListener('pointerover', ev => {
    const g = ev.target.closest('.go'); if (!g) return;
    const t = parseTo(g.dataset.to); if (t) setLink(t.i, t.j);
  });
  panel.addEventListener('pointerout', ev => { if (ev.target.closest('.go')) clearLink(); });
  panel.addEventListener('focusin', ev => { const g = ev.target.closest('.go'); const t = g && parseTo(g.dataset.to); if (t) setLink(t.i, t.j); });
  panel.addEventListener('focusout', ev => { if (ev.target.closest('.go')) clearLink(); });
  // hover a row title in the panel → preview its wedge on the wheel
  panel.addEventListener('pointerover', ev => {
    const t = ev.target.closest('.row-title');
    if (!t || S.core < 0 || +t.dataset.core !== S.core) return;
    S.hover = { core: S.core, sec: +t.dataset.sec }; refreshPop(); updateCenter();
  });
  panel.addEventListener('pointerout', ev => {
    if (ev.target.closest('.row-title')) { S.hover = null; refreshPop(); updateCenter(); }
  });

  document.addEventListener('keydown', ev => {
    if (document.activeElement === qInput) return;
    if (ev.key === 'Escape' && S.core >= 0) reset();
    else if (ev.key === 'ArrowLeft') stepWord(-1);
    else if (ev.key === 'ArrowRight') stepWord(1);
  });

  /* compact (phone) mode hides tiny labels */
  const ro = new ResizeObserver(() => {
    const w = svg.getBoundingClientRect().width;
    const compact = w > 0 && w < 560;
    if (compact !== S.compact) { S.compact = compact; svg.classList.toggle('compact', compact); }
    draw();
  });
  ro.observe(svg);

  /* ─────────────────────────── clipboard + toast ─────────────────────────── */
  const toastEl = $('#toast');
  let toastTimer = 0;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 1700);
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); }
    catch (_) {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (__) { /* ignore */ }
      ta.remove();
    }
    toast(`Copied “${text}”`);
  }

  /* ─────────────────────────── search ─────────────────────────── */
  const qInput = $('#q'), results = $('#results');
  const INDEX = [];
  EMOTIONS.forEach((e, i) => {
    INDEX.push({ label: e.name, kind: 'Core emotion', i, j: -1, w: null });
    e.ladder.forEach(l => { if (l.toLowerCase() !== e.name.toLowerCase()) INDEX.push({ label: l, kind: `Intensity of ${e.name}`, i, j: -1, w: null }); });
    e.feelings.forEach((f, j) => {
      INDEX.push({ label: f.name, kind: `${e.name} › feeling`, i, j, w: null });
      f.words.forEach(w => INDEX.push({ label: w, kind: `${e.name} › ${f.name}`, i, j, w }));
    });
  });

  let hits = [], active = -1;
  function search(q) {
    q = q.trim().toLowerCase();
    if (!q) return [];
    const scored = [];
    for (const it of INDEX) {
      const l = it.label.toLowerCase();
      const p = l.indexOf(q);
      if (p < 0) continue;
      scored.push({ it, s: p === 0 ? 0 : (l[p - 1] === ' ' || l[p - 1] === '-') ? 1 : 2 });
    }
    scored.sort((a, b) => a.s - b.s || a.it.label.length - b.it.label.length || a.it.label.localeCompare(b.it.label));
    return scored.slice(0, 8).map(x => x.it);
  }
  function renderResults() {
    if (!qInput.value.trim()) { results.hidden = true; qInput.setAttribute('aria-expanded', 'false'); return; }
    results.hidden = false; qInput.setAttribute('aria-expanded', 'true');
    results.innerHTML = hits.length
      ? hits.map((h, n) => `<li role="option" id="opt-${n}" data-n="${n}" class="${n === active ? 'active' : ''}" style="--c:${EMOTIONS[h.i].color}"><i></i><b>${esc(h.label)}</b><span>${esc(h.kind)}</span></li>`).join('')
      : '<li class="none">No match — try a simpler word</li>';
  }
  function choose(n) {
    const h = hits[n]; if (!h) return;
    qInput.value = ''; hits = []; active = -1; renderResults();
    qInput.blur();
    go(h.i, h.j, h.w);
  }
  qInput.addEventListener('input', () => { hits = search(qInput.value); active = hits.length ? 0 : -1; renderResults(); });
  qInput.addEventListener('keydown', ev => {
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
      if (!hits.length) return;
      ev.preventDefault();
      active = (active + (ev.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length;
      renderResults();
    } else if (ev.key === 'Enter') { ev.preventDefault(); choose(active); }
    else if (ev.key === 'Escape') { qInput.value = ''; hits = []; renderResults(); qInput.blur(); }
  });
  results.addEventListener('mousedown', ev => {
    const li = ev.target.closest('li[data-n]'); if (!li) return;
    ev.preventDefault(); choose(+li.dataset.n);
  });
  qInput.addEventListener('blur', () => { results.hidden = true; });
  qInput.addEventListener('focus', () => { if (qInput.value.trim()) renderResults(); });

  /* ─────────────────────────── start ─────────────────────────── */
  const [hc, hs, hw] = readHash();
  S.core = hc; S.sec = hc >= 0 ? hs : -1; S.word = S.sec >= 0 ? hw : null;
  pushTrail();

  // start in the right pose, then let the rings bloom open from the hub
  EMOTIONS.forEach((_, i) => { S.o[i].x = S.o[i].t = S.core === i ? 1 : 0; });
  S.a.x = S.a.t = S.core < 0 ? 1 : 0;
  S.off.x = S.off.t = targetOffset();

  svg.classList.toggle('has-core', S.core >= 0);
  svg.classList.toggle('has-sec', S.sec >= 0);
  hub.classList.toggle('active', S.core >= 0);
  cores.forEach((c, i) => { c.g.classList.toggle('dim', S.core >= 0 && S.core !== i); });
  secs.forEach((grp, i) => grp.items.forEach((s, j) => {
    s.g.classList.toggle('on', S.core === i && S.sec === j);
    s.g.setAttribute('tabindex', S.core === i ? 0 : -1);
  }));
  [...pillsEl.children].forEach((b, i) => b.setAttribute('aria-pressed', S.core === i));
  if (S.core >= 0) root.style.setProperty('--accent', EMOTIONS[S.core].color);

  retarget(true);
  refreshPop();
  updateDot();
  updateCenter(true);
  renderPanel({ fromHash: true });

  window.addEventListener('hashchange', () => {
    const [i, j, w] = readHash();
    if (i !== S.core || (i >= 0 && (j !== S.sec || w !== S.word))) go(i, j, w);
  });
})();
