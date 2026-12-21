"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  Activity,
  Bell,
  Camera,
  CheckCircle2,
  Clock,
  Mail,
  Play,
  RefreshCw,
  Save,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
  AlertCircle,
  History,
  Settings2,
} from "lucide-react";
import type {
  AutomationRunLog,
  TalabatTrackingItem,
  TeacherTrackingItem,
  YearlyProfileAutomationConfig,
} from "./constants";
import { normalizeImgSrc } from "./constants";

interface TrackingSummary {
  teachers: {
    total: number;
    completed: number;
    inProgress: number;
    notStarted: number;
    totalPendingRemarks: number;
    avgCompletionPct: number;
  };
  talabat: {
    total: number;
    complete: number;
    incompleteForm: number;
    missingPhotos: number;
    avgCompletionPct: number;
  };
}

interface Props {
  onOpenStudent?: (studentId: string) => void;
}

export function TrackingAutomationPanel({ onOpenStudent }: Props) {
  const [loading, setLoading] = useState(true);
  const [subView, setSubView] = useState<"TEACHERS" | "TALABAT" | "LOGS">("TEACHERS");
  const [summary, setSummary] = useState<TrackingSummary | null>(null);
  const [teachers, setTeachers] = useState<TeacherTrackingItem[]>([]);
  const [talabat, setTalabat] = useState<TalabatTrackingItem[]>([]);
  const [logs, setLogs] = useState<AutomationRunLog[]>([]);
  const [config, setConfig] = useState<YearlyProfileAutomationConfig>({
    enabled: false,
    teacherAutoEnabled: true,
    talabatAutoEnabled: true,
    scheduleHourIst: 9,
    minCooldownHours: 48,
    deadlineText: "8 December",
    channels: { email: true, push: true, inApp: true },
  });

  const [search, setSearch] = useState("");
  const [teacherStatusFilter, setTeacherStatusFilter] = useState<string>("ALL");
  const [talabatFilter, setTalabatFilter] = useState<string>("INCOMPLETE");
  const [savingConfig, setSavingConfig] = useState(false);
  const [runningAuto, setRunningAuto] = useState(false);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const loadTracking = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/talabat-profile/tracking", { credentials: "include" });
      const data = await res.json();
      if (data.success) {
        setSummary(data.summary);
        setTeachers(data.teachers || []);
        setTalabat(data.talabat || []);
        setLogs(data.logs || []);
        if (data.config) setConfig(data.config);
      }
    } catch (err) {
      console.error("Failed to load tracking:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTracking();
  }, []);

  const handleSaveConfig = async (nextConfig?: YearlyProfileAutomationConfig) => {
    const payload = nextConfig || config;
    setSavingConfig(true);
    setToast(null);
    try {
      const res = await fetch("/api/talabat-profile/automation/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.success) {
        setConfig(data.config);
        setToast({ type: "success", text: "Automation settings saved." });
      } else {
        setToast({ type: "error", text: data.error || "Failed to save settings." });
      }
    } catch (err: any) {
      setToast({ type: "error", text: err?.message || "Network error" });
    } finally {
      setSavingConfig(false);
    }
  };

  const handleRunAutomationNow = async (audience: "BOTH" | "TEACHERS" | "TALABAT") => {
    setRunningAuto(true);
    setToast(null);
    try {
      const res = await fetch("/api/talabat-profile/automation/run-now", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ audience, respectCooldown: true }),
      });
      const data = await res.json();
      if (data.success) {
        setToast({ type: "success", text: data.message || "Automation dispatched." });
        if (Array.isArray(data.logs)) setLogs(data.logs);
        loadTracking();
      } else {
        setToast({ type: "error", text: data.error || "Automation run failed." });
      }
    } catch (err: any) {
      setToast({ type: "error", text: err?.message || "Network error" });
    } finally {
      setRunningAuto(false);
    }
  };

  const handleRemindTeacher = async (teacherId?: string) => {
    setSendingId(teacherId || "ALL_TEACHERS");
    setToast(null);
    try {
      const res = await fetch("/api/talabat-profile/remarks-reminder/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          teacherIds: teacherId ? [teacherId] : undefined,
          onlyWithPending: true,
          deadlineText: config.deadlineText,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setToast({ type: "success", text: data.message || "Teacher reminder dispatched." });
        loadTracking();
      } else {
        setToast({ type: "error", text: data.error || "Failed to send reminder." });
      }
    } catch (err: any) {
      setToast({ type: "error", text: err?.message || "Network error" });
    } finally {
      setSendingId(null);
    }
  };

  const handleRemindTalabat = async (studentId?: string) => {
    setSendingId(studentId || "ALL_TALABAT");
    setToast(null);
    try {
      const res = await fetch("/api/talabat-profile/talabat-reminder/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          studentIds: studentId ? [studentId] : undefined,
          onlyIncomplete: true,
          deadlineText: config.deadlineText,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setToast({ type: "success", text: data.message || "Talabat reminder dispatched." });
        loadTracking();
      } else {
        setToast({ type: "error", text: data.error || "Failed to send Talabat reminder." });
      }
    } catch (err: any) {
      setToast({ type: "error", text: err?.message || "Network error" });
    } finally {
      setSendingId(null);
    }
  };

  const filteredTeachers = useMemo(() => {
    return teachers.filter((t) => {
      const q = search.trim().toLowerCase();
      const matchesQ =
        !q ||
        t.name.toLowerCase().includes(q) ||
        t.email.toLowerCase().includes(q) ||
        t.departmentLabel.toLowerCase().includes(q);
      if (!matchesQ) return false;
      if (teacherStatusFilter === "ALL") return true;
      return t.status === teacherStatusFilter;
    });
  }, [teachers, search, teacherStatusFilter]);

  const filteredTalabat = useMemo(() => {
    return talabat.filter((s) => {
      const q = search.trim().toLowerCase();
      const matchesQ =
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.its.toLowerCase().includes(q) ||
        s.idNo.toLowerCase().includes(q);
      if (!matchesQ) return false;
      if (talabatFilter === "ALL") return true;
      if (talabatFilter === "INCOMPLETE") return !s.isCompleteForStudent;
      if (talabatFilter === "MISSING_PHOTOS")
        return !s.hasStudentPhoto || !s.hasFatherPhoto || !s.hasMotherPhoto;
      if (talabatFilter === "COMPLETE") return s.isCompleteForStudent;
      return true;
    });
  }, [talabat, search, talabatFilter]);

  const formatTimestamp = (iso: string | null) => {
    if (!iso) return "Never";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "Never";
    return d.toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <div className="space-y-6">
      {/* ── Toast Notification ── */}
      {toast && (
        <div
          className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 text-xs font-semibold ${
            toast.type === "success"
              ? "bg-[#FEF7E0] border-[#F3B833]/50 text-[#221C12]"
              : "bg-rose-50 border-rose-200 text-rose-900"
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-[#C59B27] shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{toast.text}</span>
          </div>
          <button
            onClick={() => setToast(null)}
            className="text-[11px] font-bold uppercase tracking-wider opacity-70 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ── Automation Control Center Card ── */}
      <div className="bg-white rounded-3xl border border-[#DDD5C4]/70 shadow-[0_4px_20px_-2px_rgba(34,28,18,0.05)] p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-[#DDD5C4]/50">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#18181B] text-[#F3B833] flex items-center justify-center shrink-0 border border-[#C59B27]/40">
              <Settings2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-extrabold text-[#221C12] tracking-tight">
                  Tracking &amp; Reminder Automation
                </h2>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider border ${
                    config.enabled
                      ? "bg-[#FEF7E0] text-[#92400E] border-[#F3B833]/50"
                      : "bg-[#F4EFE5] text-[#6B5F4B] border-[#DDD5C4]"
                  }`}
                >
                  {config.enabled ? "Auto-Scheduler Active" : "Manual Mode"}
                </span>
              </div>
              <p className="text-xs text-[#6B5F4B] mt-0.5">
                Automated daily tracking &amp; multi-channel reminders for both designated Faculty and Darajah 4 Talabat.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={() => {
                const updated = { ...config, enabled: !config.enabled };
                setConfig(updated);
                handleSaveConfig(updated);
              }}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all active:scale-95 cursor-pointer flex items-center gap-2 border ${
                config.enabled
                  ? "bg-[#F3B833] text-[#18181B] border-[#C59B27]"
                  : "bg-[#F4EFE5] text-[#221C12] border-[#DDD5C4] hover:bg-[#EDE5D5]"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{config.enabled ? "Automation: ON" : "Enable Auto-Schedule"}</span>
            </button>

            <button
              type="button"
              onClick={() => handleRunAutomationNow("BOTH")}
              disabled={runningAuto}
              className="px-4 py-2 bg-[#18181B] hover:bg-[#221C12] text-[#F3B833] rounded-xl text-xs font-bold transition-all active:scale-95 cursor-pointer flex items-center gap-2 disabled:opacity-50"
            >
              {runningAuto ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              <span>Run Both Now</span>
            </button>

            <button
              type="button"
              onClick={loadTracking}
              disabled={loading}
              className="p-2 bg-white hover:bg-[#FAF7F0] text-[#221C12] border border-[#DDD5C4] rounded-xl cursor-pointer transition-colors"
              title="Refresh tracking data"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-[#C59B27]" : ""}`} />
            </button>
          </div>
        </div>

        {/* Automation Settings Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3.5 pt-5">
          <div className="p-3.5 rounded-2xl bg-[#FAF7F0] border border-[#DDD5C4]/60">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#6B5F4B] mb-2">
              Target Audiences
            </div>
            <div className="space-y-2">
              <label className="flex items-center justify-between text-xs font-semibold text-[#221C12] cursor-pointer">
                <span>Faculty Remarks</span>
                <input
                  type="checkbox"
                  checked={config.teacherAutoEnabled}
                  onChange={(e) => setConfig({ ...config, teacherAutoEnabled: e.target.checked })}
                  className="w-4 h-4 accent-[#C59B27] cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between text-xs font-semibold text-[#221C12] cursor-pointer">
                <span>Talabat &amp; Parents</span>
                <input
                  type="checkbox"
                  checked={config.talabatAutoEnabled}
                  onChange={(e) => setConfig({ ...config, talabatAutoEnabled: e.target.checked })}
                  className="w-4 h-4 accent-[#C59B27] cursor-pointer"
                />
              </label>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#FAF7F0] border border-[#DDD5C4]/60">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#6B5F4B] mb-1.5">
              Daily Run Hour (IST)
            </label>
            <select
              value={config.scheduleHourIst}
              onChange={(e) => setConfig({ ...config, scheduleHourIst: Number(e.target.value) })}
              className="w-full px-3 py-1.5 bg-white border border-[#DDD5C4] rounded-xl text-xs font-bold text-[#221C12] focus:outline-none focus:ring-2 focus:ring-[#C59B27]"
            >
              {Array.from({ length: 24 }, (_, h) => (
                <option key={h} value={h}>
                  {String(h).padStart(2, "0")}:00 IST
                </option>
              ))}
            </select>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#FAF7F0] border border-[#DDD5C4]/60">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#6B5F4B] mb-1.5">
              Cooldown (Hours)
            </label>
            <input
              type="number"
              min={1}
              max={720}
              value={config.minCooldownHours}
              onChange={(e) =>
                setConfig({ ...config, minCooldownHours: Math.max(1, Number(e.target.value) || 48) })
              }
              className="w-full px-3 py-1.5 bg-white border border-[#DDD5C4] rounded-xl text-xs font-bold text-[#221C12] focus:outline-none focus:ring-2 focus:ring-[#C59B27]"
            />
          </div>

          <div className="p-3.5 rounded-2xl bg-[#FAF7F0] border border-[#DDD5C4]/60">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#6B5F4B] mb-1.5">
              Deadline Label
            </label>
            <input
              type="text"
              value={config.deadlineText}
              onChange={(e) => setConfig({ ...config, deadlineText: e.target.value })}
              placeholder="8 December"
              className="w-full px-3 py-1.5 bg-white border border-[#DDD5C4] rounded-xl text-xs font-bold text-[#221C12] focus:outline-none focus:ring-2 focus:ring-[#C59B27]"
            />
          </div>

          <div className="p-3.5 rounded-2xl bg-[#FAF7F0] border border-[#DDD5C4]/60 flex flex-col justify-between">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#6B5F4B] mb-1.5">
              Channels
            </div>
            <div className="flex items-center gap-3 text-xs font-semibold text-[#221C12] mb-2">
              <label className="flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.channels.email}
                  onChange={(e) =>
                    setConfig({ ...config, channels: { ...config.channels, email: e.target.checked } })
                  }
                  className="accent-[#C59B27]"
                />
                Email
              </label>
              <label className="flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.channels.inApp}
                  onChange={(e) =>
                    setConfig({ ...config, channels: { ...config.channels, inApp: e.target.checked } })
                  }
                  className="accent-[#C59B27]"
                />
                In-App
              </label>
              <label className="flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.channels.push}
                  onChange={(e) =>
                    setConfig({ ...config, channels: { ...config.channels, push: e.target.checked } })
                  }
                  className="accent-[#C59B27]"
                />
                Push
              </label>
            </div>
            <button
              type="button"
              onClick={() => handleSaveConfig()}
              disabled={savingConfig}
              className="w-full py-1.5 bg-[#18181B] hover:bg-[#221C12] text-white rounded-xl text-[11px] font-bold cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Save className="w-3 h-3 text-[#F3B833]" />
              <span>{savingConfig ? "Saving..." : "Save Policy"}</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── Sub-navigation & Search ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex bg-[#F4EFE5] p-1 rounded-2xl border border-[#DDD5C4]/70 self-start">
          <button
            type="button"
            onClick={() => setSubView("TEACHERS")}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
              subView === "TEACHERS"
                ? "bg-[#18181B] text-[#F3B833] shadow-xs"
                : "text-[#6B5F4B] hover:text-[#221C12]"
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>Teachers ({summary?.teachers.total ?? teachers.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView("TALABAT")}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
              subView === "TALABAT"
                ? "bg-[#18181B] text-[#F3B833] shadow-xs"
                : "text-[#6B5F4B] hover:text-[#221C12]"
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Talabat ({summary?.talabat.total ?? talabat.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView("LOGS")}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
              subView === "LOGS"
                ? "bg-[#18181B] text-[#F3B833] shadow-xs"
                : "text-[#6B5F4B] hover:text-[#221C12]"
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Run Logs ({logs.length})</span>
          </button>
        </div>

        {subView !== "LOGS" && (
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[#6B5F4B] absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={subView === "TEACHERS" ? "Search teacher or department..." : "Search student name or ITS..."}
              className="w-full pl-9 pr-3 py-2 bg-white border border-[#DDD5C4] rounded-xl text-xs font-medium text-[#221C12] focus:outline-none focus:ring-2 focus:ring-[#C59B27]"
            />
          </div>
        )}
      </div>

      {/* ── VIEW 1: TEACHER TRACKING ── */}
      {subView === "TEACHERS" && (
        <div className="space-y-4">
          {/* Teacher KPI Strip */}
          {summary && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
              <div className="bg-white p-4 rounded-2xl border border-[#DDD5C4]/70">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#6B5F4B]">Designated Faculty</div>
                <div className="text-2xl font-black text-[#221C12] mt-1">{summary.teachers.total}</div>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-[#F3B833]/40 bg-gradient-to-br from-white to-[#FEF7E0]/50">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#92400E]">Completed</div>
                <div className="text-2xl font-black text-[#92400E] mt-1">{summary.teachers.completed}</div>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-[#DDD5C4]/70">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#6B5F4B]">Pending Remarks</div>
                <div className="text-2xl font-black text-rose-700 mt-1">{summary.teachers.totalPendingRemarks}</div>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-[#DDD5C4]/70">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#6B5F4B]">Avg Completion</div>
                <div className="text-2xl font-black text-[#221C12] mt-1">{summary.teachers.avgCompletionPct}%</div>
              </div>
            </div>
          )}

          {/* Teacher Filter + Bulk Action */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-[#DDD5C4]/70">
            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { key: "ALL", label: "All Faculty" },
                { key: "NOT_STARTED", label: "Not Started" },
                { key: "IN_PROGRESS", label: "In Progress" },
                { key: "COMPLETED", label: "Completed" },
              ].map((f) => (
                <button
                  key={f.key}
                  onClick={() => setTeacherStatusFilter(f.key)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                    teacherStatusFilter === f.key
                      ? "bg-[#18181B] text-[#F3B833]"
                      : "bg-[#FAF7F0] text-[#6B5F4B] hover:text-[#221C12]"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => handleRemindTeacher()}
              disabled={sendingId === "ALL_TEACHERS"}
              className="px-4 py-2 bg-[#F3B833] hover:bg-[#C59B27] text-[#18181B] rounded-xl text-xs font-extrabold cursor-pointer flex items-center gap-1.5 active:scale-95 transition-all disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{sendingId === "ALL_TEACHERS" ? "Sending..." : "Remind All Pending Faculty"}</span>
            </button>
          </div>

          {/* Teacher Table */}
          <div className="bg-white border border-[#DDD5C4]/70 rounded-3xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF7F0] border-b border-[#DDD5C4]/70 text-[10px] font-extrabold uppercase tracking-wider text-[#6B5F4B]">
                  <tr>
                    <th className="py-3.5 px-4">Faculty Member</th>
                    <th className="py-3.5 px-4">Assigned Departments</th>
                    <th className="py-3.5 px-4">Progress</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4">Last Reminded</th>
                    <th className="py-3.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DDD5C4]/40">
                  {filteredTeachers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-[#6B5F4B]">
                        No faculty members match this filter.
                      </td>
                    </tr>
                  ) : (
                    filteredTeachers.map((t) => (
                      <tr key={t.teacherId} className="hover:bg-[#FAF7F0]/60 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            {t.avatarUrl ? (
                              <img
                                src={normalizeImgSrc(t.avatarUrl)}
                                alt={t.name}
                                className="w-9 h-9 rounded-xl object-cover border border-[#DDD5C4]"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-xl bg-[#F4EFE5] text-[#221C12] font-bold flex items-center justify-center border border-[#DDD5C4]">
                                {t.name.slice(0, 2).toUpperCase()}
                              </div>
                            )}
                            <div>
                              <div className="font-bold text-[#221C12]">{t.name}</div>
                              <div className="text-[11px] text-[#6B5F4B]">{t.email}</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          {t.tabBreakdown && t.tabBreakdown.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5">
                              {t.tabBreakdown.map((tb) => (
                                <span
                                  key={tb.tabId}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10.5px] font-bold border ${
                                    tb.isComplete
                                      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                      : tb.completedCount > 0
                                        ? "bg-[#FEF7E0] text-[#92400E] border-[#F3B833]/60"
                                        : "bg-rose-50 text-rose-800 border-rose-200"
                                  }`}
                                >
                                  {tb.isComplete && <CheckCircle2 className="w-3 h-3 shrink-0" />}
                                  <span>{tb.label}</span>
                                  <span className="font-mono opacity-80">
                                    {tb.completedCount}/{tb.totalCount}
                                  </span>
                                </span>
                              ))}
                            </div>
                          ) : (
                            <div className="font-semibold text-[#221C12]">{t.departmentLabel}</div>
                          )}
                          {t.sectionNote && (
                            <div className="text-[11px] text-[#92400E] font-medium mt-1">{t.sectionNote}</div>
                          )}
                          {t.pendingStudents && t.pendingStudents.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1.5">
                              {t.pendingStudents.slice(0, 4).map((ps) => (
                                <button
                                  key={ps.studentId}
                                  type="button"
                                  onClick={() => onOpenStudent?.(ps.studentId)}
                                  className="px-1.5 py-0.5 rounded-md bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 text-[10px] font-semibold cursor-pointer transition-colors"
                                  title={`Open ${ps.name} (Sec ${ps.section})`}
                                >
                                  {ps.name.split(" ")[0]} ({ps.section})
                                </button>
                              ))}
                              {t.pendingCount > 4 && (
                                <span className="px-1.5 py-0.5 rounded-md bg-[#F4EFE5] text-[#6B5F4B] text-[10px] font-bold">
                                  +{t.pendingCount - 4} more
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 min-w-[160px]">
                          <div className="flex items-center justify-between text-[11px] font-bold text-[#221C12] mb-1">
                            <span>
                              {t.totalTabSlots && t.tabBreakdown && t.tabBreakdown.length > 1
                                ? `${t.completedTabSlots ?? 0}/${t.totalTabSlots} tasks`
                                : `${t.completedCount}/${t.totalCount} done`}
                            </span>
                            <span className="font-mono">{t.completionPct}%</span>
                          </div>
                          <div className="w-full h-1.5 bg-[#F4EFE5] rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                t.completionPct === 100 ? "bg-[#C59B27]" : t.completionPct > 0 ? "bg-[#F3B833]" : "bg-rose-400"
                              }`}
                              style={{ width: `${t.completionPct}%` }}
                            />
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider border ${
                              t.status === "COMPLETED"
                                ? "bg-[#FEF7E0] text-[#92400E] border-[#F3B833]/50"
                                : t.status === "IN_PROGRESS"
                                  ? "bg-[#F4EFE5] text-[#221C12] border-[#DDD5C4]"
                                  : "bg-rose-50 text-rose-800 border-rose-200"
                            }`}
                          >
                            {t.status.replace("_", " ")}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-[11px] text-[#6B5F4B] font-mono">
                          {formatTimestamp(t.lastRemindedAt)}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          {t.pendingCount > 0 ? (
                            <button
                              type="button"
                              onClick={() => handleRemindTeacher(t.teacherId)}
                              disabled={sendingId === t.teacherId}
                              title={`Remind for pending department(s): ${t.pendingDepartmentLabel || t.departmentLabel}`}
                              className="px-3 py-1.5 bg-[#18181B] hover:bg-[#221C12] text-[#F3B833] rounded-xl text-[11px] font-bold cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
                            >
                              <Mail className="w-3 h-3" />
                              <span>{sendingId === t.teacherId ? "Sending..." : `Remind (${t.pendingCount})`}</span>
                            </button>
                          ) : (
                            <span className="text-[11px] font-bold text-[#C59B27] inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" /> All Clear
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── VIEW 2: TALABAT TRACKING ── */}
      {subView === "TALABAT" && (
        <div className="space-y-4">
          {summary && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
              <div className="bg-white p-4 rounded-2xl border border-[#DDD5C4]/70">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#6B5F4B]">Darajah 4 Cohort</div>
                <div className="text-2xl font-black text-[#221C12] mt-1">{summary.talabat.total}</div>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-[#F3B833]/40 bg-gradient-to-br from-white to-[#FEF7E0]/50">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#92400E]">Fully Ready</div>
                <div className="text-2xl font-black text-[#92400E] mt-1">{summary.talabat.complete}</div>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-[#DDD5C4]/70">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#6B5F4B]">Form Incomplete</div>
                <div className="text-2xl font-black text-rose-700 mt-1">{summary.talabat.incompleteForm}</div>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-[#DDD5C4]/70">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#6B5F4B]">Missing Photos</div>
                <div className="text-2xl font-black text-[#221C12] mt-1">{summary.talabat.missingPhotos}</div>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-[#DDD5C4]/70">
            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { key: "INCOMPLETE", label: "Action Needed" },
                { key: "MISSING_PHOTOS", label: "Missing Photos" },
                { key: "COMPLETE", label: "Complete" },
                { key: "ALL", label: "All Talabat" },
              ].map((f) => (
                <button
                  key={f.key}
                  onClick={() => setTalabatFilter(f.key)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                    talabatFilter === f.key
                      ? "bg-[#18181B] text-[#F3B833]"
                      : "bg-[#FAF7F0] text-[#6B5F4B] hover:text-[#221C12]"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => handleRemindTalabat()}
              disabled={sendingId === "ALL_TALABAT"}
              className="px-4 py-2 bg-[#F3B833] hover:bg-[#C59B27] text-[#18181B] rounded-xl text-xs font-extrabold cursor-pointer flex items-center gap-1.5 active:scale-95 transition-all disabled:opacity-50"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>{sendingId === "ALL_TALABAT" ? "Sending..." : "Remind All Incomplete Talabat"}</span>
            </button>
          </div>

          <div className="bg-white border border-[#DDD5C4]/70 rounded-3xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF7F0] border-b border-[#DDD5C4]/70 text-[10px] font-extrabold uppercase tracking-wider text-[#6B5F4B]">
                  <tr>
                    <th className="py-3.5 px-4">Talib</th>
                    <th className="py-3.5 px-4">Form Status</th>
                    <th className="py-3.5 px-4">Photo Readiness</th>
                    <th className="py-3.5 px-4">Faculty Remarks Trace</th>
                    <th className="py-3.5 px-4">Missing Items</th>
                    <th className="py-3.5 px-4">Last Reminded</th>
                    <th className="py-3.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DDD5C4]/40">
                  {filteredTalabat.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-[#6B5F4B]">
                        No Talabat match this filter.
                      </td>
                    </tr>
                  ) : (
                    filteredTalabat.map((s) => (
                      <tr key={s.studentId} className="hover:bg-[#FAF7F0]/60 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            {s.avatarUrl ? (
                              <img
                                src={normalizeImgSrc(s.avatarUrl)}
                                alt={s.name}
                                className="w-9 h-9 rounded-xl object-cover border border-[#DDD5C4]"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-xl bg-[#F4EFE5] text-[#221C12] font-bold flex items-center justify-center border border-[#DDD5C4]">
                                {s.name.slice(0, 2).toUpperCase()}
                              </div>
                            )}
                            <div>
                              <button
                                type="button"
                                onClick={() => onOpenStudent?.(s.studentId)}
                                className="font-bold text-[#221C12] hover:text-[#C59B27] text-left cursor-pointer"
                              >
                                {s.name}
                              </button>
                              <div className="text-[11px] text-[#6B5F4B] font-mono">
                                ITS {s.its} • Sec {s.section}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider border ${
                              s.profileStatus === "REVIEWED" || s.profileStatus === "SUBMITTED"
                                ? "bg-[#FEF7E0] text-[#92400E] border-[#F3B833]/50"
                                : s.profileStatus === "DRAFT"
                                  ? "bg-[#F4EFE5] text-[#221C12] border-[#DDD5C4]"
                                  : "bg-rose-50 text-rose-800 border-rose-200"
                            }`}
                          >
                            {s.profileStatus}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-1.5">
                            {[
                              { label: "S", ok: s.hasStudentPhoto, title: "Student Photo" },
                              { label: "F", ok: s.hasFatherPhoto, title: "Father Photo" },
                              { label: "M", ok: s.hasMotherPhoto, title: "Mother Photo" },
                            ].map((p) => (
                              <span
                                key={p.label}
                                title={p.title}
                                className={`w-6 h-6 rounded-lg text-[10px] font-extrabold flex items-center justify-center border ${
                                  p.ok
                                    ? "bg-[#FEF7E0] text-[#92400E] border-[#F3B833]/60"
                                    : "bg-rose-50 text-rose-700 border-rose-200"
                                }`}
                              >
                                {p.label}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 min-w-[165px]">
                          {(() => {
                            const done = s.remarksCompletedCount ?? 0;
                            const total = s.remarksTotalCount ?? 10;
                            const pct = total > 0 ? Math.round((done / total) * 100) : 0;
                            const filled = s.filledDepartments || [];
                            const pending = s.pendingDepartments || [];
                            return (
                              <div>
                                <div className="flex items-center justify-between text-[11px] font-bold text-[#221C12] mb-1">
                                  <span>{done}/{total} depts</span>
                                  <span className="font-mono text-[#92400E]">{pct}%</span>
                                </div>
                                <div className="w-full h-1.5 bg-[#F4EFE5] rounded-full overflow-hidden mb-1">
                                  <div
                                    className={`h-full rounded-full ${done === total ? "bg-[#C59B27]" : done > 0 ? "bg-[#F3B833]" : "bg-rose-400"}`}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <div className="text-[10px] text-[#6B5F4B] truncate max-w-[180px]" title={`Filled: ${filled.join(", ") || "None"} | Pending: ${pending.join(", ") || "None"}`}>
                                  {pending.length === 0 ? (
                                    <span className="text-[#92400E] font-semibold">All 10 remarks recorded</span>
                                  ) : (
                                    <span>Pending: {pending.slice(0, 3).join(", ")}{pending.length > 3 ? ` +${pending.length - 3}` : ""}</span>
                                  )}
                                </div>
                              </div>
                            );
                          })()}
                        </td>
                        <td className="py-3.5 px-4">
                          {s.missingItems.length === 0 ? (
                            <span className="text-[11px] font-bold text-[#C59B27] inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Complete
                            </span>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {s.missingItems.map((m) => (
                                <span
                                  key={m}
                                  className="px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-rose-800 text-[10px] font-semibold"
                                >
                                  {m}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-[11px] text-[#6B5F4B] font-mono">
                          {formatTimestamp(s.lastRemindedAt)}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          {!s.isCompleteForStudent ? (
                            <button
                              type="button"
                              onClick={() => handleRemindTalabat(s.studentId)}
                              disabled={sendingId === s.studentId}
                              className="px-3 py-1.5 bg-[#18181B] hover:bg-[#221C12] text-[#F3B833] rounded-xl text-[11px] font-bold cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
                            >
                              <Send className="w-3 h-3" />
                              <span>{sendingId === s.studentId ? "Sending..." : "Remind"}</span>
                            </button>
                          ) : (
                            <span className="text-[11px] font-bold text-[#6B5F4B]">Ready</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── VIEW 3: AUTOMATION RUN LOGS ── */}
      {subView === "LOGS" && (
        <div className="bg-white border border-[#DDD5C4]/70 rounded-3xl overflow-hidden shadow-xs">
          <div className="p-4 bg-[#FAF7F0] border-b border-[#DDD5C4]/70 flex items-center justify-between">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#221C12] flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#C59B27]" />
              <span>Recent Automation Dispatches</span>
            </div>
            <span className="text-[11px] text-[#6B5F4B]">Last {logs.length} executions</span>
          </div>
          {logs.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#6B5F4B]">
              No automation runs recorded yet. Click &ldquo;Run Both Now&rdquo; or enable Auto-Schedule.
            </div>
          ) : (
            <div className="divide-y divide-[#DDD5C4]/40">
              {logs.map((log) => (
                <div key={log.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase ${
                          log.trigger === "AUTO"
                            ? "bg-[#FEF7E0] text-[#92400E] border border-[#F3B833]/50"
                            : "bg-[#18181B] text-[#F3B833]"
                        }`}
                      >
                        {log.trigger}
                      </span>
                      <span className="text-xs font-bold text-[#221C12]">
                        Audience: {log.audience}
                      </span>
                      <span className="text-[11px] font-mono text-[#6B5F4B]">
                        {formatTimestamp(log.timestamp)}
                      </span>
                    </div>
                    <div className="text-xs text-[#6B5F4B] mt-1">
                      Teachers notified: <strong className="text-[#221C12]">{log.teachersNotified}</strong>/{log.teachersTargeted}
                      {" • "}
                      Talabat notified: <strong className="text-[#221C12]">{log.talabatNotified}</strong>/{log.talabatTargeted}
                      {log.skippedCooldown > 0 && ` • ${log.skippedCooldown} skipped (cooldown)`}
                    </div>
                  </div>
                  {log.errors.length > 0 && (
                    <div className="text-[11px] text-rose-700 font-semibold">
                      {log.errors.length} delivery warning(s)
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
