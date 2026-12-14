// What you hear: real recordings (public/sound, credited in CREDITS.md). Each moment has its own: the Palm Sunday
// crowd and donkeys, the market's crowd with sheep and doves on the Temple Mount, pilgrims at Siloam, crickets in the
// spring night, wind in the olive trees, the shofar from the Temple at sunset on Friday (the Sabbath's start was
// announced with blasts, Mishnah Sukkah 5:5), and birds before dawn. Nothing starts until you press something, as
// browsers ask. Off is remembered.
const KEY = 'vrtor.jerusalem.sound';
const BASE = import.meta.env.BASE_URL;
const N = { turtledove: 3, dove: 3, donkey: 2, shofar: 1, stone: 6, earth: 6 };
const FILE = { turtledove: 'ev_turtledove', dove: 'ev_dove', donkey: 'ev_donkey', shofar: 'ev_shofar', stone: 'step_stone', earth: 'step_earth' };
const BEDS = { crowd: 0.6, flock: 0.45, wind: 0.5, night: 0.4, dawn: 0.55 };
/** Each moment's beds, and its occasional sounds per minute. */
const MIX = {
  palm: { beds: { crowd: 1, wind: 0.4 }, events: { donkey: 1.2, turtledove: 2 } },
  temple: { beds: { crowd: 0.9, flock: 0.7 }, events: { dove: 5, turtledove: 1 } },
  siloam: { beds: { crowd: 0.5, wind: 0.3 }, events: { turtledove: 2, donkey: 0.5 } },
  upper: { beds: { night: 0.35 }, events: {} },
  gethsemane: { beds: { night: 1, wind: 0.7 }, events: {} },
  burial: { beds: { wind: 0.6, night: 0.2 }, events: { shofar: 0.6 } },
  dawn: { beds: { dawn: 1, wind: 0.3 }, events: { turtledove: 1.5 } },
};

export function createAudio() {
  let ctx = null, master = null, on = true, moment = 'palm';
  try { on = localStorage.getItem(KEY) !== 'off'; } catch {}
  const beds = {}, clips = {}, timer = {};
  async function load(name) { const r = await fetch(`${BASE}sound/${name}.mp3`); return ctx.decodeAudioData(await r.arrayBuffer()); }
  function build() {
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = on ? 0.9 : 0; master.connect(ctx.destination);
    for (const [k, level] of Object.entries(BEDS)) {
      const out = ctx.createGain(); out.gain.value = 0; out.connect(master);
      beds[k] = { out, level };
      load(`bed_${k}`).then((buf) => { const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.connect(out); src.start(0, Math.random() * buf.duration); }).catch((e) => console.warn('[jerusalem] sound', k, e));
    }
    for (const [k, n] of Object.entries(N)) { clips[k] = []; for (let i = 1; i <= n; i++) load(`${FILE[k]}_${i}`).then((b) => clips[k].push(b)).catch(() => undefined); }
  }
  function play(kind, gain, { pan = 0, lowpass = 0 } = {}) {
    const list = clips[kind];
    if (!ctx || !on || !list?.length || gain <= 0.001) return;
    const src = ctx.createBufferSource();
    src.buffer = list[Math.floor(Math.random() * list.length)];
    src.playbackRate.value = 0.96 + Math.random() * 0.08;
    let node = src;
    if (lowpass) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lowpass; node = node.connect(f); }
    const g = ctx.createGain(); g.gain.value = gain; node = node.connect(g);
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; node = node.connect(p); }
    node.connect(master);
    src.start();
  }
  return {
    get on() { return on; },
    unlock() { if (!ctx) build(); if (ctx?.state === 'suspended') ctx.resume().catch(() => undefined); },
    setOn(v) { on = v; try { localStorage.setItem(KEY, v ? 'on' : 'off'); } catch {} if (master) master.gain.setTargetAtTime(v ? 0.9 : 0, ctx.currentTime, 0.1); },
    setMoment(k) { moment = k; for (const e of Object.keys(timer)) delete timer[e]; },
    /** Each frame: the moment, and whether you are indoors (the upper room). */
    update(dt, { moment: m = moment, head, world } = {}) {
      if (!ctx) return;
      const mix = MIX[m] ?? MIX.palm, t = ctx.currentTime;
      const indoors = m === 'upper' && head && world && Math.abs(head.y - world.upper.floor - 1.6) < 1.5 && Math.hypot(head.x - world.upper.centre[0], head.z - world.upper.centre[1]) < 7;
      for (const k of Object.keys(BEDS)) beds[k]?.out.gain.setTargetAtTime((mix.beds[k] ?? 0) * beds[k].level * (indoors ? 0.5 : 1), t, 0.8);
      for (const [e, perMin] of Object.entries(mix.events)) {
        timer[e] ??= Math.random() * (60 / perMin);
        timer[e] -= dt;
        if (timer[e] < 0) { timer[e] = (60 / perMin) * (0.5 + Math.random()); play(e, e === 'shofar' ? 0.45 : 0.5, { pan: Math.random() * 1.6 - 0.8, lowpass: e === 'shofar' ? 2400 : 0 }); }
      }
    },
    step(soft = false) { play(soft ? 'earth' : 'stone', 0.55, { pan: Math.random() * 0.2 - 0.1 }); },
  };
}
