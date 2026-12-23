const CLK = C('#7a2c26'), CLK2 = C('#56201d'), STEEL = C('#a5adb8'), STEEL2 = C('#7b838f'), LEATH = C('#5c4230'), PANT = C('#403d44'), BOOT = C('#33271f'), SKIN = C('#c08f6c');
const GOLD = C('#d9a23a'), IRON = C('#4a4c52'), WOOD2 = C('#543a25');
const HAIR = C('#5a3a28'), CHAR = C('#2a1a12'), BLADE = C('#c6d0dc'), BLADE2 = C('#8f9aa8'), TRIM = C('#a8763a'), THREAD = C('#8f6d48');
const HERO_PARTS = {
  hips: b => { b.box(.32, .18, .22, 0, 0, 0, LEATH); b.box(.36, .07, .26, 0, .08, 0, BOOT); b.box(.09, .09, .04, 0, .08, .14, GOLD, { mat: M_STEEL }); for (const s of [-1, 1]) b.box(.15, .2, .05, s * .1, -.1, .12, STEEL2, { mat: M_IRON, rx: -.12 }); b.box(.1, .12, .08, .19, -.02, .05, LEATH); },
  torso: b => { b.box(.32, .2, .22, 0, .12, 0, LEATH, { tx: 1.12 }); b.box(.38, .3, .27, 0, .34, .01, STEEL, { mat: M_STEEL, tx: 1.05, tz: .9 }); b.box(.05, .28, .29, 0, .34, .015, STEEL2, { mat: M_STEEL }); b.box(.44, .1, .3, 0, .5, -.01, CLK); b.box(.5, .1, .32, 0, .46, -.03, CLK2, { tx: .8 }); },
  head: b => { b.box(.19, .2, .18, 0, .1, .02, SKIN); b.box(.17, .07, .03, 0, .05, .115, HAIR); for (const s of [-1, 1]) b.box(.035, .035, .02, s * .05, .12, .115, C('#ffe2b0'), { mat: glow(.55) }); b.ball(.185, 0, .15, -.06, CLK, { det: 1, sy: 1.1, sz: .9 }); b.box(.3, .09, .2, 0, .26, .07, CLK, { rx: .25, tx: .7 }); for (const s of [-1, 1]) b.box(.06, .26, .2, s * .125, .12, .05, CLK2, { rz: s * .1 }); b.box(.12, .16, .16, 0, .2, -.18, CLK2, { rx: -.6, tx: .4, tz: .4 }); b.box(.3, .1, .28, 0, .0, -.02, CLK2); },
  armL: b => { b.box(.12, .27, .13, 0, -.12, 0, LEATH); b.box(.2, .13, .22, .03, .01, 0, STEEL, { mat: M_STEEL, tx: .7, tz: .7 }); },
  fore: b => { b.box(.1, .24, .11, 0, -.11, 0, LEATH); b.box(.125, .14, .13, 0, -.12, 0, STEEL2, { mat: M_IRON }); b.box(.1, .1, .1, 0, -.27, 0, BOOT); },
  thigh: b => { b.box(.145, .38, .16, 0, -.18, 0, PANT, { tx: 1.12 }); },
  shin: b => { b.box(.12, .32, .13, 0, -.14, 0, BOOT); b.box(.13, .13, .05, 0, -.03, .075, STEEL2, { mat: M_IRON }); b.box(.145, .1, .25, 0, -.35, .045, BOOT); },
  cape: b => { b.box(.44, .4, .045, 0, -.18, 0, CLK, { tx: .82 }); },
  cape2: b => { b.box(.5, .4, .04, 0, -.18, 0, CLK2, { tx: .88 }); for (let i = 0; i < 4; i++) b.box(.09, .12, .035, -.18 + i * .12, -.4, 0, CLK2, { rz: i % 2 ? .3 : -.2 }); },
  sword: b => { b.box(.05, .05, .2, 0, 0, -.03, LEATH); b.ball(.045, 0, 0, -.15, GOLD, { mat: M_STEEL }); b.box(.26, .05, .05, 0, 0, .08, GOLD, { mat: M_STEEL }); const c = BLADE, c2 = BLADE2, z0 = .1, z1 = .86, w = .05, t = .018, m = [.05, .85, .1, 0]; for (const s of [-1, 1]) { const A = [0, s * t, z0], B = [0, s * t, z1], L1 = [-w, 0, z0], L2 = [-w * .8, 0, z1], R1 = [w, 0, z0], R2 = [w * .8, 0, z1], TP = [0, 0, z1 + .13]; const o = [0, 0, .4]; b.quadOut(A, B, L2, L1, o, c, m); b.quadOut(A, B, R2, R1, o, c2, m); b.triOut(B, L2, TP, o, c, m); b.triOut(B, R2, TP, o, c2, m); } },
  torch: b => { b.cyl(.036, .026, .5, 6, 0, .08, 0, WOOD2); b.cyl(.075, .05, .13, 7, 0, .36, 0, CHAR); b.cyl(.062, .062, .03, 7, 0, .29, 0, IRON, { mat: M_IRON }); b.cyl(.082, .076, .03, 7, 0, .41, 0, C('#ff8a30'), { mat: glow(1.8) }); },
};

