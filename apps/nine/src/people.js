// The people: about 1,800 came (Albrecht 2024); here the visible ones. Figures are Microsoft Rocketbox bodies (MIT) in
// 1824 Viennese dress, built in assets-src/nine/people. The audience and the players are drawn as thin instances, one
// draw per pose; the named people (Beethoven, Umlauf, the soloists, Schuppanzigh) are rigged and move.
import { Color3, DracoDecoder, HemisphericLight, KhronosTextureContainer2, LoadAssetContainerAsync, Logger, Matrix, Mesh, PointLight, Quaternion, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { lightAt } from './theatre.js';

const BASE = import.meta.env.BASE_URL;
DracoDecoder.DefaultConfiguration = {
  wasmUrl: `${BASE}draco/draco_wasm_wrapper_gltf.js`,
  wasmBinaryUrl: `${BASE}draco/draco_decoder_gltf.wasm`,
  fallbackUrl: `${BASE}draco/draco_decoder_gltf.js`,
};
const ktx2 = (file) => new URL(`${BASE}ktx2/${file}`, location.href).href;
KhronosTextureContainer2.URLConfig = { ...KhronosTextureContainer2.URLConfig, jsDecoderModule: ktx2('babylon.ktx2Decoder.js'), jsMSCTranscoder: ktx2('msc_basis_transcoder.js'), wasmMSCTranscoder: ktx2('msc_basis_transcoder.wasm'), wasmZSTDDecoder: ktx2('zstddec.wasm') };
const warn = Logger.Warn;
Logger.Warn = (message, ...rest) => /^Normalized flag from Draco/.test(message) || warn(message, ...rest);

const V = (x, y, z) => new Vector3(x, y, z);
let seed = 11;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = (list) => list[Math.floor(rnd() * list.length)];

/** Lights for the people only (the theatre carries its own): the house's general glow, the chandelier, the footlights. */
function lights(scene) {
  const hemi = new HemisphericLight('people-glow', V(0, 1, -0.3), scene);
  hemi.diffuse = new Color3(0.55, 0.42, 0.3); hemi.groundColor = new Color3(0.16, 0.1, 0.06); hemi.specular = Color3.Black();
  const chand = new PointLight('people-chandelier', V(0, 10.4, -9.2), scene);
  chand.diffuse = new Color3(1, 0.74, 0.46); chand.intensity = 0.55; chand.specular = new Color3(0.15, 0.1, 0.06);
  const foot = new PointLight('people-footlights', V(0, 1.5, -1.2), scene);
  foot.diffuse = new Color3(1, 0.72, 0.42); foot.intensity = 0.9; foot.range = 14; foot.specular = new Color3(0.12, 0.08, 0.05);
  const wings = new PointLight('people-wings', V(0, 6, 3.5), scene);
  wings.diffuse = new Color3(1, 0.76, 0.5); wings.intensity = 0.45; wings.range = 16; wings.specular = Color3.Black();
  return [hemi, chand, foot, wings];
}
function toStandard(scene, pbr, name) {
  const m = new StandardMaterial(name, scene);
  m.diffuseTexture = pbr.albedoTexture ?? null;
  m.diffuseColor = pbr.albedoColor ? pbr.albedoColor.toGammaSpace() : Color3.White();
  m.specularColor = new Color3(0.06, 0.05, 0.04); m.specularPower = 16;
  m.backFaceCulling = true;   // the heads are open at the back under the hats and hair
  return m;
}
async function load(scene, file, onProgress) {
  const c = await LoadAssetContainerAsync(`${BASE}people/${file}`, scene, { onProgress: (e) => e.lengthComputable && onProgress?.(e.loaded / e.total) });
  c.addAllToScene();
  return c;
}

/** Geometry of each mesh in the container, freed of the glTF root and turned so the figure faces +z (Babylon). */
function shapes(scene, c, lit) {
  const out = {};
  const mats = new Map();
  for (const m of c.meshes) {
    if (!m.getTotalVertices?.() || !(m instanceof Mesh)) continue;
    m.setParent(null);
    m.bakeCurrentTransformIntoVertices();
    m.isPickable = false; m.alwaysSelectAsActiveMesh = true;
    if (m.material && !mats.has(m.material)) mats.set(m.material, toStandard(scene, m.material, `${m.material.name}-std`));
    if (m.material) m.material = mats.get(m.material);
    lit.push(m);
    out[m.name.replace(/_primitive\d+$/, '')] = m;
  }
  for (const pbr of mats.keys()) pbr.dispose();
  return out;
}

/** A set of thin instances of one shape, which can be shown, hidden and moved one by one. */
class Crowd {
  constructor(mesh) { this.mesh = mesh; this.list = []; this.buf = null; this.visible = 0; }
  add(m, shade) { this.list.push({ m, shade, on: true }); this.visible++; return this.list.length - 1; }
  commit() {
    if (!this.list.length) { this.mesh.setEnabled(false); return; }
    this.buf = new Float32Array(this.list.length * 16);
    const col = new Float32Array(this.list.length * 4);
    this.list.forEach((x, i) => { x.m.copyToArray(this.buf, i * 16); col.set([x.shade, x.shade, x.shade, 1], i * 4); });
    this.mesh.thinInstanceSetBuffer('matrix', this.buf, 16, false);
    this.mesh.thinInstanceSetBuffer('color', col, 4, true);
    this.mesh.thinInstanceRefreshBoundingInfo(false);
  }
  show(i, on) {
    const x = this.list[i]; if (x.on === on) return false; x.on = on; this.visible += on ? 1 : -1;
    if (on) x.m.copyToArray(this.buf, i * 16); else this.buf.fill(0, i * 16, i * 16 + 16);
    return true;
  }
  // a shape nobody is showing costs nothing: the hidden waving and bowing poses stay off until they are needed
  flush() { this.mesh.thinInstanceBufferUpdated('matrix'); this.mesh.setEnabled(this.visible > 0); }
}

const yawTo = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);
const place = (x, y, z, yaw, s = 1) => Matrix.Compose(V(s, s, s), Quaternion.FromEulerAngles(0, yaw, 0), V(x, y, z));
/** How bright a figure at (x, y, z) is lit, relative to one in the middle of the parterre, from the baked candle light. */
const REF = (() => { let r = null; return () => (r ??= lightAt(V(0, 1.3, -8), null, { full: true })[0]); })();
const shadeAt = (x, y, z) => Math.max(0.5, Math.min(1.25, Math.sqrt(lightAt(V(x, y + 1.25, z), null, { full: true })[0] / REF())));

