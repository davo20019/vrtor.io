// The army: some 1,160 figures out of a few shapes (assets-src/art/qin.py), drawn as instances, each part at three
// levels of detail by how far it is from the eye. Where each stands: models/army.json.
import { Color3, DirectionalLight, HemisphericLight, LoadAssetContainerAsync, Material, MaterialPluginBase, Matrix, PBRMaterial, Quaternion, Texture, Vector3 } from '@babylonjs/core';

const PARTS = ['body', 'robe', 'horse', 'head1', 'head2', 'head3', 'head4'];
const NEAR = [3.2, 11];                          // metres: full detail closer than the first, plain farther than the second
const CLAY = [0.76, 0.695, 0.6];                // the scan's colour is paler than the men look in the hall's light
const NECK = new Vector3(0, 1.592, -0.075);      // the chin over a figure's place

/** The light of a trench: less of it lower down, the men shading one another. */
class Trench extends MaterialPluginBase {
  constructor(material) {
    super(material, 'Trench', 200, { TRENCH: false });
    this._enable(true);
  }
  getClassName() { return 'Trench'; }
  prepareDefines(defines) { defines.TRENCH = true; }
  getCustomCode(type) {
    if (type !== 'fragment') return null;
    return { CUSTOM_FRAGMENT_UPDATE_ALBEDO: 'surfaceAlbedo *= mix(.30, 1., smoothstep(-.1, 1.7, vPositionW.y));' };
  }
}

export async function createArmy(x) {
  const { scene, base } = x;
  const men = await (await fetch(`${base}models/army.json`)).json();
  const pic = (file, linear) => {
    const t = new Texture(`${base}models/${file}.ktx2`, scene, { invertY: false, gammaSpace: !linear });
    t.anisotropicFilteringLevel = 4;
    return t;
  };

  // Daylight from the roof, for the figures only: the room's own is baked.
  const sky = new HemisphericLight('sky', new Vector3(0, 1, -0.25), scene);
  sky.diffuse = new Color3(1, 0.985, 0.96);
  sky.groundColor = new Color3(0.36, 0.31, 0.26);
  sky.specular = Color3.Black();
  sky.intensity = 1.4;
  const ridge = new DirectionalLight('ridge', new Vector3(0.12, -1, 0.5), scene);
  ridge.diffuse = new Color3(1, 0.98, 0.94);
  ridge.specular = new Color3(0.2, 0.2, 0.2);
  ridge.intensity = 1.25;

  const parts = {};
  let done = 0;
  await Promise.all(PARTS.map(async (name) => {
    const box = await LoadAssetContainerAsync(`${base}models/${name}.glb`, scene);
    box.addAllToScene();
    const mat = new PBRMaterial(`clay-${name}`, scene);
    mat.albedoTexture = pic(`${name}_color`);
    mat.bumpTexture = pic(`${name}_normal`, true);
    mat.invertNormalMapX = true;
    mat.metallic = 0;
    mat.roughness = 0.92;
    mat.environmentIntensity = 0;
    new Trench(mat);
    const levels = [];
    for (const m of box.meshes.filter((q) => q.getTotalVertices())) {
      const world = m.computeWorldMatrix(true).multiply(Matrix.RotationY(Math.PI));
      m.parent = null;
      m.rotationQuaternion = null;
      m.position.setAll(0); m.rotation.setAll(0); m.scaling.setAll(1);
      m.bakeTransformIntoVertices(world);
      m.material = mat;
      m.sideOrientation = Material.ClockWiseSideOrientation; // the loader's mirror is in the vertices now
      m.isPickable = false;
      m.alwaysSelectAsActiveMesh = true;
      levels[Number(m.name.match(/_(\d)/)[1])] = m;
    }
    for (const n of box.rootNodes) if (!n.getTotalVertices?.()) n.dispose(true);
    parts[name] = levels;
    x.say(`Raising the army ${Math.round((++done / PARTS.length) * 100)}%`);
  }));

  // Each part that is drawn: which shape, its place, its shade.
  const use = [];
  const one = Vector3.One(), q = new Quaternion();
  for (const [px, pz, turn, kind, head, scale, tone] of men) {
    const r = Math.abs(Math.sin(px * 91.7 + pz * 37.3)), r2 = Math.abs(Math.sin(px * 13.1 + pz * 71.9));
    const a = (-turn * Math.PI) / 180;
    Quaternion.RotationYawPitchRollToRef(a, 0, 0, q);
    const body = Matrix.Compose(one.scale(scale), q, new Vector3(px, 0, pz));
    // some pinker, some greyer
    const shade = [tone * CLAY[0] * (0.98 + 0.06 * r2), tone * CLAY[1], tone * CLAY[2] * (1.02 - 0.06 * r2), 1];
    use.push({ part: ['body', 'robe', 'horse'][kind], m: body, shade, px, pz });
    if (head) use.push({ part: `head${head}`, m: Matrix.RotationY((r - 0.5) * 0.26).multiply(Matrix.Translation(NECK.x, NECK.y, NECK.z)).multiply(body), shade, px, pz });
  }
  const sets = {};
  for (const name of PARTS) {
    const mine = use.filter((u) => u.part === name);
    sets[name] = { mine, levels: parts[name].map((mesh) => {
      const mat = new Float32Array(16 * mine.length), col = new Float32Array(4 * mine.length);
      mesh.thinInstanceSetBuffer('matrix', mat, 16, false);
      mesh.thinInstanceSetBuffer('color', col, 4, false);
      return { mesh, mat, col };
    }) };
  }
  const last = new Vector3(1e9, 0, 0);
  function sort(eye) {
    if (Vector3.DistanceSquared(eye, last) < 0.3) return;
    last.copyFrom(eye);
    for (const { mine, levels } of Object.values(sets)) {
      const k = [0, 0, 0];
      for (const u of mine) {
        const d = Math.hypot(u.px - eye.x, u.pz - eye.z, 1.2 - eye.y);
        const l = d < NEAR[0] ? 0 : d < NEAR[1] ? 1 : 2;
        u.m.copyToArray(levels[l].mat, 16 * k[l]);
        levels[l].col.set(u.shade, 4 * k[l]);
        k[l]++;
      }
      levels.forEach(({ mesh }, l) => {
        mesh.setEnabled(k[l] > 0);
        mesh.thinInstanceCount = Math.max(1, k[l]); // never none: the material would be made without the men's shades
        mesh.thinInstanceBufferUpdated('matrix');
        mesh.thinInstanceBufferUpdated('color');
      });
    }
  }
  sort(new Vector3(0, 6.6, -2));
  return { sort, men, count: men.length };
}
