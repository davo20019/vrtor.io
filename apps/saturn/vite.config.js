import { defineConfig } from 'vite';

// Served at vrtor.io/saturn/ through the vrtor Worker (service binding), so the
// build lives under dist/saturn/ and the Worker's asset paths match the URL.
export default defineConfig({
  base: '/saturn/',
  build: {
    outDir: 'dist/saturn',
    emptyOutDir: true,
    chunkSizeWarningLimit: 6000,
  },
});
