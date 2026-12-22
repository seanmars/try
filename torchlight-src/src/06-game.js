/* ===================================================================
   6. GAME RULES: collision, navigation, combat, monsters, pickups
   The AI and the player feed the same `inp` into heroStep().
   =================================================================== */
const params = new URLSearchParams(location.search);
const G = { phase: 'play', t: 0, depth: 1, gold: 0, slain: 0, time: 0, stop: 0, shake: 0, hurt: 0, fade: 0, key: false, potions: 1, runSeed: 1, runs: 0, boss: null, calm: 0, lastFight: 0, purchases: 0, chests: 0, firsts: {}, log: [], msg: null, dmgDealt: 0, unstick: 0 };
let L = null, mons = [], RA = new RNG(1);
const mark = n => { if (!(n in G.firsts)) G.firsts[n] = +G.time.toFixed(1); };
const say = (text, dur = 2.4) => { G.msg = { text, t: dur }; };
const shake = v => { G.shake = Math.min(1, G.shake + v); };
const hitStop = v => { G.stop = Math.max(G.stop, v); };

/* ---------- collision: circles against wall cells and prop shapes ---------- */
function pushOut(x, z, r, out, bs) {
  let hit = false;
  for (let j = Math.round(z - r); j <= Math.round(z + r); j++) for (let i = Math.round(x - r); i <= Math.round(x + r); i++) {
    const c = j * L.W + i, w = L.cell[c] !== FLOOR; let cx = i, cz = j, hx = .5, hz = .5;
    if (!w) { const p = L.solid[c]; if (!p) continue; if (!p.perCell && p.t !== 'stairs') { cx = p.x; cz = p.z; } if (p.t === 'door') { if (p.hor) cz = j; else cx = i; }
      if (p.r) { const dx = x - cx, dz = z - cz, d = hyp(dx, dz) || 1e-4, o = r + p.r - d; if (o > 0) { hit = true; if (out) { x += dx / d * o; z += dz / d * o; } else return true; } continue; }
      hx = p.hx ?? .5; hz = p.hz ?? .5; }
    const nx = clamp(x, cx - hx, cx + hx), nz = clamp(z, cz - hz, cz + hz); let dx = x - nx, dz = z - nz, d = hyp(dx, dz);
    if (d >= r) continue; hit = true; if (!out) return true;
    if (d > 1e-5) { x += dx / d * (r - d); z += dz / d * (r - d); }
    else { const a = x - (cx - hx), b = cx + hx - x, e = z - (cz - hz), f = cz + hz - z, m = Math.min(a, b, e, f); if (m === a) x = cx - hx - r; else if (m === b) x = cx + hx + r; else if (m === e) z = cz - hz - r; else z = cz + hz + r; }
  }
  if (out) { out.x = x; out.z = z; } return hit;
}
const _o = { x: 0, z: 0 };
function moveActor(a, dx, dz) {
  const len = hyp(dx, dz), n = Math.max(1, Math.ceil(len / .1)), sx = a.x, sz = a.z; let hit = false;
  for (let k = 0; k < n; k++) { hit = pushOut(a.x + dx / n, a.z + dz / n, a.r, _o) || hit; pushOut(_o.x, _o.z, a.r, _o); a.x = _o.x; a.z = _o.z; }
  a.moved = hyp(a.x - sx, a.z - sz); return hit;
}
/* swept circle test used for line of walk and path smoothing */
function clearLine(x0, z0, x1, z1, r, traps) {
  const d = hyp(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(d / .2)); for (let k = 1; k <= n; k++) { const x = lerp(x0, x1, k / n), z = lerp(z0, z1, k / n); if (pushOut(x, z, r, null)) return false; if (traps && k * .2 > .3) { const t = L.trap[L.id(Math.round(x), Math.round(z))]; if (t && t.t === 'spikes') return false; } } return true;
}
/* sight ignores low props but not walls or closed doors */
function sight(x0, z0, x1, z1) { const d = hyp(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(d / .3)); for (let k = 1; k < n; k++) { const c = L.id(Math.round(lerp(x0, x1, k / n)), Math.round(lerp(z0, z1, k / n))); if (L.cell[c] !== FLOOR || L.solid[c] && L.solid[c].t === 'door') return false; } return true; }

/* ---------- navigation: one Dijkstra field from the hero serves hero paths and monster pursuit ---------- */
const NAV = { d: null, p: null, cell: -1, t: 0, dirty: true };
const heap = []; const hpush = (k, v) => { let i = heap.length; heap.push([k, v]); while (i > 0) { const p = i - 1 >> 1; if (heap[p][0] <= k) break; heap[i] = heap[p]; i = p; } heap[i] = [k, v]; };
const hpop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { let i = 0; for (; ;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= l[0]) break; heap[i] = heap[c]; i = c; } heap[i] = l; } return r; };
const passable = c => L.cell[c] === FLOOR && (!L.solid[c] || L.solid[c].pass);
function navField() {
  const c0 = L.id(Math.round(hero.x), Math.round(hero.z)); if (!NAV.dirty && c0 === NAV.cell && NAV.t < .4) return; NAV.cell = c0; NAV.t = 0; NAV.dirty = false;
  const { W, H } = L, N = W * H, D = NAV.d && NAV.d.length === N ? NAV.d : (NAV.d = new Float32Array(N), NAV.p = new Int32Array(N), NAV.d), Pn = NAV.p; D.fill(1e9); Pn.fill(-1); D[c0] = 0; heap.length = 0; hpush(0, c0);
  while (heap.length) {
    const [k, c] = hpop(); if (k > D[c] + 1e-3) continue; /* D is float32, k is double */
    for (const [dx, dz] of N8) { const e = c + dx + dz * W; if (!passable(e)) continue; if (dx && dz && (!passable(c + dx) || !passable(c + dz * W))) continue; const t = L.trap[e], w = k + (dx && dz ? 1.414 : 1) + (t ? (t.t === 'spikes' ? 6 : 1.5) : 0); if (w < D[e]) { D[e] = w; Pn[e] = c; hpush(w, e); } }
  }
}
const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
/* walkable cell for a target; solid targets resolve to their closest reachable neighbour */
function reachCell(x, z) { const c = L.id(Math.round(x), Math.round(z)); if (passable(c)) return NAV.d[c] < 1e8 ? c : -1; let b = -1; for (const [dx, dz] of N8) { const e = c + dx + dz * L.W; if (passable(e) && NAV.d[e] < 1e8 && (b < 0 || NAV.d[e] + (dx && dz ? .6 : 0) < NAV.d[b])) b = e; } return b; }
/* an actor squeezed into a blocked cell only counts from the side it can really be touched from */
function reachActor(m) { const c = L.id(Math.round(m.x), Math.round(m.z)); if (passable(c)) return NAV.d[c]; let b = 1e9; for (const [dx, dz] of N8) { const e = c + dx + dz * L.W; if (passable(e) && NAV.d[e] < b && clearLine(e % L.W, e / L.W | 0, m.x, m.z, .08)) b = NAV.d[e]; } return b; }
const reachDist = (x, z) => { const c = reachCell(x, z); return c < 0 ? 1e9 : NAV.d[c]; };

/* ---------- drops ---------- */
function drop(kind, x, z, val = 1, burst = 1) { const d = drops.find(q => !q.on); if (!d) { if (kind === 'coin') G.gold += val; else G.potions++; return; } d.on = true; d.kind = kind; d.val = val; d.x = x; d.z = z; d.y = .4; const a = rnd(TAU), s = rnd(1, 3) * burst; d.vx = Math.cos(a) * s; d.vz = Math.sin(a) * s; d.vy = rnd(3, 5.5); d.t = 0; d.r = .1; d.pull = false; d.bl = 0; d.m.geometry = DROP[kind]; }
function updateDrops(dt) {
  for (const d of drops) {
    if (!d.on) continue; d.t += dt; const dx = hero.x - d.x, dz = hero.z - d.z, D = hyp(dx, dz);
    if (hero.st !== 'dead' && d.t > .45 && D < 3.3 && (d.pull || D < 1.3 || sight(d.x, d.z, hero.x, hero.z))) d.pull = true;
    if (d.pull) { const s = Math.min(13, 4 + (d.t) * 5); d.vx = damp(d.vx, dx / (D || 1) * s, 14, dt); d.vz = damp(d.vz, dz / (D || 1) * s, 14, dt); d.y = damp(d.y, .75, 8, dt); d.x += d.vx * dt; d.z += d.vz * dt; if (D < .42) { d.on = false; if (d.kind === 'coin') { G.gold += d.val; mark('coins'); SFX.coin(); emit(hero.x, 1, hero.z, rnd(-1, 1), 2, rnd(-1, 1), .3, 2, C('#ffd070'), 1); } else { G.potions = Math.min(3, G.potions + 1); mark('potionFound'); SFX.potion(); } } if (D > 6) d.pull = false; }
    else { d.vy -= 16 * dt; d.y += d.vy * dt; if (d.y < .1) { d.y = .1; d.vy *= -.42; d.vx *= .6; d.vz *= .6; if (Math.abs(d.vy) < .5) d.vy = 0; else if (d.kind === 'coin' && d.t < 1) SFX.clink(); } pushOut(d.x + d.vx * dt, d.z + d.vz * dt, .12, _o); d.x = _o.x; d.z = _o.z; }
  }
}

