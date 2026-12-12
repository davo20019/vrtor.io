// Darwin's Theatre: the boulder field round the ledge at 18 m, built here so each rock is a rock. In 2021-2025 divers'
// footage (assets-src/galapagos/darwin.md, section 5) the bottom is packed basalt boulders 0.5 to 3 m: blocky with
// rounded edges, not domes; lying against and on top of each other, with dark gaps between them, cobbles at their feet
// and pale sand only in the pockets. Their skin: a short olive turf on the tops, pink coralline crust and maroon
// encrustation down the sides, white specks of barnacles and hydroid bases everywhere.
//
// The two-metre navigation grid misses individual rocks, so the real triangles round the station are rasterised once
// for floor clearance (heightAt) and for the crevice shading.
import { Mesh, RawTexture, Texture, Vector4, VertexData } from '@babylonjs/core';
import { CreateIcoSphereVertexData } from '@babylonjs/core/Meshes/Builders/icoSphereBuilder.js';
import { COMMON, REFRACTION, shader } from './water.js';
import { crustTexture } from './crust.js';

const size = 512, width = 32, scale = size / width;

function raster(data, heights, x0, z0) {
  const p = data.positions, f = data.indices;
  for (let i = 0; i < f.length; i += 3) {
    const a = 3*f[i], b = 3*f[i+1], c = 3*f[i+2];
    const ax = (p[a]-x0)*scale, az = (p[a+2]-z0)*scale;
    const bx = (p[b]-x0)*scale, bz = (p[b+2]-z0)*scale;
    const cx = (p[c]-x0)*scale, cz = (p[c+2]-z0)*scale;
    const det = (bx-ax)*(cz-az) - (cx-ax)*(bz-az);
    if (Math.abs(det) < 1e-7) continue;
    const right = Math.min(size-1, Math.max(ax,bx,cx));
    const bottom = Math.min(size-1, Math.max(az,bz,cz));
    for (let j = Math.max(0, Math.ceil(Math.min(az,bz,cz))); j <= bottom; j++) {
      for (let k = Math.max(0, Math.ceil(Math.min(ax,bx,cx))); k <= right; k++) {
        const u = ((k-ax)*(cz-az)-(j-az)*(cx-ax))/det;
        const v = ((j-az)*(bx-ax)-(k-ax)*(bz-az))/det;
        if (u < 0 || v < 0 || u+v > 1) continue;
        const h = p[a+1]*(1-u-v) + p[b+1]*u + p[c+1]*v;
        heights[j*size+k] = Math.max(heights[j*size+k], h);
      }
    }
  }
}

// Babylon duplicates each triangle corner for UV seams. Textures here are projected from world space, so share those
// vertices: the rocks stay closed when they are reshaped.
const spheres = new Map();
export function sphere(subdivisions) {
  if (spheres.has(subdivisions)) return spheres.get(subdivisions);
  const s = CreateIcoSphereVertexData({ subdivisions, flat: false });
  const seen = new Map(), positions = [], indices = [];
  for (const i of s.indices) {
    const point = s.positions.slice(3*i, 3*i+3);
    const key = Array.from(point, x => Math.round(x*1e5)).join(',');
    if (!seen.has(key)) {
      seen.set(key, positions.length/3);
      positions.push(...point);
    }
    indices.push(seen.get(key));
  }
  const out = { positions, indices };
  spheres.set(subdivisions, out);
  return out;
}

/**
 * One basalt boulder's shape, about a unit across: the meeting of 8 to 13 random planes (the faces it broke along)
 * with the edges between them worn round, a flatter underside, and a little lumpiness. Unit-scale positions.
 */
