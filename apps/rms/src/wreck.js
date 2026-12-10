import { Color4 } from '@babylonjs/core';
export function createWreck(scene) { return { id: 'wreck', floors: [], day: false, dry: false, load: async () => {}, enter() { scene.clearColor = new Color4(0, 0, 0, 1); }, leave() {}, update() {}, setDay() {}, setDry() {} }; }
