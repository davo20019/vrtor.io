import { defineConfig } from 'vite';

// Served at vrtor.io/taurus/ through the vrtor Worker (service binding), so the
// build lives under dist/taurus/ and the Worker's asset paths match the URL.
export default defineConfig({
  base: '/taurus/',
  build: {
    outDir: 'dist/taurus',
    emptyOutDir: true,
    chunkSizeWarningLimit: 6000,
  },
});
