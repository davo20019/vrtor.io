// What a word looks like: its spectrogram, low sounds at the bottom, as the sound wall draws it.
// The clip is decoded on the side (an offline context), so that playing it is never touched.
export const COLS = 192, BANDS = 40;
const RATE = 16000, N = 512;

/** In-place radix-2 FFT. */
function fft(re, im) {
  for (let i = 1, j = 0; i < N; i++) {
    let bit = N >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= N; len <<= 1) {
    const a = -2 * Math.PI / len;
    for (let i = 0; i < N; i += len) for (let k = 0; k < len / 2; k++) {
      const c = Math.cos(a * k), s = Math.sin(a * k), p = i + k, q = p + len / 2;
      const x = re[q] * c - im[q] * s, y = re[q] * s + im[q] * c;
      re[q] = re[p] - x; im[q] = im[p] - y; re[p] += x; im[p] += y;
    }
  }
}
const mel = (f) => 2595 * Math.log10(1 + f / 700), unmel = (m) => 700 * (10 ** (m / 2595) - 1);
const EDGES = Array.from({ length: BANDS + 2 }, (_, i) => unmel(mel(90) + (mel(7400) - mel(90)) * i / (BANDS + 1)));

/** Samples at 16 kHz -> { seconds, at(t) -> Uint8Array of BANDS } */
export function analyse(samples) {
  const hop = 80, frames = Math.max(1, Math.floor(samples.length / hop));
  const out = new Float32Array(frames * BANDS), re = new Float64Array(N), im = new Float64Array(N);
  let top = -200;
  for (let f = 0; f < frames; f++) {
    im.fill(0);
    for (let i = 0; i < N; i++) re[i] = (samples[f * hop + i - N / 2] || 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
    fft(re, im);
    for (let b = 0; b < BANDS; b++) {
      const lo = EDGES[b], mid = EDGES[b + 1], hi = EDGES[b + 2];
      let sum = 1e-9;
      for (let k = Math.max(1, Math.floor(lo * N / RATE)); k <= Math.ceil(hi * N / RATE); k++) {
        const hz = k * RATE / N, w = hz < mid ? (hz - lo) / (mid - lo) : (hi - hz) / (hi - mid);
        if (w > 0) sum += w * (re[k] * re[k] + im[k] * im[k]) * (1 + hz / 900); // lift the quiet high sounds
      }
      const db = 10 * Math.log10(sum); out[f * BANDS + b] = db; top = Math.max(top, db);
    }
  }
  const bytes = out.length ? Uint8Array.from(out, (db) => 255 * Math.max(0, Math.min(1, (db - top + 42) / 42))) : new Uint8Array(BANDS);
  return { seconds: frames * hop / RATE, at: (t) => { const f = Math.floor(t * RATE / hop); return f >= 0 && f < frames ? bytes.subarray(f * BANDS, f * BANDS + BANDS) : null; } };
}

/** Without the silence before and after. */
export function trim(samples) {
  // Without the click of the button that started it, and the one that stopped it.
  if (samples.length > RATE) samples = samples.subarray(RATE * 0.1 | 0, samples.length - (RATE * 0.15 | 0));
  let peak = 0; for (const s of samples) peak = Math.max(peak, Math.abs(s));
  if (peak < 0.005) return samples;
  const win = 320, loud = (i) => { let e = 0; for (let k = i; k < i + win && k < samples.length; k++) e += samples[k] * samples[k]; return Math.sqrt(e / win) > peak * 0.045; };
  let a = 0, b = samples.length - win;
  while (a < b && !loud(a)) a += win / 2;
  while (b > a && !loud(b)) b -= win / 2;
  return samples.subarray(Math.max(0, a - 800), Math.min(samples.length, b + win + 1200));
}

export async function sonogram(bytes, { cut = false } = {}) {
  const Ctx = globalThis.OfflineAudioContext ?? globalThis.webkitOfflineAudioContext;
  const audio = await new Ctx(1, 1, RATE).decodeAudioData(bytes);
  const samples = audio.getChannelData(0);
  return analyse(cut ? trim(samples) : samples);
}
