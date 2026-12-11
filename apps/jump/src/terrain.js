// Interlaken from swisstopo open data (scripts/prepare-jump-interlaken.py): five nested squares
// centred on the landing, from 256 km across down to 1 km, each sharper than the one around it.
// Every square has a hole where the next finer one sits; the prep script bends each square's
// edge onto its outer neighbour, so they meet without cracks.
//
// What the photos can't show is added as they're drawn: the air in between (air.js), the clouds' shadows and your own
// canopy's, the sun on the lakes, and, close to, the grain of grass and gravel the photo's 24 cm pixels blur together.
import { DynamicTexture, Effect, Mesh, ShaderMaterial, Texture, Vector4, VertexData } from '@babylonjs/core';
import { AIR_UNIFORMS, SOFT, bindAir } from './air.js';
import { SHADE_EXTENT } from './clouds.js';

const BASE = import.meta.env.BASE_URL;

async function load(path, kind) {
  const r = await fetch(`${BASE}terrain/${path}`);
  if (!r.ok) throw new Error(`Terrain file ${path} could not load.`);
  return kind === 'json' ? r.json() : r.arrayBuffer();
}

export async function buildTerrain(scene, onProgress) {
  const meta = await load('interlaken.json', 'json');
  const levels = meta.levels;
  let loaded = 0;
  const heights = await Promise.all(levels.map(async (level) => {
    const buffer = await load(level.heights);
    if (buffer.byteLength !== level.size ** 2 * 4) throw new Error(`Terrain ${level.name} is incomplete.`);
    onProgress?.(++loaded / levels.length);
    return new Float32Array(buffer);
  }));
  const anisotropy = Math.min(8, scene.getEngine().getCaps().maxAnisotropy || 1);
  /** Each square's aerial photo, by level name (the buildings' roofs use them too). */
  const textures = {};

  const grain = grainTexture(scene);
  /** Your canopy's shadow: where (x, z), the way it faces (sin, cos); how far off it falls (m), how strong. */
  const shadow = { at: new Vector4(0, 0, 0, 1), look: new Vector4(0, 0, 0, 0) };
  const clock = { time: 0 };
  const materials = [];
  const meshes = levels.flatMap((level, i) => {
    const inner = levels[i + 1];
    const texture = new Texture(`${BASE}terrain/${level.texture}`, scene, false, false, Texture.TRILINEAR_SAMPLINGMODE);
    texture.wrapU = texture.wrapV = Texture.CLAMP_ADDRESSMODE;
    texture.anisotropicFilteringLevel = anisotropy;
    textures[level.name] = texture;
    const mat = new ShaderMaterial(`terrain-${level.name}`, scene, { vertex: 'jumpTerrain', fragment: 'jumpTerrain' }, {
      attributes: ['position', 'uv'],
      uniforms: ['viewProjection', 'shadowAt', 'shadowLook', 'time', ...AIR_UNIFORMS],
      samplers: ['photo', 'grain', 'shade'],
      // Only the near squares are ever close enough to show their grain, or lakes' glitter.
      defines: [...(i >= 3 ? ['#define CLOSE'] : []), ...(i >= 1 ? ['#define LAKES'] : [])],
    });
    mat.backFaceCulling = false;
    mat.setTexture('photo', texture);
    mat.setTexture('grain', grain);
    bindAir(mat, scene, (effect) => {
      effect.setVector4('shadowAt', shadow.at);
      effect.setVector4('shadowLook', shadow.look);
      effect.setFloat('time', clock.time);
    });
    materials.push(mat);
    // In sixteen pieces, so the ones behind you aren't drawn.
    return gridMeshes(scene, level, heights[i], inner ? inner.extent / 2 : 0).map((mesh) => {
      mesh.material = mat;
      mesh.isPickable = false;
      mesh.renderingGroupId = 1;
      mesh.freezeWorldMatrix();
      return mesh;
    });
  });

  /** Height above the landing (m) of the ground at local east/north, from the finest square that covers it. */
  function groundAt(x, z) {
    for (let i = levels.length - 1; i >= 0; i--) {
      const { extent, size } = levels[i];
      if (Math.abs(x) > extent / 2 || Math.abs(z) > extent / 2) continue;
      const u = (x / extent + 0.5) * (size - 1);
      const v = (z / extent + 0.5) * (size - 1);
      const a = Math.min(size - 2, Math.floor(u));
      const b = Math.min(size - 2, Math.floor(v));
      const tu = u - a;
      const tv = v - b;
      const h = (r, c) => heights[i][r * size + c];
      return (h(b, a) * (1 - tu) + h(b, a + 1) * tu) * (1 - tv) + (h(b + 1, a) * (1 - tu) + h(b + 1, a + 1) * tu) * tv;
    }
    return 0;
  }

  return {
    meshes, groundAt, meta, textures, shadow, clock,
    /** The clouds' shadows (clouds.js). */
    setShade: (texture) => materials.forEach((m) => m.setTexture('shade', texture)),
  };
}

