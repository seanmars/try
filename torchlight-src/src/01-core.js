/* ===================================================================
   TORCHLIGHT DEPTHS - game source (three.js is inlined above)
   1. CORE: math, seeded random, geometry builder
   =================================================================== */
const T = THREE, PI = Math.PI, TAU = PI * 2, hyp = Math.hypot;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, sat = v => clamp(v, 0, 1);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = sat((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const damp = (a, b, l, dt) => lerp(a, b, 1 - Math.exp(-l * dt));
const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return d; };
const dampAng = (a, b, l, dt) => a + angDiff(a, b) * (1 - Math.exp(-l * dt));
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);  // visuals only

class RNG {
  constructor(seed) { this.s = seed >>> 0; }
  next() { let t = this.s += 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  range(a, b) { return a + this.next() * (b - a); }
  int(a, b) { return a + Math.floor(this.next() * (b - a + 1)); }
  chance(p) { return this.next() < p; }
  pick(a) { return a[Math.floor(this.next() * a.length)]; }
  shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = this.int(0, i);[a[i], a[j]] = [a[j], a[i]]; } return a; }
}

const _colCache = new Map();
/* hex string -> linear rgb triple, optionally scaled */
function C(hex, k = 1) {
  let c = _colCache.get(hex);
  if (!c) { const q = new T.Color(hex); c = [q.r, q.g, q.b]; _colCache.set(hex, c); }
  return k === 1 ? c : [c[0] * k, c[1] * k, c[2] * k];
}
const mixC = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/* Merges flat-shaded primitives into one BufferGeometry.
   aMat = (glow, metal, grain, type)  type: 0 prop, 1 wall stone, 2 floor stone, 3 swaying cloth */
