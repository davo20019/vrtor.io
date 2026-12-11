// The page round a subject's 3D on a phone or a computer. The router adds it (apps/home/src/flat.js) for every
// browser but a headset's, so nothing here can reach a headset. It works on the markup all subjects share
// (.card, .bar, .hint, .top) and knows nothing of their scenes:
//   - on a phone the card is a low sheet that opens up, and the buttons are one row, so the place is what you see
//   - a line that says how to move, in touch words
//   - a stick to walk with, wherever the keyboard walks: it presses the same keys
//   - looking round by turning the phone, in subjects that can (they set data-vrtor-turn on <body>, see onPhoneTurn in packages/xr-shell)
//   - every place, one tap away, and the whole screen
const place = document.querySelector('script[data-vrtor-place]')?.dataset.vrtorPlace ?? location.pathname.split('/')[1];
const $ = (sel) => document.querySelector(sel);
const make = (tag, props = {}, ...children) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
};

// Each subject: `sheet: false` keeps its own phone card, `tip` is what to say where its page says nothing to a
// phone, `stick` gives it the walking stick though its hint doesn't mention the keys, `pad` its own controls.
const PLACES = {
  snd: { sheet: false, tip: '' },
  aif: { sheet: false },
  iss: { tip: 'Drag to look · use the buttons to fly' },
  taurus: { tip: 'Drag to look · use the buttons to walk and hop' },
  deep: { stick: true, tip: 'Drag to look · use the stick, or tap the floor, to walk' },
  uni: { stick: true, tip: 'Drag to look · use the stick to fly · tap a star' },
  hole: { tip: 'Drag to look round · pinch to move nearer' },
  hrt: { tip: 'Drag to turn it · pinch to get closer · tap to name a part' },
  jump: { pad: 'sides' },
};
const own = PLACES[place] ?? {};

const touch = matchMedia('(pointer: coarse)').matches;
const root = document.documentElement;
const body = document.body;
const card = $('.card');
const bar = $('.bar');
const hint = $('.hint');
const loading = $('.loading');
const inXr = () => body.classList.contains('in-xr');
const loaded = () => !loading || loading.hidden || getComputedStyle(loading).display === 'none';
const shown = (el) => !!el && !el.hidden && el.getClientRects().length > 0;
body.classList.add('flat', `flat-at-${place}`);
if (touch) body.classList.add('flat-touch');
const sizeUp = () => body.classList.toggle('flat-phone', touch && Math.min(innerWidth, innerHeight) <= 640);
sizeUp();

// ---------------------------------------------------------------- the card: a low sheet on a phone

const sheet = touch && card && own.sheet !== false;
let opened = false;
let more = null;
if (sheet) {
  card.classList.add('flat-sheet');
  more = make('button', { type: 'button', className: 'flat-more' });
  card.append(more);
  const open = (on) => {
    opened = on;
    card.classList.toggle('flat-open', on);
    if (!on) card.scrollTop = 0;
    update();
  };
  more.addEventListener('click', () => open(!opened));
  // Pulling the sheet up opens it; down, from its top, closes it.
  let from = null;
  card.addEventListener('touchstart', (e) => { from = e.target.closest('button, input, a') ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY, top: card.scrollTop }; }, { passive: true });
  card.addEventListener('touchend', (e) => {
    if (!from || !body.classList.contains('flat-phone')) return;
    const dx = e.changedTouches[0].clientX - from.x, dy = e.changedTouches[0].clientY - from.y;
    const tap = Math.hypot(dx, dy) < 8;
    if (!opened && (dy < -30 || (tap && !more.hidden))) open(true);
    else if (opened && from.top <= 0 && dy > 40 && Math.abs(dy) > Math.abs(dx)) open(false);
    from = null;
  }, { passive: true });
}

/** Whether the low sheet leaves words out. */
function hasMore() {
  if (opened) return true;
  const text = card.querySelector('.card-body');
  if (text && text.scrollHeight > text.clientHeight + 4) return true;
  return [...card.children].some((el) => !el.hidden && el !== more && getComputedStyle(el).display === 'none' && el.textContent.trim());
}

// ---------------------------------------------------------------- the buttons: one row

const ROW = '.btn, .hint, .presence-controls, .bar-buttons, .area-status, .vr-cta';
if (touch && bar && [...bar.children].every((el) => el.matches(ROW))) bar.classList.add('flat-row');

