import { defineConfig } from "vite";

// Served at vrtor.io/nine/ through the vrtor Worker (service binding), so the
// build lives under dist/nine/ and the Worker's asset paths match the URL.
export default defineConfig({
  base: "/nine/",
  build: {
    outDir: "dist/nine",
    emptyOutDir: true,
    chunkSizeWarningLimit: 6000,
  },
});