const _M = new T.Matrix4(), _E = new T.Euler(), _V = new T.Vector3();
class Builder {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.base = null; }
  at(x, y, z, ry = 0, s = 1) {
    this.base = new T.Matrix4().makeRotationY(ry); if (s !== 1) this.base.scale(_V.set(s, s, s));
    this.base.setPosition(x, y, z); return this;
  }
  home() { this.base = null; return this; }
  tri(a, b, c, col, mat, cb, cc) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = hyp(nx, ny, nz);
    if (l < 1e-9) return; nx /= l; ny /= l; nz /= l;
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    this.n.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    const B = cb || col, D = cc || col;
    this.c.push(col[0], col[1], col[2], B[0], B[1], B[2], D[0], D[1], D[2]);
    for (let i = 0; i < 3; i++) this.m.push(mat[0], mat[1], mat[2], mat[3]);
  }
  quad(a, b, c, d, col, mat, cb, cc, cd) { this.tri(a, b, c, col, mat, cb, cc); this.tri(a, c, d, col, mat, cc, cd); }
  /* triangle oriented away from a centre point */
  triOut(a, b, c, o, col, mat) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * (a[0] - o[0]) + ny * (a[1] - o[1]) + nz * (a[2] - o[2]) < 0) this.tri(a, c, b, col, mat); else this.tri(a, b, c, col, mat);
  }
  quadOut(a, b, c, d, o, col, mat) { this.triOut(a, b, c, o, col, mat); this.triOut(a, c, d, o, col, mat); }
  _mtx(x, y, z, o) {
    _E.set(o.rx || 0, o.ry || 0, o.rz || 0, o.ord || 'XYZ'); _M.makeRotationFromEuler(_E); _M.setPosition(x, y, z);
    if (this.base) _M.premultiply(this.base); return _M;
  }
  _pts(list, m) { return list.map(q => { _V.set(q[0], q[1], q[2]).applyMatrix4(m); return [_V.x, _V.y, _V.z]; }); }
  /* quad that honours the current base transform */
  quadB(a, b, c, d, col, mat) { const q = this._pts([a, b, c, d], this._mtx(0, 0, 0, {})); this.quad(q[0], q[1], q[2], q[3], col, mat); }
  /* tx/tz scale the top face for tapered boxes */
  box(w, h, d, x, y, z, col, o = {}) {
    const m = this._mtx(x, y, z, o), mat = o.mat || M_DEF, a = w / 2, b = h / 2, c = d / 2, tx = o.tx ?? 1, tz = o.tz ?? 1;
    const q = this._pts([[-a, -b, -c], [a, -b, -c], [a, -b, c], [-a, -b, c], [-a * tx, b, -c * tz], [a * tx, b, -c * tz], [a * tx, b, c * tz], [-a * tx, b, c * tz]], m);
    const F = [[4, 7, 6, 5], [0, 1, 2, 3], [3, 2, 6, 7], [1, 0, 4, 5], [2, 1, 5, 6], [0, 3, 7, 4]];
    for (const f of F) this.quad(q[f[0]], q[f[1]], q[f[2]], q[f[3]], col, mat);
    return this;
  }
  cyl(rt, rb, h, seg, x, y, z, col, o = {}) {
    const m = this._mtx(x, y, z, o), mat = o.mat || M_DEF, L = [], b = h / 2, sz = o.sz ?? 1;
    for (let i = 0; i < seg; i++) { const a = i / seg * TAU + (o.off || 0); L.push([Math.cos(a) * rb, -b, Math.sin(a) * rb * sz], [Math.cos(a) * rt, b, Math.sin(a) * rt * sz]); }
    L.push([0, -b, 0], [0, b, 0]); const q = this._pts(L, m), B = q[seg * 2], U = q[seg * 2 + 1];
    for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg, a = q[i * 2], a2 = q[i * 2 + 1], c = q[j * 2], c2 = q[j * 2 + 1];
      this.quad(a, a2, c2, c, col, mat); if (rt > .001 && !o.open) this.tri(U, c2, a2, o.cap || col, mat); if (rb > .001 && !o.open) this.tri(B, a, c, col, mat);
    }
    return this;
  }
  ball(r, x, y, z, col, o = {}) {
    const g = BALLS[o.det || 0], m = this._mtx(x, y, z, o), mat = o.mat || M_DEF, sx = o.sx ?? 1, sy = o.sy ?? 1, sz = o.sz ?? 1, j = o.jit || 0;
    const q = this._pts(g.v.map((v, i) => { const k = r * (1 + (hash1(i * 7.3 + x * 31 + z * 17) - .5) * j); return [v[0] * k * sx, Math.max(o.cut ?? -9, v[1] * k * sy), v[2] * k * sz]; }), m);
    for (const f of g.f) this.tri(q[f[0]], q[f[1]], q[f[2]], col, mat); return this;
  }
  /* chamfered, slightly irregular stone block (axis aligned, world space) */
  block(x0, y0, z0, x1, y1, z1, col, bev, jit, mat) {
    const o = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], P = [];
    for (let i = 0; i < 8; i++) {
      const sx = i & 1, sy = i >> 1 & 1, sz = i >> 2 & 1, s = i * 3.1 + x0 * 12.9 + y0 * 78.2 + z0 * 37.7;
      const X = (sx ? x1 : x0) + (hash1(s) - .5) * jit, Y = (sy ? y1 : y0) + (hash1(s + 1.7) - .5) * jit, Z = (sz ? z1 : z0) + (hash1(s + 3.3) - .5) * jit;
      const bx = sx ? -bev : bev, by = sy ? -bev : bev, bz = sz ? -bev : bev;
      P.push([[X, Y + by, Z + bz], [X + bx, Y, Z + bz], [X + bx, Y + by, Z]]);
    }
    const edge = mixC(col, [col[0] * 1.25, col[1] * 1.25, col[2] * 1.25], 1);
    for (let ax = 0; ax < 3; ax++) for (let s = 0; s < 2; s++) {
      const b1 = 1 << (ax + 1) % 3, b2 = 1 << (ax + 2) % 3, k = s << ax;
      this.quadOut(P[k][ax], P[k | b1][ax], P[k | b1 | b2][ax], P[k | b2][ax], o, col, mat);
    }
    for (let ax = 0; ax < 3; ax++) {
      const u = (ax + 1) % 3, v = (ax + 2) % 3;
      for (let k = 0; k < 4; k++) { const i = (k & 1) << u | (k >> 1) << v, j = i | 1 << ax; this.quadOut(P[i][u], P[j][u], P[j][v], P[i][v], o, edge, mat); }
    }
    for (let i = 0; i < 8; i++) this.triOut(P[i][0], P[i][1], P[i][2], o, edge, mat);
    return this;
  }
  build() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3)); g.setAttribute('aMat', new T.Float32BufferAttribute(this.m, 4));
    g.computeBoundingSphere(); return g;
  }
}
const M_DEF = [0, 0, .7, 0], M_WALL = [0, 0, 1, 1], M_FLOOR = [0, 0, 1, 2], M_IRON = [0, .55, .8, 0], M_STEEL = [.03, .9, .2, 0], M_CLOTH = [0, 0, .5, 3], M_BONE = [0, 0, .45, 0];
const glow = k => [k, 0, 0, 0];
const hash1 = x => { const n = Math.sin(x * 127.1 + 11.7) * 43758.5453; return n - Math.floor(n); };
const hash2 = (x, y) => hash1(x * 1.31 + y * 57.77);
const BALLS = [0, 1, 2].map(d => {
  const g = new T.IcosahedronGeometry(1, d), a = g.attributes.position, v = [], f = [], key = new Map();
  for (let i = 0; i < a.count; i += 3) {
    const t = []; for (let k = 0; k < 3; k++) {
      const q = [a.getX(i + k), a.getY(i + k), a.getZ(i + k)], s = q.map(n => n.toFixed(3)).join(); let id = key.get(s);
      if (id === undefined) { id = v.length; v.push(q); key.set(s, id); } t.push(id);
    } f.push(t);
  } return { v, f };
});

/* seamless value noise, 4 independent channels */
function makeNoise(size = 128) {
  const d = new Uint8Array(size * size * 4);
  for (let ch = 0; ch < 4; ch++) {
    const acc = new Float32Array(size * size); let tot = 0;
    for (const [cells, amp] of [[6, 1], [13, .7], [29, .45], [61, .3]]) {
      tot += amp;
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const u = x / size * cells, v = y / size * cells, i = Math.floor(u), j = Math.floor(v); let fx = u - i, fy = v - j; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
        const h = (a, b) => hash1((a % cells) * 3.17 + (b % cells) * 71.9 + ch * 911 + cells * 17);
        acc[y * size + x] += amp * lerp(lerp(h(i, j), h(i + 1, j), fx), lerp(h(i, j + 1), h(i + 1, j + 1), fx), fy);
      }
    }
    for (let i = 0; i < acc.length; i++) d[i * 4 + ch] = clamp(((acc[i] / tot - .5) * 1.7 + .5) * 255, 0, 255);
  }
  const t = new T.DataTexture(d, size, size, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
