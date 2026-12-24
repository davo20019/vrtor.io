// The scene: the valley in the afternoon sun, the tomb, its contents, and which lights reach where. Lights are kept to
// their own rooms (includedOnlyMeshes), so the sky never leaks through rock: the Antechamber is lit only by what
// comes through the hole or what is carried in.
import {
  Color3, Color4, DirectionalLight, HemisphericLight, ImageProcessingConfiguration, Mesh, MeshBuilder, PBRMaterial, PointLight, Scene, ShadowGenerator, StandardMaterial, Texture, VertexBuffer, VertexData,
} from '@babylonjs/core';
import { boulder, dice, scatter, stonesUrl } from '@vrtor/nature';
import { V, fbm } from './geo.js';
import { buildTomb } from './tomb.js';
import { buildFurniture } from './furniture.js';
import { createMaterials } from './mats.js';
import { createCandle, createDust, createLamps, createRoomLight, createTorch } from './light.js';
import { buildFloors } from './walk.js';
import { createRoomProbe, loadReplicas } from './replicas.js';
import { valley } from './valley.js';
import { AXIS_Z, BLOCK13, BREACH, GATE_B, GROUND, ROOM, STAIR, SUN } from './plan.js';

export async function buildWorld(engine) {
  const scene = new Scene(engine);
  scene.skipPointerMovePicking = true;
  scene.clearColor = new Color4(0, 0, 0, 1);
  const ip = scene.imageProcessingConfiguration;
  ip.toneMappingEnabled = true; ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES; ip.exposure = 1;
  scene.fogMode = Scene.FOGMODE_EXP2; scene.fogDensity = 0.0012; scene.fogColor = Color3.FromHexString('#e8dcc4');

  const mats = createMaterials(scene);
  const tomb = buildTomb(scene, mats);
  const furniture = buildFurniture(scene, mats);
  const land = buildValley(scene, mats);
  const stones = strewStones(scene);
  const sky = buildSky(scene);

  // ---- Who is lit by what.
  const t = tomb.meshes;
  const outside = [t.rockOut, t.step, t.stepRepaired, tomb.ground, tomb.block4, tomb.lintel4, land, ...stones].filter(Boolean);
  const passage = [t.passRock, t.jamb, tomb.grille, ...tomb.fill, tomb.block13.meshes[0], tomb.lintel4, tomb.block4, t.step, t.stepRepaired, t.rockOut].filter(Boolean);
  const room = [t.rock, t.plaster, tomb.door28, tomb.lintel, ...tomb.annexe, ...furniture.meshes, tomb.block13.meshes[1], tomb.block13.meshes[2]].filter(Boolean);

  const toSun = V(Math.sin(SUN.az) * Math.cos(SUN.alt), Math.sin(SUN.alt), Math.cos(SUN.az) * Math.cos(SUN.alt));
  const sun = new DirectionalLight('sun', toSun.scale(-1), scene);
  sun.position = V(16, GROUND, AXIS_Z).add(toSun.scale(30));
  sun.intensity = 4.2; sun.diffuse = Color3.FromHexString('#fff1da'); sun.specular = Color3.FromHexString('#fff1da');
  sun.includedOnlyMeshes = outside;
  sun.autoUpdateExtends = false;
  sun.orthoLeft = -9; sun.orthoRight = 9; sun.orthoTop = 9; sun.orthoBottom = -9; sun.shadowMinZ = 1; sun.shadowMaxZ = 70;
  const sunShadow = new ShadowGenerator(2048, sun);
  sunShadow.usePercentageCloserFiltering = true; sunShadow.filteringQuality = ShadowGenerator.QUALITY_LOW;
  sunShadow.bias = 0.0015; sunShadow.normalBias = 0.02;
  for (const m of [t.rockOut, t.step, t.stepRepaired, tomb.ground, tomb.lintel4]) if (m) { sunShadow.addShadowCaster(m); m.receiveShadows = true; }
  sunShadow.getShadowMap().refreshRate = 0; // the sun doesn't move here: draw the shadows once
  const sky1 = new HemisphericLight('sky', V(0, 1, 0), scene);
  sky1.intensity = 1.1; sky1.diffuse = Color3.FromHexString('#c9dcf0'); sky1.groundColor = Color3.FromHexString('#b39a78'); sky1.specular = Color3.Black();
  sky1.includedOnlyMeshes = outside;

  // Daylight thrown down the passage off the sunlit stair: strong at the doorway, gone 6 m down.
  const day = new PointLight('day', V(GATE_B.x1 + 0.4, GATE_B.y + 1.5, AXIS_Z), scene);
  day.diffuse = Color3.FromHexString('#f2e2c8'); day.specular = Color3.Black(); day.intensity = 2.2; day.range = 12;
  day.includedOnlyMeshes = [t.passRock, t.jamb, tomb.grille, ...tomb.fill, tomb.block13.meshes[0]].filter(Boolean);

  const candle = createCandle(scene, mats);
  candle.light.includedOnlyMeshes = [...passage, ...candle.meshes];
  const torch = createTorch(scene, mats);
  const roomLight = createRoomLight(scene, V(BLOCK13.x0 - 0.05, BREACH.y, BREACH.z));
  roomLight.spot.includedOnlyMeshes = room;
  for (const m of [...furniture.meshes, t.plaster, tomb.door28]) roomLight.shadows.addShadowCaster(m);
  for (const m of room) m.receiveShadows = true;
  const lamps = createLamps(scene, mats, [V(GATE_I_LAMP.x, GATE_I_LAMP.y, GATE_I_LAMP.z), V(1.9, 2.3, 3.6)]);
  for (const l of lamps.lights) l.light.includedOnlyMeshes = [...room, t.passRock];
  lamps.set(false);
  const dust = createDust(scene, [V(0.2, 0.3, 0.2), V(ROOM.w + 0.6, ROOM.h - 0.2, ROOM.l - 0.2)]);

  const floors = buildFloors(scene, furniture.blockers);
  tomb.ground.isPickable = true;

  // Static parts don't need their bounds or matrices recomputed.
  for (const m of [...room, ...outside, ...passage]) { m.isPickable = m === tomb.ground; m.doNotSyncBoundingInfo = true; }
  tomb.ground.isPickable = true;
  // What the gold reflects: the room by lamplight (replicas.js).
  const probe = createRoomProbe(scene);
  probe.setMeshes(room);
  probe.use(new Set(room.map((m) => m.material).filter((m) => m && m.getClassName() === 'PBRMaterial')));
  /** The measured replicas arrive after the room is up: light them, shadow them, reflect them. */
  // Started by main.js once the opening's surfaces are in, so on a slow line they don't wait behind the objects.
  let go;
  const asked = new Promise((r) => { go = r; });
  const replicas = asked.then(() => loadReplicas(scene)).then(({ meshes, materials }) => {
    room.push(...meshes);
    for (const l of lamps.lights) l.light.includedOnlyMeshes.push(...meshes);
    // Big things throw the shadows in Burton's photographs; poles, staves and little pots only add cost.
    for (const m of meshes) {
      const b = m.getBoundingInfo().boundingBox.extendSizeWorld;
      if (Math.max(b.x, b.y, b.z) > 0.15 && !/pole|yoke|axle|obj(14|23|24|25|27|31|41|48|51|52|53|88)\b/.test(m.name + ' ' + (m.parent?.name ?? ''))) roomLight.shadows.addShadowCaster(m, false);
    }
    probe.setMeshes(room);
    probe.use(materials);
    return meshes;
  });
  return {
    probe, replicas, loadObjects: () => go(),
    scene, mats, tomb, furniture, land, sky, sun, sky1, day, candle, torch, roomLight, lamps, dust, floors,
    floorMeshes: [tomb.ground, ...floors.list],
    ready: mats.ready,
    labels: furniture.labels,
    blockers: furniture.blockers,
  };
}
const GATE_I_LAMP = { x: ROOM.w + 0.3, y: 1.85, z: AXIS_Z };

