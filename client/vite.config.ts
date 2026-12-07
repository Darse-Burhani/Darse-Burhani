import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import fs from "node:fs";
import http from "node:http";

const appVersion = (() => {
  try {
    return fs.readFileSync(path.resolve(__dirname, "../VERSION"), "utf8").trim() || "1.7.0";
  } catch {
    return "1.7.0";
  }
})();
const buildId = Date.now().toString(36);

function emitVersionJsonPlugin() {
  return {
    name: "emit-version-json",
    writeBundle(options: { dir?: string }) {
      const outDir = options.dir || path.resolve(__dirname, "dist");
      fs.mkdirSync(outDir, { recursive: true });
      fs.writeFileSync(
        path.join(outDir, "version.json"),
        JSON.stringify(
          {
            version: appVersion,
            buildId,
            publishedAt: new Date().toISOString(),
          },
          null,
          2,
        ),
        "utf8",
      );
    },
  };
}

// Keep-alive agent for Vite dev proxy to prevent socket drops and transient ECONNRESET
const proxyAgent = new http.Agent({
  keepAlive: true,
  keepAliveMsecs: 15000,
  maxSockets: 100,
  maxFreeSockets: 20,
  timeout: 60000,
});

// Vite dev server for the React SPA.
// - `@` aliases the app source tree (same as the old Next.js app)
// - `next/*` imports are shimmed so the existing pages run unchanged
// - `/api` and `/uploads` are proxied to the Vite-powered Express backend
export default defineConfig({
  plugins: [react(), emitVersionJsonPlugin()],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
    __BUILD_ID__: JSON.stringify(buildId),
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      "next/link": path.resolve(__dirname, "src/shims/next-link.tsx"),
      "next/navigation": path.resolve(__dirname, "src/shims/next-navigation.ts"),
      "next-auth/react": path.resolve(__dirname, "src/shims/next-auth-react.tsx"),
      "@vercel/speed-insights/next": "@vercel/speed-insights/react",
      "@vercel/analytics/next": "@vercel/analytics/react",
    },
  },
  server: {
    host: "0.0.0.0",
    port: 3000,
    strictPort: true,
    hmr: {
      clientPort: 3000,
      protocol: "ws",
    },
    proxy: {
      "/api": {
        target: process.env.API_PROXY_TARGET || "http://127.0.0.1:4000",
        changeOrigin: true,
        secure: false,
        agent: proxyAgent,
        timeout: 60000,
        configure: (proxy) => {
          proxy.on("error", (err, _req, res) => {
            console.warn("[vite:proxy] Upstream connection warning:", (err as any)?.code || err);
            if (res && "writeHead" in res && !res.headersSent) {
              res.writeHead(503, { "Content-Type": "application/json" });
              res.end(
                JSON.stringify({
                  success: false,
                  error: "Backend server is starting up or reloading. Please try again in a moment.",
                  code: (err as any)?.code || "PROXY_ERROR",
                }),
              );
            }
          });
        },
      },
      "/uploads": {
        target: process.env.API_PROXY_TARGET || "http://127.0.0.1:4000",
        changeOrigin: true,
        secure: false,
        agent: proxyAgent,
        timeout: 60000,
      },
    },
  },
  build: {
    outDir: "dist",
    target: "es2022",
    sourcemap: false,
    chunkSizeWarningLimit: 1000,
    cssCodeSplit: true,
    reportCompressedSize: false,
    modulePreload: {
      resolveDependencies: (_filename, deps) => {
        // Exclude heavy lazy chunks from initial page preload so login and dashboard load instantly
        return deps.filter(
          (dep) =>
            !dep.includes("vendor-three") &&
            !dep.includes("vendor-charts") &&
            !dep.includes("vendor-pdf") &&
            !dep.includes("vendor-export") &&
            !dep.includes("jspdf") &&
            !dep.includes("html2canvas") &&
            !dep.includes("LibraryShelf360")
        );
      },
    },
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules")) {
            if (id.includes("three") || id.includes("@react-three")) {
              return "vendor-three";
            }
            if (id.includes("recharts") || id.includes("d3-")) {
              return "vendor-charts";
            }
            if (id.includes("framer-motion")) {
              return "vendor-framer";
            }
            if (id.includes("pdfjs-dist")) {
              return "vendor-pdf";
            }
            if (id.includes("lucide-react")) {
              return "vendor-icons";
            }
            if (id.includes("jsbarcode") || id.includes("qrcode")) {
              return "vendor-barcode";
            }
            if (id.includes("jspdf") || id.includes("html2canvas")) {
              return "vendor-export";
            }
            if (id.includes("@tanstack/")) {
              return "vendor-tanstack";
            }
            if (id.includes("react") || id.includes("react-dom") || id.includes("react-router")) {
              return "vendor-react";
            }
          }
        },
      },
    },
  },
});
