// A museum hall for the skeletons, after dark: lamps on the bones, and one long wall lit blue-green like the sea, which
// they stand out against. It isn't a copy of the Pisa museum's Cetacean Gallery; it's drawn in code. The hall runs along
// Z (the way the skeletons face); the lit wall is -X, behind the skeletons from where you first stand.
import {
  Color3,
  Color4,
  DirectionalLight,
  DynamicTexture,
  HemisphericLight,
  ImageProcessingConfiguration,
  Mesh,
  MeshBuilder,
  RenderTargetTexture,
  Scene,
  ShadowGenerator,
  StandardMaterial,
  Texture,
  Vector3,
} from '@babylonjs/core';

export const HALL = { width: 18, length: 36, height: 7.5 };
const WALL = '#24323b';
const FLOOR = '#616a70';

export function createScene(engine) {
  const scene = new Scene(engine);
  scene.clearColor = Color4.FromHexString('#0b151bff');
  scene.ambientColor = new Color3(0.32, 0.32, 0.32);
  const ip = scene.imageProcessingConfiguration;
  ip.toneMappingEnabled = true;
  ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
  ip.exposure = 1.35;
  ip.contrast = 1.12;
  ip.vignetteEnabled = false;
  const anisotropy = Math.min(16, engine.getCaps().maxAnisotropy || 4);
  scene.onNewTextureAddedObservable.add((t) => (t.anisotropicFilteringLevel = Math.max(t.anisotropicFilteringLevel, anisotropy)));
  return scene;
}

export function buildWorld(scene) {
  const hemi = new HemisphericLight('hemi', new Vector3(0.15, 1, 0.1), scene);
  hemi.diffuse = Color3.FromHexString('#b9cdd6');
  hemi.groundColor = Color3.FromHexString('#3c5660');
  hemi.specular = Color3.Black();
  hemi.intensity = 0.85;

  // The lamps on the bones: warm, high, from the visitors' side.
  const sun = new DirectionalLight('sun', new Vector3(-0.62, -1, -0.30).normalize(), scene);
  sun.position = new Vector3(6, 14, 4);
  sun.diffuse = Color3.FromHexString('#ffe9cf');
  sun.intensity = 2.6;
  // And the sea wall's glow, along their far edges.
  const rim = new DirectionalLight('rim', new Vector3(1, -0.15, 0.1).normalize(), scene);
  rim.diffuse = Color3.FromHexString('#4fb3c4');
  rim.specular = Color3.FromHexString('#4fb3c4');
  rim.intensity = 1.2;
  const shadows = new ShadowGenerator(2048, sun);
  shadows.usePercentageCloserFiltering = true;
  shadows.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
  shadows.bias = 0.002;
  shadows.normalBias = 0.02;
  shadows.darkness = 0.25;
  sun.autoCalcShadowZBounds = true;

  const ground = floor(scene);
  ground.receiveShadows = true;
  hall(scene);
  seaWall(scene);
  lamps(scene);
  title(scene);

  return {
    ground,
    shadows,
    /** Platforms people can step onto (teleport targets besides the floor). */
    floors: [ground],
    /** Redraw the shadow map once (the scene is still; call after anything moves). */
    refreshShadows() {
      shadows.getShadowMap().refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
      shadows.getShadowMap().resetRefreshCounter();
    },
    platform: (name, x, z, width, depth) => platform(scene, name, x, z, width, depth),
  };
}

function flat(scene, name, hex, { emissive = 0.18, specular = 0.03 } = {}) {
  const mat = new StandardMaterial(name, scene);
  mat.diffuseColor = Color3.FromHexString(hex);
  // Pale painted walls in a bright room: the shaded sides don't go grey.
  mat.emissiveColor = Color3.FromHexString(hex).scale(emissive);
  mat.specularColor = new Color3(specular, specular, specular);
  return mat;
}

/** Pale stone with faint speckles and the joints of large tiles. */
function floor(scene) {
  const ground = MeshBuilder.CreateGround('floor', { width: HALL.width, height: HALL.length }, scene);
  const size = 512;
  const tex = new DynamicTexture('floor', size, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = FLOOR;
  ctx.fillRect(0, 0, size, size);
  // A fixed pattern (no Math.random), so every visitor sees the same floor.
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 2600; i++) {
    const shade = 60 + Math.floor(rand() * 50);
    ctx.fillStyle = `rgba(${shade},${shade + 4},${shade + 6},0.22)`;
    ctx.fillRect(rand() * size, rand() * size, 1 + rand() * 2.5, 1 + rand() * 2.5);
  }
  ctx.strokeStyle = 'rgba(40,46,50,0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, size - 2, size - 2);
  tex.update();
  tex.wrapU = tex.wrapV = Texture.WRAP_ADDRESSMODE;
  // One texture tile is one 1.5 m floor tile.
  tex.uScale = HALL.width / 1.5;
  tex.vScale = HALL.length / 1.5;
  const mat = new StandardMaterial('floor', scene);
  mat.diffuseTexture = tex;
  mat.specularColor = new Color3(0.10, 0.10, 0.10);
  mat.specularPower = 48;
  mat.emissiveColor = Color3.FromHexString(FLOOR).scale(0.08);
  ground.material = mat;
  ground.freezeWorldMatrix();
  return ground;
}

