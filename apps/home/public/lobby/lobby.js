const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const note = $('note');
const enter = $('enter');
const tip = 'To return in VR, open the menu and choose All places → 3D lobby.';
let view,
  session,
  places,
  leaving = false;
let granted = false;
navigator.xr?.addEventListener('sessiongranted', () => {
  granted = true;
  if (view && params.has('vr')) enterVR();
});

function refresh() {
  view?.layout();
}

async function visit(index) {
  if (leaving) return;
  leaving = true;
  const href = $('links').children[index].href + (session ? '&vr=1' : '');
  if (session) await session.end().catch(() => {});
  location.assign(href);
}
addEventListener('pageshow', () => {
  leaving = false;
});

async function enterVR() {
  if (session || enter.disabled) return;
  enter.disabled = true;
  try {
    session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['hand-tracking'] });
    session.addEventListener(
      'end',
      () => {
        session = null;
        note.textContent = tip;
        requestAnimationFrame(refresh);
      },
      { once: true },
    );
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
  const list = await fetch('/places.json').then((r) => r.json());
  places = list;
  for (const place of places) {
    const link = document.createElement('a');
    link.textContent = place.name;
    link.href = '/' + place.code + '/?lobby';
    $('links').append(link);
  }
  note.textContent = tip;
  const { createLobby } = await import('./scene.js');
  view = createLobby(document.querySelector('canvas'), places, visit, (name) => {
    note.textContent = name || tip;
  });
  addEventListener('resize', () => {
    if (!session) refresh();
  });
  refresh();
  document.body.classList.add('ready');
  if (granted && params.has('vr')) {
    enter.hidden = false;
    return enterVR();
  }
  enter.hidden = !(await navigator.xr?.isSessionSupported('immersive-vr').catch(() => false));
}
init().catch((err) => {
  console.warn(err);
  note.textContent = places
    ? 'Choose a destination above to open it directly.'
    : 'Lobby unavailable. Choose All places to browse.';
});
