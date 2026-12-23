/* ===================================================================
   3. RENDERER, MATERIALS, POST PROCESS, LEVEL MESHES
   =================================================================== */
const canvas = document.getElementById('view');
const renderer = new T.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.autoClear = true; renderer.info.autoReset = false;
const scene = new T.Scene(); scene.background = new T.Color(0x020306);
const VIEW_H = 13.6, CAM_DIR = new T.Vector3(1, Math.tan(EL) * Math.SQRT2, 1).normalize();
const camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 90);
camera.position.copy(CAM_DIR).multiplyScalar(45); camera.up.set(0, 1, 0); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
const camR = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), camU = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 1), camF = CAM_DIR.clone().negate();

const tNoise = makeNoise();
const blankTex = (r, g, b) => { const t = new T.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t; };
const U = { uTime: { value: 0 }, tNoise: { value: tNoise }, tDecal: { value: blankTex(128, 128, 128) }, tWet: { value: blankTex(0, 0, 0) }, uLvl: { value: new T.Vector4(0, 0, 1, 1) }, uHeroV: { value: new T.Vector3() }, uMoss: { value: 0 }, uMossC: { value: new T.Color() }, uPx: { value: 1 } };

const GLSL_LIB = `
float b2x(vec2 a){a=floor(a);return fract(a.x*.5+a.y*a.y*.75);}
float b4x(vec2 a){return b2x(.5*a)*.25+b2x(a);}
float b8x(vec2 a){return b4x(.5*a)*.25+b2x(a);}
`;
const GLSL_WET = `
vec2 wetAt(vec2 p){vec4 w=texture2D(tWet,(p-uLvl.xy)/uLvl.zw);float n=texture2D(tNoise,p*.19).b;float a=w.r+(n-.5)*.55*smoothstep(.02,.3,w.r);return vec2(smoothstep(.40,.50,a),a);}
`;
/* one lit "uber" material for stone, props and actors: a single program keeps start-up and level loads hitch free */
function uber(o = {}) {
  const m = new T.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: .93, metalness: 0 });
  const u = { uFlash: { value: 0 }, uRim: { value: new T.Color(o.rim || 0) }, uCut: { value: o.cut ? 1 : 0 }, uGlowK: { value: 1 }, uTint: { value: new T.Color(1, 1, 1) } };
  m.userData.u = u;
  m.onBeforeCompile = uberCompile; m.customProgramCacheKey = () => 'uber'; return m;
}
function uberFromModel(source, o) {
  if (!source.map) throw new Error(`model material "${source.name}" has no base color texture`);
  const m = uber(o); m.vertexColors = false; m.emissive.copy(source.emissive);
  for (const k of ['map', 'metalnessMap', 'roughnessMap', 'emissiveMap', 'metalness', 'roughness', 'emissiveIntensity']) m[k] = source[k];
  return m;
}
function uberCompile(sh) {
  Object.assign(sh.uniforms, U, this.userData.u);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
    attribute vec4 aMat; varying vec4 vMat; varying vec3 vWP; varying vec3 vOP; varying vec3 vON; uniform float uTime;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
    #ifdef USE_MAP
    vMat=vec4(0.);
    #else
    vMat=aMat;
    #endif
    vOP=position; vON=normal;
    if(aMat.w>2.5){ vec3 q=(modelMatrix*vec4(position,1.)).xyz; float k=max(0.,2.4-q.y)*.05; transformed.x+=sin(uTime*1.3+q.y*2.+q.z)*k; transformed.z+=sin(uTime*1.1+q.y*2.+q.x)*k; }
    vWP=(modelMatrix*vec4(transformed,1.)).xyz;`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
    varying vec4 vMat; varying vec3 vWP; varying vec3 vOP; varying vec3 vON;
    uniform sampler2D tNoise,tDecal,tWet; uniform vec4 uLvl; uniform float uTime,uFlash,uCut,uMoss,uGlowK; uniform vec3 uRim,uHeroV,uMossC,uTint;
    ${GLSL_LIB}${GLSL_WET}`)
    .replace('#include <clipping_planes_fragment>', `
    if(uCut>.5&&vWP.y>.7){ vec3 vp=-vViewPosition; vec2 q=vp.xy-uHeroV.xy; q.y*=.8; float k=(1.-smoothstep(.62,1.3,length(q)))*step(uHeroV.z+.55,vp.z); if(b4x(gl_FragCoord.xy)<k*.9) discard; }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
    diffuseColor.rgb*=uTint; vec3 baseC=diffuseColor.rgb; vec3 bumpW=vec3(0.); float wet=0.; float ember=0.;
    { vec3 an=abs(vON); int ax=an.y>.55?1:(an.x>an.z?0:2); vec2 nu=ax==1?vOP.xz:(ax==0?vOP.zy:vOP.xy);
      vec4 n1=texture2D(tNoise,nu*.23), n2=texture2D(tNoise,nu*.83+.37);
      float g=(.62+.62*n1.r)*(.66+.7*n2.g)*(1.-.45*smoothstep(.70,.84,n2.b)); diffuseColor.rgb*=mix(1.,g,vMat.z);
      if(vMat.w>.5&&vMat.w<2.5){
        float up=ax==1?1.:.45; float mo=smoothstep(.56,.72,n1.g*.75+n2.r*.25+(up-.7)*.12-.12*smoothstep(.4,2.2,vWP.y))*uMoss; diffuseColor.rgb=mix(diffuseColor.rgb,uMossC*(.35+1.1*n2.g),mo*.8);
        float e=.016; float hx=texture2D(tNoise,nu*.83+.37+vec2(e,0.)).g-n2.g, hy=texture2D(tNoise,nu*.83+.37+vec2(0.,e)).g-n2.g; vec2 h=-vec2(hx,hy)*(2.6+mo*2.);
        bumpW=ax==1?vec3(h.x,0.,h.y):(ax==0?vec3(0.,h.y,h.x):vec3(h.x,h.y,0.));
      }
      if(vMat.w>1.5&&vMat.w<2.5){
        vec2 duv=(vWP.xz-uLvl.xy)/uLvl.zw; diffuseColor.rgb*=texture2D(tDecal,duv).rgb*2.;
        vec2 w=wetAt(vWP.xz)*step(-.2,vWP.y); wet=w.x; diffuseColor.rgb*=1.-.55*smoothstep(.12,.42,w.y); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.45,.55,.62),wet);
        float em=texture2D(tWet,duv).g; ember=smoothstep(.42,.95,em+(n2.r-.5)*.6)*(.6+.4*sin(uTime*1.7+n1.r*20.));
      } }`)
    .replace('#include <roughnessmap_fragment>', `
    #ifdef USE_ROUGHNESSMAP
    #include <roughnessmap_fragment>
    #else
    float roughnessFactor=mix(mix(roughness,.36,vMat.y),.17,wet);
    #endif`)
    .replace('#include <metalnessmap_fragment>', `
    #ifdef USE_METALNESSMAP
    #include <metalnessmap_fragment>
    #else
    float metalnessFactor=vMat.y*.55;
    #endif`)
    .replace('#include <normal_fragment_maps>', `
    normal=normalize(normal+mat3(viewMatrix)*bumpW*(1.-wet));
    if(wet>.01){ vec2 rp=vec2(sin(vWP.x*9.+uTime*1.6+sin(vWP.z*7.)),cos(vWP.z*8.-uTime*1.3+sin(vWP.x*6.)))*.035; normal=normalize(mix(normal,mat3(viewMatrix)*normalize(vec3(rp.x,1.,rp.y)),wet)); }`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
    totalEmissiveRadiance+=baseC*vMat.x*uGlowK+vec3(1.,.20,.03)*ember*1.25;
    float rimF=pow(1.-clamp(normal.z,0.,1.),2.2); totalEmissiveRadiance+=uRim*rimF;`)
    .replace('#include <opaque_fragment>', `outgoingLight=mix(outgoingLight,vec3(1.15,1.08,.98),uFlash);
    #include <opaque_fragment>`);
}
const matWorld = uber({ cut: true }), matFloor = uber(), matProp = uber({ cut: true }), matLoose = uber();

