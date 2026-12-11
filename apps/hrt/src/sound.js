// The heart's two sounds, made here (no files): "lub" as the mitral and tricuspid valves shut, "dub", shorter and
// higher, as the aortic and pulmonary ones do. Each is a low thump (a sine sliding down) with a little low noise.
let ctx = null, out = null, noise = null, on = false;

function wake() {
  if (!ctx) {
    ctx = new (window.AudioContext ?? window.webkitAudioContext)();
    out = ctx.createGain();
    out.gain.value = 0.9;
    out.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  ctx.resume().catch(() => undefined);
}
function thump(from, to, length, loud) {
  const t = ctx.currentTime + 0.005;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(loud, t + 0.015);
  env.gain.exponentialRampToValueAtTime(0.0001, t + length);
  env.connect(out);
  const o = ctx.createOscillator();
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + length);
  o.connect(env);
  o.start(t);
  o.stop(t + length + 0.02);
  const n = ctx.createBufferSource(), low = ctx.createBiquadFilter(), soft = ctx.createGain();
  n.buffer = noise;
  low.type = 'lowpass';
  low.frequency.value = from * 2.2;
  soft.gain.value = 0.5;
  n.connect(low).connect(soft).connect(env);
  n.start(t);
  n.stop(t + length);
}
export const sound = {
  get on() { return on; },
  /** Call from a click: a browser only lets a page make sound after one. */
  set(v) {
    on = v;
    if (v) wake();
  },
  lub() { if (on) thump(78, 42, 0.16, 0.9); },
  dub() { if (on) thump(105, 62, 0.11, 0.55); },
};
