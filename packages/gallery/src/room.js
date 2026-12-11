// A room built and lit in Blender (assets-src/art/rooms.py): its walls, floor and vaults carry a baked lightmap (the
// light that reaches every point, bounces included), so they are drawn unlit: colour times light. What isn't in the
// lightmap (frames, rails) is drawn with the scene's lights and the room's reflection.
//
// In the app: x right, y up, z into the wall the work is on; you stand at -z.
import { Color3, LoadAssetContainerAsync, Texture, TransformNode } from '@babylonjs/core';
import { MirrorOnly } from './plugins.js';

/**
 * Loads `room.glb` and its lightmap. Returns { root, baked, floors, props, find(name), setLight(k), otherLight(url, scale) }: `baked` are the
 * lightmapped meshes, `floors` the ones you can walk on, `props` the rest; setLight scales the baked light (1 as baked);
 * otherLight loads a second bake and returns use(on), which swaps the two.
 */
export async function loadRoom(scene, url, lightUrl, meta, onProgress) {
  // Its light is fetched alongside, and waited for: without it nothing lightmapped is drawn at all.
  let light;
  const lit = new Promise((resolve) => { light = new Texture(lightUrl, scene, { invertY: false, gammaSpace: true, onLoad: resolve, onError: resolve }); });
  const container = await LoadAssetContainerAsync(url, scene, { pluginOptions: { gltf: { onProgress } } });
  container.addAllToScene();
  // The loader turns glTF into Babylon's left-handed frame facing the other way: half a turn, and it's as built.
  const root = new TransformNode('room', scene);
  root.rotation.y = Math.PI;
  for (const r of container.rootNodes) r.parent = root;
  root.computeWorldMatrix(true);

  scene.ambientColor = Color3.White(); // only materials that ask for it (ambientColor) answer
  light.coordinatesIndex = 1;
  light.level = meta.lightScale;
  const baked = [], floors = [], props = [];
  const done = new Set();
  for (const mesh of container.meshes) {
    if (!mesh.getTotalVertices()) continue;
    mesh.isPickable = false;
    const mat = mesh.material;
    if (!mat?.name.startsWith('bk_')) { props.push(mesh); continue; }
    baked.push(mesh);
    mesh.cardStops = true; // the card hangs before it (card.js), though nothing points at it
    if (mat.name.startsWith('bk_floor')) { floors.push(mesh); mesh.isPickable = true; }
    mesh.freezeWorldMatrix();
    if (done.has(mat)) continue;
    done.add(mat);
    // Its colour, lit by nothing but the lightmap: drawn as ambient light, which the lightmap then scales.
    mat.ambientColor = Color3.White();
    new MirrorOnly(mat);
    mat.directIntensity = 0;
    mat.lightmapTexture = light;
    mat.useLightmapAsShadowmap = true;
    mat.maxSimultaneousLights = 0;
    mat.metallic = 0;
    // The floors shine a little; walls don't, and cost less without their reflection.
    if (!mat.name.startsWith('bk_floor')) { mat.metallicF0Factor = 0; mat.environmentIntensity = 0; }
    if (mat.albedoTexture) mat.albedoTexture.anisotropicFilteringLevel = 8;
    if (mat.bumpTexture) mat.bumpTexture.anisotropicFilteringLevel = 8;
  }
  await lit;
  return {
    root, baked, floors, props,
    find: (name) => container.meshes.filter((m) => m.name === name || m.name.startsWith(`${name}_primitive`) || m.parent?.name === name),
    setLight(k) { light.level = meta.lightScale * k; },
    async otherLight(url2, scale) {
      const other = await new Promise((resolve, reject) => {
        const t = new Texture(url2, scene, { invertY: false, gammaSpace: true, onLoad: () => resolve(t), onError: (_, e) => reject(e ?? new Error(url2)) });
      });
      other.coordinatesIndex = 1;
      other.level = scale;
      return (on) => { for (const m of done) m.lightmapTexture = on ? other : light; };
    },
  };
}