/* ---------- lights ---------- */
const hemi = new T.HemisphereLight(0x7389b4, 0x20242f, 1); scene.add(hemi);
const fill = new T.DirectionalLight(0x8ea6cc, .3); fill.position.set(3, 7, 9); scene.add(fill, fill.target);
function pointLight(shadow, size, range) {
  const l = new T.PointLight(0xffffff, 0, range, 1.8); l.castShadow = !!shadow;
  if (shadow) { l.shadow.mapSize.set(size, size); l.shadow.camera.near = .12; l.shadow.bias = -.0012; l.shadow.normalBias = .045; l.shadow.radius = 1.6; l.shadow.autoUpdate = false; l.shadow.needsUpdate = true; }
  scene.add(l); return l;
}
const heroLight = pointLight(true, 1024, 13); heroLight.shadow.autoUpdate = true;
const slots = [0, 1, 2].map(() => ({ l: pointLight(true, 512, 11), sh: true })).concat([0, 1, 2, 3, 4].map(() => ({ l: pointLight(false, 0, 11), sh: false })));
for (const s of slots) { s.src = null; s.k = 0; }
let shadowTick = 0;
/* hand the pool of real lights to the nearest flames, fading so nothing pops */
function updateLights(L, fx, fz, dt, t) {
  const src = L.lightSrc; for (const f of src) f.d = hyp((f.lx ?? f.x) - fx, (f.lz ?? f.z) - fz) - (f.cold ? -1 : 0);
  const want = src.filter(f => f.d < 17).sort((a, b) => a.d - b.d).slice(0, slots.length), has = new Set(want);
  for (const s of slots) if (s.src && !has.has(s.src)) { s.k -= dt * 4; if (s.k <= 0) { s.src.slot = null; s.src = null; s.k = 0; } }
  for (const f of want) if (!f.slot) { const free = slots.filter(s => !s.src), s = free.find(s => s.sh === !f.cold) || free[0]; if (s) { s.src = f; f.slot = s; s.k = 0; if (s.sh) s.l.shadow.needsUpdate = true; } }
  const coldK = L.lightK;
  for (const s of slots) {
    const f = s.src; if (!f) { s.l.intensity = 0; continue; } if (has.has(f)) s.k = Math.min(1, s.k + dt * 3.5);
    const fl = f.cold ? 1 + .06 * Math.sin(t * 1.1 + f.seed) : 1 + .10 * Math.sin(t * 9.3 + f.seed) + .07 * Math.sin(t * 17.7 + f.seed * 2.3) + .05 * Math.sin(t * 31 + f.seed);
    s.l.position.set(f.lx ?? f.x, f.y + (f.brazier ? .8 : .25) + (f.cold ? 0 : .02 * Math.sin(t * 13 + f.seed)), f.lz ?? f.z); s.l.color.set(f.col); s.l.distance = f.dist; s.l.intensity = f.int * (f.cold ? 10 : 17 * coldK) * fl * s.k;
  }
  const sh = slots.filter(s => s.sh && s.src); if (sh.length) sh[shadowTick++ % sh.length].l.shadow.needsUpdate = quality.shadowEvery <= 1 || shadowTick % quality.shadowEvery === 0;
}
const quality = { scaleAdd: 0, shadowEvery: 1 };

