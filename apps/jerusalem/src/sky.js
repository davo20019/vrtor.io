// The sky over Jerusalem (31.78 N, 35.23 E) at each moment of the week, from site/sky.json
// (assets-src/jerusalem/sky_ephemeris.py: JPL DE422, Hipparcos, the Julian calendar, local mean time): the sun, the
// Passover moon with its phase and, on Friday evening, the earth's shadow on it, the planets and the stars.
import { Color3, Color4, Constants, DynamicTexture, ImageProcessingConfiguration, Mesh, MeshBuilder, StandardMaterial, Vector3, VertexBuffer, VertexData } from '@babylonjs/core';

const rad = (d) => (d * Math.PI) / 180;
/** A direction toward altitude `alt`, azimuth `az` (degrees; x east, z north). */
export const dirOf = ([alt, az]) => new Vector3(Math.sin(rad(az)) * Math.cos(rad(alt)), Math.sin(rad(alt)), Math.cos(rad(az)) * Math.cos(rad(alt)));

// Colours of the clear spring sky by the sun's altitude (degrees): zenith, horizon, the glow round the sun.
const SKY = [
  [-18, '#03060c', '#070c16', '#070c16'],
  [-10, '#081226', '#1a2338', '#2a2a3a'],
  [-6, '#14244a', '#3d4560', '#6a5060'],
  [-3, '#24396a', '#8a7878', '#d88a5a'],
  [0, '#3a5a92', '#d79e72', '#ff9a50'],
  [5, '#4a78b8', '#e2cdb0', '#ffcf8a'],
  [20, '#3f7fcf', '#c9d8e4', '#fff4dc'],
  [90, '#3a78c8', '#c2d4e2', '#fff8e8'],
];
const lerpC = (a, b, t) => Color3.Lerp(Color3.FromHexString(a), Color3.FromHexString(b), t);
function skyAt(alt) {
  let i = 0;
  while (i < SKY.length - 2 && alt > SKY[i + 1][0]) i++;
  const [a0, ...c0] = SKY[i], [a1, ...c1] = SKY[i + 1], t = Math.max(0, Math.min(1, (alt - a0) / (a1 - a0)));
  return c0.map((c, k) => lerpC(c, c1[k], t));
}

