// Hell Creek, at the end of the age of dinosaurs: warm, wet and green, with no grass anywhere. A clearing by a slow creek.
import { Color3, MeshBuilder, ShaderMaterial, Vector3 } from '@babylonjs/core';
import { BASE, model, tex } from './assets.js';
import { covered } from './plugins.js';
import { ORDER } from './headset.js';
import { createBase, createPerson, layGround, plant, plantMaterial } from './world.js';

export const SUN = [-0.87, 0.42, 0.06];

export function createCreek(scene, sway) {
  const base = createBase(scene, {
    name: 'creek', sky: 'sky_creek.webp', below: [0.62, 0.64, 0.5], sun: SUN, sunColor: [1, 0.80, 0.54], sunPower: 5.4,
    up: [0.66, 0.76, 0.86], down: [0.36, 0.32, 0.16], hemi: 0.95, fog: [0.70, 0.69, 0.54], fogDensity: 0.0098, exposure: 1.4, contrast: 1.12,
  });
  let ground = null, water = null, person = null, loaded = null;
  const load = () => (loaded ??= (async () => {
    const [m, rows] = await Promise.all([model(scene, 'creek'), fetch(`${BASE}models/creek.json`).then((r) => r.json())]);
    base.loadSky();
    m.root.parent = base.top;
    const nor = tex(scene, 'mud_forest_nor.webp');
    nor.uScale = nor.vScale = 50 / 2.4;
    const a = tex(scene, 'mud_forest.webp'), b = tex(scene, 'brown_mud_leaves_01.webp');
    ground = layGround(scene, m.meshes, 'creek', {
      a, b, nor, rough: 0.75, shine: 0.5, meanA: [0.209, 0.144, 0.074], meanB: [0.165, 0.119, 0.046], light: tex(scene, 'creek_light.webp', { wrap: false }), shade: tex(scene, 'creek_shade.webp', { wrap: false }), reach: 24, shadeReach: 9, sizeA: 2.4, sizeB: 4.2,
      mix: `float far = smoothstep(16.0, 34.0, length(w));
        float k = smoothstep(0.35, 0.75, gRough(w * 0.55) + 0.35 * (cb.g - cb.r) * 6.0);
        vec3 moss = cb * vec3(0.62, 0.8, 0.5);
        surfaceAlbedo = mix(ca * 1.25, moss, k * 0.75);
        surfaceAlbedo = mix(surfaceAlbedo, vec3(0.035, 0.045, 0.016), far * 0.8);
        float wet = smoothstep(0.05, -0.25, vPositionW.y);
        surfaceAlbedo *= 1.0 - 0.55 * wet;`,
    });
    const leaf = plantMaterial(scene, 'creek-plants', 'creek_plants.webp', sway, 0.03);
    for (const [n, list] of Object.entries(rows)) {
      const mesh = m.meshes[n];
      const lo = m.meshes[`${n}_lo`];
      for (const one of lo ? [mesh, lo] : [mesh]) {
        one.material = leaf;
        covered(one);
      }
      plant(mesh, list, lo);
    }
    // the creek: dark still water with the sky in it
    water = MeshBuilder.CreateGround('creek-water', { width: 150, height: 150 }, scene);
    water.position.y = -0.3;
    water.parent = base.top;
    water.isPickable = false;
    water.alphaIndex = ORDER.water;
    const wm = new ShaderMaterial('creek-water', scene, {
      vertexSource: 'precision highp float; attribute vec3 position; uniform mat4 world; uniform mat4 viewProjection; varying vec3 p; void main() { vec4 w = world * vec4(position, 1.0); p = w.xyz; gl_Position = viewProjection * w; }',
      fragmentSource: `precision highp float; varying vec3 p; uniform vec3 eye; uniform float t; uniform sampler2D sky; uniform float turn; uniform vec3 fog;
        void main() {
          vec3 v = normalize(p - eye); float d = length(p - eye);
          vec3 n = vec3(0.0, 1.0, 0.0);
          if (d < 40.0) {    // too fine to see further off
            float r = 0.035 / (1.0 + d * 0.06) * smoothstep(40.0, 28.0, d);
            n = normalize(vec3(r * (sin(p.x * 3.1 + t * 0.9 + sin(p.z * 1.7)) + 0.6 * sin(p.z * 6.3 - t * 1.1)), 1.0, r * (sin(p.z * 2.7 - t * 0.7 + sin(p.x * 2.1)) + 0.6 * sin(p.x * 5.7 + t))));
          }
          vec3 q = reflect(v, n); q.y = abs(q.y);
          float f = 0.03 + 0.97 * pow(1.0 - max(0.0, dot(-v, n)), 5.0);
          float az = atan(q.x, q.z), el = acos(clamp(q.y, 0.0, 1.0)) / 1.5707963;
          vec3 s = textureLod(sky, vec2(fract(az / 6.2831853 + 0.5 + turn), min(el, 0.99)), 3.0).rgb;
          // trees stand in the low part of the reflection
          float trees = smoothstep(0.36, 0.16, q.y + 0.07 * sin(az * 23.0) + 0.05 * sin(az * 57.0));
          s = mix(s, vec3(0.10, 0.13, 0.06), trees * 0.9);
          vec3 c = mix(vec3(0.075, 0.07, 0.038), s, clamp(f * 1.6, 0.0, 1.0));
          c = mix(fog, c, exp(-pow(d * 0.0105, 2.0)));
          gl_FragColor = vec4(c, 1.0);
        }`,
    }, { attributes: ['position'], uniforms: ['world', 'viewProjection', 'eye', 't', 'turn', 'fog'], samplers: ['sky'] });
    wm.setTexture('sky', tex(scene, 'sky_creek.webp'));
    wm.setFloat('turn', -Math.atan2(base.sunDir.x, base.sunDir.z) / (2 * Math.PI));
    wm.setColor3('fog', new Color3(0.66, 0.69, 0.6));
    water.material = wm;
    person = createPerson(scene, base.top, [-1.8, -2.4]);
  })());
  const eye = new Vector3();
  return {
    ...base, load,
    update(dt, head, beast, showPerson) {
      if (!ground) return;
      ground.shadow.z = beast.top.position.z;
      ground.shadow.skin = Math.min(1, beast.skinNow);
      ground.shadow.walk += ((beast.life?.walking ? 1 : 0) - ground.shadow.walk) * Math.min(1, dt * 2.5);
      eye.copyFrom(head);
      water.material.setVector3('eye', eye);
      water.material.setFloat('t', sway.t);
      person.setEnabled(showPerson);
    },
  };
}
