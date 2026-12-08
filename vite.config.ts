import { defineConfig, Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Stamps dist/sw.js with a unique build cache version so every rebuild triggers
 * Service Worker skipWaiting(), clients.claim(), and outdated cache cleanup automatically.
 */
function autoUpdateSwPlugin(): Plugin {
  const buildVersion = `chaos-to-calendar-${Date.now()}`;
  return {
    name: "auto-update-sw",
    closeBundle() {
      const distSwPath = resolve(__dirname, "dist/sw.js");
      if (existsSync(distSwPath)) {
        const content = readFileSync(distSwPath, "utf-8").replace(
          /__SW_CACHE_VERSION__/g,
          buildVersion
        );
        writeFileSync(distSwPath, content, "utf-8");
      }
    }
  };
}

export default defineConfig({
  plugins: [react(), autoUpdateSwPlugin()],
  server: {
    host: "0.0.0.0",
    port: 5173,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:3001",
        changeOrigin: true,
        secure: false
      }
    }
  }
});
