"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowLeftRight,
  Calendar,
  Check,
  Compass,
  DoorOpen,
  Download,
  FileSpreadsheet,
  LayoutGrid,
  MapPin,
  Maximize2,
  Minimize2,
  Phone,
  Power,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  UserCheck,
  Users,
  Video,
  Volume2,
  VolumeX,
  X,
  Zap,
} from "lucide-react";
import { toast } from "@/components/ui/toast";
import { normalizeUploadUrl } from "@/lib/utils";

type SeatStatus = "ABSENT" | "PRESENT" | "EXCUSED";

interface ImtehanPaper {
  id: string;
  hijriDate: string;
  gregorianDate: string;
  dateLabel: string;
  dayAr: string;
  dayEn: string;
  session: "MORNING" | "EVENING";
  timeWindow: string;
  titleAr: string;
  titleEn: string;
}

interface ImtehanSeat {
  seatNumber: number;
  studentId: string | null;
  studentCode: string | null;
  its: string | null;
  name: string | null;
  grade: string | null;
  section: string | null;
  avatarUrl: string | null;
  status: SeatStatus;
  scannedAt: string | null;
  method: string | null;
  note: string | null;
}

interface RosterStudent {
  id: string;
  studentCode: string;
  its: string | null;
  name: string;
  grade: string;
  section: string;
  avatarUrl: string | null;
}

interface LayoutRow {
  rowLabel: string;
  zone: "FRONT" | "REAR";
  aisleBefore?: boolean;
  cells: Array<{ type: "SEAT"; seatNumber: number } | { type: "BLANK" }>;
}

interface ImtehanGridPayload {
  activePaperId: string;
  sessionTitle: string;
  examDate: string;
  scanningEnabled: boolean;
  seats: Record<string, ImtehanSeat>;
  schedule: ImtehanPaper[];
  layout: LayoutRow[];
  roster: RosterStudent[];
  updatedAt: string;
}

interface DynamicStudentProfile {
  id: string;
  studentCode: string;
  its: string | null;
  trNo: string | null;
  name: string;
  nameAr: string | null;
  grade: string;
  section: string;
  academicStatus: string | null;
  fatherName: string | null;
  fatherPhone: string | null;
  mobileNumber: string | null;
  watan: string | null;
  residentCity: string | null;
  dobHijri: string | null;
  hafizYear: string | null;
  email: string | null;
  avatarUrl: string | null;
  todayScans: Array<{
    id: string;
    scannedAt: string;
    deviceName: string | null;
    method: string | null;
    verifyMode: string | null;
    outcome: string;
  }>;
}

type StatusFilter = "ALL" | "ABSENT" | "PRESENT" | "UNASSIGNED";
type ViewDensity = "PORTRAIT" | "COMPACT";

