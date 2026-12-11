// The night over Giza: the real stars (Yale's Bright Star Catalogue, assets-src/giza/stars.py) turned to 9.30 on an
// evening in March, as they stand now or as they stood in 2560 BC; and, today, the lights of Cairo.
import { Constants, Effect, Mesh, ShaderMaterial, Vector4, VertexData } from '@babylonjs/core';
import { hash } from './geom.js';

Effect.ShadersStore.gizaLightsVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec4 color;
uniform mat4 worldViewProjection;
uniform vec4 how; // pixel size at 1 m (0: a star, its own size), haze per metre, pixel ratio, 0
varying vec4 vC;
void main() {
  gl_Position = worldViewProjection * vec4(position, 1.0);
  vC = color;
  if (how.x > 0.0) {
    float d = gl_Position.w;
    gl_PointSize = clamp(color.a * how.x / d, 2.6, 26.0) * how.z;
    vC.a = min(1.0, color.a * how.x / d / 1.3) * exp(-d * d * how.y * how.y);
  } else {
    gl_Position.z = gl_Position.w * 0.99998;
    gl_PointSize = (2.0 + 4.5 * color.a) * how.z;
    // Lost in the dust near the horizon.
    vC.a = min(1.0, 0.12 + color.a * 2.2) * smoothstep(0.02, 0.4, position.y / 4000.0);
  }
}`;
Effect.ShadersStore.gizaLightsFragmentShader = `
precision highp float;
varying vec4 vC;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float a = smoothstep(1.0, 0.1, r);
  gl_FragColor = vec4(vC.rgb * a * vC.a, a * vC.a);
}`;

function points(scene, name, how) {
  const m = new Mesh(name, scene);
  const mat = new ShaderMaterial(name, scene, { vertex: 'gizaLights', fragment: 'gizaLights' }, { attributes: ['position', 'color'], uniforms: ['worldViewProjection', 'how'], needAlphaBlending: true });
  mat.setVector4('how', how);
  mat.alphaMode = Constants.ALPHA_ADD;
  mat.disableDepthWrite = true;
  mat.backFaceCulling = false;
  mat.pointsCloud = true;
  m.material = mat;
  m.isPickable = false;
  m.alwaysSelectAsActiveMesh = true;
  m.setEnabled(false);
  return m;
}

const DEG = Math.PI / 180;

export async function createStars(scene, url) {
  const raw = new Int16Array(await fetch(url).then((r) => r.arrayBuffer()));
  const n = raw.length / 5;
  const m = points(scene, 'stars', new Vector4(0, 0, 1, 0));
  m.infiniteDistance = true;
  const set = (era) => {
    // Sky time on 21 March at 9.30 in the evening; by day count, not the date, so the season is the same in both eras.
    const lst = 141 * DEG, lat = 29.98 * DEG;
    const back = era === 'built' ? -4585 * 50.2 / 3600 : 0, e0 = 23.44 * DEG, e1 = (era === 'built' ? 23.97 : 23.44) * DEG;
    const p = [], c = [], idx = [];
    for (let i = 0; i < n; i++) {
      let x = raw[i * 5] / 32000, y = raw[i * 5 + 1] / 32000, z = raw[i * 5 + 2] / 32000;
      const mag = raw[i * 5 + 3] / 1000, bv = raw[i * 5 + 4] / 1000;
      if (back) {
        // Precession: the equinox slides along the ecliptic.
        const yl = y * Math.cos(e0) + z * Math.sin(e0), zl = z * Math.cos(e0) - y * Math.sin(e0);
        const co = Math.cos(back * DEG), si = Math.sin(back * DEG);
        const x2 = x * co - yl * si, y2 = x * si + yl * co;
        x = x2;
        y = y2 * Math.cos(e1) - zl * Math.sin(e1);
        z = y2 * Math.sin(e1) + zl * Math.cos(e1);
      }
      if (era !== 'built' && mag > 4.3) continue; // Cairo's sky shows no fainter
      const toMeridian = x * Math.cos(lst) + y * Math.sin(lst), west = x * Math.sin(lst) - y * Math.cos(lst);
      const up = Math.sin(lat) * z + Math.cos(lat) * toMeridian;
      if (up < 0) continue;
      p.push(-west * 4000, up * 4000, (Math.cos(lat) * z - Math.sin(lat) * toMeridian) * 4000);
      const s = Math.min(1, 10 ** (-0.22 * (mag + 0.5)));
      const red = Math.max(0, Math.min(1, (bv + 0.1) / 1.6));
      c.push(0.78 + 0.22 * red, 0.86 - 0.04 * red, 1 - 0.3 * red, s);
      idx.push(idx.length);
    }
    const vd = new VertexData();
    vd.positions = p;
    vd.colors = c;
    vd.indices = idx;
    vd.applyToMesh(m, true);
  };
  set('today');
  return { mesh: m, set };
}

/** Cairo by night: a lamp or a window or two for each building, and those too far to make out one by one. */
export function createCityLights(scene, site, groundAt) {
  const p = [], c = [], idx = [];
  const add = (x, y, z, size, kind) => {
    p.push(x, y, z);
    // Mostly the amber of the old street lamps, with newer white ones, and here and there a shop's green or a mosque.
    c.push(...(kind < 0.55 ? [1, 0.58, 0.22] : kind < 0.92 ? [1, 0.82, 0.6] : kind < 0.97 ? [0.75, 0.88, 1] : [0.3, 1, 0.5]), size);
    idx.push(idx.length);
  };
  const b = site.city;
  for (let i = 0; i < b.length; i += 6) {
    const x = b[i], z = b[i + 1], r = Math.max(b[i + 2], b[i + 3]) / 20, h = b[i + 5] / 10, y = groundAt(x, z);
    const a = hash(i, 11) * 6.28;
    add(x + Math.cos(a) * (r + 2), y + 4 + h * 0.8 * hash(i, 12), z + Math.sin(a) * (r + 2), 0.5 + 0.8 * hash(i, 13) ** 3, hash(i, 14));
    if (hash(i, 15) > 0.6) add(x - Math.cos(a) * (r + 1), y + 3, z - Math.sin(a) * (r + 1), 0.8, hash(i, 16) * 0.8);
  }
  for (let i = 0; i < 5200; i++) {
    const a = hash(i, 21) * 6.2832, d = 2200 + 7800 * hash(i, 22) ** 0.8;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    const y = groundAt(x, z);
    // In the valley only: the desert is dark.
    if (y > -22) continue;
    add(x, y + 6 + 14 * hash(i, 23), z, 0.8 + 1.2 * hash(i, 24) ** 3, hash(i, 25));
  }
  const m = points(scene, 'city-lights', new Vector4(4000, 0.0001, 1, 0));
  const vd = new VertexData();
  vd.positions = p;
  vd.colors = c;
  vd.indices = idx;
  vd.applyToMesh(m);
  return m;
}
