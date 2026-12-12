import { Mesh, Ray, Vector3, Vector4 } from '@babylonjs/core';
import { COMMON, shader } from './water.js';
import { RELIEF } from './relief.js';
import { boobyMesh } from './boobyMesh.js';

// A bird holds its gaze, glances around, then returns to watching its mate.
// Move the bill and eye rigidly with the skull. Only the neck twists.
const vertex = `
attribute vec3 position, normal;
attribute vec4 detail;
uniform mat4 world, viewProjection;
uniform float time;
varying vec3 vP, vN, local, part;
varying float individual;
void main() {
  local = position;
  part = detail.xyz;
  individual = step(.5, detail.w);
  float t = time * (1. + .17*individual) + 8.3*individual;
  // Occasional small weight shifts, with both feet planted.
  float shift = .012*sin(.84*t+.43*sin(t*1.39));
  float look = smoothstep(.24,.64,sin(t*.81) + .32*sin(t*1.71));
  float dip = smoothstep(.6,.94,cos(t*.62));
  float head = smoothstep(.343,.456,position.y);
  float yaw = (look*.58 - .18 + .035*sin(t*2.3)) * (1.-2.*individual) * head;
  float pitch = (.08 - .27*dip + .014*sin(3.*t)) * head;
  vec3 p = position, n = normal;
  mat2 nod = mat2(cos(pitch),sin(pitch),-sin(pitch),cos(pitch));
  mat2 turn = mat2(cos(yaw),-sin(yaw),sin(yaw),cos(yaw));
  p.zy = nod * (p.zy - vec2(.11,.485)) + vec2(.11,.485);
  n.zy = nod * n.zy;
  p.xz = turn * (p.xz - vec2(0.,.114)) + vec2(0.,.114);
  n.xz = turn * n.xz;
  p.x += shift*smoothstep(.119,.43,position.y);
  p.y += .0028*sin(t*2.23)*smoothstep(.13,.32,position.y);
  p.z += head * (.052*individual + .009*sin(2.7*t));
  p.y += head * (.002*cos(2.7*t) - .041*individual);
  vP = (world * vec4(p,1.)).xyz;
  vN = mat3(world) * n;
  gl_Position = viewProjection * vec4(vP,1.);
}`;