/* ---------- FX materials ---------- */
const fxMat = (vs, fs, u, o = {}) => new T.ShaderMaterial({ uniforms: u, vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendEquation: T.AddEquation, side: T.DoubleSide, ...o });

/* flames: camera facing, alpha-tested so they write depth and show up in puddle reflections */
const FLAME_MAX = 90, flameGeo = new T.InstancedBufferGeometry();
{
  flameGeo.setAttribute('position', new T.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); flameGeo.setIndex([0, 1, 2, 0, 2, 3]);
  flameGeo.setAttribute('iPos', new T.InstancedBufferAttribute(new Float32Array(FLAME_MAX * 4), 4).setUsage(T.DynamicDrawUsage)); flameGeo.setAttribute('iPar', new T.InstancedBufferAttribute(new Float32Array(FLAME_MAX * 4), 4).setUsage(T.DynamicDrawUsage)); flameGeo.instanceCount = 0;
}
const flameMat = new T.ShaderMaterial({
  uniforms: { uTime: U.uTime, tNoise: U.tNoise }, side: T.DoubleSide,
  vertexShader: `attribute vec4 iPos,iPar; varying vec2 vUv; varying vec4 vP; void main(){ vUv=vec2(position.x+.5,position.y); vP=iPar; vec4 v=viewMatrix*vec4(iPos.xyz,1.); v.xy+=vec2(position.x*.95+iPar.z*position.y*.6,position.y*1.35+iPar.w*position.y-.06)*iPos.w; v.z+=.25; gl_Position=projectionMatrix*v; }`,
  fragmentShader: `uniform float uTime; uniform sampler2D tNoise; varying vec2 vUv; varying vec4 vP;
    void main(){ float y=vUv.y, s=vP.x; float n=texture2D(tNoise,vec2(y*.22-uTime*.62,s*.137)).r, n2=texture2D(tNoise,vec2(y*.5-uTime*1.25,s*.31+.5)).g;
      float x=(vUv.x-.5)*2.+(n-.5)*1.25*y+(n2-.5)*.5*y; float w=(.62*pow(max(0.,1.-y),.75)+.05)*smoothstep(-.04,.2,y)*(.75+.5*n2);
      float d=1.-abs(x)/w; if(d<0.) discard; float h=d*(1.15-y*.85);
      vec3 a=vec3(1.05,.20,.03),b=vec3(1.8,.70,.12),c=vec3(2.3,1.65,.7); if(vP.y>.5){a=vec3(.05,.25,1.);b=vec3(.2,.7,1.8);c=vec3(1.1,1.8,2.3);}
      gl_FragColor=vec4(h>.62?c:(h>.28?b:a),1.); }`
});
const flameMesh = new T.Mesh(flameGeo, flameMat); flameMesh.frustumCulled = false; scene.add(flameMesh);
let flameN = 0; const pushFlame = (x, y, z, s, seed, hue, lx = 0, ly = 0) => { if (flameN >= FLAME_MAX) return; const a = flameGeo.attributes.iPos.array, b = flameGeo.attributes.iPar.array, i = flameN++ * 4; a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = s; b[i] = seed; b[i + 1] = hue; b[i + 2] = lx; b[i + 3] = ly; };

