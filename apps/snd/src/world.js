// The Sound Lab's room: a recording studio with its light baked in Blender, two stands for the words, a real head cut
// down the middle whose mouth makes the sounds, and a microphone. Everything comes from assets-src/snd.
import {
  Scene, Color3, Color4, Vector3, Mesh, MeshBuilder, StandardMaterial, PBRMaterial, VertexData, Matrix,
  HemisphericLight, DirectionalLight, SpotLight, TransformNode, DynamicTexture, PointerEventTypes, ReflectionProbe, Texture,
  ImageProcessingConfiguration, LoadAssetContainerAsync,
} from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { loadRoom } from '@vrtor/gallery';
import { createObjectInteraction, attachGripInteraction, STATIONS, STATION_VIEWS } from './spatial.js';
import { createWall } from './wall.js';
import { MOUTHS } from './sounds.js';
import roomUrl from './models/room.glb?url';
import lightUrl from './models/light.jpg?url';
import headUrl from './models/head.glb?url';
import wordsUrl from './models/words.glb?url';
import data from './models/scene.json' with { type: 'json' };

export const V = (x, y, z) => new Vector3(x, y, z);
const C = (hex) => Color3.FromHexString(hex);
const CL = (hex) => C(hex).toLinearSpace();
const AMBER = '#ffb020', CREAM = '#f7efe1', MUTED = '#c9bda9', SIDES = ['#79cdbb', '#f2906e'];
const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
// Where things stand: the same numbers as assets-src/snd/room.py.
const STANDS = [[-0.86, 0.86, -0.45], [0.86, 0.86, -0.45]], ANSWER = [0, 0.8, -0.98];
const HEAD = V(3.0, 0.42, 3.0), WALL = { x: -1.9, y: 2, z: 5.03, width: 5.3, height: 2.1 };