const fragment = `
varying vec3 vP, vN, local, part;
varying float individual;
${COMMON}
${RELIEF}
// Filter out the barbs and streaks as they get smaller than a pixel.
float fibres(vec3 p, float footprint) {
  return mix(noise3(p),.5,smoothstep(.27,1.05,footprint));
}
void main() {
  vec3 q = local;
  vec3 v = normalize(eye-vP), n = normalize(vN);
  if (dot(n,v)<0.) n = -n;
  float k = part.x;
  float px = max(length(dFdx(q)),length(dFdy(q)));
  float fuzz = fibres(q*vec3(520.,245.,410.),px*480.);
  float broad = noise3(q*36.+individual);
  // Flow down the neck onto the breast and back over the folded wings.
  float axis = q.y-.50*q.z+.38*q.z*q.z;
  vec2 wingUV = vec2(axis+.18*q.x, -q.z-.4*q.y)/vec2(.28,.295);
  float head = smoothstep(.34,.494,q.y);
  float forward = q.z-mix(.019,.117,head);
  float angle = abs(q.x)+abs(forward) < .00001 ? 0. : atan(q.x,forward);
  vec2 breastUV = vec2(angle*1.27324,-q.y*7.3);
  vec2 crownUV = vec2(q.x,q.z)*10.;
  vec4 breast = coatSample(breastUV+individual*.43);
  vec4 crown = coatSample(crownUV);
  vec4 wing = coatSample(wingUV+individual*.38);
  vec4 plumage = mix(breast,crown,smoothstep(.52,.565,q.y));
  float h = 0.;
  float glint = 0.;
  vec3 brown = vec3(.052,.034,.024);
  vec3 bone = vec3(.69,.655,.584);
  vec3 color;
  if (k < .5) {
    // White throat and breast, brown mantle, cream-edged coverts on the back.
    float back = (q.y-.293)*.83 - (q.z-.013)*.57;
    float flecks = noise3(q*vec3(91.,70.,52.));
    float mantle = smoothstep(-.028,.012,back+.043*(flecks-.5)) * (1.-smoothstep(.33,.416,q.y));
    color = mix(bone,brown*(.41+.68*broad+.77*flecks),mantle);
    float bib = smoothstep(.291,.442,q.y-.47*(q.z-.106)+.018*broad) * smoothstep(.302,.389,q.y);
    // Fine radial streaking fans from the lores down the side of the nape.
    vec3 flow = q;
    flow.y += .52*(q.z-.16) - 5.*(q.z-.16)*(q.z-.16);
    flow.x += .005*broad;
    flow.y += .0015*fuzz;
    float line = fibres(flow * vec3(400.,382.,103.),px*355.);
    float down = fibres(q * vec3(348.,71.,315.),px*315.);
    float streak = mix(down,line,smoothstep(.418,.516,q.y));
    float tufts = fibres(flow*vec3(157.,143.,37.),px*142.);
    float dark = smoothstep(.31,.72,.65*streak+.12*fuzz+.23*tufts+.22*(broad-.5));
    vec3 neck = mix(vec3(.50,.423,.337),vec3(.046,.032,.022),dark);
    // Larger groups of overlapping streaks persist once individual
    // barbs recede below the pixel footprint.
    float clusters = fibres(vec3(flow.x*124.,flow.y*116.,flow.z*29.),px*112.);
    neck *= .59+.75*clusters;
    neck *= .53+.80*plumage.r+.18*plumage.b;
    color = mix(color,neck,bib);
    color *= .80+.38*plumage.r;
    // The mantle runs up to the streaked nape between the shoulders.
    float scapula = smoothstep(.26,.32,q.y)*(1.-smoothstep(.354,.407,q.y))
                  * (1.-smoothstep(.013,.054,q.z+.027*(flecks-.5)));
    color = mix(color, brown*(.92+2.2*flecks*flecks),scapula);
    color *= 1.-.23*smoothstep(.315,.399,q.y)*smoothstep(.118,.17,q.z)*(1.-smoothstep(.414,.466,q.y));
    // Slate bare skin joins the bill base to the orbital ring.
    vec2 face = (q.zy-vec2(.164,.508))/vec2(.031,.025);
    float mask = 1.-smoothstep(.88,1.07,length(face)+.09*(broad-.5));
    float eyelid = length(q.zy-vec2(.16,.521));
    float folds = .5+.5*sin(1180.*eyelid+5.*broad+2.*fuzz)*(1.-smoothstep(.01,.016,eyelid));
    vec3 slate = mix(vec3(.027,.04,.058),vec3(.091,.127,.145),broad);
    color = mix(color,slate*(.87+.22*folds+.34*(fuzz-.5)),mask);
    h = mix(.0015*plumage.g+.00053*plumage.b,.00014*folds,mask);
    color *= .82+.36*fuzz+.22*(broad-.5)+.22*(flecks-.5);
    color *= .51+.49*smoothstep(.08,.257,q.y);
    color *= 1.-.29*smoothstep(.075,.119,abs(q.x))*(1.-smoothstep(.29,.35,q.y));
  } else if (k < 3.5) {
    // Scalloped rows of smaller feathers over long folded primaries.
    h = k<1.5 ? .0032*wing.g+.00038*wing.b : .00051*wing.b;
    float strand = fibres(vec3(q.x*268.,axis*313.,q.z*35.), px*290.);
    float light = smoothstep(.19,.338,q.y-.28*q.z);
    color = mix(vec3(.022,.017,.015),vec3(.125,.089,.063),light);
    color *= .77+.53*broad+.93*(strand-.5)+.4*(fuzz-.5);
    if (k < 1.5) {
      float coverts = smoothstep(.225,.31,axis+.021*broad);
      float vanes = fibres(vec3(axis*102.,q.z*14.,q.x*38.),px*99.);
      color *= mix(.46+.87*vanes,.19+1.61*wing.r,coverts);
      color *= 1.-.28*(1.-smoothstep(.0,.09,abs(q.y-.26-.23*q.z)));
    } else {
      color *= (.36+.63*smoothstep(.0,.72,part.z)) * (1.-.51*pow(abs(part.y),5.));
      if (k>2.5) color = mix(color,bone*.74,smoothstep(.007,.037,abs(q.x)));
    }
  } else if (k < 4.5) {
    float seam = q.y - (.491 - .177*(q.z-.19) - .0017*cos(29.*q.z));
    color = mix(vec3(.052,.074,.087),vec3(.154,.184,.191),smoothstep(.154,.295,q.z));
    float grooves = fibres(q*vec3(254.,389.,27.),px*342.);
    color *= .63+.38*broad+.38*fuzz+.72*(grooves-.5);
    h = .00029*grooves;
    // Irregular horn at the base and a shallow groove along each side.
    float channel = abs(seam-.015+.048*(q.z-.18));
    color *= 1.-.39*(1.-smoothstep(.0003,.0017+px,channel));
    color += vec3(.045,.043,.041)*smoothstep(.004,.024,seam);
    color *= 1.-.85*(1.-smoothstep(.0004,.0018+px*.45,abs(seam)));
    color *= 1.-.58*smoothstep(.296,.332,q.z);
    glint = .032;
  } else if (k < 5.5) {
    float r = length(part.yz);
    float pupil = mix(.0036,.0026,individual);
    color = mix(vec3(.46,.49,.283),vec3(.009,.013,.011),smoothstep(.006,.0077,r));
    color = mix(vec3(.002,.003,.004),color,smoothstep(pupil-.0005,pupil+.0004,r));
    float radial = r < .00001 ? 0. : atan(part.y,part.z);
    float spokes = sin(radial*43.+broad*3.)*(1.-smoothstep(.0001,.0007,px));
    color *= .88+.21*spokes+.24*(broad-.5);
    glint = .19;
    color += vec3(.41)*(1.-smoothstep(.0004,.0015+px*.3,length(part.yz-vec2(.0019,.0022))))*(1.-smoothstep(.001,.004,px));
    float t = time*(1.+.17*individual)+8.3*individual;
    float lid = smoothstep(.988,.999,cos(t*1.28+.48*sin(t*.93)));
    color = mix(color,vec3(.064,.079,.075),smoothstep(.009-.011*lid,.010-.011*lid,abs(part.z)));
    glint *= 1.-lid;
  } else if (k < 6.5) {
    color = mix(vec3(.115,.274,.327),vec3(.138,.21,.263),individual*.62+smoothstep(.025,.115,q.y)*.38);
    float scales = fibres(q*vec3(192.,310.,215.),px*239.);
    color *= .65 + .32*broad + .22*fuzz + .32*(scales-.5);
    color *= .76 + .24*smoothstep(.0,.022,q.y);
  } else {
    color = vec3(.048,.042,.037);
  }
  float spread = .5*(length(dFdx(n))+length(dFdy(n)));
  n = reliefNormal(n,h,px);
  float sun = max(dot(n,sunDir),0.);
  vec3 sky = vec3(.29,.35,.425) * (.88+.56*n.y);
  if (k<3.5) sky *= .82+.33*broad;
  vec3 bounce = vec3(.106,.087,.066) * (1.-n.y);
  vec3 c = color*(sky+bounce+sunColor*sun*.75);
  float rough = sqrt(2./56.) + spread;
  float power = max(2./(rough*rough)-2.,1.);
  c += sunColor*glint*(power/54.)*pow(max(dot(n,normalize(v+sunDir)),0.),power);
  gl_FragColor = screen(through_(c,vP),1.);
}`;

