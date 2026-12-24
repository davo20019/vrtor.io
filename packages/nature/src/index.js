// Trees and shrubs that look grown, for any place: a trunk that forks, and sprays of photographed leaves on the ends of
// its branches, light on the crown's sunny side and dark in its depths. One material and one texture for them all
// (plants.webp, made by assets-src/nature/atlas.py), so a wood of one kind is one draw.
import {
  Color3, MaterialDefines, MaterialPluginBase, Matrix, Mesh, Quaternion, StandardMaterial, Texture, Vector3, VertexData,
} from '@babylonjs/core';
import atlas from './plants.webp?url';
import stoneData from './stones.json';
import stonePicture from './stones.webp?url';

const CELL = { cluster: 0, loose: 1, frond: 2, dense: 3, denseFrond: 4, bark: 5 };
/** A cell's corner of the texture, a little in from its edge: small mipmaps mix neighbours. */
function cell(name, u, v) {
  const i = CELL[name], pad = i < 3 ? 0.05 : 0.012;
  return [(i % 3 + pad + u * (1 - 2 * pad)) / 3, 1 - (Math.floor(i / 3) + pad + (1 - v) * (1 - 2 * pad)) / 2];
}

/** Repeatable random numbers. */
export function dice(seed) {
  let s = seed % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

class LeafDefines extends MaterialDefines {
  PLANTS = false;
  PLANTSWHOLE = false;
}
class LeafPlugin extends MaterialPluginBase {
  constructor(material, glow) {
    super(material, 'Plants', 200, new LeafDefines());
    this.glow = glow;
    this._enable(true);
  }
  prepareDefines(defines) { defines.PLANTS = true; defines.PLANTSWHOLE = !!this.whole; }
  getClassName() { return 'PlantsPlugin'; }
  getUniforms() { return { ubo: [{ name: 'plantGlow', size: 4, type: 'vec4' }], fragment: 'uniform vec4 plantGlow;' }; }
  bindForSubMesh(buffer) { const g = this.glow; buffer.updateFloat4('plantGlow', g.x, g.y, g.z, g.w); }
  getCustomCode(type) {
    if (type === 'vertex') return null;
    return {
      // How far off a spray is, by the pixels it covers: at 60 it's leaves, at 18 only a patch of the crown.
      CUSTOM_FRAGMENT_UPDATE_DIFFUSE: `
        #ifdef DIFFUSE
        vec2 sprayPx = fwidth(vDiffuseUV);
        #ifndef PLANTSWHOLE
        sprayPx *= 3.0;                                                    // a spray is a third of the atlas
        #endif
        float sprayFar = 1.0 - smoothstep(18.0, 60.0, 1.0 / max(max(sprayPx.x, sprayPx.y), 1e-5));
        baseColor.rgb = texture2D(diffuseSampler, vDiffuseUV, 1.5 * sprayFar).rgb * vDiffuseInfos.y;
        #if defined(VERTEXCOLOR) || defined(INSTANCESCOLOR) && defined(INSTANCES)
        baseColor.rgb *= vColor.rgb;
        #endif
        #endif`,
      // Cut out by the eye buffer's MSAA rather than all or nothing, or leaves sparkle as your head moves. Far off, where
      // the texture is a blur, the cut gives way so that crowns don't thin out to nothing.
      CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR: `
        #ifdef DIFFUSE
        // Far off the cut reads a softer mipmap: single leaves a pixel wide only sparkle.
        float leaf = texture2D(diffuseSampler, vDiffuseUV, 2.0 * sprayFar).a, soft = max(fwidth(leaf), 1e-3);
        color.a = leaf < 0.06 ? 0.0 : clamp((leaf - mix(0.42, 0.22, clamp(soft * 3.0, 0.0, 1.0))) / soft + 0.5, 0.0, 1.0);
        // A card seen edge on is a streak, not leaves: it goes as it turns. (The atlas's lower row is solid.)
        if (vDiffuseUV.y > 0.5) color.a *= smoothstep(0.08, 0.34, abs(dot(normalize(cross(dFdx(vPositionW), dFdy(vPositionW))), normalize(vPositionW - vEyePosition.xyz))));
        // Alpha to coverage dithers whatever is neither leaf nor sky, and that crawls: far off there's no in between.
        color.a = mix(color.a, step(0.3, leaf), smoothstep(0.5, 1.0, sprayFar));
        // Leaves between you and the sun let its light through, yellower than they reflect it.
        float through = pow(max(dot(normalize(vPositionW - vEyePosition.xyz), -plantGlow.xyz), 0.0), 5.0);
        color.rgb *= 1.0 + plantGlow.w * through * vec3(1.0, 0.95, 0.35);
        #endif`,
    };
  }
}

/** The one material. `sun` is the way its light travels (a DirectionalLight's direction): kept by reference, it may move. */
export function plantMaterial(scene, sun = null, { glow = 1.1 } = {}) {
  const m = new StandardMaterial('plants', scene);
  const t = new Texture(atlas, scene);
  t.hasAlpha = true;
  t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE;
  t.anisotropicFilteringLevel = 4;
  m.diffuseTexture = t;
  m.specularColor = Color3.Black();
  m.backFaceCulling = false;
  m.alphaCutOff = 0.12;
  m.plants = new LeafPlugin(m, { x: 0, y: -1, z: 0, w: 0 });
  m.setSun = (d, strength = glow) => { const n = Vector3.Normalize(d); Object.assign(m.plants.glow, { x: n.x, y: n.y, z: n.z, w: strength }); };
  if (sun) m.setSun(sun);
  return m;
}

/** Makes `mesh` wear the material, its leaves' edges smoothed by the eye buffer's samples. */
export function wearLeaves(mesh, material) {
  mesh.material = material;
  mesh.isPickable = false;
  const gl = mesh.getEngine()._gl;
  mesh.onBeforeRenderObservable.add(() => gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE));
  mesh.onAfterRenderObservable.add(() => gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE));
  return mesh;
}

