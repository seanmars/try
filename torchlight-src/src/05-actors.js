/* ===================================================================
   5. ACTORS: rigs and procedural animation
   Rigs face +z. Rotating a limb by -x swings it forward.
   =================================================================== */
const geoOf = f => { const b = new Builder(); f(b); return b.build(); };
function joint(parent, geo, mat, x, y, z, cast = true) { const o = geo ? new T.Mesh(geo, mat) : new T.Group(); o.position.set(x, y, z); if (geo) { o.castShadow = cast; o.receiveShadow = true; } parent.add(o); return o; }
/* every joint eases toward its target pose, so states blend without keyframe clips */
const ease1 = (o, ax, v, l, dt) => { o.rotation[ax] = damp(o.rotation[ax], v, l, dt); };

const CLK = C('#7a2c26'), CLK2 = C('#56201d'), STEEL = C('#a5adb8'), STEEL2 = C('#7b838f'), LEATH = C('#5c4230'), PANT = C('#403d44'), BOOT = C('#33271f'), SKIN = C('#c08f6c'), DARK = C('#0d0b0c');
const HG = {
  hips: geoOf(b => { b.box(.32, .18, .22, 0, 0, 0, LEATH); b.box(.36, .07, .26, 0, .08, 0, BOOT); b.box(.09, .09, .04, 0, .08, .14, GOLD, { mat: M_STEEL }); for (const s of [-1, 1]) b.box(.15, .2, .05, s * .1, -.1, .12, STEEL2, { mat: M_IRON, rx: -.12 }); b.box(.1, .12, .08, .19, -.02, .05, LEATH); }),
  torso: geoOf(b => { b.box(.32, .2, .22, 0, .12, 0, LEATH, { tx: 1.12 }); b.box(.38, .3, .27, 0, .34, .01, STEEL, { mat: M_STEEL, tx: 1.05, tz: .9 }); b.box(.05, .28, .29, 0, .34, .015, STEEL2, { mat: M_STEEL }); b.box(.44, .1, .3, 0, .5, -.01, CLK); b.box(.5, .1, .32, 0, .46, -.03, CLK2, { tx: .8 }); }),
  head: geoOf(b => { b.box(.19, .2, .18, 0, .1, .02, SKIN); b.box(.17, .07, .03, 0, .05, .115, C('#5a3a28')); for (const s of [-1, 1]) b.box(.035, .035, .02, s * .05, .12, .115, C('#ffe2b0'), { mat: glow(.55) }); b.ball(.185, 0, .15, -.035, CLK, { det: 1, sy: 1.1, sz: 1.05 }); b.box(.3, .09, .2, 0, .26, .07, CLK, { rx: .25, tx: .7 }); for (const s of [-1, 1]) b.box(.06, .26, .2, s * .125, .12, .05, CLK2, { rz: s * .1 }); b.box(.12, .16, .16, 0, .2, -.18, CLK2, { rx: -.6, tx: .4, tz: .4 }); b.box(.3, .1, .28, 0, .0, -.02, CLK2); }),
  armL: geoOf(b => { b.box(.12, .27, .13, 0, -.12, 0, LEATH); b.box(.2, .13, .22, .03, .01, 0, STEEL, { mat: M_STEEL, tx: .7, tz: .7 }); }),
  fore: geoOf(b => { b.box(.1, .24, .11, 0, -.11, 0, LEATH); b.box(.125, .14, .13, 0, -.12, 0, STEEL2, { mat: M_IRON }); b.box(.1, .1, .1, 0, -.27, 0, BOOT); }),
  thigh: geoOf(b => { b.box(.145, .38, .16, 0, -.18, 0, PANT, { tx: 1.12 }); }),
  shin: geoOf(b => { b.box(.12, .32, .13, 0, -.14, 0, BOOT); b.box(.13, .13, .05, 0, -.03, .075, STEEL2, { mat: M_IRON }); b.box(.145, .1, .25, 0, -.35, .045, BOOT); }),
  cape: geoOf(b => { b.box(.44, .4, .045, 0, -.18, 0, CLK, { tx: .82 }); }),
  cape2: geoOf(b => { b.box(.5, .4, .04, 0, -.18, 0, CLK2, { tx: .88 }); for (let i = 0; i < 4; i++) b.box(.09, .12, .035, -.18 + i * .12, -.4, 0, CLK2, { rz: i % 2 ? .3 : -.2 }); }),
  sword: geoOf(b => { b.box(.05, .05, .2, 0, 0, -.03, LEATH); b.ball(.045, 0, 0, -.15, GOLD, { mat: M_STEEL }); b.box(.26, .05, .05, 0, 0, .08, GOLD, { mat: M_STEEL }); const c = C('#c6d0dc'), c2 = C('#8f9aa8'), z0 = .1, z1 = .86, w = .05, t = .018, m = [.05, .85, .1, 0]; for (const s of [-1, 1]) { const A = [0, s * t, z0], B = [0, s * t, z1], L1 = [-w, 0, z0], L2 = [-w * .8, 0, z1], R1 = [w, 0, z0], R2 = [w * .8, 0, z1], TP = [0, 0, z1 + .13]; const o = [0, 0, .4]; b.quadOut(A, B, L2, L1, o, c, m); b.quadOut(A, B, R2, R1, o, c2, m); b.triOut(B, L2, TP, o, c, m); b.triOut(B, R2, TP, o, c2, m); } }),
  torch: geoOf(b => { b.cyl(.036, .026, .5, 6, 0, .08, 0, WOOD2); b.cyl(.075, .05, .13, 7, 0, .36, 0, C('#2a1a12')); b.cyl(.062, .062, .03, 7, 0, .29, 0, IRON, { mat: M_IRON }); b.cyl(.082, .076, .03, 7, 0, .41, 0, C('#ff8a30'), { mat: glow(1.8) }); }),
};
function humanoid(g, d, mat) {
  const r = { mat }, root = new T.Group(); r.root = root; r.d = d;
  r.body = joint(root, null, null, 0, d.hip, 0); r.hips = joint(r.body, g.hips, mat, 0, 0, 0); r.torso = joint(r.body, g.torso, mat, 0, d.waist, 0); r.head = joint(r.torso, g.head, mat, 0, d.neck, d.headZ || 0);
  for (const [k, s] of [['L', 1], ['R', -1]]) {
    r['a' + k] = joint(r.torso, g['arm' + k] || g.armL, mat, s * d.shW, d.sh, 0, !(d.torch && k === 'L')); r['a' + k].rotation.order = 'YXZ'; if (k === 'R' && !g.armR) r.aR.scale.x = 1; r['f' + k] = joint(r['a' + k], g.fore, mat, 0, -d.ua, 0, !(d.torch && k === 'L'));
    r['l' + k] = joint(r.body, g.thigh, mat, s * d.hipW, -.03, 0); r['s' + k] = joint(r['l' + k], g.shin, mat, 0, -d.th, 0);
  } return r;
}
const hero = { isHero: true, x: 0, z: 0, y: 0, vx: 0, vz: 0, kx: 0, kz: 0, r: .3, mass: 2.2, yaw: 0, ph: 0, spd: 0 };
{
  const mat = uber({ rim: 0x2a1c12 }); const r = hero.rig = humanoid(HG, { hip: .8, waist: .08, neck: .55, headZ: .01, shW: .255, sh: .46, ua: .27, hipW: .1, th: .37, torch: true }, mat);
  r.cape = joint(r.torso, HG.cape, mat, 0, .48, -.17); r.cape2 = joint(r.cape, HG.cape2, mat, 0, -.36, 0); r.sword = joint(r.fR, HG.sword, mat, 0, -.27, 0); r.torch = joint(r.fL, HG.torch, mat, 0, -.27, 0, false); r.tip = joint(r.torch, null, null, 0, .44, 0); r.torch.rotation.order = 'ZXY'; scene.add(r.root);
}
function legs(r, ph, A, crouch, dt, l = 22) { ease1(r.lL, 'x', -Math.sin(ph) * A - crouch * .7, l, dt); ease1(r.lR, 'x', Math.sin(ph) * A - crouch * .5, l, dt); ease1(r.sL, 'x', Math.max(0, Math.cos(ph)) * A * 1.5 + crouch * 1.1 + .05, l, dt); ease1(r.sR, 'x', Math.max(0, -Math.cos(ph)) * A * 1.5 + crouch * 1.1 + .05, l, dt); }

