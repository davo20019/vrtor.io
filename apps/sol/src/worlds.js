// Each world: a ball of any size, lit from any side, spinning on its own axis, with its rings, air and glow.
import { Color3, Matrix, Mesh, MeshBuilder, Quaternion, Texture, TransformNode, Vector3, Vector4, VertexData } from '@babylonjs/core';
import { faceViewer } from '@vrtor/xr-shell';
import { BODIES } from './bodies.js';
import { airMaterial, bodyMaterial, glowMaterial, grain, ringMaterial, sunMaterial } from './shaders.js';

const BASE = import.meta.env.BASE_URL;
const RAD = Math.PI / 180;

/** A unit ball, finer or coarser; the same ball is shared by every world that uses it. */
function ballData(rows, cols) {
  const positions = [], indices = [];
  for (let i = 0; i <= rows; i++) {
    const a = (i / rows) * Math.PI;
    for (let j = 0; j <= cols; j++) {
      const b = (j / cols) * 2 * Math.PI;
      positions.push(Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b));
    }
  }
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const p = i * (cols + 1) + j, q = p + cols + 1;
      indices.push(p, q, p + 1, p + 1, q, q + 1);
    }
  }
  const d = new VertexData();
  d.positions = positions;
  d.indices = indices;
  return d;
}

/** Ecliptic [x, y, z] as the scene has it: the ecliptic's north is up. */
export const toScene = (v) => new Vector3(v[0], v[2], v[1]);

/** Which way a pole at this right ascension and declination points, in the scene. */
function poleDir([ra, dec]) {
  const x = Math.cos(dec * RAD) * Math.cos(ra * RAD), y = Math.cos(dec * RAD) * Math.sin(ra * RAD), z = Math.sin(dec * RAD);
  const e = 23.4392911 * RAD;
  return new Vector3(x, -y * Math.sin(e) + z * Math.cos(e), y * Math.cos(e) + z * Math.sin(e));
}

