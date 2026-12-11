import { defineConfig } from 'vite';

// Served at vrtor.io/brain/ through the vrtor Worker (service binding), so the
// build lives under dist/brain/ and the Worker's asset paths match the URL.
export default defineConfig({
  base: '/brain/',
  build: {
    outDir: 'dist/brain',
    emptyOutDir: true,
    chunkSizeWarningLimit: 6000,
  },
});