const ATK = [
  { dur: .36, hit: .13, arc: 1.25, range: 1.78, dmg: 1, kb: 4.2, step: 2.9 },
  { dur: .36, hit: .12, arc: 1.25, range: 1.78, dmg: 1, kb: 4.6, step: 2.9 },
  { dur: .56, hit: .22, arc: .95, range: 2.1, dmg: 1.7, kb: 8.5, step: 3.8, heavy: true }];
const _P = new T.Vector3();
function animHero(h, dt, t) {
  const r = h.rig, mv = Math.min(1, h.spd / 4.2), A = .68 * mv, ph = h.ph, brt = Math.sin(t * 2.1); let L = 20;
  r.root.position.set(h.x, h.y, h.z); r.root.rotation.y = h.yaw;
  /* defaults: walk, torch held high and swaying with each step */
  let bx = 0, by = .8 + Math.abs(Math.cos(ph)) * .05 * mv - .02, tx = .06 + .12 * mv, ty = Math.sin(ph) * .12 * mv, hx = -.02, crouch = 0, ax = -.35 + Math.sin(ph) * .35 * mv, ay = -.1, az = -.12, fx = -.75, sx = .25, lx = -2.15 + Math.sin(ph) * .16 * mv + brt * .03, ly = .12, lz = .12 + Math.cos(ph) * .1 * mv, flx = -.55, cap = .12 + mv * .5 + Math.sin(ph * 2) * .08 * mv, sy = 0;
  if (h.fightT > 0 && h.st === 'move') { crouch = .22; by -= .05; ax = -.95; fx = -.9; sx = .55; ay = -.45; ty += -.18; }
  if (h.st === 'attack') {
    const a = ATK[h.combo], p = h.t / a.dur, w = a.hit / a.dur, k = smooth(w * .55, w * 1.35, p), rec = smooth(.72, 1, p); L = 46; crouch = .3; by -= .07; tx = .16; lx = -1.7;
    if (h.combo === 0) { ax = -1.45; ay = lerp(-1.75, 1.15, k); fx = lerp(-.7, -.05, k); sx = 1.4; ty = lerp(-.7, .6, k); }
    else if (h.combo === 1) { ax = -1.5; ay = lerp(1.35, -1.65, k); fx = lerp(-.8, -.05, k); sx = 1.45; ty = lerp(.65, -.6, k); }
    else { ax = lerp(-3.35, -.75, k); ay = .1; fx = lerp(-1.1, -.05, k); sx = lerp(.4, 1.35, k); ty = lerp(-.3, .15, k); tx = lerp(-.2, .5, k); crouch = lerp(.1, .55, k); by = lerp(.86, .62, k); }
    if (rec > 0) { ax = lerp(ax, -.8, rec); ay = lerp(ay, -.3, rec); L = 24; } h.legT = 1;
  } else if (h.st === 'torch') { const k = smooth(.12, .3, h.t); L = 40; lx = -1.5; flx = -.15; ly = lerp(1.2, -1.35, k); ty = lerp(.5, -.6, k); crouch = .3; tx = .18; ax = -.4; }
  else if (h.st === 'dodge') { const p = sat(h.t / .4); bx = p * TAU; by = .8 - Math.sin(p * PI) * .38; crouch = Math.sin(p * PI) * 1.5; tx = .7 * Math.sin(p * PI); hx = .5; lx = -1.5; flx = -1.2; ax = -.8; fx = -1.4; cap = .3; L = 30; }
  else if (h.st === 'flinch') { tx = -.35; ty = .3; crouch = .35; by -= .06; ax = .3; lx = -1.6; hx = -.3; L = 30; }
  else if (h.st === 'drink') { ax = -2.2; fx = -1.6; ay = .5; hx = -.35; tx = -.08; }
  else if (h.st === 'dead') { const p = smooth(0, .8, h.t); bx = -p * PI * .48; by = lerp(.8, .16, p); lx = lerp(-2.4, -.7, p); flx = -.1; ax = lerp(-2.2, -.35, p); ay = -.9; sx = .9; crouch = .4 * p; L = 9; cap = 0; }
  if (h.st === 'dodge' || h.st === 'dead') r.body.rotation.x = bx; else r.body.rotation.x = damp(angDiff(0, r.body.rotation.x), 0, 25, dt);
  r.body.position.y = damp(r.body.position.y, by, h.st === 'dodge' ? 60 : 26, dt);
  ease1(r.torso, 'x', tx, L, dt); ease1(r.torso, 'y', ty, L, dt); ease1(r.head, 'x', hx - tx * .6, L, dt); ease1(r.head, 'y', -ty * .7 + (h.look || 0), 12, dt);
  ease1(r.aR, 'x', ax, L, dt); ease1(r.aR, 'y', ay, L, dt); ease1(r.aR, 'z', az, L, dt); ease1(r.fR, 'x', fx, L, dt); ease1(r.sword, 'x', sx, L, dt); ease1(r.sword, 'y', sy, L, dt);
  ease1(r.aL, 'x', lx, 18, dt); ease1(r.aL, 'y', ly, L, dt); ease1(r.aL, 'z', lz, 18, dt); ease1(r.fL, 'x', flx, 18, dt); r.torch.rotation.x = -(r.aL.rotation.x + r.fL.rotation.x) * (h.st === 'torch' ? .75 : .93); r.torch.rotation.z = -lz * .5;
  ease1(r.cape, 'x', cap, 12, dt); ease1(r.cape2, 'x', cap * .55 + Math.sin(t * 3 + 1) * .05, 9, dt);
  if (h.st === 'attack') { ease1(r.lL, 'x', -.55 - crouch * .4, 30, dt); ease1(r.lR, 'x', .5, 30, dt); ease1(r.sL, 'x', .5 + crouch * .5, 30, dt); ease1(r.sR, 'x', .35, 30, dt); } else legs(r, ph, A, crouch, dt);
  const sw = 1 + .07 * h.up.sword; r.sword.scale.set(1 + .05 * h.up.sword, 1, sw); r.mat.userData.u.uFlash.value = h.flash > 0 ? .85 : h.glowT > 0 ? .25 * h.glowT : h.inv > 0 && h.hurtT > 0 ? .16 + .16 * Math.sin(t * 40) : 0; if (h.hurtT > 0) h.hurtT -= dt;
  r.root.updateMatrixWorld(true); r.tip.getWorldPosition(_P); h.tx = _P.x; h.ty = Math.max(.35, _P.y); h.tz = _P.z;
}

