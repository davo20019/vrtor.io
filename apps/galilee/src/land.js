// The basin round the lake: Copernicus heights (assets-src/galilee/prepare_terrain.py), the ground's spring colour,
// the sun's shadows from the hills, and haze with distance. Everything here is in the lake's frame: metres, x east,
// z north, y up from the AD 30 water level. `root` carries it into the rendered world (the floating origin).
import { Mesh, RawTexture, Ray, ShaderMaterial, Texture, Vector3, VertexData } from '@babylonjs/core';
import { AIR_UNIFORMS } from './sky.js';
import { earthUrl, turfUrl } from '@vrtor/nature';
import { TEXTURE_SPREAD } from '@vrtor/xr-shell';

const BASE = import.meta.env.BASE_URL;
const SHADOW_RES = 320;

export async function loadSite() {
  const [meta, land, height] = await Promise.all([
    fetch(`${BASE}site/site.json`).then((r) => r.json()),
    fetch(`${BASE}site/land.bin`).then((r) => r.arrayBuffer()),
    fetch(`${BASE}site/height.bin`).then((r) => r.arrayBuffer()),
  ]);
  const hg = meta.height, H = new Int16Array(height);
  /** Height above the lake (m) at lake-frame x, z; NaN off the grid. */
  const at = (x, z) => {
    const c = (x - hg.x0) / hg.step, r = (z - hg.z0) / hg.step;
    if (c < 0 || r < 0 || c >= hg.nx - 1 || r >= hg.nz - 1) return NaN;
    const a = Math.floor(c), b = Math.floor(r), u = c - a, v = r - b, i = b * hg.nx + a;
    return ((H[i] * (1 - u) + H[i + 1] * u) * (1 - v) + (H[i + hg.nx] * (1 - u) + H[i + hg.nx + 1] * u) * v) / 10;
  };
  const toLocal = (lat, lon) => [(lon - meta.origin[1]) * meta.kx, (lat - meta.origin[0]) * meta.kz];
  return { meta, land, at, toLocal };
}

