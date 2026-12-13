// What you hear, made in the browser (no recordings): the wind over the valley at the top of the steps, fading as you go
// down; then near silence in the passage, your steps on the rock, the people waiting behind you breathing, the candle,
// Carter's chisel at the plaster, and the breath of warm air from the hole. Nothing starts until you press something,
// as browsers ask. Off is remembered.
const KEY = 'vrtor.tut.sound';

export function createAudio() {
  let ctx = null, master = null, on = true;
  try { on = localStorage.getItem(KEY) !== 'off'; } catch {}
  const bus = {};
  let noise = null;

  function loopNoise(colour = 'pink') {
    const len = ctx.sampleRate * 4, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (colour === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      else { b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0527; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2; }
    }
    return buf;
  }
  function source(buf) { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(0, Math.random() * buf.duration); return s; }

  function build() {
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = on ? 0.8 : 0; master.connect(ctx.destination);
    noise = { pink: loopNoise('pink'), brown: loopNoise('brown') };
    // Wind: brown noise through a wandering band-pass, with gusts.
    {
      const s = source(noise.brown), f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.6;
      g.gain.value = 0; s.connect(f).connect(g).connect(master);
      const hi = source(noise.pink), hf = ctx.createBiquadFilter(), hg = ctx.createGain();
      hf.type = 'highpass'; hf.frequency.value = 2500; hg.gain.value = 0; hi.connect(hf).connect(hg).connect(master);
      bus.wind = { f, g, hg };
    }
    // The tomb's own quiet: a very low rumble, so silence isn't a dead line.
    {
      const s = source(noise.brown), f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'lowpass'; f.frequency.value = 120; g.gain.value = 0; s.connect(f).connect(g).connect(master);
      bus.room = { g };
    }
    // Breath: pink noise shaped in slow cycles, low and close.
    {
      const s = source(noise.pink), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner?.() ?? null;
      f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.8; g.gain.value = 0;
      s.connect(f).connect(g); if (p) { p.pan.value = -0.4; g.connect(p).connect(master); } else g.connect(master);
      bus.breath = { f, g, phase: 0 };
    }
    // The candle: a soft flutter, louder in a draught.
    {
      const s = source(noise.pink), f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'lowpass'; f.frequency.value = 300; g.gain.value = 0; s.connect(f).connect(g).connect(master);
      bus.flame = { g };
    }
  }

  function burst({ freq = 3000, q = 6, dur = 0.06, gain = 0.4, type = 'bandpass', pan = 0, when = 0 }) {
    if (!ctx || !on) return;
    const s = ctx.createBufferSource(); s.buffer = noise.pink;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); const t = ctx.currentTime + when;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    let node = s.connect(f).connect(g);
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; node = node.connect(p); }
    node.connect(master);
    s.start(t, Math.random() * 3); s.stop(t + dur + 0.05);
  }

  return {
    get on() { return on; },
    unlock() { if (!ctx) build(); if (ctx?.state === 'suspended') ctx.resume().catch(() => undefined); },
    setOn(v) { on = v; try { localStorage.setItem(KEY, v ? 'on' : 'off'); } catch {} if (master) master.gain.setTargetAtTime(v ? 0.8 : 0, ctx.currentTime, 0.1); },
    /**
     * Each frame: `depth` metres below the valley floor (0 outside), `inside` in the passage or the room, `breath` how
     * much the others' waiting breath should be heard (0..1), `flame` candle draught (0..1, or -1 for no candle).
     */
    update(dt, { depth = 0, inside = false, breath = 0, flame = -1 }) {
      if (!ctx) return;
      const t = ctx.currentTime;
      const open = Math.max(0, 1 - depth / 3.5);
      const gust = 0.6 + 0.4 * Math.sin(t * 0.23) * Math.sin(t * 0.071 + 1);
      bus.wind.g.gain.setTargetAtTime((inside ? 0.04 : 0.55 * open + 0.05) * gust, t, 0.4);
      bus.wind.hg.gain.setTargetAtTime((inside ? 0 : 0.05 * open) * gust, t, 0.4);
      bus.wind.f.frequency.setTargetAtTime(inside ? 180 : 300 + 250 * gust, t, 0.6);
      bus.room.g.gain.setTargetAtTime(inside ? 0.12 : 0.02, t, 0.8);
      const b = bus.breath; b.phase += dt / 4.6;
      const cyc = b.phase % 1, shape = cyc < 0.4 ? Math.sin((cyc / 0.4) * Math.PI) * 0.7 : cyc < 0.55 ? 0 : Math.sin(((cyc - 0.55) / 0.45) * Math.PI);
      b.g.gain.setTargetAtTime(0.035 * breath * shape, t, 0.08);
      b.f.frequency.setTargetAtTime(cyc < 0.4 ? 1100 : 700, t, 0.2);
      bus.flame.g.gain.setTargetAtTime(flame < 0 ? 0 : 0.01 + 0.06 * flame * (0.6 + 0.4 * Math.random()), t, 0.05);
    },
    /** A step: on rock, or on loose chips (`chips`). */
    step(chips = false) {
      burst({ freq: chips ? 2600 : 900, q: chips ? 1.2 : 2.5, dur: chips ? 0.12 : 0.07, gain: chips ? 0.22 : 0.18, type: chips ? 'highpass' : 'bandpass', pan: Math.random() * 0.2 - 0.1 });
      if (chips) for (let i = 0; i < 4; i++) burst({ freq: 3500 + Math.random() * 2500, q: 4, dur: 0.03, gain: 0.08, when: 0.02 + Math.random() * 0.1 });
    },
    /** Iron on plaster and stone: a few taps, then crumbs falling. */
    chisel(n = 5) {
      for (let i = 0; i < n; i++) {
        burst({ freq: 2200 + Math.random() * 600, q: 9, dur: 0.09, gain: 0.5, when: i * 0.42 });
        burst({ freq: 600, q: 3, dur: 0.05, gain: 0.25, when: i * 0.42 });
      }
      for (let i = 0; i < 12; i++) burst({ freq: 4000 + Math.random() * 3000, q: 5, dur: 0.025, gain: 0.07, when: n * 0.42 + Math.random() * 0.8 });
    },
    /** The rush of warm air as the hole opens. */
    sigh() {
      if (!ctx || !on) return;
      const s = ctx.createBufferSource(); s.buffer = noise.pink;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 0.7;
      const g = ctx.createGain(), t = ctx.currentTime;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12, t + 0.4); g.gain.exponentialRampToValueAtTime(0.001, t + 3.5);
      s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + 3.6);
    },
    /** The click of a 1920s torch switch, or a lamp coming on. */
    click() { burst({ freq: 1800, q: 8, dur: 0.04, gain: 0.35 }); },
  };
}
