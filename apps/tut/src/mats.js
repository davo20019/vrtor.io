// Materials. The textures are drawn (assets-src/tut/textures.py); colours are from the cards and Lucas's chemistry:
// white limestone, grey gypsum plaster, gold leaf on gesso, black resin, white paint, calcite, ebony.
import { Color3, PBRMaterial, Texture } from '@babylonjs/core';
import { layGround, weather } from '@vrtor/nature';
import { dusty } from './dust.js';

const BASE = import.meta.env.BASE_URL;
const lin = (hex) => Color3.FromHexString(hex).toLinearSpace();

export function createMaterials(scene) {
  const tex = (name, { normal = false } = {}) => {
    const t = new Texture(`${BASE}tex/${name}.ktx2`, scene, { noMipmap: false, invertY: false, samplingMode: Texture.TRILINEAR_SAMPLINGMODE });
    t.anisotropicFilteringLevel = 4;
    if (normal) t.gammaSpace = false;
    return t;
  };
  const ready = [];
  // On a slow line the order matters: what you see at the top of the steps loads first, its relief next, then the
  // rest (passage, doors below, the room) while you look round and walk down.
  const FIRST = ['cliff_albedo', 'rock_albedo', 'door4_albedo'];
  const SECOND = ['plaster_albedo', 'gravel_normal', 'cliff_normal', 'rock_normal', 'door4_normal', 'plaster_normal'];
  const later = [[], []];
  const names = new Set();
  const when = (list, fn) => { list.forEach((n) => names.add(n)); const k = list.filter(Boolean).reduce((a, n) => Math.min(a, FIRST.includes(n) ? -1 : SECOND.includes(n) ? 0 : 1), 9); if (k < 0) fn(); else later[k].push(fn); };
  const pbr = (name, { color = '#ffffff', rough = 0.8, metal = 0, albedo = null, normal = null, mr = null, level = 1, uv = 1, cull = true, emissive = null } = {}) => {
    const m = new PBRMaterial(name, scene);
    m.albedoColor = lin(color);
    m.roughness = rough; m.metallic = metal;
    m.maxSimultaneousLights = 4;
    m.environmentIntensity = 0;
    m.useHorizonOcclusion = false;
    m.useRadianceOverAlpha = false;
    m.backFaceCulling = cull;
    if (albedo) when([albedo], () => { m.albedoTexture = tex(albedo); m.albedoTexture.uScale = m.albedoTexture.vScale = uv; ready.push(m.albedoTexture); });
    if (normal) when([normal], () => { m.bumpTexture = tex(normal, { normal: true }); m.bumpTexture.level = level; m.bumpTexture.uScale = m.bumpTexture.vScale = uv; ready.push(m.bumpTexture); });
    if (mr) when([mr], () => {
      m.metallicTexture = tex(mr); m.metallicTexture.uScale = m.metallicTexture.vScale = uv; ready.push(m.metallicTexture);
      m.useRoughnessFromMetallicTextureGreen = true; m.useMetallnessFromMetallicTextureBlue = true; m.useRoughnessFromMetallicTextureAlpha = false;
      m.roughness = 1; m.metallic = 1;
    });
    if (emissive) m.emissiveColor = lin(emissive);
    return m;
  };
  const M = {
    // Rock: "a white, amorphous limestone containing flint". A touch warmer outside, where the sun and dust are.
    rock: pbr('rock', { color: '#f7f5f0', rough: 0.95, albedo: 'rock_albedo', normal: 'rock_normal', level: 1.35 }),
    rockOut: pbr('rock-out', { color: '#f2e3cc', rough: 0.95, albedo: 'rock_albedo', normal: 'rock_normal', level: 0.7 }),
    rubble: pbr('rubble', { color: '#d8d0c2', rough: 0.95, albedo: 'rock_albedo', normal: 'rock_normal', level: 1.6, cull: false }),
    step: pbr('step', { color: '#f0e2cb', rough: 0.95, albedo: 'rock_albedo', normal: 'rock_normal', level: 0.8 }),
    stepRepaired: pbr('step-repaired', { color: '#d9d3c8', rough: 0.9, albedo: 'plaster_albedo', normal: 'plaster_normal', level: 1 }),
    jamb: pbr('jamb', { color: '#ddd6cb', rough: 0.9, albedo: 'plaster_albedo', normal: 'plaster_normal', level: 1 }),
    cliff: pbr('cliff', { color: '#f4e2c6', rough: 1, albedo: 'cliff_albedo', normal: 'cliff_normal', level: 1.3 }),
    ground: pbr('ground', { color: '#fff4e4', rough: 1, normal: 'gravel_normal', level: 0.35 }),
    chips: pbr('chips', { color: '#ffffff', rough: 0.95, albedo: 'chips_albedo', normal: 'chips_normal', level: 1.2 }),
    // Gypsum plaster: "a light-coloured grey plaster ... the grey colour is due to the presence of a little unburned fuel".
    plaster: pbr('plaster', { color: '#e6e1d8', rough: 0.88, albedo: 'plaster_albedo', normal: 'plaster_normal', level: 0.8 }),
    // The first doorway stands in the shade at the foot of the stair, which the light model doesn't darken by itself.
    door4: pbr('door4', { color: '#c9c4ba', rough: 0.9, albedo: 'door4_albedo', normal: 'door4_normal', level: 0.3 }),
    door13: pbr('door13', { rough: 0.9, albedo: 'door13_albedo', normal: 'door13_normal', level: 0.3 }),
    door28: pbr('door28', { rough: 0.9, albedo: 'door28_albedo', normal: 'door28_normal', level: 0.25 }),
    door171: pbr('door171', { rough: 0.9, albedo: 'door171_albedo', normal: 'door171_normal', level: 0.3, cull: false }),
    beam: pbr('beam', { color: '#5a4630', rough: 0.85 }),
    lintel: pbr('lintel', { color: '#d9d4c8', rough: 0.9 }),     // whitewashed (Lucas)
    wood: pbr('wood', { color: '#8a6a45', rough: 0.8 }),
    black: pbr('black', { color: '#000000', rough: 1 }),
    // Gold leaf over gesso: a warm metal, rubbed and dusty in places.
    gilt: pbr('gilt', { color: '#ffcf86', metal: 1, rough: 0.32, normal: 'gilt_normal', mr: 'gilt_mr', level: 0.6, uv: 3 }),
    chariot: pbr('chariot-gold', { color: '#f4c27c', metal: 1, rough: 0.4, normal: 'gilt_normal', level: 0.6, uv: 3 }),
    cow: pbr('cow', { albedo: 'cow_albedo', mr: 'cow_mr', normal: 'gilt_normal', level: 0.5, uv: 3 }),
    resin: pbr('resin', { color: '#0b0907', rough: 0.22 }),        // black resin, glossy
    ebony: pbr('ebony', { color: '#130d09', rough: 0.4 }),
    ivory: pbr('ivory', { color: '#e9dcc0', rough: 0.45 }),
    white: pbr('white', { color: '#e9e3d6', rough: 0.9, normal: 'plaster_normal', level: 0.7, uv: 0.5 }), // whitewash on wood
    painted: pbr('painted', { color: '#efe4cc', rough: 0.7 }),     // the painted chest's ivory ground
    teal: pbr('teal', { color: '#1f4a45', rough: 0.6 }),
    redwood: pbr('redwood', { color: '#6a2a16', rough: 0.55 }),
    calcite: pbr('calcite', { color: '#efe6d2', rough: 0.3 }),
    blue: pbr('blue', { color: '#14204a', rough: 0.25 }),          // blue glass and paste
    crystal: pbr('crystal', { color: '#8a6d4a', rough: 0.05 }),
    eye: pbr('eye', { color: '#f2eee6', rough: 0.2 }),
    tongue: pbr('tongue', { color: '#8a2a1e', rough: 0.4 }),
    bronze: pbr('bronze', { color: '#b0793f', metal: 1, rough: 0.45 }),
    linen: pbr('linen', { color: '#b8a888', rough: 1 }),
    reed: pbr('reed', { color: '#9c7f4e', rough: 0.95 }),
    leaves: pbr('leaves', { color: '#4a4528', rough: 1 }),
    leather: pbr('leather', { color: '#5e3a22', rough: 0.9 }),
    pottery: pbr('pottery', { color: '#9a4b2c', rough: 0.7 }),
    yellow: pbr('yellow', { color: '#d9a636', rough: 0.6 }),
    wax: pbr('wax', { color: '#efe7d4', rough: 0.5, emissive: '#2a1d10' }),
    tin: pbr('tin', { color: '#8c8a86', metal: 1, rough: 0.35 }),
  };
  // The wadi's floor: pale dust and limestone chips, trodden and swept in drifts, not one gravel repeated to the cliffs.
  layGround(M.ground, { amount: 1.7, bare: '#cdb691', size: 2.4, strength: 0.9 });
  weather(M.ground, { stains: 0.5, runs: 0, grain: 0, stain: '#c9b7a0' });
  weather(M.rockOut, { stains: 0.35, runs: 0.08, grain: 0.1, stain: '#c4ac8a' });
  // The passage's rock is the same stone, kept as its own mesh so lights can tell the rooms apart.
  // No environment map: fully metallic gold would read black except where a lamp glints. Gold leaf on gesso still
  // scatters some light, so let half of it through as diffuse.
  for (const k of ['gilt', 'chariot', 'cow', 'bronze', 'tin']) M[k].metallic = 0.5;
  // Fine dust lies on every floor and top surface in the room, and in the hollows (dust.js).
  dusty(M.rock, { top: 0.55, hollow: 0, wear: 0 });
  dusty(M.white, { top: 0.6, hollow: 0, wear: 0.2, wearColor: [0.32, 0.24, 0.16] });
  M.passRock = M.rock;
  M.ready = ready;
  M.total = () => names.size;
  /** Ask for the next batch of textures: the steps' relief, then everything else. */
  M.loadNext = () => { const fns = later.shift() ?? []; fns.forEach((f) => f()); return later.length > 0 || fns.length > 0; };
  return M;
}
