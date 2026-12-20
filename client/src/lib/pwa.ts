// ─────────────────────────────────────────────────────────────
// PWA Management & Registration Module for Darse Burhani
// Handles Service Worker lifecycle, installation prompts, and online/offline status
// ─────────────────────────────────────────────────────────────

import { useState, useEffect, useCallback } from "react";
import { clearAllFastCache } from "@/lib/fast-cache";

declare const __APP_VERSION__: string | undefined;
declare const __BUILD_ID__: string | undefined;

export const CURRENT_APP_VERSION =
  typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "1.7.0";
export const CURRENT_BUILD_ID =
  typeof __BUILD_ID__ !== "undefined" ? __BUILD_ID__ : "";

export interface AppUpdateDetail {
  version: string;
  buildId?: string | null;
  reason: "version-json" | "bundle-hash" | "service-worker";
}

function notifyAppUpdateAvailable(detail: AppUpdateDetail) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<AppUpdateDetail>("db:app-update-available", { detail }));
}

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
  if (!force && typeof navigator !== "undefined" && !navigator.onLine) return;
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
      await Promise.allSettled(cacheNames.map((name) => caches.delete(name)));
    }
  } catch {}

  try {
    if ("serviceWorker" in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({ type: "CLEAR_CACHES" });
    }
  } catch {}

  // Force mobile browsers & standalone PWAs to bypass HTTP disk cache for index.html
  try {
    const nextUrl = new URL(window.location.href);
    nextUrl.searchParams.set("_v", String(Date.now()));
    window.location.replace(nextUrl.toString());
  } catch {
    window.location.reload();
  }
}

let swRegistrationRef: ServiceWorkerRegistration | null = null;
let syncInFlight: Promise<boolean> | null = null;

/**
 * Directly sync all PWA updates (Service Worker, app shell cache, build hash check,
 * and in-memory data cache) safely without throwing errors.
 */
export async function syncAllPWAUpdates(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (typeof navigator !== "undefined" && !navigator.onLine) return false;
  if (syncInFlight) return syncInFlight;

  syncInFlight = (async () => {
    try {
      clearAllFastCache();

      if ("serviceWorker" in navigator) {
        const reg = swRegistrationRef || (await navigator.serviceWorker.getRegistration().catch(() => undefined));
        if (reg) {
          swRegistrationRef = reg;
          await reg.update().catch(() => {});
          if (reg.waiting) {
            reg.waiting.postMessage({ type: "SKIP_WAITING" });
          }
        }
        if (navigator.serviceWorker.controller) {
          navigator.serviceWorker.controller.postMessage({ type: "SYNC_NOW" });
        }
      }

      await checkForAppUpdate();

      window.dispatchEvent(new CustomEvent("db:pwa-sync", { detail: { timestamp: Date.now() } }));
      if ("BroadcastChannel" in window) {
        try {
          const ch = new BroadcastChannel("db-pwa-sync");
          ch.postMessage({ type: "SYNC", timestamp: Date.now() });
          ch.close();
        } catch {}
      }
      return true;
    } catch {
      return false;
    } finally {
      syncInFlight = null;
    }
  })();

  return syncInFlight;
}

function getCurrentEntryScriptSrc(): string | null {
  if (typeof document === "undefined") return null;
  const scripts = Array.from(document.querySelectorAll('script[type="module"][src]'));
  const entry = scripts.find((s) => (s.getAttribute("src") || "").includes("/assets/index-"));
  return entry ? entry.getAttribute("src") : null;
}

let checkingHtmlUpdate = false;

/**
 * Check if a new build/version has been published (works on both mobile site & installed PWA).
 * Checks /version.json first (cache: no-store) and falls back to /index.html bundle hash.
 * Dispatches "db:app-update-available" so the UI can show the update popup & auto hard-refresh.
 */
