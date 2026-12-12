"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  ExternalLink,
  Search,
  Clock,
  Moon,
  Sun,
  BookOpen,
  Star,
  Loader2,
  X,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export type CalendarEventType =
  | "milad"
  | "urs"
  | "eid"
  | "commemoration"
  | "fast"
  | "observance";

interface CalendarEventItem {
  id?: string;
  name?: string;
  title?: string;
  type: CalendarEventType;
  description?: string;
  amalUrl?: string;
  gregorianDate?: string;
  hijriYear?: number;
  hijriMonth?: number;
  hijriDay?: number;
  hijriMonthName?: string;
  hijriFormatted?: string;
}

interface DayCell {
  key: string;
  primaryNum: number;
  secondaryLabel: string;
  hijriLabel: string;
  gregorianDate: string;
  dayOfWeek: number;
  isToday: boolean;
  events: CalendarEventItem[];
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const EVENT_TYPE_STYLES: Record<
  CalendarEventType,
  { label: string; badge: string; dot: string; pill: string }
> = {
  milad: {
    label: "Milad",
    badge: "bg-emerald-100 text-emerald-800 border-emerald-200",
    dot: "bg-emerald-500",
    pill: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  eid: {
    label: "Eid / Joyous",
    badge: "bg-amber-100 text-amber-800 border-amber-200",
    dot: "bg-amber-500",
    pill: "bg-amber-50 text-amber-900 border-amber-200",
  },
  urs: {
    label: "Urus Mubarak",
    badge: "bg-indigo-100 text-indigo-800 border-indigo-200",
    dot: "bg-indigo-500",
    pill: "bg-indigo-50 text-indigo-800 border-indigo-200",
  },
  commemoration: {
    label: "Commemoration",
    badge: "bg-rose-100 text-rose-800 border-rose-200",
    dot: "bg-rose-500",
    pill: "bg-rose-50 text-rose-800 border-rose-200",
  },
  fast: {
    label: "Rozu / Amal",
    badge: "bg-teal-100 text-teal-800 border-teal-200",
    dot: "bg-teal-500",
    pill: "bg-teal-50 text-teal-800 border-teal-200",
  },
  observance: {
    label: "Observance",
    badge: "bg-slate-100 text-slate-700 border-slate-200",
    dot: "bg-slate-400",
    pill: "bg-slate-50 text-slate-700 border-slate-200",
  },
};

const GREG_MONTH_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function formatGregShort(g?: { year: number; month: number; day: number } | string) {
  if (!g) return "";
  if (typeof g === "string") {
    const [y, m, d] = g.split("-").map(Number);
    if (!y || !m || !d) return g;
    return `${d} ${GREG_MONTH_SHORT[m - 1] || ""} ${y}`;
  }
  return `${g.day} ${GREG_MONTH_SHORT[g.month - 1] || ""} ${g.year}`;
}

export function FatimiCalendarView({
  portalLabel = "Portal",
}: {
  portalLabel?: string;
}) {
  const [mode, setMode] = useState<"hijri" | "gregorian">("hijri");
  const [loading, setLoading] = useState(true);
  const [hijriData, setHijriData] = useState<any>(null);
  const [gregData, setGregData] = useState<any>(null);

  // Navigation state
  const [hijriTarget, setHijriTarget] = useState<{ hy: number; hm: number }>({
    hy: 0,
    hm: 0,
  });
  const [gregTarget, setGregTarget] = useState<{ year: number; month: number }>({
    year: 0,
    month: 0,
  });

  // Selected day for details drawer/card
  const [selectedDateStr, setSelectedDateStr] = useState<string | null>(null);

  // Search
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [searchResults, setSearchResults] = useState<CalendarEventItem[] | null>(null);
  const [searching, setSearching] = useState(false);

  const loadHijriMonth = useCallback(async (hy: number, hm: number) => {
    setLoading(true);
    try {
      const qs = hy > 0 && hm > 0 ? `?hy=${hy}&hm=${hm}` : "";
      const res = await fetch(`/api/fatimi-calendar${qs}`);
      const json = await res.json();
      if (json.success && json.data) {
        setHijriData(json.data);
        if (!selectedDateStr && json.data.today?.gregorianDate) {
          setSelectedDateStr(json.data.today.gregorianDate);
        }
      }
    } catch {
      // handled gracefully
    } finally {
      setLoading(false);
    }
  }, [selectedDateStr]);

  const loadGregorianMonth = useCallback(async (year: number, month: number) => {
    setLoading(true);
    try {
      const qs = year > 0 && month > 0 ? `?year=${year}&month=${month}` : "";
      const res = await fetch(`/api/fatimi-calendar/gregorian${qs}`);
      const json = await res.json();
      if (json.success && json.data) {
        setGregData(json.data);
        if (!selectedDateStr && json.data.today?.gregorianDate) {
          setSelectedDateStr(json.data.today.gregorianDate);
        }
      }
    } catch {
      // handled gracefully
    } finally {
      setLoading(false);
    }
  }, [selectedDateStr]);

  useEffect(() => {
    if (mode === "hijri") {
      loadHijriMonth(hijriTarget.hy, hijriTarget.hm);
    } else {
      loadGregorianMonth(gregTarget.year, gregTarget.month);
    }
  }, [mode, hijriTarget, gregTarget, loadHijriMonth, loadGregorianMonth]);

  // Debounced search
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q && typeFilter === "all") {
      setSearchResults(null);
      return;
    }
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const params = new URLSearchParams();
        if (q) params.set("q", q);
        if (typeFilter !== "all") params.set("type", typeFilter);
        params.set("limit", "40");
        const res = await fetch(`/api/fatimi-calendar/events?${params.toString()}`);
        const json = await res.json();
        if (json.success) {
          setSearchResults(json.data?.events || []);
        }
      } catch {
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery, typeFilter]);

  const activeToday = useMemo(() => {
    return mode === "hijri" ? hijriData?.today : gregData?.today;
  }, [mode, hijriData, gregData]);

  const upcomingList: any[] = useMemo(() => {
    return (mode === "hijri" ? hijriData?.upcoming : gregData?.upcoming) || [];
  }, [mode, hijriData, gregData]);

  const gridData = useMemo(() => {
    if (mode === "hijri" && hijriData?.month) {
      const m = hijriData.month;
      const cells: DayCell[] = (m.calendarDays || []).map((d: any) => {
        const gDate =
          d.gregorianDate ||
          (d.gregorian
            ? `${String(d.gregorian.year).padStart(4, "0")}-${String(d.gregorian.month).padStart(2, "0")}-${String(d.gregorian.day).padStart(2, "0")}`
            : "");
        return {
          key: gDate || `h-${d.day}`,
          primaryNum: d.day,
          secondaryLabel: d.gregorian
            ? `${d.gregorian.day} ${GREG_MONTH_SHORT[d.gregorian.month - 1] || ""}`
            : "",
          hijriLabel: d.hijriLabel || `${d.day} ${m.monthNameShort || m.monthName} ${m.year}H`,
          gregorianDate: gDate,
          dayOfWeek: d.dayOfWeek,
          isToday: Boolean(d.isToday),
          events: (d.events || []).map((e: any) => ({
            ...e,
            title: e.name || e.title,
          })),
        };
      });
      return {
        title: `${m.monthName} ${m.year}H`,
        subtitleAr: m.monthNameAr || "",
        spanLabel:
          m.gregorianStart && m.gregorianEnd
            ? `${formatGregShort(m.gregorianStart)} – ${formatGregShort(m.gregorianEnd)}`
            : "",
        startDay: m.startDay ?? (cells[0]?.dayOfWeek || 0),
        cells,
      };
    }

    if (mode === "gregorian" && gregData) {
      const cells: DayCell[] = (gregData.days || []).map((d: any) => ({
        key: d.gregorianDate,
        primaryNum: d.gregorianDay,
        secondaryLabel: `${d.hijri?.day} ${d.hijri?.monthNameShort || ""}`,
        hijriLabel: d.hijri?.label
          ? `${d.hijri.label} ${d.hijri.year}H`
          : `${d.hijri?.day} ${d.hijri?.monthName} ${d.hijri?.year}H`,
        gregorianDate: d.gregorianDate,
        dayOfWeek: d.dayOfWeek,
        isToday: Boolean(d.isToday),
        events: d.events || [],
      }));
      return {
        title: gregData.monthLabel || `${gregData.month}/${gregData.year}`,
        subtitleAr: "",
        spanLabel: gregData.hijriSpan || "",
        startDay: gregData.startDayOfWeek ?? 0,
        cells,
      };
    }

    return null;
  }, [mode, hijriData, gregData]);

  const selectedCell = useMemo(() => {
    if (!gridData) return null;
    if (selectedDateStr) {
      const found = gridData.cells.find((c) => c.gregorianDate === selectedDateStr);
      if (found) return found;
    }
    return gridData.cells.find((c) => c.isToday) || gridData.cells[0] || null;
  }, [gridData, selectedDateStr]);

  const handlePrev = () => {
    if (mode === "hijri" && hijriData?.navigation?.prev) {
      setHijriTarget({
        hy: hijriData.navigation.prev.year,
        hm: hijriData.navigation.prev.month,
      });
    } else if (mode === "gregorian" && gregData) {
      const prevMonth = gregData.month === 1 ? 12 : gregData.month - 1;
      const prevYear = gregData.month === 1 ? gregData.year - 1 : gregData.year;
      setGregTarget({ year: prevYear, month: prevMonth });
    }
  };

  const handleNext = () => {
    if (mode === "hijri" && hijriData?.navigation?.next) {
      setHijriTarget({
        hy: hijriData.navigation.next.year,
        hm: hijriData.navigation.next.month,
      });
    } else if (mode === "gregorian" && gregData) {
      const nextMonth = gregData.month === 12 ? 1 : gregData.month + 1;
      const nextYear = gregData.month === 12 ? gregData.year + 1 : gregData.year;
      setGregTarget({ year: nextYear, month: nextMonth });
    }
  };

  const handleToday = () => {
    setSelectedDateStr(activeToday?.gregorianDate || null);
    if (mode === "hijri") {
      setHijriTarget({ hy: 0, hm: 0 });
    } else {
      setGregTarget({ year: 0, month: 0 });
    }
  };

  const jumpToDate = (gregorianDate?: string, hijriYear?: number, hijriMonth?: number) => {
    if (gregorianDate) setSelectedDateStr(gregorianDate);
    if (mode === "hijri" && hijriYear && hijriMonth) {
      setHijriTarget({ hy: hijriYear, hm: hijriMonth });
    } else if (gregorianDate) {
      const [y, m] = gregorianDate.split("-").map(Number);
      if (y && m) {
        setMode("gregorian");
        setGregTarget({ year: y, month: m });
      }
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-8 space-y-6">
      {/* Hero / Today Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-900 text-white p-5 sm:p-7 shadow-lg border border-emerald-800/60">
        <div className="absolute -right-12 -top-12 w-56 h-56 rounded-full bg-amber-400/10 blur-2xl pointer-events-none" />
        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-amber-200 text-xs font-medium">
              <Moon className="w-3.5 h-3.5" />
              <span>Fatemi Dawat Hijri Calendar • {portalLabel}</span>
            </div>
            <div className="flex flex-wrap items-baseline gap-3">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                {activeToday?.hijri?.label
                  ? `${activeToday.hijri.label} ${activeToday.hijri.year}H`
                  : activeToday?.hijri
                  ? `${activeToday.hijri.day} ${activeToday.hijri.monthName} ${activeToday.hijri.year}H`
                  : "Fatimi Hijri Calendar"}
              </h1>
              {activeToday?.hijri?.monthNameAr && (
                <span className="text-lg sm:text-xl text-amber-200/90 font-arabic">
                  {activeToday.hijri.monthNameAr}
                </span>
              )}
            </div>
            <p className="text-sm text-emerald-100/85 flex items-center gap-2">
              <Sun className="w-4 h-4 text-amber-300 shrink-0" />
              <span>
                Today: {formatGregShort(activeToday?.gregorianDate) || new Date().toDateString()}
              </span>
            </p>
          </div>

          {/* Today's Miqaat / Urus Highlight */}
          {activeToday?.events && activeToday.events.length > 0 && (
            <div className="bg-white/10 backdrop-blur-sm border border-white/15 rounded-xl p-3.5 max-w-md space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-300">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Today&apos;s Miqaat &amp; Amal</span>
              </div>
              {activeToday.events.slice(0, 2).map((ev: CalendarEventItem, idx: number) => (
                <div key={idx} className="text-sm text-white/95 leading-snug">
                  <span className="font-medium">{ev.title || ev.name}</span>
                  {ev.amalUrl && (
                    <a
                      href={ev.amalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 ml-2 text-xs text-amber-200 hover:text-amber-100 underline"
                    >
                      Amal <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Controls & Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 shadow-xs">
            <button
              type="button"
              onClick={() => setMode("hijri")}
              className={cn(
                "px-3 py-1.5 rounded-md text-xs sm:text-sm font-medium transition-colors flex items-center gap-1.5",
                mode === "hijri"
                  ? "bg-emerald-700 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              )}
            >
              <Moon className="w-3.5 h-3.5" />
              Hijri Month
            </button>
            <button
              type="button"
              onClick={() => setMode("gregorian")}
              className={cn(
                "px-3 py-1.5 rounded-md text-xs sm:text-sm font-medium transition-colors flex items-center gap-1.5",
                mode === "gregorian"
                  ? "bg-emerald-700 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              )}
            >
              <CalendarIcon className="w-3.5 h-3.5" />
              Gregorian Month
            </button>
          </div>

          <Button variant="outline" size="sm" onClick={handleToday}>
            Today
          </Button>
        </div>

        {/* Search & Filter */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Urus, Milad, Ashara..."
              className="w-full pl-9 pr-8 py-1.5 text-sm rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="py-1.5 px-2.5 text-sm rounded-lg border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
          >
            <option value="all">All Events</option>
            <option value="milad">Milad</option>
            <option value="urs">Urus Mubarak</option>
            <option value="eid">Eid / Joyous</option>
            <option value="commemoration">Commemoration</option>
            <option value="fast">Rozu / Amal</option>
            <option value="observance">Observance</option>
          </select>
        </div>
      </div>

      {/* Search Results Panel (when searching/filtering) */}
      {searchResults !== null && (
        <Card className="border-emerald-200/80 shadow-sm">
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <CardTitle className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Search className="w-4 h-4 text-emerald-700" />
              Matching Miqaats &amp; Events ({searchResults.length})
            </CardTitle>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearchQuery("");
                setTypeFilter("all");
              }}
            >
              Clear
            </Button>
          </CardHeader>
          <CardContent>
            {searching ? (
              <div className="py-6 flex items-center justify-center gap-2 text-sm text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin" />
                Searching Fatemi Dawat calendar...
              </div>
            ) : searchResults.length === 0 ? (
              <p className="text-sm text-slate-500 py-4 text-center">
                No matching events found.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-80 overflow-y-auto pr-1">
                {searchResults.map((ev, idx) => {
                  const style = EVENT_TYPE_STYLES[ev.type] || EVENT_TYPE_STYLES.observance;
                  return (
                    <button
                      key={ev.id || idx}
                      type="button"
                      onClick={() =>
                        jumpToDate(ev.gregorianDate, ev.hijriYear, ev.hijriMonth)
                      }
                      className="text-left p-3 rounded-xl border border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/40 transition-all flex flex-col gap-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="outline" className={cn("text-[10px]", style.badge)}>
                          {style.label}
                        </Badge>
                        <span className="text-xs text-slate-500">
                          {formatGregShort(ev.gregorianDate)}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-slate-900 line-clamp-2">
                        {ev.title || ev.name}
                      </p>
                      {ev.hijriFormatted && (
                        <p className="text-xs text-emerald-700 font-medium">
                          {ev.hijriFormatted}
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Main Calendar + Details Sidebar */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Calendar Grid */}
        <Card className="xl:col-span-8 border-slate-200/90 shadow-sm overflow-hidden">
          <CardHeader className="bg-slate-50/80 border-b border-slate-200/80 py-3.5 px-4 sm:px-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2.5">
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                    {gridData?.title || "Loading..."}
                  </h2>
                  {gridData?.subtitleAr && (
                    <span className="text-base text-emerald-800 font-arabic">
                      {gridData.subtitleAr}
                    </span>
                  )}
                </div>
                {gridData?.spanLabel && (
                  <p className="text-xs text-slate-500 mt-0.5">{gridData.spanLabel}</p>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <Button variant="outline" size="icon" onClick={handlePrev} aria-label="Previous month">
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <Button variant="outline" size="icon" onClick={handleNext} aria-label="Next month">
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-2 sm:p-4">
            {loading || !gridData ? (
              <div className="py-20 flex flex-col items-center justify-center gap-2 text-slate-500">
                <Loader2 className="w-6 h-6 animate-spin text-emerald-700" />
                <span className="text-sm">Loading Fatemi Dawat Calendar...</span>
              </div>
            ) : (
              <div>
                {/* Weekday headers */}
                <div className="grid grid-cols-7 gap-1 mb-1.5">
                  {WEEKDAYS.map((wd) => (
                    <div
                      key={wd}
                      className="text-center text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-slate-500 py-1.5"
                    >
                      {wd}
                    </div>
                  ))}
                </div>

                {/* Days Grid */}
                <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                  {Array.from({ length: gridData.startDay }).map((_, idx) => (
                    <div
                      key={`empty-${idx}`}
                      className="min-h-[64px] sm:min-h-[86px] rounded-lg bg-slate-50/50"
                    />
                  ))}

                  {gridData.cells.map((cell) => {
                    const isSelected = selectedCell?.gregorianDate === cell.gregorianDate;
                    const visibleEvents = cell.events.slice(0, 2);
                    const extraCount = cell.events.length - visibleEvents.length;

                    return (
                      <button
                        key={cell.key}
                        type="button"
                        onClick={() => setSelectedDateStr(cell.gregorianDate)}
                        className={cn(
                          "min-h-[64px] sm:min-h-[86px] p-1.5 sm:p-2 rounded-xl border text-left flex flex-col justify-between transition-all relative",
                          cell.isToday
                            ? "bg-emerald-50/90 border-emerald-600 ring-1 ring-emerald-500/40"
                            : isSelected
                            ? "bg-amber-50/60 border-amber-400"
                            : "bg-white border-slate-200/80 hover:border-emerald-300 hover:bg-slate-50/70"
                        )}
                      >
                        <div className="flex items-start justify-between gap-1 w-full">
                          <span
                            className={cn(
                              "text-sm sm:text-base font-bold leading-none",
                              cell.isToday ? "text-emerald-800" : "text-slate-900"
                            )}
                          >
                            {cell.primaryNum}
                          </span>
                          <span className="text-[9px] sm:text-[10px] text-slate-500 leading-none text-right">
                            {cell.secondaryLabel}
                          </span>
                        </div>

                        {/* Mobile dots + Desktop pills */}
                        {cell.events.length > 0 && (
                          <div className="mt-1 space-y-0.5 w-full">
                            <div className="flex sm:hidden items-center gap-1 flex-wrap">
                              {cell.events.slice(0, 3).map((ev, i) => (
                                <span
                                  key={i}
                                  className={cn(
                                    "w-1.5 h-1.5 rounded-full",
                                    (EVENT_TYPE_STYLES[ev.type] || EVENT_TYPE_STYLES.observance).dot
                                  )}
                                />
                              ))}
                            </div>
                            <div className="hidden sm:flex flex-col gap-0.5">
                              {visibleEvents.map((ev, i) => {
                                const st =
                                  EVENT_TYPE_STYLES[ev.type] || EVENT_TYPE_STYLES.observance;
                                return (
                                  <div
                                    key={i}
                                    className={cn(
                                      "text-[10px] leading-tight px-1.5 py-0.5 rounded border truncate font-medium",
                                      st.pill
                                    )}
                                    title={ev.title || ev.name}
                                  >
                                    {ev.title || ev.name}
                                  </div>
                                );
                              })}
                              {extraCount > 0 && (
                                <span className="text-[9px] text-slate-500 font-medium pl-1">
                                  +{extraCount} more
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Legend */}
                <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-3 text-xs text-slate-600">
                  {Object.entries(EVENT_TYPE_STYLES).map(([key, st]) => (
                    <span key={key} className="inline-flex items-center gap-1.5">
                      <span className={cn("w-2 h-2 rounded-full", st.dot)} />
                      {st.label}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right Sidebar: Selected Day Details + Upcoming Miqaats */}
        <div className="xl:col-span-4 space-y-5">
          {/* Selected Day Card */}
          <Card className="border-slate-200/90 shadow-sm">
            <CardHeader className="pb-3 border-b border-slate-100">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Star className="w-4 h-4 text-amber-500" />
                  Selected Day
                </CardTitle>
                {selectedCell?.isToday && (
                  <Badge className="bg-emerald-700 text-white text-[10px]">Today</Badge>
                )}
              </div>
              {selectedCell && (
                <div className="pt-1">
                  <p className="text-sm font-semibold text-emerald-800">
                    {selectedCell.hijriLabel}
                  </p>
                  <p className="text-xs text-slate-500">
                    {formatGregShort(selectedCell.gregorianDate)}
                  </p>
                </div>
              )}
            </CardHeader>
            <CardContent className="pt-4">
              {!selectedCell || selectedCell.events.length === 0 ? (
                <p className="text-sm text-slate-500 py-3">
                  No special Miqaat or Urus recorded for this day.
                </p>
              ) : (
                <div className="space-y-3">
                  {selectedCell.events.map((ev, i) => {
                    const st = EVENT_TYPE_STYLES[ev.type] || EVENT_TYPE_STYLES.observance;
                    return (
                      <div
                        key={ev.id || i}
                        className="p-3 rounded-xl border border-slate-200/90 bg-slate-50/50 space-y-1.5"
                      >
                        <Badge variant="outline" className={cn("text-[10px]", st.badge)}>
                          {st.label}
                        </Badge>
                        <p className="text-sm font-semibold text-slate-900">
                          {ev.title || ev.name}
                        </p>
                        {ev.description && (
                          <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">
                            {ev.description}
                          </p>
                        )}
                        {ev.amalUrl && (
                          <a
                            href={ev.amalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-900 pt-1"
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                            View Amal Details
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Upcoming Miqaats */}
          <Card className="border-slate-200/90 shadow-sm">
            <CardHeader className="pb-3 border-b border-slate-100">
              <CardTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Clock className="w-4 h-4 text-emerald-700" />
                Upcoming Miqaats
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-3">
              {upcomingList.length === 0 ? (
                <p className="text-sm text-slate-500 py-3">No upcoming events loaded.</p>
              ) : (
                <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                  {upcomingList.map((item: any, idx: number) => {
                    const ev = item.event || item;
                    const st =
                      EVENT_TYPE_STYLES[ev.type as CalendarEventType] ||
                      EVENT_TYPE_STYLES.observance;
                    const daysLabel =
                      item.daysUntil === 0
                        ? "Today"
                        : item.daysUntil === 1
                        ? "Tomorrow"
                        : `In ${item.daysUntil}d`;
                    return (
                      <button
                        key={ev.id || idx}
                        type="button"
                        onClick={() =>
                          jumpToDate(
                            item.gregorianDate || ev.gregorianDate,
                            item.date?.year || ev.hijriYear,
                            item.date?.month || ev.hijriMonth
                          )
                        }
                        className="w-full text-left p-2.5 rounded-xl border border-slate-200/80 hover:border-emerald-300 hover:bg-emerald-50/40 transition-all flex items-start justify-between gap-2.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 mb-0.5">
                            <span className={cn("w-2 h-2 rounded-full shrink-0", st.dot)} />
                            <p className="text-xs font-semibold text-slate-900 truncate">
                              {ev.name || ev.title}
                            </p>
                          </div>
                          <p className="text-[11px] text-slate-500">
                            {item.date?.formatted || ev.hijriFormatted || ""}{" "}
                            {(item.gregorianDate || ev.gregorianDate) &&
                              `• ${formatGregShort(item.gregorianDate || ev.gregorianDate)}`}
                          </p>
                        </div>
                        <Badge
                          variant="outline"
                          className="text-[10px] shrink-0 bg-white text-slate-700"
                        >
                          {daysLabel}
                        </Badge>
                      </button>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
