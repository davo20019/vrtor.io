import { defineConfig } from 'vite';

// Served at vrtor.io/deep/ through the vrtor Worker (service binding), so the
// build lives under dist/deep/ and the Worker's asset paths match the URL.
export default defineConfig({
  base: '/deep/',
  build: {
    outDir: 'dist/deep',
    emptyOutDir: true,
    chunkSizeWarningLimit: 6000,
  },
});
