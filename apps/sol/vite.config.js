import { defineConfig } from 'vite';

// Served at vrtor.io/sol/ through the vrtor Worker (service binding), so the
// build lives under dist/sol/ and the Worker's asset paths match the URL.
export default defineConfig({
  base: '/sol/',
  build: {
    outDir: 'dist/sol',
    emptyOutDir: true,
    chunkSizeWarningLimit: 6000,
  },
});
