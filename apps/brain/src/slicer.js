// The microscope's pictures, one at a time on a sheet you slide through.
import { Constants, DynamicTexture, MeshBuilder, ShaderMaterial, Effect, Texture } from '@babylonjs/core';
import { TEXTURE_SPREAD } from '@vrtor/xr-shell';
import { url } from './load.js';

Effect.ShadersStore.sheetVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 worldViewProjection;
varying vec2 vUv;
void main() { vUv = uv; gl_Position = worldViewProjection * vec4(position, 1.0); }`;
Effect.ShadersStore.sheetFragmentShader = `
precision highp float;
varying vec2 vUv;
uniform sampler2D sheet;
uniform float bright;
uniform float spread;
uniform float added;
void main() {
  vec3 c = textureGrad(sheet, vUv, dFdx(vUv) * spread, dFdy(vUv) * spread).rgb * bright;
  // Astrocytes are tinted violet in the pictures, but hidden while a picture is up, so they go grey here too.
  c = mix(c, vec3(dot(c, vec3(0.3, 0.5, 0.2))), clamp((c.b - 1.08 * max(c.r, c.g)) * 9.0, 0.0, 1.0));
  // Its edges melt away, so it's a window and not a board.
  vec2 e = min(vUv, 1.0 - vUv);
  float a = smoothstep(0.0, 0.02, min(e.x, e.y));
  gl_FragColor = vec4(c, added > 0.5 ? 1.0 : a);
}`;

export function createSheet(scene, texture, { added = false, bright = 0.7 } = {}) {
  const mesh = MeshBuilder.CreatePlane('sheet', { size: 1 }, scene);
  const mat = new ShaderMaterial('sheet', scene, 'sheet', { attributes: ['position', 'uv'], uniforms: ['worldViewProjection', 'bright', 'spread', 'added'], samplers: ['sheet'], needAlphaBlending: true });
  mat.backFaceCulling = false;
  mat.alphaMode = added ? Constants.ALPHA_ADD : Constants.ALPHA_COMBINE;
  mat.needDepthPrePass = false;
  mat.forceDepthWrite = !added;
  mat.setTexture('sheet', texture).setFloat('bright', bright).setFloat('spread', TEXTURE_SPREAD).setFloat('added', added ? 1 : 0);
  mesh.material = mat;
  mesh.isPickable = false;
  mesh.setEnabled(false);
  return { mesh, mat };
}

/** `name(i)`: a picture's file; `zs`: where each one lies; `box`: [x, y, width, height] in the parent's units. */
export function createSlicer(scene, parent, { zs, name, box, px, bright }) {
  const texture = new DynamicTexture('slices', { width: px[0], height: px[1] }, scene, true, Texture.TRILINEAR_SAMPLINGMODE);
  texture.anisotropicFilteringLevel = 8;
  texture.wrapU = texture.wrapV = Texture.CLAMP_ADDRESSMODE;
  const { mesh } = createSheet(scene, texture, { bright });
  mesh.parent = parent;
  mesh.position.set(box[0], box[1], zs[0]);
  mesh.scaling.set(box[2], box[3], 1);
  const files = new Map();      // fetched, not yet opened
  let shown = -1, wanted = 0, busy = false;
  const file = (i) => {
    if (!files.has(i)) files.set(i, fetch(url(name(i))).then((r) => { if (!r.ok) throw new Error(`${name(i)}: ${r.status}`); return r.blob(); }).catch((e) => { files.delete(i); throw e; }));
    return files.get(i);
  };
  async function show() {
    if (busy) return;
    busy = true;
    try {
      while (shown !== wanted) {
        const i = wanted, picture = await createImageBitmap(await file(i));
        texture.getContext().drawImage(picture, 0, 0, px[0], px[1]);
        picture.close();
        texture.update(true);
        mesh.position.z = zs[i];
        shown = i;
        for (const j of [i + 1, i - 1, i + 2, i + 3]) if (zs[j] !== undefined) file(j).catch(() => undefined);
      }
    } catch (e) { console.warn('slice', e); } finally { busy = false; }
  }
  return {
    mesh, count: zs.length,
    get k() { return wanted / (zs.length - 1); },
    set k(v) { wanted = Math.round(Math.max(0, Math.min(1, v)) * (zs.length - 1)); show(); },
    get at() { return zs[wanted]; },
    get index() { return wanted; },
    set on(v) { mesh.setEnabled(v); if (v) show(); },
    get on() { return mesh.isEnabled(false); },
  };
}