// ---------------------------------------------------------------- how to move

/** A page's hint for a mouse and keyboard, in touch words. */
function touchWords(text) {
  if (!text) return '';
  const parts = text.split(text.includes(' · ') ? ' · ' : /, (?=scroll|click|point)/).map((part) => {
    const keys = /WASD|W A S D/i.test(part);
    if (keys) {
      const verb = /\bfly\b/i.test(part) ? 'fly' : 'walk';
      const tap = part.match(/tap (?:on )?the (\w+)/i);
      return tap ? `use the stick, or tap the ${tap[1]}, to ${verb}` : `use the stick to ${verb}`;
    }
    if (/lamp follows|\bSpace\b|for the menu|E, Q|right-drag or/i.test(part) || /^[A-Z] [a-z]+s\b/.test(part)) return '';
    return part
      .replace(/^scroll to zoom in$/i, 'pinch to get closer')
      .replace(/^scroll to/i, 'pinch to').replace(/^right-drag to/i, 'two fingers to')
      .replace(/^point at/i, 'tap').replace(/^click/i, 'tap');
  }).filter(Boolean);
  // Three at most, walking always among them.
  while (parts.length > 3) parts.splice(parts.findLastIndex((part) => !part.includes('stick')), 1);
  return parts.map((part, i) => (i ? part[0].toLowerCase() : part[0].toUpperCase()) + part.slice(1)).join(' · ');
}

const JUMP = [
  [/^Space jumps/, 'Tap Jump when you are ready · drag to look'],
  [/Space pulls/, 'Hold a side to turn · pull by 1,500 m'],
  [/both: slow/, 'Hold a side to turn · hold both to slow down, and flare at about 3 m'],
  [/^Space to jump again/, ''],
];
const tipText = () => {
  const text = hint?.textContent.trim() ?? '';
  if (own.pad === 'sides') return JUMP.find(([re]) => re.test(text))?.[1] ?? text;
  return own.tip ?? touchWords(text);
};
let tip = null, tipSaid = '', tipTimer = 0;
const hideTip = () => tip?.classList.remove('on');
function sayTip() {
  if (!touch || !loaded() || inXr() || shown($('.hero'))) return;
  const text = tipText();
  if (text === tipSaid) return;
  tipSaid = text;
  if (!text) return hideTip();
  if (!tip) body.append((tip = make('p', { className: 'flat-tip', role: 'status' })));
  tip.textContent = text;
  requestAnimationFrame(() => tip.classList.add('on'));
  clearTimeout(tipTimer);
  tipTimer = setTimeout(hideTip, own.pad ? 9000 : 8000);
}

// ---------------------------------------------------------------- the stick, and other touch controls: they press keys

const CODES = { w: 'KeyW', a: 'KeyA', s: 'KeyS', d: 'KeyD', Shift: 'ShiftLeft' };
const canvas = $('#scene') ?? $('canvas');
const held = new Set();
function press(key, on) {
  if (on === held.has(key)) return;
  if (on) held.add(key);
  else held.delete(key);
  (canvas ?? document).dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { key, code: CODES[key] ?? key, bubbles: true, cancelable: true }));
}
const releaseAll = () => [...held].forEach((key) => press(key, false));
addEventListener('blur', releaseAll);
document.addEventListener('visibilitychange', () => document.hidden && releaseAll());

let stick = null;
function makeStick() {
  const knob = make('span', { className: 'flat-knob' });
  stick = make('div', { className: 'flat-stick', hidden: true }, knob);
  stick.setAttribute('role', 'img');
  stick.setAttribute('aria-label', 'Stick: drag it the way you want to go');
  let id = null;
  const move = (e) => {
    const r = stick.getBoundingClientRect(), R = r.width / 2;
    const x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R;
    const l = Math.hypot(x, y), k = l > 1 ? 1 / l : 1;
    knob.style.translate = `${x * k * R * 0.62}px ${y * k * R * 0.62}px`;
    // Eight ways; past the rim, faster where the place can.
    const go = l > 0.25;
    press('w', go && y / l < -0.38);
    press('s', go && y / l > 0.38);
    press('a', go && x / l < -0.38);
    press('d', go && x / l > 0.38);
    press('Shift', l > 1.25);
  };
  const end = (e) => {
    if (e.pointerId !== id) return;
    id = null;
    knob.style.translate = '';
    stick.classList.remove('held');
    releaseAll();
  };
  stick.addEventListener('pointerdown', (e) => {
    if (id !== null) return;
    id = e.pointerId;
    e.preventDefault();
    stick.setPointerCapture(id);
    stick.classList.add('held');
    hideTip();
    move(e);
  });
  stick.addEventListener('pointermove', (e) => e.pointerId === id && move(e));
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) stick.addEventListener(type, end);
  body.append(stick);
}

