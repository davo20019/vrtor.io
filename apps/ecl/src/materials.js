// One way of lighting everything: what's left of the Sun with one shadow map, the light of the sky from every side
// (air.js), the air between, and an eye that opens as it gets darker. Four looks: the land, the statues' stone, plain
// painted things, and leaves.
import { Constants, Effect, Matrix, Mesh, RawTexture, RenderTargetTexture, ShaderMaterial, Texture, Vector3, Vector4 } from '@babylonjs/core';
import { TEXTURE_SPREAD } from '@vrtor/xr-shell';
import { exposureFor, light } from './air.js';
import { clamp } from './eclipse.js';

const HEADSET = /OculusBrowser|Quest|Pico|Wolvic|Android XR|\bVR\b/i.test(navigator.userAgent || '');
const BASE = import.meta.env.BASE_URL;
/** How much softer a leaf's outline is read than its colours, in mipmap levels (see the LEAF part below). */
const LEAF_BLUR = 1.5;

Effect.ShadersStore.siteVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
#ifdef STONE
attribute vec2 uv;
attribute float ao;
#endif
#ifdef LEAF
attribute vec2 uv;
attribute float ao;
#endif
#ifdef PLAIN
attribute vec4 color;
#endif
#include<instancesDeclaration>
uniform mat4 viewProjection;
uniform mat4 shadowVP;
varying vec3 vP;
varying vec3 vN;
varying vec2 vUV;
varying vec4 vC;
varying vec3 vS;
void main() {
#include<instancesVertex>
  vec4 w = finalWorld * vec4(position, 1.0);
  vP = w.xyz;
  vN = mat3(finalWorld) * normal;
  vUV = vec2(0.0);
  vC = vec4(1.0);
#if defined(STONE) || defined(LEAF)
  vUV = uv;
  vC = vec4(1.0, 1.0, 1.0, ao);
#endif
#ifdef PLAIN
  vC = color;
#endif
  vec4 s = shadowVP * w;
  vS = s.xyz * 0.5 + 0.5;
  gl_Position = viewProjection * w;
}`;

Effect.ShadersStore.siteFragmentShader = `
precision highp float;
#define LEAF_UPTO 6.0
varying vec3 vP;
varying vec3 vN;
varying vec2 vUV;
varying vec4 vC;
varying vec3 vS;
uniform vec3 cameraPosition;
uniform vec3 sunDir;
uniform vec3 sunLight;
uniform vec3 sky0;
uniform vec3 skyX;
uniform vec3 skyY;
uniform vec3 skyZ;
uniform vec3 skyUp;
uniform vec3 rim0;
uniform vec3 rimX;
uniform vec3 rimZ;
uniform vec4 eye;       // exposure, glasses on, how soft shadows are, how strong the shadow bands
uniform vec4 bands;     // across them (x, z), how far they have moved, 0
uniform sampler2D shadowMap;
#ifdef STONE
uniform sampler2D map;
uniform sampler2D earth;
#endif
#ifdef LEAF
uniform sampler2D map;
#endif
#ifdef LAND
uniform sampler2D near;
uniform sampler2D far;
uniform sampler2D earth;
uniform sampler2D earthN;
#endif

float depthAt(vec2 uv) { return dot(texture2D(shadowMap, uv), vec4(1.0, 1.0 / 255.0, 1.0 / 65025.0, 1.0 / 16581375.0)); }
float lit4(vec2 uv, float z) {
  vec2 q = uv * 2048.0 - 0.5, f = fract(q), b = (floor(q) + 0.5) / 2048.0;
  float s = 1.0 / 2048.0;
  vec4 d = vec4(depthAt(b), depthAt(b + vec2(s, 0.0)), depthAt(b + vec2(0.0, s)), depthAt(b + vec2(s, s)));
  vec4 l = step(vec4(z), d);
  return mix(mix(l.x, l.y, f.x), mix(l.z, l.w, f.x), f.y);
}
float shadowAt(vec3 s, float nl) {
  if (s.x < 0.01 || s.x > 0.99 || s.y < 0.01 || s.y > 0.99 || s.z > 1.0) return 1.0;
  float z = s.z - 0.0008 - 0.0012 * (1.0 - nl);
#ifdef SIMPLE
  return lit4(s.xy, z);
#else
  float k = eye.z / 2048.0;
  return 0.2 * (lit4(s.xy, z) + lit4(s.xy + vec2(k, 0.4 * k), z) + lit4(s.xy + vec2(-k, -0.4 * k), z) + lit4(s.xy + vec2(-0.4 * k, k), z) + lit4(s.xy + vec2(0.4 * k, -k), z));
#endif
}
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
vec3 lin(vec3 c) { return c * c * (c * 0.305306 + 0.682171) + c * 0.012523; }
vec4 tile(sampler2D t, vec2 uv) { return textureGrad(t, uv, dFdx(uv) * ${TEXTURE_SPREAD.toFixed(3)}, dFdy(uv) * ${TEXTURE_SPREAD.toFixed(3)}); }