/* ---------- monsters ---------- */
const BN = C('#d6ccb2'), BN2 = C('#b3a88d'), RAT = C('#6b5546'), RAT2 = C('#4e3d34'), PINK = C('#a8736a');
const EYE = { skeleton: '#7fd6ff', rat: '#ff5230', slime: '#e4ff7a', boss: '#ff7a28' };
const bone = (b, len, r, y0, c = BN) => { b.box(r * 2, len, r * 2, 0, y0 - len / 2, 0, c, { mat: M_BONE }); b.box(r * 3.1, r * 2, r * 3, 0, y0, 0, c, { mat: M_BONE }); b.box(r * 3.1, r * 2, r * 3, 0, y0 - len, 0, c, { mat: M_BONE }); };
const SG = {
  hips: geoOf(b => { b.box(.27, .11, .16, 0, 0, 0, BN, { mat: M_BONE }); b.box(.05, .14, .06, 0, .1, 0, BN2, { mat: M_BONE }); b.box(.26, .2, .03, 0, -.12, .09, C('#4a3a30'), { tx: 1.2 }); b.box(.24, .24, .03, 0, -.13, -.09, C('#3c2f28'), { tx: 1.2 }); }),
  torso: geoOf(b => { b.box(.06, .5, .07, 0, .24, -.04, BN2, { mat: M_BONE }); for (let i = 0; i < 4; i++) { const y = .16 + i * .09, w = .27 + i * .025; b.box(w, .038, .045, 0, y, .1, BN, { mat: M_BONE }); for (const s of [-1, 1]) b.box(.04, .038, .2, s * w / 2, y, .01, BN, { mat: M_BONE }); } b.box(.05, .34, .05, 0, .3, .12, BN2, { mat: M_BONE }); b.box(.42, .055, .07, 0, .5, .02, BN, { mat: M_BONE }); }),
  head: geoOf(b => { b.ball(.165, 0, .16, 0, BN, { mat: M_BONE, det: 1, sz: 1.1 }); b.box(.17, .1, .13, 0, .05, .07, BN2, { mat: M_BONE }); b.box(.15, .022, .14, 0, .055, .075, DARK); for (const s of [-1, 1]) { b.box(.075, .075, .04, s * .065, .15, .15, DARK); b.box(.05, .05, .03, s * .065, .15, .168, C(EYE.skeleton), { mat: glow(3.4) }); } b.cyl(.19, .2, .06, 8, 0, .24, -.01, RUST, { mat: M_IRON }); b.cyl(.04, .185, .1, 8, 0, .32, -.01, RUST, { mat: M_IRON }); }),
  armL: geoOf(b => bone(b, .27, .025, 0)), armR: geoOf(b => { bone(b, .27, .025, 0); b.box(.17, .1, .18, -.02, .03, 0, RUST, { mat: M_IRON, tx: .7, tz: .7 }); }), fore: geoOf(b => { bone(b, .26, .022, 0, BN2); b.box(.07, .08, .07, 0, -.28, 0, BN, { mat: M_BONE }); }),
  thigh: geoOf(b => bone(b, .37, .03, 0)), shin: geoOf(b => { bone(b, .34, .026, 0, BN2); b.box(.09, .05, .2, 0, -.37, .05, BN, { mat: M_BONE }); }),
  sword: geoOf(b => { b.box(.04, .04, .18, 0, 0, 0, LEATH); b.box(.2, .045, .045, 0, 0, .1, RUST, { mat: M_IRON }); b.box(.085, .024, .72, 0, 0, .48, C('#8d8478'), { mat: M_STEEL }); b.box(.05, .02, .1, .02, 0, .88, C('#8d8478'), { mat: M_STEEL }); }),
  shield: geoOf(b => { b.cyl(.31, .31, .05, 12, 0, 0, 0, WOOD, { rx: PI / 2 }); b.cyl(.33, .33, .03, 12, 0, 0, -.02, IRON, { rx: PI / 2, mat: M_IRON }); b.ball(.09, 0, 0, .04, IRON, { mat: M_STEEL, sz: .7 }); b.box(.5, .04, .03, 0, 0, .03, IRON, { mat: M_IRON }); b.box(.04, .5, .03, 0, 0, .03, IRON, { mat: M_IRON }); }),
};
const BG = {
  hips: geoOf(b => { b.box(.62, .26, .42, 0, 0, 0, LEATH); b.box(.68, .1, .48, 0, .12, 0, IRON2, { mat: M_IRON }); for (let i = -1; i < 2; i++) b.box(.2, .34, .06, i * .22, -.2, .22, STEEL2, { mat: M_IRON, rx: -.1 }); b.box(.6, .4, .05, 0, -.22, -.2, C('#4a2620')); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.box(.05, .11, .05, s * (.3 + i * .02), -.08 - i * .1, .16, GOLD, { mat: M_STEEL }); }),
  torso: geoOf(b => { b.box(.7, .4, .46, 0, .2, 0, C('#5a4a44'), { tx: 1.25, tz: 1.1 }); b.box(.94, .46, .58, 0, .58, .01, STEEL2, { mat: M_IRON, tx: .85, tz: .85 }); b.box(.12, .5, .6, 0, .55, .03, IRON2, { mat: M_IRON }); for (const s of [-1, 1]) { b.box(.4, .3, .5, s * .56, .82, 0, IRON, { mat: M_IRON, tx: .7, tz: .7 }); for (let i = -1; i < 2; i++) b.cyl(.004, .06, .24, 5, s * (.6 + Math.abs(i) * .02), 1.05, i * .15, BN, { mat: M_BONE, rz: -s * .3 }); } b.box(.2, .2, .04, 0, .6, .33, C('#ff6a1c'), { mat: glow(1.3), rz: .78 }); }),
  head: geoOf(b => { b.box(.36, .4, .36, 0, .16, .02, IRON, { mat: M_IRON, tx: .85, tz: .85 }); b.box(.4, .1, .4, 0, .3, .02, STEEL2, { mat: M_IRON }); b.box(.26, .06, .05, 0, .19, .2, DARK); for (const s of [-1, 1]) { b.box(.07, .045, .04, s * .07, .19, .215, C(EYE.boss), { mat: glow(4) }); b.cyl(.005, .07, .34, 6, s * .25, .42, 0, BN, { mat: M_BONE, rz: -s * .7 }); } for (let i = -1; i < 2; i++) b.box(.035, .14, .03, i * .08, .05, .2, DARK); }),
  armL: geoOf(b => { b.box(.24, .46, .26, 0, -.2, 0, C('#6a5148')); }), fore: geoOf(b => { b.box(.22, .4, .24, 0, -.18, 0, C('#5a4038')); b.box(.29, .26, .3, 0, -.24, 0, IRON, { mat: M_IRON }); b.box(.22, .18, .22, 0, -.46, 0, C('#4a342c')); }),
  thigh: geoOf(b => b.box(.28, .5, .3, 0, -.22, 0, C('#4b3b36'), { tx: 1.15 })), shin: geoOf(b => { b.box(.25, .44, .27, 0, -.18, 0, IRON2, { mat: M_IRON }); b.box(.28, .16, .44, 0, -.42, .07, IRON2, { mat: M_IRON }); }),
  mace: geoOf(b => { b.cyl(.045, .045, 1.3, 7, 0, 0, .45, WOOD2, { rx: PI / 2 }); b.ball(.3, 0, 0, 1.2, IRON, { mat: M_STEEL, det: 1 }); for (let i = 0; i < 10; i++) { const a = i * 2.4, y = 1 - (i + .5) / 5, q = Math.sqrt(1 - y * y); b.cyl(.004, .06, .2, 5, Math.cos(a) * q * .34, y * .34, 1.2 + Math.sin(a) * q * .34, STEEL, { mat: M_STEEL, rz: -Math.cos(a) * q * 1.5, rx: Math.sin(a) * q * 1.5 + (y < -.3 ? PI : 0) }); } b.cyl(.07, .07, .08, 7, 0, 0, .92, GOLD, { rx: PI / 2, mat: M_STEEL }); }),
};
const RG = {
  body: geoOf(b => { b.ball(.24, 0, 0, -.1, RAT, { det: 1, sx: .9, sy: .88, sz: 1.35, jit: .12 }); b.ball(.19, 0, .01, .22, RAT, { det: 1, sx: .85, sy: .85, sz: 1.1, jit: .1 }); for (let i = 0; i < 6; i++) b.box(.03, .07, .1, (i % 2 - .5) * .1, .19 - Math.abs(i - 2) * .015, -.3 + i * .1, RAT2, { rx: -.6 }); }),
  head: geoOf(b => { b.ball(.14, 0, 0, .05, RAT, { det: 1, sz: 1.25, sy: .9 }); b.box(.1, .09, .18, 0, -.02, .22, RAT, { tx: .8 }); b.box(.05, .04, .04, 0, 0, .32, PINK); for (const s of [-1, 1]) { b.ball(.07, s * .11, .11, -.01, PINK, { sz: .35, det: 1 }); b.box(.045, .045, .04, s * .085, .045, .155, C(EYE.rat), { mat: glow(4) }); b.box(.02, .06, .02, s * .025, -.08, .29, BN); } }),
  leg: geoOf(b => { b.box(.07, .16, .08, 0, -.07, 0, RAT2); b.box(.07, .035, .13, 0, -.155, .03, PINK); }), tail: geoOf(b => b.box(.04, .04, .24, 0, 0, -.12, PINK, { tz: 1 })),
};
const slimeGeo = geoOf(b => { /* a sagging dome with a skirt, a few lumps and half digested bones */
  const c = C('#5f7f3c'), c2 = C('#4c6a33'), g = [.05, .5, .5, 0], g2 = [.12, .6, .2, 0]; b.ball(.44, 0, .13, 0, c, { det: 2, sx: 1.08, sy: 1.12, sz: 1.08, jit: .1, cut: -.12, mat: g }); b.cyl(.44, .58, .12, 14, 0, .06, 0, c2, { mat: g });
  for (let i = 0; i < 7; i++) { const a = i * .9 + .3; b.ball(.13 + hash1(i) * .05, Math.cos(a) * .47, .05, Math.sin(a) * .47, c2, { det: 1, sy: .75, mat: g, cut: -.05 }); }
  b.ball(.1, .14, .58, .02, C('#86a852'), { det: 1, mat: g2, sy: .5 }); b.ball(.07, -.16, .52, .1, C('#86a852'), { det: 1, mat: g2, sy: .5 });
  for (const s of [-1, 1]) { b.box(.17, .17, .1, s * .17, .34, .4, DARK); b.box(.105, .12, .06, s * .17, .345, .445, C(EYE.slime), { mat: glow(2.8) }); } b.box(.24, .05, .06, 0, .18, .47, C('#1c2814')); for (const s of [-1, 0, 1]) b.box(.03, .05, .03, s * .07, .165, .505, BN);
  b.box(.3, .04, .04, .3, .3, -.3, BN, { mat: M_BONE, rz: .7, ry: .6 }); b.box(.22, .035, .035, -.36, .34, -.16, BN2, { mat: M_BONE, rz: -.9 }); });

