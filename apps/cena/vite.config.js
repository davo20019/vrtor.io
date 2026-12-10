import { defineConfig } from 'vite';

// Served at vrtor.io/cena/ through the vrtor Worker (service binding), so the
// build lives under dist/cena/ and the Worker's asset paths match the URL.
export default defineConfig({
  base: '/cena/',
  build: {
    outDir: 'dist/cena',
    emptyOutDir: true,
    chunkSizeWarningLimit: 6000,
  },
});