export async function checkForAppUpdate(): Promise<boolean> {
  if (typeof window === "undefined" || checkingHtmlUpdate || !navigator.onLine) return false;
  if ((import.meta as any).env?.DEV) return false;
  const currentEntry = getCurrentEntryScriptSrc();

  checkingHtmlUpdate = true;
  try {
    // 1. Check /version.json and /api/version (works across Express, Vercel, mobile Safari, Chrome, and PWA)
    for (const endpoint of [`/version.json?_=${Date.now()}`, `/api/version?_=${Date.now()}`]) {
      try {
        const vRes = await fetch(endpoint, {
          cache: "no-store",
          headers: { "Cache-Control": "no-cache" },
        });
        if (vRes.ok) {
          const vData = await vRes.json().catch(() => null);
          const latestVersion = vData?.version ? String(vData.version) : null;
          const latestBuildId = vData?.buildId ? String(vData.buildId) : null;
          if (
            (latestVersion && latestVersion !== CURRENT_APP_VERSION) ||
            (CURRENT_BUILD_ID && latestBuildId && latestBuildId !== CURRENT_BUILD_ID)
          ) {
            console.log("[PWA] New version published:", latestVersion, latestBuildId);
            notifyAppUpdateAvailable({
              version: latestVersion || CURRENT_APP_VERSION,
              buildId: latestBuildId,
              reason: "version-json",
            });
            return true;
          }
        }
      } catch {
        // Ignore transient endpoint error and try next
      }
    }

    // 2. Fallback: Check /index.html main bundle hash in production
    if (!currentEntry) return false;
    const res = await fetch(`/index.html?_=${Date.now()}`, {
      cache: "no-store",
      headers: { "Cache-Control": "no-cache" },
    });
    if (!res.ok) return false;
    const html = await res.text();
    const match = html.match(/src="(\/assets\/index-[^"]+\.js)"/);
    const latestEntry = match ? match[1] : null;
    if (latestEntry && latestEntry !== currentEntry) {
      console.log("[PWA] New build detected:", latestEntry, "(was", currentEntry, ")");
      notifyAppUpdateAvailable({
        version: CURRENT_APP_VERSION,
        reason: "bundle-hash",
      });
      return true;
    }
    return false;
  } catch {
    // Offline or transient network error — ignore
    return false;
  } finally {
    checkingHtmlUpdate = false;
  }
}

export async function manualCheckForUpdates(): Promise<"update-found" | "up-to-date" | "offline"> {
  if (typeof window === "undefined") return "up-to-date";
  if (typeof navigator !== "undefined" && !navigator.onLine) return "offline";
  try {
    if ("serviceWorker" in navigator) {
      const reg = swRegistrationRef || (await navigator.serviceWorker.getRegistration().catch(() => undefined));
      if (reg) {
        await reg.update().catch(() => {});
        if (reg.waiting) {
          reg.waiting.postMessage({ type: "SKIP_WAITING" });
          return "update-found";
        }
      }
    }
    const found = await checkForAppUpdate();
    return found ? "update-found" : "up-to-date";
  } catch {
    return "up-to-date";
  }
}

