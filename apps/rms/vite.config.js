import { defineConfig } from 'vite';

// Served at vrtor.io/rms/ through the vrtor Worker (service binding), so the
// build lives under dist/rms/ and the Worker's asset paths match the URL.
export default defineConfig({
  base: '/rms/',
  build: {
    outDir: 'dist/rms',
    emptyOutDir: true,
    chunkSizeWarningLimit: 6000,
  },
});
