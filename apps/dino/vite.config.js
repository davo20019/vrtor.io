import { defineConfig } from 'vite';

// Served at vrtor.io/dino/ through the vrtor Worker (service binding), so the
// build lives under dist/dino/ and the Worker's asset paths match the URL.
export default defineConfig({
  base: '/dino/',
  build: {
    outDir: 'dist/dino',
    emptyOutDir: true,
    chunkSizeWarningLimit: 6000,
  },
});
