// How the tissue is drawn. Cells are solid, lit softly from the side of the brain's surface, with a bright rim where you
// look along their skin, so they read as wet and half see-through without any blending. Far things sink into the dark.
import { Constants, Effect, RawTexture, ShaderMaterial, Texture, Vector3 } from '@babylonjs/core';

/** The dark round everything: the same for the sky and for what sinks into it. */
const BACKDROP = `
uniform vec3 low;
uniform vec3 high;
vec3 backdrop(vec3 dir) {
  float u = dir.y * 0.5 + 0.5;
  return mix(low, high, u * u * (3.0 - 2.0 * u));
}
float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))) - 0.5; }`;

// x y z within the tile's box; how far along the branches from the cell body; number, thickness and class.
Effect.ShadersStore.cellVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute float along;
attribute vec4 tag;
uniform mat4 world;
uniform mat4 viewProjection;
uniform highp sampler2D cells;
uniform vec3 eye;
uniform float perMicron;  // metres a micrometre is drawn at
uniform float pixel;      // a pixel's width, a metre away
uniform float least;      // the thinnest a branch is drawn (half width, pixels)
uniform float farFade;
varying vec3 vAt;
varying vec3 vNormal;
varying vec3 vTint;
varying vec4 vInfo; // along (um), cell, class, how much of it is left when drawn thicker than it is
varying float vLift;
void main() {
  vec4 p = world * vec4(position, 1.0);
  vec3 n = normalize(mat3(world) * normal);
  ivec2 at = ivec2(int(tag.x + 0.5), 0);
  vec4 tint = texelFetch(cells, at, 0);
  vec4 state = texelFetch(cells, ivec2(at.x, 1), 0);
  float d = distance(p.xyz, eye);
  float thick = tag.y / 30.0 * perMicron;
  float want = max(thick, least * pixel * d);
  p.xyz += n * (want - thick);
  vAt = p.xyz;
  vNormal = n;
  vTint = tint.rgb;
  vInfo = vec4(along * 3276.75, tag.x, tag.z, clamp(thick / want, 0.0, 1.0));
  vLift = state.r * 2.0;
  gl_Position = tint.a < 0.5 || d > farFade ? vec4(2.0, 2.0, 2.0, 1.0) : viewProjection * p;
}`;

Effect.ShadersStore.cellFragmentShader = `
precision highp float;
varying vec3 vAt;
varying vec3 vNormal;
varying vec3 vTint;
varying vec4 vInfo;
varying float vLift;
uniform vec3 eye;
uniform float fog;
uniform float lamp;
uniform float faint;
uniform float alongScale;
// Each: the cell, how far off the coming-in signal is, how far out the going-out one is, and the cell body's flash.
uniform vec4 pulses[6];
uniform vec2 tail;        // a pulse's head and tail, um
uniform vec3 keyDir;
${BACKDROP}
void main() {
  vec3 v = eye - vAt;
  float d = length(v);
  v /= d;
  vec3 n = normalize(vNormal);
  if (dot(n, v) < 0.0) n = -n;
  float facing = clamp(dot(n, v), 0.0, 1.0);
  // Where the smoothed light and the real triangle disagree (slits, slivers) there's no glint.
  float true_ = abs(dot(n, normalize(cross(dFdx(vAt), dFdy(vAt)))));
  float rim = pow(1.0 - facing, 2.6) * smoothstep(0.25, 0.75, true_);
  float key = dot(n, keyDir) * 0.5 + 0.5;
  key *= key;
  // Lit through: a skin paler than the flesh, deeper colour where you look straight in, and light that comes out the far side.
  float grey = dot(vTint, vec3(0.3, 0.55, 0.15));
  vec3 flesh = mix(vTint, vTint * vTint * 1.15, 0.4);
  vec3 skin = mix(vec3(grey), vTint, 0.55) + 0.10;
  float through = pow(clamp(dot(-v, keyDir) * 0.5 + 0.5, 0.0, 1.0), 2.0);
  vec3 c = flesh * (0.10 + 0.82 * key * key + 0.24 * through);
  c += mix(flesh, vec3(grey), 0.35) * vec3(0.40, 0.46, 0.80) * (1.0 - key) * 0.26;
  c += skin * rim * (0.16 + 0.72 * key + 0.40 * through);
  // A lamp at your brow, for what's close.
  c += flesh * facing * facing * 0.46 / (1.0 + d * d * lamp);
  float spec = pow(clamp(dot(n, normalize(keyDir + v)), 0.0, 1.0), 36.0);
  c += vec3(1.0, 0.95, 0.9) * spec * 0.14;
  c *= vLift;
  // Signals.
  float along = vInfo.x * alongScale;
  float out_ = step(vInfo.z, 0.5) + step(4.5, vInfo.z) * step(vInfo.z, 5.5);
  float glow = 0.0;
  for (int i = 0; i < 6; i++) {
    vec4 q = pulses[i];
    if (abs(q.x - vInfo.y) > 0.5) continue;
    float behind = out_ > 0.5 ? q.z - along : along - q.y;
    float live = out_ > 0.5 ? step(0.0, q.z) : step(-850.0, q.y);
    glow += live * (behind > 0.0 ? exp(-behind / tail.y) : exp(behind / tail.x));
    glow += q.w * exp(-along * along / 220.0);
  }
  glow = min(glow, 1.2);
  c = c * (1.0 + 0.5 * glow) + (vTint * 0.30 + vec3(0.62, 0.43, 0.16)) * glow * (0.30 + 0.75 * facing * facing + 0.5 * rim);
  float f = 1.0 - exp(-pow(d * fog, 1.6));
  f *= 1.0 - 0.55 * min(glow, 1.0);
  vec3 back = backdrop(-v);
  c = mix(c, back, max(f, 1.0 - mix(faint, 1.0, vInfo.w)));
  gl_FragColor = vec4(c + grain(gl_FragCoord.xy) / 255.0, 1.0);
}`;

Effect.ShadersStore.spotVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec4 spot;      // um, and which kind
uniform mat4 world;
uniform mat4 view;
uniform mat4 projection;
uniform vec3 eye;
uniform float pixel;
uniform float perMicron;
uniform float size;       // um
uniform vec2 hide;        // unseen nearer than x, gone by y
uniform float fog;
uniform vec3 tints[8];
uniform float strength;
varying vec2 vUv;
varying vec4 vTint;
void main() {
  vec4 p = world * vec4(spot.xyz, 1.0);
  float d = distance(p.xyz, eye);
  float r = size * perMicron;
  float least = 1.7 * pixel * d;
  float dim = min(1.0, r / least);
  vec4 q = view * p;
  q.xy += position.xy * max(r, least);
  vUv = position.xy;
  float f = exp(-pow(d * fog, 1.6));
  vTint = vec4(tints[int(spot.w + 0.5)], strength * dim * f * smoothstep(hide.x, hide.y, d));
  gl_Position = vTint.a < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projection * q;
}`;
Effect.ShadersStore.spotFragmentShader = `
precision highp float;
varying vec2 vUv;
varying vec4 vTint;
void main() {
  float r2 = dot(vUv, vUv);
  if (r2 > 1.0) discard;
  float a = (1.0 - r2);
  gl_FragColor = vec4(vTint.rgb * vTint.a * (0.35 * a + 0.65 * a * a), 1.0);
}`;