const KIND = {
  rat: { hp: 4, r: .27, mass: .7, speed: 5.1, gold: [2, 3] }, skeleton: { hp: 11, r: .32, mass: 1.8, speed: 2.7, gold: [3, 5] },
  slime: { hp: 9, r: .46, mass: 2, speed: 0, gold: [1, 2] }, boss: { hp: 64, r: .74, mass: 14, speed: 2.1, gold: [24, 30] },
};
function buildMonster(m) {
  const mat = uber({ rim: { rat: 0x5a4034, skeleton: 0x33506a, slime: 0x4a6a34, boss: 0x6a3a20 }[m.kind] }); m.mat = mat; let r;
  if (m.kind === 'skeleton') { r = humanoid(SG, { hip: .76, waist: .1, neck: .54, shW: .22, sh: .48, ua: .27, hipW: .09, th: .37 }, mat); r.weapon = joint(r.fR, SG.sword, mat, 0, -.28, 0); r.shield = joint(r.fL, SG.shield, mat, .05, -.2, .09); }
  else if (m.kind === 'boss') { r = humanoid(BG, { hip: .98, waist: .14, neck: .84, headZ: .08, shW: .6, sh: .72, ua: .42, hipW: .2, th: .46 }, mat); r.weapon = joint(r.fR, BG.mace, mat, 0, -.46, 0); }
  else if (m.kind === 'rat') { r = { root: new T.Group(), mat }; r.body = joint(r.root, RG.body, mat, 0, .3, 0); r.head = joint(r.body, RG.head, mat, 0, .05, .4); r.legs = [[.13, .22], [-.13, .22], [.14, -.24], [-.14, -.24]].map(([x, z]) => joint(r.body, RG.leg, mat, x, -.12, z)); r.tail = []; let p = r.body, z = -.38; for (let i = 0; i < 4; i++) { p = joint(p, RG.tail, mat, 0, i ? 0 : .02, i ? -.22 : z, false); p.scale.setScalar(i ? .86 : 1); r.tail.push(p); } r.root.scale.setScalar(1.12); }
  else { r = { root: new T.Group(), mat }; r.body = joint(r.root, slimeGeo, mat, 0, 0, 0); mat.userData.u.uTint.value.setHSL(rnd(.18, .32), .3, .82); }
  m.rig = r; r.root.position.set(m.x, 0, m.z); scene.add(r.root);
}
function animMonster(m, dt, t) {
  const r = m.rig, u = r.mat.userData.u; r.root.position.set(m.x, m.y, m.z); r.root.rotation.y = m.yaw; u.uFlash.value = m.flash > 0 ? (m.kind === 'boss' ? .5 : .88) : 0;
  u.uGlowK.value = m.aggro ? 1.15 + (m.tele ? .9 * (.5 + .5 * Math.sin(t * 26)) : 0) : .6 + .1 * Math.sin(t * 2 + m.seed); const mv = Math.min(1, m.spd / (KIND[m.kind].speed || 1));
  if (m.kind === 'rat') {
    const g = m.ph; r.legs.forEach((l, i) => { l.rotation.x = Math.sin(g + (i < 2 ? 0 : 2.4) + (i % 2) * .5) * .95 * mv; }); let by = .3 + Math.abs(Math.sin(g)) * .07 * mv, rx = Math.sin(g + .6) * .14 * mv; if (m.st === 'crouch') { by = .21; rx = -.22; } if (m.st === 'lunge') { by = .42; rx = -.35 + m.t * 2; } if (m.st === 'stun') rx = .2;
    r.body.position.y = damp(r.body.position.y, by, 25, dt); r.body.rotation.x = damp(r.body.rotation.x, rx, 25, dt); r.head.rotation.x = damp(r.head.rotation.x, m.st === 'crouch' ? .35 : Math.sin(t * 7 + m.seed) * .08 - rx * .6, 18, dt); r.tail.forEach((q, i) => { q.rotation.y = Math.sin(t * (4 + mv * 7) - i * .8 + m.seed) * .32; q.rotation.x = i ? .05 : .22; }); return;
  }
  if (m.kind === 'slime') { const s = m.size === 2 ? 1 : .64; let q = 1 + Math.sin(t * 3.2 + m.seed) * .035; if (m.st === 'charge') q = 1 - .32 * smooth(0, .4, m.t); if (m.st === 'hop') q = 1.18 - .12 * Math.abs(m.t / .55 - .5); if (m.st === 'land') q = 1 - .42 * Math.exp(-m.t * 9) * Math.cos(m.t * 24); if (m.st === 'stun') q = .8 + .15 * Math.sin(m.t * 30); m.sq = damp(m.sq || 1, q, 30, dt); const w = 1 / Math.sqrt(Math.max(.4, m.sq)); r.body.scale.set(s * w, s * m.sq, s * w); return; }
  /* skeleton and boss share the humanoid pose code */
  const B = m.kind === 'boss', A = (B ? .5 : .55) * mv, ph = m.ph, H = r.d.hip; let L = B ? 14 : 18, by = H - (B ? .06 : .03) + Math.abs(Math.cos(ph)) * .045 * mv, tx = B ? .18 : .1, ty = Math.sin(ph) * .1 * mv, cr = B ? .15 : .12, ax = -.5 + Math.sin(ph) * .3 * mv, ay = -.2, fx = -.85, sx = .5, lx = -.55 - Math.sin(ph) * .3 * mv, ly = .1, flx = -.8, hx = 0;
  if (!B && m.guard > 0) { lx = -1.25; ly = -.35; flx = -.55; cr = .3; by -= .05; ax = -.9; ay = -.7; }
  const q = m.t / (m.dur || 1);
  if (m.st === 'windup') { L = 16; ax = -2.9; ay = -.65; fx = -.9; sx = .2; ty = -.75; tx = -.12; lx = -.9; by -= .04; if (Math.sin(t * 60) > 0) ay += .04; }
  else if (m.st === 'swing') { const k = smooth(0, .7, q); L = 60; ax = lerp(-2.7, -.9, k); ay = lerp(-.9, .75, k); fx = -.15; sx = 1.35; ty = lerp(-.7, .6, k); tx = .32; cr = .35; }
  else if (m.st === 'recover') { ax = -.55; ay = .5; sx = 1.1; ty = .35; tx = .35; L = 10; }
  else if (m.st === 'stun') { tx = -.32 + Math.sin(m.t * 18) * .06; ty = Math.sin(m.t * 13) * .15; ax = .1; lx = .1; hx = -.3; cr = .3; }
  else if (m.st === 'slamW') { L = 10; ax = -3.2; ay = 0; fx = -.5; sx = .1; lx = -3; flx = -.6; tx = -.3; } else if (m.st === 'slam') { L = 50; ax = -.85; fx = -.05; sx = 1.4; lx = -.9; tx = .75; cr = .6; by = H - .22; }
  else if (m.st === 'sweepW') { L = 10; ax = -1.4; ay = -2.1; fx = -.2; sx = 1.4; ty = -1; tx = .1; } else if (m.st === 'sweep') { const k = smooth(0, .8, q); L = 50; ax = -1.35; ay = lerp(-1.9, 1.4, k); fx = -.05; sx = 1.45; ty = lerp(-.9, .9, k); tx = .3; cr = .4; }
  else if (m.st === 'chargeW') { tx = .55; cr = .55; by = H - .18; ax = .6; sx = .8; hx = -.4; if (Math.sin(t * 20) > .6) by += .03; } else if (m.st === 'charge') { tx = .65; L = 24; ax = .5; sx = .7; hx = -.5; }
  else if (m.st === 'roar') { tx = -.4; ax = -1.2; ay = -1.3; lx = -1.2; ly = 1.3; fx = flx = -.9; hx = -.5; by += Math.sin(t * 50) * .012; }
  else if (m.st === 'rise') { const k = 1 - sat(m.t / .7); by -= k * .7; tx = .9 * k; cr = k * 1.4; }
  r.body.position.y = damp(r.body.position.y, by, 18, dt); ease1(r.torso, 'x', tx, L, dt); ease1(r.torso, 'y', ty, L, dt); ease1(r.head, 'x', hx - tx * .5, L, dt); ease1(r.aR, 'x', ax, L, dt); ease1(r.aR, 'y', ay, L, dt); ease1(r.fR, 'x', fx, L, dt); ease1(r.weapon, 'x', sx, L, dt); ease1(r.aL, 'x', lx, L, dt); ease1(r.aL, 'y', ly, L, dt); ease1(r.fL, 'x', flx, L, dt); if (r.shield) r.shield.rotation.x = -(r.aL.rotation.x + r.fL.rotation.x) * .9; legs(r, ph, A, cr, dt, 18);
}

