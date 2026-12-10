import { defineConfig } from 'vite';

// Served at vrtor.io/hole/ through the vrtor Worker (service binding), so the
// build lives under dist/hole/ and the Worker's asset paths match the URL.
export default defineConfig({
  base: '/hole/',
  build: {
    outDir: 'dist/hole',
    emptyOutDir: true,
    chunkSizeWarningLimit: 6000,
  },
});
