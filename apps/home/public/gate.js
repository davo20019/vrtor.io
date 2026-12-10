// The gate on the home page. Your room is the pale grey; the blue grid is the boundary a headset draws
// at its edge; the gate opens in it, onto one of the places. What you see through it is a picture taken
// in that place (assets/gate/<code>.webp, 2000x1250), set at a distance behind the opening, so it shifts as you
// move like a view through a doorway. Stepping inside walks the camera through, then opens the place.
import * as THREE from 'three';

const hero = document.querySelector('.hero');
const canvas = document.querySelector('.gate-canvas');
const still = document.querySelector('.gate-still img');
const enters = [...document.querySelectorAll('[data-enter]')];
const button = document.querySelector('.step-in');
const chips = [...document.querySelectorAll('[data-gate]')];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const src = (code) => `/assets/gate/${code}.webp`;

// ---- which place the gate leads to (works without the 3D too)

let place = chips[0].dataset.gate;
let show3d = () => {}; // set once the scene is up
function choose(code) {
  if (code === place) return;
  place = code;
  const chip = chips.find((c) => c.dataset.gate === code);
  chips.forEach((c) => c.setAttribute('aria-pressed', String(c === chip)));
  enters.forEach((a) => { a.href = `/${code}/?enter`; });
  button.setAttribute('aria-label', `Step inside: ${chip.dataset.name}`);
  if (!hero.classList.contains('is-ready')) still.src = src(code);
  show3d(code);
}

// It leads to each place once, then rests on the first. Choosing one, or reaching for the button, stops it.
let tour = 0, timer = 0;
const stopTour = () => { clearInterval(timer); timer = 0; };
function startTour() {
  if (calm) return;
  timer = setInterval(() => {
    if (document.hidden || scrollY > innerHeight * 0.6) return;
    tour += 1;
    choose(chips[tour % chips.length].dataset.gate);
    if (tour === chips.length) stopTour();
  }, 6000);
}
chips.forEach((c) => c.addEventListener('click', () => { stopTour(); choose(c.dataset.gate); }));
enters.forEach((a) => ['pointerenter', 'pointerdown', 'focus'].forEach((e) => a.addEventListener(e, stopTour)));

// ---- the scene

const W = 3.4, H = 4.4, JAMB = 0.36, DEPTH = 0.8; // the gate, in metres
const FAR = 11.5; // how far behind the gate the picture stands
const PIC = { w: 21, h: 13.125, y: 2.5 }; // big enough to fill the opening all the way in
const ROOM = new THREE.Color('#e9eef2'), INK = new THREE.Color('#0f1b2d'), BLUE = new THREE.Color('#3d5afe');

let renderer;
// A headset's browser keeps the still picture, so its power goes to the place itself.
if (!document.documentElement.classList.contains('headset')) try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); } catch { /* the still picture stays */ }
if (renderer) build();
else startTour();

