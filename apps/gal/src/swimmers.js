// Colours and markings on the close-up swimmers in swimmers.py. Coordinates
// here are fractions of total length, s sampled from snout towards tail.
export const SWIMMERS = `
#ifdef SP_TURTLE
uniform sampler2D carapace;
uniform float individual;

// The scale borders grow finer and closer together towards the shoulder.
// Work in the unbent limb's frame so the pattern travels with the skin.
vec3 scales(vec2 p, float px) {
  vec2 i = floor(p), f = fract(p);
  float best = 8., next = 8., tone = 0.;
  for (int y=-1; y<=1; ++y) for (int x=-1; x<=1; ++x) {
    vec2 k = vec2(float(x),float(y));
    vec2 offset = .22 + .56*vec2(hash(i+k),hash(i+k+3.46));
    float d = length(k+offset-f);
    if (d<best) {
      next = best;
      best = d;
      tone = offset.y;
    } else next = min(d,next);
  }
  float edge = 1.-smoothstep(.03-px*.55,.14+px*.6,next-best);
  edge = mix(edge,.17,smoothstep(.32,.94,px));
  return mix(vec3(.095,.11,.115)*(.56+tone),vec3(.37,.37,.325),edge);
}
vec3 greenTurtle(vec3 p, float s, float px) {
  float x = abs(p.x);
  float part = floor(vPart+.5);
  vec2 uv = vec2(.5+p.x/.68, (s-.20)/.80);
  vec3 shell = pow(texture2D(carapace,uv).rgb,vec3(2.2));
  float rim = 1.-smoothstep(-.12,.47,vM.y);
  shell = mix(shell,vec3(.21,.155,.109)*(.76+.44*noise3(p*83.)),rim*.72);
  float folds = noise3(p*vec3(54.,48.,178.));
  float grain = noise3(p*229.);
  float fade = 1.-smoothstep(.001,.005,px);
  vec3 cream = vec3(.56,.514,.363);
  vec3 color;
  if (part<.5 || part==5.) {
    // Vary olive growth and wear between individuals while keeping the
    // plate boundaries aligned with the lip on the mesh.
    vec3 seed = vec3(individual,0.,individual*.74);
    float bloom = noise3(p*8.+seed);
    float scuff = noise3(p*38.+seed);
    float algae = smoothstep(.56,.86,bloom+.17*(scuff-.5));
    shell *= mix(vec3(.76,.91,.86),vec3(1.24,1.06,.89),bloom);
    shell = mix(shell,vec3(.068,.088,.026)*(.72+.53*scuff),.52*algae);
    shell += vec3(.105,.076,.044)*smoothstep(.69,.9,scuff)*rim;
    // The lip is darker where the shell curves under into the plastron.
    float belly = part==5. ? 1. : 1.-smoothstep(-.6,-.21,vM.y);
    float seam = abs(fract((s-.26)*8.6+.36*x+.036*folds)-.5);
    float groove = 1.-smoothstep(.002,.017+px*6.,min(x*7.,seam));
    vec3 plate = mix(vec3(.24,.205,.135),cream,1.-smoothstep(.13,.29,x));
    color = mix(shell,plate*(1.-.32*groove)*(.85+.29*folds),belly);
  } else if (part<4.5) {
    bool front = part<2.5;
    float reach = front ? x-.22 : s-.78;
    float wrist = smoothstep(.015,.19,reach);
    vec2 grid = front ? vec2(x*(43.-17.*x), (s-1.17*(x-.285)*(x-.285))*52.)
                      : vec2(x*42.,s*29.);
    grid.x += .21*sin(grid.y*1.8);
    grid.y += .4*sin(1.57*grid.x);
    color = scales(grid+.15*folds,px*47.);
    color = mix(vec3(.27,.222,.154),color,.48+.52*wrist);
    color *= .94+.36*(noise3(p*112.)-.5);
    color = mix(color,cream*.76,1.-smoothstep(-.77,.01,vM.y));
    color *= (.61+.47*wrist)*(.85+.29*folds);
  } else if (part==6. || part==8.) {
    // Broad paired prefrontals, smaller cheek scutes and a worn,
    // striated upper beak. Keep the scale network off the jaw and nose.
    float angle = atan(p.x,p.y+.006);
    float brow = smoothstep(.011,.044,p.y);
    vec2 grid = vec2(angle*mix(3.15,2.22,brow),s*36.);
    float fleck = noise3(p*vec3(143.,133.,98.));
    vec3 head = scales(grid+.21*folds+.09*fleck,px*45.);
    head *= (.51+.64*fleck+.29*grain)*vec3(1.16,.94,.81);
    float neck = smoothstep(.106,.157,s+.009*(folds-.5));
    float wrinkle = .5+.5*sin(579.*s+6.9*folds+43.*p.y+1.5*fleck+63.*x);
    vec3 skin = mix(vec3(.091,.073,.044),vec3(.42,.32,.222),folds);
    skin *= .66+.58*fleck+.23*(wrinkle-.5)*fade;
    color = mix(head,skin,neck);
    float line = p.y+.007+.204*s-.0016*sin(128.*s);
    float beak = 1.-smoothstep(.026,.073,s+.44*max(line,0.)+.006*(folds-.5));
    float horn = noise3(p*vec3(425.,36.,380.));
    float ridge = 1.-smoothstep(.001,.009,x+.0018*fleck);
    vec3 bill = mix(vec3(.066,.055,.047),vec3(.405,.32,.218),.38*folds+.48*ridge);
    bill *= .67+.41*fleck+.29*horn;
    color = mix(color,bill,beak);
    float jaw = part==8. ? 1. : 1.-smoothstep(-.018,-.005,line+.004*fleck);
    color = mix(color,cream*(.77+.42*fleck+.23*(horn-.5)),jaw*.93);
    float mouth = (1.-smoothstep(.0007,.002+px,abs(line)))*(1.-smoothstep(.051,.093,s));
    float nose = length(vec2(x-.012+.25*(p.y-.015),(p.y-.015)*1.54));
    float nares = (1.-smoothstep(.002,.0047+px,nose))*(1.-smoothstep(.005,.012,s));
    color *= 1.-.90*max(mouth,nares);
    float orbit = length(vec2((p.y-.016)*1.23,s-.05));
    float crease = .5+.5*cos(orbit*1460.+5.*fleck+3.*folds);
    color *= 1.-.28*crease*fade*(1.-smoothstep(.014,.021,orbit));
    color = mix(color,vec3(.029,.025,.018),1.-smoothstep(.011,.015+px,orbit));
    color *= 1.-.46*smoothstep(.182,.254,s);
  } else {
    vec2 d = vec2(p.y-.016,s-.05);
    float r = length(d);
    color = mix(vec3(.002),vec3(.12,.067,.028),smoothstep(.0046,.0065,r));
    color *= 1.-.89*smoothstep(.007,.010,r);
    color += vec3(.21,.26,.29)*(1.-smoothstep(.0004,.002+px,length(d-vec2(.003,-.003))));
  }
  return color*(1.+.37*(grain-.5)*fade);
}
#endif

#ifdef SP_SURGEONFISH
vec3 yellowtail(vec3 p, float s, float px) {
  float y = p.y;
  float part = floor(vPart+.5);
  float fleck = noise3(p*85.)-.5;
  float aa = min(px,.017);
  vec3 silver = mix(vec3(.48,.47,.437),vec3(.125,.139,.136),smoothstep(-.094,.244,y));
  vec3 color = silver;
  if (part<.5) {
    float bar = min(abs(s-.111-.085*(y-.12))-.024,abs(s-.216+.156*(y-.11))-.028);
    color *= 1.-.91*(1.-smoothstep(-.004,.017+aa,bar+.014*fleck))*smoothstep(-.055,.063,y);
    float gill = abs(s-.23+1.09*(y-.084)*(y-.084));
    color *= 1.-.71*(1.-smoothstep(.0,.007+aa,gill))*(1.-smoothstep(.07,.185,y));
    float jaw = abs(y+.004+4.1*s*s);
    color *= 1.-.89*(1.-smoothstep(.001,.005+aa,jaw))*(1.-smoothstep(.023,.057,s));
    // Small dark spots lead up to the three large plates on the tail base.
    float spots_ = spots(vec2(s,y),.046,.118,px)*smoothstep(.47,.69,s)*(1.-smoothstep(.69,.77,s));
    color *= 1.-.88*spots_;
    vec2 d = vec2(clamp(floor((s-.69)/.04+.5),0.,2.)*.04+.69-s,y-.053);
    float plate = length(d*vec2(.82,1.));
    color = mix(color,vec3(.008),1.-smoothstep(.009,.015+aa,plate));
    color += .22*(1.-smoothstep(.002,.007+aa,length(d+vec2(.004,-.005))));
    color *= 1.-.73*(1.-smoothstep(.019,.031+aa,length(vec2(s-.118,y-.121))));
  } else if (part==7.) {
    float r = length(vec2(s-.118,y-.121));
    color = mix(vec3(.002),vec3(.159,.127,.066),smoothstep(.010,.015,r));
    color *= 1.-.88*smoothstep(.015,.019,r);
    color += .47*(1.-smoothstep(.001,.005+aa,length(vec2(s-.112,y-.128))));
  } else {
    float ray = (s-.53*y)*395.;
    if (part==3.) {
      ray = atan(y-.05,s-.74)*48.;
      color = vec3(.849,.729,.028);
    } else if (part>=4.) {
      ray = atan(y-.044,s-.184)*64.;
      color = vec3(.072,.078,.068);
    } else {
      color = silver*.60;
    }
    color *= .92+.20*sin(ray)*(1.-smoothstep(.002,.009,px));
  }
  if (part<.5 && s>.78) color = mix(color,vec3(.79,.671,.034),smoothstep(.78,.812,s));
  return color*(1.+.24*fleck*(1.-smoothstep(.003,.012,px)));
}
#endif
`;
