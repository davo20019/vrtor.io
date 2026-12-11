// The names of the mountains, floating over them: all at once, or the one you point at.
import { Constants, DynamicTexture, Effect, Mesh, ShaderMaterial, Texture, Vector3, VertexData } from '@babylonjs/core';

const W = 512, H = 104, COLS = 2, ROWS = 14;

Effect.ShadersStore.peakNameVertexShader = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
attribute vec2 uv2;
uniform mat4 world;
uniform mat4 viewProjection;
uniform float all;
uniform float one;
varying vec2 vUv;
varying float vA;
void main() {
  vUv = uv;
  vA = max(all, step(abs(uv2.x - one), 0.5));
  gl_Position = vA < 0.5 ? vec4(0.0, 0.0, 2.0, 1.0) : viewProjection * world * vec4(position, 1.0);
}`;
Effect.ShadersStore.peakNameFragmentShader = `
precision highp float;
varying vec2 vUv;
varying float vA;
uniform sampler2D tex;
void main() { vec4 c = texture2D(tex, vUv); gl_FragColor = vec4(c.rgb / max(c.a, 0.001), c.a); }`;

export function createNames(scene) {
  const atlas = new DynamicTexture('names', { width: W * COLS, height: H * ROWS + 8 }, scene, true, Texture.TRILINEAR_SAMPLINGMODE);
  atlas.hasAlpha = true;
  atlas.anisotropicFilteringLevel = 4;
  const AW = W * COLS, AH = H * ROWS + 8;
  const mat = new ShaderMaterial('names', scene, { vertex: 'peakName', fragment: 'peakName' }, { attributes: ['position', 'uv', 'uv2'], uniforms: ['world', 'viewProjection', 'all', 'one'], samplers: ['tex'], needAlphaBlending: true });
  mat.alphaMode = Constants.ALPHA_COMBINE;
  mat.backFaceCulling = false;
  mat.disableDepthWrite = true;
  mat.setTexture('tex', atlas);
  let mesh = null, list = [], all = false, one = -1;

  function apply() {
    mat.setFloat('all', all ? 1 : 0);
    mat.setFloat('one', one);
    mesh?.setEnabled(all || one >= 0);
  }

  return {
    get all() { return all; },
    setAll(v) { all = v; apply(); },
    /** Names for a place: `at` is the place, from the summit. */
    show(stop, plan, at) {
      const eye = new Vector3(0, 1.62, 0), g = atlas.getContext();
      list = plan.names.filter((n) => n[4].includes(stop)).map(([name, tall, p, peak]) => {
        const v = new Vector3(p[0] - at[0], p[1] - at[1], p[2] - at[2]).subtract(eye), dist = v.length();
        return { name, tall, peak, dist, dir: v.scale(1 / dist), az: Math.atan2(v.x, v.z), el: Math.asin(v.y / dist) };
      }).sort((a, b) => a.dist - b.dist);
      g.clearRect(0, 0, AW, AH);
      g.fillStyle = '#fff';
      g.fillRect(0, AH - 6, AW, 6);
      const pos = [], uv = [], id = [], ix = [], placed = [];
      list.slice(0, COLS * ROWS).forEach((n, i) => {
        const cx = (i % COLS) * W, cy = Math.floor(i / COLS) * H;
        const small = `${n.tall.toLocaleString('en-US')} m · ${n.dist < 10000 ? (n.dist / 1000).toFixed(1) : Math.round(n.dist / 1000)} km away`;
        g.textAlign = 'center';
        g.font = `600 ${n.peak ? 46 : 40}px system-ui, sans-serif`;
        const tw = g.measureText(n.name).width;
        g.font = '500 30px system-ui, sans-serif';
        const pw = Math.min(W - 8, Math.max(tw, g.measureText(small).width) + 44);
        g.fillStyle = 'rgba(6,16,34,0.50)';
        g.beginPath();
        g.roundRect(cx + (W - pw) / 2, cy + 3, pw, H - 8, 26);
        g.fill();
        g.shadowColor = 'rgba(4,14,34,0.95)';
        g.shadowBlur = 6;
        for (let k = 0; k < 1; k++) {
          g.fillStyle = '#ffffff';
          g.font = `600 ${n.peak ? 46 : 40}px system-ui, sans-serif`;
          g.fillText(n.name, cx + W / 2, cy + 46);
          g.fillStyle = '#cfe4ff';
          g.font = '500 30px system-ui, sans-serif';
          g.fillText(small, cx + W / 2, cy + 86);
        }
        g.shadowBlur = 0;
        // over its mountain, and clear of the others
        const wide = 0.15, high = (wide * H) / W * 1.0;
        let up = n.el + (n.peak ? 0.035 : 0.022);
        for (let tries = 0; tries < 30; tries++) {
          const hit = placed.find((q) => Math.abs(((n.az - q.az + 9.4248) % 6.2832) - 3.1416) * Math.cos(up) < wide * 1.02 && Math.abs(up - q.up) < high * 1.15);
          if (!hit) break;
          up = hit.up + high * 1.16;
        }
        placed.push({ az: n.az, up });
        n.up = up;
        const R = 2500, right = new Vector3(Math.cos(n.az), 0, -Math.sin(n.az));
        const point = (e, x) => new Vector3(Math.sin(n.az) * Math.cos(e), Math.sin(e), Math.cos(n.az) * Math.cos(e)).add(right.scale(x)).scale(R).add(eye);
        const quad = (a, b, c, d, u0, v0, u1, v1) => {
          const k = pos.length / 3;
          for (const q of [a, b, c, d]) pos.push(q.x, q.y, q.z);
          uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
          id.push(i, 0, i, 0, i, 0, i, 0);
          ix.push(k, k + 1, k + 2, k, k + 2, k + 3);
        };
        quad(point(up, -wide / 2), point(up, wide / 2), point(up + high, wide / 2), point(up + high, -wide / 2), cx / AW, 1 - (cy + H) / AH, (cx + W) / AW, 1 - cy / AH);
        const thin = 0.0009;
        quad(point(n.el + 0.004, -thin), point(n.el + 0.004, thin), point(up + 0.002, thin), point(up + 0.002, -thin), 0.4, 2.5 / AH, 0.6, 3.5 / AH);
      });
      atlas.update();
      mesh?.dispose();
      mesh = new Mesh('names', scene);
      const vd = new VertexData();
      Object.assign(vd, { positions: pos, uvs: uv, uvs2: id, indices: ix });
      vd.applyToMesh(mesh);
      mesh.material = mat;
      mesh.isPickable = false;
      mesh.alwaysSelectAsActiveMesh = true;
      one = -1;
      apply();
    },
    /** The name nearest a direction you are pointing in, if one is close. */
    point(dir) {
      let best = -1, near = 0.05;
      if (dir && !all) list.forEach((n, i) => {
        if (i >= COLS * ROWS) return;
        const c = Vector3.Dot(dir, n.dir), a = Math.acos(Math.min(1, Math.max(-1, c)));
        if (a < near) { near = a; best = i; }
      });
      if (best !== one) { one = best; apply(); }
    },
  };
}
