// Quest's XRWebGLLayer can raise INVALID_OPERATION before the first app
// frame, even for a blank session. A projection layer gives us the color
// texture directly. Render with multisampling on the tile GPU, avoiding a
// second full-size buffer and a per-frame copy of both eyes.
export function projectionTarget(gl, fallback, samples = 4) {
  const Binding = globalThis.XRWebGLBinding;
  if (!Binding?.prototype.createProjectionLayer || !gl?.getInternalformatParameter) return;
  const ms = gl.getExtension('WEBGL_multisampled_render_to_texture');
  if (!ms || ![gl.RGBA8, gl.DEPTH24_STENCIL8].every(format =>
    gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES)?.includes(samples))) return;

  return {
    async initializeXRLayerAsync(session) {
      if (!session.enabledFeatures?.includes('layers')) return fallback.initializeXRLayerAsync(session);
      let layer, framebuffer, depth;
      const dispose = () => {
        if (framebuffer) gl.deleteFramebuffer(framebuffer);
        if (depth) gl.deleteRenderbuffer(depth);
        layer?.destroy?.();
      };
      try {
        const binding = new Binding(session, gl);
        layer = binding.createProjectionLayer({
          textureType: 'texture', colorFormat: gl.RGBA8, scaleFactor: 1, clearOnAccess: false,
        });
        // Both views must share a single side-by-side texture. Babylon
        // clears this target once and draws each eye into its own viewport.
        if (layer.layout !== 'stereo-left-right') throw new Error('Unsupported projection layout');
        const { textureWidth: w, textureHeight: h } = layer;
        framebuffer = gl.createFramebuffer();
        depth = gl.createRenderbuffer();
        if (!framebuffer || !depth) throw new Error('Could not allocate XR framebuffer');
        const oldBuffer = gl.getParameter(gl.RENDERBUFFER_BINDING);
        const oldFrame = gl.getParameter(gl.FRAMEBUFFER_BINDING);
        try {
          gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
          gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
          ms.renderbufferStorageMultisampleEXT(gl.RENDERBUFFER, samples, gl.DEPTH24_STENCIL8, w, h);
          gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, depth);
        } finally {
          gl.bindRenderbuffer(gl.RENDERBUFFER, oldBuffer);
          gl.bindFramebuffer(gl.FRAMEBUFFER, oldFrame);
        }
        session.addEventListener('end', dispose, { once: true });
        let attached;
        return {
          compositorLayer: layer, framebuffer, framebufferWidth: w, framebufferHeight: h,
          getViewport(view) {
            const image = binding.getViewSubImage(layer, view);
            // The runtime may rotate textures between frames. It also
            // reuses XRFrame objects, so compare the texture itself.
            if (attached !== image.colorTexture) {
              const previous = gl.getParameter(gl.FRAMEBUFFER_BINDING);
              gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
              ms.framebufferTexture2DMultisampleEXT(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, image.colorTexture, 0, samples);
              gl.bindFramebuffer(gl.FRAMEBUFFER, previous);
              attached = image.colorTexture;
            }
            return image.viewport;
          },
        };
      } catch (error) {
        dispose();
        console.warn('Using the browser XR framebuffer', error);
        return fallback.initializeXRLayerAsync(session);
      }
    },
  };
}
