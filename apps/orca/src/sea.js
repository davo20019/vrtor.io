// The sea: a family of orcas swimming round you at full size, in the light just under the surface.
//
// The animals are the reconstruction in models/orca-male.glb and orca-female.glb (scripts/prepare-orca-body.py), fitted
// round the museum's skeleton; seen inside, they carry that skeleton, bent by the same stroke. Everything is lit and
// dimmed by the water where it's drawn (no post-processing), so it holds in a headset.
import { Effect, LoadAssetContainerAsync, Mesh, MeshBuilder, ShaderMaterial, Texture, TransformNode, Vector3, VertexData, Constants, Material } from '@babylonjs/core';

const BASE = import.meta.env.BASE_URL;
/** Height of the surface and of the bottom over the spot you float at. */
const SURFACE = 7.5;
const BOTTOM = -6.5;
/** How far you can move from the middle: the orcas keep outside it. */
export const SEA_RADIUS = 1.9;

const WATER = `
uniform vec3 eye;
uniform float time;
const vec3 SUN = vec3(0.30, 0.86, 0.41);
/** The water itself, looking along w. */
vec3 water(vec3 w) {
  float u = 0.5 + 0.5 * w.y;
  vec3 c = mix(vec3(0.002, 0.016, 0.028), vec3(0.008, 0.092, 0.125), smoothstep(0.0, 0.54, u));
  c = mix(c, vec3(0.085, 0.40, 0.44), smoothstep(0.46, 1.0, u));
  return c + vec3(0.05, 0.14, 0.13) * pow(max(dot(w, SUN), 0.0), 5.0);
}
/** A thing of colour c at p, seen through the water between. */
vec3 through_(vec3 c, vec3 p) {
  vec3 d = p - eye;
  float r = length(d);
  return mix(water(d / r), c, exp(-vec3(0.085, 0.048, 0.045) * r));
}
/** Light thrown down by the waves, in a web that slides about. */
float web(vec2 p) {
  vec2 q = p * 0.62, i = q;
  float c = 0.0;
  for (int n = 0; n < 3; n++) {
    float t = time * 0.55 * (1.0 - 0.28 * float(n));
    i = q + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
    c += 1.0 / max(length(vec2(q.x / (sin(i.x + t) * 8.0 + 0.001), q.y / (cos(i.y + t) * 8.0 + 0.001))), 0.06);
  }
  return clamp(pow(c / 44.0, 1.35), 0.0, 2.2);
}
float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
vec4 screen(vec3 c, float a) {
  c *= 1.25;
  c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
  c = clamp(c, 0.0, 1.0);
  c = mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0031308)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
  return vec4(c + (grain(gl_FragCoord.xy) - 0.5) / 255.0, a);
}
`;

// The stroke. Positions are in the animal's own frame: +z the snout, +y up. The tail beats up and down, more and more
// toward the flukes, in a wave that runs back along the body; \`bend\` curves the whole animal into a turn.
const SWIM = `
uniform float phase;
uniform float beat;
uniform float bend;
void swim(inout vec3 p, inout vec3 n) {
  float s = clamp((3.24 - p.z) / 6.6, 0.0, 1.08);
  float a = beat * (0.035 - 0.07 * s + 0.56 * s * s);
  float da = beat * (-0.07 + 1.12 * s);
  float w = phase - 3.9 * s;
  // The mounted skeleton's tail hangs: a swimming animal's is level.
  float lift = 0.30 * s * s * s;
  float up = a * sin(w) + lift - 0.06;
  float slope = (da * sin(w) - a * 3.9 * cos(w) + 0.90 * s * s) / -6.6;
  float mid = 0.66 - 0.22 * s * s;
  float t = atan(slope), ct = cos(t), st = sin(t);
  float y = p.y - mid;
  // The flippers trim a little with each beat.
  float f = smoothstep(0.62, 1.0, abs(p.x)) * smoothstep(0.2, 0.6, p.z) * (1.0 - smoothstep(0.4, 0.7, p.y));
  y += f * 0.10 * sin(w * 0.5 + 1.0);
  vec3 q = vec3(p.x, mid + up + y * ct, p.z - y * st);
  vec3 m = vec3(n.x, n.y * ct + n.z * st, n.z * ct - n.y * st);
  float g = bend * q.z, cg = cos(g), sg = sin(g);
  q = vec3(q.x * cg + 0.5 * bend * q.z * q.z, q.y, q.z - q.x * sg);
  m = vec3(m.x * cg + m.z * sg, m.y, m.z * cg - m.x * sg);
  p = q; n = m;
}
`;

