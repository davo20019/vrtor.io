import { defineConfig } from 'vite';

// Served at vrtor.io/sistine/ through the vrtor Worker (service binding), so the
// build lives under dist/sistine/ and the Worker's asset paths match the URL.
export default defineConfig({
  base: '/sistine/',
  build: {
    outDir: 'dist/sistine',
    emptyOutDir: true,
    chunkSizeWarningLimit: 6000,
  },
});
