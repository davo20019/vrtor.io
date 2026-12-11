const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const note = $('note');
const enter = $('enter');
const tip = 'To return in VR, open the menu and choose All places → 3D lobby.';
let view, session, places, start = 0, size;
let granted = false;
navigator.xr?.addEventListener('sessiongranted', () => {
  granted = true;
  if (view && params.has('vr')) enterVR();
});

function refresh() {
  size = session || innerWidth >= innerHeight * 1.15 ? 3 : 1;
  start -= start % size;
  const group = places.slice(start, start + size);
  const count = (1 + start / size) + ' / ' + Math.ceil(places.length / size);
  $('count').textContent = count;
  const links = group.map(place => {
    const link = document.createElement('a');
    link.textContent = place.name;
    link.href = '/' + place.code + '/?lobby' + (session ? '&vr=1' : '');
    return link;
  });
  $('links').replaceChildren(...links);
  view?.show(group, count, async index => {
    const href = links[index].href;
    if (session) await session.end().catch(() => {});
    location.assign(href);
  });
}

function turn(step) {
  if (!places) return;
  start += step * size;
  if (start < 0) start = places.length - 1;
  if (start >= places.length) start = 0;
  history.replaceState({ start }, '');
  refresh();
}
$('next').onclick = () => turn(1);
$('prev').onclick = () => turn(-1);
addEventListener('keydown', e => {
  if (e.key === 'ArrowLeft') turn(-1);
  if (e.key === 'ArrowRight') turn(1);
});

async function enterVR() {
  if (session || enter.disabled) return;
  enter.disabled = true;
  try {
    session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['hand-tracking'] });
    session.addEventListener('end', () => {
      session = null;
      note.textContent = tip;
      requestAnimationFrame(refresh);
    }, { once: true });
    await view.xr.setSession(session);
    refresh();
  } catch {
    await session?.end().catch(() => {});
    note.textContent = 'VR could not start. Try again or choose a portal here.';
    enter.hidden = false;
  } finally {
    enter.disabled = false;
  }
}
enter.onclick = enterVR;
if (params.has('vr')) enter.textContent = 'Continue in VR';

async function init() {
  const list = await fetch('/places.json').then(r => r.json());
  const featured = ['wall', 'iss', 'mona'];
  places = [...featured.map(code => list.find(p => p.code === code)), ...list.filter(p => !featured.includes(p.code))].filter(Boolean);
  const from = places.findIndex(p => p.code === params.get('from'));
  start = history.state?.start ?? Math.max(0, from);
  refresh();
  note.textContent = tip;
  addEventListener('resize', () => { if (!session) refresh(); });
  const { createLobby } = await import('./scene.js');
  view = createLobby(document.querySelector('canvas'), turn);
  refresh();
  document.body.classList.add('ready');
  if (granted && params.has('vr')) {
    enter.hidden = false;
    return enterVR();
  }
  enter.hidden = !(await navigator.xr?.isSessionSupported('immersive-vr').catch(() => false));
}
init().catch(err => {
  console.warn(err);
  note.textContent = places ? 'Choose a destination above to open it directly.' : 'Lobby unavailable. Choose All places to browse.';
});