const shader = (name, vertex, fragment) => {
  Effect.ShadersStore[`${name}VertexShader`] ??= `precision highp float;\n${vertex}`;
  Effect.ShadersStore[`${name}FragmentShader`] ??= `precision highp float;\n${fragment}`;
};
const ANIMAL_VERTEX = `
attribute vec3 position;
attribute vec3 normal;
#ifdef BONES
attribute vec4 color;
varying vec3 vC;
#else
attribute vec2 uv;
varying vec2 vUV;
#endif
uniform mat4 world;
uniform mat4 viewProjection;
varying vec3 vP;
varying vec3 vN;
${SWIM}
void main() {
  vec3 p = position, n = normal;
  swim(p, n);
  vec4 w = world * vec4(p, 1.0);
  vP = w.xyz;
  vN = mat3(world) * n;
#ifdef BONES
  vC = color.rgb;
#else
  vUV = uv;
#endif
  gl_Position = viewProjection * w;
}`;
const ANIMAL_FRAGMENT = `
varying vec3 vP;
varying vec3 vN;
#ifdef BONES
varying vec3 vC;
#else
varying vec2 vUV;
uniform sampler2D skin;
uniform vec3 tint;
uniform float inside;
#endif
${WATER}
void main() {
  vec3 n = normalize(vN), v = normalize(eye - vP);
#ifdef BONES
  if (dot(n, v) < 0.0) n = -n;
  vec3 base = vC * 1.15;
#else
  vec3 base = texture2D(skin, vUV).rgb;
  base = base * base * tint;
  base *= mix(0.6, 1.0, smoothstep(0.03, 0.15, base.g));
#endif
  float up = 0.5 + 0.5 * n.y;
  vec3 light = mix(vec3(0.045, 0.125, 0.145), vec3(0.46, 0.86, 0.86), up * up);
  float sun = max(dot(n, SUN), 0.0);
  float near = exp(-length(eye - vP) * 0.06);
  light += vec3(1.0, 1.05, 0.95) * sun * (0.42 + web(vP.xz + vP.y * vec2(0.35, 0.48)) * 1.15 * near);
#ifdef BONES
  // Seen through the animal, the bones keep some light of their own.
  vec3 c = base * (light * 1.3 + vec3(0.30, 0.34, 0.32));
  gl_FragColor = screen(through_(c, vP), 1.0);
#else
  float rim = pow(1.0 - max(dot(n, v), 0.0), 4.0);
  vec3 h = normalize(v + SUN);
  float gloss = pow(max(dot(n, h), 0.0), 46.0) * sun;
  vec3 c = base * light + (water(reflect(-v, n)) * 0.55 + 0.02) * (0.035 + 0.5 * rim) + vec3(0.8, 0.95, 0.9) * gloss * 0.014;
  float alpha = 1.0;
  if (inside > 0.001) {
    float edge = pow(1.0 - max(dot(n, v), 0.0), 2.2);
    c += vec3(0.10, 0.34, 0.38) * edge * inside;
    alpha = mix(1.0, 0.15 + 0.60 * edge, inside);
  }
  gl_FragColor = screen(through_(c, vP), alpha);
#endif
}`;

const UNIFORMS = ['world', 'viewProjection', 'eye', 'time'];

/** The loop the one you're told about swims, all of it in front of you: its radius. */
const LOOP = 4.5;

