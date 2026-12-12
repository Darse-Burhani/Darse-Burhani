"use client";

import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
  Award,
  Users,
  BarChart3,
  CheckCircle,
  Sparkles,
  ArrowRight,
  Heart,
  Brain,
  Shield,
  Clock,
  CalendarDays,
  BookOpen,
  BookMarked,
  Medal,
  GitBranch,
  User,
  Settings,
  Loader2,
  ChevronRight,
  ShieldCheck,
  ArrowRightLeft,
  Calendar,
  Tv,
  BellRing,
  Zap,
  Mail,
  LifeBuoy,
} from "lucide-react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { getInitials, timeAgo } from "@/lib/utils";
import { PremiumTalabatCard } from "@/components/student/PremiumTalabatCard";
import { useFatimiTheme } from "@/context/FatimiThemeContext";
import { usePortalAccess } from "@/context/PortalAccessContext";
import { getCachedData, setCachedData } from "@/lib/fast-cache";

const skillCategories = [
  { key: "criticalThinking", label: "Critical Thinking", icon: Brain },
  { key: "collaboration", label: "Collaboration", icon: Users },
  { key: "leadership", label: "Leadership", icon: Shield },
  { key: "resilience", label: "Resilience", icon: Heart },
];

const portalOptions = [
  { key: "timetable", label: "Class Timetable", href: "/talabat/timetable", icon: CalendarDays, description: "Official weekly class schedule & faculty", chip: "Academics" },
  { key: null, label: "Hijri Calendar", href: "/talabat/calendar", icon: Calendar, description: "Fatemi Dawat Hijri dates, Miqaats & Urus", chip: "Calendar" },
  { key: "attendance", label: "Attendance", href: "/talabat/attendance", icon: Clock, description: "Track your attendance & record logs", chip: "Record" },
  { key: "leave", label: "Leave Requests", href: "/talabat/leave-request", icon: Calendar, description: "Submit applications & track approval status", chip: "Leave" },
  { key: "profile1447", label: "Yearly Profile (1447 H)", href: "/talabat/profile-1447", icon: Sparkles, description: "Darajah 4 profile, photos & faculty remarks", chip: "Report" },
  { key: "library", label: "Library", href: "/talabat/library", icon: BookOpen, description: "Explore every rack, shelf & book", chip: "Books" },
  { key: "tilawatDua", label: "Tilawat Dua", href: "/talabat/tilawat-dua", icon: BookOpen, description: "Daily recitation & classroom projector display", chip: "Daily" },
  { key: null, label: "IT Support & Email", href: "/talabat/support", icon: Mail, description: "Send & receive support tickets, campus mail", chip: "Helpdesk" },
  { key: "badges", label: "Badges", href: "/talabat/badges", icon: Medal, description: "Collect achievements & milestones", chip: "Awards" },
  { key: "skillTree", label: "Skill Tree", href: "/talabat/skill-tree", icon: GitBranch, description: "Track 4C attribute development", chip: "Growth" },
  { key: "profile", label: "Profile", href: "/talabat/profile", icon: User, description: "Manage your personal information", chip: "Profile" },
  { key: null, label: "Settings", href: "/talabat/settings", icon: Settings, description: "Security & account preferences", chip: "Account" },
];

