// TREIBGUT (Browser) - Insel, Meer, Himmel, Pflanzen und feste Bauten. Alles im Code erzeugt, keine Dateien.
'use strict';
THREE.ColorManagement.legacyMode = false;

const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
function rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const lin = (r, g, b) => new THREE.Color().setRGB(r, g, b);   // Farben aus dem Unreal-Spiel sind linear

/* ---------- Bausteine fuer Modelle ---------- */
const Geo = (() => {
  const v = new THREE.Vector3(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  // Werkstoff aus der Farbe raten: 1 Holz, 2 Stoff, 3 Metall/Lack, 4 Seil (oder mit k vorgeben)
  const kindOf = c => { if (!c) return 0; const g = c.g / c.r, b = c.b / c.r; return c.r < .59 && c.r > .08 && g > .47 && g < .84 && b > .2 && b < .62 ? 1 : 0; };
  // Teile zu einem Modell mit Eckfarben verschmelzen: [{g, c, p, r, s, sway}]
  function merge(parts) {
    let n = 0; const list = parts.map(p => { const g = p.g.index ? p.g.toNonIndexed() : p.g; n += g.attributes.position.count; return [p, g]; });
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), S = new Float32Array(n), D = new Float32Array(n * 4); let o = 0, pi = 0;
    for (const [p, g0] of list) {
      const g = g0.clone();
      if (p.m) g.applyMatrix4(p.m);
      else { e.set(...(p.r || [0, 0, 0])); q.setFromEuler(e); const s = p.s === undefined ? [1, 1, 1] : Array.isArray(p.s) ? p.s : [p.s, p.s, p.s]; m.compose(v.set(...(p.p || [0, 0, 0])).clone(), q, new THREE.Vector3(...s)); g.applyMatrix4(m); }
      { // lp: Lage im einzelnen Bauteil (x = laengste Seite) und Werkstoff, fuer Maserung, Webung, Rost
        const a = g0.attributes.position.array, c = a.length / 3, lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9]; for (let i = 0; i < a.length; i++) { const j = i % 3; if (a[i] < lo[j]) lo[j] = a[i]; if (a[i] > hi[j]) hi[j] = a[i]; }
        const sc = Array.isArray(p.s) ? p.s : [p.s || 1, p.s || 1, p.s || 1], d = [0, 1, 2].map(j => (hi[j] - lo[j]) * Math.abs(sc[j])), ax = d[0] >= d[1] && d[0] >= d[2] ? [0, 1, 2] : d[1] >= d[2] ? [1, 0, 2] : [2, 0, 1], w = p.k === undefined ? kindOf(p.c) : p.k, of = (pi++ * 1.37) % 7.3;
        for (let i = 0; i < c; i++) { D[(o + i) * 4] = a[i * 3 + ax[0]] * sc[ax[0]] + of; D[(o + i) * 4 + 1] = a[i * 3 + ax[1]] * sc[ax[1]] + of * .37; D[(o + i) * 4 + 2] = a[i * 3 + ax[2]] * sc[ax[2]]; D[(o + i) * 4 + 3] = w; } }
      const k = g.attributes.position.count; P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3);
      if (g.attributes.color && !p.c) C.set(g.attributes.color.array, o * 3);
      else { const c = p.c || lin(1, 1, 1); for (let i = 0; i < k; i++) { let f = 1; if (p.vary) f = 1 + (Math.sin(P[(o + i) * 3] * 37.7 + P[(o + i) * 3 + 1] * 21.3 + P[(o + i) * 3 + 2] * 29.1) * p.vary); C[(o + i) * 3] = c.r * f; C[(o + i) * 3 + 1] = c.g * f; C[(o + i) * 3 + 2] = c.b * f; } }
      if (g.attributes.sway) S.set(g.attributes.sway.array, o); else if (p.sway) S.fill(p.sway, o, o + k);
      o += k;
    }
    const r = new THREE.BufferGeometry();
    r.setAttribute('position', new THREE.BufferAttribute(P, 3)); r.setAttribute('normal', new THREE.BufferAttribute(N, 3)); r.setAttribute('color', new THREE.BufferAttribute(C, 3)); r.setAttribute('sway', new THREE.BufferAttribute(S, 1)); r.setAttribute('lp', new THREE.BufferAttribute(D, 4));
    return r;
  }
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  function rbox(w, h, d, r = 0.03) { // Kiste mit abgerundeten Kanten
    const g = new THREE.BoxGeometry(w, h, d, 4, 4, 4), p = g.attributes.position, nn = g.attributes.normal;
    const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r, sx = [-w / 2, -hx, 0, hx, w / 2], sy = [-h / 2, -hy, 0, hy, h / 2], sz = [-d / 2, -hz, 0, hz, d / 2];
    for (let i = 0; i < p.count; i++) {
      const x = sx[Math.round((p.getX(i) / w + .5) * 4)], y = sy[Math.round((p.getY(i) / h + .5) * 4)], z = sz[Math.round((p.getZ(i) / d + .5) * 4)];
      const cx = clamp(x, -hx, hx), cy = clamp(y, -hy, hy), cz = clamp(z, -hz, hz); v.set(x - cx, y - cy, z - cz);
      if (v.lengthSq() > 1e-10) { v.normalize(); nn.setXYZ(i, v.x, v.y, v.z); p.setXYZ(i, cx + v.x * r, cy + v.y * r, cz + v.z * r); } else p.setXYZ(i, x, y, z);
    }
    return g;
  }
  const cyl = (r1, r2, h, n = 14) => new THREE.CylinderGeometry(r1, r2, h, n);
  const sph = (r, a = 16, b = 12) => new THREE.SphereGeometry(r, a, b);
  const lathe = (pts, n = 20) => { const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), n); return g; };
  function tube(pts, r, seg = 12, rad = 8, taper = 0) {
    const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), g = new THREE.TubeGeometry(c, seg, r, rad, false);
    if (taper) { const p = g.attributes.position; for (let i = 0; i <= seg; i++) { const o = c.getPointAt(i / seg), f = 1 - taper * i / seg; for (let j = 0; j <= rad; j++) { const k = i * (rad + 1) + j; v.fromBufferAttribute(p, k).sub(o).multiplyScalar(f).add(o); p.setXYZ(k, v.x, v.y, v.z); } } }
    return g;
  }
  function rock(R, seed, d = 3) {
    const rr = rng(seed), g = new THREE.IcosahedronGeometry(1, d * 3), p = g.attributes.position, col = new Float32Array(p.count * 3);
    const cuts = Array.from({ length: 11 }, () => { const a = rr() * TAU, y = rr() * 2 - 1, k = Math.sqrt(1 - y * y); return [Math.cos(a) * k, y, Math.sin(a) * k, .62 + rr() * .3]; });
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).normalize(); let r = 1;
      for (const c of cuts) { const t = v.x * c[0] + v.y * c[1] + v.z * c[2]; if (t > .01) r = Math.min(r, c[3] / t); }
      r = Math.min(r, 1.05) * (1 + .035 * Math.sin(v.x * 9 + seed) * Math.sin(v.y * 11) * Math.sin(v.z * 8 + 2)); v.multiplyScalar(r);
      p.setXYZ(i, v.x * R[0], v.y * R[1], v.z * R[2]);
    }
    const f = g.index ? g.toNonIndexed() : g; f.computeVertexNormals(); smooth(f, .55);
    const n = f.attributes.normal, q2 = f.attributes.position;
    for (let i = 0; i < q2.count; i++) { const up = n.getY(i), h = q2.getY(i) / R[1], b = .20 + .07 * Math.sin(q2.getY(i) * 7 + q2.getX(i) * 2.1) + .05 * h; const moss = sstep(.72, .95, up) * .5; col[i * 3] = lerp(b * 1.1, .10, moss); col[i * 3 + 1] = lerp(b * .98, .17, moss); col[i * 3 + 2] = lerp(b * .84, .045, moss); }
    f.setAttribute('color', new THREE.BufferAttribute(col, 3)); return f;
  }
  // Normalen gleicher Ecken mitteln, wenn der Winkel klein ist (weiche Flaechen, klare Kanten)
  function smooth(g, minDot) {
    const p = g.attributes.position, n = g.attributes.normal, map = new Map(), src = n.array.slice();
    for (let i = 0; i < p.count; i++) { const k = p.getX(i).toFixed(3) + ',' + p.getY(i).toFixed(3) + ',' + p.getZ(i).toFixed(3); let a = map.get(k); if (!a) map.set(k, a = []); a.push(i); }
    for (const a of map.values()) for (const i of a) { let x = 0, y = 0, z = 0; for (const j of a) { const d = src[i * 3] * src[j * 3] + src[i * 3 + 1] * src[j * 3 + 1] + src[i * 3 + 2] * src[j * 3 + 2]; if (d >= minDot) { x += src[j * 3]; y += src[j * 3 + 1]; z += src[j * 3 + 2]; } } const l = Math.hypot(x, y, z) || 1; n.setXYZ(i, x / l, y / l, z / l); }
  }
  // Laub: viele kleine Blaetter auf einer Kugelflaeche, Normalen zeigen nach aussen (weiches Licht)
  function leaves(R, n, size, seed, dark, light) {
    const rr = rng(seed), P = [], N = [], C = [], S = [], a = new THREE.Vector3(), t = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const y = 1 - 2 * (i + .5) / n, k = Math.sqrt(1 - y * y), ph = i * 2.39996; a.set(Math.cos(ph) * k, y, Math.sin(ph) * k); if (a.y < -.55) continue;
      const d = .8 + rr() * .28, px = a.x * R[0] * d, py = a.y * R[1] * d, pz = a.z * R[2] * d;
      up.set(rr() - .5, rr() - .2, rr() - .5).addScaledVector(a, .9).normalize(); t.crossVectors(up, a).normalize(); if (t.lengthSq() < .1) t.set(1, 0, 0); b.copy(up); const s = size * (.7 + rr() * .6);
      const c = light.clone().lerp(dark, clamp(.55 - a.y * .55 + (rr() - .5) * .5, 0, 1));
      const tip = [px + b.x * s, py + b.y * s, pz + b.z * s], l = [px + t.x * s * .34 + b.x * s * .4 + a.x * s * .12, py + t.y * s * .34 + b.y * s * .4 + a.y * s * .12, pz + t.z * s * .34 + b.z * s * .4 + a.z * s * .12], r = [px - t.x * s * .34 + b.x * s * .4 + a.x * s * .12, py - t.y * s * .34 + b.y * s * .4 + a.y * s * .12, pz - t.z * s * .34 + b.z * s * .4 + a.z * s * .12], o = [px, py, pz];
      for (const w of [o, l, tip, o, tip, r]) { P.push(...w); N.push(a.x, a.y * .8 + .3, a.z); C.push(c.r, c.g, c.b); S.push(.35 + (a.y + 1) * .3); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.normalizeNormals(); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('sway', new THREE.Float32BufferAttribute(S, 1)); return g;
  }
  function frond(len, w, droop, dark, light, K = 17) { // Palmwedel mit einzelnen Fiedern
    const P = [], N = [], C = [], S = []; const at = u => [0, Math.sin(u * 1.9) * len * .22 - u * u * droop, u * len];
    const push = (a, b, c, col, u) => { const n = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2])).normalize(); if (n.y < 0) n.negate(); for (const q of [a, b, c]) { P.push(...q); N.push(n.x, n.y + .35, n.z); C.push(col.r, col.g, col.b); S.push(u * u * 1.6); } };
    for (let i = 0; i < K; i++) {
      const u = (i + 1) / (K + .5), a = at(u - .03), b = at(u + .035), l = w * Math.sin(Math.min(1, u * 1.25 + .12) * Math.PI * .92) * 1.05 + .08;
      for (const s of [-1, 1]) { const t = [s * l * .92, a[1] - l * .42 - .04, a[2] + l * .62]; push(a, b, t, dark.clone().lerp(light, .25 + u * .6 + (i % 2) * .15), u); }
      const r = .035 * (1 - u); push([a[0] - r, a[1] + .015, a[2]], [a[0] + r, a[1] + .015, a[2]], b, light, u);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.normalizeNormals(); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('sway', new THREE.Float32BufferAttribute(S, 1)); return g;
  }
  return { merge, box, rbox, cyl, sph, lathe, tube, rock, leaves, frond };
})();

/* ---------- Rauschbilder ---------- */
const Tex = (() => {
  const S = 256;
  function value(per, seed) { const r = rng(seed), g = new Float32Array(per * per).map(() => r()); return (x, y) => { x *= per; y *= per; const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); const q = (a, b) => g[((b % per + per) % per) * per + (a % per + per) % per]; return lerp(lerp(q(xi, yi), q(xi + 1, yi), fx), lerp(q(xi, yi + 1), q(xi + 1, yi + 1), fx), fy); }; }
  function cells(per, seed) { const r = rng(seed), g = Array.from({ length: per * per }, () => [r(), r()]); return (x, y) => { x *= per; y *= per; const xi = Math.floor(x), yi = Math.floor(y); let a = 9, b = 9; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const c = g[((yi + j) % per + per) % per * per + ((xi + i) % per + per) % per], d = Math.hypot(xi + i + c[0] - x, yi + j + c[1] - y); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return b - a; }; }
  const o = [value(4, 1), value(8, 2), value(16, 3), value(32, 4), value(64, 5)], w = cells(7, 6), w2 = cells(13, 8), fine = value(128, 7), H = new Float32Array(S * S), d = new Uint8Array(S * S * 4), n = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x / S, v = y / S, k = y * S + x; let f = 0, a = .5; for (const q of o) { f += q(u, v) * a; a *= .5; } H[k] = f; d[k * 4] = clamp((f - .2) / .58, 0, 1) * 255; d[k * 4 + 1] = clamp(w(u, v) * 1.6, 0, 1) * 255; d[k * 4 + 2] = (fine(u, v) * .6 + o[4](u, v) * .4) * 255; d[k * 4 + 3] = clamp(w2(u, v) * 1.6, 0, 1) * 255; }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const k = y * S + x, h = (i, j) => H[((y + j + S) % S) * S + (x + i + S) % S], nx = (h(-1, 0) - h(1, 0)) * 9, ny = (h(0, -1) - h(0, 1)) * 9, l = Math.hypot(nx, ny, 1); n[k * 4] = (nx / l * .5 + .5) * 255; n[k * 4 + 1] = (ny / l * .5 + .5) * 255; n[k * 4 + 2] = 255 / l; n[k * 4 + 3] = 255; }
  const mk = a => { const t = new THREE.DataTexture(a, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; };
  return { noise: mk(d), nrm: mk(n) };
})();