/* particles: chunky points, premultiplied so sparks add and dust covers */
const PMAX = 1600, P = { x: new Float32Array(PMAX * 3), v: new Float32Array(PMAX * 3), c: new Float32Array(PMAX * 4), s: new Float32Array(PMAX), life: new Float32Array(PMAX), max: new Float32Array(PMAX), g: new Float32Array(PMAX), dr: new Float32Array(PMAX), b: new Float32Array(PMAX), size: new Float32Array(PMAX), add: new Float32Array(PMAX), i: 0 };
const ptGeo = new T.BufferGeometry(); ptGeo.setAttribute('position', new T.BufferAttribute(P.x, 3).setUsage(T.DynamicDrawUsage)); ptGeo.setAttribute('aCol', new T.BufferAttribute(P.c, 4).setUsage(T.DynamicDrawUsage)); ptGeo.setAttribute('aSize', new T.BufferAttribute(P.s, 1).setUsage(T.DynamicDrawUsage));
const points = new T.Points(ptGeo, fxMat(`attribute vec4 aCol; attribute float aSize; varying vec4 vC; void main(){ vC=aCol; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); gl_PointSize=aSize; if(aSize<=0.) gl_Position=vec4(2.,2.,2.,1.); }`, `varying vec4 vC; void main(){ gl_FragColor=vC; }`, {})); points.frustumCulled = false; scene.add(points);
/* kind: add=1 glowing, add=0 opaque speck */
function emit(x, y, z, vx, vy, vz, life, size, col, add = 1, grav = 0, drag = 1, bright = 1) {
  const i = P.i; P.i = (i + 1) % PMAX; const a = i * 3; P.x[a] = x; P.x[a + 1] = y; P.x[a + 2] = z; P.v[a] = vx; P.v[a + 1] = vy; P.v[a + 2] = vz; P.life[i] = P.max[i] = life; P.size[i] = size; P.g[i] = grav; P.dr[i] = drag; P.add[i] = add;
  P.c[i * 4] = col[0] * bright; P.c[i * 4 + 1] = col[1] * bright; P.c[i * 4 + 2] = col[2] * bright; P.b[i] = add ? 0 : 1; P.c[i * 4 + 3] = P.b[i];
}
function updateParticles(dt) {
  for (let i = 0; i < PMAX; i++) {
    if (P.life[i] <= 0) { P.s[i] = 0; continue; } P.life[i] -= dt; const a = i * 3, k = Math.exp(-P.dr[i] * dt);
    P.v[a] *= k; P.v[a + 1] = P.v[a + 1] * k - P.g[i] * dt; P.v[a + 2] *= k; P.x[a] += P.v[a] * dt; P.x[a + 1] += P.v[a + 1] * dt; P.x[a + 2] += P.v[a + 2] * dt;
    if (P.x[a + 1] < .03 && P.g[i] > 0) { P.x[a + 1] = .03; P.v[a + 1] *= -.35; P.v[a] *= .6; P.v[a + 2] *= .6; }
    const f = P.life[i] / P.max[i]; P.s[i] = P.life[i] <= 0 ? 0 : Math.max(1, Math.round(P.size[i] * (f > .5 ? 1 : .5 + f) * pxRatio));
  }
  ptGeo.attributes.position.needsUpdate = ptGeo.attributes.aCol.needsUpdate = ptGeo.attributes.aSize.needsUpdate = true;
}
let pxRatio = 1;
const EMB = [C('#ffb050'), C('#ff7a20'), C('#ff5010')], BLUE = [C('#8fd0ff'), C('#4aa0ff')], DUST = [C('#6a655c'), C('#4c4a48')], BONEC = C('#d8cdb4'), GOO = C('#7fa24a'), BLOOD = C('#7a1c16');

