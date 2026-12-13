import { defineConfig } from "vite";

// Served at vrtor.io/tut/ through the vrtor Worker (service binding), so the
// build lives under dist/tut/ and the Worker's asset paths match the URL.
export default defineConfig({
  base: "/tut/",
  build: {
    outDir: "dist/tut",
    emptyOutDir: true,
    chunkSizeWarningLimit: 6000,
  },
});