/* ---------- Inseln (Formen aus dem grossen Spiel, kleiner gemacht) ---------- */
/* mesa: [Winkel, Abstand, Hoehe, Radius, Seite des Hoehleneingangs, Raetsel] - Tafelberge mit Steilwand und einer sanften Seite. Einmal rundherum gehen dauert etwa 6 Minuten */
const ISLANDS = [
  { name: 'Treibholz-Eiland', R: 252, A: [.05, .8, .045, 2.1, .02, .5], yard: -1.57, palms: 165, trees: 470, mesa: [[1.15, .20, 17, 34, 2.1, 'feuer'], [.28, .60, 13, 31, -2.3, 'saeulen'], [2.32, .58, 14, 31, -2.2, 'klang']], hills: [[4.05, .60, 6, 22], [5.5, .55, 5, 20], [1.5, .72, 6, 18], [3.6, .70, 7, 20]], lake: [3.05, .46, 21], ring: [1.75, .70], camps: [2.25, -2.0], text: 'Dein Schiff, die Seestern, ist an den Felsen zerschellt. Sammle, was das Meer anspült, und bau dir ein Floß.' },
  { name: 'Möwenfels', R: 246, A: [.09, 1.9, .05, .4, .025, 2.6], yard: -1.2, palms: 140, trees: 540, mesa: [[1.3, .16, 25, 37, -2.1, 'klang'], [2.75, .60, 15, 31, 2.2, 'feuer'], [.12, .60, 14, 31, 2.3, 'saeulen']], hills: [[1.7, .66, 9, 22], [4.6, .52, 5, 18], [3.5, .68, 6, 16], [5.4, .62, 7, 22]], lake: [3.75, .46, 18], ring: [1.05, .70], camps: [2.3, -2.0], text: 'Eine hohe Felseninsel voller Möwen und Höhlen. Dein nächstes Boot muss größer werden.' },
  { name: 'Sonnenbucht', R: 258, A: [.06, 2.4, .055, 1, .025, 4], yard: -1.9, palms: 215, trees: 460, mesa: [[1.0, .17, 19, 35, 2.1, 'saeulen'], [2.45, .60, 13, 31, -2.2, 'klang'], [5.95, .60, 15, 31, -2.2, 'feuer']], hills: [[1.55, .66, 8, 24], [4.9, .54, 5, 20], [.45, .72, 6, 18], [4.2, .70, 7, 20]], lake: [3.45, .50, 24], ring: [.72, .55], camps: [2.2, -2.1], text: 'Die größte Insel. Überall Palmen, und irgendwo unter dem Sand liegt Gold.' },
];
const HAFEN = { name: 'Heimathafen', port: true, R: 60, A: [0, 0, 0, 0, 0, 0], yard: -Math.PI / 2, palms: 0, trees: 0, mesa: [], hills: [], text: '' };