/**
 * Who's in the pod: the shape, its size, and how it swims. `r`: its circle round you; `near`: how close it passes when
 * it's the one you're told about (else it makes way, up or down by `duck`); `y` and `rise`: its height over the floor you
 * float at, and how much it goes up and down; `speed` in metres a second; `at`: where on the circle it starts.
 */
const POD = [
  { id: 'male', model: 'male', scale: 1, r: 6.4, near: 3.1, y: 1.35, rise: 0.8, duck: -1.4, speed: 1.55, at: 0.25 },
  { id: 'mother', model: 'female', scale: 0.86, r: 9.0, near: 4.5, y: 2.3, rise: 1.1, duck: 1.7, speed: 1.45, at: 2.6 },
  { id: 'calf', model: 'female', scale: 0.40, tint: [1.0, 0.95, 0.86], with: 'mother', side: 1.45, up: 0.5, back: -0.9 },
  { id: 'sister', model: 'female', scale: 0.80, r: 12.5, near: 4, y: -0.6, rise: 1.2, duck: -1.4, speed: 1.6, at: 4.4 },
  { id: 'brother', model: 'male', scale: 0.90, r: 16.5, near: 5, y: 2.2, rise: 1.6, duck: 0.6, speed: 1.6, at: 1.5 },
  { id: 'aunt', model: 'female', scale: 0.86, r: 18, near: 5, y: 0.6, rise: 1.5, duck: -0.6, speed: 1.5, at: 2.15 },
];

