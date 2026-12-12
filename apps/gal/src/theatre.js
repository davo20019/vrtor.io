// Darwin's Theatre. The two-metre navigation grid misses individual rocks.
// Rasterise the actual triangles around the station once, including the new
// basalt and rubble, for floor clearance and crevice shading.
import { Mesh, RawTexture, Texture, Vector4, VertexData } from '@babylonjs/core';
import { CreateIcoSphereVertexData } from '@babylonjs/core/Meshes/Builders/icoSphereBuilder.js';
import { COMMON, REFRACTION, shader } from './water.js';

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

// One batch of uneven, partly buried stones. Angular warping gives each
// stone its own profile while keeping coincident vertices joined.
function rubble(scene, root, centre, bed, random) {
  // Babylon duplicates each triangle corner for UV seams. We project
  // textures from world space, so share those vertices before scattering.
  const shapes = [1, 2, 4].map(subdivisions => {
    const sphere = CreateIcoSphereVertexData({ subdivisions, flat: false });
    const seen = new Map(), positions = [], indices = [];
    for (const i of sphere.indices) {
      const point = sphere.positions.slice(3*i, 3*i+3);
      const key = Array.from(point, x => Math.round(x*1e5)).join(',');
      if (!seen.has(key)) {
        seen.set(key, positions.length/3);
        positions.push(...point);
      }
      indices.push(seen.get(key));
    }
    return { positions, indices };
  });
  const pos = [], normals = [], indices = [], cover = [];
  const rocks = [];
  function add(x, z, r) {
    const y = bed(x,z);
    if (y == null || Math.hypot(x-centre.x, z-centre.z) < r + (r > .16 ? .35 : .06)) return;
    // Avoid balancing a new slab on a peak of the underlying mesh.
    if (r > .22 && [bed(x+r,z), bed(x-r,z), bed(x,z+r), bed(x,z-r)].some(v => v < y-r*.65)) return;
    if (rocks.some(b => Math.hypot(x-b.x,z-b.z) < .64*(r+b.r))) return;
    if (r > .16) rocks.push({x,z,r});
    const shape = shapes[r < .085 ? 0 : r < .31 ? 1 : 2];
    const h = r*(.48 + .47*random()), w = r*(.63 + .37*random());
    const angle = random()*Math.PI, co = Math.cos(angle), si = Math.sin(angle);
    const phase = random()*19, base = pos.length / 3;
    const p = shape.positions;
    for (let i = 0; i < p.length; i += 3) {
      const a = p[i], b = p[i+1], c = p[i+2];
      const bump = 1 + .16*Math.sin(4*a+phase)*Math.cos(5*c+b) + .09*Math.cos(6*b+phase+2*c);
      const u = a*r*bump, v = c*w*bump;
      pos.push(x+u*co-v*si, y+h*(b*bump-.22+.23*a), z+u*si+v*co);
      const nx = a/r, ny = b/h, nz = c/w, len = Math.hypot(nx,ny,nz);
      normals.push((nx*co-nz*si)/len, ny/len, (nx*si+nz*co)/len);
      cover.push(-1);
    }
    for (const index of shape.indices) indices.push(base + index);
  }
  // A ridge to either side of the diver and a narrow sandy opening.
  for (const [dx,dz,r] of [[.21,1.18,.74],[-.44,-1.05,.72],[1.52,.48,.75],
    [-1.16,.44,.69],[.64,-1.56,.53],[2.32,.36,.59],[1.66,-2.52,.84]]) {
    add(centre.x+dx,centre.z+dz,r);
  }
  for (let i = 0; i < 290; i++) {
    const a = random()*Math.PI*2, d = 1 + random()*11;
    add(centre.x+d*Math.sin(a), centre.z+d*Math.cos(a), .2 + .76*random()**2);
  }
  for (const b of rocks.slice()) {
    const start = random()*6.28;
    for (let i = 0; i < 8; i++) {
      const a = start + random()*2.6;
      const d = b.r*(.88+random()*.45);
      add(b.x+d*Math.sin(a), b.z+d*Math.cos(a), .036+.121*random()**2);
    }
  }
  for (let i = 0; i < 135; i++) {
    const x = centre.x + (random()-.5)*16, z = centre.z + (random()-.5)*16;
    for (let k = 0; k < 9; k++) add(x+random()-.5, z+random()-.5, .022+.145*random()**3);
  }
  const data = new VertexData();
  data.positions = new Float32Array(pos);
  data.normals = new Float32Array(normals);
  data.indices = pos.length/3 > 65535 ? new Uint32Array(indices) : new Uint16Array(indices);
  const mesh = new Mesh('theatre-rubble', scene);
  data.applyToMesh(mesh);
  mesh.setVerticesData('cover', new Float32Array(cover), false, 1);
  mesh.parent = root;
  mesh.isPickable = false;
  return { mesh, data };
}