export async function buildWorld(engine, onChoose, onProgress = () => {}) {
  let activity = { view: 'home', heard: false }, comparison = false, selectedPart = null;
  const scene = new Scene(engine);
  scene.clearColor = Color4.FromHexString('#14100dff');
  const ip = scene.imageProcessingConfiguration;
  ip.toneMappingEnabled = true; ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_KHR_PBR_NEUTRAL; ip.exposure = 1;

  // ---------------------------------------------------------------- what's loaded

  const loaded = {};
  const progress = (name) => (e) => { if (e.total) { loaded[name] = e.loaded / e.total; onProgress((loaded.room ?? 0) * 0.3 + (loaded.head ?? 0) * 0.4 + (loaded.words ?? 0) * 0.3); } };
  const load = (url, name) => LoadAssetContainerAsync(url, scene, { pluginExtension: '.glb', pluginOptions: { gltf: { onProgress: progress(name) } } });
  const [room, head, words] = await Promise.all([
    loadRoom(scene, roomUrl, lightUrl, { lightScale: data.light * 1.6 }, progress('room')), load(headUrl, 'head'), load(wordsUrl, 'words'),
  ]);
  const floor = room.floors[0];

  // ---------------------------------------------------------------- light on what moves (the room's own is baked)

  const hemi = new HemisphericLight('room light', V(0.1, 1, -0.4), scene); hemi.intensity = 0.55; hemi.diffuse = C('#ffe6c6'); hemi.groundColor = C('#5a3a26');
  const key = new DirectionalLight('key', V(0.45, -0.75, 0.75), scene); key.intensity = 2.1; key.diffuse = C('#fff0dc');
  const rim = new SpotLight('rim', V(4.9, 3.6, 4.6), V(-0.6, -0.5, -0.45), 1.6, 2, scene); rim.intensity = 60; rim.diffuse = C('#ffb877');

  // ---------------------------------------------------------------- drawing on things

  function canvasPlane(name, width, height, px, parent = null) {
    const mesh = MeshBuilder.CreatePlane(name, { width, height }, scene);
    mesh.isPickable = false; mesh.parent = parent;
    const texture = new DynamicTexture(`${name} picture`, { width: px, height: Math.round(px * height / width) }, scene, true);
    texture.anisotropicFilteringLevel = 8; texture.hasAlpha = true;
    const mat = new StandardMaterial(name, scene);
    mat.diffuseColor = mat.specularColor = Color3.Black(); mat.emissiveTexture = texture; mat.opacityTexture = texture; mat.disableLighting = true;
    mesh.material = mat;
    return { mesh, mat, texture, draw(fn) {
      const ctx = texture.getContext(), { width: w, height: h } = texture.getSize();
      ctx.clearRect(0, 0, w, h); ctx.save(); fn(ctx, w, h); ctx.restore(); texture.update();
    } };
  }
  /** Bends a plane round a column of this radius, so that it lies on it. */
  function bend(mesh, width, height, radius) {
    const shape = new VertexData(), n = 16; shape.positions = []; shape.uvs = []; shape.normals = []; shape.indices = [];
    for (let i = 0; i <= n; i++) for (const k of [0, 1]) {
      const a = (i / n - 0.5) * width / radius, d = [Math.sin(a), 0, -Math.cos(a)];
      shape.positions.push(d[0] * radius, (k - 0.5) * height, d[2] * radius); shape.normals.push(...d); shape.uvs.push(i / n, k);
      if (i < n && !k) { const o = i * 2; shape.indices.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
    }
    shape.applyToMesh(mesh); mesh.material.backFaceCulling = false;
  }
  /** One line of text, as large as fits. */
  function label(name, at, width, height, { color = CREAM, weight = 600, align = 'center', px = 1024 } = {}) {
    const plane = canvasPlane(name, width, height, px);
    plane.mesh.position.copyFrom(at);
    let was = null;
    return { ...plane, set(text) {
      if (text === was) return; was = text;
      plane.draw((ctx, w, h) => {
        ctx.font = `${weight} ${Math.round(h * 0.72)}px ${FONT}`; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
        ctx.fillText(text, align === 'center' ? w / 2 : h * 0.1, h * 0.53, w * 0.96);
      });
    } };
  }
  function wrap(ctx, text, width) {
    const lines = []; let line = '';
    for (const word of text.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > width) { lines.push(line); line = word; } else line = next;
    }
    return line ? [...lines, line] : lines;
  }
  function glow(name, hex, level = 1) {
    const m = new PBRMaterial(name, scene); m.metallic = 0; m.roughness = 1; m.albedoColor = Color3.Black(); m.emissiveColor = CL(hex).scale(level); m.environmentIntensity = 0; m.maxSimultaneousLights = 0;
    return m;
  }

  // ---------------------------------------------------------------- the words, and the ring for the answer

  // Each figurine's pieces in the app's own frame, ready to be cloned onto a stand.
  const figures = {};
  {
    const turn = new TransformNode('words', scene); turn.rotation.y = Math.PI;
    words.addAllToScene();
    for (const r of words.rootNodes) r.parent = turn;
    turn.computeWorldMatrix(true);
    for (const mesh of words.meshes) {
      if (!mesh.getTotalVertices()) continue;
      const name = mesh.name.replace(/_primitive\d+$/, '');
      mesh.computeWorldMatrix(true); mesh.setParent(null); mesh.bakeCurrentTransformIntoVertices(); mesh.setEnabled(false); mesh.isPickable = false;
      mesh.material.environmentIntensity = 1.1;
      (figures[name] ??= []).push(mesh);
    }
    turn.dispose();
  }
  const shade = canvasPlane('shade', 1, 1, 128);
  shade.draw((ctx, w) => { const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); g.addColorStop(0, 'rgba(0,0,0,.62)'); g.addColorStop(0.55, 'rgba(0,0,0,.38)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, w); });
  shade.mesh.rotation.x = Math.PI / 2; shade.mesh.setEnabled(false);

  const sideGlow = SIDES.map(CL), amberGlow = CL(AMBER);
  const models = [], plates = [], rims = [], shades = [];
  for (let side = 0; side < 2; side++) {
    const [x, y, z] = STANDS[side];
    const rimMesh = MeshBuilder.CreateTorus('choice rim', { diameter: 0.625, thickness: 0.014, tessellation: 72 }, scene);
    rimMesh.position.set(x, y + 0.004, z); rimMesh.material = glow(`rim ${side}`, SIDES[side], 1.1); rimMesh.isPickable = false; rims.push(rimMesh);
    const s = shade.mesh.clone(`shade ${side}`); s.setEnabled(true); s.position.set(x, y + 0.003, z); s.scaling.setAll(0.56); shades.push(s);
    const root = new TransformNode(`choice ${side}`, scene); root.position.set(x, y + 0.002, z); models.push(root);
    const stand = MeshBuilder.CreateCylinder(`choice ${side + 1} stand`, { diameter: 0.66, height: y, tessellation: 24 }, scene);
    stand.position.set(x, y / 2, z); stand.visibility = 0; stand.metadata = { side };
    const plate = canvasPlane(`choice label ${side}`, 0.42, 0.135, 640);
    bend(plate.mesh, 0.42, 0.135, 0.318); plate.mesh.position.set(x, y - 0.19, z); plates.push(plate);
  }
  function plateText(side, text) {
    plates[side].draw((ctx, w, h) => {
      ctx.fillStyle = '#1b1512'; ctx.beginPath(); ctx.roundRect(3, 3, w - 6, h - 6, h * 0.2); ctx.fill();
      ctx.strokeStyle = SIDES[side]; ctx.lineWidth = 5; ctx.stroke();
      ctx.font = `650 ${Math.round(h * 0.58)}px ${FONT}`; ctx.fillStyle = CREAM; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, w / 2, h * 0.53, w * 0.9);
    });
  }
  function object(type, parent, side, text) {
    const set = figures[type] ?? figures.symbol;
    for (const part of set) { const mesh = part.clone(`${type} part`, parent); mesh.setEnabled(true); mesh.isPickable = true; mesh.metadata = { side }; }
    parent.rotation.y = 0;
    if (set !== figures.symbol) return;
    // A record for a word with no thing to show: the word is on its label.
    const disc = MeshBuilder.CreateDisc('record label', { radius: 0.112, tessellation: 48 }, scene);
    const texture = new DynamicTexture('record label', { width: 512, height: 512 }, scene, true);
    const ctx = texture.getContext();
    ctx.fillStyle = SIDES[side]; ctx.fillRect(0, 0, 512, 512); ctx.fillStyle = '#1b1512'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `700 118px ${FONT}`; ctx.fillText(text, 256, 176, 400); ctx.font = `600 30px ${FONT}`; ctx.fillText('SOUND LAB', 256, 372);
    ctx.beginPath(); ctx.arc(256, 268, 20, 0, 7); ctx.fill(); texture.update(false);
    const mat = new PBRMaterial('record label', scene); mat.metallic = 0; mat.roughness = 0.7; mat.albedoTexture = texture;
    disc.material = mat; disc.parent = parent; disc.position.set(0, 0.285, -0.0065); disc.rotation.x = 0.157; disc.metadata = { side };
    disc.onDisposeObservable.add(() => { texture.dispose(); mat.dispose(); });
  }

  const ringMat = glow('answer ring', AMBER, 1.3);
  const ring = MeshBuilder.CreateTorus('answer ring', { diameter: 0.46, thickness: 0.022, tessellation: 72 }, scene);
  ring.position.set(ANSWER[0], ANSWER[1] + 0.012, ANSWER[2]); ring.material = ringMat; ring.isPickable = false;
  const receiver = MeshBuilder.CreateCylinder('answer place', { diameter: 0.6, height: 0.9, tessellation: 24 }, scene);
  receiver.position.set(ANSWER[0], 0.46, ANSWER[2]); receiver.visibility = 0; receiver.metadata = { answer: true };
  const beam = MeshBuilder.CreateCylinder('answer glow', { diameterBottom: 0.44, diameterTop: 0.6, height: 0.5, tessellation: 48, cap: Mesh.NO_CAP, sideOrientation: Mesh.DOUBLESIDE }, scene);
  beam.position.set(ANSWER[0], ANSWER[1] + 0.26, ANSWER[2]); beam.isPickable = false;
  {
    const mat = new StandardMaterial('answer glow', scene); mat.disableLighting = true; mat.diffuseColor = mat.specularColor = Color3.Black(); mat.emissiveColor = C(AMBER);
    const t = new DynamicTexture('answer glow', { width: 4, height: 128 }, scene, true), ctx = t.getContext(), g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,.5)'); ctx.fillStyle = g; ctx.fillRect(0, 0, 4, 128); t.update(); t.hasAlpha = true;
    mat.opacityTexture = t; mat.disableDepthWrite = true; beam.material = mat;
  }
  const answerPlate = canvasPlane('answer instruction', 0.36, 0.1, 640);
  bend(answerPlate.mesh, 0.36, 0.1, 0.278); answerPlate.mesh.position.set(ANSWER[0], ANSWER[1] - 0.15, ANSWER[2]);
  const answerText = (text) => answerPlate.draw((ctx, w, h) => { ctx.font = `700 ${Math.round(h * 0.46)}px ${FONT}`; ctx.fillStyle = AMBER; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, w / 2, h / 2, w * 0.98); });
  answerText('PLACE IT HERE');
  const interaction = createObjectInteraction({
    models, target: V(ANSWER[0], 1.1, ANSWER[2]), enabled: () => activity.view === 'listen' && activity.heard,
    onAnswer: onChoose,
    onSelect(side) {
      answerText(side === null ? 'PLACE IT HERE' : 'NOW TAP HERE');
      models.forEach((root, i) => root.getChildMeshes().forEach((mesh) => { mesh.renderOutline = i === side; mesh.outlineColor = C(AMBER); mesh.outlineWidth = 0.006; }));
    },
  });

  // ---------------------------------------------------------------- the head: a mouth that moves

  const mouth = new TransformNode('head', scene); mouth.position.copyFrom(HEAD);
  head.addAllToScene();
  for (const r of head.rootNodes) r.parent = mouth;
  const piece = {}, morphs = {};
  for (const mesh of head.meshes) {
    if (!mesh.getTotalVertices()) continue;
    mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true;
    piece[mesh.name] = mesh;
    const m = mesh.morphTargetManager;
    for (let i = 0; i < (m?.numTargets ?? 0); i++) { const t = m.getTarget(i); t.influence = 0; (morphs[t.name] ??= []).push(t); }
    mesh.material.environmentIntensity = 0.75; mesh.material.maxSimultaneousLights = 3;
  }
  const mat = (name) => piece[name].material;
  for (const name of ['head_lining', 'tongue', 'gum_upper']) { mat(name).clearCoat.isEnabled = true; mat(name).clearCoat.intensity = 0.55; mat(name).clearCoat.roughness = 0.22; }
  for (const name of ['head_cut', 'tongue_cut']) { mat(name).environmentIntensity = 0.45; mat(name).roughness = 0.5; }
  const lips = MeshBuilder.CreateSphere('lips', { diameter: 1, segments: 8 }, scene);
  lips.parent = mouth; lips.position.set(-0.82, 0.88, 0.06); lips.scaling.set(0.17, 0.3, 0.3); lips.visibility = 0;
  const foldMat = mat('vocal_fold'), foldColor = foldMat.albedoColor.clone();

  const symbolLabel = label('mouth sound', V(1.5, 1.84, 2.95), 0.9, 0.34, { px: 768, weight: 500 });
  const voiceLabel = label('voice', V(1.5, 1.6, 2.95), 0.8, 0.075, { color: MUTED });
  const partLabel = canvasPlane('mouth part', 1.0, 0.3, 1024); partLabel.mesh.position.set(1.5, 1.0, 2.95);
  const parts = { tongue: [piece.tongue, piece.tongue_cut], teeth: [piece.teeth_upper, piece.teeth_lower], lips: [lips] };
  for (const [part, meshes] of Object.entries(parts)) for (const mesh of meshes) { mesh.isPickable = true; mesh.metadata = { part }; }
  const explanations = { tongue: ['Tongue', 'Watch how high and how far forward it goes.'], teeth: ['Teeth', 'For /θ/ the tongue comes between them. For /v/ they touch the lower lip.'], lips: ['Lips', 'They close for /b/. For /v/ the lower one meets the teeth.'] };
  function partText() {
    const [title, text] = explanations[selectedPart] ?? ['', ''];
    partLabel.draw((ctx, w) => {
      ctx.textAlign = 'center'; ctx.textBaseline = 'top'; let y = 14;
      if (title) { ctx.font = `700 64px ${FONT}`; ctx.fillStyle = AMBER; ctx.fillText(title, w / 2, y); y += 84; }
      ctx.font = `500 48px ${FONT}`; ctx.fillStyle = title ? CREAM : MUTED;
      for (const line of wrap(ctx, text, w * 0.96)) { ctx.fillText(line, w / 2, y); y += 60; }
    });
  }
  function inspectPart(part) {
    selectedPart = selectedPart === part ? null : part;
    for (const [key2, meshes] of Object.entries(parts)) for (const mesh of meshes) if (mesh !== lips) {
      mesh.renderOutline = selectedPart === key2; mesh.outlineColor = C(AMBER); mesh.outlineWidth = 0.008;
    }
    partText();
  }
  partText();

  // The air: beads that follow its real way out, through the throat, over the tongue and past the lips.
  const BEADS = 46, poses = data.poses;
  const bead = MeshBuilder.CreateSphere('air', { diameter: 1, segments: 6 }, scene);
  bead.material = glow('air', '#bfe9ff', 1.1); bead.parent = mouth; bead.isPickable = false; bead.alwaysSelectAsActiveMesh = true;
  const beadData = new Float32Array(BEADS * 16);
  bead.thinInstanceSetBuffer('matrix', beadData, 16, false);
  const airNow = poses.schwa.air.map((p) => [...p]);
  // Every way the head can move: the lips, jaw and soft palate, then the tongue's shapes.
  const LIPS = ['jaw', 'close', 'bite', 'spread', 'round', 'velum'], weights = Object.fromEntries(Object.keys(morphs).map((k) => [k, 0]));
  let mouthKey = null, said = MOUTHS.schwa, step = 0, stepTime = 0, flow = 0, animated = true, elapsed = 0, shownSymbol = null, turnTo = 0, fresh = true;
  let contrast = null, lastCompareSide = -1;
  function setMouth(key2, symbol) {
    if (shownSymbol !== symbol) { shownSymbol = symbol; symbolLabel.set(`/${symbol}/`); }
    if (mouthKey === key2 || !MOUTHS[key2]) return;
    mouthKey = key2; said = MOUTHS[key2]; step = stepTime = 0;
    voiceLabel.set(poses[said.steps[0].pose].nose ? 'Voice on, through the nose' : said.voiced ? 'Voice on' : 'Voice off, air only');
  }
  const mix = (a, b, t) => a + (b - a) * t;
  function stepMouth(dt) {
    const steps = said.steps;
    stepTime += dt;
    if (animated && steps.length > 1 && stepTime > steps[step].move + steps[step].hold) { step = (step + 1) % steps.length; stepTime = 0; }
    const now = steps[step], pose = poses[now.pose], k = fresh || !animated ? 1 : 1 - Math.exp(-dt * 3.6 / now.move);
    fresh = false;
    for (const name of Object.keys(weights)) weights[name] = mix(weights[name], (LIPS.includes(name) ? pose[name] : pose.tongue[name]) ?? 0, k);
    for (const [name, targets] of Object.entries(morphs)) for (const t of targets) if (Math.abs(t.influence - weights[name]) > 1e-4) t.influence = weights[name] < 1e-3 ? 0 : weights[name];
    for (let i = 0; i < airNow.length; i++) for (const c of [0, 1]) airNow[i][c] = mix(airNow[i][c], pose.air[i][c], k);
    const buzz = said.voiced && animated ? 0.55 + 0.45 * Math.sin(elapsed * 34) : 0;
    foldMat.emissiveColor.set(buzz * 1.5, buzz * 0.75, buzz * 0.18);
    foldMat.albedoColor = foldColor;
    const held = pose.stop !== undefined && !pose.nose, hiss = held ? 0 : said.hiss, N = airNow.length;
    flow += dt * (hiss > 0.8 ? 0.5 : 0.36);
    // Held back, the air fills the way to where it's stopped; let go, it leaves from there at once.
    const from = now.puff ? poses[steps[(step + steps.length - 1) % steps.length].pose].stop : 0, appear = steps.length > 1 && (held || now.puff) ? Math.min(1, stepTime * 7) : 1;
    bead.setEnabled(animated);
    for (let i = 0; i < BEADS; i++) {
      const f = i / BEADS;
      let t = (flow + f) % 1, size = 0.014, shown = appear;
      if (held) { t = f * pose.stop * Math.min(1, 0.45 + stepTime); shown = 1; }
      else if (now.puff) { t = f * from + stepTime * (said.voiced ? 0.5 : 0.75); shown = 1; if (t > from) size = said.voiced ? 0.015 : 0.019; if (t > 1) t = hiss ? (flow + f) % 1 : (size = 0, 1); }
      if (said.voiced && !held) size *= 0.75 + 0.55 * Math.max(0, Math.sin((t * 9 - elapsed * 1.2) * Math.PI * 2)); // the voice comes in pulses
      const g = Math.min(N - 1.001, Math.max(0, t * (N - 1))), a = Math.floor(g), u = g - a;
      const out = Math.max(0, (t - 0.8) / 0.2);
      const r = (out * out * 0.05 + 0.006 + hiss * out * 0.03), q = i * 2.399, shake = hiss * Math.max(0, t - (mouthKey === 'h' ? 0.3 : 0.72)) * 0.05;
      const x = mix(airNow[a][0], airNow[a + 1][0], u) + Math.sin(elapsed * 40 + i * 7) * shake;
      const y = mix(airNow[a][1], airNow[a + 1][1], u) + Math.cos(q) * r + Math.sin(elapsed * 47 + i * 5) * shake;
      size *= Math.min(1, t * 8) * (1 - out * out * 0.85) * shown;
      const o = i * 16; beadData.fill(0, o, o + 16);
      beadData[o] = beadData[o + 5] = beadData[o + 10] = size; beadData[o + 15] = 1;
      beadData[o + 12] = x; beadData[o + 13] = y; beadData[o + 14] = -0.018 + Math.sin(q) * r * 0.8;
    }
    bead.thinInstanceBufferUpdated('matrix');
    mouth.rotation.y += (turnTo - mouth.rotation.y) * (animated ? 1 - Math.exp(-dt * 6) : 1);
  }

  // ---------------------------------------------------------------- the speaking station

  const wall = createWall(scene, { width: WALL.width, height: WALL.height, position: V(WALL.x, WALL.y, WALL.z) });
  const wallNames = [['Example', 0.96, '#ffc98a'], ['You', -0.09, '#9be3d3']].map(([text, y, color]) => {
    const l = label(`wall ${text}`, V(WALL.x + WALL.width / 2 - 0.4, WALL.y + y - 0.07, WALL.z - 0.012), 0.72, 0.16, { color, px: 512, weight: 700 }); l.set(text); l.mesh.setEnabled(false); return l;
  });
  // The light over the wall: red while you record.
  const lamp = canvasPlane('recording lamp', 1.15, 0.26, 768); lamp.mesh.position.set(WALL.x, 3.42, 4.86);
  let lampOn = null;
  function setLamp(on) {
    if (lampOn === on) return; lampOn = on;
    lamp.draw((ctx, w, h) => {
      ctx.fillStyle = on ? '#e23a22' : '#241a15'; ctx.beginPath(); ctx.roundRect(6, 6, w - 12, h - 12, h * 0.16); ctx.fill(); ctx.strokeStyle = on ? '#ff9a7a' : '#5a4433'; ctx.lineWidth = 7; ctx.stroke();
      ctx.font = `700 ${Math.round(h * 0.46)}px ${FONT}`; ctx.fillStyle = on ? '#fff3e6' : '#8a705a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.letterSpacing = '10px'; ctx.fillText('RECORDING', w / 2, h * 0.53);
    });
  }
  setLamp(false);
  // The sheet on the music stand, with the words to say.
  const sheet = canvasPlane('words to say', 1, 1, 1024);
  {
    const a = 62 * Math.PI / 180, yaw = 0.5, c = Math.cos(yaw), s = Math.sin(yaw);
    const at = (u, v, o) => { const py = v * Math.cos(a) - o * Math.sin(a); return [-2.35 + u * c + py * s, 1.08 + v * Math.sin(a) + o * Math.cos(a), 1.5 - u * s + py * c]; };
    const shape = new VertexData();
    shape.positions = [at(-0.22, 0, 0.004), at(0.22, 0, 0.004), at(0.22, 0.33, 0.004), at(-0.22, 0.33, 0.004)].flat();
    shape.indices = [0, 2, 1, 0, 3, 2]; shape.uvs = [0, 0, 1, 0, 1, 1, 0, 1]; shape.normals = [0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1];
    shape.applyToMesh(sheet.mesh); sheet.mat.backFaceCulling = false;
  }
  let sheetWas = null;
  function setSheet(title, small) {
    const k = `${title}|${small}`; if (k === sheetWas) return; sheetWas = k;
    sheet.draw((ctx, w, h) => {
      ctx.fillStyle = '#efe5d2'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#8a7a64'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.save(); ctx.scale(1, 0.44 / 0.33); const H = h * 0.33 / 0.44;
      ctx.font = `600 44px ${FONT}`; ctx.fillText(small, w / 2, H * 0.14);
      ctx.fillStyle = '#2a1f17'; let size = title.length < 9 ? 250 : 132; ctx.font = `700 ${size}px ${FONT}`;
      const lines = wrap(ctx, title, w * 0.86); lines.forEach((line, i) => ctx.fillText(line, w / 2, H * 0.55 + (i - (lines.length - 1) / 2) * size * 1.1, w * 0.9)); ctx.restore();
    });
  }
  setSheet('Say it', 'SOUND LAB');

  // ---------------------------------------------------------------- the board of buttons, in VR (the page has its own)

  const board = new TransformNode('board', scene);
  const BW = 1.5, BH = 1.02, boardPlane = canvasPlane('board', BW, BH, 1536, board);
  const controls = Array.from({ length: 8 }, (_, i) => {
    const mesh = MeshBuilder.CreatePlane(`lab control ${i}`, { size: 1 }, scene);
    mesh.parent = board; mesh.visibility = 0; mesh.position.z = -0.01; mesh.metadata = { control: i };
    return { mesh, action: null };
  });
  let boardKey = '';
  function drawBoard(d) {
    const shown = d.actions.slice(0, 8), k = JSON.stringify([d.view, d.title, d.hint, d.status, d.teaching, d.busy, shown.map((a) => [a.label, a.primary])]);
    if (k === boardKey) return; boardKey = k;
    boardPlane.draw((ctx, w, h) => {
      const round = (x, y, ww, hh, r) => { ctx.beginPath(); ctx.roundRect(x, y, ww, hh, r); };
      ctx.fillStyle = 'rgba(18,14,12,.93)'; round(4, 4, w - 8, h - 8, 44); ctx.fill(); ctx.strokeStyle = 'rgba(255,176,32,.5)'; ctx.lineWidth = 4; ctx.stroke();
      ctx.textBaseline = 'top'; ctx.textAlign = 'left'; let y = 52;
      ctx.font = `700 74px ${FONT}`; ctx.fillStyle = '#fff'; ctx.fillText(d.title, 64, y, w - 128); y += 100;
      ctx.font = `500 42px ${FONT}`; ctx.fillStyle = '#ddd3c4';
      const text = d.view === 'mouth' || d.view === 'guide' ? d.teaching : d.hint;
      for (const line of wrap(ctx, text ?? '', w - 128).slice(0, 4)) { ctx.fillText(line, 64, y); y += 56; }
      if (d.status) { ctx.fillStyle = '#ffd27a'; for (const line of wrap(ctx, d.status, w - 128).slice(0, 2)) { ctx.fillText(line, 64, y + 6); y += 56; } }
      const rows = Math.ceil(shown.length / 2), bh = 116, gap = 22, bw = (w - 128 - gap) / 2;
      shown.forEach((a, i) => {
        const x = 64 + (i % 2) * (bw + gap), yy = h - 56 - (rows - Math.floor(i / 2)) * (bh + gap) + gap, wide = i === shown.length - 1 && i % 2 === 0 ? w - 128 : bw, off = d.busy && a.label !== 'Stop recording';
        ctx.globalAlpha = off ? 0.4 : 1; ctx.fillStyle = a.primary ? AMBER : 'rgba(255,255,255,.10)'; round(x, yy, wide, bh, bh / 2); ctx.fill();
        if (!a.primary) { ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.lineWidth = 3; ctx.stroke(); }
        ctx.fillStyle = a.primary ? '#17110a' : '#fff'; ctx.font = `600 44px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(a.label, x + wide / 2, yy + bh / 2 + 2, wide - 48); ctx.globalAlpha = 1; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
        const c = controls[i].mesh, m = BW / w; c.scaling.set(wide * m, bh * m, 1); c.position.x = (x + wide / 2) * m - BW / 2; c.position.y = BH / 2 - (yy + bh / 2) * m;
      });
    });
  }

  // ---------------------------------------------------------------- the reflection of the room in what shines

  {
    const probe = new ReflectionProbe('room', 128, scene, true, true, true);
    probe.position.set(0.4, 1.7, 0.4); probe.renderList.push(...room.baked, ...room.props, wall.mesh);
    const cube = probe.cubeTexture; cube.updateSamplingMode(Texture.TRILINEAR_SAMPLINGMODE); cube.refreshRate = 0;
    const wait = setInterval(() => {
      if (![...room.baked, ...room.props].every((m) => m.isReady(true))) return;
      clearInterval(wait);
      cube.onAfterUnbindObservable.addOnce(() => setTimeout(() => {
        scene.customRenderTargets.splice(scene.customRenderTargets.indexOf(cube), 1); cube._shouldRender = () => false;
        scene.environmentTexture = cube; scene.environmentIntensity = 1;
      }));
      scene.customRenderTargets.push(cube);
    }, 100);
  }

  // ---------------------------------------------------------------- every frame

  scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(0.1, engine.getDeltaTime() / 1000); elapsed += dt;
    models.forEach((root, i) => {
      const held = interaction.held?.model === root;
      if (!held && animated) root.rotation.y = 0.28 * Math.sin(elapsed * 0.5 + i * 1.4);
      const tall = held || activity.playing ? 1.6 : 1; rims[i].material.emissiveColor = sideGlow[i].scale((tall + (animated && activity.playing ? 0.5 * Math.sin(elapsed * 9 + i * 3) : 0)) * 0.9);
    });
    const ready = activity.view === 'listen' && activity.heard, pulse = animated ? 0.5 + 0.5 * Math.sin(elapsed * 3.2) : 0.6;
    ringMat.emissiveColor = amberGlow.scale(ready ? 1.2 + pulse * 1.3 : 0.35);
    beam.visibility = ready ? 0.35 + 0.4 * pulse : 0; beam.setEnabled(ready && receiver.isEnabled());
    if (comparison && contrast) {
      const side = Math.floor(elapsed / 2.6) % 2;
      if (side !== lastCompareSide) { lastCompareSide = side; mouthKey = null; setMouth(contrast.keys[side], contrast.symbols[side]); }
    }
    stepMouth(dt);
    wall.update(dt, activity.playing || activity.recording);
  });
  scene.onPointerObservable.add((info) => {
    if (info.type !== PointerEventTypes.POINTERTAP || !info.pickInfo?.hit) return;
    const d = info.pickInfo.pickedMesh.metadata;
    if (!d) return;
    if (d.control !== undefined) { controls[d.control].action?.(); return; }
    if (d.part) { inspectPart(d.part); return; }
    if (d.answer) { interaction.release(null, true); return; }
    if (d.side !== 0 && d.side !== 1) return;
    if (activity.view === 'listen') {
      if (!activity.heard) { onChoose(d.side); return; }
      if (interaction.held?.anchor) return;
      interaction.reset(); interaction.take(d.side); return;
    }
    onChoose(d.side);
  });

  return {
    scene, floor, interaction, wall,
    attachXr(rig) { attachGripInteraction(rig, interaction, models); },
    rotateMouth(direction) { turnTo = Math.max(-0.9, Math.min(0.9, turnTo + direction * 0.3)); },
    compareMouth(keys, symbols) {
      contrast = { keys, symbols }; comparison = !comparison; lastCompareSide = -1; return comparison;
    },
    stopComparison() { comparison = false; },
    get comparing() { return comparison; },
    get morphing() { return { ...weights }; },
    setActivity(d) {
      const changed = activity.view !== d.view; activity = d;
      if (changed || d.view !== 'listen' || !d.heard) interaction.reset();
      const s = STATIONS[d.station]; board.position.set(...s.console); board.rotation.y = s.turn;
      const active = d.inXr && STATION_VIEWS.includes(d.view), inside = d.view === 'mouth' || d.view === 'guide';
      board.setEnabled(!!active);
      if (active) drawBoard(d);
      controls.forEach((c, i) => {
        const a = d.actions[i]; c.mesh.setEnabled(!!active && !!a);
        c.action = a && (!d.busy || a.label === 'Stop recording') ? a.onClick : null;
      });
      receiver.setEnabled(d.view === 'listen'); ring.setEnabled(d.view === 'listen'); answerPlate.mesh.setEnabled(d.view === 'listen');
      partLabel.mesh.setEnabled(inside);
      if (changed && !inside && selectedPart) inspectPart(selectedPart);
      const speaking = d.view === 'speak';
      wall.split(speaking); for (const l of wallNames) l.mesh.setEnabled(speaking);
      setLamp(!!d.recording);
      if (speaking) setSheet(d.title, 'SAY THIS OUT LOUD'); else setSheet('Say it', 'SOUND LAB');
      if (!inside) turnTo = 0;
    },
    setChoices(types, labels) {
      interaction.reset();
      models.forEach((root, i) => {
        root.getChildMeshes().forEach((mesh) => mesh.dispose());
        object(types[i], root, i, labels[i]); plateText(i, labels[i]);
      });
    },
    setMouth,
    showMouth(show) { for (const l of [symbolLabel, voiceLabel]) l.mesh.setEnabled(show); },
    animateMouth(value) { animated = value; wall.still(!value); },
  };
}
