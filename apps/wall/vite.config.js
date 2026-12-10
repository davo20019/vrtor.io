import { defineConfig } from "vite";

// Served at vrtor.io/wall/ through the vrtor Worker (service binding), so the
// build lives under dist/wall/ and the Worker's asset paths match the URL.
export default defineConfig({
  base: "/wall/",
  build: {
    outDir: "dist/wall",
    emptyOutDir: true,
    chunkSizeWarningLimit: 6000,
  },
});