/**
 * Loads and places everyone. `places` are the visitor's spots: figures within reach of one get the detailed meshes.
 * Returns the named figures and controls for the music and the ovation.
 */
export async function buildPeople(scene, theatre, stagePlan, { places = [], reserved = [], onProgress = () => {} } = {}) {
  const lit = [];
  const L = lights(scene);
  const progress = {}; const report = (k, f) => { progress[k] = f; onProgress(Object.values(progress).reduce((a, b) => a + b, 0) / 3); };

  // ----- performers first: they are what the music is
  const pc = await load(scene, 'players.glb', (f) => report('players', f));
  const P = shapes(scene, pc, lit);
  const near = (x, z, r = 3.2) => places.some((p) => Math.hypot(p.x - x, p.z - z) < r);
  const crowds = new Map();
  const crowd = (name) => { if (!crowds.has(name)) crowds.set(name, new Crowd(P[name] ?? A[name])); return crowds.get(name); };
  let A = {};
  const players = [];
  for (const s of stagePlan.players) {
    const lod = near(s.x, s.z, 2.2) ? '' : '_lod1';
    const shade = shadeAt(s.x, s.y, s.z);
    const m = place(s.x, s.y, s.z, s.yaw);
    if (s.chair) crowd('prop_chair').add(m, shade);
    if (s.kind === 'string') {
      const a = crowd(`${s.part}_A${lod}`).add(m, shade), b = crowd(`${s.part}_B${lod}`).add(m, shade);
      players.push({ a: crowd(`${s.part}_A${lod}`), ai: a, b: crowd(`${s.part}_B${lod}`), bi: b, phase: rnd() * 6, rate: 0.6 + rnd() * 0.25 });
    } else crowd(`${s.part}${lod}`).add(m, shade);
  }
  for (const s of stagePlan.chorus) crowd(`${s.part}${near(s.x, s.z, 2.2) ? '' : '_lod1'}`).add(place(s.x, s.y, s.z, s.yaw), shadeAt(s.x, s.y, s.z));
  for (const s of stagePlan.chairs ?? []) crowd('prop_chair').add(place(s.x, s.y, s.z, s.yaw), shadeAt(s.x, s.y, s.z));
  for (const c of crowds.values()) c.commit();
  for (const [k, m] of Object.entries(P)) if (!crowds.has(k)) m.setEnabled(false);
  for (const p of players) p.b.show(p.bi, false);
  for (const p of players) p.b.flush();

  // ----- the named people, rigged
  const named = {};
  for (const [who, s] of Object.entries(stagePlan.named)) {
    const c = await load(scene, `${who}.glb`, (f) => report(`named-${who}`, 0));
    const root = new TransformNode(`${who}-place`, scene);
    root.position.set(s.x, s.y, s.z); root.rotation.y = s.yaw;
    c.meshes[0].parent = root;
    const mats = new Map(), shade = shadeAt(s.x, s.y, s.z);
    for (const m of c.meshes) {
      m.isPickable = false;
      if (!m.material) continue;
      if (!mats.has(m.material)) { const sm = toStandard(scene, m.material, `${who}-${m.material.name}`); sm.diffuseColor.scaleInPlace(shade); mats.set(m.material, sm); }
      m.material = mats.get(m.material);
      m.alwaysSelectAsActiveMesh = true;
      lit.push(m);
    }
    for (const g of c.animationGroups) g.stop();
    const anims = Object.fromEntries(c.animationGroups.map((g) => [g.name, g]));
    named[who] = { root, meshes: c.meshes, anims, mats, current: null, at: s };
    play(named[who], s.anim ?? 'idle');
  }
  report('players', 1);

  // ----- the audience
  const ac = await load(scene, 'audience.glb', (f) => report('audience', f));
  A = shapes(scene, ac, lit);
  const ids = (kind) => Object.keys(A).filter((k) => !/_lod1|_wave/.test(k) && kind.test(k));
  const SEATED = ids(/_seated_|officer_2/), STANDING = ids(/_standing_|officer_1/);
  const MEN_STAND = STANDING.filter((k) => !/woman/.test(k)), WOMEN_SEATED = SEATED.filter((k) => /woman/.test(k));
  const audience = [];   // { id, lod, i } per person, for waving
  const seatPerson = (id, x, y, z, yaw) => {
    if (reserved.some((r) => Math.hypot(r.x - x, r.z - z) < 0.3 && Math.abs(r.y - y) < 1)) return;   // the visitor's own place
    const lod = places.some((p) => Math.hypot(p.x - x, p.z - z) < 1.8 && Math.abs((p.y ?? y) - y) < 1.5) ? '' : '_lod1', m = place(x, y, z, yaw), sh = shadeAt(x, y, z);
    const rec = { base: crowd(`${id}${lod}`), A: crowd(`${id}_waveA${lod}`), B: crowd(`${id}_waveB${lod}`), phase: rnd(), wave: rnd() < 0.8 };
    rec.i = rec.base.add(m, sh); rec.A.add(m, sh); rec.B.add(m, sh);
    audience.push(rec);
  };
  // the gesperrte Sitze: almost full
  // the seats in front of a visitor's own place get men: a woman's hair from just behind shows how it is made
  const MEN_SEATED = SEATED.filter((k) => !/woman/.test(k));
  const ahead = (s) => places.some((p) => Math.abs(p.x - s.x) < 1.3 && s.z > p.z && s.z - p.z < 1.4 && Math.abs((p.y ?? s.y) - s.y) < 1);
  for (const s of theatre.seats) if (rnd() < 0.96) seatPerson(ahead(s) ? pick(MEN_SEATED) : pick(SEATED), s.x, s.y, s.z, 0);
  // the standing parterre: mostly men, as in the engraving
  for (const s of theatre.standing) if (rnd() < 0.85) seatPerson(rnd() < 0.8 ? pick(MEN_STAND) : pick(STANDING), s.x + (rnd() - 0.5) * 0.15, s.y, s.z, (rnd() - 0.5) * 0.3);
  // the boxes: ladies at the front, gentlemen beside and behind; the stage is what everyone turns to
  for (const s of theatre.boxSeats) {
    const yaw = yawTo(s.x, s.z, 0, 3);
    if (s.stand) { if (rnd() < 0.7) seatPerson(rnd() < 0.75 ? pick(MEN_STAND) : pick(STANDING), s.x, s.y, s.z, yaw); continue; }
    if (rnd() < 0.9) seatPerson(rnd() < 0.6 ? pick(WOMEN_SEATED) : pick(SEATED), s.x, s.y, s.z, yaw);
  }
  for (const s of theatre.gallery) if (rnd() < 0.95) seatPerson(s.stand ? pick(STANDING) : pick(SEATED), s.x, s.y, s.z, yawTo(s.x, s.z, 0, 3));
  for (const k of Object.keys(A)) if (!crowds.has(k)) A[k].setEnabled(false);
  for (const [k, c] of crowds) if (A[k]) c.commit();
  for (const r of audience) { r.A.show(r.i, false); r.B.show(r.i, false); }
  for (const c of crowds.values()) if (c.buf) c.flush();
  report('audience', 1);
  for (const l of L) l.includedOnlyMeshes = lit;

  // ----- moving them
  let waving = 0, bowing = false, lastWave = 0, lastBow = 0;
  scene.onBeforeRenderObservable.add(() => {
    const t = performance.now() / 1000;
    if (bowing && t - lastBow > 0.08) {
      lastBow = t;
      const dirty = new Set();
      for (const p of players) {
        const up = Math.sin(t * p.rate * Math.PI * 2 + p.phase) > 0;
        if (p.a.show(p.ai, up)) dirty.add(p.a); if (p.b.show(p.bi, !up)) dirty.add(p.b);
      }
      for (const c of dirty) c.flush();
    }
    if (waving && t - lastWave > 0.1) {
      lastWave = t;
      const dirty = new Set();
      for (const r of audience) {
        const on = r.wave && rnd() < waving + 0.02;
        const k = on ? (Math.sin((t * 3 + r.phase * 7) * Math.PI) > 0 ? 1 : 2) : 0;
        if (r.base.show(r.i, k === 0)) dirty.add(r.base);
        if (r.A.show(r.i, k === 1)) dirty.add(r.A);
        if (r.B.show(r.i, k === 2)) dirty.add(r.B);
      }
      for (const c of dirty) c.flush();
    } else if (!waving && lastWave) {
      lastWave = 0;
      const dirty = new Set();
      for (const r of audience) { if (r.base.show(r.i, true)) dirty.add(r.base); if (r.A.show(r.i, false)) dirty.add(r.A); if (r.B.show(r.i, false)) dirty.add(r.B); }
      for (const c of dirty) c.flush();
    }
  });
  return {
    named,
    count: audience.length,
    /** 0 to 1: how many are waving hats and handkerchiefs. */
    setWaving(f) { waving = f; },
    setBowing(on) {
      bowing = on;
      if (!on) { for (const p of players) { p.a.show(p.ai, true); p.b.show(p.bi, false); } for (const p of players) { p.a.flush(); p.b.flush(); } }
    },
    play,
  };
}

/** Starts an animation on a named figure, cross-fading from the one before. */
export function play(f, name, { loop = true, speed = 1, weight = 1 } = {}) {
  const g = f?.anims[name];
  if (!g || f.current === g) return g;
  const from = f.current;
  g.start(loop, speed, g.from, g.to, false);
  g.setWeightForAllAnimatables(from ? 0 : weight);
  f.current = g;
  if (from) {
    const t0 = performance.now();
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / 350);
      g.setWeightForAllAnimatables(k * weight); from.setWeightForAllAnimatables(1 - k);
      if (k < 1) requestAnimationFrame(step); else from.stop();
    };
    requestAnimationFrame(step);
  }
  return g;
}
