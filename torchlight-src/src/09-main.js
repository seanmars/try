/* ===================================================================
   9. MAIN LOOP, camera, visual upkeep, test API
   =================================================================== */
const cam = { x: 0, z: 0, y: .85, hx: 0, hz: 0 };
function camGoal() { const r = hero.room >= 0 && L.rooms[hero.room]; const k = r ? .3 : 0; return [lerp(hero.x, r ? r.cx : 0, k), lerp(hero.z, r ? r.cz : 0, k)]; }
function focusCamera() { hero.room = L.roomId[L.id(Math.round(hero.x), Math.round(hero.z))]; const [x, z] = camGoal(); cam.x = x; cam.z = z; cam.y = .85; cam.hx = hero.x; cam.hz = hero.z; }
const hl = { x: 0, y: 2.1, z: 0 }, _hv = new T.Vector3();
function visuals(dt, sdt) {
  const t = U.uTime.value += dt, h = hero; animHero(h, sdt, t); for (const m of mons) { const vis = Math.abs((m.x - cam.x) - (m.z - cam.z)) < 19 && Math.abs((m.x - cam.x) + (m.z - cam.z)) < 21; m.rig.root.visible = vis; if (vis) animMonster(m, sdt, t); if (vis && m.kind === 'skeleton' && m.st === 'windup' && rnd() < .3) emit(m.x + Math.sin(m.yaw - 1) * .5, 1.9, m.z + Math.cos(m.yaw - 1) * .5, 0, .4, 0, .2, 2, C('#ff6a30'), 1, 0, 1, 1.6); }
  /* camera */
  const [gx, gz] = camGoal(); cam.x = damp(cam.x, gx, 4.2, dt); cam.z = damp(cam.z, gz, 4.2, dt); cam.y = damp(cam.y, .85 + h.y * .6, 5, dt); G.shake = Math.max(0, G.shake - dt * 2.1); const s = G.shake * G.shake * (reduced ? .1 : .42); placeCamera(cam.x, cam.y, cam.z, Math.sin(t * 71) * s, Math.cos(t * 83 + 1) * s);
  _hv.set(h.x, h.y + .85, h.z).applyMatrix4(camera.matrixWorldInverse); U.uHeroV.value.copy(_hv); const fu = passB.u.uFocus.value; fu.set(clamp(.5 + _hv.x / (view.hw * 2), 0, 1), clamp(.5 + _hv.y / (view.hh * 2), .36, .64)); passB.u.uFZ.value = (-_hv.z - 1) / 89; passB.u.uHurt.value = G.hurt * G.hurt;
  /* the hero's torch */
  const lv = h.up.torch, dead = h.st === 'dead' ? Math.max(.28, 1 - h.t * .7) : 1, flick = 1 + .075 * Math.sin(t * 11.3) + .05 * Math.sin(t * 23.7 + 1) + .035 * Math.sin(t * 41 + 2), k = h.st === 'dodge' ? 30 : 22;
  hl.x = damp(hl.x, h.tx, k, dt); hl.z = damp(hl.z, h.tz, k, dt); hl.y = damp(hl.y, clamp(h.ty + .22, h.y + 1.1, 9), k, dt); if (hyp(hl.x - h.tx, hl.z - h.tz) > 3) { hl.x = h.tx; hl.z = h.tz; }
  heroLight.position.set(hl.x + Math.sin(t * 13) * .02, hl.y, hl.z + Math.cos(t * 17) * .02); heroLight.color.set(L.th.fire); heroLight.distance = 12.5 + 1.3 * lv; heroLight.intensity = 26 * (1 + .13 * lv) * flick * dead * (1 + Math.max(0, h.flare) * .6);
  updateLights(L, h.x, h.z, dt, t);
  /* flames and embers */
  flameN = 0; const lean = (h.st === 'move' ? h.spd : 5) * .05, rx = (h.vx * camR.x + h.vz * camR.z) / 4.4; pushFlame(h.tx, h.ty - .02, h.tz, (.56 + .035 * lv) * (.7 + .3 * dead) * (h.st === 'torch' ? 1.3 : 1), 3.3, 0, -rx * .55, 0); emberT += dt; const doE = emberT > .05; if (doE) emberT = 0;
  if (doE && rnd() < .75) emit(h.tx + rnd(-.08, .08), h.ty + .1, h.tz + rnd(-.08, .08), rnd(-.3, .3) - h.vx * .05, rnd(.7, 1.7), rnd(-.3, .3) - h.vz * .05, rnd(.5, 1.3), rnd() < .25 ? 2 : 1, EMB[Math.random() * 3 | 0], 1, -.5, .8, 1.9);
  for (const f of L.flames) { if (Math.abs(f.x - h.x) > 17 || Math.abs(f.z - h.z) > 17) continue; pushFlame(f.x, f.y, f.z, f.s, f.seed, 0, Math.sin(t * 2.3 + f.seed) * .12); if (f.brazier) { pushFlame(f.x + .13, f.y - .02, f.z - .1, f.s * .66, f.seed + 5, 0, .1); pushFlame(f.x - .13, f.y - .02, f.z + .1, f.s * .6, f.seed + 9, 0, -.1); } if (doE && f.light && rnd() < (f.brazier ? .42 : .2)) emit(f.x + rnd(-.12, .12), f.y + .25, f.z + rnd(-.12, .12), rnd(-.25, .25), rnd(.6, 1.5), rnd(-.25, .25), rnd(.7, 1.7), rnd() < .25 ? 2 : 1, EMB[Math.random() * 3 | 0], 1, -.35, .6, 1.8); }
  for (const c of L.colds) if (doE && c.kind === 'rune' && rnd() < .35) { const a = rnd(TAU); emit(c.x + Math.cos(a) * c.rad * .9, .1, c.z + Math.sin(a) * c.rad * .9, 0, rnd(.3, .9), 0, rnd(.7, 1.5), 1, BLUE[Math.random() * 2 | 0], 1, 0, .3, 1.5); }
  if (doE && L.theme === 3) for (let i = 0; i < 2; i++) emit(h.x + rnd(-8, 8), .1, h.z + rnd(-8, 8), rnd(-.2, .2), rnd(.4, 1), rnd(-.2, .2), rnd(1, 2.4), 1, EMB[1 + (Math.random() * 2 | 0)], 1, -.1, .2, 1.2);
  if (doE && L.theme === 1 && rnd() < .2) { const x = h.x + rnd(-7, 7), z = h.z + rnd(-7, 7); emit(x, 3, z, 0, -2, 0, .55, 1, C('#8fb0c8'), 0, 9, 0); }
  for (const a of ['iPos', 'iPar']) flameGeo.attributes[a].needsUpdate = true; flameGeo.instanceCount = flameN;
  moteMat.uniforms.uC.value.set(cam.x, 0, cam.z); const ul = moteMat.uniforms.uL.value, uc = moteMat.uniforms.uLC.value; ul[0].set(hl.x, hl.y, hl.z, .75); uc[0].set(1, .62, .3); const nf = slots.filter(q => q.src).slice(0, 4); for (let i = 0; i < 4; i++) { const q = nf[i]; if (q) { ul[i + 1].set(q.l.position.x, q.l.position.y, q.l.position.z, .6 * q.k); q.src.cold ? uc[i + 1].set(.3, .5, .9) : uc[i + 1].set(1, .6, .28); } else ul[i + 1].w = 0; }
  /* pooled effects */
  updateParticles(sdt); updateGibs(sdt, L); updateSplats(sdt); for (const q of slashes) { if (q.t < 1) q.t = Math.min(1, q.t + dt / q.dur * (sdt < dt ? .35 : 1)); q.u.uT.value = q.t >= 1 ? 9 : q.t; q.m.visible = true; }
  for (const d of drops) if (d.on) { d.m.position.set(d.x, d.y + (d.kind === 'potion' ? .08 : 0), d.z); d.m.rotation.y = t * 5 + d.x; d.m.scale.setScalar(1); } else if (d.m.position.y > -50) d.m.position.y = -60;
  if (AC) { AC.crk = (AC.crk || 0) - dt; if (AC.crk < 0) { AC.crk = rnd(.02, .16); SFX.crackle(); } }
  const out = G.phase === 'descend' && G.t > .95 || G.phase === 'dead' && G.t > 4.7; G.fade = clamp(G.fade + (out ? -1.7 : 1.15) * dt, 0, 1); passB.u.uFade.value = G.fade; passB.u.uExp.value = EXPO;
}
let emberT = 0, EXPO = 1.0; const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

