// The shore you stand on at Capernaum, near by: black basalt cobbles and boulders along the water, tufts and scrub up the
// slope. The stones are photo-scans and the leaves photographs (packages/nature), in this lake's light and air. Where each
// one lies is made up; what the shore is made of isn't (basalt, field and beach alike).
import { Mesh, ShaderMaterial, Texture, VertexData } from '@babylonjs/core';
import { dice, grassUrl, plantsUrl, shrub, stones, stonesUrl, tuft } from '@vrtor/nature';
import { AIR_UNIFORMS } from './sky.js';

/** Heights on the drawn ground within `reach` of (x, z), from the land's own triangles. */
function patch(land, x, z, reach) {
  const p = land.mesh.getVerticesData('position'), ix = land.mesh.getIndices(), tris = [];
  for (let i = 0; i < ix.length; i += 3) {
    const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3;
    const x0 = Math.min(p[a], p[b], p[c]), x1 = Math.max(p[a], p[b], p[c]), z0 = Math.min(p[a + 2], p[b + 2], p[c + 2]), z1 = Math.max(p[a + 2], p[b + 2], p[c + 2]);
    if (x1 > x - reach && x0 < x + reach && z1 > z - reach && z0 < z + reach) tris.push([a, b, c, x0, x1, z0, z1]);
  }
  return (px, pz) => {
    for (const [a, b, c, x0, x1, z0, z1] of tris) {
      if (px < x0 || px > x1 || pz < z0 || pz > z1) continue;
      const d = (p[b + 2] - p[c + 2]) * (p[a] - p[c]) + (p[c] - p[b]) * (p[a + 2] - p[c + 2]);
      const u = ((p[b + 2] - p[c + 2]) * (px - p[c]) + (p[c] - p[b]) * (pz - p[c + 2])) / d, v = ((p[c + 2] - p[a + 2]) * (px - p[c]) + (p[a] - p[c]) * (pz - p[c + 2])) / d;
      if (u >= -1e-4 && v >= -1e-4 && u + v <= 1.0001) return u * p[a + 1] + v * p[b + 1] + (1 - u - v) * p[c + 1];
    }
    return NaN;
  };
}

