import * as T from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

// Local units inside one arch. The shelf is at y=-.51 and the window faces +Z.
// Batch the colored surfaces into one mesh per destination, even for the station
// and the little cities. Only paintings need a separate textured material.
const cube = new T.BoxGeometry();
const dome = new T.SphereGeometry(1, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2);
const sphere = new T.SphereGeometry(1, 16, 10);
const cylinder = new T.CylinderGeometry(1, 1, 1, 16);
const peak = new T.ConeGeometry(1, 1, 4);
const white = 0xfdf5e6,
  gold = 0xf7ae43,
  navy = 0x203155,
  blue = 0x419df8;
const paint = new T.MeshLambertMaterial({ vertexColors: true });

export function miniature(parent, code, invalidate) {
  const vertices = [],
    normals = [],
    colors = [];
  function part(geo, color, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    const transform = new T.Matrix4().compose(
      new T.Vector3(x, y, z),
      new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)),
      new T.Vector3(w, h, d),
    );
    const normal = new T.Matrix3().getNormalMatrix(transform);
    const point = new T.Vector3(),
      tint = new T.Color(color);
    const { position, normal: n } = geo.attributes;
    for (let i = 0; i < (geo.index?.count ?? position.count); i++) {
      const j = geo.index ? geo.index.getX(i) : i;
      point.fromBufferAttribute(position, j).applyMatrix4(transform);
      vertices.push(point.x, point.y, point.z);
      point.fromBufferAttribute(n, j).applyNormalMatrix(normal);
      normals.push(point.x, point.y, point.z);
      colors.push(tint.r, tint.g, tint.b);
    }
  }
  const box = (...a) => part(cube, ...a);
  const ball = (c, x, y, z, r, h = r, d = r, tilt = 0) => part(sphere, c, x, y, z, r, h, d, 0, 0, tilt);
  const post = (c, x, y, z, r, h) => part(cylinder, c, x, y, z, r, h, r);
  const hill = (c, x, y, z, r, h) => part(peak, c, x, y, z, r, h, r, 0, 0.48);
  const ring = (c, r, t, rx, rz = 0) => part(new T.TorusGeometry(r, t, 8, 40), c, 0, 0.06, 0, 1, 1, 1, rx, 0, rz);
  const pair = [-1, 1];
  const sun = () => ball(0xffe799, 0.33, 0.34, -0.32, 0.12);
  const ground = (c) => box(c, 0, -0.45, 0, 1.44, 0.12, 0.78);
  const planet = (r = 0.32) => {
    ball(blue, 0, 0.06, 0, r);
    ring(gold, r * 1.55, 0.042, 1.25);
  };
  function model() {
    switch (code) {
      case 'giza':
        ground(0xd38d48);
        sun();
        hill(0xf2b958, 0.36, -0.12, -0.2, 0.38, 0.57);
        hill(0xffd581, -0.16, 0.04, 0.04, 0.57, 0.89);
        break;
      case 'wall':
      case 'mpc':
      case 'peak':
        sun();
        for (let i = -1; i <= 1; i++) {
          const h = i === 0 ? 0.94 : 0.62;
          hill(code === 'peak' ? 0x7398b3 : 0x468673, i * 0.38, -0.47 + h / 2, -0.15, 0.5, h);
          if (code === 'peak') hill(white, i * 0.38, -0.47 + h * 0.82, -0.15, 0.19, h * 0.37);
        }
        if (code === 'mpc') {
          for (let i = 0; i < 5; i++)
            box(
              i % 2 ? 0x71924a : 0xb9c76a,
              -0.12,
              -0.42 + i * 0.09,
              0.2,
              1.08 - i * 0.15,
              0.1,
              0.55 - i * 0.09,
              0,
              -0.2,
            );
        }
        if (code === 'wall') {
          for (let i = 0; i < 9; i++)
            box(0xdfb58e, -0.55 + i * 0.115, -0.34 + i * 0.057, 0.39 - i * 0.06, 0.16, 0.27, 0.17);
          box(0xe7bf8c, 0.33, 0.14, -0.1, 0.32, 0.43, 0.29);
          hill(navy, 0.33, 0.44, -0.1, 0.34, 0.19);
          box(navy, 0.33, 0.14, 0.05, 0.1, 0.19, 0.02);
        }
        break;
      case 'taj':
        ground(0x349a9e);
        box(white, 0, -0.18, 0, 0.78, 0.5, 0.44);
        ball(white, 0, 0.14, 0, 0.29, 0.32, 0.29);
        post(gold, 0, 0.48, 0, 0.02, 0.18);
        box(0x5d4260, 0, -0.22, 0.23, 0.23, 0.35, 0.02);
        ball(0x5d4260, 0, -0.05, 0.23, 0.115, 0.13, 0.02);
        for (const x of pair) {
          post(white, x * 0.55, -0.08, 0.13, 0.06, 0.78);
          ball(gold, x * 0.55, 0.34, 0.13, 0.08);
        }
        break;
      case 'iss':
      case 'aif':
        if (code === 'aif') {
          box(0x183153, 0, 0.05, 0, 0.74, 0.74, 0.2, 0.15, -0.35);
          for (let i = -2; i <= 2; i++)
            for (const x of pair) {
              box(gold, x * 0.44, 0.05 + i * 0.13, x * 0.15, 0.18, 0.05, 0.05, 0, -0.35);
              box(0x6ef4fa, i * 0.13, 0.05 + x * 0.45, 0, 0.05, 0.18, 0.06);
            }
          box(0x48c9eb, 0, 0.06, 0.12, 0.44, 0.44, 0.08, 0, -0.35);
          break;
        }
        box(white, 0, 0.06, 0, 1.27, 0.07, 0.1, 0, 0.22, 0.23);
        for (const s of pair)
          for (let i = 0; i < 3; i++) {
            const x = s * (0.28 + i * 0.14);
            box(gold, x, 0.06 + x * 0.23, -x * 0.22, 0.125, 0.63, 0.042, 0.23, 0.22, 0.23);
            box(0xa54119, x, 0.06 + x * 0.23, -x * 0.22 + 0.025, 0.075, 0.61, 0.042, 0.23, 0.22, 0.23);
          }
        post(white, 0, 0.03, 0, 0.13, 0.58);
        part(dome, blue, 0, -0.51, -0.16, 0.66, 0.2, 0.35);
        break;
      case 'moon':
      case 'apo':
      case 'taurus':
        if (code === 'moon') {
          ball(0xc4c6ce, 0, 0.04, -0.16, 0.48);
          for (let i = 0; i < 5; i++)
            ball(0x76788a, 0.25 * Math.cos(i * 2.4), 0.05 + 0.27 * Math.sin(i * 2.4), 0.24, 0.065);
        } else {
          part(dome, 0xc4c6ce, 0, -0.51, -0.1, 0.61, 0.33, 0.46);
          box(gold, 0, -0.06, 0.11, 0.39, 0.28, 0.3);
          ball(white, 0, 0.17, 0.11, 0.2);
          box(navy, 0, 0.19, 0.29, 0.21, 0.1, 0.03);
          for (const x of pair) box(white, 0.22 * x, -0.24, 0.13, 0.035, 0.39, 0.035, 0, 0, x * 0.52);
          if (code === 'taurus') box(0xfb6050, -0.4, 0.23, 0, 0.26, 0.15, 0.02);
        }
        break;
      case 'sol':
      case 'uni':
      case 'hole':
      case 'ecl':
        if (code === 'sol') planet();
        else if (code === 'uni') {
          for (let i = 0; i < 76; i++) {
            const r = 0.06 + i * 0.007,
              a = i * 2.26 + r * 6;
            ball(
              i % 3 ? 0x76cffa : 0xffc797,
              r * Math.cos(a),
              0.05 + r * Math.sin(a) * 0.68,
              r * Math.sin(a) * 0.6,
              0.029,
            );
          }
          ball(white, 0, 0.05, 0, 0.11);
        } else {
          ring(code === 'ecl' ? white : gold, 0.35, 0.055, 0);
          ball(0x030311, 0, 0.06, 0, 0.34);
          if (code === 'hole') ring(0xff9c4d, 0.57, 0.048, 1.22);
        }
        break;
      case 'cyb':
      case 'rds':
      case 'spc':
        box(code === 'rds' ? 0xed383c : white, 0, -0.13, 0, 1.16, 0.28, 0.5, 0, 0.31);
        if (code === 'spc') {
          post(white, 0.23, 0.17, 0, 0.034, 0.45);
          box(white, 0.23, 0.39, 0, 0.3, 0.14, 0.17);
          ball(navy, 0.19, 0.39, 0.09, 0.06);
        } else box(navy, 0.04, 0.06, 0, 0.64, 0.22, 0.44, 0, 0.31);
        for (const x of pair)
          for (const z of pair) {
            ball(0x101421, 0.37 * x, -0.27, 0.29 * z - 0.11 * x, 0.18, 0.18, 0.115);
            ball(0x9facbf, 0.37 * x, -0.27, 0.375 * z - 0.11 * x, 0.09, 0.09, 0.05);
          }
        break;
      case 'fly':
        for (const s of pair) {
          box(0xffebbf, 0, 0.07 + s * 0.18, 0, 1.28, 0.045, 0.45, 0.1, 0.32, -0.13);
          for (let i = 1; i <= 3; i++) post(0x955b29, s * i * 0.16, 0.07 - s * i * 0.02, -s * i * 0.055, 0.014, 0.38);
        }
        box(gold, 0, -0.1, 0.15, 0.17, 0.1, 0.77);
        break;
      case 'rms':
        ground(0x297eaa);
        box(navy, 0, -0.24, 0.02, 1.3, 0.25, 0.43, 0, 0.34);
        box(white, 0, -0.03, 0.02, 1.09, 0.19, 0.39, 0, 0.34);
        for (let i = 0; i < 4; i++) {
          post(gold, i * 0.22 - 0.33, 0.19, 0.11 - i * 0.075, 0.07, 0.28);
          post(navy, i * 0.22 - 0.33, 0.34, 0.11 - i * 0.075, 0.07, 0.08);
        }
        break;
      case 'jump':
        for (let i = -2; i <= 2; i++) {
          ball(i % 2 ? white : 0xf85335, i * 0.19, 0.32 - 0.037 * i * i, 0, 0.15, 0.21, 0.35);
          box(white, i * 0.095, 0, 0, 0.014, 0.45, 0.014, 0, 0, -i * 0.38);
        }
        ball(navy, 0, -0.28, 0, 0.07, 0.15, 0.07);
        break;
      case 'deep':
      case 'orca':
      case 'dino':
        if (code === 'deep') {
          ball(0xf67c71, 0, 0.19, 0, 0.32, 0.33, 0.29);
          for (let i = -3; i <= 3; i++) ball(0xd95566, i * 0.14, -0.19, 0, 0.075, 0.26, 0.08, i * 0.25);
          for (const s of pair) ball(navy, s * 0.14, 0.17, 0.25, 0.055);
        } else {
          const c = code === 'orca' ? 0x162038 : 0x80b561;
          ball(c, 0, 0.02, 0, 0.54, 0.24, 0.24, 0.15);
          ball(c, 0.4, 0.14, 0, 0.24, 0.18, 0.23);
          ball(white, 0.46, 0.18, 0.196, 0.045);
          if (code === 'orca') {
            hill(c, -0.06, 0.3, 0, 0.17, 0.43);
            ball(white, 0.05, -0.04, 0.17, 0.33, 0.1, 0.08, 0.2);
            ball(c, -0.53, -0.12, 0, 0.1, 0.08, 0.37);
          } else
            for (const s of pair) {
              post(c, 0.23 * s, -0.26, 0, 0.09, 0.4);
              hill(white, 0.46, 0.32, 0.12 * s, 0.062, 0.28);
            }
        }
        break;
      case 'hrt':
      case 'brain':
      case 'cel':
      case 'bdy':
      case 'qin':
        if (code === 'cel') {
          ball(0x25bebb, 0, 0.05, 0, 0.51, 0.45, 0.28);
          ball(0x9f64c9, -0.1, 0.09, 0.24, 0.19);
          for (let i = 0; i < 7; i++)
            ball(gold, 0.34 * Math.cos(i), 0.05 + 0.3 * Math.sin(i), 0.2, 0.075, 0.046, 0.05, i);
        } else if (code === 'hrt') {
          for (const s of pair) {
            ball(0xcb2946, s * 0.13, 0.01, 0, 0.24, 0.39, 0.21, -s * 0.42);
            post(s > 0 ? blue : 0xff4958, s * 0.1, 0.36, 0, 0.075, 0.36);
          }
        } else if (code === 'brain') {
          for (const s of pair)
            for (let i = 0; i < 9; i++)
              ball(0xff909a, s * (0.16 + 0.15 * Math.cos(i)), 0.1 + 0.23 * Math.sin(i), i * 0.045 - 0.2, 0.2);
          post(0xe98971, 0.05, -0.29, 0, 0.08, 0.28);
        } else {
          const c = code === 'bdy' ? 0xff9478 : 0xb57746;
          for (const x of code === 'bdy' ? [0] : [-0.42, 0, 0.42]) {
            const z = -Math.abs(x) * 0.7;
            ball(c, x, 0.4, z, 0.13, 0.16, 0.14);
            box(c, x, 0.04, z, 0.29, 0.39, 0.21);
            for (const s of pair) {
              box(c, x + s * 0.09, -0.3, z, 0.109, 0.37, 0.13);
              box(c, x + s * 0.2, 0.08, z, 0.08, 0.39, 0.08, 0, 0, s * 0.45);
            }
          }
        }
        break;
      case 'snd':
        for (let i = -5; i <= 5; i++)
          box(
            i % 2 ? 0x78deff : 0xffb058,
            i * 0.114,
            0.04,
            0,
            0.07,
            0.2 + 0.8 * Math.abs(Math.cos(i * 0.97)) * (1 - Math.abs(i) * 0.11),
            0.15,
          );
        break;
      default:
        gallery(parent, code, box, post, invalidate);
    }
  }
  model();
  const geometry = new T.BufferGeometry();
  for (const [key, values] of Object.entries({ position: vertices, normal: normals, color: colors })) {
    geometry.setAttribute(key, new T.Float32BufferAttribute(values, 3));
  }
  parent.add(new T.Mesh(geometry, paint));
}