Effect.ShadersStore.darkVertexShader = `
precision highp float;
attribute vec3 position;
uniform mat4 world;
uniform mat4 viewProjection;
varying vec3 vDir;
void main() { vDir = position; gl_Position = viewProjection * world * vec4(position, 1.0); }`;
Effect.ShadersStore.darkFragmentShader = `
precision highp float;
varying vec3 vDir;
${BACKDROP}
void main() { gl_FragColor = vec4(backdrop(normalize(vDir)) + grain(gl_FragCoord.xy) / 255.0, 1.0); }`;

export const DARK = { low: new Vector3(0.020, 0.013, 0.026), high: new Vector3(0.058, 0.070, 0.118) };

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
/** A table of what each cell (0 to 255) looks like: its colour, whether it's drawn, how bright. */
export function createTable(scene) {
  const data = new Uint8Array(256 * 2 * 4).fill(255);
  for (let i = 0; i < 256; i++) data[1024 + i * 4] = 128;
  const texture = RawTexture.CreateRGBATexture(data, 256, 2, scene, false, false, Texture.NEAREST_SAMPLINGMODE);
  let dirty = true;
  return {
    texture,
    color(i, h) { const c = hex(h); data.set(c, i * 4); dirty = true; },
    show(i, on) { data[i * 4 + 3] = on ? 255 : 0; dirty = true; },
    /** 1 is as it is; up to 2. */
    bright(i, k) { const v = Math.round(Math.min(2, k) * 127.5); if (data[1024 + i * 4] !== v) { data[1024 + i * 4] = v; dirty = true; } },
    flush() { if (dirty) { texture.update(data); dirty = false; } },
  };
}