export function buildTheatre(scene, root, look, site, centre) {
  const heights = new Float32Array(size*size).fill(-Infinity);
  const x0 = centre.x - width/2, z0 = centre.z - width/2;
  for (const name of site.names) {
    const {lo,hi,cover} = site.index[name];
    if (cover && hi[0] >= x0 && hi[2] >= z0 && lo[0] <= x0+width && lo[2] <= z0+width)
      raster(site.get(name).data, heights, x0,z0);
  }
  function bed(x,z) {
    const i = Math.round((x-x0)*scale), j = Math.round((z-z0)*scale);
    if (i < 0 || j < 0 || i >= size || j >= size) return null;
    const h = heights[j*size+i];
    return Number.isFinite(h) ? h : null;
  }
  let seed = 8567;
  const random = () => ((seed = (Math.imul(1664525,seed)+1013904223) >>> 0) / 4294967296);
  const seabed = heights.slice();
  const { mesh, data } = rubble(scene, root, centre, bed, random);
  raster(data, heights, x0,z0);

  // Red stores the fraction of the sky obscured by neighbouring basalt.
  // The other channels supply independent, mip-filtered mineral grain.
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
    // Area shadow from the rock profile, offset away from the sun.
    // Include shelter under overhangs, even on otherwise level sand.
    let shadow = 0;
    if (x > 0 && z > 0 && x < size-20 && z < size-20) {
      for (let k = 0; k < 7; k++) {
        const delta = heights[i+k*(size+1)] - seabed[i] - k*.16;
        shadow = Math.max(shadow, Math.min(1, delta*6));
      }
    }
    bytes[4*i] = Math.min(255, shade*44 + shadow*175);
    for (let j=1; j<4; j++) bytes[4*i+j] = random()*256;
  }
  const texture = RawTexture.CreateRGBATexture(bytes, size, size, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  texture.wrapU = texture.wrapV = Texture.WRAP_ADDRESSMODE;
  const material = floorMaterial(look);
  material.setTexture('minerals', texture);
  material.setVector4('ledgeMap', new Vector4(x0, z0, 1/width, .5/size));
  mesh.material = material;
  return { bed, material, mesh };
}

// No screen-space height derivatives. The rock detail stays in metres on
// the surface, with rotated projections and hardware filtering at distance.
function floorMaterial(look) {
  shader('galTheatre', `
attribute vec3 position, normal;
attribute float cover;
uniform mat4 viewProjection;
uniform float time;
uniform vec3 eye;
${REFRACTION}
varying vec3 vP, vN;
varying float vCover;
void main() {
  vP = position;
  vN = normal;
  vCover = cover;
  gl_Position = viewProjection * apparent(vec4(position,1.));
}`, `
varying vec3 vP, vN;
varying float vCover;
uniform sampler2D minerals;
uniform vec4 ledgeMap;
${COMMON}
vec3 grains(vec3 p, vec3 weight) {
  return texture2D(minerals, p.zy).gba * weight.x
       + texture2D(minerals, p.xz).gba * weight.y
       + texture2D(minerals, p.xy).gba * weight.z;
}
void main() {
  vec3 n = normalize(vN);
  vec3 w = n*n;
  w *= w;
  w /= dot(w, vec3(1.));
  vec2 uv = (vP.xz - ledgeMap.xy)*ledgeMap.z + ledgeMap.w;
  float edge = max(abs(uv.x-.5), abs(uv.y-.5));
  float ao = texture2D(minerals, uv).r * (1. - smoothstep(.41,.48,edge));
  // The top of each separate rock receives direct light.
  if (vCover < 0.) ao *= 1. - smoothstep(-.32,.6,n.y);
  vec3 p = vP - vec3(ledgeMap.x, -18., ledgeMap.y);
  mat3 rotation = mat3(.80,.48,.36, -.60,.64,.48, 0.,-.60,.80);
  vec3 q = rotation * p;
  vec3 rotated = rotation * n;
  rotated *= rotated;
  rotated *= rotated;
  rotated /= dot(rotated,vec3(1.));
  vec3 mottling = grains(p*.0065, w);
  vec3 chips = grains(q*.038 + .009*mottling, rotated);
  vec3 flecks = grains(p*.165 + chips*.003, w);
  vec3 grit = grains(q*.82, rotated);
  float growth = .56*mottling.g + .30*chips.r + .14*flecks.b;
  float beds = noise(p.xz*.77 + mottling.r*.26);
  float shell = smoothstep(.69,.89,flecks.r*.69+grit.b*.31);
  vec3 basalt = vec3(.048,.051,.052) * (.7 + .6*mottling.r);
  vec3 turf = mix(vec3(.079,.105,.057), vec3(.23,.206,.126), chips.b);
  vec3 crust = mix(basalt, turf, smoothstep(.3,.59,growth + n.y*.07));
  crust = mix(crust, vec3(.34,.156,.185), smoothstep(.63,.81,mottling.b*.7 + chips.g*.3));
  crust = mix(crust, vec3(.49,.46,.35), shell*.74);
  crust *= .48 + .47*flecks.g + .42*grit.r + .2*chips.r;
  // A thin layer of shell sand collects on the flatter parts of the shelf.
  float flatness = smoothstep(.75,.965,n.y);
  float sand = smoothstep(.14,.65,vCover*.01 + .31*(growth-.45) + .21*flatness) * flatness * step(0.,vCover);
  sand *= smoothstep(.02,.56,beds + .31*(mottling.b-.5)) * (1.-.78*ao);
  float ripple = sin(dot(p.xz,vec2(13.,22.)) + 2.7*beds + .45*mottling.r);
  vec3 sediment = vec3(.34,.285,.248)*(.51+.39*grit.g+.25*flecks.b+.16*beds+.1*ripple);
  vec3 base = mix(crust, sediment, sand);
  vec3 relief = .32*(chips-.5) + .27*(flecks-.5) + .21*(grit-.5);
  vec3 normal = normalize(n + relief * (1. - .79*sand));
  vec3 color = lit(base,normal,vP);
  color *= mix(.39,1.,smoothstep(-.51,.88,n.y)) * (1.-.85*ao);
  // Diffuse blue-green fill in the lee of the boulders.
  color += base * vec3(.031,.022,.014) * (1.-ao);
  gl_FragColor = screen(through_(color,vP),1.);
}`);
  return look.make('galTheatre', {
    attributes: ['position','normal','cover'], uniforms: ['ledgeMap'], samplers: ['minerals'],
  });
}
