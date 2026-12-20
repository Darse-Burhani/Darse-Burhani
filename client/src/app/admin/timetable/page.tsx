"use client";

import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import {
  Calendar,
  Clock,
  BookOpen,
  Trash2,
  Loader2,
  CalendarDays,
  ClipboardList,
  TrendingUp,
  CheckCircle2,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  ArrowRightLeft,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  ShieldCheck,
  Users,
  Check,
  X,
  FileSpreadsheet,
  Pencil,
  Printer,
  AlertTriangle,
  Layers,
  Eye,
  EyeOff,
  SlidersHorizontal,
  Lock,
  Unlock,
  Mail,
  UserMinus,
  Send,
  CalendarRange,
  UserCheck,
  MessageSquare,
  Phone,
  Settings,
  ExternalLink,
  Key,
  Smartphone,
  Ban,
} from "lucide-react";
import { AdminHubTabs } from "@/components/admin/AdminHubTabs";
import { usePortalAccess } from "@/context/PortalAccessContext";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Modal,
  ModalContent,
  ModalHeader,
  ModalTitle,
  ModalFooter,
  ModalClose,
} from "@/components/ui/modal";
import { toast } from "@/components/ui/toast";
import { getInitials } from "@/lib/utils";
import { getCachedData, setCachedData } from "@/lib/fast-cache";
import { getSubjectTheme, SUBJECT_PALETTE } from "@/lib/timetable-theme";
import { aiFillTimetable, quickToggleTeacherFreeTime } from "@/lib/api";

type ActiveTab = "classes" | "master-overview" | "teachers" | "badal" | "takhteet";

const DAYS = [
  { day: 1, name: "Monday", short: "Mon" },
  { day: 2, name: "Tuesday", short: "Tue" },
  { day: 3, name: "Wednesday", short: "Wed" },
  { day: 4, name: "Thursday", short: "Thu" },
  { day: 5, name: "Friday", short: "Fri" },
  { day: 6, name: "Saturday", short: "Sat" },
];

const PERIOD_DEFS = [
  { period: 1, time: "10:30 – 11:00", label: "P1" },
  { period: 2, time: "11:00 – 11:30", label: "P2" },
  { period: 3, time: "11:30 – 12:00", label: "P3" },
  { period: 4, time: "12:00 – 12:30", label: "P4" },
  { period: 5, time: "12:30 – 13:00", label: "P5" },
  { period: 6, time: "14:15 – 14:45", label: "P6 (Post-Zohr)" },
  { period: 7, time: "14:45 – 15:15", label: "P7" },
  { period: 8, time: "15:15 – 15:45", label: "P8" },
  { period: 9, time: "15:45 – 16:15", label: "P9" },
];

const POPULAR_SUBJECTS = [
  "Quran Hifz",
  "Qasaid",
  "Daim al-Islam",
  "Sharhal akhbar",
  "Kitab al-Taharat",
  "Kitab al-Iqtisar",
  "Mukhtasar al-Asar",
  "Muntaza al-Akhbar",
  "Raudat Hidayat",
  "Dirasat Uloom il-Quran",
  "Lisan Arabi",
  "Tamreen",
  "Tadreeb",
  "Insha",
  "Science",
  "Maths",
  "Physics",
  "Chemistry",
  "Biology",
  "English",
  "Geography",
  "Hist/Civ",
];

// Helper to provide deterministic luxury color accents for teachers
function getTeacherAvatarGradient(name: string = ""): string {
  const gradients = [
    "from-emerald-800 to-teal-950 text-amber-200 border-emerald-600/40",
    "from-amber-700 to-yellow-950 text-white border-amber-500/40",
    "from-teal-800 to-emerald-950 text-amber-300 border-teal-500/40",
    "from-slate-800 to-slate-950 text-amber-200 border-slate-600/40",
    "from-indigo-800 to-blue-950 text-sky-200 border-indigo-500/40",
    "from-emerald-900 to-green-950 text-amber-300 border-emerald-500/40",
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash << 5) - hash + name.charCodeAt(i);
    hash |= 0;
  }
  return gradients[Math.abs(hash) % gradients.length];
}

// Subject color badges powered by TableMaster palette
function getSubjectBadgeStyle(subject: string) {
  return getSubjectTheme(subject).badge;
}

// Generate institutional notification email template for Badal substitute teacher
function generateBadalEmailTemplate(params: {
  substituteName?: string;
  originalTeacherName?: string;
  className?: string;
  period?: number | string;
  startTime?: string;
  endTime?: string;
  subject?: string;
  date?: string;
  reason?: string;
  instructions?: string;
}) {
  const subject = `🚨 [URGENT] Substitute Duty (Badal): Class ${params.className || "Class"} (Period ${params.period || 1}) - ${params.subject || "Session"}`;
  const body = `Afzalus Salam Janab ${params.substituteName || "Faculty Member"},

You have been officially assigned by the administration as a substitute teacher (Badal) for the following session:

• Target Date: ${params.date || "Today"}
• Class / Darajah: Class ${params.className || "Class"}
• Period & Time: Period ${params.period || 1} (${params.startTime || "10:30"} – ${params.endTime || "11:00"})
• Subject: ${params.subject || "Lesson"}
• Covering For: ${params.originalTeacherName || "Scheduled Ustaz"}
• Reason: ${params.reason || "Official Absence / Leave"}
${params.instructions ? `• Sabaq Instructions: ${params.instructions}\n` : ""}
Please ensure you reach the classroom promptly and mark the student roll-call on the portal.

Shukran,
Idarah Darse Burhani Academic Administration`;

  return { subject, body };
}

