import { defineConfig } from 'vite';

// Served at vrtor.io/gal/ through the vrtor Worker (service binding), so the
// build lives under dist/gal/ and the Worker's asset paths match the URL.
export default defineConfig({
  base: '/gal/',
  build: {
    outDir: 'dist/gal',
    emptyOutDir: true,
    chunkSizeWarningLimit: 6000,
  },
});
