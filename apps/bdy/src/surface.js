// What's worked out ahead for drawing the body (assets-src/body/surface.mjs): two reduced versions of every part, for
// drawing it from further away, and how open each vertex is to the light around it when everything is in place.
const BASE = import.meta.env.BASE_URL;

/** Map el -> { verts, indices, levels: [Uint32Array, ...], light: Uint8Array }, or null if it can't be had. */
export async function loadSurface(version) {
  try {
    const res = await fetch(`${BASE}models/surface.bin?v=${version}`);
    if (!res.ok) throw new Error(`surface.bin: ${res.status}`);
    // A server may have undone the gzip already (Content-Encoding), so look at the bytes.
    let bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
      bytes = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    }
    const n = new DataView(bytes.buffer).getUint32(0, true);
    const head = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + n)));
    const out = new Map();
    let at = 4 + n;
    let k = at + head.parts.reduce((a, p) => a + p[1], 0);
    for (const [el, verts, indices, ...sizes] of head.parts) {
      const light = bytes.subarray(at, at + verts);
      at += verts;
      const levels = sizes.map((size) => {
        const idx = new Uint32Array(size);
        let last = 0;
        for (let i = 0; i < size; i++) {
          let d = 0, shift = 0, b;
          do {
            b = bytes[k++];
            d |= (b & 127) << shift;
            shift += 7;
          } while (b & 128);
          last += d & 1 ? -((d + 1) >>> 1) : d >>> 1;
          idx[i] = last;
        }
        return idx;
      });
      out.set(el, { verts, indices, levels, light });
    }
    return out;
  } catch (err) {
    console.warn('[bdy] drawing without the reduced parts', err);
    return null;
  }
}