export function createSky(scene) {
  const R = 30000;
  const mesh = MeshBuilder.CreateSphere('sky', { diameter: 2 * R, segments: 48, sideOrientation: Mesh.BACKSIDE }, scene);
  const mat = new StandardMaterial('sky', scene);
  mat.disableLighting = true; mat.diffuseColor = Color3.Black(); mat.emissiveColor = Color3.White(); mat.backFaceCulling = false;
  const plain = new ImageProcessingConfiguration(); plain.toneMappingEnabled = false;
  mat.imageProcessingConfiguration = plain; mat.fogEnabled = false;
  mesh.material = mat; mesh.isPickable = false; mesh.infiniteDistance = true; mesh.applyFog = false;
  const positions = mesh.getVerticesData(VertexBuffer.PositionKind), colors = new Float32Array((positions.length / 3) * 4);

  // Stars: points at least 3.2 px across, dimmed by magnitude rather than shrunk (notes/flicker.md).
  const stars = new Mesh('stars', scene);
  const starMat = new StandardMaterial('stars', scene);
  // Added onto the sky, so a faint star is a little light, never a dark dot on the twilight.
  Object.assign(starMat, { disableLighting: true, emissiveColor: Color3.White(), diffuseColor: Color3.Black(), pointsCloud: true, pointSize: 3.2, fogEnabled: false, alphaMode: 1 });
  starMat.alpha = 0.999;
  starMat.imageProcessingConfiguration = plain;
  stars.material = starMat; stars.isPickable = false; stars.infiniteDistance = true; stars.applyFog = false;
  stars.alwaysSelectAsActiveMesh = true;

  // The moon: a disc drawn with its phase and the earth's shadow, turned so its "up" is the zenith.
  const moonTex = new DynamicTexture('moon', { width: 256, height: 256 }, scene, true);
  moonTex.hasAlpha = true;
  const moonMat = new StandardMaterial('moon', scene);
  Object.assign(moonMat, { disableLighting: true, diffuseTexture: moonTex, emissiveTexture: moonTex, useAlphaFromDiffuseTexture: true, fogEnabled: false, backFaceCulling: false });
  moonMat.imageProcessingConfiguration = plain;
  const moon = MeshBuilder.CreatePlane('moon', { size: 1 }, scene);
  moon.material = moonMat; moon.isPickable = false; moon.infiniteDistance = true; moon.applyFog = false;
  moon.billboardMode = Mesh.BILLBOARDMODE_ALL;
  // The sun: a soft disc, only seen when low and hazy.
  const sunTex = new DynamicTexture('sun-disc', { width: 128, height: 128 }, scene, true);
  { const g = sunTex.getContext(), gr = g.createRadialGradient(64, 64, 10, 64, 64, 64); gr.addColorStop(0, 'rgba(255,250,235,1)'); gr.addColorStop(0.3, 'rgba(255,236,190,0.9)'); gr.addColorStop(1, 'rgba(255,200,140,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); sunTex.hasAlpha = true; sunTex.update(); }
  const sunMat = new StandardMaterial('sun-disc', scene);
  Object.assign(sunMat, { disableLighting: true, diffuseTexture: sunTex, emissiveTexture: sunTex, useAlphaFromDiffuseTexture: true, fogEnabled: false, backFaceCulling: false });
  sunMat.imageProcessingConfiguration = plain;
  const sunDisc = MeshBuilder.CreatePlane('sun-disc', { size: 1 }, scene);
  sunDisc.material = sunMat; sunDisc.isPickable = false; sunDisc.infiniteDistance = true; sunDisc.applyFog = false; sunDisc.billboardMode = Mesh.BILLBOARDMODE_ALL;
  // The aureole: moonlight scattered forward by the air and its dust, a soft glow a few degrees round a bright moon.
  const auraTex = new DynamicTexture('moon-aura', { width: 128, height: 128 }, scene, true);
  { const g = auraTex.getContext(), gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.12, 'rgba(255,255,255,0.22)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.05)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128); auraTex.update(); }
  const auraMat = new StandardMaterial('moon-aura', scene);
  Object.assign(auraMat, { disableLighting: true, emissiveTexture: auraTex, opacityTexture: auraTex, diffuseColor: Color3.Black(), fogEnabled: false, backFaceCulling: false, alphaMode: 1 });
  auraMat.imageProcessingConfiguration = plain;
  const aura = MeshBuilder.CreatePlane('moon-aura', { size: 1 }, scene);
  aura.material = auraMat; aura.isPickable = false; aura.infiniteDistance = true; aura.applyFog = false; aura.billboardMode = Mesh.BILLBOARDMODE_ALL;
  for (const m of [moon, sunDisc]) m.renderingGroupId = 0;

  function drawMoon(s) {
    const g = moonTex.getContext(), C = 128, r = 120;
    g.clearRect(0, 0, 256, 256);
    g.save();
    g.beginPath(); g.arc(C, C, r, 0, Math.PI * 2); g.clip();
    // The face: bright highlands and the darker maria, roughly where they are (est.).
    g.fillStyle = '#e9e6dc'; g.fillRect(0, 0, 256, 256);
    g.fillStyle = 'rgba(120,118,112,0.45)';
    for (const [x, y, a, b] of [[-0.25, -0.35, 0.28, 0.22], [0.05, -0.3, 0.22, 0.18], [0.3, -0.05, 0.22, 0.26], [-0.45, 0.05, 0.25, 0.35], [-0.1, 0.15, 0.2, 0.15], [0.15, 0.35, 0.18, 0.12], [0.45, -0.3, 0.12, 0.12]]) {
      g.beginPath(); g.ellipse(C + x * r, C + y * r, a * r, b * r, 0.3, 0, Math.PI * 2); g.fill();
    }
    // Screen angles are counter-clockwise from up (the zenith); a position angle p shows at p - q (q: parallactic).
    const q = s.moonParallactic ?? 0, toXY = (pa, d) => { const a = rad(pa - q); return [C - Math.sin(a) * d, C - Math.cos(a) * d]; };
    // Phase: the dark side, a half disc and a half ellipse on the side away from the bright limb.
    const k = s.moonLit ?? 1;
    if (k < 0.995) {
      const a = rad((s.moonLimbPA ?? 0) - q);
      g.save(); g.translate(C, C); g.rotate(-a);   // bright limb now straight up
      g.fillStyle = 'rgba(16,18,26,0.96)';
      g.beginPath(); g.arc(0, 0, r + 2, 0, Math.PI, false);
      g.ellipse(0, 0, r + 2, Math.abs(1 - 2 * k) * (r + 2), 0, Math.PI, 0, k > 0.5);
      g.fill(); g.restore();
    }
    // The earth's shadow: the umbra a deep coppery red, the penumbra a soft greying round it.
    const e = s.eclipse;
    if (e && e.axis < e.penumbra + e.moonRadius) {
      const sc = r / e.moonRadius, [sx, sy] = toXY(e.shadowPA, e.axis * sc);
      const pen = g.createRadialGradient(sx, sy, e.umbra * sc, sx, sy, e.penumbra * sc);
      pen.addColorStop(0, 'rgba(40,30,30,0.55)'); pen.addColorStop(1, 'rgba(40,30,30,0)');
      g.fillStyle = pen; g.beginPath(); g.arc(sx, sy, e.penumbra * sc, 0, Math.PI * 2); g.fill();
      if (e.axis < e.umbra + e.moonRadius) {
        const um = g.createRadialGradient(sx, sy, 0, sx, sy, e.umbra * sc);
        um.addColorStop(0, 'rgba(70,22,12,0.98)'); um.addColorStop(0.96, 'rgba(110,40,22,0.95)'); um.addColorStop(1, 'rgba(150,70,40,0.85)');
        g.fillStyle = um; g.beginPath(); g.arc(sx, sy, e.umbra * sc, 0, Math.PI * 2); g.fill();
      }
    }
    g.restore();
    moonTex.update();
  }

  /** Show the sky of stop `s` (an entry of sky.json). Returns the colours the lights and fog take from it. */
  function set(s) {
    const alt = s.sun[0], [zenith, horizon, glow] = skyAt(alt);
    // A bright moon lifts the night sky a little.
    const moonUp = s.moon[0] > 0 ? Math.min(1, s.moon[0] / 20) * (s.moonLit ?? 0) : 0;
    if (alt < -6) { zenith.addInPlace(new Color3(0.02, 0.035, 0.07).scale(moonUp)); horizon.addInPlace(new Color3(0.035, 0.05, 0.08).scale(moonUp)); }
    const sd = dirOf(s.sun);
    for (let i = 0, j = 0; i < positions.length; i += 3, j += 4) {
      const l = Math.hypot(positions[i], positions[i + 1], positions[i + 2]), x = positions[i] / l, y = positions[i + 1] / l, z = positions[i + 2] / l;
      const e = Math.max(0, y), haze = Math.pow(1 - e, 4), below = Math.min(0, y);
      const g = Math.max(0, x * sd.x + y * sd.y + z * sd.z), scatter = alt > -10 ? 0.16 * g ** 6 + 0.32 * g ** 48 : 0;
      // Twilight: the glow spreads along the horizon on the sun's side.
      const band = alt < 4 && alt > -12 ? Math.max(0, x * sd.x + z * sd.z) ** 2 * (1 - Math.min(1, e * 6)) * 0.7 : 0;
      for (const [k, key] of [[0, 'r'], [1, 'g'], [2, 'b']]) {
        const base = (zenith[key] + (horizon[key] - zenith[key]) * haze) * (1 + below * 0.5);
        colors[j + k] = base + (glow[key] - base) * Math.min(1, scatter * 1.6 + band);
      }
      colors[j + 3] = 1;
    }
    mesh.setVerticesData(VertexBuffer.ColorKind, colors, true);
    scene.fogColor = horizon.clone();
    scene.clearColor = new Color4(horizon.r, horizon.g, horizon.b, 1);

    // Stars and planets, fading in through twilight.
    const show = Math.max(0, Math.min(1, (-alt - 3) / 9)) * (1 - moonUp * 0.35);
    const list = [...(s.stars ?? [])];
    for (const [name, p] of Object.entries(s.planets ?? {})) if (p[0] > 0) list.push([p[0], p[1], { venus: -4.2, jupiter: -2.3, mars: 0.5, saturn: 0.4 }[name] ?? 0]);
    if (show > 0.02 && list.length) {
      const pos = [], col = [];
      for (const [a, z, mag] of list) {
        if (a < 0.5) continue;
        if (mag > 5 - 1.4 * moonUp) continue;   // a full moon drowns the faint stars
        const d = dirOf([a, z]).scale(R * 0.9), v = Math.max(0.08, Math.min(1, Math.pow(10, -0.4 * (mag - 0.5)) ** 0.5)) * show;
        pos.push(d.x, d.y, d.z); col.push(v, v * 0.98, v * 0.95, 1);
      }
      const vd = new VertexData(); vd.positions = pos; vd.colors = col; vd.indices = pos.map((_, i) => i).slice(0, pos.length / 3);
      vd.applyToMesh(stars, true);
      stars.setEnabled(true);
    } else stars.setEnabled(false);

    // The moon, at its true size (about half a degree), when it is up.
    const md = dirOf(s.moon), size = 2 * R * 0.9 * Math.tan(rad((s.eclipse?.moonRadius ?? 0.25)));
    moon.position.copyFrom(md.scale(R * 0.9)); moon.scaling.setAll(size * (256 / 240));
    moon.setEnabled(s.moon[0] > -1);
    aura.position.copyFrom(md.scale(R * 0.89)); aura.scaling.setAll(2 * R * 0.89 * Math.tan(rad(5)));
    aura.setEnabled(s.moon[0] > 0 && alt < -6 && (s.moonLit ?? 0) > 0.5);
    auraMat.emissiveColor = new Color3(0.62, 0.66, 0.74).scale((s.moonLit ?? 0) * Math.min(1, (s.moon[0] + 1) / 12));
    drawMoon(s);
    // Low in the sky through thick air it is dimmer and warmer (est.).
    const air = Math.max(0.35, Math.min(1, (s.moon[0] + 1) / 12));
    moonMat.emissiveColor = new Color3(1, 0.9 + 0.1 * air, 0.75 + 0.25 * air).scale(alt > 0 ? 0.75 : 1).scale(0.6 + 0.4 * air);
    const sunUp = s.sun[0] > -1.5;
    sunDisc.setEnabled(sunUp && s.sun[0] < 12);
    sunDisc.position.copyFrom(sd.scale(R * 0.9)); sunDisc.scaling.setAll(2 * R * 0.9 * Math.tan(rad(1.6)));
    return { zenith, horizon, glow, moonUp };
  }
  return { mesh, stars, moon, set };
}
