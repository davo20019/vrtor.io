// The light you bring: a candle, then an electric torch, then Callender's lamps. Light is the whole story here, so the
// room is lit by nothing else: the candle's flame is about 1850 K, a 1920s torch bulb about 2400 K, a carbon or early
// tungsten lamp about 2700 K.
import {
  Color3, Color4, DynamicTexture, Mesh, MeshBuilder, ParticleSystem, PointLight, ShadowGenerator, SpotLight, StandardMaterial, TransformNode, Vector3,
} from '@babylonjs/core';
import { V } from './geo.js';

export const CANDLE = Color3.FromHexString('#ff8a3a');
export const TORCH = Color3.FromHexString('#ffc58a');
export const LAMP = Color3.FromHexString('#ffe4c4');

function flameTexture(scene) {
  const t = new DynamicTexture('flame', { width: 64, height: 128 }, scene, true);
  const g = t.getContext();
  g.clearRect(0, 0, 64, 128);
  // A teardrop: white-yellow core, orange body, a faint blue foot.
  const grad = g.createRadialGradient(32, 92, 2, 32, 80, 52);
  grad.addColorStop(0, 'rgba(255,250,225,1)');
  grad.addColorStop(0.25, 'rgba(255,214,120,0.95)');
  grad.addColorStop(0.6, 'rgba(255,140,40,0.55)');
  grad.addColorStop(1, 'rgba(255,90,10,0)');
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(32, 6);
  g.bezierCurveTo(46, 50, 54, 86, 32, 118);
  g.bezierCurveTo(10, 86, 18, 50, 32, 6);
  g.fill();
  g.fillStyle = 'rgba(90,120,255,0.35)';
  g.beginPath(); g.ellipse(32, 112, 7, 5, 0, 0, Math.PI * 2); g.fill();
  t.update();
  t.hasAlpha = true;
  return t;
}

/** A candle you can hold: wax, a flame that bends in a draught, and its light. */
export function createCandle(scene, mats) {
  const root = new TransformNode('candle', scene);
  const wax = MeshBuilder.CreateCylinder('candle-wax', { diameter: 0.022, height: 0.12, tessellation: 12 }, scene);
  wax.material = mats.wax; wax.parent = root; wax.position.y = 0.06;
  const wick = MeshBuilder.CreateCylinder('candle-wick', { diameter: 0.002, height: 0.01, tessellation: 4 }, scene);
  wick.material = mats.black; wick.parent = root; wick.position.y = 0.125;
  const fm = new StandardMaterial('flame', scene);
  fm.diffuseTexture = flameTexture(scene); fm.opacityTexture = fm.diffuseTexture;
  fm.emissiveColor = Color3.White(); fm.disableLighting = true; fm.alphaMode = 1; // additive
  fm.backFaceCulling = false;
  const flame = MeshBuilder.CreatePlane('candle-flame', { width: 0.016, height: 0.035 }, scene);
  flame.material = fm; flame.parent = root; flame.position.y = 0.142;
  flame.billboardMode = Mesh.BILLBOARDMODE_Y;
  flame.setPivotPoint(V(0, -0.016, 0));
  const light = new PointLight('candle-light', V(0, 0.15, 0), scene);
  light.parent = root; light.diffuse = CANDLE; light.specular = CANDLE;
  light.intensity = 0.35; light.range = 7;
  for (const m of [wax, wick, flame]) m.isPickable = false;
  let t = 0, gust = 0;
  return {
    root, light, flame, meshes: [wax, wick, flame],
    /** `draught` 0..1: hot air coming out of the hole at the flame. `lean` the way it blows (world). */
    update(dt, draught = 0) {
      t += dt;
      gust += (Math.random() - 0.5) * dt * 8; gust *= 0.92;
      const f = 1 + 0.06 * Math.sin(t * 13) + 0.04 * Math.sin(t * 29.7) + gust * 0.3 + draught * (0.35 * Math.sin(t * 17) + 0.25 * Math.sin(t * 41.3) + (Math.random() - 0.5) * 0.4);
      flame.scaling.set(1 + draught * 0.3 * Math.sin(t * 23), Math.max(0.4, f), 1);
      flame.rotation.z = draught * (0.5 + 0.25 * Math.sin(t * 9));
      light.intensity = 0.35 * Math.max(0.3, f);
      return f;
    },
    setEnabled(on) { root.setEnabled(on); light.setEnabled(on); },
  };
}

