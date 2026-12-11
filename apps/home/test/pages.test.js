// The subjects' pages are complete: every subject listed on the home page has one, and each has what
// search engines, link previews and readers need. Run: npm test -w @vrtor/home
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { HEADSET } from '../src/flat.js';
import { PAGES } from '../src/pages/index.js';
import { SUBJECTS } from '../src/subjects.js';
import { pageResponse, renderPage, sitemapResponse, wantsPage } from '../src/page.js';

const pub = (path) => new URL(`../public${path}`, import.meta.url);
const pages = Object.values(PAGES);
const strings = (v) => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : []);

test('every subject on the home page has its own page', () => {
  const home = readFileSync(pub('/index.html'), 'utf8');
  const listed = new Set([...home.matchAll(/class="place" href="\/([a-z]+)\/"/g)].map((m) => m[1]));
  assert.ok(listed.size >= 23);
  for (const code of listed) assert.ok(PAGES[code], `no page for /${code}/: add apps/home/src/pages/${code}.js (docs/adding-a-subject.md)`);
});

// Card images are cached for a day under their URL, so a new picture needs a new URL: ?v= is the start of
// its SHA-256. After replacing a card image, set its ?v= to what this test asks for.
test('every card image on the home page is addressed by its content', () => {
  const home = readFileSync(pub('/index.html'), 'utf8');
  const cards = [...home.matchAll(/src="\/assets\/cards\/([^"?]+)(?:\?v=([^"]*))?"/g)];
  assert.ok(cards.length >= 23);
  for (const [, file, v] of cards) {
    const want = createHash('sha256').update(readFileSync(pub(`/assets/cards/${file}`))).digest('hex').slice(0, 8);
    assert.equal(v, want, `/assets/cards/${file} needs ?v=${want}`);
  }
});

for (const p of pages) {
  test(`/${p.code}/`, () => {
    assert.equal(SUBJECTS[p.code]?.code, p.code, 'its code is in subjects.js');
    assert.ok(p.title.length >= 30 && p.title.length <= 65 && p.title.endsWith('| VRtor'), `title: ${p.title.length} characters, "${p.title}"`);
    assert.ok(p.description.length >= 90 && p.description.length <= 160, `description: ${p.description.length} characters`);
    assert.ok(p.h1 && p.h1.length <= 60, `h1: ${p.h1?.length}`);
    const words = p.lede.split(/\s+/).length;
    assert.ok(words >= 30 && words <= 65, `lede: ${words} words`);
    assert.ok(p.name && p.tagline && p.tagline.length <= 70 && p.heroAlt && p.resourceType && p.about?.name);
    assert.match(p.updated, /^\d{4}-\d\d-\d\d$/);
    assert.ok(p.do.length >= 4 && p.do.length <= 6, 'what you can do: 4 to 6');
    assert.ok(p.facts.length >= 5 && p.facts.length <= 9, 'facts: 5 to 9');
    assert.ok(p.made.length >= 2 && p.made.length <= 4, 'how it was made: 2 to 4 paragraphs');
    assert.ok(p.faq.length >= 4 && p.faq.length <= 6 && p.faq.every((f) => f.q.endsWith('?')), 'questions: 4 to 6');
    assert.ok(p.sources.length >= 1 && p.sources.every((s) => !s.url || s.url.startsWith('https://')));
    assert.ok(p.teaches.length >= 2);
    assert.equal(p.related.length, 3, 'three related subjects');
    for (const r of p.related) assert.ok(PAGES[r] && r !== p.code, `related: ${r}`);
    for (const s of strings(p)) assert.doesNotMatch(s, /—|\s–\s/, `dash used as punctuation: ${s}`);
    assert.ok(p.shots.length >= 2 && p.shots.length <= 4, 'pictures: 2 to 4');
    for (const f of ['hero.webp', 'hero-960.webp', 'og.jpg', ...p.shots.map((s) => `${s.file}.webp`)]) {
      assert.ok(existsSync(pub(`/assets/pages/${p.code}/${f}`)), `missing public/assets/pages/${p.code}/${f}`);
    }
    for (const s of p.shots) assert.ok(s.alt && s.caption);
    const html = renderPage(p);
    assert.equal(html.match(/<h1[ >]/g).length, 1);
    assert.doesNotMatch(html, /undefined|\[object/);
    JSON.parse(html.match(/ld\+json">(.*?)<\/script>/)[1]);
  });
}

test('titles, descriptions and headings are each their own', () => {
  for (const k of ['title', 'description', 'h1']) assert.equal(new Set(pages.map((p) => p[k])).size, pages.length, k);
});

test('the headset catalog and destination routes recognize the same browsers', () => {
  const home = readFileSync(pub('/index.html'), 'utf8');
  assert.ok(home.includes(HEADSET.toString() + '.test(navigator.userAgent)'));
  assert.equal(HEADSET.test('python-requests/2.32'), false);
  const groups = [...home.matchAll(/class="group" aria-labelledby="([^"]+)"/g)].map(m => m[1]);
  const filters = [...home.matchAll(/data-group="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(filters, ['all', ...groups]);
});

test('who gets the page, and who goes straight into the 3D', () => {
  const ask = (path, ua = 'Mozilla/5.0 (Macintosh) Chrome/143', method = 'GET') =>
    wantsPage(new Request(`https://vrtor.io${path}`, { method, headers: { 'User-Agent': ua } }), new URL(`https://vrtor.io${path}`), 'giza');
  assert.equal(ask('/giza/'), true);
  assert.equal(ask('/giza'), true);
  assert.equal(ask('/giza/', 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'), true);
  assert.equal(ask('/giza/?utm_source=x&fbclid=1'), true);
  assert.equal(ask('/giza/?enter'), false);
  assert.equal(ask('/giza/?vr=1'), false);
  assert.equal(ask('/giza/?xrdebug&utm_source=x'), false);
  assert.equal(ask('/giza/assets/index.js'), false);
  assert.equal(ask('/giza/', 'Mozilla/5.0 (X11; Linux x86_64; Quest 3) OculusBrowser/41.0 Chrome/140 VR Safari/537.36'), false);
  for (const ua of ['Android XR', 'Mobile VR', 'PicoBrowser', 'Wolvic']) {
    assert.equal(ask('/giza/', ua), false, ua);
  }
  assert.equal(ask('/giza/', undefined, 'POST'), false);
});

test('one address per page', () => {
  const res = pageResponse(new URL('https://vrtor.io/giza?utm_source=x'), 'giza');
  assert.equal(res.status, 301);
  assert.equal(res.headers.get('Location'), 'https://vrtor.io/giza/?utm_source=x');
});

test('the sitemap lists home and every page', async () => {
  const xml = await sitemapResponse().text();
  assert.equal(xml.match(/<loc>/g).length, pages.length + 1);
  for (const p of pages) assert.ok(xml.includes(`<loc>https://vrtor.io/${p.code}/</loc>`));
});
