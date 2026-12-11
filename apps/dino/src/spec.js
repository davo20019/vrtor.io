// The two animals: where things are on them, in metres (x left, y up, z ahead of the animal).
import { Color3 } from '@babylonjs/core';
import rigTri from './rig-tri.json';
import rigMam from './rig-mam.json';
import partsTri from './parts-tri.json';
import partsMam from './parts-mam.json';

const leg = (up, lo, ft, bend) => ({ up, lo, ft, bend });

export const TRI = {
  kind: 'tri', rig: rigTri, parts: partsTri, tail: -2.75, head: 4.3, loose: ['skull'], boneTint: new Color3(1, 1, 1),
  legs: [leg('thighL', 'shankL', 'footL', 1), leg('thighR', 'shankR', 'footR', 1), leg('armL', 'foreL', 'handL', -1), leg('armR', 'foreR', 'handR', -1)],
  gait: { stride: 1.5, time: 2.05, duty: 0.7, lift: 0.17 },
  eyes: [[0.318, 1.765, 3.325, 0.047, 0.2], [-0.318, 1.765, 3.325, 0.047, -0.2]],
  lid: new Color3(0.075, 0.05, 0.035),
};

export const MAM = {
  kind: 'mam', rig: rigMam, parts: partsMam, tail: -2.75, head: 2.65, loose: ['tuskL', 'tuskR'], boneTint: new Color3(1, 1, 1),
  legs: [leg('upHL', 'loHL', 'ftHL', 1), leg('upHR', 'loHR', 'ftHR', 1), leg('upFL', 'loFL', 'ftFL', -1), leg('upFR', 'loFR', 'ftFR', -1)],
  gait: { stride: 2.3, time: 2.5, duty: 0.7, lift: 0.2 },
  eyes: [[0.385, 2.935, 1.055, 0.034, 0.2], [-0.285, 2.935, 1.055, 0.034, -0.2]],
  lid: new Color3(0.06, 0.04, 0.03), skinRough: 0.9, skinShine: 0.2,
};
