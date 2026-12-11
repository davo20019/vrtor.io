// The bracing wires are 2 to 3 mm thick: a few metres off they are thinner than a pixel of the headset, and break into
// dots that crawl as your head moves. This keeps each at least about a pixel and a half wide on the retina, however far,
// and lighter the more it is widened, so it looks no heavier.
import { MaterialDefines, MaterialPluginBase } from '@babylonjs/core';

/** The wires' colour in the model (scripts/prepare-flyer.py: #56565a), linear. */
const WIRE = [0.0931, 0.0931, 0.1022];
/** A wire's radius as scanned (m), and the least it may look, in radians. */
const RADIUS = 0.0015;
const LEAST = 0.00055;

class WireDefines extends MaterialDefines {
  WIRES = false;
}

class WirePlugin extends MaterialPluginBase {
  constructor(material) {
    super(material, 'Wires', 200, new WireDefines());
    this._enable(true);
  }
  prepareDefines(defines) { defines.WIRES = true; }
  getClassName() { return 'WirePlugin'; }
  getCustomCode(type) {
    if (type === 'vertex') {
      return {
        CUSTOM_VERTEX_DEFINITIONS: 'varying float vThin;',
        CUSTOM_VERTEX_UPDATE_POSITION: `
          vThin = 0.0;
          #ifdef VERTEXCOLOR
          if (distance(color.rgb, vec3(${WIRE.join(', ')})) < 0.012) {
            float away = distance((world * vec4(positionUpdated, 1.0)).xyz, vEyePosition.xyz);
            float want = min(away * ${LEAST.toFixed(5)}, 0.02);
            positionUpdated += normal * max(0.0, want - ${RADIUS.toFixed(4)});
            vThin = 1.0 - min(1.0, ${RADIUS.toFixed(4)} / max(want, 1e-5));
          }
          #endif`,
      };
    }
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: 'varying float vThin;',
      CUSTOM_FRAGMENT_UPDATE_ALBEDO: 'surfaceAlbedo = mix(surfaceAlbedo, vec3(0.5, 0.48, 0.44), vThin * 0.7);',
    };
  }
}

export const steadyWires = (material) => new WirePlugin(material);
