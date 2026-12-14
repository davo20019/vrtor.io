import { defineConfig } from "vite";

// Served at vrtor.io/galilee/ through the vrtor Worker (service binding), so the
// build lives under dist/galilee/ and the Worker's asset paths match the URL.
export default defineConfig({
  base: "/galilee/",
  build: {
    outDir: "dist/galilee",
    emptyOutDir: true,
    chunkSizeWarningLimit: 7000,
  },
});
