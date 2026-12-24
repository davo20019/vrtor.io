// The Taj Mahal complex, at its measured size. The model (assets-src/taj/build.py) holds the stone; its textures are
// put on here by material name, and the garden's trees, the water, the sky and the light are made here.
// Metres: x east, y up, z north, the tomb's centre over the origin, the garden's ground at y 0.
import {
  Color3, Color4, DirectionalLight, DracoDecoder, DynamicTexture, HemisphericLight, ImageProcessingConfiguration,
  LoadAssetContainerAsync, Matrix, Mesh, MeshBuilder, PBRMaterial, Quaternion, ReflectionProbe, RenderTargetTexture, Scene,
  ShadowGenerator, StandardMaterial, Texture, Vector3, VertexBuffer, VertexData,
} from "@babylonjs/core";
import { broadleaf, cypress as growCypress, dice, farTree, layGround, plantMaterial, scatter, wearLeaves } from "@vrtor/nature";
import { createSoftLines } from "@vrtor/xr-shell";
import "@babylonjs/loaders/glTF";

const BASE = import.meta.env.BASE_URL;
DracoDecoder.DefaultConfiguration = {
  wasmUrl: `${BASE}draco/draco_wasm_wrapper_gltf.js`,
  wasmBinaryUrl: `${BASE}draco/draco_decoder_gltf.wasm`,
  fallbackUrl: `${BASE}draco/draco_decoder_gltf.js`,
};
export const V = (x, y, z) => new Vector3(x, y, z);
/** The riverside terrace, the marble plinth's floor, and the floor inside the tomb, above the garden. */
export const TERRACE_Y = 1.2;
export const PLINTH_Y = 6.9;
export const HALL_Y = 7.85;
const POOL_Z = -205; // the marble tank in the middle of the garden
const WATER_Y = -0.14;

// The first four are the lessons' (lesson.js).
export const VIEWS = [
  { name: "Down the long pool", stand: V(0, 1.12, POOL_Z + 8.6), at: V(0, 26, 0) },
  { name: "The great door", stand: V(0, PLINTH_Y, -45), at: V(0, PLINTH_Y + 11, -28) },
  { name: "Under a minaret", stand: V(-37, PLINTH_Y, -36), at: V(-47.7, PLINTH_Y + 24, -47.7) },
  { name: "Beside the water", stand: V(4.7, 0, -112), at: V(0, 40, 0) },
  { name: "Inside the tomb", stand: V(0, HALL_Y, -9.4), at: V(0, HALL_Y + 2.6, 0) },
  { name: "At the great gate", stand: V(0, 0, -345), at: V(0, 24, 0) },
  { name: "The mosque", stand: V(-86, TERRACE_Y, -14), at: V(-127, 11, 0) },
];

const PHOTO = { pish: 0.66, bay: 0.62, mosque: 0.9, gate: 0.9 };
const STONE = { hall: 0.5, marble: 0.5, mortar: 0.55, floor: 0.6, sand: 0.9, pave: 0.9, grass: 1, trim: 0.55, panels: 0.55 };
const PLAIN = {
  metal: { color: "#a27b35", metallic: 0.7, roughness: 0.38 },
  dark: { color: "#14110f", metallic: 0, roughness: 1 },
};

