// The light over Giza at any hour: the sun or the moon, the fill from the sky, the sky itself, the haze. The colours at
// each time of day are world.js's (judged against photographs taken on the plateau); between them they blend.
import { Color3, Vector3 } from '@babylonjs/core';
import { TIMES as KEYS, sunAt as sunOn } from './world.js';

// The sun of late April, when it comes far enough north to light the face with the entrance in it. The day is longer
// than the equinox's, which the hours here are told by: 6 is sunrise, 18 sunset.
const DECL = (12 * Math.PI) / 180, LAT = (29.979 * Math.PI) / 180;
const LONGER = Math.acos(-Math.tan(LAT) * Math.tan(DECL)) / (Math.PI / 2);
const sunAt = (h) => sunOn(12 + (h - 12) * LONGER, 29.979, 12);

const clamp = (v) => Math.max(0, Math.min(1, v));
const step = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

export const TIMES = [
  { hour: 6.35, name: 'Sunrise' },
  { hour: 8.2, name: 'Morning' },
  { hour: 12.3, name: 'Noon' },
  { hour: 15.8, name: 'Afternoon' },
  { hour: 17.55, name: 'Sunset' },
  { hour: 21.5, name: 'Night' },
];

/** The moon, 47 degrees up in the south-east: the way its light travels. */
const MOON = new Vector3(-0.5, -0.73, 0.46).normalize();
/** Twilight: the sun under the horizon, the sky it still lights the only lamp. */
const TWILIGHT = {
  zenith: '#1c2a48', horizon: '#75615f', haze: '#544a4c', sun: '#ffb184', power: 1.2, sky: '#8c8fa8', fill: 0.5, bounce: '#4a4248',
  glow: '#e8925c', glowPower: 0.32, fog: 0.00024, clouds: 0.35, exposure: 1.45, city: '#2a2018',
};

const COLORS = ['zenith', 'horizon', 'haze', 'sun', 'sky', 'bounce', 'glow', 'city'];
const NUMBERS = ['power', 'fill', 'glowPower', 'fog', 'clouds', 'exposure'];
function key(t, hour) {
  const k = { hour };
  for (const c of COLORS) k[c] = t[c] ? Color3.FromHexString(t[c]).toLinearSpace() : Color3.Black();
  if (t.cityHaze) k.cityHaze = Color3.FromHexString(t.cityHaze).toLinearSpace();
  for (const n of NUMBERS) k[n] = t[n];
  return k;
}
const of = (id) => KEYS.find((t) => t.id === id);
const night = of('night');
const RING = [
  key(night, -2.5), key(night, 4.7), key(TWILIGHT, 5.6), key({ ...of('dawn'), haze: '#c8a68c', horizon: '#d8b494', power: 2.3 }, 6.3), key(of('morning'), 7.7), key(of('noon'), 12.3),
  key(of('afternoon'), 16.3), key({ ...of('sunset'), power: 2.9 }, 17.6), key(TWILIGHT, 18.4), key(night, 19.3), key(night, 28.7),
];

/** `era()`: 'today' or 'built'. */
export function createLight({ scene, sun, fill, sky, shadowMap, probe, era }) {
  let hour = null, indoors = false;
  const shadowDir = new Vector3(), probeDir = new Vector3(), middle = new Vector3();
  // The shadows cover the pyramid and the cemeteries round it, from far up the sun's path.
  sun.autoUpdateExtends = false;
  sun.autoCalcShadowZBounds = false;
  const reach = (r) => Object.assign(sun, { orthoLeft: -r, orthoRight: r, orthoTop: r, orthoBottom: -r, shadowMinZ: 10, shadowMaxZ: 1900 });
  reach(400);
  const mix = {};
  for (const c of COLORS) mix[c] = new Color3();
  const haze = new Color3();

  function setHour(h, { shadows = true } = {}) {
    hour = h;
    let i = 0;
    while (i < RING.length - 2 && RING[i + 1].hour < h) i++;
    const a = RING[i], b = RING[i + 1], f = step(a.hour, b.hour, h);
    for (const c of COLORS) Color3.LerpToRef(a[c], b[c], f, mix[c]);
    for (const n of NUMBERS) mix[n] = a[n] + (b[n] - a[n]) * f;
    const today = era() !== 'built';

    const { dir, alt } = sunAt(h);
    const up = step(-0.012, 0.05, alt), moon = step(-0.13, -0.2, alt);
    const moonlit = alt < -0.13;
    sun.direction = moonlit ? MOON.clone() : dir;
    sun.position = sun.direction.scale(-900).add(middle);
    // The colour of the light on the stone is paler than the sun's own: the sky lights it too, and the eye adapts.
    sun.diffuse = Color3.Lerp(mix.sun, Color3.White(), 0.35);
    sun.specular = sun.diffuse;
    sun.intensity = mix.power * (moonlit ? moon : up);
    fill.diffuse = mix.sky.toGammaSpace();
    fill.groundColor = mix.bounce.toGammaSpace();
    fill.intensity = mix.fill;
    scene.environmentIntensity = 0.14 + 0.24 * step(-0.1, 0.2, alt);
    // (Every change of exposure has each material look itself over again: only for one you could see.)
    const ipc = scene.imageProcessingConfiguration;
    if (!indoors && Math.abs(ipc.exposure - mix.exposure) > 0.015) ipc.exposure = mix.exposure;

    haze.copyFrom(mix.haze);
    const city = today ? mix.city : Color3.Black();
    scene.fogDensity = mix.fog * (today ? 1 : 0.75);
    scene.fogColor = haze.add(city.scale(0.55)).toGammaSpace();
    sky.put({
      toSun: (moonlit ? MOON : dir).scale(-1), zenith: mix.zenith, horizon: mix.horizon, haze: scene.fogColor.toLinearSpace(),
      sunColor: moonlit ? new Color3(0.1, 0.1, 0.095) : mix.sun, glow: mix.glow.scale(mix.glowPower), cityGlow: city,
      depth: today ? 0.085 : 0.06, clouds: mix.clouds,
    });

    // The shadows and the sky's reflections follow once the sun has moved enough to tell.
    if (shadows && Vector3.Dot(shadowDir, sun.direction) < 0.99985) {
      shadowDir.copyFrom(sun.direction);
      shadowMap.resetRefreshCounter();
    }
    if (Vector3.Dot(probeDir, dir) < 0.9995) {
      probeDir.copyFrom(dir);
      probe.cubeTexture.resetRefreshCounter?.();
      probe.refreshRate = 0;
    }
  }

  return {
    setHour,
    get hour() { return hour; },
    /** Inside the pyramid the eye has opened for the lamps, whatever the sun is doing. */
    set indoors(on) {
      if (on === indoors) return;
      indoors = on;
      if (on) scene.imageProcessingConfiguration.exposure = 1.5;
      else if (hour !== null) setHour(hour);
    },
    /** Whether the stars are out and the lamps are lit. */
    get dark() { return sunAt(hour).alt < -0.06; },
    /** The named time after this one. */
    get following() { return TIMES.find((t) => t.hour > hour + 0.01) ?? TIMES[0]; },
    /** Where the shadows fall: within `r` m of `at`. The smaller, the sharper. */
    focus(at, r) {
      middle.copyFrom(at);
      reach(r);
      this.refresh();
    },
    /** The sky and the shadows again: a new century, or something new to cast them. */
    refresh() {
      shadowDir.set(0, 0, 0);
      if (hour !== null) setHour(hour);
    },
  };
}