/** The grid of heights (rows south to north) in 4 x 4 pieces, without the cells inside `hole` (half-width, m). */
function gridMeshes(scene, level, heights, hole) {
  const { extent, size } = level;
  const n = size - 1;
  const PIECES = 4;
  const step = n / PIECES;
  const meshes = [];
  for (let pr = 0; pr < PIECES; pr++) {
    for (let pc = 0; pc < PIECES; pc++) {
      const w = step + 1;
      const positions = new Float32Array(w * w * 3);
      const uvs = new Float32Array(w * w * 2);
      for (let r = 0; r < w; r++) {
        for (let c = 0; c < w; c++) {
          const row = pr * step + r, col = pc * step + c, k = r * w + c;
          positions[k * 3] = (col / n - 0.5) * extent;
          positions[k * 3 + 1] = heights[row * size + col];
          positions[k * 3 + 2] = (row / n - 0.5) * extent;
          // The texture has north at the top, and KTX2 textures aren't flipped on upload.
          uvs[k * 2] = col / n;
          uvs[k * 2 + 1] = 1 - row / n;
        }
      }
      const indices = [];
      for (let r = 0; r < step; r++) {
        for (let c = 0; c < step; c++) {
          const x = ((pc * step + c + 0.5) / n - 0.5) * extent;
          const z = ((pr * step + r + 0.5) / n - 0.5) * extent;
          if (Math.abs(x) < hole && Math.abs(z) < hole) continue;
          const a = r * w + c, b = a + 1, d = a + w;
          indices.push(a, b, d, b, d + 1, d);
        }
      }
      if (!indices.length) continue;
      const data = new VertexData();
      data.positions = positions;
      data.indices = w * w > 65535 ? new Uint32Array(indices) : new Uint16Array(indices);
      data.uvs = uvs;
      const mesh = new Mesh(`terrain-${level.name}-${pr}${pc}`, scene);
      data.applyToMesh(mesh);
      meshes.push(mesh);
    }
  }
  return meshes;
}

/** Blades and stalks from above, in grey (half is no change), repeating. */
function grainTexture(scene) {
  const n = 512;
  const tex = new DynamicTexture('grain', { width: n, height: n }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = '#6a6a6a';
  ctx.fillRect(0, 0, n, n);
  ctx.lineCap = 'round';
  for (let i = 0; i < 16000; i++) {
    const x = Math.random() * n, y = Math.random() * n, a = Math.random() * 6.283, l = 4 + Math.random() * 7;
    const v = Math.round(60 + 105 * (i / 16000) + Math.random() * 40);
    ctx.strokeStyle = `rgba(${v},${v},${v},0.75)`;
    ctx.lineWidth = 1 + Math.random() * 1.6;
    // Drawn again across the edges, so it repeats without a seam.
    for (const ox of x < 24 ? [0, n] : x > n - 24 ? [0, -n] : [0]) {
      for (const oy of y < 24 ? [0, n] : y > n - 24 ? [0, -n] : [0]) {
        ctx.beginPath();
        ctx.moveTo(x + ox, y + oy);
        ctx.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l);
        ctx.stroke();
      }
    }
  }
  tex.update(true);
  tex.wrapU = tex.wrapV = Texture.WRAP_ADDRESSMODE;
  tex.anisotropicFilteringLevel = 8;
  return tex;
}

