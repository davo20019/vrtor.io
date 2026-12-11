// The Rover and Challenger seen from a way off. Their rails, ribs and wires are thinner there than a pixel, so drawn as they
// are they crawl and sparkle as your head moves. From `near` to `far` (m) each gives way to a picture of itself, taken from
// where you stand much finer than the headset can show, and smoothed down to what it can.
import { Color4, Constants, Effect, FreeCamera, Matrix, Mesh, RenderTargetTexture, ShaderMaterial, Texture, Vector3, VertexData } from '@babylonjs/core';

const SIZE = 1024;
/** Drawn only in the picture (no camera looks for it). */
const HIDDEN = 0x10000000, SEEN = 0x0fffffff;

Effect.ShadersStore.afarVertexShader = `
precision highp float;
attribute vec3 position;
uniform mat4 viewProjection;
uniform vec3 cameraPosition;
uniform vec3 centre;
uniform vec3 across;
uniform vec3 upward;
uniform float pull;
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  vec3 p = centre + across * position.x + upward * position.y;
  gl_Position = viewProjection * vec4(p, 1.0);
  // As near as its nearest side, so the ground it stands on doesn't cut it off.
  vec4 q = viewProjection * vec4(p + normalize(cameraPosition - p) * pull, 1.0);
  gl_Position.z = q.z / q.w * gl_Position.w;
}`;
Effect.ShadersStore.afarFragmentShader = `
precision highp float;
varying vec2 vUv;
uniform sampler2D picture;
uniform float fade;
void main() {
  vec4 c = texture2D(picture, vUv) * fade;
  if (c.a < 0.002) discard;
  gl_FragColor = c;
}`;

/**
 * `meshes`: what's drawn; `centre()`: its middle now; `half`: half the side of the square it fits in (m); `pull`: how far its
 * near side stands out from its middle; `exposure()`: how open your eyes are; `stirred()`: a number that changes as it moves.
 */
export function createAfar(scene, name, { meshes, centre, half, pull, near, far, exposure, stirred = () => 0 }) {
  const quad = new Mesh(`${name}-afar`, scene), data = new VertexData();
  data.positions = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0];
  data.indices = [0, 1, 2, 0, 2, 3];
  data.applyToMesh(quad, false);
  quad.isPickable = false;
  quad.alwaysSelectAsActiveMesh = true;
  quad.alphaIndex = 1000;
  quad.isVisible = false;
  const mat = new ShaderMaterial(`${name}-afar`, scene, { vertex: 'afar', fragment: 'afar' }, {
    attributes: ['position'], uniforms: ['viewProjection', 'cameraPosition', 'centre', 'across', 'upward', 'pull', 'fade'], samplers: ['picture'], needAlphaBlending: true,
  });
  mat.alphaMode = Constants.ALPHA_PREMULTIPLIED;
  mat.backFaceCulling = false;
  mat.disableDepthWrite = true;
  mat.setFloat('pull', pull);
  quad.material = mat;

  let map = null, cam = null, takes = 0, shown = 0;
  function make() {
    cam = new FreeCamera(`${name}-afar`, Vector3.Zero(), scene, false);
    cam.inputs.clear();
    cam.layerMask = 0xffffffff;
    map = new RenderTargetTexture(`${name}-afar`, SIZE, scene, { generateMipMaps: true, samplingMode: Texture.TRILINEAR_SAMPLINGMODE, type: Constants.TEXTURETYPE_UNSIGNED_BYTE, generateStencilBuffer: false });
    map.samples = 4;
    map.wrapU = map.wrapV = Texture.CLAMP_ADDRESSMODE;
    map.activeCamera = cam;
    map.clearColor = new Color4(0, 0, 0, 0);
    map.renderList = meshes;
    map.noPrePassRenderer = true;
    mat.setTexture('picture', map);
  }
  const eye = new Vector3(), c = new Vector3(), way = new Vector3(), across = new Vector3(), upward = new Vector3();
  const was = { way: new Vector3(), c: new Vector3(), d: 0, e: 0, s: 0 };
  function take(d, e) {
    was.way.copyFrom(way);
    was.c.copyFrom(c);
    was.d = d;
    was.e = e;
    was.s = stirred();
    cam.position.copyFrom(eye);
    cam.minZ = Math.max(0.5, d - half * 2);
    cam.maxZ = d + half * 2;
    cam.setTarget(c);
    // Square, whatever shape your own view is.
    cam.freezeProjectionMatrix(Matrix.PerspectiveFovLH(2 * Math.atan(half / d), 1, cam.minZ, cam.maxZ));
    Vector3.CrossToRef(Vector3.UpReadOnly, way, across);
    across.normalize().scaleInPlace(half);
    Vector3.CrossToRef(way, across, upward);
    mat.setVector3('centre', c.clone());
    mat.setVector3('across', across.clone());
    mat.setVector3('upward', upward.clone());
    map.render();
    takes++;
  }
  const still = (on) => { for (const m of meshes) m.layerMask = on ? HIDDEN : SEEN; };
  const watch = scene.onBeforeRenderObservable.add(() => {
    if (!meshes[0].isEnabled()) return;
    const view = scene.activeCamera;
    if (!view) return;
    eye.copyFrom(view.globalPosition);
    centre(c);
    c.subtractToRef(eye, way);
    const d = way.length();
    way.scaleInPlace(1 / d);
    let t = Math.max(0, Math.min(1, (d - near) / (far - near)));
    if (t > 0) {
      if (!map) make();
      if (!meshes.every((m) => m.material.isReady(m))) t = 0;
      else {
        // Taken again when you've moved enough to tell, if you're looking its way.
        const e = exposure();
        const old = takes < 3 || Math.abs(d / was.d - 1) > 0.004 || Vector3.Dot(way, was.way) < 1 - 8e-7 || Vector3.DistanceSquared(c, was.c) > 1e-6 || Math.abs(e / was.e - 1) > 0.006 || Math.abs(stirred() - was.s) > 0.02;
        if (old && (takes < 3 || Vector3.Dot(way, view.getDirection(Vector3.Forward())) > 0.2)) take(d, e);
        if (!mat.isReady(quad)) t = 0;
      }
    }
    mat.setFloat('fade', t);
    quad.isVisible = t > 0;
    const on = t >= 1;
    if (on !== shown) { shown = on; still(on); }
  });
  return {
    quad,
    get takes() { return takes; },
    dispose() {
      scene.onBeforeRenderObservable.remove(watch);
      quad.dispose();
      mat.dispose();
      map?.dispose();
      cam?.dispose();
    },
  };
}
