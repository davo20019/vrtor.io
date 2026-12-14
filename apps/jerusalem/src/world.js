// Jerusalem in the spring of AD 33: the land as it was, the Temple Mount and the Temple, the city inside its walls,
// Golgotha and the tomb outside them, the Mount of Olives across the Kidron, and the sky of each moment of that week.
import {
  Color3, DirectionalLight, DynamicTexture, HemisphericLight, ImageProcessingConfiguration, Matrix, Mesh, MeshBuilder, Quaternion,
  PointLight, RenderTargetTexture, Scene, SceneLoader, ShadowGenerator, SpotLight, StandardMaterial, Texture, Vector3,
} from '@babylonjs/core';
import { Builder } from './builder.js';
import { loadGround, buildTerrain } from './ground.js';
import { createWalkGrid } from './walk.js';
import { createMaterials } from './mats.js';
import { buildTemple } from './temple.js';
import { buildCity } from './city.js';
import { buildOlives } from './olives.js';
import { loadRocks } from './nature.js';
import { buildGolgotha } from './golgotha.js';
import { buildUpperRoom } from './upper.js';
import { createSky, dirOf } from './sky.js';
import { PLACES, PLATFORM, LEVEL, T, C } from './site.js';
import { ccw, inset, inside as insideRing } from './shapes.js';

const BASE = import.meta.env.BASE_URL;
export const V = (x, y, z) => new Vector3(x, y, z);

/** The warning on the soreg, as on the stone found in 1871 (Istanbul Archaeology Museums 2196 T), line for line. */
const WARNING = ['ΜΗΘΕΝΑΑΛΛΟΓΕΝΗΕΙΣΠΟ', 'ΡΕΥΕΣΘΑΙΕΝΤΟΣΤΟΥΠΕ', 'ΡΙΤΟΙΕΡΟΝΤΡΥΦΑΚΤΟΥΚΑΙ', 'ΠΕΡΙΒΟΛΟΥΟΣΔΑΝΛΗ', 'ΦΘΗΕΑΥΤΩΙΑΙΤΙΟΣΕΣ', 'ΤΑΙΔΙΑΤΟΕΞΑΚΟΛΟΥ', 'ΘΕΙΝΘΑΝΑΤΟΝ'];