export async function buildWorld(engine, onProgress) {
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.75, 0.84, 0.9, 1);
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogDensity = 0.0011; // the plain's haze
  scene.fogColor = Color3.FromHexString("#cfdbe2").toLinearSpace();
  const ip = scene.imageProcessingConfiguration;
  ip.toneMappingEnabled = true;
  ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_KHR_PBR_NEUTRAL;
  ip.exposure = 1;
  const anisotropy = Math.min(16, engine.getCaps().maxAnisotropy || 4);
  scene.onNewTextureAddedObservable.add((t) => (t.anisotropicFilteringLevel = anisotropy));
  const { sky } = makeSky(scene);

  // ---- light
  const hemi = new HemisphericLight("sky-light", V(0, 1, 0), scene);
  hemi.groundColor = Color3.FromHexString("#a89882");
  const sun = new DirectionalLight("sun", V(-0.65, -1, 0.35).normalize(), scene);
  sun.position = V(100, 140, -70);
  sun.autoCalcShadowZBounds = true;
  // The reflection in the water is a second Taj under the ground, lit by a sun shining up.
  const sunBelow = new DirectionalLight("sun-below", V(0, 1, 0), scene);
  const hemiBelow = new HemisphericLight("sky-below", V(0, -1, 0), scene);
  hemiBelow.groundColor = hemi.groundColor;
  const shadows = new ShadowGenerator(4096, sun);
  shadows.usePercentageCloserFiltering = true;
  shadows.filteringQuality = ShadowGenerator.QUALITY_LOW;
  shadows.bias = 0.0006;
  shadows.normalBias = 0.03;
  const shadowMap = shadows.getShadowMap();
  shadowMap.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;

  // ---- the model
  const container = await LoadAssetContainerAsync(`${BASE}models/taj.glb`, scene, {
    onProgress: (e) => e.lengthComputable && onProgress?.((0.3 * e.loaded) / e.total),
  });
  container.addAllToScene();
  const materials = dress(container.materials, scene, (k) => onProgress?.(0.3 + 0.7 * k));
  // One mesh for each stone in each part of the grounds: what costs a headset here is how many things are drawn.
  const loaded = container.meshes.filter((m) => m.getTotalVertices() > 0);
  const part = (m) => /^(tomb_|chhatri|minaret|plinth_)/.test(m.name) ? "tomb" : /^inside/.test(m.name) ? "inside"
    : /^ground/.test(m.name) ? "ground" : m.getBoundingInfo().boundingBox.centerWorld.z > -100 && !/^walls/.test(m.name) ? "north" : "south";
  for (const m of loaded) m.computeWorldMatrix(true);
  const parts = Object.groupBy ? Object.groupBy(loaded, part) : loaded.reduce((o, m) => ((o[part(m)] ??= []).push(m), o), {});
  const tomb = merge(scene, "tomb", parts.tomb);
  // The reflection: the tomb again, upside down under the water, seen only where the ground is open for the pools.
  const mirror = Matrix.Scaling(1, -1, 1).multiply(Matrix.Translation(0, 2 * WATER_Y, 0));
  const reflected = merge(scene, "below", parts.tomb, mirror, (m) => m.clone(`below-${m.name}`));
  const monument = [...tomb, ...["north", "south", "ground", "inside"].flatMap((k) => merge(scene, k, parts[k]))];
  for (const m of monument) m.receiveShadows = !/^inside/.test(m.name);
  for (const m of tomb) shadows.addShadowCaster(m, false);
  container.meshes.find((m) => m.name === "__root__")?.dispose();

  // ---- the garden
  const { cypresses, below, sunOn } = plant(scene);
  const country = farGround(scene);
  for (const m of [...cypresses, ...country]) m.isPickable = false;
  for (const m of below) reflected.push(m);
  sun.excludedMeshes = hemi.excludedMeshes = [...reflected];
  sunBelow.includedOnlyMeshes = hemiBelow.includedOnlyMeshes = [...reflected];
  water(scene);
  // From the terrace on, the pools are behind you or too far off to see anything in.
  scene.onBeforeRenderObservable.add(() => {
    const show = scene.activeCamera.globalPosition.z < -50;
    if (show !== reflected[0].isEnabled()) for (const m of reflected) m.setEnabled(show);
  });

  fountains(scene);
  const { floors, ground } = standable(scene);
  const study = symmetry(scene);

  // The light only moves when asked: its shadows are drawn again, and after a few frames nothing about it is worked out anew.
  const still = [...new Set([...monument, ...reflected].map((m) => m.material))];
  let frames = 0;
  function settle() {
    for (const m of still) m.unfreeze();
    sun.autoUpdateExtends = sun.autoCalcShadowZBounds = true;
    shadowMap.resetRefreshCounter();
    frames = 8;
  }
  scene.onAfterRenderObservable.add(() => {
    if (!frames || --frames) return;
    sun.autoUpdateExtends = sun.autoCalcShadowZBounds = false;
    for (const m of still) m.freeze();
  });
  let light = 1;
  function daylight() {
    light = (light + 1) % 2;
    sun.direction = (light ? V(0.8, -0.5, 0.42) : V(-0.62, -0.95, 0.62)).normalize();
    sunBelow.direction = V(sun.direction.x, -sun.direction.y, sun.direction.z);
    sun.diffuse = sunBelow.diffuse = Color3.FromHexString(light ? "#ffd49a" : "#fff3df");
    sun.intensity = light ? 2.5 : 2.6;
    sunBelow.intensity = sun.intensity * 0.8;
    hemi.diffuse = hemiBelow.diffuse = Color3.FromHexString(light ? "#d9dcec" : "#e6eef7");
    hemi.intensity = light ? 0.8 : 0.95;
    hemiBelow.intensity = hemi.intensity * 0.8;
    sunOn(sun.direction);
    settle();
    return light ? "Late afternoon" : "Morning";
  }
  daylight();
  await scene.whenReadyAsync();
  settle();
  onProgress?.(1);
  return {
    scene, floors, ground, monument, materials, sky, daylight, study,
    triangleCount: monument.reduce((n, m) => n + m.getTotalIndices() / 3, 0),
  };
}