const perf = { fps: 60, acc: 0, n: 0, slow: 0, worst: 0, js: 0 };
let lastT = 0, paused = false;
function frame(now) {
  requestAnimationFrame(frame); const raw = (now - lastT) / 1000; lastT = now; if (paused) return; const dt = clamp(raw, .001, .05); const j0 = performance.now(); resize(); pollPad(); tick(dt); renderFrame(); perf.js = lerp(perf.js, performance.now() - j0, .05);
  if (raw < .5) { perf.acc += raw; perf.n++; if (perf.acc > 1) { perf.fps = perf.n / perf.acc; perf.acc = perf.n = 0; if (perf.fps < 50 && !document.hidden) { if (++perf.slow >= 3) { perf.slow = 0; if (quality.shadowEvery < 3) quality.shadowEvery++; else if (quality.scaleAdd < 1) quality.scaleAdd++; } } else perf.slow = 0; } }
}
function tick(dt) {
  let sdt = dt; if (G.stop > 0) { G.stop -= dt; sdt = 0; } else { const n = Math.ceil(dt / (1 / 60) - .02) || 1; for (let i = 0; i < n; i++) step(dt / n); } visuals(dt, sdt); drawHud(dt);
}

window.__game = {
  state() {
    const h = hero, g = AI.goal; return { gpu: { geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, drawCalls: renderer.info.render.calls }, mode: CTRL.mode, phase: G.phase, goal: CTRL.mode === 'player' ? null : g ? g.type + (g.ref && g.ref.kind ? ':' + g.ref.kind : g.ref && g.ref.up ? ':' + g.ref.up : '') : null, hero: { x: h.x, z: h.z, y: h.y, hp: h.hp, maxHp: h.maxHp, health: h.hp / 2, action: h.st, combo: h.combo, room: h.room }, health: h.hp / 2, maxHealth: h.maxHp / 2, depth: G.depth, gold: G.gold, slain: G.slain, potions: G.potions, key: G.key, upgrades: { ...h.up }, theme: L.th.name, time: G.time, levelTime: G.levelT, runs: G.runs, rooms: L.rooms.length, roomsVisited: L.rooms.filter(r => r.visited).length, monsters: mons.filter(m => !m.gone).map(m => ({ kind: m.kind, x: m.x, z: m.z, r: m.r, hp: m.hp, state: m.st, aggro: m.aggro })), monstersOnScreen: mons.filter(m => !m.gone && m.rig.root.visible && Math.abs((m.x - cam.x) - (m.z - cam.z)) * Math.SQRT1_2 < view.hw && Math.abs((m.x - cam.x) + (m.z - cam.z)) * Math.SQRT1_2 * Math.sin(EL) < view.hh).length, boss: G.boss ? { hp: G.boss.hp, maxHp: G.boss.maxHp } : null, firsts: { ...G.firsts }, watchdog: { trips: G.unstick, log: G.log.slice() }, dist: G.dist, fps: perf.fps, cpuMs: perf.js, quality: { ...quality }, sound: !!AC, message: G.msg && G.msg.text };
  },
  /* helpers for tests; the game itself never calls them */
  act(name, a = {}) {
    if (typeof a !== 'object') a = { value: a }; const val = a.value;
    switch (name) {
      case 'step': { const n = a.n ?? val ?? 60; for (let i = 0; i < n; i++) { G.stop = 0; step(1 / 60); } return this.state(); }
      case 'seed': G.runSeed = val >>> 0; G.runs = 0; newRun(); break;
      case 'restart': newRun(); break;
      case 'depth': loadLevel(Math.max(1, val | 0)); break;
      case 'gold': G.gold += val; break;
      case 'potion': G.potions += val ?? 1; break;
      case 'heal': hero.hp = hero.maxHp; break;
      case 'hurt': hero.inv = 0; hurtHero(val ?? 1, hero.x + 1, hero.z, 4, 'test'); break;
      case 'die': hero.inv = 0; hero.st = 'move'; hurtHero(999, hero.x + 1, hero.z, 4, 'test'); break;
      case 'key': G.key = true; break;
      case 'killAll': for (const m of mons.slice()) if (!m.gone) killMonster(m, 0, 1, false); break;
      case 'spawn': { const m = spawn(a.kind || 'skeleton', a.x ?? hero.x + 2, a.z ?? hero.z, { room: hero.room, gid: 'test' }); m.aggro = true; break; }
      case 'warp': hero.x = a.x; hero.z = a.z; NAV.dirty = true; focusCamera(); break;
      case 'upgrade': hero.up[val]++; if (val === 'heart') hero.maxHp += 2; break;
      case 'mode': CTRL.mode = val; CTRL.idle = 0; AIreset(); break;
      case 'pause': paused = val ?? !paused; break;
      case 'frame': resize(); tick(a.dt ?? 1 / 60); renderFrame(); break;
      case 'shot': { resize(); renderFrame(); return canvas.toDataURL('image/png'); }
      case 'settle': focusCamera(); G.fade = 1; G.shake = 0; HUD.title = 0; for (const q of slashes) q.t = 1; P.life.fill(0); for (let i = 0; i < 8; i++) updateLights(L, hero.x, hero.z, .2, 1); updateGibs(1.5, L); updateGibs(.2, L); for (const m of mons) for (let i = 0; i < 12; i++) animMonster(m, .02, U.uTime.value); for (let i = 0; i < 12; i++) animHero(hero, .02, U.uTime.value); hl.x = hero.tx; hl.z = hero.tz; break;
      case 'solid': return pushOut(a.x, a.z, a.r ?? .28, null);
      case 'expo': EXPO = val; break;
      default: return { error: 'unknown action ' + name, actions: ['step', 'seed', 'restart', 'depth', 'gold', 'potion', 'heal', 'hurt', 'die', 'key', 'killAll', 'spawn', 'warp', 'upgrade', 'mode', 'pause', 'frame', 'shot', 'settle', 'solid', 'expo'] };
    } return this.state();
  },
};

/* start immediately: no menu, no waiting for input */
canvas.addEventListener('webglcontextlost', e => e.preventDefault());
G.runSeed = params.has('seed') ? +params.get('seed') >>> 0 : (Date.now() ^ Math.random() * 1e9) >>> 0;
resize(); newRun(); drawSnd(); requestAnimationFrame(t => { lastT = t; requestAnimationFrame(frame); });