const noiseTexels = makeNoise().image;
function noiseAt(u, v, channel) {
  const { data, width: n } = noiseTexels, x = u * n - .5, y = v * n - .5, i = Math.floor(x), j = Math.floor(y);
  const at = (a, b) => data[((b % n + n) % n * n + (a % n + n) % n) * 4 + channel] / 255;
  return lerp(lerp(at(i, j), at(i + 1, j), x - i), lerp(at(i, j + 1), at(i + 1, j + 1), x - i), y - j);
}
function facePlane([nx, ny, nz], [x, y, z]) {
  if (Math.abs(ny) > .55) return [x, z];
  return Math.abs(nx) > Math.abs(nz) ? [z, y] : [x, y];
}
function grainAt(u, v) {
  const coarse = noiseAt(u * .23, v * .23, 0), fine = noiseAt(u * .83 + .37, v * .83 + .37, 1), pits = noiseAt(u * .83 + .37, v * .83 + .37, 2);
  return (.62 + .62 * coarse) * (.66 + .7 * fine) * (1 - .45 * smooth(.7, .84, pits));
}
const TEXEL = 1 / TEXELS_PER_UNIT;
const near = (v, target, reach) => Math.abs(v - target) < reach;
const scaled = (c, k) => c.map(v => v * k);

