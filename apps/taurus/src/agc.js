// Challenger's guidance computer, running its own flight program: Luminary 210, as flown to the Moon on Apollo 15, 16 and 17.
// The machine is yaAGC (public/agc, built by assets-src/taurus/agc). 85,333 cycles of it are a second.
const BASE = `${import.meta.env.BASE_URL}agc/`, HZ = 85333;
const DIGITS = { 0: '', 21: '0', 3: '1', 25: '2', 27: '3', 15: '4', 30: '5', 28: '6', 19: '7', 29: '8', 31: '9' };
export const KEYS = { VERB: 17, NOUN: 31, ENTR: 28, CLR: 30, 'KEY REL': 25, RSET: 18, '+': 26, '−': 27, 0: 16, 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7, 8: 8, 9: 9 };

/** `hours`: the mission clock it wakes to. */
export async function createAgc(hours) {
  const rows = new Uint16Array(16);
  const out = { acty: 0, lamps: 0 };
  const env = { out(channel, value) {
    if (channel === 8) rows[(value >> 11) & 15] = value & 2047;
    else if (channel === 9) out.acty = value;
    else if (channel === 0o163) out.lamps = value;
  } };
  const wasi = new Proxy({}, { get: () => () => 0 });
  const get = async (f) => { const r = await fetch(BASE + f); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.arrayBuffer(); };
  const [code, rope] = await Promise.all([get('agc.wasm'), get('luminary210.bin')]);
  const { instance: { exports: x } } = await WebAssembly.instantiate(code, { env, wasi_snapshot_preview1: wasi });
  x._initialize?.();
  new Uint8Array(x.memory.buffer, x.rope(), x.size()).set(new Uint8Array(rope));
  const waiting = [];
  let power = true, gap = 0, owed = 0;
  function boot() {
    rows.fill(0);
    x.init();
    x.run(HZ * 2);
    // RSET, and the clock put right.
    x.key(KEYS.RSET);
    x.run(HZ >> 1);
    const cs = Math.round(hours() * 360000);
    x.poke(0, 0o24, (cs >> 14) & 0o37777);
    x.poke(0, 0o25, cs & 0o37777);
  }
  /** Put to sleep, as the crew left it for a walk: program 06, then PRO held down till STBY lights. */
  function sleep() {
    for (const k of ['VERB', '3', '7', 'ENTR', '0', '6', 'ENTR']) { x.key(KEYS[k]); x.run(HZ >> 2); }
    x.run(HZ * 5);
    x.input(0o32, 0o57777);
    for (let k = 0; k < 24 && !(out.lamps & 0o400); k++) x.run(HZ >> 1);
    x.run(HZ >> 1);
    x.input(0o32, 0o77777);
    x.run(HZ);
  }
  boot();
  sleep();
  const two = (n) => [DIGITS[(rows[n] >> 5) & 31] ?? '', DIGITS[rows[n] & 31] ?? ''];
  return {
    /** Runs `dt` seconds of it. */
    step(dt) {
      if (!power) return;
      gap -= dt;
      if (waiting.length && gap <= 0) { x.key(waiting.shift()); gap = 0.14; }
      owed = Math.min(HZ * 0.1, owed + dt * HZ);
      x.run(Math.floor(owed));
      owed -= Math.floor(owed);
    },
    /** Presses a key ('VERB', '7', '+'). */
    key(k) { if (KEYS[k] !== undefined && power) waiting.push(KEYS[k]); },
    /** PRO is wired on its own. (0 when pressed.) */
    pro(down) { x.input?.(0o32, down ? 0o57777 : 0o77777); },
    /** Asleep: it keeps the time, and nothing else, till PRO's held down. */
    get asleep() { return power && !!(out.lamps & 0o400); },
    type(list) { for (const k of list) this.key(k); },
    get busy() { return waiting.length > 0; },
    get power() { return power; },
    set power(v) { if (v === power) return; power = v; waiting.length = 0; if (v) boot(); else rows.fill(0); },
    /** What the display shows. Blanks are ''. */
    read() {
      if (!power || out.lamps & 0o400) return { prog: ['', ''], verb: ['', ''], noun: ['', ''], r: [0, 1, 2].map(() => ({ sign: '', d: ['', '', '', '', ''] })), acty: false, lamp: { STBY: power }, flash: false, dark: true };
      const sign = (p, m) => (rows[p] & 1024 ? '+' : rows[m] & 1024 ? '-' : '');
      const L = rows[12], bit = (n) => !!(L & (1 << (n - 1))), l = out.lamps;
      return {
        prog: two(11), verb: two(10), noun: two(9), acty: !!(out.acty & 2), flash: !!(l & 0o40),
        r: [
          { sign: sign(7, 6), d: [two(8)[1], ...two(7), ...two(6)] },
          { sign: sign(5, 4), d: [...two(5), ...two(4), two(3)[0]] },
          { sign: sign(2, 1), d: [two(3)[1], ...two(2), ...two(1)] },
        ],
        lamp: { PRIO_DISP: bit(1), NO_DAP: bit(2), VEL: bit(3), NO_ATT: bit(4), ALT: bit(5), GIMBAL_LOCK: bit(6), TRACKER: bit(8), PROG: bit(9),
          UPLINK_ACTY: !!(out.acty & 4), TEMP: !!(l & 0o10), KEY_REL: !!(l & 0o20), OPR_ERR: !!(l & 0o100), RESTART: !!(l & 0o200), STBY: !!(l & 0o400) },
      };
    },
  };
}