/** Put the textures on, by the material's name. "in_" ones carry the light of the hall baked into their vertices. */
function dress(list, scene, onTextures) {
  const cache = {};
  let asked = 0, here = 0;
  const done = () => onTextures(++here / asked);
  const texture = (name) => (cache[name] ??= (asked++, new Texture(`${BASE}tex/${name}.webp`, scene, false, false, undefined, done, done)));
  const out = {};
  for (const m of list) {
    if (!(m instanceof PBRMaterial)) continue;
    const name = m.name.replace(/^in_/, "");
    out[m.name] = m;
    m.metallic = 0;
    m.albedoColor = Color3.White();
    m.environmentIntensity = 0.5;
    m.backFaceCulling = true;
    if (PLAIN[name]) {
      const p = PLAIN[name];
      m.albedoColor = Color3.FromHexString(p.color).toLinearSpace();
      m.metallic = p.metallic;
      m.roughness = p.roughness;
    } else if (name === "jali") {
      m.albedoTexture = texture("jali");
      m.albedoTexture.hasAlpha = true;
      m.useAlphaFromAlbedoTexture = true;
      m.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATESTANDBLEND;
      m.alphaCutOff = 0.35;
      m.forceDepthWrite = true;
      m.unlit = true;
    } else if (name === "grass") {
      layGround(m, { lush: "#4b5a2c", dry: "#6a6f3c", bare: "#7d6f52", amount: 0.17, size: 1.5 });
      m.roughness = 1;
      m.specularIntensity = 0.15;
    } else {
      m.albedoTexture = texture(name);
      m.roughness = STONE[name] ?? PHOTO[name] ?? 0.6;
    }
    if (m.name.startsWith("in_") || name === "jali") {
      m.unlit = true;
      m.albedoColor.multiplyInPlace(new Color3(0.84, 0.785, 0.7)); // the hall is dim, and warm
    }
    // The photographs already hold the light in their own recesses, and the stone's own sheen.
    if (PHOTO[name]) m.specularIntensity = 0.4;
  }
  return out;
}

function makeSky(scene) {
  const sky = MeshBuilder.CreateSphere("sky", { diameter: 3000, segments: 24, sideOrientation: Mesh.BACKSIDE }, scene);
  const tex = new DynamicTexture("sky-gradient", { width: 4, height: 1024 }, scene, false);
  const ctx = tex.getContext();
  const grad = ctx.createLinearGradient(0, 0, 0, 1024);
  // Below the horizon it's the sky again, upside down: that half is only ever seen in the water.
  for (const [at, c] of [[0, "#4f86bb"], [0.2, "#79a9d0"], [0.36, "#a5c8de"], [0.46, "#cbdfe8"], [0.5, "#dde6e6"]]) {
    grad.addColorStop(at, c);
    grad.addColorStop(1 - at, c);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 4, 1024);
  tex.update();
  tex.wrapU = tex.wrapV = Texture.CLAMP_ADDRESSMODE;
  const mat = new StandardMaterial("sky", scene);
  mat.disableLighting = true;
  mat.emissiveTexture = tex;
  mat.disableDepthWrite = true;
  sky.material = mat;
  sky.isPickable = false;
  sky.infiniteDistance = true;
  sky.applyFog = false;
  sky.alwaysSelectAsActiveMesh = true;
  const probe = new ReflectionProbe("daylight", 128, scene);
  probe.renderList = [sky];
  probe.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
  scene.environmentTexture = probe.cubeTexture;
  return { sky };
}

