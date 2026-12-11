// What you would hear: the wind in your hood, louder in the ear turned to it; the flags or the tents, from where they are; your
// own breath and heart; your boots. On the lower ground, ice and stone let go somewhere far off. All of it is made here (dsp.js),
// nothing is recorded, and the wind you hear is the wind you see (wind.js).
import { loop, knock, noise, rate, snap, snowStep, stoneStep, thump, ticks } from './dsp.js';
import { WIND_DIR } from './wind.js';

const SOUND_SPEED = 318;      // m/s, in air at 25 below

export function createSound(wind) {
  let ctx = null, out = null, on = true, place = null, pending = null, next = {}, effort = 0, head = null, lastWind = 0;
  const takes = {};
  const filter = (type, f, q = 0.7) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; };
  const gain = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const chain = (...nodes) => nodes.reduce((a, b) => (a.connect(b), b));
  const pan = (v) => { const p = ctx.createStereoPanner(); p.pan.value = v; return p; };
  const buffer = (d) => { const b = ctx.createBuffer(1, d.length, ctx.sampleRate); b.copyToChannel(d, 0); return b; };
  const play = (buf, { at = 0, speed = 1, looped = false } = {}) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = looped; s.playbackRate.value = speed; if (looped) s.start(0, Math.random() * buf.duration); else s.start(at); return s; };
  const pick = (list) => list[(Math.random() * list.length) | 0];
  const ease = (param, v, t = 0.12) => param.setTargetAtTime(v, ctx.currentTime, t);
  /** Something at a place in the scene. `near`: how close it is at full loudness (m). */
  const spot = ([x, y, z], near = 1.5, hrtf = true) => {
    const p = new PannerNode(ctx, { panningModel: hrtf ? 'HRTF' : 'equalpower', distanceModel: 'inverse', refDistance: near, rolloffFactor: 1, positionX: x, positionY: y, positionZ: -z });
    p.connect(out);
    return p;
  };

  let W = null;
  function build() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    rate(ctx.sampleRate);
    out = gain(0);
    const keep = ctx.createDynamicsCompressor();      // a gust never clips
    Object.assign(keep.threshold, { value: -9 }); keep.ratio.value = 8; keep.knee.value = 6; keep.attack.value = 0.004; keep.release.value = 0.2;
    chain(out, keep, ctx.destination);
    const S = ctx.sampleRate, brown = [0, 1].map(() => buffer(loop(noise(S * 9, 2), S))), pink = [0, 1].map(() => buffer(loop(noise(S * 7, 1), S)));
    const flutter = [0, 1].map(() => {                // how wind at an ear comes and goes: quick, uneven
      const n = 400, up = 20, d = noise(n * 24, 0), o = new Float32Array(n * 24);
      let a = 0, b = 0;
      for (let i = 0; i < d.length; i++) { a += (d[i] - a) * 0.09; b += (d[i] - b) * 0.012; o[i] = a * 1.5 + b * 3.2; }
      const buf = ctx.createBuffer(1, o.length * up, up * n);
      const t = buf.getChannelData(0);
      for (let i = 0; i < t.length; i++) { const k = i / up, j = k | 0, f = k - j; t[i] = o[j] * (1 - f) + o[Math.min(o.length - 1, j + 1)] * f; }
      return buf;
    });
    // ---- the wind, at each ear by itself: a deep buffeting, a rush over the hood, a thin edge when it blows hard
    W = [0, 1].map((ear) => {
      const all = gain(1), side = pan(ear ? 0.85 : -0.85), shake = gain(0.75), low = gain(0), mid = gain(0), top = gain(0);
      chain(all, side, out);
      chain(play(flutter[ear], { looped: true }), gain(0.55), shake.gain);
      const lowF = filter('lowpass', 150, 0.4), midF = filter('bandpass', 420, 0.55), topF = filter('bandpass', 2300, 0.5);
      chain(play(brown[ear], { looped: true }), lowF, filter('highpass', 22), low, shake, all);
      chain(play(pink[ear], { looped: true }), midF, mid, shake);
      chain(play(pink[ear], { looped: true, speed: 1.13 }), topF, top, all);
      return { all, low, mid, top, lowF, midF, topF };
    });
    W.ice = gain(0);
    chain(play(buffer(ticks(5, 130)), { looped: true }), filter('highpass', 2500), W.ice, out);
    W.whistle = [0, 1].map((i) => { const f = filter('bandpass', 700, 26), g = gain(0); chain(play(pink[i], { looped: true }), f, filter('bandpass', 700, 8), g, pan(i ? 0.4 : -0.4), out); return { f, g }; });
    W.pink = pink;
    W.brown = brown;
    for (const [k, f, n] of [['snow', snowStep, 9], ['stone', stoneStep, 8], ['knock', knock, 5], ['thump', thump, 4], ['snap', () => snap(0), 12], ['flap', () => snap(1), 8]]) takes[k] = Array.from({ length: n }, () => buffer(f()));
    out.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.8);
    if (pending) setPlace(...pending);
    next = { breath: ctx.currentTime + 0.6, far: ctx.currentTime + 14 + Math.random() * 20, heart: 0 };
    return true;
  }
  /** Called from a click, a key, or on entering the headset: a browser won't play anything before. */
  function start() {
    if (!ctx && !build()) return;
    if (ctx.state !== 'running') ctx.resume().catch(() => undefined);
  }

  let things = [];
  function setPlace(p, cloth) {
    pending = [p, cloth];
    if (!ctx) return;
    for (const t of things) { try { t.rustle?.stop(); t.node.disconnect(); } catch { /* gone already */ } }
    place = p;
    // where the cloth is: each has its own cracks, and a rustle under them
    things = cloth.map(({ at, heavy = 0, loud = 1 }) => {
      const node = spot(at, heavy ? 3 : 1.6), g = gain(0), r = play(W.pink[0], { looped: true, speed: 0.8 + Math.random() * 0.4 });
      chain(r, filter('bandpass', heavy ? 500 : 1700, 0.6), g, node);
      return { node, heavy, loud, rustle: r, rg: g, when: ctx.currentTime + Math.random() };
    });
  }

  function breath(at, inward, hard) {
    const s = ctx.createBufferSource(), g = gain(0), long = (inward ? 0.85 : 1.1) / (0.8 + 0.75 * hard) * (0.92 + Math.random() * 0.16), loud = (inward ? 0.060 : 0.085) * (0.6 + 0.75 * hard);
    s.buffer = W.pink[0];
    const a = filter('bandpass', inward ? 1500 : 620, 1.0), b = filter('bandpass', inward ? 3400 : 1650, 1.6), bg = gain(inward ? 0.55 : 0.4);
    chain(s, a, g); chain(s, b, bg, g); chain(g, filter('lowpass', 5200), out);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(loud, at + long * (inward ? 0.55 : 0.16));
    g.gain.exponentialRampToValueAtTime(loud * (inward ? 0.7 : 0.28), at + long * 0.75);
    g.gain.exponentialRampToValueAtTime(0.0001, at + long);
    a.frequency.setValueAtTime(a.frequency.value * (inward ? 0.8 : 1.2), at);
    a.frequency.linearRampToValueAtTime(a.frequency.value * (inward ? 1.15 : 0.75), at + long);
    s.start(at, Math.random() * 4);
    s.stop(at + long + 0.05);
    return long;
  }
  function heart(at, loud) {
    for (const [d, f, k] of [[0, 52, 1], [0.21, 64, 0.65]]) {
      const o = ctx.createOscillator(), g = gain(0);
      o.frequency.setValueAtTime(f * 1.4, at + d);
      o.frequency.exponentialRampToValueAtTime(f, at + d + 0.06);
      chain(o, g, out);
      g.gain.setValueAtTime(0.0001, at + d);
      g.gain.exponentialRampToValueAtTime(loud * k, at + d + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, at + d + 0.15);
      o.start(at + d); o.stop(at + d + 0.2);
    }
  }
  /** Ice or stone letting go, kilometres off. */
  function far(at, [az, dist]) {
    const a = (az + (Math.random() - 0.5) * 24) * (Math.PI / 180), node = new PannerNode(ctx, { panningModel: 'HRTF', distanceModel: 'linear', refDistance: 1, maxDistance: 1e6, rolloffFactor: 0, positionX: head.x + Math.sin(a) * 40, positionY: head.y, positionZ: -(head.z + Math.cos(a) * 40) });
    node.connect(out);
    const s = play(W.brown[0], { at, speed: 0.8 + Math.random() * 0.3 }), f = filter('lowpass', 110, 0.5), g = gain(0), long = 7 + Math.random() * 8, loud = (0.45 + Math.random() * 0.35) * Math.min(1, 5000 / dist);
    s.loop = true;
    chain(s, f, g, node);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(loud, at + long * 0.22);
    g.gain.setTargetAtTime(0, at + long * 0.4, long * 0.22);
    f.frequency.setValueAtTime(80, at);
    f.frequency.linearRampToValueAtTime(260, at + long * 0.25);
    f.frequency.linearRampToValueAtTime(70, at + long);
    // the crack that starts it
    const c = play(takes.flap[0], { at: Math.max(ctx.currentTime, at - 0.4), speed: 0.35 }), cg = gain(loud * 0.8);
    chain(c, filter('lowpass', 700), cg, node);
    s.stop(at + long * 1.8);
    s.onended = () => node.disconnect();
  }

  /** Each frame. `cam`: the eyes, as { position, forward, up }; `exertion` 0 to 1. Returns 'out' when a breath goes out. */
  function step(cam, exertion) {
    effort = exertion;
    head = cam.position;
    if (!ctx || ctx.state !== 'running' || !place) return null;
    const t = ctx.currentTime, l = ctx.listener, f = cam.forward, u = cam.up, p = cam.position;
    if (l.positionX) { l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = -p.z; l.forwardX.value = f.x; l.forwardY.value = f.y; l.forwardZ.value = -f.z; l.upX.value = u.x; l.upY.value = u.y; l.upZ.value = -u.z; }
    else { l.setPosition(p.x, p.y, -p.z); l.setOrientation(f.x, f.y, -f.z, u.x, u.y, -u.z); }
    const v = wind.speed, k = v / 9;
    if (t - lastWind > 0.06) {
      lastWind = t;
      // thin air pushes less: the noise goes with its density and the square of its speed
      const push = Math.sqrt(place.air / 0.475) * k;
      // which ear the wind is in: facing it, both; side on, the near one
      const wx = -WIND_DIR[0], wz = -WIND_DIR[2], rx = f.z, rz = -f.x, len = Math.hypot(rx, rz) || 1, right = (rx * wx + rz * wz) / len, ahead = (f.x * wx + f.z * wz) / len;
      W.forEach((e, i) => {
        const ear = i ? right : -right, share = 0.80 + 0.30 * ear + 0.14 * ahead;
        ease(e.all.gain, share, 0.15);
        ease(e.low.gain, 0.30 * Math.min(2.2, push ** 1.7));
        ease(e.mid.gain, 0.150 * Math.min(2.4, push ** 2));
        ease(e.top.gain, 0.020 * Math.min(3, push ** 2.6));
        ease(e.lowF.frequency, 90 + 80 * k);
        ease(e.midF.frequency, 260 + 210 * k);
        ease(e.topF.frequency, 1700 + 800 * k);
      });
      ease(W.ice.gain, place.snow ? 0.030 * Math.min(3, k ** 3) : 0);
      W.whistle.forEach((w, i) => { const hz = (i ? 560 : 430) * (0.55 + 0.5 * k); ease(w.f.frequency, hz, 0.3); ease(w.g.gain, place.snow ? 0.30 * Math.max(0, k - 0.85) ** 1.5 : 0.08 * Math.max(0, k - 0.4) ** 2, 0.3); });
      for (const c of things) ease(c.rg.gain, (c.heavy ? 0.30 : 0.20) * c.loud * Math.min(2, k * k));
    }
    for (const c of things) {
      if (t < c.when) continue;
      const hz = c.heavy ? 1.1 + 1.6 * k : 3.2 + 5 * k, g = gain(c.loud * (c.heavy ? 0.5 : 0.42) * Math.min(1.5, k ** 1.6) * (0.25 + 0.75 * Math.random() ** 1.5));
      chain(play(pick(c.heavy ? takes.flap : takes.snap), { at: t, speed: 0.8 + Math.random() * 0.5 }), g, c.node);
      c.when = t + (-Math.log(1 - Math.random() * 0.98) / hz) * 0.8 + 0.03;
      setTimeout(() => g.disconnect(), 900);
    }
    let did = null;
    if (t > next.breath) {
      const hard = Math.min(1, place.thin + 0.6 * effort), inn = breath(t + 0.03, true, hard), gap = 0.06 + 0.2 * (1 - hard), outLong = breath(t + 0.03 + inn + gap, false, hard);
      next.breath = t + inn + gap + outLong + (1 - hard) * 1.3 + Math.random() * 0.15;
      next.out = t + inn + gap;
    }
    if (next.out && t > next.out) { next.out = 0; did = 'out'; }
    if (effort > 0.25 && t > next.heart) { heart(t + 0.02, 0.10 + 0.22 * effort); next.heart = t + 60 / (96 + 62 * effort); }
    if (place.far && t > next.far) { far(t + 0.6, pick(place.far)); next.far = t + 45 + Math.random() * 70; }
    return did;
  }

  /** A sound at a place, heard when it gets to you. */
  function at(kind, pos, loud = 1, speed = 1) {
    if (!ctx || ctx.state !== 'running') return;
    const node = spot(pos, 1.2), d = head ? Math.hypot(pos[0] - head.x, pos[1] - head.y, pos[2] - head.z) : 0, g = gain(loud);
    const s = play(pick(takes[kind]), { at: ctx.currentTime + d / SOUND_SPEED, speed: speed * (0.93 + Math.random() * 0.14) });
    chain(s, g, node);
    s.onended = () => node.disconnect();
  }
  document.addEventListener('visibilitychange', () => { if (ctx && !document.body.classList.contains('in-xr')) { if (document.hidden) ctx.suspend(); else if (on) ctx.resume(); } });

  return {
    start, step, at,
    /** A boot comes down, `x, y, z` in the scene. */
    foot(x, y, z, stony) { at(stony ? 'stone' : 'snow', [x, y, z], (stony ? 0.42 : 0.5) * (0.85 + Math.random() * 0.3)); },
    get on() { return on; },
    get state() { return ctx?.state ?? 'none'; },
    set(v) { on = v; if (ctx) ease(out.gain, v ? 1 : 0, 0.15); },
    place: setPlace,
  };
}
