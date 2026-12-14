// The lake's towns and villages about AD 30, as low basalt houses with flat roofs and, after sunset, a few lamps and
// hearths. Places and sizes from excavation reports (lake.md, spec.md); the houses' layout inside each is a pattern,
// not a plan. Tiberias is about ten years old; Hippos is a walled town on its hill 350 m above the lake.
import { Color3, DynamicTexture, Matrix, Mesh, MeshBuilder, Quaternion, ShaderMaterial, StandardMaterial, Vector3, VertexData } from '@babylonjs/core';

/** [name, lat, lon, along (m), across (m), bearing of the long side (deg), houses, lamps] */
export const TOWNS = [
  ['Capernaum', 32.8814, 35.5752, 450, 120, 100, 150, 24],     // 300 to 500 m along the shore, 4 to 5 ha (Grey 2014)
  ['Magdala', 32.8275, 35.5150, 420, 260, 0, 230, 34],          // over 10 ha with its harbour (Magdala excavations)
  ['Tiberias', 32.7735, 35.5420, 900, 260, 165, 260, 36],       // founded AD 19/20, south of the modern town
  ['Hippos', 32.7792, 35.6585, 420, 140, 95, 170, 22],          // hilltop town, about 8 ha
  ['Kursi', 32.8285, 35.6440, 90, 60, 20, 14, 3],                 // harbour and a small hamlet (estimate)
  ['Bethsaida', 32.9104, 35.6306, 280, 200, 30, 60, 8],          // et-Tell, 8 ha mound, modest in Roman times
  ['Bethsaida (el-Araj)', 32.8929, 35.6196, 160, 90, 60, 22, 4],
  ['Tabgha', 32.8725, 35.5490, 120, 60, 120, 14, 3],              // Heptapegon springs and harbour
  ['Arbel', 32.8160, 35.5000, 260, 160, 20, 45, 6],              // village under the cliff (estimate)
  ['Sennabris', 32.7175, 35.5715, 260, 120, 10, 40, 6],          // village at the south end
  ['Gadara', 32.6553, 35.6789, 500, 200, 90, 140, 12],           // on the plateau beyond the Yarmuk, far
];