/* ---------- hits ---------- */
const sparks = (x, y, z, n, col, sp = 4, dx = 0, dz = 0) => { for (let i = 0; i < n; i++) { const a = rnd(TAU), s = rnd(.3, 1) * sp; emit(x, y, z, Math.cos(a) * s + dx * sp * .7, rnd(.5, 1) * sp * .8, Math.sin(a) * s + dz * sp * .7, rnd(.18, .5), rnd() < .3 ? 3 : 2, Array.isArray(col[0]) ? col[Math.random() * col.length | 0] : col, 1, 11, 1.2, 2.2); } };
const dust = (x, z, n, s = 1) => { for (let i = 0; i < n; i++) { const a = rnd(TAU); emit(x + Math.cos(a) * .2, .08, z + Math.sin(a) * .2, Math.cos(a) * s * rnd(.4, 1.2), rnd(.2, .9), Math.sin(a) * s * rnd(.4, 1.2), rnd(.25, .6), 2, DUST[i & 1], 0, 0, 4); } };
function hurtMonster(m, dmg, dx, dz, kb, o = {}) {
  if (m.hp <= 0) return false; const heavy = o.heavy, y = m.kind === 'rat' ? .35 : m.kind === 'boss' ? 1.2 : m.kind === 'slime' ? .4 : .95;
  if (m.kind === 'skeleton' && o.sword && m.guard > 0 && m.st !== 'windup' && m.st !== 'stun') {
    const f = Math.abs(angDiff(m.yaw, Math.atan2(-dx, -dz))) < 1.15; if (f) { m.guardHits++; SFX.clang(); sparks(m.x - dx * .35, 1.05, m.z - dz * .35, 9, [C('#fff0c0'), C('#ffc060')], 4.5, -dx, -dz); hitStop(.045); shake(.12); m.kx += dx * 2; m.kz += dz * 2; mark('blocked'); if (heavy || m.guardHits >= 2) { m.guard = 0; m.guardCd = 3; setSt(m, 'stun', .95); SFX.crack(); mark('guardBreak'); } return true; }
  }
  if (m.kind === 'skeleton' && m.st === 'stun') dmg *= 1.25; m.hp -= dmg; m.flash = .09; m.aggro = true; G.dmgDealt += dmg; alertGroup(m); const kk = kb / Math.sqrt(m.mass) * (m.kind === 'boss' ? .35 : 1); m.kx += dx * kk; m.kz += dz * kk;
  const col = m.kind === 'slime' ? [GOO, C('#93b85a')] : m.kind === 'skeleton' ? [BONEC, C('#fff0c0'), C('#ffb050')] : [BLOOD, C('#ff8040'), C('#ffd090')];
  for (let i = 0; i < (heavy ? 12 : 8); i++) { const a = Math.atan2(dx, dz) + rnd(-.9, .9), s = rnd(2, 6); const c = col[Math.random() * col.length | 0]; emit(m.x - dx * m.r * .6, y, m.z - dz * m.r * .6, Math.sin(a) * s, rnd(1, 4), Math.cos(a) * s, rnd(.2, .55), rnd() < .35 ? 3 : 2, c, i % 3 ? 0 : 1, 13, 1.5, i % 3 ? 1 : 2); }
  if (m.kind === 'skeleton' && rnd() < .7) gib(rnd() < .5 ? 'rib' : 'bone', m.x, y, m.z, dx * 2 + rnd(-1, 1), rnd(2, 4), dz * 2 + rnd(-1, 1), 14, .6);
  if (m.kind === 'slime') splat(m.x + dx * .5, m.z + dz * .5, rnd(.18, .3)); if (m.kind === 'rat' && rnd() < .5) splat(m.x + dx * .3, m.z + dz * .3, .2, true);
  if (m.hp <= 0) { killMonster(m, dx, dz, heavy); return true; }
  SFX.hit(m.kind, heavy); if (m.kind === 'rat') SFX.squeal(); if (o.src === 'hero') { hitStop(heavy ? .085 : .055); shake(heavy ? .3 : .17); }
  if (m.kind === 'boss') { m.poise -= dmg; if (m.poise <= 0 && !['charge', 'slam', 'sweep'].includes(m.st)) { m.poise = 15 + 5 * G.depth; endMTele(m); setSt(m, 'stun', 1.1); } }
  else if (m.kind === 'slime' && m.size === 2) splitSlime(m, dx, dz);
  else if (m.st !== 'stun' || m.kind !== 'skeleton') { endMTele(m); setSt(m, 'stun', m.kind === 'skeleton' ? .34 : .28); m.y = 0; }
  return true;
}
function splitSlime(m, dx, dz) {
  mark('slimeSplit'); SFX.squelch(); m.gone = true; m.hp = 0; scene.remove(m.rig.root); endMTele(m); for (const s of [-1, 1]) { const q = spawn('slime', m.x - dz * s * .3, m.z + dx * s * .3, { size: 1, room: m.room, gid: m.gid }); q.aggro = true; q.kx = -dz * s * 5 + dx * 3; q.kz = dx * s * 5 + dz * 3; setSt(q, 'stun', .45); q.flash = .08; q.y = .2; pushOut(q.x, q.z, q.r, _o); q.x = _o.x; q.z = _o.z; } splat(m.x, m.z, .5); for (let i = 0; i < 6; i++) gib('goo', m.x, .4, m.z, rnd(-3, 3), rnd(2, 4), rnd(-3, 3), 12, rnd(.6, 1.2)); shake(.15);
}
function killMonster(m, dx, dz, heavy) {
  m.gone = true; endMTele(m); scene.remove(m.rig.root); G.slain++; mark('kill'); hitStop(m.kind === 'boss' ? .2 : .085); shake(m.kind === 'boss' ? .9 : .28); SFX.kill(m.kind); const v = () => [dx * rnd(1, 5) + rnd(-2.2, 2.2), rnd(2, 6), dz * rnd(1, 5) + rnd(-2.2, 2.2)];
  if (m.kind === 'skeleton') { gib('skull', m.x, 1.5, m.z, ...v()); gib('helm', m.x, 1.6, m.z, ...v()); for (let i = 0; i < 7; i++) gib(i < 4 ? 'bone' : 'rib', m.x, .5 + i * .13, m.z, ...v()); dust(m.x, m.z, 6); }
  else if (m.kind === 'boss') { gib('skull', m.x, 2, m.z, ...v(), 30, 1.7); for (let i = 0; i < 20; i++) gib(i % 3 ? 'bone' : 'hoop', m.x + rnd(-.4, .4), .5 + i * .08, m.z + rnd(-.4, .4), ...v(), 30, 1.4); sparks(m.x, 1.2, m.z, 40, EMB, 8); splat(m.x, m.z, 1.1, true); mark('bossKill'); G.boss = null; for (const q of mons) if (!q.gone && q.kind === 'rat' && q.summoned) setSt(q, 'flee', 2); }
  else if (m.kind === 'slime') { splat(m.x, m.z, m.size === 2 ? .8 : .55); for (let i = 0; i < 7; i++) gib('goo', m.x, .3, m.z, ...v(), 14, rnd(.6, 1.3)); }
  else { splat(m.x, m.z, .4, true); for (let i = 0; i < 4; i++) gib('fur', m.x, .3, m.z, ...v(), 14, rnd(.6, 1)); gib('rib', m.x, .3, m.z, ...v(), 14, .6); }
  sparks(m.x, .8, m.z, heavy ? 12 : 7, EMB, 4, dx, dz); const g = KIND[m.kind].gold; let n = Math.round(RA.range(g[0], g[1])); if (m.kind === 'slime' && m.size === 1) n = 1; const val = 1 + Math.floor(G.depth / 4); for (let i = 0; i < n; i++) drop('coin', m.x, m.z, val, m.kind === 'boss' ? 1.8 : 1); if (RA.chance(m.kind === 'boss' ? 1 : .025)) drop('potion', m.x, m.z);
  if (m.kind === 'boss' && L.key === null) { L.key = { x: m.x, z: m.z, y: 1, taken: false, room: m.room, mesh: new T.Mesh(propGeo.key, matLoose) }; const c = reachCell(m.x, m.z); if (c >= 0) { L.key.x = c % L.W; L.key.z = c / L.W | 0; } L.group.add(L.key.mesh); }
}
function hurtHero(dmg, sx, sz, kb, src) {
  const h = hero; if (h.inv > 0 || h.st === 'dead' || G.phase !== 'play' || (h.st === 'dodge' && h.t < .36)) return false;
  h.hp -= dmg; G.hurt = 1; h.flash = .1; h.inv = .85; h.hurtT = .85; mark('damage'); G.lastHurt = src; const dx = h.x - sx, dz = h.z - sz, d = hyp(dx, dz) || 1; h.kx = dx / d * kb; h.kz = dz / d * kb; hitStop(.07); shake(.4); SFX.hurt(); for (let i = 0; i < 8; i++) emit(h.x, 1, h.z, dx / d * rnd(1, 4) + rnd(-1, 1), rnd(1, 3), dz / d * rnd(1, 4) + rnd(-1, 1), rnd(.25, .5), 2, BLOOD, 0, 12, 1);
  if (h.hp <= 0) { h.hp = 0; h.st = 'dead'; h.t = 0; G.phase = 'dead'; G.t = 0; SFX.die(); shake(.5); mark('death'); return true; }
  h.st = 'flinch'; h.t = 0; h.queue = false; return true;
}

