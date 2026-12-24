// Changing rooms from the headset. Each room is its own page, and a page can't take its VR
// session along to the next one, so picking a room in the headset leaves VR and opens that
// room with `?vr=1`. There, the Enter VR button reads "Continue in VR": one press and the
// visitor is back in the headset. A browser that hands the session over on navigation
// (WebXR's `sessiongranted`, behind a flag on Quest) goes straight back in.

/** The kinds of place, as on the home page (shorter, to fit a button). */
const GROUPS = {
  far: 'Too far away',
  art: 'Art, up close',
  inside: 'Small, or hidden inside',
  gone: 'Long gone, or off Earth',
  risky: 'Too risky or expensive',
  home: 'Closer to home',
};

/** Every place listed on the home page (test/rooms.test.js checks it), in its order. */
export const ROOMS = [
  { code: 'wall', name: 'Great Wall', group: 'far' },
  { code: 'giza', name: 'Great Pyramid', group: 'far' },
  { code: 'mpc', name: 'Machu Picchu', group: 'far' },
  { code: 'taj', name: 'Taj Mahal', group: 'far' },
  { code: 'lombard', name: 'Lombard Street', group: 'far' },
  { code: 'ecl', name: 'Total eclipse', group: 'far' },
  { code: 'deep', name: 'Deep sea', group: 'far' },
  { code: 'gal', name: 'Galápagos', group: 'far' },
  { code: 'sistine', name: 'Sistine Chapel', group: 'art' },
  { code: 'cena', name: 'The Last Supper', group: 'art' },
  { code: 'mona', name: 'Mona Lisa', group: 'art' },
  { code: 'david', name: 'Michelangelo’s David', group: 'art' },
  { code: 'qin', name: 'Terracotta Army', group: 'art' },
  { code: 'starry', name: 'The Starry Night', group: 'art' },
  { code: 'pearl', name: 'Girl with a Pearl Earring', group: 'art' },
  { code: 'scream', name: 'The Scream', group: 'art' },
  { code: 'bosch', name: 'Earthly Delights', group: 'art' },
  { code: 'wave', name: 'The Great Wave', group: 'art' },
  { code: 'bayeux', name: 'Bayeux Tapestry', group: 'art' },
  { code: 'sacre', name: 'Coronation of Napoleon', group: 'art' },
  { code: 'saturn', name: 'Goya’s Saturn', group: 'art' },
  { code: 'bdy', name: 'Human body', group: 'inside' },
  { code: 'hrt', name: 'The heart', group: 'inside' },
  { code: 'cel', name: 'The cell', group: 'inside' },
  { code: 'orca', name: 'Orca', group: 'inside' },
  { code: 'iss', name: 'Spacewalk', group: 'gone' },
  { code: 'rms', name: 'Titanic', group: 'gone' },
  { code: 'moon', name: 'Around the Moon', group: 'gone' },
  { code: 'hole', name: 'Black hole', group: 'gone' },
  { code: 'sol', name: 'Solar System', group: 'gone' },
  { code: 'apo', name: 'Apollo 11', group: 'gone' },
  { code: 'fly', name: 'Wright Flyer', group: 'gone' },
  { code: 'spc', name: 'Mars', group: 'gone' },
  { code: 'uni', name: 'The universe', group: 'gone' },
  { code: 'dino', name: 'Dinosaurs', group: 'gone' },
  { code: 'taurus', name: 'Apollo 17', group: 'gone' },
  { code: 'pomp', name: 'Pompeii', group: 'gone' },
  { code: 'teno', name: 'Tenochtitlan', group: 'gone' },
  { code: 'tut', name: 'Tutankhamun\'s tomb', group: 'gone' },
  { code: 'nine', name: 'The first Ninth', group: 'gone' },
  { code: 'galilee', name: 'Sea of Galilee storm', group: 'gone' },
  { code: 'jerusalem', name: 'Jerusalem, last week', group: 'gone' },
  { code: 'jump', name: 'Parachute', group: 'risky' },
  { code: 'soar', name: 'Fly like a bird', group: 'risky' },
  { code: 'cyb', name: 'Cybertruck', group: 'risky' },
  { code: 'rds', name: 'Roadster', group: 'risky' },
  { code: 'peak', name: 'Everest', group: 'risky' },
  { code: 'aif', name: 'AI foundations', group: 'home' },
  { code: 'snd', name: 'Sound Lab', group: 'home' },
];

