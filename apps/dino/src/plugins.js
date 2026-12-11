// Small additions to Babylon's materials: skin and bones that give way to each other along a moving edge, a part of the
// skeleton that lights up, hair and leaves with soft edges that stir.
import { MaterialPluginBase } from '@babylonjs/core';

const NOISE = `
float dN(vec3 p) { return sin(p.x * 9.0 + sin(p.y * 7.0)) * 0.5 + sin(p.y * 13.0 + p.x * 5.0) * 0.3 + sin(p.y * 29.0 - p.x * 23.0) * 0.2; }`;

/** `edge`: { z, base, on }: shown only tailward (side 1) or headward (side -1) of z, or whole (side 0: much quicker, as
 *  nothing need be thrown away). Shared by everything on one animal. */
export class Sweep extends MaterialPluginBase {
  constructor(m, edge, side, part = null) {
    super(m, 'Sweep', 190, { SWEEP: false, SWEEPPART: false, SWEEPWHOLE: false }, false);
    this.edge = edge;
    this.side = side;
    this.part = part;
    this._pluginManager._addPlugin(this);    // only now: it asks for the code at once
    this._enable(true);
  }
  getClassName() { return 'Sweep'; }
  prepareDefines(d) { d.SWEEP = true; d.SWEEPPART = !!this.part; d.SWEEPWHOLE = !this.side; }
  getAttributes(a) { if (this.part) a.push('color'); }
  getUniforms() { return { ubo: [{ name: 'sweepEdge', size: 4, type: 'vec4' }], fragment: 'uniform vec4 sweepEdge;' }; }
  bindForSubMesh(ubo) { ubo.updateFloat4('sweepEdge', this.edge.z + this.edge.base, this.side, this.part ? this.part.id : -1, this.edge.on ? 1 : 0); }
  getCustomCode(type) {
    if (type === 'vertex') {
      return this.part ? {
        CUSTOM_VERTEX_DEFINITIONS: 'attribute vec4 color;\nvarying float vPart;',
        CUSTOM_VERTEX_MAIN_END: 'vPart = color.r * 63.75;',
      } : null;
    }
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `${NOISE}${this.part ? '\nvarying float vPart;' : ''}`,
      CUSTOM_FRAGMENT_MAIN_BEGIN: !this.side ? '' : 'if (sweepEdge.w > 0.5 && (sweepEdge.x - vPositionW.z + 0.045 * dN(vPositionW)) * sweepEdge.y < 0.0) discard;',
      ...(this.part ? {
        CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
          float lit = 1.0 - step(0.4, abs(vPart - sweepEdge.z));
          finalDiffuse = mix(finalDiffuse, finalDiffuse * vec3(1.35, 1.12, 0.7) + vec3(0.10, 0.055, 0.0), lit);`,
      } : {}),
    };
  }
}

/** Cut-out hair or leaves with MSAA edges, stirred by the wind. `sway`: { t } seconds, `reach` metres at the tip. */
export class Soft extends MaterialPluginBase {
  constructor(m, sway, reach = 0.02, tip = 'uv.y * uv.y') {
    super(m, 'Soft', 200, { SOFT: false }, false);
    this.sway = sway;
    this.reach = reach;
    this.tip = tip;
    this._pluginManager._addPlugin(this);    // only now: it asks for the code at once
    this._enable(true);
  }
  getClassName() { return 'Soft'; }
  prepareDefines(d) { d.SOFT = true; }
  getUniforms() { return { ubo: [{ name: 'softSway', size: 2, type: 'vec2' }], vertex: 'uniform vec2 softSway;' }; }
  bindForSubMesh(ubo) { ubo.updateFloat2('softSway', this.sway.t, this.reach); }
  getCustomCode(type) {
    if (type === 'vertex') {
      return {
        CUSTOM_VERTEX_UPDATE_WORLDPOS: `
          { float k = ${this.tip} * softSway.y; vec3 w = worldPos.xyz;
            worldPos.x += k * (sin(softSway.x * 1.3 + w.z * 1.7 + w.y * 0.6) + 0.5 * sin(softSway.x * 3.1 + w.x * 5.0 + w.z * 3.0));
            worldPos.z += k * 0.7 * sin(softSway.x * 1.7 + w.x * 2.1 + w.y); }`,
      };
    }
    return {
      CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR: `
        #ifdef ALBEDO
        { float leaf = texture2D(albedoSampler, vAlbedoUV).a;
          finalColor.a = clamp((leaf - 0.4) / max(fwidth(leaf), 1e-3) + 0.5, 0.0, 1.0); }
        #endif`,
    };
  }
}

/** Alpha to coverage while these meshes draw. */
export function covered(mesh) {
  const gl = mesh.getEngine()._gl;
  mesh.onBeforeRenderObservable.add(() => gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE));
  mesh.onAfterRenderObservable.add(() => gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE));
}