function boulderShape(subdivisions, random, wear) {
  const { positions: unit } = sphere(subdivisions);
  const planes = [[1,0,0,1.2],[-1,0,0,1.2],[0,1,0,1.2],[0,-1,0,1.2],[0,0,1,1.2],[0,0,-1,1.2],[0,-1,0,.55+.2*random()]];
  const k = 6 + Math.floor(random()*5);
  for (let i = 0; i < k; i++) {
    const z = 2*random()-1, a = random()*Math.PI*2, s = Math.sqrt(1-z*z);
    // Upper faces a little more often: the tops are what the turf and the diver see.
    planes.push([s*Math.cos(a), Math.abs(z)*.6 + z*.4, s*Math.sin(a), .64 + .3*random()]);
  }
  for (const n of planes) { const l = Math.hypot(n[0],n[1],n[2]); n[0] /= l; n[1] /= l; n[2] /= l; }
  // A smooth maximum of the planes: larger `wear` gives sharper edges.
  const P = wear, phase = random()*20;
  const out = new Float32Array(unit.length);
  let mean = 0;
  for (let i = 0; i < unit.length; i += 3) {
    const x = unit[i], y = unit[i+1], z = unit[i+2];
    let sum = 0;
    for (const n of planes) {
      const t = (x*n[0] + y*n[1] + z*n[2]) / n[3];
      if (t > 0) sum += t ** P;
    }
    let r = sum ** (-1/P);
    r *= 1 + .045*Math.sin(5.3*x + phase)*Math.cos(4.1*z + 1.7*y) + .03*Math.sin(9*y + 7*x + phase) + .025*Math.sin(13*z - 11*y + 2*phase);
    out[i] = x*r; out[i+1] = y*r; out[i+2] = z*r;
    mean += Math.hypot(x, z) * r;
  }
  mean /= unit.length / 3;
  for (let i = 0; i < out.length; i++) out[i] /= mean;
  return out;
}

/** Smooth normals of a closed, star-shaped mesh (vertices first..), facing out from c. */
export function outwardNormals(pos, indices, first, count, c) {
  const n = new Float32Array(count * 3);
  for (let i = 0; i < indices.length; i += 3) {
    const A = 3*indices[i], B = 3*indices[i+1], D = 3*indices[i+2];
    const ux = pos[B]-pos[A], uy = pos[B+1]-pos[A+1], uz = pos[B+2]-pos[A+2];
    const vx = pos[D]-pos[A], vy = pos[D+1]-pos[A+1], vz = pos[D+2]-pos[A+2];
    let nx = uy*vz-uz*vy, ny = uz*vx-ux*vz, nz = ux*vy-uy*vx;
    const mx = (pos[A]+pos[B]+pos[D])/3 - c[0], my = (pos[A+1]+pos[B+1]+pos[D+1])/3 - c[1], mz = (pos[A+2]+pos[B+2]+pos[D+2])/3 - c[2];
    if (nx*mx + ny*my + nz*mz < 0) { nx = -nx; ny = -ny; nz = -nz; }
    for (const j of [indices[i], indices[i+1], indices[i+2]]) {
      const o = 3*(j - first);
      n[o] += nx; n[o+1] += ny; n[o+2] += nz;
    }
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i+1], n[i+2]) || 1;
    n[i] /= l; n[i+1] /= l; n[i+2] /= l;
  }
  return n;
}

const SECTORS = 10;

/**
 * The boulders, cobbles and pebbles round the station, in pie slices so the ones behind you are not drawn. Bigger
 * rocks rest on the floor and against each other (each is rasterised into the heights as it lands); small ones gather
 * at their feet and in the pockets. Also returns where things can live on them.
 */