function buildSky(scene) {
  const mesh = MeshBuilder.CreateSphere('sky', { diameter: 4000, segments: 32, sideOrientation: Mesh.BACKSIDE }, scene);
  const mat = new StandardMaterial('sky', scene);
  mat.disableLighting = true; mat.diffuseColor = Color3.Black(); mat.emissiveColor = Color3.White(); mat.backFaceCulling = false;
  const ip = new ImageProcessingConfiguration(); ip.toneMappingEnabled = false; mat.imageProcessingConfiguration = ip;
  mesh.material = mat; mesh.isPickable = false; mesh.infiniteDistance = true; mesh.applyFog = false;
  const pos = mesh.getVerticesData(VertexBuffer.PositionKind), col = new Float32Array((pos.length / 3) * 4);
  // A clear desert afternoon: deep blue overhead, pale and dusty at the horizon, bright round the sun.
  const zen = Color3.FromHexString('#3f78c0'), hor = Color3.FromHexString('#e4dccb'), glow = Color3.FromHexString('#fff2d2');
  const s = V(Math.sin(SUN.az) * Math.cos(SUN.alt), Math.sin(SUN.alt), Math.cos(SUN.az) * Math.cos(SUN.alt));
  for (let i = 0, j = 0; i < pos.length; i += 3, j += 4) {
    const l = Math.hypot(pos[i], pos[i + 1], pos[i + 2]), x = pos[i] / l, y = pos[i + 1] / l, z = pos[i + 2] / l;
    const haze = Math.pow(1 - Math.max(0, y), 5);
    const g = Math.max(0, x * s.x + y * s.y + z * s.z), sc = 0.2 * g ** 8 + 0.6 * g ** 300;
    for (const [k, c] of ['r', 'g', 'b'].entries()) {
      const base = zen[c] + (hor[c] - zen[c]) * haze;
      col[j + k] = base + (glow[c] - base) * Math.min(1, sc);
    }
    col[j + 3] = 1;
  }
  mesh.setVerticesData(VertexBuffer.ColorKind, col);
  return mesh;
}

