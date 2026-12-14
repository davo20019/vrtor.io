import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";

// Served at vrtor.io/tut/ through the vrtor Worker (service binding), so the
// build lives under dist/tut/ and the Worker's asset paths match the URL.
export default defineConfig({
  base: "/tut/",
  // Only the parts of Babylon.js used here (src/babylon.js), not the whole library.
  resolve: { alias: [{ find: /^@babylonjs\/core$/, replacement: fileURLToPath(new URL("./src/babylon.js", import.meta.url)) }] },
  build: {
    outDir: "dist/tut",
    emptyOutDir: true,
    chunkSizeWarningLimit: 6000,
  },
});
