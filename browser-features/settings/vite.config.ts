// SPDX-License-Identifier: MPL-2.0
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

const r = (dir: string) => path.resolve(import.meta.dirname ?? ".", dir);

export default defineConfig({
  plugins: [
    react({ jsxRuntime: "automatic", jsxImportSource: "preact" }),
  ],
  build: {
    outDir: "_dist",
    emptyOutDir: true,
    target: "esnext",
    rollupOptions: {
      // budoux は、頁では使わない HTML の道具(linkedom)も連れてくる。使っていないものは束に入れない
      treeshake: { moduleSideEffects: (id) => !id.includes("/node_modules/") },
      input: { main: r("src/main.tsx") },
      output: { entryFileNames: "[name].js", format: "iife" },
    },
  },
});
