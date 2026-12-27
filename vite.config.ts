import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  // Relative asset paths so the build also runs from file:// inside
  // the Electron portable exe.
  base: "./",
  plugins: [react(), tailwindcss()],
  assetsInclude: ["**/*.glb"],
  server: { host: true, port: 5173 },
  build: { chunkSizeWarningLimit: 4096 },
});