/** Joins meshes that share a material into one, where they stand (moved by `by`, wearing `wear`'s version of it). */
function merge(scene, name, meshes, by = null, wear = (m) => m) {
  const groups = new Map();
  for (const m of meshes) groups.has(m.material) ? groups.get(m.material).push(m) : groups.set(m.material, [m]);
  return [...groups].map(([material, list]) => {
    const data = list.map((m) => {
      const d = VertexData.ExtractFromMesh(m.isAnInstance ? m.sourceMesh : m, true, true);
      d.transform(m.getWorldMatrix());
      if (by) d.transform(by);
      return d;
    });
    const [first, ...rest] = data;
    if (rest.length) first.merge(rest, true);
    const out = new Mesh(`${name}-${material.name}`, scene);
    first.applyToMesh(out);
    out.hasVertexAlpha = false;
    out.sideOrientation = (list[0].isAnInstance ? list[0].sourceMesh : list[0]).sideOrientation;
    out.material = wear(material);
    out.isPickable = false;
    out.freezeWorldMatrix();
    return out;
  });
}

function water(scene) {
  const mat = new PBRMaterial("water", scene);
  mat.albedoColor = Color3.FromHexString("#16302f").toLinearSpace();
  mat.metallic = 0;
  mat.roughness = 0.12;
  mat.alpha = 0.42;
  mat.environmentIntensity = 0.5;
  mat.specularIntensity = 0.6;
  const strip = (x, z, w, d, y = WATER_Y) => {
    const m = MeshBuilder.CreateGround("water", { width: w, height: d }, scene);
    m.position = V(x, y, z);
    m.material = mat;
    m.isPickable = false;
    m.freezeWorldMatrix();
    return m;
  };
  for (const s of [-1, 1]) {
    strip(0, POOL_Z + s * 79.35, 5.2, 123.3);
    strip(s * 76.35, POOL_Z, 117.3, 5.2);
  }
  // The raised tank holds its own water: dark, with the sky in it.
  const deep = mat.clone("tank-water");
  deep.alpha = 1;
  deep.albedoColor = Color3.FromHexString("#35555a").toLinearSpace();
  strip(0, POOL_Z, 12.5, 12.5, 0.85).material = deep;
  for (const s of [-1, 1]) strip(s * 78, 0, 12.1, 12.1, TERRACE_Y - 0.12).material = deep;
}

/** The row of fountain heads down the middle of the long pools. */
function fountains(scene) {
  const head = MeshBuilder.CreateLathe("fountain", {
    shape: [V(0.07, -0.3, 0), V(0.07, 0.06, 0), V(0.1, 0.12, 0), V(0.12, 0.2, 0), V(0.08, 0.28, 0), V(0.03, 0.33, 0), V(0, 0.34, 0)],
    tessellation: 10,
  }, scene);
  const mat = new StandardMaterial("fountain", scene);
  mat.diffuseColor = Color3.FromHexString("#2c251b");
  mat.specularColor = Color3.Black();
  head.material = mat;
  head.isPickable = false;
  const list = [];
  for (let d = 24; d < 140; d += 5) for (const s of [-1, 1]) list.push(Matrix.Translation(0, 0, POOL_Z + s * d));
  const b = new Float32Array(list.length * 16);
  list.forEach((m, i) => m.copyToArray(b, i * 16));
  head.thinInstanceSetBuffer("matrix", b, 16, true);
  head.thinInstanceRefreshBoundingInfo();
  head.freezeWorldMatrix();
}

