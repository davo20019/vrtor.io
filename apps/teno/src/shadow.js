// The sun's shadows: a depth map of the buildings round you, seen from the sun, drawn again only when you have moved
// far enough or the sun has turned (it is still most of the time, so it costs almost nothing per frame). The people
// keep their own soft shadows (people.js). Its centre snaps to whole texels, so the edges never crawl.
import { Camera, Color4, Constants, Effect, Matrix, RenderTargetTexture, ShaderMaterial, TargetCamera, Texture, Vector3 } from '@babylonjs/core';
import { light, sunShadow } from './shade.js';

const SIZE = 2048, EXTENT = 420, DEPTH = 1200, BIAS = 0.00025;

Effect.ShadersStore.tenoSunDepthVertexShader = `
precision highp float;
attribute vec3 position;
#ifdef INSTANCES
attribute vec4 world0; attribute vec4 world1; attribute vec4 world2; attribute vec4 world3;
#endif
uniform mat4 world;
uniform mat4 viewProjection;
void main() {
#ifdef INSTANCES
  mat4 w = mat4(world0, world1, world2, world3);
#else
  mat4 w = world;
#endif
  gl_Position = viewProjection * w * vec4(position, 1.0);
}`;
Effect.ShadersStore.tenoSunDepthFragmentShader = `
precision highp float;
void main() {
  vec4 e = fract(vec4(1.0, 255.0, 65025.0, 16581375.0) * gl_FragCoord.z);
  gl_FragColor = e - e.yzww * vec4(1.0 / 255.0, 1.0 / 255.0, 1.0 / 255.0, 0.0);
}`;

export class SunShadows {
  /** `casters()` lists the meshes that may throw shadows (with their LOD meshes); they are culled to the map here. */
  constructor(scene, casters) {
    this.scene = scene;
    const cam = new TargetCamera('sun-shadow-cam', new Vector3(0, 500, 0), scene, false);
    cam.mode = Camera.ORTHOGRAPHIC_CAMERA;
    cam.orthoLeft = -EXTENT / 2; cam.orthoRight = EXTENT / 2; cam.orthoTop = EXTENT / 2; cam.orthoBottom = -EXTENT / 2;
    cam.minZ = 1; cam.maxZ = DEPTH;
    this.cam = cam;
    const rtt = new RenderTargetTexture('sun-shadow', SIZE, scene, false, true, Constants.TEXTURETYPE_UNSIGNED_BYTE);
    rtt.updateSamplingMode(Texture.NEAREST_SAMPLINGMODE);
    rtt.wrapU = rtt.wrapV = Texture.CLAMP_ADDRESSMODE;
    rtt.clearColor = new Color4(1, 1, 1, 1);
    rtt.activeCamera = cam;
    rtt.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
    rtt.renderList = [];
    scene.customRenderTargets.push(rtt);
    this.rtt = rtt;
    this.mat = new ShaderMaterial('sun-depth', scene, { vertex: 'tenoSunDepth', fragment: 'tenoSunDepth' }, { attributes: ['position'], uniforms: ['world', 'viewProjection'] });
    this.mat.backFaceCulling = false;
    this.casters = casters;
    this.known = new Set();
    this.centre = null; this.dir = null;
    sunShadow.map = rtt;
  }

  update(eye) {
    const d = light.sunDir;
    if (d.y < 0.03) { sunShadow.params.z = 0; return; }
    const moved = !this.centre || Math.hypot(eye.x - this.centre.x, eye.z - this.centre.z) > EXTENT * 0.18 || Math.abs(eye.y - this.centre.y) > 40;
    const turned = !this.dir || Vector3.Dot(this.dir, d) < 0.99998;
    if (!moved && !turned) return;
    if (moved) this.centre = eye.clone();
    this.dir = d.clone();
    // Look down the sun's rays at the centre; snap the centre to whole texels in the sun's view.
    const fwd = d.scale(-1).normalize();
    const right = Vector3.Cross(Vector3.Up(), fwd).normalize(), up = Vector3.Cross(fwd, right);
    const texel = EXTENT / SIZE;
    const c = this.centre;
    const sr = Math.round(Vector3.Dot(c, right) / texel) * texel, su = Math.round(Vector3.Dot(c, up) / texel) * texel, sf = Vector3.Dot(c, fwd);
    const at = right.scale(sr).add(up.scale(su)).add(fwd.scale(sf));
    this.cam.position.copyFrom(at.subtract(fwd.scale(DEPTH * 0.5)));
    this.cam.upVector.copyFrom(up);
    this.cam.setTarget(at);
    this.cam.getViewMatrix(true);
    // What can throw a shadow into the map.
    const list = [];
    for (const m of this.casters()) {
      if (!m?.getBoundingInfo || m.isDisposed() || !m.isEnabled(false)) continue;
      const bs = m.getBoundingInfo().boundingSphere;
      if (Math.hypot(bs.centerWorld.x - c.x, bs.centerWorld.z - c.z) > EXTENT * 0.75 + bs.radiusWorld) continue;
      list.push(m);
      if (!this.known.has(m)) {
        this.known.add(m);
        this.rtt.setMaterialForRendering(m, this.mat);
        for (const l of m.getLODLevels?.() ?? []) if (l.mesh) this.rtt.setMaterialForRendering(l.mesh, this.mat);
      }
    }
    this.rtt.renderList = list;
    this.rtt.resetRefreshCounter();
    this.cam.getViewMatrix(true).multiplyToRef(this.cam.getProjectionMatrix(true), sunShadow.matrix);
    sunShadow.params.set(1 / SIZE, BIAS, 1);
  }
}
