import React, { useState, useRef } from "react";
import {
  FileCheck2,
  Printer,
  GraduationCap,
  Sparkles,
  User,
  Award,
  CheckCircle2,
  Download,
  Loader2,
} from "lucide-react";
import { Twemoji } from "react-twemoji"
import classNames from "classnames"
// html2canvas and jsPDF are large. They are imported lazily inside the
// download handler so opening the document stays fast.

export interface TalabatProfileData {
  id?: string;
  year?: string;
  status?: string;
  studentPhotoUrl?: string | null;
  name?: string | null;
  itsNo?: string | null;
  idNo?: string | null;
  jamaat?: string | null;
  vatan?: string | null;
  nationality?: string | null;
  dob?: string | null;
  age?: number | string | null;

  fatherPhotoUrl?: string | null;
  fatherName?: string | null;
  fatherOccupation?: string | null;
  motherPhotoUrl?: string | null;
  motherName?: string | null;
  motherOccupation?: string | null;

  result1444?: string | null;
  result1445?: string | null;
  result1446?: string | null;
  result1447?: string | null;

  hifzYear?: string | null;
  hifzTabaqa?: string | null;

  course1?: string | null;
  course2?: string | null;
  course3?: string | null;
  course4?: string | null;

  activities?: string | null;
  otherExams?: string | null;

  strengths?: string[];
  weaknesses?: string[];

  aboutMyself?: string | null;

  // Rabea Special Passion & Reflection Prompts
  reallyGoodAt?: string | null;
  loveToStudy?: string | null;
  loveForFun?: string | null;

  // Student Profile Demographics for Single-Page A4 Sheet
  standard?: string | null;
  grade?: string | null;
  section?: string | null;
  studentStatus?: string | null;
  admissionYear?: string | null;
  currentYear?: string | null;
  watan?: string | null;
  residentCity?: string | null;
  address?: string | null;
  mobileNumber?: string | null;
  email?: string | null;
  externalSchooling?: string | null;

  behaviourRating?: number | null;
  communicationRating?: number | null;
  dedicationRating?: number | null;
  disciplineRating?: number | null;

  // 10 Granular Remarks Categories
  masoolRemarks?: string | null;
  remarksMasool?: string | null;      // المسؤول عن الدرجة
  remarksTahfeez?: string | null;     // عن التحفيظ
  remarksTaleem?: string | null;      // عن التعليم
  remarksTadeeb?: string | null;      // عن التأديب والرياضة والمنازل البرهانية
  remarksTanzeem?: string | null;     // عن التنظيم
  remarksSports?: string | null;      // عن خيمة الرياضة
  remarksMaktabat?: string | null;    // المكتبة
  remarksSkills?: string | null;      // عن الفن والمهارة
  remarksOtherExams?: string | null;  // عن الامتحانات الأخرى
  remarksCounselling?: string | null; // Counsellor 1-1 Conference Sheet (Page 4)
  counsellingNotes?: string | null;   // Counsellor 1-1 Conference Sheet Page 2 (optional)
  assignedMasoolName?: string | null; // Assigned Class Masool name
  counsellorName?: string | null;     // Assigned Counsellor name (dynamically populated)
  knowingMyself?: any;                // Legacy optional prop (Knowing Myself Assessment removed from profile display)
  khidmatPreference?: {
    khidmat?: string | null;
    business?: string | null;
    others?: string | null;
    submittedAt?: string | null;
  } | null;
}

interface Props {
  data: TalabatProfileData;
  showPrintButton?: boolean;
  initialLayout?: "a4-single" | "dossier";
  hideRemarks?: boolean;
}

function getDynamicDarajahInfo(rawGrade?: string | null, rawStandard?: string | null) {
  const combined = `${rawGrade || ""} ${rawStandard || ""}`.trim();
  const match = combined.match(/\b([1-4])\b/);
  const gradeNum = match ? match[1] : (rawGrade ? String(rawGrade).trim() : "4");

  const DARAJAH_META: Record<string, { en: string; ar: string; formal: string }> = {
    "1": { en: "Darajah 1", ar: "الدرجة الأولى", formal: "DARAJEH OOLA (GRADE 1)" },
    "2": { en: "Darajah 2 (Saniyah)", ar: "الدرجة الثانية", formal: "DARAJEH SANIYAH (GRADE 2)" },
    "3": { en: "Darajah 3 (Salisah)", ar: "الدرجة الثالثة", formal: "DARAJEH SALISAH (GRADE 3)" },
    "4": { en: "Darajah 4", ar: "الدرجة الرابعة", formal: "DARAJEH RABEA (GRADE 4)" },
  };

  const meta = DARAJAH_META[gradeNum] || {
    en: `Darajah ${gradeNum}`,
    ar: `الدرجة ${gradeNum}`,
    formal: `DARAJEH (GRADE ${gradeNum})`,
  };

  return {
    gradeNum,
    name: meta.en,
    ar: meta.ar,
    bannerTitle: `${meta.formal} • STUDENT TALABAT PROFILE`,
    badge: meta.en,
  };
}

