"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { motion } from "framer-motion";
import {
  Users,
  Plus,
  Search,
  Mail,
  Shield,
  Loader2,
  X,
  BookOpen,
  Pencil,
  Heart,
  UserCheck,
  GraduationCap,
  Phone,
  MapPin,
  Sparkles,
  Award,
  Crown,
  Building2,
  ExternalLink,
  LayoutGrid,
  List,
  Copy,
  Check,
  Droplet,
  PhoneCall,
  Trash2,
  KeyRound,
  RefreshCw,
  Eye,
  EyeOff,
  User,
  Info,
  QrCode,
  Printer,
  Calendar,
  ArrowRightLeft,
} from "lucide-react";
import { AdminHubTabs } from "@/components/admin/AdminHubTabs";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { ProfilePhoto } from "@/components/ui/ProfilePhoto";
import { TalabatProfileEditModal } from "@/components/admin/TalabatProfileEditModal";
import { UniversalUserProfileEditModal } from "@/components/admin/UniversalUserProfileEditModal";
import { Modal, ModalContent, ModalHeader, ModalTitle, ModalFooter, ModalClose } from "@/components/ui/modal";
import { toast } from "@/components/ui/toast";
import { getInitials, cn } from "@/lib/utils";
import { getCachedData, setCachedData } from "@/lib/fast-cache";

// Persistent SWR key (cleared automatically on logout via fast-cache)
const ADMIN_USERS_CACHE_KEY = "admin_users_v1";

