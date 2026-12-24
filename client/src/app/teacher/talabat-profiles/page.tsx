"use client";

import React, { useState, useEffect, useMemo, useCallback, Suspense } from "react";
import {
  Users,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Edit3,
  Star,
  GraduationCap,
  X,
  Send,
  Eye,
  Award,
  BookOpen,
  Sparkles,
  ChevronDown,
  ChevronUp,
  User,
  Heart,
  Camera,
  ZoomIn,
  Upload,
  RefreshCw,
  TrendingUp,
  Check,
  AlertCircle,
  Phone,
  Briefcase,
  Layers,
  Activity,
  Smile,
  ShieldCheck,
  Image as ImageIcon,
  HeartHandshake,
  Lock,
  Unlock,
  ArrowUpRight,
  Bot,
  Mail,
  UserCheck,
} from "lucide-react";
import type { TalabatProfileData } from "@/components/talabat/TalabatProfileDocument";
import { TrackingAutomationPanel } from "@/components/admin/yearly-profile/TrackingAutomationPanel";
import { TabDelegationModal, ReminderModal } from "@/components/admin/yearly-profile/ManagementModals";
import { ADMIN_EVALUATION_TABS } from "@/components/admin/yearly-profile/constants";

const TalabatProfileDocument = React.lazy(() =>
  import("@/components/talabat/TalabatProfileDocument").then((m) => ({ default: m.TalabatProfileDocument }))
);

const normalizeImgSrc = (url?: string | null): string => {
  if (!url || typeof url !== "string") return "";
  const trimmed = url.trim();
  if (!trimmed || trimmed === "null" || trimmed === "undefined") return "";
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://") || trimmed.startsWith("data:") || trimmed.startsWith("/")) {
    return trimmed;
  }
  return "/" + trimmed;
};

interface StudentListItem {
  studentId: string;
  idNo: string;
  its: string;
  name: string;
  email: string;
  avatarUrl?: string | null;
  grade: string;
  section: string;
  status: string;
  hasProfile: boolean;
  studentPhotoUrl?: string | null;
  fatherPhotoUrl?: string | null;
  motherPhotoUrl?: string | null;
  fatherName?: string | null;
  motherName?: string | null;
  hasStudentPhoto?: boolean;
  hasFatherPhoto?: boolean;
  hasMotherPhoto?: boolean;
  ratings?: {
    behaviour?: number | null;
    communication?: number | null;
    dedication?: number | null;
    discipline?: number | null;
    hasRemarks?: boolean;
  } | null;
  departmentResponses?: Record<string, boolean>;
  filledCount?: number;
  totalDepartments?: number;
  remarksPreview?: Record<string, string | null> | null;
  updatedAt?: string | null;
}

const DRAFT_STORAGE_PREFIX = "talabat_profile_draft_1447_";

export const EVALUATION_TABS = [
  { id: "masool", label: "Class Masul", arLabel: "المسؤول عن الدرجة", icon: Award, desc: "General conduct, participation & student demeanor" },
  { id: "tahfeez", label: "Tahfeez Department", arLabel: "عن التحفيظ", icon: BookOpen, desc: "Hifz al-Quran progress, sincerity and recitation" },
  { id: "taleem", label: "Ta'leem / Academic", arLabel: "عن التعليم", icon: GraduationCap, desc: "Academic level, class engagement and comprehension" },
  { id: "tadeeb", label: "Ta'deeb & Akhlaaq", arLabel: "عن التأديب والرياضة", icon: ShieldCheck, desc: "Manners, morals and adherence to institutional norms" },
  { id: "tanzeem", label: "Tanzeem & Attendance", arLabel: "عن التنظيم", icon: Clock, desc: "Punctuality, prayer attendance and daily routines" },
  { id: "sports", label: "Sports & Athletics", arLabel: "عن خيمة الرياضة", icon: Activity, desc: "Physical education, sports events and athletic spirit" },
  { id: "maktabat", label: "Maktabat / Library", arLabel: "المكتبة", icon: BookOpen, desc: "Reading habits, library utilization and issued books" },
  { id: "skills", label: "Art & IT Skills", arLabel: "عن الفن والمهارة", icon: Sparkles, desc: "Special talents, computer/coding skills and hobbies" },
  { id: "otherExams", label: "External Board Exams", arLabel: "عن الامتحانات الأخرى", icon: Layers, desc: "Board exams (10th/12th), NIOS or external certifications" },
  { id: "ratings", label: "5-Star Ratings", arLabel: "التقييم العام", icon: Star, desc: "Behaviour, Communication, Dedication, Discipline" },
];

