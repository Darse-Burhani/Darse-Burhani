// ─────────────────────────────────────────────────────────────
// PWA Management & Registration Module for Darse Burhani
// Handles Service Worker lifecycle, installation prompts, and online/offline status
// ─────────────────────────────────────────────────────────────

import { useState, useEffect, useCallback } from "react";
import { clearAllFastCache } from "@/lib/fast-cache";

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: "accepted" | "dismissed";
    platform: string;
  }>;
  prompt(): Promise<void>;
}

// Global deferred prompt holder
let deferredPrompt: BeforeInstallPromptEvent | null = null;
const installListeners = new Set<(canInstall: boolean) => void>();

let refreshing = false;

/**
 * Purge all Service Worker Cache Storage + in-memory fast cache and force a hard reload.
 * Guarded by a 5-second sessionStorage cooldown to prevent infinite reload loops.
 */
export async function clearAllCachesAndHardReload(force = false): Promise<void> {
  if (typeof window === "undefined") return;
  if (refreshing && !force) return;

  try {
    const lastReload = Number(sessionStorage.getItem("db_pwa_hard_reload_at") || "0");
    if (!force && lastReload && Date.now() - lastReload < 5000) {
      return;
    }
    sessionStorage.setItem("db_pwa_hard_reload_at", String(Date.now()));
  } catch {}

  refreshing = true;
  clearAllFastCache();

  try {
    if ("caches" in window) {
      const cacheNames = await caches.keys();
      await Promise.all(cacheNames.map((name) => caches.delete(name)));
    }
  } catch {}

  try {
    if ("serviceWorker" in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({ type: "CLEAR_CACHES" });
    }
  } catch {}

  window.location.reload();
}

function getCurrentEntryScriptSrc(): string | null {
  if (typeof document === "undefined") return null;
  const scripts = Array.from(document.querySelectorAll('script[type="module"][src]'));
  const entry = scripts.find((s) => (s.getAttribute("src") || "").includes("/assets/index-"));
  return entry ? entry.getAttribute("src") : null;
}

let checkingHtmlUpdate = false;

/**
 * Check if a new Vite build has been deployed (even if sw.js itself did not change).
 * If the main entry bundle hash in /index.html changed, clear caches and hard-reload immediately.
 */
export async function checkForAppUpdate(): Promise<void> {
  if (typeof window === "undefined" || checkingHtmlUpdate || !navigator.onLine) return;
  const currentEntry = getCurrentEntryScriptSrc();
  if (!currentEntry) return; // Dev mode (no /assets/index-*.js)

  checkingHtmlUpdate = true;
  try {
    const res = await fetch(`/index.html?_=${Date.now()}`, {
      cache: "no-store",
      headers: { "Cache-Control": "no-cache" },
    });
    if (!res.ok) return;
    const html = await res.text();
    const match = html.match(/src="(\/assets\/index-[^"]+\.js)"/);
    const latestEntry = match ? match[1] : null;
    if (latestEntry && latestEntry !== currentEntry) {
      console.log("[PWA] New build detected:", latestEntry, "(was", currentEntry, ") — hard refreshing.");
      await clearAllCachesAndHardReload();
    }
  } catch {
    // Offline or transient network error — ignore
  } finally {
    checkingHtmlUpdate = false;
  }
}