class Shape {
  positions = []; normals = []; uvs = []; colors = []; indices = [];
  point(p, n, uv, c) { this.positions.push(p.x, p.y, p.z); this.normals.push(n.x, n.y, n.z); this.uvs.push(...uv); this.colors.push(c[0], c[1], c[2], 1); return this.positions.length / 3 - 1; }
  /** A limb from a to b, bark all round. */
  limb(a, b, ra, rb, sides, tint = 1) {
    const d = b.subtract(a).normalize(), s = Vector3.Cross(d, Math.abs(d.y) > 0.9 ? Vector3.Right() : Vector3.Up()).normalize(), t = Vector3.Cross(d, s), first = this.positions.length / 3;
    const long = Vector3.Distance(a, b);
    for (let i = 0; i <= sides; i++) {
      const q = i / sides * Math.PI * 2, n = s.scale(Math.cos(q)).add(t.scale(Math.sin(q)));
      for (const [p, r, v] of [[a, ra, 0], [b, rb, Math.min(1, long / 3)]]) this.point(p.add(n.scale(r)), n, cell('bark', i / sides, v), [tint, tint, tint]);
    }
    for (let i = 0; i < sides; i++) { const k = first + i * 2; this.indices.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); }
  }
  /** A card of leaves round `c`, facing `n`, lit as the crown is there (`lit`). */
  card(c, n, up, w, h, name, lit, tone, foot = 0.5) {
    const s = Vector3.Cross(up, n).normalize(), t = Vector3.Cross(n, s).normalize(), k = this.positions.length / 3;
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const o = s.scale((u - 0.5) * w).add(t.scale((v - foot) * h));
      // A card is not flat to the light: its edges turn away a little, so it doesn't show as a card.
      this.point(c.add(o), lit.add(o.scale(0.55 / Math.max(w, h))).normalize(), cell(name, u, v), tone.map((x) => x * (0.86 + 0.28 * v)));
    }
    this.indices.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  mesh(name, scene) {
    const m = new Mesh(name, scene), d = new VertexData();
    Object.assign(d, this);
    d.applyToMesh(m);
    return m;
  }
}
const ball = (rnd) => { const y = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - y * y); return new Vector3(Math.cos(a) * r, y, Math.sin(a) * r); };

