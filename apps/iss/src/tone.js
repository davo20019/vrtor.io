// Light to screen, the same for everything: an exposure, then a film-like curve (Narkowicz's fit of ACES).
export const TONE = `
vec3 show(vec3 c, float exposure) {
  c = max(c, 0.0) * exposure;
  c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
  return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
}
`;