const eyeOf = (scene) => (scene.activeCamera?.globalPosition ?? Vector3.Zero());
/** A pixel's width a metre from the eye now drawing. */
export function pixelSize(scene) {
  const cam = scene.activeCamera, engine = scene.getEngine();
  const m = cam.getProjectionMatrix().m;
  return 2 / (Math.abs(m[5]) * Math.max(200, engine.getRenderHeight()));
}

export function createCellMaterial(scene, table, { fog = 0.1, least = 1.5, alongScale = 1, tail = [8, 60] } = {}) {
  const mat = new ShaderMaterial('cell', scene, 'cell', {
    attributes: ['position', 'normal', 'along', 'tag'],
    uniforms: ['world', 'viewProjection', 'eye', 'perMicron', 'pixel', 'least', 'farFade', 'fog', 'lamp', 'faint', 'alongScale', 'pulses', 'tail', 'keyDir', 'low', 'high'],
    samplers: ['cells'],
  });
  mat.setTexture('cells', table.texture);
  const pulses = new Array(24).fill(-1);
  const key = new Vector3(-0.35, 0.8, -0.5).normalize();
  Object.assign(mat, { pulses, fogK: fog, perMicron: 1, least, far: 1e9, key, lamp: 0.12, faint: 0 });
  mat.setFloat('alongScale', alongScale).setFloat('least', least).setVector3('low', DARK.low).setVector3('high', DARK.high);
  mat.onBindObservable.add(() => {
    const e = mat.getEffect();
    if (!e) return;
    e.setVector3('eye', eyeOf(scene));
    e.setFloat('pixel', pixelSize(scene));
    e.setFloat('perMicron', mat.perMicron);
    e.setFloat('fog', mat.fogK);
    e.setFloat('farFade', mat.far);
    e.setFloat('lamp', mat.lamp);
    e.setFloat('faint', mat.faint);
    e.setFloat2('tail', tail[0], tail[1]);
    e.setVector3('keyDir', mat.key);
    e.setArray4('pulses', pulses);
  });
  return mat;
}

export function createSpotMaterial(scene, tints, { size = 6, fog = 0.1, hide = [2, 5], strength = 0.3 } = {}) {
  const mat = new ShaderMaterial('spot', scene, 'spot', {
    attributes: ['position', 'spot'],
    uniforms: ['world', 'view', 'projection', 'eye', 'pixel', 'perMicron', 'size', 'hide', 'fog', 'tints', 'strength'],
    needAlphaBlending: true,
  });
  mat.alphaMode = Constants.ALPHA_ONEONE;
  mat.backFaceCulling = false;
  mat.disableDepthWrite = true;
  Object.assign(mat, { size, fogK: fog, hide, strength, perMicron: 1 });
  const flat = tints.flatMap((h) => hex(h).map((v) => v / 255));
  while (flat.length < 24) flat.push(1);
  mat.setArray3('tints', flat);
  mat.onBindObservable.add(() => {
    const e = mat.getEffect();
    if (!e) return;
    e.setVector3('eye', eyeOf(scene));
    e.setFloat('pixel', pixelSize(scene));
    e.setFloat('perMicron', mat.perMicron);
    e.setFloat('size', mat.size);
    e.setFloat('fog', mat.fogK);
    e.setFloat('strength', mat.strength);
    e.setFloat2('hide', mat.hide[0], mat.hide[1]);
  });
  return mat;
}

export function createDarkMaterial(scene) {
  const mat = new ShaderMaterial('dark', scene, 'dark', { attributes: ['position'], uniforms: ['world', 'viewProjection', 'low', 'high'] });
  mat.setVector3('low', DARK.low).setVector3('high', DARK.high);
  mat.backFaceCulling = false;
  mat.disableDepthWrite = true;
  return mat;
}