/**
 * A broadleaved tree, foot at the origin: `height`, crown `spread` across, bare to `clear` of its height. `sprays` is how
 * many bunches of leaves it has (two cards each) and `size` theirs in metres; `tint` multiplies the photographs' green.
 */
export function broadleaf(scene, { seed = 1, height = 9, spread = 7, clear = 0.28, sprays = 190, size = 1.5, tint = [1, 1, 1], trunk = 0.022, sides = 6, lobes = 7, cards = 2 } = {}) {
  const rnd = dice(seed * 7919), out = new Shape(), R = spread / 2, base = height * clear, mid = base + (height - base) * 0.52, H = (height - base) / 2;
  const fork = new Vector3((rnd() - 0.5) * 0.4, base * 0.95, (rnd() - 0.5) * 0.4), r0 = height * trunk;
  out.limb(new Vector3(0, -0.3, 0), fork.scale(0.5), r0 * 1.35, r0 * 0.95, sides + 2);
  out.limb(fork.scale(0.5), fork, r0 * 0.95, r0 * 0.85, sides + 2);
  // The crown is several rounded masses, each on its own limb, not one ball.
  const masses = Array.from({ length: lobes }, (_, i) => {
    const top = i === 0, a = i * 2.4 + rnd(), q = top ? 0 : R * (0.42 + rnd() * 0.22), y = top ? mid + H * 0.45 : mid + H * (rnd() * 0.9 - 0.5);
    return { c: new Vector3(Math.cos(a) * q, y, Math.sin(a) * q), r: R * (0.42 + rnd() * 0.16), h: H * (0.42 + rnd() * 0.12) };
  });
  for (const m of masses) {
    const elbow = Vector3.Lerp(fork, m.c, 0.5).add(new Vector3(0, -0.06 * height * rnd(), 0));
    out.limb(fork, elbow, r0 * 0.55, r0 * 0.38, sides, 0.8);
    out.limb(elbow, m.c, r0 * 0.38, r0 * 0.12, Math.max(3, sides - 2), 0.6);
  }
  const heart = new Vector3(0, mid - H * 0.25, 0);
  for (let i = 0; i < sprays; i++) {
    const m = masses[i % lobes], d = ball(rnd), k = 0.6 + 0.46 * Math.sqrt(rnd());
    if (d.y < -0.35) d.y *= 0.4;
    const c = m.c.add(new Vector3(d.x * m.r * k, d.y * m.h * k, d.z * m.r * k));
    const o = c.subtract(heart), lit = new Vector3(o.x / R, o.y / H + 0.25, o.z / R).normalize().add(d.scale(0.55)).normalize();
    // Deep in the crown and under it there's less sky.
    const open = Math.min(1, Math.hypot(o.x / R, o.y / H, o.z / R)), l = (0.34 + 0.72 * open * open) * (0.84 + 0.18 * Math.max(-0.6, d.y)) * (0.92 + rnd() * 0.16), warm = 0.96 + rnd() * 0.09;
    const s = size * (0.75 + rnd() * 0.5), tone = [tint[0] * l * warm, tint[1] * l, tint[2] * l];
    for (let j = 0; j < cards; j++) {
      const n = j ? Vector3.Cross(d, ball(rnd)).normalize() : d.add(ball(rnd).scale(0.5)).normalize();
      out.card(c, n, ball(rnd), s, s, rnd() < 0.6 ? 'cluster' : 'loose', lit, tone);
    }
  }
  return out.mesh('broadleaf', scene);
}

