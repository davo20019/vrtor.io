// What you would hear: nothing from outside. Inside the suit there is the fan that keeps the air moving, your own
// breath, and whatever comes up your arms when you take hold of something. All of it made here, from noise.
export function createSound() {
  let ctx = null, out = null, noise = null, on = true, jets = null, timer = 0;
  function noiseBuffer() {
    const b = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  const source = (loop = true) => {
    const s = ctx.createBufferSource();
    s.buffer = noise;
    s.loop = loop;
    return s;
  };
  const filter = (type, f, q = 0.7) => {
    const n = ctx.createBiquadFilter();
    n.type = type;
    n.frequency.value = f;
    n.Q.value = q;
    return n;
  };
  const gain = (v) => {
    const g = ctx.createGain();
    g.gain.value = v;
    return g;
  };
  const chain = (...nodes) => nodes.reduce((a, b) => (a.connect(b), b));
  function start() {
    if (ctx) return ctx.resume();
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return undefined;
    ctx = new AC();
    noise = noiseBuffer();
    out = gain(0);
    out.connect(ctx.destination);
    out.gain.linearRampToValueAtTime(on ? 0.9 : 0, ctx.currentTime + 2.5);
    // The fan: a low rush and a faint whine.
    const rush = source();
    chain(rush, filter('lowpass', 420), filter('highpass', 90), gain(0.050), out);
    rush.start();
    for (const [f, g] of [[118, 0.010], [236, 0.005], [1415, 0.0011]]) {
      const o = ctx.createOscillator();
      o.frequency.value = f;
      chain(o, gain(g), out);
      o.start();
    }
    // The jets' rumble, heard through the suit.
    const j = source();
    jets = gain(0);
    chain(j, filter('lowpass', 260), jets, out);
    j.start();
    breathe();
    return undefined;
  }
  function breath(at, length, freq, loud) {
    const s = source(), bp = filter('bandpass', freq, 1.1), g = gain(0);
    chain(s, bp, filter('lowpass', 2600), g, out);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(loud, at + length * 0.4);
    g.gain.linearRampToValueAtTime(0.0001, at + length);
    bp.frequency.setValueAtTime(freq * 0.85, at);
    bp.frequency.linearRampToValueAtTime(freq * 1.12, at + length * 0.5);
    bp.frequency.linearRampToValueAtTime(freq * 0.8, at + length);
    s.start(at, Math.random() * 2);
    s.stop(at + length + 0.1);
  }
  function breathe() {
    const t = ctx.currentTime + 0.1, k = 0.9 + Math.random() * 0.25;
    if (ctx.state === 'running') {
      breath(t, 1.5 * k, 980, 0.050);
      breath(t + 1.8 * k, 2.0 * k, 620, 0.062);
    }
    timer = setTimeout(breathe, 4700 * k);
  }
  function knock(loud, f = 95) {
    if (!ctx || !on) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(), g = gain(0);
    o.frequency.setValueAtTime(f * 1.5, t);
    o.frequency.exponentialRampToValueAtTime(f * 0.6, t + 0.14);
    g.gain.setValueAtTime(loud, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.24);
    chain(o, g, out);
    o.start(t);
    o.stop(t + 0.3);
    const s = source(false), n = gain(0);
    n.gain.setValueAtTime(loud * 0.5, t);
    n.gain.exponentialRampToValueAtTime(0.0005, t + 0.09);
    chain(s, filter('lowpass', 520), n, out);
    s.start(t, Math.random() * 3);
    s.stop(t + 0.2);
  }
  return {
    start,
    get on() { return on; },
    set(v) {
      on = v;
      if (ctx) out.gain.linearRampToValueAtTime(v ? 0.9 : 0, ctx.currentTime + 0.3);
    },
    grab: () => knock(0.30),
    bump: (speed) => knock(Math.min(0.5, 0.15 + speed * 0.5), 70),
    jets(power) {
      if (jets) jets.gain.setTargetAtTime(power * 0.34, ctx.currentTime, 0.05);
    },
    stop() { clearTimeout(timer); },
  };
}
