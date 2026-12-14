// (From apps/pomp/src/leaves.js.)
// Leaves cut out of their cards by the eye buffer's MSAA instead of all or nothing: a leaf's edge is drawn over as many
// of a pixel's samples as it covers, so the shrubs stop sparkling as your head moves.
import { MaterialDefines, MaterialPluginBase } from '@babylonjs/core';

class LeafDefines extends MaterialDefines {
  LEAVES = false;
}

class LeafPlugin extends MaterialPluginBase {
  constructor(material) {
    super(material, 'Leaves', 200, new LeafDefines());
    this._enable(true);
  }
  prepareDefines(defines) { defines.LEAVES = true; }
  getClassName() { return 'LeafPlugin'; }
  getCustomCode(type) {
    if (type === 'vertex') return null;
    return {
      CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR: `
        #ifdef DIFFUSE
        // The cut read 1.5 mip levels softer (flicker notes, dino LEAF_BLUR): alpha to coverage dithers any fractional
        // alpha in a fixed screen pattern, so the edge must not jump from frame to frame as the head moves.
        float leaf = texture2D(diffuseSampler, vDiffuseUV, 1.5).a;
        color.a = clamp((leaf - 0.4) / max(fwidth(leaf), 1e-3) + 0.5, 0.0, 1.0);
        #endif`,
    };
  }
}

/** `mesh`'s material must be alpha tested at a low cut-off (its samples are dropped here, not its pixels). */
// Each mesh that draws (every thin-instanced clone, every LOD level) needs its own call: clones don't copy observers.
export function softLeaves(mesh) {
  if (!mesh.material.pluginManager?.getPlugin('Leaves')) new LeafPlugin(mesh.material);
  const gl = mesh.getEngine()._gl;
  mesh.onBeforeRenderObservable.add(() => gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE));
  mesh.onAfterRenderObservable.add(() => gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE));
}
