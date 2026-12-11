// Names round the real heart: a dot on each structure, and a thin line from it to its name in a column at the left or
// the right, as in an atlas plate. The columns turn to face the viewer and keep the same size however far they are.
import { Color3, DynamicTexture, Mesh, MeshBuilder, Quaternion, StandardMaterial, Vector3, VertexBuffer, VertexData } from '@babylonjs/core';

const TEX_H = 96, FONT = '600 50px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
/** A name's height as a share of how far away it is. */
const ANGLE = 0.026;

function paint(tex, text, w, hot) {
  const g = tex.getContext();
  g.clearRect(0, 0, w, TEX_H);
  g.fillStyle = hot ? '#ffb020' : 'rgba(14,12,14,0.86)';
  g.beginPath();
  g.roundRect(4, 8, w - 8, TEX_H - 16, 40);
  g.fill();
  if (!hot) { g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,0.28)'; g.stroke(); }
  g.font = FONT;
  g.fillStyle = hot ? '#14100a' : '#fbf6ee';
  g.textBaseline = 'middle';
  g.fillText(text, 38, TEX_H / 2 + 3);
  tex.update();
}

export function createLabels(scene) {
  const probe = document.createElement('canvas').getContext('2d');
  probe.font = FONT;
  const tags = new Map();          // id -> { mesh, dot, w, tex, hot }
  const dotMat = new StandardMaterial('label-dot', scene);
  dotMat.disableLighting = true;
  dotMat.emissiveColor = Color3.FromHexString('#fff1d8');
  const ball = MeshBuilder.CreateSphere('label-dot', { diameter: 1, segments: 8 }, scene);
  ball.material = dotMat;
  ball.renderingGroupId = 1;
  ball.isPickable = false;
  ball.setEnabled(false);
  const MAX = 24;
  const lines = new Mesh('label-lines', scene);
  const vd = new VertexData();
  vd.positions = new Float32Array(MAX * 12);
  vd.indices = Array.from({ length: MAX }, (_, k) => [0, 1, 2, 0, 2, 3].map((i) => i + k * 4)).flat();
  vd.applyToMesh(lines, true);
  const lineMat = new StandardMaterial('label-line', scene);
  lineMat.disableLighting = true;
  lineMat.emissiveColor = Color3.FromHexString('#fff1d8');
  lineMat.alpha = 0.7;
  lineMat.backFaceCulling = false;
  lines.material = lineMat;
  lines.renderingGroupId = 1;
  lines.isPickable = false;
  lines.alwaysSelectAsActiveMesh = true;

  function tag(item) {
    let t = tags.get(item.id);
    if (t) return t;
    const w = Math.ceil(probe.measureText(item.name).width + 76);
    const tex = new DynamicTexture(`label-${item.id}`, { width: w, height: TEX_H }, scene, true);
    tex.hasAlpha = true;
    tex.anisotropicFilteringLevel = 8;
    paint(tex, item.name, w, false);
    const mesh = MeshBuilder.CreatePlane(`label-${item.id}`, { width: w / TEX_H, height: 1 }, scene);
    const mat = new StandardMaterial(`label-${item.id}`, scene);
    mat.disableLighting = true;
    mat.emissiveTexture = tex;
    mat.opacityTexture = tex;
    mat.diffuseColor = Color3.Black();
    mat.specularColor = Color3.Black();
    mat.backFaceCulling = false;
    mesh.material = mat;
    mesh.renderingGroupId = 1;
    mesh.rotationQuaternion = new Quaternion();
    mesh.metadata = { label: item.id };
    const dot = ball.createInstance(`label-dot-${item.id}`);
    dot.renderingGroupId = 1;
    dot.isPickable = false;
    t = { mesh, dot, w: w / TEX_H, tex, hot: false, name: item.name, side: 0, y: null, seen: false };
    tags.set(item.id, t);
    return t;
  }

  let items = [], hot = null;
  const P = lines.getVerticesData(VertexBuffer.PositionKind);
  return {
    /** The structures to name: [{ id, name, point: () => world position, facing?: () => world normal }]. */
    set(list) { items = list; },
    get items() { return items; },
    /** The one that stands out (an id), or null. */
    set hot(id) { hot = id; },
    /** `eye`: where it is seen from; `right`, `up`: the viewer's; `centre`, `reach` (m): the heart and how far out the columns stand; `room`: how far the view goes to the left and the right of it ([m, m]), or null. */
    update({ eye, right, up, centre, reach, room = null, perSide = 8, angle = ANGLE }) {
      const dist = Vector3.Distance(eye, centre), h = dist * angle, shown = [];
      for (const it of items) {
        const t = tag(it), p = it.point(), n = it.facing?.();
        const face = n ? Vector3.Dot(n, eye.subtract(p).normalize()) : 1;
        if (it.id !== hot && face < (t.seen ? 0.05 : 0.2)) continue;
        const d = p.subtract(centre);
        shown.push({ it, t, p, sx: Vector3.Dot(d, right), sy: Vector3.Dot(d, up) });
      }
      for (const s of shown) if (!s.t.side || Math.abs(s.sx) > 0.012) s.t.side = s.sx < 0 ? -1 : 1;
      const on = new Set();
      let k = 0;
      for (const side of [-1, 1]) {
        const col = shown.filter((s) => s.t.side === side).sort((a, b) => b.sy - a.sy).slice(0, perSide);
        const gap = h * 1.22;
        const ys = col.map((s) => s.sy);
        for (let pass = 0; pass < 60; pass++) for (let i = 1; i < ys.length; i++) {
          const over = gap - (ys[i - 1] - ys[i]);
          if (over > 0) { ys[i - 1] += over / 2; ys[i] -= over / 2; }
        }
        col.forEach((s, i) => {
          if (k >= MAX) return;
          const t = s.t;
          on.add(t);
          t.y = t.seen && t.y !== null ? t.y + (ys[i] - t.y) * 0.3 : ys[i];
          t.seen = true;
          const half = (t.w * h) / 2;
          const x = side * (room ? Math.max(-reach, Math.min(reach, room[side < 0 ? 0 : 1] * 0.97 - half * 2)) : reach);
          const edge = centre.add(right.scale(x)).addInPlace(up.scale(t.y));
          t.mesh.position.copyFrom(edge).addInPlace(right.scale(side * half));
          Quaternion.RotationQuaternionFromAxisToRef(right, up, Vector3.Cross(right, up), t.mesh.rotationQuaternion);
          t.mesh.scaling.setAll(h);
          t.mesh.setEnabled(true);
          if (t.hot !== (hot === s.it.id)) { t.hot = hot === s.it.id; paint(t.tex, t.name, t.w * TEX_H, t.hot); }
          t.dot.position.copyFrom(s.p);
          t.dot.scaling.setAll(dist * (t.hot ? 0.011 : 0.0065));
          t.dot.setEnabled(true);
          // the line, as a strip as wide as it needs to be at that distance
          const along = edge.subtract(s.p), wide = Vector3.Cross(along, eye.subtract(s.p)).normalize().scale(dist * 0.0007), o = k * 12;
          [[s.p, 1], [s.p, -1], [edge, -1], [edge, 1]].forEach(([q, m], j) => { P[o + j * 3] = q.x + wide.x * m; P[o + j * 3 + 1] = q.y + wide.y * m; P[o + j * 3 + 2] = q.z + wide.z * m; });
          k++;
        });
      }
      P.fill(0, k * 12);
      lines.updateVerticesData(VertexBuffer.PositionKind, P);
      lines.setEnabled(k > 0);
      for (const t of tags.values()) if (!on.has(t)) { t.seen = false; t.mesh.setEnabled(false); t.dot.setEnabled(false); }
    },
    hide() {
      lines.setEnabled(false);
      for (const t of tags.values()) { t.seen = false; t.mesh.setEnabled(false); t.dot.setEnabled(false); }
    },
  };
}
