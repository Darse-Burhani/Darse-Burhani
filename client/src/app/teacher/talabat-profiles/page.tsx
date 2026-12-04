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
} from "lucide-react";
import type { TalabatProfileData } from "@/components/talabat/TalabatProfileDocument";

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
  updatedAt?: string | null;
}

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
  { id: "counselling", label: "Counselling & Career", arLabel: "الإرشاد والتوجيه", icon: HeartHandshake, desc: "Confidential guidance, career trajectory and counselling" },
  { id: "ratings", label: "5-Star Ratings", arLabel: "التقييم العام", icon: Star, desc: "Behaviour, Communication, Dedication, Discipline" },
];

export default function TeacherTalabatProfilesPage() {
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

  // 10 Granular Category Remarks
  const [remarksMasool, setRemarksMasool] = useState<string>("");
  const [remarksTahfeez, setRemarksTahfeez] = useState<string>("");
  const [remarksTaleem, setRemarksTaleem] = useState<string>("");
  const [remarksTadeeb, setRemarksTadeeb] = useState<string>("");
  const [remarksTanzeem, setRemarksTanzeem] = useState<string>("");
  const [remarksSports, setRemarksSports] = useState<string>("");
  const [remarksMaktabat, setRemarksMaktabat] = useState<string>("");
  const [remarksSkills, setRemarksSkills] = useState<string>("");
  const [remarksOtherExams, setRemarksOtherExams] = useState<string>("");
  const [remarksCounselling, setRemarksCounselling] = useState<string>("");
  const [counsellingNotes, setCounsellingNotes] = useState<string>("");

  const [savingRemarks, setSavingRemarks] = useState(false);
  const [savingCounsellor, setSavingCounsellor] = useState(false);
  const [modalViewTab, setModalViewTab] = useState<"fill" | "counsellor" | "document">("fill");
  const [showStudentDetailsAbove, setShowStudentDetailsAbove] = useState(true);
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Dynamic Faculty Permissions & Tab Access
  const [permissions, setPermissions] = useState<{
    canEditRemarks: boolean;
    canViewCounsellor: boolean;
    canEditCounsellor: boolean;
    assignedTabs?: string[];
    isAllTabs?: boolean;
  }>({ canEditRemarks: false, canViewCounsellor: false, canEditCounsellor: false, assignedTabs: [], isAllTabs: false });

  // Tab navigation inside evaluation modal
  const [activeDepartmentTab, setActiveDepartmentTab] = useState<string>("");
  const [masoolSections, setMasoolSections] = useState<string[]>([]);
  const [sectionFilter, setSectionFilter] = useState<string>("ALL");
  const [pendingMyDeptOnly, setPendingMyDeptOnly] = useState<boolean>(false);
  const [initialRemarksSnapshot, setInitialRemarksSnapshot] = useState<string>("");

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
          if (
            !silent &&
            data.masoolSections.length === 1 &&
            Array.isArray(data.permissions?.assignedTabs) &&
            data.permissions.assignedTabs.length === 1 &&
            data.permissions.assignedTabs[0] === "masool"
          ) {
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
    }, 45000);
    return () => clearInterval(interval);
  }, [fetchList]);

  const openStudentModal = async (studentId: string, defaultTab: "fill" | "counsellor" | "document" = "fill") => {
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
        };
        setActiveProfile(p);
        setReviewerName(data.reviewerName || null);
        if (data.permissions) {
          setPermissions(data.permissions);
        }
        setBehaviourRating(p.behaviourRating || 5);
        setCommunicationRating(p.communicationRating || 5);
        setDedicationRating(p.dedicationRating || 5);
        setDisciplineRating(p.disciplineRating || 5);

        setRemarksMasool(p.remarksMasool || p.masoolRemarks || "");
        setRemarksTahfeez(p.remarksTahfeez || "");
        setRemarksTaleem(p.remarksTaleem || "");
        setRemarksTadeeb(p.remarksTadeeb || "");
        setRemarksTanzeem(p.remarksTanzeem || "");
        setRemarksSports(p.remarksSports || "");
        setRemarksMaktabat(p.remarksMaktabat || "");
        setRemarksSkills(p.remarksSkills || "");
        setRemarksOtherExams(p.remarksOtherExams || "");
        setRemarksCounselling(p.remarksCounselling || "");
        setCounsellingNotes(p.counsellingNotes || "");

        setInitialRemarksSnapshot(
          JSON.stringify({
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
            remarksCounselling: p.remarksCounselling || "",
            counsellingNotes: p.counsellingNotes || "",
          })
        );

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

  const handleSaveCounsellorRemarks = async () => {
    if (!selectedStudentId) return;
    try {
      setSavingCounsellor(true);
      setFeedbackMsg(null);
      const res = await fetch(`/api/talabat-profile/remarks/${selectedStudentId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          remarksCounselling,
          counsellingNotes,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setFeedbackMsg({ type: "success", text: "Counsellor remarks and guidance saved & synced successfully!" });
        if (activeProfile) {
          setActiveProfile({
            ...activeProfile,
            remarksCounselling,
            counsellingNotes,
            status: "REVIEWED",
          });
        }
        fetchList(true);
      } else {
        setFeedbackMsg({ type: "error", text: data.error || "Failed to save counsellor remarks" });
      }
    } catch (err: any) {
      setFeedbackMsg({ type: "error", text: err.message || "Network error while saving counsellor remarks" });
    } finally {
      setSavingCounsellor(false);
    }
  };

  const handleSaveRemarks = async (advanceNext: boolean = false) => {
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
      const payload: Record<string, any> = {};
      if (isAll || allowed.has("ratings")) {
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
      if (isAll || allowed.has("counselling")) {
        payload.remarksCounselling = remarksCounselling;
        payload.counsellingNotes = counsellingNotes;
      }

      const res = await fetch(`/api/talabat-profile/remarks/${selectedStudentId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.success) {
        setFeedbackMsg({ type: "success", text: "Remarks and ratings saved successfully!" });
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
            remarksCounselling,
            counsellingNotes,
          })
        );
        if (activeProfile) {
          setActiveProfile({
            ...activeProfile,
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
            remarksCounselling,
            counsellingNotes,
            masoolRemarks: remarksMasool,
            status: "REVIEWED",
          });
        }
        // Real-time optimistic update of students list and live numbers
        setStudents((prev) =>
          prev.map((s) => {
            if (s.studentId === selectedStudentId) {
              return {
                ...s,
                status: "REVIEWED",
                ratings: {
                  behaviour: behaviourRating,
                  communication: communicationRating,
                  dedication: dedicationRating,
                  discipline: disciplineRating,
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
      remarksCounselling,
      counsellingNotes,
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
    remarksCounselling,
    counsellingNotes,
  ]);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedRemarksChanges()) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [hasUnsavedRemarksChanges]);

  const confirmDiscardUnsaved = () => {
    if (!hasUnsavedRemarksChanges()) return true;
    return window.confirm("You have unsaved remarks changes for this student. Discard and continue?");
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

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      {/* ── Page Header Banner ── */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-gradient-to-r from-[#1c1c1c] via-[#1c1c1c] to-[#0d0d0d] border border-emerald-700/40 text-white p-6 rounded-3xl shadow-xl relative overflow-hidden border border-white/10">
        <div className="relative z-10 flex items-center gap-4">
          <div className="w-16 h-16 bg-white/10 rounded-2xl flex items-center justify-center border border-white/20 backdrop-blur-md shrink-0 shadow-inner">
            <GraduationCap className="w-9 h-9 text-amber-300" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-black uppercase tracking-wider bg-amber-400 text-slate-950 px-2.5 py-0.5 rounded-full shadow-xs">
                Yearly Profile Faculty Evaluation (1447 H)
              </span>
              <span className="text-xs text-white/90 font-alkanz font-medium">Yearly Profile – توجيه الطالب (1447 H)</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-1.5 flex items-center gap-2">
              Masul &amp; Faculty Remarks Portal
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl mt-0.5">
              Live evaluative dashboard for Darajah 4 talabat: real-time submission tracking, verified parent photos, trait ratings (1–5), and 10-department Arabic/English marks.
            </p>
          </div>
        </div>

        {/* Live Status & Fast Action Strip */}
        <div className="relative z-10 flex flex-col sm:items-end gap-2 shrink-0">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/15 border border-white/20 text-xs text-white backdrop-blur-sm">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <span className="font-semibold">Live Realtime Sync Active</span>
            <span className="text-white/60">•</span>
            <span className="text-white/80 font-mono text-[11px]">
              {lastSyncedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
            </span>
          </div>

          <button
            onClick={() => fetchList(true)}
            disabled={refreshing || loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white/15 hover:bg-white/25 active:scale-95 text-white rounded-xl text-xs font-semibold border border-white/20 transition-all cursor-pointer backdrop-blur-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-amber-300" : ""}`} />
            <span>{refreshing ? "Syncing..." : "Sync Realtime Data"}</span>
          </button>
        </div>

        {/* Decorative Fatimi Gold Hairline */}
        <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-[#d4af37] to-transparent opacity-80" />
      </div>

      {/* ── Realtime KPI Stats Overview (6 Responsive Cards) ── */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3.5 mb-6">
        {/* Card 1: Total Talabat */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs hover:shadow-md transition-shadow flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Total Cohort</span>
            <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
              <GraduationCap className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight font-mono">
              {stats.total}
            </div>
            <div className="text-[11px] font-semibold text-slate-500 mt-0.5">
              Grade 4 Talabat
            </div>
          </div>
        </div>

        {/* Card 2: Submitted (Awaiting Faculty) */}
        <div className="bg-white p-4 rounded-2xl border border-emerald-200 shadow-xs hover:shadow-md transition-shadow flex flex-col justify-between relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">Submitted</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-2xl sm:text-3xl font-black text-emerald-700 tracking-tight font-mono">
              {stats.submitted}
            </div>
            <div className="text-[11px] font-semibold text-emerald-600 mt-0.5 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              Awaiting Remarks
            </div>
          </div>
        </div>

        {/* Card 3: Reviewed Complete */}
        <div className="bg-white p-4 rounded-2xl border border-blue-200 shadow-xs hover:shadow-md transition-shadow flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-blue-800">Reviewed</span>
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-2xl sm:text-3xl font-black text-blue-700 tracking-tight font-mono">
              {stats.reviewed}
            </div>
            <div className="text-[11px] font-semibold text-blue-600 mt-0.5">
              {stats.reviewPercent}% Cohort Complete
            </div>
          </div>
        </div>

        {/* Card 4: Draft / Pending */}
        <div className="bg-white p-4 rounded-2xl border border-amber-200 shadow-xs hover:shadow-md transition-shadow flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-800">Draft / Pending</span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
              <Edit3 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-2xl sm:text-3xl font-black text-amber-700 tracking-tight font-mono">
              {stats.pending}
            </div>
            <div className="text-[11px] font-semibold text-amber-600 mt-0.5">
              Awaiting Student Save
            </div>
          </div>
        </div>

        {/* Card 5: Parents Photos Verified */}
        <div className="bg-white p-4 rounded-2xl border border-rose-200 shadow-xs hover:shadow-md transition-shadow flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-rose-800">Family Photos</span>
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

        {/* Card 6: Cohort Trait Score */}
        <div className="bg-white p-4 rounded-2xl border border-indigo-200 shadow-xs hover:shadow-md transition-shadow flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-indigo-800">Trait Average</span>
            <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
              <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-2xl sm:text-3xl font-black text-indigo-900 tracking-tight font-mono flex items-center gap-1">
              <span>{stats.overallAvg > 0 ? stats.overallAvg : "—"}</span>
              <span className="text-xs font-bold text-slate-400">/ 5.0</span>
            </div>
            <div className="text-[11px] font-semibold text-indigo-600 mt-0.5">
              {stats.reviewed > 0 ? `Across ${stats.reviewed} Reviewed` : "Pending Reviews"}
            </div>
          </div>
        </div>
      </div>

      {/* ── Dynamic Faculty Progress & Quick-Jump Strip ── */}
      {!loading && filteredStudents.length > 0 && (
        <div className="mb-5 p-3.5 sm:px-5 bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <div className="text-xs font-extrabold text-slate-800 shrink-0">
              Your Progress:
              <span className="ml-1.5 font-mono text-emerald-700">
                {myDeptCompletedCount} / {filteredStudents.length}
              </span>
            </div>
            <div className="flex-1 max-w-xs h-2 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
              <div
                className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                style={{
                  width: `${filteredStudents.length > 0 ? Math.round((myDeptCompletedCount / filteredStudents.length) * 100) : 0}%`,
                }}
              />
            </div>
            <span className="text-[11px] font-semibold text-slate-500 hidden md:inline">
              {filteredStudents.length - myDeptCompletedCount} remaining in current view
            </span>
          </div>

          {nextPendingStudent && (
            <button
              type="button"
              onClick={() => openStudentModal(nextPendingStudent.studentId, "fill")}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer shrink-0"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Jump to Next Pending: {nextPendingStudent.name.split(" ")[0]} →</span>
            </button>
          )}
        </div>
      )}

      {/* ── Faculty Traits Live Metric Pill Strip ── */}
      {stats.reviewed > 0 && (
        <div className="mb-6 bg-slate-900 text-white rounded-2xl p-4 shadow-sm border border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-amber-400" />
            <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
              Live Evaluated Trait Ratings (1–5 Scale):
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 w-full sm:w-auto">
            <div className="bg-white/10 px-3 py-1.5 rounded-xl flex items-center justify-between gap-2 border border-white/10">
              <span className="text-xs text-slate-300">Discipline</span>
              <span className="font-mono font-bold text-amber-300 text-xs">★ {stats.avgDiscipline}</span>
            </div>
            <div className="bg-white/10 px-3 py-1.5 rounded-xl flex items-center justify-between gap-2 border border-white/10">
              <span className="text-xs text-slate-300">Dedication</span>
              <span className="font-mono font-bold text-amber-300 text-xs">★ {stats.avgDedication}</span>
            </div>
            <div className="bg-white/10 px-3 py-1.5 rounded-xl flex items-center justify-between gap-2 border border-white/10">
              <span className="text-xs text-slate-300">Behaviour</span>
              <span className="font-mono font-bold text-amber-300 text-xs">★ {stats.avgBehaviour}</span>
            </div>
            <div className="bg-white/10 px-3 py-1.5 rounded-xl flex items-center justify-between gap-2 border border-white/10">
              <span className="text-xs text-slate-300">Communication</span>
              <span className="font-mono font-bold text-amber-300 text-xs">★ {stats.avgCommunication}</span>
            </div>
          </div>
        </div>
      )}

      {/* ── Search & Filter Controls ── */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs mb-6 flex flex-col sm:flex-row gap-4 justify-between items-center">
        <div className="relative w-full sm:w-96">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            placeholder="Search by Student Name, ITS, ID, Father, or Mother..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-[#1c1c1c] focus:outline-none shadow-xs transition-all"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 text-xs"
            >
              Clear
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
          <div className="flex items-center gap-1 mr-2 pr-2 border-r border-slate-200">
            {[
              { key: "ALL", label: "All Sections" },
              { key: "A", label: "4 A · Rabea Alif" },
              { key: "B", label: "4 B · Rabea Ba" },
            ].map((sec) => {
              const isMasoolSec = masoolSections.includes(sec.key);
              return (
                <button
                  key={sec.key}
                  onClick={() => setSectionFilter(sec.key)}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 flex items-center gap-1 ${sectionFilter === sec.key
                    ? "bg-amber-500 text-slate-950 shadow-xs"
                    : "bg-amber-50 text-amber-900 hover:bg-amber-100 border border-amber-200"
                    }`}
                >
                  <span>{sec.label}</span>
                  {isMasoolSec && (
                    <span className="text-[9px] px-1 py-0.2 rounded bg-slate-900 text-amber-300 font-extrabold">
                      My Class
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <button
            onClick={() => setPendingMyDeptOnly((prev) => !prev)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 flex items-center gap-1.5 mr-1 ${pendingMyDeptOnly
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

          <span className="text-xs font-semibold text-slate-500 flex items-center gap-1 shrink-0 mr-1">
            <Filter className="w-3.5 h-3.5" /> Filter:
          </span>
          {[
            { key: "ALL", label: "All", count: stats.total },
            { key: "SUBMITTED", label: "Submitted", count: stats.submitted },
            { key: "REVIEWED", label: "Reviewed", count: stats.reviewed },
            { key: "PENDING", label: "Pending", count: stats.pending },
            { key: "MISSING_PARENT_PHOTOS", label: "Missing Parent Photos", count: stats.missingPhotos },
            { key: "PHOTOS_COMPLETE", label: "Complete Photos", count: stats.bothParents },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setStatusFilter(tab.key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 flex items-center gap-1.5 ${statusFilter === tab.key
                ? "bg-[#1c1c1c] text-white shadow-xs"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${statusFilter === tab.key ? "bg-white/20 text-white" : "bg-slate-200 text-slate-700"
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
        <div className="mb-5 p-3.5 sm:px-5 bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <div className="text-xs font-extrabold text-slate-800 shrink-0">
              Your Progress:
              <span className="ml-1.5 font-mono text-emerald-700">
                {myDeptCompletedCount} / {filteredStudents.length}
              </span>
            </div>
            <div className="flex-1 max-w-xs h-2 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
              <div
                className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                style={{
                  width: `${filteredStudents.length > 0 ? Math.round((myDeptCompletedCount / filteredStudents.length) * 100) : 0}%`,
                }}
              />
            </div>
            <span className="text-[11px] font-semibold text-slate-500 hidden md:inline">
              {filteredStudents.length - myDeptCompletedCount} remaining in current view
            </span>
          </div>

          {nextPendingStudent && (
            <button
              type="button"
              onClick={() => openStudentModal(nextPendingStudent.studentId, "fill")}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer shrink-0"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Jump to Next Pending: {nextPendingStudent.name.split(" ")[0]} →</span>
            </button>
          )}
        </div>
      )}

      {/* ── Bulk Action Banner (when students are selected) ── */}
      {selectedStudentIds.size > 0 && (
        <div className="mb-4 p-4 bg-gradient-to-r from-slate-950 via-[#1c1c1c] to-slate-900 border border-amber-500/40 text-white rounded-2xl shadow-xl flex flex-wrap items-center justify-between gap-4 animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-400 text-slate-950 font-black flex items-center justify-center text-sm shadow-md">
              {selectedStudentIds.size}
            </div>
            <div>
              <div className="text-sm font-extrabold text-amber-300 flex items-center gap-2">
                <span>{selectedStudentIds.size} {selectedStudentIds.size === 1 ? "Student" : "Students"} Selected</span>
                <span className="text-[11px] font-semibold bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-full border border-emerald-400/30">
                  {selectedStudentIds.size * 2} Pages Output
                </span>
              </div>
              <div className="text-xs text-slate-300">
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
              className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 active:scale-95 text-white rounded-xl text-xs font-bold transition-all shadow-md cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Download Excel ({selectedStudentIds.size})</span>
            </button>
            <button
              onClick={handleSelectAllFiltered}
              className="px-3.5 py-2 bg-white/10 hover:bg-white/20 text-slate-200 rounded-xl text-xs font-semibold cursor-pointer transition-colors"
            >
              {filteredStudents.length > 0 && filteredStudents.every((s) => selectedStudentIds.has(s.studentId))
                ? "Deselect All Filtered"
                : `Select All Filtered (${filteredStudents.length})`}
            </button>
            <button
              onClick={handleClearSelection}
              className="px-3 py-2 bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white rounded-xl text-xs font-medium cursor-pointer transition-colors"
            >
              Clear Selection
            </button>
          </div>
        </div>
      )}

      {/* ── Student List Table ── */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-500 text-sm">
            <div className="w-8 h-8 border-3 border-[#1c1c1c] border-t-transparent rounded-full animate-spin mx-auto mb-2"></div>
            Loading student profiles...
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="p-12 text-center text-slate-500 text-sm">
            No students found matching your criteria.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-600">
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
                      className="w-4 h-4 rounded text-amber-500 focus:ring-amber-400 focus:ring-offset-0 cursor-pointer accent-amber-500"
                      title="Select all currently visible students"
                    />
                  </th>
                  <th className="py-3.5 px-4">Talib Name &amp; ID</th>
                  <th className="py-3.5 px-4">ITS No.</th>
                  <th className="py-3.5 px-4">Parent Photos</th>
                  <th className="py-3.5 px-4">Profile Status</th>
                  <th className="py-3.5 px-4">Masul Ratings</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStudents.map((s) => {
                  const isSelected = selectedStudentIds.has(s.studentId);
                  return (
                    <tr
                      key={s.studentId}
                      className={`transition-colors ${isSelected
                        ? "bg-amber-50/70 hover:bg-amber-100/60"
                        : "hover:bg-slate-50/80"
                        }`}
                    >
                      <td className="py-3.5 px-3 w-10 text-center" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleSelectStudent(s.studentId)}
                          className="w-4 h-4 rounded text-amber-500 focus:ring-amber-400 focus:ring-offset-0 cursor-pointer accent-amber-500"
                        />
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          {s.avatarUrl ? (
                            <img
                              src={normalizeImgSrc(s.avatarUrl)}
                              alt={s.name}
                              className="w-10 h-10 rounded-full object-cover border border-slate-200"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-full bg-slate-200 flex items-center justify-center font-bold text-slate-600 text-xs">
                              {s.name.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div>
                            <div className="font-bold text-slate-900">{s.name}</div>
                            <div className="text-xs text-slate-500">ID: {s.idNo} • Class {s.grade}</div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 font-mono font-medium text-slate-700">
                        {s.its || "—"}
                      </td>

                      {/* Parent Photos Indicator with Avatars */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5">
                          {/* Student Photo Thumbnail */}
                          <div
                            className="relative cursor-pointer group"
                            title={s.studentPhotoUrl ? "Student Photo Uploaded" : "Student Photo Missing"}
                            onClick={() => s.studentPhotoUrl && setLightboxImg({ url: normalizeImgSrc(s.studentPhotoUrl), title: `${s.name} (Student)` })}
                          >
                            {s.studentPhotoUrl ? (
                              <img
                                src={normalizeImgSrc(s.studentPhotoUrl)}
                                alt="Student"
                                className="w-7 h-7 rounded-full object-cover border-2 border-emerald-500 shadow-2xs group-hover:scale-105 transition-transform"
                              />
                            ) : (
                              <div className="w-7 h-7 rounded-full bg-slate-100 border border-slate-300 flex items-center justify-center text-[10px] text-slate-500">
                                <User className="w-3.5 h-3.5" />
                              </div>
                            )}
                            <span
                              className={`absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full border border-white ${s.studentPhotoUrl ? "bg-emerald-500" : "bg-slate-300"
                                }`}
                            />
                          </div>

                          {/* Father Photo */}
                          {s.fatherPhotoUrl ? (
                            <div
                              className="relative cursor-pointer group"
                              title="Father Photo Uploaded (Click to view full size)"
                              onClick={() => setLightboxImg({ url: normalizeImgSrc(s.fatherPhotoUrl), title: `${s.name}'s Father` })}
                            >
                              <img
                                src={normalizeImgSrc(s.fatherPhotoUrl)}
                                alt="Father"
                                className="w-7 h-7 rounded-full object-cover border-2 border-blue-500 shadow-2xs group-hover:scale-105 transition-transform"
                              />
                              <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full border border-white bg-emerald-500" />
                            </div>
                          ) : (
                            <label
                              className="relative cursor-pointer group flex items-center justify-center w-7 h-7 rounded-full bg-blue-50 border border-dashed border-blue-300 hover:bg-blue-100 transition-colors shadow-2xs"
                              title="Father Photo Missing • Click to upload directly"
                            >
                              <span className="text-[10px]">👨</span>
                              <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full border border-white bg-amber-500" />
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

                          {/* Mother Photo */}
                          {s.motherPhotoUrl ? (
                            <div
                              className="relative cursor-pointer group"
                              title="Mother Photo Uploaded (Click to view full size)"
                              onClick={() => setLightboxImg({ url: normalizeImgSrc(s.motherPhotoUrl), title: `${s.name}'s Mother` })}
                            >
                              <img
                                src={normalizeImgSrc(s.motherPhotoUrl)}
                                alt="Mother"
                                className="w-7 h-7 rounded-full object-cover border-2 border-purple-500 shadow-2xs group-hover:scale-105 transition-transform"
                              />
                              <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full border border-white bg-emerald-500" />
                            </div>
                          ) : (
                            <label
                              className="relative cursor-pointer group flex items-center justify-center w-7 h-7 rounded-full bg-rose-50 border border-dashed border-rose-300 hover:bg-rose-100 transition-colors shadow-2xs"
                              title="Mother Photo Missing • Click to upload directly"
                            >
                              <span className="text-[10px]">👩</span>
                              <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full border border-white bg-amber-500" />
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

                          <span className="text-[11px] text-slate-400 font-medium ml-1">
                            {s.hasFatherPhoto && s.hasMotherPhoto ? (
                              <span className="text-emerald-600 font-semibold flex items-center gap-0.5">
                                <CheckCircle2 className="w-3 h-3" /> Both
                              </span>
                            ) : s.hasFatherPhoto || s.hasMotherPhoto ? (
                              <span className="text-amber-600 font-medium">1/2</span>
                            ) : (
                              <span className="text-rose-600 font-medium">Missing</span>
                            )}
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${s.status === "SUBMITTED"
                          ? "bg-emerald-100 text-emerald-800"
                          : s.status === "REVIEWED"
                            ? "bg-blue-100 text-blue-800"
                            : "bg-amber-100 text-amber-800"
                          }`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${s.status === "SUBMITTED" ? "bg-emerald-600" : s.status === "REVIEWED" ? "bg-blue-600" : "bg-amber-600"
                            }`} />
                          {s.status === "REVIEWED" ? "Reviewed" : s.status === "SUBMITTED" ? "Submitted" : s.status === "DRAFT" ? "Draft Saved" : "Not Started"}
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        {s.ratings?.behaviour ? (
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-bold text-slate-900 flex items-center gap-0.5">
                              ★ {(
                                ((s.ratings.behaviour || 0) +
                                  (s.ratings.communication || 0) +
                                  (s.ratings.dedication || 0) +
                                  (s.ratings.discipline || 0)) / 4
                              ).toFixed(1)}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              (Avg of 4 traits)
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400 italic">No ratings yet</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => openStudentModal(s.studentId, "fill")}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#1c1c1c] hover:bg-[#1c1c1c] text-white rounded-lg text-xs font-semibold transition-all shadow-xs cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            Fill Remarks &amp; Ratings
                          </button>
                          <button
                            onClick={() => openStudentModal(s.studentId, "document")}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition-all cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            View Profile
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

      {/* ════════════════════════════════════════════════════════════
          STUDENT PROFILE & REMARKS MODAL
      ════════════════════════════════════════════════════════════ */}
      {selectedStudentId && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[94vh] flex flex-col overflow-hidden my-auto">
            {/* Modal Top Bar */}
            <div className="bg-slate-900 text-white p-4 sm:px-6 flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-white/10 rounded-xl flex items-center justify-center font-bold">
                  {activeProfile?.name?.slice(0, 2).toUpperCase() || "TP"}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-base sm:text-lg">{activeProfile?.name || "Talabat Profile"}</h3>
                    {currentStudentIndex >= 0 && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-400 text-slate-950">
                        {currentStudentIndex + 1} of {filteredStudents.length}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-400 flex items-center gap-2">
                    <span>ITS: {activeProfile?.itsNo || "—"}</span>
                    <span>•</span>
                    <span>ID: {activeProfile?.idNo || "—"}</span>
                    <span>•</span>
                    <span className="text-amber-300 font-semibold">{activeProfile?.status || "DRAFT"}</span>
                  </div>
                </div>
              </div>

              {/* Header Actions & Student Navigation */}
              <div className="flex items-center gap-3">
                {/* Prev / Next Student arrows in header */}
                <div className="hidden sm:flex items-center bg-slate-800 rounded-lg p-0.5 border border-slate-700">
                  <button
                    type="button"
                    onClick={handlePrevStudent}
                    disabled={currentStudentIndex <= 0}
                    className="p-1.5 text-slate-300 hover:text-white disabled:opacity-30 disabled:hover:text-slate-300 cursor-pointer"
                    title="Previous Student"
                  >
                    <ChevronUp className="w-4 h-4 -rotate-90" />
                  </button>
                  <span className="text-[11px] font-mono font-bold px-2 text-slate-300">
                    {currentStudentIndex >= 0 ? `${currentStudentIndex + 1} / ${filteredStudents.length}` : "—"}
                  </span>
                  <button
                    type="button"
                    onClick={handleNextStudent}
                    disabled={currentStudentIndex >= filteredStudents.length - 1}
                    className="p-1.5 text-slate-300 hover:text-white disabled:opacity-30 disabled:hover:text-slate-300 cursor-pointer"
                    title="Next Student"
                  >
                    <ChevronDown className="w-4 h-4 -rotate-90" />
                  </button>
                </div>

                <div className="flex items-center bg-slate-800 p-1 rounded-lg">
                  <button
                    onClick={() => setModalViewTab("fill")}
                    className={`px-3 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${modalViewTab === "fill" ? "bg-[#1c1c1c] text-white font-bold" : "text-slate-300 hover:text-white"
                      }`}
                  >
                    📝 Evaluation Form
                  </button>
                  {permissions.canViewCounsellor && (
                    <button
                      onClick={() => setModalViewTab("counsellor")}
                      className={`px-3 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${modalViewTab === "counsellor" ? "bg-purple-600 text-white font-bold" : "text-purple-300 hover:text-white"
                        }`}
                    >
                      <HeartHandshake className="w-3.5 h-3.5" />
                      <span>💬 Counsellor Remarks</span>
                    </button>
                  )}
                  <button
                    onClick={() => setModalViewTab("document")}
                    className={`px-3 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${modalViewTab === "document" ? "bg-[#1c1c1c] text-white font-bold" : "text-slate-300 hover:text-white"
                      }`}
                  >
                    👁️ Profile View
                  </button>
                </div>

                <button
                  onClick={() => setSelectedStudentId(null)}
                  className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-6 overflow-y-auto flex-1 bg-slate-50 space-y-6">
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
                ) : modalViewTab === "counsellor" ? (
                  /* ════════════════════════════════════════════════════
                      COUNSELLOR REMARKS & CAREER GUIDANCE (DARAJEH RABEA)
                  ════════════════════════════════════════════════════ */
                  <div className="space-y-6 max-w-4xl mx-auto">
                    {/* Header Card */}
                    <div className="bg-gradient-to-r from-purple-900 via-indigo-900 to-slate-900 text-white rounded-2xl p-6 shadow-md border border-purple-800/40 relative overflow-hidden">
                      <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-center gap-4">
                          <div className="w-14 h-14 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center text-purple-300 shadow-inner">
                            <HeartHandshake className="w-7 h-7" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-purple-400 text-purple-950">
                                Darajah Rabea (Grade 4)
                              </span>
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/10 text-purple-200 border border-white/10">
                                Confidential Guidance
                              </span>
                            </div>
                            <h2 className="text-xl font-black mt-1 text-white tracking-tight">
                              Counsellor Remarks &amp; Career Trajectory
                            </h2>
                            <p className="text-xs text-purple-200/90 mt-0.5">
                              Student: <strong className="text-white">{activeProfile?.name}</strong> • ITS: <strong className="text-white font-mono">{activeProfile?.itsNo}</strong>
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={handleSaveCounsellorRemarks}
                            disabled={savingCounsellor || !permissions.canEditCounsellor}
                            className="px-5 py-2.5 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-bold rounded-xl text-xs shadow-md transition-all cursor-pointer flex items-center gap-2 disabled:opacity-50"
                          >
                            {savingCounsellor ? (
                              <>
                                <div className="w-3.5 h-3.5 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
                                <span>Saving &amp; Syncing...</span>
                              </>
                            ) : (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>Save Counsellor Remarks &amp; Sync</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Feedback message banner if present */}
                    {feedbackMsg && (
                      <div
                        className={`p-3.5 rounded-xl border flex items-center gap-2.5 text-xs font-semibold ${feedbackMsg.type === "success"
                          ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                          : "bg-rose-50 border-rose-200 text-rose-800"
                          }`}
                      >
                        {feedbackMsg.type === "success" ? <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" /> : <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />}
                        <span>{feedbackMsg.text}</span>
                      </div>
                    )}

                    {/* Main Form Fields Container */}
                    <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-6">
                      {/* Section 1: Recommended Further Studies (Counselling) */}
                      <div className="space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                          <div>
                            <label className="text-sm font-bold text-slate-900 flex items-center gap-2">
                              <span>1. Recommended Further Studies &amp; Academic Trajectory</span>
                              <span className="text-xs font-normal text-purple-700 bg-purple-50 px-2 py-0.5 rounded-md border border-purple-200 font-alkanz">
                                توجيه الطالب (Counselling)
                              </span>
                            </label>
                            <p className="text-xs text-slate-500 mt-0.5">
                              Institutional, higher academic, or vocational recommendation after Darajah Rabea.
                            </p>
                          </div>
                        </div>

                        {/* Dynamic Recommendation Preset Chips */}
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1">Quick Suggestions:</span>
                          {[
                            "Al-Jamea Advanced Hifz & Qirat",
                            "Higher Secondary Science / Pre-Medical",
                            "Higher Secondary Commerce & Finance",
                            "Advanced IT & Computer Engineering",
                            "Intensive Lisan al-Dawat & Arabic Literature",
                            "Vocational & Entrepreneurial Guidance",
                          ].map((suggestion) => (
                            <button
                              key={suggestion}
                              type="button"
                              onClick={() => {
                                setRemarksCounselling((prev) => {
                                  const trimmed = prev.trim();
                                  return trimmed ? `${trimmed}\n• ${suggestion}` : `• ${suggestion}`;
                                });
                              }}
                              className="px-2.5 py-1 bg-slate-100 hover:bg-purple-100 hover:text-purple-900 text-slate-700 rounded-lg text-[11px] font-medium border border-slate-200 hover:border-purple-300 transition-colors cursor-pointer"
                            >
                              + {suggestion}
                            </button>
                          ))}
                        </div>

                        <textarea
                          rows={4}
                          dir="auto"
                          value={remarksCounselling}
                          onChange={(e) => setRemarksCounselling(e.target.value)}
                          placeholder="Enter career counselling recommendations, academic roadmap, suggested institutions, or specialized streams for this student..."
                          className="w-full px-4 py-3 border border-slate-300 rounded-xl text-sm leading-relaxed font-sans focus:ring-2 focus:ring-purple-600 focus:border-purple-600 focus:outline-none transition-all shadow-2xs"
                        />
                      </div>

                      {/* Section 2: Sibling Details & Confidential Counsellor Notes */}
                      <div className="space-y-3 pt-4 border-t border-slate-100">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                          <div>
                            <label className="text-sm font-bold text-slate-900 flex items-center gap-2">
                              <span>2. Confidential Counsellor Notes &amp; Sibling Background</span>
                              <span className="text-xs font-normal text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-200 font-alkanz">
                                ملاحظات المرشد (Mentoring Notes)
                              </span>
                            </label>
                            <p className="text-xs text-slate-500 mt-0.5">
                              Family background, elder/younger sibling education, behavioral insights, and mentoring session notes.
                            </p>
                          </div>
                        </div>

                        {/* Dynamic Sibling & Mentoring Preset Chips */}
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1">Quick Suggestions:</span>
                          {[
                            "Sibling currently enrolled at Al-Jamea",
                            "Elder siblings in University / Degree studies",
                            "High discipline & exemplary attitude in counselling",
                            "Requires structured encouragement in language portion",
                            "Parental mentoring consultation conducted",
                            "Recommended for special leadership responsibilities",
                          ].map((note) => (
                            <button
                              key={note}
                              type="button"
                              onClick={() => {
                                setCounsellingNotes((prev) => {
                                  const trimmed = prev.trim();
                                  return trimmed ? `${trimmed}\n• ${note}` : `• ${note}`;
                                });
                              }}
                              className="px-2.5 py-1 bg-slate-100 hover:bg-indigo-100 hover:text-indigo-900 text-slate-700 rounded-lg text-[11px] font-medium border border-slate-200 hover:border-indigo-300 transition-colors cursor-pointer"
                            >
                              + {note}
                            </button>
                          ))}
                        </div>

                        <textarea
                          rows={5}
                          dir="auto"
                          value={counsellingNotes}
                          onChange={(e) => setCounsellingNotes(e.target.value)}
                          placeholder={"Enter family/sibling educational background and counsellor guidance notes...\ne.g.\n• Elder Brother: Al-Jamea Graduate\n• Younger Sister: Class 2\n• Father's Profession: Business\n• Counsellor Notes: High potential in public speaking and memorization..."}
                          className="w-full px-4 py-3 border border-slate-300 rounded-xl text-sm leading-relaxed font-sans focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600 focus:outline-none transition-all shadow-2xs"
                        />
                      </div>

                      {/* Bottom Actions */}
                      <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                        <div className="text-xs text-slate-500 flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-purple-500" />
                          <span>Syncs instantly to Yearly Profile 1447 and official printable document.</span>
                        </div>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => setSelectedStudentId(null)}
                            className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            Close
                          </button>
                          <button
                            type="button"
                            onClick={handleSaveCounsellorRemarks}
                            disabled={savingCounsellor || !permissions.canEditCounsellor}
                            className="px-6 py-2.5 bg-gradient-to-r from-purple-700 to-indigo-700 hover:from-purple-800 hover:to-indigo-800 text-white font-bold rounded-xl text-xs shadow-md transition-all cursor-pointer flex items-center gap-2 disabled:opacity-50"
                          >
                            {savingCounsellor ? (
                              <>
                                <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                <span>Saving &amp; Syncing...</span>
                              </>
                            ) : (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>Save &amp; Sync Remarks</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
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
                                          onClick={() => setBehaviourRating(val)}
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
                                          onClick={() => setCommunicationRating(val)}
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
                                          onClick={() => setDedicationRating(val)}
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
                                          onClick={() => setDisciplineRating(val)}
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

                            {/* TAB: COUNSELLING */}
                            {activeDepartmentTab === "counselling" && (
                              <div className="space-y-4">
                                <div className="p-4 bg-purple-50/70 border border-purple-200 rounded-2xl space-y-3">
                                  <div className="flex items-center justify-between">
                                    <span className="text-xs font-bold text-purple-950 flex items-center gap-1.5">
                                      <HeartHandshake className="w-4 h-4 text-purple-700" />
                                      Counsellor Institutional Remarks
                                    </span>
                                    <span className="font-alkanz text-sm font-bold text-purple-900" dir="rtl">الإرشاد والتوجيه</span>
                                  </div>
                                  <textarea
                                    rows={3}
                                    dir="auto"
                                    value={remarksCounselling}
                                    onChange={(e) => setRemarksCounselling(e.target.value)}
                                    placeholder="Career guidance trajectory, strengths, academic readiness..."
                                    className="w-full px-3.5 py-2.5 bg-white border border-purple-300 rounded-xl text-sm leading-relaxed font-alkanz focus:ring-2 focus:ring-purple-600 focus:outline-none"
                                  />
                                </div>

                                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
                                  <span className="text-xs font-bold text-slate-800">
                                    Confidential Counselling &amp; Sibling Notes
                                  </span>
                                  <textarea
                                    rows={3}
                                    dir="auto"
                                    value={counsellingNotes}
                                    onChange={(e) => setCounsellingNotes(e.target.value)}
                                    placeholder="Family background, sibling educational trajectory, confidential notes..."
                                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm leading-relaxed font-alkanz focus:ring-2 focus:ring-slate-800 focus:outline-none"
                                  />
                                </div>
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
                            <div className="flex items-center gap-2.5">
                              <button
                                type="button"
                                onClick={() => {
                                  if (!confirmDiscardUnsaved()) return;
                                  setSelectedStudentId(null);
                                }}
                                className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                              >
                                Close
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
                                className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-black rounded-xl text-xs shadow-md transition-all cursor-pointer disabled:opacity-60"
                                title="Save current remarks and immediately jump to the next student"
                              >
                                <Send className="w-3.5 h-3.5" />
                                <span>💾 Save &amp; Next Student →</span>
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
    </div>
  );
}
