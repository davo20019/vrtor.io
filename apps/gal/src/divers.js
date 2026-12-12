// Part numbers and proportions in assets-src/galapagos/divers.py.
// Shape the forelimb stroke before bending the spine, keeping the shoulders attached.
export const STROKE = `
#ifdef SP_SEALION
  if (k<2) {
    // Sweep the blades back beside the ribs and stay tucked for the glide.
    float drive = smoothstep(-.24,.96,sin(ph));
    float tuck = mix(1.07,.17,drive*amp);
    float angle = sign(h.x) * tuck * wgt;
    q = turn(q,vec3(0,1,0),angle);
    n = turn(n,vec3(0,1,0),angle);
  }
#endif
#ifdef SP_PENGUIN
  if (k<2) {
    // Sweep back at the wrist. The flippers fold alongside a resting bird.
    float angle = sign(h.x)*(.14+.81*(1.-amp)+.15*cos(ph))*wgt;
    q = turn(q,vec3(0,1,0),angle);
    n = turn(n,vec3(0,1,0),angle);
  }
#endif
`;

export const SPINE = `
#ifdef SP_SEALION
  if (part==5.) {
    // Retract the fine tips inside the cheek at distance, before deforming the head.
    float nearEye = 1.-smoothstep(1.45,3.,distance(eye,w4[3].xyz));
    p = mix(vec3(.016*sign(p.x),-.007,.477)*len,p,nearEye);
  }
  // Follow a circular arc in a turn. Rotate each section with the tangent
  // instead of shearing the muzzle and hind flippers sideways.
  float z = p.z-.097*len;
  float curve = clamp(bend,-1.,1.);
  float a = z*curve;
  if (abs(curve)>.0001) {
    p.xz = vec2((1.-cos(a))/curve+p.x*cos(a),sin(a)/curve-p.x*sin(a)+.097*len);
    n = turn(n,vec3(0,1,0),a);
  }
  float tilt = (.085*sin(.42*ph)-.045)*smoothstep(.28,.41,position.z/len);
  tilt += .105*sin(ph-.7)*smoothstep(.02,.47,-position.z/len);
  vec3 pivot = vec3(0.,0.,position.z>0. ? .31 : -.11)*len;
  p = pivot+turn(p-pivot,vec3(1,0,0),tilt);
  n = turn(n,vec3(1,0,0),tilt);
#endif
#ifdef SP_PENGUIN
  float tilt = (-.38*(1.-amp)+.045*sin(ph+.32))*smoothstep(.18,.30,p.z/len);
  vec3 pivot = vec3(0.,0.,.232*len);
  p = pivot+turn(p-pivot,vec3(1,0,0),tilt);
  n = turn(n,vec3(1,0,0),tilt);
#endif
`;