function gallery(parent, code, box, post, invalidate) {
  const detail = {
    mona: 'close',
    pearl: 'face',
    david: 'face',
    sistine: 'adam',
    cena: 'christ',
    sacre: 'napoleon',
    scream: 'face',
    bayeux: 'battle',
    wave: 'fuji',
    bosch: 'birds',
  };
  box(0xf4be60, 0, 0.04, -0.18, 1.02, 0.81, 0.13);
  const panel = new T.Mesh(new T.PlaneGeometry(0.945, 0.73), new T.MeshBasicMaterial());
  panel.position.set(0, 0.04, -0.105);
  panel.material.map = new T.TextureLoader().load(
    '/assets/pages/' + code + '/' + (detail[code] || 'hero-960') + '.webp',
    invalidate,
  );
  panel.material.map.colorSpace = T.SRGBColorSpace;
  if (code === 'starry') {
    panel.material.map.repeat.set(0.42, 0.53);
    panel.material.map.offset.set(0.56, 0.24);
  } else if (code === 'saturn') {
    panel.material.map.repeat.set(0.29, 0.62);
    panel.material.map.offset.set(0.66, 0.22);
  }
  parent.add(panel);
  for (const s of [-1, 1]) {
    post(0xffdeb5, 0.58 * s, -0.12, 0.15, 0.062, 0.83);
    box(0xf2a943, 0.58 * s, 0.29, 0.15, 0.18, 0.08, 0.18);
    post(0xe9a851, 0.42 * s, -0.36, 0.37, 0.035, 0.3);
  }
  box(0xbb2645, 0, -0.29, 0.37, 0.84, 0.036, 0.035);
}
