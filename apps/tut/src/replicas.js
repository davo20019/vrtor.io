// The measured replicas: the three couches, the two guardian statues and the chariots, built in Blender from Burton's
// photographs and the excavators' cards (assets-src/tut/couches, statues, chariots). They are modelled in room
// coordinates (x east, y up, glTF z = -north) and loaded under one root that turns glTF's frame into ours.
import { DracoDecoder, LoadAssetContainerAsync, PBRMaterial, ReflectionProbe, RenderTargetTexture } from '@babylonjs/core';
import { V } from './geo.js';
import { cavities, dusty } from './dust.js';

const BASE = import.meta.env.BASE_URL;
DracoDecoder.DefaultConfiguration = {
  wasmUrl: `${BASE}draco/draco_wasm_wrapper_gltf.js`,
  wasmBinaryUrl: `${BASE}draco/draco_decoder_gltf.wasm`,
  fallbackUrl: `${BASE}draco/draco_decoder_gltf.js`,
};

export const GROUPS = ['couches', 'statues', 'chariots', 'objects_west', 'objects_east'];

/** How much of the objects has arrived, 0 to 1 (by bytes, as the browser reports them). */
const got = {}, of = {};
export const replicaShare = () => {
  const t = GROUPS.reduce((a, g) => a + (of[g] ?? 1e6), 0);
  return GROUPS.reduce((a, g) => a + Math.min(got[g] ?? 0, of[g] ?? 1e6), 0) / t;
};

/** Loads every group; `done(group)` after each. Returns { meshes, materials }. */
export async function loadReplicas(scene, done = () => {}) {
  const meshes = [], materials = [];
  await Promise.all(GROUPS.map(async (g) => {
    const c = await LoadAssetContainerAsync(`${BASE}models/${g}.glb`, scene, {
      onProgress: (e) => { got[g] = e.loaded; if (e.lengthComputable) of[g] = e.total; },
    });
    of[g] = got[g] = Math.max(got[g] ?? 1, of[g] ?? 1);
    c.addAllToScene();
    const root = c.meshes.find((m) => m.name === '__root__');
    root.name = `replica-${g}`;
    root.rotationQuaternion = null; root.rotation.set(0, 0, 0); root.scaling.set(1, 1, -1);
    for (const m of c.meshes) {
      m.isPickable = false;
      if (m === root || !m.getTotalVertices()) continue;
      m.receiveShadows = true;
      cavities(m);
      meshes.push(m);
    }
    for (const t of c.transformNodes) t.computeWorldMatrix(true);
    root.computeWorldMatrix(true);
    for (const m of meshes) { m.computeWorldMatrix(true); m.freezeWorldMatrix(); m.doNotSyncBoundingInfo = true; }
    for (const mat of c.materials) {
      if (!(mat instanceof PBRMaterial)) continue;
      mat.maxSimultaneousLights = 4;
      tune(mat);
      materials.push(mat);
    }
    done(g);
  }));
  return { meshes, materials };
}

/** What Blender can't say in glTF: calcite lets light through; gold leaf is a metal however worn. */
function tune(mat) {
  const name = mat.name;
  if (name === 'calcite') {
    // Egyptian alabaster: a thumb's thickness glows amber with a lamp behind it.
    mat.subSurface.isTranslucencyEnabled = true;
    mat.subSurface.translucencyIntensity = 0.8;
    mat.subSurface.tintColor.set(1, 0.82, 0.55);
    mat.subSurface.tintColorAtDistance = 0.06;
    mat.subSurface.thickness = 0.03;
  }
  if (name === 'bronze') mat.metallic = 1;
  // Everything lay under thirty centuries of fine dust: colours a little greyed and nothing glossy.
  if (mat.metallic === 0 || /calcite|resin|ebony|wood|red|white|ivory|reed|linen|pottery|leopard|objects_|chariots_|couches_bed/.test(name)) {
    const c = mat.albedoColor, dust = 0.22;
    if (mat.albedoTexture) c.set(0.93, 0.91, 0.87);
    else c.set(c.r + (0.42 - c.r) * dust, c.g + (0.37 - c.g) * dust, c.b + (0.3 - c.b) * dust);
    mat.roughness = Math.max(mat.roughness ?? 0.5, /resin|ebony/.test(name) ? 0.45 : 0.62);
  }
  // Gold leaf over gesso, three thousand years old and dusty: pale, soft-edged highlights, a little of the white
  // ground showing through where it has rubbed.
  if (name === 'gilt') { mat.metallic = 0.88; mat.roughness = 0.46; mat.albedoColor.set(0.8, 0.62, 0.34); }
  if (name === 'gilt_dark') { mat.metallic = 0.85; mat.roughness = 0.58; }
  // Dust and wear (dust.js): gold rubs through to gesso and red bole, paint to the wood under it.
  const gold = /^gilt|couches_(cow|hippo|footpanel)|chariots_relief|statues_collar|bronze/.test(name);
  const pale = /white|gesso|ivory|calcite|linen|faience|objects_east_chest|footstool|leopard/.test(name);
  if (gold) dusty(mat, { top: 0.55, hollow: 0.85, wear: 0.55, metal: 1, wearColor: [0.5, 0.36, 0.24] });
  else if (/resin|ebony/.test(name)) dusty(mat, { top: 0.65, hollow: 0.7, wear: 0.25, wearColor: [0.09, 0.06, 0.04] });
  else if (pale) dusty(mat, { top: 0.35, hollow: 0.75, wear: 0.3, wearColor: [0.3, 0.21, 0.13] });
  else dusty(mat, { top: 0.55, hollow: 0.65, wear: 0.25, wearColor: [0.36, 0.26, 0.17] });
}

/**
 * The room seen from its middle, by Callender's lamps: what the gold reflects. Rendered once, when the lamps are
 * first on; its strength then follows the light in the room (scene.environmentIntensity), so by candle the gilding
 * catches only a glint of it.
 */
export function createRoomProbe(scene) {
  const probe = new ReflectionProbe('room-probe', 256, scene, true, true);
  probe.position = V(1.75, 1.25, 4.1);
  probe.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
  const cube = probe.cubeTexture;
  let wanted = false;
  const users = new Set();
  // A material can't sample the cube while the cube is being drawn: let go of it for the probe's own render.
  cube.onBeforeBindObservable.add(() => { for (const m of users) m.reflectionTexture = null; });
  cube.onAfterUnbindObservable.add(() => { for (const m of users) m.reflectionTexture = cube; });
  return {
    texture: cube,
    /** Materials that should reflect the room and take its bounce light. */
    use(mats) { for (const m of mats) { users.add(m); m.reflectionTexture = cube; m.environmentIntensity = 1; } },
    setMeshes(list) { probe.renderList.length = 0; probe.renderList.push(...list); },
    /** Re-render on the next frame (call while the room is lit as it should be reflected). */
    capture() { wanted = true; cube.resetRefreshCounter(); },
    get captured() { return wanted; },
  };
}
