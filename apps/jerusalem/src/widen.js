// Textures on surfaces seen nearly edge on (floors, ceilings and walls far off) read with their footprint widened along
// its short side to at least a third of its long side, through textureGrad (notes on flicker: "far ground crawls"):
// anisotropic filtering otherwise keeps every small dark joint or tile edge sharp out there, and it crawls as the head
// moves. Near and square-on, nothing changes.
import { MaterialDefines, MaterialPluginBase } from '@babylonjs/core';
import { TEXTURE_SPREAD } from '@vrtor/xr-shell';

class WidenDefines extends MaterialDefines { WIDEN = false; }

class WidenPlugin extends MaterialPluginBase {
  constructor(material) { super(material, 'Widen', 120, new WidenDefines()); this._enable(true); }
  prepareDefines(defines) { defines.WIDEN = true; }
  getClassName() { return 'WidenPlugin'; }
  getCustomCode(type) {
    if (type !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        vec4 widenRead(sampler2D t, vec2 uv) {
          vec2 dx = dFdx(uv) * ${TEXTURE_SPREAD.toFixed(3)}, dy = dFdy(uv) * ${TEXTURE_SPREAD.toFixed(3)};
          float lx = length(dx), ly = length(dy);
          if (lx < ly) dx *= max(1.0, ly / 3.0 / max(lx, 1e-7)); else dy *= max(1.0, lx / 3.0 / max(ly, 1e-7));
          return textureGrad(t, uv, dx, dy);
        }
        #undef TEXRD
        #define TEXRD(s, uv) widenRead(s, uv)`,
    };
  }
}

export function widen(material) { if (!material.pluginManager?.getPlugin('Widen')) new WidenPlugin(material); }
