// The people of each moment. Figures come from assets-src/people (their own pipeline: Y up, metres, the origin between
// the feet, facing +z), listed in public/people/manifest.json as <figure>__<pose>.glb with a .lo version for far off.
// Until a figure and pose exist there, a plain draped stand-in takes its place: a robe and a covered head, in the
// figure's own undyed or dyed wool. Jesus is never shown with a face: he is placed so you see him from behind or the
// side, and he is hidden whenever you stand in front of him.
import { Color3, DracoDecoder, KhronosTextureContainer2, Matrix, Mesh, MeshBuilder, Quaternion, SceneLoader, StandardMaterial, Vector3, VertexData } from '@babylonjs/core';

const BASE = import.meta.env.BASE_URL;
// The figures are Draco-packed; the decoder is served from here, not a CDN.
DracoDecoder.DefaultConfiguration = {
  wasmUrl: `${BASE}draco/draco_wasm_wrapper_gltf.js`,
  wasmBinaryUrl: `${BASE}draco/draco_decoder_gltf.wasm`,
  fallbackUrl: `${BASE}draco/draco_decoder_gltf.js`,
};
// Their textures are KTX2 (Basis); its decoder too (copied from apps/mona/public/ktx2).
const ktx2 = (file) => new URL(`${BASE}ktx2/${file}`, location.href).href;
KhronosTextureContainer2.URLConfig = {
  ...KhronosTextureContainer2.URLConfig,
  jsDecoderModule: ktx2('babylon.ktx2Decoder.js'),
  jsMSCTranscoder: ktx2('msc_basis_transcoder.js'),
  wasmMSCTranscoder: ktx2('msc_basis_transcoder.wasm'),
  wasmZSTDDecoder: ktx2('zstddec.wasm'),
};
const rgb = (r, g, b) => new Color3(r / 255, g / 255, b / 255);
// The cast's colours (assets-src/people/cast.py in the people pipeline): mantle, and head (skin, or veil or hood).
const SKIN = rgb(164, 118, 88);
export const FIGURES = {
  man1: { h: 1.67, robe: rgb(160, 132, 96), head: SKIN }, man2: { h: 1.63, robe: rgb(104, 80, 58), head: SKIN },
  man3: { h: 1.70, robe: rgb(60, 74, 98), head: SKIN }, man4: { h: 1.68, robe: rgb(184, 166, 132), head: SKIN },
  man5: { h: 1.64, robe: rgb(138, 130, 118), head: SKIN }, man6: { h: 1.62, robe: rgb(70, 56, 44), head: SKIN },
  man7: { h: 1.71, robe: rgb(132, 58, 44), head: SKIN }, man8: { h: 1.60, robe: rgb(84, 48, 62), head: SKIN },
  woman1: { h: 1.52, robe: rgb(70, 56, 44), head: rgb(184, 166, 132) }, woman2: { h: 1.50, robe: rgb(206, 192, 160), head: rgb(60, 74, 98) },
  woman3: { h: 1.49, robe: rgb(168, 128, 70), head: rgb(168, 128, 70) }, woman4: { h: 1.54, robe: rgb(160, 132, 96), head: rgb(160, 132, 96) },
  boy: { h: 1.22, robe: rgb(206, 192, 160), head: SKIN }, girl: { h: 1.27, robe: rgb(184, 166, 132), head: SKIN },
  jesus: { h: 1.66, robe: rgb(184, 166, 132), head: rgb(184, 166, 132) },
};
export const CROWD = ['man1', 'man2', 'man3', 'man4', 'man5', 'man6', 'man7', 'woman1', 'woman2', 'woman3', 'woman4', 'boy', 'girl'];

