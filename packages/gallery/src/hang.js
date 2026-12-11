// A painting in its room: the baked room round it, the lamps that light the paint itself (so its relief answers to
// them), and the light from the side that shows the relief.
import { Color3, Mesh, MeshBuilder, PBRMaterial, SpotLight, Vector3, VertexData } from '@babylonjs/core';
import { createPainting } from './paint.js';
import { loadRoom } from './room.js';

const V = (a) => new Vector3(...a);

/** A lamp that throws `k` times full light (k = 1 shows the photograph as it is) on `at`. */
export function lamp(scene, { pos, at, k, angle = 60, exponent = 1, color = '#fff6ea' }) {
  const d = V(at).subtract(V(pos));
  const l = new SpotLight('lamp', V(pos), d.normalizeToNew(), (angle * Math.PI) / 180, exponent, scene);
  l.full = k * Math.PI * d.lengthSquared();
  l.intensity = l.full;
  l.diffuse = Color3.FromHexString(color).toLinearSpace();
  l.specular = l.diffuse;
  return l;
}

/**
 * opts: {
 *   gain: the baked light, scaled (chosen so the wall looks as it does in photographs),
 *   painting: createPainting's options, plus at [x, y, z] (its middle) and tilt (rad),
 *   lamps: [lamp options], rake: lamp options, dim: what is left of the room's light with it on,
 *   reflectAt: [x, y, z], shine: the reflection's strength, coat: false | ...
 * }
 */
export async function hang(x, opts) {
  const { scene, base } = x;
  const meta = await (await fetch(`${base}models/room.json?v=${opts.v ?? 1}`)).json();
  const room = await loadRoom(scene, `${base}models/room.glb?v=${opts.v ?? 1}`, `${base}models/light.jpg?v=${opts.v ?? 1}`,
    { lightScale: meta.max * opts.gain }, x.progress('Building the room'));
  const painting = createPainting(scene, { base: `${base}scan/`, v: opts.v ?? '1', ...opts.painting });
  painting.root.position = V(opts.painting.at);
  if (opts.painting.tilt) painting.root.rotation.x = opts.painting.tilt;
  x.say('Loading the painting');
  await painting.loadStart();

  const lit = [...painting.tiles.map((t) => t.mesh), ...room.props.filter((m) => !m.material.name.startsWith('em_'))];
  const lamps = opts.lamps.map((o) => lamp(scene, o));
  for (const l of lamps) l.includedOnlyMeshes = lit;
  let rake = null, raking = false;
  if (opts.rake) {
    rake = lamp(scene, opts.rake);
    rake.includedOnlyMeshes = lit;
    rake.setEnabled(false);
  }
  await x.reflect(V(opts.reflectAt), [...room.baked, ...room.props.filter((m) => m.material.name.startsWith('em_'))], opts.shine ?? 1);
  // The probe has been drawn: the shine of the walls' own light must not light the paint twice over.
  for (const t of painting.tiles) t.mat.environmentIntensity = opts.paintShine ?? 0.25;

  const dim = opts.dim ?? 0.22;
  function setRaking(on) {
    raking = on;
    rake.setEnabled(on);
    room.setLight(on ? dim : 1);
    for (const l of lamps) l.intensity = l.full * (on ? dim * 0.5 : 1);
    scene.environmentIntensity = (opts.shine ?? 1) * (on ? dim : 1);
  }
  const rakeTool = rake && {
    id: 'light',
    label: () => (raking ? 'Gallery light' : 'Light from the side'),
    on: () => raking,
    run: () => { setRaking(!raking); if (raking) x.show('light'); else x.render(); },
  };
  return { room, painting, lit, lamps, meta, rakeTool, setRaking, get raking() { return raking; } };
}

/** A platform to stand on up in the air, for a view no visitor gets: hidden until it's used. */
export function createPlatform(scene, { at, r = 0.75 }) {
  const root = new Mesh('platform', scene);
  root.position = V(at);
  const mat = new PBRMaterial('platform', scene);
  mat.unlit = true;
  mat.albedoColor = Color3.FromHexString('#2b2622').toLinearSpace();
  const rim = new PBRMaterial('platform-rim', scene);
  rim.unlit = true;
  rim.albedoColor = Color3.FromHexString('#8a6a36').toLinearSpace();
  const deck = MeshBuilder.CreateCylinder('platform-deck', { diameter: 2 * r, height: 0.04, tessellation: 48 }, scene);
  deck.position.y = -0.02;
  deck.material = mat;
  const ring = MeshBuilder.CreateTorus('platform-rim', { diameter: 2 * r, thickness: 0.03, tessellation: 48 }, scene);
  ring.material = rim;
  const rail = MeshBuilder.CreateTorus('platform-rail', { diameter: 2 * r, thickness: 0.025, tessellation: 48 }, scene);
  rail.position.y = 0.95;
  rail.material = rim;
  for (const m of [deck, ring, rail]) { m.parent = root; m.isPickable = false; }
  root.setEnabled(false);
  return root;
}

/** A flat sheet, w x h, its picture on the face towards -z (or +z with back: true). */
export function sheet(scene, name, w, h, { back = false, z = 0 } = {}) {
  const m = new Mesh(name, scene);
  const vd = new VertexData();
  const s = back ? -1 : 1;
  vd.positions = [-s * w / 2, -h / 2, z, s * w / 2, -h / 2, z, s * w / 2, h / 2, z, -s * w / 2, h / 2, z];
  vd.normals = [0, 0, -s, 0, 0, -s, 0, 0, -s, 0, 0, -s];
  vd.uvs = [0, 0, 1, 0, 1, 1, 0, 1];
  vd.indices = [0, 1, 2, 0, 2, 3];
  vd.applyToMesh(m);
  return m;
}
