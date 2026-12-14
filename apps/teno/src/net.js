// Downloads that say how far they've got, so the loading bar shows the real progress; .gz files are unpacked here.

/** A running count over several downloads: onChange(loaded, total) in bytes as they arrive. */
export function tracker(onChange) {
  const t = { loaded: 0, total: 0 };
  t.expect = (n) => { t.total += n; onChange?.(t.loaded, t.total); };
  t.got = (n) => { t.loaded += n; onChange?.(t.loaded, t.total); };
  return t;
}

/** The bytes at url (unpacked if it ends in .gz), counted on track as they come. */
export async function fetchBuffer(url, track) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} could not load.`);
  const len = Number(r.headers.get('content-length')) || 0;
  // Packed in transit by the server too? Then the length is of the packed bytes: count what arrives, not the total.
  const sent = r.headers.get('content-encoding');
  if (len && !sent) track?.expect(len);
  let body = r.body;
  if (track && body) {
    const counter = new TransformStream({ transform(chunk, c) { if (len && !sent) track.got(chunk.length); c.enqueue(chunk); } });
    body = body.pipeThrough(counter);
  }
  const buf = await new Response(body).arrayBuffer();
  // Still packed (no server unpacked it on the way)? Unpack it here.
  const head = new Uint8Array(buf, 0, Math.min(2, buf.byteLength));
  if (url.endsWith('.gz') && head[0] === 0x1f && head[1] === 0x8b) {
    return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }
  return buf;
}

/** An image as an object URL (for a Texture), counted on track. */
export async function fetchImage(url, track, type = 'image/webp') {
  const buf = await fetchBuffer(url, track);
  return URL.createObjectURL(new Blob([buf], { type }));
}
