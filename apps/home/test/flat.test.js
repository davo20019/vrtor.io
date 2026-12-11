// The phone and computer layer reaches phones and computers, and never a headset. Run: npm test -w @vrtor/home
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { placesResponse, wantsFlat } from '../src/flat.js';
import { PAGES } from '../src/pages/index.js';

const UA = {
  quest: 'Mozilla/5.0 (X11; Linux x86_64; Quest 3) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/36.0 Chrome/132.0.0.0 VR Safari/537.36',
  questMobile: 'Mozilla/5.0 (Linux; Android 12; Quest 3) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/36.0 Chrome/132.0.0.0 Mobile VR Safari/537.36',
  pico: 'Mozilla/5.0 (X11; Linux x86_64; PICO 4) AppleWebKit/537.36 (KHTML, like Gecko) PicoBrowser/3.3 Chrome/105.0 VR Safari/537.36',
  wolvic: 'Mozilla/5.0 (Android 10; Mobile VR; rv:121.0) Gecko/121.0 Firefox/121.0 Wolvic/1.5',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36',
};
const wants = (ua, path, init = {}) => {
  const url = new URL(path, 'https://vrtor.io');
  return wantsFlat(new Request(url, { ...init, headers: { 'User-Agent': UA[ua] } }), url, url.pathname.split('/')[1]);
};

test('a headset never gets it', () => {
  for (const ua of ['quest', 'questMobile', 'pico', 'wolvic']) for (const code of Object.keys(PAGES)) for (const q of ['', '?enter', '?vr=1']) {
    assert.equal(wants(ua, `/${code}/${q}`), false, `${ua} /${code}/${q}`);
  }
});

test('phones and computers get it, on the 3D page only', () => {
  for (const ua of ['iphone', 'android', 'mac']) {
    assert.equal(wants(ua, '/mona/?enter'), true, ua);
    assert.equal(wants(ua, '/mona/assets/index-abc.js'), false);
    assert.equal(wants(ua, '/mona/?enter', { method: 'HEAD' }), false);
    assert.equal(wants(ua, '/'), false);
  }
});

test('all places: each has its picture', async () => {
  const list = await placesResponse().json();
  assert.equal(list.length, Object.keys(PAGES).length);
  for (const p of list) assert.ok(p.name && p.tagline && existsSync(new URL(`../public/assets/pages/${p.code}/hero-960.webp`, import.meta.url)), p.code);
});
