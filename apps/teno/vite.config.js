import { defineConfig } from "vite";

// Served at vrtor.io/teno/ through the vrtor Worker (service binding), so the
// build lives under dist/teno/ and the Worker's asset paths match the URL.
export default defineConfig({
  base: "/teno/",
  build: {
    outDir: "dist/teno",
    emptyOutDir: true,
    chunkSizeWarningLimit: 6000,
  },
});