export function nestingPair(scene, look, ground, root, integument) {
  shader('galBooby',vertex,fragment);
  const material = look.make('galBooby', { attributes: ['position','normal','detail'], samplers: ['integument'] });
  material.setTexture('integument',integument);
  material.backFaceCulling = false;
  const pair = [];
  const lava = (x,z) => scene.pickWithRay(new Ray(new Vector3(x,5,z),Vector3.Down(),5),
    mesh => ground.includes(mesh))?.pickedPoint?.y;
  for (const [x,z,yaw,scale] of [[31.86,-22.18,-.89,1],[31.91,-21.42,-2.41,.93]]) {
    const y = lava(x,z);
    if (y == null) continue;
    const co = Math.cos(yaw), si = Math.sin(yaw);
    // A tiny height patch under the toes avoids thousands of scene picks.
    const heights = Array.from({length: 6}, (_,i) => Array.from({length: 9}, (_,j) => {
      const u = (j-4)*.04*scale, v = (i-1)*.04*scale;
      return ((lava(x + u*co + v*si,z - u*si + v*co) ?? y)-y)/scale;
    }));
    const height = (u,v) => {
      const a = 4+u/.04, b = 1+v/.04, j = Math.floor(a), i = Math.floor(b);
      const row = k => heights[k][j]*(1+j-a)+heights[k][j+1]*(a-j);
      return row(i)*(1+i-b)+row(i+1)*(b-i);
    };
    const { data, detail } = boobyMesh(height,pair.length);
    const bird = new Mesh('blue-footed-booby',scene);
    data.applyToMesh(bird);
    bird.setVerticesData('detail', detail, false, 4);
    bird.material = material;
    bird.position.set(x,y,z);
    bird.rotation.y = yaw;
    bird.scaling.setAll(scale);
    bird.parent = root;
    bird.isPickable = false;
    ground[0].material.setVector4('perch'+pair.length, new Vector4(x,y,z,yaw));
    pair.push(bird);
  }
  return pair;
}