// The skydive: a hand on each side. Both at once brakes, and flares.
let sides = null;
function makeSides() {
  const side = (key, label, cls) => {
    const b = make('button', { type: 'button', className: `flat-side ${cls}`, textContent: label });
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); press(key, true); hideTip(); });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(type, () => press(key, false));
    return b;
  };
  sides = make('div', { className: 'flat-sides', hidden: true }, side('ArrowLeft', 'Left', 'left'), side('ArrowRight', 'Right', 'right'));
  body.append(sides);
}
if (touch && own.pad === 'sides') makeSides();

const keysWalk = () => own.stick || /WASD|W A S D/i.test(hint?.textContent ?? '');

// ---------------------------------------------------------------- turning the phone to look

let tilting = null; // { yaw, pitch } of the phone's back, the last time it said
const DEG = Math.PI / 180;
function onTilt(e) {
  if (e.alpha === null || e.beta === null || e.gamma === null) return;
  const a = e.alpha * DEG, b = e.beta * DEG, g = e.gamma * DEG;
  // Where the back of the phone points: x east, y north, z up.
  const x0 = -Math.sin(g), y0 = Math.cos(g) * Math.sin(b), z = -Math.cos(g) * Math.cos(b);
  const x = x0 * Math.cos(a) - y0 * Math.sin(a), y = x0 * Math.sin(a) + y0 * Math.cos(a);
  const now = { yaw: Math.atan2(x, y), pitch: Math.asin(Math.max(-1, Math.min(1, z))) };
  const was = tilting;
  tilting = now;
  if (!was || was === true || inXr()) return;
  let yaw = now.yaw - was.yaw;
  yaw -= Math.round(yaw / (2 * Math.PI)) * 2 * Math.PI;
  // Straight up or down the compass spins: only the tilt counts there.
  if (Math.abs(now.pitch) > 1.45) yaw = 0;
  const pitch = now.pitch - was.pitch;
  if (yaw || pitch) dispatchEvent(new CustomEvent('vrtor:turn', { detail: { yaw, pitch } }));
}
async function setTilt(button, on) {
  if (on) {
    try {
      const ask = window.DeviceOrientationEvent?.requestPermission;
      if (ask && (await ask.call(DeviceOrientationEvent)) !== 'granted') return;
    } catch { return; }
    tilting = true;
    addEventListener('deviceorientation', onTilt);
  } else {
    removeEventListener('deviceorientation', onTilt);
    tilting = null;
  }
  button.setAttribute('aria-pressed', String(on));
  body.classList.toggle('flat-tilting', on);
}

// ---------------------------------------------------------------- the tools beside the name

const icon = (path) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
function tool(label, path, run) {
  const b = make('button', { type: 'button', className: 'flat-tool', title: label, innerHTML: icon(path) });
  b.setAttribute('aria-label', label);
  b.addEventListener('click', () => run(b));
  return b;
}
const tools = make('span', { className: 'flat-tools' });
tools.append(tool('All places', '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>', openPlaces));
let tiltButton = null;
if (touch && 'DeviceOrientationEvent' in window) {
  tiltButton = tool('Look around by turning your phone', '<rect x="8" y="5" width="8" height="14" rx="1.5"/><path d="M4 9a9 9 0 0 0 0 6M20 9a9 9 0 0 1 0 6"/>', (b) => setTilt(b, b.getAttribute('aria-pressed') !== 'true'));
  tiltButton.setAttribute('aria-pressed', 'false');
  tools.append(tiltButton);
}
// (An iPhone's browser can't give a page the whole screen.)
if (document.fullscreenEnabled) {
  const b = tool('Whole screen', '<path d="M8 4H4v4M16 4h4v4M8 20H4v-4M16 20h4v-4"/>', () => (document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen()).catch(() => {}));
  document.addEventListener('fullscreenchange', () => {
    const on = !!document.fullscreenElement;
    b.title = on ? 'Leave the whole screen' : 'Whole screen';
    b.setAttribute('aria-label', b.title);
    b.setAttribute('aria-pressed', String(on));
  });
  tools.append(b);
}
const brand = $('.top .brand') ?? $('.top a');
if (brand) brand.after(tools);

