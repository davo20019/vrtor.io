// The truck's soft shadow on the turntable. The showroom's light comes from wide softboxes overhead, so the real
// shadow has no edge: a broad dark pool under the body and a tighter, darker one where the tyres meet the floor.
// Both are drawn from the truck's own outline, seen straight from above or below, blurred, and laid on the floor:
// two renders when something moves, nothing otherwise.
import { BlurPostProcess, Camera, Color3, Color4, FreeCamera, MeshBuilder, RenderTargetTexture, StandardMaterial, Texture, Vector2, Vector3 } from '@babylonjs/core';

const SIZE = 512;
const HALF = 4.2;                 // m, the square of floor covered, either way from the truck's centre
const POOLS = [
  // how high above the floor still counts, the blur (pixels), and how dark
  { name: 'pool', reach: 3, blur: 72, dark: 0.5 },
  { name: 'contact', reach: 0.3, blur: 18, dark: 0.55 },
];

/** `meshes`: the truck's. `floor`: the height it stands on. `parent`: what the shadow belongs to. */
export function createGroundShadow(scene, { meshes, floor, parent }) {
  const engine = scene.getEngine();
  const white = new StandardMaterial('ground-shadow-mask', scene);
  white.disableLighting = true;
  white.emissiveColor = Color3.White();
  white.backFaceCulling = false;
  white.fogEnabled = false;
  const targets = POOLS.map(({ name, reach, blur, dark }, i) => {
    const cam = new FreeCamera(`ground-shadow-${name}`, new Vector3(0, floor - 0.02, 0), scene, false);
    cam.mode = Camera.ORTHOGRAPHIC_CAMERA;
    cam.orthoLeft = cam.orthoBottom = -HALF;
    cam.orthoRight = cam.orthoTop = HALF;
    cam.minZ = 0;
    cam.maxZ = reach;
    // From the floor up, so `reach` cuts off what's higher.
    cam.upVector = new Vector3(0, 0, 1);
    cam.setTarget(new Vector3(0, floor + 1, 0));
    const rtt = new RenderTargetTexture(`ground-shadow-${name}`, SIZE, scene, false);
    rtt.clearColor = new Color4(0, 0, 0, 1);
    rtt.activeCamera = cam;
    rtt.renderList = meshes;
    rtt.getCustomRenderList = () => meshes.filter((m) => m.layerMask);     // (batch.js)
    rtt.setMaterialForRendering(meshes, white);
    rtt.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
    rtt.wrapU = rtt.wrapV = Texture.CLAMP_ADDRESSMODE;
    for (const dir of [new Vector2(1, 0), new Vector2(0, 1)]) rtt.addPostProcess(new BlurPostProcess(`ground-shadow-${name}-blur`, dir, blur, 1, null, Texture.BILINEAR_SAMPLINGMODE, engine));
    rtt.getAlphaFromRGB = true;
    rtt.level = dark;
    // Seen from below, left and right are swapped.
    rtt.uScale = -1;
    rtt.uOffset = 1;
    const mat = new StandardMaterial(`ground-shadow-${name}`, scene);
    mat.disableLighting = true;
    mat.diffuseColor = mat.specularColor = mat.emissiveColor = Color3.Black();
    mat.opacityTexture = rtt;
    mat.zOffset = -1 - i;
    const decal = MeshBuilder.CreateGround(`ground-shadow-${name}`, { width: 2 * HALF, height: 2 * HALF }, scene);
    decal.position.y = floor + 0.002 + i * 0.001;
    decal.material = mat;
    decal.parent = parent;
    decal.isPickable = false;
    decal.alphaIndex = i;
    scene.customRenderTargets.push(rtt);              // nothing else asks for it: an opacity texture doesn't
    return rtt;
  });
  // The first draw may come before the mask's shader is compiled: again once it is.
  white.forceCompilationAsync(meshes[0]).then(() => { for (const t of targets) t.resetRefreshCounter(); });
  let turn = 0;
  return {
    /** Something on the truck has moved: one of the two drawn again, so a door swinging costs one extra view a frame. */
    refresh: (all = false) => {
      if (all) for (const t of targets) t.resetRefreshCounter();
      else targets[turn++ % targets.length].resetRefreshCounter();
    },
  };
}