export async function buildSea(scene, { onProgress } = {}) {
  const root = new TransformNode('sea', scene);
  const shared = [];
  const make = (name, options) => {
    const m = new ShaderMaterial(name, scene, { vertex: name, fragment: name }, options);
    shared.push(m);
    return m;
  };

  const files = { male: 0, female: 0 };
  const geometry = {};
  await Promise.all(Object.keys(files).map(async (name) => {
    const c = await LoadAssetContainerAsync(`${BASE}models/orca-${name}.glb`, scene, {
      onProgress: (e) => {
        if (e.lengthComputable) files[name] = e.loaded / e.total;
        onProgress?.((files.male + files.female) / 2);
      },
    });
    const mesh = c.meshes.find((m) => m.getTotalVertices());
    const data = VertexData.ExtractFromMesh(mesh, true, true);
    c.dispose();
    geometry[name] = data;
  }));
  const skinMap = new Texture(`${BASE}models/orca-skin.webp`, scene, false, false);

  // ---------------------------------------------------------------- the water

  shader('orcaDome', `
attribute vec3 position;
uniform mat4 world;
uniform mat4 viewProjection;
varying vec3 vW;
void main() {
  vW = position;
  gl_Position = viewProjection * world * vec4(position, 1.0);
}`, `
varying vec3 vW;
uniform float depth;
${WATER}
/** How the waves tilt the surface at p (metres); the fine ones fade with distance. */
vec2 tilt(vec2 p, float far) {
  vec2 s = vec2(0.0);
  float k = 1.0, a = 0.11, t = time;
  vec2 d = vec2(0.8, 0.6);
  for (int i = 0; i < 6; i++) {
    float f = a * exp(-far * k * 0.024);
    s += d * f * cos(dot(d, p) * k + t * sqrt(9.8 * k) * 0.5 + float(i) * 1.9 + 0.8 * sin(dot(p, vec2(-d.y, d.x)) * k * 0.31 + float(i)));
    d = mat2(0.36, 0.93, -0.93, 0.36) * d;
    k *= 1.62; a *= 0.86;
  }
  return s;
}
void main() {
  vec3 w = normalize(vW);
  vec3 c = water(w);
  if (w.y > 0.02) {
    // The sky, squeezed into a round window straight above and torn by the waves (Snell's window).
    float far = depth / w.y;
    vec2 slope = tilt(w.xz * far + eye.xz, far);
    vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
    float up = dot(w, n), out_ = 1.34 * sqrt(max(0.0, 1.0 - up * up));
    float window = smoothstep(1.0, 0.80, out_);
    vec3 air = normalize(w * 1.34 + n * (sqrt(max(0.0, 1.0 - out_ * out_)) - 1.34 * up));
    float sun = max(dot(air, normalize(vec3(0.431, 0.742, 0.512))), 0.0);
    vec3 sky = mix(vec3(0.60, 0.76, 0.80), vec3(0.28, 0.56, 0.70), clamp(air.y, 0.0, 1.0)) * 1.15 + vec3(1.0, 0.98, 0.90) * (pow(sun, 700.0) * 18.0 + pow(sun, 40.0) * 0.8 + pow(sun, 5.0) * 0.3);
    vec3 under = vec3(0.03, 0.22, 0.25) * (0.75 + 1.5 * max(0.0, dot(slope, vec2(0.6, 0.5))) * 2.0);
    vec3 lit = mix(under, sky, window) * exp(-vec3(0.10, 0.030, 0.028) * min(far, 60.0));
    c = mix(c, lit, exp(-far * 0.055));
  }
  // Shafts of light, fanning out from the sun.
  vec3 s1 = normalize(cross(SUN, vec3(0.0, 0.0, 1.0))), s2 = cross(SUN, s1);
  float az = atan(dot(w, s1), dot(w, s2)), off = acos(clamp(dot(w, SUN), -1.0, 1.0));
  float ray = 0.5 + 0.5 * sin(az * 23.0 + time * 0.35) * sin(az * 41.0 - time * 0.22 + 1.0);
  ray *= 0.5 + 0.5 * sin(az * 13.0 + time * 0.15);
  c += vec3(0.06, 0.22, 0.21) * ray * smoothstep(1.7, 0.2, off) * smoothstep(0.02, 0.6, off) * smoothstep(-0.05, 0.45, w.y);
  gl_FragColor = screen(c, 1.0);
}`);
  const domeMat = make('orcaDome', { attributes: ['position'], uniforms: [...UNIFORMS, 'depth'] });
  domeMat.backFaceCulling = false;
  domeMat.disableDepthWrite = true;
  const dome = MeshBuilder.CreateSphere('sea-water', { diameter: 120, segments: 12, sideOrientation: Mesh.BACKSIDE }, scene);
  dome.material = domeMat;
  dome.infiniteDistance = true;
  dome.alwaysSelectAsActiveMesh = true;
  dome.parent = root;

  // The bottom: rounded stones under sand, dim, with the waves' light sliding over them.
  shader('orcaBottom', `
attribute vec3 position;
uniform mat4 world;
uniform mat4 viewProjection;
varying vec3 vP;
void main() {
  vec4 w = world * vec4(position, 1.0);
  vP = w.xyz;
  gl_Position = viewProjection * w;
}`, `
varying vec3 vP;
${WATER}
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
/** Stones of about a size: how near the middle of one (0 to 1), and its shade. */
vec2 stones(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  float best = 9.0, shade = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y));
    float h = hash(i + g), k = hash(i + g + 17.3);
    vec2 d = g + 0.2 + 0.6 * vec2(h, k) - f;
    float r = dot(d, d) / (0.20 + 0.30 * k);
    if (r < best) { best = r; shade = h; }
  }
  return vec2(clamp(1.0 - best, 0.0, 1.0), shade);
}
void main() {
  vec2 p = vP.xz;
  float far = length(vP - eye);
  vec2 big = stones(p * 0.85 + noise(p * 1.7) * 0.25);
  vec2 small = stones(p * 3.1 + 7.0);
  float fine = exp(-far * 0.05);
  vec3 sand = vec3(0.20, 0.19, 0.155) * (0.7 + 0.5 * noise(p * 0.5) + 0.25 * (noise(p * 9.0) - 0.5) * fine);
  vec3 c = mix(sand, vec3(0.13, 0.14, 0.135) * (0.45 + 0.9 * small.y) * (0.35 + 0.65 * sqrt(small.x)), smoothstep(0.02, 0.3, small.x) * fine * smoothstep(0.35, 0.6, noise(p * 0.3 + 3.0)));
  float b = smoothstep(0.05, 0.35, big.x) * smoothstep(0.45, 0.62, noise(p * 0.21 + 9.0));
  c = mix(c, vec3(0.11, 0.125, 0.12) * (0.5 + 0.7 * big.y) * (0.30 + 0.75 * sqrt(big.x)), b);
  c *= vec3(0.30, 0.62, 0.62) + vec3(0.7, 0.85, 0.75) * web(p) * 0.8 * fine;
  gl_FragColor = screen(through_(c, vP), 1.0);
}`);
  const bottom = MeshBuilder.CreateDisc('sea-bottom', { radius: 90, tessellation: 48, sideOrientation: Mesh.DOUBLESIDE }, scene);
  bottom.rotation.x = Math.PI / 2;
  bottom.position.y = BOTTOM;
  bottom.material = make('orcaBottom', { attributes: ['position'], uniforms: UNIFORMS });
  bottom.parent = root;

  // Specks in the water, drifting by: they give it depth, and you a sense of hanging in it.
  shader('orcaSpecks', `
attribute vec3 position;
attribute vec2 uv;
uniform mat4 view;
uniform mat4 viewProjection;
varying vec2 vUV;
varying float vA;
uniform vec3 eye;
uniform float time;
void main() {
  const float BOX = 12.0;
  vec3 p = position + vec3(sin(time * 0.11 + position.y), -time * 0.03, cos(time * 0.09 + position.x)) * vec3(0.3, 1.0, 0.3);
  p = eye + (fract((p - eye) / BOX) - 0.5) * BOX;
  float d = length(p - eye);
  vec3 right = vec3(view[0][0], view[1][0], view[2][0]), up = vec3(view[0][1], view[1][1], view[2][1]);
  // Never finer than the picture can draw steadily: far ones stay the same size on it, and dim instead.
  float size = max(0.006, d * 0.0035);
  vA = smoothstep(6.0, 3.5, d) * smoothstep(0.35, 0.9, d) * (0.006 / size) * 0.55;
  vUV = uv;
  gl_Position = viewProjection * vec4(p + (right * (uv.x - 0.5) + up * (uv.y - 0.5)) * size * 2.0, 1.0);
}`, `
varying vec2 vUV;
varying float vA;
${WATER}
void main() {
  float a = smoothstep(0.5, 0.1, length(vUV - 0.5)) * vA;
  gl_FragColor = screen(vec3(0.35, 0.62, 0.58), a);
}`);
  const specks = new Mesh('sea-specks', scene);
  {
    const positions = [], uvs = [], indices = [];
    let seed = 11;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 700; i++) {
      const p = [rand() * 12, rand() * 12, rand() * 12];
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        positions.push(...p);
        uvs.push(u, v);
      }
      indices.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    }
    Object.assign(new VertexData(), { positions, uvs, indices }).applyToMesh(specks);
  }
  const speckMat = make('orcaSpecks', { attributes: ['position', 'uv'], uniforms: [...UNIFORMS, 'view'], needAlphaBlending: true });
  speckMat.backFaceCulling = false;
  speckMat.disableDepthWrite = true;
  specks.material = speckMat;
  specks.alwaysSelectAsActiveMesh = true;
  specks.parent = root;

  // ---------------------------------------------------------------- the animals

  shader('orcaAnimal', ANIMAL_VERTEX, ANIMAL_FRAGMENT);
  const animalUniforms = [...UNIFORMS, 'phase', 'beat', 'bend', 'tint', 'inside'];
  const solid = make('orcaAnimal', { attributes: ['position', 'normal', 'uv'], uniforms: animalUniforms, samplers: ['skin'] });
  const glass = make('orcaAnimal', { attributes: ['position', 'normal', 'uv'], uniforms: animalUniforms, samplers: ['skin'], needAlphaBlending: true });
  const bones = make('orcaAnimal', { attributes: ['position', 'normal', 'color'], uniforms: animalUniforms, defines: ['#define BONES'] });
  bones.backFaceCulling = false;
  glass.needDepthPrePass = true;
  solid.setTexture('skin', skinMap);
  glass.setTexture('skin', skinMap);

  let see = 0;
  let seeGoal = 0;
  const bind = (material) => material.onBindObservable.add((mesh) => {
    const a = mesh.metadata?.animal;
    const e = material.getEffect();
    if (!a || !e) return;
    e.setFloat('phase', a.phase);
    e.setFloat('beat', a.beat);
    e.setFloat('bend', a.bend);
    e.setFloat3('tint', ...(a.tint ?? [1, 1, 1]));
    e.setFloat('inside', material === glass ? see : 0);
  });
  [solid, glass, bones].forEach(bind);

  const pod = POD.map((data) => {
    const node = new TransformNode(`orca-${data.id}`, scene);
    node.parent = root;
    // The model's frame (glTF): mirrored in x, about the middle of its body.
    const frame = new TransformNode(`orca-${data.id}-frame`, scene);
    frame.parent = node;
    frame.scaling.set(-data.scale, data.scale, data.scale);
    frame.position.y = -0.66 * data.scale;
    const mesh = new Mesh(`orca-${data.id}-skin`, scene);
    geometry[data.model].applyToMesh(mesh);
    mesh.parent = frame;
    mesh.material = solid;
    mesh.sideOrientation = Material.ClockWiseSideOrientation;
    mesh.isPickable = false;
    // The stroke carries it past its own box.
    mesh.alwaysSelectAsActiveMesh = data.r === undefined || data.r < 10;
    const a = { ...data, node, frame, mesh, meshes: [mesh], angle: data.at ?? 0, r_: 0, cx: 0, cz: 0, close: 0, closeGoal: 0, away: 0, awayGoal: 0, phase: (data.at ?? 1) * 2, beat: 1, bend: 0, head: new Vector3() };
    mesh.metadata = { animal: a };
    return a;
  });
  const byId = Object.fromEntries(pod.map((a) => [a.id, a]));
  const male = byId.male;

  // Rings of sound from the male's forehead, for the stop about echolocation.
  shader('orcaRing', `
attribute vec3 position;
attribute vec2 uv;
uniform mat4 world;
uniform mat4 viewProjection;
varying vec2 vUV;
varying vec3 vP;
void main() {
  vUV = uv;
  vec4 w = world * vec4(position, 1.0);
  vP = w.xyz;
  gl_Position = viewProjection * w;
}`, `
varying vec2 vUV;
varying vec3 vP;
uniform float fade;
${WATER}
void main() {
  float r = length(vUV - 0.5) * 2.0;
  float a = smoothstep(0.66, 0.84, r) * smoothstep(1.0, 0.9, r) * fade;
  gl_FragColor = screen(vec3(0.55, 1.0, 0.95), a * 0.5);
}`);
  const ringMat = make('orcaRing', { attributes: ['position', 'uv'], uniforms: [...UNIFORMS, 'fade'], needAlphaBlending: true });
  ringMat.backFaceCulling = false;
  ringMat.disableDepthWrite = true;
  ringMat.alphaMode = Constants.ALPHA_ADD;
  const rings = [0, 1, 2, 3].map((i) => {
    const m = MeshBuilder.CreatePlane(`sonar-${i}`, { size: 1 }, scene);
    m.parent = male.node;
    m.material = ringMat;
    m.metadata = { fade: 0 };
    m.setEnabled(false);
    return m;
  });
  ringMat.onBindObservable.add((mesh) => ringMat.getEffect()?.setFloat('fade', mesh?.metadata?.fade ?? 0));
  let sonar = false;

  // What you float on: nothing you can see. Walking and teleport stay inside it, clear of the orcas.
  const floor = MeshBuilder.CreateDisc('sea-floor', { radius: SEA_RADIUS, tessellation: 32, sideOrientation: Mesh.DOUBLESIDE }, scene);
  floor.rotation.x = Math.PI / 2;
  floor.visibility = 0;
  floor.parent = root;

  for (const m of root.getChildMeshes()) if (m !== floor) m.isPickable = false;
  // Dearest to draw and mostly hidden: last of the solid things.
  for (const m of [bottom, dome]) {
    scene.meshes.splice(scene.meshes.indexOf(m), 1);
    scene.meshes.push(m);
  }

  let time = 0;
  const p0 = new Vector3(), p1 = new Vector3();
  const where = (a, angle, out) => {
    const y = a.y + (1.35 - a.y) * a.close + a.duck * a.away + a.rise * (1 - 0.8 * a.close) * Math.sin(angle * 2 + a.at * 3);
    return out.set(a.cx + a.r_ * Math.cos(angle), y, a.cz + a.r_ * Math.sin(angle));
  };
  /** Its circle now: round you, or the loop in front of you. */
  const front = new Vector3(0, 0, 1), frontNow = new Vector3(0, 0, 1);
  const settle = (a) => {
    a.r_ = a.r + (LOOP - a.r) * a.close + 2.6 * a.away;
    const off = (a.near + LOOP) * a.close;
    a.cx = frontNow.x * off;
    a.cz = frontNow.z * off;
  };
  const ease = (from, to, dt, secs) => from + (to - from) * (1 - Math.exp(-dt / secs));

  /** Slows one that is about to swim into another: the one behind gives way (the close one, never). */
  const giveWay = (a) => {
    if (a.closeGoal) return 1;
    let k = 1;
    for (const b of pod) {
      if (b === a || b.with) continue;
      const pa = a.node.position, pb = b.node.position;
      const dx = pb.x - pa.x, dz = pb.z - pa.z, gap = Math.hypot(dx, dz);
      if (gap > 7 || Math.abs(pb.y - pa.y) > 3.2) continue;
      const ahead = dx * Math.sin(a.node.rotation.y) + dz * Math.cos(a.node.rotation.y);
      if (ahead > -0.5) k = Math.min(k, 0.25 + 0.75 * Math.max(0, (gap - 4.5) / 2.5));
    }
    return k;
  };

  function pose(a, at, ahead, dt, r) {
    const dx = ahead.x - at.x, dy = ahead.y - at.y, dz = ahead.z - at.z;
    a.node.position.copyFrom(at);
    a.node.rotation.y = Math.atan2(dx, dz);
    a.node.rotation.x = -Math.atan2(dy, Math.hypot(dx, dz));
    // They all go round the same way: lean and curve into it.
    a.node.rotation.z = 0.16;
    a.bend = Math.min(0.15, (0.75 * a.scale) / r);
    a.phase += dt * (1.5 + 1.15 * a.pace / Math.sqrt(a.scale)) * (a.id === 'calf' ? 1.15 : 1);
    a.beat = 0.62 + 0.26 * Math.sin(time * 0.23 + (a.at ?? 1) * 5);
  }

  const update = () => {
    if (!root.isEnabled()) return;
    const dt = Math.min(0.1, scene.getEngine().getDeltaTime() / 1000);
    time += dt;
    for (const k of ['x', 'z']) frontNow[k] = ease(frontNow[k], front[k], dt, 3);
    for (const a of pod) {
      if (a.with) continue;
      a.close = ease(a.close, a.closeGoal, dt, 2.2);
      a.away = ease(a.away, a.awayGoal, dt, 2.2);
      settle(a);
      a.pace = ease(a.pace ?? a.speed, a.speed * (1 - 0.28 * a.close) * giveWay(a), dt, 0.8);
      a.turn = (a.pace / a.r_) * dt;
      a.angle += a.turn;
      where(a, a.angle, p0);
      where(a, a.angle + 0.06, p1);
      pose(a, p0, p1, dt, a.r_);
    }
    for (const a of pod) {
      if (!a.with) continue;
      // Beside its mother, just behind her fin, on the side toward you: inside her circle round you, outside her loop
      // before you. It changes sides over her back.
      const m = byId[a.with];
      const r = m.r_;
      const angle = m.angle + a.back / r;
      const bob = 0.12 * Math.sin(time * 0.9);
      where(m, angle, p0); where(m, angle + 0.06, p1);
      const k = (r + a.side * (2 * m.close - 1)) / r;
      for (const p of [p0, p1]) {
        p.x = m.cx + (p.x - m.cx) * k;
        p.z = m.cz + (p.z - m.cz) * k;
        p.y += a.up + bob + 1.1 * Math.sin(Math.PI * m.close);
      }
      a.pace = m.pace;
      a.turn = m.turn;
      pose(a, p0, p1, dt, r);
    }
    if (see !== seeGoal) {
      see = seeGoal > see ? Math.min(seeGoal, see + dt / 1.2) : Math.max(seeGoal, see - dt / 1.2);
      for (const a of pod) {
        a.mesh.material = see > 0 && a.bones ? glass : solid;
        a.bones?.setEnabled(see > 0);
      }
    }
    rings.forEach((m, i) => {
      m.setEnabled(sonar);
      if (!sonar) return;
      const t = (time * 0.45 + i / rings.length) % 1;
      m.position.set(0, 0.05 + 0.1 * t, 3.2 + 4.5 * t);
      m.scaling.setAll(0.25 + 2.4 * t);
      m.metadata.fade = Math.sin(Math.PI * t) ** 0.7;
    });
    const eye = scene.activeCamera?.globalPosition;
    if (!eye) return;
    domeMat.setFloat('depth', Math.max(1.5, SURFACE - eye.y));
  };
  scene.onBeforeRenderObservable.add(update);
  // The eye is each eye's own in a headset: set it as each camera's turn to draw comes.
  scene.onBeforeCameraRenderObservable.add((camera) => {
    if (!root.isEnabled()) return;
    for (const m of shared) {
      m.setVector3('eye', camera.globalPosition);
      m.setFloat('time', time);
    }
  });
  bottom.material.backFaceCulling = false;

  return {
    root,
    floor,
    pod,
    byId,
    get time() { return time; },
    show(on) {
      root.setEnabled(on);
    },
    /** The museum's bones, worn inside the big male. `mesh`: the skeleton, in the same frame as the body. */
    giveBones(mesh) {
      const data = VertexData.ExtractFromMesh(mesh, true, true);
      const inner = new Mesh('orca-male-bones', scene);
      data.applyToMesh(inner);
      inner.hasVertexAlpha = false;
      inner.parent = male.frame;
      inner.material = bones;
      inner.isPickable = false;
      inner.alwaysSelectAsActiveMesh = true;
      inner.metadata = { animal: male };
      inner.setEnabled(false);
      male.bones = inner;
    },
    get inside() { return seeGoal > 0; },
    set inside(on) { seeGoal = on ? 1 : 0; },
    get sonar() { return sonar; },
    set sonar(on) { sonar = on; },
    /** Brings one of them close (the others give way), or none. */
    focus(id) {
      for (const a of pod) {
        a.closeGoal = a.id === id ? 1 : 0;
        a.awayGoal = id && a.id !== id ? 1 : 0;
      }
    },
    /** Which way is ahead of you: the loop of the one that's close is there. `now`: don't drift round to it. */
    face(direction, now = false) {
      const f = new Vector3(direction.x, 0, direction.z);
      if (f.lengthSquared() < 1e-6) return;
      f.normalize();
      // Only for a real turn: a glance doesn't move them.
      if (!now && Vector3.Dot(f, front) > 0.6) return;
      front.copyFrom(f);
      if (now) frontNow.copyFrom(f);
    },
    /** Puts the one that's close on its loop at once, just before it passes you. */
    bring(id) {
      const a = byId[id];
      a.close = 1;
      a.away = 0;
      settle(a);
      a.angle = Math.atan2(-front.z, -front.x) - 0.9;
      where(a, a.angle, a.node.position);
    },
    /** From one of them, the way toward the side you see: to you, or out of its loop. */
    side(id) {
      const a = byId[id];
      const p = a.node.position;
      const k = a.close > 0.5 ? 1 : -1;
      return Math.atan2(k * (p.z - a.cz), k * (p.x - a.cx));
    },
  };
}