function hall(scene) {
  const { width, length, height } = HALL;
  const wall = flat(scene, 'wall', WALL);
  const parts = [];
  const box = (name, w, h, d, x, y, z) => {
    const b = MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
    b.position.set(x, y, z);
    parts.push(b);
    return b;
  };
  box('wall-east', 0.3, height, length, width / 2 + 0.15, height / 2, 0);
  box('wall-west', 0.3, height, length, -width / 2 - 0.15, height / 2, 0);
  box('wall-north', width, height, 0.3, 0, height / 2, length / 2 + 0.15);
  box('wall-south', width, height, 0.3, 0, height / 2, -length / 2 - 0.15);
  const walls = Mesh.MergeMeshes(parts, true, true, undefined, false, false);
  walls.name = 'walls';
  walls.material = wall;
  walls.isPickable = false;
  walls.freezeWorldMatrix();

  // Ceiling, with dark baseboards along the walls.
  const ceiling = MeshBuilder.CreatePlane('ceiling', { width, height: length, sideOrientation: Mesh.DOUBLESIDE }, scene);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = height;
  ceiling.material = flat(scene, 'ceiling', '#131c22', { emissive: 0.05 });
  ceiling.isPickable = false;
  const base = [];
  for (const [w, d, x, z] of [[0.04, length, -width / 2 + 0.02, 0], [0.04, length, width / 2 - 0.02, 0], [width, 0.04, 0, length / 2 - 0.02], [width, 0.04, 0, -length / 2 + 0.02]]) {
    const b = MeshBuilder.CreateBox('base', { width: w, height: 0.12, depth: d }, scene);
    b.position.set(x, 0.06, z);
    base.push(b);
  }
  const baseboards = Mesh.MergeMeshes(base, true);
  baseboards.material = flat(scene, 'baseboard', '#0e1418', { emissive: 0.1 });
  baseboards.isPickable = false;
}

/** The long wall behind the skeletons: the sea's light, from the surface down to the deep. */
function seaWall(scene) {
  const { width, length, height } = HALL;
  const tex = new DynamicTexture('sea-wall', { width: 512, height: 256 }, scene, true);
  const ctx = tex.getContext();
  const img = ctx.createImageData(512, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 512; x++) {
      const v = 1 - y / 255;
      // Brightest in the middle of its length, up high; shafts of light slanting down.
      const across = Math.exp(-(((x / 511 - 0.5) / 0.30) ** 2));
      const s = x / 511 + (1 - v) * 0.06;
      const shaft = 0.5 + 0.5 * Math.sin(s * 70) * Math.sin(s * 29 + 1);
      const up = v * v;
      const k = 0.20 + up * (0.30 + 0.70 * across) * (0.82 + 0.18 * shaft);
      const o = (y * 512 + x) * 4;
      img.data[o] = 255 * Math.min(1, 0.02 + k * k * 0.42);
      img.data[o + 1] = 255 * Math.min(1, 0.06 + k * 0.62);
      img.data[o + 2] = 255 * Math.min(1, 0.09 + k * 0.68);
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  tex.update();
  const mat = new StandardMaterial('sea-wall', scene);
  mat.disableLighting = true;
  mat.emissiveTexture = tex;
  const p = MeshBuilder.CreatePlane('sea-wall', { width: length - 3, height: height - 1.1 }, scene);
  p.position.set(-width / 2 + 0.02, height / 2 + 0.05, 0);
  p.rotation.y = -Math.PI / 2;
  p.material = mat;
  p.isPickable = false;
}

/** Lamps in the dark ceiling, over the visitors' side. */
function lamps(scene) {
  const mat = new StandardMaterial('lamp', scene);
  mat.disableLighting = true;
  mat.emissiveColor = Color3.FromHexString('#ffe9cf');
  const list = [];
  for (let z = -9; z <= 9; z += 3) {
    const d = MeshBuilder.CreateDisc('lamp', { radius: 0.16, tessellation: 24, sideOrientation: Mesh.DOUBLESIDE }, scene);
    d.rotation.x = Math.PI / 2;
    d.position.set(4, HALL.height - 0.02, z);
    list.push(d);
  }
  const all = Mesh.MergeMeshes(list, true);
  all.material = mat;
  all.isPickable = false;
}

/** The gallery's title on the far wall, ahead of the skeletons. */
function title(scene) {
  const w = 2048;
  const h = 512;
  const tex = new DynamicTexture('title', { width: w, height: h }, scene, true);
  const ctx = tex.getContext();
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#f1ede2';
  ctx.textAlign = 'center';
  ctx.font = 'italic 600 190px Georgia, "Times New Roman", serif';
  ctx.fillText('Orcinus orca', w / 2, 250);
  ctx.font = '500 78px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillStyle = '#9fc3cb';
  ctx.fillText('KILLER WHALE  ·  THE LARGEST DOLPHIN', w / 2, 400);
  tex.update();
  tex.hasAlpha = true;
  const mat = new StandardMaterial('title', scene);
  mat.diffuseTexture = tex;
  mat.useAlphaFromDiffuseTexture = true;
  mat.emissiveTexture = tex;
  mat.emissiveColor = new Color3(0.7, 0.7, 0.7);
  mat.specularColor = Color3.Black();
  const plane = MeshBuilder.CreatePlane('title', { width: 7, height: 1.75 }, scene);
  plane.position.set(0, 4.6, HALL.length / 2 - 0.01);
  plane.material = mat;
  plane.isPickable = false;
}

/** A low dark platform a skeleton stands over; people can step up onto its edge. */
function platform(scene, name, x, z, width, depth) {
  const p = MeshBuilder.CreateBox(name, { width, height: 0.12, depth }, scene);
  p.position.set(x, 0.06, z);
  p.material = flat(scene, `${name}-mat`, '#15191c', { emissive: 0.05, specular: 0.08 });
  p.receiveShadows = true;
  p.isPickable = false;
  p.freezeWorldMatrix();
  return p;
}
