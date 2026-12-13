// What you hear: recordings (public/sound, credited in CREDITS.md) of what Pompeii sounded like on an October day.
// Water running in the street fountains (they never stopped), the murmur of the Forum, a cart grinding over the
// paving now and then, masons dressing stone at the west colonnade and the temple, robins, sparrows and blackbirds
// (no swallows: they have left by late October), a donkey or a dog far off, a door, the garden's jets, your own steps.
// Nothing starts until you press something, as browsers ask. Off is remembered.
const KEY = 'vrtor.pomp.sound';
const BASE = import.meta.env.BASE_URL;
const N = { cart: 5, chisel: 4, bird: 9, donkey: 2, dog: 3, door: 3, stone: 6, tile: 6 };
const FILE = { cart: 'ev_cart', chisel: 'ev_chisel', bird: 'ev_bird', donkey: 'ev_donkey', dog: 'ev_dog', door: 'ev_door', stone: 'step_stone', tile: 'step_tile' };
// Bed levels: the files are all at -20 LUFS, so these set the mix.
const BEDS = { fountain: 0.9, garden: 0.7, crowd: 0.55, inside: 0.35, air: 0.5 };

export function createAudio() {
  let ctx = null, master = null, on = true;
  try { on = localStorage.getItem(KEY) !== 'off'; } catch {}
  const beds = {}, clips = {};
  const timer = { cart: 8, chisel: 2, bird: 3, far: 14, door: 25 };

  async function load(name) {
    const r = await fetch(`${BASE}sound/${name}.mp3`);
    return ctx.decodeAudioData(await r.arrayBuffer());
  }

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
      }).catch((e) => console.warn('[pomp] sound', k, e));
    }
    for (const [k, n] of Object.entries(N)) {
      clips[k] = [];
      for (let i = 1; i <= n; i++) load(`${FILE[k]}_${i}`).then((b) => clips[k].push(b)).catch(() => undefined);
    }
  }

  /** One clip of a kind, at a gain, panned, a little faster or slower so repeats don't sound the same. */
  function play(kind, gain, { pan = 0, rate = 1, lowpass = 0 } = {}) {
    const list = clips[kind];
    if (!ctx || !on || !list?.length || gain <= 0.001) return;
    const src = ctx.createBufferSource();
    src.buffer = list[Math.floor(Math.random() * list.length)];
    src.playbackRate.value = rate * (0.96 + Math.random() * 0.08);
    let node = src;
    if (lowpass) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lowpass; node = node.connect(f); }
    const g = ctx.createGain(); g.gain.value = gain; node = node.connect(g);
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; node = node.connect(p); }
    node.connect(master);
    src.start();
  }
  const side = () => Math.random() * 1.6 - 0.8;

  return {
    get on() { return on; },
    unlock() {
      if (!ctx) build();
      if (ctx?.state === 'suspended') ctx.resume().catch(() => undefined);
    },
    setOn(v) {
      on = v;
      try { localStorage.setItem(KEY, v ? 'on' : 'off'); } catch {}
      if (master) master.gain.setTargetAtTime(v ? 0.9 : 0, ctx.currentTime, 0.1);
    },
    /**
     * Each frame, where you are: `near` is how close the nearest street fountain is (m), `forum` whether you're in
     * the square, `house` whether you're inside the Vettii's walls, `garden` how close to its jets, `masons` how far
     * from the stonecutters.
     */
    update(dt, { near = 99, forum = false, house = false, garden = 99, masons = 99 }) {
      if (!ctx) return;
      const t = ctx.currentTime;
      const mix = {
        fountain: house ? 0 : Math.max(0, 1 - near / 18) ** 1.5,
        garden: house ? Math.max(0.12, 1 - garden / 16) : 0,
        crowd: forum ? 1 : house ? 0.08 : 0.3,
        inside: house ? 1 : 0,
        air: house ? 0.15 : forum ? 0.5 : 0.8,
      };
      for (const [k, v] of Object.entries(mix)) beds[k]?.out.gain.setTargetAtTime(v * beds[k].level, t, 0.5);
      // Indoors, the street comes through the walls muffled.
      const muffle = house ? 900 : 0, far = house ? 0.35 : 1;
      timer.cart -= dt;
      if (timer.cart < 0) { timer.cart = 12 + Math.random() * 25; play('cart', (forum ? 0.25 : 0.7) * far, { pan: side(), lowpass: muffle }); }
      timer.chisel -= dt;
      if (timer.chisel < 0) {
        const m = Math.max(0, 1 - masons / 70) ** 1.3;
        timer.chisel = 3.5 + Math.random() * 2 + (Math.random() < 0.2 ? 6 : 0);
        play('chisel', 0.8 * m * far, { pan: -0.4, lowpass: muffle });
      }
      timer.bird -= dt;
      if (timer.bird < 0) {
        timer.bird = (house ? 4 : 7) + Math.random() * 9;
        play('bird', house ? 0.5 * Math.max(0.3, 1 - garden / 20) : forum ? 0.25 : 0.4, { pan: side() });
      }
      timer.far -= dt;
      if (timer.far < 0) { timer.far = 25 + Math.random() * 40; play(Math.random() < 0.55 ? 'donkey' : 'dog', 0.35 * far, { pan: side(), lowpass: muffle }); }
      timer.door -= dt;
      if (timer.door < 0) { timer.door = 40 + Math.random() * 50; if (!forum) play('door', 0.3 * far, { pan: side(), lowpass: muffle || 3000 }); }
    },
    /** A footstep: a leather sole on lava and stone in the street, on the house's floors a softer step. */
    step(house) { play(house ? 'tile' : 'stone', house ? 0.55 : 0.7, { pan: Math.random() * 0.2 - 0.1 }); },
  };
}