const SURFACES = {
  leather({ color, island, edge }) {
    const wide = Math.min(island.width, island.height) > .11, onSeam = edge.distance > TEXEL && edge.distance < TEXEL * 2;
    if (wide && onSeam) return { color: Math.floor(edge.along / TEXEL) % 4 < 2 ? THREAD : scaled(color, .75) };
    return { color: scaled(color, edge.distance < TEXEL ? 1.2 : 1) };
  },
  boot({ color, u, v, edge }) {
    const crease = noiseAt(u * .4, v * 2.2, 3) > .62;
    return { color: scaled(color, edge.distance < TEXEL ? 1.35 : crease ? .7 : 1) };
  },
  steel({ color, u, v, edge }) {
    const scratch = Math.abs((u * 7 + v * 11 + noiseAt(u * .6, v * .6, 3) * 1.5) % 1) < .09 && noiseAt(u * 1.7, v * 1.7, 0) > .5;
    if (edge.distance < TEXEL) return { color: scaled(color, 1.35), polish: .15 };
    if (scratch) return { color: scaled(color, 1.45), polish: .2 };
    return { color: scaled(color, .92 - .3 * smooth(.55, .75, noiseAt(u * 1.1 + .2, v * 1.1, 2))) };
  },
  blade({ color, p }) {
    const side = Math.abs(p[0]);
    if (side < .01) return { color: scaled(color, .6) };
    return side > .03 ? { color: scaled(color, 1.3), polish: .15 } : { color };
  },
  cloth({ color, u, v, p, island }) {
    if (island.part === 'cape2' && near(p[1], -.33, TEXEL)) return { color: TRIM };
    const weave = (Math.floor(u / TEXEL) + Math.floor(v / TEXEL)) % 2 ? 1.1 : .9, fold = 1 + .16 * Math.sin(u * 42 + v * 5);
    return { color: scaled(color, weave * fold) };
  },
  skin({ color, p, normal }) {
    if (normal[2] < .9) return { color };
    const side = Math.abs(p[0]);
    if (near(side, .05, .03) && near(p[1], .155, TEXEL / 2)) return { color: HAIR };
    if (side < .012 && near(p[1], .1, .025)) return { color: scaled(color, 1.25) };
    if (near(side, .065, .02) && near(p[1], .095, .012)) return { color: mixC(color, C('#a04a38'), .5) };
    return { color };
  },
  hair({ color, u }) { return { color: scaled(color, Math.floor(u / TEXEL) % 2 ? 1.3 : .8) }; },
  wood({ color, u, v }) { return { color: scaled(color, .8 + .5 * noiseAt(u * 3, v * .3, 1)) }; },
  wrap({ color, u, v }) { return { color: scaled(color, (v * 22 + u * 9) % 1 < .3 ? .5 : 1.25) }; },
  plain({ color }) { return { color }; },
};
const SURFACE_OF = new Map([
  [LEATH, 'leather'], [BOOT, 'boot'], [STEEL, 'steel'], [STEEL2, 'steel'], [IRON, 'steel'], [GOLD, 'steel'],
  [BLADE, 'blade'], [BLADE2, 'blade'], [CLK, 'cloth'], [CLK2, 'cloth'], [PANT, 'cloth'], [SKIN, 'skin'], [HAIR, 'hair'], [WOOD2, 'wood'], [CHAR, 'wrap'],
]);
function paintHero(island, p, edge) {
  const { color, normal, mat } = island, [, metal, grain] = mat, [u, v] = facePlane(normal, p);
  const surface = SURFACES[SURFACE_OF.get(color) || 'plain']({ island, color, normal, p, u, v, edge });
  return {
    color: scaled(surface.color, lerp(1, grainAt(u, v), grain)),
    metalness: metal * .55,
    roughness: lerp(.93, .36, metal) - (surface.polish || 0),
  };
}
const HERO_JOINTS = [
  ['body', 'hero', null, 0, .8, 0],
  ['hips', 'body', 'hips', 0, 0, 0],
  ['torso', 'body', 'torso', 0, .08, 0],
  ['head', 'torso', 'head', 0, .55, .01],
  ['aL', 'torso', 'armL', .255, .46, 0],
  ['fL', 'aL', 'fore', 0, -.27, 0],
  ['lL', 'body', 'thigh', .1, -.03, 0],
  ['sL', 'lL', 'shin', 0, -.37, 0],
  ['aR', 'torso', 'armL', -.255, .46, 0],
  ['fR', 'aR', 'fore', 0, -.27, 0],
  ['lR', 'body', 'thigh', -.1, -.03, 0],
  ['sR', 'lR', 'shin', 0, -.37, 0],
  ['cape', 'torso', 'cape', 0, .48, -.17],
  ['cape2', 'cape', 'cape2', 0, -.36, 0],
  ['sword', 'fR', 'sword', 0, -.27, 0],
  ['torch', 'fL', 'torch', 0, -.27, 0],
  ['tip', 'torch', null, 0, .44, 0],
];
function dataTexture(data, { width, height }, colorSpace) {
  const t = new T.DataTexture(data, width, height, T.RGBAFormat);
  t.magFilter = T.NearestFilter;
  t.minFilter = T.LinearFilter;
  t.colorSpace = colorSpace;
  t.needsUpdate = true;
  return t;
}
function heroMaterial(atlas) {
  const { color, metalRough, emissive, glowMax } = atlas.bake(paintHero), metalRoughMap = dataTexture(metalRough, atlas, T.NoColorSpace);
  return new T.MeshStandardMaterial({
    name: 'hero', metalness: 1, roughness: 1, map: dataTexture(color, atlas, T.SRGBColorSpace),
    metalnessMap: metalRoughMap, roughnessMap: metalRoughMap,
    emissive: 0xffffff, emissiveIntensity: glowMax, emissiveMap: dataTexture(emissive, atlas, T.SRGBColorSpace),
  });
}
function buildHero() {
  const atlas = new TextureAtlas(), root = new T.Group(), nodes = { hero: root };
  const builders = Object.entries(HERO_PARTS).map(([part, shape]) => { const b = new TexturedBuilder(atlas, part); shape(b); return [part, b]; });
  atlas.pack();
  const geometries = Object.fromEntries(builders.map(([part, b]) => [part, b.buildTextured()])), material = heroMaterial(atlas);
  root.name = 'hero';
  for (const [name, parent, part, x, y, z] of HERO_JOINTS) {
    const node = part ? new T.Mesh(geometries[part], material) : new T.Group();
    node.name = name;
    node.position.set(x, y, z);
    nodes[parent].add(node);
    nodes[name] = node;
  }
  return root;
}
