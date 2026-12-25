import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // "npm run dev:cloud" runs the API beside this server.
  server: { proxy: { "/api": { target: "http://127.0.0.1:8788", changeOrigin: false } } },
});
