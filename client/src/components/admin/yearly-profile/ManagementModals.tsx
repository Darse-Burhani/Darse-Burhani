"use client";

import React, { useState, useEffect } from "react";
import {
  BookOpen,
  Check,
  CheckCircle2,
  Mail,
  RefreshCw,
  Send,
  ShieldCheck,
  Users,
  X,
  AlertCircle,
} from "lucide-react";
import {
  ADMIN_EVALUATION_TABS,
  normalizeImgSrc,
  type TabDelegationTeacher,
} from "./constants";

const TAB_LABEL_BY_ID = Object.fromEntries(ADMIN_EVALUATION_TABS.map((t) => [t.id, t.label]));

interface TabDelegationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved?: () => void;
}

export function TabDelegationModal({ isOpen, onClose, onSaved }: TabDelegationModalProps) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [viewMode, setViewMode] = useState<"BY_TAB" | "BY_TEACHER">("BY_TAB");
  const [selectedTab, setSelectedTab] = useState<string>("masool");
  const [search, setSearch] = useState("");
  const [teachers, setTeachers] = useState<TabDelegationTeacher[]>([]);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const loadAssignments = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/talabat-profile/tab-assignments", { credentials: "include" });
      const data = await res.json();
      if (data.success && Array.isArray(data.teachers)) {
        setTeachers(data.teachers);
      }
    } catch (err) {
      console.error("Failed to fetch tab assignments", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setFeedback(null);
      loadAssignments();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const toggleTeacherForTab = async (teacherId: string, tabKey: string) => {
    const currentTeacherIds = teachers
      .filter((t) => t.isAllTabs || t.assignedTabs.includes(tabKey))
      .map((t) => t.teacherId);

    const hasIt = currentTeacherIds.includes(teacherId);
    const nextIds = hasIt
      ? currentTeacherIds.filter((id) => id !== teacherId)
      : [...currentTeacherIds, teacherId];

    setTeachers((prev) =>
      prev.map((t) => {
        if (t.teacherId !== teacherId) return t;
        const nextTabs = hasIt
          ? t.assignedTabs.filter((x) => x !== tabKey)
          : Array.from(new Set([...t.assignedTabs, tabKey]));
        return { ...t, assignedTabs: nextTabs, isAllTabs: nextTabs.length === ADMIN_EVALUATION_TABS.length };
      })
    );

    setSaving(true);
    try {
      const res = await fetch("/api/talabat-profile/tab-assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ tabKey, teacherIds: nextIds }),
      });
      const data = await res.json();
      if (data.success) {
        setFeedback({ type: "success", text: `Updated ${TAB_LABEL_BY_ID[tabKey] || tabKey} delegation.` });
        onSaved?.();
      } else {
        setFeedback({ type: "error", text: data.error || "Failed to update delegation" });
        loadAssignments();
      }
    } catch {
      setFeedback({ type: "error", text: "Network error updating delegation" });
      loadAssignments();
    } finally {
      setSaving(false);
    }
  };

  const toggleTabForTeacher = async (teacher: TabDelegationTeacher, tabKey: string) => {
    const hasIt = teacher.assignedTabs.includes(tabKey);
    const nextTabs = hasIt
      ? teacher.assignedTabs.filter((x) => x !== tabKey)
      : Array.from(new Set([...teacher.assignedTabs, tabKey]));

    setTeachers((prev) =>
      prev.map((t) =>
        t.teacherId === teacher.teacherId
          ? { ...t, assignedTabs: nextTabs, isAllTabs: nextTabs.length === ADMIN_EVALUATION_TABS.length }
          : t
      )
    );

    setSaving(true);
    try {
      const res = await fetch("/api/talabat-profile/tab-assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ teacherId: teacher.teacherId, tabs: nextTabs, isAll: false }),
      });
      const data = await res.json();
      if (data.success) {
        setFeedback({ type: "success", text: `Updated tabs for ${teacher.name}.` });
        onSaved?.();
      } else {
        setFeedback({ type: "error", text: data.error || "Failed to update teacher tabs" });
        loadAssignments();
      }
    } catch {
      setFeedback({ type: "error", text: "Network error updating teacher tabs" });
      loadAssignments();
    } finally {
      setSaving(false);
    }
  };

  const filteredTeachers = teachers.filter((t) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return t.name.toLowerCase().includes(q) || t.email.toLowerCase().includes(q);
  });

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-hidden">
      <div className="relative w-full max-w-5xl max-h-[92vh] bg-white rounded-3xl shadow-2xl flex flex-col overflow-hidden border border-[#DDD5C4]">
        {/* Header */}
        <div className="p-5 sm:p-6 bg-[#18181B] text-white flex items-start justify-between border-b border-[#C59B27]/30 shrink-0">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#F3B833] text-[#18181B] flex items-center justify-center font-bold shadow-md shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-[#F3B833] text-[#18181B]">
                  Tab Delegation
                </span>
                <span className="text-xs font-alkanz text-[#F3B833]" dir="rtl">
                  تفويض الأقسام والمشرفين
                </span>
              </div>
              <h3 className="text-lg font-extrabold text-white mt-1">
                Yearly Profile Department Incharges &amp; Delegation
              </h3>
              <p className="text-xs text-[#DDD5C4]/80 mt-0.5 max-w-2xl">
                Assign faculty members to specific evaluation tabs. Incharges can view and edit only their delegated departments.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-[#DDD5C4] hover:text-white rounded-xl hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="px-5 py-3 bg-[#FAF7F0] border-b border-[#DDD5C4]/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-1.5 bg-[#F4EFE5] p-1 rounded-xl border border-[#DDD5C4]">
            <button
              type="button"
              onClick={() => setViewMode("BY_TAB")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
                viewMode === "BY_TAB" ? "bg-[#18181B] text-[#F3B833] shadow-xs" : "text-[#6B5F4B] hover:text-[#221C12]"
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>By Department Tab</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("BY_TEACHER")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
                viewMode === "BY_TEACHER" ? "bg-[#18181B] text-[#F3B833] shadow-xs" : "text-[#6B5F4B] hover:text-[#221C12]"
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>By Faculty Member</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search faculty..."
              className="px-3 py-1.5 bg-white border border-[#DDD5C4] rounded-xl text-base sm:text-xs font-medium text-[#221C12] focus:outline-none focus:ring-2 focus:ring-[#C59B27]"
            />
            <button
              onClick={loadAssignments}
              disabled={loading}
              className="p-2 bg-white hover:bg-[#F4EFE5] border border-[#DDD5C4] rounded-xl text-[#221C12] cursor-pointer"
              title="Refresh delegation"
            >
              <RefreshCw className={`w-4 h-4 ${loading || saving ? "animate-spin text-[#C59B27]" : ""}`} />
            </button>
          </div>
        </div>

        {feedback && (
          <div
            className={`mx-5 mt-3 px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between border ${
              feedback.type === "success"
                ? "bg-[#FEF7E0] border-[#F3B833]/50 text-[#221C12]"
                : "bg-rose-50 border-rose-200 text-rose-800"
            }`}
          >
            <span>{feedback.text}</span>
            <button onClick={() => setFeedback(null)} className="opacity-60 hover:opacity-100 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 bg-[#FAF7F0]/50">
          {loading ? (
            <div className="py-16 text-center text-xs text-[#6B5F4B]">Loading faculty delegation...</div>
          ) : viewMode === "BY_TAB" ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-4 space-y-1.5">
                {ADMIN_EVALUATION_TABS.map((tab) => {
                  const key = tab.id;
                  const count = teachers.filter((t) => t.isAllTabs || t.assignedTabs.includes(key)).length;
                  const active = selectedTab === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelectedTab(key)}
                      className={`w-full text-left p-3 rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${
                        active
                          ? "bg-[#18181B] text-white border-[#18181B] shadow-sm"
                          : "bg-white text-[#221C12] border-[#DDD5C4]/70 hover:bg-[#F4EFE5]/60"
                      }`}
                    >
                      <div>
                        <div className={`text-xs font-bold ${active ? "text-[#F3B833]" : "text-[#221C12]"}`}>
                          {tab.label}
                        </div>
                        <div className={`text-[11px] font-alkanz ${active ? "text-[#DDD5C4]" : "text-[#6B5F4B]"}`}>
                          {tab.arLabel}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold font-mono ${
                          active ? "bg-[#F3B833] text-[#18181B]" : "bg-[#F4EFE5] text-[#221C12]"
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="lg:col-span-8 bg-white rounded-2xl border border-[#DDD5C4]/70 p-4 space-y-2 max-h-[55vh] overflow-y-auto">
                <div className="text-xs font-extrabold uppercase tracking-wider text-[#6B5F4B] pb-2 border-b border-[#DDD5C4]/50">
                  Incharges for {TAB_LABEL_BY_ID[selectedTab] || selectedTab}
                </div>
                {filteredTeachers.map((t) => {
                  const checked = t.isAllTabs || t.assignedTabs.includes(selectedTab);
                  return (
                    <label
                      key={t.teacherId}
                      className={`flex items-center justify-between p-2.5 rounded-xl border cursor-pointer transition-colors ${
                        checked
                          ? "bg-[#FEF7E0]/60 border-[#F3B833]/60"
                          : "bg-[#FAF7F0]/50 border-[#DDD5C4]/50 hover:bg-[#F4EFE5]/50"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        {t.avatarUrl ? (
                          <img
                            src={normalizeImgSrc(t.avatarUrl)}
                            alt={t.name}
                            className="w-8 h-8 rounded-xl object-cover border border-[#DDD5C4]"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-xl bg-[#F4EFE5] text-[#221C12] text-xs font-bold flex items-center justify-center">
                            {t.name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div>
                          <div className="text-xs font-bold text-[#221C12]">{t.name}</div>
                          <div className="text-[11px] text-[#6B5F4B]">{t.email}</div>
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={t.isAllTabs}
                        onChange={() => toggleTeacherForTab(t.teacherId, selectedTab)}
                        className="w-4 h-4 accent-[#C59B27] cursor-pointer"
                      />
                    </label>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredTeachers.map((t) => (
                <div key={t.teacherId} className="bg-white rounded-2xl border border-[#DDD5C4]/70 p-4">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-[#F4EFE5] text-[#221C12] text-xs font-bold flex items-center justify-center">
                        {t.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div className="text-xs font-bold text-[#221C12]">{t.name}</div>
                        <div className="text-[11px] text-[#6B5F4B]">{t.email}</div>
                      </div>
                    </div>
                    <span className="text-[11px] font-bold text-[#92400E] bg-[#FEF7E0] px-2.5 py-0.5 rounded-full border border-[#F3B833]/50">
                      {t.assignedTabs.length}/{ADMIN_EVALUATION_TABS.length} tabs
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ADMIN_EVALUATION_TABS.map((tab) => {
                      const key = tab.id;
                      const active = t.isAllTabs || t.assignedTabs.includes(key);
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => toggleTabForTeacher(t, key)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer flex items-center gap-1 ${
                            active
                              ? "bg-[#18181B] text-[#F3B833] border-[#18181B]"
                              : "bg-[#FAF7F0] text-[#6B5F4B] border-[#DDD5C4] hover:text-[#221C12]"
                          }`}
                        >
                          {active && <Check className="w-3 h-3" />}
                          <span>{tab.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface ReminderModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ReminderModal({ isOpen, onClose }: ReminderModalProps) {
  const [targets, setTargets] = useState<
    Array<{
      teacherId: string;
      name: string;
      email: string;
      departmentLabel: string;
      completedDepartmentLabel?: string;
      pendingDepartmentLabel?: string;
      tabBreakdown?: Array<{
        tabId: string;
        label: string;
        totalCount: number;
        completedCount: number;
        pendingCount: number;
        isComplete: boolean;
      }>;
      sectionNote?: string | null;
      pendingCount: number;
      totalCount: number;
    }>
  >([]);
  const [loadingTargets, setLoadingTargets] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [previewTeacherId, setPreviewTeacherId] = useState<string | undefined>(undefined);
  const [deadline, setDeadline] = useState("8 December");
  const [previewHtml, setPreviewHtml] = useState("");
  const [previewSubject, setPreviewSubject] = useState("");
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [sending, setSending] = useState(false);
  const [msg, setMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const loadPreview = async (teacherId?: string, dl?: string) => {
    setLoadingPreview(true);
    try {
      const res = await fetch("/api/talabat-profile/remarks-reminder/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ teacherId, deadlineText: dl || deadline }),
      });
      const data = await res.json();
      if (data.success) {
        setPreviewHtml(data.html || "");
        setPreviewSubject(data.subject || "");
      }
    } catch {
      // ignore
    } finally {
      setLoadingPreview(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setMsg(null);
    setLoadingTargets(true);
    fetch("/api/talabat-profile/remarks-reminder/targets", { credentials: "include" })
      .then((r) => r.json())
      .then((data) => {
        if (data.success && Array.isArray(data.targets)) {
          setTargets(data.targets);
          const pendingTargets = data.targets.filter((t: any) => t.pendingCount > 0);
          setSelectedIds(new Set(pendingTargets.map((t: any) => t.teacherId)));
          const initialPreview = pendingTargets[0] || data.targets[0];
          if (initialPreview) {
            setPreviewTeacherId(initialPreview.teacherId);
            loadPreview(initialPreview.teacherId, deadline);
          }
        }
      })
      .finally(() => setLoadingTargets(false));
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSend = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) {
      setMsg({ type: "error", text: "Select at least one faculty member." });
      return;
    }
    setSending(true);
    setMsg(null);
    try {
      const res = await fetch("/api/talabat-profile/remarks-reminder/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ teacherIds: ids, onlyWithPending: false, deadlineText: deadline }),
      });
      const data = await res.json();
      if (data.success) {
        setMsg({ type: "success", text: data.message || `Sent ${data.sent} reminder(s).` });
      } else {
        setMsg({ type: "error", text: data.error || "Failed to send reminders" });
      }
    } catch {
      setMsg({ type: "error", text: "Network error sending reminders" });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-hidden">
      <div className="relative w-full max-w-5xl max-h-[92vh] bg-white rounded-3xl shadow-2xl flex flex-col overflow-hidden border border-[#DDD5C4]">
        <div className="p-5 bg-[#18181B] text-white flex items-center justify-between border-b border-[#C59B27]/30 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#F3B833] text-[#18181B] flex items-center justify-center">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold">Email Preview &amp; Targeted Faculty Reminders</h3>
              <p className="text-xs text-[#DDD5C4]/80">Preview and dispatch reminders to designated Janabs</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-[#DDD5C4] hover:text-white rounded-xl hover:bg-white/10 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 bg-[#FAF7F0] grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 space-y-3">
            <div className="bg-white p-3.5 rounded-2xl border border-[#DDD5C4]/70">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#6B5F4B] mb-1">
                Deadline Label
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  className="flex-1 px-3 py-1.5 bg-[#FAF7F0] border border-[#DDD5C4] rounded-xl text-base sm:text-xs font-bold text-[#221C12]"
                />
                <button
                  type="button"
                  onClick={() => loadPreview(previewTeacherId || targets[0]?.teacherId, deadline)}
                  className="px-3 py-1.5 bg-[#18181B] text-[#F3B833] rounded-xl text-xs font-bold cursor-pointer"
                >
                  Refresh
                </button>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-[#DDD5C4]/70 p-3 space-y-2 max-h-[45vh] overflow-y-auto">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#6B5F4B]">
                Recipients ({selectedIds.size}/{targets.length})
              </div>
              {loadingTargets ? (
                <div className="py-8 text-center text-xs text-[#6B5F4B]">Loading targets...</div>
              ) : (
                targets.map((t) => (
                  <div
                    key={t.teacherId}
                    onClick={() => {
                      setPreviewTeacherId(t.teacherId);
                      loadPreview(t.teacherId, deadline);
                    }}
                    className={`flex items-start justify-between p-2.5 rounded-xl border cursor-pointer transition-colors ${
                      previewTeacherId === t.teacherId
                        ? "bg-[#FEF7E0]/60 border-[#C59B27]"
                        : "border-[#DDD5C4]/60 hover:bg-[#FAF7F0]"
                    }`}
                  >
                    <div className="min-w-0 pr-2 flex-1">
                      <div className="text-xs font-bold text-[#221C12] truncate">{t.name}</div>
                      {t.tabBreakdown && t.tabBreakdown.length > 0 ? (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {t.tabBreakdown.map((tb) => (
                            <span
                              key={tb.tabId}
                              className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-bold border ${
                                tb.isComplete
                                  ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                  : "bg-rose-50 text-rose-800 border-rose-200"
                              }`}
                            >
                              {tb.isComplete ? "✓ " : ""}
                              {tb.label} {tb.completedCount}/{tb.totalCount}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <div className="text-[11px] text-[#6B5F4B] truncate">
                          {t.pendingDepartmentLabel || t.departmentLabel} • {t.pendingCount}/{t.totalCount} pending
                        </div>
                      )}
                      {t.pendingCount === 0 && (
                        <div className="text-[10px] font-bold text-emerald-700 mt-1">
                          All assigned departments completed
                        </div>
                      )}
                    </div>
                    <input
                      type="checkbox"
                      checked={selectedIds.has(t.teacherId)}
                      disabled={t.pendingCount === 0}
                      onClick={(e) => e.stopPropagation()}
                      onChange={() => {
                        setSelectedIds((prev) => {
                          const next = new Set(prev);
                          if (next.has(t.teacherId)) next.delete(t.teacherId);
                          else next.add(t.teacherId);
                          return next;
                        });
                      }}
                      className="w-4 h-4 accent-[#C59B27] mt-0.5 shrink-0 disabled:opacity-40"
                    />
                  </div>
                ))
              )}
            </div>

            {msg && (
              <div
                className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 border ${
                  msg.type === "success"
                    ? "bg-[#FEF7E0] border-[#F3B833]/50 text-[#221C12]"
                    : "bg-rose-50 border-rose-200 text-rose-800"
                }`}
              >
                {msg.type === "success" ? <CheckCircle2 className="w-4 h-4 text-[#C59B27]" /> : <AlertCircle className="w-4 h-4" />}
                <span>{msg.text}</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleSend}
              disabled={sending}
              className="w-full py-2.5 bg-[#F3B833] hover:bg-[#C59B27] text-[#18181B] rounded-xl text-xs font-extrabold cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span>{sending ? "Dispatching..." : `Send Reminder to ${selectedIds.size} Selected`}</span>
            </button>
          </div>

          <div className="lg:col-span-7 bg-white rounded-2xl border border-[#DDD5C4]/70 overflow-hidden flex flex-col">
            <div className="p-3 bg-[#F4EFE5] border-b border-[#DDD5C4] text-xs font-bold text-[#221C12] truncate">
              Subject: {previewSubject || "Loading preview..."}
            </div>
            <div className="flex-1 overflow-y-auto p-3 max-h-[58vh]">
              {loadingPreview ? (
                <div className="py-12 text-center text-xs text-[#6B5F4B]">Generating email preview...</div>
              ) : (
                <div dangerouslySetInnerHTML={{ __html: previewHtml }} />
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
