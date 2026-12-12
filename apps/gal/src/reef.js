// Skin, eyes and fins of the reef fish and the moray built in assets-src/galapagos/reef.py. Coordinates here are
// fractions of total length: p the body's own position over its length, s from the snout (0) to the tail tip (1),
// y up from the snout's level. Parts: 0 body, 1 dorsal, 2 anal, 3 caudal, 4/5 pectorals, 6 pelvics, 7 eyes, 8 the
// moray's lower jaw. Colours: animals.md Part E, sampled from photographs (true pigment; the water takes the reds).
//
// Cheap on purpose (the Quest is fragment-bound at Darwin and pattern() runs up to five times a pixel): no loops
// over many marks, one noise call at most, smooth analytic shapes. Every mark is widened to the pixel's footprint
// (px, in TL) and fades to its average before it gets under a pixel, so a single evaluation far off looks right too.
export const REEF = `
float stripe(float d, float w, float px) { return 1. - smoothstep(w - px, w + px, abs(d)); }
float under(float d, float px) { return 1. - smoothstep(-px, px, d); }
/** 1 while a mark of this size is a few pixels across, 0 once it nears one pixel. */
float fadeAt(float size, float px) { return 1. - smoothstep(.25, .6, px / size); }
/** Piecewise-linear lookups for fin margins. */
float lerp3(float s, vec3 a, vec3 b) { return mix(a.y, b.y, clamp((s - a.x) / (b.x - a.x), 0., 1.)); }

/** Overlapping scales in offset rows. Returns (edge, centre) masks, both fading to their averages with distance. */
vec2 scaleCells(vec2 st, float pitch, float px) {
  vec2 g = st / vec2(pitch, pitch * .72);
  g.x += .5 * mod(floor(g.y), 2.);
  vec2 f = fract(g) - .5;
  float d = length(f * vec2(1., 1.15));
  float k = fadeAt(pitch, px);
  float edge = smoothstep(.26, .5, d) * (.6 + .4 * smoothstep(-.3, .4, f.x));
  float dot_ = 1. - smoothstep(.12, .3, d);
  return vec2(mix(.3, edge, k), mix(.25, dot_, k));
}

/** Thin fins: the sun behind them shows through, and the membrane is paler than the body. */
vec3 finLight(vec3 col, float clear) {
  vec3 n = normalize(vN), v = normalize(eye - vP);
  if (dot(n, v) < -.2) n = -n;
  float back = max(0., -dot(n, sunDir));
  return col * (1. + clear * (1.3 * back + .15));
}

/** Rays: a soft triangle wave across the fin, gone before it gets under a pixel. */
float finRays(float ray, float size, float px, float k) {
  return 1. - k * fadeAt(size, px) * smoothstep(.15, .5, abs(fract(ray) - .5));
}

/** A fish's eye: d from its centre (s back, y up) in TL, R its radius. Dark pupil, iris, rim, and the bright surface
 * and the sun caught on the cornea, the sun's glint widened with distance so it never flickers. */
vec3 fishEye(vec2 d, float R, vec3 iris, vec3 ring, float px) {
  float r = length(d) / R;
  float aa = px / R + .04;
  vec3 c = mix(iris, ring, smoothstep(.72 - aa, .72 + aa, r));
  c = mix(vec3(.004), c, smoothstep(.40 - aa, .40 + aa, r));
  vec3 n = normalize(vN), v = normalize(eye - vP), h = normalize(v + sunDir);
  float shine = mix(80., 12., clamp(px / R, 0., 1.));
  float spec = pow(max(dot(n, h), 0.), shine) * (shine / 80.);
  float k = fadeAt(.25 * R, px);
  float window = k * (1. - smoothstep(.12, .12 + aa, length(d / R - vec2(-.28, .34))));
  return c + vec3(.24) * window + vec3(.43) * spec;
}

/** A painted eye for the far, many fish: no geometry, the same parts drawn on the head. */
vec3 paintedEye(vec3 c, vec2 d, float R, vec3 iris, float px) {
  float r = length(d);
  c = mix(c, iris, under(r - R, px));
  c = mix(c, vec3(.006), under(r - .45 * R, px));
  return c + vec3(.45) * fadeAt(.4 * R, px) * under(length(d - vec2(-.3, .3) * R) - .16 * R, px);
}

#ifdef SP_BARBERFISH
vec3 barberfish(vec3 p, float s, float px) {
  // Lemon yellow (Ilyes, flash: #decb3e, the back #d2a613), the face and breast silvery white, a black nose, the
  // brown-black nape band bordered white, the gill cover's dark edge, and the black band along the soft dorsal's base.
  float y = p.y;
  float part = floor(vPart + .5);
  if (part > 6.5) return fishEye(vec2(s - .13, y - .068), .03, hex(2759184.), hex(12075036.), px);
  vec3 c = mix(mix(hex(15196320.), hex(15127141.), smoothstep(-.2, -.06, y)), hex(14070835.), smoothstep(.18, .36, y));
  vec3 white = hex(14472900.), dark = hex(4864288.);
  float op = .262 - 2.3 * y * y;
  float face = under(s - op, px) * (1. - smoothstep(.15, .2, y));
  face = max(face, under(s - .33, px) * (1.-smoothstep(-.15,-.11,y)) * (1. - smoothstep(.33, .42, s)));
  vec2 A = vec2(.245, .375), ab = vec2(-.103, -.275), ap = vec2(s, y) - A;
  float t = clamp(dot(ap, ab) / dot(ab, ab), 0., 1.);
  float dn = length(ap - ab * t);
  float ahead = step(0., ab.x * ap.y - ab.y * ap.x) * step(y, .40);
  face = max(face, max(stripe(dn, .058, px), ahead * under(s - .26, px)) * smoothstep(.03, .06, y));
  c = mix(c, white, face);
  c = mix(c, dark, stripe(dn, .033, px) * step(.02, t));
  c = mix(c, dark, stripe(s - op, .003, px) * smoothstep(-.18, -.12, y) * (1. - smoothstep(.1, .16, y)) * .75 * fadeAt(.006, px));
  c = mix(c, hex(1710604.), under(length(vec2((s - .012) / .045, (y - .014) / .03)) - 1., px * 25.));
  c = mix(c, dark * .6, stripe(length(vec2(s - .13, y - .068)) - .033, .004, px));
  float by = s < .6 ? mix(.425, .38, (s - .43) / .17) : s < .72 ? mix(.38, .30, (s - .6) / .12) : s < .8 ? mix(.30, .19, (s - .72) / .08) : mix(.19, .12, (s - .8) / .045);
  float band = stripe(y - by, .045 * (1. - .35 * smoothstep(.7, .84, s)), px) * smoothstep(.39, .46, s) * (1. - smoothstep(.835, .855, s));
  c = mix(c, dark * .55, band);
  if (part < .5) return c * (1.04 - .1 * scaleCells(vec2(s, y), .013, px).x);
  if (part == 6.) c = hex(14019861.);
  if (part == 4. || part == 5.) c = mix(c, hex(15461008.), .35);
  float ray = part == 3. ? (y - .06) / max(s - .8, .02) * 9. : part > 3.5 ? (y + .01) / max(s - .29, .02) * 7. : s * 110.;
  c *= finRays(ray, .01, px, .12);
  return finLight(c, part == 3. ? .5 : part == 4. || part == 5. ? .2 : .3);
}
#endif

#ifdef SP_ANGELFISH
vec3 angelfish(vec3 p, float s, float px) {
  // Adult male (Keats at Galápagos, Ilyes): blue-grey body densely dotted darker, the head bluer, one narrow white bar
  // behind the pectoral, widest at the top and curving back below; dorsal and anal blue-grey with orange lines toward
  // a bright blue edge; tail and pectorals yellow; pelvics white (male).
  float y = p.y;
  float part = floor(vPart + .5);
  if (part > 6.5) return fishEye(vec2(s - .095, y - .078), .021, hex(3813408.), hex(2772864.), px);
  vec3 c = mix(hex(4084856.), hex(5662842.), smoothstep(.16, .26, s));
  vec2 sc = scaleCells(vec2(s, y), .011, px);
  if (part < .5 || part == 1. || part == 2.) c *= 1. - .38 * sc.y;
  float bs = .286 + .09 * (.27 - y) * (.27 - y);
  float bar = stripe(s - bs, mix(.008, .021, smoothstep(-.1, .25, y)), px) * smoothstep(-.12, -.08, y) * (1. - smoothstep(.29, .31, y));
  c = mix(c, hex(15988466.), bar * step(part, .5));
  c = mix(c, hex(15912742.), under(length(vec2(s - .02, y - .012)) - .008, px) * step(part, .5));
  if (part == 1. || part == 2.) {
    float edge = part == 1. ? (s < .45 ? lerp3(s, vec3(.17, .23, 0), vec3(.45, .358, 0)) : s < .76 ? lerp3(s, vec3(.45, .358, 0), vec3(.76, .384, 0)) : lerp3(s, vec3(.76, .384, 0), vec3(.925, .335, 0))) - y
                            : y - (s < .8 ? lerp3(s, vec3(.45, -.218, 0), vec3(.8, -.334, 0)) : lerp3(s, vec3(.8, -.334, 0), vec3(.925, -.304, 0)));
    // Wavy orange lines over the soft parts, running back along the rays (Keats, Ilyes).
    float lines = mix(.35, stripe(fract((s * 1.6 + y * 2.2) / .022) - .5, .18, px / .022), fadeAt(.022, px));
    c = mix(c, hex(15764010.), lines * smoothstep(.4, .55, s) * .85);
    c = mix(c, hex(15764010.), stripe(edge - .012, .004, px));
    c = mix(c, hex(2781136.) * 1.6, under(edge - .005, px));
  }
  if (part == 3.) c = hex(15913502.) * finRays((y - .01) / max(s - .7, .03) * 10., .012, px, .1);
  if (part == 4. || part == 5.) c = mix(hex(14991914.), c, (1.-smoothstep(.2,.215,s))) * finRays((y + .01) / max(s - .2, .02) * 6., .01, px, .1);
  if (part == 6.) c = hex(15266544.);
  return part < .5 ? c : finLight(c, part == 3. || part > 3.5 ? .35 : .15);
}
#endif

#ifdef SP_SERGEANT
vec3 sergeant(vec3 p, float s, float px) {
  // Measured on a true-colour side photo (Commons, Hectonichus) and checked on wild Galápagos ones (iNat 108058895,
  // 10338919): silvery white flanks, the upper half yellow between the bars from the nape to 0.62 TL; five dark bars
  // centred 0.24, 0.41, 0.575, 0.69 TL and the last on the tail's root at 0.78, each slanting back toward the belly
  // and ending at the lower flank; a black spot at the pectoral's base. The bars soften to their average before they
  // get under a pixel (they were the sparkle in the shallows).
  float y = p.y;
  float part = floor(vPart + .5);
  if (part > 6.5) return fishEye(vec2(s - .092, y - .058), .032, hex(4867120.), hex(9076800.), px);
  vec3 c = mix(hex(13421022.), hex(14990634.), smoothstep(.10, .16, y) * (1. - smoothstep(.58, .64, s)));
  c = mix(c, hex(5269392.), smoothstep(.29, .33, y) * .6);
  float w = mix(.026, .037, smoothstep(-.06, .25, y));
  float t = s + .19 * y;
  float k = fadeAt(w, px);
  float d = min(min(abs(t - .24), abs(t - .41)), min(abs(t - .575), abs(t - .69)));
  d = min(d, abs(t - .78) + .006);
  float bars = mix(.55, stripe(d, w, px), k) * smoothstep(-.11, -.05, y) * step(s, .82);
  c = mix(c, hex(1381702.), bars * .92);
  c = mix(c, hex(1710109.), under(length(vec2(s - .235, y + .01)) - .009, px));
  if (part < .5) return c * (1.03 - .08 * scaleCells(vec2(s, y), .012, px).x);
  // Fins (same photo): the dorsal and anal carry the bars and are edged blue; tail and pectorals pale grey, clear.
  if (part == 3.) c = hex(10070684.) * finRays((y - .014) / max(s - .74, .02) * 8., .01, px, .12);
  if (part == 1. || part == 2.) c = mix(c, hex(3820656.), .35);
  // The pectorals are clear: they show the flank behind them, a little darker.
  if (part > 3.5) c = mix(c, hex(11583150.), .3) * .8;
  return finLight(c, part == 4. || part == 5. ? .15 : .25);
}
#endif

#ifdef SP_CREOLEFISH
vec3 creolefish(vec3 p, float s, float px) {
  // True pigment, from a flash photo (iNat 428457513): a dusky grey-green back, salmon flanks and a pink-lilac belly,
  // the head warmer; dorsal dusky, the tail wine-red with an orange-red margin. 3 pale spots along the upper back
  // under the dorsal and 2 on the top of the tail's root (FAO 1993, RLS, STRI); a blue spot in the pectoral's armpit.
  // The water takes the reds away at depth: at the ledge it reads purple-brown, as in natural-light photos.
  float y = p.y;
  float part = floor(vPart + .5);
  vec3 c = mix(hex(12030116.), hex(16093820.), smoothstep(-.11, -.02, y));
  c = mix(c, hex(11241854.), smoothstep(-.02, .06, y));
  c = mix(c, hex(5595754.), smoothstep(.05, .11, y));
  c = mix(c, hex(13929080.), (1.-smoothstep(.1,.2,s)) * .6 * step(y, .07));
  if (part == 1.) c = mix(hex(5595754.), hex(9261144.), smoothstep(.15, .17, y) * .5);
  if (part == 3.) c = mix(hex(9261144.), hex(11751753.), clamp(smoothstep(.12, .155, abs(y)) + smoothstep(.95, .99, s), 0., 1.));
  if (part > 3.5) c = mix(c, hex(13930897.), .3) * .82;
  if (part < .5) {
    float sp = min(min(length(vec2(s - .36, y - .118)), length(vec2(s - .47, y - .112))), length(vec2(s - .58, y - .090)));
    sp = min(sp, min(length(vec2(s - .68, y - .050)), length(vec2(s - .73, y - .032))));
    c = mix(c, hex(15263968.), under(sp - .0055, px) * mix(.25, 1., fadeAt(.015, px)) * step(0., vM.y + .3));
    c = mix(c, hex(3368652.), under(length(vec2(s - .235, y + .03)) - .009, px) * step(.04, abs(p.x)));
    c = paintedEye(c, vec2(s - .072, y - .036), .021, hex(5913634.), px);
    c *= 1.03 - .08 * scaleCells(vec2(s, y), .014, px).x;
    return c;
  }
  return finLight(c, part == 3. ? .35 : .15);
}
#endif

#ifdef SP_TREVALLY
vec3 trevally(vec3 p, float s, float px) {
  // FAO WCP: silvery olive to iridescent blue-green above, silvery below; a row of dark scutes along the straight
  // lateral line from 0.50 TL; a small black spot at the top of the gill cover; second dorsal, anal and tail
  // grey-black, the dorsal lobe white-tipped. Photo samples in animals.md B.3. The big eye is painted.
  float y = p.y;
  float part = floor(vPart + .5);
  vec3 c = counter(hex(6253943.), hex(14212835.), .1, .25);
  c += .18 * pow(max(0., 1. - abs(vM.y)), 3.) * vec3(.62, .68, .74);
  if (part < .5) {
    float mid = s < .5 ? .02 : mix(.02, .011, smoothstep(.5, .8, s));
    // The scutes: a slightly darker keel along the straight part of the lateral line.
    float scutes = stripe(y - mid, .004, px) * smoothstep(.55, .6, s) * step(s, .84);
    c = mix(c, hex(5266528.), scutes * mix(.25, .55, fadeAt(.008, px)));
    // A small black spot on the upper corner of the gill cover.
    c = mix(c, hex(1315860.), under(length(vec2((s - .205) * 1.6, y - .062)) - .007, px));
    c = paintedEye(c, vec2(s - .062, y - .036), .027, hex(6250332.), px);
    return c;
  }
  // Pectorals and pelvics hyaline, pale; the median fins grey-black, the second dorsal's lobe tipped white.
  c = part > 3.5 ? c * .8 : hex(3820624.);
  c = mix(c, hex(15263976.), smoothstep(.22, .235, y) * step(part, 1.5));
  return finLight(c, .15);
}
#endif

#ifdef SP_HOGFISH
vec3 hogfish(vec3 p, float s, float px) {
  // Terminal-phase male, the commonest big adult at Darwin and Wolf (iNat 411289378, 203391647): salmon body, the
  // head redder, chin and throat white, a narrow yellow bar behind the pectoral at 0.42 TL, every scale edged darker;
  // the pectoral dark red; the soft dorsal, anal and tail dusky toward their points, edged pale blue; pelvics white.
  float y = p.y;
  float part = floor(vPart + .5);
  if (part > 6.5) return fishEye(vec2(s - .128, y - .040), .016, hex(13132848.), hex(9056816.), px);
  vec3 c = mix(hex(12619386.), hex(12083290.), (1.-smoothstep(.14,.3,s)));
  // White chin and throat below a line from the mouth's corner back under the pectoral.
  float chin = (1.-smoothstep(-.012,.005,y+.012+.25*s)) * (1. - smoothstep(.26, .34, s));
  c = mix(c, hex(14735560.), chin);
  if (part < .5) {
    // Big scales, each edged darker: a fine net over the flank (Grisaru), none on the head.
    vec2 sc = scaleCells(vec2(s, y), .02, px);
    c *= 1.03 - .16 * sc.x * smoothstep(.2, .26, s);
    // The bar slants back toward the belly (iNat 203391647, 411289378): 0.40 TL at mid-flank, 0.028 wide.
    float bs = .405 - .07 * y;
    c = mix(c, hex(15249456.), stripe(s - bs, .014, px) * smoothstep(-.075, -.04, y) * (1. - smoothstep(.09, .12, y)));
    return c;
  }
  if (part == 4. || part == 5.) return finLight(hex(9058864.), .5);
  if (part == 6.) return finLight(hex(14211810.), .3);
  float tip = part == 3. ? smoothstep(.06, .11, abs(y - .01)) : smoothstep(.7, .82, s);
  c = mix(c, hex(3155756.), tip * .75);
  float edge = part == 1. ? smoothstep(.12, .135, y) * step(.75, s) : part == 2. ? (1.-smoothstep(-.15,-.13,y)) * step(.72, s) : smoothstep(.98, 1.05, s);
  c = mix(c, hex(10533072.), edge * .7);
  return finLight(c * finRays(s * 60., .016, px, .1), .3);
}
#endif

#ifdef SP_MORAY
vec3 moray(vec3 p, float s, float px) {
  float y = p.y, part = floor(vPart+.5);
  vec2 orbit = vec2(s-.04,y-.022);
  if (part==7.) return fishEye(orbit,.0052,vec3(.27,.23,.119),vec3(.071,.056,.03),px);
  if (part==9. || part==11.) return vec3(.49,.406,.26);
  if (part==10.) return vec3(.134,.083,.031)*(.25+.75*smoothstep(.002,.004,s));
  float marbling = noise3(p*vec3(96.,81.,46.));
  float freckles = noise3(p*379.);
  vec3 c = mix(vec3(.061,.040,.012),vec3(.238,.166,.054),.72*marbling+.28*noise3(p*31.));
  c *= 1.12-.27*vM.y;
  c *= 1.-.51*smoothstep(.6,.86,freckles)*fadeAt(.004,px);
  c *= 1.-.66*under(length(orbit)-.006,.001+px);
  float gape = 1.-smoothstep(.046,.066,s);
  float lining = part==8. ? smoothstep(.34,.78,vM.y) : 1.-smoothstep(-.77,-.36,vM.y);
  c = mix(c,vec3(.45,.30,.188)*(.22+.74*gape),lining*gape);
  float lip = stripe(y+.003+.15*s,.0015,.0008+px);
  c *= 1.-.42*lip*gape;
  float throat = length(vec2((s-.145)*1.6,y));
  c *= 1.-.91*under(throat-.005,.001+px);
  return c;
}
#endif

#ifdef SP_SEAHORSE
vec3 horse(vec3 p, float px) {
  float part = floor(vPart+.5);
  vec2 d = p.zy-vec2(.091,.396);
  if (part==7.) return fishEye(d,.019,vec3(.6,.341,.094),vec3(.131,.064,.022),px);
  float saddle = noise3(p*vec3(13.,18.,14.));
  float fine = noise3(p*128.);
  vec3 col = mix(vec3(.185,.046,.017),vec3(.82,.361,.078),saddle);
  col *= .89+.35*noise3(p*45.);
  col *= 1.-.48*under(length(d)-.028,.006+px);
  col *= 1.-.72*smoothstep(.238,.247,p.z);
  col = mix(col,vec3(.84,.72,.45),smoothstep(.71,.87,fine)*fadeAt(.012,px));
  if (part>0.) {
    float ray = part==1. ? p.y-.46*p.z : p.y-.38*abs(p.x);
    col = mix(col,vec3(.45,.4,.202),.54)*finRays(ray*89.,.011,px,.34);
  }
  return col;
}
#endif

// Detail attached to the unbent mesh. Filter scale edges and fin rays
// before they reach one pixel, including steeply foreshortened fins.
vec3 reefDetail(vec3 c,vec3 p,float s,float px) {
  float k = floor(vPart+.5);
  if (k==7.) return c;
  float y = p.y;
  float clouds = noise3(p*vec3(12.,16.,7.))-.5;
  float fleck = noise3(p*79.)-.5;
  float aa = .0016+px;
  if (k==0.) {
    float cheek = .212;
    float mouthY = -.003;
#if defined(SP_BARBERFISH) || defined(SP_ANGELFISH)
    cheek = .251;
#elif defined(SP_TREVALLY)
    mouthY = -.008;
#endif
    // Gill cover catches light just ahead of its shaded trailing edge.
    float operculum = s-cheek+2.65*(y-.013)*(y-.013)-.12*y;
    float cover = (1.-smoothstep(.067,.129,abs(y)))*smoothstep(.074,.14,s);
    float slit = stripe(operculum,.0032,aa);
    float lip = stripe(y-mouthY+.215*s-.92*s*s,.0029,aa)*(1.-smoothstep(.05,.104,s));
    c *= 1.-.65*cover*slit-.81*lip;
    c += vec3(.039,.038,.033)*cover*stripe(operculum+.009,.0035,aa);
    vec2 scaleUV = vec2(s+.24*y*y+.006*clouds,y+.032*s*s-.016*clouds);
    vec2 cells = scaleCells(scaleUV,.014,px);
    float flank = smoothstep(.16,.31,s)*(1.-smoothstep(.67,.84,s));
    c *= 1.+flank*(.075*cells.y-.159*cells.x+.026);
    c *= .88+.19*smoothstep(-.39,.53,-vM.y)+.26*clouds+.32*fleck*fadeAt(.019,px);
    float lateral = y-.041+.037*s+.017*sin(6.*s);
    c *= 1.-.22*flank*stripe(lateral,.002,aa);
  } else {
    float span_ = k==3. ? s-.72 : s-.2;
    float ray = k<=2. ? s-.36*abs(y) : atan(y-.006,max(.05,span_))*.27;
    float membrane = finRays(ray*64.,.012,px,.31);
    c = mix(c,vec3(.12,.148,.111),.13)*membrane*(.88+.32*clouds);
  }
  return c;
}
`;
