import { defineConfig } from "vite";

export default defineConfig({
  build: {
    lib: {
      entry: "src/index.ts",
      name: "dioram",
      fileName: () => "dioram.js",
      formats: ["es"],
    },
    outDir: "dist",
    emptyOutDir: true,
    cssCodeSplit: false,
  },
});
