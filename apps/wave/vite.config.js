import { defineConfig } from 'vite';

// Served at vrtor.io/wave/ through the vrtor Worker (service binding), so the
// build lives under dist/wave/ and the Worker's asset paths match the URL.
export default defineConfig({
  base: '/wave/',
  build: {
    outDir: 'dist/wave',
    emptyOutDir: true,
    chunkSizeWarningLimit: 6000,
  },
});
