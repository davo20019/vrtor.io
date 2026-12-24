import { defineConfig } from "vite";

// Served at vrtor.io/lombard/ through the vrtor Worker (service binding), so the
// build lives under dist/lombard/ and the Worker's asset paths match the URL.
export default defineConfig({
  base: "/lombard/",
  build: {
    outDir: "dist/lombard",
    emptyOutDir: true,
    chunkSizeWarningLimit: 6000,
  },
});