export const DIVERS = `
#if defined(SP_PENGUIN) || defined(SP_SEALION)
float softEdge(float distance_,float width,float aa) {
  return 1.-smoothstep(width-aa,width+aa,distance_);
}

// Directional fibres remain fixed to the animal. Blend them to their
// average before individual hairs or feather barbs become subpixel.
float fibres(vec3 q,float px) {
  vec3 axis = vec3(408.,432.,74.);
  float fine = (noise3(q*axis)-.5)*(1.-smoothstep(.0008,.0028,px));
  float clumps = (noise3(q*axis*.29)-.5)*(1.-smoothstep(.002,.009,px));
  return .53*fine+.47*clumps;
}

vec3 cornea(vec2 p,float px) {
  float r = length(p);
  vec3 iris = mix(vec3(.002,.0015,.0013),vec3(.101,.039,.016),smoothstep(.49,.78,r));
  iris *= 1.-.96*smoothstep(.78,.99,r);
  return iris+vec3(.20,.23,.25)*softEdge(length(p-vec2(.21,.36)),.125,.07+px)
       *(1.-smoothstep(.12,.65,px));
}
#endif

#ifdef SP_SEALION
vec3 seaLion(vec3 p,float s,float px) {
  float x=abs(p.x), y=p.y, k=floor(vPart+.5);
  float aa=.00044+px*.63;
  vec2 orbital = vec2(.57*(x-.032)+.82*(s-.067),1.2*(y-.019));
  if (k==7.) return cornea(orbital/.010,px/.010);
  if (k==5.) return mix(vec3(.33,.237,.126),vec3(.056,.033,.024),smoothstep(.023,.061,x));
  if (k==6.) {
    float slit = abs(x-.004-.46*y);
    float nose = softEdge(slit,.0019,aa)*softEdge(abs(y-.002),.006,aa);
    return mix(vec3(.046,.032,.028),vec3(.001),nose);
  }
  float fur = fibres(p,px);
  float wash = noise3(p*vec3(26.,33.,12.));
  float low = 1.-smoothstep(-.72,.22,vM.y+fur*.14);
  vec3 back = vec3(.112,.054,.035), tan_ = vec3(.376,.21,.133);
  vec3 c = mix(back,tan_,low*.78);
  c *= .68+.43*wash+.19*(1.-s);
  if (k>0. && k<5.) {
    float web = k<3. ? smoothstep(.078,.177,x) : smoothstep(.83,.93,s);
    c = mix(c,vec3(.027,.020,.016)*(.74+.53*wash),web);
    if (k<3.) c *= .57+.43*smoothstep(.066,.119,x);
  } else if (k==8.) {
    c *= .35+.44*abs(vM.x);
  } else if (s<.25) {
    float face = 1.-smoothstep(.09,.21,s);
    c = mix(c,vec3(.381,.215,.135),face*(.21+.31*wash));
    float lid = length(orbital*vec2(.89,1.12));
    c = mix(c,tan_,.63*softEdge(lid,.019,.003+aa));
    c *= 1.-.89*softEdge(lid,.012,.0016+aa);
    if (k==9.) {
      float pores = spots(vec2(s+.55*x,y+.37*x+.17*s),.0044,.15,px);
      c = vec3(.399,.255,.166)*(.64+wash*.61)*(1.-.52*pores);
      c *= .39+.61*smoothstep(.001,.009,x);
    }
    float jaw = y+.017+.125*s;
    c *= 1.-.69*softEdge(abs(jaw),.0014,aa)*(1.-smoothstep(.046,.066,s));
    if (k==10.) c *= .82+.18*wash;
  }
  // Occlusion in the fold behind each foreflipper.
  if (k==0.) c *= 1.-.31*exp(-240.*(s-.276)*(s-.276)-530.*(y+.038)*(y+.038))*smoothstep(.045,.077,x);
  return c*(1.+1.28*fur);
}
#endif

#ifdef SP_PENGUIN
vec3 penguin(vec3 p,float s,float px) {
  float x=abs(p.x), y=p.y, k=floor(vPart+.5);
  float aa=.0013+px*.64;
  vec3 black = vec3(.013,.011,.012), ivory = vec3(.684,.634,.536);
  vec2 orbit = vec2(s-.133,y-.016);
  if (k==7.) return cornea(orbit/.011,px/.011);
  if (k==6. || k==10.) {
    vec3 bill = vec3(.02,.016,.014);
    if (k==10.) bill = mix(bill,mix(ivory,vec3(.54,.23,.164),smoothstep(.065,.098,s)),smoothstep(.018,.049,s));
    return bill*(1.-.81*softEdge(abs(y+.003),.0013,aa));
  }
  if (k==3. || k==4.) return mix(black,vec3(.094,.064,.056),.72*abs(vM.y));
  float barbs = fibres(p,px);
  float flecks = (noise3(p*vec3(123.,96.,81.))-.5)*(1.-smoothstep(.003,.015,px));
  if (k==1. || k==2.) {
    float patch_ = (1.-smoothstep(-.91,-.48,vM.y))*smoothstep(.105,.164,x)*(1.-smoothstep(.244,.344,x));
    return mix(black,ivory*.64,patch_)*(.92+.52*barbs);
  }
  // The narrow white facial stripe arcs over the eye, around the cheek
  // and under the chin. It meets the dark throat bib behind the jaw.
  float arc = length(vec2((s-.144)*.80,y+.003+.17*(s-.144)));
  float stripe = softEdge(abs(arc-.039+.004*barbs+.0025*flecks),.0046,aa)*smoothstep(.11,.143,s+max(y,0.));
  float chin = (1.-smoothstep(-.035,-.024,y))*(1.-smoothstep(.151,.177,s));
  float flank = y+.006+.006*flecks+.005*barbs-.027*smoothstep(.28,.54,s);
  float belly = (1.-smoothstep(-aa,aa,flank))*smoothstep(.224,.255,s)*(1.-smoothstep(.79,.899,s));
  float band = softEdge(abs(s-.285-8.9*x*x+.006*flecks),.017,aa);
  float edge = softEdge(abs(flank+.028),.012,aa)*smoothstep(.31,.361,s);
  float speck = spots(vec2(s+.41*p.x,y-.61*x+.54*s),.068,.064,px)*smoothstep(.34,.43,s);
  float breast = belly*(1.-max(band,edge))*(1.-speck*.86);
  ivory *= .92+.19*noise3(p*vec3(35.,41.,14.));
  vec3 c = mix(black,ivory,max(breast,max(chin,stripe)));
  float skin = softEdge(length(orbit*vec2(.66,1.)),.015,aa)*smoothstep(.09,.128,s);
  float gape = softEdge(abs(y+.010-.25*(s-.093)),.008,aa)*(1.-smoothstep(.109,.128,s));
  c = mix(c,vec3(.46,.20,.155),max(skin*.78,gape));
  c *= 1.-.86*softEdge(length(orbit),.013,aa);
  return c*(1.+.56*barbs+.22*flecks);
}
#endif
`;
