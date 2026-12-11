// The orcas' calls, coming from where an orca is.

/** `changed()`: it has started or stopped. `at(x, y, z)`: where it comes from, as Web Audio has it (x right, y up, -z ahead). */
export function createSound(url, changed) {
  const audio = new Audio();
  audio.preload = 'none';
  audio.src = url;
  audio.loop = true;
  for (const e of ['play', 'pause', 'ended']) audio.addEventListener(e, () => changed());
  let panner = null, ctx = null;
  function wire() {
    if (ctx) return;
    ctx = new AudioContext();
    panner = new PannerNode(ctx, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 5, rolloffFactor: 0.8, positionZ: -1 });
    ctx.createMediaElementSource(audio).connect(panner).connect(ctx.destination);
  }
  return {
    get playing() { return !audio.paused; },
    play() {
      wire();
      ctx.resume();
      audio.play().catch((err) => console.warn('[orca] could not play', err));
    },
    stop() {
      audio.pause();
      audio.currentTime = 0;
    },
    at(x, y, z) {
      if (!panner) return;
      panner.positionX.value = x;
      panner.positionY.value = y;
      panner.positionZ.value = z;
    },
  };
}
