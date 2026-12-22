/* ===================================================================
   2. LEVEL GENERATION (pure data, seeded)
   Cell (i,j) is a 1x1 square centred on world x=i, z=j.
   =================================================================== */
const EL = 40 * PI / 180;                       // camera elevation
const VOID = 0, FLOOR = 1, WALL = 2;
const THEMES = [
  { name: 'old halls',     stone: '#868890', stone2: '#6d6b68', floor: '#7f8186', floor2: '#69686a', rock: '#30343f', fire: '#ffb06a', amb: '#8797b0', moss: .55, wet: 1, mossC: '#4c5a34', cloth: '#6b2622' },
  { name: 'flooded cells', stone: '#6d7d84', stone2: '#5b6a68', floor: '#67767b', floor2: '#566468', rock: '#26323a', fire: '#ffb876', amb: '#789cac', moss: .95, wet: 3, mossC: '#3b5a42', cloth: '#2c4a50' },
  { name: 'bone crypt',    stone: '#8f8676', stone2: '#746c62', floor: '#898071', floor2: '#6f685e', rock: '#322f36', fire: '#ffc084', amb: '#8d90ae', moss: .15, wet: .4, mossC: '#5b563f', cloth: '#4b3555' },
  { name: 'ember forge',   stone: '#6a6163', stone2: '#544e54', floor: '#635c5e', floor2: '#4e494e', rock: '#2a272e', fire: '#ffa562', amb: '#7681a0', moss: 0, wet: .2, mossC: '#333333', cloth: '#5a2c18' },
];

function genLevel(depth, seed) {
  for (let k = 0; k < 80; k++) { const L = tryLevel(depth, (seed + k * 7919) >>> 0); if (L) return L; }
  throw new Error('level generation failed');
}

