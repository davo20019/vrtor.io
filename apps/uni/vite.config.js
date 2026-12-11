import { defineConfig } from 'vite';

// Served at vrtor.io/uni/ through the vrtor Worker (service binding), so the
// build lives under dist/uni/ and the Worker's asset paths match the URL.
export default defineConfig({
  base: '/uni/',
  build: {
    outDir: 'dist/uni',
    emptyOutDir: true,
    chunkSizeWarningLimit: 6000,
  },
});