/* ---------- monsters ---------- */
const setSt = (m, st, dur) => { m.st = st; m.t = 0; m.dur = dur; };
const endMTele = m => { if (m.tele) { endTele(m.tele.fx); m.tele = null; } };
function spawn(kind, x, z, o = {}) {
  const K = KIND[kind], sc = 1 + .26 * (G.depth - 1), size = o.size || 2; const m = { kind, x, z, y: 0, vx: 0, vz: 0, kx: 0, kz: 0, yaw: RA.range(0, TAU), r: kind === 'slime' && size === 1 ? .3 : K.r, mass: kind === 'slime' && size === 1 ? .9 : K.mass, hp: 0, size, st: 'idle', t: 0, dur: 1, seed: RA.range(0, 50), aggro: false, guard: 0, guardCd: RA.range(0, 1.5), guardHits: 0, cd: RA.range(.2, .8), spd: 0, ph: RA.range(0, 6), flash: 0, tele: null, poise: 15 + 5 * G.depth, side: RA.chance(.5) ? 1 : -1, ...o };
  m.maxHp = m.hp = K.hp * sc * (kind === 'slime' && size === 1 ? .42 : 1); buildMonster(m); mons.push(m); return m;
}
function alertGroup(m) { for (const q of mons) if (!q.aggro && !q.gone && q.gid === m.gid && q.gid) { q.aggro = true; q.react = RA.range(.1, .4); } }
function mWalk(m, dx, dz, sp, dt, acc = 10) { m.vx = damp(m.vx, dx * sp, acc, dt); m.vz = damp(m.vz, dz * sp, acc, dt); const want = hyp(m.vx, m.vz) * dt; const hit = moveActor(m, m.vx * dt, m.vz * dt); m.spd = m.moved / dt; if (hit && want > .005 && m.moved < want * .4) m.side = m.stuckT > .3 ? (m.stuckT = 0, -m.side) : (m.stuckT = (m.stuckT || 0) + dt, m.side); return hit; }
const face = (m, dt, l = 9) => { m.yaw = dampAng(m.yaw, Math.atan2(hero.x - m.x, hero.z - m.z), l, dt); };
/* direct when the way is clear, otherwise down the hero's distance field */
function navDir(m, dt) {
  m.navT = (m.navT || 0) - dt; if (m.navT > 0) return m.nav; m.navT = .12; const dx = hero.x - m.x, dz = hero.z - m.z, d = hyp(dx, dz) || 1;
  if (d < 1.2 || clearLine(m.x, m.z, hero.x - dx / d * .7, hero.z - dz / d * .7, m.r * .92)) return m.nav = [dx / d, dz / d, true];
  const c = L.id(Math.round(m.x), Math.round(m.z)); let b = -1, bd = NAV.d ? NAV.d[c] : 1e9; if (NAV.d) for (const [ax, az] of N8) { const e = c + ax + az * L.W; if (!passable(e) || ax && az && (!passable(c + ax) || !passable(c + az * L.W))) continue; if (NAV.d[e] < bd) { bd = NAV.d[e]; b = e; } }
  if (b < 0) return m.nav = [dx / d * .5 - dz / d * m.side * .8, dz / d * .5 + dx / d * m.side * .8, false]; const ex = b % L.W - m.x, ez = (b / L.W | 0) - m.z, q = hyp(ex, ez) || 1; return m.nav = [ex / q, ez / q, false];
}
const inSector = (m, x, z, r, range, half, yaw = m.yaw) => { const dx = x - m.x, dz = z - m.z, d = hyp(dx, dz); return d - r < range && (d < .5 || Math.abs(angDiff(yaw, Math.atan2(dx, dz))) < half + Math.asin(Math.min(1, r / Math.max(r, d)))); };
const mDmg = b => b + Math.floor((G.depth - 1) * .9);

