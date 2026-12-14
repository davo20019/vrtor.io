import { defineConfig } from "vite";

// Served at vrtor.io/jerusalem/ through the vrtor Worker (service binding), so the
// build lives under dist/jerusalem/ and the Worker's asset paths match the URL.
export default defineConfig({
  base: "/jerusalem/",
  build: {
    outDir: "dist/jerusalem",
    emptyOutDir: true,
    chunkSizeWarningLimit: 6000,
  },
});