export default function TalabatDashboard() {
  const { theme } = useFatimiTheme();
  const { isModuleVisible } = usePortalAccess();
  const cachedTalabat = getCachedData<any>("talabat_dashboard");
  const [data, setData] = useState<any>(cachedTalabat || null);
  const [timetableData, setTimetableData] = useState<any>(() => getCachedData<any>("talabat_timetable") || null);
  const [todayDua, setTodayDua] = useState<any>(null);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const [loading, setLoading] = useState(!cachedTalabat);

  const fetchNotifs = () => {
    fetch("/api/notifications")
      .then((r) => r.json())
      .then((res) => {
        if (res.success && res.data?.notifications) {
          setNotifications(res.data.notifications.slice(0, 4));
          setUnreadNotifCount(res.data.unreadCount || 0);
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    fetch("/api/talabat/dashboard")
      .then((r) => r.json())
      .then((res) => {
        if (res.success) {
          setData(res.data);
          setCachedData("talabat_dashboard", res.data);
        }
        setLoading(false);
      })
      .catch(() => setLoading(false));

    fetch("/api/talabat/timetable")
      .then((r) => r.json())
      .then((res) => {
        if (res.success && res.data) {
          setTimetableData(res.data);
          setCachedData("talabat_timetable", res.data);
        }
      })
      .catch(() => {});

    fetch("/api/tilawat-dua/today")
      .then((r) => r.json())
      .then((res) => {
        if (res.success && res.data) {
          setTodayDua(res.data);
        }
      })
      .catch(() => {});

    // Fetch in-portal notifications feed
    fetchNotifs();
    const interval = setInterval(() => {
      if (!document.hidden) fetchNotifs();
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const today = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });

  const fadeUp = {
    initial: { opacity: 0, y: 16 },
    animate: { opacity: 1, y: 0 },
  };

  const visibleOptions = portalOptions.filter((o) => !o.key || isModuleVisible(o.key, "STUDENT"));
  const can = (key: string) => isModuleVisible(key, "STUDENT");

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {loading ? (
        <div className="space-y-6">
          <div className="flex items-center gap-4 animate-pulse">
            <div className="w-16 h-16 rounded-2xl bg-gray-200" />
            <div className="space-y-2">
              <div className="w-48 h-6 bg-gray-200 rounded-xl" />
              <div className="w-32 h-4 bg-gray-200 rounded-xl" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="animate-pulse rounded-2xl bg-white border border-gray-100 p-6 h-36" />
            ))}
          </div>
        </div>
      ) : data ? (
        <>
          {/* ═══════════ Welcome Header Banner ═══════════ */}
          <motion.div {...fadeUp} transition={{ duration: 0.45, ease: "easeOut" }}>
            <div className="p-1 sm:p-1.5 rounded-3xl bg-gradient-to-br from-amber-400/35 via-stone-800/25 to-amber-400/20 ring-1 ring-amber-400/30 shadow-xl">
              <div
                className="relative overflow-hidden rounded-2xl p-6 sm:p-8 text-white border border-amber-400/20"
                style={{
                  background: "linear-gradient(135deg, #0d0d0d 0%, #151515 50%, #1c1813 100%)",
                  boxShadow: "inset 0 1px 1px rgba(255, 255, 255, 0.25), 0 20px 45px -12px rgba(0, 0, 0, 0.6)",
                }}
              >
                {/* Subtle top hairline */}
                <div
                  className="absolute top-0 left-0 right-0 h-[2px]"
                  style={{ background: `linear-gradient(90deg, transparent, ${theme.goldAccent}, transparent)` }}
                />

                <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                  <div className="flex items-center gap-5">
                    <div className="relative shrink-0">
                      <Avatar className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border-2 shadow-lg" style={{ borderColor: theme.swatch.gold }}>
                        {data.avatarUrl && (
                          <AvatarImage
                            src={data.avatarUrl}
                            alt={`${data.firstName} ${data.lastName}`}
                            loading="lazy"
                            decoding="async"
                          />
                        )}
                        <AvatarFallback
                          className="text-xl sm:text-2xl font-bold rounded-2xl bg-emerald-900 text-amber-300"
                        >
                          {getInitials(data.firstName, data.lastName)}
                        </AvatarFallback>
                      </Avatar>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-semibold text-amber-200 bg-emerald-950/70 px-3 py-1 rounded-full border border-amber-400/30">
                          {today}
                        </span>
                        <span className="text-xs text-emerald-100 font-medium">Talabat Student Portal</span>
                      </div>

                      <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                        {greeting}, {data.firstName}!
                      </h1>

                      <p className="text-xs sm:text-sm text-emerald-100 font-medium flex items-center gap-2 flex-wrap">
                        <span>Grade {data.grade}{data.section}</span>
                        <span className="text-amber-300">&bull;</span>
                        <span>Darse Burhani Academic Session</span>
                      </p>
                    </div>
                  </div>
                </div>

                <div
                  className="absolute bottom-0 left-0 right-0 h-[2px]"
                  style={{ background: `linear-gradient(90deg, transparent, ${theme.swatch.gold}, transparent)` }}
                />
              </div>
            </div>
          </motion.div>

          {/* ═══════════ Student Academic Identity Card ═══════════ */}
          <PremiumTalabatCard data={data} />

          {/* ═══════════ Daily Tilawat Dua Hero Banner ═══════════ */}
          {todayDua && (
            <motion.div {...fadeUp} transition={{ duration: 0.45, delay: 0.03, ease: "easeOut" }}>
              <div className="p-1 rounded-3xl bg-amber-500/10 ring-1 ring-amber-500/20 overflow-hidden shadow-sm">
                <div className="p-5 sm:p-6 bg-gradient-to-r from-slate-900 via-slate-800 to-amber-950/70 text-white rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4 border border-amber-500/20">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-amber-500 text-slate-950 flex items-center justify-center shrink-0 shadow-lg shadow-amber-500/20">
                      <BookOpen className="w-6 h-6" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <Badge className="bg-amber-400 text-slate-950 text-[10px] font-black uppercase">
                          Today's Tilawat Dua
                        </Badge>
                        <span className="text-xs text-amber-200/80 font-mono">Spiritual Recitation</span>
                      </div>
                      <h3 className="text-lg font-extrabold text-white mt-0.5">{todayDua.title}</h3>
                      {todayDua.description && (
                        <p className="text-xs text-slate-300 line-clamp-1">{todayDua.description}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 self-start md:self-center shrink-0">
                    <Link
                      href="/tilawat-dua/projector"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-md shadow-amber-500/20 transition active:scale-95"
                    >
                      <Tv className="w-3.5 h-3.5" />
                      <span>Projector View</span>
                    </Link>
                    <Link
                      href="/talabat/tilawat-dua"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/20 text-white border border-white/20 transition"
                    >
                      <span>Read Dua</span>
                      <ChevronRight className="w-4 h-4" />
                    </Link>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* ═══════════ Today's Timetable & Masool al-Fasl Widget ═══════════ */}
          {timetableData && (
            <motion.div {...fadeUp} transition={{ duration: 0.45, delay: 0.05, ease: "easeOut" }}>
              <div className="p-1 rounded-3xl bg-amber-950/5 ring-1 ring-black/[0.06] overflow-hidden shadow-xs">
                <div
                  className="p-5 sm:p-6 text-white rounded-[calc(1.5rem-2px)] bg-stone-950 border border-stone-800 flex flex-col md:flex-row md:items-center justify-between gap-5 relative overflow-hidden"
                >
                  <div className="absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-amber-400 to-transparent opacity-80" />
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-amber-400 to-yellow-500 text-stone-950 flex items-center justify-center shrink-0 shadow-md">
                      <CalendarDays className="w-6 h-6 text-stone-950" strokeWidth={1.75} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <Badge className="bg-amber-400 text-stone-950 text-[10px] font-black uppercase shadow-2xs">
                          Class {timetableData.class?.name}
                        </Badge>
                        <span className="text-xs text-amber-300 font-mono font-bold">1448 H Academic Matrix</span>
                      </div>
                      <h3 className="text-lg font-extrabold text-white mt-1 font-display">
                        {timetableData.masool ? `Class Teacher: ${timetableData.masool.name}` : "Official Class Schedule"}
                      </h3>
                      {timetableData.masool?.its && (
                        <p className="text-xs text-stone-200 font-medium">
                          Masool al-Fasl (ITS: {timetableData.masool.its})
                        </p>
                      )}
                    </div>
                  </div>

                  <Link
                    href="/talabat/timetable"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-stone-900 hover:bg-stone-800 text-white border border-stone-700 transition-all self-start md:self-center font-bold active:scale-[0.98]"
                  >
                    <span>View Full Timetable</span>
                    <ChevronRight className="w-4 h-4 text-amber-300" strokeWidth={1.75} />
                  </Link>
                </div>

                {/* Today's Period Preview Strip */}
                {timetableData.todaySlots && timetableData.todaySlots.length > 0 && (
                  <div className="p-4 bg-slate-50/60 border-t border-slate-100">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-black uppercase tracking-wider text-slate-700">
                        Today&apos;s Periods ({timetableData.todaySlots.length} sessions)
                      </span>
                      <span className="text-xs text-slate-700 font-semibold">Term I • 1448 H</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
                      {timetableData.todaySlots.map((s: any) => (
                        <div
                          key={s.id}
                          className="p-2.5 rounded-xl border border-slate-200/90 bg-white shadow-2xs text-xs"
                        >
                          <div className="flex items-center justify-between text-[11px] font-mono text-slate-600 font-semibold">
                            <span className="font-bold text-slate-700">P{s.period}</span>
                            <span>{s.startTime}</span>
                          </div>
                          <div className="font-black text-slate-900 truncate mt-0.5">{s.subject}</div>
                          <div className="text-xs text-emerald-950 font-bold truncate mt-0.5">
                            {s.badal ? (
                              <span className="text-amber-800 font-bold flex items-center gap-1">
                                <ArrowRightLeft className="w-2.5 h-2.5 shrink-0" />
                                {s.badal.badalTeacherName}
                              </span>
                            ) : (
                              s.teacherName
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* ═══════════ In-Portal Notices & Recent Activity Feed ═══════════ */}
          <motion.div {...fadeUp} transition={{ duration: 0.45, delay: 0.08, ease: "easeOut" }}>
            <div className="p-1 rounded-3xl bg-slate-900/5 ring-1 ring-slate-900/10 shadow-xs">
              <div className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-700 border border-amber-400/30 flex items-center justify-center">
                      <BellRing className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-900 text-sm sm:text-base flex items-center gap-2">
                        <span>Live Notices, Attendance & Remarks Feed</span>
                        {unreadNotifCount > 0 && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-700 text-white font-black">
                            {unreadNotifCount} unread
                          </span>
                        )}
                      </h3>
                      <p className="text-xs text-slate-500">
                        Real-time delivery of campus biometric scans, leave decisions, and faculty evaluations
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 self-start sm:self-center">
                    <Link
                      href="/talabat/support"
                      className="text-xs font-bold text-emerald-700 hover:text-emerald-800 flex items-center gap-1"
                    >
                      <LifeBuoy className="w-3.5 h-3.5" />
                      <span>IT Support</span>
                    </Link>
                    <span className="text-slate-300">|</span>
                    <Link
                      href="/talabat/attendance"
                      className="text-xs font-bold text-amber-700 hover:text-amber-800 flex items-center gap-1"
                    >
                      <span>Attendance History</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>

                {notifications.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-400">
                    No recent notices. Everything is up to date!
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {notifications.map((notif: any) => {
                      const isAtt = notif.type === "ATTENDANCE" || notif.title?.includes("Attendance");
                      const isLeave = notif.type === "LEAVE" || notif.title?.includes("Leave");
                      const isRemarks =
                        notif.type === "REMARKS" ||
                        notif.title?.includes("Remarks") ||
                        notif.title?.includes("Evaluation") ||
                        notif.title?.includes("Profile");

                      const iconBg = isAtt
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : isLeave
                        ? "bg-amber-50 text-amber-700 border-amber-200"
                        : isRemarks
                        ? "bg-purple-50 text-purple-700 border-purple-200"
                        : "bg-slate-50 text-slate-700 border-slate-200";

                      const targetLink =
                        notif.link ||
                        (isAtt
                          ? "/talabat/attendance"
                          : isLeave
                          ? "/talabat/leave-request"
                          : isRemarks
                          ? "/talabat/profile-1447"
                          : "/talabat/profile");

                      return (
                        <Link
                          key={notif.id}
                          href={targetLink}
                          className="group p-3.5 rounded-xl border border-slate-200/80 bg-slate-50/50 hover:bg-white hover:border-amber-300 hover:shadow-xs transition-all flex items-start gap-3"
                        >
                          <div className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${iconBg}`}>
                            {isAtt ? (
                              <Zap className="w-4 h-4" />
                            ) : isLeave ? (
                              <CalendarDays className="w-4 h-4" />
                            ) : isRemarks ? (
                              <Sparkles className="w-4 h-4" />
                            ) : (
                              <Clock className="w-4 h-4" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-1 mb-0.5">
                              <h4 className="text-xs font-bold text-slate-900 group-hover:text-amber-900 truncate">
                                {notif.title}
                              </h4>
                              <span className="text-xs text-slate-600 shrink-0 font-mono font-semibold">
                                {timeAgo(notif.createdAt)}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-600 line-clamp-2 leading-relaxed">
                              {notif.body}
                            </p>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </motion.div>

          {/* ═══════════ Portal Options Hub ═══════════ */}
          <motion.div {...fadeUp} transition={{ duration: 0.45, delay: 0.1, ease: "easeOut" }} className="space-y-4">
            <div className="flex items-center gap-3">
              <div
                className="h-6 w-1 rounded-full bg-emerald-700"
              />
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-gray-900">Explore the Talabat Portal</h2>
                <p className="text-xs sm:text-sm text-gray-600">Curricula, achievements, library, and attendance tools</p>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {visibleOptions.map((option, i) => (
                <motion.div
                  key={option.href}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: 0.1 + i * 0.03, ease: "easeOut" }}
                >
                  <div className="p-1 rounded-2xl bg-amber-950/5 ring-1 ring-black/[0.06] h-full transition-all duration-300 hover:ring-amber-400/50 hover:shadow-lg hover:-translate-y-0.5">
                    <Link
                      href={option.href}
                      className="group relative flex flex-col h-full bg-white rounded-[calc(1rem-2px)] p-5 overflow-hidden transition-all duration-200 justify-between shadow-[inset_0_1px_1px_rgba(255,255,255,0.85)] border border-amber-100/60"
                    >
                      <div>
                        <div className="flex items-center justify-between mb-3.5">
                          <div className="w-9 h-9 rounded-xl shadow-xs transition-transform duration-200 group-hover:scale-105 bg-amber-400/10 text-amber-700 ring-1 ring-amber-400/25 flex items-center justify-center">
                            <option.icon className="w-4 h-4" strokeWidth={1.75} />
                          </div>
                          <Badge variant="outline" className="text-[10px] font-bold border-amber-300/80 bg-amber-50 text-amber-950">
                            {option.chip}
                          </Badge>
                        </div>
                        <p className="font-bold text-sm text-gray-900 group-hover:text-amber-900 transition-colors">
                          {option.label}
                        </p>
                        <p className="text-xs text-gray-600 mt-1 leading-relaxed">{option.description}</p>
                      </div>

                      <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between text-xs font-bold text-amber-800 group-hover:text-amber-950 transition-colors">
                        <span>Launch</span>
                        <div className="w-5 h-5 rounded-full bg-slate-100 group-hover:bg-amber-100 flex items-center justify-center transition-colors">
                          <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" strokeWidth={1.75} />
                        </div>
                      </div>
                    </Link>
                  </div>
                </motion.div>
              ))}
            </div>
          </motion.div>

          {/* ═══════════ Content Grid (Badges & 4C Skill Tree) ═══════════ */}
          <div className="grid lg:grid-cols-3 gap-6">
            {/* Left column: Recent Badges */}
            <div className="space-y-6">
              {can("badges") && (
                <motion.div {...fadeUp} transition={{ duration: 0.4, delay: 0.15, ease: "easeOut" }}>
                  <div className="p-1 sm:p-1.5 rounded-3xl bg-emerald-950/5 ring-1 ring-emerald-900/15">
                    <Card
                      className="rounded-2xl border-0 bg-white overflow-hidden shadow-none"
                    >
                      <div
                        className="h-1 w-full"
                        style={{
                          background: `linear-gradient(90deg, ${theme.swatch.primary}, ${theme.swatch.gold}, ${theme.swatch.primary})`,
                        }}
                      />
                      <CardHeader className="pb-3 px-6 pt-6">
                        <CardTitle className="flex items-center gap-2 text-base font-bold text-gray-900">
                          <Award className="w-5 h-5 text-amber-600" /> Recent Badges
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="px-6 pb-6">
                        {data.recentBadges && data.recentBadges.length > 0 ? (
                          <div className="space-y-3">
                            {data.recentBadges.map((badge: any) => (
                              <div
                                key={badge.name}
                                className="flex items-center justify-between p-3.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50/80 transition-colors"
                              >
                                <div className="flex items-center gap-3">
                                  <div
                                    className="w-10 h-10 rounded-xl flex items-center justify-center text-base shadow-xs"
                                    style={{
                                      background: badge.earned ? `linear-gradient(135deg, ${theme.swatch.primary}, ${theme.swatch.secondary})` : "#f3f4f6",
                                      color: badge.earned ? "#ffffff" : "#9ca3af",
                                    }}
                                  >
                                    <Sparkles className="w-5 h-5" />
                                  </div>
                                  <div>
                                    <p className="text-sm font-bold text-gray-900">{badge.name}</p>
                                    <p className="text-xs text-gray-600 font-medium">{badge.category || "Academic"}</p>
                                  </div>
                                </div>
                                {badge.earned ? (
                                  <CheckCircle className="w-5 h-5 text-emerald-600" />
                                ) : (
                                  <span className="text-xs font-bold text-gray-600">{badge.progress || 0}%</span>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-center text-gray-600 py-4 text-xs font-medium">No badges recorded yet</p>
                        )}
                        <Link href="/talabat/badges" className="block w-full mt-4">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="w-full font-bold group rounded-xl text-emerald-950 hover:bg-emerald-50 border border-emerald-300"
                          >
                            View All Badges <ArrowRight className="w-4 h-4 ml-1 transition-transform group-hover:translate-x-0.5" />
                          </Button>
                        </Link>
                      </CardContent>
                    </Card>
                  </div>
                </motion.div>
              )}
            </div>

            {/* Right column: 4C Skill Tree */}
            <div className="lg:col-span-2 space-y-6">
              {can("skillTree") && (
                <motion.div {...fadeUp} transition={{ duration: 0.4, delay: 0.2, ease: "easeOut" }}>
                  <div className="p-1 sm:p-1.5 rounded-3xl bg-emerald-950/5 ring-1 ring-emerald-900/15">
                    <Card
                      className="rounded-2xl border-0 bg-white overflow-hidden shadow-none"
                    >
                      <div
                        className="h-1 w-full"
                        style={{
                          background: `linear-gradient(90deg, ${theme.swatch.primary}, ${theme.swatch.gold}, ${theme.swatch.primary})`,
                        }}
                      />
                      <CardHeader className="flex flex-row items-center justify-between pb-3 px-6 pt-6">
                        <CardTitle className="flex items-center gap-2 text-base font-bold text-gray-900">
                          <BarChart3 className="w-5 h-5 text-emerald-700" /> 4C Attribute Skill Development
                        </CardTitle>
                        <Link href="/talabat/skill-tree">
                          <Button variant="ghost" size="sm" className="font-bold rounded-xl text-xs text-emerald-950 hover:bg-emerald-50 border border-emerald-300">
                            Details <ArrowRight className="w-4 h-4 ml-1" />
                          </Button>
                        </Link>
                      </CardHeader>
                      <CardContent className="px-6 pb-6">
                        <div className="grid sm:grid-cols-2 gap-4">
                          {skillCategories.map((skill) => {
                            const value = data.skillTree ? data.skillTree[skill.key] || 0 : 0;
                            return (
                              <div
                                key={skill.key}
                                className="p-4 rounded-xl border border-gray-200 bg-gray-50/50 hover:bg-white transition-all"
                              >
                                <div className="flex items-center justify-between mb-3">
                                  <div className="flex items-center gap-2.5">
                                    <div
                                      className="p-2 rounded-lg bg-emerald-100/70 text-emerald-800"
                                    >
                                      <skill.icon className="w-4 h-4" />
                                    </div>
                                    <span className="text-xs font-bold text-gray-900">{skill.label}</span>
                                  </div>
                                  <span className="text-xs font-black text-gray-900 tabular-nums">{value}%</span>
                                </div>
                                <div className="w-full bg-gray-200 rounded-full h-2.5 overflow-hidden">
                                  <motion.div
                                    initial={{ width: 0 }}
                                    animate={{ width: `${value}%` }}
                                    transition={{ duration: 0.9, delay: 0.2, ease: "easeOut" }}
                                    className="h-2.5 rounded-full bg-emerald-700"
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </CardContent>
                    </Card>
                  </div>
                </motion.div>
              )}
            </div>
          </div>
        </>
      ) : (
        <Card className="rounded-2xl border border-gray-200 bg-white">
          <CardContent className="p-12 text-center">
            <Loader2 className="w-10 h-10 text-gray-400 mx-auto mb-3 animate-spin" />
            <p className="text-gray-600 font-medium">Failed to load dashboard</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