/** A cypress: a dark dense column inside, fronds laid up its sides and standing off it. `width` at its widest. */
export function cypress(scene, { seed = 1, height = 5.4, width = 1.5, clear = 0.45, fronds = 90, size = 0.95, tint = [1, 1, 1], blunt = 0.75 } = {}) {
  const rnd = dice(seed * 6151), out = new Shape(), H = height - clear;
  const reach = (t) => (width / 2) * Math.sin(Math.PI * (0.17 + 0.83 * t ** 0.85)) ** blunt;
  out.limb(new Vector3(0, -0.2, 0), new Vector3(0, clear + 0.3, 0), 0.1, 0.08, 6);
  const rows = 8, around = 9, first = out.positions.length / 3;
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= around; j++) {
    const t = i / rows, a = j / around * Math.PI * 2, r = reach(t) * 0.8, l = 0.5 + 0.2 * t;
    out.point(new Vector3(Math.cos(a) * r, clear + 0.1 + (H - 0.35) * t, Math.sin(a) * r), new Vector3(Math.cos(a), 0.25, Math.sin(a)).normalize(), cell('denseFrond', j / around, t), tint.map((x) => x * l));
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < around; j++) { const k = first + i * (around + 1) + j; out.indices.push(k, k + 1, k + around + 1, k + 1, k + around + 2, k + around + 1); }
  for (let i = 0; i < fronds; i++) {
    const t = (i + rnd()) / fronds, a = i * 2.39996 + rnd() * 0.5, r = reach(t), side = new Vector3(Math.cos(a), 0, Math.sin(a)), s = size * (0.75 + rnd() * 0.5) * (1 - 0.35 * t);
    const up = new Vector3(side.x * 0.16, 1, side.z * 0.16).normalize(), n = side.add(new Vector3((rnd() - 0.5) * 1.1, 0, (rnd() - 0.5) * 1.1)).normalize();
    const l = (0.72 + 0.4 * t) * (0.84 + rnd() * 0.32), warm = 0.95 + rnd() * 0.12;
    out.card(new Vector3(side.x * r * 0.84, clear + H * t * 0.93, side.z * r * 0.84), n, up, s * 0.8, s * 1.25, 'frond', new Vector3(side.x, 0.3 + 0.2 * t, side.z).normalize(), [tint[0] * l * warm, tint[1] * l, tint[2] * l], 0.3);
  }
  return out.mesh('cypress', scene);
}

/** A shrub about 2 m across and 1.6 high (scale it): leaves to the ground. */
export function shrub(scene, { seed = 1, sprays = 14, size = 1.15, tint = [1, 1, 1], cards = 2, tall = 1 } = {}) {
  const rnd = dice(seed * 4421), out = new Shape();
  for (let i = 0; i < sprays; i++) {
    const d = ball(rnd); d.y = Math.abs(d.y);
    const k = 0.45 + 0.4 * rnd(), c = new Vector3(d.x * k, 0.38 + d.y * k * 1.15 * tall, d.z * k), l = (0.5 + 0.55 * Math.min(1, c.y / 1.2)) * (0.84 + rnd() * 0.32), s = size * (0.75 + rnd() * 0.5);
    for (let j = 0; j < cards; j++) out.card(c, j ? Vector3.Cross(d, ball(rnd)).normalize() : d.add(ball(rnd).scale(0.45)).normalize(), ball(rnd), s, s, rnd() < 0.5 ? 'cluster' : 'loose', new Vector3(d.x, d.y + 0.45, d.z).normalize(), tint.map((x) => x * l));
  }
  return out.mesh('shrub', scene);
}

/** Tall grass: upright cards crossed on one root, about 1 m across and high; scale it to a tuft. It wears grass.webp. */
export function tuft(scene, { seed = 1, blades = 4, tint = [1, 1, 1] } = {}) {
  const rnd = dice(seed * 6151), d = { positions: [], normals: [], uvs: [], colors: [], indices: [] };
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI + rnd() * 0.5, c = Math.cos(a), s = Math.sin(a), h = 0.7 + rnd() * 0.45, lean = (rnd() - 0.5) * 0.5, off = (rnd() - 0.5) * 0.3, f = i * 4;
    for (const [x, y] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) {
      d.positions.push(c * x - s * (off + lean * y), y * h - 0.03, s * x + c * (off + lean * y));
      d.normals.push(c * x * 0.5, 0.9, s * x * 0.5);
      d.uvs.push(x + 0.5, 0.01 + y * 0.98);
      const l = 0.8 + 0.3 * y; d.colors.push(tint[0] * l, tint[1] * l, tint[2] * l, 1);
    }
    d.indices.push(f, f + 1, f + 2, f, f + 2, f + 3);
  }
  const m = new Mesh('tuft', scene), v = new VertexData();
  Object.assign(v, d); v.applyToMesh(m);
  return m;
}

