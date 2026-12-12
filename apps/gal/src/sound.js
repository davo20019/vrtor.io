// What you hear, by where your head is: under water at Los Túneles the reef's crackle and surge and your breath in the
// snorkel; above it the swell on the lava and the lava gulls; at Darwin your regulator at 20 m. Recordings and their
// licences: assets-src/galapagos/CREDITS.md.
const BASE = `${import.meta.env.BASE_URL}audio/`;

const LAYERS = {
  reef: { file: 'reef.mp3', loop: true },
  waves: { file: 'waves.mp3', loop: true },
  snorkel: { file: 'snorkel.mp3', loop: true },
  regulator: { file: 'regulator.mp3', loop: true },
  gull: { file: 'lavagull.mp3', loop: false },
};

/** Which layers play, and how loud, for a place and whether your head is under. */
const MIX = {
  'tuneles-under': { reef: 0.9, snorkel: 0.45, waves: 0.08 },
  'tuneles-above': { waves: 0.7, reef: 0.05 },
  'darwin-under': { regulator: 0.55, reef: 0.35 },
  'darwin-above': { waves: 0.8 },
};

export function createSound() {
  let ctx = null;
  let master = null;
  const gains = {};
  const buffers = {};
  let on = true;
  let mix = 'tuneles-under';
  let gullAt = 8;

  async function start() {
    if (ctx) return ctx.resume();
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = on ? 1 : 0;
    master.connect(ctx.destination);
    await Promise.all(Object.entries(LAYERS).map(async ([k, l]) => {
      const res = await fetch(BASE + l.file);
      buffers[k] = await ctx.decodeAudioData(await res.arrayBuffer());
      if (!l.loop) return;
      const g = ctx.createGain();
      g.gain.value = 0;
      g.connect(master);
      const src = ctx.createBufferSource();
      src.buffer = buffers[k];
      src.loop = true;
      src.connect(g);
      // Each loop starts at a different point, so they don't repeat together.
      src.start(0, Math.random() * buffers[k].duration);
      gains[k] = g;
    }));
    apply(0.5);
  }

  function apply(seconds = 0.6) {
    if (!ctx) return;
    const want = MIX[mix] ?? {};
    for (const [k, g] of Object.entries(gains)) g.gain.setTargetAtTime(want[k] ?? 0, ctx.currentTime, seconds / 3);
  }

  return {
    start,
    get on() { return on; },
    toggle() {
      on = !on;
      if (master) master.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.1);
      return on;
    },
    /** place: 'tuneles' or 'darwin'; under: whether your head is under the water. */
    set(place, under) {
      const next = `${place}-${under ? 'under' : 'above'}`;
      if (next === mix) return;
      mix = next;
      // Ducking under or coming up is quick.
      apply(0.25);
    },
    tick(dt) {
      if (!ctx || mix !== 'tuneles-above' || !buffers.gull) return;
      gullAt -= dt;
      if (gullAt > 0) return;
      gullAt = 14 + Math.random() * 25;
      const g = ctx.createGain();
      g.gain.value = 0.35;
      g.connect(master);
      const src = ctx.createBufferSource();
      src.buffer = buffers.gull;
      src.connect(g);
      src.start();
    },
  };
}