export function createWorlds(scene) {
  const balls = { fine: ballData(72, 144), mid: ballData(32, 64), low: ballData(16, 32) };
  const anis = Math.min(8, scene.getEngine().getCaps().maxAnisotropy || 4);
  const texture = (url) => {
    const t = new Texture(url, scene, false, false);
    t.wrapU = Texture.WRAP_ADDRESSMODE;
    t.wrapV = Texture.CLAMP_ADDRESSMODE;
    t.anisotropicFilteringLevel = anis;
    return t;
  };
  const low = new Map();
  const lowMap = (name) => {
    if (!low.has(name)) low.set(name, texture(`${BASE}maps/${name}.jpg`));
    return low.get(name);
  };
  let ringTex = null;
  const ringMap = () => {
    if (ringTex) return ringTex;
    ringTex = new Texture(`${BASE}maps/rings.png`, scene, false, false);
    ringTex.wrapU = ringTex.wrapV = Texture.CLAMP_ADDRESSMODE;
    ringTex.anisotropicFilteringLevel = anis;
    return ringTex;
  };
  const worlds = {};
  const inv = new Matrix(), eye = new Vector3(), sunF = new Vector3();

  function make(id) {
    const b = BODIES[id];
    const root = new TransformNode(`w-${id}`, scene);
    root.rotationQuaternion = Quaternion.Identity();
    const frame = new TransformNode(`f-${id}`, scene);
    frame.parent = root;
    frame.rotationQuaternion = Quaternion.Identity();
    const meshes = [];
    const w = {
      id, b, root, frame, meshes,
      /** Where its light comes from: a direction in the scene. */
      sun: new Vector3(-0.6, 0.35, -0.7).normalize(),
      spin: 0,
      radius: 1,
      hi: null,
      alt: false,
    };
    // Some maps are printed darker than the world looks.
    const tint = () => (b.color ? Color3.FromHexString(b.color).toLinearSpace() : new Color3(1, 1 - (1 - (b.warm ?? 1)) * 0.35, b.warm ?? 1).scale(b.gain ?? 1));
    const setAir = (m) => {
      m.setVector3('tau', Vector3.FromArray(b.air?.tau ?? [0, 0, 0]));
      m.setVector3('airColor', Vector3.FromArray(b.air?.color ?? [1, 1, 1]));
      m.setFloat('hug', b.air?.hug ?? 0);
    };
    // Every material of this world gets the light and the eye in the world's own frame.
    const bind = (mat) => {
      mat.setFloat('f', b.f);
      mat.onBindObservable.add(() => {
        const cam = scene.activeCamera;
        const fx = mat.getEffect();
        if (!cam || !fx) return;
        frame.getWorldMatrix().invertToRef(inv);
        Vector3.TransformCoordinatesToRef(cam.globalPosition, inv, eye);
        Vector3.TransformNormalToRef(w.sun, inv, sunF);
        sunF.normalize();
        fx.setVector3('eye', eye);
        fx.setVector3('sun', sunF);
        if (mat === w.mat) {
          fx.setFloat('spin', w.spin);
          if (b.extra) fx.setFloat('drift', w.drift ?? 0);
        }
      });
      return mat;
    };

    const ball = new Mesh(`b-${id}`, scene);
    ball.parent = frame;
    ball.scaling.set(1, b.f, 1);
    ball.isPickable = false;
    w.ball = ball;
    meshes.push(ball);
    w.setDetail = (d) => {
      if (w.detail === d) return;
      w.detail = d;
      balls[d].applyToMesh(ball);
    };
    w.setDetail(b.of ? 'low' : 'mid');

    if (id === 'sun') {
      w.mat = bind(sunMaterial(scene));
      w.mat.setFloat('fine', 1.6);
      const glow = MeshBuilder.CreatePlane('sun-glow', { size: 8 }, scene);
      faceViewer(glow);
      glow.parent = root;
      glow.isPickable = false;
      glow.material = glowMaterial(scene);
      w.glow = glow;
      meshes.push(glow);
    } else {
      const defines = [];
      if (b.shade === 'rock') defines.push('#define ROCK');
      if (b.shade === 'gas') defines.push('#define GAS', `#define EDGE ${id === 'neptune' || id === 'uranus' ? '0.42' : '0.22'}`, `#define WISPS ${id === 'jupiter' ? '0.5' : id === 'saturn' ? '0.12' : '0.05'}`);
      if (b.shade === 'cloud') defines.push('#define CLOUD');
      if (b.shade === 'ice') defines.push('#define ICE');
      if (b.shade === 'earth') defines.push('#define EARTH');
      if (b.air && b.air.veil !== 0 && b.shade !== 'earth') defines.push('#define HAZY');
      if (b.slope) defines.push('#define SLOPE');
      if (b.rings) defines.push('#define RINGED');
      const build = (d) => {
        const m = bind(bodyMaterial(scene, `m-${id}`, d));
        m.setColor3('tint', tint());
        m.setFloat('hasMap', b.map ? 1 : 0);
        m.setFloat('ambient', 0.0015);
        m.setFloat('spin', 0);
        m.setFloat('drift', 0);
        m.setFloat('slopeGain', b.slope?.[1] ?? 0);
        setAir(m);
        m.setTexture('map', lowMap(b.map ?? b.switchTo?.map));
        if (b.shade === 'gas') m.setTexture('extraMap', grain(scene));
        else m.setTexture('extraMap', lowMap(b.extra ?? b.map ?? b.switchTo?.map));
        m.setTexture('slopeMap', lowMap(b.map ?? b.switchTo?.map));
        m.setTexture('ringMap', ringMap());
        return m;
      };
      // The relief waits for its map: until then the ball is smooth.
      w.build = (smooth) => build(smooth ? defines.filter((d) => !d.includes('SLOPE')) : defines);
      w.mat = w.build(true);
    }
    ball.material = w.mat;

    if (b.rings) {
      const ring = new Mesh(`ring-${id}`, scene);
      const N = 160, a = 1.228, z = 2.34, positions = [], indices = [];
      for (let i = 0; i <= N; i++) {
        const t = (i / N) * 2 * Math.PI;
        positions.push(a * Math.cos(t), 0, a * Math.sin(t), z * Math.cos(t), 0, z * Math.sin(t));
        if (i < N) indices.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 2, 2 * i + 1, 2 * i + 3);
      }
      const d = new VertexData();
      d.positions = positions;
      d.indices = indices;
      d.applyToMesh(ring);
      ring.parent = frame;
      ring.isPickable = false;
      ring.material = bind(ringMaterial(scene));
      ring.material.setTexture('ringMap', ringMap());
      meshes.push(ring);
    }
    if (b.air) {
      const top = b.air.top ?? 1.06;
      const air = new Mesh(`air-${id}`, scene);
      balls.mid.applyToMesh(air);
      air.parent = frame;
      air.scaling.setAll(top);
      air.isPickable = false;
      air.material = bind(airMaterial(scene, id));
      setAir(air.material);
      air.material.setFloat('top', top);
      air.material.setFloat('scaleHeight', b.air.height);
      air.material.setFloat('lift', b.air.lift ?? 60);
      air.material.setVector4('layer', Vector4.FromArray(b.air.layer ?? [0, 0, 0, 0]));
      w.airMesh = air;
      meshes.push(air);
    }

    // What the pointer hits: at least big enough to be easy to aim at. Not drawn.
    const pick = MeshBuilder.CreateIcoSphere(`pick-${id}`, { radius: 1, subdivisions: 2 }, scene);
    pick.parent = root;
    pick.visibility = 0;
    pick.metadata = { world: id };
    w.pick = pick;

    /** Puts it at `pos` (scene) with this radius (m); `minPick` is the least radius the pointer hits. */
    w.place = (pos, radius, minPick = 0) => {
      root.position.copyFrom(pos);
      w.radius = radius;
      root.scaling.setAll(radius);
      pick.scaling.setAll(Math.max(1, minPick / radius));
    };
    /** Turns its axis: 'true' as it really points among the stars, 'shown' leaning to the right as in a textbook. */
    w.setAxis = (how) => {
      if (how === 'true') Quaternion.FromUnitVectorsToRef(Vector3.UpReadOnly, poleDir(BODIES[b.of ?? id].pole), frame.rotationQuaternion);
      else {
        // `lean`: how far round towards you the axis tips (Saturn, so its rings lie open to you).
        const l = (b.lean ?? 0) * RAD;
        Quaternion.RotationAxisToRef(new Vector3(-Math.sin(l), 0, -Math.cos(l)), b.tilt * RAD, frame.rotationQuaternion);
      }
    };
    w.setVisible = (on) => {
      root.setEnabled(on);
    };
    w.setAxis('true');
    w.setVisible(false);

    function useMaterial(m) {
      const old = w.mat;
      w.mat = m;
      ball.material = m;
      if (old !== m) old.dispose(false, false);
    }
    const loaded = (t) => new Promise((res, rej) => {
      if (t.isReady()) res(t);
      t.onLoadObservable.addOnce(() => res(t));
      t.errorTexture?.onLoadObservable.addOnce(rej);
      setTimeout(() => rej(new Error(`${t.name} took too long`)), 60000);
    });
    /** Fetches the sharp maps and puts them on. */
    w.sharpen = async () => {
      if (id === 'sun' || w.hi) return;
      const mapName = w.alt ? b.switchTo.map : b.map;
      if (!mapName) return;
      const hi = (w.hi = [texture(`${BASE}hi/${mapName}.jpg`)]);
      if (b.extra && !w.alt) hi.push(texture(`${BASE}hi/${b.extra}.jpg`));
      if (b.slope) hi.push(texture(`${BASE}hi/${b.slope[0]}-slope.jpg`));
      try {
        await Promise.all(hi.map(loaded));
      } catch (err) {
        if (w.hi === hi) console.warn('[sol] no sharp map', id, err.message);
        return;
      }
      if (w.hi !== hi) return;
      if (b.slope) {
        const m = w.build();
        m.setTexture('slopeMap', hi[hi.length - 1]);
        m.setTexture('map', hi[0]);
        // Keep the old one on until the new one has compiled.
        await m.forceCompilationAsync(ball).catch(() => {});
        if (w.hi !== hi) return m.dispose();
        useMaterial(m);
      } else {
        w.mat.setTexture('map', hi[0]);
        if (b.extra && !w.alt) w.mat.setTexture('extraMap', hi[1]);
      }
    };
    /** Lets the sharp maps go (they're big). */
    w.soften = () => {
      const hi = w.hi;
      w.hi = null;
      if (!hi) return;
      if (b.slope && w.mat.options.defines.includes('#define SLOPE')) useMaterial(w.build(true));
      else {
        w.mat.setTexture('map', lowMap((w.alt ? b.switchTo.map : b.map) ?? b.switchTo?.map));
        if (b.extra) w.mat.setTexture('extraMap', lowMap(b.extra));
      }
      for (const t of hi) t.dispose();
    };
    /** Venus and Titan: the ground under the clouds, or the clouds again. */
    w.setAlt = (on) => {
      if (!b.switchTo || w.alt === on) return;
      w.soften();
      w.alt = on;
      const name = on ? b.switchTo.map : b.map;
      w.mat.setFloat('hasMap', name ? 1 : 0);
      w.mat.setColor3('tint', on ? Color3.White() : tint());
      w.mat.setVector3('tau', on ? Vector3.Zero() : Vector3.FromArray(b.air.tau));
      w.airMesh?.setEnabled(!on);
      if (name) w.mat.setTexture('map', lowMap(name));
    };
    return w;
  }

  return {
    get(id) {
      return (worlds[id] ??= make(id));
    },
    all: worlds,
    hideAll() {
      for (const w of Object.values(worlds)) w.setVisible(false);
    },
    /** The first maps: every planet's and moon's small one. */
    ready() {
      return Promise.all([...low.values()].map((t) => new Promise((r) => (t.isReady() ? r() : (t.onLoadObservable.addOnce(r), setTimeout(r, 15000))))));
    },
  };
}
