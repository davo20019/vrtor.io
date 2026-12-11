// The look, in one place. Two kinds of thing stand on the stage: real things (fruit, wood, brass), lit
// by a warm lamp, and what a machine sees, which is made of light.
import { Color3 } from '@babylonjs/core';

export const INK = '#060a14';
export const DEEP = '#0c1426';
export const SLATE = '#1c2943';
export const MIST = '#9db0cf';
export const PAPER = '#eef3fb';
export const AMBER = '#ffb020';
export const CORAL = '#ff6f61';
export const AQUA = '#3fd9c4';
export const SKY = '#7aa8ff';
export const ROSE = '#ff8fb3';
export const GREEN = '#57d98a';

/** A number above zero pulls one way (amber), below zero the other (blue). */
export const PLUS = '#ffb020';
export const MINUS = '#3f86ff';
/** The four attention heads. */
export const HEADS = [AMBER, AQUA, CORAL, SKY];

/** The kinds of word, for the map's colours: ours, not the model's. */
export const KINDS = {
  animal: ['animals', '#ffb020'],
  food: ['food', '#ff6f61'],
  name: ['names', '#ff8fb3'],
  person: ['people', '#ff9e5e'],
  thing: ['things', '#7aa8ff'],
  place: ['places', '#57d98a'],
  colour: ['colours', '#c6f25a'],
  quality: ['feelings and kinds', '#c39bff'],
  action: ['actions', '#3fd9c4'],
  sound: ['sounds', '#ffe27a'],
  little: ['little words', '#8fa3c4'],
};

export const DISPLAY = "'Unbounded', system-ui, sans-serif";
export const BODY = "'Atkinson Hyperlegible', system-ui, sans-serif";

export const rgb = (hex) => {
  const c = Color3.FromHexString(hex);
  return [c.r, c.g, c.b];
};
export const mixRgb = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const ease = (t) => t * t * (3 - 2 * t);

/** The fonts, before anything is drawn with them (2.5 s at most: the page works without them). */
export function fontsReady() {
  const wanted = ['700 40px "Atkinson Hyperlegible"', '400 40px "Atkinson Hyperlegible"', '700 40px Unbounded', '500 40px Unbounded'];
  return Promise.race([Promise.allSettled(wanted.map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 6000))]);
}