function getSeatInitials(name?: string | null): string {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ""}${parts[parts.length - 1][0] || ""}`.toUpperCase();
}

function formatTimeIST(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === "suspended") {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

function playScanChime(kind: "PRESENT" | "ALERT") {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const play = () => {
      const now = ctx.currentTime;
      const playTone = (freq: number, start: number, duration: number, gainPeak: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = kind === "ALERT" ? "triangle" : "sine";
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + duration + 0.02);
      };

      if (kind === "PRESENT") {
        playTone(659.25, now, 0.14, 0.12);
        playTone(880, now + 0.09, 0.22, 0.14);
      } else {
        playTone(330, now, 0.18, 0.1);
      }
    };

    if (ctx.state === "suspended") {
      ctx.resume().then(play).catch(() => {});
    } else {
      play();
    }
  } catch {
    // AudioContext blocked or unsupported
  }
}

export default function ImtehanGridPage() {
  const [grid, setGrid] = useState<ImtehanGridPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Real-time SSE connection state
  const [sseState, setSseState] = useState<"CONNECTING" | "LIVE" | "RECONNECTING">("CONNECTING");
  const [lastScanned, setLastScanned] = useState<{
    seatNumber: number;
    name: string;
    time: string;
  } | null>(null);
  const [pulsingSeats, setPulsingSeats] = useState<Record<number, boolean>>({});
  const [brokenAvatars, setBrokenAvatars] = useState<Record<string, boolean>>({});

  // UI controls (non-blocking, zero-overlay)
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    const saved = localStorage.getItem("imtehan_sound_enabled");
    return saved === null ? true : saved === "true";
  });
  const [viewDensity, setViewDensity] = useState<ViewDensity>("PORTRAIT");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [selectedSeatNumber, setSelectedSeatNumber] = useState<number | null>(1);
  const [swapSourceSeat, setSwapSourceSeat] = useState<number | null>(null);
  const [activeToolbarTab, setActiveToolbarTab] = useState<"NONE" | "ALLOCATE" | "EXCEL" | "TIMETABLE">("NONE");

  // Inspector & allocation state
  const [autoGrade, setAutoGrade] = useState("ALL");
  const [autoShuffle, setAutoShuffle] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [manualNote, setManualNote] = useState("");
  const [dynamicProfile, setDynamicProfile] = useState<DynamicStudentProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const gridContainerRef = useRef<HTMLDivElement | null>(null);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("imtehan_sound_enabled", String(next));
      } catch {}
      if (next) {
        getAudioContext();
        playScanChime("PRESENT");
      }
      return next;
    });
  }, []);

  const triggerSeatPulse = useCallback((seatNumber: number) => {
    setPulsingSeats((prev) => ({ ...prev, [seatNumber]: true }));
    setTimeout(() => {
      setPulsingSeats((prev) => {
        const next = { ...prev };
        delete next[seatNumber];
        return next;
      });
    }, 2600);
  }, []);

  const fetchGrid = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await fetch("/api/imtehan/grid", { credentials: "include" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to load Imtehan grid");
      }
      setGrid(json.data);
      setError(null);
    } catch (err: any) {
      setError(err?.message || "Unable to load Imtehan grid");
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchGrid(false);
  }, [fetchGrid]);

  // Real-time SSE listener: respects scanningEnabled ON/OFF and enforces one-person-per-scan
  useEffect(() => {
    let es: EventSource | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      setSseState(attempt === 0 ? "CONNECTING" : "RECONNECTING");
      es = new EventSource("/api/biometric/events/stream", { withCredentials: true });

      es.onopen = () => {
        const wasReconnect = attempt > 0;
        attempt = 0;
        setSseState("LIVE");
        if (wasReconnect) {
          fetchGrid(true);
        }
      };

      es.onmessage = (msg) => {
        if (!msg.data || msg.data.startsWith(":")) return;
        try {
          const event = JSON.parse(msg.data);

          if (event.type === "IMTEHAN_SYNC" && event.state) {
            setGrid((prev) => (prev ? { ...prev, ...event.state } : prev));
            return;
          }

          if (event.type === "IMTEHAN_SEAT_UPDATE" && event.seat) {
            const updated: ImtehanSeat = event.seat;
            setGrid((prev) => {
              if (!prev) return prev;
              return {
                ...prev,
                seats: {
                  ...prev.seats,
                  [String(updated.seatNumber)]: updated,
                },
              };
            });
            triggerSeatPulse(updated.seatNumber);
            if (updated.status === "PRESENT") {
              setLastScanned({
                seatNumber: updated.seatNumber,
                name: updated.name || `Seat #${updated.seatNumber}`,
                time: formatTimeIST(updated.scannedAt || new Date().toISOString()),
              });
              if (soundEnabledRef.current) {
                playScanChime("PRESENT");
              }
            }
            return;
          }

          // Live hardware biometric scan event
          if ((event.type === "MATCHED" || event.type === "DUPLICATE") && event.role === "STUDENT") {
            const incomingStudentId = event.student?.id;
            const incomingIts = event.student?.its ? String(event.student.its).trim() : null;
            const incomingFingerprint = event.fingerprint ? String(event.fingerprint).trim() : null;

            setGrid((prev) => {
              if (!prev) return prev;
              // When scanning is OFF, do not accept any scan
              if (!prev.scanningEnabled) return prev;

              const nextSeats = { ...prev.seats };
              let matchedSeat: ImtehanSeat | null = null;

              for (const seat of Object.values(nextSeats)) {
                if (
                  (incomingStudentId && seat.studentId === incomingStudentId) ||
                  (incomingIts && seat.its && seat.its === incomingIts) ||
                  (incomingFingerprint && seat.its && seat.its === incomingFingerprint)
                ) {
                  matchedSeat = seat;
                  break;
                }
              }

              if (!matchedSeat) {
                return prev;
              }

              // One person per scan: ignore duplicate/subsequent scans once PRESENT or EXCUSED
              if (matchedSeat.status === "PRESENT" || matchedSeat.status === "EXCUSED") {
                return prev;
              }

              const scannedAtIso = event.timestamp || new Date().toISOString();
              const updatedSeat: ImtehanSeat = {
                ...matchedSeat,
                status: "PRESENT",
                scannedAt: scannedAtIso,
                method: "BIOMETRIC",
              };

              nextSeats[String(matchedSeat.seatNumber)] = updatedSeat;
              triggerSeatPulse(matchedSeat.seatNumber);
              setLastScanned({
                seatNumber: matchedSeat.seatNumber,
                name: updatedSeat.name || event.student?.name || `Seat #${matchedSeat.seatNumber}`,
                time: formatTimeIST(scannedAtIso),
              });
              if (soundEnabledRef.current) {
                playScanChime("PRESENT");
              }

              return {
                ...prev,
                seats: nextSeats,
              };
            });
          }
        } catch {
          // Ignore malformed SSE frame
        }
      };

      es.onerror = () => {
        if (disposed) return;
        es?.close();
        es = null;
        setSseState("RECONNECTING");
        const delay = Math.min(12_000, 1500 * Math.pow(2, attempt));
        attempt++;
        retryTimer = setTimeout(connect, delay);
      };
    };

    connect();
    return () => {
      disposed = true;
      if (retryTimer) clearTimeout(retryTimer);
      es?.close();
    };
  }, [fetchGrid, triggerSeatPulse]);

  const activePaper = useMemo(() => {
    if (!grid) return null;
    return grid.schedule?.find((p) => p.id === grid.activePaperId) || null;
  }, [grid]);

  // Derived metrics (no Late)
  const stats = useMemo(() => {
    const all = grid ? Object.values(grid.seats) : [];
    const assigned = all.filter((s) => Boolean(s.studentId));
    const present = assigned.filter((s) => s.status === "PRESENT").length;
    const absent = assigned.filter((s) => s.status === "ABSENT").length;
    const excused = assigned.filter((s) => s.status === "EXCUSED").length;
    const unassigned = all.length - assigned.length;
    return {
      totalSeats: all.length,
      assignedCount: assigned.length,
      present,
      absent,
      excused,
      unassigned,
    };
  }, [grid]);

  const grades = useMemo(() => {
    if (!grid) return [];
    return Array.from(new Set(grid.roster.map((r) => r.grade).filter(Boolean))).sort();
  }, [grid]);

  const selectedSeat = useMemo(() => {
    if (!grid || !selectedSeatNumber) return null;
    return grid.seats[String(selectedSeatNumber)] || null;
  }, [grid, selectedSeatNumber]);

  useEffect(() => {
    setManualNote(selectedSeat?.note || "");
  }, [selectedSeatNumber, selectedSeat?.note]);

  // Dynamically load full Talabat profile whenever an assigned seat is clicked
  useEffect(() => {
    const sid = selectedSeat?.studentId;
    if (!sid) {
      setDynamicProfile(null);
      setProfileLoading(false);
      return;
    }
    let cancelled = false;
    setProfileLoading(true);
    fetch(`/api/imtehan/student/${encodeURIComponent(sid)}`, { credentials: "include" })
      .then((r) => r.json())
      .then((json) => {
        if (!cancelled && json?.success && json.data) {
          setDynamicProfile(json.data);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setProfileLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedSeat?.studentId, selectedSeat?.status]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      gridContainerRef.current?.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  };

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  // API mutation helpers
  const toggleScanning = async () => {
    if (!grid) return;
    setBusyAction("toggle-scan");
    try {
      const next = !grid.scanningEnabled;
      const res = await fetch("/api/imtehan/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ scanningEnabled: next }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      setGrid((prev) => (prev ? { ...prev, ...json.data } : prev));
      toast.success(next ? "Scanning is now ON — accepting live scans" : "Scanning is now OFF — scans paused");
    } catch (err: any) {
      toast.error(err?.message || "Failed to toggle scanning");
    } finally {
      setBusyAction(null);
    }
  };

  const handlePaperChange = async (paperId: string) => {
    setBusyAction("paper");
    try {
      const res = await fetch("/api/imtehan/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ activePaperId: paperId }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      setGrid((prev) => (prev ? { ...prev, ...json.data } : prev));
      toast.success("Switched active Imtehan paper");
    } catch (err: any) {
      toast.error(err?.message || "Failed to switch paper");
    } finally {
      setBusyAction(null);
    }
  };

  const handleSeatClick = async (seatNumber: number) => {
    if (swapSourceSeat !== null && swapSourceSeat !== seatNumber) {
      setBusyAction("swap");
      try {
        const res = await fetch("/api/imtehan/allocate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ action: "swap", fromSeat: swapSourceSeat, toSeat: seatNumber }),
        });
        const json = await res.json();
        if (!json.success) throw new Error(json.error);
        setGrid((prev) => (prev ? { ...prev, ...json.data } : prev));
        toast.success(`Swapped Seat #${swapSourceSeat} with Seat #${seatNumber}`);
        setSelectedSeatNumber(seatNumber);
      } catch (err: any) {
        toast.error(err?.message || "Failed to swap seats");
      } finally {
        setSwapSourceSeat(null);
        setBusyAction(null);
      }
      return;
    }
    setSelectedSeatNumber(seatNumber);
  };

  const clearSeat = async (seatNumber: number) => {
    setBusyAction(`clear-${seatNumber}`);
    try {
      const res = await fetch("/api/imtehan/allocate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action: "assign", seatNumber, studentId: null }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      setGrid((prev) => (prev ? { ...prev, ...json.data } : prev));
      toast.success(`Cleared Seat #${seatNumber}`);
    } catch (err: any) {
      toast.error(err?.message || "Failed to clear seat");
    } finally {
      setBusyAction(null);
    }
  };

  const updateSeatStatus = async (seatNumber: number, status: SeatStatus) => {
    setBusyAction(`status-${seatNumber}`);
    try {
      const res = await fetch(`/api/imtehan/seat/${seatNumber}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ status, note: manualNote }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      setGrid((prev) =>
        prev
          ? {
              ...prev,
              seats: { ...prev.seats, [String(seatNumber)]: json.data },
            }
          : prev
      );
      triggerSeatPulse(seatNumber);
    } catch (err: any) {
      toast.error(err?.message || "Failed to update seat status");
    } finally {
      setBusyAction(null);
    }
  };

  const handleAutoAllocate = async () => {
    setBusyAction("auto");
    try {
      const res = await fetch("/api/imtehan/allocate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action: "auto", grade: autoGrade, shuffle: autoShuffle }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      setGrid((prev) => (prev ? { ...prev, ...json.data } : prev));
      setActiveToolbarTab("NONE");
      toast.success("Talabat allocated to seats 1–115");
    } catch (err: any) {
      toast.error(err?.message || "Auto-allocation failed");
    } finally {
      setBusyAction(null);
    }
  };

  const handleReset = async (scope: "attendance" | "all") => {
    setBusyAction("reset");
    try {
      const res = await fetch("/api/imtehan/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ scope }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      setGrid((prev) => (prev ? { ...prev, ...json.data } : prev));
      setLastScanned(null);
      toast.success(scope === "all" ? "Cleared all seats & statuses" : "Reset all seats to Pending (Red)");
    } catch (err: any) {
      toast.error(err?.message || "Reset failed");
    } finally {
      setBusyAction(null);
    }
  };

  const handleExcelUpload = async (file: File) => {
    setBusyAction("excel");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/imtehan/upload-excel", {
        method: "POST",
        credentials: "include",
        body: fd,
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      setGrid((prev) => (prev ? { ...prev, ...json.data } : prev));
      setActiveToolbarTab("NONE");
      toast.success(
        `Imported ${json.summary?.assignedCount || 0} seats` +
          (json.summary?.unmatchedCount ? ` (${json.summary.unmatchedCount} unmatched)` : "")
      );
    } catch (err: any) {
      toast.error(err?.message || "Excel upload failed");
    } finally {
      setBusyAction(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleExportFinalExcel = () => {
    window.open("/api/imtehan/export-excel", "_blank");
  };

  const downloadCsvTemplate = () => {
    const lines = ["Seat,ITS,Name"];
    if (grid) {
      for (let n = 1; n <= 115; n++) {
        const s = grid.seats[String(n)];
        lines.push(`${n},${s?.its || ""},${(s?.name || "").replace(/,/g, " ")}`);
      }
    }
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "imtehan-seat-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const seatMatchesFilter = (seat: ImtehanSeat): boolean => {
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      String(seat.seatNumber) === q ||
      (seat.name && seat.name.toLowerCase().includes(q)) ||
      (seat.its && seat.its.toLowerCase().includes(q)) ||
      (seat.studentCode && seat.studentCode.toLowerCase().includes(q));

    if (!matchesQuery) return false;
    if (statusFilter === "ALL") return true;
    if (statusFilter === "UNASSIGNED") return !seat.studentId;
    if (!seat.studentId) return false;
    return seat.status === statusFilter;
  };

  const blockHeightClass = viewDensity === "COMPACT" ? "h-[66px]" : "h-[92px]";

  if (loading && !grid) {
    return (
      <div className="min-h-[70vh] bg-[#FAF7F0] p-4 sm:p-6">
        <div className="h-14 rounded-2xl bg-white/80 border border-[#DDD5C4]/60 animate-pulse mb-4" />
        <div className="grid grid-cols-7 gap-2">
          {Array.from({ length: 28 }).map((_, i) => (
            <div key={i} className="h-20 rounded-xl bg-white/70 border border-[#DDD5C4]/50 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error && !grid) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center bg-[#FAF7F0] p-6 text-center">
        <AlertCircle className="w-10 h-10 text-red-600 mb-3" />
        <h2 className="text-lg font-bold text-[#221C12]">Failed to Load Imtehan Grid</h2>
        <p className="text-sm text-[#6B5F4B] mt-1 mb-4">{error}</p>
        <button
          onClick={() => fetchGrid(false)}
          className="px-4 py-2.5 rounded-xl bg-[#221C12] text-white text-sm font-semibold active:scale-95 transition"
        >
          Retry Connection
        </button>
      </div>
    );
  }

  return (
    <div
      ref={gridContainerRef}
      style={
        {
          "--db-c-emerald-50": "236 253 245",
          "--db-c-emerald-100": "209 250 229",
          "--db-c-emerald-200": "167 243 208",
          "--db-c-emerald-300": "110 231 183",
          "--db-c-emerald-400": "52 211 153",
          "--db-c-emerald-500": "16 185 129",
          "--db-c-emerald-600": "5 150 105",
          "--db-c-emerald-700": "4 120 87",
          "--db-c-emerald-800": "6 95 70",
          "--db-c-emerald-900": "6 78 59",
          "--db-c-emerald-950": "2 44 34",
        } as React.CSSProperties
      }
      className={`min-h-[100dvh] bg-[#FAF7F0] text-[#221C12] ${
        isFullscreen ? "p-3 sm:p-5 overflow-y-auto" : "pb-28 sm:pb-32 lg:pb-10"
      }`}
    >
      {/* ── Top Command Strip ── */}
      <header className="bg-white border border-[#DDD5C4]/70 rounded-2xl px-4 py-3 mb-3 shadow-[0_4px_20px_-2px_rgba(34,28,18,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Active Imtehan Paper + Live SSE Pill */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#221C12] text-[#F3B833] flex items-center justify-center shrink-0">
              <Compass className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg font-bold tracking-tight text-[#221C12] truncate">
                  {activePaper ? `${activePaper.titleAr} — ${activePaper.titleEn}` : grid?.sessionTitle}
                </h1>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide ${
                    sseState === "LIVE"
                      ? "bg-emerald-50 text-emerald-800 border border-emerald-300"
                      : "bg-red-50 text-red-800 border border-red-300"
                  }`}
                >
                  <Radio className={`w-3 h-3 ${sseState === "LIVE" ? "animate-pulse text-emerald-600" : ""}`} />
                  {sseState === "LIVE" ? "LIVE SSE" : sseState}
                </span>
              </div>
              <div className="flex items-center gap-3 text-xs text-[#6B5F4B] mt-0.5 flex-wrap">
                {activePaper && (
                  <span className="font-mono font-semibold text-[#221C12]">
                    {activePaper.dateLabel} ({activePaper.hijriDate}) • {activePaper.timeWindow}
                  </span>
                )}
                {lastScanned && (
                  <span className="hidden md:inline-flex items-center gap-1.5 text-xs font-medium text-[#221C12] bg-[#F4EFE5] px-2 py-0.5 rounded-md">
                    <Zap className="w-3 h-3 text-emerald-600" />
                    Last: <strong>#{lastScanned.seatNumber}</strong> {lastScanned.name} ({lastScanned.time})
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Center: Compact Live Counters (Present Green / Pending Red) */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-bold tabular-nums">
              <span className="w-2 h-2 rounded-full bg-emerald-600" />
              Present: {stats.present}
            </div>
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-50 border border-red-300 text-red-900 text-xs font-bold tabular-nums">
              <span className="w-2 h-2 rounded-full bg-red-600" />
              Pending: {stats.absent}
            </div>
            <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#F4EFE5] border border-[#DDD5C4]/70 text-[#221C12] text-xs font-semibold tabular-nums">
              Allocated: {stats.assignedCount}/115
            </div>
          </div>

          {/* Right: Scan ON/OFF Toggle, Paper Selector, Final Excel, View, Sound */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {/* Scanning ON / OFF Master Toggle */}
            <button
              onClick={toggleScanning}
              disabled={busyAction === "toggle-scan"}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold tracking-wide active:scale-95 transition min-h-[40px] border ${
                grid?.scanningEnabled
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700 shadow-sm"
                  : "bg-red-600 hover:bg-red-700 text-white border-red-700 shadow-sm"
              }`}
              title={
                grid?.scanningEnabled
                  ? "Scanning is ON — click to stop accepting scans"
                  : "Scanning is OFF — click to start accepting scans"
              }
            >
              <Power className="w-3.5 h-3.5" />
              {grid?.scanningEnabled ? "Scanning: ON" : "Scanning: OFF"}
            </button>

            {/* Imtehan Paper Selector */}
            <select
              value={grid?.activePaperId || ""}
              onChange={(e) => handlePaperChange(e.target.value)}
              disabled={busyAction === "paper"}
              className="px-2.5 py-2 rounded-xl border border-[#DDD5C4] bg-[#FAF7F0] text-xs font-semibold text-[#221C12] min-h-[40px] max-w-[210px]"
              title="Select active Imtehan 1448H paper"
            >
              {grid?.schedule?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.dateLabel} ({p.session === "MORNING" ? "AM" : "PM"}) — {p.titleEn}
                </option>
              ))}
            </select>

            <button
              onClick={() => setActiveToolbarTab((t) => (t === "TIMETABLE" ? "NONE" : "TIMETABLE"))}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold active:scale-95 transition min-h-[40px] ${
                activeToolbarTab === "TIMETABLE"
                  ? "bg-[#221C12] text-white border-[#221C12]"
                  : "bg-white text-[#221C12] border-[#DDD5C4] hover:bg-[#F4EFE5]"
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              Timetable
            </button>

            <button
              onClick={handleExportFinalExcel}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#221C12] hover:bg-[#332A1B] text-[#F3B833] text-xs font-bold active:scale-95 transition min-h-[40px]"
              title="Download formatted Final Attendance Sheet (.xlsx)"
            >
              <Download className="w-3.5 h-3.5" />
              Final Excel
            </button>

            <button
              onClick={() => setActiveToolbarTab((t) => (t === "ALLOCATE" ? "NONE" : "ALLOCATE"))}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold active:scale-95 transition min-h-[40px] ${
                activeToolbarTab === "ALLOCATE"
                  ? "bg-[#221C12] text-white border-[#221C12]"
                  : "bg-white text-[#221C12] border-[#DDD5C4] hover:bg-[#F4EFE5]"
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Auto-Allocate
            </button>

            <button
              onClick={() => setActiveToolbarTab((t) => (t === "EXCEL" ? "NONE" : "EXCEL"))}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold active:scale-95 transition min-h-[40px] ${
                activeToolbarTab === "EXCEL"
                  ? "bg-[#221C12] text-white border-[#221C12]"
                  : "bg-white text-[#221C12] border-[#DDD5C4] hover:bg-[#F4EFE5]"
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Import
            </button>

            <button
              onClick={() => setViewDensity((v) => (v === "PORTRAIT" ? "COMPACT" : "PORTRAIT"))}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-white border border-[#DDD5C4] hover:bg-[#F4EFE5] text-[#221C12] text-xs font-semibold active:scale-95 transition min-h-[40px]"
              title="Toggle Portrait / Compact grid density"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              {viewDensity === "PORTRAIT" ? "Portrait" : "Compact"}
            </button>

            <button
              onClick={toggleSound}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold active:scale-95 transition min-h-[40px] ${
                soundEnabled
                  ? "bg-emerald-50 border-emerald-300 text-emerald-900 hover:bg-emerald-100"
                  : "bg-stone-100 border-stone-300 text-stone-700 hover:bg-stone-200"
              }`}
              title={soundEnabled ? "Mute scan chime" : "Enable scan chime"}
            >
              {soundEnabled ? (
                <>
                  <Volume2 className="w-4 h-4 text-emerald-700" />
                  <span>Sound On</span>
                </>
              ) : (
                <>
                  <VolumeX className="w-4 h-4 text-stone-600" />
                  <span>Muted</span>
                </>
              )}
            </button>

            <button
              onClick={() => fetchGrid(true)}
              className="p-2 rounded-xl bg-white border border-[#DDD5C4] hover:bg-[#F4EFE5] text-[#221C12] active:scale-95 transition min-h-[40px] min-w-[40px] flex items-center justify-center"
              title="Refresh & reconcile scans"
            >
              <RefreshCw className="w-4 h-4" />
            </button>

            <button
              onClick={toggleFullscreen}
              className="p-2 rounded-xl bg-white border border-[#DDD5C4] hover:bg-[#F4EFE5] text-[#221C12] active:scale-95 transition min-h-[40px] min-w-[40px] flex items-center justify-center"
              title={isFullscreen ? "Exit Fullscreen" : "Hall Monitor Fullscreen"}
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* ── Collapsible Inline Drawers (Zero Overlay) ── */}
        {activeToolbarTab === "TIMETABLE" && (
          <div className="mt-3 pt-3 border-t border-[#DDD5C4]/70 overflow-x-auto">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-[#221C12]">
                جدول الامتحان السنوي ١٤٤٨هـ (التحريري) — Rajab al-Asab 1448H / December 2026
              </span>
              <span className="text-[11px] text-[#6B5F4B]">Click any paper to activate it for scanning</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
              {grid?.schedule?.map((p) => {
                const isActive = p.id === grid.activePaperId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handlePaperChange(p.id)}
                    className={`p-2.5 rounded-xl border text-left transition active:scale-95 ${
                      isActive
                        ? "bg-[#221C12] text-white border-[#221C12]"
                        : "bg-[#FAF7F0] hover:bg-[#F4EFE5] text-[#221C12] border-[#DDD5C4]"
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono opacity-80">
                      <span>{p.dateLabel} • {p.dayEn}</span>
                      <span className={isActive ? "text-[#F3B833] font-bold" : "font-semibold"}>
                        {p.session === "MORNING" ? "AM" : "PM"}
                      </span>
                    </div>
                    <p className="text-xs font-bold mt-1 truncate">{p.titleAr}</p>
                    <p className="text-[11px] opacity-85 truncate">{p.titleEn}</p>
                    <p className="text-[10px] font-mono mt-1 opacity-75">{p.timeWindow}</p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {activeToolbarTab === "ALLOCATE" && (
          <div className="mt-3 pt-3 border-t border-[#DDD5C4]/70 flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-[#6B5F4B]">Grade / Darajah:</label>
              <select
                value={autoGrade}
                onChange={(e) => setAutoGrade(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-[#DDD5C4] bg-[#FAF7F0] text-sm font-medium text-[#221C12] min-h-[38px]"
              >
                <option value="ALL">All Talabat ({grid?.roster.length || 0})</option>
                {grades.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#221C12] cursor-pointer">
              <input
                type="checkbox"
                checked={autoShuffle}
                onChange={(e) => setAutoShuffle(e.target.checked)}
                className="rounded border-[#DDD5C4]"
              />
              Shuffle seating order
            </label>
            <button
              onClick={handleAutoAllocate}
              disabled={busyAction === "auto"}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F3B833] text-[#221C12] text-xs font-bold active:scale-95 transition"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Fill Seats 1–115
            </button>
            <button
              onClick={() => handleReset("attendance")}
              disabled={busyAction === "reset"}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-50 text-red-800 border border-red-200 text-xs font-semibold active:scale-95 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset All to Red (Pending)
            </button>
            <button
              onClick={() => handleReset("all")}
              disabled={busyAction === "reset"}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white text-[#6B5F4B] border border-[#DDD5C4] text-xs font-semibold active:scale-95 transition"
            >
              Clear All Allocations
            </button>
          </div>
        )}

        {activeToolbarTab === "EXCEL" && (
          <div className="mt-3 pt-3 border-t border-[#DDD5C4]/70 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-[#6B5F4B]">
              Upload an <code className="font-mono bg-[#F4EFE5] px-1.5 py-0.5 rounded">.xlsx</code> sheet with{" "}
              <strong className="text-[#221C12]">Seat</strong> and <strong className="text-[#221C12]">ITS</strong> (or{" "}
              <strong className="text-[#221C12]">StudentID</strong>) columns to map seats 1–115 in one click.
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={downloadCsvTemplate}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#DDD5C4] text-xs font-semibold text-[#221C12] hover:bg-[#F4EFE5]"
              >
                <Download className="w-3.5 h-3.5" />
                Export Seat CSV
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleExcelUpload(f);
                }}
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={busyAction === "excel"}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#221C12] text-white text-xs font-semibold active:scale-95 transition"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#F3B833]" />
                {busyAction === "excel" ? "Importing..." : "Upload .xlsx"}
              </button>
            </div>
          </div>
        )}
      </header>

      {/* ── Inline Search & Filter Strip ── */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 text-[#6B5F4B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search seat #, talabat name, or ITS..."
            className="w-full pl-9 pr-8 py-2 rounded-xl bg-white border border-[#DDD5C4]/80 text-sm text-[#221C12] placeholder:text-[#6B5F4B]/70 focus:outline-none focus:border-[#C59B27]"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6B5F4B] hover:text-[#221C12]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {(
            [
              { id: "ALL", label: "All Seats" },
              { id: "ABSENT", label: `Pending (${stats.absent})` },
              { id: "PRESENT", label: `Present (${stats.present})` },
              { id: "UNASSIGNED", label: `Empty (${stats.unassigned})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              onClick={() => setStatusFilter(f.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                statusFilter === f.id
                  ? "bg-[#221C12] text-white"
                  : "bg-white border border-[#DDD5C4]/80 text-[#6B5F4B] hover:text-[#221C12]"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Swap Banner (Non-blocking inline indicator) */}
      {swapSourceSeat !== null && (
        <div className="mb-3 px-4 py-2 rounded-xl bg-[#F3B833]/20 border border-[#C59B27] flex items-center justify-between text-xs font-semibold text-[#221C12]">
          <span>
            Swap mode active: Click any destination seat to swap with <strong>Seat #{swapSourceSeat}</strong>.
          </span>
          <button
            onClick={() => setSwapSourceSeat(null)}
            className="px-2.5 py-1 rounded-lg bg-white border border-[#DDD5C4] text-xs"
          >
            Cancel
          </button>
        </div>
      )}

      {/* ── Main Workspace: Unobstructed Hall Grid + Non-Blocking Right Inspector ── */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_340px] gap-4 items-start">
        {/* LEFT: Physical Hall Seating Grid */}
        <section className="bg-white border border-[#DDD5C4]/70 rounded-2xl p-3 sm:p-4 shadow-[0_4px_20px_-2px_rgba(34,28,18,0.04)] overflow-x-auto">
          {/* Top Landmarks matching Sheet1 Row 1: Projector (D1:F1) & Entry (H1) */}
          <div className="min-w-[660px]">
            <div className="flex items-stretch gap-1.5 mb-2.5">
              <div className="w-10 shrink-0" />
              <div className="flex-1 grid grid-cols-7 gap-1.5 items-center">
                <div className="col-span-2" />
                <div className="col-span-3 py-1.5 px-4 rounded-xl bg-[#221C12] text-[#F3B833] text-xs font-bold tracking-[0.2em] uppercase flex items-center justify-center gap-2 shadow-sm">
                  <Compass className="w-3.5 h-3.5" />
                  Projector
                </div>
                <div className="col-span-1" />
                <div className="py-1.5 px-2 rounded-xl bg-[#221C12] text-[#F3B833] text-[11px] font-bold tracking-wider uppercase flex items-center justify-center gap-1 shadow-sm">
                  <DoorOpen className="w-3.5 h-3.5" />
                  Entry
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              {grid?.layout.map((row) => (
                <React.Fragment key={row.rowLabel}>
                  {row.aisleBefore && (
                    <div className="py-1.5 flex items-center gap-3">
                      <div className="w-10 shrink-0" />
                      <div className="flex-1 flex items-center gap-3">
                        <div className="flex-1 border-t border-dashed border-[#DDD5C4]" />
                        <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#6B5F4B]">
                          Walkway / Aisle
                        </span>
                        <div className="flex-1 border-t border-dashed border-[#DDD5C4]" />
                      </div>
                    </div>
                  )}

                  <div className="flex items-stretch gap-1.5">
                    {/* Left Row Label */}
                    <div className="w-10 shrink-0 flex items-center justify-center">
                      <span className="text-[10px] font-mono font-semibold text-[#6B5F4B]">{row.rowLabel}</span>
                    </div>

                    {/* 7 Columns (B..H): 3 left + Center Aisle (Col E) + 3 right (or 7 across on R19) */}
                    <div className="flex-1 grid grid-cols-7 gap-1.5">
                      {row.cells.map((cell, idx) => {
                        if (cell.type === "BLANK") {
                          return (
                            <div
                              key={`${row.rowLabel}-aisle-${idx}`}
                              className={`${blockHeightClass} flex items-center justify-center`}
                              title="Center Aisle"
                            >
                              <div className="w-px h-full border-l border-dashed border-[#DDD5C4]/80" />
                            </div>
                          );
                        }

                        const seat = grid.seats[String(cell.seatNumber)];
                        const isSelected = selectedSeatNumber === cell.seatNumber;
                        const isSwapSource = swapSourceSeat === cell.seatNumber;
                        const isPulsing = Boolean(pulsingSeats[cell.seatNumber]);
                        const matches = seat ? seatMatchesFilter(seat) : true;
                        const isAssigned = Boolean(seat?.studentId);

                        const avatarSrc = seat?.avatarUrl ? normalizeUploadUrl(seat.avatarUrl) : "";
                        const showImg = Boolean(avatarSrc) && !brokenAvatars[avatarSrc];

                        let blockClasses =
                          "bg-[#FAF7F0]/80 border border-dashed border-[#DDD5C4] text-[#6B5F4B] hover:border-[#C59B27]";
                        let scrimClass = "";
                        let badgeBg = "bg-[#221C12]/70 text-white";

                        if (isAssigned && seat) {
                          if (seat.status === "PRESENT") {
                            blockClasses = "bg-emerald-600 border-2 border-emerald-500 text-white";
                            scrimClass =
                              "bg-emerald-600/25 bg-gradient-to-t from-emerald-950/95 via-emerald-800/35 to-emerald-600/20";
                            badgeBg = "bg-emerald-600 text-white";
                          } else if (seat.status === "EXCUSED") {
                            blockClasses = "bg-stone-500 border-2 border-stone-400 text-white";
                            scrimClass =
                              "bg-stone-700/25 bg-gradient-to-t from-stone-900/90 via-stone-800/35 to-stone-900/20";
                            badgeBg = "bg-stone-600 text-white";
                          } else {
                            blockClasses = "bg-red-600 border-2 border-red-500 text-white";
                            scrimClass =
                              "bg-red-600/35 bg-gradient-to-t from-red-950/95 via-red-800/45 to-red-600/25";
                            badgeBg = "bg-red-600 text-white";
                          }
                        }

                        return (
                          <button
                            key={cell.seatNumber}
                            type="button"
                            onClick={() => handleSeatClick(cell.seatNumber)}
                            className={`relative ${blockHeightClass} rounded-xl overflow-hidden text-left flex flex-col justify-between transition-all duration-200 active:scale-95 ${blockClasses} ${
                              isSelected ? "ring-2 ring-[#221C12] ring-offset-2" : ""
                            } ${isSwapSource ? "ring-2 ring-[#F3B833] ring-offset-2" : ""} ${
                              isPulsing ? "ring-4 ring-emerald-400 scale-[1.04] z-10" : ""
                            } ${!matches ? "opacity-25" : "opacity-100"}`}
                          >
                            {/* Full-size Talabat Photo / Portrait Background */}
                            {isAssigned && seat?.name && (
                              showImg ? (
                                <img
                                  src={avatarSrc}
                                  alt={seat.name}
                                  loading="lazy"
                                  onError={() =>
                                    setBrokenAvatars((prev) => ({ ...prev, [avatarSrc]: true }))
                                  }
                                  className="absolute inset-0 w-full h-full object-cover object-top"
                                />
                              ) : (
                                <div
                                  className={`absolute inset-0 flex items-center justify-center text-lg font-extrabold tracking-tight select-none ${
                                    seat.status === "PRESENT"
                                      ? "bg-emerald-600 text-emerald-50"
                                      : seat.status === "EXCUSED"
                                      ? "bg-stone-600 text-stone-100"
                                      : "bg-red-600 text-red-50"
                                  }`}
                                >
                                  {getSeatInitials(seat.name)}
                                </div>
                              )
                            )}

                            {/* Status-tinted gradient scrim */}
                            {isAssigned && <div className={`absolute inset-0 ${scrimClass}`} />}

                            {/* Top bar: Seat # + Status indicator */}
                            <div className="relative z-10 flex items-center justify-between w-full p-1">
                              <span
                                className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md leading-none ${
                                  isAssigned ? badgeBg : "text-[#6B5F4B]"
                                }`}
                              >
                                {cell.seatNumber}
                              </span>
                              {isAssigned && seat?.status === "PRESENT" ? (
                                <span className="w-4 h-4 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-sm">
                                  <Check className="w-2.5 h-2.5 stroke-[3]" />
                                </span>
                              ) : isAssigned ? (
                                <span className="w-2.5 h-2.5 rounded-full bg-red-500 border border-white shadow-sm" />
                              ) : null}
                            </div>

                            {/* Bottom bar: Full Name + ITS / Scan Time */}
                            <div className="relative z-10 w-full px-1.5 pb-1">
                              {isAssigned && seat?.name ? (
                                <>
                                  <p className="text-[10px] font-bold leading-tight truncate text-white drop-shadow-sm">
                                    {seat.name}
                                  </p>
                                  <p className="text-[9px] font-mono leading-tight truncate text-white/85">
                                    {seat.scannedAt ? formatTimeIST(seat.scannedAt) : seat.its || seat.grade}
                                  </p>
                                </>
                              ) : (
                                <p className="text-[9px] font-medium opacity-60 truncate">Empty</p>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </React.Fragment>
              ))}
            </div>

            {/* Bottom Landmarks matching Sheet1 Rows 24-25: Media (B24:B25), Entry (C25), Entry (G25) */}
            <div className="mt-3 flex items-stretch gap-1.5">
              <div className="w-10 shrink-0" />
              <div className="flex-1 grid grid-cols-7 gap-1.5 items-center text-xs">
                <div className="py-2 px-2 rounded-xl bg-[#F4EFE5] border border-[#DDD5C4] text-[#221C12] font-bold tracking-wider uppercase text-[10px] flex flex-col items-center justify-center gap-0.5">
                  <Video className="w-3.5 h-3.5" />
                  Media
                </div>
                <div className="py-1.5 px-2 rounded-xl bg-[#221C12] text-[#F3B833] font-bold tracking-wider uppercase text-[10px] flex items-center justify-center gap-1">
                  <DoorOpen className="w-3.5 h-3.5" />
                  Entry
                </div>
                <div className="col-span-3 flex items-center justify-center gap-3 text-[11px] text-[#6B5F4B]">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-sm bg-red-600 border border-red-700" /> Red: Pending
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600 border border-emerald-700" /> Green: Present
                  </span>
                </div>
                <div className="py-1.5 px-2 rounded-xl bg-[#221C12] text-[#F3B833] font-bold tracking-wider uppercase text-[10px] flex items-center justify-center gap-1">
                  <DoorOpen className="w-3.5 h-3.5" />
                  Entry
                </div>
                <div />
              </div>
            </div>
          </div>
        </section>

        {/* RIGHT: Non-Blocking Dynamic Talabat Profile Inspector */}
        <aside className="bg-white border border-[#DDD5C4]/70 rounded-2xl p-4 shadow-[0_4px_20px_-2px_rgba(34,28,18,0.04)] sticky top-4">
          {selectedSeat ? (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#DDD5C4]/60">
                <div className="flex items-center gap-3 min-w-0">
                  {selectedSeat.studentId && (() => {
                    const rawPic = dynamicProfile?.avatarUrl || selectedSeat.avatarUrl;
                    const pic = rawPic ? normalizeUploadUrl(rawPic) : "";
                    const canShow = Boolean(pic) && !brokenAvatars[pic];
                    return canShow ? (
                      <img
                        src={pic}
                        alt={selectedSeat.name || "Talabat"}
                        onError={() => setBrokenAvatars((prev) => ({ ...prev, [pic]: true }))}
                        className={`w-14 h-14 rounded-2xl object-cover object-top shrink-0 border-2 ${
                          selectedSeat.status === "PRESENT" ? "border-emerald-500" : "border-red-500"
                        }`}
                      />
                    ) : (
                      <div
                        className={`w-14 h-14 rounded-2xl flex items-center justify-center text-sm font-bold shrink-0 border ${
                          selectedSeat.status === "PRESENT"
                            ? "bg-emerald-100 border-emerald-300 text-emerald-900"
                            : "bg-red-100 border-red-300 text-red-900"
                        }`}
                      >
                        {getSeatInitials(selectedSeat.name)}
                      </div>
                    );
                  })()}
                  <div className="min-w-0">
                    <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6B5F4B]">
                      Seat #{selectedSeat.seatNumber}
                    </span>
                    <h2 className="text-base font-bold text-[#221C12] mt-0.5 truncate">
                      {dynamicProfile?.name || selectedSeat.name || "Unassigned Seat"}
                    </h2>
                    {selectedSeat.studentId && (
                      <p className="text-xs text-[#6B5F4B] font-mono mt-0.5 truncate">
                        ITS: {dynamicProfile?.its || selectedSeat.its || "—"} • {selectedSeat.grade} {selectedSeat.section}
                      </p>
                    )}
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 ${
                    !selectedSeat.studentId
                      ? "bg-[#F4EFE5] text-[#6B5F4B]"
                      : selectedSeat.status === "PRESENT"
                      ? "bg-emerald-100 text-emerald-900"
                      : selectedSeat.status === "EXCUSED"
                      ? "bg-stone-200 text-stone-800"
                      : "bg-red-100 text-red-900"
                  }`}
                >
                  {!selectedSeat.studentId ? "EMPTY" : selectedSeat.status}
                </span>
              </div>

              {/* Dynamic Talabat Profile Card */}
              {selectedSeat.studentId && (
                <div className="rounded-xl bg-[#FAF7F0] border border-[#DDD5C4]/80 p-3 space-y-2 text-xs">
                  {profileLoading && !dynamicProfile ? (
                    <div className="space-y-1.5 animate-pulse">
                      <div className="h-3.5 w-2/3 bg-[#DDD5C4]/60 rounded" />
                      <div className="h-3 w-1/2 bg-[#DDD5C4]/50 rounded" />
                    </div>
                  ) : (
                    <>
                      {dynamicProfile?.nameAr && (
                        <p className="text-sm font-bold text-[#221C12] text-right font-serif" dir="rtl">
                          {dynamicProfile.nameAr}
                        </p>
                      )}
                      <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
                        <div>
                          <span className="text-[#6B5F4B] block">Student ID / TR</span>
                          <span className="font-mono font-semibold text-[#221C12]">
                            {dynamicProfile?.studentCode || selectedSeat.studentCode || "—"}
                            {dynamicProfile?.trNo ? ` / ${dynamicProfile.trNo}` : ""}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#6B5F4B] block">Status / Darajah</span>
                          <span className="font-semibold text-[#221C12]">
                            {dynamicProfile?.academicStatus || "TALABAT"} • {selectedSeat.grade}
                          </span>
                        </div>
                        {dynamicProfile?.fatherName && (
                          <div className="col-span-2">
                            <span className="text-[#6B5F4B] block">Father</span>
                            <span className="font-medium text-[#221C12]">{dynamicProfile.fatherName}</span>
                          </div>
                        )}
                        {(dynamicProfile?.fatherPhone || dynamicProfile?.mobileNumber) && (
                          <div className="flex items-center gap-1 text-[#221C12] font-mono">
                            <Phone className="w-3 h-3 text-[#C59B27] shrink-0" />
                            <span className="truncate">
                              {dynamicProfile.fatherPhone || dynamicProfile.mobileNumber}
                            </span>
                          </div>
                        )}
                        {(dynamicProfile?.watan || dynamicProfile?.residentCity) && (
                          <div className="flex items-center gap-1 text-[#221C12]">
                            <MapPin className="w-3 h-3 text-[#C59B27] shrink-0" />
                            <span className="truncate">
                              {dynamicProfile.watan || dynamicProfile.residentCity}
                            </span>
                          </div>
                        )}
                      </div>
                      {dynamicProfile?.todayScans && dynamicProfile.todayScans.length > 0 && (
                        <div className="pt-2 border-t border-[#DDD5C4]/60">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#6B5F4B] block mb-1">
                            Today&apos;s Biometric Scans
                          </span>
                          <div className="space-y-1">
                            {dynamicProfile.todayScans.slice(0, 2).map((sc) => (
                              <div
                                key={sc.id}
                                className="flex items-center justify-between text-[11px] font-mono bg-white px-2 py-1 rounded-lg border border-[#DDD5C4]/50"
                              >
                                <span className="text-emerald-800 font-semibold">
                                  {formatTimeIST(sc.scannedAt)}
                                </span>
                                <span className="text-[#6B5F4B] truncate ml-2">
                                  {sc.deviceName || sc.method || "Terminal"}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* Invigilator Quick-Actions (Present Green / Pending Red / Excused / Swap / Clear) */}
              {selectedSeat.studentId && (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      onClick={() => updateSeatStatus(selectedSeat.seatNumber, "PRESENT")}
                      className="px-2.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-900 text-xs font-bold flex items-center justify-center gap-1 active:scale-95 transition"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Present
                    </button>
                    <button
                      onClick={() => updateSeatStatus(selectedSeat.seatNumber, "ABSENT")}
                      className="px-2.5 py-2 rounded-xl bg-red-50 hover:bg-red-100 border border-red-300 text-red-900 text-xs font-bold flex items-center justify-center gap-1 active:scale-95 transition"
                    >
                      <ShieldAlert className="w-3.5 h-3.5" />
                      Pending
                    </button>
                    <button
                      onClick={() => updateSeatStatus(selectedSeat.seatNumber, "EXCUSED")}
                      className="px-2.5 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 border border-stone-300 text-stone-800 text-xs font-bold flex items-center justify-center gap-1 active:scale-95 transition"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      Excused
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setSwapSourceSeat(selectedSeat.seatNumber)}
                      className="flex-1 px-3 py-2 rounded-xl bg-[#F4EFE5] border border-[#DDD5C4] text-[#221C12] text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition"
                      title="Swap with another seat"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                      Swap Seat
                    </button>
                    <button
                      onClick={() => clearSeat(selectedSeat.seatNumber)}
                      className="px-3 py-2 rounded-xl bg-white border border-[#DDD5C4] text-red-700 text-xs font-semibold active:scale-95 transition"
                      title="Remove talabat from seat"
                    >
                      Clear
                    </button>
                  </div>

                  <div>
                    <input
                      type="text"
                      value={manualNote}
                      onChange={(e) => setManualNote(e.target.value)}
                      onBlur={() => {
                        if (manualNote !== (selectedSeat.note || "")) {
                          updateSeatStatus(selectedSeat.seatNumber, selectedSeat.status);
                        }
                      }}
                      placeholder="Invigilator note (saved on blur)..."
                      className="w-full px-3 py-1.5 rounded-lg border border-[#DDD5C4] bg-[#FAF7F0] text-xs text-[#221C12]"
                    />
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="text-center py-8 text-xs text-[#6B5F4B]">
              <Activity className="w-6 h-6 mx-auto mb-2 text-[#C59B27]" />
              Select any seat block (`1–115`) on the grid to view the Talabat profile.
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
