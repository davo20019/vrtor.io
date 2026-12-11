// The Solar System round a point in front of you: every planet in its true direction from the Sun on the date,
// its distance squeezed so that Pluto fits in the room, its size made up.
import { Color3, MeshBuilder, Vector3 } from '@babylonjs/core';
import { BODIES, PLANETS } from './bodies.js';
import { makeLabel } from './labels.js';
import { helio, julian, moonAt, orbitPath } from './orbits.js';
import { pointCloud } from './sky.js';
import { toScene } from './worlds.js';

export const CENTRE = new Vector3(0, 1.08, 2.35);
const SIZE = { sun: 0.13, mercury: 0.021, venus: 0.033, earth: 0.035, mars: 0.026, ceres: 0.012, jupiter: 0.09, saturn: 0.072, uranus: 0.05, neptune: 0.048, pluto: 0.018 };
const MOON = { moon: 0.01, io: 0.009, europa: 0.008, ganymede: 0.012, callisto: 0.011, enceladus: 0.006, titan: 0.012, triton: 0.009, charon: 0.009 };
/** Distance from the Sun in the room (m) for a true one in AU. */
const squeeze = (r) => 0.6 * r ** 0.42;
/** Days a second. */
const RATES = [-3650, -365, -30, -5, -1, 1, 5, 30, 365, 3650];
const NOW = 5;

const put = (v) => {
  const p = toScene(v), r = p.length();
  return p.scaleInPlace(squeeze(r) / r);
};

export function createOrrery(scene, worlds, { changed }) {
  let jd = julian(new Date()), rate = NOW, playing = false, live = true, on = false;
  let lines = null, belts = null, labels = null;
  const ids = ['sun', ...PLANETS];

  function build() {
    lines = MeshBuilder.CreateLineSystem('orbits', { lines: PLANETS.map((id) => orbitPath(id, jd).map((v) => put(v).addInPlace(CENTRE))) }, scene);
    lines.color = new Color3(0.42, 0.52, 0.7);
    lines.alpha = 0.4;
    lines.isPickable = false;
    let seed = 3;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const scatter = (n, pick, tilt, color, size) => {
      const list = [];
      while (list.length < n) {
        const a = pick();
        if (a === null) continue;
        const t = rnd() * 2 * Math.PI, lat = (rnd() + rnd() + rnd() - 1.5) * tilt, k = 0.45 + 0.55 * rnd();
        const r = squeeze(a * (1 + (rnd() - 0.5) * 0.12));
        list.push([r * Math.cos(t) * Math.cos(lat), r * Math.sin(lat), r * Math.sin(t) * Math.cos(lat), color[0] * k, color[1] * k, color[2] * k, size * (0.7 + 0.6 * rnd())]);
      }
      return list;
    };
    // The asteroid belt, with the gaps Jupiter keeps clear; and the Kuiper belt. Drawn, not listed: real ones number millions.
    const gaps = [2.5, 2.82, 2.96];
    belts = [
      pointCloud(scene, 'asteroids', scatter(1500, () => {
        const a = 2.1 + rnd() * 1.2;
        return gaps.some((g) => Math.abs(a - g) < 0.03) ? null : a;
      }, 0.22, [0.62, 0.56, 0.48], 1.7)),
      pointCloud(scene, 'kuiper', scatter(1300, () => 39 + rnd() * 9, 0.22, [0.46, 0.55, 0.68], 1.8)),
    ];
    for (const b of belts) b.mesh.position.copyFrom(CENTRE);
    labels = Object.fromEntries(ids.map((id) => [id, makeLabel(scene, BODIES[id].name, { size: 0.021 })]));
  }

  return {
    ids,
    enter() {
      if (!lines) build();
      on = true;
      lines.setEnabled(true);
      for (const b of belts) b.mesh.setEnabled(true);
      for (const id of ids) {
        const w = worlds.get(id);
        labels[id].show(true);
        w.setAxis('true');
        w.setDetail(id === 'sun' || SIZE[id] > 0.04 ? 'mid' : 'low');
        w.glow?.setEnabled(true);
        w.mat.setFloat(id === 'sun' ? 'fine' : 'ambient', id === 'sun' ? 0.9 : 0.02);
        w.setVisible(true);
        for (const m of w.b.moons ?? []) {
          worlds.get(m).setVisible(true);
          worlds.get(m).setDetail('low');
        }
      }
    },
    exit() {
      on = false;
      if (!lines) return;
      lines.setEnabled(false);
      for (const b of belts) b.mesh.setEnabled(false);
      for (const l of Object.values(labels)) l.show(false);
    },
    update(dt, eye) {
      if (!on) return;
      // Until you start the clock, it keeps real time.
      if (live) jd = julian(new Date());
      if (playing) {
        jd += RATES[rate] * dt;
        belts[0].mesh.rotation.y -= dt * 0.012;
        belts[1].mesh.rotation.y -= dt * 0.002;
      }
      const at = new Vector3();
      for (const id of ids) {
        const w = worlds.get(id);
        if (id === 'sun') w.place(CENTRE, SIZE.sun);
        else {
          w.place(put(helio(id, jd)).addInPlace(CENTRE), SIZE[id], 0.075);
          CENTRE.subtractToRef(w.root.position, w.sun);
          w.sun.normalize();
          w.spin += dt * 0.25 * Math.sign(w.b.spin);
        }
        // The name sits over it, higher for whatever is nearer.
        at.copyFrom(w.root.position);
        at.y += SIZE[id] * (id === 'saturn' ? 1.5 : 1.15) + Vector3.Distance(at, eye) * 0.02;
        labels[id].at(at, eye);
        (w.b.moons ?? []).forEach((m, i) => {
          const mw = worlds.get(m);
          const d = toScene(moonAt(m, jd)).normalize().scaleInPlace(SIZE[id] * (id === 'saturn' ? 2.5 : 1.5) + 0.02 + i * 0.022);
          mw.place(w.root.position.add(d), MOON[m], 0.02);
          mw.sun.copyFrom(w.sun);
        });
      }
    },
    get jd() { return jd; },
    set jd(v) { jd = v; live = false; },
    get playing() { return playing; },
    get live() { return live; },
    toggle() {
      playing = !playing;
      live = false;
      changed();
    },
    faster(step) {
      // The first press starts it, a day a second.
      rate = live ? (step > 0 ? NOW : NOW - 1) : Math.max(0, Math.min(RATES.length - 1, rate + step));
      playing = true;
      live = false;
      changed();
    },
    today() {
      jd = julian(new Date());
      rate = NOW;
      playing = false;
      live = true;
      changed();
    },
    /** "365 days a second" */
    speed() {
      if (live) return 'Right now';
      if (!playing) return 'Paused';
      const r = RATES[rate], n = Math.abs(r);
      const unit = n >= 3650 ? '10 years' : n >= 365 ? 'A year' : n >= 30 ? 'A month' : n === 1 ? 'A day' : `${n} days`;
      return `${unit} a second${r < 0 ? ', backwards' : ''}`;
    },
  };
}
