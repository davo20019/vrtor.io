// What you hear on the Moon. Nothing from outside: there's no air to carry it, so a rock can hit Challenger in silence.
// Inside the suit, though, it's never quiet: the backpack's fan and pump, your own breath (harder as you work), cloth
// as you move, and what comes up through your boots and gloves. All that is made here, from noise. The radio is real:
// NASA's recordings of the crew, at the places they were made.
const BASE = import.meta.env.BASE_URL;

export function createSound() {
  let ctx = null, out = null, suit = null, air = null, noise = null, cloth = null, on = true, work = 0.15;
  const clips = new Map();
  let playing = null, wanted = null, listen = null, motor = null, eng = null;

  const gain = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const filter = (type, f, q = 0.7) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; };
  const source = (loop = true) => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = loop; return s; };
  const chain = (...nodes) => nodes.reduce((a, b) => (a.connect(b), b));

  function start() {
    if (ctx) { if (ctx.state === 'suspended' && !document.hidden) ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    out = gain(0);
    chain(out, ctx.createDynamicsCompressor(), ctx.destination);
    out.gain.linearRampToValueAtTime(on ? 0.9 : 0, ctx.currentTime + 2);
    // The suit and your breath drop back while someone's talking.
    suit = gain(1);
    air = gain(1);
    suit.connect(out);
    air.connect(suit);
    // The backpack: the fan's rush and whine, and the pump that moves the cooling water, beating slowly.
    const rush = source();
    chain(rush, filter('lowpass', 460), filter('highpass', 100), gain(0.042), suit);
    rush.start();
    for (const [f, g] of [[112, 0.009], [224, 0.004], [1180, 0.0009]]) {
      const o = ctx.createOscillator();
      o.frequency.value = f;
      chain(o, gain(g), suit);
      o.start();
    }
    const pump = ctx.createOscillator(), beat = ctx.createOscillator(), depth = gain(0.003), level = gain(0.0045);
    pump.frequency.value = 61;
    beat.frequency.value = 2.1;
    chain(beat, depth, level.gain);
    chain(pump, level, suit);
    pump.start();
    beat.start();
    // Cloth, rustling as you move.
    const rustle = source();
    cloth = gain(0);
    chain(rustle, filter('bandpass', 720, 0.8), filter('lowpass', 1600), cloth, suit);
    rustle.start();
    breathe();
    if (wanted) tune(wanted);
  }

  function breath(at, length, freq, loud) {
    const s = source(), band = filter('bandpass', freq, 1.1), g = gain(0);
    chain(s, band, filter('lowpass', 2500), g, air);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(loud, at + length * 0.4);
    g.gain.linearRampToValueAtTime(0.0001, at + length);
    band.frequency.setValueAtTime(freq * 0.85, at);
    band.frequency.linearRampToValueAtTime(freq * 1.12, at + length * 0.5);
    band.frequency.linearRampToValueAtTime(freq * 0.8, at + length);
    s.start(at, Math.random() * 2);
    s.stop(at + length + 0.1);
  }
  /** One breath after another: 13 a minute at rest, 30 hard at work. */
  function breathe() {
    const round = (60 / (13 + 17 * work)) * (0.92 + Math.random() * 0.16), t = ctx.currentTime + 0.05, loud = 0.034 + 0.05 * work;
    if (ctx.state === 'running' && on) {
      breath(t, round * 0.34, 980 + 160 * work, loud * 0.85);
      breath(t + round * 0.40, round * 0.44, 620, loud);
    }
    setTimeout(breathe, round * 1000);
  }

  /** A knock that comes to you through the suit. `f`: how deep; `hiss`: how much of it is grit. */
  function knock(loud, f, length = 0.2, hiss = 0.5) {
    if (!ctx || !on || ctx.state !== 'running') return;
    const t = ctx.currentTime, o = ctx.createOscillator(), g = gain(0);
    o.frequency.setValueAtTime(f * 1.5, t);
    o.frequency.exponentialRampToValueAtTime(f * 0.6, t + length * 0.6);
    g.gain.setValueAtTime(loud, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + length);
    chain(o, g, suit);
    o.start(t);
    o.stop(t + length + 0.05);
    const s = source(false), n = gain(0);
    n.gain.setValueAtTime(loud * hiss, t);
    n.gain.exponentialRampToValueAtTime(0.0005, t + length * 0.5);
    chain(s, filter('lowpass', 480), n, suit);
    s.start(t, Math.random() * 3);
    s.stop(t + length);
  }

  // ---- the radio
  const fetched = (clip) => {
    if (!clips.has(clip)) {
      clips.set(clip, fetch(`${BASE}radio/${clip}.mp3`).then((r) => { if (!r.ok) throw new Error(`${clip}: ${r.status}`); return r.arrayBuffer(); }).then((b) => ctx.decodeAudioData(b)));
      clips.get(clip).catch(() => clips.delete(clip));
    }
    return clips.get(clip);
  };
  /** The click and hiss of a microphone opening or closing. */
  function squelch(at) {
    const s = source(false), g = gain(0);
    g.gain.setValueAtTime(0.10, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + 0.13);
    chain(s, filter('bandpass', 1900, 0.6), g, out);
    s.start(at, Math.random() * 3);
    s.stop(at + 0.15);
  }
  function hush() {
    if (!playing) return;
    const { node, level } = playing;
    playing = null;
    node.onended = null;
    level.gain.cancelScheduledValues(ctx.currentTime);
    level.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
    node.stop(ctx.currentTime + 0.7);
    air.gain.setTargetAtTime(1, ctx.currentTime, 0.8);
    listen?.(null);
  }
  async function tune(clip) {
    hush();
    wanted = clip;
    if (!ctx || !clip || !on) return;
    let sound;
    try { sound = await fetched(clip); } catch (err) { console.warn('[taurus] no radio', err); return; }
    // Somewhere else by now, or there already.
    if (wanted !== clip || playing) return;
    wanted = null;
    const node = ctx.createBufferSource(), level = gain(0.8), t = ctx.currentTime + 1.4;
    node.buffer = sound;
    chain(node, filter('highpass', 280), filter('peaking', 1700, 0.8), level, out);
    squelch(t);
    node.start(t + 0.1);
    squelch(t + 0.15 + sound.duration);
    air.gain.setTargetAtTime(0.45, t, 0.5);
    playing = { clip, node, level };
    node.onended = () => { if (playing?.node === node) hush(); };
    listen?.(clip);
  }
  // ---- aboard Challenger: its fans and pumps, heard through its air, so not at all until there is some
  let cab = null;
  const taken = new Map();
  const sample = (f) => {
    if (!taken.has(f)) taken.set(f, fetch(`${BASE}cabin/sound/${f}.mp3`).then((r) => { if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.arrayBuffer(); }).then((b) => ctx.decodeAudioData(b)).catch((err) => { console.warn('[taurus] no sound', err); return null; }));
    return taken.get(f);
  };
  function cabinStart() {
    if (cab || !ctx) return;
    cab = { air: gain(0), fan: gain(0), pump: gain(0), flow: gain(0), tone: gain(0), p: 0 };
    chain(cab.air, out);
    chain(cab.fan, cab.air);
    chain(cab.pump, cab.air);
    for (const [f, g, v] of [['lmsuitfan', cab.fan, 0.5], ['cabin', cab.fan, 0.35], ['glycolpump', cab.pump, 0.4]]) {
      sample(f).then((b) => {
        if (!b) return;
        const s = ctx.createBufferSource();
        s.buffer = b;
        s.loop = true;
        // (Clear of the silence an mp3 starts and ends with.)
        s.loopStart = 0.12;
        s.loopEnd = b.duration - 0.12;
        chain(s, gain(v), g);
        s.start();
      });
    }
    const rush = source();
    chain(rush, filter('bandpass', 2600, 0.5), cab.flow, cab.air);
    rush.start();
    // The alarm comes over the headset, air or no air.
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = 1000;
    chain(o, cab.tone, out);
    o.start();
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) ctx?.suspend(); else ctx?.resume(); });

  return {
    start, tune, hush,
    get on() { return on; },
    get playing() { return playing?.clip ?? null; },
    get state() { return ctx?.state ?? 'none'; },
    set(v) {
      on = v;
      if (!v && ctx) hush();
      if (ctx) out.gain.linearRampToValueAtTime(v ? 0.9 : 0, ctx.currentTime + 0.3);
    },
    /** Hears when the radio starts (its clip) and stops (null). */
    onRadio(f) { listen = f; },
    step: (speed) => knock(Math.min(0.13, 0.035 + speed * 0.03), 52, 0.16, 0.9),
    land: (speed) => knock(Math.min(0.4, 0.12 + speed * 0.16), 46, 0.3, 0.8),
    /** A glove meets `what` ('metal', 'stone', 'soil') at `speed` m/s. */
    touch: (what, speed) => {
      const k = Math.min(1, 0.25 + speed * 0.5);
      if (what === 'metal') knock(0.26 * k, 150, 0.22, 0.35);
      else if (what === 'stone') knock(0.22 * k, 95, 0.13, 0.5);
      else knock(0.13 * k, 60, 0.14, 1);
    },
    /** The Rover's motors, up through the seat: how fast it's going (m/s) and how hard they work (0 to 1). */
    motor(speed, load) {
      if (!ctx || (!motor && speed < 0.05)) return;
      if (!motor) {
        const low = gain(0), a = ctx.createOscillator(), b = ctx.createOscillator(), rub = source();
        a.type = 'triangle';
        b.type = 'sawtooth';
        const rough = gain(0);
        chain(a, low);
        chain(b, gain(0.3), low);
        chain(low, filter('lowpass', 320), suit);
        chain(rub, filter('lowpass', 110), rough, suit);
        for (const n of [a, b, rub]) n.start();
        motor = { low, a, b, rough };
      }
      const t = ctx.currentTime, go = Math.min(1, speed / 0.4);
      motor.a.frequency.setTargetAtTime(38 + speed * 30, t, 0.08);
      motor.b.frequency.setTargetAtTime(76.6 + speed * 60, t, 0.08);
      motor.low.gain.setTargetAtTime(go * (0.018 + 0.028 * load), t, 0.12);
      motor.rough.gain.setTargetAtTime(Math.min(0.11, speed * 0.032), t, 0.15);
    },
    grab: () => knock(0.14, 85, 0.12, 0.8),
    /**
     * A rocket engine, heard through the structure and the cabin's air (`level` 0 to 1), and its jolt when it lights or
     * stops (`bang`). The crews said the ascent engine was a muffled roar, and the descent engine hardly heard at all.
     */
    engine(level, bang = 0) {
      if (!ctx || !on) return;
      if (!eng) {
        eng = { low: gain(0), hiss: gain(0) };
        const rumble = source(), roar = source();
        chain(rumble, filter('lowpass', 90), filter('lowpass', 140), eng.low, suit);
        chain(roar, filter('bandpass', 320, 0.6), eng.hiss, suit);
        rumble.start(0, 0.7);
        roar.start(0, 2.1);
      }
      const t = ctx.currentTime;
      eng.low.gain.setTargetAtTime(level * 0.9, t, 0.08);
      eng.hiss.gain.setTargetAtTime(level * 0.05, t, 0.08);
      if (bang) knock(0.45 * bang, 38, 0.5, 1);
    },
    /** Aboard, each frame (null: not aboard). `p`: how much of its air Challenger has, 0 to 1. */
    cabin(now) {
      if (!ctx) return;
      cabinStart();
      const t = ctx.currentTime, set = (g, v) => g.gain.setTargetAtTime(v, t, 0.15);
      const { p = 0, fan = false, pump = false, flow = 0, tone = false } = now ?? {};
      cab.p = p;
      set(cab.air, now ? p : 0);
      set(cab.fan, fan ? 0.55 : 0);
      set(cab.pump, pump ? 0.5 : 0);
      // Air rushing in or out: what's left of it carries the sound.
      set(cab.flow, flow * 0.55);
      set(cab.tone, tone ? 0.06 : 0);
    },
    /** A switch, breaker or hatch: through the air, if there's any; and through your glove. */
    work(f) {
      if (!ctx || !on || ctx.state !== 'running') return;
      const p = cab?.p ?? 0, big = f.startsWith('hatch');
      knock(big ? 0.25 : 0.06, big ? 70 : 210, big ? 0.4 : 0.06, 0.4);
      if (p < 0.03) return;
      sample(f).then((b) => {
        if (!b) return;
        const s = ctx.createBufferSource();
        s.buffer = b;
        chain(s, gain(0.9 * Math.sqrt(p)), out);
        s.start();
      });
    },
    /** Each frame: how hard you're working and how fast your arms go (both 0 to 1). */
    strain(dt, effort, arms) {
      work += (Math.max(0.1, effort) - work) * (1 - Math.exp(-dt / (effort > work ? 6 : 14)));
      if (cloth) cloth.gain.setTargetAtTime(0.05 * Math.max(arms, effort * 0.35), ctx.currentTime, 0.08);
    },
  };
}
