// Run in the browser console on /gal/?enter with Los Túneles loaded.
// Compare adjacent frames as the eye crosses sea level by 2 mm. The
// green channel has strong contrast between the sky and the water.
// Animated fish and specular highlights can still change a few pixels.
(async () => {
  const { scene, camera, here, ready } = window.__gal;
  if (!ready || here !== 'tuneles' || scene.activeCamera !== camera) {
    throw new Error('Open Los Túneles in the orbit view first.');
  }
  const gl = scene.getEngine()._gl;
  const { drawingBufferWidth: w, drawingBufferHeight: h } = gl;
  const { alpha, beta, radius } = camera;
  const target = camera.target.clone();
  const capture = (height) => new Promise(resolve => {
    camera.target.set(21, height - Math.cos(camera.beta) * camera.radius, -24);
    scene.onAfterRenderObservable.addOnce(() => {
      const pixels = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      resolve(pixels);
    });
  });
  try {
    camera.alpha = .76;
    camera.radius = 4;
    const results = [];
    for (const pitch of [1.31, 1.57, 1.94]) {
      camera.beta = pitch;
      await capture(-.005);
      const below = await capture(-.001);
      const above = await capture(.001);
      let changed = 0, sum = 0;
      for (let i = 1; i < above.length; i += 4) {
        if (Math.abs(below[i] - above[i]) > 35) changed++;
        sum += above[i];
      }
      if (!sum || gl.isContextLost()) throw new Error('No frame captured');
      results.push({ beta: pitch, changedPercent: +(100 * changed / (w * h)).toFixed(2) });
    }
    console.table(results);
    if (results.some(r => r.changedPercent > 5)) throw new Error('Large jump across the waterline');
    return results;
  } finally {
    camera.target.copyFrom(target);
    Object.assign(camera, { alpha, beta, radius });
  }
})();