let granted = false;
let onGranted = null;
navigator.xr?.addEventListener?.('sessiongranted', () => {
  granted = true;
  onGranted?.();
});

async function leave(rig, href) {
  try {
    await rig?.exit();
  } catch {
    // Leaving anyway: the page change ends the session.
  }
  location.assign(href);
}

/** This page's place: vrtor.io/<code>/. */
const here = () => location.pathname.split('/')[1];
const lobby = () => '/lobby/?from=' + encodeURIComponent(here());

// Keep the return route available even during loading and after leaving immersive mode.
if (typeof document !== 'undefined' && new URLSearchParams(location.search).has('lobby')) {
  const brand = document.querySelector('a.brand');
  if (brand) {
    brand.href = lobby();
    brand.textContent = '← 3D lobby';
    brand.style.minHeight = '48px';
    brand.style.display = 'inline-flex';
    brand.style.alignItems = 'center';
  }
}
/** Places on one page of a group: five rows of two. */
const PER_PAGE = 10;

/**
 * The headset card's pages of places to go: the kinds first, then the places of one kind (`at`: { group, page }, or null
 * for the kinds). `go(at)` shows another of these pages and `onBack` returns to the place's own card.
 */
export function placesCard(rig, at, go, onBack) {
  const button = (label, onClick, primary = false) => ({ label, onClick, primary });
  const others = ROOMS.filter((r) => r.code !== here());
  if (!at) {
    return {
      kicker: 'All places',
      title: 'Where to next?',
      body: 'VR pauses briefly while the next place loads.',
      choices: Object.entries(GROUPS).map(([group, name]) => button(name, () => go({ group, page: 0 }))),
      actions: [button('3D lobby', () => leave(rig, lobby() + '&vr=1')), button('VRtor home', () => leave(rig, '/')), button('Back', onBack, true)],
    };
  }
  const list = others.filter((r) => r.group === at.group);
  const pages = Math.ceil(list.length / PER_PAGE);
  const start = at.page * PER_PAGE;
  return {
    kicker: 'All places',
    title: GROUPS[at.group],
    body: pages > 1 ? `Page ${at.page + 1} of ${pages}` : '',
    choices: list.slice(start, start + PER_PAGE).map((r) => button(r.name, () => leave(rig, `/${r.code}/?vr=1${new URLSearchParams(location.search).has('lobby') ? '&lobby' : ''}`))),
    actions: [
      ...(pages > 1 ? [button('More', () => go({ ...at, page: (at.page + 1) % pages }))] : []),
      button('Back', () => go(null), true),
    ],
  };
}

/**
 * Call once, when the room is ready (`rig` null if VR isn't available). Arriving from another
 * room's headset, `ctaButton` reads "Continue in VR"; the `?vr=1` comes off the address so a
 * reload or a shared link doesn't carry it.
 */
export function continueInVr(rig, ctaButton) {
  const params = new URLSearchParams(location.search);
  const arrived = params.has('vr');
  if (arrived) {
    params.delete('vr');
    const query = params.toString();
    history.replaceState(history.state, '', `${location.pathname}${query ? `?${query}` : ''}${location.hash}`);
  }
  if (!rig) return;
  if (arrived && ctaButton) {
    const strong = ctaButton.querySelector('strong');
    const small = ctaButton.querySelector('small');
    if (strong) strong.textContent = 'Continue in VR';
    if (small) small.textContent = 'Step back into the headset';
  }
  const enter = () => rig.enter().catch((err) => console.warn('[xr] could not continue in VR', err));
  if (granted) enter();
  else onGranted = enter;
}
