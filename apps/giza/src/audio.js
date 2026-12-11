// What you hear: the wind on the plateau, the hush of the stone inside, a torch, the river, and your own footsteps,
// which ring in the chambers. All of it is made here from noise (no files to load), and none of it starts until you
// press something, as browsers ask. Off is remembered.
const KEY = 'vrtor.giza.sound';

/** The places' sounds: how loud each bed is, and how much the footsteps ring (0 dry .. 1). */
const PLACES = {
  outside: { wind: 0.5, ring: 0 },
  high: { wind: 1, ring: 0 },
  river: { wind: 0.25, water: 0.8, ring: 0 },
  inside: { room: 0.8, ring: 0.8 },
  torch: { room: 0.8, fire: 0.8, ring: 0.8 },
  space: { room: 0.5, ring: 0 },
};

export function createAudio() {
  let ctx = null, master = null, dry = null, wet = null, noise = null;
  let beds = {};
  let place = 'outside';
  let on = true;
  try { on = localStorage.getItem(KEY) !== 'off'; } catch {}
  let crackle = 0;

  function build() {
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = on ? 1 : 0;
    master.connect(ctx.destination);
    noise = makeNoise(ctx, 6);
    // The ring of a stone room: three seconds of noise dying away, its highs first.
    const hall = ctx.createConvolver();
    hall.buffer = makeHall(ctx, 2.6);
    dry = ctx.createGain();
    wet = ctx.createGain();
    wet.gain.value = 0;
    dry.connect(master);
    wet.connect(hall).connect(master);
    beds = {
      wind: bed([['bandpass', 380, 0.5], ['lowpass', 900, 0.4]], 0.16, 0.09, 0.6),
      room: bed([['lowpass', 110, 0.7]], 0.11, 0.05, 0.2),
      fire: bed([['bandpass', 520, 0.6]], 0.03, 3.1, 0.5),
      water: bed([['bandpass', 760, 0.5], ['lowpass', 1500, 0.4]], 0.035, 0.21, 0.6),
    };
    apply(0.1);
  }

  /** A loop of noise through filters [type, Hz, Q], swelling slowly: `depth` of its level at `rate` Hz. */
  function bed(filters, level, rate, depth) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    let node = src;
    for (const [type, f, q] of filters) {
      const b = ctx.createBiquadFilter();
      b.type = type;
      b.frequency.value = f;
      b.Q.value = q;
      node = node.connect(b);
    }
    const swell = ctx.createGain();
    swell.gain.value = 1 - depth / 2;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = rate;
    const amt = ctx.createGain();
    amt.gain.value = depth / 2;
    lfo.connect(amt).connect(swell.gain);
    const out = ctx.createGain();
    out.gain.value = 0;
    node.connect(swell).connect(out).connect(master);
    src.start(0, Math.random() * 5);
    lfo.start();
    return { out, level };
  }

  function apply(seconds = 1.2) {
    if (!ctx) return;
    const p = PLACES[place];
    for (const [k, b] of Object.entries(beds)) b.out.gain.setTargetAtTime((p[k] ?? 0) * b.level, ctx.currentTime, seconds / 3);
    wet.gain.setTargetAtTime(p.ring * 0.7, ctx.currentTime, seconds / 3);
  }

  /** A short burst of filtered noise: a footstep, a crackle. */
  function burst(freq, q, gain, ms, target = null) {
    if (!ctx || !on) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
    src.connect(f).connect(g);
    g.connect(dry);
    if (target) g.connect(target);
    src.start(t, Math.random() * 4, ms / 1000 + 0.05);
  }

  return {
    get on() { return on; },
    /** From a press: browsers keep sound off until one. */
    unlock() {
      if (!ctx) build();
      if (ctx?.state === 'suspended') ctx.resume().catch(() => undefined);
    },
    setOn(v) {
      on = v;
      try { localStorage.setItem(KEY, v ? 'on' : 'off'); } catch {}
      if (master) master.gain.setTargetAtTime(v ? 1 : 0, ctx.currentTime, 0.1);
    },
    setPlace(name) {
      if (name === place) return;
      place = name;
      apply();
    },
    /** A footstep: grit outside, a scuff on stone inside. */
    step() {
      const stone = PLACES[place].ring > 0;
      burst(stone ? 340 + Math.random() * 120 : 1500 + Math.random() * 900, stone ? 1.6 : 0.5, stone ? 0.16 : 0.05, stone ? 120 : 160, stone ? wet : null);
    },
    /** Each frame: the torch spits now and then. */
    tick(dt) {
      if (!PLACES[place].fire) return;
      crackle -= dt;
      if (crackle > 0) return;
      crackle = 0.06 + Math.random() ** 3 * 0.9;
      burst(1200 + Math.random() * 2600, 3, 0.02 + Math.random() * 0.05, 24);
    },
  };
}

function makeNoise(ctx, seconds) {
  const n = Math.round(seconds * ctx.sampleRate);
  const b = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = b.getChannelData(0);
  // Pinkish: white noise with some of the sample before kept in. Its ends are faded into each other so it loops.
  let low = 0;
  for (let i = 0; i < n; i++) {
    const w = Math.random() * 2 - 1;
    low = low * 0.96 + w * 0.04;
    d[i] = low * 5 + w * 0.12;
  }
  const f = Math.round(0.3 * ctx.sampleRate);
  for (let i = 0; i < f; i++) {
    const k = i / f;
    d[n - f + i] = d[n - f + i] * (1 - k) + d[i] * k;
  }
  return b;
}

function makeHall(ctx, seconds) {
  const n = Math.round(seconds * ctx.sampleRate);
  const b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    let low = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const keep = 0.2 + 0.75 * t;
      low = low * keep + (Math.random() * 2 - 1) * (1 - keep);
      d[i] = low * Math.exp(-5 * t) * 0.6;
    }
  }
  return b;
}