const World = (() => {
  const scene = new THREE.Scene(), U = { t: { value: 0 }, sun: { value: new THREE.Vector3(.4, .8, .3).normalize() }, sunC: { value: new THREE.Color() }, zen: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, glow: { value: new THREE.Color() }, night: { value: 0 }, noise: { value: Tex.noise }, nrm: { value: Tex.nrm }, hmap: { value: null }, size: { value: 200 }, storm: { value: 0 }, flash: { value: 0 }, cave: { value: 0 }, plD: { value: 0 }, hA: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, hB: { value: [0, 1, 2].map(() => new THREE.Vector4(1, 1, 0, 0)) }, cam: { value: new THREE.Vector3() } };
  const SKY = `uniform vec3 sun,sunC,zen,hor,glow;uniform float night;
  vec3 skyCol(vec3 d){float h=clamp(d.y,0.,1.);vec3 c=mix(hor,zen,pow(h,.52));float s=max(dot(d,sun),0.);c+=glow*(pow(s,5.)*.28+pow(s,60.)*.35)*(1.-h*.5);return c;}`;
  let root = null, H = null, N = 0, CELL = 1, SIZE = 1, isl = null, cur = {}, time = 0;
  const colliders = [];

  /* Himmel */
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: U, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: SKY + `varying vec3 d;uniform float t,storm,flash;uniform sampler2D noise;
  float h3(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);}
  void main(){vec3 n=normalize(d);vec3 c=skyCol(n);float s=dot(n,sun);c+=sunC*smoothstep(.99935,.9996,s)*(1.-night)*9.;c+=vec3(.75,.82,.95)*smoothstep(.9991,.9994,s)*night*2.2;
  if(storm>.01&&n.y>-.02){vec2 q=n.xz/(n.y+.16);float a=texture2D(noise,q*.055+t*.0035).r,b=texture2D(noise,q*.13-t*.006).r,e=texture2D(noise,q*.31+t*.009).g;float m=smoothstep(.25,.8,a*.6+b*.4+e*.12);vec3 dk=c*mix(.42,1.25,m)+flash*vec3(.5,.6,.9)*pow(m,3.)*1.6;c=mix(c,dk,storm*smoothstep(-.02,.12,n.y));}
  if(night>.05&&n.y>0.){vec3 g=floor(n*170.);float r=h3(g);vec3 f=fract(n*170.)-.5;c+=vec3(.8,.9,1.)*step(.9965,r)*smoothstep(.45,.05,length(f))*night*(.6+.4*sin(t*2.+r*900.))*smoothstep(0.,.25,n.y)*1.3;}
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <encodings_fragment>
  }` })); sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);
  const sunL = new THREE.DirectionalLight(0xffffff, 1.5); sunL.castShadow = true; sunL.shadow.mapSize.set(2560, 2560); const sc = sunL.shadow.camera; sc.left = sc.bottom = -38; sc.right = sc.top = 38; sc.near = 1; sc.far = 160; sunL.shadow.bias = -.0004; sunL.shadow.normalBias = .05; scene.add(sunL, sunL.target);
  const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, .7); scene.add(hemi); scene.fog = new THREE.FogExp2(0xaaccee, .0022);

  /* Meer */
  const WAVES = [[.92, .39, .12, .34, 1.05], [-.35, .94, .085, .52, 1.4], [.6, -.8, .05, .95, 1.9], [-.9, -.43, .035, 1.5, 2.5]];
  const waveGLSL = `uniform float storm;float amp(float dep){return (.12+.88*smoothstep(.0,4.5,dep))*(1.+storm*1.15);}
  float wv(vec2 p,float t){return ${WAVES.map(w => `${w[2].toFixed(4)}*sin(dot(p,vec2(${w[0].toFixed(3)},${w[1].toFixed(3)}))*${w[3].toFixed(3)}+t*${w[4].toFixed(3)})`).join('+')};}`;
  const seaMat = new THREE.ShaderMaterial({ transparent: true, uniforms: U,
    vertexShader: `uniform float t,size;uniform sampler2D hmap;varying vec3 w;varying float dep;${waveGLSL}
    void main(){vec4 p=modelMatrix*vec4(position,1.);vec2 uv=p.xz/size+.5;dep=(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))?7.:-texture2D(hmap,uv).r;
    float far=1.-smoothstep(120.,400.,length(p.xz-cameraPosition.xz));p.y+=wv(p.xz,t)*amp(dep)*far;w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader: `uniform float t,size;uniform sampler2D noise,nrm,hmap;varying vec3 w;varying float dep;${SKY}${waveGLSL}
    void main(){vec2 uv=w.xz/size+.5;float inb=step(0.,uv.x)*step(uv.x,1.)*step(0.,uv.y)*step(uv.y,1.);float gz=mix(-7.,texture2D(hmap,uv).r,inb);float d=max(w.y-gz,0.);
    float dist=length(w-cameraPosition);vec3 V=(cameraPosition-w)/dist;float e=.12;float a=amp(d);
    float h0=wv(w.xz,t);vec2 g=vec2(wv(w.xz+vec2(e,0.),t)-h0,wv(w.xz+vec2(0.,e),t)-h0)/e*a;
    vec2 n1=texture2D(nrm,w.xz*.055+vec2(t*.011,t*.007)).xy-.5,n2=texture2D(nrm,w.xz*.17+vec2(-t*.021,t*.016)).xy-.5,n3=texture2D(nrm,w.xz*.012+vec2(t*.003,-t*.002)).xy-.5;
    float lod=1./(1.+dist*.018);vec3 n=normalize(vec3(-g.x-(n1.x*.75+n2.x*.55)*lod*(.35+.65*a)-n3.x*.35,1.,-g.y-(n1.y*.75+n2.y*.55)*lod*(.35+.65*a)-n3.y*.35));
    float F=.02+.98*pow(1.-max(dot(n,V),0.),5.);F=min(F,.75);vec3 R=reflect(-V,n);R.y=abs(R.y);vec3 refl=skyCol(normalize(R));
    float li=mix(1.,.10,night)*(.55+.45*clamp(sun.y*2.5,0.,1.));
    vec3 deep=vec3(.002,.065,.19),mid=vec3(.004,.24,.38),sh=vec3(.045,.55,.54);vec3 c=mix(sh,mid,smoothstep(.2,2.6,d));c=mix(c,deep,smoothstep(2.,6.8,d));
    float cr=smoothstep(.02,.24,h0*a);c+=vec3(.01,.14,.13)*cr*smoothstep(1.,4.,d);c*=li;
    c=mix(c,refl,F);vec2 n4=(texture2D(nrm,w.xz*.62+vec2(t*.03,-t*.024)).xy-.5)*.75+(texture2D(nrm,w.xz*1.7-vec2(t*.04,t*.05)).xy-.5)*.55;vec3 ns=normalize(n+vec3(n4.x,0.,n4.y)*lod);float sp=pow(max(dot(ns,normalize(V+sun)),0.),420.);c+=sunC*sp*mix(5.,.9,night)*mix(1.,.34,smoothstep(.25,.75,V.y));
    float al=mix(.16,.97,1.-exp(-d*1.15));al=max(al,F);
    vec2 wp=(texture2D(noise,w.xz*.055+t*.004).rb-.5)*.11+(texture2D(nrm,w.xz*.21-t*.012).xy-.5)*.075;float lace=texture2D(noise,w.xz*.10+vec2(t*.008,-t*.006)+wp).g,la2=texture2D(noise,w.xz*.19-vec2(t*.01,t*.004)+wp*1.4).a,nz=texture2D(noise,w.xz*.035).r;
    float web=1.-smoothstep(.04,.30,min(lace,la2*1.25+.05));
    float ph=d*1.15+t*.42+nz*2.6;float sur=pow(.5+.5*sin(ph*2.2),3.)*(1.-smoothstep(.15,1.9,d));float edge=1.-smoothstep(.02,.17+.08*sin(t*.9+nz*9.),d);
    float foam=clamp(edge*.95+web*(sur*1.1+.35*(1.-smoothstep(.1,1.1,d))),0.,1.);foam+=web*smoothstep(.17,.27,h0*a)*.45*smoothstep(3.,6.,d)*lod*1.6;foam+=storm*web*smoothstep(-.1,.3,h0*a)*.35*lod;foam=clamp(foam,0.,1.);
    float gl=texture2D(noise,w.xz*.9+t*.05).b*texture2D(noise,w.xz*1.3-t*.04).b;c+=sunC*pow(gl,7.)*pow(max(dot(R,sun),0.),14.)*26.*(1.-night)*(1.-storm)*lod;
    c+=vec3(.02,.16,.13)*pow(max(dot(-V,sun),0.),3.)*smoothstep(-.02,.22,h0*a)*(1.-storm)*li*.8;
    c=mix(c,vec3(.93,.97,.97)*mix(1.,.16,night)*(.6+.4*clamp(sun.y*2.5,0.,1.)),foam);al=max(al,foam*.95);
    float fg=1.-exp(-pow(dist*.0021*(1.+storm*2.2),1.6));c=mix(c,skyCol(normalize(vec3(-V.x,.004,-V.z))),fg);al=mix(al,1.,fg);
    gl_FragColor=vec4(c,al*smoothstep(0.,.03,d));
    #include <tonemapping_fragment>
    #include <encodings_fragment>
    }` });
  const seaG = (() => { const A = 160, rs = [0]; let r = .8; while (r < 1100) { rs.push(r); r += Math.max(.85, r * .034); } const P = [0, 0, 0], I = []; for (let i = 1; i < rs.length; i++) for (let j = 0; j < A; j++) { const a = j / A * TAU; P.push(Math.cos(a) * rs[i], 0, Math.sin(a) * rs[i]); } for (let j = 0; j < A; j++) I.push(0, 1 + (j + 1) % A, 1 + j); for (let i = 0; i < rs.length - 2; i++) for (let j = 0; j < A; j++) { const a = 1 + i * A + j, b = 1 + i * A + (j + 1) % A, c = a + A, d = b + A; I.push(a, b, c, b, d, c); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return g; })();
  const sea = new THREE.Mesh(seaG, seaMat); sea.frustumCulled = false; sea.renderOrder = 5; scene.add(sea);
  function depthAt(x, z) { return -height(x, z); }
  function waveH(x, z) { const a = .12 + .88 * sstep(0, 4.5, depthAt(x, z)); let h = 0; for (const w of WAVES) h += w[2] * Math.sin((x * w[0] + z * w[1]) * w[3] + time * w[4]); return h * a * (1 + U.storm.value * 1.15); }

  /* Gelaende */
  const radius = th => isl.R * (1 + isl.A[0] * Math.sin(3 * th + isl.A[1]) + isl.A[2] * Math.sin(5 * th + isl.A[3]) + isl.A[4] * Math.sin(9 * th + isl.A[5]));
  const quay = x => { const a = Math.abs(x); return a < 36 ? 0 : -Math.min(46, (a - 36) * 1.9); }; // Kuestenlinie im Hafen
  const shoreD = (x, z) => isl.port ? z - quay(x) : radius(Math.atan2(z, x)) - Math.hypot(x, z);    // Meter landeinwaerts
  const at = (th, inland) => { const r = radius(th) - inland; return [Math.cos(th) * r, Math.sin(th) * r]; };
  function raw(x, z) {
    if (isl.port) return rawPort(x, z);
    const sd = shoreD(x, z); if (sd < 0) return -lerp(7 * (1 - Math.exp(sd / 30)), 7, sstep(12, 44, -sd));
    let h = 1.35 * (1 - Math.exp(-sd / 6.2)) + 1.1 * sstep(9, 26, sd) + 2.6 * sstep(24, 85, sd);
    if (sd > 16) h += (1.9 * Math.sin(x * .055 + 1.3) * Math.sin(z * .047 + isl.R) + 1.0 * Math.sin(x * .11 + z * .07) * Math.sin(z * .095 - x * .05 + 2)) * sstep(16, 60, sd);
    for (const q of cur.hill) { const dx = x - q[0], dz = z - q[1], d = dx * dx + dz * dz; if (d < q[3] * q[3] * 12) h += q[2] * Math.exp(-d / (2 * q[3] * q[3])) * sstep(5, 20, sd); }
    for (const q of cur.mesa) { const dx = x - q.x, dz = z - q.z, d = Math.hypot(dx, dz); if (d > q.r + 60) continue; const a = Math.atan2(dz, dx), w = lerp(2.5, 9.5, sstep(-.15, .85, Math.cos(a - q.g))); h += q.H / (1 + Math.exp((d - mr(q, a)) / w)); }
    h += (Math.sin(x * .31 + z * .17) * Math.sin(z * .27 - x * .12) * .35 + Math.sin(x * .83 + 1.3) * Math.sin(z * .71) * .09) * sstep(4, 16, sd);
    if (cur.lake) { const l = cur.lake, dx = x - l[0], dz = z - l[1], d = Math.hypot(dx, dz); if (d < l[2] * 2) { const a = Math.atan2(dz, dx), rr = l[2] * (1 + .14 * Math.sin(a * 2 + 1) + .09 * Math.sin(a * 3 + 2.2)); h = lerp(-1.7, h, sstep(rr * .62, rr * 1.55, d)); } }
    for (const f of cur.flat) { const d = Math.hypot(x - f[0], z - f[1]); if (d < f[2] * 1.5) h = lerp(f[3], h, sstep(f[2] * .6, f[2] * 1.5, d)); }
    return h;
  }
  const mr = (q, a) => q.r * (1 + .07 * Math.sin(a * 3 + q.x) + .045 * Math.sin(a * 5 + q.z));
  function rawPort(x, z) { // Kai, flacher Platz, dahinter Huegel, an den Seiten Strand und Felsarme
    const sd = z - quay(x), ax = Math.abs(x), k = sstep(35, 43, ax); let a, b; a = sd < 0 ? 1.5 - 5.2 * sstep(0, 1.1, -sd) - 1.6 * sstep(4, 34, -sd) : 1.5; b = sd < 0 ? -7 * (1 - Math.exp(sd / 13)) : 1.5 * (1 - Math.exp(-sd / 5)) + 9 * sstep(9, 30, sd) * sstep(42, 62, ax); let h = lerp(a, b, k);
    if (sd > 0) h += 15 * sstep(29, 62, z) * (1 + .22 * Math.sin(x * .07 + 1)) + (Math.sin(x * .16) * Math.sin(z * .19) * 1.0 + Math.sin(x * .5 + 1) * Math.sin(z * .43) * .2) * Math.max(sstep(28, 40, z), k * sstep(3, 12, sd)); return h; }
  // Exakt dieselben Dreiecke wie im Bild: so faellt nichts durch den Boden
  function height(x, z) {
    const u = (x / SIZE + .5) * N, v = (z / SIZE + .5) * N; if (u < 0 || v < 0 || u >= N || v >= N) return -7;
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * (N + 1) + i, h00 = H[k], h10 = H[k + 1], h01 = H[k + N + 1], h11 = H[k + N + 2];
    return a + b <= 1 ? h00 + (h10 - h00) * a + (h01 - h00) * b : h11 + (h01 - h11) * (1 - a) + (h10 - h11) * (1 - b);
  }
  function normal(x, z, out) { const e = .5; return out.set(height(x - e, z) - height(x + e, z), 2 * e, height(x, z - e) - height(x, z + e)).normalize(); }
  const seg1 = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz, t = l ? clamp(((x - ax) * dx + (z - az) * dz) / l, 0, 1) : 0; return Math.hypot(x - ax - dx * t, z - az - dz * t); };
  const pathD = (x, z) => { const i = Math.round((x / SIZE + .5) * N), j = Math.round((z / SIZE + .5) * N); return i < 0 || j < 0 || i > N || j > N ? 9 : PD[j * (N + 1) + i]; };
  const grassAt = (x, z) => { if (isl.port) return (1 - paved(x, z)) * sstep(3, 7, shoreD(x, z)); return sstep(7.5, 12, shoreD(x, z) + Math.sin(x * .33) * 1.3 + Math.sin(z * .41 + x * .1) * 1.4) * (1 - sstep(1.5, .75, pathD(x, z))) * sstep(.3, .75, height(x, z)); };
  const paved = (x, z) => sstep(37, 35.5, Math.abs(x)) * sstep(29, 27.5, z + Math.sin(x * .4) * .8);

  /* Hoehlen: aus wenigen Bausteinen (Gang, Halle, Tor, Schatzkammer). Dieselbe Rechnung fuer Bild, Loch im Berg und Laufen */
  const cd = (s, x, z) => seg1(x, z, s[0], s[1], s[2], s[3]);
  function caveD(c, x, z) { let m = 99; for (const s of c.segs) m = Math.min(m, cd(s, x, z) - s[4]); return m; } // Grundriss: < 0 ist drinnen
  function caveS(c, x, y, z) { let m = 99; for (const s of c.segs) { const v = (Math.hypot(cd(s, x, z) / s[4], (y - c.F) / s[5]) - 1) * Math.min(s[4], s[5]), k = 1.1, h = clamp(.5 + .5 * (m - v) / k, 0, 1); m = lerp(m, v, h) - k * h * (1 - h); } return m; }
  function caveTop(c, x, z) { let m = 0; for (const s of c.segs) { const q = cd(s, x, z) / s[4]; if (q < 1) m = Math.max(m, s[5] * Math.sqrt(1 - q * q)); } return c.F + m; }
  const caveFloor = (c, x, z) => c.F + .05 * Math.sin(x * .9) * Math.sin(z * .8);
  function caveAt(x, z, y) { for (const c of cur.caves) { if (Math.abs(x - c.hall[0]) > 34 || Math.abs(z - c.hall[1]) > 34 || y < c.F - 1.5) continue; if (caveD(c, x, z) < 0 && y < caveTop(c, x, z)) return c; } return null; }
  function ground(x, z, y) { if (cur.caves.length) { const c = caveAt(x, z, y); if (c) return Math.min(caveFloor(c, x, z), Math.max(height(x, z), c.F - .2)); } return height(x, z); }
  const open = (x, y, z) => { for (const c of cur.caves) if (Math.abs(x - c.hall[0]) < 34 && Math.abs(z - c.hall[1]) < 34 && y > c.F + .2 && caveS(c, x, y, z) < -.3) return true; return y > Math.max(height(x, z), waveH(x, z)) + .32; }; // hat die Kamera hier Platz?

  let litN = 0; function lit(mat, fn, key) { const id = 'lit' + (key || litN++); mat.customProgramCacheKey = () => id; mat.onBeforeCompile = s => { Object.assign(s.uniforms, { t: U.t, noise: U.noise, nrmT: U.nrm, night: U.night, sunDir: U.sun }); fn(s); }; return mat; }
  const groundMat = lit(new THREE.MeshStandardMaterial({ roughness: .96 }), s => {
    s.uniforms.hA = U.hA; s.uniforms.hB = U.hB;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 mask;varying vec4 vM;varying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvM=mask;vW=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vM;varying vec3 vW;uniform sampler2D noise,nrmT;uniform float t,night;uniform vec3 sunDir;uniform vec4 hA[3],hB[3];float gG,gWet,gR,gP;')
      .replace('#include <color_fragment>', `for(int i=0;i<3;i++){if(hB[i].w>.5&&vW.y>hB[i].z+.03){vec2 pa=vW.xz-hA[i].xy,ba=hA[i].zw-hA[i].xy;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.),q=length(pa-ba*h)/hB[i].x,y=(vW.y-hB[i].z)/hB[i].y;if(q*q+y*y<.9)discard;}}
      vec4 a=texture2D(noise,vW.xz*.045),b=texture2D(noise,vW.xz*.31),c=texture2D(noise,vW.xz*1.7),e=texture2D(noise,vW.xz*.011);
      vec3 sand=mix(vec3(.60,.40,.185),vec3(.80,.60,.325),a.r)*(.86+.28*c.b);sand*=.94+.06*sin(vW.x*5.+vW.z*3.+a.r*14.);
      vec3 gr=mix(vec3(.045,.16,.016),vec3(.16,.33,.034),clamp(a.r*.7+b.r*.45-.05,0.,1.))*(.82+.36*c.b);gr=mix(gr,gr*vec3(1.45,1.12,.75),smoothstep(.45,.8,e.r)*.75);
      vec3 dirt=mix(vec3(.24,.145,.07),vec3(.40,.26,.135),b.r)*(.85+.3*c.b);
      float st=.5+.5*sin(vW.y*5.+a.r*9.);vec2 wq=vec2((vW.x-vW.z)*.62,vW.y);vec4 w1=texture2D(noise,wq*.23),w2=texture2D(noise,wq*.9);vec3 ro=mix(vec3(.15,.13,.115),vec3(.38,.335,.28),st*.35+w1.r*.65)*(.72+.56*w2.b);ro*=1.-.5*smoothstep(.13,.02,w1.g);ro*=.75+.5*smoothstep(.2,.6,texture2D(noise,vec2(vW.x*.05+vW.z*.05,vW.y*.11)).r);
      gG=smoothstep(.38,.62,vM.x+(b.r-.5)*.55);gR=smoothstep(.42,.6,vM.z+(b.r-.5)*.35);
      vec3 col=mix(sand,gr,gG);col=mix(col,dirt,smoothstep(.4,.65,vM.y+(b.r-.5)*.4));col=mix(col,ro,gR);
      gP=smoothstep(.45,.55,vM.w+(b.r-.5)*.2);if(gP>0.){float ce=texture2D(noise,vW.xz*.17).g;vec3 ps=mix(vec3(.26,.235,.20),vec3(.44,.39,.32),texture2D(noise,floor(vW.xz*2.1)*.13).r)*(.85+.3*c.b);ps=mix(vec3(.10,.085,.065),ps,smoothstep(.04,.17,ce));col=mix(col,ps,gP);}
      gWet=(1.-smoothstep(.10,.42,vW.y+(a.r-.5)*.25))*(1.-gG);col*=mix(vec3(1.),vec3(.52,.50,.50),gWet);
      if(vW.y<0.){vec2 wp=(texture2D(nrmT,vW.xz*.11+t*.02).xy-.5)*.12;float ca=min(texture2D(noise,vW.xz*.16+t*.018+wp).g,texture2D(noise,vW.xz*.13-t*.015-wp).a);col+=vec3(.55,.62,.45)*pow(1.-ca,7.)*smoothstep(0.,-.35,vW.y)*exp(vW.y*.55)*(1.-night)*clamp(sunDir.y*1.6,0.,1.)*.55;}
      diffuseColor.rgb=col;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.42,gWet*step(0.,vW.y));')
      .replace('#include <normal_fragment_maps>', `vec2 q=(texture2D(nrmT,vW.xz*.42).xy-.5)*.55+(texture2D(nrmT,vW.xz*1.3).xy-.5)*.35;vec2 q2=(texture2D(nrmT,vec2((vW.x-vW.z)*.62,vW.y)*.35).xy-.5)*.9+(texture2D(nrmT,vec2((vW.x-vW.z)*.62,vW.y)*.95).xy-.5)*.5;normal=normalize(normal+(viewMatrix*vec4(mix(vec3(q.x,0.,q.y)*.75,vec3(q2.x,q2.y,-q2.x)*1.5,gR),0.)).xyz);
      if(gP>0.){vec2 e=vec2(.03,0.);float k0=smoothstep(.02,.22,texture2D(noise,vW.xz*.17).g),kx=smoothstep(.02,.22,texture2D(noise,(vW.xz+e)*.17).g),kz=smoothstep(.02,.22,texture2D(noise,(vW.xz+e.yx)*.17).g);normal=normalize(normal-(viewMatrix*vec4(kx-k0,0.,kz-k0,0.)).xyz*.9*gP);}`);
  });
  groundMat.shadowSide = THREE.FrontSide; // sonst scheint die Sonne durch den Berg in die Hoehlen
  const sway = (mat, k, inst = true, ex = '') => lit(mat, s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal);vec3 geometryNormal=normal;'); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float sway;uniform float t;').replace('#include <begin_vertex>', `#include <begin_vertex>\n${inst ? 'vec3 o=instanceMatrix[3].xyz;' : 'vec3 o=modelMatrix[3].xyz;'}float wn=sin(t*1.5+o.x*.21+o.z*.17)+.45*sin(t*3.7+o.x*.9+position.x*2.);transformed.x+=sway*wn*${k.toFixed(3)};transformed.z+=sway*cos(t*1.2+o.z*.3+position.z*2.)*${(k * .7).toFixed(3)};${ex.replace('U0', '27.').replace('U1', '40.')}`); });
  /* Echte Oberflaechen: Maserung, Risse, Webung, Kratzer und Seilstraenge, mit kleinen Hoehenunterschieden im Licht */
  function detail(mat) {
    return lit(mat, s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 lp;varying vec4 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL=lp;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vL;uniform sampler2D noise;float dH,dR;').replace('#include <color_fragment>', `#include <color_fragment>
      dH=0.;dR=0.;float mk=floor(vL.w+.5);
      if(mk==1.){float q=vL.y+vL.z*.83;vec4 a=texture2D(noise,vec2(vL.x*.09,q*.9)),b=texture2D(noise,vec2(vL.x*.42,q*4.2));float k=texture2D(noise,vec2(vL.x*.21+.4,q*.55+.2)).r;
        float ring=.5+.5*sin(q*88.+a.r*17.+k*k*13.)*clamp(1.6-fwidth(q)*60.,0.,1.);float cr=smoothstep(.30,.16,texture2D(noise,vec2(vL.x*.12+.7,q*2.1)).r);float kn=smoothstep(.80,.9,texture2D(noise,vec2(vL.x*.33+.1,q*.9+.6)).r);
        float g=.62+.30*ring+.42*b.b;vec3 grey=vec3(dot(diffuseColor.rgb,vec3(.36,.40,.24)));diffuseColor.rgb=mix(diffuseColor.rgb,grey*1.12,.30*a.b)*g;diffuseColor.rgb*=1.-.62*cr;diffuseColor.rgb*=1.-.5*kn;dH=ring*.0011+b.b*.0022-cr*.0055-kn*.001;dR=.1-ring*.12;}
      else if(mk==2.){float wf=clamp(1.5-fwidth(vL.x+vL.y+vL.z)*260.,0.,1.)*.5,u=sin(vL.x*420.)*wf+.5,v=sin((vL.y+vL.z)*420.)*wf+.5;float f=texture2D(noise,vec2(vL.x*.35,(vL.y+vL.z)*.35)).r,st=texture2D(noise,vec2(vL.x*.12+.3,(vL.y+vL.z)*.17)).r;diffuseColor.rgb*=.80+.10*(u+v)+.22*(f-.5)-.16*smoothstep(.55,.8,st);dH=(u+v)*.0004+f*.012;}
      else if(mk==3.){vec4 a=texture2D(noise,vL.xy*.7+vL.z*.31),b=texture2D(noise,vec2(vL.x*3.1,vL.y*.6+vL.z*2.));float ru=smoothstep(.62,.80,a.r+b.b*.16);diffuseColor.rgb=mix(diffuseColor.rgb*(.86+.26*b.b),vec3(.21,.075,.025)*(.6+.8*b.b),ru*.85);dR=ru*.5+b.b*.12-.05;dH=ru*.0018+b.b*.0006;}
      else if(mk==4.){float w=sin((vL.x*1.6+atan(vL.z,vL.y)*.045)*150.)*clamp(1.6-fwidth(vL.x)*110.,0.,1.),f=texture2D(noise,vec2(vL.x*2.7,vL.y*9.)).b;diffuseColor.rgb*=.66+.28*(w*.5+.5)+.24*f;dH=w*.0035+f*.001;dR=.15;}
      else if(mk==5.){vec4 a=texture2D(noise,vL.xz*.24+vL.y*.17),b=texture2D(noise,vL.xy*1.4+vL.z);diffuseColor.rgb*=.80+.28*a.r+.12*b.b;dH=b.b*.002+a.r*.004;}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+dR,.12,1.);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if(vL.w>.5){vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1)*faceDirection;vec3 gr=sign(dt)*(dFdx(dH)*r1+dFdy(dH)*r2);normal=normalize(abs(dt)*normal-gr*smoothstep(26.,5.,length(vViewPosition)));}`);
    }, 'detail');
  }
  const vc = (o = {}) => new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: .85 }, o));
  const M = { prop: detail(vc()), rock: vc({ roughness: .95 }), leaf: sway(vc({ side: THREE.DoubleSide, roughness: .75 }), .055), grass: sway(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), .16, true, 'float gd=length((viewMatrix*vec4(o,1.)).xyz);transformed*=1.-smoothstep(U0,U1,gd);') };

  function add(m, cast = true, recv = true) { m.castShadow = cast; m.receiveShadow = recv; root.add(m); return m; }
  const shell = (g, c, r) => { const s = new THREE.BufferGeometry(); for (const k in g.attributes) s.setAttribute(k, g.attributes[k]); if (g.index) s.setIndex(g.index); s.boundingSphere = new THREE.Sphere(c, r); return s; };
  // Viele Kopien, nach Feldern sortiert: was nicht im Bild ist, wird nicht gezeichnet. far: einfaches Modell ab o.lod Metern, max: ab hier gar nicht
  function inst(g, mat, list, cast = true, recv = true, q = {}) { // list: [x,y,z,ry,s,rx,rz,sy,color]
    if (!list.length) return null; const W = q.sec || 76, G = new Map(), o = new THREE.Object3D(); o.rotation.order = 'YXZ'; for (const p of list) { const k = Math.floor(p[0] / W) + '/' + Math.floor(p[2] / W); G.has(k) ? G.get(k).push(p) : G.set(k, [p]); } if (!g.boundingSphere) g.computeBoundingSphere(); const br = g.boundingSphere.radius + g.boundingSphere.center.length();
    for (const L of G.values()) { const c = new THREE.Vector3(); L.forEach(p => c.add(o.position.set(p[0], p[1], p[2]))); c.multiplyScalar(1 / L.length); let r = 0; L.forEach(p => r = Math.max(r, c.distanceTo(o.position.set(p[0], p[1], p[2])) + br * (p[4] || 1) * Math.max(1, p[7] || 1))); const mk = (gg, mt, cs) => { const m = new THREE.InstancedMesh(shell(gg, c, r), mt, L.length); L.forEach((p, i) => { o.position.set(p[0], p[1], p[2]); o.rotation.set(p[5] || 0, p[3] || 0, p[6] || 0); const s = p[4] || 1; o.scale.set(s, s * (p[7] || 1), s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); if (p[8]) m.setColorAt(i, p[8]); }); m.frustumCulled = true; return add(m, cs, recv); };
      const s = { m: mk(g, mat, cast), far: q.far ? mk(q.far, q.farMat || mat, false) : null, x: c.x, z: c.z, r: r * .7, lod: q.lod || 80, max: q.max || 0 }; if (s.far || s.max) cur.sects.push(s); }
  }
  const col = (x, z, r, top, stand) => { const t = top === undefined ? 99 : top, c = { x, z, r, top: t, base: Math.min(t - 4, height(x, z) - 2), stand: !!stand }; colliders.push(c); return c; };
  function sign(text, w, h, bg, fg, px = 110) { const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * h / w); const g = c.getContext('2d'); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); } g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; const L = text.split('\n'); g.font = `700 ${px}px Bahnschrift, "DIN Alternate", "Arial Narrow", sans-serif`; L.forEach((s, i) => g.fillText(s, 512, c.height / 2 + (i - (L.length - 1) / 2) * px * 1.12 + px * .05)); const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, transparent: !bg, roughness: .9 })); m.receiveShadow = true; return m; }
  const wood = lin(.30, .165, .075), woodL = lin(.47, .29, .14), woodD = lin(.15, .08, .038);

  let plantCache = null; // Pflanzenmodelle einmal bauen und auf jeder Insel wieder benutzen
  // Laub: Bild mit weichem Rand, Licht scheint durch die Blaetter, ganz nah an der Kamera werden sie durchsichtig
  const laub = (inst = true) => { const m = new THREE.MeshStandardMaterial({ map: Baum.tex(), alphaTest: .5, side: THREE.DoubleSide, roughness: .74, vertexColors: true }); m.alphaToCoverage = true; return lit(m, s => { s.uniforms.plD = U.plD;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float sway;uniform float t;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 o=${inst ? 'instanceMatrix' : 'modelMatrix'}[3].xyz;float wn=sin(t*1.5+o.x*.21+o.z*.17)+.45*sin(t*3.7+o.x*.9+position.x*2.);transformed.x+=sway*wn*.055;transformed.z+=sway*cos(t*1.2+o.z*.3+position.z*2.)*.038;transformed.y+=sway*sin(t*2.6+position.x*3.+position.z*2.+o.x)*.012;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float night,plD;uniform vec3 sunDir;').replace('#include <map_fragment>', 'vec4 tc=vUv.x>3.?vec4(1.):texture2D(map,vUv);diffuseColor*=tc;')
      .replace('#include <alphatest_fragment>', 'vec2 dx=dFdx(vUv)*512.,dy=dFdy(vUv)*512.;float mip=max(0.,.5*log2(max(max(dot(dx,dx),dot(dy,dy)),1e-6)));float al=diffuseColor.a*(1.+mip*.24);al=clamp((al-.5)/max(fwidth(al),1e-4)+.5,0.,1.);float fd=smoothstep(.5,2.2,length(vViewPosition));if(plD>0.)fd*=mix(smoothstep(.16,.50,length(vViewPosition.xy)/vViewPosition.z),1.,smoothstep(plD-1.2,plD+.2,vViewPosition.z));if(fd<.99)al*=clamp(fd*1.25-.25*fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))),0.,1.);if(al<.06)discard;diffuseColor.a=1.;')
      .replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal);vec3 geometryNormal=normal;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS>0
      {vec3 sv=normalize((viewMatrix*vec4(sunDir,0.)).xyz),vd=-normalize(vViewPosition);float bk=max(0.,dot(-normal,sv))*.10+pow(max(0.,dot(vd,sv)),4.)*.30;reflectedLight.directSpecular*=.12;reflectedLight.indirectSpecular*=.15;reflectedLight.indirectDiffuse*=1.35;reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.05,1.1,.5)*directionalLights[0].color*bk*(1.-night);}
      #endif`).replace('#include <output_fragment>', 'gl_FragColor=vec4(outgoingLight,al);'); }, 'laub' + inst); }; let laub1 = null;
  // Rinde: wie Holz, aber ein Stamm genau zwischen Kamera und Figur wird durchsichtig
  const rinde = () => { const m = detail(vc()), f = m.onBeforeCompile; m.customProgramCacheKey = () => 'rinde'; m.onBeforeCompile = s => { f(s); s.uniforms.plD = U.plD; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float plD;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif(plD>0.){float k=mix(smoothstep(.10,.30,length(vViewPosition.xy)/vViewPosition.z),1.,smoothstep(plD-.9,plD-.3,vViewPosition.z));if(k<.99&&max(k,.16)<fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))))discard;}'); }; return m; };
  function buildPlants(r) {
    const G1 = lin(.036, .150, .018), G2 = lin(.200, .43, .040), P1 = lin(.045, .15, .022), P2g = lin(.27, .46, .06); if (!M.tree) { M.tree = laub(); M.bark = rinde(); }
    const kinds = plantCache || (plantCache = { palm: [0, 1, 2].map(v => { const lean = .5 + v * .55, h = 5 + v * .7; return Baum.palm(v, lean, h, [[0, -.4, 0], [lean * .15, h * .3, 0], [lean * .5, h * .65, 0], [lean, h, 0]], P1, P2g); }), tree: [0, 1, 2, 3].map(k => Baum.tree(k, G1, G2)), bush: [0, 1].map(v => Baum.bush(v, G1, G2)), farn: Baum.farn(lin(.035, .14, .02), lin(.17, .40, .05)) });
    const palms = [[], [], []]; cur.palms = []; let guard = 0; const near = new Map(), key = (x, z) => Math.floor(x / 6) + '/' + Math.floor(z / 6), dense = (x, z, d) => { const i = Math.floor(x / 6), j = Math.floor(z / 6); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const p of near.get((i + a) + '/' + (j + b)) || []) if (Math.hypot(p[0] - x, p[1] - z) < d) return true; return false; }, mark = (x, z) => { const k = key(x, z); near.has(k) ? near.get(k).push([x, z]) : near.set(k, [[x, z]]); };
    while (cur.palms.length < isl.palms && guard++ < 9000) { const lk = cur.lake && r() < .13, th = r() * TAU, [x, z] = lk ? [cur.lake[0] + Math.cos(th) * cur.lake[2] * (1.05 + r() * .4), cur.lake[1] + Math.sin(th) * cur.lake[2] * (1.05 + r() * .4)] : at(th, 5.5 + r() * r() * 26); if (!free(x, z, 2.4) || height(x, z) < .5 || rockAt(x, z) > .3 || dense(x, z, 3)) continue; mark(x, z); const s = .85 + r() * .45, v = Math.floor(r() * 3), ry = Math.atan2(-Math.sin(th), Math.cos(th)) + (r() - .5) * 1.4; palms[v].push([x, height(x, z), z, ry, s]); cur.palms.push({ x, z, y: height(x, z), h: (5 + v * .7) * s, dx: Math.cos(ry) * (.5 + v * .55) * s, dz: -Math.sin(ry) * (.5 + v * .55) * s, t: 0 }); col(x, z, .32 * s); }
    palms.forEach((l, v) => { const k = kinds.palm[v]; inst(k.wood, M.bark, l, true, true, { lod: 70, max: 74 }); inst(k.leaf, M.tree, l, true, true, { lod: 70, far: k.far }); });
    const trees = [[], [], [], []], sort = () => { const q = r(); return q < .38 ? 0 : q < .66 ? 1 : q < .87 ? 2 : 3; }; let tn = 0; guard = 0; while (tn < isl.trees && guard++ < 20000) { const a = r() * TAU, q = Math.sqrt(r()) * isl.R * .92, x = Math.cos(a) * q, z = Math.sin(a) * q; if (shoreD(x, z) < 14 || Math.sin(x * .034 + 1) * Math.sin(z * .031 + isl.R) + r() * .9 < .3) continue; if (!free(x, z, 3) || height(x, z) < .7 || rockAt(x, z) > .25 || dense(x, z, 4) || cur.caves.some(c => Math.hypot(c.M[0] + c.u[0] * 6 - x, c.M[1] + c.u[1] * 6 - z) < 11)) continue; mark(x, z); const s = .95 + r() * .75; tn++; trees[sort()].push([x, height(x, z) - .1, z, r() * TAU, s]); col(x, z, .3 * s); cur.trees.push([x, z]); }
    if (isl.port) for (const [x, z, s] of [[-31, 26, 1.3], [31, 27, 1.4], [-46, 30, 1.2], [44, 24, 1.3], [-12, 41, 1.5], [6, 44, 1.6], [25, 42, 1.4], [-27, 42, 1.5], [-54, 14, 1.1], [55, 8, 1.2], [38, 38, 1.5], [-40, 44, 1.3], [16, 50, 1.4], [-4, 52, 1.3]]) { trees[[0, 1, 0, 3, 2, 1, 0][tn++ % 7]].push([x, height(x, z) - .1, z, x, s]); col(x, z, .3 * s); cur.trees.push([x, z]); }
    trees.forEach((l, v) => { const k = kinds.tree[v]; inst(k.wood, M.bark, l, true, true, { lod: 62, max: 66 }); inst(k.leaf, M.tree, l, true, true, { lod: 62, far: k.far }); });
    const bush = [[], []], BL = isl.port ? 60 : 680; for (let i = 0; i < BL; i++) { const a = r() * TAU, q = Math.sqrt(r()) * isl.R * .95, x = Math.cos(a) * q, z = Math.sin(a) * q; if (isl.port ? paved(x, z) > 0 || shoreD(x, z) < 6 : shoreD(x, z) < 10 || !free(x, z, 1.6) || height(x, z) < .6 || rockAt(x, z) > .4) continue; bush[i % 3 ? 0 : 1].push([x, height(x, z) + .02, z, r() * TAU, .75 + r() * .85, 0, 0, .85 + r() * .3]); } bush.forEach((q, v) => inst(kinds.bush[v][0], M.tree, q, true, true, { lod: 44, far: kinds.bush[v][1] }));
    { const fa = []; for (let i = 0; i < (isl.port ? 40 : 1500) && fa.length < 620; i++) { let x, z; if (i % 2 && cur.trees && cur.trees.length) { const t = cur.trees[Math.floor(r() * cur.trees.length)], a = r() * TAU, q = .8 + r() * 2.6; x = t[0] + Math.cos(a) * q; z = t[1] + Math.sin(a) * q; } else { const a = r() * TAU, q = Math.sqrt(r()) * isl.R * .94; x = Math.cos(a) * q; z = Math.sin(a) * q; } if (grassAt(x, z) < .55 || rockAt(x, z) > .35 || !free(x, z, .9) || isl.port && paved(x, z) > 0) continue; fa.push([x, height(x, z), z, r() * TAU, .7 + r() * .75]); } inst(kinds.farn, M.leaf, fa, false, true, { max: 52, sec: 48 }); }
    { const fl = [], cA = new THREE.Color(); for (let i = 0; i < 1500 && fl.length < 750; i++) { const a = r() * TAU, k = Math.sqrt(r()) * isl.R, x = Math.cos(a) * k, z = Math.sin(a) * k; if (grassAt(x, z) < .6 || rockAt(x, z) > .3 || Math.sin(x * .09) * Math.sin(z * .083 + 2) + r() * .8 < .25) continue; fl.push([x, height(x, z), z, r() * TAU, .8 + r() * .7, 0, 0, 1, cA.clone().set([0xffffff, 0xffd84a, 0xff7aa8, 0xff8a3c][Math.floor(r() * 4)])]); }
      const pet = []; for (let i = 0; i < 6; i++) pet.push({ g: Geo.sph(.045, 6, 4), c: lin(1, 1, 1), p: [Math.cos(i * 1.047) * .062, .3, Math.sin(i * 1.047) * .062], s: [1, .35, 1], sway: .5 }); pet.push({ g: Geo.sph(.034, 6, 4), c: lin(.9, .55, .05), p: [0, .315, 0], sway: .5 }, { g: Geo.cyl(.008, .008, .3, 4), c: lin(.12, .3, .04), p: [0, .15, 0], sway: .2 }); inst(Geo.merge(pet), M.grass, fl, false, true, { max: 46 }); }
  }
  /* Gras waechst nur rund um die Kamera, in Feldern von 12 Metern. Jedes Feld sieht immer gleich aus */
  const blade = (() => { const P = [], Nn = [], C = [], S = [], q = rng(5); for (let i = 0; i < 6; i++) { const a = i * 1.05 + q(), h = .15 + q() * .17, w = .019, ox = Math.cos(a) * .07, oz = Math.sin(a) * .07, lx = Math.cos(a) * .13, lz = Math.sin(a) * .13, bx = -Math.sin(a) * w, bz = Math.cos(a) * w, mid = [ox + lx * .4, h * .6, oz + lz * .4], tip = [ox + lx, h, oz + lz]; const L = [[ox - bx, 0, oz - bz], [ox + bx, 0, oz + bz], [mid[0] + bx * .7, mid[1], mid[2] + bz * .7], [mid[0] - bx * .7, mid[1], mid[2] - bz * .7], tip]; for (const k of [0, 1, 2, 0, 2, 3, 3, 2, 4]) { P.push(...L[k]); Nn.push(0, 1, 0); const f = L[k][1] / h; C.push(lerp(.075, .25, f), lerp(.20, .44, f), lerp(.022, .055, f)); S.push(f * f); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('sway', new THREE.Float32BufferAttribute(S, 1)); return g; })();
  const TL = 12, GN = 760, turf = new Map(), spare = []; const gO = new THREE.Object3D(), gC = new THREE.Color();
  function turfClear() { for (const t of turf.values()) { t.visible = false; spare.push(t); } turf.clear(); }
  function sow(i, j) { const cx = (i + .5) * TL, cz = (j + .5) * TL; let m = spare.pop(); if (!m) { m = new THREE.InstancedMesh(shell(blade, new THREE.Vector3(), 1), M.grass, GN); m.setColorAt(0, gC); m.receiveShadow = true; m.castShadow = false; m.frustumCulled = true; scene.add(m); }
    let n = 0; if (shoreD(cx, cz) > 0) { const r = rng(((i + 500) * 1009 + j + 500) % 1e6 + isl.R); for (let q = 0; q < GN; q++) { const x = (i + r()) * TL, z = (j + r()) * TL, a = r(), b = r(), c = r(), d = r(), gr = grassAt(x, z); if (gr < .45 + a * .4 || rockAt(x, z) > .4 || cur.flat.some(f => Math.hypot(f[0] - x, f[1] - z) < f[2] * .5) || cur.caves.some(c => Math.hypot(c.M[0] - x, c.M[1] - z) < 3.4 || caveD(c, x, z) < .5 && height(x, z) < caveTop(c, x, z) + .4)) continue; const v = .75 + .5 * (.5 + .5 * Math.sin(x * .21 + 2) * Math.sin(z * .19)), s = .8 + b * .8; gO.position.set(x, height(x, z) - .02, z); gO.rotation.set(0, c * TAU, 0); gO.scale.set(s, s * (.8 + d * .5), s); gO.updateMatrix(); m.setMatrixAt(n, gO.matrix); m.setColorAt(n, gC.setRGB(v, v, v * .9)); n++; } }
    m.count = n; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; m.geometry.boundingSphere.center.set(cx, height(cx, cz), cz); m.geometry.boundingSphere.radius = 14; m.visible = n > 0; turf.set(i + '/' + j, m); }
  function tickTurf(p) { const R = api.quality ? 37 : 17, ci = Math.floor(p.x / TL), cj = Math.floor(p.z / TL), w = Math.ceil(R / TL); let n = 0; for (const [k, m] of turf) { const [i, j] = k.split('/').map(Number); if (Math.hypot((i + .5) * TL - p.x, (j + .5) * TL - p.z) > R + 16) { turf.delete(k); m.visible = false; spare.push(m); } } const L = []; for (let i = ci - w; i <= ci + w; i++) for (let j = cj - w; j <= cj + w; j++) { const d = Math.hypot((i + .5) * TL - p.x, (j + .5) * TL - p.z); if (d < R + 7 && !turf.has(i + '/' + j)) L.push([d, i, j]); } L.sort((a, b) => a[0] - b[0]); for (const l of L) { sow(l[1], l[2]); if (++n >= (L.length > 16 ? 9 : 2)) break; } }
  const rockAt = (x, z) => { const s = Math.hypot(height(x + .7, z) - height(x - .7, z), height(x, z + .7) - height(x, z - .7)) / 1.4; return sstep(.6, .92, s); };
  const free = (x, z, r) => cur.flat.every(f => Math.hypot(f[0] - x, f[1] - z) > f[2] * .75 + r) && pathD(x, z) > r * .55 + .6 && Math.hypot(x - cur.top[0], z - cur.top[1]) > 3.5 + r && cur.caves.every(c => Math.hypot(x - c.M[0], z - c.M[1]) > 7.5 + r);

  function buildRocks(r) {
    const gs = [1, 2, 3, 4].map(i => Geo.rock([1, .72, .86], i * 17)), lo = [1, 2, 3, 4].map(i => Geo.rock([1, .72, .86], i * 17, 1)), L = [[], [], [], []], K = [[], [], [], []];
    const put = (x, z, s, sink) => { const y = height(x, z), k = Math.floor(r() * 4); (s > .75 ? L : K)[k].push([x, y - s * sink, z, r() * TAU, s]); if (s > .42) col(x, z, s * .8, y + s * (.62 - sink), s < 1.7); };
    if (isl.port) { for (let i = 0; i < 60; i++) { const s = i % 2 ? 1 : -1, x = s * (40 + r() * 26), z = quay(x) + 2 - r() * 9; put(x, z, .5 + r() * r() * 2.6, .2); } for (const [x, z, s] of [[-66, -46, 4], [63, -48, 4.6], [70, -40, 3.4], [-72, -38, 3.2]]) put(x, z, s, -.2); }
    else { for (let i = 0; i < isl.R * .62; i++) { const [x, z] = at(r() * TAU, 3 - r() * 13); if (free(x, z, 3)) put(x, z, .25 + r() * r() * 1.9, .15); }
      for (let i = 0; i < isl.R * .55; i++) { const a = r() * TAU, q = Math.sqrt(r()) * isl.R * .85, x = Math.cos(a) * q, z = Math.sin(a) * q; if (free(x, z, 2)) put(x, z, .2 + r() * r() * 1.5, .22); }
      for (const q of cur.mesa) for (let i = 0; i < 22; i++) { const a = q.g + Math.PI + (r() - .5) * 4, d = mr(q, a) + 3 + r() * 7, x = q.x + Math.cos(a) * d, z = q.z + Math.sin(a) * d; if (free(x, z, 1.5)) put(x, z, .5 + r() * r() * 2.4, .25); } // Geroell unter der Steilwand
      for (let i = 0; i < 13; i++) { const [x, z] = at(cur.yardTh + .7 + i * .40 + r() * .25, -13 - r() * 12); put(x, z, 2.4 + r() * 3.4, -.32); } }
    L.forEach((l, i) => inst(gs[i], M.rock, l, true, true, { lod: 60, far: lo[i] })); K.forEach((l, i) => inst(lo[i], M.rock, l, true, true, { max: 110 }));
    const star = []; for (let i = 0; i < 5; i++) star.push({ g: Geo.cyl(.004, .028, .11, 6), c: lin(.80, .20, .08), p: [Math.cos(i * 1.257) * .055, .012, Math.sin(i * 1.257) * .055], r: [Math.PI / 2, 0, 0], m: null }); const sg = Geo.merge(star.map((s, i) => ({ g: s.g, c: s.c, m: new THREE.Matrix4().makeRotationY(-i * 1.257).multiply(new THREE.Matrix4().makeTranslation(.055, .012, 0)).multiply(new THREE.Matrix4().makeRotationZ(-Math.PI / 2)) }))), shl = Geo.merge([{ g: Geo.sph(.06, 10, 7), c: lin(.85, .70, .58), s: [1, .45, .85] }, { g: Geo.sph(.03, 8, 6), c: lin(.80, .5, .4), p: [-.05, .01, 0], s: [1, .6, 1] }]);
    const a = [], b = []; if (!isl.port) for (let i = 0; i < 280; i++) { const [x, z] = at(r() * TAU, .8 + r() * 5); (i % 4 ? b : a).push([x, height(x, z) + .012, z, r() * TAU, .8 + r() * .9]); } inst(sg, M.prop, a, false, true, { max: 40 }); inst(shl, M.prop, b, false, true, { max: 40 });
  }
  function buildRing() { const [x, z] = cur.ring, y = cur.flat[6][3], L = []; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + .2, h = 1.7 + (i * 7 % 5) * .28, X = x + Math.cos(a) * 5.2, Z = z + Math.sin(a) * 5.2; L.push({ g: Geo.rock([.52, h, .34], 60 + i, 2), p: [X, y + h * .42, Z], r: [Math.sin(i * 3) * .1, -a, Math.cos(i * 5) * .1] }); col(X, Z, .55, y + h * 1.25); } L.push({ g: Geo.rock([1.5, .4, 1.1], 77, 2), p: [x, y + .12, z] }); col(x, z, 1.1, y + .42, true); add(new THREE.Mesh(Geo.merge(L), M.rock)); }

  function buildStall(xmas) {
    const [x, z] = cur.stall, y = cur.flat[1][3], g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = Math.PI / 2 - cur.stallTh; root.add(g); // Vorderseite zeigt zum Meer
    const p = [], W2 = 1.75, D = .72; for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push({ g: Geo.cyl(.055, .065, 2.45, 9), c: woodD, p: [sx * W2, 1.2, sz * D], vary: .12 });
    for (let i = 0; i < 6; i++) p.push({ g: Geo.rbox(3.5, .155, .05, .015), c: i % 2 ? wood : wood.clone().multiplyScalar(1.18), p: [0, .12 + i * .16, D], vary: .1 }); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) p.push({ g: Geo.rbox(.05, .155, 1.4, .015), c: wood, p: [s * W2, .12 + i * .16, 0], vary: .1 });
    for (let i = 0; i < 4; i++) p.push({ g: Geo.rbox(3.78, .055, .2, .02), c: woodL, p: [0, 1.09, D - .2 + i * .19], vary: .1 });
    for (let i = 0; i < 5; i++) p.push({ g: Geo.cyl(.065, .065, .03 + i % 3 * .035, 14), c: lin(.85, .52, .08), p: [-1.25 + i * .17, 1.13 + (i % 3) * .017, D + .05 - (i % 2) * .16] });
    p.push({ g: Geo.lathe([[0, 0], [.1, 0], [.11, .16], [.09, .18], [0, .18]]), c: lin(.12, .20, .32), p: [.95, 1.12, D] }, { g: Geo.cyl(.045, .06, .5, 12), c: lin(.55, .36, .08), p: [.35, 1.19, D + .02], r: [0, .3, Math.PI / 2] }, { g: Geo.rbox(.62, .5, .5, .03), c: wood, p: [2.15, .25, .3], vary: .12 }, { g: Geo.rbox(.5, .42, .45, .03), c: woodL, p: [2.15, .71, .28], r: [0, .2, 0], vary: .12 });
    const A = new THREE.Color().setRGB(.55, .035, .025), B = lin(.80, .74, .62), n = 9, tw = 4.1; // Markise mit Zacken
    for (let i = 0; i < n; i++) { const w = tw / n, cx = -tw / 2 + w * (i + .5), c = i % 2 ? A : B, q = (v => { const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); gg.computeVertexNormals(); return gg; }); const l = cx - w / 2, r = cx + w / 2, y0 = 2.85, y1 = 2.25, zb = -.95, zf = 1.35, ym = 2.56, zm = .3; p.push({ g: q([l, y0, zb, l, ym, zm, r, ym, zm, l, y0, zb, r, ym, zm, r, y0, zb, l, ym, zm, l, y1, zf, r, y1, zf, l, ym, zm, r, y1, zf, r, ym, zm, l, y1, zf, cx, y1 - .36, zf + .02, r, y1, zf]), c, k: 2 }, { g: q([l, y0 - .02, zb, r, ym - .02, zm, l, ym - .02, zm, l, y0 - .02, zb, r, y0 - .02, zb, r, ym - .02, zm, l, ym - .02, zm, r, y1 - .02, zf, l, y1 - .02, zf, l, ym - .02, zm, r, ym - .02, zm, r, y1 - .02, zf, l, y1, zf - .01, r, y1, zf - .01, cx, y1 - .36, zf + .01]), c: c.clone().multiplyScalar(.75) }); }
    const m = new THREE.Mesh(Geo.merge(p), M.prop); m.castShadow = m.receiveShadow = true; g.add(m);
    const s = sign('TAUSCHSTAND', 3.4, .5, null, '#3b352c', 150); s.position.set(0, 2.425, .87); s.rotation.x = -Math.atan2(1.05, .31) + .012; s.position.y += .03; s.position.z += .01; g.add(s);
    const lan = lantern(); lan.position.set(-1.6, 2.02, 1.12); g.add(lan); cur.lamps.push(lan); glow(lan, 0xffa24a, 1.5, 11, 'n');
    for (let i = -2; i <= 2; i++) { const o = new THREE.Vector3(i * .85, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), g.rotation.y); col(x + o.x, z + o.z, .85, y + 1.1); }
    if (xmas) { // Tannenbaum und Geschenke
      const t = [{ g: Geo.cyl(.07, .1, .5, 8), c: woodD, p: [0, .25, 0] }]; t.push({ g: Baum.tanne(2.25, .86, 5), p: [0, .1, 0] }); for (let i = 0; i < 22; i++) { const h = i / 22, a = i * 2.4, rr = .80 - h * .62; t.push({ g: Geo.sph(.052, 9, 7), c: [lin(.75, .03, .03), lin(.9, .55, .06), lin(.08, .25, .7)][i % 3], p: [Math.cos(a) * rr, .55 + h * 1.55, Math.sin(a) * rr] }); }
      const st = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + Math.PI / 2, q = i % 2 ? .07 : .17; st[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } t.push({ g: new THREE.ExtrudeGeometry(st, { depth: .04, bevelEnabled: false }), c: lin(1, .7, .1), p: [0, 2.42, -.02] });
      const tm = new THREE.Mesh(Geo.merge(t.map(o => o.g.attributes.sway ? { ...o, c: undefined } : o)), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, side: THREE.DoubleSide })); tm.position.set(-2.75, 0, .5); tm.castShadow = tm.receiveShadow = true; g.add(tm); const o = new THREE.Vector3(-2.75, 0, .5).applyAxisAngle(new THREE.Vector3(0, 1, 0), g.rotation.y); col(x + o.x, z + o.z, .5);
      [[-2.1, .95, .15, 0], [-3.3, 1, .19, 1], [-2.7, 1.35, .13, 2]].forEach(q => { const b = Models.gift(q[3]); b.scale.setScalar(q[2] / .16); b.position.set(q[0], 0, q[1]); b.rotation.y = q[0]; g.add(b); });
    }
    cur.stallG = g;
  }
  function lantern() { const g = new THREE.Group(), b = new THREE.Mesh(Geo.merge([{ g: Geo.cyl(.075, .085, .03, 10), c: lin(.06, .06, .06), p: [0, -.13, 0] }, { g: Geo.cyl(.03, .09, .06, 10), c: lin(.06, .06, .06), p: [0, .14, 0] }, { g: new THREE.TorusGeometry(.05, .008, 5, 12), c: lin(.06, .06, .06), p: [0, .2, 0] }]), M.prop), f = new THREE.Mesh(Geo.cyl(.055, .065, .24, 10), new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffa040, emissiveIntensity: 0 })); g.add(b, f); g.userData = { f }; return g; }

  function buildYard() {
    const [x, z] = cur.yard, y = cur.flat[0][3], g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = Math.PI / 2 - cur.yardTh; root.add(g); cur.yardG = g; const p = [];
    for (const s of [-1, 1]) p.push({ g: Geo.tube([[s * .95, .1, -2.2], [s * .97, .08, 2], [s * .98, -.42, 5], [s * .98, -1.35, 8.6]], .11, 10, 8), c: wood, vary: .15 }); for (let i = 0; i < 4; i++) p.push({ g: Geo.cyl(.12, .12, 2.7, 9), c: woodD, p: [0, .07, -1.8 + i * 1.3], r: [0, 0, Math.PI / 2], vary: .12 });
    p.push({ g: Geo.cyl(.05, .07, 4.6, 8), c: woodL, p: [-2.9, 2.2, -1.6], vary: .1 }, { g: Geo.cyl(.05, .05, 1.35, 8), c: woodD, p: [2.4, .6, -2] }, { g: Geo.cyl(.05, .05, 1.35, 8), c: woodD, p: [3.5, .6, -2] }, { g: Geo.rbox(1.45, .72, .06, .02), c: wood, p: [2.95, 1.05, -1.96], vary: .1 });
    const m = new THREE.Mesh(Geo.merge(p), M.prop); m.castShadow = m.receiveShadow = true; g.add(m); const s = sign('WERFT', 1.35, .62, null, '#f3e3c0', 330); s.position.set(2.95, 1.05, -1.92); g.add(s);
    const fg = new THREE.PlaneGeometry(1.25, .72, 12, 4); fg.translate(.625, 0, 0); const fl = new THREE.Mesh(fg, lit(new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: .8 }), s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float t;varying vec2 vF;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvF=uv;transformed.z+=sin(position.x*4.5-t*5.)*.11*position.x;transformed.y+=sin(position.x*3.-t*3.5)*.03*position.x;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vF;').replace('#include <color_fragment>', 'float q=step(.5,fract((floor(vF.x*5.)+floor(vF.y*2.))*.5));diffuseColor.rgb=mix(vec3(.75,.05,.03),vec3(.90,.60,.07),q);'); })); fl.position.set(-2.88, 4.05, -1.6); fl.castShadow = true; g.add(fl);
    const w = (a, b, r, t) => { const o = new THREE.Vector3(a, 0, b).applyAxisAngle(new THREE.Vector3(0, 1, 0), g.rotation.y); return col(x + o.x, z + o.z, r, t); }; w(-2.9, -1.6, .15); w(2.4, -2, .15); w(3.5, -2, .15); w(2.95, -2, .3); cur.boatCol = [-1.35, 0, 1.35].map(b => { const c = w(0, b, 1.15, y + .3); c.stand = true; return c; });
  }
  function buildFire(x, z, y, camp) {
    const p = []; for (let i = 0; i < 9; i++) p.push({ g: Geo.rock([.17, .13, .15], 90 + i, 1), p: [Math.cos(i * .698) * .6, .05, Math.sin(i * .698) * .6] }); for (let i = 0; i < 5; i++) p.push({ g: Geo.cyl(.05, .065, .8, 7), c: woodD, p: [Math.cos(i * 1.257) * .17, .24, Math.sin(i * 1.257) * .17], r: [Math.sin(i * 1.257) * -.75, 0, Math.cos(i * 1.257) * .75], vary: .15 });
    for (const a of [.6, 2.7, 4.7]) { p.push({ g: Geo.cyl(.2, .22, 1.7, 11), c: wood, p: [Math.cos(a) * 1.9, .17, Math.sin(a) * 1.9], r: [0, -a, 0], m: new THREE.Matrix4().makeTranslation(Math.cos(a) * 1.9, .17, Math.sin(a) * 1.9).multiply(new THREE.Matrix4().makeRotationY(-a)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)), vary: .14 }); col(x + Math.cos(a) * 1.9, z + Math.sin(a) * 1.9, .42, y + .4, true); }
    const m = new THREE.Mesh(Geo.merge(p), M.prop); m.position.set(x, y, z); add(m);
    const fm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: U.t, noise: U.noise, on: { value: 0 } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;uniform float t,on;uniform sampler2D noise;void main(){float n=texture2D(noise,vec2(v.x*.35,v.y*.28-t*.42)).r;float x=abs(v.x-.5)*2.;float f=smoothstep(.0,.5,n*1.25-v.y*.85-x*x*.9+.25)*smoothstep(0.,.1,v.y);gl_FragColor=vec4(mix(vec3(1.6,.32,.03),vec3(2.2,1.35,.35),f)*f,f*on);}' }), fg = new THREE.Group(); for (let i = 0; i < 3; i++) { const q = new THREE.Mesh(new THREE.PlaneGeometry(.95, 1.35), fm); q.position.y = .72; q.rotation.y = i * 1.047; q.renderOrder = 6; fg.add(q); } fg.position.set(x, y, z); root.add(fg); glow([x, y + .9, z], 0xff8a3a, 2, 15, 'f'); col(x, z, .6, y + .3); if (camp) { // Rastplatz mit Zeltplane
      const a = Math.atan2(z, x), g = new THREE.Group(), q = []; g.position.set(x + Math.cos(a) * -3.4, y, z + Math.sin(a) * -3.4); g.rotation.y = -a + Math.PI / 2; for (const s of [-1, 1]) q.push({ g: Geo.cyl(.045, .055, 1.9, 7), c: woodD, p: [s * 1.25, .9, 0] }, { g: Geo.rbox(2.7, .025, 1.75, .01), c: camp > 1 ? lin(.05, .22, .42) : lin(.50, .10, .05), k: 2, p: [0, 1.28, s * .74], r: [s * .78, 0, 0] }); q.push({ g: Geo.cyl(.04, .04, 2.8, 7), c: wood, p: [0, 1.84, 0], r: [0, 0, Math.PI / 2] }, { g: Geo.rbox(1.9, .09, .8, .04), c: lin(.50, .42, .28), k: 2, p: [0, .06, 0] }, { g: Geo.rbox(.4, .14, .6, .05), c: lin(.62, .55, .42), k: 2, p: [-.7, .14, 0] }); const t = new THREE.Mesh(Geo.merge(q), M.prop); t.castShadow = t.receiveShadow = true; g.add(t); root.add(g); col(g.position.x, g.position.z, 1.1, y + 1.7); }
    return { x, z, y, fm, fg };
  }
  function buildWreck(r) { // Heck der Seestern
    const [x, z] = cur.wreck, g = new THREE.Group(); g.position.set(x, height(x, z) - .35, z); g.rotation.set(.12, -cur.wreckTh + .5, .28); const p = [], K = 7; for (let i = 0; i <= K; i++) { const u = i / K, w = 1.0 + .24 * Math.sin(.6 + u * 1.5), pts = []; for (let j = 0; j <= 8; j++) { const a = Math.PI * j / 8; pts.push([-Math.cos(a) * w, 1.5 - Math.sin(a) * 1.45, i * .62 - 2]); } if (i > 1 || i % 2) p.push({ g: Geo.tube(pts, .065, 12, 6), c: woodD, vary: .12 }); }
    const q = rng(4); for (let j = 1; j < 8; j++) for (const part of [0, 1]) { if (q() < .22) continue; const a = Math.PI * j / 8.2 + .02, w = 1.22, L = 1.5 + q() * 1.3; p.push({ g: Geo.rbox(.07, .33, L, .02), c: j > 5 || j < 3 ? lin(.34, .07, .05).multiplyScalar(.7 + q() * .5) : wood.clone().multiplyScalar(.7 + q() * .6), p: [-Math.cos(a) * w, 1.5 - Math.sin(a) * 1.42, part ? 1.1 : -.85], r: [0, (q() - .5) * .06, Math.PI + a], vary: .14 }); }
    p.push({ g: Geo.cyl(.09, .13, 4.2, 9), c: woodL, p: [.5, 2.6, .4], r: [.5, 0, -.45], vary: .12 }); const m = new THREE.Mesh(Geo.merge(p), M.prop); m.castShadow = m.receiveShadow = true; g.add(m); const s = sign('SEESTERN', 1.6, .3, null, '#f0dfba', 200); s.position.set(-1.33, 1.24, -.6); s.rotation.y = -Math.PI / 2; g.add(s); root.add(g); for (const o of [-1.4, 0, 1.4]) col(x + Math.sin(g.rotation.y) * o, z + Math.cos(g.rotation.y) * o, 1.2);
  }
  function buildLight() { // Leuchtturm auf dem Berg
    const [x, z] = cur.top, y = cur.flat[3][3], p = [], h = 6.2; for (let i = 0; i < 6; i++) { const a = 1.25 - i * .09, b = 1.25 - (i + 1) * .09; p.push({ g: Geo.cyl(b, a, h / 6, 22), c: i % 2 ? lin(.62, .05, .035) : lin(.80, .76, .68), k: 5, p: [0, h / 12 + i * h / 6 - .1, 0] }); }
    p.push({ g: Geo.cyl(1.05, .95, .16, 22), c: lin(.10, .10, .11), p: [0, h, 0] }, { g: Geo.cyl(.05, .72, .6, 18), c: lin(.55, .04, .03), p: [0, h + 1.35, 0] }, { g: Geo.sph(.09), c: lin(.8, .6, .2), p: [0, h + 1.7, 0] }, { g: Geo.rbox(.8, 1.35, .2, .03), c: woodD, p: [0, .6, 1.2], vary: .1 }, { g: Geo.rock([1.9, .55, 1.8], 12), p: [0, -.1, 0] }); for (let i = 0; i < 12; i++) p.push({ g: Geo.cyl(.018, .018, .42, 5), c: lin(.1, .1, .11), p: [Math.cos(i * .5236) * .98, h + .28, Math.sin(i * .5236) * .98] }); p.push({ g: new THREE.TorusGeometry(.98, .02, 5, 28), c: lin(.1, .1, .11), p: [0, h + .5, 0], r: [Math.PI / 2, 0, 0] });
    const m = new THREE.Mesh(Geo.merge(p), M.prop); m.position.set(x, y, z); m.rotation.y = Math.PI / 2 - cur.yardTh; add(m); const gl = new THREE.Mesh(Geo.cyl(.52, .52, .98, 18), new THREE.MeshStandardMaterial({ color: 0xcfe8ff, emissive: 0xffdc8a, emissiveIntensity: .2, roughness: .2 })); gl.position.set(x, y + h + .58, z); root.add(gl);
    const bm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { night: U.night }, vertexShader: 'varying float l;void main(){l=position.x/60.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float l;uniform float night;void main(){gl_FragColor=vec4(vec3(1.,.85,.5)*pow(1.-l,2.)*.20*night,1.);}' }), bg = new THREE.CylinderGeometry(4.2, .35, 60, 20, 1, true); bg.translate(0, 30, 0); bg.rotateZ(-Math.PI / 2); const beam = new THREE.Mesh(bg, bm); beam.position.copy(gl.position); beam.renderOrder = 7; root.add(beam); cur.beam = { beam, gl }; col(x, z, 1.75, y + 6); glow([x, y + 1.7, z + 1.9], 0xffa24a, 1.2, 9, 'n');
  }

  /* Wolken und Moewen */
  const clouds = (() => { const g = new THREE.Group(), r = rng(9), mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0xffffff, emissiveIntensity: .25, fog: false }); for (let i = 0; i < 16; i++) { const p = [], n = 16 + Math.floor(r() * 14), L = 14 + r() * 20; for (let k = 0; k < n; k++) { const u = r() * 2 - 1, q = (1 - u * u) * .8 + .2, R = (3.2 + r() * 5) * q + 1.2; p.push({ g: Geo.sph(1, 14, 10), c: lin(1, 1, 1), p: [u * L, R * .35 + r() * 8 * q * q, (r() - .5) * 13 * q], s: [R * 1.15, R * .92, R] }); } const cg = Geo.merge(p), cp = cg.attributes.position; for (let k = 0; k < cp.count; k++) { const y = cp.getY(k), w = 1 + .06 * Math.sin(cp.getX(k) * 1.1 + y) * Math.sin(cp.getZ(k) * 1.3); cp.setXYZ(k, cp.getX(k) * w, y < 0 ? y * .18 : y * w, cp.getZ(k) * w); } const m = new THREE.Mesh(cg, mat), a = r() * TAU, d = 250 + r() * 300; m.scale.setScalar(1.25 + r() * .8); m.position.set(Math.cos(a) * d, 75 + r() * 70, Math.sin(a) * d); m.rotation.y = r() * TAU; g.add(m); } g.userData.mat = mat; scene.add(g); return g; })();
  const gulls = (() => { const L = [], body = Geo.merge([{ g: Geo.sph(.16, 10, 8), c: lin(.85, .86, .88), s: [.75, .7, 2.1] }, { g: Geo.sph(.1, 9, 7), c: lin(.9, .9, .92), p: [0, .07, .34] }, { g: new THREE.ConeGeometry(.035, .14, 6), c: lin(.9, .45, .04), p: [0, .05, .47], r: [Math.PI / 2, 0, 0] }, { g: Geo.box(.16, .02, .22), c: lin(.7, .72, .75), p: [0, .02, -.38] }]); const wing = s => { const g = new THREE.BufferGeometry(), a = [[0, 0, .16], [s * .55, .03, .12], [s * 1.05, 0, -.10], [s * .5, .02, -.14], [0, 0, -.16]], P = []; for (const k of [0, 1, 4, 1, 3, 4, 1, 2, 3]) P.push(...a[k]); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); g.setAttribute('color', new THREE.Float32BufferAttribute(P.map((v, i) => { const x = Math.abs(P[i - i % 3]); return x > .9 ? .06 : .62; }), 3)); return g; }; const wm = vc({ side: THREE.DoubleSide }); for (let i = 0; i < 6; i++) { const o = new THREE.Group(), b = new THREE.Mesh(body, M.prop), l = new THREE.Mesh(wing(1), wm), r = new THREE.Mesh(wing(-1), wm); b.castShadow = l.castShadow = r.castShadow = true; o.add(b, l, r); o.userData = { l, r, a: i * 1.05, d: 16 + i * 5.5, h: 11 + i % 3 * 3.2, v: .16 + (i % 3) * .035 }; scene.add(o); L.push(o); } return L; })();

  /* Lichter: hoechstens fuenf brennen wirklich, immer die naechsten. {o oder p, c Farbe, i Staerke, d Reichweite, k: 'n' nur nachts} */
  const pool = Array.from({ length: 5 }, () => { const l = new THREE.PointLight(0xffa24a, 0, 12, 1.6); scene.add(l); return l; }), lv3 = new THREE.Vector3();
  const glow = (p, c, i, d, k) => { const g = { p: Array.isArray(p) ? new THREE.Vector3(...p) : null, o: Array.isArray(p) ? null : p, c: new THREE.Color(c), i, d, k, on: 1 }; cur.glows.push(g); return g; };
  function tickLights(f, n) { const L = []; for (const g of cur.glows) { if (!g.p) g.p = g.o.getWorldPosition(new THREE.Vector3()); const e = g.on * (g.k === 'n' ? Math.max(n, isl.port ? .75 : 0) : g.k === 'f' ? sstep(.1, .5, Math.max(n, isl.port ? .6 : 0)) : 1); if (e < .01) continue; const d = g.p.distanceTo(f); if (d < 46) L.push([d, g, e * sstep(46, 34, d)]); } L.sort((a, b) => a[0] - b[0]); pool.forEach((l, i) => { const q = L[i]; if (!q) { l.intensity = 0; return; } const g = q[1], w = L[5] ? sstep(0, 3, L[5][0] - q[0]) : 1; l.position.copy(g.p); l.color.copy(g.c); l.distance = g.d; l.intensity = g.i * q[2] * w * (g.k === 'n' ? 1 : 1 + .13 * Math.sin(time * 11 + i) + .09 * Math.sin(time * 17.3 + i * 2)); }); }

  /* Wege suchen sich ihren Bogen um Tafelberge und See */
  function route(a, b, own, seed = 1) { const n = 26, p = [], nx = -(b[1] - a[1]), nz = b[0] - a[0], nl = Math.hypot(nx, nz) || 1; for (let i = 0; i <= n; i++) { const u = i / n, w = Math.sin(u * 9 + seed) * Math.sin(u * Math.PI) * 5; p.push([lerp(a[0], b[0], u) + nx / nl * w, lerp(a[1], b[1], u) + nz / nl * w]); } const O = cur.mesa.filter(m => m !== own).map(m => [m.x, m.z, m.r + 9]); if (cur.lake) O.push([cur.lake[0], cur.lake[1], cur.lake[2] * 1.4 + 3]);
    for (let k = 0; k < 90; k++) for (let i = 1; i < n; i++) { const q = p[i]; q[0] = lerp(q[0], (p[i - 1][0] + p[i + 1][0]) / 2, .35); q[1] = lerp(q[1], (p[i - 1][1] + p[i + 1][1]) / 2, .35); for (const o of O) { const dx = q[0] - o[0], dz = q[1] - o[1], d = Math.hypot(dx, dz) || 1; if (d < o[2]) { q[0] = o[0] + dx / d * o[2]; q[1] = o[1] + dz / d * o[2]; } } const sd = shoreD(q[0], q[1]); if (sd < 7) { const r = Math.hypot(q[0], q[1]); q[0] *= (r - 7 + sd) / r; q[1] *= (r - 7 + sd) / r; } } return p; }

  let PD = null; const CH = 32, IDX = [];
  function chunkIndex() { if (IDX.length) return; const W = CH + 1; for (const s of [1, 2, 4]) { const I = []; for (let j = 0; j < CH; j += s) for (let i = 0; i < CH; i += s) { const a = j * W + i, b = a + s, c = a + W * s, d = c + s; I.push(a, c, b, b, c, d); } const e = [k => k, k => CH * W + k, k => k * W, k => k * W + CH]; e.forEach((f, q) => { const o = W * W + q * W; for (let k = 0; k < CH; k += s) { const a = f(k), b = f(k + s), c = o + k, d = o + k + s; I.push(a, b, c, b, d, c, a, c, b, b, c, d); } }); IDX.push(new THREE.BufferAttribute(new Uint16Array(I), 1)); } }
  function build(index, opt = {}) {
    isl = opt.port ? HAFEN : ISLANDS[index % ISLANDS.length]; const seed = opt.port ? 7 : 100 + index * 37, r = rng(seed); colliders.length = 0; turfClear(); chunkIndex();
    if (root) { scene.remove(root); root.traverse(o => { if (o.geometry) { if (o.name === 'boden') o.geometry.setIndex(null); o.geometry.dispose(); } }); } root = new THREE.Group(); scene.add(root);
    const Y = isl.yard, port = !!isl.port, pol = (a, f) => [Math.cos(a) * isl.R * f, Math.sin(a) * isl.R * f], hub = at(Y + .05, 24);
    cur = { port, yardTh: Y, yard: at(Y, 7.5), stallTh: Y + .075, stall: at(Y + .075, 12.5), fire: at(Y - .07, 13.5), wreckTh: Y - .17, wreck: at(Y - .17, 1.5), flat: [], hill: isl.hills.map(h => [...pol(h[0], h[1]), h[2], h[3]]), lake: isl.lake ? [...pol(isl.lake[0], isl.lake[1]), isl.lake[2]] : null, caves: [], mesa: [], lamps: [], glows: [], fires: [], sects: [], decks: [], walls: [], palms: [], trees: [], name: isl.name, text: isl.text, R: isl.R };
    if (port) { cur.stallTh = -Math.PI / 2; Object.assign(cur, { yard: [-1.7, -17], stall: [13, 9], fire: [-17, 9], top: [0, -200], flat: [[0, -90, .1, -4], [13, 9, 4.4, 1.5], [-17, 9, 3.4, 1.5], [0, -200, .1, -4]], paths: [] }); }
    else {
      cur.mesa = isl.mesa.map(m => { const [x, z] = pol(m[0], m[1]); return { x, z, H: m[2], r: m[3], g: Math.atan2(hub[1] - z, hub[0] - x), mo: m[4], kind: m[5] }; }); const m0 = cur.mesa[0]; cur.top = [m0.x, m0.z]; cur.ring = pol(isl.ring[0], isl.ring[1]); cur.camps = isl.camps.map(a => at(Y + a, 15));
      const F = [[cur.yard, 4.6], [cur.stall, 4.4], [cur.fire, 3.4], [cur.top, 3.6], [cur.camps[0], 3.6], [cur.camps[1], 3.6], [cur.ring, 7]].map(([p, q], i) => [p[0], p[1], q, raw(p[0], p[1]) + (i ? 0 : .02)]);
      cur.caves = cur.mesa.map((m, i) => { const a = m.g + m.mo, u = [Math.cos(a), Math.sin(a)], D = mr(m, a) + 8, M = [m.x + u[0] * D, m.z + u[1] * D], f = Math.max(1.4, raw(M[0], M[1])), s = i % 2 ? -1 : 1, q = .9 * s, t = [-u[0] * Math.cos(q) + u[1] * Math.sin(q), -u[0] * Math.sin(q) - u[1] * Math.cos(q)], pt = k => [M[0] - u[0] * k, M[1] - u[1] * k], C = pt(18), ct = k => [C[0] + t[0] * k, C[1] + t[1] * k], T = ct(15); F.push([M[0], M[1], 5, f]); return { i, kind: m.kind, F: f, M, u, t, hall: C, gate: ct(8.6), trea: T, segs: [[...pt(1.5), ...pt(12), 2.3, 3.1], [...C, ...C, 7.4, 5.6], [...ct(6), ...ct(12), 1.75, 2.9], [...T, ...T, 4.3, 4.1]] }; });
      cur.flat = F; const P0 = at(Y + .008, 10); cur.paths = [route(P0, hub, null), route(hub, cur.top, m0, 2), ...cur.caves.map((c, i) => route(hub, [c.M[0] + c.u[0] * 2, c.M[1] + c.u[1] * 2], null, 3 + i)), route(hub, cur.camps[0], null, 7), route(hub, cur.camps[1], null, 8), route(cur.ring, cur.camps[0], null, 9), [at(Y + .004, 9), at(Y + .04, 11.5), at(Y + .075, 10)], [P0, at(Y - .04, 11.5), at(Y - .062, 13)]]; }
    U.hA.value.forEach((v, i) => { const c = cur.caves[i]; if (c) v.set(...c.segs[0].slice(0, 4)); }); U.hB.value.forEach((v, i) => { const c = cur.caves[i]; c ? v.set(c.segs[0][4], c.segs[0][5], c.F, 1) : v.set(1, 1, 0, 0); });
    const ext = port ? 100 : isl.R * (1 + isl.A[0] + isl.A[2] + isl.A[4]) + 46; N = Math.ceil(2 * ext / CH) * CH; SIZE = N; CELL = 1; const W = N + 1; H = new Float32Array(W * W); PD = new Float32Array(W * W).fill(9);
    for (const p of cur.paths) for (let q = 0; q < p.length - 1; q++) { const [ax, az] = p[q], [bx, bz] = p[q + 1], i0 = Math.max(0, Math.floor(Math.min(ax, bx) - 5 + N / 2)), i1 = Math.min(N, Math.ceil(Math.max(ax, bx) + 5 + N / 2)), j0 = Math.max(0, Math.floor(Math.min(az, bz) - 5 + N / 2)), j1 = Math.min(N, Math.ceil(Math.max(az, bz) + 5 + N / 2)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * W + i, d = seg1(i - N / 2, j - N / 2, ax, az, bx, bz); if (d < PD[k]) PD[k] = d; } }
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) H[j * W + i] = raw(i - N / 2, j - N / 2);
    cur.grounds = []; const hAt = (i, j) => H[clamp(j, 0, N) * W + clamp(i, 0, N)], V1 = CH + 1, nV = V1 * V1 + 4 * V1;
    for (let cj = 0; cj < N / CH; cj++) for (let ci = 0; ci < N / CH; ci++) { let hi = -99, lo = 99; for (let j = 0; j <= CH; j++) for (let i = 0; i <= CH; i++) { const h = hAt(ci * CH + i, cj * CH + j); if (h > hi) hi = h; if (h < lo) lo = h; } if (hi < -5.6) continue;
      const P = new Float32Array(nV * 3), Q = new Float32Array(nV * 3), K = new Float32Array(nV * 4); const vert = (k, i, j, dn) => { const gi = ci * CH + i, gj = cj * CH + j, x = gi - N / 2, z = gj - N / 2, h = hAt(gi, gj), a = hAt(gi - 1, gj) - hAt(gi + 1, gj), b = hAt(gi, gj - 1) - hAt(gi, gj + 1), l = Math.hypot(a, 2, b); P[k * 3] = x; P[k * 3 + 1] = h - dn; P[k * 3 + 2] = z; Q[k * 3] = a / l; Q[k * 3 + 1] = 2 / l; Q[k * 3 + 2] = b / l; const sd = shoreD(x, z), sl = Math.hypot(a, b) / 2; if (sd > -2) { if (port) { const pv = sd > -.6 ? paved(x, z) : 0; K[k * 4] = sstep(3, 7, sd) * (1 - pv); K[k * 4 + 3] = pv; K[k * 4 + 2] = Math.max(sstep(.75, 1.1, sl) * sstep(1, 4, sd), 0); } else { K[k * 4] = sstep(7.5, 12, sd + Math.sin(x * .33) * 1.3 + Math.sin(z * .41 + x * .1) * 1.4) * sstep(.3, .75, h); K[k * 4 + 1] = sstep(1.7, .7, PD[gj * W + gi]); K[k * 4 + 2] = sstep(.62, .95, sl) * sstep(12, 18, sd); } } };
      for (let j = 0; j <= CH; j++) for (let i = 0; i <= CH; i++) vert(j * V1 + i, i, j, 0); [k => [k, 0], k => [k, CH], k => [0, k], k => [CH, k]].forEach((f, q) => { for (let k = 0; k <= CH; k++) vert(V1 * V1 + q * V1 + k, ...f(k), 1.6); });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Q, 3)); g.setAttribute('mask', new THREE.BufferAttribute(K, 4)); g.setIndex(IDX[0]); const x = (ci + .5) * CH - N / 2, z = (cj + .5) * CH - N / 2; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, (hi + lo) / 2, z), Math.hypot(CH * .71, (hi - lo) / 2 + 1.6)); const m = add(new THREE.Mesh(g, groundMat), true, true); m.name = 'boden'; m.userData = { x, z, l: 0 }; cur.grounds.push(m); }
    if (U.hmap.value) U.hmap.value.dispose(); const F4 = new Uint16Array(H.length * 4), hf = THREE.DataUtils.toHalfFloat; for (let i = 0; i < H.length; i++) F4[i * 4] = hf(H[i]); const tx2 = new THREE.DataTexture(F4, N + 1, N + 1, THREE.RGBAFormat, THREE.HalfFloatType); tx2.minFilter = tx2.magFilter = THREE.LinearFilter; tx2.needsUpdate = true; U.hmap.value = tx2; U.size.value = SIZE * (N + 1) / N;
    if (port) { buildStall(opt.xmas); cur.fires.push(buildFire(cur.fire[0], cur.fire[1], 1.5)); Hafen.build(opt); }
    else { buildYard(); buildStall(opt.xmas); [cur.fire, ...cur.camps].forEach((p, i) => cur.fires.push(buildFire(p[0], p[1], cur.flat[i ? 3 + i : 2][3], i))); buildWreck(r); buildLight(); buildRing(); }
    if (!port) Hoehle.build(); buildRocks(r); buildPlants(r); cur.map = drawMap(); return cur;
  }
  function drawMap() { const c = document.createElement('canvas'), n = 256, g = c.getContext('2d'); c.width = c.height = n; const im = g.createImageData(n, n), d = im.data; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = ((i + .5) / n - .5) * SIZE, z = ((j + .5) / n - .5) * SIZE, h = height(x, z), k = (j * n + i) * 4; let q; if (h < 0) { const u = sstep(0, 5.5, -h); q = [lerp(96, 22, u), lerp(196, 108, u), lerp(204, 146, u), lerp(255, 0, sstep(5.2, 6.7, -h))]; } else { const s = height(x - 1.2, z - 1.2) - height(x + 1.2, z + 1.2), f = clamp(1 + s * .16, .62, 1.3); q = pathD(x, z) < 1.8 && !isl.port ? [196, 150, 96] : rockAt(x, z) > .5 ? [140, 128, 114] : isl.port && paved(x, z) > .5 ? [176, 164, 146] : grassAt(x, z) > .4 || h > 3 ? [lerp(104, 78, sstep(4, 20, h)), lerp(164, 130, sstep(4, 20, h)), 62] : [236, 212, 152]; q = [q[0] * f, q[1] * f, q[2] * f, 255]; } d[k] = q[0]; d[k + 1] = q[1]; d[k + 2] = q[2]; d[k + 3] = q[3]; } g.putImageData(im, 0, 0); return c; }

  /* Tageszeit: h = 0..24 */
  const KEY = [ // Stunde, Zenit, Horizont, Sonne, Sonnenstaerke, Himmelslicht, Schein, Nacht
    [0, [.004, .010, .030], [.016, .034, .075], [.42, .55, .90], .34, .20, [.02, .04, .09], 1], [4.8, [.006, .014, .04], [.03, .05, .09], [.42, .55, .90], .28, .22, [.03, .04, .09], 1],
    [6.2, [.10, .20, .42], [.95, .46, .24], [1, .52, .25], 1.0, .42, [1.1, .42, .12], .12], [8.5, [.010, .17, .80], [.27, .68, 1.12], [1, .84, .60], 1.95, .56, [.55, .38, .18], 0], [13, [.006, .13, .80], [.20, .62, 1.15], [1, .93, .79], 2.25, .62, [.35, .30, .2], 0],
    [17, [.018, .16, .70], [.48, .66, .92], [1, .76, .44], 1.85, .50, [.80, .44, .16], 0], [19.2, [.10, .13, .34], [1.0, .38, .16], [1, .42, .16], .95, .38, [1.3, .36, .08], .10], [20.6, [.01, .022, .065], [.09, .07, .13], [.42, .55, .90], .24, .24, [.10, .06, .09], .85], [24, [.004, .010, .030], [.016, .034, .075], [.42, .55, .90], .34, .20, [.02, .04, .09], 1]];
  const tc = new THREE.Color(), l3 = (c, a, b, k) => c.setRGB(lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k));
  function daylight(h, focus) {
    let i = 0; while (i < KEY.length - 2 && h >= KEY[i + 1][0]) i++; const a = KEY[i], b = KEY[i + 1], k = clamp((h - a[0]) / (b[0] - a[0]), 0, 1); l3(U.zen.value, a[1], b[1], k); l3(U.hor.value, a[2], b[2], k); l3(U.sunC.value, a[3], b[3], k); l3(U.glow.value, a[6], b[6], k); U.night.value = lerp(a[7], b[7], k);
    { const st = U.storm.value, nn = U.night.value, d = lerp(1, .14, nn); if (st > 0) { U.zen.value.lerp(tc.setRGB(.060 * d, .080 * d, .115 * d), st * .95); U.hor.value.lerp(tc.setRGB(.17 * d, .215 * d, .26 * d), st * .93); U.glow.value.multiplyScalar(1 - st * .9); U.sunC.value.multiplyScalar(1 - st * .75); } const f = U.flash.value; if (f > 0) { U.zen.value.lerp(tc.setRGB(.7, .8, 1.1), f * .5); U.hor.value.lerp(tc.setRGB(.9, 1, 1.25), f * .6); } scene.fog.density = .0022 + .0062 * st; }
    const day = h > 5.4 && h < 20, u = day ? (h - 5.4) / 14.6 : ((h - 20 + 24) % 24) / 9.4, el = Math.sin(u * Math.PI) * (day ? 1.05 : .8) + .05, az = lerp(-1.25, 1.25, u) + isl.yard + .55; U.sun.value.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).normalize();
    sunL.color.copy(U.sunC.value); const fade = clamp(U.sun.value.y * 7, 0, 1); sunL.intensity = lerp(a[4], b[4], k) * fade * (1 - U.storm.value * .72); hemi.intensity = lerp(a[5], b[5], k) * 1.15 * (1 - U.storm.value * .30) + U.flash.value * 1.4; hemi.color.copy(U.hor.value).lerp(tc.setRGB(1, 1, 1), .45); if (U.night.value > .5) hemi.color.setRGB(.35, .5, .95); hemi.groundColor.setRGB(.42, .34, .22).multiplyScalar(lerp(1, .5, U.night.value)); scene.fog.color.copy(U.hor.value); clouds.userData.mat.emissive.copy(U.hor.value); clouds.userData.mat.emissiveIntensity = lerp(.42, .15, U.night.value); clouds.userData.mat.color.setRGB(1, 1, 1).lerp(tc.setRGB(.25, .3, .4), U.night.value); { const st = U.storm.value; clouds.userData.mat.color.lerp(tc.setRGB(.16, .18, .22), st * .85); clouds.userData.mat.emissiveIntensity *= 1 - st * .6; }
    if (focus) { sunL.target.position.set(Math.round(focus.x), focus.y, Math.round(focus.z)); sunL.position.copy(sunL.target.position).addScaledVector(U.sun.value, 80); }
    const n = U.night.value, ln = isl.port ? Math.max(n, .75) : n, cv = U.cave.value; if (cv > 0) { { hemi.intensity = lerp(hemi.intensity, 1.05, cv); hemi.color.lerp(tc.setRGB(.66, .68, .86), cv); hemi.groundColor.lerp(tc.setRGB(.34, .29, .28), cv); } } for (const l of cur.lamps) l.userData.f.material.emissiveIntensity = ln * 2.2; for (const f of cur.fires) { const q = sstep(.1, .5, isl.port ? Math.max(n, .6) : n); f.fm.uniforms.on.value = q; f.fg.visible = q > 0; } if (focus) tickLights(lv3.copy(focus), n); if (cur.beam) { cur.beam.beam.visible = n > .05; cur.beam.beam.rotation.y = time * .5; cur.beam.gl.material.emissiveIntensity = .15 + n * 2.4; }
    return n;
  }
  function update(dt, cam) { time += dt; U.t.value = time; if (cam) { tickTurf(cam.position); for (const m of cur.grounds) { const u = m.userData, d = Math.hypot(u.x - cam.position.x, u.z - cam.position.z), l = d < 90 ? 0 : d < 190 ? 1 : 2; if (l !== u.l) { u.l = l; m.geometry.setIndex(IDX[l]); } } for (const s of cur.sects) { const d = Math.hypot(s.x - cam.position.x, s.z - cam.position.z) - s.r, nr = !s.far || d < s.lod; s.m.visible = nr && !(s.max && d > s.max); if (s.far) s.far.visible = !nr; } sky.position.copy(cam.position); sea.position.set(cam.position.x, 0, cam.position.z); } clouds.rotation.y = time * .0012; const n = U.night.value; for (const g of gulls) { const u = g.userData; g.visible = n < .6; u.a += u.v * dt; const x = Math.cos(u.a) * u.d, z = Math.sin(u.a) * u.d; g.position.set(x + cur.yard[0] * .55, u.h + Math.sin(u.a * 2.3) * 1.6 + 2, z + cur.yard[1] * .55); g.rotation.set(0, -u.a, 0); g.rotateZ(.28); const f = Math.sin(time * 6 + u.d) * .45 * (Math.sin(time * .4 + u.d) > 0 ? 1 : .15) + .12; u.l.rotation.z = f; u.r.rotation.z = -f; } }
  const api = { leafMat: () => laub1 || (laub1 = laub(false)), scene, U, M, lit, add, inst, glow, shell, ground, caveAt, caveD, caveS, caveTop, caveFloor, open, pathD, rockAt, paved, quay, turfClear, tickTurf, IDX, vc, get size() { return SIZE; }, build, daylight, update, height, normal, waveH, shoreD, at, radius, colliders, grassAt, free, sign, sunL, get cur() { return cur; }, get time() { return time; }, set time(v) { time = v; }, get root() { return root; }, col, detail, lantern, clouds, quality: 1, wood, woodL, woodD };
  return api;
})();
