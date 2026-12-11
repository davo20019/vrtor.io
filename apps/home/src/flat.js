// Phones and computers get one thing more than headsets on a subject's 3D page: the page layer in
// public/flat (a smaller card on a phone, a stick to walk with, every place one tap away). It is added here,
// to the page on its way out, and never for a headset's browser: there the page is the subject's own, untouched.
import { PAGES } from './pages/index.js';

/** Headsets' own browsers, by their User-Agent. */
export const HEADSET = /OculusBrowser|\bQuest|\bPico|Wolvic|Android XR|\bVR\b/i;

/** Whether this request is for a subject's 3D page, from something that isn't a headset. */
export function wantsFlat(request, url, code) {
  if (!PAGES[code] || request.method !== 'GET') return false;
  if (url.pathname.toLowerCase().replace(/\/+$/, '') !== `/${code}`) return false;
  return !HEADSET.test(request.headers.get('User-Agent') || '');
}

/** The request to send on: without the browser's copy, which may be from before the layer was added. */
export function freshRequest(request) {
  const headers = new Headers(request.headers);
  headers.delete('If-None-Match');
  headers.delete('If-Modified-Since');
  return new Request(request, { headers });
}

export const flatTags = (code) => `<link rel="stylesheet" href="/flat/flat.css" /><script type="module" src="/flat/flat.js" data-vrtor-place="${code}"></script>`;

export function withFlat(res, code) {
  if (res.status !== 200 || !res.headers.get('Content-Type')?.startsWith('text/html')) return res;
  const out = new Response(res.body, res);
  out.headers.delete('ETag');
  out.headers.delete('Last-Modified');
  out.headers.append('Vary', 'User-Agent');
  // At the end of the body: after the subject's own styles, so the layer's win where both are as specific.
  return new HTMLRewriter().on('body', { element: (el) => el.append(flatTags(code), { html: true }) }).transform(out);
}

/** Every place, for the layer's "All places". */
export function placesResponse() {
  const list = Object.values(PAGES).map((p) => ({ code: p.code, name: p.name, tagline: p.tagline, related: p.related }));
  return new Response(JSON.stringify(list), {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  });
}