/**
 * The garden's trees and the woods round it. Cypress-like evergreens in rows along the water, clipped narrow; broad trees
 * back from it, thickest by the walls, as the gardens are now; and beyond the walls the trees of the Taj's nature walk,
 * the town and the far bank.
 */
function plant(scene) {
  const leaves = plantMaterial(scene), mirrored = plantMaterial(scene);
  const rand = dice(1632), rows = [[], []], groves = [[], [], []], far = [[], []];
  const tint = () => { const l = 0.85 + rand() * 0.3; return [l * (0.94 + rand() * 0.16), l, l * (0.9 + rand() * 0.14)]; };
  let n = 0;
  const row = (x, z) => rows[n++ % 2].push({ x, z, size: 0.92 + rand() * 0.16, turn: rand() * 6.3, tint: tint() });
  for (let d = 21; d < 140; d += 5.6)
    for (const s of [-1, 1])
      for (const side of [-8.2, 8.2]) {
        row(side, POOL_Z + s * d);
        if (d < 133) row(s * d, POOL_Z + side);
      }
  for (let i = 0, k = 0; i < 420 && k < 110; i++) {
    const x = (rand() < 0.5 ? -1 : 1) * (34 + 106 * Math.pow(rand(), 0.75)), z = POOL_Z - 138 + rand() * 272;
    const ax = Math.abs(x), az = Math.abs(z - POOL_Z);
    if (az < 20 || (ax > 74 && ax < 86) || (az > 73 && az < 86)) continue;
    groves[k++ % 3].push({ x, z, size: 0.75 + rand() * 0.5, turn: rand() * 6.3, stretch: 0.9 + rand() * 0.3, tint: tint() });
  }
  // Outside, clumped as woods are, thinning away from the walls; none in the river or on its sands.
  const wood = (count, x0, x1, z0, z1, y, keep) => {
    for (let i = 0, tries = 0; i < count && tries < count * 12; tries++) {
      const x = x0 + rand() * (x1 - x0), z = z0 + rand() * (z1 - z0);
      const clump = Math.sin(x * 0.021 + 1.3) * Math.sin(z * 0.017 + 0.4) + 0.6 * Math.sin(x * 0.053 - z * 0.041);
      if (rand() > keep(x, z) * (0.35 + 0.65 * Math.max(0, Math.min(1, clump + 0.5)))) continue;
      far[i++ % 2].push({ x, y, z, size: 0.8 + rand() * 0.9, turn: rand() * 6.3, stretch: 0.8 + rand() * 0.45, tint: tint() });
    }
  };
  for (const s of [-1, 1]) wood(700, s * 158, s * 760, -620, 34, -0.1, (x) => 1 - Math.max(0, Math.abs(x) - 360) / 700);
  wood(480, -720, 720, -980, -400, -0.1, () => 1);
  wood(800, -1300, 1300, 306, 760, -7.3, (x, z) => 1 - (z - 306) / 700);
  const grow = (mesh, list, material = leaves, extra) => scatter(wearLeaves(mesh, material), list, extra);
  const green = [0.95, 1.0, 0.95];
  const kinds = [21, 22].map((seed) => growCypress(scene, { seed, tint: green }));
  // The rows' reflections, upside down under the water.
  const flip = Matrix.Scaling(1, -1, 1).multiply(Matrix.Translation(0, 2 * WATER_Y, 0));
  const below = kinds.map((k, i) => {
    const m = k.clone(`below-cypress-${i}`);
    m.makeGeometryUnique();
    return grow(m, rows[i], mirrored, flip);
  });
  const trees = [
    ...kinds.map((m, i) => grow(m, rows[i])),
    ...[[31, 9.5, 8.5], [32, 8, 7.5], [33, 11, 8]].map(([seed, height, spread], i) => grow(broadleaf(scene, { seed, height, spread, sprays: 190, size: spread * 0.225, tint: [0.9, 0.9, 0.92] }), groves[i])),
    ...[41, 42].map((seed, i) => grow(farTree(scene, { seed, tint: [1.0, 0.95, 0.9] }), far[i])),
  ];
  return { cypresses: trees, below, sunOn: (d) => { leaves.setSun(d); mirrored.setSun(V(d.x, -d.y, d.z)); } };
}

