// geom.js and the survey run in Node without Babylon, which only the page needs: node --import ./nobabylon.mjs ...
import { registerHooks } from 'node:module';

registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith('@babylonjs/')) return { url: 'data:text/javascript,export class Mesh{};export class VertexData{};', shortCircuit: true };
    return next(spec, ctx);
  },
});