function monsterStep(m, dt) {
  const h = hero, dx = h.x - m.x, dz = h.z - m.z, d = hyp(dx, dz), edge = d - m.r - h.r; m.t += dt; m.flash -= dt; m.guard -= dt; m.guardCd -= dt; m.cd -= dt; if (m.torchCd > 0) m.torchCd -= dt; m.spd *= .8;
  if (Math.abs(m.kx) + Math.abs(m.kz) > .05) { moveActor(m, m.kx * dt, m.kz * dt); const k = Math.exp(-8 * dt); m.kx *= k; m.kz *= k; }
  const alive = h.st !== 'dead' && G.phase === 'play', hroom = L.roomId[L.id(Math.round(h.x), Math.round(h.z))];
  if (!m.aggro) {
    if (alive && ((hroom === m.room && m.room >= 0 && d < 11 && sight(m.x, m.z, h.x, h.z)) || d < 6.2 && sight(m.x, m.z, h.x, h.z))) { m.aggro = true; m.react = RA.range(.1, .4); alertGroup(m); SFX.notice(m.kind); }
    else { /* idle: patrol around the room so nothing ever stands frozen */
      if (d > 24) return; if (m.t > m.dur) { if (m.kind === 'slime') { if (m.st !== 'idle') setSt(m, 'idle', RA.range(1, 2.4)); else { m.hop = RA.range(0, TAU); setSt(m, 'hop', .5); } } else { setSt(m, 'idle', RA.range(1, 3)); m.wander = RA.chance(.7) ? RA.range(0, TAU) : null; } }
      if (m.kind === 'slime') { if (m.st === 'hop') { m.y = Math.sin(m.t / m.dur * PI) * .3; m.yaw = dampAng(m.yaw, m.hop, 6, dt); mWalk(m, Math.sin(m.hop), Math.cos(m.hop), 1.2, dt); } else m.y = 0; return; }
      if (m.wander !== null && m.wander !== undefined) { m.yaw = dampAng(m.yaw, m.wander, 5, dt); if (mWalk(m, Math.sin(m.wander), Math.cos(m.wander), m.kind === 'rat' ? 1.7 : .9, dt)) m.wander += 1.8; m.ph += m.moved * (m.kind === 'rat' ? 9 : 3.6); } else mWalk(m, 0, 0, 0, dt); return;
    }
  }
  if (m.st === 'rise') { mWalk(m, 0, 0, 0, dt); face(m, dt, 4); if (m.t > m.dur) setSt(m, 'idle', 0); return; }
  if (m.react > 0) { m.react -= dt; face(m, dt, 12); mWalk(m, 0, 0, 0, dt); return; }
  if (!alive) { endMTele(m); m.guard = 0; if (m.kind === 'slime') { m.y = 0; m.st = 'idle'; } else { setSt(m, 'idle', 9); mWalk(m, 0, 0, 0, dt); } return; }
  G.calm = 0; MON[m.kind](m, dt, d, edge, dx / (d || 1), dz / (d || 1)); m.ph += (m.moved || 0) * (m.kind === 'rat' ? 9 : m.kind === 'boss' ? 2.6 : 3.5); if (m.kind === 'boss' && m.st !== 'charge' && (m.stepAcc = (m.stepAcc || 0) + (m.spd > .3 ? m.moved : 0)) > 1.1) { m.stepAcc = 0; SFX.stomp(.5); shake(.06); }
  m.moved = 0;
}
const MON = {
  /* skeletons: shield up while closing in, long readable wind-up, limited attackers at once */
  skeleton(m, dt, d, edge, nx, nz) {
    if (m.st === 'idle') setSt(m, 'chase', 99); const sp = KIND.skeleton.speed * (1 + .025 * G.depth);
    if (m.st === 'stun') { if (m.t > m.dur) setSt(m, 'chase', 99); mWalk(m, 0, 0, 0, dt); return; }
    if (m.st === 'windup') { if (m.t < m.dur * .7) face(m, dt, 6); mWalk(m, 0, 0, 0, dt); m.tele.t = m.dur - m.t + .05; m.tele.fx.u.uP.value = m.t / m.dur; m.tele.fx.m.rotation.y = m.yaw; m.tele.fx.m.position.set(m.x, .045, m.z); if (m.t > m.dur) { setSt(m, 'swing', .16); m.did = false; SFX.swing(.8); slash(m.x, 1, m.z, m.yaw, -1.2, 1.2, 1, 1.75, '#b9a58a', { dur: .2 }); } return; }
    if (m.st === 'swing') { mWalk(m, Math.sin(m.yaw), Math.cos(m.yaw), 2.2, dt, 30); if (!m.did && m.t > .05) { m.did = true; endMTele(m); const s = (x, z, r) => inSector(m, x, z, r, 1.72, 1); if (s(hero.x, hero.z, hero.r)) hurtHero(mDmg(2), m.x, m.z, 7, 'skeleton'); smashProps(m, 1.6, 1); } if (m.t > m.dur) setSt(m, 'recover', .6); return; }
    if (m.st === 'recover') { mWalk(m, 0, 0, 0, dt); if (m.t > m.dur) { setSt(m, 'chase', 99); m.cd = RA.range(.35, 1.1); if (RA.chance(.55)) { m.guard = 1.3; m.guardHits = 0; } } return; }
    face(m, dt); const busy = mons.filter(q => !q.gone && q.kind === 'skeleton' && (q.st === 'windup' || q.st === 'swing')).length, cap = G.depth > 7 ? 4 : G.depth > 3 ? 3 : 2;
    if (m.guardCd < 0 && m.guard <= 0 && d < 3.4 && d > .9 && (hero.st === 'attack' || RA.chance(dt * .8))) { m.guard = RA.range(.9, 1.6); m.guardCd = m.guard + RA.range(1.4, 2.8); m.guardHits = 0; }
    if (edge < .95 && m.cd < 0 && busy < cap && sight(m.x, m.z, hero.x, hero.z)) { m.guard = 0; setSt(m, 'windup', Math.max(.5, .72 - .015 * G.depth)); const yaw = m.yaw; m.tele = { t: m.dur, fx: telegraph('arc', m.x, m.z, yaw, 1.75, 1), hits: (x, z, r) => inSector(m, x, z, r, 1.8, 1.02) }; SFX.windup(); return; }
    const want = m.cd > 0 || busy >= cap ? 1.35 : .7; if (edge > want) { const [a, b] = navDir(m, dt); const s = edge < 2.4 ? m.side * .35 : 0; mWalk(m, a - b * s, b + a * s, sp * (m.guard > 0 ? .7 : 1), dt); } else if (edge < want - .45) mWalk(m, -nx, -nz, sp * .6, dt); else mWalk(m, -nz * m.side, nx * m.side, sp * .45, dt);
  },
  /* rats: dart in, bite, dart out */
  rat(m, dt, d, edge, nx, nz) {
    const sp = KIND.rat.speed * (1 + .015 * G.depth); if (m.st === 'idle') setSt(m, 'chase', 99);
    if (m.st === 'stun') { if (m.t > m.dur) { setSt(m, 'away', RA.range(.3, .6)); m.aw = Math.atan2(-nx, -nz) + RA.range(-.7, .7); } mWalk(m, 0, 0, 0, dt); return; }
    if (m.st === 'flee') { const a = Math.atan2(-nx, -nz) + Math.sin(m.t * 9 + m.seed) * .5; m.yaw = dampAng(m.yaw, a, 16, dt); if (mWalk(m, Math.sin(m.yaw), Math.cos(m.yaw), sp * 1.1, dt, 16)) m.yaw += m.side * 5 * dt; if (m.t > m.dur) setSt(m, 'chase', 99); return; }
    if (m.st === 'crouch') { face(m, dt, 14); mWalk(m, 0, 0, 0, dt, 20); m.tele.t = m.dur - m.t + .05; if (m.t > m.dur) { m.tele = null; setSt(m, 'lunge', .3); m.did = false; m.lx = Math.sin(m.yaw); m.lz = Math.cos(m.yaw); SFX.squeal(.6); } return; }
    if (m.st === 'lunge') { m.y = Math.sin(sat(m.t / m.dur) * PI) * .28; moveActor(m, m.lx * 8.2 * dt, m.lz * 8.2 * dt); if (!m.did && edge < .14) { m.did = true; if (hurtHero(mDmg(1), m.x, m.z, 3.5, 'rat')) { m.kx = -nx * 4; m.kz = -nz * 4; } } if (m.t > m.dur) { m.y = 0; setSt(m, 'away', RA.range(.55, 1.05)); m.aw = Math.atan2(-nx, -nz) + RA.range(-1.1, 1.1); m.cd = RA.range(.5, 1.2); } return; }
    if (m.st === 'away') { m.yaw = dampAng(m.yaw, m.aw, 13, dt); if (mWalk(m, Math.sin(m.yaw), Math.cos(m.yaw), sp, dt, 14)) m.aw += m.side * 7 * dt; if (m.t > m.dur || d > 5) setSt(m, 'chase', 99); return; }
    const [a, b, direct] = navDir(m, dt); if (direct && edge < 1.55 && m.cd < 0) { setSt(m, 'crouch', .27); const lx = nx, lz = nz; m.tele = { t: .3, fx: null, hits: (x, z, r) => { const px = x - m.x, pz = z - m.z, al = px * lx + pz * lz; return al > 0 && al < 2.6 && Math.abs(px * lz - pz * lx) < .5 + r; } }; return; }
    let vx = a, vz = b; if (direct) { const w = edge < 2.2 && m.cd > 0 ? 1.3 : Math.sin(m.t * 5 + m.seed) * .55; vx = a - b * w * m.side; vz = b + a * w * m.side; if (edge < 1.2 && m.cd > 0) { vx -= a * 1.4; vz -= b * 1.4; } } const q = hyp(vx, vz) || 1; m.yaw = dampAng(m.yaw, Math.atan2(vx, vz), 12, dt); mWalk(m, vx / q, vz / q, sp * (m.cd > 0 && edge < 3 ? .72 : 1), dt, 9);
  },
  /* slimes: crouch, hop, squash; the landing is the attack */
  slime(m, dt, d, edge, nx, nz) {
    const small = m.size === 1; if (m.st === 'idle') setSt(m, 'charge', RA.range(.3, .6));
    if (m.st === 'stun') { m.y = Math.max(0, m.y - 2 * dt); mWalk(m, 0, 0, 0, dt); if (m.t > m.dur) setSt(m, 'charge', RA.range(.45, .8)); return; }
    if (m.st === 'charge') { m.y = 0; face(m, dt, 7); mWalk(m, 0, 0, 0, dt); if (m.t > m.dur) { const [a, b] = m.scared > 0 ? [-nx, -nz] : navDir(m, dt); const len = Math.min(small ? 1.9 : 1.65, Math.max(.5, d - .1)) * RA.range(.9, 1.05); m.scared = 0; m.hx = a; m.hz = b; m.hv = len / .55; setSt(m, 'hop', .55); SFX.squelch(.4); const R = small ? .62 : .95, tx = m.x + a * len, tz = m.z + b * len; if (d < 3.2) m.tele = { t: .55, fx: telegraph('circle', tx, tz, 0, R, 4), hits: (x, z, r) => hyp(x - tx, z - tz) < R + r * .6 }; } return; }
    if (m.st === 'hop') { const p = sat(m.t / m.dur); m.y = Math.sin(p * PI) * (small ? .6 : .8); m.yaw = dampAng(m.yaw, Math.atan2(m.hx, m.hz), 12, dt); moveActor(m, m.hx * m.hv * dt, m.hz * m.hv * dt); if (m.tele) { m.tele.t = m.dur - m.t; m.tele.fx.u.uP.value = p; } if (m.t > m.dur) { m.y = 0; const R = small ? .62 : .95, near = hyp(hero.x - m.x, hero.z - m.z) < R + hero.r * .6; if (m.tele && near) hurtHero(mDmg(small ? 1 : 2), m.x, m.z, 5, 'slime'); endMTele(m); setSt(m, 'land', .45); SFX.squelch(small ? .5 : .9); splat(m.x, m.z, small ? .25 : .4); for (let i = 0; i < 5; i++) emit(m.x, .1, m.z, rnd(-2, 2), rnd(1, 2.5), rnd(-2, 2), .35, 2, GOO, 0, 12); } return; }
    mWalk(m, 0, 0, 0, dt); if (m.t > m.dur) setSt(m, 'charge', RA.range(.4, .75) * (small ? .7 : 1));
  },
  /* the Gaoler: slam, sweep, charge, summon */
  boss(m, dt, d, edge, nx, nz) {
    G.boss = m; const sp = KIND.boss.speed + .05 * G.depth, hits = m.tele && m.tele.hits; if (m.st === 'idle') { setSt(m, 'roar', 1); SFX.roar(); shake(.4); }
    if (m.st === 'stun') { mWalk(m, 0, 0, 0, dt); if (m.t > m.dur) setSt(m, 'chase', 99); return; }
    if (m.st === 'roar') { mWalk(m, 0, 0, 0, dt); face(m, dt); if (m.t > m.dur) { if (m.summon) { m.summon = false; for (let i = 0; i < 3 + (G.depth > 6 ? 1 : 0); i++) { const c = freeSpot(m.room, 3, 6); if (c) { const q = spawn('rat', c[0], c[1], { room: m.room, summoned: true, gid: 'sum' }); q.aggro = true; dust(q.x, q.z, 8, 2); } } } setSt(m, 'chase', 99); m.cd = .4; } return; }
    if (m.st === 'slamW' || m.st === 'sweepW' || m.st === 'chargeW') { mWalk(m, 0, 0, 0, dt); if (m.t < m.dur * .55 && m.st !== 'slamW') { face(m, dt, 5); m.tele.fx.m.rotation.y = m.yaw; m.tele.yaw = m.yaw; } m.tele.t = m.dur - m.t + .06; m.tele.fx.u.uP.value = m.t / m.dur; if (m.t > m.dur) { m.did = false; if (m.st === 'slamW') setSt(m, 'slam', .55); else if (m.st === 'sweepW') { setSt(m, 'sweep', .34); SFX.swing(1.4); slash(m.x, 1.1, m.z, m.yaw, -1.5, 1.5, 1.9, 3, '#ff9a50', { dur: .34 }); } else { setSt(m, 'charge', 1.1); m.lx = Math.sin(m.yaw); m.lz = Math.cos(m.yaw); SFX.roar(.6); } } return; }
    if (m.st === 'slam') { if (!m.did && m.t > .07) { m.did = true; const te = m.tele; if (te && te.hits(hero.x, hero.z, hero.r)) hurtHero(mDmg(3), te.x, te.z, 10, 'boss'); shake(.75); SFX.stomp(1.4); for (let i = 0; i < 26; i++) { const a = i / 26 * TAU; emit(te.x + Math.cos(a) * .4, .1, te.z + Math.sin(a) * .4, Math.cos(a) * 6, rnd(.5, 2), Math.sin(a) * 6, .45, 3, DUST[i & 1], 0, 3, 3); } sparks(te.x, .3, te.z, 16, EMB, 6); for (let i = 0; i < 4; i++) gib('stone', te.x, .2, te.z, rnd(-3, 3), rnd(3, 6), rnd(-3, 3), 14); smashAt(te.x, te.z, 2); endMTele(m); } if (m.t > m.dur) { setSt(m, 'recover', .7); m.cd = .9; } return; }
    if (m.st === 'sweep') { if (!m.did && m.t > .1) { m.did = true; if (inSector(m, hero.x, hero.z, hero.r, 2.9, 1.45)) hurtHero(mDmg(2), m.x, m.z, 10, 'boss'); smashProps(m, 2.9, 1.4); endMTele(m); } if (m.t > m.dur) { setSt(m, 'recover', .6); m.cd = .8; } return; }
    if (m.st === 'charge') { const ox = m.x, oz = m.z; moveActor(m, m.lx * 9.5 * dt, m.lz * 9.5 * dt); m.spd = 6; if (rnd() < .6) dust(m.x, m.z, 2, 1.5); if (!m.did && hyp(hero.x - m.x, hero.z - m.z) < m.r + hero.r + .3) { m.did = true; hurtHero(mDmg(3), ox - m.lx, oz - m.lz, 11, 'boss'); } smashAt(m.x + m.lx * .8, m.z + m.lz * .8, .9); if (m.t > .12 && hyp(m.x - ox, m.z - oz) < 9.5 * dt * .45) { endMTele(m); setSt(m, 'stun', 1.6); shake(.7); SFX.stomp(1.3); mark('bossWall'); for (let i = 0; i < 5; i++) gib('stone', m.x + m.lx * .7, 1, m.z + m.lz * .7, -m.lx * 3 + rnd(-2, 2), rnd(2, 5), -m.lz * 3 + rnd(-2, 2), 14); } else if (m.t > m.dur) { endMTele(m); setSt(m, 'recover', .6); m.cd = .6; } return; }
    if (m.st === 'recover') { mWalk(m, 0, 0, 0, dt); if (m.t > m.dur) setSt(m, 'chase', 99); return; }
    const ph = m.hp / m.maxHp; if ((m.sum || 0) < (ph < .66 ? 1 : 0) + (ph < .33 ? 1 : 0)) { m.sum = (m.sum || 0) + 1; m.summon = true; setSt(m, 'roar', .9); SFX.roar(); shake(.3); return; }
    face(m, dt, 5); if (m.cd < 0) {
      const q = RA.next(); if (edge < 1.5) { if (q < .5) { const D = Math.min(2, d), tx = m.x + nx * D, tz = m.z + nz * D; setSt(m, 'slamW', .95); m.tele = { t: 1, x: tx, z: tz, big: true, fx: telegraph('circle', tx, tz, 0, 1.9, 4), hits: (x, z, r) => hyp(x - tx, z - tz) < 1.9 + r * .5 }; } else { setSt(m, 'sweepW', .8); m.tele = { t: 1, x: m.x, z: m.z, big: true, fx: telegraph('arc', m.x, m.z, m.yaw, 2.9, 1.45), hits: (x, z, r) => inSector(m, x, z, r, 2.9, 1.48) }; } SFX.windup(); return; }
      if (edge > 2.6 && q < .035 && sight(m.x, m.z, hero.x, hero.z)) { setSt(m, 'chargeW', .85); m.tele = { t: 1, x: m.x, z: m.z, big: true, fx: telegraph('rect', m.x, m.z, m.yaw, 9, .95), hits: (x, z, r) => { const px = x - m.x, pz = z - m.z, sx = Math.sin(m.yaw), sz = Math.cos(m.yaw), al = px * sx + pz * sz; return al > -.2 && al < 9.4 && Math.abs(px * sz - pz * sx) < .95 + r; } }; SFX.windup(); return; }
    }
    if (edge > .5) { const [a, b] = navDir(m, dt); mWalk(m, a, b, sp, dt, 5); } else mWalk(m, 0, 0, 0, dt);
  },
};
function freeSpot(room, lo, hi) { const r = L.rooms[room] || L.rooms[0]; for (let k = 0; k < 40; k++) { const i = RA.int(r.x0, r.x1), j = RA.int(r.z0, r.z1), c = L.id(i, j), d = hyp(i - hero.x, j - hero.z); if (L.roomId[c] === r.n && passable(c) && !(r.sealed && r.sealed.has(c)) && d > lo && d < hi) return [i, j]; } return null; }

