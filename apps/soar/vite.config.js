import { defineConfig } from 'vite';

// Served at vrtor.io/soar/ through the vrtor Worker (service binding), so the
// build lives under dist/soar/ and the Worker's asset paths match the URL.
export default defineConfig({
  base: '/soar/',
  build: {
    outDir: 'dist/soar',
    emptyOutDir: true,
    chunkSizeWarningLimit: 6000,
  },
});