/** Stand-in shapes by pose, 1 m tall figures: [robe, head] meshes. */
function standIns(scene) {
  const lathe = (name, profile, seg = 9) => {
    const m = MeshBuilder.CreateLathe(name, { shape: profile.map(([r, y]) => new Vector3(r, y, 0)), tessellation: seg, closed: true, cap: Mesh.CAP_ALL }, scene);
    return m;
  };
  const robeStand = [[0.001, 0], [0.2, 0], [0.19, 0.25], [0.15, 0.55], [0.155, 0.72], [0.17, 0.8], [0.13, 0.84], [0.06, 0.86], [0.001, 0.86]];
  const robeKneel = [[0.001, 0], [0.22, 0], [0.2, 0.18], [0.16, 0.38], [0.16, 0.5], [0.17, 0.56], [0.13, 0.6], [0.06, 0.62], [0.001, 0.62]];
  const robeSit = [[0.001, 0], [0.24, 0], [0.22, 0.12], [0.16, 0.3], [0.16, 0.48], [0.17, 0.54], [0.13, 0.58], [0.06, 0.6], [0.001, 0.6]];
  const head = (y) => { const s = MeshBuilder.CreateSphere('h', { diameterX: 0.13, diameterY: 0.15, diameterZ: 0.14, segments: 5 }, scene); s.position.y = y; s.bakeCurrentTransformIntoVertices(); return s; };
  const lie = () => {
    const body = MeshBuilder.CreateCapsule('lie', { height: 0.95, radius: 0.15, tessellation: 10, subdivisions: 1 }, scene);
    body.rotation.x = Math.PI / 2; body.position.set(0, 0.14, -0.42); body.bakeCurrentTransformIntoVertices(); return body;
  };
  const recline = () => {
    const legs = MeshBuilder.CreateCapsule('legs', { height: 0.6, radius: 0.13, tessellation: 10 }, scene);
    legs.rotation.x = Math.PI / 2 - 0.15; legs.position.set(0, 0.13, -0.62); legs.bakeCurrentTransformIntoVertices();
    const torso = MeshBuilder.CreateCapsule('torso', { height: 0.5, radius: 0.16, tessellation: 10 }, scene);
    torso.rotation.x = Math.PI / 2 - 0.7; torso.position.set(0, 0.3, -0.12); torso.bakeCurrentTransformIntoVertices();
    return Mesh.MergeMeshes([legs, torso], true);
  };
  return {
    stand: [lathe('robe-stand', robeStand), head(0.92)],
    kneel: [lathe('robe-kneel', robeKneel), head(0.68)],
    sit: [lathe('robe-sit', robeSit), head(0.66)],
    lie: [lie(), (() => { const s = head(0); s.position.set(0, 0.15, 0.13); s.bakeCurrentTransformIntoVertices(); return s; })()],
    recline: [recline(), (() => { const s = head(0); s.position.set(0, 0.52, 0.06); s.bakeCurrentTransformIntoVertices(); return s; })()],
  };
}
// Which stand-in a pose uses, and its height as a share of the figure's.
const STAND_IN = { sell: 'sit', carry_back: 'stand', spread: 'kneel', graze: 'lie', bier: 'lie', body: 'lie', cloths: 'lie', headcloth: 'lie', stand: 'stand', walk: 'stand', wave: 'stand', branch: 'stand', carry: 'stand', watch: 'stand', kneel: 'kneel', pray: 'kneel', sit: 'sit', ride: 'sit', sleep: 'lie', lie: 'lie', recline: 'recline' };

