import { defineConfig } from 'vite';

// Served at vrtor.io/peak/ through the vrtor Worker (service binding), so the
// build lives under dist/peak/ and the Worker's asset paths match the URL.
export default defineConfig({
  base: '/peak/',
  build: {
    outDir: 'dist/peak',
    emptyOutDir: true,
    chunkSizeWarningLimit: 6000,
  },
});
