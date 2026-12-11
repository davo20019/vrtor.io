import * as T from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

import { rows } from './layout.js';
import { miniature } from './worlds.js';

function mesh(parent, geometry, color, x = 0, y = 0, z = 0) {
  const item = new T.Mesh(geometry, new T.MeshBasicMaterial({ color }));
  item.position.set(x, y, z);
  parent.add(item);
  return item;
}

function texture(w, h, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  paint(canvas.getContext('2d'), w, h);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

function landscape(scene) {
  const sky = mesh(scene, new T.SphereGeometry(65, 64, 32), 0xffffff);
  sky.material.side = T.BackSide;
  sky.material.map = texture(4096, 2048, (ctx, w, h) => {
    ctx.scale(2, 2);
    w /= 2;
    h /= 2;
    const gradient = ctx.createLinearGradient(0, 300, 0, 540);
    ['#03051b', '#0a1946', '#344586', '#ef9696'].forEach((c, i) => gradient.addColorStop(i / 3, c));
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 4400; i++) {
      ctx.fillStyle = 'rgba(255,255,255,' + Math.random() + ')';
      ctx.fillRect(Math.random() * w, Math.random() * 495, 0.65, 0.65);
    }
  });
  // Three concentric ridgelines with different profiles and atmospheric haze.
  [0x5c5b92, 0x383f74, 0x19264b].forEach((color, layer) => {
    const points = [];
    const radius = 38 - 9 * layer;
    for (let i = 0; i <= 512; i++) {
      const a = (i * Math.PI) / 256;
      const h =
        2 -
        layer +
        1.3 * Math.sin(9 * a + layer) +
        0.65 * Math.cos(23 * a) +
        0.45 * Math.sin(53 * a) +
        0.5 * Math.random();
      const x = Math.sin(a) * radius,
        z = Math.cos(a) * radius;
      points.push(x, h, z, x, -8, z);
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
    const faces = [];
    for (let i = 0; i < 1024; i += 2) faces.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
    geometry.setIndex(faces);
    mesh(scene, geometry, color).material.side = T.DoubleSide;
  });
  const floor = mesh(scene, new T.CircleGeometry(14, 128), 0xffffff, 0, -2.8);
  floor.rotation.x = -Math.PI / 2;
  floor.material.map = texture(2048, 2048, (ctx) => {
    const g = ctx.createRadialGradient(1024, 1024, 0, 1024, 1024, 1024);
    g.addColorStop(0, '#090f25');
    g.addColorStop(0.34, '#1c3250');
    g.addColorStop(1, '#0d1631');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 2048, 2048);
    ctx.translate(1024, 1024);
    for (let i = 0; i < 48; i++) {
      ctx.rotate(Math.PI / 24);
      ctx.fillStyle = '#0c1931';
      ctx.fillRect(0, 120, 1, 904);
    }
    for (const r of [130, 190, 230, 236, 300, 385, 390, 520, 800, 980]) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.strokeStyle = r === 236 || r === 390 ? '#78d8fc' : '#44587e';
      ctx.stroke();
    }
  });
}

function arch(r) {
  const shape = new T.Shape();
  shape.moveTo(-r, -0.58);
  shape.lineTo(-r, 0);
  shape.absarc(0, 0, r, Math.PI, 0, true);
  shape.lineTo(r, -0.58);
  shape.closePath();
  return shape;
}

const outline = arch(0.84);
outline.holes.push(arch(0.746));
const shell = new T.ExtrudeGeometry(outline, { depth: 0.68, bevelEnabled: false, curveSegments: 16 });
const windowShape = new T.ShapeGeometry(arch(0.76));
const pos = windowShape.attributes.position;
for (let i = 0; i < pos.count; i++) {
  windowShape.attributes.uv.setXY(i, (pos.getX(i) + 0.76) / 1.52, (pos.getY(i) + 0.58) / 1.34);
}
const ledge = new T.BoxGeometry(1.75, 0.1, 1);
const label = new T.PlaneGeometry(1.92, 0.46);
const hitbox = new T.PlaneGeometry(1.92, 1.94);
const tones = [0x74ebff, 0xffc06a, 0xd9aaff, 0x69efd2, 0xff9ea1];