Effect.ShadersStore.jumpTerrainVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 viewProjection;
varying vec3 vPos;
varying vec2 vUv;
varying float vFragmentDepth;
void main() {
  vPos = position;
  vUv = uv;
  gl_Position = viewProjection * vec4(position, 1.0);
  vFragmentDepth = 1.0 + gl_Position.w;
}`;

Effect.ShadersStore.jumpTerrainFragmentShader = `
#extension GL_EXT_frag_depth : enable
precision highp float;
#include<jumpAir>
uniform float logDepth;
uniform float time;
uniform vec4 shadowAt;
uniform vec4 shadowLook;
uniform sampler2D photo;
uniform sampler2D grain;
uniform sampler2D shade;
varying vec3 vPos;
varying vec2 vUv;
varying float vFragmentDepth;
void main() {
  vec3 color = texture2D(photo, vUv, ${SOFT}).rgb;
  vec3 toEye = eye - vPos;
  float d = length(toEye);
  // The woods in the photos are almost black from the air: opened up a little, as the eye does.
  color = mix(color, sqrt(max(color, 0.0)), 0.16);

#ifdef LAKES
  // Lakes and rivers: level, low, and turquoise. They mirror the sky at a slant and glitter under the sun.
  float water = smoothstep(0.10, 0.22, min(color.g, color.b) - color.r) * (1.0 - smoothstep(14.0, 40.0, vPos.y));
  if (water > 0.01) {
    vec3 look = toEye / d;
    float fine = 1.0 - smoothstep(300.0, 2500.0, d);
    vec2 w = vec2(sin(vPos.x * 0.21 + vPos.z * 0.13 + time * 0.9) + sin(vPos.x * 0.37 - vPos.z * 0.29 - time * 1.3),
                  sin(vPos.z * 0.23 - vPos.x * 0.11 + time * 1.1) + sin(vPos.z * 0.41 + vPos.x * 0.27 + time * 1.5)) * 0.012 * fine;
    vec3 n = normalize(vec3(w.x, 1.0, w.y));
    float f = 0.02 + 0.98 * pow(1.0 - max(dot(look, n), 0.0), 5.0);
    float s = max(dot(reflect(-look, n), sunDir), 0.0);
    color = mix(color, airGlow(-look), water * f * 0.8);
    color += vec3(1.0, 0.96, 0.86) * water * (0.16 * pow(s, 14.0) + 0.5 * pow(s, 160.0));
  }
#endif

  // The sunlight a cloud keeps off the ground; what's left is the sky's, bluer.
  vec2 cu = vec2(vPos.x / ${SHADE_EXTENT}.0 + 0.5, vPos.z / ${SHADE_EXTENT}.0 + 0.5);
  float clouded = min(texture2D(shade, cu).r, 1.0);
  color *= mix(vec3(1.0), vec3(0.56, 0.60, 0.68), clouded);

#ifdef CLOSE
  if (d < 420.0) {
    float green = smoothstep(0.0, 0.10, color.g - max(color.r, color.b));
    float g1 = texture2D(grain, vPos.xz * 0.67).r - 0.46;
    float g2 = texture2D(grain, vPos.zx * 0.117 + 0.37).r - 0.46;
    float near = 1.0 - smoothstep(6.0, 60.0, d);
    float mid = 1.0 - smoothstep(60.0, 420.0, d);
    color *= 1.0 + mix(0.5, 1.15, green) * near * g1 + mix(0.35, 0.6, green) * mid * g2;
    // Some blades catch the sun, some are dry.
    color += vec3(0.07, 0.055, 0.0) * green * near * g2;
  }
#endif

  // Your canopy's shadow, blurred at its edges by the sun's width over the distance it falls.
  if (shadowLook.y > 0.0) {
    vec2 q = vPos.xz - shadowAt.xy;
    float across = q.x * shadowAt.w - q.y * shadowAt.z;
    float along = q.x * shadowAt.z + q.y * shadowAt.w;
    float w = 0.15 + shadowLook.x * 0.0047;
    float s = (1.0 - smoothstep(3.6 - w, 3.6 + w, abs(across))) * (1.0 - smoothstep(1.35 - w, 1.35 + w, abs(along + 0.03 * across * across)));
    color *= 1.0 - 0.5 * s * shadowLook.y * (1.0 - clouded);
  }
  gl_FragColor = vec4(throughAir(color, vPos), 1.0);
  gl_FragDepthEXT = log2(vFragmentDepth) * logDepth * 0.5;
}`;
