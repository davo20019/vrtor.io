// The mammoth steppe in the last Ice Age: dry grass to the horizon, dwarf shrubs, low hills with snow, hard clear light.
import { Color3, DynamicTexture, Mesh, MeshBuilder, PBRMaterial, StandardMaterial } from '@babylonjs/core';
import { BASE, model, tex } from './assets.js';
import { covered } from './plugins.js';
import { ORDER } from './headset.js';
import { bladeSides, createBase, createPerson, layGround, plant, plantMaterial } from './world.js';

export const SUN = [-0.87, 0.36, 0.10];

/** Breath in the cold: soft puffs from the mouth, under the trunk. */
function createBreath(scene, at) {
  const t = new DynamicTexture('breath', 128, scene, true);
  const c = t.getContext(), g = c.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.4)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.clearRect(0, 0, 128, 128);
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  t.update();
  t.hasAlpha = true;
  const puffs = [0, 1, 2, 3].map((i) => {
    const p = MeshBuilder.CreatePlane('puff', { size: 1 }, scene);
    const m = new StandardMaterial('puff', scene);
    m.disableLighting = true;
    m.emissiveColor = new Color3(0.86, 0.9, 0.95);
    m.opacityTexture = t;
    m.backFaceCulling = false;
    m.disableDepthWrite = true;
    p.material = m;
    p.billboardMode = Mesh.BILLBOARDMODE_ALL;
    p.isPickable = false;
    p.parent = at.node;
    return { p, o: i * 0.16, x: (i % 2 ? 1 : -1) * 0.05 };
  });
  let t0 = 0;
  return (dt, on) => {
    t0 += dt;
    for (const q of puffs) {
      const u = ((t0 / 6) % 1) * 2.4 - q.o;
      const show = on && u > 0 && u < 1;
      q.p.setEnabled(show);
      if (!show) continue;
      q.p.position.set(at.x + q.x * (1 + u * 4), at.y - 0.1 - 0.25 * u + 0.25 * u * u, at.z + 0.12 + 0.75 * u);
      q.p.scaling.setAll(0.18 + 0.75 * u);
      q.p.visibility = 0.2 * Math.sin(Math.PI * u ** 0.5) * (1 - u);
    }
  };
}

export function createSteppe(scene, sway) {
  const base = createBase(scene, {
    name: 'steppe', sky: 'sky_steppe.webp', below: [0.62, 0.68, 0.74], sun: SUN, sunColor: [1, 0.9, 0.74], sunPower: 5.6,
    up: [0.62, 0.74, 0.95], down: [0.50, 0.42, 0.30], hemi: 1.25, fog: [0.60, 0.68, 0.77], fogDensity: 0.00036, exposure: 1.0, contrast: 1.12,
  });
  let ground = null, person = null, breath = null, loaded = null;
  const load = () => (loaded ??= (async () => {
    const [m, rows] = await Promise.all([model(scene, 'steppe'), fetch(`${BASE}models/steppe.json`).then((r) => r.json())]);
    base.loadSky();
    m.root.parent = base.top;
    const nor = tex(scene, 'withered_grass_nor.webp');
    nor.uScale = nor.vScale = 50 / 2.2;
    ground = layGround(scene, m.meshes, 'steppe', {
      nor, rough: 0.9, shine: 0.3, meanA: [0.676, 0.58, 0.476], meanB: [0.297, 0.297, 0.354],
      a: tex(scene, 'withered_grass.webp'), b: tex(scene, 'snow_field_aerial.webp'), light: tex(scene, 'steppe_light.webp', { wrap: false }), shade: tex(scene, 'steppe_shade.webp', { wrap: false }),
      reach: 24, shadeReach: 9, sizeA: 2.2, sizeB: 9,
      mix: `vec3 straw = ca * vec3(0.98, 0.82, 0.56);
        float far = length(w);
        vec3 plain = mix(vec3(0.40, 0.31, 0.17), vec3(0.30, 0.25, 0.16), gRough(w * 0.03));
        straw = mix(straw, plain, smoothstep(40.0, 110.0, far));
        float n = gRough(w * 0.31) * 0.6 + gRough(w.yx * 0.83 + 3.0) * 0.3 + gRough(w * 2.7) * 0.1;
        float snow = smoothstep(0.70, 0.76, n) * smoothstep(5.0, 9.0, far);
        surfaceAlbedo = mix(straw, vec3(0.80, 0.83, 0.87) * (0.8 + 0.3 * cb.g), snow);`,
    });
    const h = new PBRMaterial('hills', scene);
    h.metallic = 0;
    h.roughness = 1;
    h.specularIntensity = 0;
    h.maxSimultaneousLights = 2;
    m.meshes.hills.material = h;
    m.meshes.hills.useVertexColors = true;
    m.meshes.hills.alphaIndex = ORDER.water;
    m.meshes.hills.freezeWorldMatrix();
    const leaf = plantMaterial(scene, 'steppe-plants', 'steppe_plants.webp', sway, 0.12, true);
    for (const [n, list] of Object.entries(rows)) {
      const mesh = m.meshes[n];
      const lo = m.meshes[`${n}_lo`];
      for (const one of lo ? [mesh, lo] : [mesh]) {
        one.material = leaf;
        bladeSides(one);
        covered(one);
      }
      plant(mesh, list, lo);
    }
    person = createPerson(scene, base.top, [-1.9, -3.0]);
  })());
  return {
    ...base, load,
    update(dt, head, beast, showPerson) {
      if (!ground) return;
      ground.shadow.z = beast.top.position.z;
      ground.shadow.skin = Math.min(1, beast.skinNow);
      ground.shadow.walk += ((beast.life?.walking ? 1 : 0) - ground.shadow.walk) * Math.min(1, dt * 2.5);
      person.setEnabled(showPerson);
      if (beast.dressed) {
        breath ??= createBreath(scene, { node: beast.top, x: -0.05, y: 2.2, z: 1.35 });
        breath(dt, beast.skinNow >= 1);
      }
    },
  };
}