/** Beyond the walls: flat country, and the Yamuna to the north. */
function farGround(scene) {
  const flat = (name, hex) => {
    const m = new StandardMaterial(name, scene);
    m.diffuseColor = Color3.FromHexString(hex).scale(0.36);
    m.specularColor = Color3.Black();
    return m;
  };
  const land = flat("country", "#ffffff"), bed = flat("river-sand", "#ffffff");
  land.diffuseColor = bed.diffuseColor = Color3.White();
  layGround(land, { lush: "#4d5a2c", dry: "#7a7748", bare: "#94815f", amount: 0.46, size: 2.6 });
  layGround(bed, { lush: "#6d7043", dry: "#93885f", bare: "#a89a78", amount: 0.72, size: 3.2 });
  const river = new PBRMaterial("river", scene);
  river.albedoColor = Color3.FromHexString("#5d6f6c").toLinearSpace();
  river.metallic = 0;
  river.roughness = 0.2;
  const rect = (x0, x1, z0, z1, y, mat) => {
    const m = MeshBuilder.CreateGround("country", { width: x1 - x0, height: z1 - z0 }, scene);
    m.position = V((x0 + x1) / 2, y, (z0 + z1) / 2);
    m.material = mat;
    m.freezeWorldMatrix();
    return m;
  };
  const out = [
    rect(-1400, -148, -1400, 54, -0.05, land), rect(148, 1400, -1400, 54, -0.05, land), rect(-148.2, 148.2, -1400, -352, -0.05, land),
    rect(-1400, 1400, 54, 90, -7.6, bed), rect(-1400, 1400, 90, 290, -7.8, river), rect(-1400, 1400, 290, 1400, -7.2, land),
  ];
  for (const s of [-1, 1]) {
    const bank = MeshBuilder.CreateGround("bank", { width: 1250, height: 16 }, scene);
    bank.position = V(s * 774, -3.9, 61);
    bank.rotation.x = Math.atan2(7.7, 14);
    bank.material = bed;
    out.push(bank);
  }
  return out;
}

