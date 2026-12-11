// The wind and the weight of a footstep, made here from noise. No voices: nobody knows what either animal sounded like.
export function createSound() {
  let ctx = null, master = null, wind = null, filter = null, on = true, where = 'tri';
  function start() {
    if (ctx) {
      ctx.resume?.();
      return;
    }
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = on ? 1 : 0;
    master.connect(ctx.destination);
    const len = ctx.sampleRate * 7, buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      let b = 0;
      for (let i = 0; i < len; i++) {
        b = 0.985 * b + 0.12 * (Math.random() * 2 - 1);
        d[i] = b;
      }
      // the ends meet
      for (let i = 0; i < 8000; i++) d[i] = d[i] * (i / 8000) + d[len - 8000 + i] * (1 - i / 8000);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.loopEnd = (len - 8000) / ctx.sampleRate;
    filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.5;
    wind = ctx.createGain();
    src.connect(filter).connect(wind).connect(master);
    // gusts
    const lfo = ctx.createOscillator(), depth = ctx.createGain();
    lfo.frequency.value = 0.09;
    depth.gain.value = 0.35;
    lfo.connect(depth).connect(wind.gain);
    lfo.start();
    src.start();
    tune();
  }
  function tune() {
    if (!ctx) return;
    const cold = where === 'mam';
    filter.frequency.setTargetAtTime(cold ? 620 : 380, ctx.currentTime, 0.5);
    wind.gain.setTargetAtTime(cold ? 0.75 : 0.45, ctx.currentTime, 0.8);
  }
  return {
    start,
    get on() { return on; },
    toggle() {
      on = !on;
      start();
      master?.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.1);
    },
    place(id) {
      where = id;
      tune();
    },
    step(id, w) {
      if (!ctx || !on) return;
      const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(id === 'tri' ? 64 : 58, t);
      o.frequency.exponentialRampToValueAtTime(28, t + 0.18);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.5 * w + 0.01, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
      o.connect(g).connect(master);
      o.start(t);
      o.stop(t + 0.35);
    },
  };
}
