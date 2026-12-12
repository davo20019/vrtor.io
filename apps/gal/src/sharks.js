// Skin of the sharks and rays in animals.py: the hammerhead, Galápagos, silky, whitetip and whale sharks, the eagle ray
// and the golden cownose. Everything is worked out in the body's own frame (metres, +z the snout, +y the back), so it
// moves with the skin. Colours are albedo, sampled from photos taken in white light (deck, flash) and checked against
// natural-light photos at depth; the water in water.js does the rest. Sources: assets-src/galapagos/animals.md, Part A
// and B ("Skin, close up").
//
// The mesh's byte for these species is how far out on a fin a point is (0 on the body, 100 at the fin's outline:
// animals.py shark()); eyeAt, gills and mouthAt place the eye, the five gill slits and the mouth (animals.py marks()).
// Every line is box-filtered over the pixel's footprint, so nothing thinner than a pixel can sparkle.
export const SHARKS = `
#if defined(SP_HAMMERHEAD) || defined(SP_GALAPAGOS) || defined(SP_SILKY) || defined(SP_WHITETIP) || defined(SP_WHALESHARK)
#define SHARK
#endif
#if defined(SP_EAGLERAY) || defined(SP_COWNOSE)
#define RAY
#endif
float eyeMask = 0.0;

// The filter is a pixel and a half wide: a mark on a swimming animal crosses pixels every frame, and a one-pixel box
// still steps visibly from frame to frame (temporal flicker at the whale shark: 0.26 % of pixels at 1 px, see animals.md).
/** How much of a pixel fp wide, centred d from the middle of a band 2w wide, the band covers (a box filter). */
float band(float d, float w, float fp) {
  float f = max(1.5 * fp, 1e-5);
  return clamp((min(abs(d) + 0.5 * f, w) - max(abs(d) - 0.5 * f, -w)) / f, 0.0, 1.0);
}
/** A disc of radius r at distance d, box-filtered. */
float disc(float d, float r, float fp) {
  float f = max(1.5 * fp, 1e-5);
  return clamp((r - d) / f + 0.5, 0.0, 1.0) * min(1.0, r * 2.0 / f);
}

#ifdef SHARK
uniform vec4 eyeAt;
float eyeSize() { return eyeAt.w; }
uniform vec4 gills;
uniform vec4 mouthAt;

/** The eye: a dark pupil in a ring of iris, a rim of skin round it; eyeMask marks the cornea for the glint. */
vec3 sharkEye(vec3 c, vec3 q, vec3 iris, float pupilW, float rim, float fp) {
  vec3 E = vec3(sign(q.x) * eyeAt.x, eyeAt.y, eyeAt.z);
  vec3 d3 = q - E;
  float r = eyeAt.w;
  float d = length(d3);
  // A shade darker round the eye, then the eyeball.
  c *= 1.0 - 0.15 * disc(d, r * 1.25, fp);
  float ball = disc(d, r, fp);
  // The pupil: an upright slit-like oval (pupilW of the radius across), nearly black.
  vec2 pu = vec2(d3.z / (r * pupilW), d3.y / (r * 0.78));
  float pupil = disc(length(pu), 1.0, fp / (r * pupilW));
  vec3 e = mix(iris, vec3(0.012, 0.012, 0.014), pupil);
  // A darker limbus at the iris' edge.
  e *= 1.0 - 0.45 * band(d - r * 0.9, r * 0.1, fp);
  // Hammerheads show a pale rim round the dark eye, brightest behind it (refs hh_cocos, hh_costarica).
  float back_ = smoothstep(0.2, -0.6, d3.z / max(d, 1e-5));
  e = mix(e, vec3(0.5, 0.52, 0.52), rim * band(d - r * 0.86, r * 0.12, fp) * (0.4 + 0.6 * back_));
  // The glint: only on the cornea's crown; the head round the eye is far flatter than the eyeball.
  vec3 gq = d3 - vec3(0.0, 0.3, 0.25) * r;
  eyeMask = disc(length(gq), r * 0.2, fp) * (1.-smoothstep(0.,r*.2,length(gq))) * 0.8 + 0.2 * disc(length(gq), r * 0.2, fp);
  return mix(c, e, ball);
}

/** Five gill slits on each side: dark openings with the flap's shadow behind, lighter where the flap's edge lifts. */
vec3 sharkGills(vec3 c, vec3 q, float lean, float fp) {
  float side = smoothstep(0.25, 0.55, abs(vM.x));
  float yc = gills.z, h = gills.w;
  float dy = (q.y - yc) / h;
  if (abs(dy) > 1.15 || side <= 0.0) return c;
  // Slits taper at both ends and the hindmost is the shortest.
  float pitch = (gills.x - gills.y) / 4.0;
  float k = clamp(floor((gills.x - q.z) / pitch + 0.5), 0.0, 4.0);
  float len = 1.0 - 0.18 * max(0.0, k - 2.0);
  float zk = gills.x-k*pitch+lean*(q.y-yc)-.12*h*dy*dy;
  zk += .035*pitch*sin(3.*dy+.51*k);
  float dz = q.z - zk;
  float taper = 1.-smoothstep(len-.32,len,abs(dy));
  // The opening about 0.08 of the slit's length across (refs wt_110, gs_scotts, sk_cuba).
  float slit = band(dz, 0.04 * h * taper, fp) * taper;
  // The flap in front of each opening overhangs it: a pale edge, and in its lee the skin a little darker.
  float lip = band(dz - 0.07 * pitch, 0.05 * pitch, fp) * taper;
  float under = band(dz + 0.18 * pitch, 0.18 * pitch, fp) * taper;
  c *= 1.0 - side * (0.76 * slit + 0.22 * under);
  c += side * 0.057 * lip * vec3(0.9, 0.9, 0.88);
  return c;
}

/** The mouth: an arch under the head from the symphysis back to its corners, which turn up onto the side. */
vec3 sharkMouth(vec3 c, vec3 q, float fp) {
  float hw = mouthAt.z;
  float u = abs(q.x) / hw;
  if (u > 1.25 || vM.y > 0.35) return c;
  float zl = mouthAt.x - (mouthAt.x - mouthAt.y) * pow(min(u, 1.0), 1.7);
  float d = q.z - zl;
  float on = smoothstep(1.2, 0.98, u) * smoothstep(0.35, 0.0, vM.y);
  // The corner's labial furrow runs back a little along the side.
  float corner = band(q.y - mouthAt.w - 0.12 * hw, 0.03 * hw, fp) * band(q.z - mouthAt.y + 0.05 * hw, 0.16 * hw, fp) * smoothstep(0.7, 1.0, u);
  float m = max(band(d, 0.006 * hw * 4.0, fp) * on, corner * 0.35);
  c = mix(c, c * vec3(0.22, 0.2, 0.2), m);
  // The lower jaw's lip, just behind, a shade lighter.
  c += 0.06 * band(d + 0.05 * hw, 0.03 * hw, fp) * on;
  return c;
}

/** Countershading: a back colour over a belly colour, the line along the lower flank wandering a little. */
vec3 sharkCounter(vec3 q, vec3 back, vec3 belly, float line, float soft) {
  float wob = (noise(vec2(q.z * 9.0 / len, q.x * 3.0 / len)) - 0.5) * 0.12;
  return mix(belly, back, smoothstep(line - soft, line + soft, vM.y + wob));
}

vec3 sharkSkin(vec3 q, float s, float fp) {
  float fin = clamp(vPart / 100.0, 0.0, 1.0);
  float t = s;                          // 0 at the snout, 1 at the tail's tip
  float y = q.y / len;
  float big = noise(q.xz * 3.1 / len * 8.0 + q.y * 2.0 / len);
  float fine = noise(q.zy * 70.0 / len);
  vec3 c = vec3(0.5);
#ifdef SP_HAMMERHEAD
  // FAO 1984: grey-brown above, white below, dusky to black pectoral tips underneath (Gilbert 1967: black in large
  // animals). Albedo between the deck photo (refs hh_inat: back and D1 #382e2e to #4a4640) and the colour in the
  // water: in hh_costarica and hh_cocos the flank reads neutral blue-grey (G/B 0.87 to 0.9) and about as bright as the water
  // behind it. The scene's light under water is greener than its water colour, so the albedo leans a little cool.
  vec3 back = hex(7237760.0) * (0.9 + 0.16 * big);
  c = sharkCounter(q, back, hex(15000794.0), -0.32, 0.10);
  // The cephalofoil's upper side a little paler at its rims, its underside white.
  float blade = (1.-smoothstep(.063,.091,t))*smoothstep(.044,.078,abs(q.x)/len);
  c *= 1.+.16*blade*(1.-abs(vM.y));
  float nares = length(vec2((abs(q.x)/len-.104)*.70,t-.023));
  c *= 1.-.75*disc(nares,.003,fp/len);
  // Pectoral tips: black beneath, dusky above; the lower caudal lobe's tip and the D2's free tip dusky.
  float pecz = step(0.17, t) * step(t, 0.36) * step(q.y, -0.01 * len);
  float tip = smoothstep(0.55, 0.85, fin);
  c = mix(c, hex(2302237.0), pecz * tip * mix(0.55, 0.95, step(vM.y, 0.0)));
  c = mix(c, hex(3355443.0), smoothstep(0.7, 0.95, fin) * step(0.68, t) * step(q.y, -0.04 * len) * 0.6);
  c = sharkEye(c, q, hex(1973790.0), 0.6, 1.0, fp);
  c = sharkGills(c, q, 0.10, fp);
  c = sharkMouth(c, q, fp);
#endif
#ifdef SP_GALAPAGOS
  // Kato 1964 (via Garrick 1982): brownish grey above with a greenish tinge, light grey sides with a metallic green
  // tinge, yellowish white below; fin tips dusky, not black, the pectorals' undersides darkest; FAO 1984: an
  // inconspicuous pale band on the flank. Albedo from the flash specimen (refs gs_am: back #716d68, head #3e3d3b).
  vec3 back = hex(6316892.0) * (0.9 + 0.16 * big);
  c = sharkCounter(q, back, hex(14935002.0), -0.36, 0.07);
  // The pale flank band: a wedge from above the pelvic fins forward, low on the flank.
  float band_ = smoothstep(0.42, 0.52, t) * smoothstep(0.7, 0.6, t) * smoothstep(0.12, 0.0, abs(vM.y + 0.24 - 0.3 * (t - 0.42)));
  c = mix(c, hex(10331782.0), band_ * 0.45 * step(fin, 0.05));
  // Dusky fin tips and the caudal's dark trailing margin (refs gs_hawaii, gs_scotts).
  float tip = smoothstep(0.6, 0.92, fin);
  c = mix(c, hex(2960685.0), tip * 0.7);
  c = mix(c, hex(2302237.0), smoothstep(0.82, 0.98, fin) * step(0.73, t) * 0.55);
  c = sharkEye(c, q, hex(4867634.0), 0.5, 0.0, fp);
  c = sharkGills(c, q, 0.08, fp);
  c = sharkMouth(c, q, fp);
#endif
#ifdef SP_SILKY
  // Kato 1964 (via Garrick 1982): dark brown to dark grey above, the pectorals noticeably darker, sides metallic grey
  // with a greenish tinge, white below; dusky tips on the pectorals, pelvics, D2 and anal. In photos the dark of the
  // back comes down to the eye on the head (refs sk_cuba, sk_bahamas, sk_ifremer), a faint pale band on the flank.
  vec3 back = hex(6183504.0) * (0.92 + 0.14 * big);
  float line = mix(-0.05, -0.30, smoothstep(0.05, 0.3, t));
  c = sharkCounter(q, back, hex(15066335.0), line, 0.08);
  float band_ = smoothstep(0.40, 0.5, t) * smoothstep(0.68, 0.58, t) * smoothstep(0.1, 0.0, abs(vM.y + 0.15 - 0.3 * (t - 0.4)));
  c = mix(c, hex(10724506.0), band_ * 0.35 * step(fin, 0.05));
  c *= 1.0 - 0.18 * smoothstep(0.05, 0.3, fin) * step(0.2, t) * step(t, 0.4) * step(q.y, -0.02 * len);
  c = mix(c, hex(3157552.0), smoothstep(0.62, 0.92, fin) * step(q.y, -0.02 * len) * 0.7);
  c = sharkEye(c, q, hex(5917234.0), 0.5, 0.0, fp);
  c = sharkGills(c, q, 0.06, fp);
  c = sharkMouth(c, q, fp);
#endif
#ifdef SP_WHITETIP
  // FAO 1984: grey or brownish above, shading gradually to a lighter underside; small dark spots scattered over the
  // body; brilliant white tips on the first dorsal and upper caudal lobe only (not whole margins). In photos (refs
  // wt_110, wt_119, wt_moc) the whole body is peppered with fine dark freckles, the eye is pale with a dark pupil,
  // the brows are prominent and the gill slits stand out.
  vec3 back = hex(8025716.0) * (0.92 + 0.14 * big);
  c = sharkCounter(q, back, hex(14211027.0), -0.45, 0.28);
  // Freckles, fine and many; a few larger dark spots on the flank.
  float fr = spots(vec2(q.z, q.y + q.x * 0.6) * 1.0, 0.012 * len, 0.16, fp);
  c *= 1.0 - 0.28 * fr * smoothstep(-0.5, -0.1, vM.y);
  // The larger spots are few (a dozen or so a side in wt_110, wt_moc) and a centimetre or two across.
  vec2 gb = vec2(q.z, q.y + q.x * 0.5);
  float bl = spots(gb, 0.06 * len, 0.07, fp) * step(0.62, hash(floor(gb / (0.06 * len)) + 17.0));
  c *= 1.0 - 0.42 * bl * step(fin, 0.05) * smoothstep(-0.3, 0.0, vM.y);
  // The white tips: the apex of D1 (its top 12 %) and the end of the upper caudal lobe.
  float d1 = smoothstep(0.80, 0.86, fin) * step(0.045 * len, q.y) * step(0.3, t) * step(t, 0.5);
  float uc = smoothstep(0.93, 0.96, t) * step(0.02 * len, q.y) * smoothstep(0.3, 0.6, fin);
  c = mix(c, hex(15921902.0), clamp(d1 + uc, 0.0, 1.0));
  // The brow ridge over the eye: a shade lighter on top, darker beneath.
  c = sharkEye(c, q, hex(13093324.0), 0.30, 0.0, fp);
  c = sharkGills(c, q, 0.05, fp);
  c = sharkMouth(c, q, fp);
#endif
#ifdef SP_WHALESHARK
  // FAO 2001, B&S 1948: a checkerboard of pale spots and thin stripes on a grey to greenish brown back, abruptly white
  // below. Photos at Darwin (refs ws_green, CC BY 4.0) and La Paz (ws_lapaz04): on the head small spots crowded close
  // with no stripes; behind the gills thin pale vertical stripes, broken and wavy, about one row of spots apart, with a
  // column of larger spots (5 to 7.6 cm on an 11.6 m shark) between each pair; pale lines along the ridges; spots
  // continue onto the fins and the tail.
  vec3 back = hex(3685954.0) * (0.86 + 0.22 * big);
  c = sharkCounter(q, back, hex(15132383.0), -0.42, 0.05);
  // Body-locked coordinates: along the body, and round it as arc length (so spots stay round).
  vec2 qc = vec2(q.x, q.y + 0.02 * len);
  float along = q.z, round_ = atan(qc.x, qc.y) * max(length(qc), 0.04 * len);
  // Coherent displacement bends rows around the shoulders.
  vec2 warp = vec2(noise(q.zy*15./len),noise(q.xz*21./len))-.5;
  round_ += warp.x*.013*len;
  along += warp.y*.009*len;
  float body = smoothstep(.14,.30,t);
  float above = smoothstep(-0.5, -0.36, vM.y + (fin > 0.05 ? 1.0 : 0.0));
  // Head: small spots crowded close, faint (ws_green, ws_lapaz04: about 2 cm across, 6 to 8 cm apart).
  float small = spots(vec2(along,round_),.0065*len,.14,fp);
  // The forward-facing nose needs its own projection. Cylindrical
  // coordinates collapse here and turn circular spots into streaks.
  float nose = spots(q.xy+warp*.004*len,.0062*len,.13,fp);
  small = mix(small,nose,smoothstep(.34,.75,vM.z))*.63;
  // Body: thin pale stripes round the body every 0.034 TL, wavy and broken.
  float P = 0.034 * len;
  float k = floor(along / P);
  float wob = 0.16 * (noise(vec2(round_ * 7.0 / len, k * 3.1)) - 0.5);
  float st = band((fract(along / P + wob) - 0.5) * P, 0.0011 * len, fp);
  st *= smoothstep(0.3, 0.5, noise(vec2(round_ * 16.0 / len, k * 1.7)));
  // Between each pair, one column of round spots, 4 to 7 cm across, about 0.8 P apart up the side.
  // Centre the cells on the spots. Both halves now share the same
  // random offset and radius across the old stripe boundary.
  vec2 cells = vec2(along/P+.5,round_/(.8*P));
  vec2 id = floor(cells);
  vec2 jitter = vec2(hash(id),hash(id+11.4))-.5;
  vec2 sd = (fract(cells)-.5-jitter*vec2(.27,.48))*vec2(P,.8*P);
  float col = disc(length(sd),(.0023+.0013*hash(id+3.))*len,fp)*step(.13,hash(id+5.));
  col *= .66+.34*hash(id+19.);
  // Pale lines along the ridges (animals.py whale_ridges: 1.15, 0.62 and 0.12 rad up from the side).
  float ang = atan(q.y, abs(q.x) + 1e-4);
  float rr = length(q.xy);
  float ridge = 0.0;
  ridge = max(ridge, band((ang - 1.15) * rr, 0.0011 * len, fp));
  ridge = max(ridge, band((ang - 0.62) * rr, 0.0011 * len, fp));
  ridge = max(ridge, band((ang - 0.12) * rr, 0.0011 * len, fp));
  ridge *= smoothstep(0.10, 0.18, t) * (1.-smoothstep(.70,.80,t)) * step(fin, 0.05);
  float pale = max(small * (1.0 - body), max(max(st * 0.26, col), ridge * 0.16) * body);
  // On the fins, small spots only, scattered.
  pale = mix(pale, spots(vec2(along, round_ + q.x), 0.009 * len, 0.18, fp) * 0.7, smoothstep(0.05, 0.2, fin));
  c = mix(c, hex(13423818.0) * (0.9 + 0.1 * fine), clamp(pale, 0.0, 1.0) * above);
  // The mouth across the front: a dark line along the head's front edge, lips pale.
  float front = zHead - q.z;
  float chin = q.y-mouthAt.w-.0035*len-.21*front+.002*len*pow(abs(q.x)/mouthAt.z,2.);
  float corners = (1.-smoothstep(.021,.034,t))*(1.-smoothstep(.87,1.06,abs(q.x)/mouthAt.z));
  float mouth = band(chin,.0033*len,fp)*corners;
  c *= 1.+.27*band(chin+.004*len,.0016*len,fp)*corners;
  c = mix(c, hex(1710880.0), mouth * 0.9);
  c = sharkEye(c, q, hex(3355443.0), 0.5, 0.3, fp);
  c = sharkGills(c, q, -0.04, fp);
#endif
  // Longitudinal variation beneath the finer denticle grain.
#ifndef FAR
  float wash = noise3(q*vec3(74.,91.,23.)/len)-.5;
  c *= 1.+.17*(big-.5)+.26*wash*(1.-smoothstep(.004,.016,fp/len));
#endif
  return c;
}
#endif

#ifdef RAY
#ifdef SP_EAGLERAY
float eyeSize() { return 0.011; }
#else
float eyeSize() { return 0.008; }
#endif
vec3 raySkin(vec3 q, float s, float fp) {
  vec3 c = vec3(0.5);
  float x = abs(q.x);
  float big = noise(q.xz * 9.0);
  float up = smoothstep(-0.25, 0.25, vM.y);
#ifdef SP_EAGLERAY
  // FishBase (A. laticeps): bluish black above with many white spots or rings, white below. Photos (refs er_258,
  // er_553, er_coiba, all A. laticeps): a dark chocolate back; the spots small (about 1.2 % DW), evenly spaced about
  // 3 % DW apart in rows that follow the wing, some drawn out or broken into C-shaped rings toward the rear margin;
  // the white of the underside comes up onto the side of the head under the eye; the outer front margin black below.
  vec3 top = hex(2959146.0) * (0.85 + 0.25 * big);
  // Rows run out along the wing, parallel to its leading edge (about 28 degrees back from straight across).
  float a = 0.49;
  vec2 w = vec2(x * cos(a) - q.z * sin(a), x * sin(a) + q.z * cos(a));
  w += .019*(vec2(noise(q.xz*6.),noise(q.zx*8.))-.5);
  float pitch = 0.042;
  vec2 gi = floor(w / pitch);
  float rr = 0.119 + 0.089 * hash(gi + 5.0);
  float sp = spots(w, pitch, rr, 1.5 * fp);
  // Toward the rear of the disc, rings: a dark middle in some of the spots, only while the middle is several pixels wide.
  float rear = (1.-smoothstep(-.25,0.,q.z)) * step(0.5, hash(gi + 9.0)) * smoothstep(1.5, 3.0, rr * 0.9 * pitch / fp);
  float hole = spots(w, pitch, rr * 0.45, 1.5 * fp) * rear;
  sp = clamp(sp - hole, 0.0, 1.0);
  // Spots only a few pixels across sparkle as the head moves: there they fade to their share of the skin.
  sp = mix(0.11, sp, smoothstep(1.2, 3.0, 0.36 * pitch / fp));
  // Fewer spots on the head and none on the whip.
  sp *= (1.-smoothstep(.22,.30,q.z)) * 0.85 + 0.15;
  sp *= smoothstep(-0.95, -0.7, q.z);
  vec3 dorsal = mix(top, hex(15527144.0), sp * (.66+.21*big));
  // The pale cheek under the eye on the head's side.
  float cheek = smoothstep(0.24, 0.31, q.z) * (1.-smoothstep(-.01,.02,q.y)) * smoothstep(0.05, 0.08, x);
  c = mix(hex(15724263.0), dorsal, up);
  c = mix(c, hex(14935011.0), cheek * up * 0.9);
  // The underside's black outer front margin.
  float edgeFront = smoothstep(0.38, 0.47, x) * step(vM.y, 0.0);
  c = mix(c, hex(2367000.0), edgeFront * 0.5);
  // The eye on the side of the head, dark with a pale ring; eyeMask for the glint.
  vec3 E = vec3(0.092, 0.030, 0.318);
  float de = length(vec3(x, q.y, q.z) - E);
  c = mix(c, hex(13421772.0), disc(de, 0.016, fp) * 0.7);
  c = mix(c, hex(657930.0), disc(de, 0.011, fp));
  eyeMask = disc(de, 0.011, fp);
  // The whip: dark above, a pale line along each side.
  float whip = smoothstep(-0.45, -0.5, q.z);
  c = mix(c, mix(hex(2433050.0), hex(11184810.0), smoothstep(0.4, 0.0, abs(vM.y)) * 0.6), whip);
#endif
#ifdef SP_COWNOSE
  // FAO (Rhinopteridae): brown to greenish brown above without markings, white below. Galápagos golden cownose (refs
  // cn_galapagos, cownose_galapagos_ryan): a copper to golden brown back with faint paler blotches, the head and tail
  // darker, the eye dark in a darker rim; the underside white with a brownish margin.
  vec3 top = hex(10115634.0) * (0.88 + 0.22 * big);
  float blot = smoothstep(0.55, 0.8, noise(q.xz * 7.0 + 3.0) * 0.65 + noise(q.xz * 19.0) * 0.35);
  top = mix(top, hex(12160626.0), blot * 0.35);
  // Darker along the midline over the head and toward the tail.
  top *= 1.0 - 0.22 * (1.-smoothstep(.02,.12,x)) * smoothstep(0.0, 0.18, q.z) - 0.25 * (1.-smoothstep(-.3,-.15,q.z)) * (1.-smoothstep(.03,.1,x));
  float wings = smoothstep(.06,.29,x);
  float skin = noise3(q*vec3(27.,32.,35.));
  top *= (.73+.35*skin+.13*big)*(1.-.21*wings);
  // A soft ridge along the midline and a spiracle just behind each eye.
  top *= 1.-.19*band(x,.024,fp)*smoothstep(-.22,.12,q.z);
  float opening = length(vec2((x-.056)*1.6,q.z-.15));
  top *= 1.-.72*disc(opening,.012,fp);
  c = mix(hex(15722975.0), top, up);
  c = mix(c, hex(9136960.0), smoothstep(0.33, 0.39, x) * step(vM.y, 0.0) * 0.45);
  vec3 E = vec3(0.058, 0.016, 0.175);
  float de = length(vec3(x, q.y, q.z) - E);
  c = mix(c, hex(5913652.0), disc(de, 0.013, fp) * 0.35);
  c = mix(c, hex(657930.0), disc(de, 0.008, fp));
  eyeMask = disc(de, 0.008, fp);
  float whip = (1.-smoothstep(-.3,-.25,q.z));
  c = mix(c, hex(4864048.0), whip);
#endif
  return c;
}
#endif
`;
