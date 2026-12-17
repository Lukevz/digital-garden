/* The light on the page (#light): slanted bands of it, wavering as if through
 * water, drawn over everything with `mix-blend-mode: screen`, so one light falls
 * across the entire full-bleed scrolling site.
 *
 * The light is coloured. Its main bands take the current section's brand colour,
 * blended through OKLab as the scroll moves down the page (js/deck.js tells it where
 * the viewport is, `deckPos`), and the two side bands wander through the palette on
 * their own. Over that, everything drifts slowly and differently on each visit (a
 * random seed): the bands' angle, where each band sits, how bright it is, the hue
 * of the main colour. The periods are a minute and more, so it reads as the room
 * changing, not motion. The grounds stay neutral; the colour is only ever in the
 * light. No WebGL, and the still CSS beams underneath are what's left. */
(() => {
  const cv = document.getElementById('light');
  const gl = cv.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
  if (!gl) { cv.remove(); return; }
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const flat = matchMedia('(max-width: 759px), (max-width: 1239px) and (max-height: 500px)');

  const FRAG = `
  precision highp float;
  uniform vec2 R; uniform float T, Q, E, S, L, G; uniform vec4 C; uniform vec3 A, M, N, W;
  float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p){
    vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  // A slow wander, -.5 to .5: one noise cell per 1/f seconds, its own track per o.
  float drift(float f, float o){ return noise(vec2(T * f, S + o)) - .5; }
  float band(float u, float at, float w){ float d = (u - at) / w; return exp(-d * d); }
  vec3 light(vec2 p){
    p.x += .8 - .5 * R.x / R.y;
    float ang = G + .16 * drift(.012, 0.);
    float ca = cos(ang), sa = sin(ang);
    float u = p.x * ca - p.y * sa, v = p.x * sa + p.y * ca;
    float big = noise(vec2(u * 1.5 + T * .05, v * 1.1 - T * .07)) - .5;
    float small = noise(vec2(u * 5. - T * .09, v * 2.2 + T * .12)) - .5;
    u += big * .2 + small * .035;
    float s = sin(T * .13) * .03, down = mix(1., .2, smoothstep(.2, 1.7, v));
    float d1 = .12 * drift(.015, 7.), d2 = .1 * drift(.019, 13.), d3 = .1 * drift(.013, 19.);
    float g1 = 1. + .6 * drift(.021, 23.), g2 = 1. + .7 * drift(.017, 29.), g3 = 1. + .8 * drift(.023, 31.);
    vec3 c = A * (.20 * g1 * band(u, .56 + s + d1, .075) + .10 * g2 * band(u, .80 - s + d2, .06) + .06 * g3 * band(u, .33 - s + d3, .06)) * down;
    c += W * .10 * band(u, -.66 - s - d3, .07) + M * .045 * g3 * band(u, -.50 + s + d2, .08);
    c += N * .09 * g2 * band(u, .93 + s - d1, .09) * down;
    c += A * .05 * band(u, -.2 + s * 2., .07);
    float ripple = 1. - abs(2. * noise(vec2(u * 9. + T * .1, v * 3.2 - T * .16)) - 1.);
    return c * (.72 + .5 * ripple * ripple);
  }
  float box(vec2 p){ vec2 q = abs(p - C.xy) - C.zw + Q; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - Q; }
  void main(){
    vec2 px = vec2(gl_FragCoord.x, R.y - gl_FragCoord.y);
    vec3 c; float d = E > 0. ? box(px) : 1.;
    if (d < 0.) {
      float t = clamp(1. + d / E, 0., 1.);
      vec2 n = normalize(vec2(box(px + vec2(1, 0)) - box(px - vec2(1, 0)), box(px + vec2(0, 1)) - box(px - vec2(0, 1))) + 1e-5);
      float bend = t * t * t;
      c = light((px - n * bend * E * 7.) / R.y) * (.62 + 1.7 * bend);
      float a = .7 * sin(T * .17) - 2.2;
      float lit = max(abs(dot(n, vec2(cos(a), sin(a)))), 0.);
      c += pow(t, 5.) * (.025 + .16 * lit * lit) * vec3(.93, .95, 1.);
    } else c = light(px / R.y);
    // The dot grid lives in the light itself: it shows only where the colour is strongest.
    vec2 cell = fract(px / (R.y / 37.5)) - .5;
    float dotm = smoothstep(.085, .045, length(cell));
    c *= 1. + dotm * smoothstep(.03, .14, max(c.r, max(c.g, c.b))) * 1.7;
    float grain = (hash(gl_FragCoord.xy) - .5) / 160.;
    // Night: additive light on black (screen). Morning/Afternoon: tinted shafts on white (multiply).
    vec3 outc = L > .5 ? clamp(vec3(1.) - c * 1.15, .64, 1.) + grain * .6 : c + grain;
    gl_FragColor = vec4(outc, 1.);
  }`;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}'));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.bindAttribLocation(pr, 0, 'a');
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { console.error('[light]', gl.getProgramInfoLog(pr)); cv.remove(); return; }
  document.documentElement.classList.add('lit');
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const U = Object.fromEntries(['R', 'T', 'Q', 'E', 'S', 'L', 'G', 'C', 'A', 'M', 'N', 'W'].map((k) => [k, gl.getUniformLocation(pr, k)]));

  /* ---- Colour ----
   * Three time-of-day palettes (Atlanta time: morning, afternoon, night), each seven colours
   * blended in OKLab. Night uses the original paper-site monogram pastels on screen; morning
   * (crisp cool daylight) and afternoon (warm golden hour) compute absorption tints for multiply. */
  const PALETTES = {
    night: ['#91c3d8', '#d3aad0', '#eb7d95', '#f8c4ae', '#94cecb', '#e0d6ab', '#aed8a6'],
    morning: ['#4a7c9b', '#5c8aa6', '#64748b', '#476c8a', '#5b8291', '#52718c', '#4f7b82'],
    afternoon: ['#c8923e', '#b8863b', '#a87c44', '#c49a52', '#9e7b4f', '#b58b48', '#ad8446'],
  };
  const MODE = {
    night: { light: 0, angle: 0.698, wash: [0.95, 1, 1] },
    morning: { light: 1, angle: 0.56, wash: [0.16, 0.08, 0.02] },
    afternoon: { light: 1, angle: 0.86, wash: [0.02, 0.12, 0.28] },
  };
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const gam = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
  function toLab(h) {
    const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(h.slice(i, i + 2), 16) / 255));
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
  }
  function toRgb([L, a, b]) {
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
      .map((c) => Math.min(1, Math.max(0, gam(c))));
  }
  const LABS = Object.fromEntries(Object.entries(PALETTES).map(([k, arr]) => [k, arr.map(toLab)]));
  const themeName = () => {
    const t = document.documentElement.dataset.theme;
    return t === 'morning' || t === 'afternoon' ? t : 'night';
  };
  const mixLab = (lab, i, j, k) => lab[i].map((x, n) => x + (lab[j][n] - x) * k);
  // Along the deck: clamped at the last card. Round the palette: wraps.
  const deckAt = (lab, p) => { const i = Math.max(0, Math.min(6, Math.floor(p))); return mixLab(lab, i, Math.min(6, i + 1), Math.min(1, Math.max(0, p - i))); };
  const roundAt = (lab, p) => { const i = ((Math.floor(p) % 7) + 7) % 7; return mixLab(lab, i, (i + 1) % 7, p - Math.floor(p)); };

  // Night: push chroma up and scale brightest channel to 1 for additive screen light.
  function asLight([, a, b], amt, turn = 0) {
    const ct = Math.cos(turn), st = Math.sin(turn);
    const rgb = toRgb([0.8, 2.4 * (a * ct - b * st), 2.4 * (a * st + b * ct)]);
    const peak = Math.max(...rgb) || 1;
    return rgb.map((c) => 1 + (c / peak - 1) * amt);
  }
  // Morning / Afternoon: return absorption vector (1 - tintedLight) for multiply blending.
  function asWash([, a, b], amt, turn = 0) {
    const ct = Math.cos(turn), st = Math.sin(turn);
    const rgb = toRgb([0.78, 2.0 * (a * ct - b * st), 2.0 * (a * st + b * ct)]);
    const peak = Math.max(...rgb) || 1;
    return rgb.map((c) => (1 - c / peak) * amt);
  }

  // Each visit starts somewhere else.
  let seed = 0;
  const ph = [0, 0, 0, 0];
  function reseed() {
    seed = Math.random() * 100;
    ph.forEach((_, i) => (ph[i] = Math.random() * Math.PI * 2));
    gl.uniform1f(U.S, seed);
  }
  reseed();

  function colour(sec) {
    const mode = themeName();
    const cfg = MODE[mode];
    const lab = LABS[mode];
    gl.uniform1f(U.L, cfg.light);
    gl.uniform1f(U.G, cfg.angle);
    gl.uniform3fv(U.W, cfg.wash);
    const top = deckAt(lab, window.deckPos || 0);
    const round = sec / 70 + 0.8 * Math.sin(sec * 0.021 + ph[1]);
    if (cfg.light) {
      const gain = mode === 'afternoon' ? 0.58 : 0.62;
      gl.uniform3fv(U.A, asWash(top, gain, 0.2 * Math.sin(sec * 0.05 + ph[0])));
      gl.uniform3fv(U.M, asWash(roundAt(lab, ph[2] + round), gain * 0.9));
      gl.uniform3fv(U.N, asWash(roundAt(lab, ph[3] + 3.5 - round * 0.8), gain * 0.9));
    } else {
      // The main colour's hue sways ±0.2 rad over about two minutes.
      gl.uniform3fv(U.A, asLight(top, 0.8, 0.2 * Math.sin(sec * 0.05 + ph[0])));
      // The side bands go round the palette, a colour every minute or so, never in step.
      gl.uniform3fv(U.M, asLight(roundAt(lab, ph[2] + round), 0.9));
      gl.uniform3fv(U.N, asLight(roundAt(lab, ph[3] + 3.5 - round * 0.8), 0.9));
    }
  }

  function size() {
    // Soft light needs few pixels; only the lens edge wants full ones.
    const s = flat.matches ? 0.5 : 1;
    cv.width = Math.round(cv.clientWidth * s); cv.height = Math.round(cv.clientHeight * s);
    gl.viewport(0, 0, cv.width, cv.height);
    gl.uniform2f(U.R, cv.width, cv.height);
    gl.uniform1f(U.E, 0);
    gl.uniform1f(U.Q, 0);
    gl.uniform4f(U.C, 0, 0, 0, 0);
    draw(last);
  }
  let last = 0, raf = 0;
  function draw(t) {
    const sec = t / 1000;
    gl.uniform1f(U.T, 20 + sec);
    colour(sec);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  // An overlay (a case study, the writing, the resume) covers the whole desk: no
  // point lighting what nobody can see.
  const covered = () => !!document.querySelector('.over.on');
  function tick(t) { raf = requestAnimationFrame(tick); if (t - last < 30 || covered()) return; last = t; draw(t); }
  let dark = false;   // the chat's /lights off: the still CSS beams instead
  const run = () => { cancelAnimationFrame(raf); if (!still.matches && !dark) raf = requestAnimationFrame(tick); };
  // Reduced motion draws one still frame, so it is drawn again when the card or theme changes.
  addEventListener('deckpos', () => { if (still.matches) draw(last); });
  addEventListener('decktheme', () => { if (!dark) draw(last); });
  new ResizeObserver(size).observe(cv);
  still.addEventListener('change', run);
  size(); run();

  // For the chat's /lights (js/deck.js, "Slash commands").
  window.deckLight = {
    reseed() { reseed(); draw(last); return seed; },
    set(on) {
      dark = !on;
      cv.hidden = dark;
      document.documentElement.classList.toggle('lit', on);
      run();
      if (on) draw(last);
    },
    get on() { return !dark; },
  };
})();
