import { defineConfig } from "vite";

// Served at vrtor.io/pomp/ through the vrtor Worker (service binding), so the
// build lives under dist/pomp/ and the Worker's asset paths match the URL.
export default defineConfig({
  base: "/pomp/",
  build: {
    outDir: "dist/pomp",
    emptyOutDir: true,
    chunkSizeWarningLimit: 6000,
  },
});
