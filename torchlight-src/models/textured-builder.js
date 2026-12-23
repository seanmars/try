const TEXELS_PER_UNIT = 64, GUTTER = 2;
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit3 = a => { const l = hyp(...a); return [a[0] / l, a[1] / l, a[2] / l]; };
const along3 = (o, u, x, v, y) => [o[0] + u[0] * x + v[0] * y, o[1] + u[1] * x + v[1] * y, o[2] + u[2] * x + v[2] * y];
const toSrgb = v => v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055;

class Island {
  constructor(points, normal, part, color, mat) {
    Object.assign(this, { normal, part, color, mat });
    this.axisU = unit3(sub3(points[1], points[0]));
    this.axisV = cross3(normal, this.axisU);
    const flat = points.map(p => { const d = sub3(p, points[0]); return [dot3(d, this.axisU), dot3(d, this.axisV)]; });
    const minX = Math.min(...flat.map(p => p[0])), minY = Math.min(...flat.map(p => p[1]));
    this.origin = along3(points[0], this.axisU, minX, this.axisV, minY);
    this.outline = flat.map(([x, y]) => [x - minX, y - minY]);
    this.width = Math.max(...this.outline.map(p => p[0]));
    this.height = Math.max(...this.outline.map(p => p[1]));
    this.texelW = Math.ceil(this.width * TEXELS_PER_UNIT) + GUTTER * 2;
    this.texelH = Math.ceil(this.height * TEXELS_PER_UNIT) + GUTTER * 2;
  }
  nearestEdge(x, y) {
    let best = { distance: Infinity, along: 0 };
    this.outline.forEach(([ax, ay], i) => {
      const [bx, by] = this.outline[(i + 1) % this.outline.length], length = hyp(bx - ax, by - ay);
      if (length < 1e-6) return;
      const ux = (bx - ax) / length, uy = (by - ay) / length;
      const distance = Math.abs((x - ax) * uy - (y - ay) * ux);
      if (distance < best.distance) best = { distance, along: (x - ax) * ux + (y - ay) * uy };
    });
    return best;
  }
}

class TextureAtlas {
  constructor() { this.islands = []; }
  pack() {
    const sorted = [...this.islands].sort((a, b) => b.texelH - a.texelH || b.texelW - a.texelW);
    for (this.width = 64; !this.placeAll(sorted); this.width *= 2);
  }
  placeAll(sorted) {
    let x = 0, y = 0, rowH = 0;
    for (const island of sorted) {
      if (x + island.texelW > this.width) { x = 0; y += rowH; rowH = 0; }
      if (island.texelW > this.width || y + island.texelH > this.width) return false;
      island.px = x; island.py = y;
      x += island.texelW; rowH = Math.max(rowH, island.texelH);
    }
    this.height = Math.ceil((y + rowH) / 4) * 4;
    return true;
  }
  uv(island, [x, y]) {
    return [(island.px + GUTTER + x * TEXELS_PER_UNIT) / this.width, (island.py + GUTTER + y * TEXELS_PER_UNIT) / this.height];
  }
  bake(paint) {
    const { width, height } = this, bytes = width * height * 4, glowMax = Math.max(1, ...this.islands.map(i => i.mat[0]));
    const layers = { color: new Uint8Array(bytes), metalRough: new Uint8Array(bytes), emissive: new Uint8Array(bytes) };
    for (const layer of Object.values(layers)) for (let i = 3; i < layer.length; i += 4) layer[i] = 255;
    const write = (layer, at, rgb) => rgb.forEach((v, i) => { layer[at + i] = Math.round(sat(v) * 255); });
    for (const island of this.islands) for (let j = 0; j < island.texelH; j++) for (let i = 0; i < island.texelW; i++) {
      const x = (i + .5 - GUTTER) / TEXELS_PER_UNIT, y = (j + .5 - GUTTER) / TEXELS_PER_UNIT;
      const texel = paint(island, along3(island.origin, island.axisU, x, island.axisV, y), island.nearestEdge(x, y));
      const at = ((island.py + j) * width + island.px + i) * 4;
      write(layers.color, at, texel.color.map(toSrgb));
      write(layers.metalRough, at, [0, texel.roughness, texel.metalness]);
      write(layers.emissive, at, island.color.map(c => toSrgb(c * island.mat[0] / glowMax)));
    }
    return { ...layers, glowMax };
  }
}

class TexturedBuilder extends Builder {
  constructor(atlas, part) { super(); Object.assign(this, { atlas, part, corners: [] }); }
  tri(a, b, c, col, mat) { this.face([a, b, c], col, mat, () => super.tri(a, b, c, col, mat)); }
  quad(a, b, c, d, col, mat) { this.face([a, b, c, d], col, mat, () => { super.tri(a, b, c, col, mat); super.tri(a, c, d, col, mat); }); }
  face(points, col, mat, emitTriangles) {
    const start = this.p.length;
    emitTriangles();
    if (this.p.length === start) return;
    const island = new Island(points, this.n.slice(start, start + 3), this.part, col, mat);
    this.atlas.islands.push(island);
    for (let i = start; i < this.p.length; i += 3) this.corners.push([island, sub3(this.p.slice(i, i + 3), island.origin)]);
  }
  buildTextured() {
    const g = this.build(), uv = this.corners.flatMap(([island, d]) => this.atlas.uv(island, [dot3(d, island.axisU), dot3(d, island.axisV)]));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.deleteAttribute('color');
    g.deleteAttribute('aMat');
    return g;
  }
}
