// Adult blue-footed booby, in metres, +z towards the bill. Side and front references:
// https://www.allaboutbirds.org/guide/Blue-footed_Booby/id
// https://commons.wikimedia.org/wiki/File:Blue-footed_Booby_(4885195974).jpg
import { VertexData } from '@babylonjs/core';

// The number is also the material selector in the plumage shader.
const coat = 0, wing = 1, flight = 2, tail = 3, bill = 4, eye = 5, foot = 6, claw = 7;

// Smooth through the measured sections without introducing visible ring edges.
function spline(rings, steps) {
  const result = [];
  for (let i = 0; i < rings.length - 1; i++) {
    const a = rings[Math.max(i-1,0)], b = rings[i], c = rings[i+1], d = rings[Math.min(i+2,rings.length-1)];
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      result.push(b.map((v,j) => v + .5*t*((c[j]-a[j]) + t*((2*a[j]-5*v+4*c[j]-d[j]) + t*(3*(v-c[j])+d[j]-a[j])))));
    }
  }
  return [...result, rings.at(-1)];
}

export function boobyMesh(ground, variant) {
  const positions = [], indices = [], detail = [];
  function vertex(x,y,z,kind,u,v) {
    positions.push(x,y,z);
    detail.push(kind,u,v,variant);
  }
  function connect(a,b,c,d) {
    indices.push(a,b,c, b,d,c);
  }
  // Sections are [x,y,z,half-width,half-depth,tilt]. Tilt carries the
  // cross-section from the horizontal back up into the vertical neck.
  function loft(kind, rings, sides = 16, steps = 2) {
    const rows = spline(rings,steps);
    const base = positions.length/3;
    rows.forEach(([x,y,z,rx,ry,tilt=0], j) => {
      const angle = tilt * Math.PI/180;
      for (let i=0; i<sides; i++) {
        const a = i * Math.PI*2 / sides;
        const h = Math.sin(a)*ry;
        vertex(x+Math.cos(a)*rx, y+h*Math.cos(angle), z-h*Math.sin(angle), kind, Math.cos(a), j/(rows.length-1));
        if (!j) continue;
        const b = base + j*sides, u = b+i, v = b+(i+1)%sides;
        connect(u,v,u-sides,v-sides);
      }
    });
  }

  // Continuous rump, breast, nape and crown. The breast projects farther
  // than the throat. The long back descends into a narrow tail root.
  loft(coat, [
    [0,.144,-.271,.004,.004,20], [0,.153,-.222,.057,.039,23],
    [0,.178,-.155,.088,.073,24], [0,.209,-.084,.106,.102,26],
    [0,.245,-.019,.112,.123,34], [0,.291,.040,.105,.119,46],
    [0,.333,.084,.092,.099,60], [0,.371,.109,.075,.079,78],
    [0,.409,.119,.059,.066,91], [0,.444,.114,.054,.062,94],
    [0,.478,.111,.057,.068,90], [0,.510,.117,.061,.073,90],
    [0,.535,.121,.056,.067,90], [0,.557,.119,.041,.049,90],
    [0,.570,.117,.021,.027,90], [0,.574,.116,.0002,.0002,90],
  ], 40, 4);

  for (const s of [-1,1]) {
    // Tertials overlap the dark folded primaries. The shoulder is tucked
    // into the flank, with its leading edge well behind the white bib.
    loft(wing, [
      [s*.04,.153,-.259,.002,.002],[s*.063,.18,-.215,.019,.029],
      [s*.087,.215,-.154,.025,.05],[s*.100,.247,-.092,.029,.075],
      [s*.099,.279,-.017,.029,.084],[s*.096,.302,.042,.025,.071],
      [s*.086,.315,.078,.017,.047],[s*.078,.318,.104,.011,.023],
      [s*.066,.314,.115,.001,.002],
    ],24,3);
    for (let k=0; k<8; k++) {
      const t=k/7;
      // Stacked flight feathers, longest at the folded wing tip.
      const tip = -.337 + t*.206;
      loft(flight, [
        [s*(.031+t*.065),.112+.116*t,tip,.001,.001],
        [s*(.046+t*.061),.125+.119*t,tip+.030,.007,.012],
        [s*(.09+t*.031),.166+.123*t,-.15+t*.095,.014,.023],
        [s*.117,.225+t*.101,-.042+t*.045,.013,.022],
        [s*.101,.28+.05*t,.04,.002,.005],
      ],10,2);
    }
    for (let k=0; k<5; k++) {
      const t=(k+.5)/5;
      loft(tail, [
        [s*.047*t,.066+.047*t,-.436+.093*t*t,.002,.001],
        [s*.046*t,.083+.04*t,-.379+.073*t*t,.012,.004],
        [s*.041*t,.144,-.227,.016,.006],
        [s*.028*t,.182,-.148,.015,.007],
      ],10,2);
    }
  }

  // Long, narrow mandibles, a flat base below the eye, a slightly downturned tip.
  loft(bill, [
    [0,.498,.142,.042,.024],[0,.503,.166,.044,.029],
    [0,.503,.19,.035,.026],[0,.496,.228,.026,.019],
    [0,.486,.272,.017,.013],[0,.475,.313,.008,.007],
    [0,.466,.329,.001,.001],
  ],24,3);
  for (const s of [-1,1]) {
    // Iris and pupil are drawn on one convex cap facing slightly forward.
    const base = positions.length/3;
    for (let j=0;j<=6;j++) {
      const r = .011*j/6;
      for (let i=0;i<24;i++) {
        const a = i*Math.PI/12, u = r*Math.cos(a), v = r*Math.sin(a);
        const out = .0045*(1-(j/6)**2);
        vertex(s*(.049+.76*out-.65*u),.521+v,.159+.65*out+.76*u,eye,u,v);
        if (j) {
          const b=base+j*24, k=b+i, l=b+(i+1)%24;
          connect(k,l,k-24,l-24);
        }
      }
    }
    // Feathered trousers taper to the exposed tarsus. Stagger the feet.
    const x = s*.055, z = s*.012*(variant ? -1 : 1);
    const y = ground(x,z);
    loft(coat, [[x,.102,z,.015,.018,90],[x,.141,z,.032,.045,90],[x,.195,z,.036,.046,90]],16,3);
    loft(foot, [[x,y+.008,z,.014,.018,90],[x,y+.027,z-.004,.010,.011,90],
      [x,.085,z-.009,.009,.010,90],[x,.106,z-.005,.012,.014,90],[x,.128,z,.012,.013,90]],14,2);

    // Four toes joined by three scalloped webs. Sample the same local lava
    // plane as the ankle so the webbing rests on the ledge.
    const toes = [[-.046,.044],[-.021,.104],[.023,.121],[.068,.087]];
    const point = ([dx,dz],t) => [x+s*dx*t,z+dz*t];
    for (const toe of toes) {
      const rings = [0,.25,.68,.91,1].map(t => {
        const [px,pz] = point(toe,t), r = .007-.0038*t;
        return [px,ground(px,pz)+r+.002,pz,r,r*.8];
      });
      loft(foot,rings,10);
      const [px,py,pz] = rings.at(-1);
      loft(claw, [[px,py,pz,.003,.003],[px+s*toe[0]*.06,py-.003,pz+.008,.0003,.0003]],8);
    }
    for (let j=1;j<toes.length;j++) {
      const base = positions.length/3;
      for (let k=0;k<=6;k++) {
        for (let i=0;i<=8;i++) {
          const u=i/8, t=k/6*(.97-.14*Math.sin(u*Math.PI));
          const a=point(toes[j-1],t), b=point(toes[j],t);
          const px=a[0]+(b[0]-a[0])*u, pz=a[1]+(b[1]-a[1])*u;
          vertex(px,ground(px,pz)+.002+.006*(1-t),pz,foot,u,t);
          const v=base+k*9+i;
          if (i && k) connect(v-10,v-9,v-1,v);
        }
      }
    }
  }
  const data = new VertexData();
  data.positions = new Float32Array(positions);
  data.indices = new Uint16Array(indices);
  data.normals = new Float32Array(positions.length);
  VertexData.ComputeNormals(data.positions, data.indices, data.normals);
  return { data, detail: new Float32Array(detail) };
}
