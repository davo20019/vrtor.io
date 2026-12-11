// The wind on the top and your own breath. Made here, from noise: nothing is recorded.
export function createSound() {
  let ctx = null, out = null, noise = null, on = true, rush = null, howl = null, hiss = null, flap = null, timer = 0, breathy = null, strength = 0.6, flags = 1;
  const filter = (type, f, q = 0.7) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; };
  const gain = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const chain = (...nodes) => nodes.reduce((a, b) => (a.connect(b), b));
  const source = (rate = 1) => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.playbackRate.value = rate; s.start(0, Math.random() * 4); return s; };

  function start() {
    if (ctx) return ctx.resume();
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return undefined;
    ctx = new AC();
    noise = ctx.createBuffer(1, ctx.sampleRate * 6, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    out = gain(0);
    out.connect(ctx.destination);
    out.gain.linearRampToValueAtTime(on ? 0.85 : 0, ctx.currentTime + 2.5);
    rush = { g: gain(0.1), f: filter('lowpass', 380) };
    chain(source(), rush.f, filter('highpass', 60), rush.g, out);
    howl = { g: gain(0), f: filter('bandpass', 480, 5) };
    chain(source(0.9), howl.f, howl.g, out);
    hiss = { g: gain(0) };
    chain(source(), filter('bandpass', 3200, 0.5), hiss.g, out);
    // the flags: cloth snapping, some eleven times a second
    flap = { g: gain(0) };
    const snap = gain(0), lfo = ctx.createOscillator(), shape = ctx.createWaveShaper(), curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) { const x = i / 127.5 - 1; curve[i] = Math.max(0, x) ** 6; }
    shape.curve = curve;
    lfo.frequency.value = 11;
    lfo.start();
    lfo.connect(shape);
    shape.connect(snap.gain);
    flap.lfo = lfo;
    chain(source(1.1), filter('bandpass', 1100, 0.8), snap, flap.g, out);
    breathy = gain(0.7);
    breathy.connect(out);
    gust();
    breathe();
    return undefined;
  }
  function gust() {
    if (ctx.state === 'running') {
      const t = ctx.currentTime, k = strength * (0.55 + Math.random() * 0.7), over = 1.2 + Math.random() * 2;
      rush.g.gain.setTargetAtTime(0.16 * k, t, over / 2);
      rush.f.frequency.setTargetAtTime(260 + 420 * k, t, over / 2);
      howl.g.gain.setTargetAtTime(0.10 * k * k, t, over / 2);
      howl.f.frequency.setTargetAtTime(330 + 330 * k + Math.random() * 60, t, over / 2);
      hiss.g.gain.setTargetAtTime(0.016 * k * k, t, over / 3);
      flap.g.gain.setTargetAtTime(0.10 * k * flags, t, over / 3);
      flap.lfo.frequency.setTargetAtTime(8 + 6 * k, t, over / 2);
    }
    timer = setTimeout(gust, 900 + Math.random() * 1800);
  }
  function breath(at, length, freq, loud) {
    const s = ctx.createBufferSource(), bp = filter('bandpass', freq, 1.1), g = gain(0);
    s.buffer = noise;
    chain(s, bp, filter('lowpass', 2400), g, breathy);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(loud, at + length * 0.4);
    g.gain.linearRampToValueAtTime(0.0001, at + length);
    s.start(at, Math.random() * 3);
    s.stop(at + length + 0.1);
  }
  // Quick and deep, as people breathe up there.
  function breathe() {
    const t = ctx.currentTime + 0.1, k = 0.9 + Math.random() * 0.2;
    if (ctx.state === 'running') {
      breath(t, 0.9 * k, 1050, 0.05);
      breath(t + 1.05 * k, 1.15 * k, 640, 0.062);
    }
    setTimeout(breathe, 2500 * k);
  }
  return {
    start,
    get on() { return on; },
    set(v) {
      on = v;
      if (ctx) { out.gain.cancelScheduledValues(ctx.currentTime); out.gain.setTargetAtTime(v ? 0.85 : 0, ctx.currentTime, 0.15); }
    },
    place(wind, cloth) { strength = wind; flags = cloth; },
    stop() { clearTimeout(timer); },
  };
}