/* dust motes: stateless, wrapped around the hero, lit only by nearby fire */
const moteMat = fxMat(`attribute vec3 aS; uniform float uTime,uPx; uniform vec3 uC; uniform vec4 uL[5]; uniform vec3 uLC[5]; varying vec3 vC;
  void main(){ vec3 p=position; p.x+=sin(uTime*.21+aS.x*9.)*.7+uTime*.12*(aS.y-.5); p.z+=cos(uTime*.17+aS.y*9.)*.7; p.y+=sin(uTime*.3+aS.z*20.)*.35;
  p.x=mod(p.x-uC.x+9.,18.)-9.+uC.x; p.z=mod(p.z-uC.z+9.,18.)-9.+uC.z; vec3 c=vec3(0.); for(int i=0;i<5;i++){ vec3 d=p-uL[i].xyz; c+=uLC[i]*uL[i].w/(1.+dot(d,d)*1.6); }
  vC=c*(.35+.65*aS.z)*(.6+.4*sin(uTime*1.3+aS.x*40.)); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); gl_PointSize=dot(vC,vec3(1.))<.05?0.:max(1.,floor(uPx*(aS.y>.8?2.:1.)+.5)); }`,
  `varying vec3 vC; void main(){ gl_FragColor=vec4(vC,0.); }`, { uTime: U.uTime, uPx: U.uPx, uC: { value: new T.Vector3() }, uL: { value: [0, 1, 2, 3, 4].map(() => new T.Vector4()) }, uLC: { value: [0, 1, 2, 3, 4].map(() => new T.Vector3()) } });
{ const n = 420, a = [], b = []; for (let i = 0; i < n; i++) { a.push(rnd(18), rnd(.2, 3), rnd(18)); b.push(rnd(), rnd(), rnd()); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(a, 3)); g.setAttribute('aS', new T.Float32BufferAttribute(b, 3)); const m = new T.Points(g, moteMat); m.frustumCulled = false; scene.add(m); }

