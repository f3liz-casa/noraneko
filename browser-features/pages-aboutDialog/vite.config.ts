import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

const r = (dir: string) => path.resolve(import.meta.dirname ?? ".", dir);

export default defineConfig({
  plugins: [
    react({
      jsxRuntime: "automatic",
      jsxImportSource: "preact",
    }),
  ],
  build: {
    outDir: "_dist",
    emptyOutDir: true,
    target:"esnext",
    rollupOptions: {
      
      input: {
        main: r("src/main.tsx"),
      },
      output: {
        entryFileNames: "[name].js",
        format: "iife",
      },
    },
  },
});
