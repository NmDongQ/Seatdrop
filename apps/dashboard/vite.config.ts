import { fileURLToPath, URL } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@shared": fileURLToPath(new URL("../../packages/shared", import.meta.url)),
    },
  },
  server: {
    host: "0.0.0.0",
    port: 3003,
  },
});
