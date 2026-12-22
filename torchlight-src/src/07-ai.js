/* ===================================================================
   7. CONTROL: player devices, and the brain that plays the hero
   aiInput() only ever writes stick + button presses into `inp`.
   =================================================================== */
const CTRL = { mode: 'attract', idle: 0, keys: new Set(), press: { attack: false, dodge: false, torch: false, potion: false }, handT: 0, now: 0, gp: {}, stick: [0, 0], touch: null };
const MOVE_KEYS = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const ACT_KEYS = { Space: 'attack', KeyJ: 'attack', ShiftLeft: 'dodge', ShiftRight: 'dodge', KeyK: 'dodge', KeyE: 'torch', KeyF: 'torch', KeyQ: 'potion' };
const IDLE_BACK = 4.5;
/* the first input only hands over the hero; it is never an action itself */
function handOver() { CTRL.idle = 0; if (CTRL.mode === 'player') return false; CTRL.mode = 'player'; CTRL.handT = CTRL.now; hero.queue = false; for (const k in CTRL.press) CTRL.press[k] = false; return true; }
addEventListener('keydown', e => { const mv = MOVE_KEYS[e.code], ac = ACT_KEYS[e.code]; if (mv || ac) e.preventDefault(); if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return; const first = handOver(); if (mv) CTRL.keys.add(e.code); if (ac && !first) { CTRL.press[ac] = true; CTRL.keys.add(e.code); } });
addEventListener('keyup', e => { CTRL.keys.delete(e.code); });
addEventListener('blur', () => { CTRL.keys.clear(); CTRL.touch = null; });
canvas.addEventListener('pointerdown', e => { const first = handOver(); if (CTRL.touch && !first) { CTRL.press.attack = true; return; } CTRL.touch = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, t: CTRL.now, first }; });
addEventListener('pointermove', e => { const t = CTRL.touch; if (t && t.id === e.pointerId) { t.dx = e.clientX - t.x; t.dy = e.clientY - t.y; CTRL.idle = 0; } });
const ptrUp = e => { const t = CTRL.touch; if (!t || t.id !== e.pointerId) return; if (!t.first && hyp(t.dx, t.dy) < 14 && CTRL.now - t.t < .35) CTRL.press.attack = true; CTRL.touch = null; }; addEventListener('pointerup', ptrUp); addEventListener('pointercancel', ptrUp);
canvas.addEventListener('contextmenu', e => e.preventDefault());
function pollPad() {
  const p = navigator.getGamepads ? [...navigator.getGamepads()].find(Boolean) : null; CTRL.stick = [0, 0]; if (!p) return; const x = p.axes[0] || 0, y = p.axes[1] || 0, b = i => !!(p.buttons[i] && p.buttons[i].pressed), mx = (hyp(x, y) > .25 ? x : 0) + (b(15) ? 1 : 0) - (b(14) ? 1 : 0), my = (hyp(x, y) > .25 ? -y : 0) + (b(12) ? 1 : 0) - (b(13) ? 1 : 0);
  let any = !!(mx || my), first = false; const map = { 0: 'attack', 7: 'attack', 1: 'dodge', 5: 'dodge', 2: 'torch', 3: 'potion' }; for (const i in map) { const d = b(i); if (d) any = true; } if (any) first = handOver(); for (const i in map) { const d = b(i); if (d && !CTRL.gp[i] && !first) CTRL.press[map[i]] = true; CTRL.gp[i] = d; } CTRL.stick = [mx, my];
}
const toWorld = (sx, sy) => [(sx - sy) * Math.SQRT1_2, (-sx - sy) * Math.SQRT1_2];     // screen axes -> isometric floor axes
function getInput(dt, inp) {
  CTRL.now += dt; inp.mx = inp.mz = 0; inp.attack = inp.dodge = inp.torch = inp.potion = false;
  if (CTRL.mode === 'player') {
    let x = CTRL.stick[0], y = CTRL.stick[1]; const t = CTRL.touch; for (const k of CTRL.keys) { const m = MOVE_KEYS[k]; if (m) { x += m[0]; y += m[1]; } } if (t && hyp(t.dx, t.dy) > 14) { const l = Math.max(60, hyp(t.dx, t.dy)); x += t.dx / l; y -= t.dy / l; }
    const held = CTRL.keys.size > 0 || !!t || x || y; if (CTRL.now - CTRL.handT < .22) x = y = 0;               // a tap that starts control moves nothing
    const l = hyp(x, y); if (l > 1) { x /= l; y /= l; }[inp.mx, inp.mz] = toWorld(x, y); for (const k in CTRL.press) { if (CTRL.press[k]) { inp[k] = true; CTRL.idle = 0; } CTRL.press[k] = false; } if (CTRL.keys.has('Space') && hero.st === 'attack' && hero.t > .18) inp.attack = true;
    if (held) CTRL.idle = 0; else CTRL.idle += dt; if (CTRL.idle > IDLE_BACK) { CTRL.mode = 'attract'; AIreset(); } return;
  }
  aiInput(dt, inp);
}

