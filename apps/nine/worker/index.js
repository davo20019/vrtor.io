// Static Ninth Symphony build, served through the VRtor home Worker's NINE binding.
// The symphony streams from <audio>: answering byte ranges lets a phone start the Finale at "O Freunde"
// without first downloading the eleven minutes before it.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const res = await env.ASSETS.fetch(request);
    if (res.ok && url.pathname.startsWith("/nine/sound/")) return ranged(request, res);
    if (!res.ok || !url.pathname.startsWith("/nine/assets/")) return res;
    const out = new Response(res.body, res);
    out.headers.set("Cache-Control", "public, max-age=31536000, immutable");
    return out;
  },
};

async function ranged(request, res) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("Range") ?? "");
  if (res.status !== 200 || !m || (!m[1] && !m[2])) {
    const out = new Response(res.body, res);
    out.headers.set("Accept-Ranges", "bytes");
    return out;
  }
  const body = await res.arrayBuffer(), size = body.byteLength;
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (start >= size || start > end) {
    return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  }
  const headers = new Headers(res.headers);
  headers.set("Accept-Ranges", "bytes");
  headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
  headers.set("Content-Length", String(end - start + 1));
  return new Response(body.slice(start, end + 1), { status: 206, headers });
}
