import { defineConfig } from 'vite';

// Served at vrtor.io/pearl/ through the vrtor Worker (service binding), so the
// build lives under dist/pearl/ and the Worker's asset paths match the URL.
export default defineConfig({
  base: '/pearl/',
  build: {
    outDir: 'dist/pearl',
    emptyOutDir: true,
    chunkSizeWarningLimit: 6000,
  },
});
