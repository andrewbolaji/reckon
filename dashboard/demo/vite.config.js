import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Relative paths, because GitHub Pages serves this from /reckon/.
export default defineConfig({
  plugins: [react()],
  base: "./",
  build: { outDir: "../dist-demo", emptyOutDir: true },
});