export function createPeople(scene, { shadows }) {
  const shapes = standIns(scene);
  const mats = {};
  for (const [pose, [robe, head]] of Object.entries(shapes)) {
    for (const [k, m] of [['robe', robe], ['head', head]]) {
      const mat = mats[k] ??= Object.assign(new StandardMaterial(`stand-in-${k}`, scene), { specularColor: Color3.Black() });
      m.material = mat; m.isPickable = false; m.setEnabled(false); m.name = `${pose}-${k}`;
    }
  }
  let manifest = null;
  const ready = fetch(`${BASE}people/manifest.json`).then((r) => (r.ok ? r.json() : null)).then((j) => { manifest = j; }).catch(() => null);
  // manifest.json: { files: { '<figure>__<pose>': { file: '<figure>__<built pose>', lift } } }: the built file without
  // .glb, and for a seated figure the seat's height over the feet (its origin is on the seat).
  const entry = (fig, pose) => manifest?.files?.[`${fig}__${pose}`] ?? null;
  const fileOf = (fig, pose) => { const e = entry(fig, pose); return typeof e === 'string' ? e : e?.file ?? null; };
  const liftOf = (fig, pose) => entry(fig, pose)?.lift ?? 0;
  const has = (fig, pose) => !!fileOf(fig, pose);
  const builtIn = (pose) => Object.keys(manifest?.files ?? {}).filter((k) => k.endsWith(`__${pose}`)).map((k) => k.split('__')[0]);
  const loaded = new Map();      // file -> root (disabled), for instancing
  let shown = [], glbShown = [], jesus = null, showing = 0;

  // A built figure is one static mesh with one material: loaded once, made world-free (its glTF handedness baked
  // into the vertices), then drawn with one thin instance per person, so a crowd is one draw.
  async function glb(file) {
    if (!loaded.has(file)) {
      loaded.set(file, SceneLoader.ImportMeshAsync('', `${BASE}people/`, file, scene).then((res) => {
        const parts = res.meshes.filter((m) => m.getTotalVertices() > 0);
        for (const m of parts) {
          m.setParent(null); m.bakeCurrentTransformIntoVertices(); m.isPickable = false; m.receiveShadows = true;
          m.alwaysSelectAsActiveMesh = false; m.setEnabled(false);
        }
        res.meshes.filter((m) => !parts.includes(m)).forEach((m) => m.dispose());
        return parts;
      }).catch(() => null));
    }
    return loaded.get(file);
  }

  /** Show `list`: [{ fig, pose, x, y, z, yaw, jesus? }] (yaw 0 faces north, +z). Clears what was shown. */
  async function show(list, near = null) {
    const turn = ++showing;   // a newer call while the figures load wins
    // In a crowd, the lighter figure for everyone more than 10 m from where the visitor stands.
    const lo = (p) => list.length > 16 && !(near && Math.hypot(p.x - near[0], p.z - near[1]) < 10);
    for (const m of shown) m.dispose(false, false);
    shown = []; jesus = null;
    await ready;
    const byShape = new Map(), files = new Map(), seen = new Map();
    for (const p of list) {
      if (p.jesus) jesus = { ...p, f: [Math.sin(p.yaw), Math.cos(p.yaw)], meshes: [] };
      // A figure not built in this pose yet: another built one of the same sex and pose takes the place (not Jesus).
      let fig = p.fig;
      if (!p.jesus && !has(fig, p.pose)) {
        const woman = fig.startsWith('woman') || fig === 'girl', alt = builtIn(p.pose).filter((f) => /^(man|woman)\d/.test(f) && f.startsWith('woman') === woman);
        if (alt.length) { const n = seen.get(p.pose) ?? 0; seen.set(p.pose, n + 1); fig = alt[n % alt.length]; }
      }
      if (has(fig, p.pose)) { const f = `${fileOf(fig, p.pose)}${lo(p) ? '.lo' : ''}.glb`; (files.get(f) ?? files.set(f, []).get(f)).push({ ...p, lift: p.lift ?? liftOf(fig, p.pose) }); continue; }
      const k = STAND_IN[p.pose] ?? 'stand';
      (byShape.get(k) ?? byShape.set(k, []).get(k)).push(p);
    }
    for (const [k, ps] of byShape) {
      for (const [part, idx] of [['robe', 0], ['head', 1]]) {
        const base = shapes[k][idx];
        // Jesus apart, so he can be hidden on his own.
        for (const group of [ps.filter((p) => !p.jesus), ps.filter((p) => p.jesus)]) {
          if (!group.length) continue;
          const m = base.clone(`${base.name}-${shown.length}`); m.makeGeometryUnique();   // thin-instance buffers live on the geometry
          m.setEnabled(true);
          const M = new Float32Array(group.length * 16), Cl = new Float32Array(group.length * 4);
          group.forEach((p, i) => {
            const f = FIGURES[p.fig] ?? FIGURES.man1, s = (p.h ?? f.h) * (k === 'stand' ? 1 / 1.0 : 1);
            const sc = k === 'lie' || k === 'recline' ? new Vector3(f.h / 1.66, f.h / 1.66, f.h / 1.66) : new Vector3(s, s, s);
            Matrix.Compose(sc, Quaternion.RotationAxis(Vector3.Up(), p.yaw ?? 0), new Vector3(p.x, p.y, p.z)).copyToArray(M, i * 16);
            const c = part === 'robe' ? f.robe : f.head, t = p.tint ?? 1;
            Cl.set([c.r * t, c.g * t, c.b * t, 1], i * 4);
          });
          m.thinInstanceSetBuffer('matrix', M, 16, true);
          m.thinInstanceSetBuffer('color', Cl, 4, true);
          m.thinInstanceRefreshBoundingInfo(false);
          m.isPickable = false; m.receiveShadows = true;
          shadows?.(m);
          shown.push(m);
          if (group[0].jesus) jesus.meshes.push(m);
        }
      }
    }
    for (const m of glbShown) m.setEnabled(false);
    glbShown = [];
    for (const [name, ps] of files) {
      const parts = await glb(name) ?? await glb(name.replace('.lo.glb', '.glb'));
      if (turn !== showing) return;
      if (!parts) continue;
      const M = new Float32Array(ps.length * 16);
      ps.forEach((p, i) => Matrix.Compose(new Vector3(1, 1, 1), Quaternion.RotationAxis(Vector3.Up(), p.yaw ?? 0), new Vector3(p.x, p.y + (p.lift ?? 0), p.z)).copyToArray(M, i * 16));
      for (const m of parts) {
        m.thinInstanceSetBuffer('matrix', M.slice(), 16, true);
        m.thinInstanceRefreshBoundingInfo(false);
        m.setEnabled(true); shadows?.(m); glbShown.push(m);
        if (ps[0].jesus && jesus) jesus.meshes.push(m);
      }
    }
  }

  /** Hide Jesus while the viewer at `head` is in front of him (within 75 degrees of where he faces, 80 m). */
  function update(head) {
    if (!jesus) return;
    const dx = head.x - jesus.x, dz = head.z - jesus.z, d = Math.hypot(dx, dz) || 1;
    const front = (dx * jesus.f[0] + dz * jesus.f[1]) / d > Math.cos((75 * Math.PI) / 180) && d < 80;
    for (const m of jesus.meshes) if (m.isEnabled() === front) m.setEnabled(!front);
  }
  /** Whether a step to (x, z) would put the computer walker right in front of him. */
  const forbid = (x, z) => {
    if (!jesus) return false;
    const dx = x - jesus.x, dz = z - jesus.z, d = Math.hypot(dx, dz) || 1;
    return d < 7 && (dx * jesus.f[0] + dz * jesus.f[1]) / d > 0.2;
  };
  return { show, update, forbid, meshes: () => [...shown, ...glbShown] };
}