/** A 1920s electric hand torch: a nickel tube, its bulb, and a narrow warm beam. */
export function createTorch(scene, mats) {
  const root = new TransformNode('torch', scene);
  const body = MeshBuilder.CreateCylinder('torch-body', { diameter: 0.035, height: 0.2, tessellation: 14 }, scene);
  body.rotation.x = Math.PI / 2; body.material = mats.tin; body.parent = root; body.position.z = -0.1;
  const lens = MeshBuilder.CreateCylinder('torch-lens', { diameter: 0.045, height: 0.03, tessellation: 16 }, scene);
  lens.rotation.x = Math.PI / 2; lens.parent = root; lens.position.z = 0.005;
  const lm = new StandardMaterial('torch-lens', scene); lm.emissiveColor = TORCH; lm.disableLighting = true; lens.material = lm;
  for (const m of [body, lens]) m.isPickable = false;
  return { root, meshes: [body, lens], setEnabled(on) { root.setEnabled(on); } };
}

/**
 * The light inside the Antechamber, coming from the hole: first the candle Carter held in, then the torch. One spot
 * light with a shadow map, so the couches' heads throw their shadows on the wall behind them, as he wrote.
 */
export function createRoomLight(scene, from) {
  const spot = new SpotLight('room-light', from.clone(), V(-1, -0.3, 0), 2.6, 1.2, scene);
  spot.diffuse = CANDLE; spot.specular = CANDLE; spot.intensity = 0;
  spot.shadowMinZ = 0.05; spot.shadowMaxZ = 9;
  const shadows = new ShadowGenerator(1024, spot);
  shadows.usePercentageCloserFiltering = true;
  shadows.filteringQuality = ShadowGenerator.QUALITY_LOW;
  shadows.bias = 0.0008; shadows.normalBias = 0.01;
  shadows.darkness = 0;
  return { spot, shadows };
}

/** Callender's electric light, 27 November: a bare lamp on its flex in the doorway, another hung in the room. */
export function createLamps(scene, mats, at) {
  const lights = [];
  const bulbMat = new StandardMaterial('bulb', scene); bulbMat.emissiveColor = LAMP; bulbMat.disableLighting = true;
  for (const p of at) {
    const bulb = MeshBuilder.CreateSphere('bulb', { diameter: 0.06, segments: 10 }, scene);
    bulb.position.copyFrom(p); bulb.material = bulbMat; bulb.isPickable = false;
    const flex = MeshBuilder.CreateCylinder('flex', { diameter: 0.008, height: 2.75 - p.y, tessellation: 6 }, scene);
    flex.position.set(p.x, (2.75 + p.y) / 2 + 0.03, p.z); flex.material = mats.black; flex.isPickable = false;
    const l = new PointLight('lamp', p.add(V(0, -0.05, 0)), scene);
    l.diffuse = LAMP; l.specular = LAMP; l.intensity = 0; l.range = 12;
    lights.push({ bulb, flex, light: l });
  }
  return {
    lights,
    set(on, level = 1) { for (const x of lights) { x.bulb.setEnabled(on); x.flex.setEnabled(on); x.light.setEnabled(on); x.light.intensity = on ? 7 * level : 0; } },
  };
}

/** Dust in the still air of the room, seen only where light falls. Motes at least ~3 px at arm's length (no sparkle). */
export function createDust(scene, box) {
  const tex = new DynamicTexture('mote', { width: 32, height: 32 }, scene, false);
  const g = tex.getContext();
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 32, 32); tex.update(); tex.hasAlpha = true;
  const ps = new ParticleSystem('dust', 500, scene);
  ps.particleTexture = tex;
  ps.minEmitBox = box[0]; ps.maxEmitBox = box[1];
  ps.emitter = V(0, 0, 0);
  ps.minSize = 0.006; ps.maxSize = 0.011;
  ps.minLifeTime = 20; ps.maxLifeTime = 40;
  ps.emitRate = 25; ps.preWarmCycles = 400; ps.preWarmStepOffset = 5;
  ps.direction1 = V(-0.01, -0.004, -0.01); ps.direction2 = V(0.01, 0.006, 0.01);
  ps.minEmitPower = 0.3; ps.maxEmitPower = 0.8;
  ps.gravity = V(0, -0.0008, 0);
  ps.blendMode = ParticleSystem.BLENDMODE_ADD;
  ps.color1 = new Color4(1, 0.8, 0.55, 0.0); ps.color2 = new Color4(1, 0.8, 0.55, 0.0); ps.colorDead = new Color4(0, 0, 0, 0);
  ps.start();
  return {
    ps,
    /** How much light there is in the room (0..1) and its colour. */
    set(level, color) {
      const a = Math.min(0.5, level * 0.4);
      ps.color1.set(color.r, color.g, color.b, a); ps.color2.set(color.r, color.g * 0.95, color.b * 0.9, a * 0.6);
      ps.colorDead.copyFrom(ps.color1);
      for (const p of ps.particles) p.color.set(color.r, color.g, color.b, a);
    },
  };
}