export default function AdminTimetableMasterPage({ initialTab = "classes" }: { initialTab?: ActiveTab }) {
  const pathname = usePathname();
  const basePrefix = pathname?.startsWith("/teacher") ? "/teacher" : "/admin";
  const { modules, refreshModules } = usePortalAccess();
  const [togglingPortalRole, setTogglingPortalRole] = useState<"talabat" | "teacher" | null>(null);

  // Tab Hide/Display controls
  const [visibleTabs, setVisibleTabs] = useState<{
    classes: boolean;
    "master-overview": boolean;
    teachers: boolean;
    badal: boolean;
    takhteet: boolean;
  }>(() => {
    try {
      const saved = typeof window !== "undefined" ? localStorage.getItem("admin_timetable_tabs_visible") : null;
      if (saved) return JSON.parse(saved);
    } catch {}
    return {
      classes: true,
      "master-overview": true,
      teachers: true,
      badal: true,
      takhteet: true,
    };
  });
  const [showTabSettingsModal, setShowTabSettingsModal] = useState(false);

  const toggleTabVisibility = (tabKey: keyof typeof visibleTabs) => {
    setVisibleTabs((prev) => {
      const next = { ...prev, [tabKey]: !prev[tabKey] };
      if (!Object.values(next).some(Boolean)) {
        toast({ title: "At least one tab must remain visible", variant: "warning" });
        return prev;
      }
      try {
        localStorage.setItem("admin_timetable_tabs_visible", JSON.stringify(next));
      } catch {}
      if (tabKey === activeTab && !next[tabKey]) {
        const firstVisible = (Object.keys(next) as Array<keyof typeof next>).find((k) => next[k]);
        if (firstVisible) setActiveTab(firstVisible);
      }
      return next;
    });
  };

  const showAllTabs = () => {
    const allOn = {
      classes: true,
      "master-overview": true,
      teachers: true,
      badal: true,
      takhteet: true,
    };
    setVisibleTabs(allOn);
    try {
      localStorage.setItem("admin_timetable_tabs_visible", JSON.stringify(allOn));
    } catch {}
    toast({ title: "All Timetable Tabs Displayed", variant: "success" });
  };

  const handleTogglePortalTimetable = async (targetRole: "talabat" | "teacher") => {
    setTogglingPortalRole(targetRole);
    try {
      const currentVal = modules?.[targetRole]?.timetable !== false;
      const nextVal = !currentVal;

      const getRes = await fetch("/api/admin/profile-permissions");
      const currentPerms = getRes.ok ? (await getRes.json()).data : null;

      const updatedModules = {
        ...modules,
        [targetRole]: {
          ...(modules?.[targetRole] || {}),
          timetable: nextVal,
        },
      };

      const putRes = await fetch("/api/admin/profile-permissions", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(currentPerms || {}),
          modules: updatedModules,
        }),
      });

      if (putRes.ok) {
        await refreshModules();
        toast({
          title: `${targetRole === "talabat" ? "Talabat" : "Teacher"} Timetable Tab ${nextVal ? "Displayed" : "Hidden"}`,
          description: `Timetable tab is now ${nextVal ? "visible" : "hidden"} in the ${targetRole === "talabat" ? "student" : "faculty"} portal navigation.`,
          variant: "success",
        });
      } else {
        toast({ title: "Failed to update portal permissions", variant: "destructive" });
      }
    } catch {
      toast({ title: "Network error updating visibility", variant: "destructive" });
    } finally {
      setTogglingPortalRole(null);
    }
  };

  const [activeTab, setActiveTab] = useState<ActiveTab>(initialTab);
  // Viewing vs Management Mode Switcher
  const [headerToolsOpen, setHeaderToolsOpen] = useState(false);
  const [viewMode, setViewMode] = useState<"management" | "normal">(() => {
    try {
      const saved = typeof window !== "undefined" ? localStorage.getItem("admin_timetable_view_mode") : null;
      if (saved === "normal" || saved === "management") return saved;
    } catch {}
    return "management";
  });

  const handleSetViewMode = (mode: "management" | "normal") => {
    setViewMode(mode);
    try {
      localStorage.setItem("admin_timetable_view_mode", mode);
    } catch {}
    toast({
      title: mode === "management" ? "⚡ Management & Assigning Mode" : "👁️ Normal Reading & Presentation View",
      description:
        mode === "management"
          ? "Full administrative controls active: 1-click slot assigning, conflict indicators, and proxy controls."
          : "Clean presentation layout: administrative clutter hidden, click any slot for full lesson overview.",
      variant: "default",
    });
  };

  // Normal View Slot Inspection Modal
  const [inspectSlot, setInspectSlot] = useState<any | null>(null);

  // Smart Faculty Assignment Picker State for Slot Modal
  const [slotTeacherFilter, setSlotTeacherFilter] = useState<"ALL" | "FREE" | "SUBJECT">("FREE");
  const [slotTeacherSearch, setSlotTeacherSearch] = useState("");

  const cachedTimetable = useMemo(() => getCachedData<any>("admin_timetable_v1"), []);
  const [loading, setLoading] = useState(() => !cachedTimetable);
  const [refreshing, setRefreshing] = useState(false);
  const [syncingMaster, setSyncingMaster] = useState(false);

  // TableMaster Spotlight & Talabat State
  const [spotlightSubject, setSpotlightSubject] = useState<string | null>(null);
  const [talabatModalOpen, setTalabatModalOpen] = useState(false);
  const [talabatSearch, setTalabatSearch] = useState("");
  const [badalSubjectFilter, setBadalSubjectFilter] = useState<string>("ALL");

  // Timetable core data
  const [slots, setSlots] = useState<any[]>(() => cachedTimetable?.slots || []);
  const [classes, setClasses] = useState<any[]>(() => cachedTimetable?.classes || []);
  const [teachers, setTeachers] = useState<any[]>(() => cachedTimetable?.teachers || []);
  const [todayBadals, setTodayBadals] = useState<any[]>(() => cachedTimetable?.todayBadals || []);
  const [takhteetList, setTakhteetList] = useState<any[]>(() => cachedTimetable?.takhteetList || []);
  const [takhteetTeachers, setTakhteetTeachers] = useState<any[]>(() => cachedTimetable?.takhteetTeachers || []);
  const [takhteetViewMode, setTakhteetViewMode] = useState<"by-teacher" | "all-portions">("by-teacher");

  // Selection states
  const [selectedClassName, setSelectedClassName] = useState<string>("1 A");
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>(() => cachedTimetable?.teachers?.[0]?.id || "");
  const [overviewDay, setOverviewDay] = useState<number>(1);

  // Refs for horizontal scroll
  const darajahScrollRef = useRef<HTMLDivElement>(null);
  const facultyScrollRef = useRef<HTMLDivElement>(null);

  // Masool Photo Lightbox Modal
  const [viewingMasoolPhoto, setViewingMasoolPhoto] = useState<{
    name: string;
    avatar: string;
    its?: string;
    className?: string;
  } | null>(null);

  // Badal Management State & Filters
  const [badalDate, setBadalDate] = useState<string>(() => new Date().toISOString().split("T")[0]);
  const [badalDateMode, setBadalDateMode] = useState<"today" | "tomorrow" | "week" | "all" | "custom">("today");
  const [badalStatusFilter, setBadalStatusFilter] = useState<"ALL" | "FULFILLED" | "PENDING" | "CANCELLED">("ALL");
  const [badalSearch, setBadalSearch] = useState("");
  const [badals, setBadals] = useState<any[]>([]);
  const [badalLoading, setBadalLoading] = useState(false);

  // Edit Badal Modal State
  const [showEditBadalModal, setShowEditBadalModal] = useState(false);
  const [editingBadal, setEditingBadal] = useState<any | null>(null);
  const [savingEditBadal, setSavingEditBadal] = useState(false);
  const [editBadalForm, setEditBadalForm] = useState<any>({
    id: "",
    date: "",
    className: "",
    period: 1,
    startTime: "",
    endTime: "",
    subject: "",
    originalTeacherName: "",
    originalTeacherId: "",
    badalTeacherId: "",
    badalTeacherName: "",
    badalTeacherAvatar: "",
    reason: "",
    instructions: "",
    notes: "",
    status: "ASSIGNED",
    isFulfilled: false,
    reNotify: false,
    sendEmailNotification: true,
    sendWhatsAppNotification: true,
  });

  // Dissolve Badal Confirmation State
  const [showDissolveBadalModal, setShowDissolveBadalModal] = useState(false);
  const [badalToDissolve, setBadalToDissolve] = useState<any | null>(null);
  const [dissolveReason, setDissolveReason] = useState("Original teacher reported back / Schedule restored");
  const [dissolveNotifyEmail, setDissolveNotifyEmail] = useState(true);
  const [dissolveNotifyWhatsApp, setDissolveNotifyWhatsApp] = useState(true);
  const [dissolvingBadal, setDissolvingBadal] = useState(false);

  // Delete Badal Confirmation State
  const [showDeleteBadalModal, setShowDeleteBadalModal] = useState(false);
  const [badalToDelete, setBadalToDelete] = useState<any | null>(null);
  const [deletingBadal, setDeletingBadal] = useState(false);

  // Badal Modal / Assistant State
  const [showBadalModal, setShowBadalModal] = useState(false);
  const [unavailableTeachers, setUnavailableTeachers] = useState<any[]>(() => cachedTimetable?.unavailableTeachers || []);
  const [showUnavailableFacultyModal, setShowUnavailableFacultyModal] = useState(false);
  const [selectedSlotForBadal, setSelectedSlotForBadal] = useState<any>(null);
  const [availableTeachers, setAvailableTeachers] = useState<any[]>([]);
  const [loadingAvailable, setLoadingAvailable] = useState(false);
  const [badalForm, setBadalForm] = useState({
    date: new Date().toISOString().split("T")[0],
    slotId: "",
    classId: "",
    className: "1 A",
    period: 1,
    startTime: "10:30",
    endTime: "11:00",
    subject: "",
    originalTeacherId: "",
    originalTeacherName: "",
    originalTeacherAvatar: "",
    badalTeacherId: "",
    badalTeacherName: "",
    badalTeacherAvatar: "",
    reason: "Medical / Sick Leave",
    instructions: "",
    notes: "",
    // Email & WhatsApp dispatch fields
    senderEmail: "support.darseburhanigaliakot@gmail.com",
    receiverEmail: "",
    customEmailSubject: "",
    customEmailBody: "",
    sendEmailNotification: true,
    sendWhatsAppNotification: true,
    customPhone: "",
  });
  const [savingBadal, setSavingBadal] = useState(false);
  const [badalTeacherFilterMode, setBadalTeacherFilterMode] = useState<"ALL" | "FREE" | "SAME_SUBJECT">("SAME_SUBJECT");
  const [badalTeacherSearchQuery, setBadalTeacherSearchQuery] = useState("");

  // Badal Dedicated Email (SMTP) & WhatsApp Configuration State
  const [badalSmtpStatus, setBadalSmtpStatus] = useState<any>(null);
  const [showBadalConfigModal, setShowBadalConfigModal] = useState(false);
  const [showBadalWhatsAppPreview, setShowBadalWhatsAppPreview] = useState(false);
  const [badalConfigForm, setBadalConfigForm] = useState({
    email: "",
    name: "Darse Burhani — Badal Desk",
    pass: "",
    host: "smtp.gmail.com",
    port: 587,
    secure: false,
  });
  const [showConfigPass, setShowConfigPass] = useState(false);
  const [savingBadalConfig, setSavingBadalConfig] = useState(false);
  const [testingBadalConfig, setTestingBadalConfig] = useState(false);
  const [testBadalEmailRecipient, setTestBadalEmailRecipient] = useState("");
  const [renotifyingBadalId, setRenotifyingBadalId] = useState<string | null>(null);

  const activeBadalSubject = showEditBadalModal ? editBadalForm.subject : badalForm.subject;
  const filteredAvailableTeachers = useMemo(() => {
    return (availableTeachers || []).filter((t: any) => {
      // Strictly show ONLY faculty who are assigned this subject (other faculty don't show)
      if (
        activeBadalSubject &&
        activeBadalSubject.trim() &&
        activeBadalSubject.toLowerCase() !== "lesson" &&
        activeBadalSubject.toLowerCase() !== "general"
      ) {
        if (!t.teachesSubject) return false;
      }
      if (badalTeacherFilterMode === "FREE" && !t.isFree) return false;
      if (badalTeacherFilterMode === "SAME_SUBJECT" && !t.teachesSubject) return false;
      if (badalTeacherSearchQuery.trim()) {
        const q = badalTeacherSearchQuery.toLowerCase();
        const matchName = t.name?.toLowerCase().includes(q);
        const matchSubject = Array.isArray(t.subjects) && t.subjects.some((s: string) => s.toLowerCase().includes(q));
        if (!matchName && !matchSubject) return false;
      }
      return true;
    });
  }, [availableTeachers, badalTeacherFilterMode, badalTeacherSearchQuery, activeBadalSubject]);

  // Quick Leave Modal State (allows admins to mark faculty/student on leave directly from timetable)
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [leaveModalType, setLeaveModalType] = useState<"TEACHER" | "STUDENT">("TEACHER");
  const [leaveForm, setLeaveForm] = useState({
    teacherId: "",
    studentId: "",
    type: "PERSONAL",
    startDate: new Date().toISOString().split("T")[0],
    endDate: new Date().toISOString().split("T")[0],
    reason: "Medical / Approved Leave",
    notes: "",
  });
  const [savingLeave, setSavingLeave] = useState(false);

  // Teacher Filter State
  const [teacherSearch, setTeacherSearch] = useState("");

  // Slot Management Modal State (New / Edit / Delete slots directly)
  const [slotModalOpen, setSlotModalOpen] = useState(false);
  const [isEditingExistingSlot, setIsEditingExistingSlot] = useState(false);
  const [slotFormData, setSlotFormData] = useState({
    id: "",
    classId: "",
    className: "1 A",
    teacherId: "",
    teacherName: "",
    dayOfWeek: 1,
    period: 1,
    subject: "",
    startTime: "10:30",
    endTime: "11:00",
    roomNumber: "Room 1 A",
    isBreak: false,
    breakName: "",
  });
  const [savingSlot, setSavingSlot] = useState(false);
  const [deletingSlot, setDeletingSlot] = useState(false);

  // Takhteet filter
  const [takhteetSearch, setTakhteetSearch] = useState("");
  const [takhteetClassFilter, setTakhteetClassFilter] = useState("ALL");
  const [syncingTafseel, setSyncingTafseel] = useState(false);
  const [takhteetPage, setTakhteetPage] = useState(1);
  const TAKHTEET_PAGE_SIZE = 50;

  // Masool Assignment State
  const [masoolModalOpen, setMasoolModalOpen] = useState(false);
  const [targetMasoolTeacherId, setTargetMasoolTeacherId] = useState("");
  const [assigningMasool, setAssigningMasool] = useState(false);

  // AI Timetable Auto-Fill state
  const [aiFillModalOpen, setAiFillModalOpen] = useState(false);
  const [aiFilling, setAiFilling] = useState(false);
  const [aiFillScope, setAiFillScope] = useState<"ALL" | "SELECTED">("ALL");
  const [aiPreserveExisting, setAiPreserveExisting] = useState(true);

  // Load core data (stable callback — never re-triggers mount fetch when teacher auto-selects)
  const fetchTimetableData = useCallback(async (isManual = false, silent = false) => {
    if (isManual) setRefreshing(true);
    else if (!silent) setLoading((prev) => (getCachedData<any>("admin_timetable_v1") ? false : prev));

    try {
      const [resTimetable, resTakhteet] = await Promise.all([
        fetch(`/api/admin/timetable${isManual ? `?_t=${Date.now()}` : ""}`),
        fetch(`/api/admin/takhteet${isManual ? `?_t=${Date.now()}` : ""}`),
      ]);

      const [dataT, dataTak] = await Promise.all([resTimetable.json(), resTakhteet.json()]);

      let nextSlots: any[] = [];
      let nextClasses: any[] = [];
      let nextTeachers: any[] = [];
      let nextTodayBadals: any[] = [];
      let nextUnavailable: any[] = [];

      if (dataT.success && dataT.data) {
        nextSlots = Array.isArray(dataT.data.slots) ? dataT.data.slots : [];
        nextClasses = Array.isArray(dataT.data.classes) ? dataT.data.classes : [];
        nextTodayBadals = Array.isArray(dataT.data.todayBadals) ? dataT.data.todayBadals : [];
        nextUnavailable = Array.isArray(dataT.data.unavailableTeachers) ? dataT.data.unavailableTeachers : [];
        nextTeachers = Array.isArray(dataT.data.teachers) ? dataT.data.teachers : [];
        setSlots(nextSlots);
        setClasses(nextClasses);
        setTodayBadals(nextTodayBadals);
        setUnavailableTeachers(nextUnavailable);
        setTeachers(nextTeachers);
        if (nextTeachers.length > 0) {
          setSelectedTeacherId((prev) => prev || nextTeachers[0].id);
        }
      } else if (!silent && !getCachedData<any>("admin_timetable_v1")) {
        setSlots([]);
        setClasses([]);
        setTeachers([]);
        setTodayBadals([]);
      }

      let nextTakhteetList: any[] = [];
      let nextTakhteetTeachers: any[] = [];
      if (dataTak.success && dataTak.data) {
        nextTakhteetList = Array.isArray(dataTak.data)
          ? dataTak.data
          : Array.isArray(dataTak.data.plans)
          ? dataTak.data.plans
          : [];
        nextTakhteetTeachers = Array.isArray(dataTak.data.teachers) ? dataTak.data.teachers : [];
        setTakhteetList(nextTakhteetList);
        if (nextTakhteetTeachers.length > 0) {
          setTakhteetTeachers(nextTakhteetTeachers);
        }
      } else if (!silent && !getCachedData<any>("admin_timetable_v1")) {
        setTakhteetList([]);
        setTakhteetTeachers([]);
      }

      if (dataT.success && dataT.data) {
        setCachedData("admin_timetable_v1", {
          slots: nextSlots,
          classes: nextClasses,
          teachers: nextTeachers,
          todayBadals: nextTodayBadals,
          unavailableTeachers: nextUnavailable,
          takhteetList: nextTakhteetList,
          takhteetTeachers: nextTakhteetTeachers,
        });
      }

      if (isManual) {
        toast({ variant: "success", title: "Synced", description: "Timetable, Badal, & Asatezah allocations refreshed." });
      }
    } catch {
      if (!silent && !getCachedData<any>("admin_timetable_v1")) {
        setSlots([]);
        setClasses([]);
        setTeachers([]);
        setTodayBadals([]);
        setTakhteetList([]);
        setTakhteetTeachers([]);
      }
      if (!silent) {
        toast({ variant: "destructive", title: "Sync Error", description: "Could not load timetable data." });
      }
    } finally {
      setLoading(false);
      if (isManual) setRefreshing(false);
    }
  }, []);

  const handleSyncMasterTimetable = async () => {
    if (!window.confirm("Initialize / Synchronize Master Timetable (240 slots) across Darajah 1A–4B, assign Class Masools, and auto-enroll Talabat?")) return;
    setSyncingMaster(true);
    try {
      const res = await fetch("/api/admin/timetable/sync-master", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ force: true }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        toast({ variant: "success", title: "Master Timetable Synced", description: data.message || "240 slots generated across 8 classes." });
        await fetchTimetableData(true);
      } else {
        toast({ variant: "destructive", title: "Sync Failed", description: data?.error || `Server error (${res.status})` });
      }
    } catch {
      toast({ variant: "destructive", title: "Connection Error", description: "Could not connect to server." });
    } finally {
      setSyncingMaster(false);
    }
  };

  // Load Badal records with dynamic multi-mode filtering
  const fetchBadals = useCallback(async (customDateQuery?: string) => {
    setBadalLoading(true);
    try {
      let dateParam = "";
      if (customDateQuery !== undefined) {
        dateParam = customDateQuery;
      } else if (badalDateMode === "all") {
        dateParam = "ALL";
      } else if (badalDateMode === "week") {
        dateParam = "week";
      } else if (badalDateMode === "tomorrow") {
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        dateParam = tomorrow.toISOString().split("T")[0];
      } else if (badalDateMode === "today") {
        dateParam = new Date().toISOString().split("T")[0];
      } else {
        dateParam = badalDate;
      }

      const params = new URLSearchParams();
      if (dateParam) params.set("date", dateParam);
      if (badalStatusFilter !== "ALL") params.set("status", badalStatusFilter);
      if (badalSearch.trim()) params.set("search", badalSearch.trim());

      const res = await fetch(`/api/admin/timetable/badal?${params.toString()}`);
      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        setBadals(data.data);
      } else {
        setBadals([]);
      }
    } catch {
      setBadals([]);
    } finally {
      setBadalLoading(false);
    }
  }, [badalDate, badalDateMode, badalStatusFilter, badalSearch]);

  const fetchBadalSmtpConfig = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/timetable/badal/config");
      const json = await res.json();
      if (json.success && json.data) {
        setBadalSmtpStatus(json.data);
        setBadalConfigForm((prev) => ({
          ...prev,
          email: json.data.activeMailbox || prev.email,
          name: json.data.senderName || prev.name,
          host: json.data.host || prev.host,
          port: json.data.port || prev.port,
        }));
        setBadalForm((prev) => ({
          ...prev,
          senderEmail: json.data.activeMailbox || prev.senderEmail,
        }));
      }
    } catch {
      // silent fallback
    }
  }, []);

  useEffect(() => {
    fetchTimetableData(false, Boolean(cachedTimetable));
    // Live dynamic synchronization: auto-refreshes silently every 45 seconds when tab is visible
    const interval = setInterval(() => {
      if (!document.hidden) fetchTimetableData(false, true);
    }, 45000);
    return () => clearInterval(interval);
  }, [fetchTimetableData, cachedTimetable]);

  useEffect(() => {
    if (activeTab === "badal") {
      fetchBadals();
      fetchBadalSmtpConfig();
    }
  }, [activeTab, fetchBadals, fetchBadalSmtpConfig]);

  // Read URL query params on mount
  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const c = params.get("class");
      if (c) setSelectedClassName(c);
      const t = params.get("tab");
      if (t === "teachers" || t === "classes" || t === "badal" || t === "takhteet" || t === "master-overview") {
        setActiveTab(t as ActiveTab);
      }
    }
  }, []);

  // Scroll controls for Darajah navigation carousel
  const scrollDarajah = (direction: "left" | "right") => {
    if (darajahScrollRef.current) {
      const scrollAmount = direction === "left" ? -240 : 240;
      darajahScrollRef.current.scrollBy({ left: scrollAmount, behavior: "smooth" });
    }
  };

  // Scroll controls for Faculty navigation carousel in Tab 3
  const scrollFaculty = (direction: "left" | "right") => {
    if (facultyScrollRef.current) {
      const scrollAmount = direction === "left" ? -280 : 280;
      facultyScrollRef.current.scrollBy({ left: scrollAmount, behavior: "smooth" });
    }
  };

  // ── SLOT CRUD ACTIONS (ADD / EDIT / DELETE) ──
  const openNewSlotModal = (
    presetClass?: string,
    presetDay?: number,
    presetPeriod?: number,
    presetTeacherId?: string,
    isFreeTimePreset?: boolean
  ) => {
    const targetClass = presetClass !== undefined ? presetClass : selectedClassName;
    const targetDay = presetDay !== undefined ? presetDay : 1;
    const targetPeriod = presetPeriod !== undefined ? presetPeriod : 1;

    const pDef = PERIOD_DEFS.find((p) => p.period === targetPeriod);
    const times = pDef ? pDef.time.split(" – ") : ["10:30", "11:00"];
    const activeCls = classes.find((c) => c.name === targetClass);
    const targetTeacher = presetTeacherId ? teachers.find((t) => t.id === presetTeacherId) : (teachers[0] || null);

    setSlotFormData({
      id: "",
      classId: activeCls?.id || "",
      className: targetClass || "",
      teacherId: targetTeacher?.id || teachers[0]?.id || "",
      teacherName: targetTeacher?.name || teachers[0]?.name || "",
      dayOfWeek: targetDay,
      period: targetPeriod,
      subject: "",
      startTime: times[0] ? times[0].trim() : "10:30",
      endTime: times[1] ? times[1].trim() : "11:00",
      roomNumber: targetClass ? `Room ${targetClass}` : "Faculty Desk",
      isBreak: Boolean(isFreeTimePreset),
      breakName: isFreeTimePreset ? "Free Time / Receiving Period (استقبال وتفرغ)" : "",
    });
    setIsEditingExistingSlot(false);
    setSlotModalOpen(true);
  };

  const handleRunAiFill = async () => {
    setAiFilling(true);
    try {
      const payload = {
        className: aiFillScope === "SELECTED" ? selectedClassName : "ALL",
        preserveExisting: aiPreserveExisting,
      };
      const res = await aiFillTimetable(payload);
      if (res.success) {
        toast({
          variant: "success",
          title: "✨ AI Timetable Auto-Fill Complete",
          description: res.message || `Successfully assigned ${res.data.createdCount} lesson slots! Protected ${res.data.skippedFreeTimeCount} free periods.`,
        });
        setAiFillModalOpen(false);
        await fetchTimetableData(true);
      } else {
        toast({ variant: "destructive", title: "AI Fill Failed", description: res.message || "Failed to fill timetable slots" });
      }
    } catch (err: any) {
      toast({ variant: "destructive", title: "AI Error", description: err.message || "Failed to execute AI timetable fill" });
    } finally {
      setAiFilling(false);
    }
  };

  const handleQuickToggleFreeTime = async (teacherId: string, dayOfWeek: number, period: number) => {
    try {
      const res = await quickToggleTeacherFreeTime({ teacherId, dayOfWeek, period });
      if (res.success) {
        toast({
          variant: "success",
          title: "Free Time Updated",
          description: res.message,
        });
        await fetchTimetableData(true);
      }
    } catch (err: any) {
      toast({ variant: "destructive", title: "Error", description: err.message || "Failed to toggle free time" });
    }
  };

  const openEditSlotModal = (slot: any) => {
    setSlotFormData({
      id: slot.id,
      classId: slot.classId || "",
      className: slot.className || selectedClassName,
      teacherId: slot.teacherId || "",
      teacherName: slot.teacherName || "",
      dayOfWeek: slot.dayOfWeek,
      period: slot.period,
      subject: slot.subject || "",
      startTime: slot.startTime || "10:30",
      endTime: slot.endTime || "11:00",
      roomNumber: slot.roomNumber || `Room ${slot.className || selectedClassName}`,
      isBreak: Boolean(slot.isBreak),
      breakName: slot.breakName || "",
    });
    setIsEditingExistingSlot(true);
    setSlotModalOpen(true);
  };

  const handleSaveSlot = async () => {
    if (!slotFormData.subject && !slotFormData.isBreak) {
      toast({ variant: "warning", title: "Subject Required", description: "Please enter a subject name or select Free Time / Receiving Period." });
      return;
    }
    setSavingSlot(true);
    try {
      const payload = {
        ...slotFormData,
        subject: slotFormData.isBreak ? "" : slotFormData.subject,
        breakName: slotFormData.isBreak ? (slotFormData.breakName || "Free Time / Receiving Period (استقبال وتفرغ)") : null,
      };
      const res = await fetch("/api/admin/timetable", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (json.success && json.data) {
        toast({ variant: "success", title: "Lesson Saved", description: `${slotFormData.subject || "Slot"} updated for Class ${slotFormData.className}.` });
        setSlotModalOpen(false);
        // Optimistically update slots in state
        setSlots((prev) => {
          const index = prev.findIndex((s) => s.id === json.data.id || (s.className === json.data.className && s.dayOfWeek === json.data.dayOfWeek && s.period === json.data.period));
          if (index >= 0) {
            const next = [...prev];
            next[index] = json.data;
            return next;
          }
          return [...prev, json.data];
        });
        await fetchTimetableData(false);
      } else {
        toast({ variant: "destructive", title: "Save Failed", description: json.error || "Failed to save slot." });
      }
    } catch {
      toast({ variant: "destructive", title: "Error", description: "Failed to connect to server." });
    } finally {
      setSavingSlot(false);
    }
  };

  const handleDeleteSlot = async (slotId: string) => {
    if (!window.confirm("Delete this lesson slot from the master timetable?")) return;
    setDeletingSlot(true);
    try {
      const res = await fetch(`/api/admin/timetable/${slotId}`, { method: "DELETE" });
      const json = await res.json();
      if (json.success) {
        toast({ variant: "success", title: "Deleted", description: "Lesson slot removed from timetable." });
        setSlotModalOpen(false);
        setSlots((prev) => prev.filter((s) => s.id !== slotId));
        await fetchTimetableData(false);
      } else {
        toast({ variant: "destructive", title: "Error", description: json.error || "Failed to delete slot." });
      }
    } catch {
      toast({ variant: "destructive", title: "Error", description: "Failed to connect to server." });
    } finally {
      setDeletingSlot(false);
    }
  };

  const handleAssignMasool = async () => {
    if (!activeClassObj || !targetMasoolTeacherId) {
      toast({ variant: "warning", title: "Select Faculty", description: "Please select a teacher to assign as Class Masool." });
      return;
    }
    setAssigningMasool(true);
    try {
      const res = await fetch("/api/admin/timetable/assign-masool", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ classId: activeClassObj.id, teacherId: targetMasoolTeacherId }),
      });
      const json = await res.json();
      if (json.success) {
        toast({ variant: "success", title: "Class Masool Assigned", description: json.message });
        setMasoolModalOpen(false);
        await fetchTimetableData(false);
      } else {
        toast({ variant: "destructive", title: "Error", description: json.error || "Failed to assign Class Masool." });
      }
    } catch {
      toast({ variant: "destructive", title: "Error", description: "Failed to connect to server." });
    } finally {
      setAssigningMasool(false);
    }
  };

    const [autoAllocatingTakhteet, setAutoAllocatingTakhteet] = useState(false);

  const handleAutoAllocateTakhteet = async () => {
    setAutoAllocatingTakhteet(true);
    try {
      const res = await fetch("/api/admin/takhteet/auto-allocate", { method: "POST" });
      const data = await res.json();
      if (data.success) {
        toast({
          variant: "success",
          title: "✨ Takhteet Allocation Complete",
          description: data.message || "Successfully mapped Takhteet portions to assigned subject faculty.",
        });
        await fetchTimetableData(false);
      } else {
        toast({
          variant: "destructive",
          title: "Allocation Failed",
          description: data.error || "Could not auto-allocate Takhteet.",
        });
      }
    } catch {
      toast({
        variant: "destructive",
        title: "Network Error",
        description: "Failed to connect to server.",
      });
    } finally {
      setAutoAllocatingTakhteet(false);
    }
  };

  const handleSyncTafseel = async () => {
    if (!window.confirm("Synchronize & Ingest Tafseel 1, 2, 3, 4 Excel files from public for Darajah 1, 2, 3, 4? This will update 6,500+ lesson portions across all 8 classes.")) return;
    setSyncingTafseel(true);
    try {
      const res = await fetch("/api/admin/takhteet/sync-tafseel", { method: "POST" });
      const json = await res.json();
      if (json.success) {
        toast({ variant: "success", title: "Tafseel Synchronized", description: json.message });
        await fetchTimetableData(false);
      } else {
        toast({ variant: "destructive", title: "Sync Failed", description: json.error || "Failed to sync Tafseel." });
      }
    } catch {
      toast({ variant: "destructive", title: "Error", description: "Failed to connect to server." });
    } finally {
      setSyncingTafseel(false);
    }
  };

  // ── BADAL ASSISTANT: FETCH FREE TEACHERS & ALLOCATE ──
  const fetchAvailableTeachersForSlot = async (
    dayOfWeek: number,
    period: number,
    dateStr: string,
    subject?: string,
    originalTeacherId?: string,
  ) => {
    setLoadingAvailable(true);
    try {
      const params = new URLSearchParams({
        dayOfWeek: String(dayOfWeek),
        period: String(period),
      });
      if (dateStr) params.set("date", dateStr);
      if (subject?.trim()) params.set("subject", subject.trim());
      if (originalTeacherId) params.set("originalTeacherId", originalTeacherId);
      const res = await fetch(
        `/api/admin/timetable/badal/available-teachers?${params.toString()}`
      );
      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        setAvailableTeachers(data.data);
        const firstFree =
          data.data.find((t: any) => t.isFree && !t.isOnLeave && t.teachesSubject) ||
          data.data.find((t: any) => t.teachesSubject && !t.isOnLeave) ||
          data.data.find((t: any) => t.isFree && !t.isOnLeave);
        if (firstFree) {
          const emailTpl = generateBadalEmailTemplate({
            substituteName: firstFree.name,
            originalTeacherName: selectedSlotForBadal?.teacherName || "",
            className: selectedSlotForBadal?.className || "",
            period: selectedSlotForBadal?.period || 1,
            startTime: selectedSlotForBadal?.startTime || "10:30",
            endTime: selectedSlotForBadal?.endTime || "11:00",
            subject: selectedSlotForBadal?.subject || "",
            date: dateStr,
            reason: badalForm.reason || "Official Absence / Leave",
            instructions: badalForm.instructions || "",
          });
          setBadalForm((prev) => ({
            ...prev,
            badalTeacherId: firstFree.id,
            badalTeacherName: firstFree.name,
            badalTeacherAvatar: firstFree.avatarUrl || "",
            receiverEmail: firstFree.email || "",
            customEmailSubject: emailTpl.subject,
            customEmailBody: emailTpl.body,
          }));
        } else {
          setBadalForm((prev) => ({
            ...prev,
            badalTeacherId: "",
            badalTeacherName: "",
            badalTeacherAvatar: "",
            receiverEmail: "",
          }));
        }
      } else {
        setAvailableTeachers([]);
        setBadalForm((prev) => ({
          ...prev,
          badalTeacherId: "",
          badalTeacherName: "",
          badalTeacherAvatar: "",
          receiverEmail: "",
        }));
      }
    } catch {
      setAvailableTeachers([]);
      setBadalForm((prev) => ({
        ...prev,
        badalTeacherId: "",
        badalTeacherName: "",
        badalTeacherAvatar: "",
        receiverEmail: "",
      }));
      toast({ variant: "destructive", title: "Error", description: "Failed to query available teachers." });
    } finally {
      setLoadingAvailable(false);
    }
  };

  const openBadalModalForSlot = async (slot: any, targetDate?: string) => {
    const chosenDate = targetDate || badalDate || new Date().toISOString().split("T")[0];
    setSelectedSlotForBadal(slot);

    const emailTpl = generateBadalEmailTemplate({
      originalTeacherName: slot.teacherName || "",
      className: slot.className,
      period: slot.period,
      startTime: slot.startTime,
      endTime: slot.endTime,
      subject: slot.subject,
      date: chosenDate,
      reason: "Medical / Sick Leave",
      instructions: `Please teach ${slot.subject} sabaq for Class ${slot.className}.`,
    });

    setBadalForm({
      date: chosenDate,
      slotId: slot.id,
      classId: slot.classId || "",
      className: slot.className,
      period: slot.period,
      startTime: slot.startTime,
      endTime: slot.endTime,
      subject: slot.subject,
      originalTeacherId: slot.teacherId || "",
      originalTeacherName: slot.teacherName || "",
      originalTeacherAvatar: slot.teacherAvatar || "",
      badalTeacherId: "",
      badalTeacherName: "",
      badalTeacherAvatar: "",
      reason: "Medical / Sick Leave",
      instructions: `Please teach ${slot.subject} sabaq for Class ${slot.className}.`,
      notes: "",
      senderEmail: "support.darseburhani.galiakot@gmail.com",
      receiverEmail: "",
      customEmailSubject: emailTpl.subject,
      customEmailBody: emailTpl.body,
      sendEmailNotification: true,
      sendWhatsAppNotification: true,
      customPhone: "",
    });

    setBadalTeacherFilterMode("SAME_SUBJECT");
    setShowBadalModal(true);
    fetchAvailableTeachersForSlot(
      slot.dayOfWeek,
      slot.period,
      chosenDate,
      slot.subject,
      slot.teacherId,
    );
  };

  const openBadalForCurrentSelection = (targetDate?: string) => {
    const candidate =
      slots.find((slot) => slot.className === selectedClassName) || slots[0];
    if (!candidate) {
      toast({
        variant: "warning",
        title: "No Timetable Slot",
        description: "Create or select a lesson slot before assigning Badal.",
      });
      return;
    }
    openBadalModalForSlot(candidate, targetDate);
  };

  const handleSaveBadal = async () => {
    if (!badalForm.badalTeacherId) {
      toast({ variant: "warning", title: "Select Substitute", description: "Please choose a free substitute teacher." });
      return;
    }

    setSavingBadal(true);
    try {
      const res = await fetch("/api/admin/timetable/badal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(badalForm),
      });
      const data = await res.json();
      if (data.success) {
        const notif = data.notifications;
        const em = notif?.email;
        const wa = notif?.whatsapp;
        let desc = `${badalForm.badalTeacherName} assigned for ${badalForm.subject} (Class ${badalForm.className}).`;
        if (em?.sent) desc += ` ✉️ Email sent via ${em.mailbox || "Badal Desk"}.`;
        if (wa?.sent) desc += ` 📱 WhatsApp dispatched to ${wa.phone}.`;
        else if (wa?.waLink) desc += ` 📱 WhatsApp link ready.`;

        toast({
          variant: "success",
          title: "Badal Assigned & Dispatched",
          description: desc,
        });

        // Automatically launch WhatsApp if link is ready and user enabled WhatsApp
        if (wa?.waLink && badalForm.sendWhatsAppNotification) {
          window.open(wa.waLink, "_blank");
        }

        setShowBadalModal(false);
        fetchBadals();
        fetchTimetableData(false);
      } else {
        toast({ variant: "destructive", title: "Failed", description: data.error || "Could not assign badal." });
      }
    } catch {
      toast({ variant: "destructive", title: "Error", description: "Failed to connect to server." });
    } finally {
      setSavingBadal(false);
    }
  };

  const handleSaveBadalConfig = async () => {
    if (!badalConfigForm.email || !badalConfigForm.email.includes("@")) {
      toast({ variant: "warning", title: "Invalid Email", description: "Please enter a valid sender email address." });
      return;
    }
    setSavingBadalConfig(true);
    try {
      const res = await fetch("/api/admin/timetable/badal/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(badalConfigForm),
      });
      const json = await res.json();
      if (json.success) {
        setBadalSmtpStatus(json.data);
        toast({
          variant: "success",
          title: "Badal Email Saved",
          description: json.message || `Badal notification sender updated to ${badalConfigForm.email}`,
        });
        setShowBadalConfigModal(false);
        setBadalForm((prev) => ({ ...prev, senderEmail: badalConfigForm.email }));
      } else {
        toast({ variant: "destructive", title: "Save Failed", description: json.error || "Could not save configuration." });
      }
    } catch {
      toast({ variant: "destructive", title: "Error", description: "Failed to connect to server." });
    } finally {
      setSavingBadalConfig(false);
    }
  };

  const handleTestBadalConfig = async () => {
    setTestingBadalConfig(true);
    try {
      const res = await fetch("/api/admin/timetable/badal/config/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ testEmail: testBadalEmailRecipient || badalConfigForm.email }),
      });
      const json = await res.json();
      if (json.success) {
        toast({
          variant: "success",
          title: "Connection Verified",
          description: json.message || `Connected successfully to SMTP as ${json.mailbox}`,
        });
      } else {
        toast({
          variant: "destructive",
          title: "Connection Failed",
          description: json.error || "SMTP authentication failed. Check email & password.",
        });
      }
    } catch {
      toast({ variant: "destructive", title: "Error", description: "Failed to reach server." });
    } finally {
      setTestingBadalConfig(false);
    }
  };

  const handleResendBadalNotification = async (badalId: string, channel: "EMAIL" | "WHATSAPP" | "BOTH") => {
    setRenotifyingBadalId(badalId);
    try {
      const res = await fetch(`/api/admin/timetable/badal/${badalId}/notify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel }),
      });
      const json = await res.json();
      if (json.success) {
        toast({
          variant: "success",
          title: "Notification Dispatched",
          description: json.message || "Notification sent to substitute teacher.",
        });
        if (json.data?.whatsapp?.waLink) {
          window.open(json.data.whatsapp.waLink, "_blank");
        }
      } else {
        toast({ variant: "destructive", title: "Failed", description: json.error || "Could not dispatch notification." });
      }
    } catch {
      toast({ variant: "destructive", title: "Error", description: "Failed to connect to server." });
    } finally {
      setRenotifyingBadalId(null);
    }
  };

  // ── QUICK LEAVE REGISTRATION & TIMETABLE UNAVAILABILITY ──
  const [leaveRosterStudents, setLeaveRosterStudents] = useState<any[]>([]);
  const [loadingLeaveRoster, setLoadingLeaveRoster] = useState(false);

  const fetchLeaveRoster = async () => {
    setLoadingLeaveRoster(true);
    try {
      const res = await fetch("/api/admin/leave/roster");
      const json = await res.json();
      if (json.success && json.data) {
        setLeaveRosterStudents(json.data.students || []);
      }
    } catch {
      // silent
    } finally {
      setLoadingLeaveRoster(false);
    }
  };

  const openLeaveModal = (role: "TEACHER" | "STUDENT" = "TEACHER") => {
    setLeaveModalType(role);
    setLeaveForm({
      teacherId: teachers[0]?.id || "",
      studentId: "",
      type: "PERSONAL",
      startDate: new Date().toISOString().split("T")[0],
      endDate: new Date().toISOString().split("T")[0],
      reason: "Medical / Approved Leave",
      notes: "",
    });
    setShowLeaveModal(true);
    if (leaveRosterStudents.length === 0) {
      fetchLeaveRoster();
    }
  };

  const handleSaveLeave = async () => {
    if (!leaveForm.reason.trim()) {
      toast({ variant: "warning", title: "Reason Required", description: "Please enter a reason for the leave." });
      return;
    }
    if (leaveModalType === "TEACHER" && !leaveForm.teacherId) {
      toast({ variant: "warning", title: "Select Faculty", description: "Please select a faculty member." });
      return;
    }
    if (leaveModalType === "STUDENT" && !leaveForm.studentId) {
      toast({ variant: "warning", title: "Select Talabat", description: "Please select a student." });
      return;
    }

    setSavingLeave(true);
    try {
      const res = await fetch("/api/admin/leave/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: leaveModalType,
          teacherId: leaveForm.teacherId,
          studentId: leaveForm.studentId,
          type: leaveForm.type,
          startDate: leaveForm.startDate,
          endDate: leaveForm.endDate,
          reason: leaveForm.reason,
          notes: leaveForm.notes,
        }),
      });
      const data = await res.json();
      if (data.success) {
        toast({
          variant: "success",
          title: "Leave Recorded Successfully",
          description: `Marked on leave (${leaveForm.startDate} to ${leaveForm.endDate}). Timetable availability updated.`,
        });
        setShowLeaveModal(false);
        await fetchTimetableData(true);
      } else {
        toast({ variant: "destructive", title: "Failed", description: data.error || "Could not record leave." });
      }
    } catch {
      toast({ variant: "destructive", title: "Error", description: "Failed to connect to server." });
    } finally {
      setSavingLeave(false);
    }
  };

  const handleToggleBadalFulfillment = async (badalId: string, currentVal: boolean) => {
    try {
      const res = await fetch(`/api/admin/timetable/badal/${badalId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isFulfilled: !currentVal,
          status: !currentVal ? "COMPLETED" : "ASSIGNED",
        }),
      });
      const data = await res.json();
      if (data.success) {
        setBadals((prev) =>
          prev.map((b) => (b.id === badalId ? { ...b, isFulfilled: !currentVal, status: !currentVal ? "COMPLETED" : "ASSIGNED" } : b))
        );
        toast({ variant: "success", title: "Status Updated", description: "Badal substitution marked as completed." });
      }
    } catch {
      toast({ variant: "destructive", title: "Error", description: "Could not update status." });
    }
  };

  const openEditBadalModal = (badal: any) => {
    setEditingBadal(badal);
    const dStr = badal.date ? badal.date.split("T")[0] : new Date().toISOString().split("T")[0];
    const dt = new Date(dStr);
    const dow = dt.getDay() === 0 ? 1 : dt.getDay();

    setEditBadalForm({
      id: badal.id,
      date: dStr,
      className: badal.className,
      period: badal.period,
      startTime: badal.startTime,
      endTime: badal.endTime,
      subject: badal.subject,
      originalTeacherName: badal.originalTeacherName,
      originalTeacherId: badal.originalTeacherId,
      badalTeacherId: badal.badalTeacherId || "",
      badalTeacherName: badal.badalTeacherName || "",
      badalTeacherAvatar: badal.badalTeacherAvatar || "",
      reason: badal.reason || "Official Absence / Leave",
      instructions: badal.instructions || "",
      notes: badal.notes || "",
      status: badal.status || "ASSIGNED",
      isFulfilled: Boolean(badal.isFulfilled),
      reNotify: false,
      sendEmailNotification: true,
      sendWhatsAppNotification: true,
    });

    fetchAvailableTeachersForSlot(dow, badal.period, dStr, badal.subject, badal.originalTeacherId);
    setShowEditBadalModal(true);
  };

  const handleSaveEditBadal = async () => {
    if (!editBadalForm.id) return;
    setSavingEditBadal(true);
    try {
      const res = await fetch(`/api/admin/timetable/badal/${editBadalForm.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editBadalForm),
      });
      const json = await res.json();
      if (json.success) {
        toast({
          variant: "success",
          title: "Badal Updated",
          description: json.message || "Badal assignment details saved successfully.",
        });
        setShowEditBadalModal(false);
        setEditingBadal(null);
        fetchBadals();
        fetchTimetableData(false);
      } else {
        toast({
          variant: "destructive",
          title: "Update Failed",
          description: json.error || "Could not update Badal assignment.",
        });
      }
    } catch (err: any) {
      toast({ variant: "destructive", title: "Error", description: err?.message || "Failed to save Badal edit." });
    } finally {
      setSavingEditBadal(false);
    }
  };

  const openDissolveBadalModal = (badal: any) => {
    setBadalToDissolve(badal);
    setDissolveReason("Original teacher reported back / Schedule restored");
    setDissolveNotifyEmail(true);
    setDissolveNotifyWhatsApp(true);
    setShowDissolveBadalModal(true);
  };

  const handleConfirmDissolveBadal = async () => {
    if (!badalToDissolve?.id) return;
    setDissolvingBadal(true);
    try {
      const res = await fetch(`/api/admin/timetable/badal/${badalToDissolve.id}/dissolve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reason: dissolveReason,
          sendEmail: dissolveNotifyEmail,
          sendWhatsApp: dissolveNotifyWhatsApp,
        }),
      });
      const json = await res.json();
      if (json.success) {
        toast({
          variant: "success",
          title: "Badal Dissolved",
          description: json.message || "Badal substitution cancelled & timetable restored.",
        });
        setShowDissolveBadalModal(false);
        if (showEditBadalModal && editingBadal?.id === badalToDissolve.id) {
          setShowEditBadalModal(false);
          setEditingBadal(null);
        }
        setBadalToDissolve(null);
        fetchBadals();
        fetchTimetableData(false);
      } else {
        toast({
          variant: "destructive",
          title: "Dissolve Failed",
          description: json.error || "Could not dissolve Badal.",
        });
      }
    } catch (err: any) {
      toast({ variant: "destructive", title: "Error", description: err?.message || "Failed to dissolve Badal." });
    } finally {
      setDissolvingBadal(false);
    }
  };

  const openDeleteBadalModal = (badal: any) => {
    setBadalToDelete(badal);
    setShowDeleteBadalModal(true);
  };

  const handleConfirmDeleteBadal = async () => {
    if (!badalToDelete?.id) return;
    setDeletingBadal(true);
    try {
      const res = await fetch(`/api/admin/timetable/badal/${badalToDelete.id}`, { method: "DELETE" });
      const data = await res.json();
      if (data.success) {
        setBadals((prev) => prev.filter((b) => b.id !== badalToDelete.id));
        toast({ variant: "success", title: "Removed", description: "Badal assignment deleted permanently." });
        setShowDeleteBadalModal(false);
        if (showEditBadalModal && editingBadal?.id === badalToDelete.id) {
          setShowEditBadalModal(false);
          setEditingBadal(null);
        }
        setBadalToDelete(null);
        fetchBadals();
        fetchTimetableData(false);
      } else {
        toast({ variant: "destructive", title: "Error", description: data.error || "Failed to delete badal." });
      }
    } catch {
      toast({ variant: "destructive", title: "Error", description: "Failed to delete badal." });
    } finally {
      setDeletingBadal(false);
    }
  };

  const handleDeleteBadal = async (badalId: string) => {
    const found = badals.find((b) => b.id === badalId);
    if (found) {
      openDeleteBadalModal(found);
    } else {
      openDeleteBadalModal({ id: badalId });
    }
  };

  // Matrix mappings
  const classSlotsMap = useMemo(() => {
    const map = new Map<string, any>(); // `${dayOfWeek}_${period}` -> slot
    (Array.isArray(slots) ? slots : [])
      .filter((s) => s && s.className === selectedClassName)
      .forEach((s) => {
        map.set(`${s.dayOfWeek}_${s.period}`, s);
      });
    return map;
  }, [slots, selectedClassName]);

  const teacherSlotsMap = useMemo(() => {
    const map = new Map<string, any>(); // `${dayOfWeek}_${period}` -> slot
    (Array.isArray(slots) ? slots : [])
      .filter((s) => s && s.teacherId === selectedTeacherId)
      .forEach((s) => {
        map.set(`${s.dayOfWeek}_${s.period}`, s);
      });
    return map;
  }, [slots, selectedTeacherId]);

  // Today's active badals map: `${className}_${period}` -> badal
  const todayBadalsMap = useMemo(() => {
    const map = new Map<string, any>();
    (Array.isArray(todayBadals) ? todayBadals : []).forEach((b) => {
      map.set(`${b.className}_${b.period}`, b);
    });
    return map;
  }, [todayBadals]);

  const activeClassObj = useMemo(() => {
    return (Array.isArray(classes) ? classes : []).find((c) => c && c.name === selectedClassName) || null;
  }, [classes, selectedClassName]);

  const activeTeacherObj = useMemo(() => {
    return (Array.isArray(teachers) ? teachers : []).find((t) => t && t.id === selectedTeacherId) || null;
  }, [teachers, selectedTeacherId]);

  const activeTeacherTakhteet = useMemo(() => {
    if (!activeTeacherObj) return null;
    const list = Array.isArray(takhteetTeachers) ? takhteetTeachers : [];
    return list.find((t: any) =>
      t.id === activeTeacherObj.id ||
      t.teacherProfileId === activeTeacherObj.id ||
      (t.employeeId && activeTeacherObj.its && String(t.employeeId).trim() === String(activeTeacherObj.its).trim()) ||
      (t.name && activeTeacherObj.name && t.name.toLowerCase().trim() === activeTeacherObj.name.toLowerCase().trim())
    ) || null;
  }, [activeTeacherObj, takhteetTeachers]);

  // TableMaster Subject Load Distribution & Stats for selected class
  const classSubjectStats = useMemo(() => {
    const classSlots = (Array.isArray(slots) ? slots : []).filter(
      (s) => s && s.className === selectedClassName && !s.isBreak && s.subject
    );
    const countMap: Record<string, number> = {};
    classSlots.forEach((s) => {
      const sub = s.subject.trim();
      countMap[sub] = (countMap[sub] || 0) + 1;
    });

    const total = classSlots.length || 1;
    return Object.entries(countMap)
      .map(([name, count]) => ({
        name,
        count,
        percentage: Math.round((count / total) * 100),
        theme: getSubjectTheme(name),
      }))
      .sort((a, b) => b.count - a.count);
  }, [slots, selectedClassName]);

  const toggleSpotlight = (subjectName: string) => {
    setSpotlightSubject((prev) => (prev?.toLowerCase() === subjectName.toLowerCase() ? null : subjectName));
  };

  // Filtered Talabat for Darajah Roster Modal
  const filteredTalabat = useMemo(() => {
    const list: any[] = activeClassObj?.talabat || [];
    const q = talabatSearch.toLowerCase().trim();
    if (!q) return list;
    return list.filter((s: any) =>
      s.name?.toLowerCase().includes(q) ||
      s.its?.toLowerCase().includes(q) ||
      (s.rollNumber && String(s.rollNumber).toLowerCase().includes(q))
    );
  }, [activeClassObj, talabatSearch]);

  // Live Teacher Clash Checker for Slot Creation / Editing
  const teacherClashWarning = useMemo(() => {
    if (!slotFormData.teacherId || !slotFormData.dayOfWeek || !slotFormData.period) return null;
    const clashingSlot = slots.find(
      (s) =>
        s.teacherId === slotFormData.teacherId &&
        s.dayOfWeek === slotFormData.dayOfWeek &&
        s.period === slotFormData.period &&
        s.id !== slotFormData.id &&
        s.className !== slotFormData.className
    );
    if (clashingSlot) {
      return `Warning: ${slotFormData.teacherName || "Selected Ustad"} is already scheduled to teach Class ${clashingSlot.className} in Period ${clashingSlot.period} (${clashingSlot.subject})!`;
    }
    return null;
  }, [slots, slotFormData]);

  // Smart Faculty Availability Roster for Slot Assignment
  const slotTeacherAvailabilityList = useMemo(() => {
    const currentDay = slotFormData.dayOfWeek;
    const currentPeriod = slotFormData.period;
    const currentSlotId = slotFormData.id;
    const currentSubj = (slotFormData.subject || "").toLowerCase().trim();

    return (teachers || []).map((t: any) => {
      const tId = t.id || t.user?.id;
      const tName = t.name || `${t.user?.firstName || ""} ${t.user?.lastName || ""}`.trim() || "Ustaz";
      const tIts = t.its || t.user?.its || "";
      const tAvatar = t.avatarUrl || t.user?.avatarUrl || "";

      // Check if on leave
      const isOnLeave = Boolean(t.isUnavailable);
      const leaveReason = t.leaveReason || "On Leave";

      // Check if scheduled in another class at currentDay & currentPeriod
      const clash = (slots || []).find(
        (s) =>
          s &&
          s.teacherId === tId &&
          s.dayOfWeek === currentDay &&
          s.period === currentPeriod &&
          s.id !== currentSlotId
      );

      // Check subject affinity
      const teachesSubject = currentSubj
        ? (Array.isArray(t.subjects) && t.subjects.some((s: string) => s.toLowerCase().includes(currentSubj))) ||
          (t.specialization && t.specialization.toLowerCase().includes(currentSubj))
        : true;

      return {
        id: tId,
        name: tName,
        its: tIts,
        avatarUrl: tAvatar,
        isOnLeave,
        leaveReason,
        isClashing: Boolean(clash),
        clashClassName: clash?.className || "",
        clashSubject: clash?.subject || "",
        teachesSubject,
        isFree: !clash && !isOnLeave,
        subjects: Array.isArray(t.subjects) ? t.subjects : [],
      };
    });
  }, [teachers, slots, slotFormData.dayOfWeek, slotFormData.period, slotFormData.id, slotFormData.subject]);

  const filteredSlotTeachers = useMemo(() => {
    return slotTeacherAvailabilityList.filter((t) => {
      if (slotTeacherFilter === "FREE" && !t.isFree) return false;
      if (slotTeacherFilter === "SUBJECT" && !t.teachesSubject) return false;
      if (slotTeacherSearch.trim()) {
        const q = slotTeacherSearch.toLowerCase().trim();
        const matchName = t.name.toLowerCase().includes(q);
        const matchIts = t.its.toLowerCase().includes(q);
        const matchSubj = t.subjects.some((s: string) => s.toLowerCase().includes(q));
        if (!matchName && !matchIts && !matchSubj) return false;
      }
      return true;
    });
  }, [slotTeacherAvailabilityList, slotTeacherFilter, slotTeacherSearch]);


  const filteredTakhteet = useMemo(() => {
    const list = Array.isArray(takhteetList) ? takhteetList : [];
    const q = takhteetSearch.toLowerCase().trim();
    return list.filter((item) => {
      if (!item) return false;
      const cName = item.className || item.class?.name || "";
      if (takhteetClassFilter !== "ALL" && cName !== takhteetClassFilter && !cName.startsWith(takhteetClassFilter)) {
        return false;
      }
      if (!q) return true;
      const tName = item.teacherName || (item.teacher?.user ? `${item.teacher.user.firstName || ""} ${item.teacher.user.lastName || ""}` : "");
      return (
        item.subject?.toLowerCase().includes(q) ||
        tName.toLowerCase().includes(q) ||
        cName.toLowerCase().includes(q) ||
        item.title?.toLowerCase().includes(q) ||
        item.description?.toLowerCase().includes(q)
      );
    });
  }, [takhteetList, takhteetSearch, takhteetClassFilter]);

  useEffect(() => {
    setTakhteetPage(1);
  }, [takhteetSearch, takhteetClassFilter]);

  const totalTakhteetPages = Math.ceil(filteredTakhteet.length / TAKHTEET_PAGE_SIZE) || 1;
  const paginatedTakhteet = useMemo(() => {
    return filteredTakhteet.slice((takhteetPage - 1) * TAKHTEET_PAGE_SIZE, takhteetPage * TAKHTEET_PAGE_SIZE);
  }, [filteredTakhteet, takhteetPage]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* People & Directory Hub Navigation */}
      <AdminHubTabs
        hubTitle="Academics & Operations"
        hubDescription="Manage timetables, Darajah classes, teacher allocations, badal substitutions, and curriculum takhteet."
        tabs={[
          { label: "Classes Directory", href: "/admin/classes", icon: BookOpen },
          { label: "Timetable & Badal Master", href: "/admin/timetable", icon: CalendarDays },
          { label: "Takhteet Curriculum", href: "/admin/takhteet", icon: ClipboardList },
          { label: "Tilawat Dua", href: "/admin/tilawat-dua", icon: Sparkles, badge: "Daily" },
          { label: "Daily Tracking", href: "/admin/tracking", icon: ShieldCheck },
        ]}
      />

      {/* Hero Header Banner */}
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative overflow-hidden rounded-3xl p-5 sm:p-7 text-white shadow-xl"
        style={{ background: "linear-gradient(135deg, #0d0d0d 0%, #1c1c1c 50%, #0d0d0d 100%)" }}
      >
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start sm:items-center gap-3.5">
            <div
              className="w-14 h-14 rounded-2xl flex items-center justify-center shadow-lg shrink-0 border border-amber-400/40"
              style={{ background: "linear-gradient(135deg, #d4af37, #b8860b)" }}
            >
              <CalendarDays className="w-7 h-7 text-slate-950" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-black uppercase tracking-wider bg-amber-400 text-slate-950 px-2.5 py-0.5 rounded-full shadow-xs">
                  Official Academic Timetable Master
                </span>
                <span className="text-xs text-emerald-200 font-mono">1448 H • Term I</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight mt-1 text-white">
                Darajah &amp; Faculty Timetable Hub
              </h1>
              <p className="text-xs text-emerald-100/80 mt-0.5 max-w-xl">
                Multi-dimensional scheduling: Asatezah tracking, dynamic Darajah navigation, 1-click Badal assistant, and slot creation.
              </p>
            </div>
          </div>

          {/* Unified Minimal Header Action Bar */}
          <div className="flex items-center gap-2 self-start lg:self-center flex-wrap">
            {/* Minimal Segmented View Switcher */}
            <div className="flex items-center p-0.5 bg-black/60 rounded-xl border border-white/10 shrink-0 shadow-inner">
              <button
                type="button"
                onClick={() => handleSetViewMode("normal")}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 cursor-pointer ${
                  viewMode === "normal"
                    ? "bg-emerald-400 text-slate-950 font-black shadow-xs"
                    : "text-slate-300 hover:text-white"
                }`}
                title="Switch to Presentation View"
              >
                <Eye className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Normal</span>
              </button>
              <button
                type="button"
                onClick={() => handleSetViewMode("management")}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 cursor-pointer ${
                  viewMode === "management"
                    ? "bg-amber-400 text-slate-950 font-black shadow-xs"
                    : "text-slate-300 hover:text-white"
                }`}
                title="Switch to Management Mode"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Management</span>
              </button>
            </div>

            {viewMode === "normal" ? (
              <Button
                onClick={() => window.print()}
                variant="outline"
                className="bg-white/10 hover:bg-white/15 text-white border-white/20 text-xs font-semibold gap-1.5 px-3 h-9 rounded-xl cursor-pointer"
                title="Print clean timetable schedule"
              >
                <Printer className="w-3.5 h-3.5 text-amber-300" />
                <span>Print</span>
              </Button>
            ) : (
              <>
                {/* 1. Primary Action */}
                <Button
                  onClick={() => openNewSlotModal(selectedClassName)}
                  className="bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs gap-1.5 px-3.5 h-9 rounded-xl shadow-md cursor-pointer transition-all"
                >
                  <Plus className="w-4 h-4 text-slate-950 stroke-[2.5]" />
                  <span>New Slot</span>
                </Button>

                {/* 2. Key Action: Assign Badal */}
                <Button
                  onClick={() => openBadalForCurrentSelection(badalDate)}
                  variant="outline"
                  className="bg-white/10 hover:bg-white/15 text-white border-white/20 text-xs font-semibold gap-1.5 px-3 h-9 rounded-xl cursor-pointer transition-all"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5 text-amber-400" />
                  <span className="hidden sm:inline">Assign Badal</span>
                </Button>

                {/* 3. AI Smart-Fill */}
                <Button
                  onClick={() => setAiFillModalOpen(true)}
                  variant="outline"
                  className="bg-white/10 hover:bg-white/15 text-amber-300 border-amber-400/30 text-xs font-semibold gap-1.5 px-3 h-9 rounded-xl cursor-pointer transition-all"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  <span className="hidden sm:inline">AI Smart-Fill</span>
                </Button>

                {/* 4. Consolidated Tools Popover */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setHeaderToolsOpen(!headerToolsOpen)}
                    className="bg-white/10 hover:bg-white/15 text-white/90 border border-white/20 text-xs font-semibold gap-1.5 px-2.5 h-9 rounded-xl inline-flex items-center cursor-pointer transition-colors"
                    title="Additional management tools"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-amber-300" />
                    <span>Tools</span>
                    <ChevronDown className="w-3 h-3 text-white/60 ml-0.5" />
                  </button>

                  {headerToolsOpen && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setHeaderToolsOpen(false)} />
                      <div className="absolute right-0 mt-2 w-60 bg-stone-900 border border-amber-400/30 rounded-2xl shadow-2xl p-1.5 z-50 animate-fade-in text-white space-y-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setHeaderToolsOpen(false);
                            openLeaveModal("TEACHER");
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold rounded-xl hover:bg-white/10 text-rose-300 transition-colors text-left cursor-pointer"
                        >
                          <UserMinus className="w-4 h-4 text-rose-400" />
                          <span>Mark Leave (Unavailable)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setHeaderToolsOpen(false);
                            setShowTabSettingsModal(true);
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold rounded-xl hover:bg-white/10 text-amber-200 transition-colors text-left cursor-pointer"
                        >
                          <Eye className="w-4 h-4 text-amber-300" />
                          <span>Display / Hide Tabs</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setHeaderToolsOpen(false);
                            handleSyncMasterTimetable();
                          }}
                          disabled={loading || syncingMaster}
                          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold rounded-xl hover:bg-white/10 text-white/90 transition-colors text-left cursor-pointer"
                        >
                          <Sparkles className="w-4 h-4 text-amber-400" />
                          <span>{syncingMaster ? "Syncing Master..." : "Sync Master Timetable"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setHeaderToolsOpen(false);
                            window.print();
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold rounded-xl hover:bg-white/10 text-white/70 transition-colors text-left cursor-pointer"
                        >
                          <Printer className="w-4 h-4 text-white/60" />
                          <span>Print Timetable</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </>
            )}

            {/* Refresh Icon Button */}
            <button
              type="button"
              onClick={() => fetchTimetableData(true)}
              disabled={loading || refreshing || syncingMaster}
              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/15 text-white border border-white/20 flex items-center justify-center transition-all cursor-pointer"
              title="Refresh Timetable"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-amber-300" : "text-white/80"}`} />
            </button>
          </div>
        </div>

        {/* Live Metrics Counter Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3 mt-6 pt-5 border-t border-emerald-800/60">
          <div className="bg-white/5 border border-white/10 rounded-2xl p-3 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-400/20 text-amber-300 flex items-center justify-center font-bold">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <div className="text-base sm:text-lg font-black text-white">{classes.length || 8} Classes</div>
              <div className="text-[10px] text-emerald-200/80 uppercase tracking-wider font-semibold">Darajah 1A–4B</div>
            </div>
          </div>

          <div className="bg-white/5 border border-white/10 rounded-2xl p-3 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-400/20 text-emerald-300 flex items-center justify-center font-bold">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <div className="text-base sm:text-lg font-black text-white">{slots.length} Slots</div>
              <div className="text-[10px] text-emerald-200/80 uppercase tracking-wider font-semibold">Weekly Scheduled</div>
            </div>
          </div>

          <div className="bg-white/5 border border-white/10 rounded-2xl p-3 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-teal-400/20 text-teal-300 flex items-center justify-center font-bold">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <div className="text-base sm:text-lg font-black text-white">{teachers.length} Asatezah</div>
              <div className="text-[10px] text-emerald-200/80 uppercase tracking-wider font-semibold">Teaching Faculty</div>
            </div>
          </div>

          <div className="bg-white/5 border border-white/10 rounded-2xl p-3 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-400/20 text-amber-300 flex items-center justify-center font-bold">
              <ArrowRightLeft className="w-4 h-4" />
            </div>
            <div>
              <div className="text-base sm:text-lg font-black text-white">{todayBadals.length} Badals</div>
              <div className="text-[10px] text-emerald-200/80 uppercase tracking-wider font-semibold">Active Substitutions</div>
            </div>
          </div>

          <div
            onClick={() => setShowUnavailableFacultyModal(true)}
            className={`rounded-2xl p-3 flex items-center justify-between gap-3 border transition-all cursor-pointer hover:shadow-md hover:scale-[1.01] active:scale-[0.99] group ${
              teachers.some((t) => t.isUnavailable)
                ? "bg-rose-500/25 border-rose-400/60 text-rose-200 animate-pulse hover:bg-rose-500/35"
                : "bg-white/5 border-white/10 text-emerald-200 hover:bg-white/10"
            }`}
            title="Click to view full Leave Management details, photos & leave till dates"
          >
            <div className="flex items-center gap-3">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold ${
                teachers.some((t) => t.isUnavailable) ? "bg-rose-500/30 text-rose-200" : "bg-emerald-400/20 text-emerald-300"
              }`}>
                <UserMinus className="w-4 h-4" />
              </div>
              <div>
                <div className="text-base sm:text-lg font-black text-white flex items-center gap-1.5">
                  <span>{teachers.filter((t) => t.isUnavailable).length} On Leave</span>
                  <span className="text-[10px] font-mono text-amber-300 bg-amber-400/20 px-1.5 py-0.2 rounded-full border border-amber-400/30">
                    Live Sync
                  </span>
                </div>
                <div className="text-[10px] uppercase tracking-wider font-semibold opacity-90 flex items-center gap-1">
                  <span>{teachers.some((t) => t.isUnavailable) ? "Unavailable Faculty" : "All Faculty Active"}</span>
                  <span className="text-[9px] text-amber-300 group-hover:underline">· View Details</span>
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-white/60 group-hover:text-amber-300 transition-colors" />
          </div>
        </div>

        {/* Primary View Switcher Navigation Tabs */}
        <div className="mt-5 pt-4 border-t border-emerald-800/60 flex items-center gap-2 overflow-x-auto scrollbar-none">
          {visibleTabs.classes && (
            <button
              onClick={() => setActiveTab("classes")}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 shrink-0 ${
                activeTab === "classes"
                  ? "bg-amber-400 text-slate-950 shadow-md ring-2 ring-amber-300/40"
                  : "bg-white/10 text-white hover:bg-white/20"
              }`}
            >
              <BookOpen className="w-4 h-4" />
              <span>1. Darajah Schedule (1A–4B)</span>
            </button>
          )}

          {visibleTabs["master-overview"] && (
            <button
              onClick={() => setActiveTab("master-overview")}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 shrink-0 ${
                activeTab === "master-overview"
                  ? "bg-amber-400 text-slate-950 shadow-md ring-2 ring-amber-300/40"
                  : "bg-white/10 text-white hover:bg-white/20"
              }`}
            >
              <Layers className="w-4 h-4" />
              <span>2. All 8 Darajahs Master View</span>
            </button>
          )}

          {visibleTabs.teachers && (
            <button
              onClick={() => setActiveTab("teachers")}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 shrink-0 ${
                activeTab === "teachers"
                  ? "bg-amber-400 text-slate-950 shadow-md ring-2 ring-amber-300/40"
                  : "bg-white/10 text-white hover:bg-white/20"
              }`}
            >
              <Users className="w-4 h-4" />
              <span>3. Asatezah Individual Timetables</span>
            </button>
          )}

          {visibleTabs.badal && (
            <button
              onClick={() => setActiveTab("badal")}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 shrink-0 ${
                activeTab === "badal"
                  ? "bg-amber-400 text-slate-950 shadow-md ring-2 ring-amber-300/40"
                  : "bg-white/10 text-white hover:bg-white/20"
              }`}
            >
              <ArrowRightLeft className="w-4 h-4" />
              <span>4. Badal Coverage Desk</span>
              {badals.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-emerald-950 text-amber-300 font-mono font-bold">
                  {badals.length}
                </span>
              )}
            </button>
          )}

          {visibleTabs.takhteet && (
            <button
              onClick={() => setActiveTab("takhteet")}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 shrink-0 ${
                activeTab === "takhteet"
                  ? "bg-amber-400 text-slate-950 shadow-md ring-2 ring-amber-300/40"
                  : "bg-white/10 text-white hover:bg-white/20"
              }`}
            >
              <ClipboardList className="w-4 h-4" />
              <span>5. Takhteet Allocations ({takhteetList.length})</span>
            </button>
          )}

          {/* Hide / Display Tabs Config Button */}
          <button
            onClick={() => setShowTabSettingsModal(true)}
            className="px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 bg-white/10 hover:bg-white/20 text-amber-200 border border-dashed border-amber-400/40 cursor-pointer ml-auto"
            title="Configure which timetable tabs are displayed or hidden"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-amber-300" />
            <span>Hide / Display Tabs</span>
            {Object.values(visibleTabs).filter((v) => !v).length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-amber-400 text-slate-950 font-black">
                {Object.values(visibleTabs).filter((v) => !v).length} hidden
              </span>
            )}
          </button>
        </div>
      </motion.div>

      {/* Empty State Banner if no slots exist */}
      {slots.length === 0 && !loading && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="p-6 rounded-3xl bg-amber-50 border-2 border-amber-300/80 shadow-md">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-[#1c1c1c] text-amber-300 flex items-center justify-center font-bold text-xl shrink-0 shadow-sm">
                <Sparkles className="w-6 h-6 text-amber-400" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-black text-slate-900">
                  Timetable Not Initialized in Cloud Database
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-0.5 max-w-xl">
                  The database currently has 0 timetable slots. Click below to generate all 8 Darajah classes (1A–4B), assign official Class Masools, and populate all 240 weekly slots for classes and Asatezah.
                </p>
              </div>
            </div>
            <Button
              onClick={handleSyncMasterTimetable}
              disabled={syncingMaster}
              className="bg-[#1c1c1c] hover:bg-[#1c1c1c] text-amber-300 hover:text-white font-black text-xs sm:text-sm gap-2 shrink-0 px-5 py-3 rounded-2xl shadow-lg border border-amber-400/40"
            >
              <Sparkles className={`w-4 h-4 ${syncingMaster ? "animate-spin text-amber-400" : "text-amber-400"}`} />
              {syncingMaster ? "Generating 240 Slots..." : "Initialize Master Timetable (240 Slots)"}
            </Button>
          </div>
        </motion.div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          TAB 1: DARAJAH CLASS TIMETABLES (WITH DYNAMIC SCROLLING CAROUSEL)
         ───────────────────────────────────────────────────────────── */}
      {activeTab === "classes" && (
        <div className="space-y-6">
          {/* Dynamic Darajah Horizontal Scroll Selector Bar */}
          <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200/90 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-black uppercase text-slate-400 tracking-wider">
                  Darajah Classes:
                </span>
                <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                  Click a class to view its weekly timetable
                </span>
              </div>

              {/* Scroll Arrow Controls */}
              <div className="flex items-center gap-1">
                <button
                  onClick={() => scrollDarajah("left")}
                  className="p-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 transition-colors"
                  title="Scroll left"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() => scrollDarajah("right")}
                  className="p-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 transition-colors"
                  title="Scroll right"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Pills Container */}
            <div
              ref={darajahScrollRef}
              className="flex items-center gap-3 overflow-x-auto pb-1 scrollbar-none scroll-smooth"
            >
              {classes.map((cls) => {
                const isSelected = selectedClassName === cls.name;
                const slotCount = cls.slotCount || 30;
                return (
                  <button
                    key={cls.id}
                    onClick={() => setSelectedClassName(cls.name)}
                    className={`px-4 py-2.5 rounded-2xl text-xs font-bold transition-all shrink-0 flex items-center gap-3 border ${
                      isSelected
                        ? "bg-[#1c1c1c] text-amber-300 border-amber-400/50 shadow-md ring-2 ring-emerald-600/30"
                        : "bg-slate-50 hover:bg-emerald-50/60 text-slate-700 border-slate-200 hover:border-emerald-300"
                    }`}
                  >
                    {/* Masool micro-avatar */}
                    <Avatar className="w-7 h-7 ring-1 ring-amber-400/50 shrink-0">
                      {cls.masoolAvatar && <AvatarImage src={cls.masoolAvatar} alt={cls.masoolName} />}
                      <AvatarFallback className={`text-[10px] font-bold ${isSelected ? "bg-amber-400 text-slate-950" : "bg-emerald-900 text-amber-300"}`}>
                        {getInitials(cls.masoolName || cls.name)}
                      </AvatarFallback>
                    </Avatar>

                    <div className="text-left">
                      <div className="font-extrabold text-xs">
                        Class {cls.name}
                      </div>
                      <div className={`text-[10px] ${isSelected ? "text-emerald-200" : "text-slate-400"}`}>
                        {cls.studentCount || 0} Talabat • {slotCount} Slots
                      </div>
                    </div>

                    <span
                      className={`text-[10px] font-mono px-1.5 py-0.5 rounded-md font-bold ml-1 ${
                        isSelected ? "bg-amber-400 text-slate-950" : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {cls.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Class Header Card with Masool Profile, Talabat Roster & Live Status */}
          {activeClassObj && (
            <div className="bg-gradient-to-r from-emerald-50/90 via-white to-amber-50/70 p-4 sm:p-5 rounded-3xl border border-emerald-200/80 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center gap-5">
                {/* Masool Profile Picture & Info */}
                <div className="flex items-center gap-4">
                  {activeClassObj.masoolAvatar ? (
                    <div
                      onClick={() =>
                        setViewingMasoolPhoto({
                          name: activeClassObj.masoolName,
                          avatar: activeClassObj.masoolAvatar,
                          its: activeClassObj.masoolIts,
                          className: activeClassObj.name,
                        })
                      }
                      className="relative group cursor-pointer shrink-0"
                      title="Click to view full Masool profile photo"
                    >
                      <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl ring-4 ring-amber-400/90 shadow-md overflow-hidden bg-slate-900 flex items-center justify-center transition-transform duration-200 group-hover:scale-105">
                        <img
                          src={activeClassObj.masoolAvatar}
                          alt={activeClassObj.masoolName}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="absolute inset-0 bg-black/40 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-[10px] font-bold gap-1">
                        <Eye className="w-3.5 h-3.5 text-amber-300" />
                        <span>View</span>
                      </div>
                    </div>
                  ) : (
                    <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl ring-3 ring-amber-400/50 bg-gradient-to-br from-[#1c1c1c] to-[#1c1c1c] text-amber-300 flex items-center justify-center text-lg sm:text-xl font-black shrink-0 shadow-md">
                      {getInitials(activeClassObj.masoolName)}
                    </div>
                  )}

                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] font-black uppercase tracking-wider bg-[#1c1c1c] text-amber-300 px-2 py-0.5 rounded-md shadow-2xs">
                        Class Masool (مسؤول)
                      </span>
                      <span className="text-xs font-semibold text-slate-500 font-mono">
                        ITS: {activeClassObj.masoolIts || "—"}
                      </span>
                      {activeClassObj.masoolAvatar && (
                        <button
                          type="button"
                          onClick={() =>
                            setViewingMasoolPhoto({
                              name: activeClassObj.masoolName,
                              avatar: activeClassObj.masoolAvatar,
                              its: activeClassObj.masoolIts,
                              className: activeClassObj.name,
                            })
                          }
                          className="text-[10px] font-bold text-amber-800 hover:text-amber-950 underline cursor-pointer flex items-center gap-1"
                        >
                          <Eye className="w-3 h-3 text-amber-600" /> View Photo
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-2.5 mt-1 flex-wrap">
                      <h3 className="text-base sm:text-xl font-extrabold text-slate-900">
                        {activeClassObj.masoolName || "Not Assigned"}
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          setTargetMasoolTeacherId(activeClassObj.teacherId || "");
                          setMasoolModalOpen(true);
                        }}
                        className="text-[11px] font-black text-amber-900 bg-amber-100 hover:bg-amber-200 border border-amber-300 px-2.5 py-0.5 rounded-xl cursor-pointer flex items-center gap-1 transition-all shadow-xs"
                        title="Assign or change faculty teacher in-charge of this class"
                      >
                        <UserCheck className="w-3.5 h-3.5 text-amber-700" />
                        <span>Assign Faculty</span>
                      </button>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-600 mt-0.5">
                      <span className="font-semibold text-emerald-800">Class {activeClassObj.name}</span>
                      <span>•</span>
                      <span className="text-slate-500">Room {activeClassObj.name}</span>
                    </div>
                  </div>
                </div>

                {/* Enrolled Talabat (Students) of this Specific Darajah */}
                <div className="flex items-center gap-3 pl-0 sm:pl-5 sm:border-l border-emerald-200/80">
                  <div className="flex -space-x-2 overflow-hidden shrink-0">
                    {(activeClassObj.talabat || []).slice(0, 4).map((student: any) => (
                      <Avatar key={student.id} className="inline-block w-8 h-8 ring-2 ring-white">
                        {student.avatarUrl && <AvatarImage src={student.avatarUrl} alt={student.name} />}
                        <AvatarFallback className="bg-emerald-800 text-amber-200 text-[9px] font-black">
                          {getInitials(student.name)}
                        </AvatarFallback>
                      </Avatar>
                    ))}
                  </div>
                  <div>
                    <div className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                      <span>{(activeClassObj.talabat?.length || activeClassObj.studentCount || 0)} Talabat Enrolled</span>
                    </div>
                    <button
                      onClick={() => setTalabatModalOpen(true)}
                      className="text-[11px] font-bold text-emerald-800 hover:text-emerald-950 underline flex items-center gap-1 cursor-pointer transition-colors mt-0.5"
                    >
                      <Users className="w-3 h-3 text-emerald-700" />
                      View Talabat Directory
                    </button>
                  </div>
                </div>
              </div>

              {/* Quick Actions & Live Dynamic Sync Indicator */}
              <div className="flex items-center gap-2.5 flex-wrap self-start lg:self-center">
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-100/90 border border-emerald-300 text-[11px] font-black text-emerald-950 shadow-2xs">
                  <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
                  <span>Live Dynamic Sync</span>
                </div>
                <Button
                  onClick={() => setTalabatModalOpen(true)}
                  variant="outline"
                  size="sm"
                  className="bg-white/90 hover:bg-emerald-50 text-emerald-900 border-emerald-300 font-bold text-xs gap-1.5 rounded-xl shadow-2xs"
                >
                  <Users className="w-3.5 h-3.5 text-emerald-700" />
                  Talabat Directory ({(activeClassObj.talabat?.length || activeClassObj.studentCount || 0)})
                </Button>
                <Button
                  onClick={() => openNewSlotModal(activeClassObj.name)}
                  className="bg-[#1c1c1c] hover:bg-[#1c1c1c] text-amber-300 font-black text-xs gap-1.5 shadow-sm px-3.5 py-2 rounded-xl"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Slot
                </Button>
                <Button
                  onClick={() => window.print()}
                  variant="outline"
                  size="sm"
                  className="text-xs font-bold gap-1 border-slate-300 text-slate-700 hover:bg-slate-100 rounded-xl px-3 py-2"
                >
                  <Printer className="w-3.5 h-3.5 text-slate-500" /> Print
                </Button>
              </div>
            </div>
          )}

          {/* TableMaster Subject Load Distribution & Spotlight Bar */}
          {classSubjectStats.length > 0 && (
            <div className="bg-white p-3.5 sm:p-4 rounded-3xl border border-slate-200/90 shadow-2xs space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider">
                    TableMaster Subject Load ({classSubjectStats.length} Subjects):
                  </span>
                  <span className="text-[11px] text-slate-500 font-medium">
                    Click any subject to spotlight across the weekly timetable
                  </span>
                </div>
                {spotlightSubject && (
                  <button
                    onClick={() => setSpotlightSubject(null)}
                    className="text-[10.5px] font-black text-amber-900 hover:text-amber-950 bg-amber-100 px-2.5 py-0.5 rounded-lg flex items-center gap-1 border border-amber-300 transition-colors"
                  >
                    <X className="w-3 h-3" /> Clear Spotlight: {spotlightSubject}
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                {classSubjectStats.map((item) => {
                  const isSpotlighted = spotlightSubject?.toLowerCase() === item.name.toLowerCase();
                  return (
                    <button
                      key={item.name}
                      onClick={() => toggleSpotlight(item.name)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-2 border ${
                        isSpotlighted
                          ? "ring-2 ring-amber-400 shadow-md scale-105 font-black " + item.theme.badge
                          : "hover:scale-[1.02] " + item.theme.bgLight + " " + item.theme.text + " " + item.theme.border
                      }`}
                    >
                      <span className={`w-2 h-2 rounded-full shrink-0 ${item.theme.dot}`} />
                      <span>{item.name}</span>
                      <span className="text-[10px] opacity-80 font-mono font-bold">
                        {item.count}p ({item.percentage}%)
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Timetable Weekly Matrix with Sticky Day Column & Horizontal Scrolling */}
          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm overflow-hidden">
            {/* Mobile Swipe Hint & Day Pills */}
            <div className="lg:hidden p-2.5 bg-amber-50/90 border-b border-amber-200/70 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-amber-950 font-bold">
                <span className="flex items-center gap-1.5">
                  <span className="animate-pulse">👉</span> Swipe horizontally or tap day below:
                </span>
                <span className="font-mono text-[10px] text-amber-800 bg-amber-200/60 px-2 py-0.5 rounded-full border border-amber-300">
                  Mon – Sat
                </span>
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                {DAYS.map((d) => (
                  <button
                    key={d.day}
                    type="button"
                    onClick={() => {
                      const row = document.getElementById(`admin-matrix-day-${d.day}`);
                      row?.scrollIntoView({ behavior: "smooth", block: "center" });
                    }}
                    className="px-2.5 py-1 rounded-lg text-[10.5px] font-bold bg-white text-slate-800 border border-amber-200/80 shadow-2xs hover:bg-amber-100 active:scale-95 transition-all shrink-0 cursor-pointer"
                  >
                    {d.short}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto touch-auto overscroll-x-contain [-webkit-overflow-scrolling:touch] scrollbar-thin relative pb-2">
              <table className="w-full border-collapse min-w-[960px]">
                <thead>
                  <tr className="bg-[#1c1c1c] text-white">
                    <th className="p-3 text-left text-xs font-black uppercase tracking-wider border-r border-emerald-900/60 w-32 sticky left-0 z-20 bg-[#1c1c1c]">
                      Day / Period
                    </th>
                    {PERIOD_DEFS.map((p) => (
                      <th key={p.period} className="p-3 text-center border-r border-emerald-900/60 last:border-r-0 min-w-[130px]">
                        <div className="text-xs font-black text-amber-300">{p.label}</div>
                        <div className="text-[10px] font-mono opacity-80 mt-0.5">{p.time}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {DAYS.map((d) => (
                    <tr key={d.day} id={`admin-matrix-day-${d.day}`} className="border-b border-slate-100 hover:bg-slate-50/60 transition-colors">
                      {/* Sticky Day Column */}
                      <td className="p-3.5 font-black text-xs text-slate-900 border-r border-slate-200/80 bg-slate-50/95 sticky left-0 z-10 shadow-2xs">
                        <div className="font-extrabold text-slate-900">{d.name}</div>
                        <div className="text-[10px] text-slate-400 font-mono mt-0.5 font-normal">Day {d.day}</div>
                      </td>

                      {/* Periods */}
                      {PERIOD_DEFS.map((p) => {
                        const slot = classSlotsMap.get(`${d.day}_${p.period}`);
                        const todayBadal = todayBadalsMap.get(`${selectedClassName}_${p.period}`);
                        const theme = slot ? getSubjectTheme(slot.subject) : null;
                        const isMatch = !spotlightSubject || (slot && slot.subject && slot.subject.toLowerCase() === spotlightSubject.toLowerCase());

                        return (
                          <td key={p.period} className="p-2 border-r border-slate-100 last:border-r-0 align-top">
                            {slot ? (
                              slot.isBreak ? (
                                <div
                                  onClick={() => viewMode === "normal" && setInspectSlot({ ...slot, className: selectedClassName })}
                                  className={`p-2.5 rounded-2xl bg-amber-50/80 border border-dashed border-amber-300 hover:shadow-md transition-all shadow-2xs group relative flex flex-col justify-between min-h-[114px] ${
                                    viewMode === "normal" ? "cursor-pointer hover:border-amber-400" : ""
                                  }`}
                                >
                                  <div>
                                    <div className="flex items-start justify-between gap-1">
                                      <span className="text-[10px] font-black px-2 py-0.5 rounded-md leading-tight text-left bg-amber-200/90 text-amber-950 border border-amber-300">
                                        ☕ {slot.breakName || "Free / Receiving"}
                                      </span>
                                      {viewMode === "management" && (
                                        <div className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-0.5 shrink-0 bg-white/90 p-0.5 rounded-md shadow-2xs">
                                          <button
                                            type="button"
                                            onClick={(e) => { e.stopPropagation(); openEditSlotModal(slot); }}
                                            className="p-1 rounded hover:bg-emerald-100 text-slate-600 hover:text-emerald-900 cursor-pointer"
                                            title="Edit slot details"
                                          >
                                            <Pencil className="w-2.5 h-2.5" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={(e) => { e.stopPropagation(); handleDeleteSlot(slot.id); }}
                                            className="p-1 rounded hover:bg-red-100 text-slate-400 hover:text-red-600 cursor-pointer"
                                            title="Delete slot"
                                          >
                                            <Trash2 className="w-2.5 h-2.5" />
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                    <div className="text-[11px] font-bold text-amber-900 mt-2">
                                      {slot.teacherName ? `${slot.teacherName} (Receiving)` : "Free Period"}
                                    </div>
                                  </div>
                                  <div className="text-[9px] font-mono text-slate-500 pt-1 border-t border-amber-200/60">
                                    {slot.roomNumber || "Faculty Desk"}
                                  </div>
                                </div>
                              ) : theme ? (
                                <div
                                  onClick={() => viewMode === "normal" && setInspectSlot({ ...slot, className: selectedClassName, todayBadal })}
                                  style={{ borderLeftColor: theme.accent, borderLeftWidth: "4px" }}
                                  className={`p-2.5 rounded-2xl bg-gradient-to-br ${theme.bgGradient} border ${theme.border} hover:shadow-md transition-all shadow-2xs group relative flex flex-col justify-between min-h-[114px] ${
                                    viewMode === "normal" ? "cursor-pointer hover:border-emerald-500" : ""
                                  } ${
                                    !isMatch ? "opacity-30 grayscale-[40%] scale-98" : spotlightSubject ? "ring-2 ring-amber-400 shadow-md scale-[1.02]" : ""
                                  }`}
                                >
                                  <div>
                                    {/* Subject Badge */}
                                    <div className="flex items-start justify-between gap-1">
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          toggleSpotlight(slot.subject);
                                        }}
                                        title="Click to spotlight this subject"
                                        className={`text-[10.5px] font-extrabold px-2 py-0.5 rounded-md leading-tight text-left cursor-pointer transition-transform hover:scale-105 ${theme.badge}`}
                                      >
                                        {slot.subject}
                                      </button>

                                      {/* Action buttons on hover (Management Mode Only) */}
                                      {viewMode === "management" && (
                                        <div className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-0.5 shrink-0 bg-white/90 p-0.5 rounded-md shadow-2xs">
                                          <button
                                            type="button"
                                            onClick={(e) => { e.stopPropagation(); openEditSlotModal(slot); }}
                                            className="p-1 rounded hover:bg-emerald-100 text-slate-600 hover:text-emerald-900 cursor-pointer"
                                            title="Edit lesson details"
                                          >
                                            <Pencil className="w-2.5 h-2.5" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={(e) => { e.stopPropagation(); handleDeleteSlot(slot.id); }}
                                            className="p-1 rounded hover:bg-red-100 text-slate-400 hover:text-red-600 cursor-pointer"
                                            title="Delete slot"
                                          >
                                            <Trash2 className="w-2.5 h-2.5" />
                                          </button>
                                        </div>
                                      )}
                                    </div>

                                    {/* Asatezah Profile Picture & Name */}
                                    <div className="flex items-center gap-2 mt-2 pt-1">
                                      <Avatar className="w-6 h-6 ring-1 ring-emerald-600/40 shrink-0 shadow-2xs">
                                        {!/mustafa\s*sir/i.test(slot.teacherName || "") && slot.teacherAvatar && (
                                          <AvatarImage src={slot.teacherAvatar} alt={slot.teacherName} />
                                        )}
                                        <AvatarFallback className="bg-emerald-950 text-amber-300 text-[9px] font-black">
                                          {getInitials(slot.teacherName)}
                                        </AvatarFallback>
                                      </Avatar>
                                      <div className="min-w-0 flex-1">
                                        <div
                                          className="text-[11px] text-slate-900 font-bold truncate leading-tight"
                                          title={slot.teacherName}
                                        >
                                          {slot.teacherName}
                                        </div>
                                        {!/mustafa\s*sir/i.test(slot.teacherName || "") && slot.teacherIts && (
                                          <div className="text-[9px] font-mono text-slate-400">
                                            ITS: {slot.teacherIts}
                                          </div>
                                        )}
                                      </div>
                                    </div>

                                    {/* Mini Takhteet Progress Tracker (Management Mode) */}
                                    {viewMode === "management" && !slot.isBreak && slot.subject && (
                                      <div className="mt-1.5 pt-1 border-t border-slate-200/50 flex items-center justify-between text-[9.5px]">
                                        <span className="font-bold text-slate-500">Takhteet:</span>
                                        {(() => {
                                          const match = (takhteetList || []).find((p: any) =>
                                            p && p.subject && p.subject.toLowerCase().trim() === slot.subject.toLowerCase().trim() &&
                                            (p.className?.toLowerCase().includes(selectedClassName.toLowerCase()) || p.classId === slot.classId)
                                          );
                                          if (!match) return <span className="text-slate-400 font-mono text-[9px]">—</span>;
                                          const prog = match.progress || 0;
                                          return (
                                            <span className={`font-mono font-black text-[9px] px-1.5 py-0.2 rounded ${
                                              prog >= 100 ? "bg-emerald-100 text-emerald-800" : prog > 0 ? "bg-blue-100 text-blue-800" : "bg-amber-100 text-amber-800"
                                            }`}>
                                              {prog}%
                                            </span>
                                          );
                                        })()}
                                      </div>
                                    )}

                                    {/* Faculty on Leave / Unavailable Alert */}
                                    {slot.isUnavailable && (
                                      <div className="mt-1.5 p-1.5 rounded-lg bg-rose-50 border border-rose-300 text-rose-950 flex flex-col gap-0.5 animate-pulse">
                                        <div className="flex items-center gap-1 text-[10px] font-black text-rose-700">
                                          <AlertTriangle className="w-3 h-3 text-rose-600 shrink-0" />
                                          <span>UNAVAILABLE (ON LEAVE)</span>
                                        </div>
                                        <div className="text-[9px] text-rose-800 font-medium truncate">
                                          {slot.leaveReason || "Approved Leave"}
                                        </div>
                                        {slot.leaveDates && (
                                          <div className="text-[8.5px] font-mono text-rose-600">
                                            {slot.leaveDates}
                                          </div>
                                        )}
                                      </div>
                                    )}

                                    {/* Active Badal Alert Tag if substituted today */}
                                    {todayBadal && (
                                      <div className="mt-1.5 p-1.5 rounded-xl bg-amber-100/90 border border-amber-300 text-[9.5px] font-bold text-amber-950 flex flex-col gap-1 shadow-2xs">
                                        <div className="flex items-center justify-between gap-1">
                                          <div className="flex items-center gap-1 min-w-0">
                                            <ArrowRightLeft className="w-3 h-3 text-amber-700 shrink-0" />
                                            <span className="truncate">Badal: {todayBadal.badalTeacherName}</span>
                                          </div>
                                          {viewMode === "management" && (
                                            <div className="flex items-center gap-1 shrink-0">
                                              <button
                                                type="button"
                                                onClick={(e) => { e.stopPropagation(); openEditBadalModal(todayBadal); }}
                                                className="p-1 rounded bg-white hover:bg-emerald-100 text-emerald-800 shadow-2xs transition-all cursor-pointer"
                                                title="Edit Badal substitute"
                                              >
                                                <Pencil className="w-2.5 h-2.5" />
                                              </button>
                                              <button
                                                type="button"
                                                onClick={(e) => { e.stopPropagation(); openDissolveBadalModal(todayBadal); }}
                                                className="p-1 rounded bg-white hover:bg-rose-100 text-rose-700 shadow-2xs transition-all cursor-pointer"
                                                title="Dissolve Badal proxy"
                                              >
                                                <Ban className="w-2.5 h-2.5" />
                                              </button>
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    )}
                                  </div>

                                  {/* Bottom bar */}
                                  <div className="flex items-center justify-between mt-2 pt-1.5 border-t border-slate-100/80">
                                    <span className="text-[9px] font-mono text-slate-500 font-medium">
                                      {slot.roomNumber || `Room ${slot.className}`}
                                    </span>
                                    {viewMode === "management" ? (
                                      todayBadal ? (
                                        <button
                                          type="button"
                                          onClick={(e) => { e.stopPropagation(); openEditBadalModal(todayBadal); }}
                                          className="px-2 py-0.5 rounded-lg text-[9.5px] font-black shrink-0 flex items-center gap-1 shadow-2xs transition-colors bg-amber-300 hover:bg-amber-400 text-slate-950 cursor-pointer"
                                          title="Manage, edit or dissolve this Badal substitution"
                                        >
                                          <Pencil className="w-2.5 h-2.5" />
                                          <span>Edit Badal</span>
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={(e) => { e.stopPropagation(); openBadalModalForSlot(slot); }}
                                          className={`px-2 py-0.5 rounded-lg text-[9.5px] font-black shrink-0 flex items-center gap-1 shadow-2xs transition-colors cursor-pointer ${
                                            slot.isUnavailable
                                              ? "bg-rose-500 hover:bg-rose-600 text-white animate-pulse"
                                              : "bg-amber-400 hover:bg-amber-300 text-slate-950"
                                          }`}
                                          title={slot.isUnavailable ? "Teacher is on leave! Click to assign Badal substitute" : "Get Badal help or assign substitute for this lesson"}
                                        >
                                          <ArrowRightLeft className="w-2.5 h-2.5" />
                                          <span>{slot.isUnavailable ? "🚨 Assign Badal" : "Badal Help"}</span>
                                        </button>
                                      )
                                    ) : (
                                      <span className="text-[9px] text-slate-400 font-mono">
                                        {p.time}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              ) : null
                            ) : viewMode === "management" ? (
                              <button
                                onClick={() => openNewSlotModal(selectedClassName, d.day, p.period)}
                                className="w-full h-24 rounded-2xl border border-dashed border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/40 transition-all flex flex-col items-center justify-center text-slate-300 hover:text-emerald-700 group cursor-pointer"
                                title="Click to schedule a new lesson slot"
                              >
                                <Plus className="w-4 h-4 opacity-40 group-hover:opacity-100 transition-opacity" />
                                <span className="text-[9px] font-bold opacity-0 group-hover:opacity-100 transition-opacity mt-1">
                                  + Add Slot
                                </span>
                              </button>
                            ) : (
                              <div className="w-full h-24 rounded-2xl border border-slate-100 bg-slate-50/30 flex items-center justify-center text-slate-300 text-xs font-mono select-none">
                                —
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          TAB 2: ALL 8 DARAJAH MASTER OVERVIEW (SCROLLABLE MULTI-DARAJAH MATRIX)
         ───────────────────────────────────────────────────────────── */}
      {activeTab === "master-overview" && (
        <div className="space-y-6">
          <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200/90 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-900 flex items-center justify-center font-bold">
                <Layers className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-black text-slate-900">Synchronized All 8 Darajah Master Panorama</h3>
                <p className="text-xs text-slate-500">Horizontal scroll across all Darajah 1A–4B classes side-by-side.</p>
              </div>
            </div>

            {/* Select Day Filter */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
              <span className="text-xs font-black uppercase text-slate-400 tracking-wider shrink-0 mr-1">
                Day:
              </span>
              {DAYS.map((d) => (
                <button
                  key={d.day}
                  onClick={() => setOverviewDay(d.day)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 ${
                    overviewDay === d.day
                      ? "bg-[#1c1c1c] text-amber-300 shadow-sm ring-1 ring-amber-400/40"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {d.name}
                </button>
              ))}
            </div>
          </div>

          {/* Horizontally Scrollable 8-Class Master Grid */}
          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm overflow-hidden">
            {/* Mobile Swipe Hint */}
            <div className="lg:hidden px-3.5 py-2 bg-amber-50/90 border-b border-amber-200/70 text-[11px] text-amber-950 font-bold flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <span className="animate-pulse">👉</span> Swipe horizontally to view all 8 classes
              </span>
              <span className="font-mono text-[10px] text-amber-800 bg-amber-200/60 px-2 py-0.5 rounded-full border border-amber-300">
                All Classes
              </span>
            </div>

            <div className="overflow-x-auto touch-auto overscroll-x-contain [-webkit-overflow-scrolling:touch] scrollbar-thin pb-2">
              <table className="w-full border-collapse min-w-[1200px]">
                <thead>
                  <tr className="bg-[#1c1c1c] text-white">
                    <th className="p-3 text-left text-xs font-black uppercase tracking-wider border-r border-emerald-900/60 w-28 sticky left-0 z-20 bg-[#1c1c1c]">
                      Period
                    </th>
                    {classes.map((cls) => (
                      <th key={cls.id} className="p-3 text-center border-r border-emerald-900/60 last:border-r-0 min-w-[140px]">
                        <div className="text-xs font-black text-amber-300">Class {cls.name}</div>
                        <div className="text-[10px] text-emerald-200 font-mono mt-0.5">Room {cls.name}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {PERIOD_DEFS.map((p) => (
                    <tr key={p.period} className="border-b border-slate-100 hover:bg-slate-50/50 transition-colors">
                      <td className="p-3 font-black text-xs text-slate-900 border-r border-slate-200/80 bg-slate-50/95 sticky left-0 z-10">
                        <div className="text-amber-900 font-bold">{p.label}</div>
                        <div className="text-[10px] font-mono text-slate-500">{p.time}</div>
                      </td>

                      {classes.map((cls) => {
                        const slot = slots.find(
                          (s) => s.className === cls.name && s.dayOfWeek === overviewDay && s.period === p.period
                        );
                        const theme = slot ? getSubjectTheme(slot.subject) : null;
                        const isMatch = !spotlightSubject || (slot && slot.subject && slot.subject.toLowerCase() === spotlightSubject.toLowerCase());

                        return (
                          <td key={cls.id} className="p-2 border-r border-slate-100 last:border-r-0 align-top">
                            {slot && theme ? (
                              <div
                                onClick={() => {
                                  if (viewMode === "normal") {
                                    setInspectSlot({ ...slot, className: cls.name });
                                  } else {
                                    openEditSlotModal(slot);
                                  }
                                }}
                                style={{ borderLeftColor: theme.accent, borderLeftWidth: "3px" }}
                                className={`p-2.5 rounded-xl border transition-all shadow-2xs cursor-pointer ${theme.bgLight} ${theme.border} hover:shadow-md ${
                                  !isMatch ? "opacity-30 grayscale-[40%]" : spotlightSubject ? "ring-2 ring-amber-400 shadow-md scale-[1.02]" : ""
                                }`}
                                title={viewMode === "normal" ? "Click to view lesson overview" : "Click to edit slot in management"}
                              >
                                <div className={`text-xs font-black truncate leading-tight ${theme.text}`}>
                                  {slot.subject}
                                </div>
                                <div className="flex items-center gap-1.5 mt-2">
                                  <Avatar className="w-5 h-5 ring-1 ring-emerald-600/30 shrink-0">
                                    {slot.teacherAvatar && <AvatarImage src={slot.teacherAvatar} alt={slot.teacherName} />}
                                    <AvatarFallback className="bg-emerald-950 text-amber-300 text-[8px] font-black">
                                      {getInitials(slot.teacherName)}
                                    </AvatarFallback>
                                  </Avatar>
                                  <span className="text-[10.5px] text-slate-700 font-bold truncate" title={slot.teacherName}>
                                    {slot.teacherName}
                                  </span>
                                </div>
                              </div>
                            ) : viewMode === "management" ? (
                              <button
                                type="button"
                                onClick={() => openNewSlotModal(cls.name, overviewDay, p.period)}
                                className="h-14 w-full rounded-xl border border-dashed border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/40 flex items-center justify-center text-slate-300 hover:text-emerald-700 transition-all cursor-pointer text-xs"
                                title="Click to schedule slot"
                              >
                                +
                              </button>
                            ) : (
                              <div className="h-14 flex items-center justify-center text-[10px] text-slate-300 font-mono">
                                —
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          TAB 3: ASATEZAAH INDIVIDUAL TEACHER TIMETABLES
         ───────────────────────────────────────────────────────────── */}
      {activeTab === "teachers" && (
        <div className="space-y-6">
          {/* Teacher Selector Bar & Search */}
          <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200/90 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search faculty by name or ITS..."
                  value={teacherSearch}
                  onChange={(e) => setTeacherSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none font-medium"
                />
              </div>

              {activeTeacherObj && (
                <div className="flex items-center gap-3 shrink-0">
                  <div className="flex items-center gap-3 px-3.5 py-2 rounded-2xl bg-slate-50 border border-slate-200">
                    <Avatar
                      onClick={() =>
                        activeTeacherObj.avatarUrl && setViewingMasoolPhoto({
                          name: activeTeacherObj.name,
                          avatar: activeTeacherObj.avatarUrl,
                          its: activeTeacherObj.its,
                          className: "Faculty Member",
                        })
                      }
                      className={`w-11 h-11 ring-2 ring-emerald-700 shrink-0 shadow-sm ${activeTeacherObj.avatarUrl ? "cursor-pointer hover:scale-105 transition-transform" : ""}`}
                      title={activeTeacherObj.avatarUrl ? "Click to view full photo" : activeTeacherObj.name}
                    >
                      {activeTeacherObj.avatarUrl && <AvatarImage src={activeTeacherObj.avatarUrl} alt={activeTeacherObj.name} />}
                      <AvatarFallback className="bg-gradient-to-br from-[#1c1c1c] to-[#1c1c1c] text-amber-300 font-bold text-xs">
                        {getInitials(activeTeacherObj.name)}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <div className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5 flex-wrap">
                        <span>{activeTeacherObj.name}</span>
                        {activeTeacherObj.isUnavailable && (
                          <span className="text-[10px] font-black uppercase tracking-wider bg-rose-500 text-white px-2 py-0.5 rounded-full flex items-center gap-1 animate-pulse">
                            <AlertTriangle className="w-2.5 h-2.5" />
                            UNAVAILABLE (ON LEAVE)
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500 font-mono">
                        ITS: {activeTeacherObj.its || "—"} • {activeTeacherObj.weeklyPeriods} Lessons / Week • {Math.max(0, 54 - (activeTeacherObj.weeklyPeriods || 0))} Free Periods
                      </div>
                      {activeTeacherObj.isUnavailable && (
                        <div className="text-[10px] font-bold text-rose-700 mt-0.5">
                          {activeTeacherObj.leaveReason} {activeTeacherObj.leaveDates ? `(${activeTeacherObj.leaveDates})` : ""}
                        </div>
                      )}
                      {activeTeacherTakhteet && (
                        <div className="mt-2 pt-2 border-t border-slate-200/60 flex items-center gap-2.5 flex-wrap">
                          <div className="flex items-center gap-1 text-[11px] font-black text-slate-800">
                            <ClipboardList className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Takhteet Tracker:</span>
                            <span className="font-mono text-emerald-900 bg-emerald-100 border border-emerald-300 px-1.5 py-0.5 rounded text-[10.5px] font-black">
                              {activeTeacherTakhteet.avgProgress ?? 0}%
                            </span>
                          </div>
                          <div className="w-28 bg-slate-200 h-2 rounded-full overflow-hidden shadow-inner">
                            <div
                              className="bg-gradient-to-r from-emerald-500 to-teal-600 h-full rounded-full transition-all duration-300"
                              style={{ width: `${Math.min(100, Math.max(0, activeTeacherTakhteet.avgProgress || 0))}%` }}
                            />
                          </div>
                          <div className="text-[10px] text-slate-500 font-bold flex items-center gap-1.5">
                            <span className="text-emerald-700">{activeTeacherTakhteet.completedCount || 0} Done</span>
                            <span>•</span>
                            <span className="text-blue-700">{activeTeacherTakhteet.inProgressCount || 0} In Progress</span>
                            <span>•</span>
                            <span>{activeTeacherTakhteet.planCount || activeTeacherTakhteet.assignedPortions?.length || 0} Portions</span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <Button
                    onClick={() => openNewSlotModal("", 1, 1, activeTeacherObj.id)}
                    size="sm"
                    className="bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold gap-1 rounded-xl shadow-xs cursor-pointer"
                    title="Schedule a new lesson for this teacher"
                  >
                    <Plus className="w-3.5 h-3.5" /> + Lesson
                  </Button>

                  <Button
                    onClick={() => openNewSlotModal("", 1, 1, activeTeacherObj.id, true)}
                    size="sm"
                    className="bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black gap-1 rounded-xl shadow-xs cursor-pointer"
                    title="Designate a free time / receiving period for this teacher"
                  >
                    ☕ Free Period
                  </Button>

                  <Button
                    onClick={() => window.print()}
                    variant="outline"
                    size="sm"
                    className="text-xs font-bold gap-1 border-slate-300 text-slate-700 hover:bg-slate-100 rounded-xl cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5 text-slate-500" /> Print
                  </Button>
                </div>
              )}
            </div>

            {/* Asatezah Horizontal Scroll Navigation Bar */}
            <div className="pt-2 border-t border-slate-100 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black uppercase text-slate-500 tracking-wider">
                    All Faculty Members ({teachers.length})
                  </span>
                  <span className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full font-bold">
                    Use arrows or scroll horizontally to browse
                  </span>
                </div>

                {/* Left & Right Scroll Buttons */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => scrollFaculty("left")}
                    className="p-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 shadow-2xs transition-all hover:scale-105 active:scale-95 cursor-pointer"
                    title="Scroll Faculty Left"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollFaculty("right")}
                    className="p-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 shadow-2xs transition-all hover:scale-105 active:scale-95 cursor-pointer"
                    title="Scroll Faculty Right"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Scrollable Faculty Chips Row */}
              <div
                ref={facultyScrollRef}
                className="flex items-center gap-2 overflow-x-auto pb-2 pt-1 scroll-smooth scrollbar-thin scrollbar-thumb-slate-300"
              >
                {teachers
                  .filter(
                    (t) =>
                      !teacherSearch ||
                      t.name.toLowerCase().includes(teacherSearch.toLowerCase()) ||
                      (t.its && t.its.includes(teacherSearch))
                  )
                  .map((t) => {
                    const isSelected = selectedTeacherId === t.id;
                    return (
                      <button
                        key={t.id}
                        onClick={() => setSelectedTeacherId(t.id)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all shrink-0 flex items-center gap-2 cursor-pointer shadow-2xs ${
                          isSelected
                            ? "bg-[#1c1c1c] text-amber-300 ring-2 ring-emerald-600/40 shadow-sm"
                            : "bg-slate-100 text-slate-700 hover:bg-emerald-50 hover:text-emerald-900 border border-transparent hover:border-emerald-200"
                        }`}
                      >
                        <Avatar className="w-5 h-5 ring-1 ring-amber-400/50 shrink-0">
                          {t.avatarUrl && <AvatarImage src={t.avatarUrl} alt={t.name} />}
                          <AvatarFallback className={`text-[9px] font-bold ${isSelected ? "bg-amber-400 text-slate-950" : "bg-emerald-900 text-amber-300"}`}>
                            {getInitials(t.name)}
                          </AvatarFallback>
                        </Avatar>
                        <span className="whitespace-nowrap">{t.name}</span>
                        {t.isUnavailable ? (
                          <span
                            className="text-[9px] px-1.5 py-0.2 rounded-full bg-rose-500 text-white font-black animate-pulse"
                            title={`On Leave: ${t.leaveReason || "Leave"}`}
                          >
                            Leave
                          </span>
                        ) : (
                          <span
                            className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                              isSelected
                                ? "bg-amber-400 text-slate-950 font-bold"
                                : "bg-slate-200 text-slate-600"
                            }`}
                          >
                            {t.weeklyPeriods}
                          </span>
                        )}
                      </button>
                    );
                  })}
              </div>
            </div>
          </div>

          {/* Teacher Timetable Grid */}
          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm overflow-hidden">
            {/* Mobile Swipe Hint & Day Pills */}
            <div className="lg:hidden p-2.5 bg-amber-50/90 border-b border-amber-200/70 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-amber-950 font-bold">
                <span className="flex items-center gap-1.5">
                  <span className="animate-pulse">👉</span> Swipe horizontally or tap day below:
                </span>
                <span className="font-mono text-[10px] text-amber-800 bg-amber-200/60 px-2 py-0.5 rounded-full border border-amber-300">
                  Mon – Sat
                </span>
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                {DAYS.map((d) => (
                  <button
                    key={d.day}
                    type="button"
                    onClick={() => {
                      const row = document.getElementById(`admin-matrix-day-${d.day}`);
                      row?.scrollIntoView({ behavior: "smooth", block: "center" });
                    }}
                    className="px-2.5 py-1 rounded-lg text-[10.5px] font-bold bg-white text-slate-800 border border-amber-200/80 shadow-2xs hover:bg-amber-100 active:scale-95 transition-all shrink-0 cursor-pointer"
                  >
                    {d.short}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto touch-auto overscroll-x-contain [-webkit-overflow-scrolling:touch] scrollbar-thin pb-2">
              <table className="w-full border-collapse min-w-[900px]">
                <thead>
                  <tr className="bg-[#1c1c1c] text-white">
                    <th className="p-3 text-left text-xs font-black uppercase tracking-wider border-r border-emerald-900/60 w-28">
                      Day / Period
                    </th>
                    {PERIOD_DEFS.map((p) => (
                      <th key={p.period} className="p-2.5 text-center border-r border-emerald-900/60 last:border-r-0 min-w-[110px]">
                        <div className="text-xs font-black text-amber-300">{p.label}</div>
                        <div className="text-[10px] font-mono opacity-80 mt-0.5">{p.time}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {DAYS.map((d) => (
                    <tr key={d.day} id={`admin-matrix-day-${d.day}`} className="border-b border-slate-100 hover:bg-slate-50/60 transition-colors">
                      <td className="p-3 font-black text-xs text-slate-900 border-r border-slate-200/80 bg-slate-50/80">
                        {d.name}
                      </td>
                      {PERIOD_DEFS.map((p) => {
                        const slot = teacherSlotsMap.get(`${d.day}_${p.period}`);
                        const theme = slot && !slot.isBreak ? getSubjectTheme(slot.subject) : null;
                        return (
                          <td key={p.period} className="p-2 border-r border-slate-100 last:border-r-0 align-top">
                            {slot ? (
                              slot.isBreak ? (
                                <div className="p-2.5 rounded-xl border border-dashed border-amber-300 bg-amber-50/80 hover:shadow-md transition-all shadow-2xs group relative">
                                  <div className="flex items-center justify-between">
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black bg-amber-200/90 text-amber-950 border border-amber-300">
                                      ☕ {slot.breakName || "Free / Receiving"}
                                    </span>
                                    <div className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-0.5 shrink-0 bg-white/90 p-0.5 rounded-md shadow-2xs">
                                      <button
                                        onClick={() => openEditSlotModal(slot)}
                                        className="p-1 rounded hover:bg-emerald-100 text-slate-600 hover:text-emerald-900 cursor-pointer"
                                        title="Edit slot"
                                      >
                                        <Pencil className="w-2.5 h-2.5" />
                                      </button>
                                      <button
                                        onClick={() => handleDeleteSlot(slot.id)}
                                        className="p-1 rounded hover:bg-red-100 text-slate-400 hover:text-red-600 cursor-pointer"
                                        title="Delete slot"
                                      >
                                        <Trash2 className="w-2.5 h-2.5" />
                                      </button>
                                    </div>
                                  </div>
                                  <div className="text-[10.5px] text-amber-900 font-bold mt-1">
                                    Receiving &amp; Free Time
                                  </div>
                                  <div className="text-[9px] font-mono text-slate-500 mt-1">
                                    {slot.roomNumber || "Faculty Desk"}
                                  </div>
                                </div>
                              ) : (
                                <div
                                  style={{ borderLeftColor: theme?.accent || "#ef9a33", borderLeftWidth: "3px" }}
                                  className={`p-2.5 rounded-xl border hover:shadow-md transition-all shadow-2xs group relative ${theme?.bgLight || "bg-emerald-50"} ${theme?.border || "border-emerald-200"}`}
                                >
                                  <div className="flex items-start justify-between gap-1">
                                    <div className={`text-xs font-black leading-tight ${theme?.text || "text-emerald-950"}`}>
                                      {slot.subject}
                                    </div>
                                    <div className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-0.5 shrink-0 bg-white/90 p-0.5 rounded-md shadow-2xs">
                                      <button
                                        onClick={() => openEditSlotModal(slot)}
                                        className="p-1 rounded hover:bg-emerald-100 text-slate-600 hover:text-emerald-900 cursor-pointer"
                                        title="Edit lesson details"
                                      >
                                        <Pencil className="w-2.5 h-2.5" />
                                      </button>
                                    </div>
                                  </div>
                                  <div className="text-[11px] text-slate-700 font-bold mt-1">
                                    Class {slot.className}
                                  </div>
                                  {(slot.isUnavailable || activeTeacherObj?.isUnavailable) && (
                                    <div className="mt-1 p-1 rounded bg-rose-100 text-rose-800 text-[9.5px] font-black border border-rose-300 flex items-center gap-1 animate-pulse">
                                      <AlertTriangle className="w-2.5 h-2.5 text-rose-600 shrink-0" />
                                      <span className="truncate">On Leave ({slot.leaveReason || activeTeacherObj?.leaveReason || "Leave"})</span>
                                    </div>
                                  )}
                                  <div className="flex items-center justify-between mt-2 pt-1.5 border-t border-slate-200/60">
                                    <span className="text-[9px] font-mono text-slate-500 font-medium">Room {slot.className}</span>
                                    <button
                                      onClick={() => openBadalModalForSlot(slot)}
                                      className={`px-1.5 py-0.5 rounded text-[9px] font-black shrink-0 flex items-center gap-1 shadow-2xs cursor-pointer ${
                                        slot.isUnavailable || activeTeacherObj?.isUnavailable
                                          ? "bg-rose-500 hover:bg-rose-600 text-white animate-pulse"
                                          : "bg-amber-400 hover:bg-amber-300 text-slate-950"
                                      }`}
                                      title="Assign substitute for this lesson"
                                    >
                                      <ArrowRightLeft className="w-2.5 h-2.5" />
                                      {slot.isUnavailable || activeTeacherObj?.isUnavailable ? "🚨 Badal" : "Badal"}
                                    </button>
                                  </div>
                                </div>
                              )
                            ) : (
                              <div className="h-16 flex flex-col items-center justify-center p-1 rounded-xl border border-dashed border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/30 transition-all group relative">
                                <span className="text-[10px] text-slate-300 font-medium group-hover:hidden">Free</span>
                                <div className="hidden group-hover:flex items-center gap-1">
                                  <button
                                    onClick={() => openNewSlotModal("", d.day, p.period, activeTeacherObj?.id)}
                                    className="px-1.5 py-1 rounded bg-emerald-600 text-white text-[9px] font-bold hover:bg-emerald-700 shadow-2xs cursor-pointer"
                                    title="Add lesson slot"
                                  >
                                    + Lesson
                                  </button>
                                  {activeTeacherObj && (
                                    <button
                                      onClick={() => handleQuickToggleFreeTime(activeTeacherObj.id, d.day, p.period)}
                                      className="px-1.5 py-1 rounded bg-amber-400 text-slate-950 text-[9px] font-black hover:bg-amber-300 shadow-2xs cursor-pointer"
                                      title="Mark as Free Time / Receiving Period"
                                    >
                                      ☕ Free
                                    </button>
                                  )}
                                </div>
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          TAB 4: BADAL SUBSTITUTION & COVERAGE DESK
         ───────────────────────────────────────────────────────────── */}
      {activeTab === "badal" && (
        <div className="space-y-6">
          {/* Desk Controls & Dynamic Filter Bar */}
          <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200/90 shadow-sm space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center font-bold shadow-2xs">
                  <ArrowRightLeft className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900">Badal Substitution Tracking</h3>
                  <p className="text-xs text-slate-500">Live proxy coverage for teacher absences, official khidmat &amp; leaves.</p>
                </div>
              </div>

              {/* Desk Action Buttons */}
              <div className="flex items-center gap-2 flex-wrap">
                {viewMode === "management" && (
                <Button
                  variant="outline"
                  onClick={() => setShowBadalConfigModal(true)}
                  className="border-slate-200 hover:border-amber-400 hover:bg-amber-50 text-slate-700 font-bold text-xs gap-1.5 rounded-xl px-3.5 py-2 cursor-pointer shadow-2xs"
                  title="Configure sender email address and SMTP settings for Badal notifications"
                >
                  <Settings className="w-3.5 h-3.5 text-amber-600" />
                  <span>Configure Badal Email</span>
                  {badalSmtpStatus?.configured ? (
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" title={`Connected: ${badalSmtpStatus.activeMailbox}`} />
                  ) : (
                    <span className="w-2 h-2 rounded-full bg-amber-400" title="Using primary sender" />
                  )}
                </Button>
                )}

                <Button
                  onClick={() => {
                    const initialDate =
                      badalDateMode === "custom"
                        ? badalDate
                        : badalDateMode === "tomorrow"
                          ? new Date(Date.now() + 86400000).toISOString().split("T")[0]
                          : new Date().toISOString().split("T")[0];
                    openBadalForCurrentSelection(initialDate);
                  }}
                  className="bg-[#1c1c1c] hover:bg-[#1c1c1c] text-amber-300 font-bold text-xs gap-1.5 shadow-sm rounded-xl px-4 py-2 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Assign Badal
                </Button>
              </div>
            </div>

            {/* Date Quick Filter Pills + Custom Picker + Status Filter + Search */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
              {/* Date Mode Pills */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-black uppercase text-slate-400 tracking-wider mr-1">
                  Timeline:
                </span>
                <button
                  type="button"
                  onClick={() => setBadalDateMode("today")}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    badalDateMode === "today"
                      ? "bg-[#1c1c1c] text-amber-300 ring-1 ring-amber-400/40 shadow-2xs"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setBadalDateMode("tomorrow")}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    badalDateMode === "tomorrow"
                      ? "bg-[#1c1c1c] text-amber-300 ring-1 ring-amber-400/40 shadow-2xs"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  Tomorrow
                </button>
                <button
                  type="button"
                  onClick={() => setBadalDateMode("week")}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    badalDateMode === "week"
                      ? "bg-[#1c1c1c] text-amber-300 ring-1 ring-amber-400/40 shadow-2xs"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  This Week
                </button>
                <button
                  type="button"
                  onClick={() => setBadalDateMode("all")}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    badalDateMode === "all"
                      ? "bg-[#1c1c1c] text-amber-300 ring-1 ring-amber-400/40 shadow-2xs"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  All Records
                </button>

                {/* Custom Date Input */}
                <div className={`flex items-center gap-1.5 border px-2.5 py-1 rounded-xl transition-all ${
                  badalDateMode === "custom"
                    ? "bg-amber-50/80 border-amber-400 text-slate-900"
                    : "bg-slate-50 border-slate-200 text-slate-600"
                }`}>
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  <input
                    type="date"
                    value={badalDate}
                    onChange={(e) => {
                      setBadalDate(e.target.value);
                      setBadalDateMode("custom");
                    }}
                    className="bg-transparent text-xs font-black text-slate-900 outline-none cursor-pointer"
                  />
                </div>
              </div>

              {/* Status & Search */}
              <div className="flex items-center gap-2.5 flex-wrap">
                {/* Status Filter */}
                <select
                  value={badalStatusFilter}
                  onChange={(e) => setBadalStatusFilter(e.target.value as any)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold bg-slate-50 text-slate-700 outline-none cursor-pointer"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="PENDING">Active / Pending</option>
                  <option value="FULFILLED">Fulfilled (Completed)</option>
                  <option value="CANCELLED">Dissolved (Cancelled)</option>
                </select>

                {/* Search Input */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search teacher, class, subject..."
                    value={badalSearch}
                    onChange={(e) => setBadalSearch(e.target.value)}
                    className="pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium outline-none focus:border-emerald-600 w-48 sm:w-60"
                  />
                </div>

                {/* Refresh Button */}
                <button
                  type="button"
                  onClick={() => fetchBadals()}
                  className="p-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 shadow-2xs transition-all cursor-pointer"
                  title="Refresh Badal list"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${badalLoading ? "animate-spin text-amber-600" : ""}`} />
                </button>
              </div>
            </div>

            {/* Quick Summary Pill Bar */}
            <div className="flex items-center gap-2 pt-2 border-t border-slate-100 text-xs text-slate-600 flex-wrap">
              <span className="font-bold text-slate-800">
                Found {badals.length} substitution record{badals.length === 1 ? "" : "s"}
              </span>
              <span>•</span>
              <span className="text-emerald-700 font-bold">
                {badals.filter((b) => b.isFulfilled || b.status === "COMPLETED").length} Completed
              </span>
              <span>•</span>
              <span className="text-amber-700 font-bold">
                {badals.filter((b) => !b.isFulfilled && b.status !== "CANCELLED").length} Active
              </span>
              <span>•</span>
              <span className="text-rose-700 font-bold">
                {badals.filter((b) => b.status === "CANCELLED").length} Dissolved
              </span>
            </div>
          </div>

          {/* Badal Records Table */}
          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm overflow-hidden">
            {badalLoading ? (
              <div className="p-12 text-center">
                <Loader2 className="w-6 h-6 animate-spin text-amber-500 mx-auto mb-2" />
                <p className="text-xs text-slate-500 font-medium">Loading substitutions...</p>
              </div>
            ) : (!Array.isArray(badals) || badals.length === 0) ? (
              <div className="p-12 text-center">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto mb-3">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <h4 className="text-sm font-black text-slate-900">No Substitutions Found</h4>
                <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                  {badalSearch ? `No Badal records matching "${badalSearch}".` : "No teacher substitutions recorded for this timeline. All scheduled faculty are present."}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto touch-auto overscroll-x-contain [-webkit-overflow-scrolling:touch] scrollbar-thin pb-2">
                <table className="w-full text-left border-collapse min-w-[760px]">
                  <thead>
                    <tr className="bg-slate-50 text-[11px] font-black uppercase text-slate-500 tracking-wider border-b border-slate-200">
                      <th className="p-4">Period / Time</th>
                      <th className="p-4">Class &amp; Subject</th>
                      <th className="p-4">Original Teacher (Absent)</th>
                      <th className="p-4">Badal Teacher (Substitute)</th>
                      <th className="p-4">Reason &amp; Instructions</th>
                      <th className="p-4">Fulfillment Status</th>
                      <th className="p-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {(Array.isArray(badals) ? badals : []).map((b) => {
                      const bTheme = getSubjectTheme(b.subject);
                      return (
                      <tr key={b.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="p-4">
                          <div className="font-black text-slate-900">Period {b.period}</div>
                          <div className="text-[10.5px] font-mono text-slate-500">{b.startTime} – {b.endTime}</div>
                        </td>
                        <td className="p-4">
                          <span className="font-black text-slate-900">Class {b.className}</span>
                          <div className="mt-1">
                            <span className={`inline-block px-2 py-0.5 rounded-md text-[10.5px] font-bold ${bTheme.badge}`}>
                              {b.subject}
                            </span>
                          </div>
                        </td>
                        <td className="p-4">
                          <div className="flex items-center gap-2">
                            <Avatar className="w-7 h-7 ring-1 ring-slate-200 shrink-0">
                              {b.originalTeacherAvatar && <AvatarImage src={b.originalTeacherAvatar} alt={b.originalTeacherName} />}
                              <AvatarFallback className="bg-rose-950 text-rose-200 text-[10px] font-bold">
                                {getInitials(b.originalTeacherName)}
                              </AvatarFallback>
                            </Avatar>
                            <span className="font-semibold text-rose-900">{b.originalTeacherName}</span>
                          </div>
                        </td>
                        <td className="p-4">
                          <div className="flex items-center gap-2.5">
                            <Avatar className="w-8 h-8 ring-1 ring-emerald-600 shrink-0">
                              {b.badalTeacherAvatar && <AvatarImage src={b.badalTeacherAvatar} alt={b.badalTeacherName} />}
                              <AvatarFallback className="bg-emerald-950 text-amber-300 text-[10px] font-bold">
                                {getInitials(b.badalTeacherName)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <span className="font-extrabold text-slate-900 block truncate">{b.badalTeacherName}</span>
                              <div className="flex items-center gap-2 flex-wrap text-[10.5px] mt-0.5 text-slate-500">
                                {b.badalTeacherMobile && (
                                  <span className="inline-flex items-center gap-1 font-mono text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded font-bold">
                                    <Phone className="w-2.5 h-2.5" />
                                    {b.badalTeacherMobile}
                                  </span>
                                )}
                                {b.badalTeacherEmail && (
                                  <span className="text-[10px] text-slate-400 truncate max-w-[130px]" title={b.badalTeacherEmail}>
                                    {b.badalTeacherEmail}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="p-4 max-w-xs">
                          <span className="inline-block px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                            {b.reason}
                          </span>
                          {b.instructions && (
                            <p className="text-[11px] text-slate-600 mt-1 italic truncate" title={b.instructions}>
                              &ldquo;{b.instructions}&rdquo;
                            </p>
                          )}
                        </td>
                        <td className="p-4">
                          {b.status === "CANCELLED" ? (
                            <span className="px-3 py-1 rounded-full text-[11px] font-black inline-flex items-center gap-1.5 bg-rose-100 text-rose-800 border border-rose-200 shadow-2xs">
                              <Ban className="w-3.5 h-3.5 text-rose-600" />
                              <span>Dissolved</span>
                            </span>
                          ) : (
                            <button
                              onClick={() => handleToggleBadalFulfillment(b.id, b.isFulfilled)}
                              className={`px-3 py-1 rounded-full text-[11px] font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                                b.isFulfilled
                                  ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                                  : "bg-amber-100 text-amber-800 hover:bg-amber-200"
                              }`}
                            >
                              {b.isFulfilled ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> : <Clock className="w-3.5 h-3.5 text-amber-600" />}
                              <span>{b.isFulfilled ? "Fulfilled" : "Assigned (Pending)"}</span>
                            </button>
                          )}
                        </td>
                        <td className="p-4 text-right">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            {/* Edit Button */}
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openEditBadalModal(b)}
                              className="text-slate-700 hover:text-emerald-700 hover:bg-emerald-50 px-2.5 py-1.5 h-auto rounded-xl cursor-pointer font-bold text-[11px] gap-1 border border-slate-200/80 shadow-2xs"
                              title="Edit Badal details & substitute teacher"
                            >
                              <Pencil className="w-3.5 h-3.5 text-emerald-600" />
                              <span className="hidden sm:inline">Edit</span>
                            </Button>

                            {/* Dissolve Button (visible if not already cancelled) */}
                            {b.status !== "CANCELLED" && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => openDissolveBadalModal(b)}
                                className="text-amber-800 hover:text-amber-950 hover:bg-amber-100/90 px-2.5 py-1.5 h-auto rounded-xl cursor-pointer font-bold text-[11px] gap-1 border border-amber-300/80 shadow-2xs"
                                title="Dissolve Badal & restore normal timetable schedule"
                              >
                                <Ban className="w-3.5 h-3.5 text-amber-700" />
                                <span className="hidden sm:inline">Dissolve</span>
                              </Button>
                            )}

                            {/* Delete Button */}
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openDeleteBadalModal(b)}
                              className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 p-1.5 h-auto rounded-xl border border-slate-200/60 shadow-2xs cursor-pointer"
                              title="Permanently remove Badal assignment record"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>

                            {/* WhatsApp link */}
                            {b.status !== "CANCELLED" && b.whatsAppUrl && (
                              <a
                                href={b.whatsAppUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] shadow-2xs transition-all hover:scale-105 cursor-pointer"
                                title="Open WhatsApp chat with substitute teacher"
                              >
                                <MessageSquare className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">WhatsApp</span>
                              </a>
                            )}

                            {/* Re-notify */}
                            {b.status !== "CANCELLED" && (
                              <button
                                type="button"
                                onClick={() => handleResendBadalNotification(b.id, "BOTH")}
                                disabled={renotifyingBadalId === b.id}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] border border-slate-200/60 shadow-2xs transition-all cursor-pointer"
                                title="Resend Email & WhatsApp notification to substitute teacher"
                              >
                                {renotifyingBadalId === b.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-600" />
                                ) : (
                                  <Send className="w-3.5 h-3.5 text-slate-600" />
                                )}
                                <span className="hidden md:inline">Re-notify</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          TAB 5: ASATEZAAH TAKHTEET ALLOCATIONS
         ───────────────────────────────────────────────────────────── */}
      {activeTab === "takhteet" && (
        <div className="space-y-6">
          <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200/90 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-purple-100 text-purple-800 flex items-center justify-center font-bold">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-black text-slate-900">Takhteet Curriculum &amp; Teacher Portion Progress</h3>
                <p className="text-xs text-slate-500">Track individual teacher syllabus coverage, assigned subjects, and portion completion.</p>
              </div>
            </div>

            {/* View Mode Toggle & Filters */}
            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center p-1 rounded-2xl bg-slate-100 border border-slate-200">
                <button
                  type="button"
                  onClick={() => setTakhteetViewMode("by-teacher")}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                    takhteetViewMode === "by-teacher"
                      ? "bg-white text-emerald-950 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  By Individual Teacher ({takhteetTeachers.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTakhteetViewMode("all-portions")}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                    takhteetViewMode === "all-portions"
                      ? "bg-white text-emerald-950 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  All Portions Table ({takhteetList.length})
                </button>
              </div>

              <div className="relative min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search faculty or subject..."
                  value={takhteetSearch}
                  onChange={(e) => setTakhteetSearch(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium outline-none focus:border-emerald-600"
                />
              </div>

              {takhteetViewMode === "all-portions" && (
                <select
                  value={takhteetClassFilter}
                  onChange={(e) => setTakhteetClassFilter(e.target.value)}
                  className="bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-xs font-bold text-slate-700 outline-none"
                >
                  <option value="ALL">All Classes</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.name}>
                      Class {c.name}
                    </option>
                  ))}
                </select>
              )}

              <Button
                size="sm"
                variant="outline"
                onClick={() => fetchTimetableData(true)}
                disabled={loading}
                className="bg-amber-50 text-amber-950 border-amber-300 hover:bg-amber-100 text-xs font-bold gap-1.5 rounded-xl cursor-pointer shrink-0"
                title="Refresh live teacher progress logs from database"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-amber-700 ${loading ? "animate-spin" : ""}`} />
                <span>Sync Progress</span>
              </Button>

              <Button
                size="sm"
                variant="outline"
                onClick={handleSyncTafseel}
                disabled={syncingTafseel}
                className="bg-emerald-50 text-emerald-900 border-emerald-300 hover:bg-emerald-100 text-xs font-bold gap-1.5 rounded-xl cursor-pointer shrink-0"
              >
                {syncingTafseel ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-700" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5 text-emerald-700" />
                )}
                <span>Sync Tafseel (Darajah 1–4)</span>
              </Button>
              <Button
                size="sm"
                onClick={handleAutoAllocateTakhteet}
                disabled={autoAllocatingTakhteet || syncingTafseel}
                className="bg-purple-900 hover:bg-purple-800 text-purple-100 border border-purple-400/40 text-xs font-black gap-1.5 rounded-xl cursor-pointer shadow-xs shrink-0"
                title="Automatically allocates all Takhteet syllabus portions to teachers based on current timetable subject assignments"
              >
                {autoAllocatingTakhteet ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-purple-300" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                )}
                <span>Auto-Allocate by Subject</span>
              </Button>
            </div>
          </div>

          {/* VIEW MODE 1: INDIVIDUAL TEACHER PORTION PROGRESS CARDS */}
          {takhteetViewMode === "by-teacher" ? (
            <div className="space-y-4">
              {takhteetTeachers.length === 0 ? (
                <div className="bg-white rounded-3xl p-12 text-center border border-slate-200 text-slate-500">
                  <FileSpreadsheet className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="text-xs font-bold">No individual faculty portion plans found.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {takhteetTeachers
                    .filter((t) => {
                      if (!takhteetSearch.trim()) return true;
                      const q = takhteetSearch.toLowerCase().trim();
                      const name = (t.name || `${t.user?.firstName || ""} ${t.user?.lastName || ""}`).toLowerCase();
                      const its = (t.employeeId || "").toLowerCase();
                      const subjects = (t.classes || []).map((c: any) => c.subject || c.name || c.className).join(" ").toLowerCase();
                      const plansList = (t.assignedPortions && t.assignedPortions.length > 0) ? t.assignedPortions : (t.takhteetPlans || []);
                      const plansText = plansList.map((p: any) => `${p.title || ""} ${p.subject || ""}`).join(" ").toLowerCase();
                      return name.includes(q) || its.includes(q) || subjects.includes(q) || plansText.includes(q);
                    })
                    .map((t) => {
                      const teacherName = t.name || `${t.user?.firstName || ""} ${t.user?.lastName || ""}`.trim() || "Faculty Member";
                      const teacherEmail = t.email || t.user?.email || "Academic Faculty";
                      const teacherAvatar = t.avatarUrl || t.user?.avatarUrl;
                      const plans = (t.assignedPortions && t.assignedPortions.length > 0) ? t.assignedPortions : (t.takhteetPlans || []);
                      const totalPlans = t.planCount !== undefined ? t.planCount : plans.length;
                      const completedCount = t.completedCount !== undefined ? t.completedCount : plans.filter((p: any) => p.status === "COMPLETED" || (p.progress || 0) >= 100).length;
                      const inProgressCount = t.inProgressCount !== undefined ? t.inProgressCount : plans.filter((p: any) => p.status === "IN_PROGRESS" || ((p.progress || 0) > 0 && (p.progress || 0) < 100)).length;
                      const pendingCount = t.pendingCount !== undefined ? t.pendingCount : Math.max(0, totalPlans - completedCount - inProgressCount);
                      const avgProgress = t.avgProgress !== undefined
                        ? t.avgProgress
                        : plans.length > 0
                        ? Math.round(plans.reduce((sum: number, p: any) => sum + (p.progress || 0), 0) / plans.length)
                        : 0;

                      return (
                        <div
                          key={t.id || t.teacherProfileId}
                          className="bg-white rounded-3xl border border-slate-200/90 shadow-sm p-5 space-y-4 hover:shadow-md transition-shadow"
                        >
                          {/* Teacher Header */}
                          <div className="flex items-center gap-3">
                            <Avatar className="w-11 h-11 ring-2 ring-emerald-700/40 shrink-0">
                              {teacherAvatar && <AvatarImage src={teacherAvatar} alt={teacherName} />}
                              <AvatarFallback className="bg-gradient-to-br from-[#1c1c1c] to-[#1c1c1c] text-amber-300 font-bold text-xs">
                                {getInitials(teacherName)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0 flex-1">
                              <h4 className="text-sm font-extrabold text-slate-900 truncate">{teacherName}</h4>
                              <p className="text-[11px] text-slate-500 truncate">{teacherEmail}</p>
                              {t.employeeId && (
                                <p className="text-[10px] font-mono text-slate-400">ITS: {t.employeeId}</p>
                              )}
                            </div>
                          </div>

                          {/* Assigned Subjects & Classes */}
                          <div>
                            <div className="text-[10px] font-black uppercase text-slate-400 tracking-wider mb-1.5">
                              Assigned Subjects &amp; Classes
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {(t.classes || []).length === 0 ? (
                                <span className="text-[11px] text-slate-400 italic">No assigned classes</span>
                              ) : (
                                (t.classes || []).map((c: any) => (
                                  <span
                                    key={c.id || c.classId}
                                    className="px-2 py-0.5 rounded-lg text-[10.5px] font-bold bg-emerald-50 text-emerald-900 border border-emerald-200"
                                  >
                                    Class {c.name || c.className} {c.subject ? `• ${c.subject}` : ""}
                                  </span>
                                ))
                              )}
                            </div>
                          </div>

                          {/* Syllabus Coverage Overall Progress Bar */}
                          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 space-y-2">
                            <div className="flex items-center justify-between text-xs font-bold">
                              <span className="text-slate-700 flex items-center gap-1.5">
                                <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
                                <span>Portion Syllabus Progress</span>
                              </span>
                              <span className="font-mono text-emerald-800 font-black px-2 py-0.5 rounded-md bg-emerald-100/80 border border-emerald-300 text-xs">
                                {avgProgress}%
                              </span>
                            </div>
                            <div className="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden shadow-inner">
                              <div
                                className="bg-gradient-to-r from-emerald-500 via-teal-500 to-[#b8541e] h-full rounded-full transition-all duration-500"
                                style={{ width: `${Math.min(100, Math.max(0, avgProgress))}%` }}
                              />
                            </div>
                            <div className="flex items-center justify-between text-[10px] text-slate-500 font-bold pt-1">
                              <span>{totalPlans} Total Portions</span>
                              <span className="text-emerald-700">{completedCount} Completed</span>
                              <span className="text-blue-700">{inProgressCount} In Progress</span>
                              <span className="text-amber-700">{pendingCount} Pending</span>
                            </div>
                          </div>

                          {/* Itemized Portion Breakdown */}
                          {plans.length > 0 ? (
                            <div className="space-y-1.5 pt-1 border-t border-slate-100">
                              <div className="flex items-center justify-between text-[10px] font-black uppercase text-slate-400 tracking-wider mb-1">
                                <span>Assigned Portion Tracker</span>
                                <span>{plans.length} items</span>
                              </div>
                              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1 scrollbar-thin">
                                {plans.map((p: any) => {
                                  const isComplete = p.status === "COMPLETED" || (p.progress || 0) >= 100;
                                  const isInProgress = p.status === "IN_PROGRESS" || ((p.progress || 0) > 0 && (p.progress || 0) < 100);
                                  return (
                                    <div
                                      key={p.id}
                                      className="p-2.5 rounded-xl bg-slate-50/90 border border-slate-100 flex flex-col gap-1.5 text-[11px] hover:bg-slate-100/80 transition-colors"
                                    >
                                      <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0 flex-1">
                                          <div className="font-bold text-slate-800 truncate" title={p.title || p.subject}>
                                            {p.title || p.subject}
                                          </div>
                                          <div className="text-[9.5px] text-slate-500 font-medium flex items-center gap-1.5">
                                            <span className="text-slate-600 font-bold">{p.subject}</span>
                                            {p.month && <span>• Month {p.month}</span>}
                                            {p.academicYear && <span>• {p.academicYear}</span>}
                                          </div>
                                        </div>
                                        <span
                                          className={`px-2 py-0.5 rounded-full text-[9.5px] font-black font-mono shrink-0 border ${
                                            isComplete
                                              ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                                              : isInProgress
                                              ? "bg-blue-100 text-blue-800 border-blue-300"
                                              : "bg-amber-100 text-amber-800 border-amber-300"
                                          }`}
                                        >
                                          {p.progress || 0}%
                                        </span>
                                      </div>
                                      {/* Individual portion mini progress gauge */}
                                      <div className="w-full bg-slate-200/80 h-1 rounded-full overflow-hidden">
                                        <div
                                          className={`h-full rounded-full transition-all duration-300 ${
                                            isComplete ? "bg-emerald-600" : isInProgress ? "bg-blue-600" : "bg-amber-500"
                                          }`}
                                          style={{ width: `${Math.min(100, Math.max(0, p.progress || 0))}%` }}
                                        />
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          ) : (
                            <div className="p-3 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-400 text-center font-medium">
                              No syllabus portions assigned to this faculty member yet.
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          ) : (
            /* VIEW MODE 2: ALL SYLLABUS PORTIONS TABLE */
            <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm overflow-hidden">
              <div className="overflow-x-auto touch-auto overscroll-x-contain [-webkit-overflow-scrolling:touch] scrollbar-thin pb-2">
                <table className="w-full text-left border-collapse min-w-[760px]">
                  <thead>
                    <tr className="bg-slate-50 text-[11px] font-black uppercase text-slate-500 tracking-wider border-b border-slate-200">
                      <th className="p-4">#</th>
                      <th className="p-4">Class</th>
                      <th className="p-4">Subject</th>
                      <th className="p-4">Assigned Teacher</th>
                      <th className="p-4">Portion / Description</th>
                      <th className="p-4">Target Month</th>
                      <th className="p-4">Coverage Progress</th>
                      <th className="p-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {paginatedTakhteet.map((item, idx) => (
                      <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="p-4 font-mono text-slate-400 font-bold">{(takhteetPage - 1) * TAKHTEET_PAGE_SIZE + idx + 1}</td>
                        <td className="p-4 font-black text-slate-900">Class {item.className || item.class?.name}</td>
                        <td className="p-4 font-bold text-emerald-800">{item.subject}</td>
                        <td className="p-4 font-semibold text-slate-800">
                          {item.teacherName || (item.teacher?.user ? `${item.teacher.user.firstName || ""} ${item.teacher.user.lastName || ""}`.trim() : "TBA")}
                        </td>
                        <td className="p-4 max-w-sm text-slate-600 text-[11.5px] truncate" title={item.description || item.title}>
                          {item.description || item.title}
                        </td>
                        <td className="p-4 font-bold text-slate-700">
                          {item.month ? `Month ${item.month} (Jumādā al-Ūlā)` : "—"}
                        </td>
                        <td className="p-4">
                          <div className="w-28 space-y-1">
                            <div className="flex items-center justify-between text-[10px] font-bold">
                              <span className="text-slate-600">Progress</span>
                              <span className="font-mono text-emerald-800">{item.progress || 0}%</span>
                            </div>
                            <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                              <div
                                className="bg-emerald-600 h-full rounded-full transition-all"
                                style={{ width: `${item.progress || 0}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="p-4">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                            item.status === "COMPLETED"
                              ? "bg-emerald-100 text-emerald-800"
                              : item.status === "IN_PROGRESS"
                              ? "bg-blue-100 text-blue-800"
                              : "bg-amber-100 text-amber-800"
                          }`}>
                            {item.status === "COMPLETED" ? "Completed" : item.status === "IN_PROGRESS" ? "In Progress" : "Pending"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Takhteet Pagination Controls */}
              <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
                <span className="text-slate-600 font-medium">
                  Showing <span className="font-bold text-slate-900">{filteredTakhteet.length > 0 ? (takhteetPage - 1) * TAKHTEET_PAGE_SIZE + 1 : 0}</span> to{" "}
                  <span className="font-bold text-slate-900">{Math.min(takhteetPage * TAKHTEET_PAGE_SIZE, filteredTakhteet.length)}</span> of{" "}
                  <span className="font-bold text-slate-900">{filteredTakhteet.length.toLocaleString()}</span> lesson units
                </span>

                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setTakhteetPage((p) => Math.max(1, p - 1))}
                    disabled={takhteetPage <= 1}
                    className="h-8 px-3 text-xs font-bold gap-1 rounded-xl"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Previous</span>
                  </Button>

                  <span className="text-xs font-bold text-slate-700 px-2 font-mono">
                    Page {takhteetPage} of {totalTakhteetPages}
                  </span>

                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setTakhteetPage((p) => Math.min(totalTakhteetPages, p + 1))}
                    disabled={takhteetPage >= totalTakhteetPages}
                    className="h-8 px-3 text-xs font-bold gap-1 rounded-xl"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          REDESIGNED SIMPLE & PROPER BADAL MODAL (EMAIL + WHATSAPP)
         ───────────────────────────────────────────────────────────── */}
      {showBadalModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-6 bg-black/70 backdrop-blur-sm animate-fade-in overflow-y-auto">
          <div className="bg-white rounded-3xl w-full max-w-[calc(100vw-1.25rem)] sm:max-w-3xl p-5 sm:p-7 shadow-2xl border border-slate-200 space-y-5 max-h-[94vh] overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch] my-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 flex items-center justify-center font-bold shadow-md shadow-amber-500/20">
                  <ArrowRightLeft className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-black text-slate-900 tracking-tight">Assign Proxy Teacher (Badal)</h3>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-300">
                      Class {badalForm.className}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Select the period to cover, pick a free teacher, and notify them via Email &amp; WhatsApp.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowBadalModal(false)}
                className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-700 flex items-center justify-center transition-all cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              {/* ──────────────── STEP 1: CLASS, DATE & INTERACTIVE SCHEDULE STRIP ──────────────── */}
              <div className="bg-slate-50 border border-slate-200/90 rounded-2xl p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  {/* Darajah / Class Quick Buttons */}
                  <div>
                    <label className="block text-[10.5px] font-black uppercase tracking-wider text-slate-600 mb-1.5">
                      1. Select Darajah / Class
                    </label>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {classes.map((c) => {
                        const isChosen = badalForm.className === c.name;
                        return (
                          <button
                            key={c.id || c.name}
                            type="button"
                            onClick={() => {
                              const newClassName = c.name;
                              const dt = new Date(badalForm.date || new Date().toISOString().split("T")[0]);
                              const dow = dt.getDay() === 0 ? 1 : dt.getDay();
                              const slotForClass = slots.find(
                                (s) => s.className === newClassName && s.dayOfWeek === dow && s.period === badalForm.period
                              );
                              const pDef = PERIOD_DEFS.find((p) => p.period === badalForm.period);
                              const pTimeParts = pDef?.time?.split(" - ") || ["10:30", "11:00"];

                              const newSubj = slotForClass?.subject || "Lesson";
                              const newOrigId = slotForClass?.teacherId || "";
                              const newOrigName = slotForClass?.teacherName || "";
                              const newOrigAvatar = slotForClass?.teacherAvatar || "";
                              const newStart = slotForClass?.startTime || pTimeParts[0];
                              const newEnd = slotForClass?.endTime || pTimeParts[1];

                              setBadalForm((prev) => ({
                                ...prev,
                                className: newClassName,
                                classId: c.id || prev.classId,
                                slotId: slotForClass?.id || "",
                                subject: newSubj,
                                startTime: newStart,
                                endTime: newEnd,
                                originalTeacherId: newOrigId,
                                originalTeacherName: newOrigName,
                                originalTeacherAvatar: newOrigAvatar,
                              }));

                              fetchAvailableTeachersForSlot(dow, badalForm.period, badalForm.date, newSubj, newOrigId);
                            }}
                            className={`px-2.5 py-1.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                              isChosen
                                ? "bg-slate-900 text-amber-300 ring-2 ring-amber-400 shadow-sm"
                                : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-100"
                            }`}
                          >
                            Class {c.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Date Quick Selector */}
                  <div className="shrink-0">
                    <label className="block text-[10.5px] font-black uppercase tracking-wider text-slate-600 mb-1.5">
                      Target Substitution Date
                    </label>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const todayStr = new Date().toISOString().split("T")[0];
                          const dt = new Date(todayStr);
                          const dow = dt.getDay() === 0 ? 1 : dt.getDay();
                          setBadalForm((prev) => ({ ...prev, date: todayStr }));
                          fetchAvailableTeachersForSlot(dow, badalForm.period, todayStr, badalForm.subject, badalForm.originalTeacherId);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          badalForm.date === new Date().toISOString().split("T")[0]
                            ? "bg-amber-400 text-slate-950 font-black shadow-2xs"
                            : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-100"
                        }`}
                      >
                        Today
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const tomorrowStr = new Date(Date.now() + 86400000).toISOString().split("T")[0];
                          const dt = new Date(tomorrowStr);
                          const dow = dt.getDay() === 0 ? 1 : dt.getDay();
                          setBadalForm((prev) => ({ ...prev, date: tomorrowStr }));
                          fetchAvailableTeachersForSlot(dow, badalForm.period, tomorrowStr, badalForm.subject, badalForm.originalTeacherId);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          badalForm.date === new Date(Date.now() + 86400000).toISOString().split("T")[0]
                            ? "bg-amber-400 text-slate-950 font-black shadow-2xs"
                            : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-100"
                        }`}
                      >
                        Tomorrow
                      </button>
                      <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg px-2 py-1">
                        <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <input
                          type="date"
                          value={badalForm.date}
                          onChange={(e) => {
                            const newD = e.target.value;
                            const dt = new Date(newD);
                            const dow = dt.getDay() === 0 ? 1 : dt.getDay();
                            setBadalForm((prev) => ({ ...prev, date: newD }));
                            fetchAvailableTeachersForSlot(dow, badalForm.period, newD, badalForm.subject, badalForm.originalTeacherId);
                          }}
                          className="bg-transparent text-xs font-bold text-slate-900 outline-none cursor-pointer"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Interactive 8-Period Day Strip for Class */}
                <div className="pt-2 border-t border-slate-200/70">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-black uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-amber-600" />
                      <span>Class {badalForm.className} Schedule for {new Date(badalForm.date || new Date().toISOString().split("T")[0]).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}</span>
                    </span>
                    <span className="text-[10px] text-amber-800 font-bold bg-amber-100/90 px-2 py-0.5 rounded-full">
                      Click a period to cover
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-8 gap-1.5">
                    {PERIOD_DEFS.map((p) => {
                      const dt = new Date(badalForm.date || new Date().toISOString().split("T")[0]);
                      const dow = dt.getDay() === 0 ? 1 : dt.getDay();
                      const pSlot = slots.find(
                        (s) => s.className === badalForm.className && s.dayOfWeek === dow && s.period === p.period
                      );
                      const isSelected = badalForm.period === p.period;
                      const existingBadal = badals.find(
                        (b) => b.className === badalForm.className && b.date?.startsWith(badalForm.date) && b.period === p.period
                      );

                      return (
                        <button
                          key={p.period}
                          type="button"
                          onClick={() => {
                            const pTimeParts = p.time.split(" - ");
                            const newStart = pSlot?.startTime || pTimeParts[0];
                            const newEnd = pSlot?.endTime || pTimeParts[1];
                            const newSubj = pSlot?.subject || "Lesson";
                            const newOrigId = pSlot?.teacherId || "";
                            const newOrigName = pSlot?.teacherName || "";
                            const newOrigAvatar = pSlot?.teacherAvatar || "";

                            const tpl = generateBadalEmailTemplate({
                              substituteName: badalForm.badalTeacherName || "Faculty Member",
                              originalTeacherName: newOrigName,
                              className: badalForm.className,
                              period: p.period,
                              startTime: newStart,
                              endTime: newEnd,
                              subject: newSubj,
                              date: badalForm.date,
                              reason: badalForm.reason,
                              instructions: badalForm.instructions,
                            });

                            setBadalForm((prev) => ({
                              ...prev,
                              period: p.period,
                              startTime: newStart,
                              endTime: newEnd,
                              subject: newSubj,
                              slotId: pSlot?.id || "",
                              originalTeacherId: newOrigId,
                              originalTeacherName: newOrigName,
                              originalTeacherAvatar: newOrigAvatar,
                              customEmailSubject: tpl.subject,
                              customEmailBody: tpl.body,
                            }));

                            fetchAvailableTeachersForSlot(dow, p.period, badalForm.date, newSubj, newOrigId);
                          }}
                          className={`p-2 rounded-xl text-left border transition-all cursor-pointer flex flex-col justify-between ${
                            isSelected
                              ? "bg-amber-400 text-slate-950 border-amber-500 shadow-md ring-2 ring-amber-300 scale-102"
                              : existingBadal
                              ? "bg-amber-50 border-amber-300 text-slate-800 hover:bg-amber-100"
                              : pSlot
                              ? "bg-white border-slate-200 text-slate-800 hover:border-slate-300 hover:bg-slate-50"
                              : "bg-slate-100/70 border-slate-200/70 text-slate-400"
                          }`}
                        >
                          <div className="flex items-center justify-between text-[10px] font-black">
                            <span>P{p.period}</span>
                            <span className="font-mono text-[9px] opacity-80">{p.time.split(" - ")[0]}</span>
                          </div>
                          <div className="mt-1 font-black text-xs truncate">
                            {pSlot?.subject || "No Lesson"}
                          </div>
                          <div className="text-[10px] truncate mt-0.5 font-medium">
                            {existingBadal ? `⚡ ${existingBadal.badalTeacherName}` : pSlot?.teacherName ? pSlot.teacherName.split(" ")[0] : "Free"}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Session Context Banner */}
                <div className="bg-amber-50/90 border border-amber-200 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-amber-200/90 text-amber-950 flex items-center justify-center font-black text-xs">
                      P{badalForm.period}
                    </div>
                    <div>
                      <div className="font-black text-slate-900 text-xs">
                        Class {badalForm.className} • Period {badalForm.period} ({badalForm.startTime} – {badalForm.endTime})
                      </div>
                      <div className="text-[11px] text-amber-900 font-bold">
                        Subject: <span className="text-slate-950">{badalForm.subject || "Lesson"}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 border-t sm:border-t-0 sm:border-l border-amber-200 pt-1.5 sm:pt-0 sm:pl-3">
                    <span className="text-[10px] font-bold text-amber-900 uppercase">Covering:</span>
                    {badalForm.originalTeacherAvatar && (
                      <Avatar className="w-5 h-5 ring-1 ring-amber-400 shrink-0">
                        <AvatarImage src={badalForm.originalTeacherAvatar} alt={badalForm.originalTeacherName} />
                      </Avatar>
                    )}
                    <span className="font-bold text-slate-900 text-xs truncate max-w-[180px]">
                      {badalForm.originalTeacherName || "No scheduled teacher"}
                    </span>
                  </div>
                </div>
              </div>

              {/* ──────────────── STEP 2: SMART SUBSTITUTE TEACHER SELECTION ──────────────── */}
              <div className="space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <label className="block text-[11px] font-black uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-emerald-600" />
                    <span>2. Select Substitute Teacher</span>
                  </label>
                  <div className="flex items-center gap-1 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setBadalTeacherFilterMode("SAME_SUBJECT")}
                      className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold cursor-pointer transition-colors ${
                        badalTeacherFilterMode === "SAME_SUBJECT"
                          ? "bg-slate-900 text-amber-300 ring-2 ring-amber-400/40"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      ★ {badalForm.subject || "Assigned"} Specialists Only ({availableTeachers.filter((t) => t.teachesSubject).length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setBadalTeacherFilterMode("FREE")}
                      className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold cursor-pointer transition-colors ${
                        badalTeacherFilterMode === "FREE"
                          ? "bg-slate-900 text-amber-300 ring-2 ring-amber-400/40"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      🟢 Free in Period {badalForm.period} ({availableTeachers.filter((t) => t.teachesSubject && t.isFree).length})
                    </button>
                  </div>
                </div>

                {/* Search Bar inside teacher picker */}
                <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 focus-within:border-amber-500">
                  <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={badalTeacherSearchQuery}
                    onChange={(e) => setBadalTeacherSearchQuery(e.target.value)}
                    placeholder={`Search within ${badalForm.subject || "assigned subject"} faculty...`}
                    className="w-full bg-transparent text-xs text-slate-800 outline-none"
                  />
                  {badalTeacherSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setBadalTeacherSearchQuery("")}
                      className="text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>

                {loadingAvailable ? (
                  <div className="p-6 text-center bg-slate-50 rounded-2xl border border-slate-200">
                    <Loader2 className="w-5 h-5 animate-spin text-amber-600 mx-auto" />
                    <span className="text-[11px] text-slate-500 mt-1.5 block font-medium">Checking faculty availability &amp; timetable periods...</span>
                  </div>
                ) : filteredAvailableTeachers.length === 0 ? (
                  <div className="p-5 text-center bg-amber-50 text-amber-950 rounded-2xl border border-amber-200 text-xs space-y-2">
                    <p className="font-bold text-amber-900">
                      No available substitute faculty found assigned to &quot;{badalForm.subject || "this subject"}&quot;.
                    </p>
                    <p className="text-[11px] text-amber-800/80">
                      Per academic policy, only faculty with &quot;{badalForm.subject}&quot; assigned in their department/timetable are shown for Badal coverage.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                    {filteredAvailableTeachers.map((t: any) => {
                      const isChosen = badalForm.badalTeacherId === t.id;
                      const isUnavailable = t.isOnLeave || !t.isFree;
                      return (
                        <div
                          key={t.id}
                          onClick={() => {
                            if (isUnavailable) {
                              toast({
                                variant: "warning",
                                title: "Faculty Member Busy / On Leave",
                                description: `${t.name} is ${t.isOnLeave ? `on leave (${t.leaveReason})` : t.busyReason || "already teaching another class"} during Period ${badalForm.period}.`,
                              });
                              return;
                            }
                            const tpl = generateBadalEmailTemplate({
                              substituteName: t.name,
                              originalTeacherName: badalForm.originalTeacherName,
                              className: badalForm.className,
                              period: badalForm.period,
                              startTime: badalForm.startTime,
                              endTime: badalForm.endTime,
                              subject: badalForm.subject,
                              date: badalForm.date,
                              reason: badalForm.reason,
                              instructions: badalForm.instructions,
                            });
                            setBadalForm((prev) => ({
                              ...prev,
                              badalTeacherId: t.id,
                              badalTeacherName: t.name,
                              badalTeacherAvatar: t.avatarUrl || "",
                              receiverEmail: t.email || "",
                              customPhone: t.mobile || prev.customPhone || "",
                              customEmailSubject: tpl.subject,
                              customEmailBody: tpl.body,
                            }));
                          }}
                          className={`p-3 rounded-2xl border flex items-center justify-between transition-all cursor-pointer ${
                            isChosen
                              ? "bg-emerald-50/90 border-emerald-500 ring-2 ring-emerald-500/30 shadow-xs"
                              : isUnavailable
                              ? "bg-slate-50/70 border-slate-200 opacity-60"
                              : "bg-white hover:bg-slate-50 border-slate-200"
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <Avatar className="w-9 h-9 ring-1 ring-slate-300 shrink-0">
                              {t.avatarUrl ? <AvatarImage src={t.avatarUrl} alt={t.name} /> : null}
                              <AvatarFallback className="bg-slate-900 text-amber-300 font-bold text-xs">
                                {getInitials(t.name)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0 flex-1">
                              <div className="font-extrabold text-slate-900 text-xs flex items-center gap-1.5 flex-wrap">
                                <span>{t.name}</span>
                                {t.teachesSubject && (
                                  <span className="text-[9px] font-black uppercase tracking-wider bg-amber-300 text-amber-950 px-1.5 py-0.2 rounded-full">
                                    ★ Same Subject Specialist
                                  </span>
                                )}
                                {t.isFree ? (
                                  <span className="text-[9px] font-bold bg-emerald-100 text-emerald-800 px-1.5 py-0.2 rounded-full">
                                    🟢 Free Period {badalForm.period}
                                  </span>
                                ) : t.isOnLeave ? (
                                  <span className="text-[9px] font-bold bg-rose-500 text-white px-1.5 py-0.2 rounded-full">
                                    ⛔ On Leave ({t.leaveReason})
                                  </span>
                                ) : (
                                  <span className="text-[9px] font-bold bg-rose-100 text-rose-800 px-1.5 py-0.2 rounded-full">
                                    🔴 {t.busyReason}
                                  </span>
                                )}
                              </div>

                              {/* Contact info row */}
                              <div className="flex items-center gap-2.5 mt-0.5 text-[10.5px] text-slate-500 flex-wrap">
                                {t.mobile && (
                                  <span className="inline-flex items-center gap-1 font-mono font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded">
                                    <Phone className="w-2.5 h-2.5" />
                                    {t.mobile}
                                  </span>
                                )}
                                {t.email && (
                                  <span className="text-slate-400 truncate max-w-[170px]" title={t.email}>
                                    ✉️ {t.email}
                                  </span>
                                )}
                                <span className="text-slate-400">• {t.badalCount || 0} Badals taken</span>
                              </div>

                              {/* Daily 8-Period Schedule Bar */}
                              {t.daySchedule && (
                                <div className="mt-1.5 pt-1 border-t border-slate-100 flex items-center gap-1 flex-wrap">
                                  <span className="text-[8.5px] font-bold text-slate-400 mr-0.5 uppercase tracking-wider">Schedule:</span>
                                  {[1, 2, 3, 4, 5, 6, 7, 8].map((pNum) => {
                                    const teaching = t.daySchedule?.[pNum];
                                    const isTargetPeriod = pNum === badalForm.period;
                                    return (
                                      <div
                                        key={pNum}
                                        title={`Period ${pNum}: ${teaching ? teaching : "Free"}${isTargetPeriod ? " (Assigning this session)" : ""}`}
                                        className={`h-4 min-w-[20px] px-1 rounded text-[8.5px] font-black flex items-center justify-center transition-all hover:scale-110 cursor-help ${
                                          isTargetPeriod
                                            ? teaching
                                              ? "bg-rose-500 text-white ring-2 ring-amber-400 shadow-xs"
                                              : "bg-emerald-500 text-white ring-2 ring-amber-400 shadow-xs font-black"
                                            : teaching
                                            ? "bg-slate-200 text-slate-700"
                                            : "bg-emerald-100 text-emerald-800"
                                        }`}
                                      >
                                        P{pNum}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          </div>
                          {isChosen && (
                            <div className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0 ml-2 shadow-xs">
                              <Check className="w-3.5 h-3.5" />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* ──────────────── STEP 3: DUAL NOTIFICATION DESK (EMAIL + WHATSAPP) ──────────────── */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* 1. Official Email Dispatch Box */}
                <div className="bg-sky-50/70 border border-sky-200 rounded-2xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={badalForm.sendEmailNotification}
                        onChange={(e) => setBadalForm((prev) => ({ ...prev, sendEmailNotification: e.target.checked }))}
                        className="rounded text-sky-600 focus:ring-sky-500 w-4 h-4 cursor-pointer"
                      />
                      <span className="font-extrabold text-slate-900 text-xs flex items-center gap-1.5">
                        <Mail className="w-3.5 h-3.5 text-sky-700" />
                        <span>Send Email Notification</span>
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowBadalConfigModal(true)}
                      className="text-[10.5px] font-bold text-sky-800 hover:text-sky-950 flex items-center gap-1 underline cursor-pointer"
                    >
                      <Settings className="w-3 h-3" />
                      <span>Configure Sender</span>
                    </button>
                  </div>

                  {badalForm.sendEmailNotification && (
                    <div className="space-y-2 pt-1 border-t border-sky-100">
                      <div>
                        <span className="text-[10px] text-slate-500 font-bold block mb-0.5 uppercase tracking-wider">
                          Sender Address:
                        </span>
                        <div className="text-[11px] font-mono text-slate-700 bg-white px-2 py-1 rounded-lg border border-sky-200 truncate">
                          {badalSmtpStatus?.senderName || "Darse Burhani — Badal Desk"} &lt;{badalSmtpStatus?.activeMailbox || "support.darseburhanigaliakot@gmail.com"}&gt;
                        </div>
                      </div>

                      <div>
                        <label className="text-[10px] text-slate-500 font-bold block mb-0.5 uppercase tracking-wider">
                          Substitute Email (To):
                        </label>
                        <input
                          type="email"
                          value={badalForm.receiverEmail}
                          onChange={(e) => setBadalForm((prev) => ({ ...prev, receiverEmail: e.target.value }))}
                          placeholder="substitute.teacher@example.com"
                          className="w-full px-2.5 py-1.5 bg-white border border-sky-200 rounded-lg text-xs font-mono text-slate-800 outline-none focus:border-sky-500"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* 2. Official WhatsApp Dispatch Box */}
                <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={badalForm.sendWhatsAppNotification}
                        onChange={(e) => setBadalForm((prev) => ({ ...prev, sendWhatsAppNotification: e.target.checked }))}
                        className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer"
                      />
                      <span className="font-extrabold text-slate-900 text-xs flex items-center gap-1.5">
                        <MessageSquare className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Send WhatsApp Notice</span>
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowBadalWhatsAppPreview(!showBadalWhatsAppPreview)}
                      className="text-[10.5px] font-bold text-emerald-800 hover:text-emerald-950 flex items-center gap-1 underline cursor-pointer"
                    >
                      <Eye className="w-3 h-3" />
                      <span>{showBadalWhatsAppPreview ? "Hide Preview" : "Preview Msg"}</span>
                    </button>
                  </div>

                  {badalForm.sendWhatsAppNotification && (
                    <div className="space-y-2 pt-1 border-t border-emerald-100">
                      <div>
                        <label className="text-[10px] text-slate-500 font-bold block mb-0.5 uppercase tracking-wider">
                          Teacher Mobile / WhatsApp:
                        </label>
                        <div className="flex items-center gap-1 bg-white border border-emerald-200 rounded-lg px-2.5 py-1.5">
                          <span className="text-xs font-mono font-bold text-slate-400">IN</span>
                          <input
                            type="tel"
                            value={badalForm.customPhone}
                            onChange={(e) => setBadalForm((prev) => ({ ...prev, customPhone: e.target.value }))}
                            placeholder="e.g. 9879452274 or 919879452274"
                            className="w-full bg-transparent text-xs font-mono font-bold text-slate-800 outline-none"
                          />
                        </div>
                      </div>

                      {showBadalWhatsAppPreview && (
                        <div className="p-3 bg-white rounded-xl border border-emerald-200 text-[10.5px] font-mono leading-relaxed text-slate-700 space-y-1.5">
                          <div className="font-bold text-emerald-950">
                            *DARSE BURHANI • MAHAD AL-ZAHRA*<br />
                            <span className="italic font-normal">_Maktab Taalim • Galiakot_</span>
                          </div>
                          <div className="font-bold text-rose-700">🚨 *(URGENT) - BADAL PERIOD INTIMATION*</div>
                          <div>Afzalus Salam Janab *{badalForm.badalTeacherName || "Faculty Member"}*,</div>
                          <div>You have been officially assigned by the Matkab Taalim as a substitute teacher (*Badal*) for the following session:</div>
                          <div className="font-bold pt-1">📋 *Class &amp; Period Details:*</div>
                          <div>• Date: 📅 *{badalForm.date}*</div>
                          <div>• Period &amp; Time: ⏰ *Period {badalForm.period} ({badalForm.startTime} – {badalForm.endTime})*</div>
                          <div>• Darajah / Class: 🏫 *Class {badalForm.className.replace(/^class\s*/i, "")}*</div>
                          <div>• On behalf of : 👤 *{badalForm.originalTeacherName || "Faculty Member"}*</div>
                          <div>• Instructions: 📝 *{badalForm.instructions || "Will be written by Maktab Taalim"}*</div>
                          <div className="font-bold text-emerald-900 pt-1">*Kindly ensure your prompt arrival at the classroom for the above session.*</div>
                          <div className="text-[9.5px] text-slate-400 border-t border-slate-100 pt-1.5">
                            ----------------------------------------<br />
                            _⚠️ NOTICE: Automated institutional notice from Maktab Taalim • Darse Burhani_.<br />
                            _For any Queries, please contact Maktab Taalim_
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* ──────────────── STEP 4: REASON & SABAQ INSTRUCTIONS ──────────────── */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Reason for Substitution
                  </label>
                  <select
                    value={badalForm.reason}
                    onChange={(e) => setBadalForm((prev) => ({ ...prev, reason: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-800 outline-none cursor-pointer text-xs"
                  >
                    <option value="Medical / Sick Leave">Medical / Sick Leave</option>
                    <option value="Official Institutional Khidmat">Official Institutional Khidmat</option>
                    <option value="Approved Personal Leave">Approved Personal Leave</option>
                    <option value="Late / Traffic Delay">Late / Traffic Delay</option>
                    <option value="Emergency Duty">Emergency Duty</option>
                    <option value="Other">Other Reason</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Sabaq &amp; Portion Instructions
                  </label>
                  <input
                    type="text"
                    value={badalForm.instructions}
                    onChange={(e) => setBadalForm((prev) => ({ ...prev, instructions: e.target.value }))}
                    placeholder="e.g. Conduct Surah al-Baqarah revision and take attendance..."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-100">
              <div className="text-xs text-slate-500 font-medium">
                {badalForm.badalTeacherName ? (
                  <span>
                    Ready to assign <strong className="text-slate-900">{badalForm.badalTeacherName}</strong> for <strong className="text-slate-900">Class {badalForm.className}</strong> (P{badalForm.period}).
                  </span>
                ) : (
                  <span className="text-amber-700 font-bold">Please click a free teacher above to proceed.</span>
                )}
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowBadalModal(false)}
                  className="rounded-xl flex-1 sm:flex-none cursor-pointer"
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleSaveBadal}
                  disabled={savingBadal || !badalForm.badalTeacherId}
                  className="bg-[#1c1c1c] hover:bg-[#1c1c1c] text-amber-300 font-bold text-xs gap-2 rounded-xl px-4 py-2.5 shadow-md flex-1 sm:flex-none cursor-pointer"
                >
                  {savingBadal ? (
                    <Loader2 className="w-4 h-4 animate-spin text-amber-300" />
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Confirm &amp; Notify (Email + WhatsApp)</span>
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          DEDICATED BADAL EMAIL (SMTP) CONFIGURATION MODAL
         ───────────────────────────────────────────────────────────── */}
      {showBadalConfigModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/75 backdrop-blur-sm animate-fade-in overflow-y-auto">
          <div className="bg-white rounded-3xl w-full max-w-[calc(100vw-1.25rem)] sm:max-w-xl p-5 sm:p-7 shadow-2xl border border-slate-200 space-y-5 my-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-sky-100 text-sky-800 flex items-center justify-center font-bold">
                  <Mail className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 tracking-tight">Configure Badal Sender Email</h3>
                  <p className="text-xs text-slate-500">Dedicated institutional mailbox for substitute teacher notifications.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowBadalConfigModal(false)}
                className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-700 flex items-center justify-center transition-all cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              {/* Active Status Banner */}
              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/90 flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Current Mailbox:</span>
                  <span className="font-mono font-bold text-slate-800 text-xs">
                    {badalSmtpStatus?.activeMailbox || "Not configured (using system fallback)"}
                  </span>
                </div>
                {badalSmtpStatus?.configured ? (
                  <span className="px-2.5 py-1 rounded-full text-[10.5px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                    🟢 Active &amp; Ready
                  </span>
                ) : (
                  <span className="px-2.5 py-1 rounded-full text-[10.5px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                    ⚠️ Default Fallback
                  </span>
                )}
              </div>

              {/* Form Fields */}
              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Sender Email Address (Gmail / Google Workspace) *
                  </label>
                  <input
                    type="email"
                    value={badalConfigForm.email}
                    onChange={(e) => setBadalConfigForm((prev) => ({ ...prev, email: e.target.value }))}
                    placeholder="e.g. badal.galiakot@darseburhani.org or your-email@gmail.com"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-900 outline-none focus:border-sky-500"
                  />
                  <span className="text-[10.5px] text-slate-400 mt-1 block">
                    Substitute teachers will receive duty alert emails from this address.
                  </span>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Sender Display Name
                  </label>
                  <input
                    type="text"
                    value={badalConfigForm.name}
                    onChange={(e) => setBadalConfigForm((prev) => ({ ...prev, name: e.target.value }))}
                    placeholder="e.g. Darse Burhani — Badal Desk"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 outline-none focus:border-sky-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Google 16-Character App Password *
                  </label>
                  <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 focus-within:border-sky-500">
                    <Key className="w-4 h-4 text-slate-400 shrink-0" />
                    <input
                      type={showConfigPass ? "text" : "password"}
                      value={badalConfigForm.pass}
                      onChange={(e) => setBadalConfigForm((prev) => ({ ...prev, pass: e.target.value }))}
                      placeholder={badalSmtpStatus?.hasPassword ? "•••••••••••••••• (Leave blank to keep existing)" : "16-character app password (e.g. abcd efgh ijkl mnop)"}
                      className="w-full bg-transparent text-xs font-mono text-slate-900 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfigPass(!showConfigPass)}
                      className="text-slate-400 hover:text-slate-600 text-xs cursor-pointer p-0.5"
                    >
                      {showConfigPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <span className="text-[10.5px] text-slate-400 mt-1 block">
                    Generate this from Google Account → Security → 2-Step Verification → App Passwords.
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">SMTP Host</label>
                    <input
                      type="text"
                      value={badalConfigForm.host}
                      onChange={(e) => setBadalConfigForm((prev) => ({ ...prev, host: e.target.value }))}
                      placeholder="smtp.gmail.com"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-800 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">SMTP Port</label>
                    <input
                      type="number"
                      value={badalConfigForm.port}
                      onChange={(e) => setBadalConfigForm((prev) => ({ ...prev, port: parseInt(e.target.value, 10) || 587 }))}
                      placeholder="587"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-800 outline-none"
                    />
                  </div>
                </div>

                {/* Test Connection Box */}
                <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-2xl space-y-2">
                  <span className="text-[10.5px] font-bold text-amber-950 uppercase tracking-wider block">
                    Verify Connection &amp; Delivery:
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      type="email"
                      value={testBadalEmailRecipient}
                      onChange={(e) => setTestBadalEmailRecipient(e.target.value)}
                      placeholder="Enter recipient email to test dispatch..."
                      className="w-full px-2.5 py-1.5 bg-white border border-amber-200 rounded-xl text-xs font-mono text-slate-800 outline-none"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleTestBadalConfig}
                      disabled={testingBadalConfig}
                      className="shrink-0 bg-white border-amber-300 text-amber-950 hover:bg-amber-100 font-bold text-xs gap-1.5 rounded-xl cursor-pointer"
                    >
                      {testingBadalConfig ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                      <span>Test Email</span>
                    </Button>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <Button variant="ghost" size="sm" onClick={() => setShowBadalConfigModal(false)} className="rounded-xl cursor-pointer">
                Cancel
              </Button>
              <Button
                onClick={handleSaveBadalConfig}
                disabled={savingBadalConfig}
                className="bg-[#1c1c1c] hover:bg-[#1c1c1c] text-amber-300 font-bold text-xs gap-1.5 rounded-xl px-4 py-2 cursor-pointer shadow-md"
              >
                {savingBadalConfig ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                <span>Save Configuration</span>
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          EDIT BADAL SUBSTITUTION MODAL
         ───────────────────────────────────────────────────────────── */}
      {showEditBadalModal && editBadalForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-6 bg-black/75 backdrop-blur-sm animate-fade-in overflow-y-auto">
          <div className="bg-white rounded-3xl w-full max-w-[calc(100vw-1.25rem)] sm:max-w-2xl p-5 sm:p-7 shadow-2xl border border-slate-200 space-y-5 max-h-[94vh] overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch] my-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 flex items-center justify-center font-bold shadow-md shadow-amber-500/20">
                  <Pencil className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-black text-slate-900 tracking-tight">Edit Badal Assignment</h3>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-300">
                      Class {editBadalForm.className} • P{editBadalForm.period}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Modify the substitute teacher, Sabaq instructions, or status of this proxy session.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => { setShowEditBadalModal(false); setEditingBadal(null); }}
                className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-700 flex items-center justify-center transition-all cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              {/* Session Context Banner */}
              <div className="bg-slate-50 border border-slate-200/90 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-[11px] font-bold text-slate-700 bg-white px-2.5 py-1 rounded-lg border border-slate-200">
                    📅 {editBadalForm.date}
                  </span>
                  <span className="font-mono text-[11px] font-bold text-amber-800 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200">
                    ⏰ {editBadalForm.startTime} – {editBadalForm.endTime}
                  </span>
                </div>
                <div className="text-[11px] text-slate-600 font-medium">
                  Original: <strong className="text-slate-900">{editBadalForm.originalTeacherName || "Faculty"}</strong>
                </div>
              </div>

              {/* Subject & Timing */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Subject / Sabaq
                  </label>
                  <input
                    type="text"
                    value={editBadalForm.subject}
                    onChange={(e) => setEditBadalForm((prev: any) => ({ ...prev, subject: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 outline-none"
                    placeholder="e.g. Al-Quran, Fiqh, Lisan..."
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Fulfillment &amp; Status
                  </label>
                  <div className="flex items-center gap-2">
                    <select
                      value={editBadalForm.status}
                      onChange={(e) => setEditBadalForm((prev: any) => ({
                        ...prev,
                        status: e.target.value,
                        isFulfilled: e.target.value === "COMPLETED" ? true : prev.isFulfilled,
                      }))}
                      className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800 outline-none cursor-pointer text-xs"
                    >
                      <option value="ASSIGNED">ASSIGNED (Active)</option>
                      <option value="CONFIRMED">CONFIRMED</option>
                      <option value="COMPLETED">COMPLETED (Fulfilled)</option>
                      <option value="CANCELLED">CANCELLED (Dissolved)</option>
                    </select>
                    <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-bold text-slate-700 bg-slate-50 px-2.5 py-2 rounded-xl border border-slate-200 shrink-0">
                      <input
                        type="checkbox"
                        checked={editBadalForm.isFulfilled}
                        onChange={(e) => setEditBadalForm((prev: any) => ({
                          ...prev,
                          isFulfilled: e.target.checked,
                          status: e.target.checked ? "COMPLETED" : (prev.status === "COMPLETED" ? "ASSIGNED" : prev.status),
                        }))}
                        className="rounded accent-emerald-600"
                      />
                      <span>Fulfilled</span>
                    </label>
                  </div>
                </div>
              </div>

              {/* Substitute Teacher Selection Card */}
              <div className="bg-slate-50 border border-slate-200/90 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="block text-[10.5px] font-black uppercase tracking-wider text-slate-600">
                    Substitute Teacher (Badal)
                  </label>
                  {editBadalForm.badalTeacherName && (
                    <span className="text-[11px] font-bold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                      Current: {editBadalForm.badalTeacherName}
                    </span>
                  )}
                </div>

                {/* Teacher Selector Pills & Quick Switch */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setBadalTeacherFilterMode("SAME_SUBJECT")}
                        className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold transition-all cursor-pointer ${
                          badalTeacherFilterMode === "SAME_SUBJECT"
                            ? "bg-[#1c1c1c] text-amber-300"
                            : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
                        }`}
                      >
                        ★ {editBadalForm.subject || "Subject"} Specialists
                      </button>
                      <button
                        type="button"
                        onClick={() => setBadalTeacherFilterMode("FREE")}
                        className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold transition-all cursor-pointer ${
                          badalTeacherFilterMode === "FREE"
                            ? "bg-[#1c1c1c] text-amber-300"
                            : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
                        }`}
                      >
                        🟢 Free in Period {editBadalForm.period}
                      </button>
                    </div>

                    <div className="relative w-40 sm:w-52">
                      <Search className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        placeholder="Search specialist..."
                        value={badalTeacherSearchQuery}
                        onChange={(e) => setBadalTeacherSearchQuery(e.target.value)}
                        className="w-full pl-6 pr-2 py-1 bg-white border border-slate-200 rounded-lg text-[10.5px] outline-none"
                      />
                    </div>
                  </div>

                  {/* Free Teacher Specialist Roster */}
                  <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 bg-white rounded-xl border border-slate-200">
                    {loadingAvailable ? (
                      <div className="p-4 text-center text-slate-400">
                        <Loader2 className="w-4 h-4 animate-spin mx-auto mb-1 text-amber-500" />
                        <span>Finding specialists...</span>
                      </div>
                    ) : filteredAvailableTeachers.length === 0 ? (
                      <div className="p-4 text-center text-slate-400 text-xs">
                        No matching specialist teachers available for Period {editBadalForm.period}.
                      </div>
                    ) : (
                      filteredAvailableTeachers.map((t: any) => {
                        const isSelected = editBadalForm.badalTeacherId === t.id;
                        return (
                          <div
                            key={t.id}
                            onClick={() => {
                              setEditBadalForm((prev: any) => ({
                                ...prev,
                                badalTeacherId: t.id,
                                badalTeacherName: t.name,
                                badalTeacherAvatar: t.avatarUrl || "",
                              }));
                            }}
                            className={`p-2.5 flex items-center justify-between cursor-pointer transition-colors ${
                              isSelected
                                ? "bg-amber-50 border-l-4 border-amber-500"
                                : "hover:bg-slate-50"
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <Avatar className="w-6 h-6 shrink-0 ring-1 ring-slate-200">
                                {t.avatarUrl && <AvatarImage src={t.avatarUrl} alt={t.name} />}
                                <AvatarFallback className="text-[9px] font-bold bg-emerald-950 text-amber-300">
                                  {getInitials(t.name)}
                                </AvatarFallback>
                              </Avatar>
                              <div className="min-w-0">
                                <div className="font-bold text-slate-900 text-xs truncate flex items-center gap-1.5">
                                  <span>{t.name}</span>
                                  {isSelected && (
                                    <span className="text-[9.5px] font-black text-amber-700 bg-amber-100 px-1.5 py-0.2 rounded">
                                      SELECTED
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] text-slate-500 truncate">
                                  {Array.isArray(t.subjects) ? t.subjects.join(", ") : "Specialist"}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 text-[10px] shrink-0">
                              {t.isFree ? (
                                <span className="text-emerald-700 font-bold bg-emerald-50 px-1.5 py-0.5 rounded">
                                  Free P{editBadalForm.period}
                                </span>
                              ) : (
                                <span className="text-slate-400 font-medium">{t.busyReason || "Busy"}</span>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>

              {/* Reason & Instructions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Reason
                  </label>
                  <select
                    value={editBadalForm.reason}
                    onChange={(e) => setEditBadalForm((prev: any) => ({ ...prev, reason: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-800 outline-none cursor-pointer text-xs"
                  >
                    <option value="Medical / Sick Leave">Medical / Sick Leave</option>
                    <option value="Official Institutional Khidmat">Official Institutional Khidmat</option>
                    <option value="Approved Personal Leave">Approved Personal Leave</option>
                    <option value="Late / Traffic Delay">Late / Traffic Delay</option>
                    <option value="Emergency Duty">Emergency Duty</option>
                    <option value="Other">Other Reason</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Sabaq &amp; Portion Instructions
                  </label>
                  <input
                    type="text"
                    value={editBadalForm.instructions}
                    onChange={(e) => setEditBadalForm((prev: any) => ({ ...prev, instructions: e.target.value }))}
                    placeholder="Portion instructions for substitute..."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 outline-none"
                  />
                </div>
              </div>

              {/* Notification Dispatch Options */}
              <div className="bg-slate-50 border border-slate-200/90 rounded-2xl p-3 flex items-center justify-between flex-wrap gap-2">
                <span className="text-[11px] font-bold text-slate-700">Re-dispatch Updates:</span>
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={editBadalForm.sendEmailNotification}
                      onChange={(e) => setEditBadalForm((prev: any) => ({ ...prev, sendEmailNotification: e.target.checked }))}
                      className="rounded accent-emerald-600"
                    />
                    <span>Email</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={editBadalForm.sendWhatsAppNotification}
                      onChange={(e) => setEditBadalForm((prev: any) => ({ ...prev, sendWhatsAppNotification: e.target.checked }))}
                      className="rounded accent-emerald-600"
                    />
                    <span>WhatsApp</span>
                  </label>
                </div>
              </div>
            </div>

            {/* Modal Footer with Actions */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3.5 border-t border-slate-100">
              <div className="flex items-center gap-2 w-full sm:w-auto">
                {/* Delete Shortcut */}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => openDeleteBadalModal(editBadalForm)}
                  className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-xl px-2.5 py-1.5 text-xs font-bold gap-1 cursor-pointer"
                  title="Delete this Badal record permanently"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </Button>

                {/* Dissolve Shortcut (if not already cancelled) */}
                {editBadalForm.status !== "CANCELLED" && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => openDissolveBadalModal(editBadalForm)}
                    className="text-amber-800 hover:text-amber-950 hover:bg-amber-100 rounded-xl px-2.5 py-1.5 text-xs font-bold gap-1 cursor-pointer border border-amber-300"
                    title="Dissolve this Badal substitution"
                  >
                    <Ban className="w-3.5 h-3.5 text-amber-700" />
                    <span>Dissolve Badal</span>
                  </Button>
                )}
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => { setShowEditBadalModal(false); setEditingBadal(null); }}
                  className="rounded-xl cursor-pointer"
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleSaveEditBadal}
                  disabled={savingEditBadal}
                  className="bg-[#1c1c1c] hover:bg-[#1c1c1c] text-amber-300 font-bold text-xs gap-2 rounded-xl px-4 py-2.5 shadow-md cursor-pointer"
                >
                  {savingEditBadal ? (
                    <Loader2 className="w-4 h-4 animate-spin text-amber-300" />
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Save Changes</span>
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          DISSOLVE BADAL CONFIRMATION MODAL
         ───────────────────────────────────────────────────────────── */}
      {showDissolveBadalModal && badalToDissolve && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-sm animate-fade-in overflow-y-auto">
          <div className="bg-white rounded-3xl w-full max-w-[calc(100vw-1.25rem)] sm:max-w-lg p-5 sm:p-6 shadow-2xl border border-slate-200 space-y-4 my-auto">
            <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
              <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center font-bold shrink-0">
                <Ban className="w-5 h-5 text-amber-700" />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900 tracking-tight">Dissolve Badal Substitution</h3>
                <p className="text-xs text-slate-500">Relieve the substitute teacher and restore the regular schedule.</p>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300/80 space-y-2 text-amber-950">
                <div className="flex items-center justify-between font-black text-xs">
                  <span>Class {badalToDissolve.className} • Period {badalToDissolve.period}</span>
                  <span>{badalToDissolve.subject}</span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-amber-900 pt-1 border-t border-amber-200/80">
                  <span>Substitute: <strong>{badalToDissolve.badalTeacherName}</strong></span>
                  <span>Covering: <strong>{badalToDissolve.originalTeacherName}</strong></span>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Reason for Dissolving / Relieving Proxy:
                </label>
                <input
                  type="text"
                  value={dissolveReason}
                  onChange={(e) => setDissolveReason(e.target.value)}
                  placeholder="e.g. Original teacher reported back / Schedule restored"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-900 outline-none text-xs"
                />
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <span className="block text-[10.5px] font-black uppercase text-slate-500 tracking-wider">
                  Notify Substitute Teacher of Duty Cancellation:
                </span>
                <div className="flex items-center gap-4 pt-1">
                  <label className="flex items-center gap-1.5 cursor-pointer text-xs font-bold text-slate-700">
                    <input
                      type="checkbox"
                      checked={dissolveNotifyEmail}
                      onChange={(e) => setDissolveNotifyEmail(e.target.checked)}
                      className="rounded accent-emerald-600"
                    />
                    <span>Send Email Notice</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer text-xs font-bold text-slate-700">
                    <input
                      type="checkbox"
                      checked={dissolveNotifyWhatsApp}
                      onChange={(e) => setDissolveNotifyWhatsApp(e.target.checked)}
                      className="rounded accent-emerald-600"
                    />
                    <span>Send WhatsApp Notice</span>
                  </label>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => { setShowDissolveBadalModal(false); setBadalToDissolve(null); }}
                className="rounded-xl cursor-pointer"
              >
                Keep Active
              </Button>
              <Button
                onClick={handleConfirmDissolveBadal}
                disabled={dissolvingBadal}
                className="bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs gap-1.5 rounded-xl px-4 py-2 cursor-pointer shadow-md"
              >
                {dissolvingBadal ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
                ) : (
                  <Ban className="w-3.5 h-3.5" />
                )}
                <span>Confirm Dissolve</span>
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          DELETE BADAL CONFIRMATION MODAL
         ───────────────────────────────────────────────────────────── */}
      {showDeleteBadalModal && badalToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-sm animate-fade-in overflow-y-auto">
          <div className="bg-white rounded-3xl w-full max-w-[calc(100vw-1.25rem)] sm:max-w-md p-5 sm:p-6 shadow-2xl border border-slate-200 space-y-4 my-auto">
            <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
              <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-800 flex items-center justify-center font-bold shrink-0">
                <Trash2 className="w-5 h-5 text-rose-700" />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900 tracking-tight">Delete Badal Substitution</h3>
                <p className="text-xs text-slate-500">Permanently remove this record from the database.</p>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-950 space-y-1">
              <div className="font-bold">
                Class {badalToDelete.className} (Period {badalToDelete.period}) • {badalToDelete.subject}
              </div>
              <div className="text-[11px] text-rose-800">
                Substitute: {badalToDelete.badalTeacherName}
              </div>
              <p className="text-[10.5px] text-rose-600 pt-1">
                ⚠️ This will permanently delete the Badal substitution record and restore the slot schedule.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => { setShowDeleteBadalModal(false); setBadalToDelete(null); }}
                className="rounded-xl cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                onClick={handleConfirmDeleteBadal}
                disabled={deletingBadal}
                className="bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs gap-1.5 rounded-xl px-4 py-2 cursor-pointer shadow-md"
              >
                {deletingBadal ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>Delete Permanently</span>
              </Button>
            </div>
          </div>
        </div>
      )}
      <Modal open={slotModalOpen} onOpenChange={setSlotModalOpen}>
        <ModalContent className="max-w-xl">
          <ModalHeader>
            <ModalTitle className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-[#1c1c1c] text-amber-300 flex items-center justify-center text-xs font-black">
                {isEditingExistingSlot ? <Pencil className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              </div>
              <span>{isEditingExistingSlot ? "Edit Timetable Lesson Slot" : "Create New Master Timetable Slot"}</span>
            </ModalTitle>
          </ModalHeader>

          <div className="space-y-4 py-3 text-xs">
            {/* Live Clash Warning Banner */}
            {teacherClashWarning && (
              <div className="p-3 bg-amber-50 border border-amber-300 rounded-2xl flex items-start gap-2.5 text-amber-950">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div className="text-xs font-bold leading-tight">{teacherClashWarning}</div>
              </div>
            )}

            {/* Darajah Class Selector Buttons */}
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">1. Darajah Class</label>
              <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
                {classes.map((c) => {
                  const isSelected = slotFormData.className === c.name;
                  return (
                    <button
                      type="button"
                      key={c.id}
                      onClick={() =>
                        setSlotFormData({
                          ...slotFormData,
                          className: c.name,
                          classId: c.id,
                          roomNumber: `Room ${c.name}`,
                        })
                      }
                      className={`py-1.5 px-2 rounded-xl font-black text-xs transition-all border ${
                        isSelected
                          ? "bg-[#1c1c1c] text-amber-300 border-amber-400 shadow-sm"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {c.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Day and Period Selectors */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">2. Day of Week</label>
                <select
                  value={slotFormData.dayOfWeek}
                  onChange={(e) => setSlotFormData({ ...slotFormData, dayOfWeek: Number(e.target.value) })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 outline-none"
                >
                  {DAYS.map((d) => (
                    <option key={d.day} value={d.day}>{d.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">3. Period &amp; Time Slot</label>
                <select
                  value={slotFormData.period}
                  onChange={(e) => {
                    const p = Number(e.target.value);
                    const def = PERIOD_DEFS.find((item) => item.period === p);
                    const times = def ? def.time.split(" – ") : ["10:30", "11:00"];
                    setSlotFormData({
                      ...slotFormData,
                      period: p,
                      startTime: times[0]?.trim() || slotFormData.startTime,
                      endTime: times[1]?.trim() || slotFormData.endTime,
                    });
                  }}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 outline-none"
                >
                  {PERIOD_DEFS.map((p) => (
                    <option key={p.period} value={p.period}>{p.label} ({p.time})</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Slot Mode Switcher */}
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-2xl border border-slate-200">
              <button
                type="button"
                onClick={() => setSlotFormData({ ...slotFormData, isBreak: false, breakName: "" })}
                className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs font-black transition-all cursor-pointer ${
                  !slotFormData.isBreak
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Academic Subject Lesson</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setSlotFormData({
                    ...slotFormData,
                    isBreak: true,
                    breakName: "Free Time / Receiving Period (استقبال وتفرغ)",
                    subject: "",
                  })
                }
                className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs font-black transition-all cursor-pointer ${
                  slotFormData.isBreak
                    ? "bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 shadow-sm font-black"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>☕ Free Time / Receiving Period</span>
              </button>
            </div>

            {/* Conditional form fields based on Slot Mode */}
            {slotFormData.isBreak ? (
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 space-y-3">
                <div className="flex items-center gap-2 text-xs font-extrabold text-amber-900">
                  <Sparkles className="w-4 h-4 text-amber-600" />
                  <span>Free Time &amp; Receiving Period (استقبال وتفرغ) Active</span>
                </div>
                <p className="text-[11px] text-amber-800 leading-relaxed font-medium">
                  No academic subject is assigned to this period. This slot is designated for teacher student/parent reception, lesson planning, and recess.
                </p>
                <div>
                  <label className="text-[11px] font-bold text-amber-950 block mb-1">
                    Designation Label
                  </label>
                  <input
                    type="text"
                    value={slotFormData.breakName}
                    onChange={(e) => setSlotFormData({ ...slotFormData, breakName: e.target.value })}
                    placeholder="Free Time / Receiving Period (استقبال وتفرغ)"
                    className="w-full px-3 py-2 bg-white border border-amber-300 rounded-xl text-xs font-bold text-amber-950 outline-none"
                  />
                </div>
              </div>
            ) : (
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">4. Lesson Subject</label>
                <input
                  type="text"
                  value={slotFormData.subject}
                  onChange={(e) => setSlotFormData({ ...slotFormData, subject: e.target.value })}
                  placeholder="e.g. Quran Hifz, Lisan ud Dawat, Sharhal akhbar, Maths"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 outline-none"
                />

                {/* Quick Select Subject Chips */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none mt-2">
                  <span className="text-[10px] font-bold text-slate-400 shrink-0">Quick Subjects:</span>
                  {POPULAR_SUBJECTS.slice(0, 8).map((sub) => (
                    <button
                      type="button"
                      key={sub}
                      onClick={() => setSlotFormData({ ...slotFormData, subject: sub })}
                      className="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-emerald-50 text-[10px] font-bold text-slate-700 shrink-0 border border-slate-200 hover:border-emerald-300 cursor-pointer"
                    >
                      {sub}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 5. Smart Faculty Assignment Desk (Real-Time Availability & Clashes) */}
            <div className="pt-2 border-t border-slate-100 space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-emerald-700" />
                  <span>5. Assigned Faculty Member (أستاذ)</span>
                </label>
                {slotFormData.teacherId && (
                  <button
                    type="button"
                    onClick={() => setSlotFormData({ ...slotFormData, teacherId: "", teacherName: "" })}
                    className="text-[10.5px] font-bold text-rose-600 hover:text-rose-700 hover:underline cursor-pointer flex items-center gap-1"
                  >
                    <X className="w-3 h-3" />
                    <span>Clear Assignment</span>
                  </button>
                )}
              </div>

              {/* Selected Teacher Status Card */}
              {slotFormData.teacherId ? (
                <div className="p-3 rounded-2xl bg-gradient-to-r from-emerald-50 via-white to-amber-50 border border-emerald-300 shadow-2xs flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar className="w-10 h-10 ring-2 ring-emerald-600 shrink-0">
                      <AvatarFallback className="bg-emerald-950 text-amber-300 text-xs font-black">
                        {getInitials(slotFormData.teacherName)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <div className="text-xs font-black text-slate-900 truncate">{slotFormData.teacherName}</div>
                      <div className="text-[10px] text-slate-500 font-mono">
                        Assigned to Period {slotFormData.period} ({DAYS.find((d) => d.day === slotFormData.dayOfWeek)?.name})
                      </div>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-xl text-[10px] font-black uppercase tracking-wider bg-emerald-600 text-white shadow-2xs shrink-0">
                    Assigned
                  </span>
                </div>
              ) : (
                <div className="p-3 rounded-2xl bg-amber-50/80 border border-dashed border-amber-300 text-amber-900 text-xs font-medium flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>No faculty member assigned yet. Select from free teachers below.</span>
                </div>
              )}

              {/* Filter Tabs & Search Bar */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-xl border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setSlotTeacherFilter("FREE")}
                      className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold transition-all cursor-pointer ${
                        slotTeacherFilter === "FREE"
                          ? "bg-white text-emerald-900 shadow-2xs font-black"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      ✅ Free in Period {slotFormData.period} ({slotTeacherAvailabilityList.filter((t) => t.isFree).length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setSlotTeacherFilter("SUBJECT")}
                      className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold transition-all cursor-pointer ${
                        slotTeacherFilter === "SUBJECT"
                          ? "bg-white text-amber-900 shadow-2xs font-black"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      ⭐ Subject Specialists ({slotTeacherAvailabilityList.filter((t) => t.teachesSubject).length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setSlotTeacherFilter("ALL")}
                      className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold transition-all cursor-pointer ${
                        slotTeacherFilter === "ALL"
                          ? "bg-white text-slate-950 shadow-2xs font-black"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      All ({slotTeacherAvailabilityList.length})
                    </button>
                  </div>

                  <div className="relative flex-1 min-w-[130px]">
                    <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Search faculty..."
                      value={slotTeacherSearch}
                      onChange={(e) => setSlotTeacherSearch(e.target.value)}
                      className="w-full pl-7 pr-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-[10.5px] outline-none focus:border-emerald-600 font-medium"
                    />
                  </div>
                </div>

                {/* Faculty Card Grid (Scrollable) */}
                <div className="max-h-52 overflow-y-auto overscroll-contain divide-y divide-slate-100 border border-slate-200 rounded-2xl bg-white shadow-2xs">
                  {filteredSlotTeachers.length === 0 ? (
                    <div className="p-4 text-center text-xs text-slate-500">
                      No faculty members match the filter &ldquo;{slotTeacherSearch || slotTeacherFilter}&rdquo;.
                    </div>
                  ) : (
                    filteredSlotTeachers.map((t) => {
                      const isSelected = slotFormData.teacherId === t.id;
                      return (
                        <div
                          key={t.id}
                          onClick={() => {
                            setSlotFormData({
                              ...slotFormData,
                              teacherId: t.id,
                              teacherName: t.name,
                            });
                          }}
                          className={`p-2.5 flex items-center justify-between gap-3 cursor-pointer transition-all ${
                            isSelected
                              ? "bg-emerald-50/90 border-l-4 border-l-emerald-600"
                              : "hover:bg-slate-50/80"
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Avatar className="w-8 h-8 ring-1 ring-slate-200 shrink-0">
                              {t.avatarUrl && <AvatarImage src={t.avatarUrl} alt={t.name} />}
                              <AvatarFallback className="bg-emerald-950 text-amber-300 text-[10px] font-bold">
                                {getInitials(t.name)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <div className="font-extrabold text-xs text-slate-900 truncate flex items-center gap-1.5">
                                <span>{t.name}</span>
                                {t.its && <span className="text-[9.5px] font-mono text-slate-400 font-normal">ITS: {t.its}</span>}
                              </div>
                              <div className="flex items-center gap-1.5 text-[10px] mt-0.5">
                                {t.isFree ? (
                                  <span className="font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
                                    ✅ Free in Period {slotFormData.period}
                                  </span>
                                ) : t.isOnLeave ? (
                                  <span className="font-bold text-rose-700 bg-rose-50 px-1.5 py-0.2 rounded border border-rose-200">
                                    ❌ On Leave ({t.leaveReason})
                                  </span>
                                ) : (
                                  <span className="font-bold text-amber-800 bg-amber-50 px-1.5 py-0.2 rounded border border-amber-200">
                                    ⚠️ Teaching Class {t.clashClassName} ({t.clashSubject || "Lesson"})
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-black shrink-0 transition-all ${
                              isSelected
                                ? "bg-emerald-600 text-white shadow-2xs"
                                : "bg-slate-100 hover:bg-emerald-100 text-slate-700 hover:text-emerald-900"
                            }`}
                          >
                            {isSelected ? "Selected" : "Assign"}
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>

          <ModalFooter className="flex items-center justify-between">
            {isEditingExistingSlot ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleDeleteSlot(slotFormData.id)}
                disabled={deletingSlot || savingSlot}
                className="text-red-600 hover:text-red-700 hover:bg-red-50 text-xs font-bold gap-1"
              >
                {deletingSlot ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                Delete Slot
              </Button>
            ) : <div />}

            <div className="flex items-center gap-2">
              <ModalClose asChild>
                <Button variant="outline" size="sm" className="text-xs border-slate-300">
                  Cancel
                </Button>
              </ModalClose>
              <Button
                size="sm"
                onClick={handleSaveSlot}
                disabled={savingSlot}
                className="bg-[#1c1c1c] hover:bg-[#1c1c1c] text-amber-300 font-bold text-xs gap-1.5"
              >
                {savingSlot ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                {isEditingExistingSlot ? "Save Changes" : "Save & Add Slot"}
              </Button>
            </div>
          </ModalFooter>
        </ModalContent>
      </Modal>

      {/* ─────────────────────────────────────────────────────────────
          AI TIMETABLE AUTO-FILL MODAL
         ───────────────────────────────────────────────────────────── */}
      <Modal open={aiFillModalOpen} onOpenChange={setAiFillModalOpen}>
        <ModalContent className="max-w-lg rounded-3xl p-6 bg-white border border-slate-200 shadow-2xl">
          <ModalHeader className="space-y-1">
            <div className="flex items-center gap-2.5">
              <span className="p-2.5 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 font-black shadow-xs">
                <Sparkles className="w-5 h-5" />
              </span>
              <div>
                <ModalTitle className="text-lg font-black text-slate-900">
                  AI Timetable Smart-Fill Assistant
                </ModalTitle>
                <p className="text-xs text-slate-500 font-medium">
                  Auto-distribute curriculum subjects, prevent teacher clashes, and protect free time.
                </p>
              </div>
            </div>
          </ModalHeader>

          <div className="space-y-4 py-3">
            {/* Scope Selector */}
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1.5">
                1. Target Classes Scope
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setAiFillScope("ALL")}
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                    aiFillScope === "ALL"
                      ? "border-emerald-600 bg-emerald-50 text-emerald-950 ring-2 ring-emerald-500/30"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <div className="text-xs font-black">All Darajah Classes</div>
                  <div className="text-[10.5px] text-slate-500 mt-0.5">Classes 1A to 4B (8 Classes)</div>
                </button>
                <button
                  type="button"
                  onClick={() => setAiFillScope("SELECTED")}
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                    aiFillScope === "SELECTED"
                      ? "border-emerald-600 bg-emerald-50 text-emerald-950 ring-2 ring-emerald-500/30"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <div className="text-xs font-black">Selected Class Only</div>
                  <div className="text-[10.5px] text-slate-500 mt-0.5">Class {selectedClassName}</div>
                </button>
              </div>
            </div>

            {/* Preserve Existing Lessons Toggle */}
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
              <label className="flex items-center gap-2.5 text-xs font-bold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={aiPreserveExisting}
                  onChange={(e) => setAiPreserveExisting(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                />
                <span>Fill Empty Slots Only (Preserve Existing Lessons)</span>
              </label>
              <p className="text-[11px] text-slate-500 pl-6.5">
                Preserves all current subject assignments. Only unassigned periods will be populated by AI.
              </p>
            </div>

            {/* Strict Free Time Protection Notice */}
            <div className="p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200 text-amber-950 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-black text-amber-900">
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                <span>Strict Free Time &amp; Receiving Period Protection</span>
              </div>
              <p className="text-[11px] text-amber-800 leading-relaxed font-medium">
                On free time, AI will NOT assign any subject. Designated teacher receiving periods and breaks remain completely protected.
              </p>
            </div>
          </div>

          <ModalFooter className="flex items-center justify-between">
            <ModalClose asChild>
              <Button variant="outline" size="sm" className="text-xs border-slate-300 cursor-pointer">
                Cancel
              </Button>
            </ModalClose>
            <Button
              onClick={handleRunAiFill}
              disabled={aiFilling}
              className="bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-500 hover:to-teal-600 text-white font-black text-xs gap-1.5 px-4 py-2 rounded-xl shadow-md cursor-pointer"
            >
              {aiFilling ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>AI Analyzing &amp; Scheduling...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  <span>Execute AI Auto-Fill</span>
                </>
              )}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      {/* ─────────────────────────────────────────────────────────────
          TALABAT ROSTER MODAL (DARAJAH ENROLLED STUDENTS)
         ───────────────────────────────────────────────────────────── */}
      <Modal open={talabatModalOpen} onOpenChange={setTalabatModalOpen}>
        <ModalContent className="max-w-2xl max-h-[85vh] flex flex-col">
          <ModalHeader>
            <ModalTitle className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#1c1c1c] text-amber-300 flex items-center justify-center text-sm font-black shadow-xs">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <div className="text-base font-extrabold text-slate-900">
                  Enrolled Talabat — Class {activeClassObj?.name}
                </div>
                <div className="text-xs text-slate-500 font-normal">
                  {filteredTalabat.length} of {activeClassObj?.talabat?.length || activeClassObj?.studentCount || 0} Talabat enrolled in Darajah {activeClassObj?.grade || ""}{activeClassObj?.section || ""}
                </div>
              </div>
            </ModalTitle>
          </ModalHeader>

          {/* Search Bar inside Modal */}
          <div className="px-6 py-2 border-b border-slate-100">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search students by name, ITS, or roll number..."
                value={talabatSearch}
                onChange={(e) => setTalabatSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none font-medium"
              />
            </div>
          </div>

          {/* Student List Grid */}
          <div className="p-6 overflow-y-auto max-h-[50vh] divide-y divide-slate-100">
            {filteredTalabat.length === 0 ? (
              <div className="py-12 text-center text-slate-400 text-xs">
                No students match your search in Class {activeClassObj?.name}.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {filteredTalabat.map((s: any, idx: number) => (
                  <div
                    key={s.id || idx}
                    className="p-3 rounded-2xl bg-slate-50/80 hover:bg-emerald-50/50 border border-slate-200/80 hover:border-emerald-300 transition-all flex items-center gap-3"
                  >
                    <Avatar className="w-10 h-10 ring-1 ring-emerald-600/30 shrink-0">
                      {s.avatarUrl && <AvatarImage src={s.avatarUrl} alt={s.name} />}
                      <AvatarFallback className="bg-[#1c1c1c] text-amber-300 text-xs font-bold">
                        {getInitials(s.name)}
                      </AvatarFallback>
                    </Avatar>

                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-black text-slate-900 truncate" title={s.name}>
                        {s.name}
                      </div>
                      <div className="flex items-center gap-2 text-[10px] text-slate-500 font-mono mt-0.5">
                        {s.rollNumber && <span className="font-bold text-emerald-800">Roll #{s.rollNumber}</span>}
                        {s.rollNumber && <span>•</span>}
                        <span>ITS: {s.its || "—"}</span>
                      </div>
                    </div>

                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 shrink-0">
                      Active
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <ModalFooter className="flex items-center justify-between">
            <span className="text-xs text-slate-500 font-mono">
              Class {activeClassObj?.name} • Room {activeClassObj?.name}
            </span>
            <ModalClose asChild>
              <Button variant="outline" size="sm" className="text-xs">
                Close
              </Button>
            </ModalClose>
          </ModalFooter>
        </ModalContent>
      </Modal>
      {/* ─────────────────────────────────────────────────────────────
          MODAL: TIMETABLE TAB HIDE / DISPLAY MANAGEMENT
         ───────────────────────────────────────────────────────────── */}
      <Modal open={showTabSettingsModal} onOpenChange={setShowTabSettingsModal}>
        <ModalContent className="max-w-2xl p-0 overflow-hidden bg-white rounded-3xl border border-slate-200 shadow-2xl">
          <div className="relative bg-[#1c1c1c] p-5 sm:p-6 text-white border-b border-emerald-800/80">
            <button
              type="button"
              onClick={() => setShowTabSettingsModal(false)}
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-widest text-amber-300 bg-emerald-950/80 px-2.5 py-0.5 rounded-full border border-amber-400/30">
                Administrative Controls
              </span>
            </div>
            <h3 className="text-xl font-extrabold text-white mt-1.5 flex items-center gap-2">
              <SlidersHorizontal className="w-5 h-5 text-amber-400" />
              Timetable Hide / Display Tab Functions
            </h3>
            <p className="text-xs text-emerald-100/90 mt-1 max-w-xl">
              Control which timetable tabs are visible in the Admin Hub, and toggle timetable module access live across the Talabat (Student) and Teacher (Faculty) portals.
            </p>
          </div>

          <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
            {/* Section 1: Admin Hub Timetable Tabs Visibility */}
            <div className="space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                <div>
                  <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                    <Layers className="w-4 h-4 text-emerald-700" />
                    Admin Timetable Sub-Tabs (Show / Hide)
                  </h4>
                  <p className="text-xs text-slate-500">
                    Customize your timetable working view. Toggle tabs on or off according to your workflow.
                  </p>
                </div>
                <Button
                  onClick={showAllTabs}
                  variant="ghost"
                  size="sm"
                  className="text-xs font-bold text-emerald-800 hover:bg-emerald-50 h-8"
                >
                  <Eye className="w-3.5 h-3.5 mr-1" /> Show All Tabs
                </Button>
              </div>

              <div className="space-y-2.5">
                {[
                  {
                    key: "classes" as const,
                    num: "1",
                    label: "Darajah Schedule (1A–4B)",
                    desc: "Interactive schedule grid per darajah, subject color tags & period slots",
                    icon: BookOpen,
                  },
                  {
                    key: "master-overview" as const,
                    num: "2",
                    label: "All 8 Darajahs Master View",
                    desc: "Unified day-by-day cross-darajah master grid (all classes simultaneously)",
                    icon: Layers,
                  },
                  {
                    key: "teachers" as const,
                    num: "3",
                    label: "Asatezah Individual Timetables",
                    desc: "Faculty-centric schedules, teaching hours breakdown & free-period finder",
                    icon: Users,
                  },
                  {
                    key: "badal" as const,
                    num: "4",
                    label: "Badal Coverage Desk",
                    desc: "Proxy/substitution management, emergency leaves & cover assignments",
                    icon: ArrowRightLeft,
                  },
                  {
                    key: "takhteet" as const,
                    num: "5",
                    label: "Takhteet Allocations",
                    desc: "Curriculum portion pacing, textbook milestones & lesson plans",
                    icon: ClipboardList,
                  },
                ].map((tab) => {
                  const isVisible = visibleTabs[tab.key] !== false;
                  const Icon = tab.icon;
                  return (
                    <div
                      key={tab.key}
                      onClick={() => toggleTabVisibility(tab.key)}
                      className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 select-none ${
                        isVisible
                          ? "bg-white border-emerald-200/90 shadow-2xs hover:border-emerald-400"
                          : "bg-slate-50/80 border-slate-200 opacity-60 hover:opacity-90"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold shrink-0 ${
                            isVisible ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-500"
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-slate-900">{tab.label}</span>
                            <span className="text-[10px] font-mono text-slate-400">Tab {tab.num}</span>
                          </div>
                          <p className="text-[11px] text-slate-500 line-clamp-1">{tab.desc}</p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleTabVisibility(tab.key);
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                          isVisible
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-300 hover:bg-emerald-100"
                            : "bg-slate-200 text-slate-600 border border-slate-300 hover:bg-slate-300"
                        }`}
                      >
                        {isVisible ? (
                          <>
                            <Eye className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Displayed</span>
                          </>
                        ) : (
                          <>
                            <EyeOff className="w-3.5 h-3.5 text-slate-500" />
                            <span>Hidden</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Section 2: Student & Teacher Portal Timetable Tab Visibility (Live System Locks) */}
            <div className="space-y-3 pt-4 border-t border-slate-200">
              <div className="pb-2 border-b border-slate-200">
                <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  Portal Navigation Timetable Tab (Student &amp; Faculty Access)
                </h4>
                <p className="text-xs text-slate-500">
                  Control whether the Timetable tab is displayed or hidden in the navigation menus for Students and Teachers.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Talabat Portal Timetable Toggle */}
                <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4 text-emerald-700" />
                      Talabat (Student) Portal
                    </span>
                    {modules?.talabat?.timetable !== false ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                        Visible
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                        Hidden
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Controls /talabat/timetable tab in student sidebar.
                  </p>
                  <Button
                    onClick={() => handleTogglePortalTimetable("talabat")}
                    disabled={togglingPortalRole === "talabat"}
                    size="sm"
                    className={`w-full text-xs font-bold rounded-xl gap-1.5 cursor-pointer ${
                      modules?.talabat?.timetable !== false
                        ? "bg-rose-50 text-rose-800 border border-rose-300 hover:bg-rose-100"
                        : "bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-100"
                    }`}
                  >
                    {togglingPortalRole === "talabat" ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : modules?.talabat?.timetable !== false ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>Hide for Students</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        <span>Display for Students</span>
                      </>
                    )}
                  </Button>
                </div>

                {/* Teacher Portal Timetable Toggle */}
                <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-teal-700" />
                      Teacher (Faculty) Portal
                    </span>
                    {modules?.teacher?.timetable !== false ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                        Visible
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                        Hidden
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Controls /teacher/timetable tab in faculty sidebar.
                  </p>
                  <Button
                    onClick={() => handleTogglePortalTimetable("teacher")}
                    disabled={togglingPortalRole === "teacher"}
                    size="sm"
                    className={`w-full text-xs font-bold rounded-xl gap-1.5 cursor-pointer ${
                      modules?.teacher?.timetable !== false
                        ? "bg-rose-50 text-rose-800 border border-rose-300 hover:bg-rose-100"
                        : "bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-100"
                    }`}
                  >
                    {togglingPortalRole === "teacher" ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : modules?.teacher?.timetable !== false ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>Hide for Teachers</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        <span>Display for Teachers</span>
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </div>
          </div>

          <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
            <span className="text-xs text-slate-500">
              Preferences are saved automatically in your browser and system database.
            </span>
            <Button
              onClick={() => setShowTabSettingsModal(false)}
              className="bg-[#1c1c1c] hover:bg-[#1c1c1c] text-amber-300 text-xs font-bold rounded-xl px-5 cursor-pointer"
            >
              Done
            </Button>
          </div>
        </ModalContent>
      </Modal>

      {/* ─────────────────────────────────────────────────────────────
          LIGHTBOX MODAL FOR MASOOL & FACULTY PROFILE PHOTO
         ───────────────────────────────────────────────────────────── */}
      <Modal open={!!viewingMasoolPhoto} onOpenChange={(open) => !open && setViewingMasoolPhoto(null)}>
        <ModalContent className="max-w-md p-0 overflow-hidden bg-white rounded-3xl border border-slate-200 shadow-2xl">
          {viewingMasoolPhoto && (
            <div>
              <div className="relative bg-[#1c1c1c] p-4 text-center">
                <button
                  type="button"
                  onClick={() => setViewingMasoolPhoto(null)}
                  className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
                <span className="text-[10px] font-black uppercase tracking-widest text-amber-300 bg-emerald-950/80 px-2.5 py-0.5 rounded-full border border-amber-400/30">
                  {viewingMasoolPhoto.className ? `Class ${viewingMasoolPhoto.className} Masool` : "Faculty Profile"}
                </span>
                <h3 className="text-base font-extrabold text-white mt-1.5">{viewingMasoolPhoto.name}</h3>
                {viewingMasoolPhoto.its && (
                  <p className="text-xs font-mono text-emerald-200 mt-0.5">ITS: {viewingMasoolPhoto.its}</p>
                )}
              </div>

              <div className="p-6 flex flex-col items-center justify-center bg-gradient-to-b from-slate-50 to-white">
                <div className="relative w-64 h-64 sm:w-72 sm:h-72 rounded-3xl overflow-hidden ring-4 ring-amber-400 shadow-xl bg-slate-900">
                  <img
                    src={viewingMasoolPhoto.avatar}
                    alt={viewingMasoolPhoto.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="mt-4 text-center">
                  <p className="text-xs text-slate-500 font-medium">Official Profile Photograph</p>
                </div>
              </div>

              <div className="p-3 bg-slate-50 border-t border-slate-100 flex justify-end">
                <Button
                  onClick={() => setViewingMasoolPhoto(null)}
                  size="sm"
                  className="bg-[#1c1c1c] hover:bg-[#1c1c1c] text-amber-300 text-xs font-bold rounded-xl px-4 cursor-pointer"
                >
                  Close
                </Button>
              </div>
            </div>
          )}
        </ModalContent>
      </Modal>

      {/* ─────────────────────────────────────────────────────────────
          ASSIGN CLASS MASOOL / FACULTY IN-CHARGE MODAL
         ───────────────────────────────────────────────────────────── */}
      <Modal open={masoolModalOpen} onOpenChange={setMasoolModalOpen}>
        <ModalContent className="max-w-md">
          <ModalHeader>
            <ModalTitle className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-[#1c1c1c] text-amber-300 flex items-center justify-center text-xs font-black">
                <UserCheck className="w-4 h-4" />
              </div>
              <div>
                <div className="text-base font-extrabold text-slate-900">
                  Assign Class Masool (مسؤول)
                </div>
                <p className="text-[11px] font-normal text-slate-500">
                  Select the faculty member in-charge of Class {activeClassObj?.name}
                </p>
              </div>
            </ModalTitle>
          </ModalHeader>

          <div className="space-y-4 py-3 text-xs">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Select Faculty Teacher
              </label>
              <select
                value={targetMasoolTeacherId}
                onChange={(e) => setTargetMasoolTeacherId(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 outline-none focus:border-emerald-600"
              >
                <option value="">-- Choose Faculty Teacher --</option>
                {teachers.map((t) => {
                  const name = t.name || `${t.user?.firstName || ""} ${t.user?.lastName || ""}`.trim();
                  const itsLabel = t.its ? `ITS: ${t.its}` : (t.employeeId ? `Emp: ${t.employeeId}` : "");
                  return (
                    <option key={t.id} value={t.id}>
                      {name} {itsLabel ? `(${itsLabel})` : ""}
                    </option>
                  );
                })}
              </select>
            </div>

            {targetMasoolTeacherId && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-2xl flex items-center gap-3">
                <Avatar className="w-10 h-10 ring-2 ring-amber-400 shrink-0">
                  {(() => {
                    const found = teachers.find((t) => t.id === targetMasoolTeacherId);
                    return (
                      <>
                        {(found?.photoUrl || found?.user?.avatarUrl) && (
                          <AvatarImage src={found.photoUrl || found.user.avatarUrl} alt={found.name} />
                        )}
                        <AvatarFallback className="bg-slate-900 text-amber-300 font-bold text-xs">
                          {getInitials(found?.name || "Teacher")}
                        </AvatarFallback>
                      </>
                    );
                  })()}
                </Avatar>
                <div>
                  <span className="text-[10px] font-black uppercase text-amber-800 bg-amber-200/80 px-2 py-0.5 rounded-full">
                    Selected Faculty
                  </span>
                  <p className="text-xs font-extrabold text-slate-900 mt-0.5">
                    {teachers.find((t) => t.id === targetMasoolTeacherId)?.name || "Teacher"}
                  </p>
                </div>
              </div>
            )}
          </div>

          <ModalFooter className="flex items-center justify-between">
            <ModalClose asChild>
              <Button variant="outline" size="sm" className="text-xs border-slate-300">
                Cancel
              </Button>
            </ModalClose>
            <Button
              size="sm"
              onClick={handleAssignMasool}
              disabled={assigningMasool || !targetMasoolTeacherId}
              className="bg-[#1c1c1c] hover:bg-[#1c1c1c] text-amber-300 font-bold text-xs gap-1.5"
            >
              {assigningMasool ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              <span>Save Class Masool</span>
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      {/* ─────────────────────────────────────────────────────────────
          QUICK LEAVE MODAL (FACULTY & TALABAT UNAVAILABILITY ENGINE)
         ───────────────────────────────────────────────────────────── */}
      <Modal open={showLeaveModal} onOpenChange={setShowLeaveModal}>
        <ModalContent className="max-w-lg">
          <ModalHeader>
            <ModalTitle className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center font-bold">
                <UserMinus className="w-4 h-4" />
              </div>
              <div>
                <div className="text-base font-extrabold text-slate-900">Mark Leave (Automatic Unavailability)</div>
                <p className="text-[11px] font-normal text-slate-500">
                  Record official or medical leave for a date range. Automatically updates timetable and proxy engine.
                </p>
              </div>
            </ModalTitle>
          </ModalHeader>

          <div className="space-y-4 py-2 text-xs">
            {/* Role Switch: Faculty vs Talabat */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">1. Target Role</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => openLeaveModal("TEACHER")}
                  className={`p-2.5 rounded-xl text-xs font-black border flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    leaveModalType === "TEACHER"
                      ? "bg-[#1c1c1c] text-amber-300 border-amber-400 shadow-sm ring-2 ring-emerald-600/30"
                      : "bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200"
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Faculty (Asatezah)</span>
                </button>
                <button
                  type="button"
                  onClick={() => openLeaveModal("STUDENT")}
                  className={`p-2.5 rounded-xl text-xs font-black border flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    leaveModalType === "STUDENT"
                      ? "bg-[#1c1c1c] text-amber-300 border-amber-400 shadow-sm ring-2 ring-emerald-600/30"
                      : "bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200"
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Talabat (Student)</span>
                </button>
              </div>
            </div>

            {/* Person Selection Dropdown */}
            {leaveModalType === "TEACHER" ? (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  2. Select Faculty Member (Ustaz)
                </label>
                <select
                  value={leaveForm.teacherId}
                  onChange={(e) => setLeaveForm((prev) => ({ ...prev, teacherId: e.target.value }))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 outline-none focus:border-emerald-600"
                >
                  <option value="">-- Choose Asatezah --</option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} {t.its ? `(ITS: ${t.its})` : ""} {t.isUnavailable ? "• Already on leave" : ""}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  2. Select Talabat (Student)
                </label>
                {loadingLeaveRoster ? (
                  <div className="p-3 text-center bg-slate-50 rounded-xl border border-slate-200">
                    <Loader2 className="w-4 h-4 animate-spin text-emerald-600 mx-auto" />
                    <span className="text-[10px] text-slate-500 mt-1 block">Loading students roster...</span>
                  </div>
                ) : (
                  <select
                    value={leaveForm.studentId}
                    onChange={(e) => setLeaveForm((prev) => ({ ...prev, studentId: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 outline-none focus:border-emerald-600"
                  >
                    <option value="">-- Choose Student --</option>
                    {leaveRosterStudents.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.className || `Grade ${s.grade}-${s.section}`} • ITS: {s.its || s.studentId})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {/* Date Range: From this date to that date */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Leave From (Start Date)
                </label>
                <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 focus-within:border-emerald-600">
                  <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
                  <input
                    type="date"
                    value={leaveForm.startDate}
                    onChange={(e) => setLeaveForm((prev) => ({ ...prev, startDate: e.target.value }))}
                    className="w-full bg-transparent text-xs font-bold text-slate-900 outline-none cursor-pointer"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Leave To (End Date)
                </label>
                <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 focus-within:border-emerald-600">
                  <CalendarRange className="w-4 h-4 text-slate-400 shrink-0" />
                  <input
                    type="date"
                    value={leaveForm.endDate}
                    onChange={(e) => setLeaveForm((prev) => ({ ...prev, endDate: e.target.value }))}
                    className="w-full bg-transparent text-xs font-bold text-slate-900 outline-none cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {/* Leave Type & Reason */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Leave Classification</label>
                <select
                  value={leaveForm.type}
                  onChange={(e) => setLeaveForm((prev) => ({ ...prev, type: e.target.value }))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800 outline-none"
                >
                  <option value="PERSONAL">Approved Personal</option>
                  <option value="SICK">Medical / Sick Leave</option>
                  <option value="EMERGENCY">Family Emergency</option>
                  <option value="OFFICIAL">Official Khidmat / Duty</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Specific Reason</label>
                <input
                  type="text"
                  value={leaveForm.reason}
                  onChange={(e) => setLeaveForm((prev) => ({ ...prev, reason: e.target.value }))}
                  placeholder="e.g. Medical illness, hospital visit"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 outline-none focus:border-emerald-600"
                />
              </div>
            </div>

            {/* Notes */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Admin Remarks / Notes (Optional)</label>
              <textarea
                rows={2}
                value={leaveForm.notes}
                onChange={(e) => setLeaveForm((prev) => ({ ...prev, notes: e.target.value }))}
                placeholder="Internal notes or approval references..."
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 outline-none focus:border-emerald-600"
              />
            </div>

            {/* Timetable Impact Notice */}
            <div className="p-3 bg-amber-50 border border-amber-300 rounded-2xl flex items-start gap-2.5 text-amber-950">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div className="text-[11px] leading-relaxed">
                <strong>Automatic Timetable Unavailability:</strong> When saved, this person will immediately be marked as <span className="text-rose-700 font-black">UNAVAILABLE (On Leave)</span> across class lesson slots, faculty grids, and the Badal matching engine for the selected dates.
              </div>
            </div>
          </div>

          <ModalFooter>
            <Button variant="ghost" size="sm" onClick={() => setShowLeaveModal(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleSaveLeave}
              disabled={savingLeave}
              className="bg-rose-700 hover:bg-rose-800 text-white font-bold text-xs gap-1.5"
            >
              {savingLeave ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserMinus className="w-3.5 h-3.5" />}
              Record Leave &amp; Mark Unavailable
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      {/* ─────────────────────────────────────────────────────────────
          UNAVAILABLE FACULTY MODAL (LEAVE MANAGEMENT LIVE ROSTER)
          Displays faculty names, profile pictures, and "On Leave Till" dates
         ───────────────────────────────────────────────────────────── */}
      <Modal open={showUnavailableFacultyModal} onOpenChange={setShowUnavailableFacultyModal}>
        <ModalContent className="max-w-2xl max-h-[90vh] flex flex-col bg-white rounded-3xl p-6 border border-slate-200 shadow-2xl">
          <ModalHeader className="pb-4 border-b border-slate-100">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center font-bold shadow-xs">
                  <UserMinus className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <ModalTitle className="text-base font-extrabold text-slate-900">
                      Unavailable Faculty &amp; Leave Roster
                    </ModalTitle>
                    <Badge variant="outline" className="text-[10px] bg-emerald-50 text-emerald-800 border-emerald-300 font-bold">
                      Synced from Leave Management
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Live roster of faculty members with approved leaves, duration, reason, and scheduled return dates.
                  </p>
                </div>
              </div>
            </div>
          </ModalHeader>

          <div className="py-4 overflow-y-auto space-y-3.5 pr-1 flex-1">
            {unavailableTeachers.length === 0 ? (
              <div className="p-8 text-center bg-emerald-50/70 border border-emerald-200 rounded-2xl space-y-2">
                <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center mx-auto font-bold">
                  <Check className="w-6 h-6 stroke-[3]" />
                </div>
                <h4 className="text-sm font-extrabold text-emerald-950">All Asateza are Active on Campus</h4>
                <p className="text-xs text-emerald-800/80 max-w-md mx-auto">
                  No faculty leaves are currently active or pending in Leave Management. All teachers are available for their assigned periods.
                </p>
                <div className="pt-2 flex items-center justify-center gap-2">
                  <Button
                    size="sm"
                    onClick={() => {
                      setShowUnavailableFacultyModal(false);
                      openLeaveModal("TEACHER");
                    }}
                    className="bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-xl"
                  >
                    + Record Faculty Leave
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {unavailableTeachers.map((t: any) => {
                  const isToday = t.isOnLeaveToday;
                  return (
                    <div
                      key={t.teacherId}
                      className={`p-4 rounded-2xl border transition-all space-y-3 ${
                        isToday
                          ? "bg-rose-50/40 border-rose-200 ring-1 ring-rose-300/40 shadow-xs"
                          : "bg-slate-50/80 border-slate-200 hover:bg-white"
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <Avatar className="w-12 h-12 rounded-2xl border-2 border-white shadow-md shrink-0">
                            {t.avatarUrl ? (
                              <AvatarImage src={t.avatarUrl} alt={t.name} />
                            ) : null}
                            <AvatarFallback className="rounded-2xl bg-slate-900 text-amber-300 font-bold text-sm">
                              {getInitials(t.name)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4 className="text-sm font-extrabold text-slate-900 truncate">{t.name}</h4>
                              <Badge
                                className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                                  isToday
                                    ? "bg-rose-600 text-white shadow-2xs"
                                    : "bg-amber-100 text-amber-900 border border-amber-300"
                                }`}
                              >
                                {isToday ? "On Leave Today" : "Leave in Period"}
                              </Badge>
                            </div>
                            <div className="text-[11px] text-slate-500 font-medium flex items-center gap-2 mt-0.5 flex-wrap">
                              {t.its && (
                                <span className="font-mono font-bold text-emerald-800 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
                                  ITS: {t.its}
                                </span>
                              )}
                              <span>{t.department || "Faculty Member"}</span>
                              <span className="text-slate-300">·</span>
                              <span className="font-semibold text-slate-700">{t.type}</span>
                            </div>
                          </div>
                        </div>

                        {/* Leave Till Prominent Pill */}
                        <div className="p-2.5 rounded-xl bg-white border border-slate-200 shadow-2xs shrink-0 self-start sm:self-center text-right">
                          <div className="text-[10px] uppercase tracking-wider font-extrabold text-slate-500">
                            Leave Duration
                          </div>
                          <div className="text-xs font-black text-rose-700 mt-0.5 flex items-center justify-end gap-1">
                            <Calendar className="w-3.5 h-3.5 text-rose-600" />
                            <span>{t.leaveTill || `Till ${t.endDate}`}</span>
                          </div>
                          <div className="text-[10px] font-mono text-slate-500">
                            {t.startDate} to {t.endDate}
                          </div>
                        </div>
                      </div>

                      {/* Reason & Action Row */}
                      <div className="pt-2 border-t border-slate-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="text-xs text-slate-700 flex items-center gap-1.5 min-w-0">
                          <span className="font-bold text-slate-600 shrink-0">Reason:</span>
                          <span className="italic text-slate-800 truncate" title={t.reason}>{t.reason}</span>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                          <Link
                            href={`${basePrefix}/leave`}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 hover:text-slate-900 bg-white border border-slate-200 px-3 py-1.5 rounded-xl hover:bg-slate-50 transition-colors"
                          >
                            <span>Leave Desk</span>
                            <ExternalLink className="w-3 h-3 text-slate-400" />
                          </Link>
                          <Button
                            size="sm"
                            onClick={() => {
                              setShowUnavailableFacultyModal(false);
                              const candidateSlot = slots.find((s) => s.teacherId === t.teacherId);
                              if (candidateSlot) {
                                openBadalModalForSlot(candidateSlot);
                              } else {
                                openBadalForCurrentSelection();
                              }
                            }}
                            className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-[11px] px-3 py-1.5 rounded-xl shadow-xs"
                          >
                            <ArrowRightLeft className="w-3 h-3" />
                            <span>Assign Badal</span>
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <ModalFooter className="flex items-center justify-between pt-3 border-t border-slate-100">
            <span className="text-xs text-slate-500">
              {unavailableTeachers.length} faculty record{unavailableTeachers.length === 1 ? "" : "s"} indexed from Leave Management.
            </span>
            <ModalClose asChild>
              <Button variant="outline" size="sm" className="rounded-xl font-bold text-xs">
                Close
              </Button>
            </ModalClose>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
}
