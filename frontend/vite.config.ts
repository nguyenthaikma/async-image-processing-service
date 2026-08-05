import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Proxy is only used for `pnpm dev` against a locally-running backend
// (docker compose exposes the api on :3000). In the docker-compose stack,
// nginx does this same job for the production build (see frontend/nginx.conf).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      "/jobs": { target: "http://localhost:3000", changeOrigin: true },
      "/files": { target: "http://localhost:3000", changeOrigin: true },
    },
  },
});
