import { defineConfig } from 'vite';

// Served at vrtor.io/iss/ through the vrtor Worker (service binding), so the
// build lives under dist/iss/ and the Worker's asset paths match the URL.
export default defineConfig({
  base: '/iss/',
  build: {
    outDir: 'dist/iss',
    emptyOutDir: true,
    chunkSizeWarningLimit: 6000,
  },
});
