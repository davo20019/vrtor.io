// The wind, one for everything: what you hear, the flags, the snow on it, what you throw. It lulls and gusts, as wind over a
// ridge does. `speed` is metres a second; `blown` how far it has run (m), which is what moves the cloth and the snow.
export const WIND_DIR = [0.93, 0, -0.36];        // toward: the jet stream, from the west-north-west

export function createWind() {
  let mean = 9, slow = 0, quick = 0, squall = 0, squallAge = 9, squallFor = 3, nextSquall = 8;
  const o = {
    speed: 9, ratio: 1, blown: 0,
    /** The place's usual wind, m/s. */
    place(ms) { mean = ms; },
    step(dt) {
      slow += -slow * (dt / 7) + 0.26 * Math.sqrt((2 * dt) / 7) * normal();
      quick += -quick * (dt / 0.9) + 0.13 * Math.sqrt((2 * dt) / 0.9) * normal();
      squallAge += dt;
      if (squallAge > nextSquall) { squallAge = 0; squall = 0.35 + Math.random() * 0.45; squallFor = 2.5 + Math.random() * 3; nextSquall = squallFor + 9 + Math.random() * 16; }
      const q = squallAge < squallFor ? Math.sin((Math.PI * squallAge) / squallFor) ** 0.7 * squall : 0;
      o.ratio = Math.min(2.2, Math.max(0.35, 1 + slow + quick + q));
      o.speed = mean * o.ratio;
      o.blown = (o.blown + o.speed * dt) % 36000;
    },
  };
  return o;
}
const normal = () => (Math.random() + Math.random() + Math.random() + Math.random() - 2) * 1.73;