export function createShore(scene, land, air, root, [cx, cz]) {
  const at = patch(land, cx, cz, 130), rnd = dice(3011), out = [];
  const gather = () => ({ positions: [], normals: [], uvs: [], colors: [], indices: [] });
  const add = (to, s, x, y, z, w, h, turn, tint) => {
    const c = Math.cos(turn), q = Math.sin(turn), first = to.positions.length / 3;
    for (let i = 0; i < s.p.length; i += 3) {
      to.positions.push(x + (s.p[i] * c + s.p[i + 2] * q) * w, y + s.p[i + 1] * h, z + (s.p[i + 2] * c - s.p[i] * q) * w);
      to.normals.push(s.n[i] * c + s.n[i + 2] * q, s.n[i + 1], s.n[i + 2] * c - s.n[i] * q);
      const k = s.c ? s.c.slice((i / 3) * 4, (i / 3) * 4 + 3) : [1, 1, 1];
      to.colors.push(tint[0] * k[0], tint[1] * k[1], tint[2] * k[2], 1);
    }
    to.uvs.push(...s.u);
    for (const i of s.i) to.indices.push(i + first);
  };
  const rocks = gather(), leaves = gather(), grass = gather(), kinds = [stones.rockA, stones.rockB];
  const take = (m) => {
    const s = { p: m.getVerticesData('position'), n: m.getVerticesData('normal'), u: [...m.getVerticesData('uv')], c: m.getVerticesData('color'), i: [...m.getIndices()] };
    m.dispose();
    return s;
  };
  const bushes = [5, 6].map((seed) => take(shrub(scene, { seed, sprays: 26, size: 0.8 }))), tufts = [1, 2, 3, 4].map((seed) => take(tuft(scene, { seed })));
  // Thick at the water's edge, thinning up the slope; more of them near where you stand.
  for (let i = 0; i < 60000 && rocks.positions.length < 3 * 90000; i++) {
    const r = 1.6 + 60 * rnd() ** 1.35, a = rnd() * 6.283, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, y = at(x, z);
    if (!(y > -0.5) || y > 7) continue;
    const beach = Math.exp(-((y - 0.15) ** 2) / 0.22), chance = 0.02 + 0.9 * beach;
    if (rnd() > chance) continue;
    const big = rnd(), w = (big < 0.93 ? 0.08 + rnd() ** 2 * 0.28 : 0.35 + rnd() * 0.65) * (1 + r * 0.006), l = 0.75 + rnd() * 0.5, wet = y < 0.12 ? 0.55 : 1;
    add(rocks, kinds[rnd() < 0.5 ? 0 : 1], x, y - w * 0.16, z, w, w * (0.6 + rnd() * 0.4), rnd() * 6.3, [0.105 * l * wet, 0.098 * l * wet, 0.092 * l * wet]);
  }
  for (let i = 0; i < 60000 && grass.positions.length < 3 * 62000; i++) {
    const r = 1.8 + 75 * rnd() ** 1.25, a = rnd() * 6.283, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, y = at(x, z);
    if (!(y > 0.5)) continue;
    const clump = Math.sin(x * 0.39 + 1) * Math.sin(z * 0.43) + 0.5 * Math.sin(x * 0.11 - z * 0.09), up = Math.min(1, (y - 0.4) / 1.4);
    if (rnd() > (0.42 + clump * 0.6) * up) continue;
    const dry = rnd() ** 2, l = 0.40 + rnd() * 0.28;
    if (rnd() < 0.02 && r > 8) { const w = 0.45 + rnd() * 0.6; add(leaves, bushes[i % 2], x, y - w * 0.25, z, w, w * 0.85, rnd() * 6.3, [l * 0.9, l * 0.95, l * 0.8]); continue; }
    const w = 0.32 + rnd() * 0.42;
    add(grass, tufts[i % 4], x, y, z, w, w * (0.5 + rnd() * 0.55), rnd() * 6.3, [l * (0.9 + 0.7 * dry), l * (0.92 + 0.35 * dry), l * 0.85]);
  }
  for (const [name, data, url] of [['shore-stones', rocks, stonesUrl], ['shore-scrub', leaves, plantsUrl], ['shore-grass', grass, grassUrl]]) {
    const leaf = name !== 'shore-stones', m = new Mesh(name, scene), d = new VertexData();
    Object.assign(d, data); d.applyToMesh(m);
    m.parent = root; m.isPickable = false;
    const mat = new ShaderMaterial(name, scene, {
      vertexSource: /* glsl */ `precision highp float;
        attribute vec3 position, normal; attribute vec2 uv; attribute vec4 color;
        uniform mat4 world, viewProjection;
        varying vec3 vP, vN, vC; varying vec2 vU;
        void main() { vP = position; vN = normal; vC = color.rgb; vU = uv; gl_Position = viewProjection * world * vec4(position, 1.0); }`,
      fragmentSource: /* glsl */ `precision highp float;
        varying vec3 vP, vN, vC; varying vec2 vU;
        uniform sampler2D uMap; uniform vec3 uEye;
        #include<galileeAir>
        void main() {
          vec4 t = texture2D(uMap, vU, 0.5);
          vec3 v = vP - uEye, n = normalize(vN); float dist = length(v), alpha = 1.0;
          ${leaf ? `
          vec2 px = fwidth(vU) * ${name === 'shore-grass' ? '1.0' : '3.0'};
          float far = 1.0 - smoothstep(18.0, 60.0, 1.0 / max(max(px.x, px.y), 1e-5)), cut = texture2D(uMap, vU, 2.0 * far).a, soft = max(fwidth(cut), 1e-3);
          alpha = cut < 0.06 ? 0.0 : clamp((cut - mix(0.42, 0.22, clamp(soft * 3.0, 0.0, 1.0))) / soft + 0.5, 0.0, 1.0);
          alpha *= smoothstep(0.08, 0.34, abs(dot(normalize(cross(dFdx(vP), dFdy(vP))), v / dist)));
          alpha = mix(alpha, step(0.3, cut), smoothstep(0.5, 1.0, far));               // far off no in between: it dithers, and crawls
          if (alpha < 0.12) discard;
          t.rgb = texture2D(uMap, vU, 0.5 + far).rgb;
          vec3 alb = pow(t.rgb, vec3(2.2)) * vC * 1.5;
          float through = pow(max(dot(v / dist, uSunDir), 0.0), 5.0) * 0.3;` : `
          vec3 alb = vC * pow(t.r * 2.0, 1.6); float through = 0.0;
          // Basalt weathers paler on top, where the light and the lichen are.
          alb *= mix(0.8, 1.35, smoothstep(0.1, 0.9, n.y));`}
          vec3 lit = alb * (uSunCol * (max(dot(n, uSunDir), 0.0) + through) + uAmb * (0.5 + 0.5 * n.y));
          gl_FragColor = vec4(toScreen(airOver(lit, v / dist, dist)), alpha);
        }`,
    }, { attributes: ['position', 'normal', 'uv', 'color'], uniforms: ['world', 'viewProjection', 'uEye', ...AIR_UNIFORMS], samplers: ['uMap'] });
    const map = new Texture(url, scene); map.wrapU = map.wrapV = Texture.CLAMP_ADDRESSMODE; map.anisotropicFilteringLevel = 4;
    mat.setTexture('uMap', map);
    mat.backFaceCulling = !leaf;
    mat.onBindObservable.add(() => { const e = mat.getEffect(); air.bind(e); e.setVector3('uEye', air.eye); });
    m.material = mat;
    if (leaf) {
      const gl = scene.getEngine()._gl;
      m.onBeforeRenderObservable.add(() => gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE));
      m.onAfterRenderObservable.add(() => gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE));
    }
    out.push(m);
  }
  return { meshes: out, show: (on) => out.forEach((m) => m.setEnabled(on)) };
}
