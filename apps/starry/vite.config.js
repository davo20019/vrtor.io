import { defineConfig } from 'vite';

// Served at vrtor.io/starry/ through the vrtor Worker (service binding), so the
// build lives under dist/starry/ and the Worker's asset paths match the URL.
export default defineConfig({
  base: '/starry/',
  build: {
    outDir: 'dist/starry',
    emptyOutDir: true,
    chunkSizeWarningLimit: 6000,
  },
});