/* ---------- the brain ---------- */
const AI = { goal: null, think: 0, wd: 0, score: -1, best: 1e9, bestKey: null, wp: null, wpT: 0, react: 0, flank: 0, hold: 0, want: null, retreat: 0, style: .5 };
function AIreset() { Object.assign(AI, { goal: null, think: 0, wd: 0, score: -1, best: 1e9, bestKey: null, wp: null, wpT: 0, flank: 0, hold: 0, retreat: 0, want: null, style: RA.next() }); }
const banned = o => o && o._bl > G.time;
const goalKey = g => g ? g.ref || g.type : null;

function chooseGoal() {
  const h = hero, cur = AI.goal; if (cur && cur.type === 'roam' && cur.until > G.time) return;
  /* 1. the most pressing enemy: near, winding up, already wounded */
  let b = null, bs = 1e9; for (const m of mons) { if (m.gone || banned(m)) continue; const same = m.room >= 0 && m.room === h.room; if (!m.aggro && !(same && sight(h.x, h.z, m.x, m.z))) continue; const d = reachActor(m); if (d > 17) continue; const s = Math.min(d, hyp(m.x - h.x, m.z - h.z) + 1) + (m.kind === 'skeleton' && m.guard > 0 ? .9 : 0) + (m.kind === 'boss' ? 1.2 : 0) + (m.kind === 'rat' && m.st === 'away' ? .8 : 0) - (m.st === 'windup' ? .8 : 0) - (m.st === 'stun' ? .8 : 0) + m.hp / m.maxHp * .8 - (cur && cur.ref === m ? 1.7 : 0); if (s < bs) { bs = s; b = m; } }
  if (b) return setGoal({ type: 'fight', ref: b, x: b.x, z: b.z });
  /* 2. loot on the floor */
  let ld = 11, lo = null; for (const d of drops) if (d.on && d.t > .9 && !d.pull && !banned(d)) { const q = reachDist(d.x, d.z); if (q < ld) { ld = q; lo = d; } } if (lo) return setGoal({ type: 'loot', ref: lo, x: lo.x, z: lo.z });
  /* 3. chests in rooms already entered */
  let c0 = null, cd = 20; for (const c of L.chests) if (!c.opened && !banned(c) && L.rooms[c.room].visited) { const q = reachDist(c.x, c.z); if (q < cd) { cd = q; c0 = c; } } if (c0) return setGoal({ type: 'chest', ref: c0, x: c0.x, z: c0.z });
  /* 4. key, 5. the locked door, 6. unexplored rooms */
  const k = L.key; if (k && !k.taken && !banned(k) && (L.rooms[k.room].visited || L.isBoss)) return setGoal({ type: 'key', ref: k, x: k.x, z: k.z });
  if (G.key) { const d = L.doors.find(d => d.locked); if (d && !banned(d)) return setGoal({ type: 'unlock', ref: d, x: d.x - (d.hor ? d.dir : 0), z: d.z - (d.hor ? 0 : d.dir) }); }
  let r0 = null, rd = 1e8; for (const r of L.rooms) if (!r.visited && !banned(r)) for (const m of r.mouths) { const x = m.i + (m.hor ? m.dir * 2 : .5), z = m.j + (m.hor ? .5 : m.dir * 2), q = reachDist(x, z); if (q < rd) { rd = q; r0 = { type: 'explore', ref: r, x, z }; } } if (r0) return setGoal(r0);
  /* 7. spend gold, 8. descend */
  const av = L.plinths.filter(p => G.gold >= upCost(p.up) && !banned(p) && reachDist(p.x, p.z) < 1e8); if (av.length) { if (!av.includes(AI.want)) { const w = p => ({ heart: 1.2 + (h.maxHp < 14 ? .5 : 0), sword: 1.3, torch: 1 })[p.up] / (1 + h.up[p.up] * .6) * RA.range(.6, 1.4); AI.want = av.map(p => [w(p), p]).sort((a, b) => b[0] - a[0])[0][1]; } return setGoal({ type: 'shrine', ref: AI.want, x: AI.want.x, z: AI.want.z }); }
  const s = L.stairs; if (!banned(s) && reachDist(s.x - .5, s.z + .3) < 1e8) return setGoal({ type: 'stairs', ref: s, x: s.x, z: s.z });
  let u = null, ud = 1e8; for (const m of mons) if (!m.gone && !banned(m)) { const q = reachActor(m); if (q < ud) { ud = q; u = m; } } if (u) return setGoal({ type: 'hunt', ref: u, x: u.x, z: u.z });
  roam(1.5);
}
function setGoal(g) { if (!AI.goal || goalKey(AI.goal) !== goalKey(g)) { AI.wp = null; AI.wpT = 0; AI.flank = 0; } AI.goal = g; }
function roam(t) { const h = hero; for (let k = 0; k < 40; k++) { const a = RA.range(0, TAU), d = RA.range(2.5, 6), x = Math.round(h.x + Math.cos(a) * d), z = Math.round(h.z + Math.sin(a) * d), c = L.id(x, z); if (x > 0 && z > 0 && x < L.W && z < L.H && passable(c) && NAV.d[c] < 14 && !L.trap[c]) { AI.goal = { type: 'roam', ref: null, x, z, until: G.time + t }; AI.wp = null; return; } } AI.goal = { type: 'roam', x: h.x, z: h.z, until: G.time + .3 }; }