function title(parent, text) {
  const plate = mesh(parent, label, 0xffffff, 0, -0.82, 0.51);
  plate.material.map = texture(512, 114, (c, w, h) => {
    c.fillStyle = '#08152f';
    c.beginPath();
    c.roundRect(0, 0, w, h, 24);
    c.fill();
    c.fillStyle = 'white';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = 'bold 52px sans-serif';
    const words = text.split(' ');
    let lines = [text];
    if (words.length > 1 && c.measureText(text).width > 500) {
      const splits = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')]);
      const width = (pair) => Math.max(...pair.map((line) => c.measureText(line).width));
      lines = splits.sort((a, b) => width(a) - width(b))[0];
    }
    lines.forEach((line, i) => c.fillText(line, w / 2, h / 2 + (i - (lines.length - 1) / 2) * 52, w - 22));
  });
  plate.material.alphaTest = 0.5;
  return plate;
}

function portal(scene, place, index, visit, invalidate) {
  const group = new T.Group();
  scene.add(group);
  const color = tones[index % tones.length];
  const frame = new T.Mesh(shell, new T.MeshPhongMaterial({ color, emissive: color, emissiveIntensity: 0.26 }));
  frame.position.z = -0.48;
  group.add(frame);
  const sky = mesh(group, windowShape, 0xffffff, 0, 0, -0.49);
  const space = ['iss', 'apo', 'moon', 'taurus', 'hole', 'uni', 'ecl', 'sol'].includes(place.code);
  const land = ['wall', 'mpc', 'giza', 'peak', 'taj', 'jump', 'fly', 'rms', 'dino'].includes(place.code);
  const high = new T.Color(space ? 0x04091d : land ? 0x378fe0 : 0x2c1844);
  const low = new T.Color(space ? 0x422e80 : land ? 0xffdb9b : 0x2f7da2);
  sky.material.map = texture(128, 128, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, high.getStyle());
    g.addColorStop(1, low.getStyle());
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
    if (space) {
      c.fillStyle = 'white';
      for (let i = 0; i < 80; i++) c.fillRect(Math.random() * 128, Math.random() * 128, 1.1, 1.1);
    }
  });
  const base = new T.Mesh(ledge, new T.MeshLambertMaterial({ color }));
  base.position.y = -0.56;
  group.add(base);
  const world = new T.Group();
  group.add(world);
  miniature(world, place.code, invalidate);
  const short = {
    sacre: 'Coronation',
    bayeux: 'Bayeux',
    bosch: 'Earthly Delights',
    peak: 'Everest',
    pearl: 'Pearl Earring',
    david: 'David',
    qin: 'Terracotta Army',
    spc: 'Mars',
  };
  title(group, short[place.code] || place.name);
  const target = mesh(group, hitbox, 0xffffff, 0, -0.09, 0.51);
  target.material.visible = false;
  target.userData.select = () => visit(index);
  return {
    group,
    target,
    highlight(active, offset) {
      frame.material.emissiveIntensity = active ? 1.5 : 0.18;
      group.scale.setScalar(group.userData.size * (active ? 1.075 : 1));
      world.rotation.y = active ? offset : 0;
      world.position.z = active ? 0.16 : 0;
    },
  };
}

