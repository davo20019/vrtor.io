// Keeps the picture still in a headset. Your head is never quite still, so anything finer than a pixel (a glint on a
// small bump, a texture seen at a slant) lands on a different pixel every frame and sparkles. Edges are smoothed by the
// eye buffer's MSAA; what's drawn inside a surface isn't, so that is done here, for every subject:
//   - shiny surfaces are made rougher just where their normals turn faster than the pixels can show (specular
//     antialiasing), so glints and highlights stop sparkling
//   - textures with mipmaps are sampled along their slant (anisotropy), so floors and walls neither shimmer nor smear
import { ShaderStore, Texture } from '@babylonjs/core';
import '@babylonjs/core/Shaders/ShadersInclude/textureRepetitionFunctions.js';
import '@babylonjs/core/Shaders/ShadersInclude/bumpFragmentMainFunctions.js';
import '@babylonjs/core/Shaders/ShadersInclude/pbrHelperFunctions.js';

/** Headset browsers (xr.js). */
const HEADSET = /OculusBrowser|Quest|Pico|Wolvic|Android XR|\bVR\b/i;
/**
 * How much softer a headset's textures are, in mipmap levels. Half a level takes a third to a half of the sparkle off a
 * detailed painting, and costs little: the eye buffer is finer than the panels show.
 */
const SOFTER = 0.5;
/** The same as a scale on a texture's derivatives, for shaders that give their own (textureGrad); 1 outside a headset. */
export const TEXTURE_SPREAD = HEADSET.test(navigator.userAgent || '') ? 2 ** SOFTER : 1;

// Before anything is compiled: Babylon's materials read their textures through one macro.
if (HEADSET.test(navigator.userAgent || '')) {
  for (const name of ['textureRepetitionFunctions', 'bumpFragmentMainFunctions', 'pbrHelperFunctions']) {
    const store = ShaderStore.IncludesShadersStore;
    if (store[name]) store[name] = store[name].replace('#define TEXRD(s,uv) texture2D(s,uv)', `#define TEXRD(s,uv) texture2D(s,uv,${SOFTER.toFixed(2)})`);
  }
}

/** Samples along a texture's slant: Babylon's own 4 leaves floors shimmering a few metres off. */
const ANISOTROPY = 8;

export function steadyPicture(scene) {
  const limit = scene.getEngine().getCaps().maxAnisotropy || 1;
  const material = (m) => {
    if (m.enableSpecularAntiAliasing === false) m.enableSpecularAntiAliasing = true;
  };
  const texture = (t) => {
    if (t.isCube || t.isRenderTarget || t.noMipmap || t.samplingMode !== Texture.TRILINEAR_SAMPLINGMODE) return;
    const level = Math.min(ANISOTROPY, limit);
    if (t.anisotropicFilteringLevel < level) t.anisotropicFilteringLevel = level;
  };
  scene.materials.forEach(material);
  scene.textures.forEach(texture);
  // Both are announced from their base class's constructor, before their own settings are: those come first.
  scene.onNewMaterialAddedObservable.add((m) => queueMicrotask(() => material(m)));
  scene.onNewTextureAddedObservable.add((t) => queueMicrotask(() => texture(t)));
}
