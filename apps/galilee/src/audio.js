// What you hear: field recordings (public/sound, credited in CREDITS.md). On shore, frogs and small waves; in the
// boat, water lapping on the planks, the wood working, the sail, oars in their tholes; in the storm, wind, rough
// water on the hull, waves striking and coming aboard, water sloshing over the ceiling, men bailing. No thunder and
// no rain: the Gospels name only wind and waves. Nothing plays until you press something, as browsers ask.
const KEY = 'vrtor.galilee.sound';
const BASE = import.meta.env.BASE_URL;
const BEDS = { calm: 0.8, shore: 0.75, oars: 0.6, creak: 0.6, sail: 0.5, wind: 1.15, rough: 1.0, slosh: 0.75 };
const N = { hit: 5, bail: 4 };

export function createAudio() {
  let ctx = null, master = null, on = true;
  try { on = localStorage.getItem(KEY) !== 'off'; } catch {}
  const beds = {}, clips = {};
  const timer = { hit: 3, bail: 2 };
  const load = async (name) => ctx.decodeAudioData(await (await fetch(`${BASE}sound/${name}.mp3`)).arrayBuffer());
  function build() {
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = on ? 0.9 : 0; master.connect(ctx.destination);
    for (const [k, level] of Object.entries(BEDS)) {
      const out = ctx.createGain(); out.gain.value = 0; out.connect(master);
      beds[k] = { out, level };
      load(`bed_${k}`).then((buf) => {
        const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
        src.connect(out); src.start(0, Math.random() * buf.duration);
      }).catch((e) => console.warn('[galilee] sound', k, e));
    }
    for (const [k, n] of Object.entries(N)) {
      clips[k] = [];
      for (let i = 1; i <= n; i++) load(`ev_${k}_${i}`).then((b) => clips[k].push(b)).catch(() => undefined);
    }
  }
  function play(kind, gain, pan = 0) {
    const list = clips[kind];
    if (!ctx || !on || !list?.length || gain <= 0.001) return;
    const src = ctx.createBufferSource();
    src.buffer = list[Math.floor(Math.random() * list.length)];
    src.playbackRate.value = 0.94 + Math.random() * 0.12;
    const g = ctx.createGain(); g.gain.value = gain;
    let node = src.connect(g);
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; node = node.connect(p); }
    node.connect(master);
    src.start();
  }
  return {
    get on() { return on; },
    unlock() { if (!ctx) build(); if (ctx?.state === 'suspended') ctx.resume().catch(() => undefined); },
    setOn(v) {
      on = v;
      try { localStorage.setItem(KEY, v ? 'on' : 'off'); } catch {}
      if (master) master.gain.setTargetAtTime(v ? 0.9 : 0, ctx.currentTime, 0.1);
    },
    /** A sea striking the boat now (with the spray it throws). */
    hit(gain, pan = 0) { play('hit', gain, pan); },
    /** Each frame: `shore` (on land), `storm` and `breeze` (0..1), `sail` set (0..1), `rowing`, `bilge` depth (m), `afloat`. */
    update(dt, { shore = false, storm = 0, breeze = 0, sail = 0, rowing = false, bilge = 0, near = 1 }) {
      if (!ctx) return;
      const t = ctx.currentTime;
      const mix = {
        shore: shore ? 1 : 0,
        calm: (shore ? 0.25 : 1) * near * (1 - storm * 0.85),
        creak: (shore ? 0.1 : 0.35 + 0.65 * storm) * near,
        sail: sail * (0.3 + breeze) * (1 - storm) * near,
        oars: rowing ? (0.5 + 0.5 * storm) * near : 0,
        // the wind comes in gusts: louder and softer every few seconds
        wind: (Math.pow(storm, 1.3) + breeze * 0.12) * (0.75 + 0.25 * Math.sin(t * 0.9) * Math.sin(t * 0.37 + 1.3) + 0.15 * storm),
        rough: storm * near,
        slosh: Math.min(1, bilge / 0.12) * (0.45 + 0.55 * storm) * near,
      };
      for (const [k, v] of Object.entries(mix)) beds[k]?.out.gain.setTargetAtTime(v * beds[k].level, t, storm > 0.05 ? 0.4 : 1.2);
      timer.hit -= dt;
      if (timer.hit < 0) { timer.hit = 2.5 + Math.random() * (5 - storm * 3); if (storm > 0.35) play('hit', 0.5 * storm * near, Math.random() * 1.4 - 0.7); }
      timer.bail -= dt;
      if (timer.bail < 0) { timer.bail = 1.6 + Math.random() * 1.6; if (bilge > 0.04 && storm > 0.2) play('bail', 0.45 * near, Math.random() * 0.8 - 0.4); }
    },
  };
}