// ---------------------------------------------------------------- all places

let dialog = null;
async function openPlaces() {
  if (!dialog) {
    const grid = make('div', { className: 'flat-grid' });
    const close = make('button', { type: 'button', className: 'flat-close', textContent: '×' });
    close.setAttribute('aria-label', 'Close');
    dialog = make('dialog', { className: 'flat-places' },
      make('header', {}, make('h2', { textContent: 'Where to next?' }), make('a', { href: '/', textContent: 'VRtor home' }), close), grid);
    dialog.setAttribute('aria-label', 'All places');
    close.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (e) => e.target === dialog && dialog.close());
    // The scenes listen for keys too.
    dialog.addEventListener('keydown', (e) => e.stopPropagation());
    body.append(dialog);
    try {
      const list = await (await fetch('/places.json')).json();
      const next = list.find((p) => p.code === place)?.related ?? [];
      const rank = (p) => (next.includes(p.code) ? next.indexOf(p.code) : next.length);
      grid.append(...list.filter((p) => p.code !== place).sort((a, b) => rank(a) - rank(b)).map((p) => {
        const a = make('a', { href: `/${p.code}/?enter` }, make('img', { src: `/assets/pages/${p.code}/hero-960.webp`, alt: '', loading: 'lazy', width: 960, height: 600 }), make('strong', { textContent: p.name }), make('span', { textContent: p.tagline }));
        a.addEventListener('click', () => window.gtag?.('event', 'open_place', { place: p.code, from: 'place', transport_type: 'beacon' }));
        return a;
      }));
    } catch {
      grid.append(make('a', { href: '/' }, make('strong', { textContent: 'See every place on the home page' })));
    }
  }
  releaseAll();
  if (!dialog.open) dialog.showModal();
}

// ---------------------------------------------------------------- keeping it all in step

let queued = false;
function update() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    sizeUp();
    const vr = inXr();
    const barTop = shown(bar) ? innerHeight - bar.getBoundingClientRect().top : 12;
    root.style.setProperty('--flat-bar', `${Math.max(0, Math.round(barTop))}px`);
    let top = barTop;
    if (sheet && shown(card)) {
      const hide = !hasMore();
      if (more.hidden !== hide) more.hidden = hide;
      const label = opened ? 'Less' : 'More';
      if (more.textContent !== label) {
        more.textContent = label;
        more.setAttribute('aria-expanded', String(opened));
      }
    } else if (opened && card?.hidden) {
      opened = false;
      card.classList.remove('flat-open');
    }
    body.classList.toggle('flat-reading', opened && shown(card) && body.classList.contains('flat-phone'));
    if (shown(card) && body.classList.contains('flat-phone') && innerHeight > innerWidth) top = innerHeight - card.getBoundingClientRect().top;
    root.style.setProperty('--flat-bottom', `${Math.max(0, Math.round(top))}px`);
    if (touch) {
      const walk = !vr && loaded() && keysWalk() && top < innerHeight * 0.55;
      if (walk && !stick) makeStick();
      if (stick && stick.hidden === walk) {
        stick.hidden = !walk;
        if (!walk) releaseAll();
      }
      body.classList.toggle('flat-sticks', walk);
      if (sides) {
        sides.hidden = vr || !/turn|toggle/.test(hint?.textContent ?? '');
        if (sides.hidden) releaseAll();
      }
      if (tiltButton) tiltButton.hidden = !('vrtorTurn' in body.dataset);
    }
    sayTip();
  });
}
const watch = new MutationObserver(update);
for (const el of [card, hint, loading]) if (el) watch.observe(el, { attributes: true, attributeFilter: ['hidden', 'class'], childList: true, characterData: true, subtree: true });
watch.observe(body, { attributes: true, attributeFilter: ['class', 'data-vrtor-turn'] });
const sizes = new ResizeObserver(update);
for (const el of [card, bar]) if (el) sizes.observe(el);
addEventListener('resize', update);
let downAt = null;
canvas?.addEventListener('pointerdown', (e) => { downAt = { x: e.clientX, y: e.clientY }; }, { passive: true });
canvas?.addEventListener('pointermove', (e) => { if (downAt && e.buttons && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 40) hideTip(); }, { passive: true });
update();