export async function buildWorld(engine, onProgress) {
  const [ground, sky] = await Promise.all([loadGround(), fetch(`${BASE}site/sky.json`).then((r) => r.json())]);
  onProgress?.(0.25);
  const scene = new Scene(engine);
  scene.skipPointerMovePicking = true;
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogDensity = 0.00009;
  const ip = scene.imageProcessingConfiguration;
  ip.toneMappingEnabled = true; ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES; ip.exposure = 1.1;
  const heavens = createSky(scene);
  const key = new DirectionalLight('key', V(0, -1, 0), scene);
  const hemi = new HemisphericLight('sky-light', V(0, 1, 0), scene);
  hemi.specular = Color3.Black();

  const mats = createMaterials(scene);
  const grid = createWalkGrid(ground.at);
  const casters = [];
  const b = new Builder();
  const temple = buildTemple(b, scene, mats, grid, ground.at, { shadows: casters });
  onProgress?.(0.4);
  const golgotha = buildGolgotha(b, scene, mats, grid, ground.at);
  const upper = buildUpperRoom(scene, mats, grid, ground.at, { shadows: casters });
  const [gx, gz] = PLACES.allNations;
  const city = buildCity(b, scene, mats, grid, ground.at, { shadows: casters, keepOut: [golgotha.keepOut, upper.keepOut] });
  onProgress?.(0.55);
  const rocks = await loadRocks(scene);
  const olives = buildOlives(b, scene, mats, grid, ground.at, {
    shadows: casters, rocks, city: inset(city.ring, -12), keepOut: [golgotha.keepOut, upper.keepOut, city.inside],
    clear: [[gx + 6, gz + 4, 5], ...[10, 14, 18].map((d) => [gx + 2 + d, gz + 4.6, 3.5]), [gx + 24, gz + 9, 6.5], [gx + 29, gz + 5.5, 4], [gx + 33, gz + 8, 3.5]], extra: golgotha.oliveSpots,
  });
  const meshes = b.build(scene, mats, { shadows: casters });
  // Inside the tomb: no sky. At dawn the light comes in low through the door (est. as a soft warm cone); otherwise dark.
  const tombIn = meshes.filter((m) => m.material === mats.tombIn);
  for (const l of [key, hemi]) l.excludedMeshes.push(...tombIn);
  const { O: tO, floor: tFloor } = golgotha.tomb;
  // Dawn in the east, the sun about to clear the Mount of Olives (Mark 16:2; John 20:1): the bright sky low over the
  // forecourt comes in at the low door as a patch of light on the floor inside it, and what the floor throws back lights
  // the rest dimly; the far corners stay dark.
  const sunIn = new SpotLight('tomb-sun', V(tO[0] + 0.9, tFloor + 1.5, tO[1]), V(-1, -1.15, 0).normalize(), 1.1, 2.5, scene);
  sunIn.diffuse = Color3.FromHexString('#ffe0bf'); sunIn.specular = Color3.Black(); sunIn.range = 4.2; sunIn.intensity = 0;
  // What the doorway lets in, falling off toward the back (a light just inside the door), and a little bounce.
  const doorLight = new PointLight('tomb-door', V(tO[0] - 1.0, tFloor + 1.3, tO[1] + 0.4), scene);
  doorLight.diffuse = Color3.FromHexString('#e6caa4'); doorLight.specular = Color3.Black(); doorLight.range = 4.5; doorLight.intensity = 0;
  const bounce = new HemisphericLight('tomb-bounce', V(0.4, 1, 0), scene);
  bounce.diffuse = Color3.FromHexString('#b89a78'); bounce.groundColor = Color3.FromHexString('#4a3a2c'); bounce.specular = Color3.Black(); bounce.intensity = 0;
  bounce.includedOnlyMeshes = [...tombIn];
  sunIn.includedOnlyMeshes = [...tombIn]; doorLight.includedOnlyMeshes = [...tombIn];
  // The altar's fire lights the Sanctuary's front from below through the night: from across the Kidron the house shows
  // faintly warm above the dark wall (est. a wood fire some 3 m across).
  const altarLight = new PointLight('altar-fire', V(...[T(110, 2.5)].map(([x, z]) => [x, LEVEL.priests + 9 * C + 2.5, z])[0]), scene);
  altarLight.diffuse = Color3.FromHexString('#ff9a48'); altarLight.specular = Color3.FromHexString('#ff9a48'); altarLight.range = 95; altarLight.intensity = 0;
  altarLight.includedOnlyMeshes = meshes.filter((m) => ['temple', 'gold', 'shade', 'altar', 'paving'].includes(m.material?.name));
  // The chamber hewn from the rock and the linen in it (assets-src/jerusalem/tomb.py): the chamber now, the linen to stops.js.
  golgotha.tomb.model = SceneLoader.ImportMeshAsync('', `${import.meta.env.BASE_URL}models/`, 'tomb.glb', scene).then((res) => {
    const root = res.meshes.find((m) => m.name === '__root__');
    root.position.set(tO[0], tFloor, tO[1]);
    const byName = {};
    for (const m of res.meshes) { if (m === root) continue; m.isPickable = false; byName[m.name] = m; }
    const ch = byName.chamber;
    ch.material = mats.tombIn; ch.freezeWorldMatrix(); ch.doNotSyncBoundingInfo = true; ch.addLODLevel(60, null);   // only seen from its door
    tombIn.push(ch);
    for (const l of [key, hemi]) l.excludedMeshes.push(ch);
    for (const l of [doorLight, sunIn, bounce]) l.includedOnlyMeshes = [...l.includedOnlyMeshes, ch];
    return byName;
  });
  golgotha.tomb.light = (more) => {
    doorLight.intensity = more ? 0.55 : 0; sunIn.intensity = more ? 2.2 : 0; bounce.intensity = more ? 0.035 : 0;
    doorLight.includedOnlyMeshes = sunIn.includedOnlyMeshes = bounce.includedOnlyMeshes = [...tombIn, ...(more ?? [])];
    for (const l of [key, hemi]) { l.excludedMeshes = l.excludedMeshes.filter((m) => !m.metadata?.inTomb); for (const m of more ?? []) { m.metadata = { ...(m.metadata ?? {}), inTomb: true }; l.excludedMeshes.push(m); } }
  };
  // Holes in the land where the pools go down into it.
  const pools = [inset(city.siloam, -0.6), ...city.bethesdaPools.map((p) => inset(p, -0.3))];
  const terrain = buildTerrain(scene, ground, { holes: (x, z) => pools.some((r) => insideRing(x, z, r)), cap: golgotha.tomb.cap });
  onProgress?.(0.7);

  // The warning stelae on the soreg, with the Greek cut in and once painted red (as on the 1935 copy).
  const stelaTex = new DynamicTexture('warning', { width: 512, height: 768 }, scene, true);
  {
    const g = stelaTex.getContext();
    g.fillStyle = '#d9cfbb'; g.fillRect(0, 0, 512, 768);
    g.fillStyle = '#8a3020'; g.font = '600 44px Georgia, serif'; g.textAlign = 'center';
    WARNING.forEach((l, k) => { const wdt = g.measureText(l).width, s = Math.min(1, 460 / wdt); g.save(); g.translate(256, 120 + k * 72); g.scale(s, 1); g.fillText(l, 0, 0); g.restore(); });
    stelaTex.update(); stelaTex.anisotropicFilteringLevel = 8;
  }
  const stelaMat = new StandardMaterial('warning', scene); stelaMat.diffuseTexture = stelaTex; stelaMat.specularColor = Color3.Black();
  const stelaFace = MeshBuilder.CreatePlane('warning', { width: 0.58, height: 0.87 }, scene);
  stelaFace.material = stelaMat; stelaFace.isPickable = false; stelaFace.setEnabled(false); stelaFace.addLODLevel(150, null);
  const sb = new Builder(), captions = [];
  for (const s of temple.inner.stelae) {
    const y = LEVEL.court;
    sb.box('marble', s.x, y + 0.55, s.z, 0.62, 1.1, 0.34, s.yaw, { tile: 1 });
    const f = stelaFace.createInstance(`warning-${captions.length}`);
    f.position.set(s.x + s.nx * 0.176, y + 0.62, s.z + s.nz * 0.176); f.rotation.y = Math.atan2(-s.nx, -s.nz); f.isPickable = false;
    grid.blockDisc(s.x, s.z, 0.5, 6);
    captions.push({ x: s.x + s.nx * 0.18, y: y + 0.62, z: s.z + s.nz * 0.18, nx: s.nx, nz: s.nz, h: 0.87, title: 'The Temple warning (Greek)', en: 'No foreigner is to go inside the balustrade and enclosure round the sanctuary. Whoever is caught will have himself to blame for the death that follows.' });
  }
  const stelae = sb.build(scene, mats, { shadows: casters });

  // Lamplight in the city at night: a soft glow over the houses where lamps and courtyard fires burn (est.).
  const glowTex = new DynamicTexture('glow', { width: 64, height: 64 }, scene, false);
  { const g = glowTex.getContext(), gr = g.createRadialGradient(32, 32, 1, 32, 32, 32); gr.addColorStop(0, 'rgba(255,190,110,1)'); gr.addColorStop(0.25, 'rgba(255,150,70,0.55)'); gr.addColorStop(1, 'rgba(255,120,40,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); glowTex.hasAlpha = true; glowTex.update(); }
  const glowMat = new StandardMaterial('glow', scene);
  // Lamps and fires are seen by cones: they keep their colour when the moonlit land round them has lost it.
  glowMat.imageProcessingConfiguration = new ImageProcessingConfiguration();
  Object.assign(glowMat.imageProcessingConfiguration, { toneMappingEnabled: true, toneMappingType: ImageProcessingConfiguration.TONEMAPPING_ACES, exposure: 1.25 });
  Object.assign(glowMat, { diffuseTexture: glowTex, emissiveTexture: glowTex, opacityTexture: glowTex, disableLighting: true, backFaceCulling: false, alphaMode: 1 });
  const glow = MeshBuilder.CreatePlane('glows', { size: 1 }, scene);
  glow.material = glowMat; glow.isPickable = false; glow.billboardMode = Mesh.BILLBOARDMODE_ALL;
  {
    const M = [], lights = [...city.lights, ...altarFire(temple)];
    for (const [x, y, z, s = 1.3] of lights) M.push(...Matrix.Compose(V(s, s, s), Quaternion.Identity(), V(x, y, z)).asArray());
    glow.thinInstanceSetBuffer('matrix', new Float32Array(M), 16, true);
    glow.thinInstanceRefreshBoundingInfo(false);
    glow.alwaysSelectAsActiveMesh = true;
  }
  glow.setEnabled(false);

  // One shadow map round the viewer, redrawn only as they move.
  const shadows = new ShadowGenerator(2048, key);
  shadows.usePercentageCloserFiltering = true; shadows.bias = 0.0008; shadows.normalBias = 0.03;
  key.autoUpdateExtends = false; key.autoCalcShadowZBounds = false;
  Object.assign(key, { orthoLeft: -45, orthoRight: 45, orthoTop: 45, orthoBottom: -45, shadowMinZ: 1, shadowMaxZ: 400 });
  for (const m of [...meshes, ...stelae]) m.receiveShadows = true;
  const map = shadows.getShadowMap(), centre = V(1e9, 0, 0);
  map.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
  map.renderList = [...casters, ...stelae];
  scene.onBeforeRenderObservable.add(() => {
    const eye = scene.activeCamera?.globalPosition;
    if (!eye || Vector3.Distance(eye, centre) < 8) return;
    centre.copyFrom(eye); key.position = eye.subtract(key.direction.scale(200)); map.resetRefreshCounter();
  });
  const addCaster = (m) => { map.renderList.push(m); map.resetRefreshCounter(); };

  /** The light of moment `k` (a key of sky.json). Exposure is set here only, never per frame. */
  function setTime(k) {
    const s = sky.stops[k];
    const look = heavens.set(s);
    const sunAlt = s.sun[0], moonAlt = s.moon[0], night = sunAlt < -4;
    const byMoon = night && moonAlt > 3;
    const from = byMoon ? dirOf(s.moon) : dirOf([Math.max(sunAlt, 2), s.sun[1]]);
    key.direction = from.scale(-1);
    if (!night) {
      const warm = Math.max(0, Math.min(1, (sunAlt - 2) / 25));
      // The sun below the horizon: twilight only, no sunlight and no shadows.
      key.intensity = sunAlt > 0 ? 0.6 + 1.7 * Math.min(1, sunAlt / 25) : 0.0;
      key.diffuse = Color3.Lerp(Color3.FromHexString('#ffb070'), Color3.FromHexString('#ffeacc'), warm);
      hemi.intensity = sunAlt > 0 ? 0.95 : 0.7; hemi.diffuse = Color3.Lerp(look.horizon, Color3.FromHexString('#d6e2f0'), 0.5);
      hemi.groundColor = Color3.FromHexString('#8a7560').scale(sunAlt > 0 ? 1 : 0.6);
      ip.exposure = sunAlt > 0 ? 1.1 : 1.5;
    } else {
      // Full moonlight is some 400,000 times dimmer than the sun: cool, grey, with soft shadows, and seen by rods, which
      // take most of the colour out (scotopic vision). Dim enough that lamps and fires stand out across the valley.
      key.intensity = byMoon ? 0.42 * (s.moonLit ?? 1) : 0.0; key.diffuse = Color3.FromHexString('#a8b6cc');
      hemi.intensity = 0.2; hemi.diffuse = Color3.FromHexString('#4a5670'); hemi.groundColor = Color3.FromHexString('#1a1c22');
      ip.exposure = 1.25;
    }
    // Gold reflects the sky: a soft gold where the sun doesn't reach, all but nothing at night.
    mats.gold.emissiveColor = night ? new Color3(0.006, 0.005, 0.004) : new Color3(0.15, 0.115, 0.06).scale(sunAlt > 0 ? 1 : 0.4);
    key.specular = key.diffuse.scale(night ? 0.3 : 1);   // the glint on gold, marble and water
    ip.colorCurvesEnabled = true; ip.colorCurves.globalSaturation = night && k !== 'upper' ? -62 : 0;   // indoors the lamps keep their colour
    // The key light keeps its shadows on even when dark: switching them off recompiles every material, and while the
    // new shaders compile the old ones are drawn without their shadow map bound (GL_INVALID_OPERATION in the console).
    // A dusty spring afternoon: the haze thickens toward the horizon and takes the colour of the dust (est. from
    // photographs over the Kidron in spring: the Herodium, 12 km off, is a pale outline).
    scene.fogDensity = night ? 0.00005 : 0.00019;
    if (!night) scene.fogColor = Color3.Lerp(look.horizon, Color3.FromHexString('#d9ccb0'), 0.45);
    glow.setEnabled(night);
    altarLight.intensity = night ? 0.9 : 0;
    upper.setLit(night);
    map.resetRefreshCounter();
  }

  // Walking: the grid says where the floor is; you step up or down at most 0.45 m, and never through walls.
  const at = (x, z) => grid.at(x, z);
  function walk(from, x, z, forbid = () => false) {
    const ok = (h, px, pz) => !Number.isNaN(h) && Math.abs(h - from.y) <= 0.46 && !forbid(px, pz);
    const h = at(x, z);
    if (!ok(h, x, z)) {
      const hx = at(x, from.z), hz = at(from.x, z);
      if (ok(hx, x, from.z)) return V(x, hx, from.z);
      if (ok(hz, from.x, z)) return V(from.x, hz, z);
      return from.clone();
    }
    return V(x, h, z);
  }
  onProgress?.(0.85);
  return {
    scene, sky, setTime, walk, at, grid, ground: ground.at, floorAt: at, addCaster, temple, golgotha, upper, city, olives, rocks,
    siloam: city.siloam, captions, ready: [...meshes, ...terrain.meshes], meshes, terrain,
    floors: () => grid.floors(scene),
  };
}

/** The altar's fire, which never went out (Lev. 6:13), and the court lit at night (est.). */
function altarFire() {
  const y = LEVEL.priests + 9 * C;
  // The fire on the altar, which was not to go out (Lev. 6:13; Mishnah Tamid 2), on its top only.
  const fire = [[...T(107, 3.5), 3.2], [...T(113, 1.5), 2.4]].map(([x, z, s]) => [x, y + 0.8, z, s]);
  // The Levites kept watch through the night at twenty-one places round the Mount (Middot 1:1): a fire at each post on
  // the east wall, at its corners and the Shushan Gate (est. places; the five posts of the east side).
  const [sx, sz] = PLATFORM.se, [nx, nz] = PLATFORM.ne, L = Math.hypot(nx - sx, nz - sz), top = LEVEL.court + 25 * C + 1.6;
  // (The gate's post on the wall just south of its tower, which would hide a fire behind it from the Mount of Olives.)
  for (const m of [4, 120, 308, 400, L - 4]) { const t = m / L; fire.push([sx + (nx - sx) * t - 1.5, top + 1.2 + 1.1, sz + (nz - sz) * t, 2.4]); }
  return fire;
}