/** Limestone knocked from the cliffs and thrown out of three thousand years of digging: chips everywhere, boulders by the slopes. */
function strewStones(scene) {
  const roll = dice(1922), lists = [[], []], S = { x: 20, z: 4.3 };
  while (lists[0].length + lists[1].length < 2600) {
    const r = 3 + 75 * roll() ** 1.5, a = roll() * Math.PI * 2, x = S.x + Math.cos(a) * r, z = S.z + Math.sin(a) * r, h = valley(x, z);
    if (x > STAIR.x0 - 1.5 && x < STAIR.x1 + 4 && Math.abs(z - AXIS_Z) < 1.9) continue;      // the stair and where you stand
    const slope = Math.min(1, h / 4), big = roll();
    if (roll() > 0.45 + slope + 0.5 * fbm(x * 0.12, 0, z * 0.12, 2)) continue;
    const size = big < 0.94 ? 0.05 + 0.2 * roll() ** 2 : 0.3 + roll() * (0.4 + slope), l = 0.78 + roll() * 0.4;
    lists[roll() < 0.5 ? 0 : 1].push({ x, y: GROUND + h - size * 0.22, z, size, turn: roll() * 6.3, stretch: 0.6 + roll() * 0.6, tint: [l, l * 0.97, l * 0.92] });
  }
  const m = new PBRMaterial('stones', scene), t = new Texture(stonesUrl, scene);
  Object.assign(m, { albedoTexture: t, albedoColor: Color3.FromHexString('#d8c4a2').toLinearSpace().scale(4.6), roughness: 1, metallic: 0, environmentIntensity: 0 });
  return lists.map((list, i) => { const b = boulder(scene, i); b.material = m; b.isPickable = false; return scatter(b, list); });
}

function buildValley(scene, mats) {
  // The wadi round KV62: a broad gravel floor, slopes of scree, limestone cliffs above. A simplified stand-in for the
  // real valley (valley.js), so the stair isn't cut into an endless plain.
  const size = 900, n = 180;
  const m = MeshBuilder.CreateGround('valley', { width: size, height: size, subdivisions: n, updatable: false }, scene);
  const pos = m.getVerticesData(VertexBuffer.PositionKind);
  const uv = m.getVerticesData(VertexBuffer.UVKind);
  const col = new Float32Array((pos.length / 3) * 4);
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i] + 30, z = pos[i + 2];
    const h = valley(x, z);
    // Under the flat ground round the tomb (tomb.js) the valley floor drops away, so it can't show in the stair's cut.
    const under = x > -118 && x < 148 && Math.abs(z) < 133;
    pos[i] = x; pos[i + 1] = GROUND + (h > 0.05 ? h : under ? -16 : -0.25);
    // Beds lie flat in the cliffs: v follows height.
    uv[(i / 3) * 2] = (x + z) / 9; uv[(i / 3) * 2 + 1] = h / 9;
    const c = 0.82 + 0.18 * fbm(x * 0.03, h * 0.05, z * 0.03, 2) - Math.min(0.12, h / 900);
    col[(i / 3) * 4] = c; col[(i / 3) * 4 + 1] = c * 0.93; col[(i / 3) * 4 + 2] = c * 0.82; col[(i / 3) * 4 + 3] = 1;
  }
  m.setVerticesData(VertexBuffer.PositionKind, pos);
  m.setVerticesData(VertexBuffer.UVKind, uv);
  m.setVerticesData(VertexBuffer.ColorKind, col);
  const idx = m.getIndices(), nrm = [];
  // Normals for the displaced surface.
  VertexData.ComputeNormals(pos, idx, nrm);
  m.setVerticesData(VertexBuffer.NormalKind, nrm);
  m.material = mats.cliff ?? mats.rockOut;
  m.isPickable = false;
  m.freezeWorldMatrix();
  return m;
}