/* bones pull themselves together: an ambush when the key is lifted, and stragglers when it has been quiet too long */
function ambush(n, kind, lo, hi) { let k = 0; for (let i = 0; i < n; i++) { const c = localSpot(lo, hi); if (!c) continue; const m = spawn(kind, c[0], c[1], { room: L.roomId[L.id(c[0], c[1])], gid: 'amb' }); m.aggro = true; if (kind === 'skeleton') { setSt(m, 'rise', RA.range(.7, 1)); m.rig.body.position.y = .1; } dust(m.x, m.z, 10, 1.6); for (let q = 0; q < 6; q++) emit(m.x + rnd(-.5, .5), .1, m.z + rnd(-.5, .5), 0, rnd(1, 2.4), 0, .6, 2, BONEC, 0, 2, 1); SFX.notice(kind); k++; } if (k) mark('ambush'); return k; }
function localSpot(lo, hi) { for (let k = 0; k < 60; k++) { const a = RA.range(0, TAU), d = RA.range(lo, hi), i = Math.round(hero.x + Math.cos(a) * d), j = Math.round(hero.z + Math.sin(a) * d), c = L.id(i, j); if (i > 1 && j > 1 && i < L.W - 2 && j < L.H - 2 && passable(c) && !L.solid[c] && !L.trap[c] && NAV.d[c] < hi * 1.6 && !mons.some(m => hyp(m.x - i, m.z - j) < 1)) return [i, j]; } return null; }