void main() {
  vec3 n = normalize(vN);
  vec3 toEye = cameraPosition - vP;
  float dist = length(toEye);
  vec3 albedo = vec3(0.5);
  float ao = 1.0, alpha = 1.0, wrap = 0.0;
#ifdef LAND
  vec2 uvN = vec2((vP.x + 4096.0) / 8192.0, (4096.0 - vP.z) / 8192.0);
  vec2 ed = smoothstep(0.5, 0.47, abs(uvN - 0.5));
  // Every picture is read along the ground, and only where it shows.
  vec2 gx = dFdx(vP.xz) * ${TEXTURE_SPREAD.toFixed(3)}, gy = dFdy(vP.xz) * ${TEXTURE_SPREAD.toFixed(3)};
  float inner = ed.x * ed.y;
  vec3 s = vec3(0.0);
  if (inner > 0.0) s = textureGrad(near, clamp(uvN, 0.001, 0.999), gx * vec2(1.0, -1.0) / 8192.0, gy * vec2(1.0, -1.0) / 8192.0).rgb;
  if (inner < 1.0) s = mix(textureGrad(far, vec2((vP.x + 28672.0) / 57344.0, (28672.0 - vP.z) / 57344.0), gx * vec2(1.0, -1.0) / 57344.0, gy * vec2(1.0, -1.0) / 57344.0).rgb, s, inner);
  albedo = s * s * 0.65;
  // The trodden ground round the statues: paler and dustier than the fields.
  float here = smoothstep(120.0, 45.0, length((vP.xz - vec2(6.0, -2.0)) * vec2(0.8, 1.0)));
  if (here > 0.0) albedo = mix(albedo, vec3(0.315, 0.245, 0.172) * (0.86 + 0.28 * noise(vP.xz * 0.09)), here * 0.85);
  // Nearer than the satellite can see: earth and stones, in its colours.
  vec2 g1 = vP.xz / 2.9;
  if (dist < 500.0) {
    mat2 turn = mat2(0.8, -0.6, 0.6, 0.8);
    vec3 e = lin(textureGrad(earth, g1, gx / 2.9, gy / 2.9).rgb), e2 = lin(textureGrad(earth, turn * vP.xz / 11.0, turn * gx / 11.0, turn * gy / 11.0).rgb);
    vec3 mean = vec3(0.275, 0.156, 0.062);
    vec3 detail = mix(vec3(dot(e / mean, vec3(0.333))), e / mean, 0.35) * mix(vec3(1.0), vec3(dot(e2 / mean, vec3(0.333))), 0.6);
    albedo *= mix(vec3(1.0), 0.12 + 0.88 * detail, mix(0.25, 1.0, smoothstep(260.0, 40.0, dist)) * smoothstep(500.0, 350.0, dist));
  }
  // The hills: beds of limestone, and gullies down them.
  float hill = smoothstep(16.0, 60.0, vP.y) * (1.0 - smoothstep(9000.0, 14000.0, dist));
  float gul = 1.0;
  if (hill > 0.0) {
  float bed = vP.y + 14.0 * noise(vP.xz * 0.004);
  float st = noise(vec2(bed * 0.16, 3.0)) * 0.55 + noise(vec2(bed * 0.55, vP.x * 0.002)) * 0.45;
  gul = noise(vP.xz * 0.021) * 0.55 + noise(vP.xz * 0.063) * 0.45;
  float steep = smoothstep(0.985, 0.82, n.y);
  float cliff = smoothstep(0.90, 0.72, n.y);
  albedo *= mix(1.0, (0.62 + 0.62 * st) * (0.70 + 0.5 * gul), hill * (0.35 + 0.65 * steep));
  albedo *= mix(vec3(1.0), vec3(0.80, 0.68, 0.60) * (0.75 + 0.5 * noise(vec2(vP.x * 0.05 + vP.z * 0.05, vP.y * 0.02))), hill * cliff);
  albedo *= mix(vec3(1.0), vec3(1.0, 0.90, 0.84), hill);
  }
  if (dist < 70.0) {
    vec2 m = (textureGrad(earthN, g1, gx / 2.9, gy / 2.9).xy * 2.0 - 1.0) * smoothstep(70.0, 25.0, dist);
    n = normalize(n + vec3(m.x, 0.0, -m.y) * 0.8);
  } else if (hill > 0.0) {
    float q = 22.0;
    vec2 gr = vec2(noise((vP.xz + vec2(q, 0.0)) * 0.021) - noise((vP.xz - vec2(q, 0.0)) * 0.021), noise((vP.xz + vec2(0.0, q)) * 0.021) - noise((vP.xz - vec2(0.0, q)) * 0.021));
    vec2 g3 = vec2(noise((vP.xz + vec2(5.0, 0.0)) * 0.063) - noise((vP.xz - vec2(5.0, 0.0)) * 0.063), noise((vP.xz + vec2(0.0, 5.0)) * 0.063) - noise((vP.xz - vec2(0.0, 5.0)) * 0.063));
    n = normalize(n - vec3(gr.x + g3.x, 0.0, gr.y + g3.y) * hill * 0.55);
    ao = mix(1.0, 0.55 + 0.45 * gul, hill);
  }
#endif
#ifdef STONE
  albedo = lin(texture2D(map, vUV).rgb);
  albedo = mix(vec3(dot(albedo, vec3(0.3, 0.55, 0.15))), albedo, 0.80) * vec3(1.06, 1.0, 0.97);
  albedo = pow(albedo, vec3(0.86)) * 0.86;
  if (dist < 45.0) {
    bool top = abs(n.y) > 0.7;
    vec2 along = normalize(vec2(-n.z, n.x) + 1e-4);
    vec2 gs = top ? vP.xz : vec2(dot(vP.xz, along), vP.y);
    float grain = dot(lin(tile(earth, gs / 1.1).rgb), vec3(1.0)) / 0.493;
    albedo *= mix(1.0, 0.55 + 0.45 * grain, smoothstep(45.0, 12.0, dist) * 0.8);
  }
  ao = vC.a;
#endif
#ifdef PLAIN
  albedo = vC.rgb * vC.rgb * (0.9 + 0.2 * noise(vP.xz * 3.0 + vP.y * 4.0));
  ao = vC.a;
#endif
#ifdef LEAF
  vec4 t = tile(map, vUV);
  // The outline from a softer copy (LEAF_BLUR mipmap levels): leaves a pixel wide stripe and sparkle read sharp.
  // Only up to where the whole leaves are a few pixels: beyond, a softer copy loses them (far bushes go to holes).
  float lod = log2(max(length(dFdx(vUV)), length(dFdy(vUV))) * 1024.0);   // tex/plants.webp is 1024 square
  float cut = texture2D(map, vUV, clamp(LEAF_UPTO - lod, 0.0, ${LEAF_BLUR.toFixed(1)})).a;
  alpha = clamp((cut - 0.42) / max(fwidth(cut), 1e-3) + 0.5, 0.0, 1.0);
  if (alpha < 0.02) discard;
  albedo = lin(t.rgb);
  if (vUV.x < 0.5 || vUV.y < 0.5) albedo = mix(vec3(dot(albedo, vec3(0.33))), albedo, 0.8) * vec3(0.62, 0.60, 0.55);
  ao = vC.a;
  if (!gl_FrontFacing) n = -n;
  wrap = vUV.x < 0.5 || vUV.y < 0.5 ? 0.45 : 0.0;
#endif
  float nl = dot(n, sunDir);
  float lit = max(0.0, (nl + wrap) / (1.0 + wrap));
#ifdef LEAF
  if (wrap > 0.0) lit = 0.25 + 0.45 * abs(nl);
#endif
  float shadow = dist < 160.0 ? shadowAt(vS, max(nl, 0.0)) : 1.0;
  float band = 0.0;
  if (eye.w > 0.0 && dist < 30.0) {
    vec2 b = vec2(dot(vP.xz, bands.xy), dot(vP.xz, vec2(-bands.y, bands.x)));
    float a = b.x * 7.5 + 1.6 * noise(vec2(b.y * 1.1, b.x * 1.3 - bands.z * 0.3)) - bands.z;
    float wide = max(fwidth(a), 1e-3);
    band = sin(a * 6.2832) * (0.45 + 0.55 * noise(b * vec2(1.7, 0.8) + bands.z * 0.21)) * smoothstep(0.5, 0.15, wide) * smoothstep(30.0, 8.0, dist);
  }
  vec3 sun = sunLight * lit * shadow * (1.0 + band * eye.w);
#ifdef LEAF
  if (wrap > 0.0) sun *= 0.35 + 0.65 * ao;
#endif
  vec3 around = max(vec3(0.0), sky0 + skyX * n.x + skyY * n.y + skyZ * n.z) + skyUp * (0.5 - 0.5 * n.y);
  vec3 c = albedo * (sun + around * ao);
  vec3 dir = -toEye / max(dist, 1e-3);
  vec3 haze = max(vec3(0.0), rim0 + rimX * dir.x + rimZ * dir.z);
  c = mix(c, haze * 0.8, 1.0 - exp(-dist * 0.00006));
  c = 1.0 - exp(-c * eye.x);
  c = pow(c, vec3(0.4545)) * (1.0 - eye.y);
  gl_FragColor = vec4(c, alpha);
}`;

Effect.ShadersStore.depthVertexShader = `
precision highp float;
attribute vec3 position;
#ifdef LEAF
attribute vec2 uv;
#endif
#include<instancesDeclaration>
uniform mat4 shadowVP;
varying vec2 vUV;
varying float vZ;
void main() {
#include<instancesVertex>
  gl_Position = shadowVP * finalWorld * vec4(position, 1.0);
  vZ = gl_Position.z * 0.5 + 0.5;
#ifdef LEAF
  vUV = uv;
#endif
}`;
Effect.ShadersStore.depthFragmentShader = `
precision highp float;
varying vec2 vUV;
varying float vZ;
#ifdef LEAF
uniform sampler2D map;
#endif
void main() {
#ifdef LEAF
  if (texture2D(map, vUV).a < 0.45) discard;
#endif
  vec4 e = fract(vec4(1.0, 255.0, 65025.0, 16581375.0) * clamp(vZ, 0.0, 0.99999));
  gl_FragColor = e - e.yzww * vec4(1.0 / 255.0, 1.0 / 255.0, 1.0 / 255.0, 0.0);
}`;

const UNIFORMS = ['world', 'viewProjection', 'cameraPosition', 'shadowVP', 'sunDir', 'sunLight', 'sky0', 'skyX', 'skyY', 'skyZ', 'skyUp', 'rim0', 'rimX', 'rimZ', 'eye', 'bands'];
const SAMPLERS = { LAND: ['near', 'far', 'earth', 'earthN'], STONE: ['map', 'earth'], PLAIN: [], LEAF: ['map'] };

export function createMaterials(scene) {
  const engine = scene.getEngine();
  const all = [];
  const shadowVP = Matrix.Identity();
  const tex = (url, wrap = true) => {
    const t = new Texture(BASE + url, scene, { invertY: false, samplingMode: Texture.TRILINEAR_SAMPLINGMODE });
    t.anisotropicFilteringLevel = HEADSET ? 4 : 8;
    t.wrapU = t.wrapV = wrap ? Texture.WRAP_ADDRESSMODE : Texture.CLAMP_ADDRESSMODE;
    return t;
  };
  const textures = { earth: tex('tex/earth.webp'), earthN: tex('tex/earth_n.webp'), near: tex('land/near.webp', false), far: tex('land/far.webp', false), plants: tex('tex/plants.webp', false) };

  const shadow = new RenderTargetTexture('shadow', 2048, scene, { generateMipMaps: false, type: Constants.TEXTURETYPE_UNSIGNED_BYTE, samplingMode: Texture.NEAREST_SAMPLINGMODE, generateDepthBuffer: true });
  shadow.clearColor = { r: 1, g: 1, b: 1, a: 1 };
  shadow.wrapU = shadow.wrapV = Texture.CLAMP_ADDRESSMODE;
  shadow.renderList = [];
  shadow.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
  shadow.ignoreCameraViewport = true;
  scene.customRenderTargets.push(shadow);

  function make(kind) {
    const m = new ShaderMaterial(`site-${kind}`, scene, 'site', {
      attributes: ['position', 'normal', ...(kind === 'STONE' || kind === 'LEAF' ? ['uv', 'ao'] : kind === 'PLAIN' ? ['color'] : [])],
      uniforms: UNIFORMS, samplers: [...SAMPLERS[kind], 'shadowMap'],
      defines: [`#define ${kind}`, ...(HEADSET ? ['#define SIMPLE'] : [])],
    });
    m.setTexture('shadowMap', shadow);
    if (kind === 'LAND') for (const k of SAMPLERS.LAND) m.setTexture(k, textures[k]);
    if (kind === 'LEAF') {
      m.setTexture('map', textures.plants);
      m.backFaceCulling = false;
    }
    if (kind === 'STONE') m.setTexture('earth', textures.earth);
    if (kind === 'PLAIN') m.backFaceCulling = false;
    all.push(m);
    return m;
  }
  const depthOf = (leaf) => {
    const m = new ShaderMaterial(`depth${leaf ? '-leaf' : ''}`, scene, 'depth', { attributes: leaf ? ['position', 'uv'] : ['position'], uniforms: ['world', 'shadowVP'], samplers: leaf ? ['map'] : [], defines: leaf ? ['#define LEAF'] : [] });
    m.backFaceCulling = false;
    m.setMatrix('shadowVP', shadowVP);
    if (leaf) m.setTexture('map', textures.plants);
    return m;
  };
  const depth = depthOf(false), depthLeaf = depthOf(true);

  // ---- shadows: from the Sun, over the ground round the statues
  const CENTRE = new Vector3(13, 5, -6), WIDE = 44;
  const from = new Vector3(), view = new Matrix(), proj = new Matrix();
  const last = new Vector3(0, 0, 0);
  const sunV = new Vector3();
  function aimShadow(sun) {
    sunV.set(...sun);
    if (Vector3.Distance(sunV, last) < 0.004) return;
    last.copyFrom(sunV);
    sunV.scaleToRef(60, from).addInPlace(CENTRE);
    Matrix.LookAtLHToRef(from, CENTRE, new Vector3(0, 0, 1), view);
    Matrix.OrthoLHToRef(2 * WIDE, 2 * WIDE, 10, 100, proj, engine.isNDCHalfZRange);
    view.multiplyToRef(proj, shadowVP);
    for (const m of [...all, depth, depthLeaf]) m.setMatrix('shadowVP', shadowVP);
    shadow.resetRefreshCounter();
  }
  const v3 = (a) => new Vector3(a[0], a[1], a[2]);
  const held = { sunDir: v3([0, 1, 0]), sunLight: v3([0, 0, 0]), sky0: v3([0, 0, 0]), skyX: v3([0, 0, 0]), skyY: v3([0, 0, 0]), skyZ: v3([0, 0, 0]), skyUp: v3([0, 0, 0]), rim0: v3([0, 0, 0]), rimX: v3([0, 0, 0]), rimZ: v3([0, 0, 0]) };
  const eye = new Vector4(1, 0, 1, 0), bands = new Vector4(1, 0, 0, 0);
  let exposure = 0;
  return {
    make, textures, shadow,
    cast(mesh, leaf = false) { shadow.renderList.push(mesh); shadow.setMaterialForRendering(mesh, leaf ? depthLeaf : depth); },
    refresh() { last.set(0, 0, 0); },
    get exposure() { return exposure; },
    /** `light` has been measured; `e` is the eclipse now. The eye takes a moment to follow. */
    update(e, dt, { head, glasses, jump, bandStrength, bandAcross, bandAt }) {
      const want = exposureFor(light.bright);
      exposure = jump || !exposure ? want : Math.exp(Math.log(exposure) + (Math.log(want) - Math.log(exposure)) * (1 - Math.exp(-dt * 1.1)));
      aimShadow(e.sun);
      held.sunDir.set(...e.sun);
      held.sunLight.set(...light.sun);
      held.sky0.set(...light.sky[0]); held.skyX.set(...light.sky[1]); held.skyY.set(...light.sky[2]); held.skyZ.set(...light.sky[3]);
      held.skyUp.set(...light.up);
      held.rim0.set(...light.rim[0]); held.rimX.set(...light.rim[1]); held.rimZ.set(...light.rim[2]);
      eye.set(exposure, glasses, 0.3 + 1.9 * Math.sqrt(clamp(e.flux, 0, 1)), bandStrength);
      bands.set(bandAcross[0], bandAcross[1], bandAt, 0);
      for (const m of all) {
        for (const k in held) m.setVector3(k, held[k]);
        m.setVector3('cameraPosition', head);
        m.setVector4('eye', eye);
        m.setVector4('bands', bands);
      }
      return exposure;
    },
  };
}
