import test from 'node:test';
import assert from 'node:assert/strict';
import { projectionTarget } from '../src/projection.js';

test('projection keeps a stereo target, swaps color textures and frees the local buffers', async t => {
  const original = globalThis.XRWebGLBinding;
  t.after(() => {
    if (original) globalThis.XRWebGLBinding = original;
    else delete globalThis.XRWebGLBinding;
  });
  const attached = [], freed = [];
  const layer = { textureWidth: 200, textureHeight: 100, layout: 'stereo-left-right', destroy: () => freed.push('layer') };
  globalThis.XRWebGLBinding = class {
    createProjectionLayer() { return layer; }
    getViewSubImage(current, view) { assert.equal(current, layer); return view; }
  };
  const gl = {
    getExtension: () => ({
      renderbufferStorageMultisampleEXT() {},
      framebufferTexture2DMultisampleEXT: (target, slot, type, color, level, samples) => attached.push([color, samples]),
    }),
    getInternalformatParameter: () => [2, 4],
    createFramebuffer: () => 'frame',
    createRenderbuffer: () => 'depth',
    getParameter: () => null,
    bindFramebuffer() {}, bindRenderbuffer() {}, framebufferRenderbuffer() {},
    deleteFramebuffer: f => freed.push(f), deleteRenderbuffer: f => freed.push(f),
  };
  const fallback = { initializeXRLayerAsync: async () => 'fallback' };
  assert.equal(projectionTarget(null, fallback), undefined);
  const target = projectionTarget(gl, fallback, 2);
  const session = new EventTarget();
  assert.equal(await target.initializeXRLayerAsync(session), 'fallback');
  session.enabledFeatures = ['layers'];
  const output = await target.initializeXRLayerAsync(session);
  assert.equal(output.compositorLayer, layer);
  assert.equal(output.getViewport({ viewport: 'left', colorTexture: 1 }), 'left');
  assert.equal(output.getViewport({ viewport: 'right', colorTexture: 1 }), 'right');
  output.getViewport({ viewport: 'left', colorTexture: 2 });
  assert.deepEqual(attached, [[1, 2], [2, 2]]);
  session.dispatchEvent(new Event('end'));
  assert.deepEqual(freed, ['frame', 'depth', 'layer']);
});
