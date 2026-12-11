import { defineConfig } from 'vite';

// Served at vrtor.io/qin/ through the vrtor Worker (service binding), so the
// build lives under dist/qin/ and the Worker's asset paths match the URL.
export default defineConfig({
  base: '/qin/',
  build: {
    outDir: 'dist/qin',
    emptyOutDir: true,
    chunkSizeWarningLimit: 6000,
  },
});