function rubble(scene, root, centre, seaward, heights, x0, z0, bed, floorAt, random, material) {
  const slices = Array.from({ length: SECTORS + 1 }, () => ({ pos: [], nrm: [], idx: [], stone: [] }));
  const rocks = [], spots = { crevice: [], face: [], top: [] };
  let triangles = 0;
  // A low, patchy field: where it is high the boulders leave a sand pocket.
  // The ledge stop's eye: LEDGE_EYE (darwin.js) over the floor at the station.
  const eyeY = floorAt(centre.x, centre.z) + .6;
  const pocket = (x, z) => .5 + .5*Math.sin(x*.55 + 1.3*Math.sin(z*.41)) * Math.cos(z*.47 - .8*Math.sin(x*.33));

  function add(x, z, r, { fixed = false, sub } = {}) {
    if (bed(x, z) == null) return false;
    const d = Math.hypot(x-centre.x, z-centre.z);
    if (d < (fixed ? r + .35 : r > .16 ? 1.3*r + .4 : r + .06)) return false;
    // Seaward of the station the divers look out over the edge from the top of the ridge: lower rocks there.
    const out = ((x-centre.x)*seaward[0] + (z-centre.z)*seaward[1]) / Math.max(d, 1e-3);
    if (!fixed && out > .35 && d < 8.5) r *= .5 + .5*Math.min(1, Math.max(0, (d - 4)/4.5));
    // Rest on what is already there: the floor and the boulders below.
    const around = [[0,0],[.55,0],[-.55,0],[0,.55],[0,-.55]].map(([a,b]) => bed(x + a*r, z + b*r));
    if (around.some(v => v == null)) return false;
    const low = Math.min(...around), high = Math.max(...around);
    // Not on the wall, not perched on a peak, and piles stay low.
    if (!fixed && high - low > (r > .16 ? 1.3*r + .3 : .45*r + .02)) return false;
    if (!fixed && r > .16) {
      if (rocks.some(b => Math.hypot(x-b.x, z-b.z) < .62*(r+b.r))) return false;
      if (high - floorAt(x, z) > .9) return false;
    }
    const h = r*(.55 + .35*random()), w = r*(.7 + .3*random());
    let y = (r > .16 ? .4*high + .6*low : low) - h*(.18 + .22*random());
    const subdivisions = sub ?? (r < .07 ? 1 : r < .2 ? (d < 5 ? 2 : 1) : r < .4 ? (d < 4 ? 3 : 2) : d < 4.5 ? 4 : d < 7.5 ? 3 : 2);
    const unit = boulderShape(subdivisions, random, r < .2 ? 4 : 7 + 8*random());
    const angle = random()*Math.PI, co = Math.cos(angle), si = Math.sin(angle);
    // A slight tilt: boulders lie as they fell.
    const tx = (random()-.5)*.3, tz = (random()-.5)*.3;
    const k = d < 3 ? SECTORS : Math.floor(((Math.atan2(z-centre.z, x-centre.x)/Math.PI + 1)/2) * SECTORS) % SECTORS;
    const s = slices[k];
    const first = s.pos.length / 3;
    const placed = [];
    for (let i = 0; i < unit.length; i += 3) {
      const a = unit[i]*r, b = unit[i+1]*h, c = unit[i+2]*w;
      placed.push(x + a*co - c*si, y + b + tx*a + tz*c, z + a*si + c*co);
    }
    // Leave the diver's own spot (and the ledge stop's eye height) clear.
    const intrudes = () => {
      for (let i = 0; i < placed.length; i += 3) {
        if (Math.hypot(placed[i]-centre.x, placed[i+2]-centre.z) < .5 && placed[i+1] > floorAt(centre.x, centre.z) - .05) return true;
      }
      return false;
    };
    if (!fixed && intrudes()) return false;
    // Keep the view out to the blue open from the ledge (all three tour views look out over it): ahead of the diver,
    // within about 50 degrees either side of seaward, no rock comes higher than a line a little below the eye.
    let over = 0;
    for (let i = 0; i < placed.length; i += 3) {
      const ex = placed[i]-centre.x, ez = placed[i+2]-centre.z;
      const ahead = ex*seaward[0] + ez*seaward[1], side = Math.abs(-ex*seaward[1] + ez*seaward[0]);
      if (ahead > .6 && side < .3 + 1.2*ahead) over = Math.max(over, placed[i+1] - (eyeY - .25 - .06*ahead));
    }
    // Boulders there settle deeper into the rubble instead (half buried at most); smaller ones are simply not put there.
    if (over > 0 && !fixed && (r <= .16 || over > .5*h)) return false;
    for (let i = 1; over > 0 && i < placed.length; i += 3) placed[i] -= over;
    if (over > 0) y -= over;
    // The ridge stones framing the view are narrowed along the ground until they clear it.
    for (let k = 0; fixed && k < 20 && intrudes(); k++) {
      for (let i = 0; i < placed.length; i += 3) {
        placed[i] = x + (placed[i]-x)*.95;
        placed[i+2] = z + (placed[i+2]-z)*.95;
      }
    }
    for (let i = 0; i < placed.length; i += 3) {
      s.pos.push(placed[i], placed[i+1], placed[i+2]);
      s.stone.push(x, y, z, r);
    }
    const local = sphere(subdivisions).indices;
    const indices = local.map(i => first + i);
    for (const i of indices) s.idx.push(i);
    triangles += local.length / 3;
    const count = unit.length / 3;
    const n = outwardNormals(s.pos, indices, first, count, [x, y + .1*h, z]);
    for (const v of n) s.nrm.push(v);
    if (r > .16) {
      rocks.push({ x, z, r });
      raster({ positions: s.pos.slice(first*3), indices: local }, heights, x0, z0);
      // Where life sits: low on the sides (urchins in the crevices), the upper sides (hydroids), the tops.
      for (let i = 0; i < count; i++) {
        const P = 3*(first+i), ny = n[3*i+1];
        const over = s.pos[P+1] - floorAt(s.pos[P], s.pos[P+2]);
        const spot = [s.pos[P], s.pos[P+1], s.pos[P+2], n[3*i], ny, n[3*i+2], d];
        if (ny > -.15 && ny < .5 && over < .32) spots.crevice.push(spot);
        else if (ny > .05 && ny < .8 && over > .25) spots.face.push(spot);
        else if (ny >= .8) spots.top.push(spot);
      }
    }
    return true;
  }

  // A ridge of boulders along the ledge to either side of the diver and behind, open water in front, as divers lie in
  // the footage. [ahead, to the left, radius]
  for (const [ahead, left, r] of [[-.2,1.25,.74],[0,-1.2,.72],[-1.25,.4,.69],[-1.1,-1,.6],[-.4,2.5,.62],[.1,-2.6,.6],[-2.2,1.8,.84]]) {
    add(centre.x + ahead*seaward[0] - left*seaward[1], centre.z + ahead*seaward[1] + left*seaward[0], r, { fixed: true, sub: 4 });
  }
  // Boulders, biggest first so the small ones fill in round them; bigger farther out, where the haze takes the detail.
  const tries = 4200;
  for (let i = 0; i < tries; i++) {
    const a = random()*Math.PI*2, d = 1.2 + 14.3*Math.sqrt(random());
    const x = centre.x + d*Math.cos(a), z = centre.z + d*Math.sin(a);
    if (pocket(x, z) > .8 && random() < .85) continue;
    const big = 1 - i/tries;
    add(x, z, .17 + (.42 + .4*Math.min(1, d/10))*big*(.5 + .5*random()));
  }
  // Cobbles at the feet of the boulders and in the gaps.
  for (const b of rocks.slice()) {
    if (Math.hypot(b.x-centre.x, b.z-centre.z) > 11) continue;
    const start = random()*6.28, n = 3 + Math.floor(random()*5);
    for (let i = 0; i < n; i++) {
      const a = start + random()*3.2, d = b.r*(.95 + random()*.4);
      add(b.x + d*Math.cos(a), b.z + d*Math.sin(a), .05 + .13*random()**2);
    }
  }
  // Pebbles and shell rubble in the sand pockets near the station.
  for (let i = 0; i < 150; i++) {
    const a = random()*Math.PI*2, d = 1 + 8*Math.sqrt(random());
    const x = centre.x + d*Math.cos(a), z = centre.z + d*Math.sin(a);
    for (let k = 0; k < 6; k++) add(x + (random()-.5)*1.2, z + (random()-.5)*1.2, .025 + .07*random()**3);
  }
  const meshes = slices.filter(s => s.idx.length).map((s, i) => {
    const data = new VertexData();
    data.positions = new Float32Array(s.pos);
    data.normals = new Float32Array(s.nrm);
    data.indices = s.pos.length/3 > 65535 ? new Uint32Array(s.idx) : new Uint16Array(s.idx);
    const mesh = new Mesh(`theatre-rubble-${i}`, scene);
    data.applyToMesh(mesh);
    mesh.setVerticesData('stone', new Float32Array(s.stone), false, 4);
    mesh.parent = root;
    mesh.isPickable = false;
    mesh.material = material;
    return mesh;
  });
  return { meshes, spots, triangles, rocks };
}

