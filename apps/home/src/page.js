// A subject's page: what people and search engines get at vrtor.io/<code>/, before the 3D.
// The words are in src/pages/<code>.js, the pictures in public/assets/pages/<code>/.
//   - A headset's browser skips the page and goes straight into the 3D, so a typed address is still quick.
//   - "Step inside" goes to /<code>/?enter, and so does any address with a query the 3D app understands
//     (?vr=1 from another room, ?lesson=..., ?xrdebug).
import { PAGES } from './pages/index.js';

const SITE = 'https://vrtor.io';
const HEADSET = /OculusBrowser|Quest|Pico|Wolvic/i;
// Queries that only say where a visitor came from: the page is still what they should see.
const TRACKING = /^(utm_\w+|gclid|gbraid|wbraid|fbclid|msclkid|igshid|ttclid|li_fat_id|twclid|mc_[ce]id|_gl|ref|source)$/;

/** Whether this request for a subject's address gets its page (true) or the 3D app (false). */
export function wantsPage(request, url, code) {
  if (!PAGES[code]) return false;
  if (request.method !== 'GET' && request.method !== 'HEAD') return false;
  if (url.pathname.toLowerCase().replace(/\/+$/, '') !== `/${code}`) return false;
  if ([...url.searchParams.keys()].some((k) => !TRACKING.test(k))) return false;
  return !HEADSET.test(request.headers.get('User-Agent') || '');
}

export function pageResponse(url, code) {
  const path = `/${code}/`;
  if (url.pathname !== path) return Response.redirect(`${url.origin}${path}${url.search}`, 301);
  return new Response(renderPage(PAGES[code]), {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=0, must-revalidate',
      Vary: 'User-Agent',
    },
  });
}

export function sitemapResponse() {
  const pages = Object.values(PAGES);
  const newest = pages.map((p) => p.updated).sort().at(-1);
  const entry = (loc, date, images) =>
    `  <url>\n    <loc>${SITE}${loc}</loc>\n    <lastmod>${date}</lastmod>\n${images
      .map((src) => `    <image:image><image:loc>${SITE}${src}</image:loc></image:image>\n`)
      .join('')}  </url>\n`;
  const xml =
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n' +
    entry('/', newest, ['/og-image.jpg']) +
    pages.map((p) => entry(`/${p.code}/`, p.updated, [img(p, 'hero'), ...p.shots.map((s) => img(p, s.file))])).join('') +
    '</urlset>\n';
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);
const img = (p, file, ext = 'webp') => `/assets/pages/${p.code}/${file}.${ext}`;
const paras = (list) => list.map((t) => `<p>${esc(t)}</p>`).join('\n        ');

function jsonLd(p) {
  const url = `${SITE}/${p.code}/`;
  const image = SITE + img(p, 'og', 'jpg');
  const graph = [
    { '@type': 'Organization', '@id': `${SITE}/#org`, name: 'VRtor', url: `${SITE}/`, logo: `${SITE}/icon-512.png` },
    { '@type': 'WebSite', '@id': `${SITE}/#website`, name: 'VRtor', url: `${SITE}/`, publisher: { '@id': `${SITE}/#org` }, inLanguage: 'en' },
    {
      '@type': 'WebPage', '@id': `${url}#webpage`, url, name: p.title, description: p.description,
      isPartOf: { '@id': `${SITE}/#website` }, breadcrumb: { '@id': `${url}#breadcrumb` },
      mainEntity: { '@id': `${url}#resource` }, primaryImageOfPage: image, dateModified: p.updated, inLanguage: 'en',
    },
    {
      '@type': 'BreadcrumbList', '@id': `${url}#breadcrumb`,
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'VRtor', item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: p.name, item: url },
      ],
    },
    {
      '@type': 'LearningResource', '@id': `${url}#resource`, name: p.name, headline: p.h1, description: p.lede, url, image,
      learningResourceType: p.resourceType, interactivityType: 'active', teaches: p.teaches, isAccessibleForFree: true,
      about: p.about, provider: { '@id': `${SITE}/#org` }, dateModified: p.updated, inLanguage: 'en',
      ...(p.sources?.length ? { citation: p.sources.map((s) => ({ '@type': 'CreativeWork', name: s.label, url: s.url })) } : {}),
    },
    {
      '@type': 'FAQPage', '@id': `${url}#faq`,
      mainEntity: p.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
    },
  ];
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
}

export function renderPage(p) {
  const url = `${SITE}/${p.code}/`;
  const enter = `/${p.code}/?enter`;
  const og = SITE + img(p, 'og', 'jpg');
  const related = p.related.map((c) => PAGES[c]).filter(Boolean);
  const button = esc(p.enter || 'Step inside');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <!-- Google tag (gtag.js) -->
  <script async src="https://www.googletagmanager.com/gtag/js?id=G-XH9FQG8X8F"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());

    gtag('config', 'G-XH9FQG8X8F');
  </script>
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(p.title)}</title>
  <meta name="description" content="${esc(p.description)}" />
  <link rel="canonical" href="${url}" />
  <meta name="robots" content="index,follow,max-image-preview:large" />
  <meta name="theme-color" content="#e9eef2" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="VRtor" />
  <meta property="og:url" content="${url}" />
  <meta property="og:title" content="${esc(p.title)}" />
  <meta property="og:description" content="${esc(p.description)}" />
  <meta property="og:image" content="${og}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="${esc(p.heroAlt)}" />
  <meta property="og:locale" content="en_US" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${esc(p.title)}" />
  <meta name="twitter:description" content="${esc(p.description)}" />
  <meta name="twitter:image" content="${og}" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png" />
  <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
  <link rel="manifest" href="/site.webmanifest" />
  <script type="application/ld+json">${jsonLd(p)}</script>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:wght@400;700&family=JetBrains+Mono:wght@400;600&family=Unbounded:wght@500;700&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="/styles.css" />
  <link rel="stylesheet" href="/page.css" />
