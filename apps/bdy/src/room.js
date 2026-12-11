// The room the body stands in: an anatomy theatre at night. The body is on a low round plinth in a pool of light,
// under a ring lamp; the floor runs out into the dark to three low tiers and a ring of columns, seen against a wall
// washed with warm light from below. Drawn here (no files), about 6,000 triangles and no lights of its own, for Quest:
// what's lit is worked out in two small shaders. The dark tones are dithered, or a headset shows them as bands.
//
// Frame: metres, up +y, the body facing +z, the floor at y = 0.
import { Color3, DynamicTexture, Mesh, MeshBuilder, ShaderMaterial, StandardMaterial, Texture, Vector3 } from '@babylonjs/core';

/** The plinth's top: the soles stand here. */
export const PLINTH_TOP = 0.08;
export const PLINTH_R = 0.75;
const ROOM_R = 17;
const FLOOR_R = 9;
const TIERS = [9, 10.3, 11.6];
const TIER_H = 0.42;

const VERTEX = `
precision highp float;
attribute vec3 position;
uniform mat4 world;
uniform mat4 worldViewProjection;
varying vec3 vP;
void main() {
  vP = (world * vec4(position, 1.0)).xyz;
  gl_Position = worldViewProjection * vec4(position, 1.0);
}`;

// Colours here are as shown (sRGB). wall(): the far wall from a height, used at the floor's far edge too, so the two meet.
const COMMON = `
precision highp float;
varying vec3 vP;
float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))) - 0.5; }
vec3 wall(float h) {
  vec3 foot = vec3(0.062, 0.054, 0.05), glow = vec3(0.36, 0.285, 0.235), high = vec3(0.052, 0.049, 0.056);
  vec3 c = mix(foot, glow, smoothstep(0.0, 1.3, h));
  return mix(c, high, 1.0 - exp(-max(h - 1.3, 0.0) / 3.2));
}
vec3 dither(vec3 c) { return c + grain(gl_FragCoord.xy) / 255.0 * 1.5; }`;

const FLOOR = `${COMMON}
float ellipse(vec2 p, vec2 c, vec2 r) { return exp(-dot((p - c) / r, (p - c) / r)); }
void main() {
  float r = length(vP.xz);
  vec3 c;
  if (vP.y > 0.04) {
    // The plinth's top: bright stone, the shadow of each foot under it, a faint turned line.
    c = vec3(0.40, 0.365, 0.335) * (1.0 - 0.32 * smoothstep(0.1, 0.75, r));
    float feet = ellipse(vP.xz, vec2(0.115, 0.035), vec2(0.085, 0.16)) + ellipse(vP.xz, vec2(-0.115, 0.035), vec2(0.085, 0.16));
    c *= 1.0 - 0.72 * min(feet, 1.0);
    c *= 1.0 - 0.25 * exp(-r * r / 0.18);
    // (Never narrower than a pixel and a half, and as much fainter as it's wider, so it doesn't break up.)
    float lw = max(0.006, 1.5 * fwidth(r));
    c *= 1.0 - 0.35 * (0.006 / lw) * smoothstep(lw, 0.0, abs(r - 0.62));
  } else {
    vec3 pool = vec3(0.30, 0.262, 0.235), dark = vec3(0.07, 0.06, 0.055);
    c = mix(dark, pool, 0.85 * exp(-r * r / 4.6) + 0.15 * exp(-r * r / 26.0));
    c *= 1.0 - 0.6 * exp(-max(r - ${PLINTH_R.toFixed(2)}, 0.0) / 0.1);
    // Joints between rings of stone: something for the eyes to judge distance and height by.
    float k = fract(r / 1.5);
    float lw = max(0.006, 1.5 * fwidth(r / 1.5));
    float line = (0.006 / lw) * smoothstep(lw, 0.0, min(k, 1.0 - k));
    c *= 1.0 - 0.3 * line * step(1.2, r);
    c = mix(c, wall(0.0), smoothstep(5.0, ${FLOOR_R.toFixed(1)}, r));
  }
  gl_FragColor = vec4(dither(c), 1.0);
}`;

const WALL = `${COMMON}
void main() {
  vec3 c = wall(vP.y);
  // Slow pools along it, one to each bay between the columns.
  float a = atan(vP.x, vP.z);
  c *= 0.86 + 0.14 * cos(a * 16.0 + 3.14159265);
  gl_FragColor = vec4(dither(c), 1.0);
}`;

function shader(scene, name, fragmentSource) {
  const mat = new ShaderMaterial(name, scene, { vertexSource: VERTEX, fragmentSource }, { attributes: ['position'], uniforms: ['world', 'worldViewProjection'] });
  mat.backFaceCulling = false;
  return mat;
}

function flat(scene, name, color) {
  const mat = new StandardMaterial(name, scene);
  mat.disableLighting = true;
  mat.emissiveColor = Color3.FromHexString(color);
  mat.diffuseColor = Color3.Black();
  mat.specularColor = Color3.Black();
  mat.backFaceCulling = false;
  // As given: not through the scene's exposure and tone curve, so it matches the shaders beside it.
  mat.imageProcessingConfiguration = null;
  return mat;
}

