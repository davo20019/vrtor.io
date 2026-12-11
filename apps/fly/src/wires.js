// The bracing wires are 2 to 3 mm thick: a few metres off they are thinner than a pixel of the headset, and break into
// dots that crawl as your head moves. This keeps each at least about two pixels wide on the retina, however far, and
// lighter by as much as it is widened, so it looks no heavier (the flyer's start view: 1.78% of pixels sparkling, 0.70%).
import { MaterialDefines, MaterialPluginBase, VertexBuffer } from '@babylonjs/core';

/** The wires' colour in the model (scripts/prepare-flyer.py: #56565a), linear. */
const WIRE = [0.0931, 0.0931, 0.1022];
/** A wire's radius as scanned (m), and the least it may look, in radians. */
const RADIUS = 0.0015;
const LEAST = 0.0008;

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
      CUSTOM_FRAGMENT_UPDATE_ALBEDO: 'surfaceAlbedo = mix(surfaceAlbedo, vec3(0.5, 0.48, 0.44), vThin);',
    };
  }
}

export const steadyWires = (material) => new WirePlugin(material);

/**
 * The wires are modelled with a normal per face: pushed out along those, each face moves away on its own and the wire
 * becomes a few loose slivers, seen as a dotted line (3,791 corners, 27,391 vertices). One normal per corner, the
 * average of its faces', widens it as one round wire instead. Only wire vertices change.
 */
export function roundWires(mesh) {
  const P = mesh.getVerticesData(VertexBuffer.PositionKind), N = mesh.getVerticesData(VertexBuffer.NormalKind), C = mesh.getVerticesData(VertexBuffer.ColorKind);
  if (!P || !N || !C) return;
  const n = P.length / 3, stride = C.length / n, sum = new Map(), wires = [];
  for (let i = 0; i < n; i++) {
    if (Math.hypot(C[i * stride] - WIRE[0], C[i * stride + 1] - WIRE[1], C[i * stride + 2] - WIRE[2]) >= 0.012) continue;
    const key = `${P[i * 3].toFixed(5)},${P[i * 3 + 1].toFixed(5)},${P[i * 3 + 2].toFixed(5)}`;
    const s = sum.get(key) ?? [0, 0, 0];
    s[0] += N[i * 3]; s[1] += N[i * 3 + 1]; s[2] += N[i * 3 + 2];
    sum.set(key, s);
    wires.push([i, s]);
  }
  if (!wires.length) return;
  for (const [i, [x, y, z]] of wires) {
    const l = Math.hypot(x, y, z) || 1;
    N[i * 3] = x / l; N[i * 3 + 1] = y / l; N[i * 3 + 2] = z / l;
  }
  mesh.setVerticesData(VertexBuffer.NormalKind, N, false);
}