export function createLand(scene, site, air, root) {
  const { meta, land } = site;
  const [nv, nt] = new Uint32Array(land, 0, 3);
  const pos = new Float32Array(land, 12, nv * 3);
  const col8 = new Uint8Array(land, 12 + nv * 12, nv * 4);
  const idx = new Uint32Array(land, 12 + nv * 16, nt * 3).slice();
  // the file winds its triangles counter-clockwise seen from above, Babylon (left-handed) wants them clockwise
  for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  const colors = new Float32Array(nv * 4);
  for (let i = 0; i < nv * 4; i++) colors[i] = col8[i] / 255;
  const mesh = new Mesh('land', scene);
  const vd = new VertexData();
  vd.positions = pos; vd.indices = idx; vd.colors = colors;
  const normals = new Float32Array(nv * 3);
  VertexData.ComputeNormals(pos, idx, normals);
  vd.normals = normals;
  vd.applyToMesh(mesh, false);
  mesh.parent = root;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.doNotSyncBoundingInfo = true;

  const ground = new Texture(`${BASE}site/ground.jpg`, scene, false, false, Texture.TRILINEAR_SAMPLINGMODE);
  ground.wrapU = ground.wrapV = Texture.CLAMP_ADDRESSMODE;
  ground.anisotropicFilteringLevel = 8;
  const shadowData = new Uint8Array(SHADOW_RES * SHADOW_RES).fill(255);
  const shadow = RawTexture.CreateLuminanceTexture(shadowData, SHADOW_RES, SHADOW_RES, scene, false, false, Texture.BILINEAR_SAMPLINGMODE);
  shadow.wrapU = shadow.wrapV = Texture.CLAMP_ADDRESSMODE;
  const box = meta.box;

  const mat = new ShaderMaterial('land', scene, {
    vertexSource: /* glsl */ `precision highp float;
      attribute vec3 position, normal; attribute vec4 color;
      uniform mat4 world, viewProjection;
      varying vec3 vP, vN; varying vec4 vC;
      void main() { vP = position; vN = normal; vC = color; gl_Position = viewProjection * world * vec4(position, 1.0); }`,
    fragmentSource: /* glsl */ `precision highp float;
      varying vec3 vP, vN; varying vec4 vC;
      uniform sampler2D uGround, uShadow, uTurf, uEarth;
      uniform vec4 uBox; uniform vec3 uEye; uniform float uSpread;
      #include<galileeAir>
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      // noise faded to its mean as a cycle nears a pixel (flicker rule)
      float keep(vec2 p, float scale) { float w = fwidth(p.x / scale) * uSpread + fwidth(p.y / scale) * uSpread; return mix(vnoise(p / scale), 0.5, smoothstep(0.25, 0.8, w)); }
      vec3 photo(sampler2D s, vec2 uv) { vec3 c = textureGrad(s, uv, dFdx(uv) * uSpread, dFdy(uv) * uSpread).rgb; return c * c * (0.7 + 0.3 * c) * 4.0; }
      void main() {
        vec3 n = normalize(vN);
        vec2 uv = vec2((vP.x - uBox.x) / (uBox.y - uBox.x), (uBox.w - vP.z) / (uBox.w - uBox.z));
        bool inBox = uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0;
        vec3 alb = inBox ? texture2D(uGround, uv).rgb : vC.rgb;
        alb = pow(alb, vec3(2.2));
        // detail: grass tufts, stones and bare patches a few metres across
        float d1 = keep(vP.xz, 23.0), d2 = keep(vP.xz, 6.0), d3 = keep(vP.xz, 1.7);
        alb *= 0.78 + 0.22 * d1 + 0.18 * (d2 - 0.5) + 0.12 * (d3 - 0.5);
        // Close by, photographed turf and earth in the slope's own colour, and the shingle at the water's edge.
        vec3 v = vP - uEye;
        float dist = length(v), close = smoothstep(260.0, 30.0, dist);
        if (close > 0.0) {
          vec3 t = photo(uTurf, vP.xz / 1.7) * mix(vec3(1.0), photo(uTurf, mat2(0.8, -0.6, 0.6, 0.8) * vP.xz / 7.3), 0.6), e = photo(uEarth, vP.xz / 2.1) * mix(vec3(1.0), photo(uEarth, mat2(0.6, -0.8, 0.8, 0.6) * vP.xz / 9.1), 0.6);
          float bare = smoothstep(0.42, 0.66, d1 * 0.5 + d2 * 0.35 + d3 * 0.15), beach = smoothstep(1.3, 0.35, vP.y + (d3 - 0.5) * 0.5 + (d2 - 0.5) * 0.5);
          vec3 grass = mix(alb, vec3(dot(alb, vec3(0.333))) * vec3(1.18, 1.05, 0.62), 0.30 + 0.45 * d2) * mix(vec3(dot(t, vec3(0.333))), t, 0.4);
          vec3 soil = vec3(0.105, 0.080, 0.056) * e, shingle = vec3(0.115, 0.104, 0.092) * mix(vec3(dot(e, vec3(0.333))), e, 0.3) * 1.15;
          shingle *= mix(0.5, 1.0, smoothstep(0.02, 0.28, vP.y));   // wet where the water reaches
          alb = mix(alb, mix(mix(grass, soil, bare * 0.75), shingle, beach), close);
        }
        float steep = 1.0 - n.y;
        alb = mix(alb, alb * vec3(0.92, 0.88, 0.84), smoothstep(0.25, 0.5, steep) * d2);
        float sh = inBox ? texture2D(uShadow, uv).r : 1.0;
        float ndl = max(dot(n, uSunDir), 0.0);
        vec3 lit = alb * (uSunCol * ndl * sh + uAmb * (0.55 + 0.45 * n.y) + uAmb * 0.15 * vec3(0.9, 0.8, 0.6));
        gl_FragColor = vec4(toScreen(airOver(lit, v / dist, dist)), 1.0);
      }`,
  }, {
    attributes: ['position', 'normal', 'color'],
    uniforms: ['world', 'viewProjection', 'uBox', 'uEye', 'uSpread', ...AIR_UNIFORMS],
    samplers: ['uGround', 'uShadow', 'uTurf', 'uEarth'],
  });
  mat.setTexture('uGround', ground);
  for (const [name, url] of [['uTurf', turfUrl], ['uEarth', earthUrl]]) { const t = new Texture(url, scene); t.anisotropicFilteringLevel = 8; mat.setTexture(name, t); }
  mat.setTexture('uShadow', shadow);
  mat.setFloat('uSpread', TEXTURE_SPREAD ?? 1);
  mat.onBindObservable.add(() => {
    const e = mat.getEffect();
    air.bind(e);
    e.setFloat4('uBox', box.x0, box.x1, box.z0, box.z1);
    e.setVector3('uEye', air.eye);
  });
  mesh.material = mat;

  /** Sun shadows from the hills, for the sun's present direction: horizon march on the 100 m height grid. */
  function shade(sunDir) {
    const tanE = sunDir.y / Math.hypot(sunDir.x, sunDir.z);
    const dx = sunDir.x / Math.hypot(sunDir.x, sunDir.z), dz = sunDir.z / Math.hypot(sunDir.x, sunDir.z);
    const soft = 0.012;           // about 0.7 deg: the sun's disc and the grid's coarseness
    for (let r = 0; r < SHADOW_RES; r++) {
      for (let c = 0; c < SHADOW_RES; c++) {
        const x = box.x0 + ((c + 0.5) / SHADOW_RES) * (box.x1 - box.x0);
        const z = box.z1 - ((r + 0.5) / SHADOW_RES) * (box.z1 - box.z0);
        const h0 = Math.max(0, site.at(x, z)) + 2;
        let worst = -1;
        for (let s = 60; s < 16000; s *= 1.06) {
          const h = site.at(x + dx * s, z + dz * s);
          if (Number.isNaN(h)) break;
          const t = (h - h0) / s;
          if (t > worst) worst = t;
          if (worst > tanE + soft) break;
        }
        const lit = Math.max(0, Math.min(1, (tanE - worst) / soft * 0.5 + 0.5));
        shadowData[r * SHADOW_RES + c] = Math.round(lit * 255 * (tanE > -0.01 ? 1 : 0));
      }
    }
    shadow.update(shadowData);
  }
  /** How lit the open lake is at x, z (0..1), from the same grid. */
  const litAt = (x, z) => {
    const c = Math.floor(((x - box.x0) / (box.x1 - box.x0)) * SHADOW_RES), r = Math.floor(((box.z1 - z) / (box.z1 - box.z0)) * SHADOW_RES);
    if (c < 0 || r < 0 || c >= SHADOW_RES || r >= SHADOW_RES) return 1;
    return shadowData[r * SHADOW_RES + c] / 255;
  };
  /** Height of the drawn ground (lake frame), from the mesh itself: finer than the height grid near cliffs. */
  const ray = new Ray(Vector3.Zero(), new Vector3(0, -1, 0), 4000);
  function groundAt(x, z) {
    ray.origin.copyFrom(Vector3.TransformCoordinates(new Vector3(x, 3000, z), mesh.parent.getWorldMatrix()));
    ray.direction.copyFrom(Vector3.TransformNormal(new Vector3(0, -1, 0), mesh.parent.getWorldMatrix()).normalize());
    const hit = scene.pickWithRay(ray, (m) => m === mesh, false);
    return hit?.hit ? 3000 - hit.distance : site.at(x, z);
  }
  return { mesh, shade, shadow, litAt, groundAt, material: mat };
}

/** The lake's outline (white is water), for the water's surface. */
export function lakeMask(scene) {
  const t = new Texture(`${BASE}site/lake.png`, scene, true, false, Texture.BILINEAR_SAMPLINGMODE);
  t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE;
  return t;
}
