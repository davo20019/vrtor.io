// The headset menu leads to every place. Run: npm test -w @vrtor/xr-shell
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

globalThis.location = { pathname: '/bdy/', search: '', hash: '' };
const { ROOMS, placesCard } = await import('../src/rooms.js');

test('the places in the headset menu are the ones on the home page', () => {
  const home = readFileSync(new URL('../../../apps/home/public/index.html', import.meta.url), 'utf8');
  const listed = [...home.matchAll(/class="place" href="\/([a-z]+)\/"/g)].map((m) => m[1]);
  assert.ok(listed.length >= 34);
  assert.deepEqual(ROOMS.map((r) => r.code).sort(), listed.sort());
});

test('every other place is on one of the pages, on buttons it fits', () => {
  const found = new Set();
  let at = null;
  const card = () => placesCard(null, at, (next) => { at = next; }, () => {});
  for (const { label } of card().choices) {
    at = null;
    card().choices.find((c) => c.label === label).onClick();
    for (let i = 0; i < 5; i++) {
      const page = card();
      assert.ok(page.choices.length <= 10);
      for (const c of page.choices) {
        assert.ok(c.label.length <= 25, c.label);
        found.add(c.label);
      }
      page.actions.find((a) => a.label === 'More')?.onClick();
    }
  }
  assert.equal(found.size, ROOMS.length - 1);
  assert.ok(!found.has('Human body'), 'not the place you are in');
});

test('the headset lobby action exits VR before returning to the same set of portals', async () => {
  const events = [];
  location.assign = href => events.push(href);
  const menu = placesCard({ exit: async () => events.push('exit') }, null);
  await menu.actions.find(a => a.label === '3D lobby').onClick();
  assert.deepEqual(events, ['exit', '/lobby/?from=bdy&vr=1']);
});
