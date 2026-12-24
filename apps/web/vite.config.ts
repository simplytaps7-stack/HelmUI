import { defineConfig, createLogger } from "vite";
import react from "@vitejs/plugin-react";

const logger = createLogger();
const origError = logger.error.bind(logger);
logger.error = (msg, options) => {
  if (typeof msg === "string" && msg.includes("http proxy error") && msg.includes("ECONNREFUSED")) return;
  origError(msg, options);
};

function quietProxy(target: string) {
  return {
    target,
    changeOrigin: true,
    configure: (proxy: any) => {
      proxy.on("error", (_err: any, _req: any, res: any) => {
        if (res?.writeHead && !res.headersSent) {
          res.writeHead(502, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: { code: "backend_unavailable", message: "The Helm API is not running or crashed (nothing on port 8787). Check the API terminal for the error, then restart it.", retryable: true } }));
        }
      });
    },
  };
}

export default defineConfig({
  customLogger: logger,
  plugins: [react()],
  // Pre-bundle packages used only by lazily loaded screens, so the dev server does not re-bundle mid-session
  // (that reload made the open page fail with "Failed to fetch dynamically imported module").
  optimizeDeps: { include: ["livekit-client", "maplibre-gl"] },
  server: {
    host: "0.0.0.0",
    port: 5173,
    proxy: {
      "/api/chat": quietProxy("http://127.0.0.1:8787"),
      "/v1": quietProxy("http://127.0.0.1:8787"),
      "/desktop": {
        target: "http://localhost:3000",
        changeOrigin: true,
        ws: true,
      },
    },
  },
  preview: {
    host: true,
    port: 4173,
    allowedHosts: [".trycloudflare.com"], // Termux public link (scripts/termux-deploy.sh)
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});