/** Where you can stand: invisible floors over the paths, the terrace, the plinth and the hall. */
function standable(scene) {
  const floors = [];
  const keep = (m) => {
    m.visibility = 0;
    m.isPickable = true;
    m.freezeWorldMatrix();
    floors.push(m);
  };
  const floor = (name, x0, x1, z0, z1, y) => {
    const m = MeshBuilder.CreateGround(name, { width: x1 - x0, height: z1 - z0 }, scene);
    m.position = V((x0 + x1) / 2, y, (z0 + z1) / 2);
    keep(m);
  };
  const G = 0.02, N = POOL_Z + 143, S = POOL_Z - 143;
  for (const s of [-1, 1]) {
    for (const [a, b] of [[2.8, 6.2], [10.2, 15.5]]) {
      const x = [s * a, s * b].sort((p, q) => p - q);
      floor("walk-north", ...x, POOL_Z + 17, N, G);
      floor("walk-south", ...x, S, POOL_Z - 17, G);
      const z = [POOL_Z + s * a, POOL_Z + s * b].sort((p, q) => p - q);
      floor("walk-east", 17, 141, ...z, G);
      floor("walk-west", -141, -17, ...z, G);
    }
    const side = (a, b, z0, z1, y, n) => floor(n, ...[s * a, s * b].sort((p, q) => p - q), z0, z1, y);
    side(12.2, 17, POOL_Z - 17, POOL_Z + 17, G, "pool-side");
    side(6.4, 11.6, POOL_Z - 11.6, POOL_Z + 11.6, 1.12, "tank-side");
    side(48, 71, -57, 53, TERRACE_Y, "terrace-side");
    side(85, 126, -57, 53, TERRACE_Y, "terrace-far");
    side(71, 85, -57, -7, TERRACE_Y, "terrace-tank");
    side(29.2, 46.8, -42, 42, PLINTH_Y, "plinth-side");
    // The steps up to the terrace.
    const ramp = MeshBuilder.CreateGround("steps", { width: 8, height: Math.hypot(2.5, TERRACE_Y) }, scene);
    ramp.position = V(s * 28, TERRACE_Y / 2, -58.2);
    ramp.rotation.x = -Math.atan2(TERRACE_Y, 2.5);
    keep(ramp);
  }
  for (const s of [-1, 1]) {
    const zz = [POOL_Z + s * 6.4, POOL_Z + s * 11.6].sort((p, q) => p - q);
    floor("tank-end", -6.4, 6.4, ...zz, 1.12);
    const pp = [POOL_Z + s * 12.2, POOL_Z + s * 17].sort((p, q) => p - q);
    floor("pool-end", -12.2, 12.2, ...pp, G);
  }
  floor("garden-head", -140, 140, N, -57.2, G);
  floor("garden-foot", -140, 140, -352, S, G);
  floor("gate-arch", -5.6, 5.6, -359, -352, G);
  floor("terrace-south", -48, 48, -57, -48.5, TERRACE_Y);
  floor("terrace-north", -48, 48, 48.5, 53, TERRACE_Y);
  floor("plinth-south", -42, 42, -46.8, -29.6, PLINTH_Y);
  floor("plinth-north", -42, 42, 29.6, 46.8, PLINTH_Y);
  floor("door-steps", -2, 2, -29.9, -28.8, PLINTH_Y + 0.5);
  floor("door-arch", -6.3, 6.3, -28.8, -21.6, HALL_Y);
  floor("passage", -0.7, 0.7, -21.7, -21.2, HALL_Y);
  floor("vestibule", -2, 2, -21.4, -8.4, HALL_Y + 0.004);
  // The hall, outside the marble screen.
  const ring = (r) => Array.from({ length: 25 }, (_, i) => V(Math.cos((i * Math.PI) / 12) * r, HALL_Y, Math.sin((i * Math.PI) / 12) * r));
  keep(MeshBuilder.CreateRibbon("hall", { pathArray: [ring(5.2), ring(8.7)], sideOrientation: Mesh.DOUBLESIDE }, scene));
  const ground = MeshBuilder.CreateGround("garden", { width: 300, height: 420 }, scene);
  ground.position.z = -150;
  ground.visibility = 0;
  ground.isPickable = false;
  return { floors, ground };
}

/** The lesson's mirror line and the rings round a pair of minarets. */
function symmetry(scene) {
  const { mesh: axis } = createSoftLines(scene, "symmetry-axis", [[
    V(0, 0.3, -340), V(0, 0.3, POOL_Z - 12), V(0, 1.3, POOL_Z - 11.8), V(0, 1.3, POOL_Z + 11.8), V(0, 0.3, POOL_Z + 12),
    V(0, 0.3, -57), V(0, TERRACE_Y + 0.1, -56.5), V(0, TERRACE_Y + 0.1, -48), V(0, PLINTH_Y + 0.1, -47.6),
    V(0, PLINTH_Y + 0.1, -29.2), V(0, PLINTH_Y + 28.2, -29), V(0, 76, 0),
  ]], { color: Color3.FromHexString("#ffc34a"), width: 1.5 });
  axis.setEnabled(false);
  const gold = new StandardMaterial("study-gold", scene);
  gold.diffuseColor = Color3.FromHexString("#9b7728");
  gold.emissiveColor = Color3.FromHexString("#55411a");
  const rings = [-47.68, 47.68].map((x) => {
    const r = MeshBuilder.CreateTorus("paired-minaret", { diameter: 7, thickness: 0.22, tessellation: 48 }, scene);
    r.position = V(x, PLINTH_Y + 6, -47.68);
    r.material = gold;
    r.isPickable = false;
    r.setEnabled(false);
    return r;
  });
  return (show) => {
    axis.setEnabled(show);
    rings.forEach((m) => m.setEnabled(show));
  };
}