function tryLevel(depth, seed) {
  const R = new RNG(seed), theme = (depth - 1) % 4, th = THEMES[theme], isBoss = depth % 3 === 0;
  const COLS = 3, ROWS = 3, PX = 19, PZ = 17, MG = 7, W = MG * 2 + PX * COLS, H = MG * 2 + PZ * ROWS;
  const id = (i, j) => j * W + i;
  const cell = new Uint8Array(W * H), roomId = new Int8Array(W * H).fill(-1), own = new Int8Array(W * H).fill(-1);
  const solid = new Array(W * H).fill(null), trap = new Array(W * H).fill(null), keep = new Uint8Array(W * H);

  /* --- room graph: a self avoiding walk, last main room holds the key, stairs room hangs off it or off an earlier hub --- */
  const nMain = depth === 1 ? 3 : depth === 2 ? 4 : 4 + (R.chance(.45) ? 1 : 0) + (depth > 7 && R.chance(.5) ? 1 : 0);
  const adj = s => { const c = s % COLS, r = (s / COLS) | 0, o = []; if (c > 0) o.push(s - 1); if (c < COLS - 1) o.push(s + 1); if (r > 0) o.push(s - COLS); if (r < ROWS - 1) o.push(s + COLS); return o; };
  const walk = [R.int(0, 8)];
  while (walk.length < nMain) { const o = adj(walk[walk.length - 1]).filter(s => !walk.includes(s)); if (!o.length) return null; walk.push(R.pick(o)); }
  const hubs = [nMain - 1]; if (depth > 1 && nMain > 3) hubs.push(nMain - 2);
  R.shuffle(hubs); let stairSlot = -1, hub = 0;
  for (const h of hubs) { const o = adj(walk[h]).filter(s => !walk.includes(s)); if (o.length) { stairSlot = R.pick(o); hub = h; break; } }
  if (stairSlot < 0) return null;
  const slots = [...walk, stairSlot], rooms = slots.map((s, n) => {
    const kind = n === 0 ? 'start' : n === nMain ? 'stairs' : n === nMain - 1 ? 'key' : 'hall', big = kind === 'key' && isBoss;
    const w = big ? 14 : kind === 'start' ? R.int(11, 12) : kind === 'stairs' ? R.int(12, 13) : R.int(11, 14), h = big ? 12 : kind === 'start' ? 10 : R.int(10, 12);
    const cx = MG + (s % COLS) * PX + 9 + R.int(-(14 - w >> 1), 14 - w >> 1), cz = MG + ((s / COLS) | 0) * PZ + 8 + R.int(-(12 - h >> 1), 12 - h >> 1);
    const x0 = cx - (w >> 1), z0 = cz - (h >> 1);
    return { n, slot: s, kind, boss: big, x0, z0, x1: x0 + w - 1, z1: z0 + h - 1, cx: x0 + (w - 1) / 2, cz: z0 + (h - 1) / 2, mouths: [], visited: false, links: [] };
  });
  for (const r of rooms) for (let j = r.z0; j <= r.z1; j++) for (let i = r.x0; i <= r.x1; i++) { cell[id(i, j)] = FLOOR; roomId[id(i, j)] = r.n; own[id(i, j)] = r.n; }

  /* --- corridors, two cells wide --- */
  const links = [], conn = (a, b, locked) => {
    const A = rooms[a], B = rooms[b], hor = Math.abs(A.slot - B.slot) === 1; let p, q;
    if (hor) [p, q] = A.x0 < B.x0 ? [A, B] : [B, A]; else[p, q] = A.z0 < B.z0 ? [A, B] : [B, A];
    const lo = (hor ? Math.max(p.z0, q.z0) : Math.max(p.x0, q.x0)) + 2, hi = (hor ? Math.min(p.z1, q.z1) : Math.min(p.x1, q.x1)) - 3;
    if (hi < lo) return false;
    const c = R.int(lo, hi), from = (hor ? p.x1 : p.z1) + 1, to = (hor ? q.x0 : q.z0) - 1, k = { a, b, hor, c, from, to, n: links.length, locked, cells: [] };
    for (let t = from; t <= to; t++) for (let s = 0; s < 2; s++) { const x = hor ? t : c + s, z = hor ? c + s : t, q2 = id(x, z); cell[q2] = FLOOR; own[q2] = a; k.cells.push(q2); }
    for (const [rm, t] of [[p, from - 1], [q, to + 1]]) { rm.links.push(k); rm.mouths.push({ i: hor ? t : c, j: hor ? c : t, hor, dir: rm === p ? -1 : 1, link: k }); }
    k.x = hor ? (from + to) / 2 : c + .5; k.z = hor ? c + .5 : (from + to) / 2; links.push(k); return true;
  };
  for (let n = 1; n < nMain; n++) if (!conn(n - 1, n, false)) return null;
  if (!conn(hub, nMain, true)) return null;

  /* --- irregular rooms: bite corners off --- */
  for (const r of rooms) {
    if (r.kind === 'stairs' || r.boss) continue;
    for (const [sx, sz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      if (!R.chance(.32)) continue; const nw = R.int(2, 3), nh = R.int(2, 3), ax = sx ? r.x1 - nw + 1 : r.x0, az = sz ? r.z1 - nh + 1 : r.z0;
      if (r.mouths.some(m => m.i > ax - 4 && m.i < ax + nw + 3 && m.j > az - 4 && m.j < az + nh + 3)) continue;
      for (let j = az; j < az + nh; j++) for (let i = ax; i < ax + nw; i++) { cell[id(i, j)] = VOID; roomId[id(i, j)] = -1; own[id(i, j)] = -1; }
    }
  }
  /* --- walls, with a per cell height that never hides a walkable cell from the camera (cut-away fronts) --- */
  const wallH = new Float32Array(W * H), isF = (i, j) => i >= 0 && j >= 0 && i < W && j < H && cell[id(i, j)] === FLOOR;
  for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
    if (cell[id(i, j)] !== VOID) continue; let o = -1;
    for (let b = -1; b < 2 && o < 0; b++) for (let a = -1; a < 2; a++) if (isF(i + a, j + b)) { o = own[id(i + a, j + b)]; break; }
    if (o >= 0) { cell[id(i, j)] = WALL; own[id(i, j)] = o; }
  }
  for (let j = 3; j < H - 1; j++) for (let i = 3; i < W - 1; i++) {
    if (cell[id(i, j)] !== WALL) continue; let t = 9;
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) if ((a || b) && Math.abs(a - b) <= 1 && isF(i - a, j - b)) t = Math.min(t, (a + b) / 2);
    wallH[id(i, j)] = t <= .5 ? .48 : t <= 1 ? .8 : t <= 1.5 ? 1.35 : t <= 2 ? 1.9 : t <= 2.5 ? 2.4 : 3;
  }

  const L = { depth, seed, theme, th, isBoss, W, H, id, cell, roomId, own, solid, trap, keep, wallH, rooms, links, props: [], flames: [], spawns: [], chests: [], doors: [], spikes: [], blades: [], colds: [], plinths: [], cracks: [], puddles: [], stairs: null, key: null, start: null, bossSpawn: null };
  const freeC = (i, j) => isF(i, j) && !solid[id(i, j)] && !keep[id(i, j)];

  /* --- doors --- */
  for (const k of links) {
    const A = rooms[k.a], aFirst = k.hor ? A.x0 < rooms[k.b].x0 : A.z0 < rooms[k.b].z0, t = aFirst ? k.from : k.to;
    if (k.locked || R.chance(.55)) {
      const cells = [0, 1].map(s => k.hor ? id(t, k.c + s) : id(k.c + s, t));
      const d = { t: 'door', locked: k.locked, hor: k.hor, x: k.hor ? t : k.c + .5, z: k.hor ? k.c + .5 : t, open: 0, opening: false, cells, link: k, pass: !k.locked, hx: k.hor ? .16 : .5, hz: k.hor ? .5 : .16, dir: aFirst ? 1 : -1 };
      for (const q of cells) solid[q] = d; k.door = d; L.doors.push(d);
    }
  }
  for (const r of rooms) for (const m of r.mouths) for (let a = -1; a < 3; a++) for (let b = 0; b < 3; b++) {
    const i = m.hor ? m.i + m.dir * b : m.i + a, j = m.hor ? m.j + a : m.j + m.dir * b; if (isF(i, j)) keep[id(i, j)] = 1;
  }

  /* solid prop placement that can never cut a room in two */
  const connected = r => {
    const m = r.mouths[0], st = [id(m.i, m.j)], seen = new Set(st); let n = 0, total = 0;
    while (st.length) { const c = st.pop(); n++; for (const d of [1, -1, W, -W]) { const e = c + d; if (!seen.has(e) && roomId[e] === r.n && cell[e] === FLOOR && !solid[e]) { seen.add(e); st.push(e); } } }
    for (let j = r.z0; j <= r.z1; j++) for (let i = r.x0; i <= r.x1; i++) if (roomId[id(i, j)] === r.n && !solid[id(i, j)] && !(r.sealed && r.sealed.has(id(i, j)))) total++;
    return n >= total;
  };
  const put = (r, cells, p) => {
    if (!cells.every(([i, j]) => freeC(i, j) && roomId[id(i, j)] === r.n)) return null;
    for (const [i, j] of cells) solid[id(i, j)] = p;
    if (!connected(r)) { for (const [i, j] of cells) solid[id(i, j)] = null; return null; }
    p.room = r.n; p.cells = cells.map(([i, j]) => id(i, j)); p.x ??= cells[0][0]; p.z ??= cells[0][1]; L.props.push(p); return p;
  };
  const deco = (t, x, z, o = {}) => { const p = { t, x, z, deco: true, ...o }; L.props.push(p); return p; };
  const flame = (x, y, z, o) => { const f = { x, y, z, s: 1, hue: 0, light: true, col: th.fire, int: 1, dist: 10, room: -1, seed: R.next() * 99, ...o }; L.flames.push(f); return f; };

  for (const r of rooms) decorate(r);
  for (const k of links) corridor(k);
  for (const s of L.spawns) if (solid[id(s.i, s.j)]) return null;
  return L;

  function facesOf(r) {
    const o = []; for (let j = r.z0 - 1; j <= r.z1; j++) for (let i = r.x0 - 1; i <= r.x1; i++) {
      if (cell[id(i, j)] !== WALL) continue; const h = wallH[id(i, j)];
      if (isF(i, j + 1) && roomId[id(i, j + 1)] === r.n) o.push({ i, j, d: 'z', h, x: i, z: j + .5, fi: i, fj: j + 1, ry: 0 });
      if (isF(i + 1, j) && roomId[id(i + 1, j)] === r.n) o.push({ i, j, d: 'x', h, x: i + .5, z: j, fi: i + 1, fj: j, ry: PI / 2 });
    } return o;
  }

  function decorate(r) {
    const faces = facesOf(r).filter(f => f.h >= 2.3), used = [], far = (f, d) => used.every(u => hyp(u.x - f.x, u.z - f.z) >= d);
    const spots = () => { const o = []; for (let j = r.z0; j <= r.z1; j++) for (let i = r.x0; i <= r.x1; i++) if (freeC(i, j) && roomId[id(i, j)] === r.n) o.push([i, j]); return R.shuffle(o); };
    const wallSide = (i, j) => (!isF(i - 1, j) ? 1 : 0) + (!isF(i + 1, j) ? 1 : 0) + (!isF(i, j - 1) ? 1 : 0) + (!isF(i, j + 1) ? 1 : 0);

    /* stairs + shrine */
    if (r.kind === 'stairs') {
      let ok = false;
      for (const s of R.shuffle([...Array(r.x1 - r.x0 - 2).keys()].map(k => r.x0 + 1 + k))) {
        const cs = []; for (let b = 0; b < 3; b++) for (let a = 0; a < 2; a++) cs.push([s + a, r.z0 + b]);
        if (r.mouths.some(m => Math.abs(m.i - s) < 4 && m.j < r.z0 + 5)) continue;
        const p = put(r, cs, { t: 'stairs', x: s + .5, z: r.z0 + 1, hx: .5, hz: .5 }); if (!p) continue;
        L.stairs = { x: s + .5, z: r.z0 + 2.95, zTop: r.z0 + 2.5, i: s, j: r.z0 }; for (let a = -1; a < 3; a++) for (let b = 3; b < 5; b++) if (isF(s + a, r.z0 + b)) keep[id(s + a, r.z0 + b)] = 1;
        ok = true; break;
      }
      if (!ok) return;
      const lines = []; for (let j = r.z0 + 3; j <= r.z1 - 5; j++) lines.push([[r.x0 + 1, j], [r.x0 + 1, j + 2], [r.x0 + 1, j + 4], [r.x0, j + 2]]);
      for (let i = r.x0 + 1; i <= r.x1 - 5; i++) for (let j = r.z0 + 1; j <= r.z1 - 1; j++) lines.push([[i, j], [i + 2, j], [i + 4, j], [i + 2, j - 1]]);
      for (const q of lines) {
        if (!q.every(([i, j]) => freeC(i, j))) continue; const f = q[0][0] === q[1][0];
        if (![...q.slice(0, 3)].every(([i, j]) => f ? freeC(i + 1, j) : freeC(i, j + 1))) continue;
        const ps = ['heart', 'sword', 'torch'].map((u, n) => put(r, [q[n]], { t: 'plinth', up: u, r: .33, ry: f ? PI / 2 : 0, fx: f ? 1 : 0, fz: f ? 0 : 1 }));
        if (ps.some(p => !p)) return; L.plinths = ps; put(r, [q[3]], { t: 'idol', r: .4, ry: f ? PI / 2 : 0 });
        for (const p of ps) for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (isF(p.x + a, p.z + b)) keep[id(p.x + a, p.z + b)] = 1;
        L.colds.push({ x: ps[1].x + (f ? .9 : 0), y: 1.5, z: ps[1].z + (f ? 0 : .9), col: '#4aa8ff', int: .8, dist: 6, room: r.n, kind: 'rune', rad: 1.5 }); used.push({ x: ps[1].x, z: ps[1].z }); break;
      }
      if (!L.plinths.length) return;
    }
    if (r.kind === 'start') { const m = r.mouths[0], c = spots().sort((a, b) => hyp(b[0] - m.i, b[1] - m.j) - hyp(a[0] - m.i, a[1] - m.j))[6]; L.start = { x: c[0], z: c[1] }; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (isF(c[0] + a, c[1] + b)) keep[id(c[0] + a, c[1] + b)] = 1; }
    if (r.kind === 'key') {
      if (r.boss) L.bossSpawn = { x: Math.round(r.cx), z: Math.round(r.cz), room: r.n };
      else {
        const m = r.mouths[0], c = spots().filter(q => q[0] > r.x0 + 1 && q[0] < r.x1 - 1 && q[1] > r.z0 + 1 && q[1] < r.z1 - 1).sort((a, b) => hyp(b[0] - m.i, b[1] - m.j) - hyp(a[0] - m.i, a[1] - m.j))[3];
        put(r, [c], { t: 'pedestal', r: .36 }); L.key = { x: c[0], z: c[1], y: 1.15, taken: false, room: r.n };
        L.colds.push({ x: c[0], y: 1.3, z: c[1], col: '#4aa8ff', int: .7, dist: 5.5, room: r.n, kind: 'rune', rad: 1.35 });
        for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (isF(c[0] + a, c[1] + b)) keep[id(c[0] + a, c[1] + b)] = 1;
      }
    }
    /* fire: two or three wall torches on the tall far walls, one standing brazier near the front */
    const cand = R.shuffle(faces.filter(f => !(L.stairs && r.kind === 'stairs' && f.d === 'z' && Math.abs(f.x - L.stairs.x) < 1.2)));
    let nT = 0; for (const f of cand) {
      if (nT >= (r.boss ? 3 : 2)) break; if (!far(f, 4.6)) continue; used.push(f); nT++;
      const ox = f.d === 'x' ? .3 : 0, oz = f.d === 'z' ? .3 : 0; deco('sconce', f.x, f.z, { ry: f.ry, y: 1.55 });
      flame(f.x + ox, 1.86, f.z + oz, { s: .62, room: r.n, int: 1, lx: f.x + ox * 2.2, lz: f.z + oz * 2.2 });
    }
    const nB = nT < 2 ? 2 : 1; let b = 0;
    for (const [i, j] of spots().sort((p, q) => (q[0] + q[1]) - (p[0] + p[1]))) {
      if (b >= nB) break; if (i + j < r.cx + r.cz + 3 || !far({ x: i, z: j }, 5)) continue;
      if (put(r, [[i, j]], { t: 'brazier', r: .32 })) { used.push({ x: i, z: j }); b++; flame(i, 1.02, j, { s: .8, room: r.n, int: 1.05, brazier: true }); }
    }
    while (nT + b < 2) { const q = spots().find(([i, j]) => far({ x: i, z: j }, 3)); if (!q || !put(r, [q], { t: 'brazier', r: .32 })) break; used.push({ x: q[0], z: q[1] }); b++; flame(q[0], 1.02, q[1], { s: .8, room: r.n, int: 1.05, brazier: true }); }

    /* moonlight through a barred window */
    if (r.kind !== 'stairs' && !(r.kind === 'key' && !r.boss) && (R.chance(.6) || r.n === 1)) {
      const f = cand.find(f => f.h > 2.8 && far(f, 2.4)); if (f) {
        used.push(f); deco('window', f.x, f.z, { ry: f.ry }); const dx = f.d === 'x' ? 2.5 : .5, dz = f.d === 'z' ? 2.5 : .5;
        L.colds.push({ x: f.x + dx, y: 1.6, z: f.z + dz, col: '#7fa8e8', int: .55, dist: 5.5, room: r.n, kind: 'moon', wx: f.x, wz: f.z, ry: f.ry });
      }
    }
    /* theme set pieces */
    const pillarSpots = () => {
      const dx = R.int(2, 3), dz = R.int(2, 3), q = [[r.x0 + dx, r.z0 + dz], [r.x1 - dx, r.z0 + dz], [r.x0 + dx, r.z1 - dz], [r.x1 - dx, r.z1 - dz]];
      for (const [i, j] of q) if (R.chance(r.boss ? 1 : .72)) put(r, [[i, j]], { t: 'pillar', r: .43, h: (i + j < r.cx + r.cz ? R.range(2.2, 2.9) : R.range(1, 1.9)) });
    };
    if (theme === 0 || r.boss || R.chance(.3)) pillarSpots();
    if (theme === 1 && !r.boss) bars();
    if (theme === 2 && !r.boss) for (let k = 0, n = 0; k < 16 && n < 2; k++) { const [i, j] = R.pick(spots()), hz = R.chance(.5); if (put(r, hz ? [[i, j], [i + 1, j]] : [[i, j], [i, j + 1]], { t: 'tomb', x: hz ? i + .5 : i, z: hz ? j : j + .5, hx: hz ? .5 : .43, hz: hz ? .43 : .5, ry: hz ? PI / 2 : 0, perCell: true, lid: R.chance(.5) })) n++; }
    if (theme === 3 && !r.boss) {
      const f = cand.find(f => f.h > 2.3 && far(f, 2.6) && freeC(f.fi, f.fj));
      if (f && put(r, [[f.fi, f.fj]], { t: 'furnace', hx: .5, hz: .5, ry: f.ry })) { used.push(f); const ox = f.d === 'x' ? .62 : 0, oz = f.d === 'z' ? .62 : 0; flame(f.fi + ox * .55, .5, f.fj + oz * .55, { s: .55, room: r.n, int: .75, dist: 7, lx: f.fi + ox * 1.6, lz: f.fj + oz * 1.6 }); }
      const a = spots().find(([i, j]) => i > r.x0 + 1 && i < r.x1 - 1 && j > r.z0 + 1); if (a) put(r, [a], { t: 'anvil', hx: .4, hz: .26 });
    }
    /* spike plates */
    if (!r.boss && r.kind !== 'start' && (r.n === 1 || R.chance(.5))) for (let k = 0; k < 24; k++) {
      const [i, j] = R.pick(spots()), n = [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]]; if (i < r.x0 + 2 || j < r.z0 + 2 || i > r.x1 - 3 || j > r.z1 - 3 || !n.every(([a, b]) => freeC(a, b))) continue;
      const s = { t: 'spikes', x: i + .5, z: j + .5, cells: n.map(([a, b]) => id(a, b)), ph: R.range(0, 3), up: 0, armed: true, room: r.n }; for (const c of s.cells) { trap[c] = s; keep[c] = 1; } L.spikes.push(s); break;
    }
    /* chest against a far wall */
    if (r.kind !== 'start' && (r.kind !== 'stairs' || R.chance(.5))) for (const f of R.shuffle(faces.slice())) {
      if (!far(f, 1.6) || !freeC(f.fi, f.fj)) continue; const p = put(r, [[f.fi, f.fj]], { t: 'chest', hx: .42, hz: .36, ry: f.ry, open: 0 }); if (p) { if (f.d === 'x')[p.hx, p.hz] = [.36, .42]; used.push(f); L.chests.push(p); keep[id(f.fi + (f.d === 'x' ? 1 : 0), f.fj + (f.d === 'z' ? 1 : 0))] = 1; break; }
    }
    /* breakable clutter hugging walls */
    let nc = r.boss ? 5 : R.int(4, 8); for (const [i, j] of spots()) { if (nc <= 0) break; if (wallSide(i, j) < 1 || hash2(i * .5 | 0, j * .5 | 0) < .35) continue; if (put(r, [[i, j]], { t: R.chance(.5) ? 'crate' : 'barrel', r: .37, breakable: true, ry: R.range(-.3, .3), s: R.range(.85, 1.05) })) nc--; }
    /* loose decoration, no collision */
    for (const [i, j] of spots().slice(0, 9)) { const ws = wallSide(i, j); if (ws) deco(R.chance(theme === 2 ? .25 : .6) ? 'rubble' : 'bones', i + R.range(-.2, .2), j + R.range(-.2, .2), { ry: R.range(0, 6), seed: R.next() * 99, n: R.int(3, 7) }); else if (R.chance(theme === 2 ? .8 : .4)) deco('bones', i + R.range(-.3, .3), j + R.range(-.3, .3), { ry: R.range(0, 6), seed: R.next() * 99, n: R.int(2, 5) }); }
    for (const f of R.shuffle(faces.slice())) { if (!far(f, 1.5)) continue; const q = R.next(); if (q < .3 && f.h > 2.3) { deco('banner', f.x, f.z, { ry: f.ry, seed: R.next() }); used.push(f); } else if (q < .45) { deco(theme === 2 ? 'niche' : 'chain', f.x, f.z, { ry: f.ry, seed: R.next() }); used.push(f); } else if (theme === 2 && q < .75) { deco('niche', f.x, f.z, { ry: f.ry, seed: R.next() }); used.push(f); } }
    for (const f of faces) if (f.d === 'z' && wallH[id(f.i - 1, f.j)] > 2 && cell[id(f.i - 1, f.j + 1)] === WALL && wallH[id(f.i - 1, f.j + 1)] > 2) deco('web', f.i - .5, f.j + .5, { h: Math.min(f.h, 2.8) });
    if (theme === 2 || R.chance(.35)) for (const [i, j] of spots().filter(([i, j]) => wallSide(i, j)).slice(0, 3)) { deco('candles', i, j, { seed: R.next() * 50 }); flame(i, .36, j, { s: .2, light: false, room: r.n }); flame(i + .16, .26, j + .1, { s: .17, light: false, room: r.n }); }
    for (let k = 0; k < 7; k++) { const [i, j] = R.pick(spots()); L.cracks.push([i, j]); }
    const nP = Math.round(th.wet * R.range(1, 2.4)); for (let k = 0; k < nP; k++) { const s = spots()[0]; if (s) L.puddles.push({ x: s[0] + R.range(-.4, .4), z: s[1] + R.range(-.4, .4), r: R.range(.9, 1.9) }); }

    /* monsters: every room is occupied */
    const m0 = r.mouths[0], gid = 'r' + r.n, S = (kind, n, o = {}) => {
      const near = L.start && r.kind === 'start' ? L.start : null;
      const c = spots().filter(([i, j]) => { if (near) { const d = hyp(i - near.x, j - near.z); return d > 3 && d < 7.5; } return r.mouths.every(m => hyp(i - m.i, j - m.j) > 4) && hyp(i - m0.i, j - m0.j) > 4; });
      for (let k = 0; k < n && c.length; k++) { const q = c[(k * (kind === 'rat' ? 1 : 5)) % c.length]; if (L.spawns.some(s => s.i === q[0] && s.j === q[1])) { n++; if (n > 40) break; continue; } L.spawns.push({ kind, i: q[0], j: q[1], room: r.n, gid, ...o }); }
    }, extra = Math.min(5, Math.floor(depth * .6));
    if (r.boss) { S('rat', 2 + (depth > 5 ? 2 : 0)); return; }
    if (depth === 1) { if (r.kind === 'start') { S('skeleton', 1); S('rat', 2); } else if (r.kind === 'hall') { S('slime', 1); S('skeleton', 1); S('rat', 2); } else if (r.kind === 'key') { S('skeleton', 2); S('rat', 2); } else { S('slime', 1); S('rat', 2); } return; }
    const pack = R.int(0, 4);
    if (pack === 0) { S('skeleton', 2 + (extra > 1 ? 1 : 0)); S('rat', 1 + extra); } else if (pack === 1) { S('rat', 4 + extra); S('slime', extra > 1 ? 1 : 0); } else if (pack === 2) { S('slime', 2 + (extra > 1 ? 1 : 0)); S('skeleton', 1 + (extra > 2 ? 1 : 0)); } else if (pack === 3) { S('skeleton', 1 + (extra >> 1)); S('slime', 1); S('rat', 2 + (extra >> 1)); } else { S('skeleton', 3 + (extra >> 1)); }

    function bars() {
      for (const [sx, sz] of R.shuffle([[0, 0], [1, 0], [0, 1]])) {
        const w = R.int(2, 3), h = R.int(2, 3), ax = sx ? r.x1 - w + 1 : r.x0, az = sz ? r.z1 - h + 1 : r.z0, inside = [], line = []; let ok = true;
        for (let j = az - (sz ? 1 : 0); j < az + h + (sz ? 0 : 1); j++) for (let i = ax - (sx ? 1 : 0); i < ax + w + (sx ? 0 : 1); i++) { if (!freeC(i, j) || roomId[id(i, j)] !== r.n) { ok = false; break; } (i >= ax && i < ax + w && j >= az && j < az + h ? inside : line).push([i, j]); }
        if (!ok) continue; r.sealed ??= new Set(); for (const [i, j] of inside) r.sealed.add(id(i, j)); const done = [];
        const bi = sx ? ax - 1 : ax + w, bj = sz ? az - 1 : az + h;
        const p = put(r, line, { t: 'bars', x: ax, z: az, line, bi, bj, hx: .5, hz: .5, perCell: true });
        if (!p) { for (const [i, j] of inside) r.sealed.delete(id(i, j)); continue; }
        for (const [i, j] of inside) { keep[id(i, j)] = 1; if (R.chance(.6)) deco('bones', i, j, { ry: R.range(0, 6), seed: R.next() * 99, n: R.int(3, 6) }); }
        break;
      }
    }
  }

  function corridor(k) {
    const len = k.to - k.from + 1, mid = Math.round((k.from + k.to) / 2) + (k.door ? (k.door[k.hor ? 'x' : 'z'] === k.from ? 1 : -1) : 0);
    if (len >= 5 && !k.locked && (k.n === 0 && depth === 1 ? true : R.chance(.38))) {
      const b = { t: 'blade', hor: k.hor, x: k.hor ? mid : k.c + .5, z: k.hor ? k.c + .5 : mid, ph: R.range(0, 6), lat: 0, hitT: new Map() }; k.blade = b; L.blades.push(b); L.props.push({ ...b, t: 'gantry', deco: true });
      for (let s = 0; s < 2; s++) { const c = k.hor ? id(mid, k.c + s) : id(k.c + s, mid); trap[c] = b; }
    }
    for (let j = 0; j < 2; j++) if (R.chance(.5)) deco('rubble', k.x + R.range(-1.5, 1.5) * (k.hor ? 1 : .5), k.z + R.range(-1.5, 1.5) * (k.hor ? .5 : 1), { ry: R.range(0, 6), seed: R.next() * 99, n: 3 });
    if (R.chance(.25 * th.wet)) L.puddles.push({ x: k.x, z: k.z, r: 1.3 });
    /* a torch on the corridor's tall wall */
    const fs = []; for (let t = k.from + 1; t < k.to; t++) { const i = k.hor ? t : k.c - 1, j = k.hor ? k.c - 1 : t; if (cell[id(i, j)] === WALL && wallH[id(i, j)] >= 2.3) fs.push([i, j]); }
    if (fs.length) { const [i, j] = fs[fs.length >> 1], x = k.hor ? i : i + .5, z = k.hor ? j + .5 : j; deco('sconce', x, z, { ry: k.hor ? 0 : PI / 2, y: 1.55 }); flame(x + (k.hor ? 0 : .3), 1.86, z + (k.hor ? .3 : 0), { s: .55, int: .8, dist: 8, lx: x + (k.hor ? 0 : .6), lz: z + (k.hor ? .6 : 0) }); }
    if (k.locked || depth === 1 && k.n === 0) return;
    if (R.chance(.8)) { const t = Math.round((k.from + k.to) / 2) + (k.blade ? 1 : 0), q = R.next(), gid = 'k' + k.n; const cs = [0, 1].map(s => k.hor ? [t, k.c + s] : [k.c + s, t]);
      if (q < .55) for (const [i, j] of cs) L.spawns.push({ kind: 'rat', i, j, room: -1, gid }); else L.spawns.push({ kind: q < .8 ? 'skeleton' : 'slime', i: cs[0][0], j: cs[0][1], room: -1, gid }); }
  }
}