/* ---------- breakables ---------- */
function breakProp(p, dx = 0, dz = 0) { if (p.broken) return; p.broken = true; for (const c of p.cells) L.solid[c] = null; NAV.dirty = true; p.mesh.visible = false; SFX.wood(); for (let i = 0; i < 6; i++) gib(p.t === 'barrel' && i > 3 ? 'hoop' : 'plank', p.x, .3 + i * .07, p.z, dx * 3 + rnd(-2, 2), rnd(1.5, 4), dz * 3 + rnd(-2, 2), 16, rnd(.7, 1.1)); dust(p.x, p.z, 6); if (RA.chance(.45)) for (let i = RA.int(1, 3); i > 0; i--) drop('coin', p.x, p.z, 1); else if (RA.chance(.03)) drop('potion', p.x, p.z); }
function smashAt(x, z, r) { for (const p of L.props) if (p.breakable && !p.broken && hyp(p.x - x, p.z - z) < r + p.r) breakProp(p, 0, 0); }
function smashProps(a, range, half) { let n = 0; for (const p of L.props) if (p.breakable && !p.broken && inSector(a, p.x, p.z, p.r, range, half)) { const d = hyp(p.x - a.x, p.z - a.z) || 1; breakProp(p, (p.x - a.x) / d, (p.z - a.z) / d); n++; } return n; }

/* ---------- hero ---------- */
const heroDmg = () => 3 + 1.3 * hero.up.sword;
function heroStep(dt, inp) {
  const h = hero; h.t += dt; h.inv -= dt; h.flash -= dt; h.dodgeCd -= dt; h.torchCd -= dt; h.comboT -= dt; h.fightT -= dt; if (h.glowT > 0) h.glowT -= dt * 1.4;
  const il = hyp(inp.mx, inp.mz), ix = il > 1 ? inp.mx / il : inp.mx, iz = il > 1 ? inp.mz / il : inp.mz; let sp = 4.35, tx = ix * sp, tz = iz * sp, acc = 16;
  const free = h.st === 'move';
  if (h.st === 'attack') {
    const a = ATK[h.combo]; if (inp.attack && h.t > .06) h.queue = true;
    const k = h.t < a.hit + .05 ? 1 : 0; tx = Math.sin(h.yaw) * a.step * k * (h.lunge ? 1 : .25); tz = Math.cos(h.yaw) * a.step * k * (h.lunge ? 1 : .25); acc = 24;
    if (!h.did && h.t >= a.hit) { h.did = true; heroSwing(a); }
    if (h.t > a.hit + .07 && inp.dodge && h.dodgeCd <= 0) startDodge(ix, iz);
    else if (h.queue && h.t > a.hit + (a.heavy ? .3 : .14)) startAttack(ix, iz, (h.combo + 1) % 3); else if (h.t > a.dur) { h.st = 'move'; h.t = 0; h.comboT = .35; }
  } else if (h.st === 'dodge') { const p = h.t / .42; tx = h.ddx * lerp(8.2, 4.4, p * p); tz = h.ddz * lerp(8.2, 4.4, p * p); acc = 60; if (h.t > .42) { h.st = 'move'; h.t = 0; dust(h.x, h.z, 4); } }
  else if (h.st === 'flinch') { tx *= .15; tz *= .15; if (h.t > .26) { h.st = 'move'; h.t = 0; } }
  else if (h.st === 'torch') { tx *= .35; tz *= .35; if (!h.did && h.t > .16) { h.did = true; torchSwing(); } if (h.t > .42) { h.st = 'move'; h.t = 0; } }
  else if (h.st === 'drink') { tx *= .35; tz *= .35; if (!h.did && h.t > .4) { h.did = true; G.potions--; h.hp = Math.min(h.maxHp, h.hp + 4); mark('drink'); SFX.drink(); for (let i = 0; i < 16; i++) emit(h.x + rnd(-.3, .3), rnd(.2, 1.4), h.z + rnd(-.3, .3), rnd(-.3, .3), rnd(1, 2.4), rnd(-.3, .3), rnd(.4, .8), 2, C('#ff6a50'), 1, 0, 1, 1.4); h.glowT = .7; } if (h.t > .6) { h.st = 'move'; h.t = 0; } }
  if (free) {
    if (inp.dodge && h.dodgeCd <= 0) startDodge(ix, iz); else if (inp.torch && h.torchCd <= 0) { h.st = 'torch'; h.t = 0; h.did = false; h.torchCd = 1.7; aim(ix, iz, 2.6); SFX.whoosh(); slash(h.x, 1.15, h.z, h.yaw, 1.5, -1.5, .9, 2, '#ff7a20', { dur: .32 }); mark('torchSwing'); }
    else if (inp.attack) startAttack(ix, iz, h.comboT > 0 ? (h.combo + 1) % 3 : 0); else if (inp.potion && G.potions > 0 && h.hp < h.maxHp) { h.st = 'drink'; h.t = 0; h.did = false; }
    else if (il > .1) h.yaw = dampAng(h.yaw, Math.atan2(ix, iz), 13, dt);
  }
  h.vx = damp(h.vx, tx, acc, dt); h.vz = damp(h.vz, tz, acc, dt); const kk = Math.exp(-9 * dt); h.kx *= kk; h.kz *= kk; moveActor(h, (h.vx + h.kx) * dt, (h.vz + h.kz) * dt); const w = h.moved / dt; h.spd = damp(h.spd, h.st === 'move' ? w : 0, 14, dt);
  if (h.st === 'move') { const p0 = Math.floor((h.ph - PI / 2) / PI); h.ph += h.moved * 3.15; if (Math.floor((h.ph - PI / 2) / PI) !== p0 && w > 1) { SFX.step(L.theme); if (U.tWet.value && L.theme === 1) for (let i = 0; i < 2; i++) emit(h.x, .05, h.z, rnd(-1, 1), rnd(.5, 1.6), rnd(-1, 1), .25, 1, C('#9fb4c4'), 0, 10); else dust(h.x, h.z, 1, .5); } }
  G.dist = (G.dist || 0) + h.moved;
}
function aim(ix, iz, reach) { /* light aim assist, identical for AI and player */
  const h = hero, want = hyp(ix, iz) > .1 ? Math.atan2(ix, iz) : h.yaw; let b = null, bs = 9; for (const m of mons) { if (m.gone) continue; const d = hyp(m.x - h.x, m.z - h.z) - m.r, a = Math.abs(angDiff(want, Math.atan2(m.x - h.x, m.z - h.z))); if (d > reach || a > 1.9) continue; const s = d + a * .7; if (s < bs) { bs = s; b = m; } }
  h.yaw = b ? Math.atan2(b.x - h.x, b.z - h.z) : want; h.lunge = b ? hyp(b.x - h.x, b.z - h.z) - b.r - h.r > .35 : true; if (b) h.fightT = 1.4; return b;
}
function startAttack(ix, iz, n) { const h = hero; h.st = 'attack'; h.t = 0; h.did = false; h.queue = false; h.combo = n; aim(ix, iz, 2.6); mark('attack'); if (n === 2) mark('combo3'); }
function startDodge(ix, iz) { const h = hero, l = hyp(ix, iz); h.ddx = l > .1 ? ix / l : Math.sin(h.yaw); h.ddz = l > .1 ? iz / l : Math.cos(h.yaw); h.yaw = Math.atan2(h.ddx, h.ddz); h.st = 'dodge'; h.t = 0; h.dodgeCd = .85; h.queue = false; SFX.roll(); dust(h.x, h.z, 7, 1.5); mark('dodge'); }
function heroSwing(a) {
  const h = hero, range = a.range + .06 * h.up.sword, dmg = heroDmg() * a.dmg, col = ['#ffe0b0', '#ffe0b0', '#ffc070'][h.combo]; SFX.swing(a.heavy ? 1.25 : 1);
  if (h.combo === 2) slash(h.x, .75, h.z, h.yaw, 2.6, -.35, range * .52, range, col, { vert: true, dur: .26 }); else slash(h.x, 1, h.z, h.yaw, h.combo ? 1.4 : -1.4, h.combo ? -1.4 : 1.4, range * .52, range, col, { tilt: h.combo ? .12 : -.1 });
  let n = 0; for (const m of mons.slice()) { if (m.gone || m.y > 1.1 || !inSector(h, m.x, m.z, m.r, range, a.arc) || !sight(h.x, h.z, m.x, m.z)) continue; const dx = m.x - h.x, dz = m.z - h.z, d = hyp(dx, dz) || 1; if (hurtMonster(m, dmg, dx / d, dz / d, a.kb, { heavy: a.heavy, sword: true, src: 'hero' })) n++; }
  n += smashProps(h, range, a.arc); if (a.heavy) { shake(.12); const x = h.x + Math.sin(h.yaw) * 1.4, z = h.z + Math.cos(h.yaw) * 1.4; sparks(x, .1, z, 6, EMB, 3); dust(x, z, 5, 1.6); }
  if (!n) { const x = h.x + Math.sin(h.yaw) * range, z = h.z + Math.cos(h.yaw) * range; if (L.cell[L.id(Math.round(x), Math.round(z))] === WALL) { sparks(h.x + Math.sin(h.yaw) * 1.2, 1, h.z + Math.cos(h.yaw) * 1.2, 5, [C('#ffd890')], 3); SFX.clink(); } }
}
function torchSwing() {
  const h = hero, R = 2.3 + .22 * h.up.torch; for (let i = 0; i < 26; i++) { const a = h.yaw + rnd(-1.4, 1.4), r = rnd(.6, 1.8); emit(h.x + Math.sin(a) * r, rnd(.7, 1.4), h.z + Math.cos(a) * r, Math.sin(a) * 2.4, rnd(.3, 1.8), Math.cos(a) * 2.4, rnd(.25, .65), rnd() < .4 ? 3 : 2, EMB[i % 3], 1, -1, 2, 1.8); }
  h.flare = 1; for (const m of mons.slice()) { if (m.gone || !inSector(h, m.x, m.z, m.r, R, 1.7)) continue; const dx = m.x - h.x, dz = m.z - h.z, d = hyp(dx, dz) || 1; if (m.kind === 'rat') { hurtMonster(m, 1, dx / d, dz / d, 5, {}); if (!m.gone) { endMTele(m); setSt(m, 'flee', RA.range(1.1, 1.8)); m.y = 0; mark('recoil'); } } else if (m.kind === 'slime') { m.scared = 1; endMTele(m); m.y = 0; m.kx += dx / d * 5; m.kz += dz / d * 5; setSt(m, 'stun', .9); m.flash = .06; mark('recoil'); } else if (m.kind === 'skeleton') { m.kx += dx / d * 2; m.kz += dz / d * 2; } }
}

