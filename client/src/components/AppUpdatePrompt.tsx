"use client";

import React, { useEffect, useState, useCallback } from "react";
import { RefreshCw, Sparkles, X } from "lucide-react";
import {
  clearAllCachesAndHardReload,
  CURRENT_APP_VERSION,
  type AppUpdateDetail,
} from "@/lib/pwa";

export function AppUpdatePrompt() {
  const [updateInfo, setUpdateInfo] = useState<AppUpdateDetail | null>(null);
  const [countdown, setCountdown] = useState<number>(5);
  const [snoozedUntil, setSnoozedUntil] = useState<number>(0);
  const [updating, setUpdating] = useState<boolean>(false);

  const triggerHardRefresh = useCallback(() => {
    setUpdating(true);
    void clearAllCachesAndHardReload(true);
  }, []);

  useEffect(() => {
    const onUpdateAvailable = (e: Event) => {
      const custom = e as CustomEvent<AppUpdateDetail>;
      if (Date.now() < snoozedUntil) return;
      setUpdateInfo(
        custom.detail || {
          version: CURRENT_APP_VERSION,
          reason: "version-json",
        },
      );
      setCountdown(5);
    };

    window.addEventListener("db:app-update-available", onUpdateAvailable);
    return () => {
      window.removeEventListener("db:app-update-available", onUpdateAvailable);
    };
  }, [snoozedUntil]);

  useEffect(() => {
    if (!updateInfo || updating) return;
    if (countdown <= 0) {
      triggerHardRefresh();
      return;
    }
    const timer = setTimeout(() => {
      setCountdown((prev) => prev - 1);
    }, 1000);
    return () => clearTimeout(timer);
  }, [updateInfo, countdown, updating, triggerHardRefresh]);

  if (!updateInfo) return null;

  return (
    <div
      role="dialog"
      aria-live="polite"
      aria-label="New version update available"
      className="fixed inset-x-3 bottom-24 sm:left-auto sm:right-6 sm:w-[380px] lg:bottom-6 z-[9998] animate-in fade-in slide-in-from-bottom-4 duration-300"
    >
      <div className="bg-[#18181B] text-white rounded-3xl border border-[#C59B27]/60 shadow-[0_16px_40px_-8px_rgba(24,24,27,0.55)] p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#F3B833] text-[#18181B] flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-extrabold tracking-tight text-white">
                  New Update Available
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-[#F3B833]/20 text-[#F3B833] border border-[#F3B833]/40">
                  v{updateInfo.version}
                </span>
              </div>
              <p className="text-xs text-[#DDD5C4] mt-1 leading-relaxed">
                {updating
                  ? "Clearing cache and loading latest version..."
                  : `Refreshing automatically in ${countdown}s for the latest Darse Burhani update.`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setSnoozedUntil(Date.now() + 60_000);
              setUpdateInfo(null);
            }}
            className="p-2 -mr-1 -mt-1 text-[#DDD5C4]/70 hover:text-white rounded-xl hover:bg-white/10 transition-colors cursor-pointer touch-manipulation"
            aria-label="Dismiss update notice"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4 flex items-center gap-2.5">
          <button
            type="button"
            onClick={triggerHardRefresh}
            disabled={updating}
            className="flex-1 min-h-[44px] px-4 py-2.5 bg-[#F3B833] hover:bg-[#C59B27] active:scale-95 text-[#18181B] rounded-2xl text-xs font-extrabold transition-all cursor-pointer flex items-center justify-center gap-2 touch-manipulation disabled:opacity-70"
          >
            <RefreshCw className={`w-4 h-4 ${updating ? "animate-spin" : ""}`} />
            <span>{updating ? "Updating..." : "Update Now"}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSnoozedUntil(Date.now() + 60_000);
              setUpdateInfo(null);
            }}
            className="min-h-[44px] px-4 py-2.5 bg-white/10 hover:bg-white/15 active:scale-95 text-[#DDD5C4] rounded-2xl text-xs font-bold transition-all cursor-pointer touch-manipulation"
          >
            Later
          </button>
        </div>
      </div>
    </div>
  );
}