</head>
<body class="subject">
  <a class="skip" href="#main">Skip to content</a>

  <header class="top">
    <a class="wordmark" href="/" aria-label="VRtor home">VRtor<span aria-hidden="true">.io</span></a>
    <nav aria-label="Primary">
      <a href="/#subjects">All places</a>
      <a href="#headset">In a headset</a>
    </nav>
  </header>

  <main id="main">
    <section class="s-hero" aria-labelledby="s-title">
      <a class="s-hero-media" href="${enter}" data-enter="hero" tabindex="-1" aria-hidden="true">
        <img src="${img(p, 'hero')}" srcset="${img(p, 'hero-960')} 960w, ${img(p, 'hero')} 1920w" sizes="100vw" width="1920" height="1200" alt="" fetchpriority="high" />
      </a>
      <div class="s-hero-panel">
        <nav class="s-crumbs" aria-label="Breadcrumb"><a href="/">VRtor</a> <span aria-hidden="true">/</span> <span aria-current="page">${esc(p.name)}</span></nav>
        <h1 id="s-title">${esc(p.h1)}</h1>
        <p class="s-lede">${esc(p.lede)}</p>
        <div class="actions">
          <a class="btn primary" href="${enter}" data-enter="button">${button}</a>
          <a class="btn ghost" href="#headset">Open in a headset</a>
        </div>
        <p class="s-small">Free. No app and no account. Works on a computer, a phone or a VR headset.</p>
      </div>
    </section>

    <section class="s-section" aria-labelledby="s-do">
      <h2 id="s-do">What you can do</h2>
      <ul class="s-do">
        ${p.do.map((d) => `<li><h3>${esc(d.title)}</h3><p>${esc(d.text)}</p></li>`).join('\n        ')}
      </ul>
      <div class="s-shots">
        ${p.shots
          .map((s) => `<figure><img src="${img(p, s.file)}" alt="${esc(s.alt)}" width="1200" height="750" loading="lazy" /><figcaption>${esc(s.caption)}</figcaption></figure>`)
          .join('\n        ')}
      </div>
    </section>

    <section class="s-section s-split" aria-labelledby="s-facts">
      <h2 id="s-facts">${esc(p.factsTitle || 'The facts')}</h2>
      <table class="s-facts">
        <tbody>
          ${p.facts.map(([k, v, note]) => `<tr><th scope="row">${esc(k)}</th><td>${esc(v)}${note ? ` <small>${esc(note)}</small>` : ''}</td></tr>`).join('\n          ')}
        </tbody>
      </table>
    </section>

    <section class="s-section s-split" aria-labelledby="s-made">
      <h2 id="s-made">${esc(p.madeTitle || 'How it was made')}</h2>
      <div class="s-prose">
        ${paras(p.made)}
      </div>
    </section>

    <section class="s-section s-split" aria-labelledby="s-faq">
      <h2 id="s-faq">Questions</h2>
      <div class="s-faq">
        ${p.faq.map((f) => `<h3>${esc(f.q)}</h3>\n        <p>${esc(f.a)}</p>`).join('\n        ')}
      </div>
    </section>

    <section id="headset" class="s-section s-headset" aria-labelledby="s-headset">
      <div>
        <h2 id="s-headset">Open it in a headset</h2>
        <p>On a Quest or another VR headset, open the browser and type this address. It goes straight into the 3D. Then press Enter VR.</p>
      </div>
      <code class="s-address"><span>vrtor.io/</span>${p.code}</code>
    </section>

    <section class="s-section" aria-labelledby="s-related">
      <h2 id="s-related">Explore next</h2>
      <ul class="s-related">
        ${related
          .map((r) => `<li><a href="/${r.code}/"><img src="${img(r, 'hero-960')}" alt="" width="960" height="600" loading="lazy" /><strong>${esc(r.name)}</strong><span>${esc(r.tagline)}</span></a></li>`)
          .join('\n        ')}
      </ul>
      <p class="s-all"><a href="/#subjects">See every place</a></p>
    </section>

    <section class="s-section s-sources" aria-labelledby="s-sources">
      <h2 id="s-sources">Sources and credits</h2>
      <ul>
        ${p.sources.map((s) => `<li>${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label)}</a>` : esc(s.label)}${s.note ? `. ${esc(s.note)}` : ''}</li>`).join('\n        ')}
      </ul>
      ${p.note ? `<p>${esc(p.note)}</p>` : ''}
      <p>Last updated <time datetime="${p.updated}">${longDate(p.updated)}</time>.</p>
    </section>
  </main>

  <footer class="foot">
    <a href="/">vrtor.io</a>
    <a href="/assets/CREDITS.md">3D credits</a>
    <span>Built by <a href="https://davidloor.com" target="_blank" rel="noopener">David Loor</a></span>
  </footer>

  <script>
    document.querySelectorAll('[data-enter]').forEach((a) => a.addEventListener('click', () =>
      gtag('event', 'open_place', { place: '${p.code}', from: 'page', transport_type: 'beacon' })));
  </script>
</body>
</html>
`;
}

function longDate(iso) {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
}
