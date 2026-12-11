import { defineConfig } from 'vite';

// Served at vrtor.io/ecl/ through the vrtor Worker (service binding), so the
// build lives under dist/ecl/ and the Worker's asset paths match the URL.
export default defineConfig({
  base: '/ecl/',
  build: {
    outDir: 'dist/ecl',
    emptyOutDir: true,
    chunkSizeWarningLimit: 6000,
  },
});
