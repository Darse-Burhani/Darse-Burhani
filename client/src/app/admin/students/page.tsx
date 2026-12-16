"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { motion } from "framer-motion";
import { Users, Search, Loader2, Trash2, GraduationCap, Phone, Mail, MapPin, Droplet, CalendarDays, BookMarked, Pencil, Save, User, Power, Camera, Sparkles, BookOpen, Award, Heart, UserCheck, KeyRound, Cake, Printer, FileDown, FileSpreadsheet, X, AlertCircle } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AdminHubTabs } from "@/components/admin/AdminHubTabs";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Modal, ModalContent, ModalHeader, ModalTitle, ModalDescription, ModalFooter, ModalClose } from "@/components/ui/modal";
import { getInitials } from "@/lib/utils";
import { TalabatProfileDocument, TalabatProfileData } from "@/components/talabat/TalabatProfileDocument";
import { TalabatProfileEditModal } from "@/components/admin/TalabatProfileEditModal";

interface StudentRecord {
  id: string;
  userId: string;
  firstName: string;
  lastName: string;
  email: string;
  isActive: boolean;
  avatarUrl: string | null;
  studentId: string;
  its: string | null;
  trNo: string | null;
  grade: string;
  section: string;
  status: string | null;
  bloodGroup: string | null;
  dobGregorian: string | null;
  dobHijri: string | null;
  hafizYear: string | null;
  motherName: string | null;
  fatherName: string | null;
  fatherOccupation: string | null;
  age: number | null;
  fatherEmail: string | null;
  motherEmail: string | null;
  parentLinks?: Array<{
    id: string;
    relationship: string;
    parentId: string;
    userId: string;
    name: string;
    email: string;
    phone: string | null;
  }>;
  fatherPhone: string | null;
  motherPhone: string | null;
  fatherPhotoUrl?: string | null;
  motherPhotoUrl?: string | null;
  admissionYear: string | null;
  currentYear: string | null;
  darsId: string | null;
  externalSchooling: string | null;
  watan: string | null;
  residentCity: string | null;
  address: string | null;
  mobileNumber: string | null;
  currentPoints: number;
  totalPoints: number;
  tier: string;
  streakDays: number;
  walletBalance?: number;
  biometricHash?: string | null;
  reallyGoodAt?: string | null;
  loveToStudy?: string | null;
  loveForFun?: string | null;
  counts: { pointLogs: number; attendanceRecords: number };
}

const tierColors: Record<string, string> = {
  BRONZE: "bg-amber-100 text-amber-700",
  SILVER: "bg-gray-100 text-gray-600",
  GOLD: "bg-yellow-100 text-yellow-700",
  PLATINUM: "bg-indigo-100 text-indigo-700",
  DIAMOND: "bg-cyan-100 text-cyan-700",
};

// Module-scoped in-memory cache for instant zero-latency page loading
let _cachedAdminStudents: StudentRecord[] | null = null;