/** Trees too far off to walk to: a few cards of leaves apiece, close in tone (cards a few pixels wide that differ only sparkle), a crown 6 m across and 7 high (scale it). */
export function farTree(scene, { seed = 1, sprays = 9, tint = [1, 1, 1] } = {}) {
  const rnd = dice(seed * 3571), out = new Shape();
  out.limb(new Vector3(0, -0.5, 0), new Vector3(0, 3, 0), 0.2, 0.14, 3, 0.7);
  for (let i = 0; i < sprays; i++) {
    const a = i * 2.4 + rnd(), top = i % 3 === 0, r = top ? 0.5 : 1.5 + rnd() * 0.5, c = new Vector3(Math.cos(a) * r, top ? 5.3 + rnd() * 0.6 : 3.4 + rnd() * 1.3, Math.sin(a) * r);
    const out2 = new Vector3(Math.cos(a), 0.1, Math.sin(a)), l = (0.66 + 0.045 * (c.y - 2)) * (0.96 + rnd() * 0.08), s = 3.1 + rnd() * 1.1;
    out.card(c, out2.add(ball(rnd).scale(0.35)).normalize(), ball(rnd), s, s, 'cluster', new Vector3(out2.x * 0.55, 1, out2.z * 0.55).normalize(), tint.map((x) => x * l));
  }
  return out.mesh('far-tree', scene);
}

/** Stands `mesh` at each of `list` ({x, y, z, size, turn, stretch, tint}), all in one draw. */
export function scatter(mesh, list, extra = null) {
  const n = list.length, m = new Float32Array(n * 16), c = new Float32Array(n * 4);
  list.forEach((p, i) => {
    let k = Matrix.Compose(new Vector3(p.size ?? 1, (p.size ?? 1) * (p.stretch ?? 1), p.size ?? 1), Quaternion.RotationAxis(Vector3.Up(), p.turn ?? 0), new Vector3(p.x, p.y ?? 0, p.z));
    if (extra) k = k.multiply(extra);
    k.copyToArray(m, i * 16);
    c.set([...(p.tint ?? [1, 1, 1]), 1], i * 4);
  });
  mesh.thinInstanceSetBuffer('matrix', m, 16, true);
  mesh.thinInstanceSetBuffer('color', c, 4, true);
  mesh.thinInstanceRefreshBoundingInfo();
  mesh.freezeWorldMatrix();
  return mesh;
}
export { layGround } from './ground.js';
export { default as stones } from './stones.json';
export { default as stonesUrl } from './stones.webp?url';
export { default as plantsUrl } from './plants.webp?url';
export { default as turfUrl } from './turf.webp?url';
export { default as earthUrl } from './earth.webp?url';
export { default as grassUrl } from './grass.webp?url';
/** One of the two scanned boulders, about 1 m across with its foot at 0, for thin instances (`scatter`). */
export function boulder(scene, which = 0) {
  const s = which % 2 ? stoneData.rockB : stoneData.rockA, m = new Mesh('boulder', scene), v = new VertexData();
  Object.assign(v, { positions: s.p, normals: s.n, uvs: s.u, indices: s.i });
  v.applyToMesh(m);
  return m;
}

/** The boulders' material in a place's own stone. */
export function stoneMaterial(scene, colour = '#8c8378') {
  const m = new StandardMaterial('stones', scene), t = new Texture(stonePicture, scene);
  t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE; t.level = 2;      // its middle grey is the stone's own colour
  m.diffuseTexture = t; m.diffuseColor = Color3.FromHexString(colour); m.specularColor = Color3.Black();
  return m;
}

export { weather } from './weather.js';
export { default as earthNormalUrl } from './earth_n.webp?url';
export { default as flowersUrl } from './flowers.webp?url';
export { default as palmUrl } from './palm.webp?url';
export { default as parquetUrl } from './parquet.webp?url';
