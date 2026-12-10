import { defineConfig } from 'vite';

// Served at vrtor.io/david/ through the vrtor Worker (service binding), so the
// build lives under dist/david/ and the Worker's asset paths match the URL.
export default defineConfig({
  base: '/david/',
  build: {
    outDir: 'dist/david',
    emptyOutDir: true,
    chunkSizeWarningLimit: 6000,
  },
});
