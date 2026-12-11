import { defineConfig } from 'vite';

// Served at vrtor.io/bosch/ through the vrtor Worker (service binding), so the
// build lives under dist/bosch/ and the Worker's asset paths match the URL.
export default defineConfig({
  base: '/bosch/',
  build: {
    outDir: 'dist/bosch',
    emptyOutDir: true,
    chunkSizeWarningLimit: 6000,
  },
});
