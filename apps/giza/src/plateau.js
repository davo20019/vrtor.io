// The plateau round the Great Pyramid: the real ground out to 13 km, the cemeteries, temples, roads and the city today,
// or the plateau Khufu's builders left about 2560 BC. Everything is loaded after the page is up: near ground first.
import { Color3, Texture, TransformNode } from '@babylonjs/core';
import { MOORING, buildKhufu } from './plateau-built.js';
import { cutSquare, groundMaterial, groundMesh, groundTextures, heightOf, readSite, walkingFloors } from './plateau-ground.js';
import { createCityLights, createStars } from './plateau-night.js';
import { createStones, groundPlan } from './plateau-stones.js';
import { QUEENS, buildCity, buildRoads, buildRuins } from './plateau-ruins.js';
import { loadSphinx } from './plateau-sphinx.js';
import { stone } from './world.js';

const BASE = import.meta.env.BASE_URL;

/**
 * Builds the plateau into the scene. Resolves when the near ground can be stood on; `ready` resolves when the rest is
 * in. Returns { floors, setEra('today' | 'built'), setVisible(bool), setNight(bool), update(eye), groundY(x, z),
 * harbour: { position, heading }, material, shadowCasters, ready }. The 2560 BC plateau is made the first time it is
 * asked for; onFloors([mesh]) and onCasters([mesh]), if set on the result, are then told of its floor and stonework.
 */
export async function buildPlateau(scene, opts = {}) {
  const buffer = await fetch(`${BASE}site/site.bin`).then((r) => {
    if (!r.ok) throw new Error('The plateau could not load.');
    return r.arrayBuffer();
  });
  const site = readSite(buffer);
  const picture = (file) => {
    const t = new Texture(`${BASE}site/${file}`, scene);
    t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE;
    t.anisotropicFilteringLevel = 8;
    return t;
  };
  const textures = groundTextures(scene);
  const nearMat = groundMaterial(scene, 'plateau-ground', textures, { macro: { texture: picture('near.jpg'), ...site.nearPic } });
  const height = heightOf(site.near);
  const groundY = (x, z) => height(x, z) ?? -42;
  const root = new TransformNode('plateau', scene), today = new TransformNode('plateau-today', scene);
  today.parent = root;
  const open = cutSquare(site.near, 112);
  const near = groundMesh(scene, 'plateau-near', open, site.nearPic, nearMat);
  near.parent = today;
  site.nearOpen = open;
  const floors = walkingFloors(scene, open, 1000);

  let era = 'today', visible = true, night = false;
  let city = null, stones = null, stars = null, lights = null, khufu = null;
  const apply = () => {
    root.setEnabled(visible);
    today.setEnabled(era === 'today');
    for (const f of floors) f.setEnabled(visible);
    stones?.setVisible(visible && era === 'today');
    if (city) city.material.emissiveColor = night ? new Color3(1.6, 1.4, 1.1) : Color3.Black();
    lights?.setEnabled(visible && night && era === 'today');
    stars?.mesh.setEnabled(visible && night);
    khufu?.root.setEnabled(visible && era === 'built');
    if (khufu) khufu.paving.setEnabled(visible && era === 'built');
  };
  const casters = [];
  const own = (m, parent = today, cast = false) => {
    m.parent = parent;
    m.isPickable = false;
    m.receiveShadows = cast;
    m.freezeWorldMatrix();
    if (cast) casters.push(m);
    return m;
  };

  const out = {
    floors, groundY, material: nearMat, shadowCasters: casters,
    harbour: MOORING,
    setEra(e) {
      if (e !== era) stars?.set(e);
      era = e;
      if (e === 'built' && !khufu) makeKhufu();
      apply();
    },
    setVisible(v) { visible = v; apply(); },
    setNight(v) { night = v; apply(); },
    /** Call now and then with the visitor's eye: moves the loose stones to lie round it. */
    update(eye, light) { if (visible && era === 'today') stones?.update(eye, light); },
    dispose() { root.dispose(); },
  };
  function makeKhufu() {
    const at = new TransformNode('plateau-built', scene);
    at.parent = root;
    const b = buildKhufu(scene, { site, textures, height, queens: QUEENS, white: opts.casing ?? stone(scene, 'built-casing', { albedo: 'fine_albedo.jpg', normal: 'fine_normal.jpg', bump: 0.5 }) });
    for (const m of [...b.ground, b.water, b.paving]) own(m, at);
    own(b.stone, at, true);
    b.ground[0].receiveShadows = b.paving.receiveShadows = true;
    // The court's paving is stood on.
    b.paving.isPickable = true;
    floors.push(b.paving);
    khufu = { root: at, ...b };
    out.onFloors?.([b.paving]);
    out.onCasters?.([b.stone]);
  }
  const later = () => new Promise((r) => setTimeout(r, 0));
  out.ready = (async () => {
    await later();
    const farMat = groundMaterial(scene, 'plateau-far-ground', textures, { macro: { texture: picture('far.jpg'), ...site.farPic } });
    own(groundMesh(scene, 'plateau-far', site.far, site.farPic, farMat));
    await later();
    const ruins = buildRuins(scene, site, height, nearMat);
    ruins.feet.material = opts.fine ?? stone(scene, 'site-casing', { albedo: 'fine_albedo.jpg', normal: 'fine_normal.jpg', tile: 1 });
    for (const m of ruins.walls) own(m, today, true);
    own(ruins.sand, today, true);
    own(ruins.feet, today, true);
    await later();
    const rockMat = opts.rock ?? stone(scene, 'site-rock', { albedo: 'fine_albedo.jpg', normal: 'out_stone_normal.jpg', tile: 1 });
    stones = createStones(scene, height, groundPlan(site), rockMat);
    for (const m of stones.meshes) m.parent = today;
    const roadMat = groundMaterial(scene, 'plateau-road', textures);
    roadMat.zOffset = -1;
    own(buildRoads(scene, site, height, roadMat)).receiveShadows = true;
    const beds = groundMaterial(scene, 'plateau-bedrock', textures, { masonry: { albedo: ruins.masonry.albedoTexture, normal: ruins.masonry.bumpTexture, below: -34.6 } });
    await loadSphinx(scene, `${BASE}site/sphinx.bin`, beds).then((m) => own(m, today, true)).catch((e) => console.warn(e.message));
    const { cx, cz, extent } = site.nearPic;
    const inPicture = (x, z) => Math.max(Math.abs(x - cx), Math.abs(z - cz)) < extent / 2 - 20;
    city = buildCity(scene, site, (x, z) => height(x, z) ?? farY(x, z), inPicture);
    city.roofs.material = nearMat;
    own(city.walls);
    own(city.roofs);
    lights = createCityLights(scene, site, (x, z) => height(x, z) ?? farY(x, z));
    stars = await createStars(scene, `${BASE}site/stars.bin`).catch(() => null);
    if (era === 'built') stars?.set(era);
    apply();
  })();
  let far = null;
  function farY(x, z) {
    far ??= heightOf(site.far, 400);
    return far(x, z) ?? -42;
  }
  apply();
  return out;
}