let fadeTexture = null;
/** Clear at the bottom and top, opaque across the middle: a lit line's soft edges. */
function fade(scene) {
  if (fadeTexture) return fadeTexture;
  const t = new DynamicTexture('room-fade', { width: 4, height: 64 }, scene, true, Texture.TRILINEAR_SAMPLINGMODE);
  const ctx = t.getContext(), g = ctx.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.35, 'rgba(255,255,255,1)');
  g.addColorStop(0.65, 'rgba(255,255,255,1)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.clearRect(0, 0, 4, 64);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 64);
  t.update();
  t.hasAlpha = true;
  t.wrapV = Texture.CLAMP_ADDRESSMODE;
  fadeTexture = t;
  return t;
}

/**
 * A thin lit line round the room: an upright band whose edges fade out, read from a mipmapped picture. (Thin glowing
 * tori were a few pixels high from across the room, hard-edged against the dark, and sparkled as the head moved.)
 */
function glowBand(scene, name, color, radius, y, height) {
  const band = MeshBuilder.CreateCylinder(name, { diameter: radius * 2, height, tessellation: 128, cap: Mesh.NO_CAP }, scene);
  band.position.y = y;
  const mat = flat(scene, name, color);
  mat.opacityTexture = fade(scene);
  band.material = mat;
  return band;
}

export function createRoom(scene) {
  const still = [];
  const add = (mesh, material) => {
    if (material) mesh.material = material;
    mesh.isPickable = false;
    still.push(mesh);
    return mesh;
  };
  const stone = shader(scene, 'room-floor', FLOOR);
  add(MeshBuilder.CreateCylinder('room-wall', { diameter: ROOM_R * 2, height: 14, tessellation: 64, cap: Mesh.NO_CAP, sideOrientation: Mesh.DOUBLESIDE }, scene), shader(scene, 'room-wall', WALL)).position.y = 7;
  const ceiling = add(MeshBuilder.CreateDisc('room-ceiling', { radius: ROOM_R, tessellation: 64, sideOrientation: Mesh.DOUBLESIDE }, scene), still[0].material);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = 14;

  const floor = add(MeshBuilder.CreateDisc('room-floor', { radius: FLOOR_R, tessellation: 64, sideOrientation: Mesh.DOUBLESIDE }, scene), stone);
  floor.rotation.x = Math.PI / 2;
  floor.isPickable = true;

  // Three tiers round it, a thin light under each one's lip.
  const riser = flat(scene, 'room-tier', '#191513');
  const profile = [];
  TIERS.forEach((r, k) => profile.push(new Vector3(r, k * TIER_H, 0), new Vector3(r, (k + 1) * TIER_H, 0)));
  profile.push(new Vector3(ROOM_R, TIERS.length * TIER_H, 0));
  add(MeshBuilder.CreateLathe('room-tiers', { shape: profile, radius: 1, tessellation: 64, sideOrientation: Mesh.DOUBLESIDE }, scene), riser);
  TIERS.forEach((r, k) => {
    add(glowBand(scene, `room-lip-${k}`, '#9c7850', r - 0.012, (k + 1) * TIER_H - 0.03, 0.045), null);
  });
  // Columns: near things passing in front of far ones as you move is most of what makes a room feel real.
  const columns = [];
  for (let k = 0; k < 16; k++) {
    const a = ((k + 0.5) / 16) * Math.PI * 2;
    const c = MeshBuilder.CreateCylinder('column', { diameterTop: 0.5, diameterBottom: 0.6, height: 11, tessellation: 14 }, scene);
    c.position.set(Math.sin(a) * 13.6, 5.5, Math.cos(a) * 13.6);
    columns.push(c);
  }
  add(Mesh.MergeMeshes(columns, true), flat(scene, 'room-column', '#15120f')).name = 'room-columns';

  const plinth = add(MeshBuilder.CreateCylinder('plinth', { diameter: PLINTH_R * 2, height: PLINTH_TOP, tessellation: 96, cap: Mesh.NO_CAP }, scene), flat(scene, 'plinth', '#2a2423'));
  plinth.position.y = PLINTH_TOP / 2;
  const top = add(MeshBuilder.CreateDisc('plinth-top', { radius: PLINTH_R, tessellation: 96, sideOrientation: Mesh.DOUBLESIDE }, scene), stone);
  top.rotation.x = Math.PI / 2;
  top.position.y = PLINTH_TOP;
  add(glowBand(scene, 'plinth-ring', '#e8b878', PLINTH_R + 0.003, PLINTH_TOP - 0.008, 0.026), null);

  // The lamp: a ring overhead, what the light on the body seems to come from.
  add(MeshBuilder.CreateTorus('lamp', { diameter: 2.5, thickness: 0.07, tessellation: 64 }, scene), flat(scene, 'lamp', '#fff3e2')).position.set(0, 3.05, 0.2);
  add(MeshBuilder.CreateTorus('lamp-rim', { diameter: 2.62, thickness: 0.06, tessellation: 64 }, scene), flat(scene, 'lamp-rim', '#1a1719')).position.set(0, 3.07, 0.2);

  for (const m of still) {
    m.computeWorldMatrix(true);
    m.freezeWorldMatrix();
    m.material.freeze();
  }
  return { floors: [floor] };
}
