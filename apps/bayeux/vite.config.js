import { defineConfig } from 'vite';

// Served at vrtor.io/bayeux/ through the vrtor Worker (service binding), so the
// build lives under dist/bayeux/ and the Worker's asset paths match the URL.
export default defineConfig({
  base: '/bayeux/',
  build: {
    outDir: 'dist/bayeux',
    emptyOutDir: true,
    chunkSizeWarningLimit: 6000,
  },
});