export function registerServiceWorker() {
  if (typeof window === "undefined") {
    return;
  }

  // Always schedule version checks even if Service Worker is unavailable (e.g. mobile in-app browsers)
  let checksStarted = false;
  const startGlobalUpdateChecks = () => {
    if (checksStarted) return;
    checksStarted = true;
    const runChecks = () => {
      void syncAllPWAUpdates();
    };
    void checkForAppUpdate();
    setInterval(runChecks, 2 * 60 * 1000);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") runChecks();
    });
    // Handle mobile Safari / Chrome bfcache resume where 'load' does not fire again
    window.addEventListener("pageshow", (event) => {
      if (event.persisted) runChecks();
    });
    window.addEventListener("focus", runChecks);
    window.addEventListener("online", runChecks);
    window.addEventListener("db:trigger-pwa-sync", runChecks);
  };

  if (!("serviceWorker" in navigator)) {
    if (document.readyState === "complete") startGlobalUpdateChecks();
    else window.addEventListener("load", startGlobalUpdateChecks);
    return;
  }

  // Track whether this tab was already controlled by an older Service Worker.
  // First-time visitors have no controller yet — claiming the page must NOT
  // trigger a redundant hard reload (`?_v=...`) that doubles load time & LCP.
  const hadController = Boolean(navigator.serviceWorker.controller);

  // Reload page only when replacing an EXISTING service worker (real app upgrade)
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController) {
      console.log("[PWA] Initial Service Worker took control — skipping redundant reload.");
      return;
    }
    console.log("[PWA] Controller changed — clearing cache & applying new version immediately.");
    void clearAllCachesAndHardReload();
  });

  // Also listen for explicit SW_ACTIVATED broadcast from sw.js
  navigator.serviceWorker.addEventListener("message", (event) => {
    if (event.data?.type === "SW_ACTIVATED") {
      if (!hadController) {
        console.log("[PWA] Initial SW activated:", event.data.cacheName, "— skipping redundant reload.");
        return;
      }
      console.log("[PWA] SW activated:", event.data.cacheName, "— hard refreshing.");
      void clearAllCachesAndHardReload();
    }
  });

  const registerNow = () => {
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then((reg) => {
        swRegistrationRef = reg;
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

        // Run immediate & periodic update checks for both mobile site and PWA
        void reg.update().catch(() => {});
        startGlobalUpdateChecks();
      })
      .catch((err) => {
        console.warn("[PWA] Service Worker registration failed:", err);
        startGlobalUpdateChecks();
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
  };

  if (document.readyState === "complete") {
    registerNow();
  } else {
    window.addEventListener("load", registerNow);
  }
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

  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);

  const syncNow = useCallback(async () => {
    setIsSyncing(true);
    try {
      const ok = await syncAllPWAUpdates();
      if (ok) setLastSyncedAt(Date.now());
      return ok;
    } finally {
      setIsSyncing(false);
    }
  }, []);

  return {
    canInstall: !isInstalled,
    canPromptDirectly: Boolean(deferredPrompt),
    dismissed,
    isInstalled,
    isOnline,
    isSyncing,
    lastSyncedAt,
    syncNow,
    installPWA,
    dismissInstall,
  };
}

/**
 * Automatically optimizes viewport CSS variables (--app-vh, --app-vw),
 * display-tier attributes, orientation, and PWA standalone flags across all screens.
 */
export function useDisplayOptimizer() {
  useEffect(() => {
    if (typeof window === "undefined") return;

    let rafId = 0;
    const applyDisplayMetrics = () => {
      rafId = 0;
      const root = document.documentElement;
      const vw = window.visualViewport?.width || window.innerWidth;
      const vh = window.visualViewport?.height || window.innerHeight;

      root.style.setProperty("--app-vw", `${vw * 0.01}px`);
      root.style.setProperty("--app-vh", `${vh * 0.01}px`);

      const tier =
        vw <= 375
          ? "xs-phone"
          : vw < 768
          ? "mobile"
          : vw < 1024
          ? "tablet"
          : vw < 1440
          ? "desktop"
          : vw < 1920
          ? "wide"
          : "tv-4k";

      root.setAttribute("data-display-tier", tier);
      root.setAttribute("data-orientation", vw >= vh ? "landscape" : "portrait");
      root.setAttribute("data-pwa-standalone", isPWAStandalone() ? "true" : "false");
    };

    const scheduleUpdate = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(applyDisplayMetrics);
    };

    applyDisplayMetrics();
    window.addEventListener("resize", scheduleUpdate, { passive: true });
    window.addEventListener("orientationchange", scheduleUpdate, { passive: true });
    window.visualViewport?.addEventListener("resize", scheduleUpdate, { passive: true });

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("resize", scheduleUpdate);
      window.removeEventListener("orientationchange", scheduleUpdate);
      window.visualViewport?.removeEventListener("resize", scheduleUpdate);
    };
  }, []);
}
