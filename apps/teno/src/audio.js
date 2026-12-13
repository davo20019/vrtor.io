// What you hear: recordings (public/sound, credited in CREDITS.md) of what the record says was heard that morning.
// Water lapping on the causeway's stakes and wind over the lake, water birds and great-tailed grackles; paddles from
// the canoes; the crowds that lined the causeway (Díaz, ch. 88), louder towards the city; the column's feet, armour
// and horses; from the top of Tlatelolco's temple, the market's murmur far below (Díaz, ch. 92). No music and no
// conch: none is recorded for that morning. Nothing starts until you press something, as browsers ask. Off is remembered.
const KEY = 'vrtor.teno.sound';
const BASE = import.meta.env.BASE_URL;
const N = { paddle: 4, horse: 3, dog: 2, grackle: 4, step: 6 };
const FILE = { paddle: 'ev_paddle', horse: 'ev_horse', dog: 'ev_dog', grackle: 'ev_grackle', step: 'step' };
const BEDS = { lake: 0.8, crowd: 0.6, market: 0.6, march: 0.55 };

export function createAudio() {
  let ctx = null, master = null, on = true;
  try { on = localStorage.getItem(KEY) !== 'off'; } catch {}
  const beds = {}, clips = {};
  const timer = { paddle: 2, horse: 9, dog: 30, grackle: 5 };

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
      }).catch((e) => console.warn('[teno] sound', k, e));
    }
    for (const [k, n] of Object.entries(N)) {
      clips[k] = [];
      for (let i = 1; i <= n; i++) load(`${FILE[k]}_${i}`).then((b) => clips[k].push(b)).catch(() => undefined);
    }
  }

  function play(kind, gain, { pan = 0, rate = 1, lowpass = 0 } = {}) {
    const list = clips[kind];
    if (!ctx || !on || !list?.length || gain <= 0.001) return;
    const src = ctx.createBufferSource();
    src.buffer = list[Math.floor(Math.random() * list.length)];
    src.playbackRate.value = rate * (0.95 + Math.random() * 0.1);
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
     * Each frame: `s` how far along the causeway you are (null off it), `meet` how far from the meeting (m), `high`
     * whether you're up a temple, `moving` whether you're walking.
     */
    update(dt, { s = null, meet = 999, high = false, moving = false }) {
      if (!ctx) return;
      const t = ctx.currentTime;
      const way = s !== null;
      const toCity = way ? Math.min(1, Math.max(0, s / 9000)) : 0.4;
      const mix = {
        lake: high ? 0.25 : way ? 1 : 0.45,
        crowd: high ? 0 : way ? 0.35 + 0.65 * toCity + Math.max(0, 1 - meet / 120) * 0.4 : 0.3,
        market: high ? 1 : 0,
        march: way && moving && meet > 12 ? 1 : 0,
      };
      for (const [k, b] of Object.entries(beds)) b.out.gain.setTargetAtTime(Math.min(1.2, mix[k]) * b.level, t, 0.8);
      for (const k of Object.keys(timer)) timer[k] -= dt;
      if (timer.paddle < 0) { timer.paddle = 1.5 + Math.random() * 4; if (way) play('paddle', 0.25 + Math.random() * 0.35, { pan: side(), lowpass: 2000 + Math.random() * 4000 }); }
      if (timer.horse < 0) { timer.horse = 12 + Math.random() * 20; if (way && meet > 20) play('horse', 0.35, { pan: side() * 0.5 }); }
      if (timer.dog < 0) { timer.dog = 40 + Math.random() * 60; if (way) play('dog', 0.12, { pan: side(), lowpass: 2500 }); }
      if (timer.grackle < 0) { timer.grackle = 6 + Math.random() * 14; play('grackle', high ? 0.1 : 0.25, { pan: side(), lowpass: high ? 3000 : 0 }); }
    },
    /** Your own footstep. */
    step() { play('step', 0.28); },
  };
}