export function TalabatProfileDocument({
  data,
  showPrintButton = true,
  initialLayout = "a4-single",
  hideRemarks = false,
}: Props) {
  const [layoutMode, setLayoutMode] = useState<"a4-single" | "dossier">(initialLayout);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const darajahInfo = getDynamicDarajahInfo(data.grade, data.standard);

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = async () => {
    try {
      setDownloadingPdf(true);
      const { default: jsPDF } = await import("jspdf");
      const { default: html2canvas } = await import("html2canvas");

      const docPages = document.querySelectorAll<HTMLElement>(".printable-document .doc-page");
      if (!docPages || docPages.length === 0) {
        window.print();
        return;
      }

      const pdf = new jsPDF({
        orientation: "p",
        unit: "mm",
        format: "a4",
        compress: true,
      });

      const printW = 210 - 8; // 202mm
      const printH = 297 - 8; // 289mm
      const margin = 4;

      for (let i = 0; i < docPages.length; i++) {
        const pageEl = docPages[i];
        const canvas = await html2canvas(pageEl, {
          scale: 2,
          useCORS: true,
          allowTaint: true,
          backgroundColor: "#ffffff",
          logging: false,
          windowWidth: 794,
          windowHeight: 1123,
          onclone: (clonedDoc: Document) => {
            clonedDoc.documentElement.classList.remove("dark");
            clonedDoc.documentElement.setAttribute("data-theme", "light");
            clonedDoc.body.style.background = "#ffffff";
            clonedDoc.body.classList.remove("dark");

            const arabicEls = clonedDoc.querySelectorAll(
              ".arabic-calligraphy, .font-alkanz, [dir='rtl']"
            );
            arabicEls.forEach((aEl) => {
              const h = aEl as HTMLElement;
              h.style.letterSpacing = "0px";
              h.style.wordSpacing = "normal";
              h.style.direction = "rtl";
              h.style.unicodeBidi = "embed";
              h.style.fontFamily =
                "'Al-Kanz', 'AL-KANZ', 'Al Kanz', 'alkanz', 'Traditional Arabic', 'Amiri', 'Noto Naskh Arabic', 'Scheherazade New', 'Segoe UI', Tahoma, Arial, sans-serif";
            });
          },
        });

        const imgData = canvas.toDataURL("image/jpeg", 0.95);
        if (i > 0) pdf.addPage("a4", "p");
        pdf.addImage(imgData, "JPEG", margin, margin, printW, printH, undefined, "FAST");
      }

      const slug = (data.name || "student-profile")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
      pdf.save(`${slug}-profile-1447.pdf`);
    } catch (err) {
      console.error("PDF generation failed:", err);
      window.print();
    } finally {
      setDownloadingPdf(false);
    }
  };

  // Helper to detect if a value is non-empty
  const isFilled = (val?: string | number | null): boolean => {
    if (val === null || val === undefined) return false;
    const str = String(val).trim();
    return str.length > 0 && str !== "—" && str !== "-" && str !== "null" && str !== "undefined";
  };

  const normalizeImgSrc = (url?: string | null): string => {
    if (!url || typeof url !== "string") return "";
    const trimmed = url.trim();
    if (!trimmed || trimmed === "null" || trimmed === "undefined") return "";
    if (trimmed.startsWith("http://") || trimmed.startsWith("https://") || trimmed.startsWith("data:") || trimmed.startsWith("/")) {
      return trimmed;
    }
    return "/" + trimmed;
  };

  // Helper to get profile image with proper fallback
  const getProfileImgSrc = (url?: string | null): string => {
    const src = normalizeImgSrc(url);
    // If it's a relative path, prepend the base URL
    if (src && !src.startsWith("http") && !src.startsWith("data:")) {
      return "/uploads" + src;
    }
    return src;
  };

  // Helper to detect if text is predominantly Arabic/Lisan al-Dawat
  const isArabicText = (text?: string | null) => {
    if (!text) return false;
    const arabicRegex = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;
    return arabicRegex.test(text);
  };

  // Filter actual strengths & weaknesses
  const editedStrengths = (data.strengths || []).map((s) => String(s || "").trim()).filter((s) => isFilled(s));
  const editedWeaknesses = (data.weaknesses || []).map((w) => String(w || "").trim()).filter((w) => isFilled(w));

  // Academic Results filtering
  const editedResults = [
    { year: "1444 H", val: data.result1444 },
    { year: "1445 H", val: data.result1445 },
    { year: "1446 H", val: data.result1446 },
    { year: "1447 H", val: data.result1447 },
  ].filter((r) => isFilled(r.val));

  // Courses filtering
  const editedCourses = [data.course1, data.course2, data.course3, data.course4]
    .map((c) => String(c || "").trim())
    .filter((c) => isFilled(c));

  // Category remarks list
  const remarkCategories = [
    {
      key: "remarksMasool",
      labelEn: data.assignedMasoolName
        ? `Class Masul Remarks (${data.assignedMasoolName})`
        : "Class Masul Remarks",
      labelAr: "المسؤول عن الفصل",
      value: data.remarksMasool || data.masoolRemarks,
    },
    {
      key: "remarksTahfeez",
      labelEn: "Tahfeez-ul-Qur'an",
      labelAr: "عن التحفيظ",
      value: data.remarksTahfeez,
    },
    {
      key: "remarksTaleem",
      labelEn: "Academic Progress & Ta'leem",
      labelAr: "عن التعليم",
      value: data.remarksTaleem,
    },
    {
      key: "remarksTadeeb",
      labelEn: "Ta'deeb & Manazil al-Burhaniyah",
      labelAr: "عن التأديب والرياضة والمنازل البرهانية",
      value: data.remarksTadeeb,
    },
    {
      key: "remarksTanzeem",
      labelEn: "Tanzeem & Punctuality",
      labelAr: "عن التنظيم",
      value: data.remarksTanzeem,
    },
    {
      key: "remarksSports",
      labelEn: "Sports & Athletics",
      labelAr: "عن خيمة الرياضة",
      value: data.remarksSports,
    },
    {
      key: "remarksMaktabat",
      labelEn: "Maktabat & Library Utilization",
      labelAr: "المكتبة",
      value: data.remarksMaktabat,
    },
    {
      key: "remarksSkills",
      labelEn: "Art, IT & Special Skills",
      labelAr: "عن الفن والمهارة",
      value: data.remarksSkills,
    },
    {
      key: "remarksOtherExams",
      labelEn: "External Board Exams",
      labelAr: "عن الامتحانات الأخرى",
      value: data.remarksOtherExams,
    },
  ];

  const editedRemarks = hideRemarks ? [] : remarkCategories.filter((cat) => isFilled(cat.value));

  // Determine section presence in "edited" mode
  const hasPersonalDetails =
    isFilled(data.name) ||
    isFilled(data.itsNo) ||
    isFilled(data.idNo) ||
    isFilled(data.jamaat) ||
    isFilled(data.vatan) ||
    isFilled(data.nationality) ||
    isFilled(data.dob) ||
    isFilled(data.age) ||
    isFilled(data.studentPhotoUrl);

  const hasFatherDetails = isFilled(data.fatherName) || isFilled(data.fatherOccupation) || isFilled(data.fatherPhotoUrl);
  const hasMotherDetails = isFilled(data.motherName) || isFilled(data.motherOccupation) || isFilled(data.motherPhotoUrl);
  const hasFamilyDetails = hasFatherDetails || hasMotherDetails;

  const hasHifz = isFilled(data.hifzYear) || isFilled(data.hifzTabaqa);
  const hasActivities = isFilled(data.activities);
  const hasOtherExams = isFilled(data.otherExams);
  const hasAcademicsDetails = editedResults.length > 0 || hasHifz || editedCourses.length > 0 || hasActivities || hasOtherExams;

  const hasSelfAssessment = editedStrengths.length > 0 || editedWeaknesses.length > 0;
  const hasAboutMyself = isFilled(data.aboutMyself);

  const hasRatings =
    !hideRemarks &&
    (data.behaviourRating != null ||
      data.communicationRating != null ||
      data.dedicationRating != null ||
      data.disciplineRating != null);

  const hasFacultyEvaluation = hasRatings || editedRemarks.length > 0;

  const hasAnyEditedData =
    hasPersonalDetails ||
    hasFamilyDetails ||
    hasAcademicsDetails ||
    hasSelfAssessment ||
    hasAboutMyself ||
    hasFacultyEvaluation;

  // Counsellor 1-1 Conference Sheet image(s) (Page 4, plus optional Page 5)
  const counsellorImages = hideRemarks
    ? []
    : [data.remarksCounselling, data.counsellingNotes]
        .filter((u): u is string => typeof u === "string" && isFilled(u))
        .map((u) => normalizeImgSrc(u))
        .filter(Boolean);
  const showCounsellorSection = !hideRemarks && (counsellorImages.length > 0 || darajahInfo.gradeNum === "4");
  const counsellorPages: Array<string | null> = showCounsellorSection
    ? (counsellorImages.length > 0 ? counsellorImages : [null])
    : [];
  const totalDocPages = hideRemarks ? 2 : 3 + counsellorPages.length;

  // Knowing Myself — 14 Compulsory Self-Reflection Questions (adaptive density so all 14 fit without clipping)
  const km = data.knowingMyself || {};
  const selfReflectionQuestions = [
    { num: 1,  accent: "border-l-emerald-600", sub: "border-emerald-200", q: "How do you respond when things get difficult?", a: km.difficultResponse },
    { num: 2,  accent: "border-l-emerald-600", sub: "border-emerald-200", q: "What makes you want to give up?", a: km.wantToGiveUp },
    { num: 3,  accent: "border-l-indigo-600",  sub: "border-indigo-200",  q: "What helps you recover after disappointment or failure?", a: km.recoverAfterDisappointment },
    { num: 4,  accent: "border-l-indigo-600",  sub: "border-indigo-200",  q: "Who do you approach when you need support?", a: km.approachForSupport },
    { num: 5,  accent: "border-l-amber-600",   sub: "border-amber-200",   q: "One obstacle you are willing to actively work on?", a: km.obstacleWillingToWorkOn },
    { num: 6,  accent: "border-l-amber-600",   sub: "border-amber-200",   q: "What kind of behavior hurts you the most?", a: km.behaviorHurtsMost },
    { num: 7,  accent: "border-l-emerald-600", sub: "border-emerald-200", q: "What do you wish others understood better about you?", a: km.wishOthersUnderstood },
    { num: 8,  accent: "border-l-emerald-600", sub: "border-emerald-200", q: "What does it mean to be a successful person?", a: km.successfulPersonMeaning },
    { num: 9,  accent: "border-l-indigo-600",  sub: "border-indigo-200",  q: "What does success look like beyond academic qualifications?", a: km.successBeyondQualifications },
    { num: 10, accent: "border-l-indigo-600",  sub: "border-indigo-200",  q: "What qualities make someone worthy of genuine respect?", a: km.qualitiesWorthyOfRespect },
    { num: 11, accent: "border-l-teal-600",    sub: "border-teal-200",    q: "Why is it important to continue learning throughout life?", a: km.continueLearningReason },
    { num: 12, accent: "border-l-teal-600",    sub: "border-teal-200",    q: "What does Khidmat mean to you personally?", a: km.khidmatMeaning },
    { num: 13, accent: "border-l-amber-600",   sub: "border-amber-200",   q: "How can you use your unique skills to benefit others?", a: km.useSkillsToBenefitOthers },
    { num: 14, accent: "border-l-amber-600",   sub: "border-amber-200",   q: "What kind of person do you want to be remembered as?", a: km.rememberedFor },
  ];
  const totalReflectionChars = selfReflectionQuestions.reduce((sum, item) => sum + String(item.a || "").length, 0);
  const reflectionDensity =
    totalReflectionChars >= 2600
      ? { gap: "gap-1.5", box: "p-1.5 px-2", qText: "text-[9.2px] leading-tight", aText: "text-[8.8px] leading-[1.24] mt-0.5" }
      : totalReflectionChars >= 1800
        ? { gap: "gap-1.5", box: "p-1.5 px-2", qText: "text-[10px] leading-tight", aText: "text-[9.6px] leading-[1.28] mt-0.5" }
        : totalReflectionChars >= 1350
          ? { gap: "gap-2", box: "p-1.5 px-2.5", qText: "text-[10.8px] leading-snug", aText: "text-[10.4px] leading-[1.33] mt-0.5" }
          : { gap: "gap-2", box: "p-2 px-2.5", qText: "text-[11.5px] leading-snug", aText: "text-[11px] leading-[1.38] mt-1" };

  return (
    <div className="talabat-profile-root w-full flex flex-col items-center bg-[var(--bg-canvas)]">
      {/* ── Top Bar (Print Controls - Hidden on Print) ── */}
      <div className="no-print mb-6 flex flex-col sm:flex-row items-center justify-between w-full max-w-[210mm] gap-3 bg-[var(--bg-surface)] p-3 rounded-xl border border-[var(--border-subtle)] shadow-lg">
        {/* Status Indicator */}
        <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-900 border border-emerald-200 text-xs font-bold">
              <FileCheck2 className="w-4 h-4 text-emerald-700" />
              <span>
                {hideRemarks
                  ? "Official 2-Page Institutional Dossier (A4)"
                  : `Official ${totalDocPages}-Page Institutional Dossier (A4)`}
              </span>
            </div>
            <span className="hidden sm:inline-block text-[11px] text-slate-500 font-medium">
              {hideRemarks
                ? "Page 1: Profile • Page 2: Knowing Myself"
                : `Page 1: Profile • Page 2: Knowing Myself • Page 3: Faculty Remarks • Page 4${counsellorPages.length > 1 ? `–${totalDocPages}` : ""}: Counsellor`}
            </span>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2">
          {showPrintButton && (
            <>
              <button
                onClick={handleDownloadPdf}
                disabled={downloadingPdf}
                type="button"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-lg shadow-sm font-bold text-xs transition-all cursor-pointer disabled:opacity-60"
              >
                {downloadingPdf ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Generating PDF...
                  </>
                ) : (
                  <>
                    <Download className="w-3.5 h-3.5" />
                    Download PDF (A4)
                  </>
                )}
              </button>
              <button
                onClick={handlePrint}
                type="button"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-lg shadow-sm font-semibold text-xs transition-all cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print
              </button>
            </>
          )}
        </div>
      </div>

      {/* ── Document Container ── */}
      <div className="w-full overflow-x-auto pb-2 print:overflow-visible print:pb-0">
        <div className="printable-document flex flex-col gap-8 w-[210mm] min-w-[210mm] mx-auto print:w-full print:min-w-0">
        {layoutMode === "a4-single" ? (
          <>
            {/* ════════════════════════════════════════════════════════════
               A4 PAGE 1: STUDENT TALABAT PROFILE (DARAJEH RABEA)
               Demographics, Family, Contact, Academics & 3 Quick Prompts
            ════════════════════════════════════════════════════════════ */}
            <div className="doc-page doc-page-single bg-white text-slate-900 font-sans border-2 border-slate-900 shadow-xl rounded-none p-5 min-h-[287mm] flex flex-col justify-between box-border">
              <div>
                {/* Institutional Header */}
                <div className="flex items-center justify-between border-b-2 border-slate-900 pb-2 mb-2 relative">
                  <div className="flex items-center gap-3">
                    <img
                      src="/logo.png"
                      alt="Darse Burhani Logo"
                      className="w-12 h-12 object-contain"
                      onError={(e) => {
                        (e.target as HTMLElement).style.display = "none";
                      }}
                    />
                    <div>
                      <h1 className="text-xl font-black tracking-wider text-slate-950 font-serif uppercase leading-tight">
                        DARSE BURHANI
                      </h1>
                      <h2 className="text-xs font-extrabold text-amber-900 tracking-wide mt-0.5">
                        {darajahInfo.bannerTitle}
                      </h2>
                      <div className="text-[11px] font-medium text-slate-500">
                        Academic Year {data.currentYear || data.year || "1448 H"} • Official Individual Record Sheet (Page 1 of {totalDocPages})
                      </div>
                    </div>
                  </div>

                  <div className="text-right flex flex-col items-end">
                    <div className="mt-1 flex items-center gap-1.5 flex-wrap justify-end">
                      <span className="text-[11px] font-bold px-2.5 py-1 rounded-md bg-slate-900 text-white shadow-2xs">
                        {darajahInfo.badge}
                      </span>
                      <span className="text-[11px] font-bold px-2.5 py-1 rounded-md bg-amber-100 text-amber-900 border border-amber-300">
                        Status: {data.studentStatus || (data.hifzYear ? "Hafiz" : "Sanah")}
                      </span>
                      <span className="text-[11px] font-bold px-2.5 py-1 rounded-md bg-emerald-100 text-emerald-900 border border-emerald-300">
                        Year: {data.currentYear || data.year || "1448 H"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Student Identity & Passport Photo Hero Row */}
                <div className="flex items-stretch gap-4 p-3 bg-slate-50/80 border border-slate-300 rounded-lg mb-2.5 shadow-2xs">
                  {/* Photo */}
                  <div className="w-[27mm] h-[34mm] bg-white border-2 border-slate-300 rounded overflow-hidden flex items-center justify-center shrink-0 shadow-2xs">
                    {isFilled(data.studentPhotoUrl) ? (
                      <img
                        src={normalizeImgSrc(data.studentPhotoUrl)}
                        alt={data.name || "Student"}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="text-center p-2 text-slate-400">
                        <GraduationCap className="w-6 h-6 mx-auto mb-0.5 text-slate-400" />
                        <span className="text-[8px] font-bold uppercase block">Photo</span>
                      </div>
                    )}
                  </div>

                  {/* Main Name & Key Identifiers (Full width, zero truncation) */}
                  <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
                    <div>
                      <h3 className="text-[21px] font-black text-slate-950 font-serif leading-snug break-words whitespace-normal">
                        {data.name || "Student Full Name"}
                      </h3>
                      <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[12px]">
                        <span className="inline-flex items-center gap-1 font-bold bg-amber-100 text-amber-950 px-2.5 py-0.5 rounded border border-amber-300 text-[12px]">
                          ITS: {data.itsNo || "—"}
                        </span>
                        <span className="font-semibold bg-white px-2.5 py-0.5 rounded border border-slate-300 text-[12px] text-slate-800">
                          Section: {data.section || "A"}
                        </span>
                        <span className="inline-flex items-center gap-1 font-bold bg-indigo-50 text-indigo-950 px-2.5 py-0.5 rounded border border-indigo-200 text-[12px]">
                          Counsellor: {isFilled(data.counsellorName) ? data.counsellorName : "To Be Assigned"}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 mt-2 pt-2 border-t border-slate-200 text-[12px] text-slate-700 font-medium">
                      <div><span className="font-bold text-slate-900">Admission Year:</span> {data.admissionYear || "1444 H"}</div>
                      <div><span className="font-bold text-slate-900">Current Year:</span> {data.currentYear || data.year || "1447 H"}</div>
                      <div><span className="font-bold text-slate-900">Student Age:</span> {data.age ? `${data.age} Years` : "—"}</div>
                    </div>
                  </div>
                </div>

                {/* Section: Complete Demographic & Institutional Profile (Stacked label/value — zero cutting) */}
                <div className="border border-slate-300 rounded-lg overflow-hidden bg-white mb-2.5 shadow-2xs">
                  <div className="bg-slate-900 text-white px-3.5 py-1.5 flex items-center justify-between">
                    <span className="font-bold text-xs uppercase tracking-wider">
                      Student Demographic &amp; Institutional Profile
                    </span>
                    <span className="text-xs text-amber-300 font-mono">official student dossier</span>
                  </div>
                  <div className="grid grid-cols-2 text-xs leading-snug divide-y divide-x divide-slate-200">
                    <div className="flex flex-col justify-center gap-0.5 px-3.5 py-2 bg-slate-50/70 min-w-0">
                      <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500">Student Name</span>
                      <span className="font-bold text-[12.5px] text-slate-950 break-words whitespace-normal">{data.name || "—"}</span>
                    </div>
                    <div className="flex flex-col justify-center gap-0.5 px-3.5 py-2 min-w-0">
                      <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500">Student ITS &amp; Counsellor</span>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                        <span className="font-mono font-bold text-[12.5px] text-slate-950">{data.itsNo || "—"}</span>
                        {isFilled(data.counsellorName) && (
                          <span className="text-[11.5px] font-bold text-indigo-900 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                            Counsellor: {data.counsellorName}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col justify-center gap-0.5 px-3.5 py-2 min-w-0">
                      <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500">Father Name</span>
                      <span className="font-bold text-[12px] text-slate-950 flex items-center gap-2 min-w-0">
                        {isFilled(data.fatherPhotoUrl) && (
                          <img
                            src={getProfileImgSrc(data.fatherPhotoUrl)}
                            alt="Father"
                            className="w-6 h-6 rounded-full object-cover border border-slate-400 shrink-0"
                            onError={(e: any) => { e.target.style.display = "none"; }}
                          />
                        )}
                        <span className="break-words whitespace-normal">{data.fatherName || "—"}</span>
                      </span>
                    </div>
                    <div className="flex flex-col justify-center gap-0.5 px-3.5 py-2 bg-slate-50/70 min-w-0">
                      <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500">Father&apos;s Occupation</span>
                      <span className="font-medium text-[12px] text-slate-900 break-words whitespace-normal">{data.fatherOccupation || "—"}</span>
                    </div>

                    <div className="flex flex-col justify-center gap-0.5 px-3.5 py-2 bg-slate-50/70 min-w-0">
                      <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500">Mother Name</span>
                      <span className="font-bold text-[12px] text-slate-950 flex items-center gap-2 min-w-0">
                        {isFilled(data.motherPhotoUrl) && (
                          <img
                            src={getProfileImgSrc(data.motherPhotoUrl)}
                            alt="Mother"
                            className="w-6 h-6 rounded-full object-cover border border-slate-400 shrink-0"
                            onError={(e: any) => { e.target.style.display = "none"; }}
                          />
                        )}
                        <span className="break-words whitespace-normal">{data.motherName || "—"}</span>
                      </span>
                    </div>
                    <div className="flex flex-col justify-center gap-0.5 px-3.5 py-2 min-w-0">
                      <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500">Mother&apos;s Occupation</span>
                      <span className="font-medium text-[12px] text-slate-900 break-words whitespace-normal">{data.motherOccupation || "Homemaker"}</span>
                    </div>

                    <div className="flex items-center justify-between gap-3 px-3.5 py-2">
                      <span className="font-bold text-slate-600 shrink-0">Student&apos;s Standard:</span>
                      <span className="font-bold text-slate-950 text-right">{data.standard || darajahInfo.badge}</span>
                    </div>
                    <div className="flex items-center justify-between gap-3 px-3.5 py-2 bg-slate-50/70">
                      <span className="font-bold text-slate-600 shrink-0">Class Section:</span>
                      <span className="font-bold text-slate-950 text-right">{data.section || "A"}</span>
                    </div>

                    <div className="flex items-center justify-between gap-3 px-3.5 py-2 bg-slate-50/70">
                      <span className="font-bold text-slate-600 shrink-0">Student Status:</span>
                      <span className="font-bold text-slate-950 text-right">{data.studentStatus || (data.hifzYear ? "Hafiz" : "Sanah")}</span>
                    </div>
                    <div className="flex items-center justify-between gap-3 px-3.5 py-2">
                      <span className="font-bold text-slate-600 shrink-0">Admission Year:</span>
                      <span className="font-medium text-slate-900 text-right">{data.admissionYear || "1444 H"}</span>
                    </div>

                    <div className="flex items-center justify-between gap-3 px-3.5 py-2">
                      <span className="font-bold text-slate-600 shrink-0">Current Year:</span>
                      <span className="font-medium text-slate-900 text-right">{data.currentYear || data.year || "1447 H"}</span>
                    </div>
                    <div className="flex items-center justify-between gap-3 px-3.5 py-2 bg-slate-50/70">
                      <span className="font-bold text-slate-600 shrink-0">Student Age:</span>
                      <span className="font-medium text-slate-900 text-right">{data.age ? `${data.age} Years` : "—"}</span>
                    </div>

                    <div className="flex items-center justify-between gap-3 px-3.5 py-2 bg-slate-50/70">
                      <span className="font-bold text-slate-600 shrink-0">Watan:</span>
                      <span className="font-medium text-slate-900 text-right break-words whitespace-normal">{data.vatan || data.watan || "—"}</span>
                    </div>
                    <div className="flex items-center justify-between gap-3 px-3.5 py-2">
                      <span className="font-bold text-slate-600 shrink-0">Resident City:</span>
                      <span className="font-medium text-slate-900 text-right break-words whitespace-normal">{data.jamaat || data.residentCity || "—"}</span>
                    </div>

                    <div className="flex flex-col justify-center gap-0.5 px-3.5 py-2 min-w-0">
                      <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500">Mobile Number</span>
                      <span className="font-medium text-[12px] text-slate-900 break-words whitespace-normal">{data.mobileNumber || "—"}</span>
                    </div>
                    <div className="flex flex-col justify-center gap-0.5 px-3.5 py-2 bg-slate-50/70 min-w-0">
                      <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500">Email ID</span>
                      <span className="font-medium text-[12px] text-slate-900 break-all whitespace-normal leading-snug">{data.email || "—"}</span>
                    </div>

                    <div className="col-span-2 flex items-center justify-between gap-3 px-3.5 py-2 bg-amber-50/40">
                      <span className="font-bold text-amber-950 shrink-0">External Schooling Status:</span>
                      <span className="font-bold text-slate-900 text-right break-words whitespace-normal">{data.externalSchooling || "Regular Darse Burhani"}</span>
                    </div>

                    <div className="col-span-2 flex flex-col justify-center gap-0.5 px-3.5 py-2">
                      <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500">Address</span>
                      <span className="font-medium text-[12px] text-slate-800 leading-snug break-words whitespace-normal">{data.address || "—"}</span>
                    </div>
                  </div>
                </div>

                {/* Special Prompts: Rabea Talabat Reflections & Passions */}
                <div className="border border-amber-300 bg-amber-50/40 rounded-lg p-2.5 mb-3 shadow-2xs">
                  <div className="flex items-center justify-between border-b border-amber-300/70 pb-1 mb-2">
                    <span className="font-black text-[12px] text-amber-950 uppercase tracking-wider flex items-center gap-1.5">
                      ★ Talabat Personal Reflections &amp; Passions ({darajahInfo.name})
                    </span>
                    <span className="text-[10px] font-bold text-amber-900 bg-amber-100 px-2 py-0.5 rounded border border-amber-300">
                      Student Reflection Prompts
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5 text-[11.5px]">
                    <div className="bg-white p-2 px-2.5 rounded border border-amber-200/80 shadow-2xs flex flex-col justify-between">
                      <div className="font-bold text-amber-950 text-[11px] mb-1">
                        1. I am really Good at ...
                      </div>
                      <div className="text-slate-900 font-medium pl-2 border-l-2 border-amber-500 leading-snug py-0.5">
                        {isFilled(data.reallyGoodAt) ? data.reallyGoodAt : "—"}
                      </div>
                    </div>

                    <div className="bg-white p-2 px-2.5 rounded border border-indigo-200/80 shadow-2xs flex flex-col justify-between">
                      <div className="font-bold text-indigo-950 text-[11px] mb-1">
                        2. I love to study about ...
                      </div>
                      <div className="text-slate-900 font-medium pl-2 border-l-2 border-indigo-500 leading-snug py-0.5">
                        {isFilled(data.loveToStudy) ? data.loveToStudy : "—"}
                      </div>
                    </div>

                    <div className="bg-white p-2 px-2.5 rounded border border-emerald-200/80 shadow-2xs flex flex-col justify-between">
                      <div className="font-bold text-emerald-950 text-[11px] mb-1">
                        3. I really love to ..... For Fun
                      </div>
                      <div className="text-slate-900 font-medium pl-1.5 border-l-2 border-emerald-500 leading-snug py-0.5">
                        {isFilled(data.loveForFun) ? data.loveForFun : "—"}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Section: Strengths, Aspirations & Obstacles Summary */}
                <div className="border border-slate-300 rounded-lg p-2 bg-white mb-2 shadow-2xs">
                  <div className="grid grid-cols-12 gap-2 mb-1.5">
                    {/* Greatest Strengths */}
                    <div className="col-span-4 bg-emerald-50/50 border border-emerald-200 rounded-md p-1.5">
                      <div className="flex items-center justify-between border-b border-emerald-200/80 pb-0.5 mb-1">
                        <span className="font-black text-[11px] text-emerald-950 uppercase tracking-wide">
                          ★ 3 Greatest Strengths
                        </span>
                      </div>
                      <div className="space-y-1 text-[11px] text-slate-800">
                        <div className="flex items-start gap-1">
                          <span className="font-bold text-emerald-700">1.</span>
                          <span className="font-medium text-slate-900 leading-tight break-words">
                            {data.knowingMyself?.threeStrengths?.[0] || data.reallyGoodAt || "—"}
                          </span>
                        </div>
                        <div className="flex items-start gap-1">
                          <span className="font-bold text-emerald-700">2.</span>
                          <span className="font-medium text-slate-900 leading-tight break-words">
                            {data.knowingMyself?.threeStrengths?.[1] || "—"}
                          </span>
                        </div>
                        <div className="flex items-start gap-1">
                          <span className="font-bold text-emerald-700">3.</span>
                          <span className="font-medium text-slate-900 leading-tight break-words">
                            {data.knowingMyself?.threeStrengths?.[2] || "—"}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Things Enjoyed */}
                    <div className="col-span-4 bg-indigo-50/50 border border-indigo-200 rounded-md p-1.5">
                      <div className="flex items-center justify-between border-b border-indigo-200/80 pb-0.5 mb-1">
                        <span className="font-black text-[11px] text-indigo-950 uppercase tracking-wide">
                          ★ 3 Things I Enjoy Most
                        </span>
                      </div>
                      <div className="space-y-1 text-[11px] text-slate-800">
                        <div className="flex items-start gap-1">
                          <span className="font-bold text-indigo-700">1.</span>
                          <span className="font-medium text-slate-900 leading-tight break-words">
                            {data.knowingMyself?.threeThingsEnjoy?.[0] || data.loveForFun || "—"}
                          </span>
                        </div>
                        <div className="flex items-start gap-1">
                          <span className="font-bold text-indigo-700">2.</span>
                          <span className="font-medium text-slate-900 leading-tight break-words">
                            {data.knowingMyself?.threeThingsEnjoy?.[1] || "—"}
                          </span>
                        </div>
                        <div className="flex items-start gap-1">
                          <span className="font-bold text-indigo-700">3.</span>
                          <span className="font-medium text-slate-900 leading-tight break-words">
                            {data.knowingMyself?.threeThingsEnjoy?.[2] || "—"}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Core Accomplishment & Role Model */}
                    <div className="col-span-4 bg-amber-50/50 border border-amber-200 rounded-md p-1.5 flex flex-col justify-between">
                      <div>
                        <div className="font-black text-[11px] text-amber-950 uppercase tracking-wide border-b border-amber-200/80 pb-0.5 mb-1">
                          ★ Aspirations &amp; Mentorship
                        </div>
                        <div className="space-y-1 text-[10.5px]">
                          <div>
                            <span className="font-bold text-slate-700">Accomplishment: </span>
                            <span className="font-medium text-slate-900 leading-tight break-words">
                              {data.knowingMyself?.proudAccomplishment || "—"}
                            </span>
                          </div>
                          <div>
                            <span className="font-bold text-slate-700">To Improve: </span>
                            <span className="font-medium text-slate-900 leading-tight break-words">
                              {data.knowingMyself?.improveBetterAt || "—"}
                            </span>
                          </div>
                          <div>
                            <span className="font-bold text-slate-700">Role Model: </span>
                            <span className="font-medium text-slate-900 leading-tight break-words">
                              {data.knowingMyself?.admirePersonWhy || "—"}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Obstacles Identified Strip */}
                  <div className="bg-slate-50 border border-slate-200 rounded-md px-2 py-1 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold text-[10.5px] text-slate-900 uppercase tracking-wider shrink-0">
                        Obstacles Identified:
                      </span>
                      {Array.isArray(data.knowingMyself?.selectedObstacles) && data.knowingMyself.selectedObstacles.length > 0 ? (
                        data.knowingMyself.selectedObstacles.map((obs: string, idx: number) => (
                          <span
                            key={idx}
                            className="text-[10.5px] font-bold px-2 py-0.5 rounded bg-slate-900 text-white shadow-2xs"
                          >
                            {obs}
                          </span>
                        ))
                      ) : (
                        <span className="text-[10.5px] italic text-slate-400">None selected</span>
                      )}
                      {data.knowingMyself?.otherObstacle && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                          Other: {data.knowingMyself.otherObstacle}
                        </span>
                      )}
                    </div>

                    <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-1.5 py-0.5 rounded border border-emerald-300 shrink-0">
                      {data.knowingMyself?.submittedAt ? "✓ Compulsory Assessment Verified" : "Institutional Record"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Footer (Page 1) */}
              <div className="pt-2 border-t-2 border-slate-900">
                <div className="flex items-center justify-between text-[10.5px] text-slate-500">
                  <span>Darse Burhani Official Institutional Record • {darajahInfo.badge} • {data.currentYear || data.year || "1448 H"}</span>
                  <span className="font-bold text-slate-700">Page 1 of {totalDocPages}</span>
                </div>
              </div>
            </div>

            {/* ════════════════════════════════════════════════════════════
             A4 PAGE 2: KNOWING MYSELF — MY IDENTITY AND ASPIRATIONS
             The 14 Compulsory Self-Reflection Questions
          ════════════════════════════════════════════════════════════ */}
            <div className="doc-page doc-page-page2 bg-white text-slate-900 font-sans border-2 border-slate-900 shadow-xl rounded-none p-5 min-h-[287mm] flex flex-col justify-between box-border print:mt-0 mt-8">
              <div>
                {/* Institutional Header */}
                <div className="flex items-center gap-3 border-b-2 border-slate-900 pb-2.5 mb-3">
                  <img
                    src="/logo.png"
                    alt="Darse Burhani Logo"
                    className="w-12 h-12 object-contain shrink-0"
                    onError={(e) => {
                      (e.target as HTMLElement).style.display = "none";
                    }}
                  />
                  <div className="min-w-0">
                    <h1 className="text-xl font-black tracking-wider text-slate-950 font-serif uppercase leading-tight">
                      DARSE BURHANI
                    </h1>
                    <h2 className="text-xs font-extrabold text-amber-900 tracking-wide mt-0.5 whitespace-nowrap">
                      KNOWING MYSELF: MY IDENTITY AND ASPIRATIONS
                    </h2>
                    <div className="text-xs font-medium text-slate-500 whitespace-nowrap">
                      {darajahInfo.name} • Student Self-Reflection Questionnaire (Page 2 of {totalDocPages})
                    </div>
                  </div>
                </div>

                {/* Section Header Banner */}
                <div className="bg-slate-900 text-white px-3 py-1.5 rounded-lg mb-2 flex items-center justify-between">
                  <span className="font-extrabold text-[11px] uppercase tracking-wider flex items-center gap-1.5 text-amber-300">
                    ★ Self-Reflection Questionnaire (14 Compulsory Questions)
                  </span>
                  <span className="text-[10.5px] font-semibold text-slate-300">
                    Standard Darse Burhani Taherabad {darajahInfo.name} Evaluation
                  </span>
                </div>

                {/* In-Depth Self-Reflections — All 14 Compulsory Questions Grid (Adaptive density, zero clipping) */}
                <div className={`grid grid-cols-2 ${reflectionDensity.gap}`}>
                  {selfReflectionQuestions.map((item) => (
                    <div
                      key={item.num}
                      className={`${reflectionDensity.box} rounded-lg bg-slate-50 border border-slate-200 border-l-[3.5px] ${item.accent} flex flex-col justify-start`}
                    >
                      <div className={`font-bold text-slate-950 ${reflectionDensity.qText}`}>
                        {item.num}. {item.q}
                      </div>
                      <div className={`text-slate-900 font-medium pl-1.5 border-l ${item.sub} whitespace-pre-wrap break-words ${reflectionDensity.aText}`}>
                        {isFilled(item.a) ? item.a : "—"}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Khidmat & Future Preference (Araz) — Dynamic Highlighted Card below Q13 & Q14 */}
                {(() => {
                  const kVal = String(data.khidmatPreference?.khidmat || "").trim();
                  const bVal = String(data.khidmatPreference?.business || "").trim();
                  const oVal = String(data.khidmatPreference?.others || "").trim();
                  const kYes = kVal.toLowerCase() === "yes";
                  const kNo = kVal.toLowerCase() === "no";
                  const bYes = bVal.toLowerCase() === "yes";
                  const bNo = bVal.toLowerCase() === "no";
                  const hasResp = Boolean(kVal || bVal || isFilled(oVal));
                  const summaryLabel = !hasResp
                    ? "Pending Form Response"
                    : kYes && bYes
                      ? "Khidmat + Business Araz"
                      : kYes
                        ? "Khidmat Araz"
                        : bYes
                          ? "Business Araz"
                          : "Preference Recorded";
                  const cardBorder = kYes
                    ? "border-emerald-500 bg-emerald-50/50"
                    : bYes
                      ? "border-indigo-500 bg-indigo-50/50"
                      : "border-slate-300 bg-slate-50/60";
                  const headerBg = kYes
                    ? "bg-emerald-900 text-white"
                    : bYes
                      ? "bg-indigo-900 text-white"
                      : "bg-slate-800 text-white";

                  return (
                    <div className={`border-2 ${cardBorder} rounded-lg overflow-hidden mt-2 shadow-2xs`}>
                      <div className={`${headerBg} px-3 py-1 flex items-center justify-between`}>
                        <span className="font-extrabold text-xs uppercase tracking-wider">
                          ★ Future Preference &amp; Khidmat Araz
                        </span>
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded bg-white/15 text-amber-200">
                          {summaryLabel}
                        </span>
                      </div>
                      <div className="px-3 py-1.5 flex flex-wrap items-center justify-between gap-x-5 gap-y-1.5 text-xs">
                        <div className="flex items-center gap-5 shrink-0">
                          <span className="inline-flex items-center gap-2 font-bold text-slate-900">
                            Khidmat Waste Araz:
                            <span
                              className={`px-3 py-0.5 rounded-md font-extrabold text-xs shadow-2xs ${
                                kYes
                                  ? "bg-emerald-600 text-white"
                                  : kNo
                                    ? "bg-rose-600 text-white"
                                    : "bg-slate-200 text-slate-600"
                              }`}
                            >
                              {kVal ? kVal.toUpperCase() : "—"}
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-2 font-bold text-slate-900">
                            Business Waste Araz:
                            <span
                              className={`px-3 py-0.5 rounded-md font-extrabold text-xs shadow-2xs ${
                                bYes
                                  ? "bg-indigo-600 text-white"
                                  : bNo
                                    ? "bg-slate-200 text-slate-800"
                                    : "bg-slate-200 text-slate-600"
                              }`}
                            >
                              {bVal ? bVal.toUpperCase() : "—"}
                            </span>
                          </span>
                        </div>
                        <div className="flex items-baseline gap-2 min-w-0 flex-1 justify-end text-right">
                          <span className="font-extrabold text-slate-800 shrink-0">Other Preference:</span>
                          <span className="font-semibold text-slate-950 bg-white px-3 py-1 rounded border border-slate-300 leading-snug text-left break-words whitespace-normal">
                            {isFilled(oVal) ? oVal : "—"}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Footer (Page 2) */}
              <div className="pt-2 border-t-2 border-slate-900">
                <div className="flex items-center justify-between text-[10.5px] text-slate-500">
                  <span>Knowing Myself Assessment • Darse Burhani Official Dossier • {darajahInfo.badge}</span>
                  <span className="font-bold text-slate-700">Page 2 of {totalDocPages}</span>
                </div>
              </div>
            </div>

            {/* ════════════════════════════════════════════════════════════
                A4 PAGE 3: ADMINISTRATION & FACULTY COLLECTIVE EVALUATION
                Ratings Table & 10 Department Remarks
            ════════════════════════════════════════════════════════════ */}
            {!hideRemarks && (
            <div className="doc-page doc-page-page3 bg-white text-slate-900 font-sans border-2 border-slate-900 shadow-xl rounded-none p-5 min-h-[287mm] flex flex-col justify-between box-border print:mt-0 mt-8">
              <div className="flex flex-col flex-1 min-h-0">
                {/* Institutional Header */}
                <div className="flex items-center gap-3 border-b-2 border-slate-900 pb-2.5 mb-3.5 shrink-0">
                  <img
                    src="/logo.png"
                    alt="Darse Burhani Logo"
                    className="w-12 h-12 object-contain shrink-0"
                    onError={(e) => {
                      (e.target as HTMLElement).style.display = "none";
                    }}
                  />
                  <div className="min-w-0">
                    <h1 className="text-xl font-black tracking-wider text-slate-950 font-serif uppercase leading-tight">
                      DARSE BURHANI
                    </h1>
                    <h2 className="text-xs font-extrabold text-amber-900 tracking-wide mt-0.5 whitespace-nowrap">
                      FACULTY &amp; ADMINISTRATION COLLECTIVE EVALUATION
                    </h2>
                    <div className="text-xs font-medium text-slate-500 whitespace-nowrap">
                      {darajahInfo.name} • 10-Department Institutional Remarks &amp; Ratings (Page 3 of {totalDocPages})
                    </div>
                  </div>
                </div>

                {/* 4 Ratings Table */}
                <div className="border border-slate-900 rounded-lg overflow-hidden mb-3.5 shrink-0">
                  <div className="bg-[#ddebf7] border-b border-slate-900 text-center py-2 font-bold text-[12px] uppercase tracking-wider text-slate-900">
                    BEHAVIOUR &amp; PERFORMANCE RATINGS (SCALE 1 - 5)
                  </div>
                  <div className="grid grid-cols-4 divide-x divide-slate-800 text-center bg-white">
                    <div className="p-2.5">
                      <div className="text-[11.5px] font-bold text-slate-600 uppercase tracking-wide">Behaviour</div>
                      <div className="text-lg font-black text-amber-600 mt-1">
                        {data.behaviourRating ? `★ ${data.behaviourRating} / 5` : "— / 5"}
                      </div>
                    </div>
                    <div className="p-2.5">
                      <div className="text-[11.5px] font-bold text-slate-600 uppercase tracking-wide">Communication</div>
                      <div className="text-lg font-black text-amber-600 mt-1">
                        {data.communicationRating ? `★ ${data.communicationRating} / 5` : "— / 5"}
                      </div>
                    </div>
                    <div className="p-2.5">
                      <div className="text-[11.5px] font-bold text-slate-600 uppercase tracking-wide">Dedication</div>
                      <div className="text-lg font-black text-amber-600 mt-1">
                        {data.dedicationRating ? `★ ${data.dedicationRating} / 5` : "— / 5"}
                      </div>
                    </div>
                    <div className="p-2.5">
                      <div className="text-[11.5px] font-bold text-slate-600 uppercase tracking-wide">Discipline</div>
                      <div className="text-lg font-black text-amber-600 mt-1">
                        {data.disciplineRating ? `★ ${data.disciplineRating} / 5` : "— / 5"}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 10 Department Remarks Grid */}
                <div className="border border-slate-900 rounded-lg overflow-hidden bg-white flex-1 flex flex-col min-h-0">
                  <div className="bg-slate-900 text-white px-3.5 py-2 flex items-center justify-between text-[12px] font-bold uppercase tracking-wider shrink-0">
                    <span>Department &amp; Faculty Evaluation Remarks</span>
                    <span className="font-alkanz text-amber-300 text-sm" dir="rtl">ملاحظات الأساتذة والمسؤولين</span>
                  </div>
                  <div className="divide-y divide-slate-300 flex-1 flex flex-col justify-between">
                    {remarkCategories.map((cat, idx) => (
                      <div key={cat.key} className="grid grid-cols-12 flex-1 min-h-[40px] items-stretch">
                        <div className="col-span-3 sm:col-span-3 bg-slate-50/90 px-3 py-1.5 border-r border-slate-300 flex flex-col justify-center">
                          <span className="font-alkanz text-[13.5px] font-bold text-slate-900 leading-tight" dir="rtl">
                            {idx + 1}. {cat.labelAr}
                          </span>
                          <span className="text-[10.5px] text-slate-600 font-sans mt-0.5 leading-snug">{cat.labelEn}</span>
                        </div>
                        <div
                          className={`col-span-9 sm:col-span-9 px-4 py-1.5 leading-relaxed text-right flex items-center justify-end font-alkanz text-[13.5px] text-slate-900 ${
                            !isFilled(cat.value) ? "italic text-slate-400" : ""
                          }`}
                          dir="rtl"
                        >
                          {isFilled(cat.value) ? cat.value : "— لا توجد ملاحظات مسجلة —"}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Page 3 Footer */}
              <div className="pt-2.5 mt-3 border-t-2 border-slate-900 shrink-0">
                <div className="flex items-center justify-between text-[10.5px] text-slate-500">
                  <span>Darse Burhani Official Dossier • {darajahInfo.badge} • Academic Year {data.currentYear || data.year || "1448 H"}</span>
                  <span className="font-bold text-slate-700">Page 3 of {totalDocPages}</span>
                </div>
              </div>
            </div>
            )}

            {/* ════════════════════════════════════════════════════════════
                A4 PAGE 4 (+ optional PAGE 5): COUNSELLOR REMARKS
                Student 1-1 Conference Profile Scanned Sheet(s)
            ════════════════════════════════════════════════════════════ */}
            {!hideRemarks && counsellorPages.map((imgSrc, idx) => {
              const pageNum = 4 + idx;
              const isLastCounsellor = idx === counsellorPages.length - 1;
              return (
                <div
                  key={`counsellor-page-${pageNum}`}
                  className={`doc-page doc-page-page4 ${!isLastCounsellor ? "doc-page-break-after" : ""} bg-white text-slate-900 font-sans border-2 border-slate-900 shadow-xl rounded-none p-5 min-h-[287mm] flex flex-col justify-between box-border print:mt-0 mt-8`}
                >
                  {/* Institutional Header */}
                  <div className="flex items-center justify-between gap-3 border-b-2 border-slate-900 pb-2.5 mb-3 shrink-0">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src="/logo.png"
                        alt="Darse Burhani Logo"
                        className="w-12 h-12 object-contain shrink-0"
                        onError={(e) => {
                          (e.target as HTMLElement).style.display = "none";
                        }}
                      />
                      <div className="min-w-0">
                        <h1 className="text-xl font-black tracking-wider text-slate-950 font-serif uppercase leading-tight">
                          DARSE BURHANI
                        </h1>
                        <h2 className="text-xs font-extrabold text-amber-900 tracking-wide mt-0.5">
                          COUNSELLOR REMARKS &amp; 1-ON-1 CONFERENCE PROFILE{counsellorPages.length > 1 ? ` (SHEET ${idx + 1} OF ${counsellorPages.length})` : ""}
                        </h2>
                        <div className="text-xs font-medium text-slate-500">
                          {darajahInfo.name} • Individual Counselling Notes (Page {pageNum} of {totalDocPages})
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-md bg-indigo-50 text-indigo-950 border border-indigo-200">
                        Counsellor: {isFilled(data.counsellorName) ? data.counsellorName : "To Be Assigned"}
                      </span>
                    </div>
                  </div>

                  {/* Full-page Counsellor Scan Frame */}
                  <div className="flex-1 min-h-0 flex items-center justify-center border border-slate-300 rounded-lg bg-slate-50/60 p-2 overflow-hidden">
                    {imgSrc ? (
                      <img
                        src={imgSrc}
                        alt={`Counsellor Remarks — ${data.name || "Student"}${counsellorPages.length > 1 ? ` (Page ${idx + 1})` : ""}`}
                        className="max-h-full max-w-full w-auto h-auto object-contain rounded shadow-xs bg-white"
                      />
                    ) : (
                      <div className="text-center p-8 text-slate-400">
                        <User className="w-10 h-10 mx-auto mb-2 text-slate-300" />
                        <div className="text-sm font-bold text-slate-500">No Counsellor Conference Sheet Attached</div>
                        <div className="text-xs text-slate-400 mt-1">
                          Counsellor 1-on-1 conference notes have not been uploaded for this student yet.
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Footer (Page 4+) */}
                  <div className="pt-2 border-t-2 border-slate-900 mt-2 shrink-0">
                    <div className="flex items-center justify-between text-[10.5px] text-slate-500">
                      <span>Darse Burhani Counsellor Record • {darajahInfo.badge} • Academic Year {data.currentYear || data.year || "1448 H"}</span>
                      <span className="font-bold text-slate-700">Page {pageNum} of {totalDocPages}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </>
        ) : (
          /* ════════════════════════════════════════════════════════════
             DOCUMENT VIEW: EDITED SECTIONS ONLY (FULL DOSSIER)
          ════════════════════════════════════════════════════════════ */
          <div className="doc-page bg-white text-[var(--text-primary)] font-medium border border-slate-300 shadow-xl rounded-sm p-6 sm:p-9 min-h-[297mm] flex flex-col justify-between box-border">
            <div>
              {/* ── Top Header ── */}
              <div className="flex items-start justify-between border-b pb-4 mb-4 relative">
                {/* Emblem / Logo */}
                <div className="flex items-center gap-3">
                  <img
                    src="/logo.png"
                    alt="Darse Burhani Logo"
                    className="w-16 h-16 object-contain"
                    onError={(e) => {
                      (e.target as HTMLElement).style.display = "none";
                    }}
                  />
                </div>

                {/* Institution & Title */}
                <div className="text-center flex-1 px-2">
                  <h1 className="text-xl sm:text-2xl font-bold tracking-wide text-[#1c1c1c] font-serif uppercase">
                    Darse Burhani
                  </h1>
                  <h2 className="text-base sm:text-lg font-extrabold text-[#1c1c1c] tracking-wider mt-0.5">
                    TALABAT PROFILE – {data.year || "1447 H"}
                  </h2>
                  <div className="text-[11px] font-semibold text-[var(--text-secondary)] font-medium mt-0.5">
                    Academic Year 1447 H • Yearly Profile Submission
                  </div>
                </div>

                {/* Right: Further Education Banner & Status Badge */}
                <div className="text-right flex flex-col items-end">
                  <div className="flex items-center gap-2">
                    <div className="text-right">
                      <span className="block text-[11px] font-bold text-[#1c1c1c]">Further</span>
                      <span className="block text-[11px] font-bold text-[#1c1c1c]">Education:</span>
                    </div>
                    <span className="text-base font-bold text-[#1c1c1c] font-alkanz dir-rtl" dir="rtl">
                      توجيه الطالب
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${data.status === "SUBMITTED"
                        ? "bg-[var(--gold-light)] text-[var(--gold-800)] border-emerald-300"
                        : data.status === "REVIEWED"
                          ? "bg-blue-50 text-blue-800 border-blue-300"
                          : "bg-[var(--gold-light)] text-[var(--gold-800)] border-[var(--gold-300)]"
                        }`}
                    >
                      {data.status === "REVIEWED"
                        ? "Reviewed"
                        : data.status === "SUBMITTED"
                          ? "Submitted"
                          : data.status === "DRAFT"
                            ? "Draft"
                            : "Profile"}
                    </span>
                  </div>
                </div>
              </div>

              {/* ── Empty State: Nothing edited yet ── */}
              {!hasAnyEditedData && (
                <div className="p-12 text-center bg-[var(--gold-light)] border border-dashed border-[var(--border-subtle)] rounded-xl my-8">
                  <GraduationCap className="w-12 h-12 text-slate-400 mx-auto mb-3" />
                  <h3 className="font-bold text-slate-800 text-base">No Profile Information Edited Yet</h3>
                  <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto mt-1 leading-relaxed">
                    This student has not yet entered or submitted details for the 1447 H Yearly Profile.
                    Once edited by the student or faculty, the submitted fields will appear here.
                  </p>
                </div>
              )}

              {/* ── 1. PERSONAL DETAILS (Only if edited) ── */}
              {hasPersonalDetails && (
                <div className="mb-4">
                  <div className="bg-[#ddebf7] border border-slate-800 text-center py-1 font-bold text-xs uppercase tracking-wider text-[var(--text-primary)] font-medium">
                    PERSONAL DETAILS
                  </div>
                  <div className="border-x border-b border-slate-800 flex flex-row">
                    {/* Photo Cell (Only if uploaded) */}
                    {isFilled(data.studentPhotoUrl) && (
                      <div className="w-28 sm:w-32 min-h-[110px] p-2 border-r border-slate-800 flex items-center justify-center bg-slate-50 shrink-0">
                        <img
                          src={normalizeImgSrc(data.studentPhotoUrl)}
                          alt={data.name || "Student"}
                          className="w-full h-28 object-cover rounded shadow-xs border border-slate-200"
                        />
                      </div>
                    )}

                    {/* Info Fields Grid */}
                    <div className="flex-1 grid grid-cols-12 text-xs divide-y divide-slate-800">
                      {isFilled(data.name) && (
                        <div className="col-span-12 flex items-center">
                          <div className="w-24 sm:w-28 font-semibold p-1.5 bg-slate-50 border-r border-slate-800">Name:</div>
                          <div className="flex-1 p-1.5 font-bold text-[var(--text-primary)] font-medium">{data.name}</div>
                        </div>
                      )}

                      {(isFilled(data.itsNo) || isFilled(data.idNo)) && (
                        <>
                          {isFilled(data.itsNo) && (
                            <div className={`${isFilled(data.idNo) ? "col-span-12 sm:col-span-6 border-r-0 sm:border-r" : "col-span-12"} flex items-center border-slate-800`}>
                              <div className="w-24 sm:w-28 font-semibold p-1.5 bg-slate-50 border-r border-slate-800">ITS No.:</div>
                              <div className="flex-1 p-1.5 font-bold font-mono">{data.itsNo}</div>
                            </div>
                          )}
                          {isFilled(data.idNo) && (
                            <div className={`${isFilled(data.itsNo) ? "col-span-12 sm:col-span-6" : "col-span-12"} flex items-center border-slate-800`}>
                              <div className="w-24 sm:w-28 font-semibold p-1.5 bg-slate-50 border-r border-slate-800">ID No.:</div>
                              <div className="flex-1 p-1.5 font-bold font-mono">{data.idNo}</div>
                            </div>
                          )}
                        </>
                      )}

                      {(isFilled(data.jamaat) || isFilled(data.vatan)) && (
                        <>
                          {isFilled(data.jamaat) && (
                            <div className={`${isFilled(data.vatan) ? "col-span-12 sm:col-span-6 border-r-0 sm:border-r" : "col-span-12"} flex items-center border-slate-800`}>
                              <div className="w-24 sm:w-28 font-semibold p-1.5 bg-slate-50 border-r border-slate-800">Jamaat:</div>
                              <div className="flex-1 p-1.5 font-medium">{data.jamaat}</div>
                            </div>
                          )}
                          {isFilled(data.vatan) && (
                            <div className={`${isFilled(data.jamaat) ? "col-span-12 sm:col-span-6" : "col-span-12"} flex items-center border-slate-800`}>
                              <div className="w-24 sm:w-28 font-semibold p-1.5 bg-slate-50 border-r border-slate-800">Vatan:</div>
                              <div className="flex-1 p-1.5 font-medium">{data.vatan}</div>
                            </div>
                          )}
                        </>
                      )}

                      {(isFilled(data.nationality) || isFilled(data.dob) || isFilled(data.age)) && (
                        <>
                          {isFilled(data.nationality) && (
                            <div className={`${(isFilled(data.dob) || isFilled(data.age)) ? "col-span-12 sm:col-span-6 border-r-0 sm:border-r" : "col-span-12"} flex items-center border-slate-800`}>
                              <div className="w-24 sm:w-28 font-semibold p-1.5 bg-slate-50 border-r border-slate-800">Nationality:</div>
                              <div className="flex-1 p-1.5">{data.nationality}</div>
                            </div>
                          )}
                          {(isFilled(data.dob) || isFilled(data.age)) && (
                            <div className={`${isFilled(data.nationality) ? "col-span-12 sm:col-span-6" : "col-span-12"} flex items-center border-slate-800`}>
                              <div className="w-24 sm:w-28 font-semibold p-1.5 bg-slate-50 border-r border-slate-800">DOB (Age):</div>
                              <div className="flex-1 p-1.5 font-semibold">
                                {data.dob ? data.dob : ""}
                                {data.age ? `${data.dob ? " (" : ""}${data.age} Yrs${data.dob ? ")" : ""}` : ""}
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* ── 2. FAMILY DETAILS (Only if edited) ── */}
              {hasFamilyDetails && (
                <div className="mb-4">
                  <div className="bg-[#ddebf7] border border-slate-800 text-center py-1 font-bold text-xs uppercase tracking-wider text-[var(--text-primary)] font-medium">
                    FAMILY DETAILS
                  </div>
                  <div className="border-x border-b border-slate-800 flex flex-col divide-y divide-slate-800">
                    {/* Father Row (Only if entered) */}
                    {hasFatherDetails && (
                      <div className="flex flex-row items-center">
                        {isFilled(data.fatherPhotoUrl) && (
                          <div className="w-20 sm:w-24 h-24 sm:h-28 p-1 border-r border-slate-800 flex items-center justify-center bg-slate-50 shrink-0">
                            <img
                              src={normalizeImgSrc(data.fatherPhotoUrl)}
                              alt="Father"
                              className="w-full h-full object-cover rounded shadow-2xs border border-slate-200"
                            />
                          </div>
                        )}
                        <div className="flex-1 grid grid-cols-12 text-xs divide-y sm:divide-y-0 sm:divide-x divide-slate-800">
                          <div className="col-span-12 sm:col-span-7 flex flex-col justify-center p-2.5">
                            <span className="font-semibold text-[var(--text-secondary)] font-medium text-[11px]">Father Name:</span>
                            <span className="font-bold text-[var(--text-primary)] font-medium text-xs sm:text-sm">{data.fatherName || "—"}</span>
                          </div>
                          <div className="col-span-12 sm:col-span-5 flex flex-col justify-center p-2.5">
                            <span className="font-semibold text-[var(--text-secondary)] font-medium text-[11px]">Father Occupation:</span>
                            <span className="font-medium text-[var(--text-primary)] font-medium text-xs">{data.fatherOccupation || "—"}</span>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Mother Row (Only if entered) */}
                    {hasMotherDetails && (
                      <div className="flex flex-row items-center">
                        {isFilled(data.motherPhotoUrl) && (
                          <div className="w-20 sm:w-24 h-24 sm:h-28 p-1 border-r border-slate-800 flex items-center justify-center bg-slate-50 shrink-0">
                            <img
                              src={normalizeImgSrc(data.motherPhotoUrl)}
                              alt="Mother"
                              className="w-full h-full object-cover rounded shadow-2xs border border-slate-200"
                            />
                          </div>
                        )}
                        <div className="flex-1 grid grid-cols-12 text-xs divide-y sm:divide-y-0 sm:divide-x divide-slate-800">
                          <div className="col-span-12 sm:col-span-7 flex flex-col justify-center p-2">
                            <span className="font-semibold text-[var(--text-secondary)] font-medium text-[11px]">Mother Name:</span>
                            <span className="font-bold text-[var(--text-primary)] font-medium text-xs sm:text-sm">{data.motherName || "—"}</span>
                          </div>
                          <div className="col-span-12 sm:col-span-5 flex flex-col justify-center p-2">
                            <span className="font-semibold text-[var(--text-secondary)] font-medium text-[11px]">Mother Occupation:</span>
                            <span className="font-medium text-[var(--text-primary)] font-medium text-xs">{data.motherOccupation || "Homemaker"}</span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ── 3. ACADEMICS DETAILS (Only if edited) ── */}
              {hasAcademicsDetails && (
                <div className="mb-4">
                  <div className="bg-[#ddebf7] border border-slate-800 text-center py-1 font-bold text-xs uppercase tracking-wider text-[var(--text-primary)] font-medium">
                    ACADEMICS DETAILS
                  </div>
                  <div className="border-x border-b border-slate-800 grid grid-cols-12 text-xs divide-x divide-slate-800">
                    {/* Exam Results (Only if scores entered) */}
                    {editedResults.length > 0 && (
                      <div className="col-span-12 sm:col-span-4 flex flex-col">
                        <div className="border-b border-slate-800 p-1 text-center font-bold font-alkanz dir-rtl bg-slate-50 text-xs" dir="rtl">
                          نتائج الامتحان السنوي
                        </div>
                        <div className="grid grid-cols-2 text-center divide-x divide-slate-800 divide-y divide-slate-800 flex-1">
                          {editedResults.map((r) => (
                            <React.Fragment key={r.year}>
                              <div className="p-1 font-medium bg-slate-50">{r.year}</div>
                              <div className="p-1 font-bold">{r.val}</div>
                            </React.Fragment>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Hifz (Only if entered) */}
                    {hasHifz && (
                      <div className="col-span-12 sm:col-span-3 flex flex-col">
                        <div className="border-b border-slate-800 p-1 text-center font-bold font-alkanz dir-rtl bg-slate-50 text-xs" dir="rtl">
                          نتائج الحفظ
                        </div>
                        <div className="grid grid-cols-2 text-center divide-x divide-slate-800 divide-y divide-slate-800 flex-1">
                          {isFilled(data.hifzYear) && (
                            <>
                              <div className="p-1 font-medium bg-slate-50 flex items-center justify-center">Hifz</div>
                              <div className="p-1 font-bold flex items-center justify-center">{data.hifzYear}</div>
                            </>
                          )}
                          {isFilled(data.hifzTabaqa) && (
                            <>
                              <div className="p-1 font-medium bg-slate-50 flex items-center justify-center">Tabaqa</div>
                              <div className="p-1 font-bold font-alkanz flex items-center justify-center text-xs" dir="rtl">
                                {data.hifzTabaqa}
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Courses (Only if entered) */}
                    {editedCourses.length > 0 && (
                      <div className="col-span-12 sm:col-span-5 flex flex-col">
                        <div className="border-b border-slate-800 p-1 text-center font-bold bg-slate-50">Courses Taken</div>
                        <div className="flex flex-col divide-y divide-slate-800 flex-1">
                          {editedCourses.map((c, idx) => (
                            <div key={idx} className="flex items-center px-2 py-1 text-[11px]">
                              <span className="font-semibold mr-1.5 text-[var(--text-secondary)] font-medium">{idx + 1}.</span>
                              <span className="font-medium">{c}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Activities & Other Exams (Full width row if present) */}
                    {(hasActivities || hasOtherExams) && (
                      <div className="col-span-12 border-t border-slate-800 flex flex-col divide-y divide-slate-800">
                        {hasActivities && (
                          <div className="p-2 bg-white">
                            <div className="text-[11px] font-bold font-alkanz text-[#1c1c1c] mb-1 dir-rtl" dir="rtl">
                              الاشتراك في البرامج العلمية والثقافية:
                            </div>
                            <div className="text-xs leading-relaxed font-alkanz dir-rtl text-right text-slate-800" dir="rtl">
                              {data.activities}
                            </div>
                          </div>
                        )}
                        {hasOtherExams && (
                          <div className="p-2 bg-[var(--gold-light)]/25 flex items-center justify-between">
                            <span className="font-alkanz font-bold text-xs text-[#1c1c1c] dir-rtl" dir="rtl">
                              الامتحانات الأخرى:
                            </span>
                            <span className="font-bold text-xs text-[var(--text-primary)] font-medium">{data.otherExams}</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ── 4. SELF – ASSESSMENT (Only if edited) ── */}
              {hasSelfAssessment && (
                <div className="mb-4">
                  <div className="bg-[#ddebf7] border border-slate-800 text-center py-1 font-bold text-xs uppercase tracking-wider text-[var(--text-primary)] font-medium">
                    SELF – ASSESSMENT
                  </div>
                  <div className="border-x border-b border-slate-800 grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-800 text-xs">
                    {/* Strengths */}
                    {editedStrengths.length > 0 && (
                      <div className="flex flex-col">
                        <div className="border-b border-slate-800 p-1 text-center font-bold bg-slate-50 text-[var(--gold-900)]">
                          My Strengths
                        </div>
                        <div className="p-2.5 flex flex-col gap-1.5">
                          {editedStrengths.map((item, idx) => (
                            <div key={idx} className="flex items-start gap-1.5 text-[11px]">
                              <span className="font-bold text-emerald-700">{idx + 1}.</span>
                              <span className="text-[var(--text-primary)] font-medium">{item}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Weaknesses */}
                    {editedWeaknesses.length > 0 && (
                      <div className="flex flex-col">
                        <div className="border-b border-slate-800 p-1 text-center font-bold bg-slate-50 text-rose-900">
                          My Weaknesses
                        </div>
                        <div className="p-2.5 flex flex-col gap-1.5">
                          {editedWeaknesses.map((item, idx) => (
                            <div key={idx} className="flex items-start gap-1.5 text-[11px]">
                              <span className="text-rose-500 font-bold">•</span>
                              <span className="text-[var(--text-primary)] font-medium">{item}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ── 5. ABOUT MYSELF (Only if edited) ── */}
              {hasAboutMyself && (
                <div className="mb-4">
                  <div className="bg-[#ddebf7] border border-slate-800 text-center py-1 font-bold text-xs uppercase tracking-wider text-[var(--text-primary)] font-medium">
                    About Myself (Hobbies, Interests &amp; Skills)
                  </div>
                  <div className="border-x border-b border-slate-800 p-3 text-xs leading-relaxed text-[var(--text-primary)] font-medium font-medium">
                    {data.aboutMyself}
                  </div>
                </div>
              )}

              {/* ── 6. ADMINISTRATION & FACULTY EVALUATION (Only if reviewed/edited) ── */}
              {hasFacultyEvaluation && (
                <div className="mb-4 mt-6">
                  <div className="bg-[#ddebf7] border border-slate-800 text-center py-1.5 font-bold text-xs uppercase tracking-wider text-[var(--text-primary)] font-medium">
                    ADMINISTRATION &amp; DARSE BURHANI MASUL COLLECTIVE EVALUATION
                  </div>

                  {/* 4 Ratings Table (Only if ratings assigned) */}
                  {hasRatings && (
                    <div className="border-x border-b border-slate-800 grid grid-cols-4 divide-x divide-slate-800 text-center">
                      <div className="flex flex-col">
                        <div className="border-b border-slate-800 p-1 font-extrabold text-xs text-[var(--text-primary)] font-medium">Behaviour</div>
                        <div className="p-1 font-bold text-[10px] bg-slate-50 border-b border-slate-800">Rating (1-5)</div>
                        <div className="p-1.5 font-extrabold text-base text-[var(--gold-800)]">
                          {data.behaviourRating ? `${data.behaviourRating} / 5` : "—"}
                        </div>
                      </div>
                      <div className="flex flex-col">
                        <div className="border-b border-slate-800 p-1 font-extrabold text-xs text-[var(--text-primary)] font-medium">Communication</div>
                        <div className="p-1 font-bold text-[10px] bg-slate-50 border-b border-slate-800">Rating (1-5)</div>
                        <div className="p-1.5 font-extrabold text-base text-[var(--gold-800)]">
                          {data.communicationRating ? `${data.communicationRating} / 5` : "—"}
                        </div>
                      </div>
                      <div className="flex flex-col">
                        <div className="border-b border-slate-800 p-1 font-extrabold text-xs text-[var(--text-primary)] font-medium">Dedication</div>
                        <div className="p-1 font-bold text-[10px] bg-slate-50 border-b border-slate-800">Rating (1-5)</div>
                        <div className="p-1.5 font-extrabold text-base text-[var(--gold-800)]">
                          {data.dedicationRating ? `${data.dedicationRating} / 5` : "—"}
                        </div>
                      </div>
                      <div className="flex flex-col">
                        <div className="border-b border-slate-800 p-1 font-extrabold text-xs text-[var(--text-primary)] font-medium">Discipline</div>
                        <div className="p-1 font-bold text-[10px] bg-slate-50 border-b border-slate-800">Rating (1-5)</div>
                        <div className="p-1.5 font-extrabold text-base text-[var(--gold-800)]">
                          {data.disciplineRating ? `${data.disciplineRating} / 5` : "—"}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Edited Department Remarks (Only categories that have text) */}
                  {editedRemarks.length > 0 && (
                    <div className="border-x border-b border-slate-800 mt-[-1px]">
                      <div className="bg-slate-50 border-b border-slate-800 p-1 text-center font-alkanz font-bold text-xs text-slate-800" dir="rtl">
                        ملاحظات المسؤولين:
                      </div>
                      <div className="divide-y divide-slate-800 text-xs">
                        {editedRemarks.map((cat) => (
                          <div key={cat.key} className="grid grid-cols-12 min-h-[38px]">
                            <div
                              className={`col-span-9 sm:col-span-10 p-2.5 leading-relaxed border-r border-slate-800 flex items-center font-alkanz ${isArabicText(cat.value) ? "text-right justify-end text-[13px] dir-rtl" : "text-left justify-start text-xs"
                                }`}
                              dir={isArabicText(cat.value) ? "rtl" : "ltr"}
                            >
                              {cat.value}
                            </div>
                            <div className="col-span-3 sm:col-span-2 p-2 flex flex-col items-center justify-center text-center bg-slate-50/60">
                              <span className="font-alkanz text-xs font-bold text-[#1c1c1c] dir-rtl" dir="rtl">
                                {cat.labelAr}
                              </span>
                              <span className="text-[9px] text-[var(--text-muted)] font-sans mt-0.5">{cat.labelEn}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Official Document Footer */}
            <div className="pt-4 mt-6 border-t border-slate-200 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
              <div>Darse Burhani Official Institutional Document • {data.currentYear || data.year || "1447 H"}</div>
            </div>
          </div>
        )}
        </div>
      </div>

      {/* ── Print Specific Styles ── */}
      <style>{`
        @font-face {
          font-family: 'Al-Kanz';
          src: local('AL-KANZ'), local('Al-Kanz'), local('Al Kanz'), url('/Al-Kanz.ttf') format('truetype');
          font-weight: 100 900;
          font-display: swap;
        }
        @font-face {
          font-family: 'AL-KANZ';
          src: local('AL-KANZ'), local('Al-Kanz'), local('Al Kanz'), url('/Al-Kanz.ttf') format('truetype');
          font-weight: 100 900;
          font-display: swap;
        }
        .arabic-calligraphy {
          font-family: 'Al-Kanz', 'AL-KANZ', 'Al Kanz', 'alkanz', 'Traditional Arabic', 'Amiri', 'Noto Naskh Arabic', 'Scheherazade New', 'Segoe UI', Tahoma, Arial, sans-serif !important;
          direction: rtl !important;
          unicode-bidi: embed !important;
          letter-spacing: 0px !important;
          word-spacing: normal !important;
          font-feature-settings: "liga" 1, "calt" 1, "clig" 1, "mset" 1 !important;
          -webkit-font-feature-settings: "liga" 1, "calt" 1, "clig" 1, "mset" 1 !important;
          font-variant-ligatures: contextual common-ligatures !important;
        }
        .font-alkanz {
          font-family: 'Al-Kanz', 'AL-KANZ', 'Al Kanz', 'alkanz', 'Traditional Arabic', 'Amiri', 'Segoe UI', Tahoma, Arial, sans-serif !important;
          direction: rtl !important;
          letter-spacing: 0px !important;
          font-feature-settings: "liga" 1, "calt" 1, "clig" 1, "mset" 1 !important;
          -webkit-font-feature-settings: "liga" 1, "calt" 1, "clig" 1, "mset" 1 !important;
          font-variant-ligatures: contextual common-ligatures !important;
        }
        @media print {
          @page {
            size: A4 portrait;
            margin: 5mm;
          }
          body {
            background: #ffffff !important;
            margin: 0 !important;
            padding: 0 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .no-print {
            display: none !important;
          }
          .talabat-profile-root {
            width: 100% !important;
            padding: 0 !important;
            margin: 0 !important;
            background: #ffffff !important;
          }
          .printable-document {
            gap: 0 !important;
            max-width: 100% !important;
            width: 100% !important;
          }
          .doc-page {
            border: 1.5px solid #0f172a !important;
            box-shadow: none !important;
            margin: 0 !important;
            padding: 5mm 6.5mm !important;
            box-sizing: border-box !important;
            width: 100% !important;
            height: 287mm !important;
            max-height: 287mm !important;
            min-height: 287mm !important;
            overflow: hidden !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          .doc-page-single {
            page-break-after: always !important;
            break-after: page !important;
            page-break-before: auto !important;
            break-before: auto !important;
          }
          .doc-page-page2 {
            page-break-before: always !important;
            break-before: page !important;
            page-break-after: always !important;
            break-after: page !important;
            margin-top: 0 !important;
          }
          .doc-page-page3 {
            page-break-before: always !important;
            break-before: page !important;
            page-break-after: always !important;
            break-after: page !important;
            margin-top: 0 !important;
          }
          .doc-page-page4 {
            page-break-before: always !important;
            break-before: page !important;
            page-break-after: auto !important;
            break-after: auto !important;
            margin-top: 0 !important;
          }
          .doc-page-break-after {
            page-break-after: always !important;
            break-after: page !important;
          }
        }
      `}</style>
    </div>
  );
}