function build() {
  THREE.ColorManagement.enabled = false;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // colours as written, like the CSS round it
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;
  [['#e9eef2', ROOM], ['#0f1b2d', INK], ['#3d5afe', BLUE]].forEach(([hex, c]) => c.setHex(parseInt(hex.slice(1), 16), THREE.LinearSRGBColorSpace));

  const scene = new THREE.Scene();
  scene.background = ROOM;
  const camera = new THREE.PerspectiveCamera(36, 1, 0.05, 80);

  const blank = new THREE.DataTexture(new Uint8Array([200, 210, 220, 255]), 1, 1); blank.needsUpdate = true;
  const uniforms = { a: { value: blank }, b: { value: blank }, mixed: { value: 0 }, pic: { value: new THREE.Vector4(PIC.w, PIC.h, PIC.y, FAR) }, room: { value: ROOM }, blue: { value: BLUE } };
  const lookup = /* glsl */`
    uniform sampler2D a, b; uniform float mixed; uniform vec4 pic; varying vec3 at;
    vec3 place(vec2 uv) { uv = clamp(uv, 0.002, 0.998); return mix(texture2D(a, uv).rgb, texture2D(b, uv).rgb, mixed); }
    vec3 glow(vec2 uv, float lod) { return mix(textureLod(a, uv, lod).rgb, textureLod(b, uv, lod).rgb, mixed); } // its light, with no detail
    // where the line from 'eye' through 'p' meets the picture
    vec2 through(vec3 eye, vec3 p) { vec3 d = p - eye; vec3 q = eye + d * ((-pic.w - eye.z) / d.z); return vec2(q.x / pic.x + 0.5, (q.y - pic.z) / pic.y + 0.5); }`;
  const vert = 'varying vec3 at; void main() { vec4 w = modelMatrix * vec4(position, 1.0); at = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
  const shader = (fragmentShader, extra = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: vert, fragmentShader: lookup + fragmentShader, ...extra });

  // The view through it
  const view = new THREE.Mesh(new THREE.PlaneGeometry(W, H), shader('void main() { gl_FragColor = vec4(place(through(cameraPosition, at)), 1.0); }'));
  view.position.set(0, H / 2, -DEPTH);
  scene.add(view);

  // The thickness of the gate, lit by the place behind it
  const reveal = new THREE.Mesh(new THREE.BoxGeometry(W - 0.07, H - 0.035, DEPTH), shader(`uniform vec3 room;
    void main() { float k = smoothstep(0.0, -${DEPTH.toFixed(2)}, at.z);
      vec2 uv = vec2(0.5 + at.x / ${W.toFixed(1)} * 0.4, (at.y - 0.2) / ${H.toFixed(1)});
      gl_FragColor = vec4(mix(vec3(0.07, 0.11, 0.18), glow(uv, 8.0), 0.35 + 0.6 * k), 1.0); }`, { side: THREE.BackSide }));
  reveal.position.set(0, H / 2 - 0.0175, -DEPTH / 2);
  reveal.geometry.groups.length = 0; // the two ends stay open:
  [0, 1, 2, 3].forEach((i) => reveal.geometry.addGroup(i * 6, 6, 0));
  reveal.material = [reveal.material];
  scene.add(reveal);

  // The gate
  const posts = new THREE.Shape();
  posts.moveTo(-W / 2 - JAMB, 0).lineTo(-W / 2, 0).lineTo(-W / 2, H).lineTo(W / 2, H).lineTo(W / 2, 0).lineTo(W / 2 + JAMB, 0).lineTo(W / 2 + JAMB, H + JAMB).lineTo(-W / 2 - JAMB, H + JAMB).closePath();
  const surround = new THREE.Mesh(new THREE.ExtrudeGeometry(posts, { depth: DEPTH, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelOffset: -0.025, bevelSegments: 3 }), new THREE.MeshStandardMaterial({ color: INK, roughness: 0.55 }));
  surround.position.set(0, -0.03, -DEPTH); // its bevelled foot just under the floor
  surround.castShadow = true;
  scene.add(surround);

  // The boundary: the grid a headset shows when you reach the edge of your room, strongest by the gate
  const boundary = new THREE.Mesh(new THREE.PlaneGeometry(44, 9), shader(`uniform vec3 blue;
    float lines(vec2 p) { vec2 g = abs(fract(p - 0.5) - 0.5) / fwidth(p); return 1.0 - min(min(g.x, g.y), 1.0); }
    void main() {
      float d = length(vec2(max(abs(at.x) - ${(W / 2 + JAMB).toFixed(2)}, 0.0), max(at.y - ${(H + JAMB).toFixed(2)}, 0.0)));
      if (d <= 0.0) discard; // the gate is where it opens
      float near = exp(-d * 0.62);
      gl_FragColor = vec4(blue, (lines(at.xy / 0.55) * 0.55 + 0.05) * near); }`, { transparent: true, depthWrite: false }));
  boundary.position.set(0, 4.5, -0.02);
  scene.add(boundary);

  // The floor: the gate's shadow, and the place's light falling through onto it
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 24), new THREE.ShadowMaterial({ color: INK, opacity: 0.2 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = 12; // only on this side of the boundary
  floor.receiveShadow = true;
  scene.add(floor);
  const spill = new THREE.Mesh(new THREE.PlaneGeometry(14, 7), shader(`
    void main() {
      float spread = ${(W / 2).toFixed(2)} + at.z * 0.22;
      float side = 1.0 - smoothstep(spread - 0.1 - at.z * 0.16, spread + at.z * 0.2, abs(at.x));
      float fall = exp(-at.z * 0.62);
      vec2 uv = vec2(0.5 + at.x / spread * 0.2, 0.12 + at.z * 0.1);
      gl_FragColor = vec4(glow(uv, 7.5), side * fall * 0.8); }`, { transparent: true, depthWrite: false }));
  spill.rotation.x = -Math.PI / 2;
  spill.position.set(0, 0.004, 3.5);
  spill.renderOrder = 1;
  scene.add(spill);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x9fb0c4, 4));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(-1.6, 9, -6); // behind the gate, so its shadow falls into the room
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 9, bottom: -9, near: 1, far: 32 });
  sun.shadow.radius = 9; sun.shadow.blurSamples = 16; sun.shadow.bias = -0.0005;
  scene.add(sun);

  // ---- pictures

  const loader = new THREE.TextureLoader();
  const pictures = new Map();
  const picture = (code) => {
    if (!pictures.has(code)) pictures.set(code, loader.loadAsync(src(code)).then((t) => {
      t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4;
      renderer.initTexture(t);
      return t;
    }));
    return pictures.get(code);
  };
  let fading = null;
  show3d = async (code) => {
    const t = await picture(code).catch(() => null);
    if (!t || code !== place) return;
    uniforms.a.value = uniforms.mixed.value > 0.5 ? uniforms.b.value : uniforms.a.value;
    uniforms.b.value = t; uniforms.mixed.value = calm ? 1 : 0;
    fading = calm ? null : 0;
    draw();
  };

  // ---- where the camera stands

  let width = 1, height = 1, tall = false, back = 11;
  const shift = { x: 0, y: 0 }; // how far the gate sits from the middle of the screen, in screens
  function resize() {
    width = hero.clientWidth; height = hero.clientHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    tall = matchMedia('(max-width: 760px), (max-aspect-ratio: 1 / 1)').matches;
    if (tall) {
      // the gate's height takes up the space above the words
      const words = document.querySelector('.hero-words').offsetHeight + 44;
      const room = Math.max(height - words - 64, 160);
      back = ((H + JAMB) / (room * 0.86)) * height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
      back = Math.max(back, (W + 2 * JAMB) / 0.86 / camera.aspect / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))));
      shift.x = 0; shift.y = 0.5 - (64 + room / 2) / height;
    } else {
      back = Math.max(10.4, (W + 2 * JAMB + 1) / (0.42 * camera.aspect) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))));
      shift.x = 0.23; shift.y = 0.02;
    }
    draw();
  }
  const aim = { x: 0, y: 0 }, eye = { x: 0, y: 0 };
  hero.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; aim.x = e.clientX / width - 0.5; aim.y = e.clientY / height - 0.5; });

  let walk = 0; // 0 outside, 1 through the gate
  function pose(time) {
    const k = walk * walk * (3 - 2 * walk);
    const sway = calm ? 0 : Math.sin(time * 0.35) * 0.22;
    const mid = (H + JAMB) / 2;
    camera.position.set((eye.x * 1.6 + sway) * (1 - k), THREE.MathUtils.lerp(mid - eye.y * 0.5, 2.7, k), THREE.MathUtils.lerp(back, -DEPTH + 0.12, k));
    camera.lookAt(camera.position.x * 0.35, THREE.MathUtils.lerp(mid, 2.7, k), -6);
    const sx = shift.x * (1 - k), sy = shift.y * (1 - k);
    camera.setViewOffset(width, height, -sx * width, sy * height, width, height);
  }

  // ---- drawing

  const clock = new THREE.Clock();
  let visible = true, running = false;
  function draw() { pose(clock.elapsedTime); renderer.render(scene, camera); }
  function frame() {
    const dt = Math.min(clock.getDelta(), 0.05);
    eye.x += (aim.x - eye.x) * Math.min(1, dt * 3); eye.y += (aim.y - eye.y) * Math.min(1, dt * 3);
    if (fading !== null) { fading = Math.min(1, fading + dt / 0.9); uniforms.mixed.value = fading * fading * (3 - 2 * fading); if (fading === 1) fading = null; }
    if (walk > 0 && walk < 1) walk = Math.min(1, walk + dt / 1.25);
    draw();
    if (walk === 1 && leaving) { const to = leaving; leaving = null; location.href = to; }
  }
  function sync() {
    const on = (visible && !document.hidden && !calm);
    if (on === running) return;
    running = on;
    if (on) clock.getDelta();
    renderer.setAnimationLoop(on ? frame : null);
  }
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync(); }).observe(hero);
  document.addEventListener('visibilitychange', sync);
  new ResizeObserver(resize).observe(hero);

  // ---- stepping inside

  let leaving = null;
  enters.forEach((a) => a.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || calm || !running) return;
    e.preventDefault();
    if (leaving) return;
    leaving = a.href; walk = 0.001;
    hero.classList.add('is-entering'); document.body.classList.add('entering');
    setTimeout(() => { if (leaving) location.href = leaving; }, 2600); // whatever happens to the drawing
  }));
  addEventListener('pageshow', (e) => { if (!e.persisted) return; walk = 0; leaving = null; hero.classList.remove('is-entering'); document.body.classList.remove('entering'); });

  // ---- go

  picture(place).then((t) => {
    uniforms.a.value = uniforms.b.value = t;
    resize();
    hero.classList.add('is-ready');
    sync();
    startTour();
    const rest = () => chips.forEach((c) => picture(c.dataset.gate).catch(() => {}));
    navigator.connection?.saveData ? 0 : (window.requestIdleCallback || setTimeout)(rest);
  }).catch(startTour);
}
