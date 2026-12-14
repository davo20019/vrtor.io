// What you hear, and what Beethoven heard.
// The music is the oldest complete recording of the symphony, made in Berlin in 1923 (public domain); it is mono, so
// it comes from the orchestra as one source, in a hall whose echo is made here. It streams: nothing waits for it.
// Beethoven's hearing on the night is built only from what the record supports: his own letters of 1801 (his ears
// "sausen und brausen Tag und Nacht": hiss and roar day and night; high notes go first; the left ear was worse
// first, though in 1825 Smart found he heard a little if you shouted close to his left ear), the Heiligenstadt
// Testament of 1802, and those who saw him in 1824 hear almost nothing. How loud, which pitch, and whether he felt the
// music through the floor (the faint rumble and the controllers' trembling here) are guesses, and say so.
const BASE = import.meta.env.BASE_URL;
const SND = (f) => `${BASE}sound/${f}`;

export function createAudio() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  let ctx = null, master, outside, normal, deafIn, deafOut, tinnitus, rumble, rumbleGain, verb, musicPan, houseGain;
  let on = true, deaf = 0;
  const buffers = {};
  const loops = {};
  const music = { el: null, src: null, n: 0, ended: null, wanted: false };
  let envelope = null;

  function graph() {
    ctx = new Ctx();
    master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
    outside = ctx.createGain();
    normal = ctx.createGain(); outside.connect(normal); normal.connect(master);
    // the hall: a decaying noise tail about 1.6 s long, a little darker as it fades (an inference for a house of
    // about 2,400 places with boxes lined in cloth)
    verb = ctx.createConvolver(); verb.buffer = impulse(1.6); const wet = ctx.createGain(); wet.gain.value = 0.32;
    verb.connect(wet); wet.connect(normal);
    // his ears: almost all of it gone, the top first, a little left in the left ear
    deafIn = ctx.createBiquadFilter(); deafIn.type = 'lowpass'; deafIn.frequency.value = 240; deafIn.Q.value = 0.6;
    const lp2 = ctx.createBiquadFilter(); lp2.type = 'lowpass'; lp2.frequency.value = 240; lp2.Q.value = 0.6;
    const faint = ctx.createGain(); faint.gain.value = 0.05;
    const left = ctx.createStereoPanner(); left.pan.value = -0.85;
    deafOut = ctx.createGain(); deafOut.gain.value = 0;
    outside.connect(deafIn); deafIn.connect(lp2); lp2.connect(faint); faint.connect(left); left.connect(deafOut); deafOut.connect(master);
    // tinnitus: a hiss and a roar, slowly wavering
    const noise = ctx.createBufferSource(); noise.buffer = noiseBuffer(3); noise.loop = true;
    const hiss = ctx.createBiquadFilter(); hiss.type = 'bandpass'; hiss.frequency.value = 3800; hiss.Q.value = 0.7;
    const roar = ctx.createBiquadFilter(); roar.type = 'lowpass'; roar.frequency.value = 380;
    const hg = ctx.createGain(); hg.gain.value = 0.05; const rg = ctx.createGain(); rg.gain.value = 0.16;
    tinnitus = ctx.createGain(); tinnitus.gain.value = 0;
    noise.connect(hiss); hiss.connect(hg); hg.connect(tinnitus); noise.connect(roar); roar.connect(rg); rg.connect(tinnitus);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.11; const lfoAmt = ctx.createGain(); lfoAmt.gain.value = 0.025;
    lfo.connect(lfoAmt); lfoAmt.connect(hg.gain); lfo.start();
    tinnitus.connect(master); noise.start();
    // the floor (a guess): a low tremble that follows the orchestra's bass
    rumble = ctx.createOscillator(); rumble.frequency.value = 42; rumbleGain = ctx.createGain(); rumbleGain.gain.value = 0;
    rumble.connect(rumbleGain); rumbleGain.connect(master); rumble.start();
    houseGain = ctx.createGain(); houseGain.gain.value = 1; houseGain.connect(outside); houseGain.connect(verb);
    musicPan = ctx.createPanner(); Object.assign(musicPan, { panningModel: 'equalpower', distanceModel: 'inverse', refDistance: 7, rolloffFactor: 0.6 });
    musicPan.connect(outside); musicPan.connect(verb);
    setPos(musicPan, 0, 3.5, 4);
  }
  function impulse(secs) {
    const n = Math.floor(ctx.sampleRate * secs), b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c); let lp = 0;
      for (let i = 0; i < n; i++) { const t = i / n; lp += (Math.random() * 2 - 1 - lp) * (0.5 - 0.42 * t); d[i] = lp * Math.pow(1 - t, 3.2) * (i < 600 ? i / 600 : 1); }
    }
    return b;
  }
  function noiseBuffer(secs) {
    const n = Math.floor(ctx.sampleRate * secs), b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; }
    return b;
  }
  // Babylon is left-handed, Web Audio right-handed: z changes sign
  function setPos(node, x, y, z) {
    if (node.positionX) { node.positionX.value = x; node.positionY.value = y; node.positionZ.value = -z; } else node.setPosition(x, y, -z);
  }
  async function buffer(name) {
    if (!(name in buffers)) buffers[name] = fetch(SND(name)).then((r) => r.arrayBuffer()).then((a) => new Promise((ok, no) => ctx.decodeAudioData(a, ok, no))).catch(() => null);
    return buffers[name];
  }
  function oneShot(buf, gain = 1, at = null) {
    if (!buf || !ctx) return null;
    const s = ctx.createBufferSource(); s.buffer = buf;
    const g = ctx.createGain(); g.gain.value = gain; s.connect(g);
    if (at) { const p = ctx.createPanner(); Object.assign(p, { panningModel: 'HRTF', refDistance: 2, rolloffFactor: 1 }); setPos(p, at.x, at.y, at.z); g.connect(p); p.connect(outside); p.connect(verb); }
    else { g.connect(houseGain); }
    s.start(); return { s, g };
  }
  async function loop(name, gain) {
    if (loops[name]) { loops[name].g.gain.setTargetAtTime(gain, ctx.currentTime, 0.8); return; }
    const buf = await buffer(name); if (!buf) return;
    const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true;
    const g = ctx.createGain(); g.gain.value = 0; s.connect(g); g.connect(houseGain); s.start();
    loops[name] = { s, g }; g.gain.setTargetAtTime(gain, ctx.currentTime, 0.8);
  }

  const api = {
    get on() { return on; },
    get ready() { return !!ctx; },
    unlock() {
      if (!ctx) graph();
      if (ctx.state === 'suspended') ctx.resume();
    },
    setOn(v) { on = v; if (ctx) master.gain.setTargetAtTime(v ? 0.9 : 0, ctx.currentTime, 0.1); if (music.el) music.el.muted = !v; },
    /** 0: your own ears; 1: Beethoven's. */
    setDeaf(f, secs = 1.2) {
      deaf = f; if (!ctx) return;
      const t = ctx.currentTime, k = secs / 3;
      normal.gain.setTargetAtTime(1 - f, t, k); deafOut.gain.setTargetAtTime(f, t, k); tinnitus.gain.setTargetAtTime(f, t, k);
    },
    get deaf() { return deaf; },
    /** The house: 'waiting' (talk before the music), 'listening' (still, a cough now and then), or 'none'. */
    ambience(state) {
      if (!ctx) return;
      loop('house.mp3', state === 'waiting' ? 0.55 : 0);
      loop('quiet.mp3', state === 'listening' ? 1.6 : 0);
    },
    cough(at) { if (!ctx) return; buffer(`cough-${1 + Math.floor(Math.random() * 4)}.mp3`).then((b) => oneShot(b, 0.25 + Math.random() * 0.25, at)); },
    tuning() { if (ctx) buffer('tuning.mp3').then((b) => oneShot(b, 0.8)); },
    burst() { if (ctx) buffer('burst.mp3').then((b) => oneShot(b, 1)); },
    ovation() { if (ctx) buffer('ovation.mp3').then((b) => oneShot(b, 1.05)); },
    preload() { if (ctx) for (const n of ['house.mp3', 'quiet.mp3', 'burst.mp3', 'ovation.mp3', 'tuning.mp3']) buffer(n); },
    /** Plays movement n (1 to 4) from `from` seconds; it streams. `ended` is called when it ends. */
    play(n, from = 0, ended = null) {
      api.unlock(); api.stop();
      const el = new Audio(); el.preload = 'auto'; el.src = SND(`ninth-${n}.mp3`); el.muted = !on;
      el.addEventListener('loadedmetadata', () => { if (from) el.currentTime = from; }, { once: true });
      el.addEventListener('ended', () => { if (music.el === el) { music.wanted = false; music.ended?.(); } });
      const src = ctx.createMediaElementSource(el); src.connect(musicPan);
      Object.assign(music, { el, src, n, ended, wanted: true });
      el.play().catch((e) => console.warn('[nine] music', e));
      if (!envelope) envelope = fetch(SND('ninth-envelope.json')).then((r) => r.json()).catch(() => null);
    },
    stop() { if (music.el) { music.wanted = false; music.el.pause(); music.src.disconnect(); music.el.src = ''; music.el = null; } },
    pause(p) { if (music.el) p ? music.el.pause() : music.el.play(); },
    get movement() { return music.el ? music.n : 0; },
    get time() { return music.el ? music.el.currentTime : 0; },
    get playing() { return !!music.el && !music.el.paused; },
    /** True while the music should be playing but is waiting for the network. */
    get buffering() { return !!music.el && music.wanted && (music.el.readyState < 3 || music.el.seeking); },
    /** Loudness now (dB, about -60 to -10) and in the bass, from the envelope made with the files. */
    level() {
      const e = envelope && !(envelope instanceof Promise) ? envelope : null;
      if (envelope instanceof Promise) envelope.then((d) => { envelope = d; });
      if (!e || !music.el) return { db: -90, low: -90 };
      const m = e.movements[music.n - 1], i = Math.floor(music.el.currentTime * e.rate);
      return { db: m.envelope[i] ?? -90, low: m.low[i] ?? -90 };
    },
    cues(n) { const e = envelope && !(envelope instanceof Promise) ? envelope : null; return e ? Object.fromEntries(Object.entries(e.movements[n - 1].cues).map(([k, v]) => [k, v.t])) : null; },
    /** Each frame: where the listener is, and the floor's tremble (only heard in Beethoven's ears). */
    update(pos, fwd) {
      if (!ctx) return;
      const L = ctx.listener;
      if (L.positionX) {
        L.positionX.value = pos.x; L.positionY.value = pos.y; L.positionZ.value = -pos.z;
        L.forwardX.value = fwd.x; L.forwardY.value = fwd.y; L.forwardZ.value = -fwd.z; L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0;
      } else { L.setPosition(pos.x, pos.y, -pos.z); L.setOrientation(fwd.x, fwd.y, -fwd.z, 0, 1, 0); }
      const lv = api.level();
      const r = deaf * Math.max(0, Math.min(1, (lv.low + 34) / 22)) * (api.playing ? 1 : 0);
      rumbleGain.gain.setTargetAtTime(r * 0.035, ctx.currentTime, 0.08);
      return r;
    },
  };
  return api;
}