export default function TeacherTalabatProfilesPage({
  initialWorkspaceTab = "COHORT",
}: {
  initialWorkspaceTab?: "COHORT" | "TRACKING";
} = {}) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date>(new Date());
  const [students, setStudents] = useState<StudentListItem[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");

  // Bulk Selection & Download State
  const [selectedStudentIds, setSelectedStudentIds] = useState<Set<string>>(new Set());
  const [isBulkDownloadOpen, setIsBulkDownloadOpen] = useState(false);

  // Review Modal State
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [activeProfile, setActiveProfile] = useState<TalabatProfileData | null>(null);
  const [reviewerName, setReviewerName] = useState<string | null>(null);

  // Lightbox Preview State
  const [lightboxImg, setLightboxImg] = useState<{ url: string; title: string } | null>(null);
  const [uploadingTeacherPhoto, setUploadingTeacherPhoto] = useState<string | null>(null);

  // Remarks Form State inside modal
  const [behaviourRating, setBehaviourRating] = useState<number>(5);
  const [communicationRating, setCommunicationRating] = useState<number>(5);
  const [dedicationRating, setDedicationRating] = useState<number>(5);
  const [disciplineRating, setDisciplineRating] = useState<number>(5);

  // 9 Granular Category Remarks + 5-Star Ratings
  const [remarksMasool, setRemarksMasool] = useState<string>("");
  const [remarksTahfeez, setRemarksTahfeez] = useState<string>("");
  const [remarksTaleem, setRemarksTaleem] = useState<string>("");
  const [remarksTadeeb, setRemarksTadeeb] = useState<string>("");
  const [remarksTanzeem, setRemarksTanzeem] = useState<string>("");
  const [remarksSports, setRemarksSports] = useState<string>("");
  const [remarksMaktabat, setRemarksMaktabat] = useState<string>("");
  const [remarksSkills, setRemarksSkills] = useState<string>("");
  const [remarksOtherExams, setRemarksOtherExams] = useState<string>("");

  const [savingRemarks, setSavingRemarks] = useState(false);
  const [modalViewTab, setModalViewTab] = useState<"fill" | "document">("fill");
  const [showStudentDetailsAbove, setShowStudentDetailsAbove] = useState(true);
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Dynamic Faculty Permissions & Tab Access
  const [permissions, setPermissions] = useState<{
    canEditRemarks: boolean;
    canManage?: boolean;
    assignedTabs?: string[];
    isAllTabs?: boolean;
  }>({ canEditRemarks: false, canManage: false, assignedTabs: [], isAllTabs: false });

  // Management Workspace & Modals (visible when permissions.canManage is true)
  const [workspaceTab, setWorkspaceTab] = useState<"COHORT" | "TRACKING">(initialWorkspaceTab);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const tab = new URLSearchParams(window.location.search).get("tab")?.toLowerCase();
      if (tab === "tracking" || tab === "management") {
        setWorkspaceTab("TRACKING");
        return;
      }
      if (tab === "cohort") {
        setWorkspaceTab("COHORT");
        return;
      }
    }
    setWorkspaceTab(initialWorkspaceTab);
  }, [initialWorkspaceTab]);
  const [showDelegationModal, setShowDelegationModal] = useState(false);
  const [showReminderModal, setShowReminderModal] = useState(false);

  // Tab navigation inside evaluation modal
  const [activeDepartmentTab, setActiveDepartmentTab] = useState<string>("");
  const [masoolSections, setMasoolSections] = useState<string[]>([]);
  const [sectionFilter, setSectionFilter] = useState<string>("ALL");
  const [pendingMyDeptOnly, setPendingMyDeptOnly] = useState<boolean>(false);
  const [initialRemarksSnapshot, setInitialRemarksSnapshot] = useState<string>("");
  const [draftStudentIds, setDraftStudentIds] = useState<Set<string>>(() => {
    const ids = new Set<string>();
    if (typeof window !== "undefined") {
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith(DRAFT_STORAGE_PREFIX)) {
            ids.add(k.slice(DRAFT_STORAGE_PREFIX.length));
          }
        }
      } catch {
        // ignore storage access errors
      }
    }
    return ids;
  });
  const [draftRestoredAt, setDraftRestoredAt] = useState<string | null>(null);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  const [refreshingModal, setRefreshingModal] = useState<boolean>(false);
  const [ratingsTouched, setRatingsTouched] = useState<boolean>(false);

  const fetchList = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      else setRefreshing(true);
      const res = await fetch("/api/talabat-profile/list");
      const data = await res.json();
      if (data.success && Array.isArray(data.students)) {
        setStudents(data.students);
        setLastSyncedAt(new Date());
        if (data.permissions) {
          setPermissions(data.permissions);
        }
        if (Array.isArray(data.masoolSections)) {
          setMasoolSections(data.masoolSections);
          const assigned: string[] = Array.isArray(data.permissions?.assignedTabs)
            ? data.permissions.assignedTabs
            : [];
          const isMasoolScoped =
            !data.permissions?.canManage &&
            assigned.length > 0 &&
            assigned.every((t) => t === "masool" || t === "ratings");
          if (!silent && data.masoolSections.length === 1 && isMasoolScoped) {
            setSectionFilter(data.masoolSections[0]);
          }
        }
      } else {
        setStudents([]);
      }
    } catch (e) {
      setStudents([]);
      console.error("Failed to load list", e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchList();
    const interval = setInterval(() => {
      if (!document.hidden) fetchList(true);
    }, 90000);
    return () => clearInterval(interval);
  }, [fetchList]);

  const openStudentModal = async (studentId: string, defaultTab: "fill" | "document" = "fill") => {
    setSelectedStudentId(studentId);
    setModalLoading(true);
    setFeedbackMsg(null);
    setModalViewTab(defaultTab);

    try {
      const res = await fetch(`/api/talabat-profile/view/${studentId}`);
      const data = await res.json();
      if (data.success && data.profile) {
        const info = data.studentInfo || {};
        const p = {
          ...data.profile,
          name: data.profile.name || info.name,
          itsNo: data.profile.itsNo || info.its,
          studentPhotoUrl: data.profile.studentPhotoUrl || info.avatarUrl,
          motherName: data.profile.motherName || info.motherName,
          fatherName: data.profile.fatherName || info.fatherName,
          fatherOccupation: data.profile.fatherOccupation || info.fatherOccupation,
          standard: data.profile.standard || info.standard || info.grade,
          grade: data.profile.grade || info.grade,
          section: data.profile.section || info.section,
          studentStatus: data.profile.studentStatus || info.studentStatus,
          admissionYear: data.profile.admissionYear || info.admissionYear,
          currentYear: data.profile.currentYear || info.currentYear,
          age: data.profile.age || info.age,
          watan: data.profile.vatan || data.profile.watan || info.watan,
          residentCity: data.profile.jamaat || data.profile.residentCity || info.residentCity,
          address: data.profile.address || info.address,
          mobileNumber: data.profile.mobileNumber || info.mobileNumber,
          email: data.profile.email || info.email,
          externalSchooling: data.profile.externalSchooling || info.externalSchooling,
          reallyGoodAt: data.profile.reallyGoodAt || info.reallyGoodAt,
          loveToStudy: data.profile.loveToStudy || info.loveToStudy,
          loveForFun: data.profile.loveForFun || info.loveForFun,
          knowingMyself: data.knowingMyself || data.profile?.knowingMyself || null,
          khidmatPreference: data.khidmatPreference || null,
        };
        setActiveProfile(p);
        setReviewerName(data.reviewerName || null);
        if (data.permissions) {
          setPermissions(data.permissions);
        }

        const serverSnap = {
          behaviourRating: p.behaviourRating || 5,
          communicationRating: p.communicationRating || 5,
          dedicationRating: p.dedicationRating || 5,
          disciplineRating: p.disciplineRating || 5,
          remarksMasool: p.remarksMasool || p.masoolRemarks || "",
          remarksTahfeez: p.remarksTahfeez || "",
          remarksTaleem: p.remarksTaleem || "",
          remarksTadeeb: p.remarksTadeeb || "",
          remarksTanzeem: p.remarksTanzeem || "",
          remarksSports: p.remarksSports || "",
          remarksMaktabat: p.remarksMaktabat || "",
          remarksSkills: p.remarksSkills || "",
          remarksOtherExams: p.remarksOtherExams || "",
        };
        setInitialRemarksSnapshot(JSON.stringify(serverSnap));

        // Restore local draft if one exists for this student
        let restoredFromDraft = false;
        try {
          const rawDraft = localStorage.getItem(DRAFT_STORAGE_PREFIX + studentId);
          if (rawDraft) {
            const parsed = JSON.parse(rawDraft);
            if (parsed && parsed.data) {
              const d = parsed.data;
              setBehaviourRating(d.behaviourRating ?? serverSnap.behaviourRating);
              setCommunicationRating(d.communicationRating ?? serverSnap.communicationRating);
              setDedicationRating(d.dedicationRating ?? serverSnap.dedicationRating);
              setDisciplineRating(d.disciplineRating ?? serverSnap.disciplineRating);
              setRemarksMasool(d.remarksMasool ?? serverSnap.remarksMasool);
              setRemarksTahfeez(d.remarksTahfeez ?? serverSnap.remarksTahfeez);
              setRemarksTaleem(d.remarksTaleem ?? serverSnap.remarksTaleem);
              setRemarksTadeeb(d.remarksTadeeb ?? serverSnap.remarksTadeeb);
              setRemarksTanzeem(d.remarksTanzeem ?? serverSnap.remarksTanzeem);
              setRemarksSports(d.remarksSports ?? serverSnap.remarksSports);
              setRemarksMaktabat(d.remarksMaktabat ?? serverSnap.remarksMaktabat);
              setRemarksSkills(d.remarksSkills ?? serverSnap.remarksSkills);
              setRemarksOtherExams(d.remarksOtherExams ?? serverSnap.remarksOtherExams);
              setRatingsTouched(Boolean(parsed.ratingsTouched));
              setDraftRestoredAt(parsed.updatedAt || new Date().toISOString());
              setDraftSavedAt(parsed.updatedAt || new Date().toISOString());
              restoredFromDraft = true;
            }
          }
        } catch {
          // ignore malformed draft
        }

        if (!restoredFromDraft) {
          setBehaviourRating(serverSnap.behaviourRating);
          setCommunicationRating(serverSnap.communicationRating);
          setDedicationRating(serverSnap.dedicationRating);
          setDisciplineRating(serverSnap.disciplineRating);
          setRemarksMasool(serverSnap.remarksMasool);
          setRemarksTahfeez(serverSnap.remarksTahfeez);
          setRemarksTaleem(serverSnap.remarksTaleem);
          setRemarksTadeeb(serverSnap.remarksTadeeb);
          setRemarksTanzeem(serverSnap.remarksTanzeem);
          setRemarksSports(serverSnap.remarksSports);
          setRemarksMaktabat(serverSnap.remarksMaktabat);
          setRemarksSkills(serverSnap.remarksSkills);
          setRemarksOtherExams(serverSnap.remarksOtherExams);
          setRatingsTouched(
            Boolean(p.behaviourRating || p.communicationRating || p.dedicationRating || p.disciplineRating)
          );
          setDraftRestoredAt(null);
          setDraftSavedAt(null);
        }

        // Initialize active department tab to first available
        if (data.permissions) {
          const userTabs = (data.permissions.assignedTabs || []) as string[];
          const isAll = Boolean(data.permissions.isAllTabs);
          const valid = isAll ? EVALUATION_TABS : EVALUATION_TABS.filter((t) => userTabs.includes(t.id));
          if (valid.length > 0) {
            setActiveDepartmentTab((prev) => (valid.some((t) => t.id === prev) ? prev : valid[0].id));
          }
        }
      }
    } catch (err) {
      console.error("Failed to fetch student profile", err);
    } finally {
      setModalLoading(false);
    }
  };

  const handleRefreshActiveStudent = async () => {
    if (!selectedStudentId) return;
    try {
      setRefreshingModal(true);
      const [viewRes] = await Promise.all([
        fetch(`/api/talabat-profile/view/${selectedStudentId}`),
        fetchList(true),
      ]);
      const data = await viewRes.json();
      if (data.success && data.profile) {
        const info = data.studentInfo || {};
        const p = {
          ...data.profile,
          name: data.profile.name || info.name,
          itsNo: data.profile.itsNo || info.its,
          studentPhotoUrl: data.profile.studentPhotoUrl || info.avatarUrl,
          motherName: data.profile.motherName || info.motherName,
          fatherName: data.profile.fatherName || info.fatherName,
          fatherOccupation: data.profile.fatherOccupation || info.fatherOccupation,
          standard: data.profile.standard || info.standard || info.grade,
          grade: data.profile.grade || info.grade,
          section: data.profile.section || info.section,
          studentStatus: data.profile.studentStatus || info.studentStatus,
          admissionYear: data.profile.admissionYear || info.admissionYear,
          currentYear: data.profile.currentYear || info.currentYear,
          age: data.profile.age || info.age,
          watan: data.profile.vatan || data.profile.watan || info.watan,
          residentCity: data.profile.jamaat || data.profile.residentCity || info.residentCity,
          address: data.profile.address || info.address,
          mobileNumber: data.profile.mobileNumber || info.mobileNumber,
          email: data.profile.email || info.email,
          externalSchooling: data.profile.externalSchooling || info.externalSchooling,
          reallyGoodAt: data.profile.reallyGoodAt || info.reallyGoodAt,
          loveToStudy: data.profile.loveToStudy || info.loveToStudy,
          loveForFun: data.profile.loveForFun || info.loveForFun,
          knowingMyself: data.knowingMyself || data.profile?.knowingMyself || null,
          khidmatPreference: data.khidmatPreference || null,
        };

        let prevSnap: Record<string, any> = {};
        try {
          prevSnap = initialRemarksSnapshot ? JSON.parse(initialRemarksSnapshot) : {};
        } catch {
          prevSnap = {};
        }

        const nextServerSnap = {
          behaviourRating: p.behaviourRating || 5,
          communicationRating: p.communicationRating || 5,
          dedicationRating: p.dedicationRating || 5,
          disciplineRating: p.disciplineRating || 5,
          remarksMasool: p.remarksMasool || p.masoolRemarks || "",
          remarksTahfeez: p.remarksTahfeez || "",
          remarksTaleem: p.remarksTaleem || "",
          remarksTadeeb: p.remarksTadeeb || "",
          remarksTanzeem: p.remarksTanzeem || "",
          remarksSports: p.remarksSports || "",
          remarksMaktabat: p.remarksMaktabat || "",
          remarksSkills: p.remarksSkills || "",
          remarksOtherExams: p.remarksOtherExams || "",
        };

        // Preserve any field the teacher has already modified locally; only pull untouched fields from server
        if (behaviourRating === prevSnap.behaviourRating) setBehaviourRating(nextServerSnap.behaviourRating);
        if (communicationRating === prevSnap.communicationRating) setCommunicationRating(nextServerSnap.communicationRating);
        if (dedicationRating === prevSnap.dedicationRating) setDedicationRating(nextServerSnap.dedicationRating);
        if (disciplineRating === prevSnap.disciplineRating) setDisciplineRating(nextServerSnap.disciplineRating);
        if (remarksMasool === (prevSnap.remarksMasool ?? "")) setRemarksMasool(nextServerSnap.remarksMasool);
        if (remarksTahfeez === (prevSnap.remarksTahfeez ?? "")) setRemarksTahfeez(nextServerSnap.remarksTahfeez);
        if (remarksTaleem === (prevSnap.remarksTaleem ?? "")) setRemarksTaleem(nextServerSnap.remarksTaleem);
        if (remarksTadeeb === (prevSnap.remarksTadeeb ?? "")) setRemarksTadeeb(nextServerSnap.remarksTadeeb);
        if (remarksTanzeem === (prevSnap.remarksTanzeem ?? "")) setRemarksTanzeem(nextServerSnap.remarksTanzeem);
        if (remarksSports === (prevSnap.remarksSports ?? "")) setRemarksSports(nextServerSnap.remarksSports);
        if (remarksMaktabat === (prevSnap.remarksMaktabat ?? "")) setRemarksMaktabat(nextServerSnap.remarksMaktabat);
        if (remarksSkills === (prevSnap.remarksSkills ?? "")) setRemarksSkills(nextServerSnap.remarksSkills);
        if (remarksOtherExams === (prevSnap.remarksOtherExams ?? "")) setRemarksOtherExams(nextServerSnap.remarksOtherExams);

        setActiveProfile(p);
        setReviewerName(data.reviewerName || null);
        if (data.permissions) setPermissions(data.permissions);
        setInitialRemarksSnapshot(JSON.stringify(nextServerSnap));
        setFeedbackMsg({
          type: "success",
          text: "Updated from server — your filled remarks were preserved!",
        });
      }
    } catch (err) {
      console.error("Failed to refresh active student profile", err);
      setFeedbackMsg({ type: "error", text: "Failed to refresh latest changes from server." });
    } finally {
      setRefreshingModal(false);
    }
  };

  const handleDiscardDraft = () => {
    if (!selectedStudentId || !initialRemarksSnapshot) return;
    try {
      const s = JSON.parse(initialRemarksSnapshot);
      setBehaviourRating(s.behaviourRating ?? 5);
      setCommunicationRating(s.communicationRating ?? 5);
      setDedicationRating(s.dedicationRating ?? 5);
      setDisciplineRating(s.disciplineRating ?? 5);
      setRemarksMasool(s.remarksMasool ?? "");
      setRemarksTahfeez(s.remarksTahfeez ?? "");
      setRemarksTaleem(s.remarksTaleem ?? "");
      setRemarksTadeeb(s.remarksTadeeb ?? "");
      setRemarksTanzeem(s.remarksTanzeem ?? "");
      setRemarksSports(s.remarksSports ?? "");
      setRemarksMaktabat(s.remarksMaktabat ?? "");
      setRemarksSkills(s.remarksSkills ?? "");
      setRemarksOtherExams(s.remarksOtherExams ?? "");
      localStorage.removeItem(DRAFT_STORAGE_PREFIX + selectedStudentId);
      setDraftStudentIds((prev) => {
        const next = new Set(prev);
        next.delete(selectedStudentId);
        return next;
      });
      setDraftRestoredAt(null);
      setDraftSavedAt(null);
      setFeedbackMsg({ type: "success", text: "Local draft discarded and reverted to saved server data." });
    } catch {
      // ignore
    }
  };

  const handleSaveRemarks = async (advanceNext: boolean = false, saveAsDraft: boolean = false) => {
    if (!selectedStudentId) return;
    if (!permissions.canEditRemarks && !permissions.assignedTabs?.length) {
      setFeedbackMsg({
        type: "error",
        text: "You do not have permission to edit remarks for this student.",
      });
      return;
    }
    try {
      setSavingRemarks(true);
      setFeedbackMsg(null);
      const allowed = new Set(permissions.assignedTabs || []);
      const isAll = Boolean(permissions.isAllTabs);
      const targetStatus = saveAsDraft
        ? activeProfile?.status === "REVIEWED" || activeProfile?.status === "SUBMITTED"
          ? activeProfile.status
          : "DRAFT"
        : "REVIEWED";
      const payload: Record<string, any> = {
        status: targetStatus,
      };
      const hasExistingServerRatings = Boolean(
        activeProfile?.behaviourRating ||
          activeProfile?.communicationRating ||
          activeProfile?.dedicationRating ||
          activeProfile?.disciplineRating
      );
      if ((isAll || allowed.has("ratings")) && (ratingsTouched || activeDepartmentTab === "ratings" || hasExistingServerRatings)) {
        payload.behaviourRating = behaviourRating;
        payload.communicationRating = communicationRating;
        payload.dedicationRating = dedicationRating;
        payload.disciplineRating = disciplineRating;
      }
      if (isAll || allowed.has("masool")) {
        payload.remarksMasool = remarksMasool;
        payload.masoolRemarks = remarksMasool;
      }
      if (isAll || allowed.has("tahfeez")) payload.remarksTahfeez = remarksTahfeez;
      if (isAll || allowed.has("taleem")) payload.remarksTaleem = remarksTaleem;
      if (isAll || allowed.has("tadeeb")) payload.remarksTadeeb = remarksTadeeb;
      if (isAll || allowed.has("tanzeem")) payload.remarksTanzeem = remarksTanzeem;
      if (isAll || allowed.has("sports")) payload.remarksSports = remarksSports;
      if (isAll || allowed.has("maktabat")) payload.remarksMaktabat = remarksMaktabat;
      if (isAll || allowed.has("skills")) payload.remarksSkills = remarksSkills;
      if (isAll || allowed.has("otherExams")) payload.remarksOtherExams = remarksOtherExams;

      const res = await fetch(`/api/talabat-profile/remarks/${selectedStudentId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.success) {
        try {
          localStorage.removeItem(DRAFT_STORAGE_PREFIX + selectedStudentId);
        } catch {
          // ignore
        }
        setDraftStudentIds((prev) => {
          const next = new Set(prev);
          next.delete(selectedStudentId);
          return next;
        });
        setDraftRestoredAt(null);
        setDraftSavedAt(null);

        setFeedbackMsg({
          type: "success",
          text: saveAsDraft ? "Draft saved to server!" : "Remarks and ratings saved successfully!",
        });
        setInitialRemarksSnapshot(
          JSON.stringify({
            behaviourRating,
            communicationRating,
            dedicationRating,
            disciplineRating,
            remarksMasool,
            remarksTahfeez,
            remarksTaleem,
            remarksTadeeb,
            remarksTanzeem,
            remarksSports,
            remarksMaktabat,
            remarksSkills,
            remarksOtherExams,
          })
        );
        if (activeProfile) {
          setActiveProfile({
            ...activeProfile,
            behaviourRating: payload.behaviourRating ?? activeProfile.behaviourRating,
            communicationRating: payload.communicationRating ?? activeProfile.communicationRating,
            dedicationRating: payload.dedicationRating ?? activeProfile.dedicationRating,
            disciplineRating: payload.disciplineRating ?? activeProfile.disciplineRating,
            remarksMasool,
            remarksTahfeez,
            remarksTaleem,
            remarksTadeeb,
            remarksTanzeem,
            remarksSports,
            remarksMaktabat,
            remarksSkills,
            remarksOtherExams,
            masoolRemarks: remarksMasool,
            status: targetStatus,
          });
        }
        // Real-time optimistic update of students list and live numbers
        setStudents((prev) =>
          prev.map((s) => {
            if (s.studentId === selectedStudentId) {
              return {
                ...s,
                status: targetStatus,
                ratings: {
                  behaviour: payload.behaviourRating ?? s.ratings?.behaviour,
                  communication: payload.communicationRating ?? s.ratings?.communication,
                  dedication: payload.dedicationRating ?? s.ratings?.dedication,
                  discipline: payload.disciplineRating ?? s.ratings?.discipline,
                  hasRemarks: true,
                },
                updatedAt: new Date().toISOString(),
              };
            }
            return s;
          })
        );
        let nextStudentToOpen: StudentListItem | null = null;
        if (advanceNext) {
          const curIdx = filteredStudents.findIndex((s) => s.studentId === selectedStudentId);
          if (curIdx >= 0 && curIdx < filteredStudents.length - 1) {
            nextStudentToOpen = filteredStudents[curIdx + 1];
          }
        }

        fetchList(true);

        if (nextStudentToOpen) {
          openStudentModal(nextStudentToOpen.studentId, modalViewTab);
        } else if (advanceNext) {
          setFeedbackMsg({ type: "success", text: "All students in this filter have been evaluated!" });
        }
      } else {
        setFeedbackMsg({ type: "error", text: data.error || "Failed to save remarks" });
      }
    } catch (err: any) {
      setFeedbackMsg({ type: "error", text: err.message || "Network error while saving remarks" });
    } finally {
      setSavingRemarks(false);
    }
  };

  const handleTeacherPhotoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    photoField: "studentPhotoUrl" | "fatherPhotoUrl" | "motherPhotoUrl"
  ) => {
    const file = e.target.files?.[0];
    if (!file || !selectedStudentId) return;
    e.target.value = "";

    try {
      setUploadingTeacherPhoto(photoField);
      setFeedbackMsg(null);

      const fd = new FormData();
      fd.append("file", file);

      const uploadRes = await fetch("/api/upload", {
        method: "POST",
        body: fd,
      });
      const uploadData = await uploadRes.json();

      if (uploadData.success && uploadData.url) {
        const updateRes = await fetch(`/api/talabat-profile/admin/profile/${selectedStudentId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ [photoField]: uploadData.url }),
        });
        const updateData = await updateRes.json();

        if (updateData.success) {
          setActiveProfile((prev) => (prev ? { ...prev, [photoField]: uploadData.url } : null));
          const label = photoField === "fatherPhotoUrl" ? "Father" : photoField === "motherPhotoUrl" ? "Mother" : "Student";
          setFeedbackMsg({ type: "success", text: `${label} photo updated and saved successfully!` });
          // Real-time optimistic update of photos in local state
          setStudents((prev) =>
            prev.map((s) => {
              if (s.studentId === selectedStudentId) {
                return {
                  ...s,
                  [photoField]: uploadData.url,
                  ...(photoField === "studentPhotoUrl" ? { avatarUrl: uploadData.url, studentPhotoUrl: uploadData.url, hasStudentPhoto: true } : {}),
                  ...(photoField === "fatherPhotoUrl" ? { fatherPhotoUrl: uploadData.url, hasFatherPhoto: true } : {}),
                  ...(photoField === "motherPhotoUrl" ? { motherPhotoUrl: uploadData.url, hasMotherPhoto: true } : {}),
                };
              }
              return s;
            })
          );
          fetchList(true);
        } else {
          setFeedbackMsg({ type: "error", text: updateData.error || "Failed to update profile photo" });
        }
      } else {
        setFeedbackMsg({ type: "error", text: uploadData.error || "Upload failed" });
      }
    } catch (err: any) {
      setFeedbackMsg({ type: "error", text: err.message || "Network error during upload" });
    } finally {
      setUploadingTeacherPhoto(null);
    }
  };

  // ── Realtime Number Calculations & KPI Metrics ──
  const stats = useMemo(() => {
    const list = Array.isArray(students) ? students : [];
    const total = list.length;
    const submitted = list.filter((s) => s.status === "SUBMITTED").length;
    const reviewed = list.filter((s) => s.status === "REVIEWED").length;
    const pending = list.filter((s) => s.status === "DRAFT" || s.status === "NOT_STARTED").length;

    const studentPhotos = list.filter((s) => !!(s.studentPhotoUrl || s.avatarUrl)).length;
    const fatherPhotos = list.filter((s) => !!s.fatherPhotoUrl).length;
    const motherPhotos = list.filter((s) => !!s.motherPhotoUrl).length;
    const bothParents = list.filter((s) => !!s.fatherPhotoUrl && !!s.motherPhotoUrl).length;
    const missingPhotos = list.filter((s) => !s.fatherPhotoUrl || !s.motherPhotoUrl).length;
    const allThreePhotos = list.filter((s) => !!(s.studentPhotoUrl || s.avatarUrl) && !!s.fatherPhotoUrl && !!s.motherPhotoUrl).length;

    const reviewedWithRatings = list.filter(
      (s) => s.ratings && (s.ratings.behaviour || s.ratings.discipline || s.ratings.dedication || s.ratings.communication)
    );

    let avgDiscipline = 0;
    let avgBehaviour = 0;
    let avgDedication = 0;
    let avgCommunication = 0;

    if (reviewedWithRatings.length > 0) {
      const sum = reviewedWithRatings.reduce(
        (acc, cur) => {
          acc.discipline += cur.ratings?.discipline || 0;
          acc.behaviour += cur.ratings?.behaviour || 0;
          acc.dedication += cur.ratings?.dedication || 0;
          acc.communication += cur.ratings?.communication || 0;
          return acc;
        },
        { discipline: 0, behaviour: 0, dedication: 0, communication: 0 }
      );
      avgDiscipline = +(sum.discipline / reviewedWithRatings.length).toFixed(1);
      avgBehaviour = +(sum.behaviour / reviewedWithRatings.length).toFixed(1);
      avgDedication = +(sum.dedication / reviewedWithRatings.length).toFixed(1);
      avgCommunication = +(sum.communication / reviewedWithRatings.length).toFixed(1);
    }

    const overallAvg = reviewedWithRatings.length > 0 ? +((avgDiscipline + avgBehaviour + avgDedication + avgCommunication) / 4).toFixed(1) : 0;
    const reviewPercent = total > 0 ? Math.round((reviewed / total) * 100) : 0;
    const submissionPercent = total > 0 ? Math.round(((submitted + reviewed) / total) * 100) : 0;
    const photoPercent = total > 0 ? Math.round((allThreePhotos / total) * 100) : 0;

    return {
      total,
      submitted,
      reviewed,
      pending,
      studentPhotos,
      fatherPhotos,
      motherPhotos,
      bothParents,
      missingPhotos,
      allThreePhotos,
      avgDiscipline,
      avgBehaviour,
      avgDedication,
      avgCommunication,
      overallAvg,
      reviewPercent,
      submissionPercent,
      photoPercent,
    };
  }, [students]);

  const filteredStudents = useMemo(() => {
    const list = Array.isArray(students) ? students : [];
    return list.filter((s) => {
      const matchesSearch =
        s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (s.its && s.its.includes(searchQuery)) ||
        (s.idNo && s.idNo.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (s.fatherName && s.fatherName.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (s.motherName && s.motherName.toLowerCase().includes(searchQuery.toLowerCase()));

      if (!matchesSearch) return false;

      if (sectionFilter !== "ALL") {
        const sec = (s.section || "").trim().toUpperCase();
        if (sec !== sectionFilter) return false;
      }

      if (pendingMyDeptOnly && s.ratings?.hasRemarks) {
        return false;
      }

      if (statusFilter === "ALL") return true;
      if (statusFilter === "SUBMITTED") return s.status === "SUBMITTED";
      if (statusFilter === "REVIEWED") return s.status === "REVIEWED";
      if (statusFilter === "PENDING") return s.status === "DRAFT" || s.status === "NOT_STARTED";
      if (statusFilter === "MISSING_PARENT_PHOTOS") return !s.hasFatherPhoto || !s.hasMotherPhoto;
      if (statusFilter === "PHOTOS_COMPLETE") return !!(s.hasFatherPhoto && s.hasMotherPhoto && (s.hasStudentPhoto || s.avatarUrl));
      return true;
    });
  }, [students, searchQuery, statusFilter, sectionFilter, pendingMyDeptOnly]);

  const hasUnsavedRemarksChanges = useCallback(() => {
    if (!selectedStudentId || !initialRemarksSnapshot) return false;
    const current = JSON.stringify({
      behaviourRating,
      communicationRating,
      dedicationRating,
      disciplineRating,
      remarksMasool,
      remarksTahfeez,
      remarksTaleem,
      remarksTadeeb,
      remarksTanzeem,
      remarksSports,
      remarksMaktabat,
      remarksSkills,
      remarksOtherExams,
    });
    return current !== initialRemarksSnapshot;
  }, [
    selectedStudentId,
    initialRemarksSnapshot,
    behaviourRating,
    communicationRating,
    dedicationRating,
    disciplineRating,
    remarksMasool,
    remarksTahfeez,
    remarksTaleem,
    remarksTadeeb,
    remarksTanzeem,
    remarksSports,
    remarksMaktabat,
    remarksSkills,
    remarksOtherExams,
  ]);

  useEffect(() => {
    if (!selectedStudentId || modalLoading || !initialRemarksSnapshot) return;
    const currentObj = {
      behaviourRating,
      communicationRating,
      dedicationRating,
      disciplineRating,
      remarksMasool,
      remarksTahfeez,
      remarksTaleem,
      remarksTadeeb,
      remarksTanzeem,
      remarksSports,
      remarksMaktabat,
      remarksSkills,
      remarksOtherExams,
    };
    const serialized = JSON.stringify(currentObj);
    try {
      if (serialized !== initialRemarksSnapshot) {
        const nowIso = new Date().toISOString();
        localStorage.setItem(
          DRAFT_STORAGE_PREFIX + selectedStudentId,
          JSON.stringify({ updatedAt: nowIso, ratingsTouched, data: currentObj })
        );
        setDraftSavedAt(nowIso);
        setDraftStudentIds((prev) => {
          if (prev.has(selectedStudentId)) return prev;
          const next = new Set(prev);
          next.add(selectedStudentId);
          return next;
        });
      } else {
        localStorage.removeItem(DRAFT_STORAGE_PREFIX + selectedStudentId);
        setDraftSavedAt(null);
        setDraftStudentIds((prev) => {
          if (!prev.has(selectedStudentId)) return prev;
          const next = new Set(prev);
          next.delete(selectedStudentId);
          return next;
        });
      }
    } catch {
      // ignore storage quota errors
    }
  }, [
    selectedStudentId,
    modalLoading,
    initialRemarksSnapshot,
    ratingsTouched,
    behaviourRating,
    communicationRating,
    dedicationRating,
    disciplineRating,
    remarksMasool,
    remarksTahfeez,
    remarksTaleem,
    remarksTadeeb,
    remarksTanzeem,
    remarksSports,
    remarksMaktabat,
    remarksSkills,
    remarksOtherExams,
  ]);

  const confirmDiscardUnsaved = () => {
    // Drafts are auto-saved locally on every change so switching/closing never loses filled remarks.
    return true;
  };

  const accessibleTabs = useMemo(() => {
    if (permissions.isAllTabs) return EVALUATION_TABS;
    const assigned = permissions.assignedTabs || [];
    return EVALUATION_TABS.filter((t) => assigned.includes(t.id));
  }, [permissions]);

  const currentStudentIndex = useMemo(() => {
    if (!selectedStudentId) return -1;
    return filteredStudents.findIndex((s) => s.studentId === selectedStudentId);
  }, [selectedStudentId, filteredStudents]);

  const handlePrevStudent = () => {
    if (currentStudentIndex > 0) {
      if (!confirmDiscardUnsaved()) return;
      const prevStudent = filteredStudents[currentStudentIndex - 1];
      openStudentModal(prevStudent.studentId, modalViewTab);
    }
  };

  const handleNextStudent = () => {
    if (currentStudentIndex >= 0 && currentStudentIndex < filteredStudents.length - 1) {
      if (!confirmDiscardUnsaved()) return;
      const nextStudent = filteredStudents[currentStudentIndex + 1];
      openStudentModal(nextStudent.studentId, modalViewTab);
    }
  };

  const handleToggleSelectStudent = (studentId: string) => {
    setSelectedStudentIds((prev) => {
      const next = new Set(prev);
      if (next.has(studentId)) {
        next.delete(studentId);
      } else {
        next.add(studentId);
      }
      return next;
    });
  };

  const handleSelectAllFiltered = () => {
    const allFilteredSelected =
      filteredStudents.length > 0 &&
      filteredStudents.every((s) => selectedStudentIds.has(s.studentId));

    if (allFilteredSelected) {
      setSelectedStudentIds((prev) => {
        const next = new Set(prev);
        filteredStudents.forEach((s) => next.delete(s.studentId));
        return next;
      });
    } else {
      setSelectedStudentIds((prev) => {
        const next = new Set(prev);
        filteredStudents.forEach((s) => next.add(s.studentId));
        return next;
      });
    }
  };

  const handleClearSelection = () => {
    setSelectedStudentIds(new Set());
  };

  const nextPendingStudent = useMemo(() => {
    return filteredStudents.find((s) => !s.ratings?.hasRemarks) || students.find((s) => !s.ratings?.hasRemarks) || null;
  }, [filteredStudents, students]);

  const myDeptCompletedCount = useMemo(() => {
    return filteredStudents.filter((s) => s.ratings?.hasRemarks).length;
  }, [filteredStudents]);

  const handleDownloadAllExcel = async () => {
    try {
      const res = await fetch("/api/admin/students/export-excel", { credentials: "include" });
      if (!res.ok) throw new Error("Export failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "Talabat_Profiles_1447H.xlsx";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      alert("Failed to download Excel file.");
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#FAF7F0] pb-28 sm:pb-32 lg:pb-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      {/* ── Fatimi Page Header Banner ── */}
      <div className="mb-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-[#18181B] text-white p-5 sm:p-6 rounded-3xl shadow-[0_8px_28px_-4px_rgba(34,28,18,0.18)] border border-[#C59B27]/35 relative overflow-hidden">
        <div className="relative z-10 flex items-center gap-4">
          <div className="w-14 h-14 bg-[#221C12] rounded-2xl flex items-center justify-center border border-[#F3B833]/40 shrink-0 shadow-inner">
            <GraduationCap className="w-8 h-8 text-[#F3B833]" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-extrabold uppercase tracking-wider bg-[#F3B833] text-[#18181B] px-2.5 py-0.5 rounded-full">
                1447 H
              </span>
              <span className="text-sm text-[#F3B833]/90 font-alkanz" dir="rtl">توجيه الطالب</span>
              {permissions.canManage && (
                <span className="text-[10px] font-extrabold uppercase tracking-wider bg-white/10 text-[#F3B833] border border-[#F3B833]/40 px-2.5 py-0.5 rounded-full">
                  Management Access
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-1 text-white">
              Yearly Talabat &amp; Faculty Portal
            </h1>
            <p className="text-xs sm:text-sm text-[#DDD5C4]/80 max-w-2xl mt-0.5">
              {permissions.canManage
                ? "Darajah 4 cohort profiles, 10-department faculty evaluations, and live Talabat & Faculty remarks tracing."
                : "Live evaluative dashboard for Darajah 4 talabat: submission tracking, verified parent photos, trait ratings (1–5), and department marks."}
            </p>
          </div>
        </div>

        {/* Live Status & Actions */}
        <div className="relative z-10 flex items-center gap-2 self-start lg:self-center flex-wrap">
          {permissions.canManage && (
            <>
              <button
                type="button"
                onClick={() => setShowReminderModal(true)}
                className="flex items-center gap-2 px-3.5 py-2 bg-[#F3B833] hover:bg-[#C59B27] active:scale-95 text-[#18181B] rounded-xl text-xs font-extrabold transition-all cursor-pointer touch-manipulation"
              >
                <Mail className="w-4 h-4" />
                <span>Email Preview &amp; Reminder</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadAllExcel}
                className="flex items-center gap-2 px-3.5 py-2 bg-white/10 hover:bg-white/20 active:scale-95 border border-white/20 text-white rounded-xl text-xs font-bold transition-all cursor-pointer touch-manipulation"
              >
                <FileSpreadsheet className="w-4 h-4 text-[#F3B833]" />
                <span>Download Excel (All)</span>
              </button>

              <button
                type="button"
                onClick={() => setShowDelegationModal(true)}
                className="flex items-center gap-2 px-3.5 py-2 bg-white/10 hover:bg-white/20 active:scale-95 border border-[#C59B27]/50 text-[#F3B833] rounded-xl text-xs font-bold transition-all cursor-pointer touch-manipulation"
              >
                <UserCheck className="w-4 h-4" />
                <span>Assign Remarks Access</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => fetchList(true)}
            disabled={refreshing || loading}
            className="inline-flex items-center gap-2 px-3 py-2 bg-white/5 hover:bg-white/15 active:scale-95 text-[#DDD5C4] rounded-xl text-xs font-medium border border-white/15 transition-all cursor-pointer touch-manipulation"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-[#F3B833]" : ""}`} />
            <span>
              {refreshing
                ? "Syncing..."
                : `Synced ${lastSyncedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`}
            </span>
          </button>
        </div>

        <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-[#C59B27] to-transparent opacity-80" />
      </div>

      {/* ── Management Workspace Switcher (Cohort Profiles vs Tracking & Automation) ── */}
      {permissions.canManage && (
        <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex bg-[#F4EFE5] p-1.5 rounded-2xl border border-[#DDD5C4]/80 self-start">
            <button
              type="button"
              onClick={() => setWorkspaceTab("COHORT")}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center gap-2 touch-manipulation ${
                workspaceTab === "COHORT"
                  ? "bg-[#18181B] text-[#F3B833] shadow-xs"
                  : "text-[#6B5F4B] hover:text-[#221C12]"
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Cohort Profiles ({stats.total})</span>
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceTab("TRACKING")}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center gap-2 touch-manipulation ${
                workspaceTab === "TRACKING"
                  ? "bg-[#18181B] text-[#F3B833] shadow-xs"
                  : "text-[#6B5F4B] hover:text-[#221C12]"
              }`}
            >
              <Bot className="w-3.5 h-3.5" />
              <span>Tracking &amp; Remarks Trace (Faculty &amp; Talabat)</span>
            </button>
          </div>

          <div className="text-xs text-[#6B5F4B] font-medium">
            {workspaceTab === "COHORT"
              ? `${stats.reviewed}/${stats.total} reviewed • 10-department tracing active`
              : "Live completion telemetry & remarks tracing for Faculty and Talabat"}
          </div>
        </div>
      )}

      {permissions.canManage && workspaceTab === "TRACKING" ? (
        <TrackingAutomationPanel onOpenStudent={(id) => openStudentModal(id, "fill")} />
      ) : (
        <>
      {/* ── Realtime KPI Stats Overview (Fatimi Taste Standard) ── */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3.5 mb-6">
        <div className="bg-white p-4 rounded-2xl border border-[#DDD5C4]/70 shadow-[0_4px_20px_-2px_rgba(34,28,18,0.05)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#6B5F4B]">Total Cohort</span>
            <div className="w-8 h-8 rounded-xl bg-[#F4EFE5] text-[#221C12] flex items-center justify-center">
              <GraduationCap className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-2xl sm:text-3xl font-black text-[#221C12] tracking-tight font-mono">
              {stats.total}
            </div>
            <div className="text-[11px] font-semibold text-[#6B5F4B] mt-0.5">
              Darajah 4 Talabat
            </div>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-[#F3B833]/50 shadow-[0_4px_20px_-2px_rgba(34,28,18,0.05)] bg-gradient-to-br from-white to-[#FEF7E0]/45 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#92400E]">Submitted</span>
            <div className="w-8 h-8 rounded-xl bg-[#FEF7E0] text-[#92400E] flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-2xl sm:text-3xl font-black text-[#92400E] tracking-tight font-mono">
              {stats.submitted}
            </div>
            <div className="text-[11px] font-semibold text-[#92400E]/80 mt-0.5 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[#F3B833] animate-pulse"></span>
              Awaiting Remarks
            </div>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-[#C59B27]/40 shadow-[0_4px_20px_-2px_rgba(34,28,18,0.05)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#221C12]">Reviewed</span>
            <div className="w-8 h-8 rounded-xl bg-[#FEF7E0] text-[#C59B27] flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-2xl sm:text-3xl font-black text-[#221C12] tracking-tight font-mono">
              {stats.reviewed}
            </div>
            <div className="text-[11px] font-semibold text-[#6B5F4B] mt-0.5">
              {stats.reviewPercent}% Cohort Complete
            </div>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-[#DDD5C4]/70 shadow-[0_4px_20px_-2px_rgba(34,28,18,0.05)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#6B5F4B]">Draft / Pending</span>
            <div className="w-8 h-8 rounded-xl bg-[#F4EFE5] text-[#6B5F4B] flex items-center justify-center">
              <Edit3 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-2xl sm:text-3xl font-black text-[#221C12] tracking-tight font-mono">
              {stats.pending}
            </div>
            <div className="text-[11px] font-semibold text-[#6B5F4B] mt-0.5">
              Awaiting Student Save
            </div>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-rose-200/80 shadow-[0_4px_20px_-2px_rgba(34,28,18,0.05)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-rose-800">Family Photos</span>
            <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center">
              <Heart className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl sm:text-3xl font-black text-rose-700 tracking-tight font-mono">
                {stats.bothParents}
              </span>
              <span className="text-xs text-rose-600 font-bold font-mono">/ {stats.total}</span>
            </div>
            <div className="text-[11px] font-semibold text-rose-600 mt-0.5">
              {stats.bothParents === stats.total ? "100% Both Parents" : `${stats.missingPhotos} Missing 1+ Photo`}
            </div>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-[#DDD5C4]/70 shadow-[0_4px_20px_-2px_rgba(34,28,18,0.05)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#6B5F4B]">Trait Average</span>
            <div className="w-8 h-8 rounded-xl bg-[#FEF7E0] text-[#C59B27] flex items-center justify-center">
              <Star className="w-4 h-4 fill-[#F3B833] text-[#C59B27]" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-2xl sm:text-3xl font-black text-[#221C12] tracking-tight font-mono flex items-center gap-1">
              <span>{stats.overallAvg > 0 ? stats.overallAvg : "—"}</span>
              <span className="text-xs font-bold text-[#6B5F4B]">/ 5.0</span>
            </div>
            <div className="text-[11px] font-semibold text-[#6B5F4B] mt-0.5">
              {stats.reviewed > 0 ? `Across ${stats.reviewed} Reviewed` : "Pending Reviews"}
            </div>
          </div>
        </div>
      </div>

      {/* ── Faculty Traits Live Metric Pill Strip ── */}
      {stats.reviewed > 0 && (
        <div className="mb-6 bg-[#18181B] text-white rounded-2xl p-4 shadow-sm border border-[#C59B27]/30 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#F3B833]" />
            <span className="text-xs font-bold uppercase tracking-wider text-[#DDD5C4]">
              Live Evaluated Trait Ratings (1–5 Scale):
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 w-full sm:w-auto">
            <div className="bg-white/10 px-3 py-1.5 rounded-xl flex items-center justify-between gap-2 border border-white/10">
              <span className="text-xs text-[#DDD5C4]">Discipline</span>
              <span className="font-mono font-bold text-[#F3B833] text-xs">{stats.avgDiscipline} ★</span>
            </div>
            <div className="bg-white/10 px-3 py-1.5 rounded-xl flex items-center justify-between gap-2 border border-white/10">
              <span className="text-xs text-[#DDD5C4]">Dedication</span>
              <span className="font-mono font-bold text-[#F3B833] text-xs">{stats.avgDedication} ★</span>
            </div>
            <div className="bg-white/10 px-3 py-1.5 rounded-xl flex items-center justify-between gap-2 border border-white/10">
              <span className="text-xs text-[#DDD5C4]">Behaviour</span>
              <span className="font-mono font-bold text-[#F3B833] text-xs">{stats.avgBehaviour} ★</span>
            </div>
            <div className="bg-white/10 px-3 py-1.5 rounded-xl flex items-center justify-between gap-2 border border-white/10">
              <span className="text-xs text-[#DDD5C4]">Communication</span>
              <span className="font-mono font-bold text-[#F3B833] text-xs">{stats.avgCommunication} ★</span>
            </div>
          </div>
        </div>
      )}

      {/* ── Search & Filter Controls ── */}
      <div className="bg-white p-4 rounded-2xl border border-[#DDD5C4]/70 shadow-[0_4px_20px_-2px_rgba(34,28,18,0.05)] mb-6 flex flex-col sm:flex-row gap-4 justify-between items-center">
        <div className="relative w-full sm:w-96">
          <Search className="w-4 h-4 text-[#6B5F4B] absolute left-3.5 top-3" />
          <input
            type="text"
            placeholder="Search by Student Name, ITS, ID, Father, or Mother..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-[#FAF7F0] border border-[#DDD5C4] rounded-xl text-base sm:text-sm text-[#221C12] focus:ring-2 focus:ring-[#C59B27] focus:outline-none transition-all"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-2.5 text-[#6B5F4B] hover:text-[#221C12] text-xs font-semibold cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
          <div className="flex items-center gap-1 mr-2 pr-2 border-r border-[#DDD5C4]">
            {(() => {
              const assigned = permissions.assignedTabs || [];
              const isMasoolScopedUser =
                !permissions.canManage &&
                masoolSections.length > 0 &&
                assigned.length > 0 &&
                assigned.every((t) => t === "masool" || t === "ratings");
              const allSectionTabs = [
                { key: "ALL", label: "All Sections" },
                { key: "A", label: "4 A · Rabea Alif" },
                { key: "B", label: "4 B · Rabea Ba" },
              ];
              const visibleTabs = isMasoolScopedUser
                ? allSectionTabs.filter((sec) =>
                    sec.key === "ALL" ? masoolSections.length > 1 : masoolSections.includes(sec.key)
                  )
                : allSectionTabs;
              return visibleTabs.map((sec) => {
                const isMasoolSec = masoolSections.includes(sec.key);
                return (
                  <button
                    key={sec.key}
                    onClick={() => setSectionFilter(sec.key)}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 flex items-center gap-1 touch-manipulation ${sectionFilter === sec.key
                      ? "bg-[#F3B833] text-[#18181B] shadow-xs"
                      : "bg-[#FEF7E0]/60 text-[#92400E] hover:bg-[#FEF7E0] border border-[#F3B833]/40"
                      }`}
                  >
                    <span>{sec.label}</span>
                    {isMasoolSec && (
                      <span className="text-[9px] px-1 py-0.2 rounded bg-[#18181B] text-[#F3B833] font-extrabold">
                        My Class
                      </span>
                    )}
                  </button>
                );
              });
            })()}
          </div>

          <button
            onClick={() => setPendingMyDeptOnly((prev) => !prev)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 flex items-center gap-1.5 mr-1 touch-manipulation ${pendingMyDeptOnly
              ? "bg-rose-600 text-white shadow-xs"
              : "bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200"
              }`}
            title="Show only students whose remarks in your assigned department are still empty"
          >
            <span>Pending My Dept Only</span>
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${pendingMyDeptOnly ? "bg-white/20 text-white" : "bg-rose-200/70 text-rose-900"}`}>
              {students.filter((s) => !s.ratings?.hasRemarks).length}
            </span>
          </button>

          <span className="text-xs font-semibold text-[#6B5F4B] flex items-center gap-1 shrink-0 mr-1">
            <Filter className="w-3.5 h-3.5" /> Filter:
          </span>
          {[
            { key: "ALL", label: "All", count: stats.total },
            { key: "SUBMITTED", label: "Submitted", count: stats.submitted },
            { key: "REVIEWED", label: "Reviewed", count: stats.reviewed },
            { key: "PENDING", label: "Pending", count: stats.pending },
            { key: "MISSING_PARENT_PHOTOS", label: "Missing Photos", count: stats.missingPhotos },
            { key: "PHOTOS_COMPLETE", label: "Complete Photos", count: stats.bothParents },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setStatusFilter(tab.key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 flex items-center gap-1.5 touch-manipulation ${statusFilter === tab.key
                ? "bg-[#18181B] text-[#F3B833] shadow-xs"
                : "bg-[#F4EFE5] text-[#6B5F4B] hover:text-[#221C12]"
                }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${statusFilter === tab.key ? "bg-white/15 text-[#F3B833]" : "bg-white text-[#221C12]"
                  }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* ── Dynamic Faculty Progress & Quick-Jump Strip ── */}
      {!loading && filteredStudents.length > 0 && (
        <div className="mb-5 p-3.5 sm:px-5 bg-white rounded-2xl border border-[#DDD5C4]/70 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <div className="text-xs font-extrabold text-[#221C12] shrink-0">
              Your Progress:
              <span className="ml-1.5 font-mono text-[#92400E]">
                {myDeptCompletedCount} / {filteredStudents.length}
              </span>
            </div>
            <div className="flex-1 max-w-xs h-2 bg-[#F4EFE5] rounded-full overflow-hidden border border-[#DDD5C4]">
              <div
                className="h-full bg-[#C59B27] rounded-full transition-all duration-300"
                style={{
                  width: `${filteredStudents.length > 0 ? Math.round((myDeptCompletedCount / filteredStudents.length) * 100) : 0}%`,
                }}
              />
            </div>
            <span className="text-[11px] font-semibold text-[#6B5F4B] hidden md:inline">
              {filteredStudents.length - myDeptCompletedCount} remaining in current view
            </span>
          </div>

          {nextPendingStudent && (
            <button
              type="button"
              onClick={() => openStudentModal(nextPendingStudent.studentId, "fill")}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#F3B833] hover:bg-[#C59B27] active:scale-95 text-[#18181B] rounded-xl text-xs font-extrabold shadow-xs transition-all cursor-pointer shrink-0 touch-manipulation"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Jump to Next Pending: {nextPendingStudent.name.split(" ")[0]}</span>
            </button>
          )}
        </div>
      )}

      {/* ── Bulk Action Banner (when students are selected) ── */}
      {selectedStudentIds.size > 0 && (
        <div className="mb-4 p-4 bg-[#18181B] border border-[#C59B27]/50 text-white rounded-2xl shadow-xl flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#F3B833] text-[#18181B] font-black flex items-center justify-center text-sm shadow-md">
              {selectedStudentIds.size}
            </div>
            <div>
              <div className="text-sm font-extrabold text-[#F3B833] flex items-center gap-2">
                <span>{selectedStudentIds.size} {selectedStudentIds.size === 1 ? "Student" : "Students"} Selected</span>
                <span className="text-[11px] font-semibold bg-white/10 text-[#DDD5C4] px-2 py-0.5 rounded-full border border-white/15">
                  {selectedStudentIds.size * 2} Pages Output
                </span>
              </div>
              <div className="text-xs text-[#DDD5C4]/80">
                Download selected Talabat profiles in Excel.
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              onClick={async () => {
                try {
                  const ids = Array.from(selectedStudentIds).join(",");
                  const res = await fetch(`/api/admin/students/export-excel?studentIds=${encodeURIComponent(ids)}`, { credentials: "include" });
                  if (!res.ok) throw new Error("Export failed");
                  const blob = await res.blob();
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = "Talabat_Profiles.xlsx";
                  document.body.appendChild(a);
                  a.click();
                  a.remove();
                  URL.revokeObjectURL(url);
                } catch {
                  alert("Failed to download Excel file.");
                }
              }}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#F3B833] hover:bg-[#C59B27] active:scale-95 text-[#18181B] rounded-xl text-xs font-extrabold transition-all shadow-md cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Download Excel ({selectedStudentIds.size})</span>
            </button>
            <button
              onClick={handleSelectAllFiltered}
              className="px-3.5 py-2 bg-white/10 hover:bg-white/20 text-[#DDD5C4] rounded-xl text-xs font-semibold cursor-pointer transition-colors"
            >
              {filteredStudents.length > 0 && filteredStudents.every((s) => selectedStudentIds.has(s.studentId))
                ? "Deselect All Filtered"
                : `Select All Filtered (${filteredStudents.length})`}
            </button>
            <button
              onClick={handleClearSelection}
              className="px-3 py-2 bg-white/5 hover:bg-white/10 text-[#DDD5C4]/70 hover:text-white rounded-xl text-xs font-medium cursor-pointer transition-colors"
            >
              Clear Selection
            </button>
          </div>
        </div>
      )}

      {/* ── Student List Table ── */}
      <div className="bg-white border border-[#DDD5C4]/70 rounded-3xl shadow-[0_4px_20px_-2px_rgba(34,28,18,0.05)] overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-[#6B5F4B] text-sm">
            <div className="w-8 h-8 border-3 border-[#C59B27] border-t-transparent rounded-full animate-spin mx-auto mb-2"></div>
            Loading student profiles...
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="p-12 text-center text-[#6B5F4B] text-sm">
            No students found matching your criteria.
          </div>
        ) : (
          <div className="mobile-table-scroll overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#FAF7F0] border-b border-[#DDD5C4]/70 text-[11px] font-extrabold uppercase tracking-wider text-[#6B5F4B]">
                <tr>
                  <th className="py-3.5 px-3 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={
                        filteredStudents.length > 0 &&
                        filteredStudents.every((s) => selectedStudentIds.has(s.studentId))
                      }
                      ref={(input) => {
                        if (input) {
                          const someSelected = filteredStudents.some((s) => selectedStudentIds.has(s.studentId));
                          const allSelected =
                            filteredStudents.length > 0 &&
                            filteredStudents.every((s) => selectedStudentIds.has(s.studentId));
                          input.indeterminate = someSelected && !allSelected;
                        }
                      }}
                      onChange={handleSelectAllFiltered}
                      className="w-4 h-4 rounded cursor-pointer accent-[#C59B27]"
                      title="Select all currently visible students"
                    />
                  </th>
                  <th className="py-3.5 px-4">Talib Name &amp; ID</th>
                  <th className="py-3.5 px-4">ITS No.</th>
                  <th className="py-3.5 px-4">Family Photos</th>
                  <th className="py-3.5 px-4">Profile Status</th>
                  <th className="py-3.5 px-4">
                    {permissions.canManage ? "10-Dept Remarks Trace" : "Masul Ratings"}
                  </th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DDD5C4]/40">
                {filteredStudents.map((s) => {
                  const isSelected = selectedStudentIds.has(s.studentId);
                  return (
                    <tr
                      key={s.studentId}
                      className={`transition-colors ${isSelected
                        ? "bg-[#FEF7E0]/70 hover:bg-[#FEF7E0]"
                        : "hover:bg-[#FAF7F0]/70"
                        }`}
                    >
                      <td className="py-3.5 px-3 w-10 text-center" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleSelectStudent(s.studentId)}
                          className="w-4 h-4 rounded cursor-pointer accent-[#C59B27]"
                        />
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          {s.avatarUrl ? (
                            <img
                              src={normalizeImgSrc(s.avatarUrl)}
                              alt={s.name}
                              className="w-10 h-10 rounded-xl object-cover border border-[#DDD5C4]"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-xl bg-[#F4EFE5] flex items-center justify-center font-bold text-[#221C12] text-xs border border-[#DDD5C4]">
                              {s.name.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div>
                            <div className="font-bold text-[#221C12]">{s.name}</div>
                            <div className="text-xs text-[#6B5F4B]">ID: {s.idNo} • Sec {s.section}</div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 font-mono font-medium text-[#221C12]">
                        {s.its || "—"}
                      </td>

                      {/* Family Photos Indicator */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5">
                          <div
                            className="relative cursor-pointer group"
                            title={s.studentPhotoUrl ? "Student Photo Uploaded" : "Student Photo Missing"}
                            onClick={() => s.studentPhotoUrl && setLightboxImg({ url: normalizeImgSrc(s.studentPhotoUrl), title: `${s.name} (Student)` })}
                          >
                            {s.studentPhotoUrl ? (
                              <img
                                src={normalizeImgSrc(s.studentPhotoUrl)}
                                alt="Student"
                                className="w-7 h-7 rounded-full object-cover border-2 border-[#C59B27] shadow-2xs group-hover:scale-105 transition-transform"
                              />
                            ) : (
                              <div className="w-7 h-7 rounded-full bg-[#F4EFE5] border border-[#DDD5C4] flex items-center justify-center text-[10px] text-[#6B5F4B]">
                                <User className="w-3.5 h-3.5" />
                              </div>
                            )}
                            <span
                              className={`absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full border border-white ${s.studentPhotoUrl ? "bg-[#F3B833]" : "bg-[#DDD5C4]"}`}
                            />
                          </div>

                          {s.fatherPhotoUrl ? (
                            <div
                              className="relative cursor-pointer group"
                              title="Father Photo Uploaded (Click to view full size)"
                              onClick={() => setLightboxImg({ url: normalizeImgSrc(s.fatherPhotoUrl), title: `${s.name}'s Father` })}
                            >
                              <img
                                src={normalizeImgSrc(s.fatherPhotoUrl)}
                                alt="Father"
                                className="w-7 h-7 rounded-full object-cover border-2 border-[#221C12] shadow-2xs group-hover:scale-105 transition-transform"
                              />
                              <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full border border-white bg-[#F3B833]" />
                            </div>
                          ) : (
                            <label
                              className="relative cursor-pointer group flex items-center justify-center w-7 h-7 rounded-full bg-[#FAF7F0] border border-dashed border-[#C59B27] hover:bg-[#FEF7E0] transition-colors shadow-2xs text-[10px] font-bold text-[#92400E]"
                              title="Father Photo Missing • Click to upload"
                            >
                              F
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={async (e) => {
                                  const file = e.target.files?.[0];
                                  if (!file) return;
                                  const fd = new FormData();
                                  fd.append("file", file);
                                  const uploadRes = await fetch("/api/upload", { method: "POST", body: fd });
                                  const uploadData = await uploadRes.json();
                                  if (uploadData.success && uploadData.url) {
                                    await fetch(`/api/talabat-profile/admin/profile/${s.studentId}`, {
                                      method: "PUT",
                                      headers: { "Content-Type": "application/json" },
                                      body: JSON.stringify({ fatherPhotoUrl: uploadData.url }),
                                    });
                                    fetchList();
                                  }
                                }}
                              />
                            </label>
                          )}

                          {s.motherPhotoUrl ? (
                            <div
                              className="relative cursor-pointer group"
                              title="Mother Photo Uploaded (Click to view full size)"
                              onClick={() => setLightboxImg({ url: normalizeImgSrc(s.motherPhotoUrl), title: `${s.name}'s Mother` })}
                            >
                              <img
                                src={normalizeImgSrc(s.motherPhotoUrl)}
                                alt="Mother"
                                className="w-7 h-7 rounded-full object-cover border-2 border-[#6B5F4B] shadow-2xs group-hover:scale-105 transition-transform"
                              />
                              <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full border border-white bg-[#F3B833]" />
                            </div>
                          ) : (
                            <label
                              className="relative cursor-pointer group flex items-center justify-center w-7 h-7 rounded-full bg-rose-50 border border-dashed border-rose-300 hover:bg-rose-100 transition-colors shadow-2xs text-[10px] font-bold text-rose-700"
                              title="Mother Photo Missing • Click to upload"
                            >
                              M
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={async (e) => {
                                  const file = e.target.files?.[0];
                                  if (!file) return;
                                  const fd = new FormData();
                                  fd.append("file", file);
                                  const uploadRes = await fetch("/api/upload", { method: "POST", body: fd });
                                  const uploadData = await uploadRes.json();
                                  if (uploadData.success && uploadData.url) {
                                    await fetch(`/api/talabat-profile/admin/profile/${s.studentId}`, {
                                      method: "PUT",
                                      headers: { "Content-Type": "application/json" },
                                      body: JSON.stringify({ motherPhotoUrl: uploadData.url }),
                                    });
                                    fetchList();
                                  }
                                }}
                              />
                            </label>
                          )}

                          <span className="text-[11px] font-medium ml-1">
                            {s.hasFatherPhoto && s.hasMotherPhoto ? (
                              <span className="text-[#92400E] font-semibold flex items-center gap-0.5">
                                <CheckCircle2 className="w-3 h-3 text-[#C59B27]" /> Both
                              </span>
                            ) : s.hasFatherPhoto || s.hasMotherPhoto ? (
                              <span className="text-[#92400E] font-medium">1/2</span>
                            ) : (
                              <span className="text-rose-600 font-medium">Missing</span>
                            )}
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${s.status === "SUBMITTED"
                            ? "bg-[#FEF7E0] text-[#92400E] border-[#F3B833]/50"
                            : s.status === "REVIEWED"
                              ? "bg-[#18181B] text-[#F3B833] border-[#18181B]"
                              : "bg-[#F4EFE5] text-[#6B5F4B] border-[#DDD5C4]"
                            }`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${s.status === "SUBMITTED" ? "bg-[#F3B833]" : s.status === "REVIEWED" ? "bg-[#F3B833]" : "bg-[#6B5F4B]"}`} />
                            {s.status === "REVIEWED" ? "Reviewed" : s.status === "SUBMITTED" ? "Submitted" : s.status === "DRAFT" ? "Draft Saved" : "Not Started"}
                          </span>
                          {draftStudentIds.has(s.studentId) && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                              Local Draft
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        {permissions.canManage ? (
                          <div className="min-w-[160px]">
                            <div className="flex items-center justify-between text-[11px] font-bold text-[#221C12] mb-1">
                              <span>{s.filledCount ?? 0}/{s.totalDepartments ?? 10} depts</span>
                              {s.ratings?.behaviour ? (
                                <span className="font-mono text-[#92400E]">
                                  ★ {(
                                    ((s.ratings.behaviour || 0) +
                                      (s.ratings.communication || 0) +
                                      (s.ratings.dedication || 0) +
                                      (s.ratings.discipline || 0)) / 4
                                  ).toFixed(1)}
                                </span>
                              ) : null}
                            </div>
                            <div className="flex items-center gap-1 flex-wrap">
                              {ADMIN_EVALUATION_TABS.map((tab) => {
                                const done = Boolean(s.departmentResponses?.[tab.id]);
                                const previewText = s.remarksPreview?.[tab.id];
                                return (
                                  <span
                                    key={tab.id}
                                    title={`${tab.label}: ${done ? (previewText ? previewText.slice(0, 80) : "Recorded") : "Pending"}`}
                                    className={`w-2.5 h-2.5 rounded-full border ${
                                      done
                                        ? "bg-[#F3B833] border-[#C59B27]"
                                        : "bg-[#F4EFE5] border-[#DDD5C4]"
                                    }`}
                                  />
                                );
                              })}
                            </div>
                          </div>
                        ) : (s.ratings?.behaviour || s.ratings?.communication || s.ratings?.dedication || s.ratings?.discipline) ? (
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-bold text-[#221C12] flex items-center gap-0.5">
                              ★ {(
                                ((s.ratings.behaviour || 0) +
                                  (s.ratings.communication || 0) +
                                  (s.ratings.dedication || 0) +
                                  (s.ratings.discipline || 0)) / 4
                              ).toFixed(1)}
                            </span>
                            <span className="text-[11px] text-[#6B5F4B]">
                              (Avg of 4 traits)
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-[#6B5F4B] italic">No ratings yet</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => openStudentModal(s.studentId, "fill")}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#18181B] hover:bg-[#221C12] text-[#F3B833] rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer touch-manipulation"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            Fill Remarks
                          </button>
                          <button
                            onClick={() => openStudentModal(s.studentId, "document")}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#F4EFE5] hover:bg-[#EDE5D5] text-[#221C12] rounded-xl text-xs font-semibold transition-all cursor-pointer touch-manipulation"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Profile
                          </button>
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
        </>
      )}

      {/* ════════════════════════════════════════════════════════════
          STUDENT PROFILE & REMARKS MODAL
      ════════════════════════════════════════════════════════════ */}
      {selectedStudentId && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[94vh] flex flex-col overflow-hidden my-auto">
            {/* Modal Top Bar */}
            <div className="bg-[#18181B] text-white p-4 sm:px-6 flex items-center justify-between border-b border-[#C59B27]/30">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-[#221C12] border border-[#F3B833]/40 text-[#F3B833] rounded-xl flex items-center justify-center font-bold">
                  {activeProfile?.name?.slice(0, 2).toUpperCase() || "TP"}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-base sm:text-lg">{activeProfile?.name || "Talabat Profile"}</h3>
                    {currentStudentIndex >= 0 && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-[#F3B833] text-[#18181B]">
                        {currentStudentIndex + 1} of {filteredStudents.length}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[#DDD5C4]/80 flex items-center gap-2">
                    <span>ITS: {activeProfile?.itsNo || "—"}</span>
                    <span>•</span>
                    <span>ID: {activeProfile?.idNo || "—"}</span>
                    <span>•</span>
                    <span className="text-[#F3B833] font-semibold">{activeProfile?.status || "DRAFT"}</span>
                  </div>
                </div>
              </div>

              {/* Header Actions & Student Navigation */}
              <div className="flex items-center gap-2 sm:gap-3">
                <button
                  type="button"
                  onClick={handleRefreshActiveStudent}
                  disabled={refreshingModal || modalLoading}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white/10 hover:bg-white/20 text-[#DDD5C4] hover:text-white rounded-lg text-xs font-bold border border-white/15 transition-colors cursor-pointer disabled:opacity-50"
                  title="Fetch latest server updates without losing the remarks you filled"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${refreshingModal ? "animate-spin text-[#F3B833]" : ""}`} />
                  <span className="hidden sm:inline">{refreshingModal ? "Updating..." : "Update"}</span>
                </button>

                {/* Prev / Next Student arrows in header */}
                <div className="hidden sm:flex items-center bg-white/10 rounded-lg p-0.5 border border-white/15">
                  <button
                    type="button"
                    onClick={handlePrevStudent}
                    disabled={currentStudentIndex <= 0}
                    className="p-1.5 text-[#DDD5C4] hover:text-white disabled:opacity-30 cursor-pointer"
                    title="Previous Student"
                  >
                    <ChevronUp className="w-4 h-4 -rotate-90" />
                  </button>
                  <span className="text-[11px] font-mono font-bold px-2 text-[#DDD5C4]">
                    {currentStudentIndex >= 0 ? `${currentStudentIndex + 1} / ${filteredStudents.length}` : "—"}
                  </span>
                  <button
                    type="button"
                    onClick={handleNextStudent}
                    disabled={currentStudentIndex >= filteredStudents.length - 1}
                    className="p-1.5 text-[#DDD5C4] hover:text-white disabled:opacity-30 cursor-pointer"
                    title="Next Student"
                  >
                    <ChevronDown className="w-4 h-4 -rotate-90" />
                  </button>
                </div>

                <div className="flex items-center bg-white/10 p-1 rounded-xl border border-white/15">
                  <button
                    onClick={() => setModalViewTab("fill")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 ${modalViewTab === "fill" ? "bg-[#F3B833] text-[#18181B]" : "text-[#DDD5C4] hover:text-white"}`}
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Evaluation</span>
                  </button>
                  <button
                    onClick={() => setModalViewTab("document")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 ${modalViewTab === "document" ? "bg-[#F3B833] text-[#18181B]" : "text-[#DDD5C4] hover:text-white"}`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Profile View</span>
                  </button>
                </div>

                <button
                  onClick={() => setSelectedStudentId(null)}
                  className="p-1.5 text-[#DDD5C4] hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-6 overflow-y-auto flex-1 bg-[#FAF7F0] space-y-6">
              {modalLoading ? (
                <div className="py-20 text-center text-slate-500">
                  <div className="w-8 h-8 border-3 border-[#1c1c1c] border-t-transparent rounded-full animate-spin mx-auto mb-2"></div>
                  Loading profile...
                </div>
              ) : activeProfile ? (
                modalViewTab === "document" ? (
                  <Suspense fallback={<div className="py-12 text-center text-xs text-slate-500">Loading profile view...</div>}>
                    <TalabatProfileDocument data={activeProfile} showPrintButton={false} />
                  </Suspense>
                ) : (
                  <div className="space-y-6 max-w-4xl mx-auto">
                    {/* ════════════════════════════════════════════════════
                        SECTION 1: TALABAT YEARLY PROFILE (VISIBLE ABOVE)
                    ════════════════════════════════════════════════════ */}
                    <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
                      <div
                        onClick={() => setShowStudentDetailsAbove(!showStudentDetailsAbove)}
                        className="bg-gradient-to-r from-slate-100 to-amber-50/50 p-4 flex items-center justify-between cursor-pointer border-b border-slate-200 hover:bg-slate-100/80 transition-colors"
                      >
                        <div className="flex items-center gap-3">
                          <GraduationCap className="w-5 h-5 text-[#1c1c1c]" />
                          <div>
                            <span className="font-bold text-sm text-slate-900">
                              Talabat Filled Profile – 1447 H (Student Submission Details)
                            </span>
                            <span className="block text-xs text-slate-500">
                              Review personal, academic, and self-assessment information before assigning remarks.
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 text-xs font-bold text-slate-600">
                          <span>{showStudentDetailsAbove ? "Collapse" : "Expand View"}</span>
                          {showStudentDetailsAbove ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </div>
                      </div>

                      {showStudentDetailsAbove && (
                        <div className="p-5 space-y-4 text-xs bg-white">
                          {/* ── 3-Photo Identity Showcase (Student, Father, Mother) ── */}
                          <div className="bg-slate-50/80 border border-slate-200 rounded-xl p-3.5 space-y-3">
                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 pb-2 border-b border-slate-200">
                              <span className="font-bold text-xs text-slate-800 flex items-center gap-1.5">
                                <Camera className="w-4 h-4 text-[#1c1c1c]" />
                                Student &amp; Family Photos (صور الطالب والوالدين)
                              </span>
                              <span className="text-[11px] text-slate-500">
                                Click photo to zoom • Faculty can upload or replace photos directly
                              </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                              {/* 1. Student Card */}
                              <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col items-center text-center shadow-2xs">
                                <div className="flex items-center justify-between w-full mb-2">
                                  <span className="text-[11px] font-bold text-slate-800 flex items-center gap-1">
                                    <User className="w-3 h-3 text-[#1c1c1c]" /> Talib / Student
                                  </span>
                                  <span
                                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${activeProfile.studentPhotoUrl
                                      ? "bg-emerald-100 text-emerald-800"
                                      : "bg-slate-100 text-slate-500"
                                      }`}
                                  >
                                    {activeProfile.studentPhotoUrl ? "Uploaded" : "Missing"}
                                  </span>
                                </div>

                                <div
                                  className="w-24 h-32 rounded-lg overflow-hidden border border-slate-300 relative bg-slate-100 flex items-center justify-center cursor-pointer group shadow-2xs mb-2"
                                  onClick={() =>
                                    activeProfile.studentPhotoUrl &&
                                    setLightboxImg({
                                      url: normalizeImgSrc(activeProfile.studentPhotoUrl),
                                      title: `${activeProfile.name || "Student"} - Photo`,
                                    })
                                  }
                                >
                                  {activeProfile.studentPhotoUrl ? (
                                    <>
                                      <img
                                        src={normalizeImgSrc(activeProfile.studentPhotoUrl)}
                                        alt="Student"
                                        className="w-full h-full object-cover"
                                      />
                                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                                        <ZoomIn className="w-5 h-5" />
                                      </div>
                                    </>
                                  ) : (
                                    <div className="text-center p-2 text-slate-400">
                                      <User className="w-8 h-8 mx-auto mb-1 text-slate-300" />
                                      <span className="text-[10px] block">No Photo</span>
                                    </div>
                                  )}
                                </div>

                                <div className="text-[11px] font-bold text-slate-900 truncate w-full">
                                  {activeProfile.name || "—"}
                                </div>
                                <div className="text-[10px] text-slate-500 mb-2">
                                  ITS: {activeProfile.itsNo || "—"}
                                </div>

                                <label className="w-full py-1.5 px-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-semibold cursor-pointer border border-slate-200 transition-colors flex items-center justify-center gap-1">
                                  <Upload className="w-3 h-3 text-[#1c1c1c]" />
                                  {uploadingTeacherPhoto === "studentPhotoUrl"
                                    ? "Uploading..."
                                    : activeProfile.studentPhotoUrl
                                      ? "Change Photo"
                                      : "Upload Photo"}
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    disabled={uploadingTeacherPhoto === "studentPhotoUrl"}
                                    onChange={(e) => handleTeacherPhotoUpload(e, "studentPhotoUrl")}
                                  />
                                </label>
                              </div>

                              {/* 2. Father Card */}
                              <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col items-center text-center shadow-2xs">
                                <div className="flex items-center justify-between w-full mb-2">
                                  <span className="text-[11px] font-bold text-blue-900 flex items-center gap-1">
                                    👨 Father / الوالد
                                  </span>
                                  <span
                                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${activeProfile.fatherPhotoUrl
                                      ? "bg-emerald-100 text-emerald-800"
                                      : "bg-amber-100 text-amber-800"
                                      }`}
                                  >
                                    {activeProfile.fatherPhotoUrl ? "Uploaded" : "Missing"}
                                  </span>
                                </div>

                                <div
                                  className="w-24 h-32 rounded-lg overflow-hidden border border-slate-300 relative bg-slate-100 flex items-center justify-center cursor-pointer group shadow-2xs mb-2"
                                  onClick={() =>
                                    activeProfile.fatherPhotoUrl &&
                                    setLightboxImg({
                                      url: normalizeImgSrc(activeProfile.fatherPhotoUrl),
                                      title: `${activeProfile.fatherName || "Father"} - Photo`,
                                    })
                                  }
                                >
                                  {activeProfile.fatherPhotoUrl ? (
                                    <>
                                      <img
                                        src={normalizeImgSrc(activeProfile.fatherPhotoUrl)}
                                        alt="Father"
                                        className="w-full h-full object-cover"
                                      />
                                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                                        <ZoomIn className="w-5 h-5" />
                                      </div>
                                    </>
                                  ) : (
                                    <div className="text-center p-2 text-slate-400">
                                      <span className="text-3xl block mb-1">👨</span>
                                      <span className="text-[10px] block">No Photo</span>
                                    </div>
                                  )}
                                </div>

                                <div className="text-[11px] font-bold text-slate-900 truncate w-full">
                                  {activeProfile.fatherName || "—"}
                                </div>
                                <div className="text-[10px] text-slate-500 mb-2 truncate w-full">
                                  {activeProfile.fatherOccupation || "Business"}
                                </div>

                                <label className="w-full py-1.5 px-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-semibold cursor-pointer border border-slate-200 transition-colors flex items-center justify-center gap-1">
                                  <Upload className="w-3 h-3 text-[#1c1c1c]" />
                                  {uploadingTeacherPhoto === "fatherPhotoUrl"
                                    ? "Uploading..."
                                    : activeProfile.fatherPhotoUrl
                                      ? "Change Photo"
                                      : "Upload Photo"}
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    disabled={uploadingTeacherPhoto === "fatherPhotoUrl"}
                                    onChange={(e) => handleTeacherPhotoUpload(e, "fatherPhotoUrl")}
                                  />
                                </label>
                              </div>

                              {/* 3. Mother Card */}
                              <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col items-center text-center shadow-2xs">
                                <div className="flex items-center justify-between w-full mb-2">
                                  <span className="text-[11px] font-bold text-rose-900 flex items-center gap-1">
                                    👩 Mother / الوالدة
                                  </span>
                                  <span
                                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${activeProfile.motherPhotoUrl
                                      ? "bg-emerald-100 text-emerald-800"
                                      : "bg-amber-100 text-amber-800"
                                      }`}
                                  >
                                    {activeProfile.motherPhotoUrl ? "Uploaded" : "Missing"}
                                  </span>
                                </div>

                                <div
                                  className="w-24 h-32 rounded-lg overflow-hidden border border-slate-300 relative bg-slate-100 flex items-center justify-center cursor-pointer group shadow-2xs mb-2"
                                  onClick={() =>
                                    activeProfile.motherPhotoUrl &&
                                    setLightboxImg({
                                      url: normalizeImgSrc(activeProfile.motherPhotoUrl),
                                      title: `${activeProfile.motherName || "Mother"} - Photo`,
                                    })
                                  }
                                >
                                  {activeProfile.motherPhotoUrl ? (
                                    <>
                                      <img
                                        src={normalizeImgSrc(activeProfile.motherPhotoUrl)}
                                        alt="Mother"
                                        className="w-full h-full object-cover"
                                      />
                                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                                        <ZoomIn className="w-5 h-5" />
                                      </div>
                                    </>
                                  ) : (
                                    <div className="text-center p-2 text-slate-400">
                                      <span className="text-3xl block mb-1">👩</span>
                                      <span className="text-[10px] block">No Photo</span>
                                    </div>
                                  )}
                                </div>

                                <div className="text-[11px] font-bold text-slate-900 truncate w-full">
                                  {activeProfile.motherName || "—"}
                                </div>
                                <div className="text-[10px] text-slate-500 mb-2 truncate w-full">
                                  {activeProfile.motherOccupation || "Homemaker"}
                                </div>

                                <label className="w-full py-1.5 px-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-semibold cursor-pointer border border-slate-200 transition-colors flex items-center justify-center gap-1">
                                  <Upload className="w-3 h-3 text-[#1c1c1c]" />
                                  {uploadingTeacherPhoto === "motherPhotoUrl"
                                    ? "Uploading..."
                                    : activeProfile.motherPhotoUrl
                                      ? "Change Photo"
                                      : "Upload Photo"}
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    disabled={uploadingTeacherPhoto === "motherPhotoUrl"}
                                    onChange={(e) => handleTeacherPhotoUpload(e, "motherPhotoUrl")}
                                  />
                                </label>
                              </div>
                            </div>
                          </div>

                          {/* Academics & Self-Assessment Snippet */}
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                              <span className="font-bold text-slate-700 block mb-1">Academic Scores:</span>
                              <div className="text-[11px] space-y-0.5">
                                <div>1444 H: <b>{activeProfile.result1444 || "—"}</b></div>
                                <div>1445 H: <b>{activeProfile.result1445 || "—"}</b></div>
                                <div>1446 H: <b>{activeProfile.result1446 || "—"}</b></div>
                                <div>Hifz Year: <b>{activeProfile.hifzYear || "—"}</b> (Tabaqa: {activeProfile.hifzTabaqa || "—"})</div>
                              </div>
                            </div>

                            <div className="p-3 bg-emerald-50/50 rounded-xl border border-emerald-200">
                              <span className="font-bold text-emerald-900 block mb-1">Strengths:</span>
                              <ul className="list-disc pl-3 text-[11px] text-emerald-950 space-y-0.5">
                                {(activeProfile.strengths || []).filter(Boolean).map((s, idx) => (
                                  <li key={idx}>{s}</li>
                                ))}
                              </ul>
                            </div>

                            <div className="p-3 bg-rose-50/50 rounded-xl border border-rose-200">
                              <span className="font-bold text-rose-900 block mb-1">Weaknesses:</span>
                              <ul className="list-disc pl-3 text-[11px] text-rose-950 space-y-0.5">
                                {(activeProfile.weaknesses || []).filter(Boolean).map((w, idx) => (
                                  <li key={idx}>{w}</li>
                                ))}
                              </ul>
                            </div>
                          </div>

                          {/* About Myself */}
                          {activeProfile.aboutMyself && (
                            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs">
                              <span className="font-bold text-slate-700 block mb-0.5">About Myself:</span>
                              <p className="text-slate-800">{activeProfile.aboutMyself}</p>
                            </div>
                          )}

                          {/* Future Preference & Khidmat Araz */}
                          <div
                            className={`p-3 rounded-xl border-2 text-xs ${
                              activeProfile.khidmatPreference?.khidmat?.toLowerCase() === "yes"
                                ? "bg-emerald-50/70 border-emerald-300"
                                : activeProfile.khidmatPreference?.business?.toLowerCase() === "yes"
                                  ? "bg-indigo-50/70 border-indigo-300"
                                  : "bg-slate-50 border-slate-200"
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                              <span className="font-extrabold text-slate-900 uppercase tracking-wider text-[11px]">
                                ★ Future Preference &amp; Khidmat Araz
                              </span>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-700">
                                  Khidmat:{" "}
                                  <span
                                    className={`px-2 py-0.5 rounded font-extrabold ${
                                      activeProfile.khidmatPreference?.khidmat?.toLowerCase() === "yes"
                                        ? "bg-emerald-600 text-white"
                                        : activeProfile.khidmatPreference?.khidmat?.toLowerCase() === "no"
                                          ? "bg-rose-600 text-white"
                                          : "bg-slate-200 text-slate-600"
                                    }`}
                                  >
                                    {activeProfile.khidmatPreference?.khidmat?.toUpperCase() || "—"}
                                  </span>
                                </span>
                                <span className="font-bold text-slate-700">
                                  Business:{" "}
                                  <span
                                    className={`px-2 py-0.5 rounded font-extrabold ${
                                      activeProfile.khidmatPreference?.business?.toLowerCase() === "yes"
                                        ? "bg-indigo-600 text-white"
                                        : activeProfile.khidmatPreference?.business?.toLowerCase() === "no"
                                          ? "bg-slate-200 text-slate-800"
                                          : "bg-slate-200 text-slate-600"
                                    }`}
                                  >
                                    {activeProfile.khidmatPreference?.business?.toUpperCase() || "—"}
                                  </span>
                                </span>
                              </div>
                            </div>
                            <div className="text-slate-800">
                              <span className="font-bold text-slate-700">Other Preference: </span>
                              <span className="font-medium text-slate-950">
                                {activeProfile.khidmatPreference?.others || "—"}
                              </span>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* ════════════════════════════════════════════════════
                        SECTION 2: FACULTY DELEGATED REMARKS & EVALUATION
                    ════════════════════════════════════════════════════ */}
                    <div className="bg-white p-5 sm:p-7 rounded-2xl border border-slate-200 shadow-sm space-y-6">
                      <div className="border-b border-slate-100 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 text-xs font-bold text-[#1c1c1c] uppercase tracking-wider">
                            <Sparkles className="w-4 h-4 text-amber-500" />
                            Department Evaluation &amp; Remarks (1447 H)
                          </div>
                          <h4 className="text-lg font-bold text-slate-900 mt-1">
                            {accessibleTabs.find((t) => t.id === activeDepartmentTab)?.label || "Department Evaluation"}
                          </h4>
                          <p className="text-xs text-slate-500">
                            {accessibleTabs.find((t) => t.id === activeDepartmentTab)?.desc || "Fill student performance and conduct remarks for your assigned department."}
                          </p>
                        </div>

                        {accessibleTabs.length > 0 && (
                          <div className="text-xs text-slate-500 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200 shrink-0">
                            Assigned to: <strong className="text-slate-800">{accessibleTabs.length}</strong> {accessibleTabs.length === 1 ? "Department" : "Departments"}
                          </div>
                        )}
                      </div>

                      {feedbackMsg && (
                        <div className={`p-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 ${feedbackMsg.type === "success" ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-rose-50 text-rose-800 border border-rose-200"
                          }`}>
                          <CheckCircle2 className="w-4 h-4" />
                          <span>{feedbackMsg.text}</span>
                        </div>
                      )}

                      {(draftRestoredAt || draftSavedAt) && (
                        <div className="p-3 rounded-xl text-xs bg-amber-50 border border-amber-200 text-amber-900 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 font-medium">
                            <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            <span>
                              {draftRestoredAt && !hasUnsavedRemarksChanges()
                                ? "Draft restored"
                                : "Draft auto-saved locally"}
                              {draftSavedAt
                                ? ` (${new Date(draftSavedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })})`
                                : ""}
                              {" — your filled remarks are safe across refreshes."}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={handleDiscardDraft}
                            className="px-2.5 py-1 rounded-lg bg-white hover:bg-amber-100 border border-amber-300 text-amber-900 font-bold text-[11px] cursor-pointer"
                          >
                            Discard Draft
                          </button>
                        </div>
                      )}

                      {/* If no department is assigned to this teacher */}
                      {accessibleTabs.length === 0 ? (
                        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-8 text-center max-w-xl mx-auto my-6">
                          <Lock className="w-10 h-10 text-amber-600 mx-auto mb-3" />
                          <h4 className="font-bold text-amber-950 text-base">No Evaluation Departments Assigned</h4>
                          <p className="text-xs text-amber-800 mt-2 leading-relaxed">
                            Your faculty account does not have access to fill remarks for any specific department. Please contact administration to assign you as an incharge for your respective department (e.g., Tahfeez, Taleem, Masool, etc.).
                          </p>
                        </div>
                      ) : (
                        <>
                          {/* Granular Department Tab Navigation (if teacher has >1 tab) */}
                          {accessibleTabs.length > 1 && (
                            <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-slate-100">
                              {accessibleTabs.map((tab) => {
                                const Icon = tab.icon;
                                const isActive = activeDepartmentTab === tab.id;
                                return (
                                  <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setActiveDepartmentTab(tab.id)}
                                    className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${isActive
                                      ? "bg-slate-950 text-white shadow-md ring-2 ring-slate-950/20"
                                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                                      }`}
                                  >
                                    <Icon className={`w-3.5 h-3.5 ${isActive ? "text-amber-400" : "text-slate-500"}`} />
                                    <span>{tab.label}</span>
                                    <span className={`text-[11px] font-alkanz ${isActive ? "text-amber-300" : "text-slate-500"}`} dir="rtl">
                                      {tab.arLabel}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          {/* ── ACTIVE TAB CONTENT ── */}
                          <div className="space-y-4">
                            {/* TAB: RATINGS */}
                            {activeDepartmentTab === "ratings" && (
                              <div className="space-y-4">
                                <div className="p-4 bg-amber-50/60 border border-amber-200 rounded-2xl">
                                  <h5 className="font-bold text-xs uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                                    <Star className="w-4 h-4 text-amber-600" />
                                    General Evaluation Traits (1 to 5 Stars):
                                  </h5>
                                  <p className="text-[11px] text-amber-700 mt-0.5">
                                    Assess the student&apos;s overall demeanor, behaviour, discipline, dedication, and communication.
                                  </p>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                  {/* Behaviour */}
                                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                                    <div className="flex items-center justify-between">
                                      <span className="font-bold text-xs text-slate-900">Behaviour</span>
                                      <span className="text-xs font-extrabold px-1.5 py-0.5 bg-emerald-100 text-emerald-800 rounded">
                                        {behaviourRating} / 5
                                      </span>
                                    </div>
                                    <p className="text-[10px] text-slate-500 leading-tight">
                                      Cooperates with faculty and peers, maintains positive attitude.
                                    </p>
                                    <div className="flex items-center gap-1 pt-1">
                                      {[1, 2, 3, 4, 5].map((val) => (
                                        <button
                                          key={val}
                                          type="button"
                                          onClick={() => {
                                            setBehaviourRating(val);
                                            setRatingsTouched(true);
                                          }}
                                          className={`flex-1 py-1 rounded text-xs font-bold cursor-pointer ${behaviourRating === val ? "bg-emerald-700 text-white" : "bg-white border border-slate-300 text-slate-700 hover:bg-slate-100"
                                            }`}
                                        >
                                          {val}
                                        </button>
                                      ))}
                                    </div>
                                  </div>

                                  {/* Communication */}
                                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                                    <div className="flex items-center justify-between">
                                      <span className="font-bold text-xs text-slate-900">Communication</span>
                                      <span className="text-xs font-extrabold px-1.5 py-0.5 bg-emerald-100 text-emerald-800 rounded">
                                        {communicationRating} / 5
                                      </span>
                                    </div>
                                    <p className="text-[10px] text-slate-500 leading-tight">
                                      Conveys ideas effectively, polite conversations.
                                    </p>
                                    <div className="flex items-center gap-1 pt-1">
                                      {[1, 2, 3, 4, 5].map((val) => (
                                        <button
                                          key={val}
                                          type="button"
                                          onClick={() => {
                                            setCommunicationRating(val);
                                            setRatingsTouched(true);
                                          }}
                                          className={`flex-1 py-1 rounded text-xs font-bold cursor-pointer ${communicationRating === val ? "bg-emerald-700 text-white" : "bg-white border border-slate-300 text-slate-700 hover:bg-slate-100"
                                            }`}
                                        >
                                          {val}
                                        </button>
                                      ))}
                                    </div>
                                  </div>

                                  {/* Dedication */}
                                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                                    <div className="flex items-center justify-between">
                                      <span className="font-bold text-xs text-slate-900">Dedication</span>
                                      <span className="text-xs font-extrabold px-1.5 py-0.5 bg-emerald-100 text-emerald-800 rounded">
                                        {dedicationRating} / 5
                                      </span>
                                    </div>
                                    <p className="text-[10px] text-slate-500 leading-tight">
                                      Commitment to tasks, classes, and assigned responsibilities.
                                    </p>
                                    <div className="flex items-center gap-1 pt-1">
                                      {[1, 2, 3, 4, 5].map((val) => (
                                        <button
                                          key={val}
                                          type="button"
                                          onClick={() => {
                                            setDedicationRating(val);
                                            setRatingsTouched(true);
                                          }}
                                          className={`flex-1 py-1 rounded text-xs font-bold cursor-pointer ${dedicationRating === val ? "bg-emerald-700 text-white" : "bg-white border border-slate-300 text-slate-700 hover:bg-slate-100"
                                            }`}
                                        >
                                          {val}
                                        </button>
                                      ))}
                                    </div>
                                  </div>

                                  {/* Discipline */}
                                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                                    <div className="flex items-center justify-between">
                                      <span className="font-bold text-xs text-slate-900">Discipline</span>
                                      <span className="text-xs font-extrabold px-1.5 py-0.5 bg-emerald-100 text-emerald-800 rounded">
                                        {disciplineRating} / 5
                                      </span>
                                    </div>
                                    <p className="text-[10px] text-slate-500 leading-tight">
                                      Practices rules, etiquette, and punctuality.
                                    </p>
                                    <div className="flex items-center gap-1 pt-1">
                                      {[1, 2, 3, 4, 5].map((val) => (
                                        <button
                                          key={val}
                                          type="button"
                                          onClick={() => {
                                            setDisciplineRating(val);
                                            setRatingsTouched(true);
                                          }}
                                          className={`flex-1 py-1 rounded text-xs font-bold cursor-pointer ${disciplineRating === val ? "bg-emerald-700 text-white" : "bg-white border border-slate-300 text-slate-700 hover:bg-slate-100"
                                            }`}
                                        >
                                          {val}
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* TAB: MASOOL */}
                            {activeDepartmentTab === "masool" && (
                              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-bold text-slate-800">Class Masul Remarks</span>
                                  <span className="font-alkanz text-sm font-bold text-[#1c1c1c]" dir="rtl">المسؤول عن الدرجة</span>
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                  {["طالب ما بهتر معاشرة ني خوبي چھے", "برامج علمية ما ساهمة فعالة كيدي چھے", "مواظبة وأخلاق حسنة في كل الشؤون"].map((phrase) => (
                                    <button
                                      key={phrase}
                                      type="button"
                                      onClick={() => setRemarksMasool((prev) => (prev ? `${prev} ${phrase}` : phrase))}
                                      className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg text-xs font-alkanz text-slate-700 cursor-pointer"
                                      dir="rtl"
                                    >
                                      + {phrase}
                                    </button>
                                  ))}
                                </div>
                                <textarea
                                  rows={4}
                                  dir="auto"
                                  value={remarksMasool}
                                  onChange={(e) => setRemarksMasool(e.target.value)}
                                  placeholder="طالب ما بهتر معاشرة ني خوبي چھے، برامج علمية ما ساهمة فعالة كيدي چھے..."
                                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm leading-relaxed font-alkanz focus:ring-2 focus:ring-[#1c1c1c] focus:outline-none"
                                />
                              </div>
                            )}

                            {/* TAB: TAHFEEZ */}
                            {activeDepartmentTab === "tahfeez" && (
                              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-bold text-slate-800">Tahfeez Department Remarks</span>
                                  <span className="font-alkanz text-sm font-bold text-[#1c1c1c]" dir="rtl">عن التحفيظ</span>
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                  {["حلقة ما برابر دهيان سي پرھے چھے", "حفظ القرآن الكريم ما مخلصانه ڪوشش چھے", "تلاوة حسنة وتجويد ممتاز", "مواظبة على حصص التحفيظ"].map((phrase) => (
                                    <button
                                      key={phrase}
                                      type="button"
                                      onClick={() => setRemarksTahfeez((prev) => (prev ? `${prev} ${phrase}` : phrase))}
                                      className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg text-xs font-alkanz text-slate-700 cursor-pointer"
                                      dir="rtl"
                                    >
                                      + {phrase}
                                    </button>
                                  ))}
                                </div>
                                <textarea
                                  rows={4}
                                  dir="auto"
                                  value={remarksTahfeez}
                                  onChange={(e) => setRemarksTahfeez(e.target.value)}
                                  placeholder="He has good character and makes sincere efforts for Tahfeez-ul-Qur'an..."
                                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm leading-relaxed font-alkanz focus:ring-2 focus:ring-[#1c1c1c] focus:outline-none"
                                />
                              </div>
                            )}

                            {/* TAB: TALEEM */}
                            {activeDepartmentTab === "taleem" && (
                              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-bold text-slate-800">Academic Progress &amp; Ta&apos;leem</span>
                                  <span className="font-alkanz text-sm font-bold text-[#1c1c1c]" dir="rtl">عن التعليم</span>
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                  {["طالب علم نو تعليمي مستوى ممتاز چھے", "حلقة ما فعال اور مجتهد چھے", "درجات ممتازة في المواد العلمية", "استيعاب سريع واجتهاد دائم"].map((phrase) => (
                                    <button
                                      key={phrase}
                                      type="button"
                                      onClick={() => setRemarksTaleem((prev) => (prev ? `${prev} ${phrase}` : phrase))}
                                      className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg text-xs font-alkanz text-slate-700 cursor-pointer"
                                      dir="rtl"
                                    >
                                      + {phrase}
                                    </button>
                                  ))}
                                </div>
                                <textarea
                                  rows={4}
                                  dir="auto"
                                  value={remarksTaleem}
                                  onChange={(e) => setRemarksTaleem(e.target.value)}
                                  placeholder="طالب علم نو تعليمي مستوى ممتاز چھے، حلقة ما برابر دهيان سي پرھے چھے..."
                                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm leading-relaxed font-alkanz focus:ring-2 focus:ring-[#1c1c1c] focus:outline-none"
                                />
                              </div>
                            )}

                            {/* TAB: TADEEB */}
                            {activeDepartmentTab === "tadeeb" && (
                              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-bold text-slate-800">Ta&apos;deeb &amp; Akhlaaq</span>
                                  <span className="font-alkanz text-sm font-bold text-[#1c1c1c]" dir="rtl">عن التأديب والرياضة والمنازل البرهانية</span>
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                  {["حسن الأخلاق والأدب مع الأساتذة والزملاء", "focused person in every aspects and always follow norms", "ملتزم بآداب وسنن المنازل البرهانية"].map((phrase) => (
                                    <button
                                      key={phrase}
                                      type="button"
                                      onClick={() => setRemarksTadeeb((prev) => (prev ? `${prev} ${phrase}` : phrase))}
                                      className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg text-xs font-alkanz text-slate-700 cursor-pointer"
                                      dir="rtl"
                                    >
                                      + {phrase}
                                    </button>
                                  ))}
                                </div>
                                <textarea
                                  rows={4}
                                  dir="auto"
                                  value={remarksTadeeb}
                                  onChange={(e) => setRemarksTadeeb(e.target.value)}
                                  placeholder="focused person in every aspects and always follow norms."
                                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm leading-relaxed font-alkanz focus:ring-2 focus:ring-[#1c1c1c] focus:outline-none"
                                />
                              </div>
                            )}

                            {/* TAB: TANZEEM */}
                            {activeDepartmentTab === "tanzeem" && (
                              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-bold text-slate-800">Tanzeem &amp; Punctuality</span>
                                  <span className="font-alkanz text-sm font-bold text-[#1c1c1c]" dir="rtl">عن التنظيم</span>
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                  {["تلاوة الدعاء ، حلقة انے تمام برامج ما مواظبة سي حاضر تھائي چھے", "حضور منتظم وانضباط ممتاز في الوقت"].map((phrase) => (
                                    <button
                                      key={phrase}
                                      type="button"
                                      onClick={() => setRemarksTanzeem((prev) => (prev ? `${prev} ${phrase}` : phrase))}
                                      className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg text-xs font-alkanz text-slate-700 cursor-pointer"
                                      dir="rtl"
                                    >
                                      + {phrase}
                                    </button>
                                  ))}
                                </div>
                                <textarea
                                  rows={4}
                                  dir="auto"
                                  value={remarksTanzeem}
                                  onChange={(e) => setRemarksTanzeem(e.target.value)}
                                  placeholder="تلاوة الدعاء ، حلقة انے تمام برامج ما مواظبة سي حاضر تھائي چھے..."
                                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm leading-relaxed font-alkanz focus:ring-2 focus:ring-[#1c1c1c] focus:outline-none"
                                />
                              </div>
                            )}

                            {/* TAB: SPORTS */}
                            {activeDepartmentTab === "sports" && (
                              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-bold text-slate-800">Sports &amp; Athletics Activities</span>
                                  <span className="font-alkanz text-sm font-bold text-[#1c1c1c]" dir="rtl">عن خيمة الرياضة</span>
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                  {["The student participates actively in sports and physical training.", "مشارك نشط في كافة الأنشطة الرياضية", "The student has not participated in sports activities during this academic year."].map((phrase) => (
                                    <button
                                      key={phrase}
                                      type="button"
                                      onClick={() => setRemarksSports((prev) => (prev ? `${prev} ${phrase}` : phrase))}
                                      className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg text-xs text-slate-700 cursor-pointer"
                                    >
                                      + {phrase}
                                    </button>
                                  ))}
                                </div>
                                <textarea
                                  rows={4}
                                  dir="auto"
                                  value={remarksSports}
                                  onChange={(e) => setRemarksSports(e.target.value)}
                                  placeholder="Active participation in athletics, football, and physical fitness..."
                                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm leading-relaxed font-alkanz focus:ring-2 focus:ring-[#1c1c1c] focus:outline-none"
                                />
                              </div>
                            )}

                            {/* TAB: MAKTABAT */}
                            {activeDepartmentTab === "maktabat" && (
                              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-bold text-slate-800">Maktabat &amp; Library Utilization</span>
                                  <span className="font-alkanz text-sm font-bold text-[#1c1c1c]" dir="rtl">المكتبة</span>
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                  {["The student demonstrated consistent library usage and regular reading habits.", "Issued multiple academic and reference books during the year.", "مستفيد منتظم من المكتبة وقراءة الكتب العلمية"].map((phrase) => (
                                    <button
                                      key={phrase}
                                      type="button"
                                      onClick={() => setRemarksMaktabat((prev) => (prev ? `${prev} ${phrase}` : phrase))}
                                      className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg text-xs text-slate-700 cursor-pointer"
                                    >
                                      + {phrase}
                                    </button>
                                  ))}
                                </div>
                                <textarea
                                  rows={4}
                                  dir="auto"
                                  value={remarksMaktabat}
                                  onChange={(e) => setRemarksMaktabat(e.target.value)}
                                  placeholder="The student had issued books from the Maktabat and demonstrated consistent library usage..."
                                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm leading-relaxed font-alkanz focus:ring-2 focus:ring-[#1c1c1c] focus:outline-none"
                                />
                              </div>
                            )}

                            {/* TAB: SKILLS */}
                            {activeDepartmentTab === "skills" && (
                              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-bold text-slate-800">Art, IT &amp; Special Skills</span>
                                  <span className="font-alkanz text-sm font-bold text-[#1c1c1c]" dir="rtl">عن الفن والمهارة</span>
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                  {["IT Skills, Computer Hardware", "Graphic Design & Coding Skills", "خط عربي وفنون جميلة", "Public Speaking and Debating"].map((phrase) => (
                                    <button
                                      key={phrase}
                                      type="button"
                                      onClick={() => setRemarksSkills((prev) => (prev ? `${prev}, ${phrase}` : phrase))}
                                      className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg text-xs text-slate-700 cursor-pointer"
                                    >
                                      + {phrase}
                                    </button>
                                  ))}
                                </div>
                                <textarea
                                  rows={3}
                                  dir="auto"
                                  value={remarksSkills}
                                  onChange={(e) => setRemarksSkills(e.target.value)}
                                  placeholder="IT Skills, Coding, Calligraphy, Public Speaking..."
                                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm leading-relaxed font-alkanz focus:ring-2 focus:ring-[#1c1c1c] focus:outline-none"
                                />
                              </div>
                            )}

                            {/* TAB: OTHER EXAMS */}
                            {activeDepartmentTab === "otherExams" && (
                              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-bold text-slate-800">External Board Exams</span>
                                  <span className="font-alkanz text-sm font-bold text-[#1c1c1c]" dir="rtl">عن الامتحانات الأخرى</span>
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                  {["10th done from Board, 12th pursuing", "Appeared for external exams with good score", "10th done, 12th not done"].map((phrase) => (
                                    <button
                                      key={phrase}
                                      type="button"
                                      onClick={() => setRemarksOtherExams(phrase)}
                                      className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg text-xs text-slate-700 cursor-pointer"
                                    >
                                      {phrase}
                                    </button>
                                  ))}
                                </div>
                                <input
                                  type="text"
                                  dir="auto"
                                  value={remarksOtherExams}
                                  onChange={(e) => setRemarksOtherExams(e.target.value)}
                                  placeholder="10th done from MP Board, 12th pursuing..."
                                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-alkanz focus:ring-2 focus:ring-[#1c1c1c] focus:outline-none"
                                />
                              </div>
                            )}
                          </div>

                          {/* ── STICKY BOTTOM ACTION BAR (Save & Next Student) ── */}
                          <div className="sticky bottom-0 bg-white/95 backdrop-blur-md border-t border-slate-200 p-4 -mx-5 sm:-mx-7 -mb-5 sm:-mb-7 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-lg z-20">
                            {/* Left: Student Carousel Nav */}
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={handlePrevStudent}
                                disabled={currentStudentIndex <= 0}
                                className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors flex items-center gap-1.5 ${currentStudentIndex <= 0
                                  ? "border-slate-200 text-slate-400 cursor-not-allowed bg-slate-50"
                                  : "border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer"
                                  }`}
                              >
                                <span>← Prev Student</span>
                              </button>
                              <span className="text-xs font-semibold text-slate-600 px-1 font-mono">
                                {currentStudentIndex >= 0 ? `${currentStudentIndex + 1} of ${filteredStudents.length}` : "—"}
                              </span>
                              <button
                                type="button"
                                onClick={handleNextStudent}
                                disabled={currentStudentIndex >= filteredStudents.length - 1}
                                className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors flex items-center gap-1.5 ${currentStudentIndex >= filteredStudents.length - 1
                                  ? "border-slate-200 text-slate-400 cursor-not-allowed bg-slate-50"
                                  : "border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer"
                                  }`}
                              >
                                <span>Next Student →</span>
                              </button>
                            </div>

                            {/* Right: Save & Quick Actions */}
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  if (!confirmDiscardUnsaved()) return;
                                  setSelectedStudentId(null);
                                }}
                                className="px-3.5 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                              >
                                Close
                              </button>

                              <button
                                type="button"
                                onClick={() => handleSaveRemarks(false, true)}
                                disabled={savingRemarks || (!permissions.canEditRemarks && !(permissions.assignedTabs && permissions.assignedTabs.length > 0))}
                                className="px-3.5 py-2 bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 font-bold rounded-xl text-xs transition-colors cursor-pointer disabled:opacity-60"
                                title="Save current filled remarks as a draft on the server"
                              >
                                {savingRemarks ? "Saving..." : "Save Draft"}
                              </button>

                              <button
                                type="button"
                                onClick={() => handleSaveRemarks(false)}
                                disabled={savingRemarks || (!permissions.canEditRemarks && !(permissions.assignedTabs && permissions.assignedTabs.length > 0))}
                                className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer disabled:opacity-60 shadow-xs"
                              >
                                {savingRemarks ? "Saving..." : "Save Tab"}
                              </button>

                              <button
                                type="button"
                                onClick={() => handleSaveRemarks(true)}
                                disabled={savingRemarks || (!permissions.canEditRemarks && !(permissions.assignedTabs && permissions.assignedTabs.length > 0))}
                                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#F3B833] hover:bg-[#C59B27] active:scale-95 text-[#18181B] font-extrabold rounded-xl text-xs shadow-md transition-all cursor-pointer disabled:opacity-60"
                                title="Save current remarks and immediately jump to the next student"
                              >
                                <Send className="w-3.5 h-3.5" />
                                <span>Save &amp; Next Student</span>
                              </button>
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                )
              ) : null}
            </div>
          </div>
        </div>
      )}

      {/* ── IMAGE ZOOM / LIGHTBOX PREVIEW MODAL ── */}
      {lightboxImg && (
        <div
          className="fixed inset-0 z-60 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 cursor-pointer"
          onClick={() => setLightboxImg(null)}
        >
          <div
            className="relative max-w-lg w-full bg-white rounded-2xl overflow-hidden shadow-2xl p-2 cursor-default"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-3 border-b border-slate-100">
              <h4 className="font-bold text-sm text-slate-800 truncate pr-2">{lightboxImg.title}</h4>
              <button
                onClick={() => setLightboxImg(null)}
                className="p-1 text-slate-400 hover:text-slate-800 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-3 flex items-center justify-center bg-slate-50 rounded-xl max-h-[70vh] overflow-hidden">
              <img
                src={normalizeImgSrc(lightboxImg.url)}
                alt={lightboxImg.title}
                className="max-h-[66vh] max-w-full object-contain rounded-lg shadow-sm"
              />
            </div>
          </div>
        </div>
      )}
      {/* ── MANAGEMENT MODALS (for Yearly Profile Managers) ── */}
      {permissions.canManage && (
        <>
          <TabDelegationModal
            isOpen={showDelegationModal}
            onClose={() => setShowDelegationModal(false)}
            onSaved={() => fetchList(true)}
          />
          <ReminderModal
            isOpen={showReminderModal}
            onClose={() => setShowReminderModal(false)}
          />
        </>
      )}
      </div>
    </div>
  );
}