export function registerServiceWorker() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    return;
  }

  // Reload page when new service worker takes control (new app version)
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    console.log("[PWA] Controller changed — clearing cache & applying new version immediately.");
    void clearAllCachesAndHardReload();
  });

  // Also listen for explicit SW_ACTIVATED broadcast from sw.js
  navigator.serviceWorker.addEventListener("message", (event) => {
    if (event.data?.type === "SW_ACTIVATED") {
      console.log("[PWA] SW activated:", event.data.cacheName, "— hard refreshing.");
      void clearAllCachesAndHardReload();
    }
  });

  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then((reg) => {
        console.log("[PWA] Service Worker registered with scope:", reg.scope);

        // If a worker is already waiting, trigger skipWaiting immediately
        if (reg.waiting) {
          reg.waiting.postMessage({ type: "SKIP_WAITING" });
        }

        // Check for updates when a new worker is installing
        reg.onupdatefound = () => {
          const installingWorker = reg.installing;
          if (installingWorker) {
            installingWorker.onstatechange = () => {
              if (installingWorker.state === "installed") {
                if (navigator.serviceWorker.controller) {
                  console.log("[PWA] New version installed! Signaling skipWaiting to activate.");
                  installingWorker.postMessage({ type: "SKIP_WAITING" });
                } else {
                  console.log("[PWA] App cached and ready for offline usage.");
                }
              }
            };
          }
        };

        const runUpdateChecks = () => {
          reg.update().catch(() => {});
          void checkForAppUpdate();
        };

        // Periodic background update check every 5 minutes
        setInterval(runUpdateChecks, 5 * 60 * 1000);

        // Immediate check when mobile user brings app to foreground or regains network
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") {
            runUpdateChecks();
          }
        });

        window.addEventListener("focus", runUpdateChecks);
        window.addEventListener("online", runUpdateChecks);
      })
      .catch((err) => {
        console.warn("[PWA] Service Worker registration failed:", err);
      });

    // Listen for install prompt from browser
    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      deferredPrompt = e as BeforeInstallPromptEvent;
      installListeners.forEach((listener) => listener(true));
      console.log("[PWA] 'beforeinstallprompt' captured, ready to prompt install.");
    });

    // Listen for app installed event
    window.addEventListener("appinstalled", () => {
      deferredPrompt = null;
      installListeners.forEach((listener) => listener(false));
      console.log("[PWA] Darse Burhani application successfully installed!");
    });
  });
}

// Check if running in standalone PWA window
export function isPWAStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as any).standalone === true ||
    document.referrer.includes("android-app://")
  );
}

// React hook for PWA status and installation banner
export function usePWA() {
  const [canInstall, setCanInstall] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    if (isPWAStandalone()) return false;
    if (deferredPrompt) return true;
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as any).MSStream;
    return isIOS;
  });
  const [isInstalled, setIsInstalled] = useState<boolean>(() => isPWAStandalone());
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [dismissed, setDismissed] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try {
      const isDismissedSession = sessionStorage.getItem("db-pwa-dismissed") === "true";
      const dismissedUntil = localStorage.getItem("db-pwa-dismissed-until");
      if (dismissedUntil && Number(dismissedUntil) > Date.now()) {
        return true;
      }
      return isDismissedSession;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const handleStatus = (available: boolean) => {
      setCanInstall(available);
      setIsInstalled(isPWAStandalone());
    };

    installListeners.add(handleStatus);

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    // Initial check
    if (deferredPrompt) {
      setCanInstall(true);
    }
    setIsInstalled(isPWAStandalone());

    return () => {
      installListeners.delete(handleStatus);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const installPWA = useCallback(async () => {
    if (!deferredPrompt) {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("show-pwa-install-guide"));
      }
      return false;
    }

    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        console.log("[PWA] User accepted installation prompt");
        deferredPrompt = null;
        setCanInstall(false);
        return true;
      } else {
        console.log("[PWA] User dismissed installation prompt");
        return false;
      }
    } catch (err) {
      console.error("[PWA] Error triggering install:", err);
      return false;
    }
  }, []);

  const dismissInstall = useCallback(() => {
    setDismissed(true);
    if (typeof window !== "undefined") {
      try {
        sessionStorage.setItem("db-pwa-dismissed", "true");
        // Dismiss for 7 days so user is not repeatedly prompted on every page load
        localStorage.setItem("db-pwa-dismissed-until", String(Date.now() + 7 * 86400000));
      } catch {}
    }
  }, []);

  return {
    canInstall: !isInstalled,
    canPromptDirectly: Boolean(deferredPrompt),
    dismissed,
    isInstalled,
    isOnline,
    installPWA,
    dismissInstall,
  };
}
