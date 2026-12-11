// Which animals live where, and what they do.
import { Quaternion, Vector3 } from '@babylonjs/core';
import { createAtolla, createCrabs, createCrawler, createEelpouts, createLanternfish, createRattails, createSablefish, createSiphonophore, createWorms, hash, smooth } from './life.js';
import { createSmoke } from './smoke.js';

export function createLife(scene) {
  const here = {};          // place -> [{ show, update }]
  let now = null;
  const p = new Vector3(), q = new Quaternion();

  // On the way down.
  const lantern = createLanternfish(scene, 26), atolla = createAtolla(scene, 3), siph = createSiphonophore(scene);
  lantern.along(Array.from({ length: 26 }, (_, i) => ({ c: [0.6 * (hash(i) - 0.5), 1.0 + 2.2 * hash(i + 40), 0.8 + 0.6 * hash(i + 9)], r: 1.9 + 1.7 * hash(i + 80), speed: 0.22 + 0.12 * hash(i + 3), phase: i * 0.09 + (i % 3) * 0.12, size: 1.0 + 0.5 * hash(i + 7), rise: 0.35, beat: 9, sway: 0.55, oval: 1 })));
  q.copyFromFloats(0, 0, 0, 1);
  siph.place(0, p.set(1.4, 2.5, 5.2), q, 1);
  siph.moved();
  const jelly = [[-0.25, 2.05, 2.1, 1.1], [1.35, 1.5, 2.7, 1.0], [-2.3, 2.7, 3.0, 1.3]], alarm = [0, 0, 0];
  let next = 3;
  here.descent = [{
    show(on) { if (!on) { lantern.show(false); atolla.show(false); siph.show(false); } },
    update(t, dt, { depth, hands, level }) {
      const l = depth > 90 && depth < 760, deep = depth > 1050 && depth < 2300;
      lantern.show(l); atolla.show(deep); siph.show(deep);
      if (l) lantern.update(t);
      if (!deep) return;
      next -= dt;
      const calls = next < 0 ? Math.floor(Math.random() * 3) : -1;
      if (next < 0) next = 5 + Math.random() * 5;
      jelly.forEach(([x, y, z, s], i) => {
        p.set(x + 0.15 * Math.sin(t * 0.12 + i * 2), y + 0.22 * Math.sin(t * 0.17 + i * 1.7), z + 0.15 * Math.cos(t * 0.1 + i));
        for (const h of hands) if (Vector3.Distance(h.pos, p) < 0.5 && h.stir > 0.1) alarm[i] = 1;
        if (calls === i) alarm[i] = 1;
        alarm[i] = Math.max(0, alarm[i] - dt / 4.5);
        Quaternion.RotationYawPitchRollToRef(t * 0.05 + i, 0.25 * Math.sin(t * 0.11 + i), 0.3 * Math.cos(t * 0.09 + i * 2), q);
        atolla.place(i, p, q, s);
        atolla.set(i, i * 0.37, 0.1 + 0.9 * smooth(0, 0.5, alarm[i]), 0, 0);
      });
      atolla.moved(); atolla.changed();
      siph.set(0, 0.3, 0.55 + 0.45 * Math.sin(t * 0.31), 0, 0);
      siph.changed();
    },
  }];

  const build = {
    whale() {
      const fish = createSablefish(scene, 5);
      fish.along([
        { c: [-2.6, 1.15, -2.0], r: 1.9, speed: 0.26, phase: 0.3, rise: 0.12 },
        { c: [-3.0, 1.45, -1.6], r: 2.4, speed: 0.24, phase: 0.9, size: 0.85 },
        { c: [-2.2, 0.95, -2.6], r: 2.9, speed: -0.28, phase: 3.6, size: 1.1 },
        { c: [-1.2, 1.9, -3.4], r: 3.4, speed: 0.3, phase: 2.2, size: 0.95 },
        { c: [-4.6, 1.0, -0.6], r: 1.6, speed: -0.2, phase: 5.2, size: 0.8 },
      ]);
      return [{ show: fish.show, update: fish.update }];
    },
    vent(site) {
      const { worms, smoke } = site.meta;
      const w = createWorms(scene, worms);
      const eel = createEelpouts(scene, 4);
      eel.along([
        { c: [-0.5, 0.75, 2.0], r: 0.7, speed: 0.07, phase: 0.2, rise: 0.05, beat: 2.4, sway: 1.5 },
        { c: [0.6, 0.85, 2.5], r: 0.6, speed: -0.06, phase: 1.2, rise: 0.05, beat: 2.2, sway: 1.5, size: 1.15 },
        { c: [-1.8, 0.7, 2.2], r: 0.8, speed: 0.08, phase: 4.1, rise: 0.06, beat: 2.6, sway: 1.5, size: 0.9 },
        { c: [0.2, 0.5, 1.3], r: 0.5, speed: 0.05, phase: 2.6, rise: 0.04, beat: 2.2, sway: 1.5, size: 0.85 },
      ]);
      const spots = [[-0.15, 1.75], [0.35, 2.05], [-1.35, 1.9], [0.75, 2.75], [-0.75, 1.55], [0.0, 2.35], [-2.0, 2.3], [0.45, 1.45], [-1.0, 2.2]];
      const crabs = createCrabs(scene, spots.map(([x, z], i) => {
        const y = site.top(x, z), e = 0.07;
        const n = new Vector3(site.top(x - e, z) - site.top(x + e, z), 2 * e, site.top(x, z - e) - site.top(x, z + e));
        n.y = Math.max(n.y, n.length() * 0.6);
        n.normalize();
        return [x, y - 0.004, z, n.x, n.y, n.z, 0.8 + 0.6 * hash(i + 4)];
      }));
      const puff = createSmoke(scene, smoke.map(([x, y, z], i) => [x, y - 0.06, z, [1.15, 1, 0.9, 0.55][i]]));
      return [
        { show: w.show, update: (t, dt, s) => w.update(dt, s.hands) },
        { show: eel.show, update: eel.update },
        crabs, puff,
      ];
    },
    garden(site) {
      const crawl = createCrawler(scene), tails = createRattails(scene, 2);
      crawl.set(0, 0.4, 0, 0, 0);
      crawl.changed();
      tails.along([
        { c: [-1.4, 0.95, 4.6], r: 2.3, speed: 0.2, phase: 2.4, rise: 0.12, beat: 2.2, down: -0.12 },
        { c: [1.4, 1.25, 4.2], r: 2.6, speed: -0.18, phase: 0.6, rise: 0.15, beat: 2.0, size: 1.15, down: -0.1 },
      ]);
      // She walks a slow round over the stones.
      const path = (u, out) => { const a = u * 6.2832; return out.set(-0.55 + 0.75 * Math.cos(a), 0, 2.35 + 0.32 * Math.sin(a)); };
      const ahead = new Vector3();
      let y = null;
      return [
        { show: tails.show, update: tails.update },
        {
          show: crawl.show,
          update(t, dt) {
            const u = t * 0.0035;
            path(u, p); path(u + 0.02, ahead);
            const g = (site.top(p.x, p.z) + site.top(p.x + 0.06, p.z) + site.top(p.x - 0.06, p.z) + site.top(p.x, p.z + 0.06) + site.top(p.x, p.z - 0.06)) / 5;
            y = y === null ? g : y + (g - y) * Math.min(1, dt * 0.7);
            p.y = y + 0.005;
            Quaternion.RotationYawPitchRollToRef(Math.atan2(ahead.x - p.x, ahead.z - p.z), 0, 0, q);
            crawl.place(0, p, q, 0.85);
            crawl.moved();
          },
        },
      ];
    },
  };
  return {
    add(id, site) {
      here[id] = build[id]?.(site) ?? [];
      for (const a of here[id]) a.show(now === id);
    },
    enter(id) {
      if (now) for (const a of here[now] ?? []) a.show(false);
      now = id;
      for (const a of here[id] ?? []) a.show(true);
    },
    update(t, dt, s) { for (const a of here[now] ?? []) a.update?.(t, dt, s); },
  };
}