export function buildTheatre(scene, root, look, site, centre, seaward = [.88, -.48]) {
  const heights = new Float32Array(size*size).fill(-Infinity);
  const x0 = centre.x - width/2, z0 = centre.z - width/2;
  for (const name of site.names) {
    const {lo,hi,cover} = site.index[name];
    if (cover && hi[0] >= x0 && hi[2] >= z0 && lo[0] <= x0+width && lo[2] <= z0+width)
      raster(site.get(name).data, heights, x0,z0);
  }
  const at = (h) => (x, z) => {
    const i = Math.round((x-x0)*scale), j = Math.round((z-z0)*scale);
    if (i < 0 || j < 0 || i >= size || j >= size) return null;
    const v = h[j*size+i];
    return Number.isFinite(v) ? v : null;
  };
  const bed = at(heights);
  let seed = 8567;
  const random = () => ((seed = (Math.imul(1664525,seed)+1013904223) >>> 0) / 4294967296);
  const seabed = heights.slice();
  const place = at(seabed);
  const floorAt = (x, z) => place(x, z) ?? -99;
  // The stones' material first: Babylon draws opaque meshes grouped by material in the order they were made, so the
  // floor hidden behind the boulders is then rejected by the depth test instead of shaded and painted over.
  const stones = floorMaterial(look, true);
  const floor = floorMaterial(look);
  const { meshes, spots, triangles, rocks } = rubble(scene, root, centre, seaward, heights, x0, z0, bed, floorAt, random, stones);

  // Red: how much of the sky the neighbouring rock hides (crevices, the lee of boulders).
  const bytes = new Uint8Array(size*size*4);
  const neighbours = [1,-1,size,-size,size+1,size-1,-size+1,-size-1];
  for (let i = 0; i < heights.length; i++) {
    let shade = 0;
    const x = i % size, z = Math.floor(i / size);
    if (x >= 14 && z >= 14 && x < size-14 && z < size-14 && Number.isFinite(heights[i])) {
      for (const offset of neighbours) {
        const slope = Math.max(0, heights[i+offset]-heights[i],
          (heights[i+4*offset]-heights[i])/4, (heights[i+13*offset]-heights[i])/13);
        shade += Math.min(1, slope*scale*.82);
      }
    }
    // Area shadow from the rock profile, offset away from the sun; shelter under overhangs, even on level sand.
    let shadow = 0;
    if (x > 0 && z > 0 && x < size-20 && z < size-20) {
      for (let k = 0; k < 7; k++) {
        const delta = heights[i+k*(size+1)] - seabed[i] - k*.16;
        shadow = Math.max(shadow, Math.min(1, delta*3));
      }
    }
    bytes[4*i] = Math.min(255, shade*44 + shadow*110);
    // Green: on the ledge, where loose sand collects between the boulders (divers' footage: pale pockets everywhere).
    // Only in hollows and on the level: not on the tops of the mounds the site's own boulders make.
    if (Number.isFinite(seabed[i]) && x >= 14 && z >= 14 && x < size-14 && z < size-14) {
      let sum = 0, n = 0;
      for (const offset of neighbours) for (const k of [6, 12]) {
        const v = seabed[i + k*offset];
        if (Number.isFinite(v)) { sum += v; n++; }
      }
      const rise = n ? seabed[i] - sum/n : 0;
      bytes[4*i+1] = 255 * Math.min(1, Math.max(0, .5 - rise*6));
    }
  }
  const texture = RawTexture.CreateRGBATexture(bytes, size, size, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  texture.wrapU = texture.wrapV = Texture.CLAMP_ADDRESSMODE;
  const crust = crustTexture(scene);
  for (const m of [floor, stones]) {
    m.setTexture('minerals', texture);
    m.setTexture('crust', crust);
    m.setVector4('ledgeMap', new Vector4(x0, z0, 1/width, .5/size));
  }
  /** Sand at x, z near the station: no rock raised over the floor there. */
  const bare = (x, z) => {
    const a = bed(x, z), b = place(x, z);
    return a !== null && b !== null && a - b < .01;
  };
  return { bed, bare, material: floor, meshes, spots, rocks, triangles };
}

// Rock and sand under 18 m of water. Detail comes from the crust texture (crust.js) in metres on the surface, in two
// rotated scales so the tiling never lines up, filtered by its mipmaps far off. No thresholds in the shader: every
// mask is already in the texture, so far off it averages to the colour the eye would see.
const FLOOR_FRAGMENT = `
varying vec3 vP, vN;
varying float vCover;
uniform sampler2D minerals, crust;
uniform vec4 ledgeMap;
${COMMON}
vec4 tri(vec3 p, vec3 w) {
  return texture2D(crust, p.zy) * w.x + texture2D(crust, p.xz) * w.y + texture2D(crust, p.xy) * w.z;
}
vec3 weights(vec3 n) { vec3 w = n*n; w *= w; return w / dot(w, vec3(1.)); }
void main() {
  vec3 n = normalize(vN);
  vec2 uv = (vP.xz - ledgeMap.xy)*ledgeMap.z + ledgeMap.w;
  float edge = max(abs(uv.x-.5), abs(uv.y-.5));
  vec4 ledge = texture2D(minerals, uv) * (1. - smoothstep(.41,.48,edge));
  float ao = ledge.r;
#ifdef STONES
  // The top of each separate rock gets the open water above it.
  ao *= 1. - smoothstep(-.32,.6,n.y);
#endif
  vec3 p = vP - vec3(ledgeMap.x, -18., ledgeMap.y);
  mat3 turn = mat3(.80,.48,.36, -.60,.64,.48, 0.,-.60,.80);
  vec3 q = turn * p;
  vec3 w = weights(n), wq = weights(turn * n);
  // Fine (a 0.55 m tile), coarse (2.1 m, turned) and the lie of the community (9 m, seen from above).
  vec4 a = tri(p / .55, w);
  vec4 b = tri(q / 2.1 + .31, wq);
  vec4 m = texture2D(crust, p.xz / 9.3 + .61);
  // Turf on what faces up, thinning down the sides; where it thins, the crusts show.
  float turfy = smoothstep(-.3, .55, n.y + .7*(b.a - .5) + .35*(m.b - .5));
  vec3 turf = mix(vec3(.072,.068,.045), vec3(.150,.140,.095), .65*b.b + .35*m.g) * (.78 + .44*a.b);
  vec3 basalt = vec3(.030,.030,.033) * (.8 + .5*a.a);
  // Pink-magenta coralline over a mauve-grey crust, maroon encrustation in larger patches on the sides.
  vec3 sides = mix(vec3(.11,.075,.085), vec3(.30,.10,.17), a.r);
  sides = mix(sides, vec3(.13,.025,.035), b.r * .75);
  vec3 c = mix(mix(basalt, sides, .85), turf, turfy);
  // Coralline breaks through the turf in patches too.
  c = mix(c, vec3(.34,.12,.20), a.r * (.25 + .35*m.r) * turfy);
  // Barnacles, the white bases and stalks of hydroids, worm tubes: pale specks everywhere, most on the sides.
  c = mix(c, vec3(.40,.39,.36), a.g * (.18 + .22*(1. - turfy)));
  c *= .72 + .56*a.a;
  float sand = 0.;
#ifndef STONES
  // Sand in the pockets and on the flats: pale shell and coral sand, coarse, with grit, shell bits and dark pebbles.
  float flatness = smoothstep(.72,.93,n.y);
  sand = smoothstep(.12,.38, vCover*.01 + .12*(m.a-.5) + .1*flatness);
  sand = max(sand, ledge.g * smoothstep(.22,.62, m.a + .32));
  sand *= flatness * step(0.,vCover) * (1. - .3*ao);
  vec4 g = texture2D(crust, p.xz / .33 + .17);
  vec4 g2 = texture2D(crust, q.xz / 1.3);
  vec3 grains = vec3(.64,.59,.50) * (.66 + .42*g.b + .16*g2.b) * (.88 + .24*m.b);
  // Shell grit, dark basalt pebbles and pink coralline bits, a centimetre or two each.
  grains = mix(grains, vec3(.82,.79,.72), g.g * g2.a * .8);
  grains = mix(grains, vec3(.30,.12,.15), g.g * (1. - g2.a) * .5);
  grains = mix(grains, vec3(.10,.10,.10), g2.g * .4);
  c = mix(c, grains, sand);
#endif
  vec3 relief = vec3(a.a - .5, a.b - .5, b.a - .5) * (.75 - .45*sand) + vec3(b.b - .5, 0., a.r - .5) * .25;
  vec3 normal = normalize(n + relief);
  vec3 color = lit(c, normal, vP);
  color *= mix(.42, 1., smoothstep(-.51,.88,n.y)) * (1. - .8*ao);
  // Blue-green light scattered into the lee of the boulders.
  color += c * vec3(.020,.030,.034) * (1. - ao);
  gl_FragColor = screen(through_(color, vP), 1.);
}`;

function floorMaterial(look, stones = false) {
  const name = stones ? 'galTheatreStones' : 'galTheatre';
  shader(name, `
attribute vec3 position, normal;
${stones ? 'attribute vec4 stone;' : 'attribute float cover;'}
uniform mat4 viewProjection;
uniform float time;
uniform vec3 eye;
${REFRACTION}
varying vec3 vP, vN;
varying float vCover;
void main() {
  vec3 at = position;
${stones ? `  // A stone only a few pixels across sinks into the floor before it can twinkle.
  float keep = smoothstep(.006, .012, stone.w / max(.01, length(stone.xyz - eye)));
  at = mix(stone.xyz - vec3(0., stone.w, 0.), at, keep);
  vCover = -1.;` : '  vCover = cover;'}
  vP = at;
  vN = normal;
  gl_Position = viewProjection * apparent(vec4(at,1.));
}`, `${stones ? '#define STONES\n' : ''}${FLOOR_FRAGMENT}`);
  return look.make(name, {
    attributes: ['position', 'normal', stones ? 'stone' : 'cover'], uniforms: ['ledgeMap'], samplers: ['minerals', 'crust'],
  });
}
