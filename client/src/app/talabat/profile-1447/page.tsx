"use client";

import React, { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import {
  User,
  Upload,
  Save,
  Send,
  Eye,
  FileEdit,
  CheckCircle2,
  AlertCircle,
  Clock,
  Sparkles,
  ShieldCheck,
  Plus,
  Trash2,
  Image as ImageIcon,
  GraduationCap,
  Users,
  BookOpen,
  Award,
  Camera,
  ZoomIn,
  X,
} from "lucide-react";
import { TalabatProfileDocument, TalabatProfileData } from "@/components/talabat/TalabatProfileDocument";

export default function TalabatProfile1447Page() {
  const { data: session } = useSession();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isGrade4, setIsGrade4] = useState<boolean | null>(null);
  const [isParent, setIsParent] = useState<boolean>(false);
  const isParentUser = session?.user?.role === "PARENT" || isParent;
  const [studentInfo, setStudentInfo] = useState<{ id: string; name: string; grade: string; section?: string; its?: string } | null>(null);
  const [availableChildren, setAvailableChildren] = useState<Array<{ id: string; name: string; grade: string; isGrade4: boolean }>>([]);
  const [activeTab, setActiveTab] = useState<"edit" | "preview">("edit");
  const [notification, setNotification] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [lightboxImg, setLightboxImg] = useState<{ url: string; title: string } | null>(null);

  const [formData, setFormData] = useState<TalabatProfileData>({
    year: "1447 H",
    status: "DRAFT",
    studentPhotoUrl: "",
    name: "",
    itsNo: "",
    idNo: "",
    jamaat: "",
    vatan: "",
    nationality: "Indian",
    dob: "",
    age: "",
    fatherPhotoUrl: "",
    fatherName: "",
    fatherOccupation: "",
    motherPhotoUrl: "",
    motherName: "",
    motherOccupation: "Homemaker",
    result1444: "",
    result1445: "",
    result1446: "",
    result1447: "",
    hifzYear: "",
    hifzTabaqa: "",
    course1: "",
    course2: "",
    course3: "",
    course4: "",
    activities: "",
    otherExams: "",
    strengths: ["", "", ""],
    weaknesses: ["", "", ""],
    aboutMyself: "",
    reallyGoodAt: "",
    loveToStudy: "",
    loveForFun: "",
    behaviourRating: null,
    communicationRating: null,
    dedicationRating: null,
    disciplineRating: null,
    masoolRemarks: "",
  });

  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const [selectedChildId, setSelectedChildId] = useState<string | null>(null);
  const [missingFields, setMissingFields] = useState<string[]>([]);
  const [restoredDraftAt, setRestoredDraftAt] = useState<string | null>(null);
  const [serverProfileSnapshot, setServerProfileSnapshot] = useState<TalabatProfileData | null>(null);
  const draftHydratedRef = React.useRef<boolean>(false);

  const getDraftStorageKey = (studentId?: string | null) =>
    `talabat_profile_1447_draft:${studentId || "self"}`;

  const authFetch = (url: string, init?: RequestInit) => {
    const token = typeof window !== "undefined" ? localStorage.getItem("sis_jwt_token") : null;
    const headers = new Headers(init?.headers || {});
    if (token && !headers.has("Authorization")) {
      headers.set("Authorization", `Bearer ${token}`);
    }
    return fetch(url, {
      credentials: "include",
      ...init,
      headers,
    });
  };

  const padMinThree = (arr?: string[]) => {
    const base = Array.isArray(arr) ? [...arr] : [];
    while (base.length < 3) base.push("");
    return base;
  };

  const validateProfileForSubmission = (data: TalabatProfileData): string[] => {
    const missing: string[] = [];
    if (!data.studentPhotoUrl?.trim()) missing.push("Student Passport Photo");
    if (!data.fatherPhotoUrl?.trim()) missing.push("Father Passport Photo");
    if (!data.motherPhotoUrl?.trim()) missing.push("Mother Passport Photo");
    if (!data.name?.trim()) missing.push("Student Full Name");
    if (!data.itsNo?.trim()) missing.push("Student ITS Number");
    if (!data.idNo?.trim()) missing.push("Student ID Number");
    if (!data.jamaat?.trim()) missing.push("Jamaat / Mauze");
    if (!data.vatan?.trim()) missing.push("Vatan / Native Town");
    if (!data.nationality?.trim()) missing.push("Nationality");
    if (!data.dob?.trim()) missing.push("Date of Birth");
    const parsedAge = parseInt(String(data.age ?? ""), 10);
    if (!Number.isFinite(parsedAge) || parsedAge <= 0) missing.push("Age");
    if (!data.fatherName?.trim()) missing.push("Father Name");
    if (!data.fatherOccupation?.trim()) missing.push("Father Occupation");
    if (!data.motherName?.trim()) missing.push("Mother Name");
    if (!data.motherOccupation?.trim()) missing.push("Mother Occupation");

    if (!data.result1444?.trim()) missing.push("1444 Result");
    if (!data.result1445?.trim()) missing.push("1445 Result");
    if (!data.result1446?.trim()) missing.push("1446 Result");
    if (!data.result1447?.trim()) missing.push("1447 Result");
    if (!data.hifzYear?.trim()) missing.push("Hifz Completion");
    if (!data.hifzTabaqa?.trim()) missing.push("Hifz Tabaqa");
    if (!data.course1?.trim()) missing.push("Course 1");
    if (!data.course2?.trim()) missing.push("Course 2");
    if (!data.course3?.trim()) missing.push("Course 3");
    if (!data.course4?.trim()) missing.push("Course 4");
    if (!data.activities?.trim()) missing.push("Program Participation");
    if (!data.otherExams?.trim()) missing.push("Other Exams");

    const validStrengths = (data.strengths || []).map((s) => s.trim()).filter(Boolean);
    if (validStrengths.length < 3) missing.push("At least 3 Strengths");

    const validWeaknesses = (data.weaknesses || []).map((w) => w.trim()).filter(Boolean);
    if (validWeaknesses.length < 3) missing.push("At least 3 Areas of Improvement (Weaknesses)");

    if (!data.aboutMyself?.trim() || data.aboutMyself.trim().length < 15) {
      missing.push("About Myself statement (min 15 characters)");
    }

    return missing;
  };

  useEffect(() => {
    const qId = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("studentId") : null;
    if (qId) setSelectedChildId(qId);
    fetchProfile(qId || undefined);
  }, []);

  const fetchProfile = async (targetStudentId?: string) => {
    try {
      setLoading(true);
      draftHydratedRef.current = false;
      setRestoredDraftAt(null);
      const effectiveId = targetStudentId || selectedChildId;
      const url = effectiveId ? `/api/talabat-profile/me?studentId=${effectiveId}` : "/api/talabat-profile/me";
      const res = await authFetch(url);
      const data = await res.json();

      if (!data.success) {
        setNotification({ type: "error", text: data.error || "Failed to load profile" });
        setIsGrade4(false);
        return;
      }

      setIsGrade4(data.isGrade4);
      if (data.isParent || session?.user?.role === "PARENT") {
        setIsParent(true);
        if (data.profile?.status === "SUBMITTED" || data.profile?.status === "REVIEWED") {
          setActiveTab("preview");
        } else {
          setActiveTab("edit");
        }
      }
      const resolvedStudentId = data.studentInfo?.id || effectiveId || "self";
      if (data.studentInfo) {
        setStudentInfo(data.studentInfo);
        if (data.studentInfo.id) setSelectedChildId(data.studentInfo.id);
      }
      if (data.availableChildren) setAvailableChildren(data.availableChildren);

      if (data.isGrade4 && data.profile) {
        const serverData: TalabatProfileData = {
          ...data.profile,
          strengths: padMinThree(data.profile.strengths),
          weaknesses: padMinThree(data.profile.weaknesses),
          knowingMyself: data.knowingMyself || data.profile?.knowingMyself || null,
          khidmatPreference: data.khidmatPreference || null,
        };
        setServerProfileSnapshot(serverData);

        let hydrated = serverData;
        if (typeof window !== "undefined") {
          try {
            const rawDraft = localStorage.getItem(getDraftStorageKey(resolvedStudentId));
            if (rawDraft) {
              const parsed = JSON.parse(rawDraft) as { data?: TalabatProfileData; savedAt?: string };
              if (parsed?.data && typeof parsed.data === "object") {
                hydrated = {
                  ...serverData,
                  ...parsed.data,
                  status: serverData.status,
                  strengths: padMinThree(parsed.data.strengths),
                  weaknesses: padMinThree(parsed.data.weaknesses),
                };
                setRestoredDraftAt(parsed.savedAt || new Date().toISOString());
                setActiveTab("edit");
              }
            }
          } catch {
            // Ignore malformed local draft
          }
        }
        setFormData(hydrated);
        draftHydratedRef.current = true;
      }
    } catch (err: any) {
      setNotification({ type: "error", text: err.message || "Failed to load profile" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (loading || !isGrade4 || !draftHydratedRef.current || typeof window === "undefined") return;
    const activeStudentId = studentInfo?.id || selectedChildId || "self";
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(
          getDraftStorageKey(activeStudentId),
          JSON.stringify({
            savedAt: new Date().toISOString(),
            data: formData,
          })
        );
      } catch {
        // Ignore storage quota errors
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [formData, loading, isGrade4, studentInfo?.id, selectedChildId]);

  const discardUnsavedDraft = () => {
    const activeStudentId = studentInfo?.id || selectedChildId || "self";
    if (typeof window !== "undefined") {
      try {
        localStorage.removeItem(getDraftStorageKey(activeStudentId));
      } catch {}
    }
    if (serverProfileSnapshot) {
      setFormData(serverProfileSnapshot);
    }
    setRestoredDraftAt(null);
    setNotification({ type: "success", text: "Unsaved local draft discarded. Showing last saved server data." });
  };

  const renderPhotoUploadField = (
    field: "studentPhotoUrl" | "fatherPhotoUrl" | "motherPhotoUrl",
    label: string,
    subtitle: string,
    inputId: string,
    guideline?: string
  ) => {
    const rawPhotoUrl = formData[field];
    const photoUrl = rawPhotoUrl
      ? rawPhotoUrl.startsWith("http") || rawPhotoUrl.startsWith("data:") || rawPhotoUrl.startsWith("/")
        ? rawPhotoUrl
        : "/" + rawPhotoUrl
      : "";
    const isUploading = uploadingField === field;
    const cameraInputId = `${inputId}-camera`;
    const isFieldMissing = missingFields.some((f) =>
      f.toLowerCase().includes(
        field === "studentPhotoUrl" ? "student passport" : field === "fatherPhotoUrl" ? "father passport" : "mother passport"
      )
    );

    return (
      <div className="flex flex-col items-center w-full max-w-[260px]">
        <div className="flex items-center justify-between w-full mb-1.5 px-0.5">
          <span className="text-xs font-bold text-slate-800">
            {label} <span className="text-rose-500 font-extrabold">*</span>
          </span>
          {photoUrl ? (
            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 flex items-center gap-1 shadow-2xs">
              <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Saved
            </span>
          ) : (
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
              isFieldMissing
                ? "text-rose-700 bg-rose-50 border-rose-300 animate-pulse"
                : "text-amber-700 bg-amber-50 border-amber-200"
            }`}>
              Required *
            </span>
          )}
        </div>

        <div className={`w-full max-w-[280px] mx-auto aspect-3/4 sm:aspect-square md:aspect-3/4 min-h-[180px] max-h-[220px] border-2 border-dashed rounded-2xl overflow-hidden relative flex flex-col items-center justify-center transition-all group shadow-2xs ${
          isFieldMissing
            ? "border-rose-400 bg-rose-50/40 ring-2 ring-rose-200 hover:border-rose-500"
            : "border-slate-300 hover:border-emerald-600 bg-slate-50/80 hover:bg-emerald-50/20"
        }`}>
          {photoUrl ? (
            <div className="relative w-full h-full">
              <img
                src={photoUrl}
                alt={label}
                className="w-full h-full object-cover object-center"
                onError={(e) => {
                  (e.target as HTMLElement).style.display = "none";
                }}
              />
            </div>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center select-none">
              <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center justify-center mb-1.5 shadow-2xs group-hover:scale-105 transition-transform">
                <ImageIcon className="w-5 h-5" />
              </div>
              <span className="text-xs font-bold text-slate-700 group-hover:text-emerald-800 transition-colors leading-tight">
                {subtitle}
              </span>
              <span className="text-[10px] text-slate-500 mt-0.5">Passport photo format</span>
              {guideline && (
                <span className="text-[9px] text-emerald-900 bg-emerald-50/80 px-2 py-0.5 rounded mt-1 border border-emerald-200/60 leading-tight">
                  {guideline}
                </span>
              )}

              <div className="flex items-center gap-1.5 mt-2.5">
                <label
                  htmlFor={inputId}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-[11px] font-semibold text-slate-700 shadow-2xs hover:bg-emerald-800 hover:text-white cursor-pointer transition-all"
                >
                  <Upload className="w-3 h-3" />
                  Choose File
                </label>
                <label
                  htmlFor={cameraInputId}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-50 border border-amber-300 rounded-lg text-[11px] font-semibold text-amber-900 shadow-2xs hover:bg-amber-600 hover:text-white cursor-pointer transition-all"
                  title="Take photo using camera"
                >
                  <Camera className="w-3 h-3" />
                  Camera
                </label>
              </div>
            </div>
          )}

          {/* Loading Spinner Overlay */}
          {isUploading && (
            <div className="absolute inset-0 bg-white/95 backdrop-blur-xs flex flex-col items-center justify-center z-20">
              <div className="w-7 h-7 border-3 border-emerald-700 border-t-transparent rounded-full animate-spin mb-1.5"></div>
              <span className="text-xs font-bold text-slate-800">Uploading photo...</span>
              <span className="text-[10px] text-slate-500">Please wait</span>
            </div>
          )}

          {/* Hidden File Input: Standard File Picker */}
          <input
            id={inputId}
            type="file"
            accept="image/jpeg,image/jpg,image/png,image/webp,image/gif,image/avif,image/jfif,image/*"
            className="hidden"
            onChange={(e) => handleFileUpload(e, field)}
            disabled={isUploading}
          />

          {/* Hidden File Input: Direct Smartphone Camera Snap */}
          <input
            id={cameraInputId}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => handleFileUpload(e, field)}
            disabled={isUploading}
          />
        </div>

        {/* Visible buttons for touchscreens / quick access when photo is present */}
        {photoUrl && (
          <div className="flex items-center justify-between w-full mt-2 gap-1.5">
            <button
              type="button"
              onClick={() => setLightboxImg({ url: photoUrl, title: label })}
              className="py-1 px-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-semibold border border-slate-200 transition-colors flex items-center justify-center gap-1 cursor-pointer"
            >
              <ZoomIn className="w-3 h-3 text-blue-600" /> View
            </button>
            <label
              htmlFor={inputId}
              className="flex-1 py-1 px-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-[11px] font-semibold text-center cursor-pointer border border-slate-200 transition-colors flex items-center justify-center gap-1"
            >
              <Upload className="w-3 h-3 text-emerald-700" /> Change
            </label>
            <button
              type="button"
              onClick={() => handleRemovePhoto(field)}
              className="py-1 px-2 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg text-[11px] font-semibold cursor-pointer border border-rose-200 transition-colors flex items-center justify-center gap-1"
            >
              <Trash2 className="w-3 h-3" /> Remove
            </button>
          </div>
        )}
      </div>
    );
  };

// Client-side image compression helper to ensure smartphone camera photos (often 10MB+) upload smoothly without timeouts or memory exhaustion
async function compressImageIfNeeded(file: File, maxDimension = 1600, quality = 0.85): Promise<File> {
  if (!file.type.startsWith("image/") || file.size < 600 * 1024) {
    return file;
  }

  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) return resolve(file);

        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (blob && blob.size < file.size) {
              const compressedFile = new File([blob], file.name.replace(/\.[^/.]+$/, ".jpg"), {
                type: "image/jpeg",
                lastModified: Date.now(),
              });
              resolve(compressedFile);
            } else {
              resolve(file);
            }
          },
          "image/jpeg",
          quality
        );
      };
      img.onerror = () => resolve(file);
      img.src = e.target?.result as string;
    };
    reader.onerror = () => resolve(file);
    reader.readAsDataURL(file);
  });
}

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, fieldName: "studentPhotoUrl" | "fatherPhotoUrl" | "motherPhotoUrl") => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Reset input value so re-selecting the exact same file fires onChange reliably
    e.target.value = "";

    try {
      setUploadingField(fieldName);
      const processedFile = await compressImageIfNeeded(file);

      const fd = new FormData();
      fd.append("file", processedFile);

      const res = await authFetch("/api/upload", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (data.success && data.url) {
        // Photo is kept in local form state only — nothing is submitted automatically.
        // The user saves explicitly via "Save Draft" or "Submit to Admin & Teachers".
        setFormData((prev) => ({ ...prev, [fieldName]: data.url }));

        const label =
          fieldName === "fatherPhotoUrl"
            ? "Father photo"
            : fieldName === "motherPhotoUrl"
            ? "Mother photo"
            : "Student photo";
        setNotification({
          type: "success",
          text: `✓ ${label} uploaded and selected. Click "Save Draft" or "Submit" to persist changes.`,
        });
      } else {
        setNotification({ type: "error", text: data.error || "Upload failed. Please check file format and size." });
      }
    } catch (err: any) {
      setNotification({ type: "error", text: err.message || "Upload error" });
    } finally {
      setUploadingField(null);
    }
  };

  const handleRemovePhoto = (fieldName: "studentPhotoUrl" | "fatherPhotoUrl" | "motherPhotoUrl") => {
    // Local state only — persisted when the user explicitly saves/submits.
    setFormData((prev) => ({ ...prev, [fieldName]: "" }));
    const label =
      fieldName === "fatherPhotoUrl"
        ? "Father photo"
        : fieldName === "motherPhotoUrl"
        ? "Mother photo"
        : "Student photo";
    setNotification({
      type: "success",
      text: `${label} marked for removal. Click "Save Draft" or "Submit" to apply.`,
    });
  };

  const handleSave = async (submitStatus: "DRAFT" | "SUBMITTED") => {
    try {
      setSaving(true);
      setNotification(null);

      if (submitStatus === "SUBMITTED") {
        const missing = validateProfileForSubmission(formData);
        if (missing.length > 0) {
          setMissingFields(missing);
          setNotification({
            type: "error",
            text: `⚠️ Incomplete Submission: Please complete all ${missing.length} required fields and upload all 3 passport photos before final submission.`,
          });
          window.scrollTo({ top: 0, behavior: "smooth" });
          setSaving(false);
          return;
        }
        setMissingFields([]);
      } else {
        setMissingFields([]);
      }

      const res = await authFetch("/api/talabat-profile/me", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...formData,
          studentId: selectedChildId || studentInfo?.id,
          status: submitStatus,
        }),
      });

      const data = await res.json();
      if (data.success) {
        const updatedProfile = { ...formData, status: submitStatus };
        setFormData(updatedProfile);
        setServerProfileSnapshot(updatedProfile);
        setRestoredDraftAt(null);
        if (typeof window !== "undefined") {
          try {
            localStorage.removeItem(getDraftStorageKey(studentInfo?.id || selectedChildId || "self"));
          } catch {}
        }
        setNotification({
          type: "success",
          text: submitStatus === "SUBMITTED"
            ? "🎉 Profile submitted successfully to Administration & Teachers! Status is now SUBMITTED."
            : "💾 Profile draft saved successfully. You can complete and submit anytime.",
        });
        if (submitStatus === "SUBMITTED") {
          setActiveTab("preview");
        }
      } else {
        if (data.missingFields) {
          setMissingFields(data.missingFields);
        }
        setNotification({ type: "error", text: data.error || "Failed to save profile" });
      }
    } catch (err: any) {
      setNotification({ type: "error", text: err.message || "Network error while saving" });
    } finally {
      setSaving(false);
    }
  };

  const updateStrength = (index: number, val: string) => {
    setFormData((prev) => {
      const updated = [...(prev.strengths || [])];
      updated[index] = val;
      return { ...prev, strengths: updated };
    });
  };

  const addStrength = () => {
    setFormData((prev) => ({
      ...prev,
      strengths: [...(prev.strengths || []), ""],
    }));
  };

  const removeStrength = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      strengths: (prev.strengths || []).filter((_, i) => i !== index),
    }));
  };

  const updateWeakness = (index: number, val: string) => {
    setFormData((prev) => {
      const updated = [...(prev.weaknesses || [])];
      updated[index] = val;
      return { ...prev, weaknesses: updated };
    });
  };

  const addWeakness = () => {
    setFormData((prev) => ({
      ...prev,
      weaknesses: [...(prev.weaknesses || []), ""],
    }));
  };

  const removeWeakness = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      weaknesses: (prev.weaknesses || []).filter((_, i) => i !== index),
    }));
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-8 space-y-6 animate-pulse">
        {/* Top Hero Banner Skeleton */}
        <div className="rounded-2xl bg-gradient-to-r from-[#1c1c1c] via-[#1c1c1c] to-[#0d0d0d] p-6 shadow-xl border border-emerald-800/40 relative overflow-hidden">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-xl bg-emerald-900/80 border border-emerald-700/50" />
              <div className="space-y-2">
                <div className="h-4 w-36 rounded-full bg-emerald-800/70" />
                <div className="h-7 w-64 sm:w-80 rounded-lg bg-emerald-700/60" />
                <div className="h-3.5 w-48 sm:w-72 rounded-md bg-emerald-800/50" />
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="h-7 w-24 rounded-full bg-emerald-800/60" />
              <div className="h-9 w-32 rounded-lg bg-emerald-700/60" />
            </div>
          </div>
        </div>

        {/* 3 Photo Cards Skeleton */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col items-center gap-3">
              <div className="w-28 h-36 rounded-xl bg-slate-200/80 border-2 border-dashed border-slate-300" />
              <div className="h-4 w-32 rounded bg-slate-200" />
              <div className="h-3 w-44 rounded bg-slate-100" />
            </div>
          ))}
        </div>

        {/* Form Section 1 Skeleton */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-6">
          <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
            <div className="w-6 h-6 rounded-full bg-emerald-100" />
            <div className="h-5 w-48 rounded bg-slate-200" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="space-y-2">
                <div className="h-3.5 w-24 rounded bg-slate-200" />
                <div className="h-10 w-full rounded-lg bg-slate-100 border border-slate-200" />
              </div>
            ))}
          </div>
        </div>

        {/* Form Section 2 Skeleton */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-6">
          <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
            <div className="w-6 h-6 rounded-full bg-amber-100" />
            <div className="h-5 w-52 rounded bg-slate-200" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="space-y-2">
                <div className="h-3.5 w-20 rounded bg-slate-200" />
                <div className="h-10 w-full rounded-lg bg-slate-100 border border-slate-200" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (isGrade4 === false) {
    return (
      <div className="max-w-xl mx-auto my-14 p-8 bg-white border border-emerald-900/10 rounded-2xl shadow-lg text-center">
        <div className="w-16 h-16 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-xs">
          <GraduationCap className="w-8 h-8 text-emerald-800" />
        </div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-900 border border-amber-200 mb-3">
          Darajah Rabea (Grade 4) Exclusive
        </div>
        <h2 className="text-xl font-extrabold text-slate-900 mb-2">Yearly Profile (1447 H)</h2>
        <p className="text-slate-600 text-sm leading-relaxed mb-6">
          The <strong>TALABAT PROFILE – 1447 H (Further Education: توجيه الطالب)</strong> is exclusively designated for students enrolled in <strong>Darajah 4</strong> and their parents.
        </p>
        <div className="p-4 bg-slate-50 rounded-xl text-xs text-slate-600 border border-slate-200 leading-relaxed text-left space-y-1.5">
          <p className="font-semibold text-slate-800">Access Information:</p>
          <p>
            {isParentUser
              ? "None of your assigned children are currently enrolled in Darajah 4. Once a student enters Darajah Rabea, their verified yearly profile document will automatically appear here for inspection and printing."
              : "Your enrolled darajah is not Darajah 4. Yearly profile submission is reserved for Grade 4 Talabat."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      {/* ── Top Hero Header (Fatimi Theme) ── */}
      <div className="mb-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-gradient-to-r from-[#1c1c1c] via-[#1c1c1c] to-[#0d0d0d] text-white p-6 rounded-2xl shadow-xl relative overflow-hidden border border-emerald-700/40">
        {/* Subtle decorative glow */}
        <div className="absolute top-0 right-0 -mt-10 -mr-10 w-64 h-64 bg-amber-400/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 -mb-10 -ml-10 w-64 h-64 bg-emerald-500/15 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex items-center gap-4">
          <img
            src="/logo.png"
            alt="Darse Burhani"
            className="w-16 h-16 object-contain bg-white/10 p-1.5 rounded-xl border border-amber-400/30 backdrop-blur shadow-sm"
            onError={(e) => ((e.target as HTMLElement).style.display = "none")}
          />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold uppercase tracking-wider bg-amber-400/20 text-amber-300 border border-amber-400/30 px-2.5 py-0.5 rounded-full backdrop-blur">
                Academic Year 1447 H
              </span>
              <span className="text-xs font-semibold text-emerald-200">
                Further Education: توجيه الطالب
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-1 text-white">
              TALABAT PROFILE – 1447 H
            </h1>
            <p className="text-emerald-100/80 text-xs sm:text-sm mt-0.5">
              {isParentUser
                ? "Parent Portal: Complete your child's comprehensive 1447 H profile, upload passport photos, and review official records."
                : "Fill and submit your official comprehensive academic and self-assessment profile."}
            </p>
          </div>
        </div>

        {/* Status Badge & Actions */}
        <div className="relative z-10 flex flex-wrap items-center gap-2">
          <div className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider shadow-xs ${
            formData.status === "SUBMITTED"
              ? "bg-emerald-600 text-white border border-emerald-400/40"
              : formData.status === "REVIEWED"
              ? "bg-blue-600 text-white border border-blue-400/40"
              : "bg-amber-400 text-slate-900 border border-amber-300"
          }`}>
            Status: {formData.status || "DRAFT"}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("edit")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-xs ${
                activeTab === "edit"
                  ? "bg-white text-[#1c1c1c] shadow-md"
                  : "bg-white/15 text-white hover:bg-white/25"
              }`}
            >
              <FileEdit className="w-3.5 h-3.5 text-emerald-700" />
              Edit Form
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("preview")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-xs ${
                activeTab === "preview"
                  ? "bg-white text-[#1c1c1c] shadow-md"
                  : "bg-white/15 text-white hover:bg-white/25"
              }`}
            >
              <Eye className="w-3.5 h-3.5 text-amber-600" />
              Document View &amp; Print
            </button>
          </div>
        </div>
      </div>

      {/* ── Parent Mode Banner (if logged in as parent) ── */}
      {isParentUser && (
        <div className="mb-6 bg-gradient-to-r from-emerald-50/80 via-white to-amber-50/60 border border-emerald-700/20 p-4 rounded-2xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-emerald-950">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 border border-emerald-300 text-emerald-900 flex items-center justify-center shrink-0 shadow-2xs">
              <Users className="w-5 h-5 text-emerald-800" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-700 text-white px-2 py-0.5 rounded-full shadow-2xs">
                  Parent Submission &amp; Review Mode
                </span>
                <span className="text-xs font-bold text-slate-800">
                  {studentInfo?.name || "Student"} • Grade {studentInfo?.grade || "Rabea"}
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                You have access to fill and complete all sections of your child's Darajah Rabea Yearly Profile, upload required passport photos (Student, Father, Mother), and submit directly to administration.
              </p>
            </div>
          </div>

          {availableChildren.length > 1 && (
            <div className="flex items-center gap-2 bg-white p-2 rounded-xl border border-slate-200 shadow-2xs shrink-0">
              <span className="text-xs font-semibold text-slate-700">Select Rabea Child:</span>
              <select
                value={studentInfo?.id || ""}
                onChange={(e) => {
                  const newId = e.target.value;
                  setSelectedChildId(newId);
                  fetchProfile(newId);
                }}
                className="bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700"
              >
                {availableChildren.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} (Grade {c.grade})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}

      {/* ── Dynamic Unsaved Draft Resume Banner ── */}
      {restoredDraftAt && (
        <div className="mb-6 bg-amber-50 border border-amber-300 rounded-2xl p-4 text-amber-950 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs">
            <Clock className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              <strong>Unsaved work resumed automatically</strong> (saved locally at{" "}
              {new Date(restoredDraftAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}).
              Click &quot;Save Draft&quot; or &quot;Submit&quot; to save to the server.
            </span>
          </div>
          <button
            type="button"
            onClick={discardUnsavedDraft}
            className="px-3 py-1.5 bg-white hover:bg-amber-100 border border-amber-300 rounded-lg text-xs font-bold text-amber-900 cursor-pointer shrink-0"
          >
            Discard Unsaved
          </button>
        </div>
      )}

      {/* ── Mandatory Fields Missing Warning Alert ── */}
      {missingFields.length > 0 && (
        <div className="mb-6 bg-rose-50 border-2 border-rose-300 rounded-2xl p-5 text-rose-950 shadow-sm animate-shake">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-6 h-6 text-rose-600 shrink-0 mt-0.5" />
            <div className="flex-1">
              <div className="flex items-center justify-between">
                <h3 className="font-extrabold text-sm sm:text-base text-rose-900">
                  Mandatory Requirements for Final Submission ({missingFields.length} remaining):
                </h3>
                <span className="text-xs font-bold text-rose-700 bg-rose-100 px-2 py-0.5 rounded-full">
                  Action Required
                </span>
              </div>
              <p className="text-xs text-rose-800 mt-1">
                Darajah Rabea Yearly Profile submission requires <strong>every field</strong> to be filled, all 3 passport photographs uploaded, and personal appraisal statements completed. Nothing is submitted automatically — data persists only when you click &quot;Save Draft&quot; or &quot;Submit&quot;. Please complete the following items:
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {missingFields.map((item, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1.5 px-3 py-1 bg-white border border-rose-300 text-rose-900 font-bold text-xs rounded-lg shadow-2xs"
                  >
                    <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                    {item}
                  </span>
                ))}
              </div>
              <p className="text-[11px] text-slate-500 mt-2 italic">
                Tip: You can click &quot;Save Draft&quot; at the bottom at any time to preserve your work without submitting.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ── Notification Banner ── */}
      {notification && (
        <div
          className={`mb-6 p-4 rounded-xl text-sm flex items-center justify-between shadow-sm ${
            notification.type === "success"
              ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
              : "bg-rose-50 border border-rose-200 text-rose-800"
          }`}
        >
          <div className="flex items-center gap-2">
            {notification.type === "success" ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
            )}
            <span>{notification.text}</span>
          </div>
          <button
            onClick={() => setNotification(null)}
            className="text-xs font-bold hover:underline ml-3 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════
          TAB 1: EDIT FORM
      ════════════════════════════════════════════════════════════ */}
      {activeTab === "edit" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSave("SUBMITTED");
          }}
          className="space-y-8"
        >
          {/* ── Section 1: Personal Details ── */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3 mb-5">
              <User className="w-5 h-5 text-emerald-700" />
              <h2 className="text-lg font-bold text-slate-900">1. Personal Details</h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
              {/* Photo Upload */}
              <div className="md:col-span-3 flex justify-center">
                {renderPhotoUploadField(
                  "studentPhotoUrl",
                  "Student Passport Photo",
                  "Upload Student Photo",
                  "upload-student-photo",
                  "Dawoodi Bohra Libas / Topi • Plain background"
                )}
              </div>

              {/* Personal Fields */}
              <div className="md:col-span-9 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Name <span className="text-rose-500 font-bold">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.name || ""}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g. Jafar bhai Husain bhai Badri"
                    className={`w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-emerald-700 focus:outline-none transition-all ${
                      missingFields.some((f) => f.includes("Full Name"))
                        ? "border-rose-400 bg-rose-50/20 ring-1 ring-rose-200"
                        : "border-slate-300"
                    }`}
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ITS No. <span className="text-rose-500 font-bold">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.itsNo || ""}
                    onChange={(e) => setFormData({ ...formData, itsNo: e.target.value })}
                    placeholder="e.g. 30382713"
                    className={`w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-emerald-700 focus:outline-none transition-all ${
                      missingFields.some((f) => f.includes("ITS"))
                        ? "border-rose-400 bg-rose-50/20 ring-1 ring-rose-200"
                        : "border-slate-300"
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ID No. <span className="text-rose-500 font-bold">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.idNo || ""}
                    onChange={(e) => setFormData({ ...formData, idNo: e.target.value })}
                    placeholder="e.g. 641"
                    className={`w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-emerald-700 focus:outline-none transition-all ${
                      missingFields.some((f) => f.includes("ID Number"))
                        ? "border-rose-400 bg-rose-50/20 ring-1 ring-rose-200"
                        : "border-slate-300"
                    }`}
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Jamaat / Mauze <span className="text-rose-500 font-bold">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.jamaat || ""}
                    onChange={(e) => setFormData({ ...formData, jamaat: e.target.value })}
                    placeholder="e.g. Ratlam"
                    className={`w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-emerald-700 focus:outline-none transition-all ${
                      missingFields.some((f) => f.includes("Jamaat"))
                        ? "border-rose-400 bg-rose-50/20 ring-1 ring-rose-200"
                        : "border-slate-300"
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Vatan / Native Town <span className="text-rose-500 font-bold">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.vatan || ""}
                    onChange={(e) => setFormData({ ...formData, vatan: e.target.value })}
                    placeholder="e.g. Ratlam"
                    className={`w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-emerald-700 focus:outline-none transition-all ${
                      missingFields.some((f) => f.includes("Vatan"))
                        ? "border-rose-400 bg-rose-50/20 ring-1 ring-rose-200"
                        : "border-slate-300"
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nationality <span className="text-rose-500 font-bold">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.nationality || "Indian"}
                    onChange={(e) => setFormData({ ...formData, nationality: e.target.value })}
                    placeholder="Indian"
                    className={`w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-emerald-700 focus:outline-none transition-all ${
                      missingFields.some((f) => f.includes("Nationality"))
                        ? "border-rose-400 bg-rose-50/20 ring-1 ring-rose-200"
                        : "border-slate-300"
                    }`}
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      DOB <span className="text-rose-500 font-bold">*</span>
                    </label>
                    <input
                      type="text"
                      value={formData.dob || ""}
                      onChange={(e) => setFormData({ ...formData, dob: e.target.value })}
                      placeholder="YYYY-MM-DD"
                      className={`w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-emerald-700 focus:outline-none transition-all ${
                        missingFields.some((f) => f.includes("Birth"))
                          ? "border-rose-400 bg-rose-50/20 ring-1 ring-rose-200"
                          : "border-slate-300"
                      }`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Age <span className="text-rose-500 font-bold">*</span>
                    </label>
                    <input
                      type="number"
                      value={formData.age || ""}
                      onChange={(e) => setFormData({ ...formData, age: e.target.value })}
                      placeholder="e.g. 17"
                      className={`w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-emerald-700 focus:outline-none transition-all ${
                        missingFields.some((f) => f.includes("Age"))
                          ? "border-rose-400 bg-rose-50/20 ring-1 ring-rose-200"
                          : "border-slate-300"
                      }`}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ── Section 2: Family Details ── */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3 mb-5">
              <Users className="w-5 h-5 text-emerald-700" />
              <h2 className="text-lg font-bold text-slate-900">2. Family Details</h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 divide-y md:divide-y-0 md:divide-x divide-slate-200">
              {/* Father Details */}
              <div className="flex flex-col sm:flex-row gap-5 items-start">
                <div className="w-full sm:w-auto shrink-0 flex justify-center">
                  {renderPhotoUploadField(
                    "fatherPhotoUrl",
                    "Father's Photo",
                    "Upload Father Photo",
                    "upload-father-photo",
                    "Dawoodi Bohra Libas / Topi • Plain background"
                  )}
                </div>

                <div className="flex-1 w-full space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Father's Full Name <span className="text-rose-500 font-bold">*</span>
                    </label>
                    <input
                      type="text"
                      value={formData.fatherName || ""}
                      onChange={(e) => setFormData({ ...formData, fatherName: e.target.value })}
                      placeholder="e.g. Husain bhai Shaikh Abdulhusain"
                      className={`w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-emerald-700 focus:outline-none transition-all ${
                        missingFields.some((f) => f.includes("Father Name"))
                          ? "border-rose-400 bg-rose-50/20 ring-1 ring-rose-200"
                          : "border-slate-300"
                      }`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Father's Occupation / Khidmat <span className="text-rose-500 font-bold">*</span>
                    </label>
                    <input
                      type="text"
                      value={formData.fatherOccupation || ""}
                      onChange={(e) => setFormData({ ...formData, fatherOccupation: e.target.value })}
                      placeholder="e.g. Business / Service"
                      className={`w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-emerald-700 focus:outline-none transition-all ${
                        missingFields.some((f) => f.includes("Father Occupation"))
                          ? "border-rose-400 bg-rose-50/20 ring-1 ring-rose-200"
                          : "border-slate-300"
                      }`}
                    />
                  </div>
                </div>
              </div>

              {/* Mother Details */}
              <div className="flex flex-col sm:flex-row gap-5 items-start pt-6 md:pt-0 md:pl-8">
                <div className="w-full sm:w-auto shrink-0 flex justify-center">
                  {renderPhotoUploadField(
                    "motherPhotoUrl",
                    "Mother's Photo",
                    "Upload Mother Photo",
                    "upload-mother-photo",
                    "Rida • Plain background"
                  )}
                </div>

                <div className="flex-1 w-full space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Mother's Full Name <span className="text-rose-500 font-bold">*</span>
                    </label>
                    <input
                      type="text"
                      value={formData.motherName || ""}
                      onChange={(e) => setFormData({ ...formData, motherName: e.target.value })}
                      placeholder="e.g. Zainab bai Husain bhai"
                      className={`w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-emerald-700 focus:outline-none transition-all ${
                        missingFields.some((f) => f.includes("Mother Name"))
                          ? "border-rose-400 bg-rose-50/20 ring-1 ring-rose-200"
                          : "border-slate-300"
                      }`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Mother's Occupation <span className="text-rose-500 font-bold">*</span>
                    </label>
                    <input
                      type="text"
                      value={formData.motherOccupation ?? ""}
                      onChange={(e) => setFormData({ ...formData, motherOccupation: e.target.value })}
                      placeholder="Homemaker"
                      className={`w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-emerald-700 focus:outline-none transition-all ${
                        missingFields.some((f) => f.includes("Mother Occupation"))
                          ? "border-rose-400 bg-rose-50/20 ring-1 ring-rose-200"
                          : "border-slate-300"
                      }`}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ── Section 3: Academics Details ── */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3 mb-5">
              <GraduationCap className="w-5 h-5 text-emerald-700" />
              <h2 className="text-lg font-bold text-slate-900">3. Academics Details</h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-6">
              {/* Exam Results */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide border-b border-slate-200 pb-1.5 flex items-center justify-between">
                  <span>Annual Exam Results</span>
                  <span className="font-alkanz font-arabic dir-rtl" dir="rtl">نتائج الامتحان السنوي</span>
                </h3>
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-600 font-medium">1444 H: <span className="text-rose-500 font-bold">*</span></span>
                    <input
                      type="text"
                      value={formData.result1444 || ""}
                      onChange={(e) => setFormData({ ...formData, result1444: e.target.value })}
                      placeholder="e.g. 76.14"
                      className={`w-24 px-2 py-1 border rounded text-xs text-right font-semibold ${
                        missingFields.some((f) => f.includes("1444 Result"))
                          ? "border-rose-400 bg-rose-50/20 ring-1 ring-rose-200"
                          : "border-slate-300"
                      }`}
                      required
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-600 font-medium">1445 H: <span className="text-rose-500 font-bold">*</span></span>
                    <input
                      type="text"
                      value={formData.result1445 || ""}
                      onChange={(e) => setFormData({ ...formData, result1445: e.target.value })}
                      placeholder="e.g. 81.62"
                      className={`w-24 px-2 py-1 border rounded text-xs text-right font-semibold ${
                        missingFields.some((f) => f.includes("1445 Result"))
                          ? "border-rose-400 bg-rose-50/20 ring-1 ring-rose-200"
                          : "border-slate-300"
                      }`}
                      required
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-600 font-medium">1446 H: <span className="text-rose-500 font-bold">*</span></span>
                    <input
                      type="text"
                      value={formData.result1446 || ""}
                      onChange={(e) => setFormData({ ...formData, result1446: e.target.value })}
                      placeholder="e.g. 80.34"
                      className={`w-24 px-2 py-1 border rounded text-xs text-right font-semibold ${
                        missingFields.some((f) => f.includes("1446 Result"))
                          ? "border-rose-400 bg-rose-50/20 ring-1 ring-rose-200"
                          : "border-slate-300"
                      }`}
                      required
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-600 font-medium">1447 H: <span className="text-rose-500 font-bold">*</span></span>
                    <input
                      type="text"
                      value={formData.result1447 || ""}
                      onChange={(e) => setFormData({ ...formData, result1447: e.target.value })}
                      placeholder="Current / Score"
                      className={`w-24 px-2 py-1 border rounded text-xs text-right font-semibold ${
                        missingFields.some((f) => f.includes("1447 Result"))
                          ? "border-rose-400 bg-rose-50/20 ring-1 ring-rose-200"
                          : "border-slate-300"
                      }`}
                      required
                    />
                  </div>
                </div>
              </div>

              {/* Hifz Details */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide border-b border-slate-200 pb-1.5 flex items-center justify-between">
                  <span>Hifz Results</span>
                  <span className="font-alkanz font-arabic dir-rtl" dir="rtl">نتائج الحفظ</span>
                </h3>
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">
                      Hifz (Completion Year / Status) <span className="text-rose-500 font-bold">*</span>
                    </label>
                    <input
                      type="text"
                      value={formData.hifzYear || ""}
                      onChange={(e) => setFormData({ ...formData, hifzYear: e.target.value })}
                      placeholder="e.g. 1445, or Not Applicable"
                      className={`w-full px-2.5 py-1.5 border rounded-lg text-xs ${
                        missingFields.some((f) => f.includes("Hifz Completion"))
                          ? "border-rose-400 bg-rose-50/20 ring-1 ring-rose-200"
                          : "border-slate-300"
                      }`}
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">
                      Tabaqa (الطبقة) <span className="text-rose-500 font-bold">*</span>
                    </label>
                    <input
                      type="text"
                      value={formData.hifzTabaqa || ""}
                      onChange={(e) => setFormData({ ...formData, hifzTabaqa: e.target.value })}
                      placeholder="e.g. الثانية / الاولى"
                      className={`w-full px-2.5 py-1.5 border rounded-lg text-xs font-alkanz font-arabic dir-rtl text-right ${
                        missingFields.some((f) => f.includes("Hifz Tabaqa"))
                          ? "border-rose-400 bg-rose-50/20 ring-1 ring-rose-200"
                          : "border-slate-300"
                      }`}
                      dir="rtl"
                      required
                    />
                  </div>
                </div>
              </div>

              {/* Courses */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide border-b border-slate-200 pb-1.5">
                  Courses Taken
                </h3>
                <div className="space-y-2">
                  <input
                    type="text"
                    value={formData.course1 || ""}
                    onChange={(e) => setFormData({ ...formData, course1: e.target.value })}
                    placeholder="1. Course name..."
                    className={`w-full px-2 py-1 border rounded text-xs ${
                      missingFields.some((f) => f.includes("Course 1"))
                        ? "border-rose-400 bg-rose-50/20 ring-1 ring-rose-200"
                        : "border-slate-300"
                    }`}
                    required
                  />
                  <input
                    type="text"
                    value={formData.course2 || ""}
                    onChange={(e) => setFormData({ ...formData, course2: e.target.value })}
                    placeholder="2. Course name..."
                    className={`w-full px-2 py-1 border rounded text-xs ${
                      missingFields.some((f) => f.includes("Course 2"))
                        ? "border-rose-400 bg-rose-50/20 ring-1 ring-rose-200"
                        : "border-slate-300"
                    }`}
                    required
                  />
                  <input
                    type="text"
                    value={formData.course3 || ""}
                    onChange={(e) => setFormData({ ...formData, course3: e.target.value })}
                    placeholder="3. Course name..."
                    className={`w-full px-2 py-1 border rounded text-xs ${
                      missingFields.some((f) => f.includes("Course 3"))
                        ? "border-rose-400 bg-rose-50/20 ring-1 ring-rose-200"
                        : "border-slate-300"
                    }`}
                    required
                  />
                  <input
                    type="text"
                    value={formData.course4 || ""}
                    onChange={(e) => setFormData({ ...formData, course4: e.target.value })}
                    placeholder="4. Course name..."
                    className={`w-full px-2 py-1 border rounded text-xs ${
                      missingFields.some((f) => f.includes("Course 4"))
                        ? "border-rose-400 bg-rose-50/20 ring-1 ring-rose-200"
                        : "border-slate-300"
                    }`}
                    required
                  />
                </div>
              </div>

              {/* Other Exams */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide border-b border-slate-200 pb-1.5 flex items-center justify-between">
                  <span>Other Exams</span>
                  <span className="font-alkanz font-arabic dir-rtl" dir="rtl">الامتحانات الأخرى</span>
                </h3>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">
                    Status / Examinations <span className="text-rose-500 font-bold">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.otherExams || ""}
                    onChange={(e) => setFormData({ ...formData, otherExams: e.target.value })}
                    placeholder="e.g. 10th Done / NIOS"
                    className={`w-full px-2.5 py-1.5 border rounded-lg text-xs font-semibold ${
                      missingFields.some((f) => f.includes("Other Exams"))
                        ? "border-rose-400 bg-rose-50/20 ring-1 ring-rose-200"
                        : "border-slate-300"
                    }`}
                    required
                  />
                </div>
              </div>
            </div>

            {/* Cultural / Academic Program Participations */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center justify-between">
                <span>Participation in Academic &amp; Cultural Programs</span>
                <span className="font-alkanz font-arabic text-slate-500 dir-rtl" dir="rtl">الاشتراك في البرامج العلمية والثقافية</span>
              </label>
              <textarea
                rows={3}
                value={formData.activities || ""}
                onChange={(e) => setFormData({ ...formData, activities: e.target.value })}
                placeholder="e.g. المعرض العلمي، مسابقة حفظ القصائد، روضة الادب الفاطمي، الروض العربي، Debate, Skit"
                className={`w-full px-3 py-2 border rounded-lg text-sm font-alkanz font-arabic leading-relaxed focus:ring-2 focus:ring-emerald-700 focus:outline-none text-right dir-rtl ${
                  missingFields.some((f) => f.includes("Program Participation"))
                    ? "border-rose-400 bg-rose-50/20 ring-1 ring-rose-200"
                    : "border-slate-300"
                }`}
                dir="rtl"
                required
              />
            </div>
          </div>

          {/* ── Section 4: Self - Assessment (Strengths & Weaknesses) ── */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3 mb-5">
              <Award className="w-5 h-5 text-emerald-700" />
              <h2 className="text-lg font-bold text-slate-900">
                4. Self – Assessment <span className="text-rose-500 font-bold">*</span>
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              {/* Strengths */}
              <div className={`p-4 rounded-xl space-y-3 transition-all ${
                missingFields.some((f) => f.includes("Strengths"))
                  ? "bg-rose-50/50 border-2 border-rose-300 ring-2 ring-rose-200"
                  : "bg-emerald-50/50 border border-emerald-200/60"
              }`}>
                <div className="flex items-center justify-between border-b border-emerald-200/60 pb-2">
                  <h3 className="text-sm font-bold text-emerald-900">
                    My Strengths (Min 3 required) <span className="text-rose-500 font-bold">*</span>
                  </h3>
                  <button
                    type="button"
                    onClick={addStrength}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-900 bg-white px-2 py-1 rounded border border-emerald-300 shadow-xs cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Add
                  </button>
                </div>

                <div className="space-y-2">
                  {(formData.strengths || []).map((strength, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="text-xs font-bold text-emerald-800 w-4">{idx + 1}.</span>
                      <input
                        type="text"
                        value={strength}
                        onChange={(e) => updateStrength(idx, e.target.value)}
                        placeholder={`Strength #${idx + 1}`}
                        className="flex-1 px-3 py-1.5 bg-white border border-emerald-300/80 rounded-lg text-xs focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                      />
                      {(formData.strengths || []).length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeStrength(idx)}
                          className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Weaknesses */}
              <div className={`p-4 rounded-xl space-y-3 transition-all ${
                missingFields.some((f) => f.includes("Weaknesses"))
                  ? "bg-rose-50/50 border-2 border-rose-300 ring-2 ring-rose-200"
                  : "bg-rose-50/50 border border-rose-200/60"
              }`}>
                <div className="flex items-center justify-between border-b border-rose-200/60 pb-2">
                  <h3 className="text-sm font-bold text-rose-900">
                    Areas to Improve (Weaknesses - Min 3) <span className="text-rose-500 font-bold">*</span>
                  </h3>
                  <button
                    type="button"
                    onClick={addWeakness}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 hover:text-rose-900 bg-white px-2 py-1 rounded border border-rose-300 shadow-xs cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Add
                  </button>
                </div>

                <div className="space-y-2">
                  {(formData.weaknesses || []).map((weakness, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="text-xs font-bold text-rose-800 w-4">•</span>
                      <input
                        type="text"
                        value={weakness}
                        onChange={(e) => updateWeakness(idx, e.target.value)}
                        placeholder={`Weakness #${idx + 1}`}
                        className="flex-1 px-3 py-1.5 bg-white border border-rose-300/80 rounded-lg text-xs focus:ring-2 focus:ring-rose-600 focus:outline-none"
                      />
                      {(formData.weaknesses || []).length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeWeakness(idx)}
                          className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* ── Section 5: About Myself ── */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3 mb-5">
              <Sparkles className="w-5 h-5 text-emerald-700" />
              <h2 className="text-lg font-bold text-slate-900">
                5. About Myself (Hobbies, Interests &amp; Vision Statement) <span className="text-rose-500 font-bold">*</span>
              </h2>
            </div>

            <div>
              <textarea
                rows={4}
                value={formData.aboutMyself || ""}
                onChange={(e) => setFormData({ ...formData, aboutMyself: e.target.value })}
                placeholder="e.g. Hobbies - Reading Books, Learning new things. Interest - Computers, Dawat ni akhbar. Skills - Good in computers, can adapt to work with everyone. Future vision - I aspire to serve Mawla with excellence..."
                className={`w-full px-3 py-2 border rounded-lg text-sm leading-relaxed focus:ring-2 focus:ring-emerald-700 focus:outline-none transition-all ${
                  missingFields.some((f) => f.includes("About Myself"))
                    ? "border-rose-400 bg-rose-50/20 ring-1 ring-rose-200"
                    : "border-slate-300"
                }`}
              />
              <span className="text-[11px] text-slate-500 mt-1 block">
                Minimum 15 characters required for final submission.
              </span>
            </div>
          </div>

          {/* ── Section 6: Faculty & Administration Remarks (Hidden from Talabat) ── */}
          {isParent && (formData.behaviourRating || formData.remarksMasool || formData.masoolRemarks) && (
            <div className="bg-gradient-to-br from-slate-50 to-blue-50/30 border border-blue-200 rounded-2xl p-6 shadow-sm">
              <div className="flex items-center justify-between gap-2 border-b border-blue-200 pb-3 mb-4">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-blue-700" />
                  <h2 className="text-lg font-bold text-slate-900">
                    Administration &amp; Darse Burhani Masul Remarks
                  </h2>
                </div>
                {formData.assignedMasoolName && (
                  <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-900 border border-blue-200">
                    Class Masul: {formData.assignedMasoolName}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center mb-4">
                <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs">
                  <span className="block text-[11px] font-semibold text-slate-500">Behaviour</span>
                  <span className="text-lg font-extrabold text-emerald-700">{formData.behaviourRating || "—"} / 5</span>
                </div>
                <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs">
                  <span className="block text-[11px] font-semibold text-slate-500">Communication</span>
                  <span className="text-lg font-extrabold text-emerald-700">{formData.communicationRating || "—"} / 5</span>
                </div>
                <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs">
                  <span className="block text-[11px] font-semibold text-slate-500">Dedication</span>
                  <span className="text-lg font-extrabold text-emerald-700">{formData.dedicationRating || "—"} / 5</span>
                </div>
                <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs">
                  <span className="block text-[11px] font-semibold text-slate-500">Discipline</span>
                  <span className="text-lg font-extrabold text-emerald-700">{formData.disciplineRating || "—"} / 5</span>
                </div>
              </div>

              {(formData.remarksMasool || formData.masoolRemarks) && (
                <div className="bg-white p-4 rounded-xl border border-slate-200">
                  <span className="block text-xs font-bold text-slate-700 mb-1 font-serif dir-rtl" dir="rtl">
                    ملاحظات المسؤول عن الفصل{formData.assignedMasoolName ? ` (${formData.assignedMasoolName})` : ""}:
                  </span>
                  <p className="text-sm font-serif leading-relaxed text-right dir-rtl text-slate-800" dir="rtl">
                    {formData.remarksMasool || formData.masoolRemarks}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* ── Form Actions Bottom Bar (Inline, non-overlapping) ── */}
          <div className="bg-white border border-slate-300 p-4 rounded-2xl shadow-sm flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 text-xs text-slate-600">
              <div className="flex items-center gap-1.5 font-medium">
                <Clock className="w-4 h-4 text-emerald-700" />
                <span>All fields and all 3 passport photos are strictly required to submit. Unsaved edits auto-resume locally until saved to the server.</span>
              </div>
              {missingFields.length > 0 && (
                <span className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-md">
                  {missingFields.length} missing items
                </span>
              )}
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => handleSave("DRAFT")}
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold rounded-xl text-sm transition-all cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {saving ? "Saving..." : "Save Draft"}
              </button>

              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-emerald-800 to-teal-900 hover:from-emerald-900 hover:to-teal-950 text-white font-bold rounded-xl text-sm shadow-md hover:shadow-lg transition-all cursor-pointer"
              >
                <Send className="w-4 h-4 text-amber-300" />
                {saving ? "Submitting..." : "Submit to Admin & Teachers"}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* ════════════════════════════════════════════════════════════
          TAB 2: OFFICIAL 2-PAGE DOCUMENT PREVIEW & PRINT
      ════════════════════════════════════════════════════════════ */}
      {activeTab === "preview" && (
        <div className="space-y-6">
          {/* Quick Notice & Edit Button Banner */}
          <div className="p-4 bg-gradient-to-r from-emerald-50 via-teal-50 to-white border border-emerald-200 rounded-2xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-bold text-sm text-slate-900">
                  Profile Saved &amp; Submitted to Administration
                </h4>
                <p className="text-xs text-slate-600">
                  You can update any field, upload replacement photos, or make revisions at any time.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setActiveTab("edit")}
              className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl text-xs flex items-center gap-2 shadow-xs transition-all cursor-pointer shrink-0"
            >
              <FileEdit className="w-4 h-4 text-emerald-200" />
              <span>Edit Form / تعديل الاستمارة</span>
            </button>
          </div>

          <TalabatProfileDocument data={formData} showPrintButton={true} hideRemarks={!isParent} />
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
                src={lightboxImg.url}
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
