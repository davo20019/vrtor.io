import { defineConfig } from 'vite';

// Served at vrtor.io/scream/ through the vrtor Worker (service binding), so the
// build lives under dist/scream/ and the Worker's asset paths match the URL.
export default defineConfig({
  base: '/scream/',
  build: {
    outDir: 'dist/scream',
    emptyOutDir: true,
    chunkSizeWarningLimit: 6000,
  },
});
