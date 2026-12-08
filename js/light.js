/* The light on the desk (#light): slanted bands of it, wavering as if through
 * water, drawn over everything with `mix-blend-mode: screen`, so one light falls
 * across the background and the cards alike. The top card is a slab of glass in
 * it: near that card's edge the bands bend and gather, like a lens.
 * No WebGL, and the still CSS beams underneath are what's left. */
(() => {
  const cv = document.getElementById('light');
  const gl = cv.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
  if (!gl) { cv.remove(); return; }
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const flat = matchMedia('(max-width: 759px), (max-width: 1239px) and (max-height: 500px)');

  const FRAG = `
  precision highp float;
  uniform vec2 R; uniform float T, Q, E; uniform vec4 C;
  float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p){
    vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float band(float u, float at, float w){ float d = (u - at) / w; return exp(-d * d); }
  vec3 light(vec2 p){
    p.x += .8 - .5 * R.x / R.y;
    float u = p.x * .766 - p.y * .643, v = p.x * .643 + p.y * .766;
    float big = noise(vec2(u * 1.5 + T * .05, v * 1.1 - T * .07)) - .5;
    float small = noise(vec2(u * 5. - T * .09, v * 2.2 + T * .12)) - .5;
    u += big * .2 + small * .035;
    float s = sin(T * .13) * .03, down = mix(1., .2, smoothstep(.2, 1.7, v));
    vec3 c = vec3(1.) * (.20 * band(u, .56 + s, .075) + .10 * band(u, .80 - s, .06) + .06 * band(u, .33 - s, .06)) * down;
    c += vec3(.95, 1., 1.) * .10 * band(u, -.66 - s, .07) + vec3(.43, .84, .72) * .05 * band(u, -.50 + s, .08);
    c += vec3(.59, .53, 1.) * .10 * band(u, .93 + s, .09) * down;
    c += vec3(1.) * .05 * band(u, -.2 + s * 2., .07);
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
    gl_FragColor = vec4(c + (hash(gl_FragCoord.xy) - .5) / 160., 1.);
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
  const U = Object.fromEntries(['R', 'T', 'Q', 'E', 'C'].map((k) => [k, gl.getUniformLocation(pr, k)]));

  function size() {
    // Soft light needs few pixels; only the lens edge wants full ones.
    const s = flat.matches ? 0.5 : 1;
    cv.width = Math.round(cv.clientWidth * s); cv.height = Math.round(cv.clientHeight * s);
    gl.viewport(0, 0, cv.width, cv.height);
    gl.uniform2f(U.R, cv.width, cv.height);
    const c = document.querySelector('.card');
    const st = getComputedStyle(c);
    gl.uniform1f(U.E, flat.matches ? 0 : parseFloat(st.getPropertyValue('--lens')) * parseFloat(getComputedStyle(document.documentElement).fontSize));
    gl.uniform1f(U.Q, parseFloat(st.borderTopLeftRadius) || 0);
    gl.uniform4f(U.C, c.offsetLeft + c.offsetWidth / 2, c.offsetTop + c.offsetHeight / 2, c.offsetWidth / 2, c.offsetHeight / 2);
    draw(last);
  }
  let last = 0, raf = 0;
  function draw(t) { gl.uniform1f(U.T, 20 + t / 1000); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  function tick(t) { raf = requestAnimationFrame(tick); if (t - last < 30) return; last = t; draw(t); }
  const run = () => { cancelAnimationFrame(raf); if (!still.matches) raf = requestAnimationFrame(tick); };
  new ResizeObserver(size).observe(cv);
  still.addEventListener('change', run);
  size(); run();
})();