export default function AdminUsersPage() {
  const pathname = usePathname();
  const cachedUsers = useMemo(() => getCachedData<any[]>(ADMIN_USERS_CACHE_KEY), []);
  const [users, setUsers] = useState<any[]>(() => cachedUsers || []);
  const [loading, setLoading] = useState(() => !cachedUsers || cachedUsers.length === 0);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [gradeFilter, setGradeFilter] = useState("ALL");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [copiedText, setCopiedText] = useState<string | null>(null);
  const [showPasswordMap, setShowPasswordMap] = useState<Record<string, boolean>>({});

  // Details Modal
  const [selectedUser, setSelectedUser] = useState<any | null>(null);

  // Pass Slip Modal
  const [slipUser, setSlipUser] = useState<any | null>(null);

  // Edit Modal
  const [editingUser, setEditingUser] = useState<any | null>(null);
  const [editingStudent, setEditingStudent] = useState<any | null>(null);
  const [editAvatarUrl, setEditAvatarUrl] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    watan: "",
    grade: "",
    section: "",
    department: "",
    khidmatMauze: "",
  });
  const [editSaving, setEditSaving] = useState(false);

  // Reset Password Modal
  const [resetModalUser, setResetModalUser] = useState<any | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [resettingPassword, setResettingPassword] = useState(false);

  // Create User Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createRole, setCreateRole] = useState("STUDENT");
  // ── Faculty Reassignment (transfer subjects + all periods between ustazs) ──
  const [showReassignModal, setShowReassignModal] = useState(false);
  const [reassignForm, setReassignForm] = useState({
    sourceId: "",
    targetId: "",
    deactivateSource: true,
  });
  const [reassigning, setReassigning] = useState(false);
  const [createForm, setCreateForm] = useState({
    email: "",
    password: "",
    firstName: "",
    lastName: "",
    its: "",
    trNo: "",
    grade: "1",
    section: "A",
    employeeId: "",
    department: "Attalimiyah",
    khidmatMauze: "PAKHTI",
    phone: "",
    secondaryPhone: "",
    occupation: "",
    relationType: "Father",
    watan: "",
    residentCity: "",
    bloodGroup: "O+",
    status: "SANAH",
    hafizYear: "",
    fatherName: "",
    motherName: "",
    fatherPhone: "",
    motherPhone: "",
  });
  const [saving, setSaving] = useState(false);

  const toggleShowPassword = (userId: string) => {
    setShowPasswordMap((prev) => ({ ...prev, [userId]: !prev[userId] }));
  };

  const copyToClipboard = (text: string, label?: string) => {
    navigator.clipboard.writeText(text);
    setCopiedText(text);
    toast({ title: "Copied", description: label ? `${label}: ${text}` : text, variant: "default" });
    setTimeout(() => setCopiedText(null), 2000);
  };

  const loadAllUsers = useCallback(async () => {
    try {
      const pageSize = 500;
      const res = await fetch(`/api/admin/users?page=1&pageSize=${pageSize}`);
      const json = await res.json();
      if (!json.success || !Array.isArray(json.data)) {
        if (!getCachedData<any[]>(ADMIN_USERS_CACHE_KEY)) setUsers([]);
        return;
      }

      let all = [...json.data];
      // Fast First-Paint: display immediately
      setCachedData(ADMIN_USERS_CACHE_KEY, all);
      setUsers(all);
      setLoading(false);

      const totalPages = json.totalPages || 1;
      if (totalPages > 1) {
        const remainingPages = Array.from({ length: totalPages - 1 }, (_, i) => i + 2);
        const results = await Promise.allSettled(
          remainingPages.map((p) =>
            fetch(`/api/admin/users?page=${p}&pageSize=${pageSize}`).then((r) => r.json()),
          ),
        );
        for (const r of results) {
          if (r.status === "fulfilled" && r.value?.success && Array.isArray(r.value.data)) {
            all = all.concat(r.value.data);
          }
        }
        setCachedData(ADMIN_USERS_CACHE_KEY, all);
        setUsers(all);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAllUsers();
  }, [loadAllUsers]);

  // Counts for pills
  const counts = useMemo(() => {
    const res = { ALL: users.length, STUDENT: 0, TEACHER: 0, PARENT: 0, ADMIN: 0, HAFIZ: 0 };
    for (const u of users) {
      if (res[u.role as keyof typeof res] !== undefined) {
        res[u.role as keyof typeof res]++;
      }
      if (u.studentProfile?.status === "HAFIZ") {
        res.HAFIZ++;
      }
    }
    return res;
  }, [users]);

  // Filtered Users
  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return users.filter((u) => {
      const matchFilter = filter === "ALL" || u.role === filter;
      if (!matchFilter) return false;

      if (filter === "STUDENT" && gradeFilter !== "ALL") {
        if (u.studentProfile?.grade !== gradeFilter) return false;
      }

      if (!q) return true;

      const basicMatch = `${u.firstName} ${u.lastName} ${u.email} ${u.role}`.toLowerCase().includes(q);
      if (basicMatch) return true;

      if (u.studentProfile) {
        const sp = u.studentProfile;
        if (sp.its?.toLowerCase().includes(q)) return true;
        if (sp.studentId?.toLowerCase().includes(q)) return true;
        if (sp.trNo?.toLowerCase().includes(q)) return true;
        if (`${sp.grade}${sp.section}`.toLowerCase().includes(q)) return true;
        if (sp.watan?.toLowerCase().includes(q)) return true;
        if (sp.residentCity?.toLowerCase().includes(q)) return true;
        if (sp.fatherName?.toLowerCase().includes(q)) return true;
      }

      if (u.teacherProfile) {
        const tp = u.teacherProfile;
        if (tp.its?.toLowerCase().includes(q)) return true;
        if (tp.employeeId?.toLowerCase().includes(q)) return true;
        if (tp.department?.toLowerCase().includes(q)) return true;
        if (tp.khidmatMauze?.toLowerCase().includes(q)) return true;
        if (tp.mobile?.toLowerCase().includes(q)) return true;
      }

      if (u.parentProfile) {
        const pp = u.parentProfile;
        if (pp.phone?.toLowerCase().includes(q)) return true;
        if (pp.its?.toLowerCase().includes(q)) return true;
        if (
          pp.studentLinks?.some((l: any) =>
            `${l.student?.user?.firstName} ${l.student?.user?.lastName} ${l.student?.its}`.toLowerCase().includes(q)
          )
        ) {
          return true;
        }
      }

      return false;
    });
  }, [users, filter, gradeFilter, search]);

  const generateRandomPassword = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%";
    let pass = "Burhani@";
    for (let i = 0; i < 4; i++) {
      pass += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setResetPassword(pass);
  };

  const openResetPasswordModal = (user: any) => {
    setResetModalUser(user);
    setResetPassword("");
    generateRandomPassword();
  };

  const handleAdminResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetModalUser || !resetPassword.trim()) return;

    if (resetPassword.length < 6) {
      toast({ variant: "warning", title: "Too Short", description: "Password must be at least 6 characters long." });
      return;
    }

    setResettingPassword(true);
    try {
      const res = await fetch("/api/admin/users/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: resetModalUser.id, newPassword: resetPassword }),
      });
      const data = await res.json();
      if (data.success) {
        toast({
          variant: "success",
          title: "Password Updated",
          description: `Password for ${resetModalUser.firstName} ${resetModalUser.lastName} is now: ${resetPassword}`,
        });
        setUsers((prev) =>
          prev.map((u) => (u.id === resetModalUser.id ? { ...u, plainPassword: resetPassword } : u))
        );
        setResetModalUser(null);
      } else {
        toast({ variant: "destructive", title: "Reset Failed", description: data.error || "Could not reset password." });
      }
    } catch {
      toast({ variant: "destructive", title: "Network Error", description: "Failed to communicate with server." });
    } finally {
      setResettingPassword(false);
    }
  };

  const handlePortfolioToggle = async (userId: string, current: boolean) => {
    await fetch("/api/admin/users", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: userId, portfolioEnabled: !current }),
    });
    setUsers((prev) =>
      prev.map((u) =>
        u.id === userId && u.teacherProfile
          ? { ...u, teacherProfile: { ...u.teacherProfile, portfolioEnabled: !current } }
          : u
      )
    );
    toast({
      title: "Portfolio Status Updated",
      description: `Portfolio is now ${!current ? "Enabled" : "Disabled"}.`,
      variant: "success",
    });
  };

  const handleRemoveUserAvatar = async (userId: string) => {
    try {
      const res = await fetch("/api/admin/users/clear-avatars", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      const data = await res.json();
      if (data.success) {
        setUsers((prev) =>
          prev.map((u) =>
            u.id === userId
              ? {
                  ...u,
                  avatarUrl: null,
                  teacherProfile: u.teacherProfile ? { ...u.teacherProfile, photoUrl: null } : u.teacherProfile,
                }
              : u
          )
        );
        setSelectedUser((prev: any) =>
          prev && prev.id === userId
            ? {
                ...prev,
                avatarUrl: null,
                teacherProfile: prev.teacherProfile ? { ...prev.teacherProfile, photoUrl: null } : prev.teacherProfile,
              }
            : prev
        );
        setEditAvatarUrl(null);
        toast({
          title: "Profile Photo Removed",
          description: "Standard monogram initials will now be displayed.",
          variant: "success",
        });
      } else {
        toast({ variant: "destructive", title: "Error", description: data.error || "Failed to remove photo." });
      }
    } catch {
      toast({ variant: "destructive", title: "Error", description: "Failed to remove photo." });
    }
  };

  const handleClearAllAvatars = async () => {
    if (!confirm("Are you sure you want to remove unwanted profile images and reset everyone to clean monogram initials?")) return;
    try {
      const res = await fetch("/api/admin/users/clear-avatars", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: filter === "ALL" ? undefined : filter }),
      });
      const data = await res.json();
      if (data.success) {
        setUsers((prev) =>
          prev.map((u) => ({
            ...u,
            avatarUrl: null,
            teacherProfile: u.teacherProfile ? { ...u.teacherProfile, photoUrl: null } : u.teacherProfile,
          }))
        );
        toast({
          title: "Unwanted Photos Cleared",
          description: data.message || "All user avatars reset to monogram initials.",
          variant: "success",
        });
      } else {
        toast({ variant: "destructive", title: "Error", description: data.error || "Failed to clear photos." });
      }
    } catch {
      toast({ variant: "destructive", title: "Error", description: "Failed to clear photos." });
    }
  };

  const openEditModal = (user: any) => {
    if (user.role === "STUDENT") {
      setEditingStudent({
        id: user.studentProfile?.id || user.id,
        userId: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        nameAr: user.studentProfile?.nameAr || "",
        email: user.email,
        isActive: user.isActive !== false,
        avatarUrl: user.avatarUrl,
        studentId: user.studentProfile?.studentId || user.studentProfile?.its || user.id,
        its: user.studentProfile?.its || "",
        trNo: user.studentProfile?.trNo || "",
        grade: user.studentProfile?.grade || "1",
        section: user.studentProfile?.section || "A",
        status: user.studentProfile?.status || "SANAH",
        bloodGroup: user.studentProfile?.bloodGroup || null,
        dobGregorian: user.studentProfile?.dobGregorian || null,
        dobHijri: user.studentProfile?.dobHijri || null,
        hafizYear: user.studentProfile?.hafizYear || null,
        motherName: user.studentProfile?.motherName || null,
        fatherName: user.studentProfile?.fatherName || null,
        fatherOccupation: user.studentProfile?.fatherOccupation || null,
        age: user.studentProfile?.age || null,
        fatherEmail: user.studentProfile?.fatherEmail || null,
        motherEmail: user.studentProfile?.motherEmail || null,
        fatherPhone: user.studentProfile?.fatherPhone || null,
        motherPhone: user.studentProfile?.motherPhone || null,
        fatherPhotoUrl: user.studentProfile?.fatherPhotoUrl || null,
        motherPhotoUrl: user.studentProfile?.motherPhotoUrl || null,
        admissionYear: user.studentProfile?.admissionYear || null,
        currentYear: user.studentProfile?.currentYear || null,
        darsId: user.studentProfile?.darsId || null,
        externalSchooling: user.studentProfile?.externalSchooling || null,
        watan: user.studentProfile?.watan || null,
        residentCity: user.studentProfile?.residentCity || null,
        address: user.studentProfile?.address || null,
        mobileNumber: user.studentProfile?.mobileNumber || null,
        currentPoints: user.studentProfile?.currentPoints || 0,
        totalPoints: user.studentProfile?.totalPoints || 0,
        tier: user.studentProfile?.tier || "BRONZE",
        streakDays: user.studentProfile?.streakDays || 0,
        walletBalance: user.studentProfile?.walletBalance || 0,
        biometricHash: user.studentProfile?.biometricHash || null,
        reallyGoodAt: user.studentProfile?.reallyGoodAt || null,
        loveToStudy: user.studentProfile?.loveToStudy || null,
        loveForFun: user.studentProfile?.loveForFun || null,
      });
      return;
    }
    setEditingUser(user);
    setEditAvatarUrl(user.avatarUrl || user.teacherProfile?.photoUrl || null);
    setEditForm({
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      phone: user.teacherProfile?.mobile || user.parentProfile?.phone || user.studentProfile?.mobileNumber || user.studentProfile?.fatherPhone || "",
      watan: user.studentProfile?.watan || user.parentProfile?.watan || "",
      grade: user.studentProfile?.grade || "",
      section: user.studentProfile?.section || "",
      department: user.teacherProfile?.department || "",
      khidmatMauze: user.teacherProfile?.khidmatMauze || "",
    });
  };

  const handleEditSave = async () => {
    if (!editingUser) return;
    setEditSaving(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingUser.id,
          firstName: editForm.firstName,
          lastName: editForm.lastName,
          email: editForm.email,
          phone: editForm.phone,
          watan: editForm.watan,
          grade: editForm.grade,
          section: editForm.section,
          department: editForm.department,
          khidmatMauze: editForm.khidmatMauze,
          avatarUrl: editAvatarUrl,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setUsers((prev) =>
          prev.map((u) =>
            u.id === editingUser.id
              ? {
                  ...u,
                  firstName: editForm.firstName,
                  lastName: editForm.lastName,
                  email: editForm.email,
                  avatarUrl: editAvatarUrl,
                  teacherProfile: u.teacherProfile
                    ? {
                        ...u.teacherProfile,
                        photoUrl: editAvatarUrl,
                        department: editForm.department,
                        khidmatMauze: editForm.khidmatMauze,
                        mobile: editForm.phone,
                      }
                    : u.teacherProfile,
                  studentProfile: u.studentProfile
                    ? {
                        ...u.studentProfile,
                        watan: editForm.watan,
                        grade: editForm.grade,
                        section: editForm.section,
                        mobileNumber: editForm.phone,
                      }
                    : u.studentProfile,
                }
              : u
          )
        );
        setEditingUser(null);
        toast({ title: "User Updated Successfully", variant: "success" });
      } else {
        toast({ variant: "destructive", title: "Update Failed", description: data.error || "Failed to update user." });
      }
    } finally {
      setEditSaving(false);
    }
  };

  const [cleaningOrphaned, setCleaningOrphaned] = useState(false);

  const handleDeleteProfile = async (id: string) => {
    if (!confirm("Are you sure you want to delete this profile? This will immediately terminate all active sessions and purge records.")) return;
    try {
      const res = await fetch(`/api/admin/users?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast({ title: "Action failed", description: data.error || "Failed to delete profile", variant: "destructive" });
        return;
      }
      setUsers((prev) => prev.filter((u) => u.id !== id && u.teacherProfile?.id !== id && u.studentProfile?.id !== id && u.parentProfile?.id !== id));
      toast({ title: "Profile Deleted", description: "The profile has been removed from active directory.", variant: "default" });
      await loadAllUsers();
    } catch (err: any) {
      toast({ title: "Delete Error", description: err?.message || "Failed to delete profile", variant: "destructive" });
    }
  };

  const handleCleanupOrphaned = async () => {
    setCleaningOrphaned(true);
    try {
      const res = await fetch("/api/admin/users/cleanup-orphaned", { method: "POST" });
      const data = await res.json();
      if (data.success) {
        toast({
          title: "Directory Cleaned & Counts Synced",
          description: data.message || "Orphaned faculty and ghost profiles removed.",
          variant: "success",
        });
        await loadAllUsers();
      } else {
        toast({ title: "Directory Notice", description: data.error || "No ghost profiles found", variant: "default" });
      }
    } catch (err: any) {
      toast({ title: "Cleanup Error", description: err?.message || "Failed to clean directory", variant: "destructive" });
    } finally {
      setCleaningOrphaned(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...createForm,
          role: createRole,
        }),
      });
      const data = await res.json();
      if (data.success) {
        toast({
          title: "User Created Successfully",
          description: `${createForm.firstName} ${createForm.lastName} has been registered.`,
          variant: "success",
        });
        setShowCreateModal(false);
        await loadAllUsers();
      } else {
        toast({
          title: res.status === 409 ? "Conflict: User Exists" : "Failed to Create User",
          description: data.error || "Please verify the information and try again.",
          variant: "destructive",
        });
      }
    } catch {
      toast({
        title: "Network Error",
        description: "Failed to communicate with server. Please try again.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  // Active faculty (TEACHER accounts with a profile) for the reassignment selects
  const facultyList = useMemo(
    () => users.filter((u: any) => u.role === "TEACHER" && u.teacherProfile && u.isActive),
    [users]
  );

  const handleReassignFaculty = async () => {
    if (!reassignForm.sourceId || !reassignForm.targetId) {
      toast({ variant: "warning", title: "Select Faculty", description: "Choose both the outgoing and incoming faculty member." });
      return;
    }
    if (reassignForm.sourceId === reassignForm.targetId) {
      toast({ variant: "warning", title: "Same Faculty", description: "Source and target must be different faculty members." });
      return;
    }
    setReassigning(true);
    try {
      const res = await fetch("/api/admin/users/reassign-faculty", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceTeacherId: reassignForm.sourceId,
          targetTeacherId: reassignForm.targetId,
          deactivateSource: reassignForm.deactivateSource,
        }),
      });
      const data = await res.json();
      if (data.success) {
        toast({ title: "Faculty Reassigned", description: data.message, variant: "success" });
        setShowReassignModal(false);
        setReassignForm({ sourceId: "", targetId: "", deactivateSource: true });
        await loadAllUsers();
      } else {
        toast({
          variant: "destructive",
          title: "Reassignment Failed",
          description: data.error || "Could not reassign faculty workload.",
        });
      }
    } catch {
      toast({
        variant: "destructive",
        title: "Network Error",
        description: "Failed to communicate with server. Please try again.",
      });
    } finally {
      setReassigning(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* People & Directory Hub Navigation Tabs */}
      <AdminHubTabs
        hubTitle="People & Directory"
        hubDescription="Manage user accounts, credentials vault, student profiles, parent directory, and portal permissions."
        tabs={[
          { label: "All Accounts", href: "/admin/users", icon: Users },
          { label: "User Passwords Vault", href: "/admin/passwords", icon: KeyRound },
          { label: "Talabat (Students)", href: "/admin/students", icon: GraduationCap },
          { label: "Parents Directory", href: "/admin/parents", icon: Heart },
          { label: "Portal Roles & Permissions", href: "/admin/portal-assignments", icon: UserCheck },
        ]}
      />

      {/* Header Banner */}
      <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }}>
        <div className="fatimi-header-banner relative overflow-hidden rounded-3xl p-6 sm:p-8 bg-gradient-to-r from-[#b8541e] via-[#8a3e14] to-[#b8541e] shadow-xl border border-emerald-500/20">
          <div className="absolute top-0 left-0 w-44 h-44 opacity-10 pointer-events-none">
            <svg viewBox="0 0 100 100" className="w-full h-full">
              <path d="M50 5L95 50L50 95L5 50Z" fill="none" stroke="#d4af37" strokeWidth="1.5" />
              <circle cx="50" cy="50" r="28" fill="none" stroke="#d4af37" strokeWidth="1" />
            </svg>
          </div>
          <div className="absolute -bottom-8 -right-8 w-44 h-44 opacity-10 rotate-45 pointer-events-none">
            <svg viewBox="0 0 100 100" className="w-full h-full">
              <path d="M50 5L95 50L50 95L5 50Z" fill="none" stroke="#d4af37" strokeWidth="2" />
            </svg>
          </div>

          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-center gap-4 sm:gap-5">
              <div className="w-16 h-16 rounded-2xl flex items-center justify-center bg-gradient-to-br from-[#d4af37] to-[#996515] shadow-lg border border-amber-300/40 shrink-0">
                <Users className="w-8 h-8 text-white" />
              </div>
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/30 text-amber-200 text-xs font-semibold mb-1">
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  <span>Darse Burhani Institutional Directory</span>
                </div>
                <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-extrabold text-white tracking-tight">
                  Directory &amp; People
                </h1>
                <p className="text-emerald-100 text-sm mt-1 max-w-xl">
                  Unified institutional directory displaying Talabat, Faculty (Teachers), and Parents with bespoke identity cards, login credentials, and fast administrative controls.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 flex-wrap">
              <Button
                variant="outline"
                onClick={handleCleanupOrphaned}
                disabled={cleaningOrphaned}
                className="bg-white/10 hover:bg-white/20 text-white border-white/25 font-semibold px-4 py-2.5 rounded-xl transition-all text-xs flex items-center gap-1.5 backdrop-blur-sm"
                title="Remove unlinked or ghost faculty and refresh current count"
              >
                <RefreshCw className={cn("w-3.5 h-3.5 text-emerald-300", cleaningOrphaned && "animate-spin")} />
                {cleaningOrphaned ? "Syncing..." : "Sync Directory Counts"}
              </Button>
              <Button
                variant="outline"
                onClick={handleClearAllAvatars}
                className="bg-white/10 hover:bg-white/20 text-white border-white/25 font-semibold px-4 py-2.5 rounded-xl transition-all text-xs flex items-center gap-1.5 backdrop-blur-sm"
                title="Remove unwanted profile photos and switch to clean monogram initials"
              >
                <Trash2 className="w-3.5 h-3.5 text-amber-300" /> Remove Unwanted Photos
              </Button>
              <Button
                variant="outline"
                onClick={() => setShowReassignModal(true)}
                className="bg-white/10 hover:bg-white/20 text-white border-white/25 font-semibold px-4 py-2.5 rounded-xl transition-all text-xs flex items-center gap-1.5 backdrop-blur-sm"
                title="Transfer all subjects, timetable periods & modules from one ustaz to another"
              >
                <ArrowRightLeft className="w-3.5 h-3.5 text-amber-300" /> Reassign Faculty
              </Button>
              <Button
                className="bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white font-bold shadow-lg shadow-amber-900/30 border border-amber-400/40 px-5 py-2.5 rounded-xl transition-all text-xs"
                onClick={() => setShowCreateModal(true)}
              >
                <Plus className="w-4 h-4 mr-1.5" /> Add New Member
              </Button>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Search, Filter Pills & View Mode Switcher */}
      <div className="bg-white/80 backdrop-blur-md p-4 rounded-2xl border border-emerald-100 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-600" />
            <input
              type="text"
              id="search-people-dir"
              name="search-people-dir"
              placeholder="Search by Name, ITS, Email, Grade, Phone, Mauze..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-emerald-200/80 bg-emerald-50/20 text-sm placeholder:text-gray-400 focus:border-[#d4af37] focus:ring-2 focus:ring-[#d4af37]/20 outline-none transition-all"
            />
            {search && (
              <button onClick={() => setSearch("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 bg-gray-100/80 p-1 rounded-xl border border-gray-200/60">
            {[
              { id: "ALL", label: "All People", count: counts.ALL, icon: Users },
              { id: "STUDENT", label: "Talabat", count: counts.STUDENT, icon: GraduationCap },
              { id: "TEACHER", label: "Faculty", count: counts.TEACHER, icon: BookOpen },
              { id: "PARENT", label: "Parents", count: counts.PARENT, icon: Heart },
              { id: "ADMIN", label: "Admins", count: counts.ADMIN, icon: Shield },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    setFilter(tab.id);
                    setGradeFilter("ALL");
                  }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    isActive
                      ? "bg-white text-emerald-950 shadow-sm border border-emerald-200/60"
                      : "text-gray-600 hover:text-gray-900 hover:bg-white/50"
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? "text-[#b8541e]" : "text-gray-400"}`} />
                  <span>{tab.label}</span>
                  <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${isActive ? "bg-emerald-100 text-[#b8541e]" : "bg-gray-200/70 text-gray-600"}`}>
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Grade filter for Talabat */}
          {filter === "STUDENT" && (
            <div className="flex items-center gap-1.5 bg-emerald-50 px-2.5 py-1 rounded-xl border border-emerald-200">
              <span className="text-[11px] font-bold text-emerald-900">Sanah / Grade:</span>
              <select
                value={gradeFilter}
                onChange={(e) => setGradeFilter(e.target.value)}
                className="bg-transparent text-xs font-bold text-emerald-950 outline-none cursor-pointer"
              >
                <option value="ALL">All Grades</option>
                <option value="1">Grade 1 (Ula)</option>
                <option value="2">Grade 2</option>
                <option value="3">Grade 3</option>
                <option value="4">Grade 4</option>
                <option value="5">Grade 5 (Khamisa)</option>
              </select>
            </div>
          )}
        </div>

        {/* View Mode Toggle */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center bg-gray-100 p-1 rounded-xl border border-gray-200/60">
            <button
              onClick={() => setViewMode("grid")}
              className={`p-1.5 rounded-lg transition-all ${
                viewMode === "grid"
                  ? "bg-white text-[#b8541e] shadow-sm"
                  : "text-gray-400 hover:text-gray-700"
              }`}
              title="Grid Cards Display"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode("table")}
              className={`p-1.5 rounded-lg transition-all ${
                viewMode === "table"
                  ? "bg-white text-[#b8541e] shadow-sm"
                  : "text-gray-400 hover:text-gray-700"
              }`}
              title="Table View"
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Directory Content */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i} className="animate-pulse bg-white border border-gray-100 p-6 rounded-3xl">
              <div className="flex items-center gap-4 mb-4">
                <div className="w-14 h-14 rounded-2xl bg-gray-200" />
                <div className="space-y-2 flex-1">
                  <div className="h-4 bg-gray-200 rounded w-2/3" />
                  <div className="h-3 bg-gray-200 rounded w-1/2" />
                </div>
              </div>
              <div className="space-y-2">
                <div className="h-3 bg-gray-100 rounded w-full" />
                <div className="h-3 bg-gray-100 rounded w-4/5" />
              </div>
            </Card>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-3xl border border-dashed border-gray-200 p-12 text-center max-w-md mx-auto">
          <div className="w-16 h-16 rounded-full bg-emerald-50 text-[#b8541e] flex items-center justify-center mx-auto mb-4">
            <Users className="w-8 h-8 opacity-60" />
          </div>
          <h3 className="font-display font-bold text-gray-900 text-lg">No Members Found</h3>
          <p className="text-gray-500 text-sm mt-1">
            No accounts matched your search &quot;{search}&quot; with filter &quot;{filter}&quot;.
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => { setSearch(""); setFilter("ALL"); setGradeFilter("ALL"); }}
            className="mt-4 border-emerald-200 text-[#b8541e]"
          >
            Reset Filters
          </Button>
        </div>
      ) : viewMode === "grid" ? (
        /* ── 4 DISTINCT CARD PATTERNS IN RESPONSIVE GRID ── */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((user) => {
            const isPasswordVisible = Boolean(showPasswordMap[user.id]);
            if (user.role === "STUDENT") {
              return (
                <TalabatCard
                  key={user.id}
                  user={user}
                  showPassword={isPasswordVisible}
                  onToggleShowPassword={() => toggleShowPassword(user.id)}
                  onEdit={openEditModal}
                  onResetPassword={openResetPasswordModal}
                  onDeleteProfile={handleDeleteProfile}
                  onViewDetails={() => setSelectedUser(user)}
                  onPrintSlip={() => setSlipUser(user)}
                  onCopy={copyToClipboard}
                  copiedText={copiedText}
                />
              );
            } else if (user.role === "TEACHER") {
              return (
                <FacultyCard
                  key={user.id}
                  user={user}
                  showPassword={isPasswordVisible}
                  onToggleShowPassword={() => toggleShowPassword(user.id)}
                  onEdit={openEditModal}
                  onResetPassword={openResetPasswordModal}
                  onDeleteProfile={handleDeleteProfile}
                  onTogglePortfolio={handlePortfolioToggle}
                  onViewDetails={() => setSelectedUser(user)}
                  onPrintSlip={() => setSlipUser(user)}
                  onCopy={copyToClipboard}
                  copiedText={copiedText}
                />
              );
            } else if (user.role === "PARENT") {
              return (
                <ParentCard
                  key={user.id}
                  user={user}
                  showPassword={isPasswordVisible}
                  onToggleShowPassword={() => toggleShowPassword(user.id)}
                  onEdit={openEditModal}
                  onResetPassword={openResetPasswordModal}
                  onDeleteProfile={handleDeleteProfile}
                  onViewDetails={() => setSelectedUser(user)}
                  onPrintSlip={() => setSlipUser(user)}
                  onCopy={copyToClipboard}
                  copiedText={copiedText}
                />
              );
            } else {
              return (
                <AdminCard
                  key={user.id}
                  user={user}
                  showPassword={isPasswordVisible}
                  onToggleShowPassword={() => toggleShowPassword(user.id)}
                  onEdit={openEditModal}
                  onResetPassword={openResetPasswordModal}
                  onDeleteProfile={handleDeleteProfile}
                  onViewDetails={() => setSelectedUser(user)}
                  onCopy={copyToClipboard}
                  copiedText={copiedText}
                />
              );
            }
          })}
        </div>
      ) : (
        /* ── TABLE VIEW ── */
        <div className="bg-white rounded-2xl border border-emerald-100 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-emerald-50/50 text-emerald-950 font-bold border-b border-emerald-100">
                <tr>
                  <th className="p-4">Member</th>
                  <th className="p-4">Role</th>
                  <th className="p-4">Key Identifier</th>
                  <th className="p-4">Login Password</th>
                  <th className="p-4">Department / Grade</th>
                  <th className="p-4">Contact</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.map((u) => {
                  const isVisible = Boolean(showPasswordMap[u.id]);
                  const pwd = u.plainPassword || "Protected (Bcrypt Hash)";
                  return (
                    <tr key={u.id} className="hover:bg-emerald-50/20 transition-colors">
                      <td className="p-4">
                        <div className="flex items-center gap-3">
                          <Avatar className="w-10 h-10 border border-gray-200">
                            {(u.avatarUrl || u.teacherProfile?.photoUrl) ? (
                              <AvatarImage src={u.avatarUrl || u.teacherProfile?.photoUrl} alt={u.firstName} className="object-cover object-center" />
                            ) : null}
                            <AvatarFallback className="bg-emerald-100 text-emerald-800 font-bold text-xs">
                              {getInitials(u.firstName, u.lastName)}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <p className="font-bold text-gray-900">{u.firstName} {u.lastName}</p>
                            <p className="text-xs text-gray-500 font-mono">{u.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="p-4">
                        <Badge className={`text-[10px] font-semibold ${
                          u.role === "TEACHER" ? "bg-amber-100 text-amber-800 border-amber-200" :
                          u.role === "STUDENT" ? "bg-emerald-100 text-emerald-800 border-emerald-200" :
                          u.role === "PARENT" ? "bg-rose-100 text-rose-800 border-rose-200" :
                          "bg-indigo-100 text-indigo-800 border-indigo-200"
                        }`}>
                          {u.role === "STUDENT" ? "TALABAT" : u.role}
                        </Badge>
                      </td>
                      <td className="p-4 font-mono text-xs">
                        {u.studentProfile?.its ? `ITS: ${u.studentProfile.its}` :
                         u.teacherProfile?.employeeId ? `ITS: ${u.teacherProfile.employeeId}` :
                         u.parentProfile?.phone ? u.parentProfile.phone : "—"}
                      </td>
                      <td className="p-4">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs font-bold text-amber-950 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                            {isVisible ? pwd : "••••••••"}
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleShowPassword(u.id)}
                            className="p-1 hover:bg-gray-100 rounded text-gray-500 hover:text-gray-800 transition-colors"
                            title={isVisible ? "Hide password" : "Show password"}
                          >
                            {isVisible ? <EyeOff className="w-3.5 h-3.5 text-amber-700" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => copyToClipboard(pwd, "Password")}
                            className="p-1 hover:bg-gray-100 rounded text-gray-500 hover:text-gray-800 transition-colors"
                            title="Copy password"
                          >
                            {copiedText === pwd ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </td>
                      <td className="p-4 text-xs text-gray-600">
                        {u.studentProfile ? `Grade ${u.studentProfile.grade || "?"}${u.studentProfile.section || ""} • ${u.studentProfile.watan || "—"}` :
                         u.teacherProfile ? `${u.teacherProfile.department || "Attalimiyah"} • ${u.teacherProfile.khidmatMauze || "PAKHTI"}` :
                         u.parentProfile ? `${u.parentProfile.studentLinks?.length || 0} Linked Children` : "System Admin"}
                      </td>
                      <td className="p-4 text-xs text-gray-600">
                        {u.teacherProfile?.mobile || u.parentProfile?.phone || u.studentProfile?.fatherPhone || u.email}
                      </td>
                      <td className="p-4 text-right">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setSlipUser(u)}
                            className="h-8 px-2 text-xs text-blue-800 border-blue-200 hover:bg-blue-50"
                            title="Printable Pass Slip"
                          >
                            <QrCode className="w-3 h-3 mr-1 text-blue-600" /> Pass Slip
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setSelectedUser(u)}
                            className="h-8 px-2 text-xs"
                            title="View Full Profile Details"
                          >
                            <Info className="w-3 h-3 mr-1 text-emerald-600" /> Details
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => openResetPasswordModal(u)}
                            className="h-8 px-2 text-xs text-amber-800 border-amber-200 hover:bg-amber-50"
                            title="Reset Password"
                          >
                            <KeyRound className="w-3 h-3 mr-1 text-amber-600" /> Reset
                          </Button>
                          <Button variant="outline" size="sm" onClick={() => openEditModal(u)} className="h-8 px-2 text-xs">
                            <Pencil className="w-3 h-3 mr-1" /> Edit
                          </Button>
                          {u.role !== "ADMIN" && (
                            <Button variant="ghost" size="sm" onClick={() => handleDeleteProfile(u.id)} className="h-8 px-1.5 text-xs text-red-500 hover:text-red-700 hover:bg-red-50">
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Details Modal - Comprehensive Profile View for All Roles */}
      <Modal open={!!selectedUser} onOpenChange={() => setSelectedUser(null)}>
        <ModalContent className="max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-slate-50 border border-slate-200 rounded-3xl shadow-2xl">
          {selectedUser && (
            <div className="flex flex-col h-full overflow-hidden">
              {/* Top Hero Banner */}
              <div className="relative px-6 py-5 bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 text-white flex flex-col sm:flex-row items-center sm:items-start justify-between gap-4 border-b border-white/10 shrink-0">
                <div className="flex items-center gap-4 flex-wrap sm:flex-nowrap">
                  <Avatar className="w-20 h-20 rounded-2xl border-2 border-amber-300 shadow-md shrink-0">
                    {selectedUser.avatarUrl || selectedUser.teacherProfile?.photoUrl ? (
                      <AvatarImage src={selectedUser.avatarUrl || selectedUser.teacherProfile?.photoUrl} alt={selectedUser.firstName} className="object-cover" />
                    ) : null}
                    <AvatarFallback className="bg-emerald-800 text-amber-200 font-bold text-2xl">
                      {getInitials(selectedUser.firstName, selectedUser.lastName)}
                    </AvatarFallback>
                  </Avatar>

                  <div className="text-center sm:text-left">
                    <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
                      <h2 className="font-bold text-xl sm:text-2xl text-white font-serif">
                        {selectedUser.firstName} {selectedUser.lastName}
                      </h2>
                      {selectedUser.studentProfile?.nameAr && (
                        <span className="text-amber-300 text-lg font-serif font-bold px-2 py-0.5 rounded-lg bg-black/30 border border-amber-300/30" dir="rtl">
                          {selectedUser.studentProfile.nameAr}
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-emerald-200 font-mono mt-0.5">{selectedUser.email}</p>

                    <div className="flex items-center justify-center sm:justify-start gap-2 mt-2 flex-wrap text-xs">
                      <Badge className="bg-amber-400 text-slate-950 hover:bg-amber-400 font-bold px-2.5 py-0.5 border-none">
                        {selectedUser.role}
                      </Badge>

                      <span className={cn(
                        "px-2.5 py-0.5 rounded-full font-bold text-[11px] border",
                        selectedUser.isActive !== false
                          ? "bg-emerald-500/20 text-emerald-300 border-emerald-400/40"
                          : "bg-red-500/20 text-red-300 border-red-400/40"
                      )}>
                        {selectedUser.isActive !== false ? "● Active Account" : "○ Suspended"}
                      </span>

                      {(selectedUser.studentProfile?.its || selectedUser.teacherProfile?.its || selectedUser.parentProfile?.its) && (
                        <span className="bg-black/30 text-amber-200 px-2 py-0.5 rounded-md font-mono font-bold border border-amber-300/30">
                          ITS: {selectedUser.studentProfile?.its || selectedUser.teacherProfile?.its || selectedUser.parentProfile?.its}
                        </span>
                      )}

                      {selectedUser.teacherProfile?.employeeId && (
                        <span className="bg-black/30 text-teal-200 px-2 py-0.5 rounded-md font-mono font-bold border border-teal-300/30">
                          ID: {selectedUser.teacherProfile.employeeId}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Header Action Buttons */}
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const userToEdit = selectedUser;
                      setSelectedUser(null);
                      openEditModal(userToEdit);
                    }}
                    className="bg-white/10 hover:bg-white/20 text-white border-white/30 text-xs font-bold gap-1"
                  >
                    <Pencil className="w-3.5 h-3.5" /> Edit Profile
                  </Button>

                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setSlipUser(selectedUser);
                    }}
                    className="bg-amber-400 hover:bg-amber-300 text-slate-950 border-amber-300 text-xs font-bold gap-1"
                  >
                    <Printer className="w-3.5 h-3.5" /> Pass Slip
                  </Button>

                  {(selectedUser.avatarUrl || selectedUser.teacherProfile?.photoUrl) && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleRemoveUserAvatar(selectedUser.id)}
                      className="text-red-300 hover:text-red-100 bg-red-950/40 hover:bg-red-900/60 border-red-500/40 text-xs font-semibold gap-1"
                      title="Clear photo"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  )}

                  <ModalClose asChild>
                    <button
                      className="p-1.5 text-white/80 hover:text-white hover:bg-white/10 rounded-full transition-colors ml-1"
                      title="Close modal"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </ModalClose>
                </div>
              </div>

              {/* Scrollable Modal Body */}
              <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs">
                {/* ── SECTION 1: PERSONAL & DEMOGRAPHIC DETAILS ── */}
                <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-3.5">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-2">
                      <User className="w-4 h-4 text-emerald-700" />
                      Personal &amp; Demographic Profile
                    </span>
                    <span className="text-[11px] text-slate-500 font-mono">ID: {selectedUser.id}</span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    <div>
                      <span className="text-slate-400 block font-semibold uppercase text-[10px]">Full Legal Name</span>
                      <span className="font-bold text-slate-800 text-sm">{selectedUser.firstName} {selectedUser.lastName}</span>
                    </div>

                    {selectedUser.studentProfile?.nameAr ? (
                      <div>
                        <span className="text-slate-400 block font-semibold uppercase text-[10px]">Arabic Calligraphy Name</span>
                        <span className="font-bold text-emerald-800 text-sm font-serif" dir="rtl">{selectedUser.studentProfile.nameAr}</span>
                      </div>
                    ) : (
                      <div>
                        <span className="text-slate-400 block font-semibold uppercase text-[10px]">Arabic Name</span>
                        <span className="text-slate-400 italic">—</span>
                      </div>
                    )}

                    <div>
                      <span className="text-slate-400 block font-semibold uppercase text-[10px]">Hijri Birthday (Waras)</span>
                      <span className="font-bold text-amber-900 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 inline-block mt-0.5">
                        {selectedUser.studentProfile?.dobHijri || selectedUser.teacherProfile?.birthDateH || "—"}
                      </span>
                    </div>

                    <div>
                      <span className="text-slate-400 block font-semibold uppercase text-[10px]">Gregorian Birthday</span>
                      <span className="font-bold text-slate-700">
                        {selectedUser.studentProfile?.dobGregorian ? new Date(selectedUser.studentProfile.dobGregorian).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) :
                         selectedUser.teacherProfile?.birthDateAd ? new Date(selectedUser.teacherProfile.birthDateAd).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—"}
                      </span>
                    </div>

                    <div>
                      <span className="text-slate-400 block font-semibold uppercase text-[10px]">Blood Group</span>
                      <span className="font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200 inline-block mt-0.5">
                        {selectedUser.studentProfile?.bloodGroup || selectedUser.parentProfile?.bloodGroup || "—"}
                      </span>
                    </div>

                    <div>
                      <span className="text-slate-400 block font-semibold uppercase text-[10px]">Age</span>
                      <span className="font-bold text-slate-800">
                        {selectedUser.studentProfile?.age ? `${selectedUser.studentProfile.age} Years` :
                         selectedUser.teacherProfile?.age ? `${selectedUser.teacherProfile.age} Years` : "—"}
                      </span>
                    </div>

                    <div>
                      <span className="text-slate-400 block font-semibold uppercase text-[10px]">Watan / Hometown</span>
                      <span className="font-bold text-slate-800">
                        {selectedUser.studentProfile?.watan || selectedUser.parentProfile?.watan || "—"}
                      </span>
                    </div>

                    <div>
                      <span className="text-slate-400 block font-semibold uppercase text-[10px]">Resident City</span>
                      <span className="font-bold text-slate-800">
                        {selectedUser.studentProfile?.residentCity || selectedUser.parentProfile?.city || "—"}
                      </span>
                    </div>
                  </div>

                  {(selectedUser.studentProfile?.address || selectedUser.parentProfile?.address) && (
                    <div className="pt-2 border-t border-slate-100">
                      <span className="text-slate-400 block font-semibold uppercase text-[10px] mb-0.5">Full Residential Address</span>
                      <p className="font-medium text-slate-700 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                        {selectedUser.studentProfile?.address || selectedUser.parentProfile?.address}
                      </p>
                    </div>
                  )}
                </div>

                {/* ── SECTION 2: CONTACT & FAMILY INFORMATION ── */}
                <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-3.5">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-2">
                      <Phone className="w-4 h-4 text-blue-600" />
                      Contact Channels &amp; Family Relations
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                    <div>
                      <span className="text-slate-400 block font-semibold uppercase text-[10px]">Primary Email</span>
                      <span className="font-mono font-bold text-slate-800">{selectedUser.email}</span>
                    </div>

                    <div>
                      <span className="text-slate-400 block font-semibold uppercase text-[10px]">Primary Mobile / Phone</span>
                      <span className="font-mono font-bold text-slate-800">
                        {selectedUser.teacherProfile?.mobile ||
                         selectedUser.studentProfile?.mobileNumber ||
                         selectedUser.studentProfile?.fatherPhone ||
                         selectedUser.parentProfile?.phone || "—"}
                      </span>
                    </div>

                    {selectedUser.parentProfile?.secondaryPhone && (
                      <div>
                        <span className="text-slate-400 block font-semibold uppercase text-[10px]">Secondary Phone</span>
                        <span className="font-mono font-bold text-slate-800">{selectedUser.parentProfile.secondaryPhone}</span>
                      </div>
                    )}

                    {selectedUser.teacherProfile?.tEmail && (
                      <div>
                        <span className="text-slate-400 block font-semibold uppercase text-[10px]">Official Faculty Email</span>
                        <span className="font-mono font-bold text-teal-800">{selectedUser.teacherProfile.tEmail}</span>
                      </div>
                    )}

                    {selectedUser.studentProfile && (
                      <>
                        <div>
                          <span className="text-slate-400 block font-semibold uppercase text-[10px]">Father&apos;s Full Name</span>
                          <span className="font-bold text-slate-800">{selectedUser.studentProfile.fatherName || "—"}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block font-semibold uppercase text-[10px]">Father&apos;s Phone</span>
                          <span className="font-mono font-bold text-slate-800">{selectedUser.studentProfile.fatherPhone || "—"}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block font-semibold uppercase text-[10px]">Father&apos;s Email</span>
                          <span className="font-mono text-slate-700">{selectedUser.studentProfile.fatherEmail || "—"}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block font-semibold uppercase text-[10px]">Father&apos;s Occupation</span>
                          <span className="font-bold text-slate-700">{selectedUser.studentProfile.fatherOccupation || "—"}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block font-semibold uppercase text-[10px]">Mother&apos;s Name</span>
                          <span className="font-bold text-slate-800">{selectedUser.studentProfile.motherName || "—"}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block font-semibold uppercase text-[10px]">Mother&apos;s Phone</span>
                          <span className="font-mono font-bold text-slate-800">{selectedUser.studentProfile.motherPhone || "—"}</span>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* ── SECTION 3: ACADEMIC & KHIDMAT PROFILE ── */}
                {selectedUser.studentProfile && (
                  <div className="bg-white p-5 rounded-2xl border border-emerald-200/80 shadow-2xs space-y-3.5">
                    <div className="flex items-center justify-between pb-2 border-b border-emerald-100">
                      <span className="text-xs font-bold uppercase tracking-wider text-emerald-900 flex items-center gap-2">
                        <GraduationCap className="w-4 h-4 text-emerald-700" />
                        Academic &amp; Madrasah Profile (Talabat)
                      </span>
                      <span className="px-2 py-0.5 rounded font-bold bg-emerald-100 text-emerald-800 text-[10px]">
                        Darajah {selectedUser.studentProfile.grade || "?"} {selectedUser.studentProfile.section || ""}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                      <div>
                        <span className="text-slate-400 block font-semibold uppercase text-[10px]">Grade &amp; Section</span>
                        <span className="font-black text-emerald-950 text-sm">
                          Darajah {selectedUser.studentProfile.grade || "?"} · {selectedUser.studentProfile.section || "A"}
                        </span>
                      </div>

                      <div>
                        <span className="text-slate-400 block font-semibold uppercase text-[10px]">Hifz / Sanah Status</span>
                        <span className={cn(
                          "px-2 py-0.5 rounded font-bold text-[11px] inline-block mt-0.5",
                          selectedUser.studentProfile.status === "HAFIZ"
                            ? "bg-amber-100 text-amber-900 border border-amber-300"
                            : "bg-slate-100 text-slate-800 border border-slate-200"
                        )}>
                          {selectedUser.studentProfile.status || "SANAH"}
                          {selectedUser.studentProfile.hafizYear ? ` (${selectedUser.studentProfile.hafizYear})` : ""}
                        </span>
                      </div>

                      <div>
                        <span className="text-slate-400 block font-semibold uppercase text-[10px]">TR Number</span>
                        <span className="font-mono font-bold text-slate-800">{selectedUser.studentProfile.trNo || "—"}</span>
                      </div>

                      <div>
                        <span className="text-slate-400 block font-semibold uppercase text-[10px]">Admission / Current Year</span>
                        <span className="font-bold text-slate-800">
                          {selectedUser.studentProfile.admissionYear || "1445 H"} / {selectedUser.studentProfile.currentYear || "1447 H"}
                        </span>
                      </div>

                      <div>
                        <span className="text-slate-400 block font-semibold uppercase text-[10px]">Dars ID</span>
                        <span className="font-mono font-bold text-slate-800">{selectedUser.studentProfile.darsId || "—"}</span>
                      </div>

                      <div>
                        <span className="text-slate-400 block font-semibold uppercase text-[10px]">External Schooling</span>
                        <span className="font-bold text-slate-800">{selectedUser.studentProfile.externalSchooling || "—"}</span>
                      </div>

                      <div>
                        <span className="text-slate-400 block font-semibold uppercase text-[10px]">Gamification Points</span>
                        <span className="font-bold text-amber-700">
                          {selectedUser.studentProfile.currentPoints || 0} pts (Tier: {selectedUser.studentProfile.tier || "BRONZE"})
                        </span>
                      </div>

                      <div>
                        <span className="text-slate-400 block font-semibold uppercase text-[10px]">Wallet Balance</span>
                        <span className="font-bold text-emerald-700">₹{selectedUser.studentProfile.walletBalance || 0}</span>
                      </div>
                    </div>
                  </div>
                )}

                {selectedUser.teacherProfile && (
                  <div className="bg-white p-5 rounded-2xl border border-teal-200/80 shadow-2xs space-y-3.5">
                    <div className="flex items-center justify-between pb-2 border-b border-teal-100">
                      <span className="text-xs font-bold uppercase tracking-wider text-teal-900 flex items-center gap-2">
                        <BookOpen className="w-4 h-4 text-teal-700" />
                        Faculty Khidmat &amp; Academic Credentials
                      </span>
                      <span className="px-2 py-0.5 rounded font-bold bg-teal-100 text-teal-800 text-[10px]">
                        {selectedUser.teacherProfile.department || "Attalimiyah"}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                      <div>
                        <span className="text-slate-400 block font-semibold uppercase text-[10px]">Designation / Role Title</span>
                        <span className="font-bold text-slate-800 text-sm">{selectedUser.teacherProfile.roleTitle || "Mohtaram Asaatizah"}</span>
                      </div>

                      <div>
                        <span className="text-slate-400 block font-semibold uppercase text-[10px]">Khidmat Mauze</span>
                        <span className="font-bold text-emerald-800">{selectedUser.teacherProfile.khidmatMauze || "PAKHTI"}</span>
                      </div>

                      <div>
                        <span className="text-slate-400 block font-semibold uppercase text-[10px]">Department</span>
                        <span className="font-bold text-slate-800">{selectedUser.teacherProfile.department || "Attalimiyah"}</span>
                      </div>

                      <div>
                        <span className="text-slate-400 block font-semibold uppercase text-[10px]">Khidmat Years</span>
                        <span className="font-bold text-slate-800">{selectedUser.teacherProfile.khidmatYear || "—"} Years</span>
                      </div>

                      <div>
                        <span className="text-slate-400 block font-semibold uppercase text-[10px]">Farig Year &amp; Darajah</span>
                        <span className="font-bold text-slate-800">
                          {selectedUser.teacherProfile.farigYear || "—"} {selectedUser.teacherProfile.farigDarajah ? `· ${selectedUser.teacherProfile.farigDarajah}` : ""}
                        </span>
                      </div>

                      <div>
                        <span className="text-slate-400 block font-semibold uppercase text-[10px]">Al Jamea Degree</span>
                        <span className="font-bold text-slate-800">{selectedUser.teacherProfile.aljameaDegree || "—"}</span>
                      </div>

                      <div>
                        <span className="text-slate-400 block font-semibold uppercase text-[10px]">Hifz Status</span>
                        <span className="font-bold text-slate-800">
                          {selectedUser.teacherProfile.hifzStatus || "—"} {selectedUser.teacherProfile.hifzYear ? `(${selectedUser.teacherProfile.hifzYear})` : ""}
                        </span>
                      </div>

                      <div>
                        <span className="text-slate-400 block font-semibold uppercase text-[10px]">Portfolio Authority</span>
                        <span className="font-bold text-teal-800">
                          {selectedUser.teacherProfile.portfolioEnabled ? "Enabled" : "Standard"}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {selectedUser.parentProfile && (
                  <div className="bg-white p-5 rounded-2xl border border-rose-200/80 shadow-2xs space-y-3.5">
                    <div className="flex items-center justify-between pb-2 border-b border-rose-100">
                      <span className="text-xs font-bold uppercase tracking-wider text-rose-900 flex items-center gap-2">
                        <Heart className="w-4 h-4 text-rose-700" />
                        Parent &amp; Guardian Profile
                      </span>
                      <span className="px-2 py-0.5 rounded font-bold bg-rose-100 text-rose-800 text-[10px]">
                        {selectedUser.parentProfile.relationType || "Parent"}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                      <div>
                        <span className="text-slate-400 block font-semibold uppercase text-[10px]">Relationship Type</span>
                        <span className="font-bold text-slate-800">{selectedUser.parentProfile.relationType || "Parent"}</span>
                      </div>

                      <div>
                        <span className="text-slate-400 block font-semibold uppercase text-[10px]">Occupation</span>
                        <span className="font-bold text-slate-800">{selectedUser.parentProfile.occupation || "—"}</span>
                      </div>

                      <div>
                        <span className="text-slate-400 block font-semibold uppercase text-[10px]">Phone</span>
                        <span className="font-mono font-bold text-slate-800">{selectedUser.parentProfile.phone || "—"}</span>
                      </div>

                      <div>
                        <span className="text-slate-400 block font-semibold uppercase text-[10px]">Secondary Phone</span>
                        <span className="font-mono font-bold text-slate-800">{selectedUser.parentProfile.secondaryPhone || "—"}</span>
                      </div>
                    </div>

                    {selectedUser.parentProfile.notes && (
                      <div className="pt-2 border-t border-rose-100">
                        <span className="text-slate-400 block font-semibold uppercase text-[10px] mb-0.5">Administrative Notes</span>
                        <p className="text-slate-700 bg-rose-50/50 p-2.5 rounded-xl border border-rose-100 font-medium">
                          {selectedUser.parentProfile.notes}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* ── SECTION 4: LINKED RELATIONS (ASATEEZAH, PARENTS, CHILDREN) ── */}
                {selectedUser.studentProfile && (
                  <div className="bg-white p-5 rounded-2xl border border-emerald-200/80 shadow-2xs space-y-3.5">
                    <div className="flex items-center justify-between pb-2 border-b border-emerald-100">
                      <span className="text-xs font-bold uppercase tracking-wider text-emerald-950 flex items-center gap-2">
                        <GraduationCap className="w-4 h-4 text-emerald-700" />
                        Assigned Asateezah &amp; Teachers (الأساتذة الكرام)
                      </span>
                      <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        Darajah {selectedUser.studentProfile.grade || "?"} {selectedUser.studentProfile.section || ""}
                      </span>
                    </div>

                    {selectedUser.studentProfile.linkedAsateezah && selectedUser.studentProfile.linkedAsateezah.length > 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {selectedUser.studentProfile.linkedAsateezah.map((u: any, idx: number) => (
                          <div key={idx} className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200/70 flex items-start gap-3">
                            <div className="w-8 h-8 rounded-lg bg-emerald-800 text-amber-200 flex items-center justify-center font-bold text-xs shrink-0">
                              👨‍🏫
                            </div>
                            <div className="min-w-0 flex-1">
                              <h5 className="font-bold text-emerald-950 text-xs truncate">{u.name}</h5>
                              <p className="text-[11px] text-emerald-700 font-semibold">{u.roleTitle || "Class Teacher"} · {u.department || "Attalimiyah"}</p>
                              <div className="flex items-center gap-2 mt-1 text-[10px] text-slate-500 font-mono flex-wrap">
                                {u.its && <span>ITS: {u.its}</span>}
                                {u.mobile && <span>📞 {u.mobile}</span>}
                                {u.email && <span className="truncate max-w-[150px]">✉️ {u.email}</span>}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-slate-400 italic">No assigned faculty records linked yet.</p>
                    )}

                    {/* Linked Parents */}
                    <div className="pt-3 border-t border-slate-100">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-700 block mb-2 flex items-center gap-1.5">
                        <Heart className="w-3.5 h-3.5 text-rose-600" />
                        Linked Parents (الأولياء)
                      </span>
                      {selectedUser.studentProfile.parentLinks && selectedUser.studentProfile.parentLinks.length > 0 ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {selectedUser.studentProfile.parentLinks.map((pl: any, idx: number) => (
                            <div key={idx} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                              <div>
                                <span className="font-bold text-slate-800 block text-xs">{pl.parent?.user?.firstName} {pl.parent?.user?.lastName}</span>
                                <span className="text-[10px] text-slate-500 font-mono">{pl.parent?.user?.email}</span>
                              </div>
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                                {pl.relationship || "Parent"}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-slate-400 text-xs italic">
                          Father: {selectedUser.studentProfile.fatherName || "—"} ({selectedUser.studentProfile.fatherPhone || "No phone"}) · Mother: {selectedUser.studentProfile.motherName || "—"}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {selectedUser.teacherProfile && selectedUser.teacherProfile.classes && selectedUser.teacherProfile.classes.length > 0 && (
                  <div className="bg-white p-5 rounded-2xl border border-teal-200/80 shadow-2xs space-y-3">
                    <span className="text-xs font-bold uppercase tracking-wider text-teal-950 flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-teal-700" />
                      Assigned Teaching Classes &amp; Workload
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {selectedUser.teacherProfile.classes.map((cls: any, idx: number) => (
                        <div key={idx} className="p-2.5 rounded-xl bg-teal-50/50 border border-teal-200 flex items-center justify-between">
                          <div>
                            <span className="font-bold text-teal-950 text-xs block">{cls.name || `Darajah ${cls.grade}${cls.section ? ` ${cls.section}` : ""}`}</span>
                            <span className="text-[10.5px] text-teal-700 font-semibold">{cls.subject || "Taaleem"}{cls.roomNumber ? ` · Room ${cls.roomNumber}` : ""}</span>
                          </div>
                          <Badge className="bg-teal-700 text-white text-[10px]">Darajah {cls.grade}{cls.section}</Badge>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {selectedUser.parentProfile && selectedUser.parentProfile.studentLinks && selectedUser.parentProfile.studentLinks.length > 0 && (
                  <div className="bg-white p-5 rounded-2xl border border-rose-200/80 shadow-2xs space-y-3">
                    <span className="text-xs font-bold uppercase tracking-wider text-rose-950 flex items-center gap-2">
                      <Users className="w-4 h-4 text-rose-700" />
                      Linked Children / Talabat (الأبناء الطلبة)
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {selectedUser.parentProfile.studentLinks.map((l: any, idx: number) => (
                        <div key={idx} className="p-3 rounded-xl bg-rose-50/50 border border-rose-200 flex items-center gap-3">
                          <Avatar className="w-10 h-10 rounded-xl border border-rose-300 shrink-0">
                            {l.student?.user?.avatarUrl ? <AvatarImage src={l.student.user.avatarUrl} /> : null}
                            <AvatarFallback className="bg-rose-700 text-white font-bold text-xs">
                              {getInitials(l.student?.user?.firstName, l.student?.user?.lastName)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0 flex-1">
                            <h5 className="font-bold text-rose-950 text-xs truncate">
                              {l.student?.user?.firstName} {l.student?.user?.lastName}
                            </h5>
                            <p className="text-[10.5px] text-rose-700 font-mono">
                              ITS: {l.student?.its || l.student?.studentId} · Darajah {l.student?.grade}{l.student?.section}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* ── SECTION 5: CREDENTIALS & BIOMETRICS ── */}
                <div className="p-4 rounded-2xl bg-amber-50/80 border border-amber-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <span className="text-xs font-bold text-amber-950 uppercase flex items-center gap-1.5">
                      <KeyRound className="w-4 h-4 text-amber-700" />
                      Security Credentials &amp; Biometric Identifier
                    </span>
                    <div className="flex items-center gap-3 flex-wrap text-xs">
                      <span className="text-slate-600">
                        Password: <strong className="font-mono text-amber-950 text-sm ml-1">{selectedUser.plainPassword || "Protected (Bcrypt Hash)"}</strong>
                      </span>
                      {(selectedUser.studentProfile?.biometricHash || selectedUser.teacherProfile?.biometricHash) && (
                        <span className="text-slate-600">
                          Biometric ID: <strong className="font-mono text-slate-800 ml-1">{selectedUser.studentProfile?.biometricHash || selectedUser.teacherProfile?.biometricHash}</strong>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => copyToClipboard(selectedUser.plainPassword || "Protected (Bcrypt Hash)", "Password")}
                      className="border-amber-300 text-amber-900 hover:bg-amber-100 text-xs font-bold gap-1"
                    >
                      <Copy className="w-3.5 h-3.5" /> Copy Password
                    </Button>
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="p-4 bg-slate-100 border-t border-slate-200 flex items-center justify-between shrink-0">
                <span className="text-[11px] text-slate-500 font-medium">
                  Created {new Date(selectedUser.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                </span>
                <ModalClose asChild>
                  <Button variant="outline" size="sm" className="font-bold">
                    Close Details
                  </Button>
                </ModalClose>
              </div>
            </div>
          )}
        </ModalContent>
      </Modal>

      {/* Printable Pass Slip Modal */}
      <Modal open={!!slipUser} onOpenChange={() => setSlipUser(null)}>
        <ModalContent className="max-w-md print-credential-slip">
          <ModalHeader className="border-b border-gray-100 pb-3">
            <ModalTitle className="flex items-center justify-between">
              <span className="text-base font-bold text-gray-900">Institutional Access Pass</span>
              <Badge className="text-xs bg-emerald-100 text-emerald-900 border-emerald-300 font-bold uppercase">
                {slipUser?.role}
              </Badge>
            </ModalTitle>
          </ModalHeader>
          {slipUser && (
            <div className="space-y-4 py-3">
              <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-800 to-teal-950 text-white shadow-md relative overflow-hidden">
                <div className="relative z-10 flex items-center gap-3.5">
                  <Avatar className="w-14 h-14 rounded-xl border-2 border-amber-400">
                    {slipUser.avatarUrl ? <AvatarImage src={slipUser.avatarUrl} /> : null}
                    <AvatarFallback className="bg-amber-500 text-white font-bold text-lg">
                      {getInitials(slipUser.firstName, slipUser.lastName)}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <h4 className="font-bold text-base text-white">{slipUser.firstName} {slipUser.lastName}</h4>
                    <p className="text-xs text-emerald-200 font-mono">{slipUser.email}</p>
                    <p className="text-[11px] text-amber-300 font-bold mt-0.5">
                      {slipUser.studentProfile?.its ? `ITS: ${slipUser.studentProfile.its}` :
                       slipUser.teacherProfile?.employeeId ? `ID: ${slipUser.teacherProfile.employeeId}` :
                       slipUser.parentProfile?.phone ? `Phone: ${slipUser.parentProfile.phone}` : "Darse Burhani Member"}
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-2 p-3.5 rounded-xl bg-gray-50 border border-gray-200 text-xs">
                <div className="flex justify-between py-1 border-b border-gray-200">
                  <span className="text-gray-500 font-medium">Login Portal:</span>
                  <span className="font-mono font-bold text-emerald-800">{window.location.origin}/login</span>
                </div>
                <div className="flex justify-between py-1 border-b border-gray-200">
                  <span className="text-gray-500 font-medium">Username / ITS:</span>
                  <span className="font-mono font-bold text-gray-900">{slipUser.email}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-gray-500 font-medium">Temporary Password:</span>
                  <span className="font-mono font-black text-amber-900 bg-amber-100 px-2 py-0.5 rounded border border-amber-300">
                    {slipUser.plainPassword || "Protected (Bcrypt Hash)"}
                  </span>
                </div>
              </div>

              <p className="text-[11px] text-gray-500 text-center">
                Please keep this credential pass confidential. You may change your password after logging in.
              </p>

              <ModalFooter className="no-print pt-2">
                <ModalClose asChild>
                  <Button variant="outline" size="sm">Close</Button>
                </ModalClose>
                <Button
                  size="sm"
                  onClick={() => window.print()}
                  className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold gap-1"
                >
                  <Printer className="w-4 h-4" /> Print Pass Slip
                </Button>
              </ModalFooter>
            </div>
          )}
        </ModalContent>
      </Modal>

      {/* Create Member Modal */}
      <Modal open={showCreateModal} onOpenChange={setShowCreateModal}>
        <ModalContent className="max-w-2xl">
          <ModalHeader>
            <ModalTitle className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl fatimi-gold-accent flex items-center justify-center text-white">
                <Plus className="w-4 h-4" />
              </div>
              Register New Institutional Member
            </ModalTitle>
          </ModalHeader>
          <form onSubmit={handleCreateUser} className="space-y-4 py-2">
            {/* Role Switcher */}
            <div>
              <label className="text-xs font-bold text-gray-700 uppercase tracking-wider block mb-1">
                Select Member Role *
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { id: "STUDENT", label: "Talabat (Student)", icon: GraduationCap },
                  { id: "TEACHER", label: "Faculty (Teacher)", icon: BookOpen },
                  { id: "PARENT", label: "Parent / Guardian", icon: Heart },
                  { id: "ADMIN", label: "Administrator", icon: Shield },
                ].map((r) => {
                  const Icon = r.icon;
                  const isSel = createRole === r.id;
                  return (
                    <button
                      type="button"
                      key={r.id}
                      onClick={() => setCreateRole(r.id)}
                      className={`flex flex-col items-center justify-center p-2.5 rounded-xl border text-xs font-bold transition-all ${
                        isSel
                          ? "bg-emerald-50 border-[#b8541e] text-[#b8541e] shadow-xs"
                          : "border-gray-200 text-gray-600 hover:bg-gray-50"
                      }`}
                    >
                      <Icon className={`w-4 h-4 mb-1 ${isSel ? "text-[#b8541e]" : "text-gray-400"}`} />
                      <span>{r.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-gray-700">First Name *</label>
                <input
                  type="text"
                  required
                  value={createForm.firstName}
                  onChange={(e) => setCreateForm({ ...createForm, firstName: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm focus:border-emerald-600 outline-none"
                  placeholder="e.g. Murtaza"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-700">Last Name *</label>
                <input
                  type="text"
                  required
                  value={createForm.lastName}
                  onChange={(e) => setCreateForm({ ...createForm, lastName: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm focus:border-emerald-600 outline-none"
                  placeholder="e.g. Hamid"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-gray-700">Official Email *</label>
                <input
                  type="email"
                  required
                  value={createForm.email}
                  onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm font-mono focus:border-emerald-600 outline-none"
                  placeholder="murtaza@darseburhani.com"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-700">Initial Password *</label>
                <input
                  type="text"
                  required
                  value={createForm.password}
                  onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm font-mono focus:border-emerald-600 outline-none"
                  placeholder="e.g. Burhani@2026"
                />
              </div>
            </div>

            {/* Talabat Specific Fields */}
            {createRole === "STUDENT" && (
              <div className="space-y-3 p-3.5 rounded-2xl bg-emerald-50/50 border border-emerald-100">
                <p className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
                  <GraduationCap className="w-4 h-4 text-emerald-700" /> Talabat Academic Details
                </p>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="text-xs font-medium text-emerald-950">ITS Number</label>
                    <input
                      type="text"
                      value={createForm.its}
                      onChange={(e) => setCreateForm({ ...createForm, its: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-200 text-sm font-mono bg-white"
                      placeholder="30345678"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-emerald-950">TR Number</label>
                    <input
                      type="text"
                      value={createForm.trNo}
                      onChange={(e) => setCreateForm({ ...createForm, trNo: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-200 text-sm font-mono bg-white"
                      placeholder="TR-102"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-emerald-950">Grade / Sanah</label>
                    <select
                      value={createForm.grade}
                      onChange={(e) => setCreateForm({ ...createForm, grade: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-200 text-sm bg-white"
                    >
                      <option value="1">Grade 1 (Ula)</option>
                      <option value="2">Grade 2</option>
                      <option value="3">Grade 3</option>
                      <option value="4">Grade 4</option>
                      <option value="5">Grade 5 (Khamisa)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="text-xs font-medium text-emerald-950">Section</label>
                    <select
                      value={createForm.section}
                      onChange={(e) => setCreateForm({ ...createForm, section: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-200 text-sm bg-white"
                    >
                      <option value="A">Section A</option>
                      <option value="B">Section B</option>
                      <option value="C">Section C</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-emerald-950">Hometown / Watan</label>
                    <input
                      type="text"
                      value={createForm.watan}
                      onChange={(e) => setCreateForm({ ...createForm, watan: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-200 text-sm bg-white"
                      placeholder="Surat"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-emerald-950">Blood Group</label>
                    <select
                      value={createForm.bloodGroup}
                      onChange={(e) => setCreateForm({ ...createForm, bloodGroup: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-200 text-sm bg-white font-mono"
                    >
                      <option value="A+">A+</option>
                      <option value="A-">A-</option>
                      <option value="B+">B+</option>
                      <option value="B-">B-</option>
                      <option value="O+">O+</option>
                      <option value="O-">O-</option>
                      <option value="AB+">AB+</option>
                      <option value="AB-">AB-</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* Faculty Specific Fields */}
            {createRole === "TEACHER" && (
              <div className="space-y-3 p-3.5 rounded-2xl bg-amber-50/50 border border-amber-100">
                <p className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-amber-700" /> Faculty Khidmat Details
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-amber-950">ITS / Employee ID</label>
                    <input
                      type="text"
                      value={createForm.employeeId}
                      onChange={(e) => setCreateForm({ ...createForm, employeeId: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-amber-200 text-sm font-mono bg-white"
                      placeholder="TCH-2026"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-amber-950">Department</label>
                    <input
                      type="text"
                      value={createForm.department}
                      onChange={(e) => setCreateForm({ ...createForm, department: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-amber-200 text-sm bg-white"
                      placeholder="Attalimiyah"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-amber-950">Khidmat Mauze</label>
                    <input
                      type="text"
                      value={createForm.khidmatMauze}
                      onChange={(e) => setCreateForm({ ...createForm, khidmatMauze: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-amber-200 text-sm bg-white"
                      placeholder="PAKHTI"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-amber-950">Mobile Number</label>
                    <input
                      type="text"
                      value={createForm.phone}
                      onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-amber-200 text-sm font-mono bg-white"
                      placeholder="+91 9876543210"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Parent Specific Fields */}
            {createRole === "PARENT" && (
              <div className="space-y-3 p-3.5 rounded-2xl bg-rose-50/50 border border-rose-100">
                <p className="text-xs font-bold text-rose-950 flex items-center gap-1.5">
                  <Heart className="w-4 h-4 text-rose-700" /> Parent Family Details
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-rose-950">Contact Phone *</label>
                    <input
                      type="text"
                      value={createForm.phone}
                      onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-rose-200 text-sm font-mono bg-white"
                      placeholder="+91 9876543210"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-rose-950">Relationship</label>
                    <select
                      value={createForm.relationType}
                      onChange={(e) => setCreateForm({ ...createForm, relationType: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-rose-200 text-sm bg-white"
                    >
                      <option value="Father">Father (Walid)</option>
                      <option value="Mother">Mother (Walida)</option>
                      <option value="Guardian">Guardian (Wali)</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-rose-950">Occupation</label>
                    <input
                      type="text"
                      value={createForm.occupation}
                      onChange={(e) => setCreateForm({ ...createForm, occupation: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-rose-200 text-sm bg-white"
                      placeholder="Business / Professional"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-rose-950">City / Watan</label>
                    <input
                      type="text"
                      value={createForm.watan}
                      onChange={(e) => setCreateForm({ ...createForm, watan: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-rose-200 text-sm bg-white"
                      placeholder="Mumbai"
                    />
                  </div>
                </div>
              </div>
            )}

            <ModalFooter className="pt-2">
              <ModalClose asChild>
                <Button variant="outline" size="sm" type="button" className="border-gray-200">
                  Cancel
                </Button>
              </ModalClose>
              <Button
                type="submit"
                size="sm"
                disabled={saving || !createForm.email || !createForm.password || !createForm.firstName || !createForm.lastName}
                className="bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-700 hover:to-emerald-800 text-white font-bold gap-1.5 shadow-md"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                Create Member Profile
              </Button>
            </ModalFooter>
          </form>
        </ModalContent>
      </Modal>

      {/* Faculty Reassignment Modal */}
      <Modal open={showReassignModal} onOpenChange={setShowReassignModal}>
        <ModalContent className="max-w-lg">
          <ModalHeader>
            <ModalTitle className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <ArrowRightLeft className="w-4 h-4" />
              </div>
              Reassign Faculty Workload
            </ModalTitle>
          </ModalHeader>
          <div className="space-y-4 py-2">
            <p className="text-xs text-gray-600 bg-emerald-50 border border-emerald-100 rounded-xl p-3 leading-relaxed">
              Transfers <b>all subjects, timetable periods, classes, takhteet plans, hifz assignments, badal duties and portal authority</b> from one ustaz to another — so every subject and period follows the new faculty member everywhere (timetable, badal dropdown, takhteet &amp; all portal modules).
            </p>

            <div>
              <label className="text-xs font-bold text-gray-700 uppercase tracking-wider block mb-1">
                1. Outgoing Faculty (to be replaced)
              </label>
              <select
                value={reassignForm.sourceId}
                onChange={(e) => setReassignForm((p) => ({ ...p, sourceId: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm focus:border-emerald-600 outline-none bg-white"
              >
                <option value="">Select outgoing faculty…</option>
                {facultyList.map((u: any) => (
                  <option key={u.id} value={u.teacherProfile.id}>
                    {u.firstName} {u.lastName}
                    {u.teacherProfile.employeeId ? ` (${u.teacherProfile.employeeId})` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-bold text-gray-700 uppercase tracking-wider block mb-1">
                2. Incoming Faculty (receives everything)
              </label>
              <select
                value={reassignForm.targetId}
                onChange={(e) => setReassignForm((p) => ({ ...p, targetId: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm focus:border-emerald-600 outline-none bg-white"
              >
                <option value="">Select incoming faculty…</option>
                {facultyList
                  .filter((u: any) => u.teacherProfile.id !== reassignForm.sourceId)
                  .map((u: any) => (
                    <option key={u.id} value={u.teacherProfile.id}>
                      {u.firstName} {u.lastName}
                      {u.teacherProfile.employeeId ? ` (${u.teacherProfile.employeeId})` : ""}
                    </option>
                  ))}
              </select>
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-gray-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={reassignForm.deactivateSource}
                onChange={(e) => setReassignForm((p) => ({ ...p, deactivateSource: e.target.checked }))}
                className="rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
              />
              Deactivate the outgoing faculty&apos;s login after transfer
            </label>
          </div>
          <ModalFooter>
            <Button variant="ghost" onClick={() => setShowReassignModal(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleReassignFaculty}
              disabled={reassigning || !reassignForm.sourceId || !reassignForm.targetId}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs gap-1.5"
            >
              {reassigning ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRightLeft className="w-4 h-4" />}
              Reassign Workload
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      {/* ── Universal Profile Edit Modal (For Teachers, Parents, Admins) ── */}
      <UniversalUserProfileEditModal
        user={editingUser}
        open={!!editingUser}
        onOpenChange={(o) => { if (!o) setEditingUser(null); }}
        onSaved={loadAllUsers}
      />

      {/* ── Redesigned Talabat Profile Edit Modal (For Students) ── */}
      <TalabatProfileEditModal
        student={editingStudent}
        open={!!editingStudent}
        onOpenChange={(o) => { if (!o) setEditingStudent(null); }}
        onSaved={loadAllUsers}
      />

      {/* Admin Reset Password Modal */}
      <Modal open={!!resetModalUser} onOpenChange={() => setResetModalUser(null)}>
        <ModalContent className="max-w-md">
          <ModalHeader>
            <ModalTitle className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-500 to-amber-600 flex items-center justify-center shadow-md text-white">
                <KeyRound className="w-4 h-4" />
              </div>
              Reset Account Password
            </ModalTitle>
          </ModalHeader>
          {resetModalUser && (
            <form onSubmit={handleAdminResetPassword} className="space-y-4 py-2">
              <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200/80 space-y-1">
                <div className="flex items-center justify-between">
                  <p className="font-bold text-gray-900 text-sm">{resetModalUser.firstName} {resetModalUser.lastName}</p>
                  <Badge className="text-[10px] bg-white text-amber-800 border-amber-300 font-bold">
                    {resetModalUser.role}
                  </Badge>
                </div>
                <p className="text-xs text-gray-600 font-mono">{resetModalUser.email}</p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="adminResetPasswordInput" className="text-xs font-semibold text-gray-700 uppercase tracking-wider block">
                    New Password *
                  </label>
                  <button
                    type="button"
                    onClick={generateRandomPassword}
                    className="text-xs font-medium text-amber-700 hover:text-amber-900 flex items-center gap-1 hover:underline"
                  >
                    <RefreshCw className="w-3 h-3" /> Generate Random
                  </button>
                </div>
                <input
                  id="adminResetPasswordInput"
                  type="text"
                  value={resetPassword}
                  onChange={(e) => setResetPassword(e.target.value)}
                  placeholder="Enter new password (min. 6 characters)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm font-mono focus:border-amber-500 focus:ring-2 focus:ring-amber-100 outline-none transition-all font-bold"
                  required
                  minLength={6}
                />
              </div>

              <div className="rounded-xl bg-gray-50 p-3 border border-gray-200 text-xs text-gray-500 space-y-1">
                <p className="font-semibold text-gray-700">Security Note:</p>
                <p>
                  Resetting the password immediately updates the user&apos;s hash and terminates all currently active login sessions across devices.
                </p>
              </div>

              <ModalFooter className="pt-2">
                <ModalClose asChild>
                  <Button variant="outline" size="sm" type="button" className="border-gray-200">
                    Cancel
                  </Button>
                </ModalClose>
                <Button
                  type="submit"
                  size="sm"
                  disabled={resettingPassword || !resetPassword.trim()}
                  className="bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white font-bold gap-1.5 shadow-md"
                >
                  {resettingPassword ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                  Confirm Reset
                </Button>
              </ModalFooter>
            </form>
          )}
        </ModalContent>
      </Modal>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════
   CARD 1: TALABAT (STUDENT) CARD
   Academic ID Badge with Gold/Emerald Fatimi Motif, points tier & credentials
   ══════════════════════════════════════════════════════════════════════ */
function TalabatCard({
  user,
  showPassword,
  onToggleShowPassword,
  onEdit,
  onResetPassword,
  onDeleteProfile,
  onViewDetails,
  onPrintSlip,
  onCopy,
  copiedText,
}: any) {
  const sp = user.studentProfile || {};
  const isHafiz = sp.status === "HAFIZ";
  const pwd = user.plainPassword || "Protected (Bcrypt Hash)";

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -3 }}
      transition={{ duration: 0.2 }}
      className="group relative bg-white rounded-3xl border border-emerald-100 shadow-sm hover:shadow-xl transition-all duration-300 overflow-hidden flex flex-col justify-between"
    >
      {/* Top Academic Ribbon */}
      <div className={`px-5 py-2.5 flex items-center justify-between text-xs font-bold ${
        isHafiz
          ? "bg-gradient-to-r from-amber-500 via-yellow-500 to-amber-600 text-white shadow-inner"
          : "bg-gradient-to-r from-[#b8541e] to-[#8a3e14] text-white"
      }`}>
        <div className="flex items-center gap-1.5">
          {isHafiz ? (
            <>
              <Crown className="w-3.5 h-3.5 text-yellow-100 fill-yellow-200" />
              <span>HAFIZ AL-QURAN {sp.hafizYear ? `(${sp.hafizYear} H)` : ""}</span>
            </>
          ) : (
            <>
              <BookOpen className="w-3.5 h-3.5 text-emerald-200" />
              <span>TALABAT (SANAH)</span>
            </>
          )}
        </div>
        <div className="flex items-center gap-1">
          <span className="bg-white/20 backdrop-blur-sm px-2 py-0.5 rounded-full text-[10px] font-extrabold tracking-wider uppercase">
            Grade {sp.grade || "Rabea"}{sp.section ? `-${sp.section}` : ""}
          </span>
        </div>
      </div>

      <div className="p-5 space-y-4 flex-1">
        {/* Student Portrait & Primary Info */}
        <div className="flex items-start gap-4">
          <div className="relative shrink-0">
            <Avatar className={`w-16 h-16 rounded-2xl border-2 shadow-md ${
              isHafiz ? "border-amber-400 ring-2 ring-amber-200/50" : "border-[#b8541e] ring-2 ring-emerald-100"
            }`}>
              {user.avatarUrl ? (
                <AvatarImage src={user.avatarUrl} alt={user.firstName} className="object-cover object-center" />
              ) : null}
              <AvatarFallback className="bg-gradient-to-br from-[#b8541e] to-[#8a3e14] text-white font-black text-lg">
                {getInitials(user.firstName, user.lastName)}
              </AvatarFallback>
            </Avatar>
            <span className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full border-2 border-white ${
              user.isActive ? "bg-emerald-500" : "bg-gray-400"
            }`} title={user.isActive ? "Active Account" : "Inactive"} />
          </div>

          <div className="min-w-0 flex-1">
            <h3 className="font-display font-bold text-gray-900 text-base leading-snug group-hover:text-[#b8541e] transition-colors truncate">
              {user.firstName} {user.lastName}
            </h3>
            
            <div className="flex items-center gap-2 mt-1.5 flex-wrap">
              <button
                onClick={() => onCopy(sp.its || sp.studentId || "", "ITS")}
                className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold bg-emerald-50 hover:bg-emerald-100 text-[#b8541e] px-2 py-0.5 rounded-md border border-emerald-200 transition-colors"
                title="Click to copy ITS"
              >
                <span>ITS: {sp.its || sp.studentId || "—"}</span>
                {copiedText === (sp.its || sp.studentId) ? <Check className="w-2.5 h-2.5 text-emerald-600" /> : <Copy className="w-2.5 h-2.5 opacity-60" />}
              </button>

              {sp.trNo && (
                <span className="font-mono text-[10px] text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded border border-gray-200">
                  TR: {sp.trNo}
                </span>
              )}
            </div>

            <p className="text-xs text-gray-500 mt-1 truncate font-mono" title={user.email}>
              {user.email}
            </p>
          </div>
        </div>

        {/* Credentials Bar (Admin Visibility) */}
        <div className="flex items-center justify-between bg-amber-50/70 p-2.5 rounded-xl border border-amber-200/70 text-xs">
          <div className="flex items-center gap-1.5 min-w-0">
            <KeyRound className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span className="text-[10px] uppercase font-bold text-amber-900 tracking-wider shrink-0">Password:</span>
            <span className="font-mono font-bold text-amber-950 bg-white px-2 py-0.5 rounded border border-amber-200/80 truncate">
              {showPassword ? pwd : "••••••••"}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0 ml-2">
            <button
              type="button"
              onClick={onToggleShowPassword}
              className="p-1 hover:bg-amber-100 rounded text-amber-800 transition-colors"
              title={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff className="w-3.5 h-3.5 text-amber-700" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => onCopy(pwd, "Password")}
              className="p-1 hover:bg-amber-100 rounded text-amber-800 transition-colors"
              title="Copy password"
            >
              {copiedText === pwd ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Academic & Personal Indicators */}
        <div className="grid grid-cols-2 gap-2 pt-1 border-t border-gray-100 text-xs">
          <div className="flex items-center gap-1.5 text-gray-600 bg-emerald-50/40 p-2 rounded-xl border border-emerald-100/50">
            <Award className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <div className="truncate">
              <span className="text-[10px] uppercase font-bold text-gray-400 block">Performance</span>
              <span className="font-semibold text-gray-800">{sp.currentPoints ?? 0} Points</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-gray-600 bg-emerald-50/40 p-2 rounded-xl border border-emerald-100/50">
            <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <div className="truncate">
              <span className="text-[10px] uppercase font-bold text-gray-400 block">Hometown / Watan</span>
              <span className="font-semibold text-gray-800">{sp.watan || sp.residentCity || "Unassigned"}</span>
            </div>
          </div>
        </div>

        {/* Family & Blood Group */}
        <div className="flex items-center justify-between text-[11px] text-gray-500 pt-1">
          <div className="flex items-center gap-1.5 truncate">
            {sp.fatherName && (
              <span className="text-gray-600 truncate" title={`Father: ${sp.fatherName}`}>
                Walid: <span className="font-medium text-gray-800">{sp.fatherName.split(" ")[0]}</span>
              </span>
            )}
          </div>
          {sp.bloodGroup && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 font-bold border border-rose-200 shrink-0">
              <Droplet className="w-3 h-3 text-rose-500" />
              {sp.bloodGroup}
            </span>
          )}
        </div>
      </div>

      {/* Footer Action Strip */}
      <div className="px-5 py-3 bg-gray-50/80 border-t border-gray-100 flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <button
            onClick={onPrintSlip}
            className="text-[11px] text-blue-700 hover:text-blue-900 font-bold hover:underline flex items-center gap-1"
            title="Generate Student Login Pass Slip"
          >
            <QrCode className="w-3 h-3" /> Pass Slip
          </button>
          <button
            onClick={onViewDetails}
            className="text-[11px] text-emerald-700 hover:text-emerald-900 font-bold hover:underline flex items-center gap-1"
          >
            <Info className="w-3 h-3" /> Details
          </button>
          <span className="text-gray-300">•</span>
          <a
            href={`/talabat/profile?userId=${user.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[11px] text-emerald-700 hover:text-emerald-900 font-bold hover:underline flex items-center gap-1"
            title="Edit Full Student Profile"
          >
            <ExternalLink className="w-3 h-3" /> Profile
          </a>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {onResetPassword && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => onResetPassword(user)}
              className="h-7 px-2 text-xs text-amber-800 border-amber-200 hover:bg-amber-50"
              title="Reset Password"
            >
              <KeyRound className="w-3 h-3 mr-1 text-amber-600" /> Reset
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => onEdit(user)}
            className="h-7 px-2 text-xs text-gray-700 border-gray-200 hover:bg-emerald-50 hover:text-[#b8541e]"
          >
            <Pencil className="w-3 h-3 mr-1" /> Edit
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onDeleteProfile(user.id)}
            className="h-7 px-2 text-xs text-red-500 hover:text-red-700 hover:bg-red-50 flex items-center gap-1"
          >
            <Trash2 className="w-3 h-3" />
          </Button>
        </div>
      </div>
    </motion.div>
  );
}

/* ══════════════════════════════════════════════════════════════════════
   CARD 2: FACULTY (TEACHER / KHIDMAT GUZAR) CARD
   Royal Scholar Card with Emerald Velvet, Gold Arch, Mauze & Portfolio
   ══════════════════════════════════════════════════════════════════════ */
function FacultyCard({
  user,
  showPassword,
  onToggleShowPassword,
  onEdit,
  onResetPassword,
  onDeleteProfile,
  onTogglePortfolio,
  onViewDetails,
  onPrintSlip,
  onCopy,
  copiedText,
}: any) {
  const pathname = usePathname();
  const tp = user.teacherProfile || {};
  const isPortfolio = Boolean(tp.portfolioEnabled);
  const pwd = user.plainPassword || "Protected (Bcrypt Hash)";

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -3 }}
      transition={{ duration: 0.2 }}
      className="group relative bg-white rounded-3xl border-2 border-emerald-600/30 shadow-md hover:shadow-2xl transition-all duration-300 overflow-hidden flex flex-col justify-between"
    >
      {/* Royal Scholar Header Banner */}
      <div className="bg-gradient-to-r from-[#1c1c1c] via-[#8a3e14] to-[#b8541e] p-4 pb-12 relative text-white">
        <div className="absolute top-0 right-0 w-32 h-32 opacity-10 pointer-events-none">
          <svg viewBox="0 0 100 100" className="w-full h-full">
            <polygon points="50,0 63,38 100,50 63,62 50,100 37,62 0,50 37,38" fill="#d4af37" />
          </svg>
        </div>

        <div className="relative z-10 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 bg-white/15 backdrop-blur-md px-2.5 py-1 rounded-full border border-white/20">
            <Building2 className="w-3.5 h-3.5 text-amber-300" />
            <span className="font-bold tracking-wide">{tp.khidmatMauze || "PAKHTI"}</span>
          </div>

          <div className="flex items-center gap-2">
            {tp.khidmatYear && (
              <span className="bg-amber-400/25 border border-amber-300/40 text-amber-200 px-2 py-0.5 rounded-full text-[10px] font-bold">
                {tp.khidmatYear} Yrs Khidmat
              </span>
            )}
            {tp.farigYear && (
              <span className="bg-white/20 text-emerald-100 px-2 py-0.5 rounded-full text-[10px] font-bold">
                Farig {tp.farigYear}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Floating Avatar & Details Body */}
      <div className="px-5 pb-5 pt-0 -mt-8 flex-1 space-y-3.5 relative z-10">
        <div className="flex items-end gap-3.5">
            <div className="relative shrink-0">
              <div className="w-20 h-20 rounded-2xl overflow-hidden border-4 border-white shadow-xl ring-2 ring-[#d4af37]/70">
                {(tp.photoUrl || user.avatarUrl) ? (
                  <ProfilePhoto
                    src={tp.photoUrl || user.avatarUrl}
                    alt={`${user.firstName} ${user.lastName}`}
                    loading="eager"
                    decoding="async"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#b8541e] to-[#1c1c1c] text-amber-300 font-black text-2xl">
                    {getInitials(user.firstName, user.lastName)}
                  </div>
                )}
              </div>
              <span
                className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full border-2 border-white ${
                  user.isActive ? "bg-emerald-500" : "bg-gray-400"
                }`}
                title={user.isActive ? "Active Account" : "Inactive"}
              />
            </div>

          <div className="min-w-0 flex-1 pb-1">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#b8541e] bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 inline-block mb-1">
              {tp.department || tp.subCategory || "Attalimiyah Faculty"}
            </span>
            <h3 className="font-display font-extrabold text-gray-900 text-base leading-snug truncate" title={`${user.firstName} ${user.lastName}`}>
              {user.firstName} {user.lastName}
            </h3>
          </div>
        </div>

        {/* Identification & Credentials Bar */}
        <div className="bg-emerald-50/50 p-3 rounded-2xl border border-emerald-100/70 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-gray-500 font-medium">ITS / Employee ID:</span>
            <button
              onClick={() => onCopy(tp.its || tp.employeeId || "", "ITS")}
              className="font-mono font-bold text-[#b8541e] hover:underline flex items-center gap-1 bg-white px-2 py-0.5 rounded border border-emerald-200"
            >
              <span>{tp.its || tp.employeeId || "—"}</span>
              {copiedText === (tp.its || tp.employeeId) ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3 opacity-60" />}
            </button>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-gray-500 font-medium flex items-center gap-1">
              <Mail className="w-3 h-3 text-emerald-600" /> Email:
            </span>
            <button
              onClick={() => onCopy(user.email, "Email")}
              className="font-mono text-gray-800 truncate max-w-[160px] hover:text-[#b8541e]"
              title={user.email}
            >
              {user.email}
            </button>
          </div>

          {/* Admin Password View */}
          <div className="flex items-center justify-between pt-1 border-t border-emerald-100">
            <span className="text-gray-500 font-medium flex items-center gap-1">
              <KeyRound className="w-3 h-3 text-amber-600" /> Password:
            </span>
            <div className="flex items-center gap-1">
              <span className="font-mono font-bold text-amber-950 bg-amber-50/80 px-2 py-0.5 rounded border border-amber-200">
                {showPassword ? pwd : "••••••••"}
              </span>
              <button
                type="button"
                onClick={onToggleShowPassword}
                className="p-1 hover:bg-emerald-100/70 rounded text-emerald-800 transition-colors"
                title={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff className="w-3 h-3 text-amber-700" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => onCopy(pwd, "Password")}
                className="p-1 hover:bg-emerald-100/70 rounded text-emerald-800 transition-colors"
                title="Copy password"
              >
                {copiedText === pwd ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
              </button>
            </div>
          </div>

          {tp.mobile && (
            <div className="flex items-center justify-between">
              <span className="text-gray-500 font-medium flex items-center gap-1">
                <Phone className="w-3 h-3 text-emerald-600" /> Contact:
              </span>
              <a href={`tel:${tp.mobile}`} className="font-mono font-medium text-gray-800 hover:text-emerald-700">
                {tp.mobile}
              </a>
            </div>
          )}
        </div>

        {/* Page & Portal Permissions Bar */}
        <div className="flex items-center justify-between bg-emerald-50/70 p-2.5 rounded-xl border border-emerald-200/80">
          <div className="flex items-center gap-1.5 text-xs text-emerald-900 font-semibold">
            <Shield className="w-3.5 h-3.5 text-emerald-700" />
            <span>Page Authority</span>
          </div>
          <Link href={pathname.startsWith("/teacher") ? `/teacher/portal-assignments?teacherId=${user.id}` : `/admin/portal-assignments?teacherId=${user.id}`}>
            <Button
              size="sm"
              variant="outline"
              className="h-6 text-[11px] px-2.5 rounded-lg bg-white border-emerald-300 text-emerald-800 hover:bg-emerald-100 font-bold"
            >
              Assign Pages
            </Button>
          </Link>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="px-5 py-3 bg-gray-50/90 border-t border-gray-100 flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <button
            onClick={onPrintSlip}
            className="text-[11px] text-blue-700 hover:text-blue-900 font-bold hover:underline flex items-center gap-1"
            title="Generate Faculty Login Pass Slip"
          >
            <QrCode className="w-3 h-3" /> Pass Slip
          </button>
          <span className="text-gray-300">•</span>
          <a
            href={`/teacher/profile?userId=${user.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[11px] text-emerald-700 hover:text-emerald-900 font-bold hover:underline flex items-center gap-1"
          >
            <ExternalLink className="w-3 h-3" /> Profile
          </a>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {onResetPassword && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => onResetPassword(user)}
              className="h-7 px-2 text-xs text-amber-800 border-amber-200 hover:bg-amber-50"
              title="Reset Password"
            >
              <KeyRound className="w-3 h-3 mr-1 text-amber-600" /> Reset
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => onEdit(user)}
            className="h-7 px-2 text-xs text-gray-700 border-gray-200 hover:bg-emerald-50 hover:text-[#b8541e]"
          >
            <Pencil className="w-3 h-3 mr-1" /> Edit
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onDeleteProfile(user.id)}
            className="h-7 px-2 text-xs text-red-500 hover:text-red-700 hover:bg-red-50 flex items-center gap-1"
          >
            <Trash2 className="w-3 h-3" />
          </Button>
        </div>
      </div>
    </motion.div>
  );
}

/* ══════════════════════════════════════════════════════════════════════
   CARD 3: PARENT (FAMILY & GUARDIAN) CARD
   Warm Rose-Amber Family Card with Linked Children & Direct Contacts
   ══════════════════════════════════════════════════════════════════════ */
function ParentCard({
  user,
  showPassword,
  onToggleShowPassword,
  onEdit,
  onResetPassword,
  onDeleteProfile,
  onViewDetails,
  onPrintSlip,
  onCopy,
  copiedText,
}: any) {
  const pp = user.parentProfile || {};
  const children = pp.studentLinks || [];
  const pwd = user.plainPassword || "Protected (Bcrypt Hash)";

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -3 }}
      transition={{ duration: 0.2 }}
      className="group relative bg-white rounded-3xl border border-rose-100 shadow-sm hover:shadow-xl transition-all duration-300 overflow-hidden flex flex-col justify-between"
    >
      {/* Top Rose-Amber Family Ribbon */}
      <div className="bg-gradient-to-r from-rose-500 via-rose-600 to-amber-600 px-5 py-2.5 text-white flex items-center justify-between text-xs font-bold shadow-inner">
        <div className="flex items-center gap-1.5">
          <Heart className="w-3.5 h-3.5 text-rose-200 fill-rose-200" />
          <span>FAMILY GUARDIAN</span>
        </div>
        <span className="bg-white/20 backdrop-blur-sm px-2 py-0.5 rounded-full text-[10px] font-extrabold tracking-wider uppercase">
          {children.length} {children.length === 1 ? "Child Linked" : "Children Linked"}
        </span>
      </div>

      <div className="p-5 space-y-4 flex-1">
        {/* Parent Portrait & Contacts */}
        <div className="flex items-start gap-4">
          <Avatar className="w-14 h-14 rounded-2xl border-2 border-rose-200 ring-2 ring-rose-50 shrink-0 shadow-sm">
            {user.avatarUrl ? <AvatarImage src={user.avatarUrl} alt={user.firstName} /> : null}
            <AvatarFallback className="bg-gradient-to-br from-rose-500 to-pink-600 text-white font-black text-base">
              {getInitials(user.firstName, user.lastName)}
            </AvatarFallback>
          </Avatar>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h3 className="font-display font-bold text-gray-900 text-base leading-snug truncate">
                {user.firstName} {user.lastName}
              </h3>
              {pp.relationType && (
                <Badge className="text-[9px] bg-rose-50 text-rose-700 border-rose-200 font-bold uppercase py-0 px-1.5">
                  {pp.relationType}
                </Badge>
              )}
            </div>

            <p className="text-xs text-gray-500 mt-0.5 truncate font-mono" title={user.email}>
              {user.email}
            </p>

            <div className="flex items-center gap-2 mt-2 flex-wrap text-xs">
              {pp.phone && (
                <a
                  href={`tel:${pp.phone}`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 px-2 py-0.5 rounded-md border border-rose-200 transition-colors font-mono"
                >
                  <PhoneCall className="w-3 h-3 text-rose-600" />
                  <span>{pp.phone}</span>
                </a>
              )}
              {pp.occupation && (
                <span className="text-[11px] text-gray-600 bg-gray-100 px-2 py-0.5 rounded">
                  {pp.occupation}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Credentials Bar (Admin Visibility) */}
        <div className="flex items-center justify-between bg-amber-50/70 p-2.5 rounded-xl border border-amber-200/70 text-xs">
          <div className="flex items-center gap-1.5 min-w-0">
            <KeyRound className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span className="text-[10px] uppercase font-bold text-amber-900 tracking-wider shrink-0">Password:</span>
            <span className="font-mono font-bold text-amber-950 bg-white px-2 py-0.5 rounded border border-amber-200/80 truncate">
              {showPassword ? pwd : "••••••••"}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0 ml-2">
            <button
              type="button"
              onClick={onToggleShowPassword}
              className="p-1 hover:bg-amber-100 rounded text-amber-800 transition-colors"
              title={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff className="w-3.5 h-3.5 text-amber-700" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => onCopy(pwd, "Password")}
              className="p-1 hover:bg-amber-100 rounded text-amber-800 transition-colors"
              title="Copy password"
            >
              {copiedText === pwd ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Linked Talabat Children Showcase */}
        <div className="space-y-2 pt-1 border-t border-gray-100">
          <div className="flex items-center justify-between text-xs font-bold text-gray-700">
            <span className="flex items-center gap-1">
              <GraduationCap className="w-3.5 h-3.5 text-rose-600" />
              Linked Talabat Students ({children.length})
            </span>
          </div>

          {children.length > 0 ? (
            <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
              {children.map((link: any, idx: number) => {
                const child = link.student || {};
                const childUser = child.user || {};
                return (
                  <div
                    key={link.id || idx}
                    className="flex items-center justify-between p-2 rounded-xl bg-rose-50/40 border border-rose-100/60 text-xs hover:bg-rose-50 transition-colors"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Avatar className="w-7 h-7 rounded-lg shrink-0 border border-rose-200">
                        {childUser.avatarUrl ? <AvatarImage src={childUser.avatarUrl} /> : null}
                        <AvatarFallback className="text-[10px] font-bold bg-rose-100 text-rose-800">
                          {getInitials(childUser.firstName || "", childUser.lastName || "")}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="font-bold text-gray-900 truncate">
                          {childUser.firstName} {childUser.lastName}
                        </p>
                        <p className="text-[10px] text-gray-500 font-mono">
                          ITS: {child.its || child.studentId}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-[#b8541e]">
                        Grade {child.grade || "?"}{child.section ? `-${child.section}` : ""}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-gray-50 rounded-xl p-3 text-center border border-dashed border-gray-200">
              <p className="text-xs text-gray-400">No students linked to this parent account yet.</p>
            </div>
          )}
        </div>
      </div>

      {/* Footer Action Strip */}
      <div className="px-5 py-3 bg-gray-50/80 border-t border-gray-100 flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <button
            onClick={onPrintSlip}
            className="text-[11px] text-blue-700 hover:text-blue-900 font-bold hover:underline flex items-center gap-1"
            title="Generate Parent Login Pass Slip"
          >
            <QrCode className="w-3 h-3" /> Pass Slip
          </button>
          <span className="text-gray-300">•</span>
          <button
            onClick={onViewDetails}
            className="text-[11px] text-rose-700 hover:text-rose-900 font-bold hover:underline flex items-center gap-1"
          >
            <Info className="w-3 h-3" /> Details
          </button>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {onResetPassword && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => onResetPassword(user)}
              className="h-7 px-2 text-xs text-amber-800 border-amber-200 hover:bg-rose-50"
              title="Reset Password"
            >
              <KeyRound className="w-3 h-3 mr-1 text-amber-600" /> Reset
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => onEdit(user)}
            className="h-7 px-2 text-xs text-gray-700 border-gray-200 hover:bg-rose-50 hover:text-rose-700"
          >
            <Pencil className="w-3 h-3 mr-1" /> Edit
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onDeleteProfile(user.id)}
            className="h-7 px-2 text-xs text-red-500 hover:text-red-700 hover:bg-red-50 flex items-center gap-1"
          >
            <Trash2 className="w-3 h-3" />
          </Button>
        </div>
      </div>
    </motion.div>
  );
}

/* ══════════════════════════════════════════════════════════════════════
   CARD 4: ADMIN / GOVERNANCE CARD
   Slate-Indigo Shield Card for System Administration
   ══════════════════════════════════════════════════════════════════════ */
function AdminCard({
  user,
  showPassword,
  onToggleShowPassword,
  onEdit,
  onResetPassword,
  onDeleteProfile,
  onViewDetails,
  onCopy,
  copiedText,
}: any) {
  const pwd = user.plainPassword || "Protected (Bcrypt Hash)";

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -3 }}
      transition={{ duration: 0.2 }}
      className="group relative bg-white rounded-3xl border border-indigo-100 shadow-sm hover:shadow-xl transition-all duration-300 overflow-hidden flex flex-col justify-between"
    >
      <div className="bg-gradient-to-r from-slate-900 to-indigo-900 px-5 py-2.5 text-white flex items-center justify-between text-xs font-bold">
        <div className="flex items-center gap-1.5">
          <Shield className="w-3.5 h-3.5 text-indigo-400" />
          <span>SYSTEM GOVERNANCE</span>
        </div>
        <span className="bg-indigo-500/30 px-2 py-0.5 rounded-full text-[10px] font-bold text-indigo-200">
          ADMINISTRATOR
        </span>
      </div>

      <div className="p-5 space-y-4 flex-1">
        <div className="flex items-start gap-4">
          <Avatar className="w-14 h-14 rounded-2xl border-2 border-indigo-200 shadow-sm">
            {user.avatarUrl ? <AvatarImage src={user.avatarUrl} alt={user.firstName} /> : null}
            <AvatarFallback className="bg-indigo-900 text-white font-bold text-base">
              {getInitials(user.firstName, user.lastName)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <h3 className="font-display font-bold text-gray-900 text-base truncate">
              {user.firstName} {user.lastName}
            </h3>
            <p className="text-xs text-gray-500 truncate mt-0.5 font-mono">{user.email}</p>
            <span className="inline-block mt-2 px-2 py-0.5 bg-indigo-50 text-indigo-700 text-[10px] font-bold rounded-md border border-indigo-200">
              Full Institutional Governance
            </span>
          </div>
        </div>

        {/* Credentials Bar */}
        <div className="flex items-center justify-between bg-amber-50/70 p-2.5 rounded-xl border border-amber-200/70 text-xs">
          <div className="flex items-center gap-1.5 min-w-0">
            <KeyRound className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span className="text-[10px] uppercase font-bold text-amber-900 tracking-wider shrink-0">Password:</span>
            <span className="font-mono font-bold text-amber-950 bg-white px-2 py-0.5 rounded border border-amber-200/80 truncate">
              {showPassword ? pwd : "••••••••"}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0 ml-2">
            <button
              type="button"
              onClick={onToggleShowPassword}
              className="p-1 hover:bg-amber-100 rounded text-amber-800 transition-colors"
              title={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff className="w-3.5 h-3.5 text-amber-700" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => onCopy(pwd, "Password")}
              className="p-1 hover:bg-amber-100 rounded text-amber-800 transition-colors"
              title="Copy password"
            >
              {copiedText === pwd ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>

      <div className="px-5 py-3 bg-gray-50/80 border-t border-gray-100 flex items-center justify-between">
        <button
          onClick={onViewDetails}
          className="text-[11px] text-indigo-700 hover:text-indigo-900 font-bold hover:underline flex items-center gap-1"
        >
          <Info className="w-3 h-3" /> View Details
        </button>
        <div className="flex items-center gap-1.5">
          {onResetPassword && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => onResetPassword(user)}
              className="h-7 px-2 text-xs text-amber-800 border-amber-200 hover:bg-amber-50"
              title="Reset Password"
            >
              <KeyRound className="w-3 h-3 mr-1 text-amber-600" /> Reset
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => onEdit(user)}
            className="h-7 px-2.5 text-xs text-gray-700 border-gray-200 hover:bg-indigo-50 hover:text-indigo-700"
          >
            <Pencil className="w-3 h-3 mr-1" /> Edit
          </Button>
          {onDeleteProfile && !["admin@darseburhani.edu", "master@darseburhani.edu", "superadmin@darseburhani.edu"].includes(user.email?.toLowerCase()) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onDeleteProfile(user.id)}
              className="h-7 px-2 text-xs text-red-500 hover:text-red-700 hover:bg-red-50 flex items-center gap-1"
              title="Delete Admin Profile"
            >
              <Trash2 className="w-3 h-3" />
            </Button>
          )}
        </div>
      </div>
    </motion.div>
  );
}
