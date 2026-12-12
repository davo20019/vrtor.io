// A pair on the lava beside the channel. Adult proportions and plumage:
// https://www.allaboutbirds.org/guide/Blue-footed_Booby/id
import { Mesh, Ray, Vector3, VertexData } from '@babylonjs/core';
import { COMMON, shader } from './water.js';

export function nestingPair(scene, look, ground, root) {
  shader('galBooby', `
attribute vec3 position, normal, plumage;
uniform mat4 world, viewProjection;
uniform float time;
varying vec3 vP, vN, vColor, local;
void main() {
  local = position;
  // The neck turns slowly, independently for each bird.
  float t = time + world[3].z * 5.0;
  float a = (0.38 * sin(0.85*t) + 0.13 * sin(2.4*t)) * smoothstep(0.31, 0.48, position.y);
  mat2 turn = mat2(cos(a), -sin(a), sin(a), cos(a));
  vec3 p = position, n = normal;
  p.xz = turn * (p.xz - vec2(0., 0.12)) + vec2(0., 0.12);
  n.xz = turn * n.xz;
  vP = (world * vec4(p, 1.)).xyz;
  vN = mat3(world) * n;
  vColor = plumage;
  gl_Position = viewProjection * vec4(vP, 1.);
}`, `
varying vec3 vP, vN, vColor, local;
${COMMON}
void main() {
  vec3 n = normalize(vN);
  if (dot(n, eye - vP) < 0.) n = -n;
  vec3 stripe = local * vec3(160., 18., 135.);
  float detail = 1. - smoothstep(.18, .65, length(fwidth(stripe)));
  float streak = (noise3(stripe) - .5) * detail;
  vec3 base = vColor * (1. + streak * smoothstep(.25, .46, local.y));
  gl_FragColor = screen(through_(lit(base, n, vP), vP), 1.);
}`);
  const material = look.make('galBooby', { attributes: ['position', 'normal', 'plumage'] });
  material.backFaceCulling = false;
  const positions = [], indices = [], colors = [];
  // Sections along the body, each with centre x/y/z and two radii.
  function shape(color, rings, vertical = false) {
    const first = positions.length / 3;
    const sides = 16;
    rings.forEach(([x, y, z, width, height], j) => {
      for (let i = 0; i < sides; i++) {
        const a = 2 * Math.PI * i / sides, h = Math.sin(a) * height;
        positions.push(x + Math.cos(a) * width, y + (vertical ? 0 : h), z + (vertical ? h : 0));
        colors.push(...(typeof color === 'function' ? color(j, Math.sin(a)) : color));
        if (!j) continue;
        const u = first + j * sides + i, v = first + j * sides + (i + 1) % sides;
        indices.push(u, v, u - sides, v, v - sides, u - sides);
      }
    });
  }
  const brown = [0.066, 0.041, 0.027], white = [0.81, 0.78, 0.69], blue = [0.015, 0.43, 0.72];
  shape((j, h) => h > 0.52 && j < 5 ? brown : white, [
    [0,.24,-.40,.001,.001], [0,.24,-.23,.065,.033], [0,.23,-.12,.10,.088],
    [0,.22,0,.125,.137], [0,.24,.105,.11,.125], [0,.25,.17,.075,.083], [0,.25,.2,.001,.001],
  ]);
  shape(j => j < 2 ? white : [0.30,0.235,0.17], [
    [0,.24,.095,.089,.092], [0,.33,.09,.083,.084], [0,.414,.10,.052,.064],
    [0,.485,.129,.056,.073], [0,.525,.14,.067,.081], [0,.566,.13,.047,.061], [0,.58,.13,.001,.001],
  ], true);
  shape([.135,.18,.20], [[0,.512,.167,.05,.04],[0,.505,.23,.035,.028],[0,.488,.358,.002,.002]]);
  for (const s of [-1, 1]) {
    shape(brown, [[s*.034,.27,-.36,.001,.001],[s*.084,.26,-.18,.028,.042],
      [s*.108,.253,-.066,.035,.072],[s*.112,.255,.043,.029,.078],[s*.087,.28,.106,.008,.009]]);
    const x = s * .052;
    shape(blue, [[x,.012,.005,.013,.013],[x,.076,-.02,.012,.013],[x,.13,.018,.018,.016]], true);
    shape(blue, [[x,.015,-.018,.01,.008],[x,.012,.061,.044,.012],[x,.009,.11,.038,.005]]);
    for (const edge of [-1,0,1]) {
      shape(blue, [[x,.019,.01,.006,.006],[x+edge*.041,.012,.1,.006,.007],[x+edge*.043,.01,.121-.016*Math.abs(edge),.001,.001]]);
    }
    for (const [r, color] of [[.012,[.65,.55,.17]],[.007,[.002,.002,.002]]]) {
      const xx = s * (.06 + (.012-r));
      shape(color, [[xx,.526,.168-r,.001,.001],[xx,.526,.168,r*.62,r],[xx,.526,.168+r,.001,.001]]);
    }
  }
  const data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  data.normals = [];
  VertexData.ComputeNormals(positions, indices, data.normals);
  const pair = [];
  for (const [x,z,yaw,scale] of [[31.86,-22.3,-1.08,1],[31.91,-21.3,-2.35,.93]]) {
    const ray = new Ray(new Vector3(x, 5, z), Vector3.Down(), 5);
    const hit = scene.pickWithRay(ray, m => ground.includes(m));
    if (!hit?.pickedPoint) continue;
    const bird = new Mesh('blue-footed-booby', scene);
    data.applyToMesh(bird);
    bird.setVerticesData('plumage', colors, false, 3);
    bird.material = material;
    bird.position.copyFrom(hit.pickedPoint);
    bird.rotation.y = yaw;
    bird.scaling.setAll(scale);
    bird.parent = root;
    bird.isPickable = false;
    pair.push(bird);
  }
  return pair;
}