/* walk: straight when clear, else string-pulled along the distance field */
function walkTo(x, z, inp, stop, dt) {
  const h = hero, dx = x - h.x, dz = z - h.z, d = hyp(dx, dz); if (d <= stop) return true; AI.wpT -= dt;
  if (AI.wpT <= 0 || !AI.wp || hyp(AI.wp[0] - h.x, AI.wp[1] - h.z) < .2) {
    AI.wpT = .1; AI.wp = null; const back = Math.max(0, stop - .1), ex = x - dx / d * back, ez = z - dz / d * back;
    if (d < 14 && clearLine(h.x, h.z, ex, ez, h.r + .015, true)) AI.wp = [ex, ez];
    else { const c = reachCell(x, z); if (c >= 0) { const path = []; for (let q = c, n = 0; q >= 0 && n < 400; q = NAV.p[q], n++) path.push(q); let lo = Math.max(0, path.length - 16); for (let i = lo; i < path.length; i++) { const px = path[i] % L.W, pz = path[i] / L.W | 0; if (hyp(px - h.x, pz - h.z) > .25 && clearLine(h.x, h.z, px, pz, h.r + .015, true)) { AI.wp = [px, pz]; break; } } if (!AI.wp) { const i = Math.max(0, path.length - 2); AI.wp = [path[i] % L.W, path[i] / L.W | 0]; if (hyp(AI.wp[0] - h.x, AI.wp[1] - h.z) < .22 && i > 0) AI.wp = [path[i - 1] % L.W, path[i - 1] / L.W | 0]; } } }
  }
  if (!AI.wp) return false; const wx = AI.wp[0] - h.x, wz = AI.wp[1] - h.z, l = hyp(wx, wz) || 1; inp.mx = wx / l; inp.mz = wz / l; if (d < stop + .35 && stop > 0) { inp.mx *= .7; inp.mz *= .7; } return false;
}
/* timing through swinging blades and spike plates: walk the gap, roll under it, or wait a beat */
function trapSense(inp, dt) {
  const h = hero, ml = hyp(inp.mx, inp.mz); if (ml < .1 || h.st !== 'move') return;
  for (const b of L.blades) { const ax = b.hor ? h.x - b.x : h.z - b.z, lt = b.hor ? h.z - b.z : h.x - b.x, mv = b.hor ? inp.mx : inp.mz; if (Math.abs(lt) > 1.4 || Math.abs(ax) > 1.7 || Math.abs(ax) < .22 || Math.sign(mv) !== -Math.sign(ax) || Math.abs(mv) < .25) continue; let safe = true; for (let k = -1; k <= 1; k++) { const t = Math.abs(ax) / 4.35 + k * .11, lat = -Math.sin(Math.sin(b.ph + 2.6 * Math.max(0, t)) * .29) * 2.4; if (Math.abs(lt - lat) < .8) safe = false; } if (safe && Math.abs(ax) < 1.5) return; if (Math.abs(ax) > 1.35) return; if (h.dodgeCd <= 0) { inp.dodge = true; inp.mx = b.hor ? -Math.sign(ax) : 0; inp.mz = b.hor ? 0 : -Math.sign(ax); mark('trapRoll'); } else { inp.mx = b.hor ? Math.sign(ax) * .3 : 0; inp.mz = b.hor ? 0 : Math.sign(ax) * .3; if (Math.abs(ax) > .85) inp.mx = inp.mz = 0; } return; }
  const here = L.trap[L.id(Math.round(h.x), Math.round(h.z))]; if (here && here.t === 'spikes') { if (here.tte < .32 && here.tte > 0 && h.dodgeCd <= 0) inp.dodge = true; return; }
  const a = L.trap[L.id(Math.round(h.x + inp.mx / ml * .62), Math.round(h.z + inp.mz / ml * .62))]; if (a && a.t === 'spikes' && a.tte < .62) { inp.mx = inp.mz = 0; }
}
/* pick the roll that ends in the safest open spot */
function bestDodge(th) {
  const h = hero; let b = null, bs = -1e9; for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, x = Math.sin(a), z = Math.cos(a), ex = h.x + x * 2.5, ez = h.z + z * 2.5; if (!clearLine(h.x, h.z, ex, ez, h.r, false)) continue; let s = RA.range(0, .5), bad = false; for (const m of mons) { if (m.gone) continue; const px = m.x - h.x, pz = m.z - h.z, al = clamp(px * x + pz * z, 0, 2.5), dd = hyp(px - x * al, pz - z * al); if (dd < m.r + h.r - .05 && al > .25) bad = true; const e = hyp(m.x - ex, m.z - ez) - m.r; s -= Math.max(0, 1.7 - e) * .9; if (m.tele && m.tele.hits(ex, ez, h.r + .1)) s -= 4; } if (bad) s -= 3; const t = L.trap[L.id(Math.round(ex), Math.round(ez))]; if (t) s -= 3; if (th) { s -= Math.abs(hyp(th.x - ex, th.z - ez) - 2.1) * .35; } if (s > bs) { bs = s; b = [x, z]; } } return b;
}
function avoidThreat(inp, dt) {
  const h = hero; let te = null, tm = null; for (const m of mons) if (!m.gone && m.tele && m.tele.hits(h.x, h.z, h.r + .12) && (!te || m.tele.t < te.t)) { te = m.tele; tm = m; } if (!te) return false; if (te.ai === undefined) te.ai = RA.chance(tm.kind === 'boss' ? .9 : tm.kind === 'rat' ? .5 : .74) ? 1 : 0; if (!te.ai) return false;
  const can = h.dodgeCd <= 0 && (h.st === 'move' || h.st === 'attack' && h.did && h.t > ATK[h.combo].hit + .07);
  if (te.t < (tm.kind === 'rat' ? .16 : .26) && can) { const d = bestDodge(tm); if (d) { inp.mx = d[0]; inp.mz = d[1]; inp.dodge = true; return true; } }
  if ((te.big || tm.kind === 'slime') && te.t > .1 && h.st !== 'attack') { let b = null, bs = 1e9; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, x = Math.sin(a), z = Math.cos(a); for (const r of [.8, 1.5, 2.3]) if (!te.hits(h.x + x * r, h.z + z * r, h.r + .12) && clearLine(h.x, h.z, h.x + x * r, h.z + z * r, h.r)) { if (r < bs) { bs = r; b = [x, z]; } break; } } if (b && bs / 4.35 < te.t + .05) { inp.mx = b[0]; inp.mz = b[1]; return true; } }
  if (tm.kind === 'skeleton' && te.t < .42 && te.t > .24 && !can && h.st === 'move') { const dx = h.x - tm.x, dz = h.z - tm.z, d = hyp(dx, dz) || 1; if (clearLine(h.x, h.z, h.x + dx / d, h.z + dz / d, h.r)) { inp.mx = dx / d; inp.mz = dz / d; return true; } }
  return false;
}
function fight(m, inp, dt) {
  const h = hero, dx = m.x - h.x, dz = m.z - h.z, d = hyp(dx, dz) || 1, edge = d - m.r, reach = ATK[0].range + .06 * h.up.sword; h.fightT = Math.max(h.fightT, d < 4 ? .5 : 0); AI.react -= dt;
  let small = 0, close = 0; for (const q of mons) { if (q.gone) continue; const e = hyp(q.x - h.x, q.z - h.z) - q.r; if (e < 2.1) { close++; if ((q.kind === 'rat' || q.kind === 'slime') && inSector(h, q.x, q.z, q.r, 2.2, 1.7, Math.atan2(dx, dz))) small++; } }
  if (h.st === 'move' && h.torchCd <= 0 && (small >= 2 || small >= 1 && (h.hp <= 4 || AI.style > .35 && RA.chance(dt * 1.4)))) { inp.torch = true; inp.mx = dx / d; inp.mz = dz / d; return; }
  if (close >= 4 && h.hp <= h.maxHp * .5 && h.dodgeCd <= 0 && h.st === 'move') { const q = bestDodge(null); if (q) { inp.mx = q[0]; inp.mz = q[1]; inp.dodge = true; return; } }
  /* a raised shield: sometimes roll past it and strike from behind, otherwise break it with the full combo */
  if (m.kind === 'skeleton' && m.guard > .3 && edge < 1.9 && h.st === 'move' && h.dodgeCd <= 0) { if (AI.flank === 0) AI.flank = RA.chance(.4) ? 1 : -1; if (AI.flank === 1) { AI.flank = -1; const s = RA.chance(.5) ? 1 : -1; for (const q of [s, -s]) { const a = Math.atan2(dx, dz) + q * .62, x = Math.sin(a), z = Math.cos(a); if (clearLine(h.x, h.z, h.x + x * 2.6, h.z + z * 2.6, h.r)) { inp.mx = x; inp.mz = z; inp.dodge = true; mark('flank'); return; } } } } else if (m.guard <= 0) AI.flank = 0;
  /* give the boss room while it winds up, punish afterwards */
  if (m.kind === 'boss' && m.tele && m.tele.big && !m.tele.hits(h.x, h.z, h.r + .2) && edge < 3 && h.st === 'move') { inp.mx = -dz / d * .5; inp.mz = dx / d * .5; if (m.tele.hits(h.x + inp.mx * .5, h.z + inp.mz * .5, h.r + .2)) inp.mx = inp.mz = 0; return; }
  if (edge < reach - .28 && m.y < .9) { inp.mx = dx / d * .3; inp.mz = dz / d * .3; if (AI.react <= 0 && (h.st === 'move' || h.st === 'attack' && h.t > .1)) { inp.attack = true; AI.react = RA.range(.03, .1); } if (edge < .55 && h.st === 'move') { inp.mx = inp.mz = 0; } return; }
  walkTo(m.x, m.z, inp, m.r + reach - .45, dt);
}
function watchdog(dt) {
  const g = AI.goal, s = G.dmgDealt + G.gold + G.slain * 5 + G.progress * 10 + G.purchases * 20 + G.potions; if (s > AI.score) { AI.score = s; AI.wd = 0; } else if (s < AI.score - 3) AI.score = s; AI.wd += dt;
  if (g && g.type !== 'roam') { const k = goalKey(g), q = reachDist(g.x, g.z); if (k !== AI.bestKey) { AI.bestKey = k; AI.best = q + .1; } else if (q < AI.best - .45) { AI.best = q; AI.wd = Math.max(0, AI.wd - 1.2); } }
  if (AI.wd > 6) { AI.wd = 2.5; G.unstick++; G.log.push({ t: +G.time.toFixed(1), depth: G.depth, goal: g && g.type, x: +hero.x.toFixed(1), z: +hero.z.toFixed(1) }); if (G.log.length > 40) G.log.shift(); if (g && g.ref) g.ref._bl = G.time + 5; roam(1.4); }
}
function aiInput(dt, inp) {
  const h = hero; if (h.st === 'dead') return; AI.think -= dt; const g0 = AI.goal; if (AI.think <= 0 || !g0 || g0.type === 'fight' && g0.ref.gone || g0.type === 'loot' && !g0.ref.on || g0.type === 'chest' && g0.ref.opened) { AI.think = .16; chooseGoal(); }
  watchdog(dt); const g = AI.goal; if (g.type === 'fight' || g.type === 'hunt') { g.x = g.ref.x; g.z = g.ref.z; }
  if (h.st === 'dodge' || h.st === 'flinch') { return; }
  if (avoidThreat(inp, dt)) return;
  if (G.potions > 0 && h.st === 'move' && h.hp < h.maxHp) { const near = mons.some(m => !m.gone && m.aggro && hyp(m.x - h.x, m.z - h.z) < 1.9), low = h.hp <= Math.max(3, h.maxHp * .4); if (low && (!near || h.hp <= 2) || !near && G.lull > .3 && h.maxHp - h.hp >= 5 && G.potions > 1) { inp.potion = true; return; } if (low && near && h.dodgeCd <= 0) { const q = bestDodge(null); if (q && RA.chance(.06)) { inp.mx = q[0]; inp.mz = q[1]; inp.dodge = true; return; } } }
  if (g.type === 'fight' || g.type === 'hunt') fight(g.ref, inp, dt);
  else { const stop = { chest: .95, key: .85, shrine: .92, loot: .2, stairs: .05, explore: .5, unlock: .3, roam: .3 }[g.type] ?? .3; if (g.type === 'stairs') { if (walkTo(g.x, g.z, inp, .12, dt) || hyp(g.x - h.x, g.z - h.z) < .5) { inp.mz = -1; inp.mx = clamp(g.x - h.x, -.4, .4); } } else walkTo(g.x, g.z, inp, stop, dt);
    /* smash clutter that happens to be in the way */
    if (h.st === 'move' && (inp.mx || inp.mz)) { AI.smash = (AI.smash || 0) - dt; if (AI.smash < 0) for (const p of L.props) if (p.breakable && !p.broken && hyp(p.x - h.x, p.z - h.z) < 1.35 && inSector(h, p.x, p.z, p.r, 1.6, .9)) { AI.smash = RA.range(.7, 3); if (RA.chance(.6)) inp.attack = true; break; } } }
  trapSense(inp, dt);
}
