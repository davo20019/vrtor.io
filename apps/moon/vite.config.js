import { defineConfig } from 'vite';

// Served at vrtor.io/moon/ through the vrtor Worker (service binding), so the
// build lives under dist/moon/ and the Worker's asset paths match the URL.
export default defineConfig({
  base: '/moon/',
  build: {
    outDir: 'dist/moon',
    emptyOutDir: true,
    chunkSizeWarningLimit: 6000,
  },
});
