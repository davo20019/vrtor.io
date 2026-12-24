// What you hear: the air of the hill, sparrows and a dog now and then, and your own steps, quicker when you run.
// Nothing starts until you press something, as browsers ask. Off is remembered.
const KEY = 'vrtor.lombard.sound', BASE = import.meta.env.BASE_URL, N = { bird: 2, dog: 3, step: 6 };
export function createAudio() {
  let ctx = null, master = null, on = true, bird = 2, dog = 20; const clips = {}; try { on = localStorage.getItem(KEY) !== 'off'; } catch {}
  const load = async (n) => ctx.decodeAudioData(await (await fetch(`${BASE}sound/${n}.mp3`)).arrayBuffer());
  function build() {
    const AC = window.AudioContext ?? window.webkitAudioContext; if (!AC) return; ctx = new AC(); master = ctx.createGain(); master.gain.value = on ? 0.9 : 0; master.connect(ctx.destination);
    load('bed_air').then((b) => { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0.5; s.connect(g).connect(master); s.start(); }).catch((e) => console.warn('[lombard] sound', e));
    for (const [k, n] of Object.entries(N)) { clips[k] = []; for (let i = 1; i <= n; i++) load(`${k}_${i}`).then((b) => clips[k].push(b)).catch(() => undefined); }
  }
  function play(k, gain, pan = 0, rate = 1) { const l = clips[k]; if (!ctx || !on || !l?.length) return; const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = l[Math.floor(Math.random() * l.length)]; s.playbackRate.value = rate * (0.95 + Math.random() * 0.1); g.gain.value = gain; let n = s.connect(g); if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; n = n.connect(p); } n.connect(master); s.start(); }
  return {
    get on() { return on; }, unlock() { if (!ctx) build(); if (ctx?.state === 'suspended') ctx.resume().catch(() => undefined); },
    setOn(v) { on = v; try { localStorage.setItem(KEY, v ? 'on' : 'off'); } catch {} if (master) master.gain.setTargetAtTime(v ? 0.9 : 0, ctx.currentTime, 0.1); },
    update(dt) { if (!ctx) return; bird -= dt; dog -= dt; if (bird < 0) { bird = 5 + Math.random() * 10; play('bird', 0.35, Math.random() * 1.6 - 0.8); } if (dog < 0) { dog = 50 + Math.random() * 70; play('dog', 0.14, Math.random() * 1.6 - 0.8); } },
    step(run) { play('step', run ? 0.75 : 0.5, Math.random() * 0.2 - 0.1, run ? 1.12 : 1); },
  };
}