export default function AdminStudentsPage() {
  const pathname = usePathname();
  const basePrefix = pathname?.startsWith("/teacher") ? "/teacher" : "/admin";
  const [students, setStudents] = useState<StudentRecord[]>(() => _cachedAdminStudents || []);
  const [loading, setLoading] = useState(() => !_cachedAdminStudents || _cachedAdminStudents.length === 0);
  const [search, setSearch] = useState("");
  const [gradeFilter, setGradeFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "HAFIZ" | "SANAH">("ALL");
  const [deleting, setDeleting] = useState<StudentRecord | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [editing, setEditing] = useState<StudentRecord | null>(null);

  const [printStudent, setPrintStudent] = useState<StudentRecord | null>(null);
  const [printDocData, setPrintDocData] = useState<TalabatProfileData | null>(null);
  const [printLoading, setPrintLoading] = useState(false);

  const downloadExcelProfile = async (studentId?: string) => {
    try {
      const params = new URLSearchParams();
      if (studentId) {
        params.set("studentId", studentId);
      } else if (gradeFilter !== "ALL") {
        params.set("grade", gradeFilter);
      }
      const res = await fetch(`/api/admin/students/export-excel?${params.toString()}`, {
        credentials: "include",
      });
      if (!res.ok) throw new Error("Export failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = studentId
        ? `Talabat_Profile_${studentId}.xlsx`
        : gradeFilter !== "ALL"
          ? `Talabat_Profiles_Darajah_${gradeFilter}.xlsx`
          : "Talabat_Profiles_All.xlsx";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      alert("Failed to download Excel file.");
    }
  };

  const openPrintProfile = async (s: StudentRecord) => {
    setPrintStudent(s);
    setPrintLoading(true);
    try {
      const res = await fetch(`/api/talabat-profile/view/${s.id || s.userId || s.studentId}`);
      const data = await res.json();
      if (data.success && data.profile) {
        const info = data.studentInfo || {};
        setPrintDocData({
          ...data.profile,
          name: data.profile.name || `${s.firstName} ${s.lastName}`.trim(),
          itsNo: data.profile.itsNo || s.its || s.studentId,
          studentPhotoUrl: data.profile.studentPhotoUrl || s.avatarUrl,
          fatherName: data.profile.fatherName || s.fatherName,
          fatherOccupation: data.profile.fatherOccupation || s.fatherOccupation,
          fatherPhotoUrl: data.profile.fatherPhotoUrl || s.fatherPhotoUrl,
          motherName: data.profile.motherName || s.motherName,
          motherOccupation: data.profile.motherOccupation,
          motherPhotoUrl: data.profile.motherPhotoUrl || s.motherPhotoUrl,
          standard: data.profile.standard || info.standard || `Grade ${s.grade}${s.section ? ` (${s.section})` : ""}`,
          grade: data.profile.grade || s.grade,
          section: data.profile.section || s.section,
          studentStatus: data.profile.studentStatus || s.status || (s.hafizYear ? "Hafiz" : "Sanah"),
          admissionYear: data.profile.admissionYear || s.admissionYear || "1444 H",
          currentYear: data.profile.currentYear || s.currentYear || "1447 H",
          age: data.profile.age || s.age,
          watan: data.profile.vatan || data.profile.watan || s.watan,
          residentCity: data.profile.jamaat || data.profile.residentCity || s.residentCity,
          address: data.profile.address || s.address,
          mobileNumber: data.profile.mobileNumber || s.mobileNumber,
          email: data.profile.email || s.email,
          externalSchooling: data.profile.externalSchooling || s.externalSchooling,
          reallyGoodAt: data.profile.reallyGoodAt,
          loveToStudy: data.profile.loveToStudy,
          loveForFun: data.profile.loveForFun,
          knowingMyself: data.knowingMyself || null,
        });
      } else {
        setPrintDocData({
          name: `${s.firstName} ${s.lastName}`.trim(),
          itsNo: s.its || s.studentId,
          studentPhotoUrl: s.avatarUrl,
          fatherName: s.fatherName,
          fatherOccupation: s.fatherOccupation,
          fatherPhotoUrl: s.fatherPhotoUrl,
          motherName: s.motherName,
          motherPhotoUrl: s.motherPhotoUrl,
          standard: `Grade ${s.grade}${s.section ? ` (${s.section})` : ""}`,
          grade: s.grade,
          section: s.section,
          studentStatus: s.status || (s.hafizYear ? "Hafiz" : "Sanah"),
          admissionYear: s.admissionYear || "1444 H",
          currentYear: s.currentYear || "1447 H",
          age: s.age,
          watan: s.watan,
          residentCity: s.residentCity,
          address: s.address,
          mobileNumber: s.mobileNumber,
          email: s.email,
          externalSchooling: s.externalSchooling || "Regular Darse Burhani",
        });
      }
    } catch {
      setPrintDocData({
        name: `${s.firstName} ${s.lastName}`.trim(),
        itsNo: s.its || s.studentId,
        studentPhotoUrl: s.avatarUrl,
        fatherName: s.fatherName,
        fatherOccupation: s.fatherOccupation,
        fatherPhotoUrl: s.fatherPhotoUrl,
        motherName: s.motherName,
        motherPhotoUrl: s.motherPhotoUrl,
        standard: `Grade ${s.grade}${s.section ? ` (${s.section})` : ""}`,
        grade: s.grade,
        section: s.section,
        studentStatus: s.status || (s.hafizYear ? "Hafiz" : "Sanah"),
        admissionYear: s.admissionYear || "1444 H",
        currentYear: s.currentYear || "1447 H",
        age: s.age,
        watan: s.watan,
        residentCity: s.residentCity,
        address: s.address,
        mobileNumber: s.mobileNumber,
        email: s.email,
        externalSchooling: s.externalSchooling || "Regular Darse Burhani",
      });
    } finally {
      setPrintLoading(false);
    }
  };

  const openEdit = (s: StudentRecord) => {
    setEditing(s);
  };

  const handleToggleActive = async (s: StudentRecord) => {
    try {
      const res = await fetch(`/api/admin/students/${s.userId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !s.isActive }),
      });
      const json = await res.json();
      if (json.success) {
        setStudents((prev) => {
          const next = prev.map((x) => (x.id === s.id ? { ...x, isActive: !s.isActive } : x));
          _cachedAdminStudents = next;
          return next;
        });
      } else {
        alert(json.error || "Failed to update status");
      }
    } catch {
      alert("Failed to update status");
    }
  };

  const loadStudents = async () => {
    try {
      const res = await fetch("/api/admin/students");
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        _cachedAdminStudents = json.data;
        setStudents(json.data);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStudents();
  }, []);

  const grades = useMemo(() => {
    const set = new Set(students.map((s) => `${s.grade}${s.section}`));
    return Array.from(set).sort();
  }, [students]);

  const hafizCount = useMemo(() => students.filter((s) => s.status === "HAFIZ").length, [students]);
  const sanahCount = useMemo(() => students.filter((s) => s.status !== "HAFIZ").length, [students]);

  const filtered = students.filter((s) => {
    const q = search.toLowerCase();
    const matchSearch =
      `${s.firstName} ${s.lastName} ${s.its || ""} ${s.trNo || ""} ${s.studentId} ${s.watan || ""}`
        .toLowerCase()
        .includes(q);
    const matchGrade = gradeFilter === "ALL" || `${s.grade}${s.section}` === gradeFilter;
    const matchStatus =
      statusFilter === "ALL" ||
      (statusFilter === "HAFIZ" && s.status === "HAFIZ") ||
      (statusFilter === "SANAH" && s.status !== "HAFIZ");
    return matchSearch && matchGrade && matchStatus;
  });

  const handleDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      const targetId = deleting.userId || deleting.id;
      const res = await fetch(`/api/admin/students/${encodeURIComponent(targetId)}`, { method: "DELETE" });
      const json = await res.json();
      if (json.success) {
        setStudents((prev) => prev.filter((s) => s.id !== deleting.id));
        setDeleting(null);
      } else {
        alert(json.error || "Failed to delete student");
      }
    } catch {
      alert("Failed to delete student");
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* ── People & Directory Hub Navigation Tabs ── */}
      <AdminHubTabs
        hubTitle="People & Directory"
        hubDescription="Manage user accounts, student profiles, parent directory, and portal permissions."
        tabs={[
          { label: "All Accounts", href: "/admin/users", icon: Users },
          { label: "User Passwords Vault", href: "/admin/passwords", icon: KeyRound },
          { label: "Talabat (Students)", href: "/admin/students", icon: GraduationCap },
          { label: "Waras Mubarak", href: "/admin/waras-mubarak", icon: Cake },
          { label: "Parents Directory", href: "/admin/parents", icon: Heart },
          { label: "Portal Roles & Permissions", href: "/admin/portal-assignments", icon: UserCheck },
        ]}
      />

      {/* Header Banner */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
        <div className="fatimi-header-banner">
          <div className="absolute top-0 left-0 w-32 h-32 opacity-10">
            <svg viewBox="0 0 100 100" className="w-full h-full">
              <path d="M50 5L95 50L50 95L5 50Z" fill="none" stroke="#d4af37" strokeWidth="1" />
              <circle cx="50" cy="50" r="25" fill="none" stroke="#d4af37" strokeWidth="0.5" />
            </svg>
          </div>
          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl flex items-center justify-center fatimi-gold-accent">
                <Users className="w-7 h-7 text-white" />
              </div>
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-white" style={{ letterSpacing: "-0.02em" }}>Talabat</h1>
                <p className="text-emerald-100 text-sm mt-1">{students.length} total talabat enrolled</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link href={`${basePrefix}/waras-mubarak`}>
                <Button size="sm" className="bg-[#a91d22] hover:bg-[#8e171b] text-white font-bold text-xs shadow-md">
                  <Cake className="w-4 h-4 mr-1.5" /> Waras Mubarak Hub
                </Button>
              </Link>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-400/25 text-amber-100 border border-amber-300/40 shadow-sm backdrop-blur-sm">
                <Sparkles className="w-3.5 h-3.5 text-yellow-300" />
                {hafizCount} Hafiz
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-400/20 text-emerald-100 border border-emerald-300/30 shadow-sm backdrop-blur-sm">
                <BookOpen className="w-3.5 h-3.5 text-emerald-200" />
                {sanahCount} Sanah
              </span>
              <Badge className="bg-white/10 text-white border-white/20">{filtered.length} shown</Badge>
            </div>
          </div>
          <div className="absolute bottom-0 left-0 right-0 h-1" style={{ background: "linear-gradient(90deg, transparent, #d4af37, transparent)" }} />
        </div>
      </motion.div>

      {/* Search & Filters */}
      <div className="flex flex-col md:flex-row md:items-center gap-3 mb-6">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#b8541e]/50" />
          <input
            type="text"
            id="student-search"
            name="student-search"
            placeholder="Search by name, ITS, TR No., watan..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 rounded-lg border border-emerald-200/60 bg-white text-sm focus:border-[#d4af37]/60 focus:ring-2 focus:ring-[#d4af37]/20 outline-none transition-all shadow-sm"
          />
        </div>

        {/* Status Filter Toggle */}
        <div className="flex items-center gap-1.5 bg-emerald-50/70 p-1 rounded-xl border border-emerald-100 shrink-0">
          <button
            type="button"
            onClick={() => setStatusFilter("ALL")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${statusFilter === "ALL"
              ? "bg-white text-gray-900 shadow-sm border border-emerald-200/60"
              : "text-gray-600 hover:text-gray-900"
              }`}
          >
            All ({students.length})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter("HAFIZ")}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${statusFilter === "HAFIZ"
              ? "bg-gradient-to-r from-amber-500 via-yellow-500 to-amber-600 text-white shadow-sm shadow-amber-300/40 border border-amber-300"
              : "text-amber-800 hover:bg-amber-100/50"
              }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Hafiz ({hafizCount})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter("SANAH")}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${statusFilter === "SANAH"
              ? "bg-[#b8541e] text-white shadow-sm shadow-emerald-700/20 border border-emerald-600"
              : "text-emerald-800 hover:bg-emerald-100/50"
              }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            Sanah ({sanahCount})
          </button>
        </div>

        {/* Grade Filters */}
        <div className="flex gap-2 flex-wrap items-center justify-between w-full">
          <div className="flex gap-1.5 flex-wrap">
            <Button
              variant={gradeFilter === "ALL" ? "default" : "outline"}
              size="sm"
              className={gradeFilter === "ALL" ? "fatimi-emerald-gradient text-white text-xs h-8" : "border-emerald-200/60 text-gray-600 hover:bg-emerald-50 text-xs h-8"}
              onClick={() => setGradeFilter("ALL")}
            >
              All Grades
            </Button>
            {grades.map((g) => (
              <Button
                key={g}
                variant={gradeFilter === g ? "default" : "outline"}
                size="sm"
                className={gradeFilter === g ? "fatimi-emerald-gradient text-white text-xs h-8" : "border-emerald-200/60 text-gray-600 hover:bg-emerald-50 text-xs h-8"}
                onClick={() => setGradeFilter(g)}
              >
                Grade {g}
              </Button>
            ))}
          </div>

          {filtered.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => downloadExcelProfile()}
              className="border-2 border-emerald-600 text-emerald-900 bg-emerald-50 hover:bg-emerald-100 text-xs font-bold rounded-xl h-9 shadow-2xs flex items-center gap-1.5 cursor-pointer"
              title="Download Talabat profiles in Excel"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              <span>Download Excel {gradeFilter !== "ALL" ? `(Darajah ${gradeFilter})` : ""}</span>
            </Button>
          )}
        </div>
      </div>

      {/* Talabat Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i} className="fatimi-card animate-pulse">
              <div className="fatimi-card-header" />
              <CardContent className="p-5 flex items-center gap-4">
                <div className="w-16 h-16 rounded-full bg-gray-200" />
                <div className="flex-1 space-y-2"><div className="w-32 h-4 bg-gray-200 rounded" /><div className="w-24 h-3 bg-gray-200 rounded" /></div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : filtered.length > 0 ? (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((s, i) => {
            const isHafiz = s.status === "HAFIZ";
            return (
              <motion.div key={s.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.02 }}>
                <Card className={`hover:shadow-lg transition-all duration-300 overflow-hidden ${isHafiz
                  ? "border-amber-300/80 ring-1 ring-amber-400/25 bg-gradient-to-b from-amber-50/20 via-white to-amber-50/10 shadow-sm"
                  : "border-emerald-100/90 bg-white hover:border-emerald-300/80 shadow-sm"
                  } ${!s.isActive ? "opacity-60" : ""}`}>
                  {/* Decorative top accent line */}
                  <div
                    className="h-1.5 w-full"
                    style={{
                      background: isHafiz
                        ? "linear-gradient(90deg, #d4af37, #f59e0b, #d4af37)"
                        : "linear-gradient(90deg, #b8541e, #f3b833, #b8541e)"
                    }}
                  />
                  <CardContent className="p-5">
                    {/* Header row: photo + name */}
                    <div className="flex items-center gap-4 mb-4">
                      <div className="relative">
                        <Avatar
                          className={`w-16 h-16 border-4 shadow-sm ${isHafiz ? "border-[#d4af37]" : "border-[#b8541e]"}`}
                        >
                          {s.avatarUrl && (
                            <AvatarImage src={s.avatarUrl} alt={`${s.firstName} ${s.lastName}`} />
                          )}
                          <AvatarFallback className={isHafiz ? "bg-gradient-to-br from-amber-500 to-yellow-600 text-white text-lg font-bold" : "fatimi-emerald-gradient text-white text-lg font-bold"}>
                            {getInitials(s.firstName, s.lastName)}
                          </AvatarFallback>
                        </Avatar>
                        {isHafiz ? (
                          <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-gradient-to-r from-amber-500 to-yellow-500 border-2 border-white flex items-center justify-center shadow-md" title="Hafiz al-Quran">
                            <Sparkles className="w-3.5 h-3.5 text-white" />
                          </span>
                        ) : (
                          <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[#b8541e] border-2 border-white flex items-center justify-center shadow-sm" title="Talabat (Sanah)">
                            <BookOpen className="w-3 h-3 text-emerald-100" />
                          </span>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-gray-900 truncate text-base">{s.firstName} {s.lastName}</p>
                        <p className="text-xs text-gray-500 truncate">{s.email}</p>
                        <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                          {isHafiz ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-gradient-to-r from-amber-500 via-yellow-500 to-amber-600 text-white shadow-sm border border-amber-300/80">
                              <Sparkles className="w-3 h-3 text-yellow-100" />
                              Hafiz {s.hafizYear ? `(${s.hafizYear})` : ""}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-[#b8541e] border border-emerald-200/80">
                              <BookOpen className="w-3 h-3 text-[#b8541e]" />
                              Sanah
                            </span>
                          )}
                          {!s.isActive && <Badge variant="destructive" className="text-[9px]">Inactive</Badge>}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <Button variant="ghost" size="icon" className="text-gray-500 hover:text-[#b8541e] hover:bg-emerald-50" onClick={() => openEdit(s)} title="View / Edit profile">
                          <Pencil className="w-4 h-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className={s.isActive ? "text-amber-700 hover:text-amber-800 hover:bg-amber-50" : "text-emerald-700 hover:text-emerald-800 hover:bg-emerald-50"}
                          onClick={() => handleToggleActive(s)}
                          title={s.isActive ? "Deactivate profile" : "Activate profile"}
                        >
                          <Power className="w-4 h-4" />
                        </Button>
                        <Button variant="ghost" size="icon" className="text-red-500 hover:text-red-700 hover:bg-red-50" onClick={() => setDeleting(s)} title="Delete profile">
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>

                    {/* ID badges */}
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      <span className="text-[10px] bg-emerald-50 text-[#b8541e] px-2 py-1 rounded-full font-medium border border-emerald-200/60">ITS: {s.its || "—"}</span>
                      {s.trNo && (
                        <span className="text-[10px] bg-amber-50 text-amber-700 px-2 py-1 rounded-full font-medium border border-amber-200/60">TR: {s.trNo}</span>
                      )}
                      <span className="text-[10px] bg-blue-50 text-blue-700 px-2 py-1 rounded-full font-medium border border-blue-200/60">
                        <GraduationCap className="w-3 h-3 inline mr-0.5" />Grade {s.grade}{s.section}
                      </span>
                    </div>

                    {/* Parents Yearly Profile Photo Indicator */}
                    {(s.fatherPhotoUrl || s.motherPhotoUrl) && (
                      <div className="flex items-center gap-2 mb-3 px-2 py-1 bg-amber-50/70 border border-amber-200/60 rounded-lg text-[11px]">
                        <span className="font-semibold text-amber-900">Parents:</span>
                        {s.fatherPhotoUrl && (
                          <div className="flex items-center gap-1 text-slate-700" title="Father's Photo">
                            <img src={s.fatherPhotoUrl} alt="Father" className="w-4 h-4 rounded-full object-cover border border-amber-300" onError={(e: any) => e.target.style.display = 'none'} />
                            <span>Father</span>
                          </div>
                        )}
                        {s.motherPhotoUrl && (
                          <div className="flex items-center gap-1 text-slate-700" title="Mother's Photo">
                            <img src={s.motherPhotoUrl} alt="Mother" className="w-4 h-4 rounded-full object-cover border border-amber-300" onError={(e: any) => e.target.style.display = 'none'} />
                            <span>Mother</span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Details grid */}
                    <div className={`grid grid-cols-2 gap-2 text-xs rounded-xl p-3 ${isHafiz ? "bg-amber-50/40 border border-amber-100/60" : "bg-emerald-50/40 border border-emerald-100/60"}`}>
                      <div className="flex items-center gap-1.5 text-gray-600">
                        <Droplet className="w-3.5 h-3.5 text-red-500 shrink-0" />
                        <span>{s.bloodGroup || "—"}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-gray-600">
                        <CalendarDays className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        <span className="truncate">{s.dobHijri || "—"}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {isHafiz ? (
                          <div className="flex items-center gap-1.5 font-bold text-amber-900 bg-amber-100/80 px-1.5 py-0.5 rounded border border-amber-200/80 truncate">
                            <Award className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            <span className="truncate">Hafiz {s.hafizYear || ""}</span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 text-gray-600">
                            <BookOpen className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                            <span>Sanah</span>
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-gray-600">
                        <MapPin className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                        <span className="truncate">{s.watan || s.residentCity || "—"}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-gray-600">
                        <Phone className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                        <span className="truncate">{s.fatherPhone || s.motherPhone || "—"}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-gray-600">
                        <Mail className="w-3.5 h-3.5 text-pink-500 shrink-0" />
                        <span className="truncate">
                          {s.parentLinks && s.parentLinks.length > 0
                            ? s.parentLinks.map((pl) => `${pl.relationship}: ${pl.name || pl.email}`).join(" · ")
                            : s.fatherEmail || s.motherEmail || "—"}
                        </span>
                      </div>
                    </div>

                    {/* Footer stats */}
                    <div className="flex items-center justify-between mt-4 pt-3 border-t border-emerald-100/60">
                      <div className="text-center">
                        <p className="text-sm font-bold text-gray-900">{s.currentPoints}</p>
                        <p className="text-[10px] text-gray-400">Points</p>
                      </div>
                      <div className="text-center">
                        <p className="text-sm font-bold text-gray-900">{s.counts.pointLogs}</p>
                        <p className="text-[10px] text-gray-400">Point Logs</p>
                      </div>
                      <div className="text-center">
                        <p className="text-sm font-bold text-gray-900">{s.counts.attendanceRecords}</p>
                        <p className="text-[10px] text-gray-400">Attendance</p>
                      </div>
                    </div>

                    {/* Profile Excel Download Button */}
                    <div className="mt-3 pt-3 border-t border-slate-100">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => downloadExcelProfile(s.id)}
                        className="w-full text-xs font-bold border-2 border-emerald-600 text-emerald-900 bg-emerald-50/80 hover:bg-emerald-100 rounded-xl flex items-center justify-center gap-1.5 h-9 shadow-2xs transition-all cursor-pointer"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Download Excel Profile</span>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </motion.div>
      ) : (
        <Card className="fatimi-card">
          <CardContent className="p-12 text-center text-gray-400">
            <BookMarked className="w-10 h-10 mx-auto mb-3 opacity-40" />
            No talabat found
          </CardContent>
        </Card>
      )}

      {/* Delete Confirmation Modal */}
      <Modal open={!!deleting} onOpenChange={(o) => { if (!o) setDeleting(null); }}>
        <ModalContent>
          <ModalHeader>
            <ModalTitle className="flex items-center gap-2 text-red-600">
              <Trash2 className="w-5 h-5" />
              Delete Talabat Profile
            </ModalTitle>
            <ModalDescription>
              This will permanently delete the profile, user account, attendance records, and point logs for <strong>{deleting?.firstName} {deleting?.lastName}</strong>. This action cannot be undone.
            </ModalDescription>
          </ModalHeader>
          <ModalFooter>
            <ModalClose asChild><Button variant="outline" size="sm" className="border-emerald-200/60">Cancel</Button></ModalClose>
            <Button size="sm" variant="destructive" onClick={handleDelete} disabled={deleteBusy} className="bg-red-600 text-white hover:bg-red-700">
              {deleteBusy ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Trash2 className="w-4 h-4 mr-1" />}
              Delete Profile
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      {/* ── Redesigned Talabat Profile Edit Modal ── */}
      <TalabatProfileEditModal
        student={editing}
        open={!!editing}
        onOpenChange={(o) => { if (!o) setEditing(null); }}
        onSaved={loadStudents}
      />

      {/* ── Official Profile Download PDF Modal ── */}
      {printStudent && (
        <Modal open={!!printStudent} onOpenChange={() => { setPrintStudent(null); setPrintDocData(null); }}>
          <ModalContent className="max-w-4xl max-h-[92vh] overflow-y-auto p-4 sm:p-6 bg-slate-50 border-2 border-slate-900">
            <ModalHeader className="flex flex-row items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <ModalTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Printer className="w-4 h-4 text-emerald-700" />
                  <span>Student Profile Document — {printStudent.firstName} {printStudent.lastName}</span>
                </ModalTitle>
                <ModalDescription className="text-xs text-slate-500">
                  Grade {printStudent.grade}{printStudent.section ? ` (${printStudent.section})` : ""} • ITS: {printStudent.its || printStudent.studentId} • Official Darse Burhani Record
                </ModalDescription>
              </div>
              <ModalClose asChild>
                <Button variant="ghost" size="sm" onClick={() => { setPrintStudent(null); setPrintDocData(null); }}>
                  <X className="w-4 h-4" />
                </Button>
              </ModalClose>
            </ModalHeader>

            <div className="pt-4 flex justify-center">
              {printLoading ? (
                <div className="py-20 text-center text-slate-500">
                  <Loader2 className="w-8 h-8 animate-spin mx-auto mb-2 text-emerald-700" />
                  <p className="text-sm font-semibold">Generating student profile record &amp; document...</p>
                </div>
              ) : printDocData ? (
                <TalabatProfileDocument data={printDocData} showPrintButton={true} />
              ) : (
                <div className="py-12 text-center text-slate-500">
                  <AlertCircle className="w-8 h-8 mx-auto mb-2 text-amber-600" />
                  <p className="text-sm">Unable to load student document.</p>
                </div>
              )}
            </div>
          </ModalContent>
        </Modal>
      )}
    </div>
  );
}