/* ---------- separation: bodies are solid to each other ---------- */
function separate() {
  const A = [hero, ...mons.filter(m => !m.gone)]; for (let it = 0; it < 2; it++) for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) { const a = A[i], b = A[j]; let dx = b.x - a.x, dz = b.z - a.z; const rr = a.r + b.r; if (Math.abs(dx) > rr || Math.abs(dz) > rr) continue; let d = hyp(dx, dz); if (d >= rr) continue; if (d < 1e-4) { dx = .01; dz = .01; d = .014; } const o = rr - d, w = b.mass / (a.mass + b.mass); pushOut(a.x - dx / d * o * w, a.z - dz / d * o * w, a.r, _o); a.x = _o.x; a.z = _o.z; pushOut(b.x + dx / d * o * (1 - w), b.z + dz / d * o * (1 - w), b.r, _o); b.x = _o.x; b.z = _o.z; }
}

/* ---------- traps, doors, chests, shrine, key, stairs ---------- */
function trapsStep(dt) {
  for (const s of L.spikes) {
    const p0 = s.ph; s.ph = (s.ph + dt) % 3.4; const p = s.ph; s.up = p < 1.9 ? 0 : p < 2.35 ? .12 : p < 2.42 ? 1 : p < 3.05 ? 1 : lerp(1, 0, (p - 3.05) / .35); s.tte = p < 2.35 ? 2.35 - p : p < 3.1 ? 0 : 5.75 - p; const near = hyp(s.x - hero.x, s.z - hero.z) < 9; if (near && p0 < 1.9 && p >= 1.9) SFX.clink(.5); if (near && p0 < 2.35 && p >= 2.35) { SFX.spike(); }
    s.mesh.position.y = damp(s.mesh.position.y, -.02 + s.up * .6, 45, dt);
    if (p >= 2.35 && p < 3.05) { if (s.hitN !== Math.floor(G.time / 1.2)) s.hits = new Set(), s.hitN = Math.floor(G.time / 1.2); for (const a of [hero, ...mons]) { if (a.gone || a.y > .3 || s.hits.has(a)) continue; if (Math.abs(a.x - s.x) < .9 + a.r * .4 && Math.abs(a.z - s.z) < .9 + a.r * .4) { s.hits.add(a); if (a === hero) { hurtHero(2, s.x, s.z, 4, 'spikes'); mark('trapHero'); } else { hurtMonster(a, 5 + G.depth, 0, 0, 0, {}); mark('trapMonster'); } } } }
  }
  for (const b of L.blades) {
    b.ph += dt * 2.6; const A = .29, th = Math.sin(b.ph) * A; b.mesh.rotation.x = th; b.lat = -Math.sin(th) * 2.4; const near = hyp(b.x - hero.x, b.z - hero.z) < 9; if (near && Math.sign(Math.cos(b.ph)) !== b.sg) { b.sg = Math.sign(Math.cos(b.ph)); SFX.swing(.45); }
    for (const a of [hero, ...mons]) { if (a.gone) continue; const ax = b.hor ? a.x - b.x : a.z - b.z, la = (b.hor ? a.z - b.z : a.x - b.x) - b.lat; if (Math.abs(ax) < .1 + a.r * .7 && Math.abs(la) < .42 + a.r * .6 && (b.hitT.get(a) || 0) < G.time) { b.hitT.set(a, G.time + 1); const s = Math.sign(ax) || 1; if (a === hero) { if (hurtHero(2, a.x - (b.hor ? s : 0), a.z - (b.hor ? 0 : s), 8, 'blade')) mark('trapHero'); } else { hurtMonster(a, 6 + G.depth, b.hor ? s : 0, b.hor ? 0 : s, 7, {}); mark('trapMonster'); } } }
  }
}
function worldStep(dt) {
  const h = hero, hc = L.id(Math.round(h.x), Math.round(h.z)), rn = L.roomId[hc]; h.room = rn; if (rn >= 0 && !L.rooms[rn].visited) { L.rooms[rn].visited = true; mark('room' + rn); G.progress++; }
  for (const d of L.doors) {
    if (!d.opening) { let go = false; if (d.locked) { if (G.key && hyp(h.x - d.x, h.z - d.z) < 1.35) { G.key = false; go = true; d.locked = false; say('THE DOOR UNLOCKS'); SFX.unlock(); mark('unlock'); G.progress += 3; gib('hoop', d.x, 1, d.z, rnd(-1, 1), 2, rnd(-1, 1)); sparks(d.lock.position.x, 1, d.lock.position.z, 14, [C('#ffd070'), C('#8fd0ff')], 3.5); d.lock.visible = false; d.wait = .35; } } else if (hyp(h.x - d.x, h.z - d.z) < 1.45 || mons.some(m => !m.gone && m.aggro && hyp(m.x - d.x, m.z - d.z) < 1.4)) go = true; if (go) { d.opening = true; if (!d.wait) SFX.door(); } }
    else if (d.open < 1) { if (d.wait > 0) { d.wait -= dt; if (d.wait <= 0) SFX.door(); continue; } d.open = Math.min(1, d.open + dt * 2.6); for (const l of d.leaves) l.rotation.y = l.userData.base + l.userData.sgn * smooth(0, 1, d.open) * 1.5; if (d.open > .5 && !d.clear) { d.clear = true; for (const c of d.cells) L.solid[c] = null; NAV.dirty = true; } }
  }
  for (const c of L.chests) { if (!c.opened && hyp(h.x - c.x, h.z - c.z) < 1.48 && h.st !== 'dead') { c.opened = true; G.chests++; G.progress += 2; SFX.chest(); mark('chest'); } if (c.opened && c.open < 1) { c.open = Math.min(1, c.open + dt * 3.2); c.lid.rotation.x = -smooth(0, 1, c.open) * 1.9; if (!c.gave && c.open > .45) { c.gave = true; const n = RA.int(8, 12), v = 1 + Math.floor(G.depth / 4); for (let i = 0; i < n; i++) drop('coin', c.x + Math.sin(c.ry) * .5, c.z + Math.cos(c.ry) * .5, v, .8); if (RA.chance(.4) || G.potions === 0) drop('potion', c.x + Math.sin(c.ry) * .5, c.z + Math.cos(c.ry) * .5); sparks(c.x, .6, c.z, 16, [C('#ffd070'), C('#ffa030')], 3); } } }
  const k = L.key; if (k && !k.taken) { k.mesh.rotation.y = G.time * 1.8; k.mesh.position.set(k.x, k.y + Math.sin(G.time * 2.4) * .07, k.z); if (rnd() < dt * 9) emit(k.x + rnd(-.25, .25), k.y + rnd(-.2, .3), k.z + rnd(-.25, .25), 0, .4, 0, .6, 2, C('#ffd878'), 1, 0, 1, 1.6); if (hyp(h.x - k.x, h.z - k.z) < 1.02 && h.st !== 'dead') { k.taken = true; k.mesh.visible = false; G.key = true; G.progress += 3; say('KEY FOUND'); SFX.key(); mark('key'); ambush(2 + Math.floor(G.depth / 4), 'skeleton', 2.4, 5.5); G.quiet = 0; sparks(k.x, k.y, k.z, 20, [C('#ffd070'), C('#fff0c0')], 3.5); } }
  let on = null; for (const p of L.plinths) { const c = upCost(p.up), ok = G.gold >= c; p.icon.rotation.y = PI / 4 + Math.sin(G.time * 1.3 + p.x) * .35; p.icon.position.y = 1.22 + Math.sin(G.time * 2 + p.x) * .05 + (p.pop || 0) * .4; p.icon.scale.setScalar(ok ? 1.25 : .8); if (p.pop > 0) p.pop -= dt * 2; if (hyp(h.x - p.x, h.z - p.z) < 1.05 && ok) on = p; }
  h.shopT = on && on === h.shopP ? h.shopT + dt : 0; h.shopP = on; h.shopCd -= dt; if (on && h.shopT > .28 && h.shopCd <= 0 && h.st === 'move') buy(on);
  const s = L.stairs, onS = G.phase === 'play' && h.st === 'move' && inp.mz < -.35 && Math.abs(h.x - s.x) < .95 && h.z < s.zTop + h.r + .16 && h.z > s.zTop - .2; h.stairT = onS ? (h.stairT || 0) + dt : 0; if (h.stairT > .22) { h.stairT = 0; G.phase = 'descend'; G.t = 0; h.st = 'move'; h.sx0 = h.x; h.sz0 = h.z; for (const m of mons) endMTele(m); SFX.stairs(); mark('descend'); }
}
const upCost = u => 16 + 15 * hero.up[u] + 4 * G.purchases;
function buy(p) { const h = hero, c = upCost(p.up); if (G.gold < c) return; G.gold -= c; h.up[p.up]++; G.purchases++; G.progress += 4; h.shopCd = .6; h.shopT = 0; p.pop = 1; h.glowT = 1; mark('upgrade'); SFX.upgrade(); if (p.up === 'heart') { h.maxHp += 2; h.hp = Math.min(h.maxHp, h.hp + 2); } for (let i = 0; i < 12; i++) emit(h.x, 1, h.z, (p.x - h.x) * 2 + rnd(-.8, .8), rnd(1, 3), (p.z - h.z) * 2 + rnd(-.8, .8), .5, 2, C('#ffd070'), 1, 3); for (let i = 0; i < 34; i++) { const a = i * .55; emit(h.x + Math.cos(a) * .55, i * .045, h.z + Math.sin(a) * .55, -Math.sin(a) * 1.4, rnd(.6, 1.8), Math.cos(a) * 1.4, rnd(.4, .9), 2, BLUE[i & 1], 1, 0, 1, 1.6); } }