/* ---------- debris, splats, coins ---------- */
const GIB = { bone: geoOf(b => { b.box(.26, .042, .042, 0, 0, 0, BN, { mat: M_BONE }); b.ball(.04, -.13, 0, 0, BN, { mat: M_BONE }); b.ball(.04, .13, 0, 0, BN, { mat: M_BONE }); }), rib: geoOf(b => { b.box(.2, .03, .035, 0, 0, 0, BN2, { mat: M_BONE }); b.box(.03, .03, .1, .1, 0, .04, BN2, { mat: M_BONE }); }), skull: geoOf(b => { b.ball(.13, 0, 0, 0, BN, { mat: M_BONE, det: 1, sz: 1.1 }); for (const s of [-1, 1]) b.box(.055, .055, .03, s * .05, 0, .125, DARK); b.box(.12, .06, .1, 0, -.09, .05, BN2, { mat: M_BONE }); }), plank: geoOf(b => b.box(.36, .035, .1, 0, 0, 0, WOOD)), hoop: geoOf(b => b.box(.24, .03, .05, 0, 0, 0, IRON, { mat: M_IRON })), goo: geoOf(b => b.ball(.09, 0, 0, 0, C('#5d7a38'), { det: 1, mat: [.03, .5, .4, 0], jit: .3 })), fur: geoOf(b => b.box(.13, .07, .09, 0, 0, 0, RAT)), helm: geoOf(b => { b.cyl(.05, .19, .14, 8, 0, 0, 0, RUST, { mat: M_IRON }); }), stone: geoOf(b => b.ball(.09, 0, 0, 0, C('#77787c'), { jit: .6 })) };
const gibs = [...Array(120)].map(() => { const m = new T.Mesh(GIB.bone, matLoose); m.castShadow = m.receiveShadow = true; m.position.y = -60; scene.add(m); return { m, life: 0 }; }); let gibI = 0;
function gib(kind, x, y, z, vx, vy, vz, life = 24, s = 1) { const g = gibs[gibI++ % gibs.length]; g.m.geometry = GIB[kind]; g.m.position.set(x, y, z); g.m.rotation.set(rnd(6), rnd(6), rnd(6)); g.m.scale.setScalar(s); g.s = s; g.life = life; g.v = [vx, vy, vz]; g.a = [rnd(-12, 12), rnd(-12, 12), rnd(-12, 12)]; g.rest = false; }
function updateGibs(dt, L) {
  for (const g of gibs) {
    if (g.life <= 0) continue; g.life -= dt; const p = g.m.position; if (g.life <= 0) { p.y = -60; continue; } if (g.life < 1.5) { g.m.scale.setScalar(g.s * g.life / 1.5); } if (g.rest) continue;
    g.v[1] -= 15 * dt; const nx = p.x + g.v[0] * dt, nz = p.z + g.v[2] * dt, c = L.id(Math.round(nx), Math.round(nz)); if (L.cell[c] !== FLOOR && p.y < L.wallH[c] || L.solid[c] && !L.solid[c].breakable && p.y < .7) { g.v[0] *= -.4; g.v[2] *= -.4; } else { p.x = nx; p.z = nz; }
    p.y += g.v[1] * dt; g.m.rotation.x += g.a[0] * dt; g.m.rotation.y += g.a[1] * dt; g.m.rotation.z += g.a[2] * dt;
    if (p.y < .05) { p.y = .05; if (Math.abs(g.v[1]) > 1.2) { g.v[1] *= -.38; g.v[0] *= .6; g.v[2] *= .6; g.a = g.a.map(q => q * .5); } else { g.rest = true; g.m.rotation.x = Math.round(g.m.rotation.x / PI) * PI; g.m.rotation.z = Math.round(g.m.rotation.z / PI) * PI; } }
  }
}
const splatGeo = [0, 1, 2].map(k => geoOf(b => { const n = 13, c = C('#64803c'), q = i => { const a = i / n * TAU, r = .55 + .45 * hash1((i % n) * 3.3 + k * 17); return [Math.cos(a) * r, 0, Math.sin(a) * r]; }; for (let i = 0; i < n; i++) b.tri([0, .02, 0], q(i + 1), q(i), c, [.03, .75, .5, 0], C('#4b6130'), C('#4b6130')); for (let i = 0; i < 4; i++) b.ball(.1, Math.cos(i * 1.9 + k) * 1.15, 0, Math.sin(i * 1.9 + k) * 1.15, c, { sy: .15, mat: [.03, .75, .5, 0] }); }));
const matGoo = uber(), matBlood = uber(); matBlood.userData.u.uTint.value.set(.62, .07, .1);
const splats = [...Array(34)].map(() => { const m = new T.Mesh(splatGeo[0], matGoo); m.receiveShadow = true; m.position.y = -60; scene.add(m); return { m, life: 0 }; }); let splatI = 0;
function splat(x, z, s, blood) { const g = splats[splatI++ % splats.length]; g.m.geometry = splatGeo[splatI % 3]; g.m.material = blood ? matBlood : matGoo; g.m.position.set(x, .026 + (splatI % 7) * .0015, z); g.m.rotation.y = rnd(6); g.s = s; g.life = 26; g.age = 0; }
function updateSplats(dt) { for (const g of splats) { if (g.life <= 0) continue; g.life -= dt; g.age += dt; const k = g.s * smooth(0, .16, g.age) * smooth(0, 2, g.life); g.m.scale.set(k, 1, k); if (g.life <= 0) g.m.position.y = -60; } }
const DROP = { coin: geoOf(b => b.cyl(.085, .085, .028, 8, 0, 0, 0, C('#e8b040'), { rx: PI / 2, mat: [.32, .8, .1, 0] })), potion: geoOf(b => { b.ball(.12, 0, 0, 0, C('#d83a34'), { det: 1, mat: [.75, .6, .1, 0] }); b.cyl(.045, .055, .12, 7, 0, .14, 0, C('#b8c4cc'), { mat: M_STEEL }); b.cyl(.05, .045, .06, 7, 0, .22, 0, WOOD); }) };
const drops = [...Array(90)].map(() => { const m = new T.Mesh(DROP.coin, matLoose); m.castShadow = true; m.position.y = -60; scene.add(m); return { m, on: false }; });