export function createLobby(canvas, places, visit, hint) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const xr = renderer.xr;
  xr.enabled = true;
  xr.setReferenceSpaceType('local');
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(52, 1, 0.03, 100);
  landscape(scene);
  scene.add(new T.HemisphereLight(0xfff6ff, 0xb1bbee, 1.75));
  const key = new T.DirectionalLight(0xfff1d6, 2.16);
  key.position.set(-4, 6, 4);
  scene.add(key);
  let dirty = true;
  const invalidate = () => {
    dirty = true;
  };
  const portals = places.map((p, i) => portal(scene, p, i, visit, invalidate));
  canvas.addEventListener('webglcontextrestored', invalidate);
  addEventListener('pageshow', invalidate);
  const targets = portals.map((p) => p.target);
  const exit = title(scene, 'Exit VR');
  exit.userData.select = () => xr.getSession()?.end();
  const ray = new T.Raycaster();
  let hover,
    offset = 0;
  const hit = () => ray.intersectObjects(targets, false)[0];
  function point(e) {
    ray.setFromCamera({ x: (e.clientX / innerWidth) * 2 - 1, y: 1 - (e.clientY / innerHeight) * 2 }, camera);
    const picked = hit();
    offset = ((picked?.uv.x ?? 0.5) - 0.5) * 0.56;
    return picked?.object;
  }
  canvas.onpointermove = (e) => {
    invalidate();
    hover = point(e);
    canvas.style.cursor = hover ? 'pointer' : 'default';
    hint(places[targets.indexOf(hover)]?.name);
  };
  canvas.onpointerleave = () => {
    hover = null;
    hint();
    invalidate();
  };
  canvas.onclick = (e) => point(e)?.userData.select();
  const controls = [0, 1].map((i) => {
    const controller = xr.getController(i);
    scene.add(controller);
    const beam = new T.Line(
      new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3(0, 0, -1)]),
      new T.LineBasicMaterial({ color: 0xadfaff }),
    );
    controller.add(beam);
    const aim = () => {
      controller.updateWorldMatrix(true, false);
      ray.setFromXRController(controller);
      return hit();
    };
    controller.addEventListener('select', () => aim()?.object.userData.select());
    return () => {
      if (!controller.visible) return;
      const target = aim();
      beam.scale.z = target?.distance ?? 4;
      return target?.object;
    };
  });

  function layout() {
    invalidate();
    const vr = xr.isPresenting;
    hover = null;
    exit.visible = vr;
    targets.length = places.length;
    if (vr) {
      exit.position.set(0, 1.85, -3.1);
      exit.rotation.x = 0.53;
      exit.scale.setScalar(0.39);
      targets.push(exit);
    } else {
      renderer.setSize(innerWidth, innerHeight, false);
      camera.aspect = innerWidth / innerHeight;
      camera.position.set(0, 0, 0);
      camera.quaternion.identity();
      camera.updateProjectionMatrix();
    }
    const top = innerHeight <= 560 ? 60 : innerWidth <= 640 ? 70 : 92;
    const bottom = innerHeight <= 560 ? 6 : innerHeight * 0.027 + (innerWidth < 640 ? 50 : 32);
    const height = Math.max(100, innerHeight - top - bottom);
    const counts = rows(places.length, innerWidth / height, vr);
    const pitch = Math.min((innerWidth * 0.97) / Math.max(...counts), height / counts.length);
    const units = (2 * 4 * Math.tan((26 * Math.PI) / 180)) / innerHeight;
    let i = 0;
    counts.forEach((count, row) => {
      for (let col = 0; col < count; col++) {
        const { group } = portals[i++];
        const x = col - (count - 1) / 2,
          y = (counts.length - 1) / 2 - row;
        if (vr) {
          // Arc each tier around eye level so the side portals face the viewer.
          const yaw = x * 0.163,
            tilt = y * 0.176;
          group.position.setFromSphericalCoords(3.65, Math.PI / 2 - tilt, Math.PI - yaw);
          group.lookAt(0, 0, 0);
          group.scale.setScalar(0.268);
        } else {
          group.position.set(x * pitch * units, (y * pitch + (bottom - top) / 2 + 0.035 * pitch) * units, -4);
          group.rotation.set(y * 0.073, -x * 0.065, 0);
          group.scale.setScalar((pitch * units) / 2.18);
        }
        group.userData.size = group.scale.x;
      }
    });
    scene.updateMatrixWorld();
  }
  renderer.setAnimationLoop(() => {
    if (!xr.isPresenting && !dirty) return;
    dirty = false;
    const aimed = xr.isPresenting ? controls.map((read) => read()) : [hover];
    for (const p of portals) p.highlight(aimed.includes(p.target), xr.isPresenting ? 0.18 : offset);
    exit.material.color.set(aimed.includes(exit) ? 0x75ffff : 0xffffff);
    renderer.render(scene, camera);
  });
  return { layout, xr };
}