function rand(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

export function createTowns(scene, site, air, root) {
  const houses = [], lamps = [];
  for (const [ti, [name, lat, lon, along, across, bearing, n, nl]] of TOWNS.entries()) {
    const [cx, cz] = site.toLocal(lat, lon);
    const r = rand(1000 + ti * 77), b = (bearing * Math.PI) / 180, ax = [Math.sin(b), Math.cos(b)], ay = [Math.cos(b), -Math.sin(b)];
    let placed = 0, tries = 0;
    while (placed < n && tries++ < n * 20) {
      // insulae on a loose grid: houses round courtyards, 8 to 14 m a unit
      const s = (r() - 0.5) * along, t = (r() - 0.5) * across;
      if ((s / (along / 2)) ** 2 + (t / (across / 2)) ** 2 > 1) continue;
      const gs = Math.round(s / 11) * 11 + (r() - 0.5) * 2, gt = Math.round(t / 11) * 11 + (r() - 0.5) * 2;
      const x = cx + ax[0] * gs + ay[0] * gt, z = cz + ax[1] * gs + ay[1] * gt;
      const y = site.at(x, z);
      if (!(y > 0.8)) continue;
      // keep off steep ground
      const sl = Math.abs(site.at(x + 8, z) - site.at(x - 8, z)) + Math.abs(site.at(x, z + 8) - site.at(x, z - 8));
      if (sl > 9) continue;
      const w = 5 + r() * 5, d = 4.5 + r() * 4, h = 2.6 + r() * 1.0;
      houses.push({ x, y, z, w, d, h, yaw: b + (r() < 0.15 ? Math.PI / 2 : 0), tone: r() });
      if (placed < nl) lamps.push({ x: x + (r() - 0.5) * 3, y: y + 1.0 + r() * 0.8, z: z + (r() - 0.5) * 3, k: 0.6 + r() * 0.6 });
      placed++;
    }
  }
  // houses: one box mesh, thin instances
  const box = MeshBuilder.CreateBox('house', { size: 1 }, scene);
  box.bakeTransformIntoVertices(Matrix.Translation(0, 0.5, 0));
  const mat = new StandardMaterial('basalt', scene);
  mat.diffuseColor = new Color3(0.30, 0.28, 0.26); mat.specularColor = Color3.Black();
  box.material = mat;
  box.parent = root; box.isPickable = false; box.alwaysSelectAsActiveMesh = true;
  const buf = new Float32Array(houses.length * 16), col = new Float32Array(houses.length * 4);
  const TMP = new Matrix();
  houses.forEach((hs, i) => {
    Matrix.ComposeToRef(new Vector3(hs.w, hs.h, hs.d), Quaternion.RotationYawPitchRoll(hs.yaw, 0, 0), new Vector3(hs.x, hs.y - 0.6, hs.z), TMP); TMP.copyToArray(buf, i * 16);
    const g = 0.75 + hs.tone * 0.4;
    col.set([g * 0.95, g * 0.9, g * 0.85, 1], i * 4);
  });
  box.thinInstanceSetBuffer('matrix', buf, 16, true);
  box.thinInstanceSetBuffer('color', col, 4, true);
  mat.diffuseColor = new Color3(0.52, 0.49, 0.45);   // basalt walls, mud-plastered in part
  // roofs: flat, beams and reeds under packed mud, lighter brown: a second, thinner box on top
  const roof = MeshBuilder.CreateBox('roof', { size: 1 }, scene);
  const rmat = new StandardMaterial('roofs', scene); rmat.diffuseColor = new Color3(0.62, 0.53, 0.40); rmat.specularColor = Color3.Black();
  roof.material = rmat; roof.parent = root; roof.isPickable = false; roof.alwaysSelectAsActiveMesh = true;
  const rbuf = new Float32Array(houses.length * 16);
  houses.forEach((hs, i) => { Matrix.ComposeToRef(new Vector3(hs.w * 0.96, 0.25, hs.d * 0.96), Quaternion.RotationYawPitchRoll(hs.yaw, 0, 0), new Vector3(hs.x, hs.y - 0.6 + hs.h + 0.1, hs.z), TMP); TMP.copyToArray(rbuf, i * 16); });
  roof.thinInstanceSetBuffer('matrix', rbuf, 16, true);

  // lamps: soft points that never shrink under 3.5 pixels (flicker rule), dimmed instead
  const lp = [], li = [], lk = [];
  lamps.forEach((l, i) => {
    for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { lp.push(l.x, l.y, l.z); lk.push(a, c, l.k, 0); }
    li.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const lm = new Mesh('lamps', scene);
  const vd = new VertexData(); vd.positions = lp; vd.indices = li; vd.applyToMesh(lm);
  lm.setVerticesData('corner', lk, false, 4);
  const lmat = new ShaderMaterial('lamps', scene, {
    vertexSource: /* glsl */ `precision highp float;
      attribute vec3 position; attribute vec4 corner;
      uniform mat4 world, view, projection; uniform vec2 uPx; uniform float uOn;
      varying vec2 vC; varying float vK;
      void main() {
        vec4 v = view * world * vec4(position, 1.0);
        float d = max(-v.z, 1.0);
        float size = max(0.5, uPx.x * 3.6 * d);       // world size of 3.6 px at this distance
        vK = corner.z * uOn * min(1.0, 0.5 / size) * 4.0;
        v.xy += corner.xy * size;
        vC = corner.xy;
        gl_Position = projection * v;
      }`,
    fragmentSource: /* glsl */ `precision highp float;
      varying vec2 vC; varying float vK;
      void main() { float r = dot(vC, vC); float a = exp(-r * 3.5) * vK; gl_FragColor = vec4(vec3(1.0, 0.62, 0.28) * a, a); }`,
  }, { attributes: ['position', 'corner'], uniforms: ['world', 'view', 'projection', 'uPx', 'uOn'], needAlphaBlending: true });
  lmat.alphaMode = 1; // ALPHA_ADD
  lmat.disableDepthWrite = true;
  lmat.backFaceCulling = false;
  let on = 0;
  lmat.onBindObservable.add(() => {
    const e = lmat.getEffect(), cam = scene.activeCamera;
    const h = scene.getEngine().getRenderHeight();
    const fov = cam?.fov ?? 0.8;
    e.setFloat2('uPx', (2 * Math.tan(fov / 2)) / h, 0);
    e.setFloat('uOn', on);
  });
  lm.material = lmat; lm.parent = root; lm.isPickable = false; lm.alwaysSelectAsActiveMesh = true;
  void air;
  // names over the towns, for the view from Arbel: a fixed size to the eye, never thinner than a few pixels
  const NAMES = { Capernaum: 'Capernaum', Magdala: 'Magdala', Tiberias: 'Tiberias', Hippos: 'Hippos', Kursi: 'Kursi (Gergesa)', Bethsaida: 'Bethsaida', Tabgha: 'Tabgha' };
  const labels = [];
  for (const [name, lat, lon] of TOWNS) {
    if (!NAMES[name]) continue;
    const [x, z] = site.toLocal(lat, lon);
    const pen = document.createElement('canvas').getContext('2d');
    pen.font = '600 56px system-ui, sans-serif';
    const w = Math.ceil(pen.measureText(NAMES[name]).width) + 64, h = 96;
    const tex = new DynamicTexture(`name-${name}`, { width: w, height: h }, scene, true);
    const g = tex.getContext();
    g.fillStyle = 'rgba(12,13,18,0.82)'; g.beginPath(); g.roundRect(2, 6, w - 4, h - 12, (h - 12) / 2); g.fill();
    g.font = '600 56px system-ui, sans-serif'; g.fillStyle = '#ffffff'; g.textBaseline = 'middle'; g.fillText(NAMES[name], 32, h / 2 + 2);
    tex.update(); tex.hasAlpha = true;
    const m = new StandardMaterial(`name-${name}`, scene);
    Object.assign(m, { diffuseTexture: tex, emissiveTexture: tex, disableLighting: true, useAlphaFromDiffuseTexture: true, fogEnabled: false });
    m.emissiveColor = Color3.White();
    const plane = MeshBuilder.CreatePlane(`name-${name}`, { width: w / h, height: 1 }, scene);
    plane.material = m; plane.parent = root; plane.isPickable = false; plane.billboardMode = 7;
    plane.position.set(x, Math.max(0, site.at(x, z)) + 40, z);
    plane.renderingGroupId = 1; plane.setEnabled(false);
    labels.push(plane);
  }
  return {
    /** Names shown (from Arbel) or not; `eye` in the world, to keep them a steady size. */
    names(on, eye) {
      for (const p of labels) {
        p.setEnabled(on);
        if (!on) continue;
        const d = Vector3.Distance(p.getAbsolutePosition(), eye);
        p.scaling.setAll(d * 0.03);
      }
    },
    houses: houses.length, lamps: lamps.length,
    /** Lamps lit as the sun goes down (0..1). */
    light(level) { on = level; lm.setEnabled(level > 0.01); },
    setColors(sun, amb) {
      // the boxes are lit by the scene's lights; nothing to do here
      void sun; void amb;
    },
  };
}