/* ---------- runs and levels ---------- */
function resetHero() { Object.assign(hero, { y: 0, vx: 0, vz: 0, kx: 0, kz: 0, hp: 10, maxHp: 10, st: 'move', t: 0, combo: 0, comboT: 0, queue: false, hurtT: 0, dodgeCd: 0, torchCd: 0, inv: 0, flash: 0, fightT: 0, glowT: 0, flare: 0, shopT: 0, shopCd: 0, spd: 0, up: { heart: 0, sword: 0, torch: 0 } }); hero.rig.body.rotation.x = 0; }
function newRun() { G.runs++; Object.assign(G, { gold: 0, slain: 0, potions: 1, key: false, purchases: 0, chests: 0, dmgDealt: 0, time: 0, firsts: {} }); resetHero(); loadLevel(1); }
function clearMons() { for (const m of mons) { endMTele(m); if (!m.gone) scene.remove(m.rig.root); m.mat.dispose(); } mons = []; for (const t of teles) endTele(t); }
function loadLevel(depth) {
  clearMons(); disposeLevel(L); for (const d of drops) { d.on = false; d.m.position.y = -60; } for (const g of gibs) { g.life = 0; g.m.position.y = -60; } for (const g of splats) { g.life = 0; g.m.position.y = -60; } P.life.fill(0);
  G.depth = depth; G.key = false; G.boss = null; G.phase = 'play'; G.t = 0; G.calm = 0; G.levelT = 0; G.progress = 0; const seed = (G.runSeed * 2654435761 + G.runs * 97561 + depth * 40503) >>> 0; RA = new RNG(seed ^ 0xabcdef);
  L = genLevel(depth, seed); buildLevelMeshes(L); hero.x = L.start.x; hero.z = L.start.z; hero.y = 0; hero.st = 'move'; hero.vx = hero.vz = 0; hero.yaw = PI / 4; hero.inv = .8; NAV.dirty = true; NAV.cell = -1; navField();
  for (const s of L.spawns) spawn(s.kind, s.i, s.j, { room: s.room, gid: s.gid }); if (L.bossSpawn) spawn('boss', L.bossSpawn.x, L.bossSpawn.z, { room: L.bossSpawn.room, gid: 'r' + L.bossSpawn.room }); AIreset(); if (typeof focusCamera === 'function') focusCamera(); mark('depth' + depth);
}

/* one fixed-size simulation step */
const inp = { mx: 0, mz: 0, attack: false, dodge: false, torch: false, potion: false };
function step(dt) {
  G.time += dt; G.t += dt; G.levelT += dt; if (G.msg && (G.msg.t -= dt) <= 0) G.msg = null; G.hurt = Math.max(0, G.hurt - dt * 1.8); if (hero.flare > 0) hero.flare -= dt * 2.4;
  if (G.phase === 'descend') { const h = hero, s = L.stairs, p = G.t; h.x = damp(h.x, s.x, 5, dt); h.yaw = dampAng(h.yaw, PI, 10, dt); const z0 = h.z; h.z -= 1.55 * dt; h.y = -Math.max(0, (s.zTop - h.z) / .43) * .27; h.y = Math.max(h.y, -1.9); h.spd = 2; h.ph += Math.abs(h.z - z0) * 3.6; h.stepT = (h.stepT || 0) + dt; if (h.stepT > .3) { h.stepT = 0; SFX.step(0); } if (p > 1.75) loadLevel(G.depth + 1); return; }
  if (G.phase === 'dead') { /* fall across the screen: along the view axis a lying body would read as a standing one */ const ya = Math.abs(angDiff(hero.yaw, -PI / 4)) < PI / 2 ? -PI / 4 : PI * .75; hero.yaw = dampAng(hero.yaw, ya + .3, 9, dt); hero.t += dt; hero.flash -= dt; hero.hurtT = 0; hero.spd = 0; for (const m of mons) if (!m.gone) monsterStep(m, dt); separate(); updateDrops(dt); if (G.t > 5.2) newRun(); return; }
  NAV.t += dt; navField(); G.calm += dt; G.lull = mons.some(m => !m.gone && m.aggro && hyp(m.x - hero.x, m.z - hero.z) < 9 && reachActor(m) < 16) ? 0 : (G.lull || 0) + dt;
  getInput(dt, inp); heroStep(dt, inp); if (G.phase !== 'play') return;
  for (const m of mons.slice()) if (!m.gone) monsterStep(m, dt); separate(); trapsStep(dt); worldStep(dt); updateDrops(dt);
  /* hunters: when things go quiet the nearest pack comes looking, so a fight is never far away */
  if (G.lull > .9 && !L.plinths.some(p => hyp(p.x - hero.x, p.z - hero.z) < 4)) { let b = null, bd = 24; for (const m of mons) if (!m.gone && !m.aggro && m.kind !== 'boss') { const q = reachActor(m); if (q < bd) { bd = q; b = m; } } if (b) { b.aggro = true; alertGroup(b); G.lull = 0; } }
  G.quiet = G.lull > 0 ? (G.quiet || 0) + dt : 0; if (G.quiet > 2.4 && (L.strag || 0) < (G.depth === 1 ? 1 : 6 + G.depth) && !L.plinths.some(p => hyp(p.x - hero.x, p.z - hero.z) < 5)) { L.strag = (L.strag || 0) + 1; G.quiet = 0; RA.chance(.6) ? ambush(1 + (G.depth > 3 ? 1 : 0), 'skeleton', 3, 5.5) : ambush(2 + (G.depth > 3 ? 1 : 0), 'rat', 3.5, 6); }
  mons = mons.filter(m => { if (m.gone) m.mat.dispose(); return !m.gone; });
}
