// The Sun and planets at one scale, sizes and distances both: 1 to 10 billion. The Sun is a 14 cm ball, the Earth a
// grain of sand 15 metres off, Neptune 450 metres. The line of worlds slides past you; you stay on your platform.
import { Color3, DynamicTexture, MeshBuilder, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core';
import { faceViewer } from '@vrtor/xr-shell';
import { AU_KM, BODIES, C_KM_S, DISTANCE } from './bodies.js';
import { makeLabel } from './labels.js';
import { pointCloud } from './sky.js';

const KM_PER_M = 1e7;
const AU = AU_KM / KM_PER_M;
const LIGHT = C_KM_S / KM_PER_M;
const LINE = new Vector3(-0.22, 1.36, 0);
/** Where the place you've come to stands ahead of you (m). */
const AHEAD = 1.1;
const SPEEDS = [1, 10, 100, 300];
export const STOPS = ['sun', ...Object.keys(DISTANCE)];
export const along = (id) => (id === 'sun' ? 0 : DISTANCE[id] * AU);

const duration = (s) => (s < 60 ? `${Math.round(s)} s` : s < 3600 ? `${Math.floor(s / 60)} min ${Math.round(s % 60)} s` : `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`);
const km = (m) => {
  const v = m * KM_PER_M;
  return v < 1e6 ? `${Math.round(v / 1000).toLocaleString('en-US')},000 km` : v < 1e9 ? `${Math.round(v / 1e6)} million km` : `${(v / 1e9).toFixed(1)} billion km`;
};

export function createDistance(scene, worlds, { changed }) {
  /** How far from the Sun you've come, m. */
  let s = 0, riding = false, speed = 2, on = false, clock = 0;
  let parts = null;

  function build() {
    const root = new TransformNode('distance', scene);
    const track = new TransformNode('distance-track', scene);
    track.parent = root;
    const far = along('pluto');
    const L = [[new Vector3(0, 0, 0), new Vector3(0, 0, far + 4)]];
    for (let i = 1; i <= 40; i++) L.push([new Vector3(-0.1, 0, i * AU), new Vector3(0.1, 0, i * AU)]);
    const line = MeshBuilder.CreateLineSystem('distance-line', { lines: L }, scene);
    line.color = new Color3(0.4, 0.55, 0.85);
    line.alpha = 0.55;
    line.parent = track;
    line.position.copyFrom(LINE);
    line.position.y -= 0.12;
    // A steady place to stand.
    const deck = MeshBuilder.CreateDisc('deck', { radius: 0.75, tessellation: 64 }, scene);
    deck.rotation.x = Math.PI / 2;
    deck.parent = root;
    const dm = new StandardMaterial('deck', scene);
    dm.disableLighting = true;
    dm.emissiveColor = new Color3(0.06, 0.075, 0.11);
    deck.material = dm;
    const rim = MeshBuilder.CreateTorus('deck-rim', { diameter: 1.5, thickness: 0.025, tessellation: 64 }, scene);
    rim.parent = root;
    const rm = new StandardMaterial('deck-rim', scene);
    rm.disableLighting = true;
    rm.emissiveColor = Color3.FromHexString('#ffb020').scale(0.8);
    rim.material = rm;
    // Dust to see yourself move by; only while you do.
    const N = 160, SPAN = 40, dust = [];
    for (let i = 0; i < N; i++) {
      const a = Math.random() * 2 * Math.PI, r = 1.6 + Math.random() * 9, z = Math.random() * SPAN;
      for (const k of [-1, 0, 1]) dust.push([Math.cos(a) * r, 1.4 + Math.sin(a) * r, z + k * SPAN, 0.45, 0.5, 0.6, 1.8]);
    }
    const cloud = pointCloud(scene, 'dust', dust);
    cloud.mesh.parent = root;
    const marks = {};
    const tex = new DynamicTexture('mark', 128, scene, true);
    tex.hasAlpha = true;
    const c = tex.getContext();
    c.strokeStyle = '#ffb020';
    c.lineWidth = 9;
    c.beginPath();
    c.arc(64, 64, 54, 0, 7);
    c.stroke();
    tex.update();
    const mm = new StandardMaterial('mark', scene);
    mm.disableLighting = true;
    mm.emissiveTexture = mm.opacityTexture = tex;
    mm.backFaceCulling = false;
    mm.disableDepthWrite = true;
    for (const id of STOPS) {
      const d = along(id);
      const mark = MeshBuilder.CreatePlane(`mark-${id}`, { size: 1 }, scene);
      faceViewer(mark);
      mark.material = mm;
      mark.isPickable = false;
      marks[id] = { mark, label: makeLabel(scene, BODIES[id].name, { size: 0.02, sub: id === 'sun' ? 'you could hold it in one hand' : `${duration(d / LIGHT)} for light` }) };
    }
    const leaders = MeshBuilder.CreateLineSystem('leaders', { lines: STOPS.map(() => [Vector3.Zero(), Vector3.Zero()]), updatable: true }, scene);
    leaders.color = new Color3(1, 0.75, 0.3);
    leaders.alpha = 0.35;
    leaders.alwaysSelectAsActiveMesh = true;
    for (const m of [line, deck, rim, leaders]) m.isPickable = false;
    parts = { root, track, cloud, marks, leaders };
  }

  const show = (yes) => {
    parts.root.setEnabled(yes);
    parts.leaders.setEnabled(yes);
    for (const m of Object.values(parts.marks)) {
      m.mark.setEnabled(yes);
      m.label.show(yes);
    }
    for (const id of STOPS) worlds.get(id).setVisible(yes);
  };

  return {
    get riding() { return riding; },
    get at() { return s; },
    set at(v) { s = v; },
    get speed() { return SPEEDS[speed]; },
    /** The last world you've come to. */
    get stop() { return [...STOPS].reverse().find((id) => along(id) <= s + 0.5) ?? 'sun'; },
    enter() {
      if (!parts) build();
      on = true;
      s = 0;
      riding = false;
      speed = 2;
      show(true);
      for (const id of STOPS) {
        const w = worlds.get(id);
        w.setAxis('shown');
        w.setDetail(id === 'sun' ? 'mid' : 'low');
        w.sun.set(0, 0.1, -1).normalize();
        w.glow?.setEnabled(true);
        if (id === 'sun') w.mat.setFloat('fine', 0.9);
        else w.mat.setFloat('ambient', 0.03);
      }
    },
    exit() {
      on = false;
      riding = false;
      if (parts) show(false);
    },
    ride(yes) {
      if (yes && s >= along('neptune') - 0.1) s = 0;
      riding = yes;
      changed();
    },
    nextSpeed() {
      speed = (speed + 1) % SPEEDS.length;
      changed();
    },
    update(dt, eye, narrow = false) {
      if (!on) return;
      let v = 0;
      if (riding) {
        const before = this.stop;
        // It eases past a world, so you can see it go by.
        const close = Math.min(...STOPS.map((id) => Math.abs(along(id) - s)));
        v = LIGHT * SPEEDS[speed];
        v = Math.min(v, Math.max(0.35, close * 0.7), Math.max(v * 0.02, 12));
        clock += dt;
        s += v * dt;
        if (s >= along('neptune')) {
          s = along('neptune');
          riding = false;
          changed();
        } else if (this.stop !== before) changed();
      }
      parts.track.position.z = AHEAD - s;
      parts.cloud.mesh.position.z = -(s % 40);
      parts.cloud.mesh.setEnabled(riding);
      const lines = [];
      let rank = 0;
      for (const id of STOPS) {
        const w = worlds.get(id);
        const z = AHEAD + along(id) - s;
        const p = new Vector3(LINE.x, LINE.y, z);
        w.place(p, BODIES[id].R / KM_PER_M);
        const dist = Vector3.Distance(p, eye);
        const { mark, label } = parts.marks[id];
        const ahead = z > 0.45;
        mark.setEnabled(ahead && id !== 'sun');
        label.show(ahead);
        if (!ahead) {
          lines.push([Vector3.Zero(), Vector3.Zero()]);
          continue;
        }
        mark.position.copyFrom(p);
        mark.scaling.setAll(Math.max(0.03, dist * 0.012));
        // Straight down the line they'd all hide each other: their names climb, the nearest lowest.
        // So they go up like a ladder to one side, the lines to them spread like a fan.
        const n = rank++;
        const side = narrow ? 0.02 + n * 0.003 : 0.085 + n * 0.014;
        const up = id === 'sun' ? 0.1 : 0.012 + n * (narrow ? 0.033 : 0.045);
        const at = new Vector3(p.x + dist * (side + label.width / 2), p.y + dist * up, p.z);
        lines.push([p.add(new Vector3(dist * 0.004, dist * 0.005, 0)), at.subtract(new Vector3(dist * label.width * 0.5, 0, 0))]);
        label.at(at, eye);
      }
      MeshBuilder.CreateLineSystem('leaders', { lines, instance: parts.leaders }, scene);
    },
    /** [how far, how long light took] */
    readout() {
      return [s < 0.02 ? 'At the Sun' : `${km(s)} from the Sun`, `Light has taken ${duration(s / LIGHT)}${riding ? ` · ${SPEEDS[speed] === 1 ? 'the speed of light' : `up to ${SPEEDS[speed]}× the speed of light`}` : ''}`];
    },
  };
}
