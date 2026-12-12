// The four linear data channels come from assets-src/galapagos/integument.py.
// Recover the surface gradient from position and height derivatives. This
// follows the deformed mesh, including mirrored limbs, without tangent buffers.
// Evaluate in uniform control flow, with heights expressed in metres.
export const RELIEF = `
uniform sampler2D integument;
// A half mip of extra coverage on the moving fine detail only.
vec4 coatSample(vec2 uv) { return texture2D(integument, uv, .5); }
vec3 reliefNormal(vec3 n, float h, float footprint) {
  vec3 dx = dFdx(vP), dy = dFdy(vP);
  vec3 a = cross(dy,n), b = cross(n,dx);
  float det = dot(dx,a);
  vec3 slope = (a*dFdx(h)+b*dFdy(h))*sign(det)/max(abs(det),1.e-10);
  // Suppress bumps as their highlights shrink to individual pixels.
  float fade = 1.-smoothstep(.0014,.007,footprint);
  return normalize(n-slope*(fade*inversesqrt(1.+14.*dot(slope,slope))));
}
`;

export const SKIN = `
#ifndef FAR
void skinRelief(inout vec3 base,inout vec3 n,vec3 p,float s,float px) {
  float k = floor(vPart+.5);
  float height = 0.;
  vec2 flank = vec2(p.y+.09*p.x,s);
#if defined(SP_SEALION) || defined(SP_PENGUIN)
  // Flow from muzzle to tail. Blend side and dorsal projections without
  // a polar seam at the throat or a compressed patch on top of the head.
  float crown = smoothstep(.3,.91,abs(vM.y));
  float scale = len/.128;
  vec2 flow = vec2(.034*sin(s*17.)+.075*p.y,.17*p.x);
  vec4 coat = mix(coatSample((flank+flow)*scale),
                  coatSample((vec2(p.x,s)+flow)*scale),crown);
#ifdef SP_SEALION
  float density = k==0. || k==9. || k==10. ? 1. : 0.;
  base *= 1.+.91*(coat.b-.5)*density;
  height = .00089*(coat.b-.5)*density;
#else
  float feathers = k<3. ? 1. : 0.;
  base *= 1.+(.87*(coat.r-.52)+.39*(coat.b-.5))*feathers;
  height = (.0012*coat.g+.00032*coat.b)*feathers;
#endif
#elif defined(SP_TURTLE)
  float shell = 1.-step(.5,k);
  float face = 1.-step(.5,abs(k-6.));
  float arms = step(.5,k)*(1.-step(4.5,k));
  float value = dot(base,vec3(.31,.56,.13));
  // Grooves along the edge of the scutes and folds at the neck.
  height = shell*(.0024*value+.0019*noise3(p*33.));
  height -= (arms+face)*.0012*smoothstep(.104,.36,value);
  height += face*.0012*noise3(p*vec3(60.,55.,171.))*smoothstep(.10,.19,s);
#elif defined(SHARK) || defined(RAY)
  // Low amplitude variation in the hide and shallow, body-locked gill folds.
  vec3 grain = vQ*vec3(85.,85.,39.);
  height = .00074*noise3(grain)+.0016*noise3(grain*.22);
#ifdef SHARK
  float side = smoothstep(.35,.77,abs(vM.x));
  float dy = (vQ.y-gills.z)/gills.w;
  float pitch = (gills.x-gills.y)*.25;
  float i = clamp(floor((gills.x-vQ.z)/pitch+.5),0.,4.);
  float gap = vQ.z-gills.x+i*pitch+.12*gills.w*dy*dy;
  height -= min(.018,.12*gills.w)*side*(1.-smoothstep(.53,.98,abs(dy)))*
            (1.-smoothstep(.0,.33,abs(gap/pitch)));
#endif
#elif defined(SP_MORAY) || defined(SP_SEAHORSE)
  height = .00033*noise3(vQ*290.)*(1.-step(6.5,k));
#else
  // Scales narrow near the peduncle. Leave the head and fin membranes bare.
  vec2 st = vec2(p.y+.015*sin(8.*s)+.12*p.x,s+.19*p.y*p.y);
  vec4 scales_ = coatSample(st*vec2(2.8,3.1));
  float patch_ = smoothstep(.16,.28,s)*(1.-smoothstep(.71,.88,s))*(1.-step(.5,k));
  base *= 1.+.36*(scales_.a-.5)*patch_;
  height = len*.0035*scales_.a*patch_;
#endif
  n = reliefNormal(n,height,px);
}
#endif
`;