/* sword arcs */
function ringGeo(n = 26) { const p = [], u = [], ix = []; for (let i = 0; i <= n; i++) for (let k = 0; k < 2; k++) { p.push(i / n, k, 0); u.push(i / n, k); } for (let i = 0; i < n; i++) { const a = i * 2; ix.push(a, a + 1, a + 3, a, a + 3, a + 2); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); g.setIndex(ix); return g; }
const RING = ringGeo();
const slashes = [...Array(8)].map(() => {
  const u = { uT: { value: 0 }, uA: { value: new T.Vector4() }, uCol: { value: new T.Color() }, uV: { value: 0 }, uTime: U.uTime, tNoise: U.tNoise };
  const m = new T.Mesh(RING, fxMat(`uniform vec4 uA; uniform float uV; varying vec2 vUv; void main(){ vUv=uv; float a=mix(uA.x,uA.y,uv.x), r=mix(uA.z,uA.w,uv.y); vec3 p=uV>.5?vec3(0.,sin(a)*r,cos(a)*r):vec3(sin(a)*r,(uv.x-.5)*.25,cos(a)*r); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
    `uniform float uT; uniform vec3 uCol; uniform sampler2D tNoise; varying vec2 vUv; void main(){ float h=uT*1.9; float d=h-vUv.x; if(d<0.) discard; float tr=1.-d/.95; if(tr<=0.) discard; float n=texture2D(tNoise,vec2(vUv.x*.6-uT*.4,vUv.y*.35)).r; float e=smoothstep(.0,.8,vUv.y-.45*(1.-tr))*(1.-smoothstep(.94,1.,vUv.y)); float a=tr*e*(.45+n); a=floor(a*5.+.35)/5.; if(a<=0.) discard; vec3 c=mix(uCol,vec3(1.,.95,.85),smoothstep(.55,1.,a)); gl_FragColor=vec4(c*a*1.05,a*.25); }`, u));
  m.frustumCulled = false; m.renderOrder = 5; scene.add(m); return { m, u, t: 1, dur: .2 };
});
let slashI = 0;
function slash(x, y, z, yaw, a0, a1, r0, r1, col, o = {}) { const s = slashes[slashI++ % slashes.length]; s.t = 0; s.dur = o.dur || .24; s.m.position.set(x, y, z); s.m.rotation.set(o.tilt || 0, yaw, 0, 'YXZ'); s.u.uA.value.set(a0, a1, r0, r1); s.u.uCol.value.set(col); s.u.uV.value = o.vert ? 1 : 0; return s; }

/* floor telegraphs */
const PLANE = new T.PlaneGeometry(1, 1).rotateX(-PI / 2);
const teles = [...Array(14)].map(() => {
  const u = { uP: { value: 0 }, uS: { value: new T.Vector4(1, 1, 0, 0) }, uAl: { value: 0 }, uCol: { value: new T.Color('#ff4a1c') } };
  const m = new T.Mesh(PLANE, fxMat(`uniform vec4 uS; varying vec2 vP; void main(){ vP=vec2(position.x,position.z)*2.*uS.x; vec3 q=vec3(vP.x,0.,vP.y); if(uS.z>.5) q.z+=0.; gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.); }`,
    `uniform vec4 uS; uniform float uP,uAl; uniform vec3 uCol; varying vec2 vP; ${GLSL_LIB} void main(){ float e,f; if(uS.z>.5){ if(vP.y<0.||vP.y>uS.x||abs(vP.x)>uS.y) discard; e=min(min(vP.y,uS.x-vP.y),uS.y-abs(vP.x)); f=vP.y/uS.x; } else { float r=length(vP); float a=abs(atan(vP.x,vP.y)); if(r>uS.x||a>uS.y) discard; e=min(uS.x-r,uS.y>3.1?9.:(uS.y-a)*r); f=r/uS.x; }
     float line=1.-smoothstep(.05,.09,e); float fillA=f<uP?.34:.10; fillA*=.6+.8*step(.5,b2x(gl_FragCoord.xy)); float a=max(line*.85,fillA)*uAl; gl_FragColor=vec4(uCol*a*.8,a*.35); }`, u)); m.visible = true; m.position.y = -50; m.renderOrder = 2; m.frustumCulled = false; scene.add(m); return { m, u, on: false };
});
function telegraph(type, x, z, yaw, a, b) { const t = teles.find(t => !t.on) || teles[0]; t.on = true; t.u.uS.value.set(a, b, type === 'rect' ? 1 : 0, 0); t.m.position.set(x, .045, z); t.m.rotation.y = yaw; t.u.uP.value = 0; t.u.uAl.value = 1; return t; }
const endTele = t => { if (t) { t.on = false; t.m.position.y = -50; } };

/* runes and moonlight */
const runeMat = (rad) => fxMat(`varying vec2 vP; void main(){ vP=position.xz*2.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position*vec3(2.,1.,2.),1.); }`,
  `uniform float uTime,uK; uniform sampler2D tNoise; varying vec2 vP; float ln(float d,float w){return 1.-smoothstep(w,w+.025,abs(d));} void main(){ float r=length(vP), a=atan(vP.y,vP.x); if(r>1.) discard; float g=max(ln(r-.95,.02),ln(r-.70,.012)); float seg=a/6.28318*9.+uTime*.05; float id=floor(seg), f=fract(seg)-.5; float ring=step(.73,r)*step(r,.92); vec2 q=vec2(f*1.2,(r-.825)*6.); float gl=min(min(abs(q.x+fract(id*.37)*.3-.1),abs(q.y-fract(id*.71)*.6+.3)*.35),abs(q.x-q.y*(fract(id*.53)-.5))); g=max(g,ring*(1.-smoothstep(.03,.07,gl))*step(abs(f),.36)); for(int i=0;i<3;i++){ float b=a+float(i)*2.0944-uTime*.08; vec2 n=vec2(cos(b),sin(b)); g=max(g,ln(r*n.x-.34,.012)*step(r,.68)); } float n=texture2D(tNoise,vP*.4).r; g*=(.55+.7*n)*(.75+.25*sin(uTime*1.8+r*4.)); gl_FragColor=vec4(vec3(.16,.55,1.25)*g*uK+vec3(.02,.08,.2)*(1.-r)*uK,0.); }`, { uTime: U.uTime, tNoise: U.tNoise, uK: { value: 1.1 } });
const moonPadMat = fxMat(`varying vec2 vP; void main(){ vP=position.xz*2.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  `uniform sampler2D tNoise; varying vec2 vP; void main(){ vec2 q=abs(vP); float m=(1.-smoothstep(.8,.96,q.x))*(1.-smoothstep(.84,.98,q.y)); float bars=smoothstep(.10,.2,abs(fract(vP.x*2.+.5)-.5))*smoothstep(.06,.12,abs(vP.y+.05)); float a=m*bars; gl_FragColor=vec4(vec3(.24,.36,.60)*a*.34,0.); }`, { tNoise: U.tNoise });
const shaftMat = fxMat(`varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  `uniform float uTime; uniform sampler2D tNoise; varying vec2 vUv; void main(){ float n=texture2D(tNoise,vec2(vUv.x*.5+uTime*.006,vUv.y*.3-uTime*.01)).r; float a=smoothstep(0.,.12,vUv.x)*smoothstep(1.,.88,vUv.x)*(.35+.65*vUv.y)*(.4+n); gl_FragColor=vec4(vec3(.24,.36,.60)*a*.085,0.); }`, { uTime: U.uTime, tNoise: U.tNoise });

/* ---------- post process ---------- */
const fsGeo = new T.BufferGeometry(); fsGeo.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
const fsCam = new T.Camera(), FS_VS = `varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
const mkPass = (fs, u) => { const s = new T.Scene(), m = new T.Mesh(fsGeo, new T.ShaderMaterial({ vertexShader: FS_VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false })); m.frustumCulled = false; s.add(m); return { s, u }; };
const rtOpt = { type: T.HalfFloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter, generateMipmaps: false };
const rtScene = new T.WebGLRenderTarget(4, 4, { ...rtOpt, depthTexture: new T.DepthTexture(4, 4, T.UnsignedIntType) });
const rtA = new T.WebGLRenderTarget(4, 4, { ...rtOpt, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false });
/* pass A (low res): puddle reflections by marching the depth buffer, plus contact shading */
const passA = mkPass(`uniform sampler2D tCol,tDep,tWet,tNoise; uniform vec4 uLvl; uniform mat4 uIVP,uVP; uniform vec3 uF; uniform vec2 uLow; uniform float uTime; varying vec2 vUv; ${GLSL_LIB}${GLSL_WET}
  float dep(vec2 u){return texture2D(tDep,u).r;}
  void main(){ vec3 c=texture2D(tCol,vUv).rgb; float d=dep(vUv); vec3 w=(uIVP*vec4(vec3(vUv,d)*2.-1.,1.)).xyz;
    /* cheap contact occlusion in world units */
    float ao=0.; vec2 st=vec2(uVP[0][0],uVP[1][1])*0.; float rot=b4x(gl_FragCoord.xy)*6.283; for(int i=0;i<8;i++){ float a=rot+float(i)*2.399, r=(.35+float(i))*1.15; vec2 u=vUv+vec2(cos(a),sin(a))*r/uLow; float q=(d-dep(u))*89.; ao+=smoothstep(.06,.35,q)*(1.-smoothstep(.7,1.6,q)); } c*=1.-ao*.065;
    if(abs(w.y)<.08){ float wet=wetAt(w.xz).x; if(wet>.03){
      vec3 N=normalize(vec3(sin(w.x*9.+uTime*1.6+sin(w.z*7.)),34.,cos(w.z*8.-uTime*1.3+sin(w.x*6.)))); vec3 R=reflect(uF,N); vec3 s0=(uVP*vec4(w+R*.05,1.)).xyz, s1=(uVP*vec4(w+R*3.9,1.)).xyz, dl=(s1-s0)/96.; vec3 s=s0; vec3 sky=vec3(.006,.009,.014); vec3 rc=vec3(.006,.009,.014); 
      for(int i=0;i<96;i++){ s+=dl; vec2 u=s.xy*.5+.5; if(u.x<0.||u.x>1.||u.y>1.) break; float q=(s.z*.5+.5-dep(u))*89.; if(q>.03&&q<.75){ rc=mix(texture2D(tCol,u).rgb,sky,smoothstep(20.,96.,float(i))*.55); break; } }
      c=mix(c,rc*vec3(.80,.86,.92),wet*.52); } }
    gl_FragColor=vec4(c,1.); }`,
  { tCol: { value: rtScene.texture }, tDep: { value: rtScene.depthTexture }, tWet: U.tWet, tNoise: U.tNoise, uLvl: U.uLvl, uIVP: { value: new T.Matrix4() }, uVP: { value: new T.Matrix4() }, uF: { value: camF }, uLow: { value: new T.Vector2() }, uTime: U.uTime });
/* pass B (full res): nearest upscale, tilt-shift, grade, fine Bayer dither, vignette, grain */
const passB = mkPass(`uniform sampler2D tA,tDep; uniform vec2 uLow,uOff,uOut,uFocus; uniform float uTime,uFade,uHurt,uFZ,uExp; varying vec2 vUv; ${GLSL_LIB}
  float cocAt(vec2 u,float band){ float dz=abs(texture2D(tDep,u).r-uFZ)*89.; return smoothstep(.355,.52,band)*smoothstep(1.6,6.5,dz); }
  float hs(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
  void main(){ vec2 uv=vUv*uOut+uOff; vec2 px=floor(uv*uLow); vec2 sv=(px+.5)/uLow; vec3 c=texture2D(tA,sv).rgb; float band=abs(vUv.y-uFocus.y);
    float coc=cocAt(sv,band); if(coc>.02){ vec3 a=vec3(0.); float w=0.; float R=coc*6.; for(int i=0;i<22;i++){ float an=float(i)*2.39996, r=sqrt((float(i)+.5)/22.)*R; vec2 u=uv+vec2(cos(an),sin(an))*r/uLow; float k=.08+cocAt(u,band); vec3 q=min(texture2D(tA,u).rgb,vec3(3.)); a+=q*k; w+=k; } c=mix(c,a/w,smoothstep(.02,.14,coc)); }
    c*=uExp; c=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.); c=pow(c,vec3(1./2.2));
    float L=dot(c,vec3(.299,.587,.114)); c=mix(vec3(L),c,1.04); c+=vec3(-.004,.001,.009)*(1.-smoothstep(0.,.38,L)); 
    vec2 v=(vUv-.5)*vec2(1.,.92); float vg=1.-smoothstep(.36,.86,length(v))*.62; c*=vg; c=mix(c,vec3(.42,.03,.02),uHurt*smoothstep(.34,.75,length(v))*.75);
    float iris=length((vUv-uFocus)*vec2(uOut.x*uLow.x/(uOut.y*uLow.y),1.)); float cut=smoothstep(0.,.35,uFade*1.5-iris); 
    c+=(hs(px+fract(uTime*7.3)*61.)-.5)*.022;
    float q=max(dot(c,vec3(.299,.587,.114)),.002), N=30., b=b8x(px)-.49; float ql=max(0.,floor(q*N+.5+b*.95)/N); c*=mix(1.,ql/q,.8*smoothstep(.0,.06,q));
    if(b8x(px)*.98>cut) c=vec3(0.); gl_FragColor=vec4(c,1.); }`,
  { tA: { value: rtA.texture }, tDep: { value: rtScene.depthTexture }, uLow: { value: new T.Vector2() }, uOut: { value: new T.Vector2(1, 1) }, uOff: { value: new T.Vector2() }, uFocus: { value: new T.Vector2(.5, .5) }, uTime: U.uTime, uFade: { value: 0 }, uHurt: { value: 0 }, uFZ: { value: .5 }, uExp: { value: 1 } });

const view = { w: 0, h: 0, lw: 0, lh: 0, scale: 2, texel: 1, cx: 0, cy: 0, cz: 0 };
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2), w = Math.max(2, Math.round(innerWidth * dpr)), h = Math.max(2, Math.round(innerHeight * dpr));
  const scale = Math.max(1, Math.round(h / 560)) + quality.scaleAdd, sc = Math.max(2, scale);
  if (w === view.w && h === view.h && sc === view.scale) return;
  renderer.setPixelRatio(1); renderer.setSize(w, h, false); view.w = w; view.h = h; view.scale = sc; view.lw = Math.ceil(w / sc); view.lh = Math.ceil(h / sc);
  rtScene.setSize(view.lw, view.lh); rtA.setSize(view.lw, view.lh); passA.u.uLow.value.set(view.lw, view.lh); passB.u.uLow.value.set(view.lw, view.lh); passB.u.uOut.value.set(w / sc / view.lw, h / sc / view.lh);
  const asp = view.lw / view.lh, hh = VIEW_H / 2 * Math.max(1, .95 / asp), hw = hh * asp; camera.left = -hw; camera.right = hw; camera.top = hh; camera.bottom = -hh; camera.updateProjectionMatrix(); view.texel = hh * 2 / view.lh; view.hh = hh; view.hw = hw; pxRatio = Math.max(1, view.lh / 480); U.uPx.value = pxRatio;
}
/* snap the camera to whole low-res texels and give the remainder back in the upscale: static stone never crawls */
function placeCamera(x, y, z, shx, shy) {
  _V.set(x, y, z); const r = _V.dot(camR) + shx, u = _V.dot(camU) + shy, t = view.texel, rs = Math.round(r / t) * t, us = Math.round(u / t) * t;
  camera.position.copy(camR).multiplyScalar(rs).addScaledVector(camU, us).addScaledVector(CAM_DIR, 45 + _V.dot(CAM_DIR)); camera.updateMatrixWorld();
  passB.u.uOff.value.set((r - rs) / (view.hw * 2), (u - us) / (view.hh * 2));
}
function renderFrame() {
  renderer.info.reset(); renderer.setRenderTarget(rtScene); renderer.render(scene, camera);
  passA.u.uVP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); passA.u.uIVP.value.copy(passA.u.uVP.value).invert();
  renderer.setRenderTarget(rtA); renderer.render(passA.s, fsCam); renderer.setRenderTarget(null); renderer.render(passB.s, fsCam);
}
