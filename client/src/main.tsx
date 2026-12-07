import "@/lib/fetch-auth";
import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, useLocation } from "react-router-dom";
import "./fatimi-theme.css";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { registerServiceWorker, clearAllCachesAndHardReload } from "@/lib/pwa";
import { SpeedInsights } from "@vercel/speed-insights/react";
import { Analytics } from "@vercel/analytics/react";
import App from "./App";

function VercelObservability() {
  const location = useLocation();
  return (
    <>
      <SpeedInsights route={location.pathname} />
      <Analytics />
    </>
  );
}

// Register PWA Service Worker for offline resilience and home screen installation
registerServiceWorker();

// Auto-recover if a new production deployment has replaced hashed asset chunks
if (typeof window !== "undefined") {
  // Clean up cache-busting _v query param after a forced mobile/PWA hard refresh
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has("_v")) {
      url.searchParams.delete("_v");
      window.history.replaceState({}, "", url.pathname + url.search + url.hash);
    }
  } catch {}

  window.addEventListener("vite:preloadError", (event) => {
    event.preventDefault();
    void clearAllCachesAndHardReload();
  });
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Providers>
        <App />
        <VercelObservability />
      </Providers>
    </BrowserRouter>
  </React.StrictMode>,
);
