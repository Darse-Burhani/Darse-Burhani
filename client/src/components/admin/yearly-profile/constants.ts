import {
  Award,
  BookOpen,
  GraduationCap,
  ShieldCheck,
  Clock,
  Activity,
  Sparkles,
  Layers,
  Star,
} from "lucide-react";

export const normalizeImgSrc = (url?: string | null): string => {
  if (!url || typeof url !== "string") return "";
  const trimmed = url.trim();
  if (!trimmed || trimmed === "null" || trimmed === "undefined") return "";
  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("data:") ||
    trimmed.startsWith("/")
  ) {
    return trimmed;
  }
  return "/" + trimmed;
};

export interface StudentListItem {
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

export const ADMIN_EVALUATION_TABS = [
  {
    id: "masool",
    short: "M",
    label: "Class Masul",
    arLabel: "المسؤول عن الدرجة",
    icon: Award,
    desc: "General conduct, participation & student demeanor",
  },
  {
    id: "tahfeez",
    short: "Th",
    label: "Tahfeez Department",
    arLabel: "عن التحفيظ",
    icon: BookOpen,
    desc: "Hifz al-Quran progress, sincerity and recitation",
  },
  {
    id: "taleem",
    short: "Tl",
    label: "Ta'leem / Academic",
    arLabel: "عن التعليم",
    icon: GraduationCap,
    desc: "Academic level, class engagement and comprehension",
  },
  {
    id: "tadeeb",
    short: "Td",
    label: "Ta'deeb & Akhlaaq",
    arLabel: "عن التأديب والرياضة",
    icon: ShieldCheck,
    desc: "Manners, morals and adherence to institutional norms",
  },
  {
    id: "tanzeem",
    short: "Tz",
    label: "Tanzeem & Attendance",
    arLabel: "عن التنظيم",
    icon: Clock,
    desc: "Punctuality, prayer attendance and daily routines",
  },
  {
    id: "sports",
    short: "Sp",
    label: "Sports & Athletics",
    arLabel: "عن خيمة الرياضة",
    icon: Activity,
    desc: "Physical education, sports events and athletic spirit",
  },
  {
    id: "maktabat",
    short: "Mk",
    label: "Maktabat / Library",
    arLabel: "المكتبة",
    icon: BookOpen,
    desc: "Reading habits, library utilization and issued books",
  },
  {
    id: "skills",
    short: "Sk",
    label: "Art & IT Skills",
    arLabel: "عن الفن والمهارة",
    icon: Sparkles,
    desc: "Special talents, computer/coding skills and hobbies",
  },
  {
    id: "otherExams",
    short: "Ex",
    label: "External Board Exams",
    arLabel: "عن الامتحانات الأخرى",
    icon: Layers,
    desc: "Board exams (10th/12th), NIOS or external certifications",
  },
  {
    id: "ratings",
    short: "★",
    label: "5-Star Ratings",
    arLabel: "التقييم العام",
    icon: Star,
    desc: "Behaviour, Communication, Dedication, Discipline",
  },
];

export interface TabDelegationTeacher {
  teacherId: string;
  userId: string;
  name: string;
  email: string;
  avatarUrl?: string | null;
  isAllTabs: boolean;
  assignedTabs: string[];
}

export interface TeachingFacultyMember {
  id: string;
  teacherProfileId: string;
  name: string;
  email: string;
  employeeId: string;
  its: string;
  department: string;
  avatarUrl?: string | null;
  subjects: string[];
  classes: string[];
  masoolClasses: string[];
  canEditRemarks: boolean;
  isMasterAdmin: boolean;
}

export interface TeacherTabProgress {
  tabId: string;
  label: string;
  totalCount: number;
  completedCount: number;
  pendingCount: number;
  completionPct: number;
  isComplete: boolean;
}

export interface TeacherTrackingItem {
  teacherId: string;
  userId: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  assignedTabs: string[];
  departmentLabel: string;
  completedTabs?: string[];
  pendingTabs?: string[];
  completedDepartmentLabel?: string;
  pendingDepartmentLabel?: string;
  tabBreakdown?: TeacherTabProgress[];
  sectionNote: string | null;
  masoolSections: string[];
  totalCount: number;
  completedCount: number;
  pendingCount: number;
  completedTabSlots?: number;
  totalTabSlots?: number;
  completionPct: number;
  status: "COMPLETED" | "IN_PROGRESS" | "NOT_STARTED";
  lastRemindedAt: string | null;
  pendingStudents?: Array<{ studentId: string; name: string; section: string }>;
}

export interface TalabatTrackingItem {
  studentId: string;
  userId: string;
  idNo: string;
  its: string;
  name: string;
  email: string;
  section: string;
  avatarUrl: string | null;
  profileStatus: string;
  hasStudentPhoto: boolean;
  hasFatherPhoto: boolean;
  hasMotherPhoto: boolean;
  missingItems: string[];
  completionPct: number;
  isCompleteForStudent: boolean;
  remarksCompletedCount?: number;
  remarksTotalCount?: number;
  filledDepartments?: string[];
  pendingDepartments?: string[];
  reviewedAt?: string | null;
  updatedAt?: string | null;
  parentEmails: string[];
  parentUserIds: string[];
  lastRemindedAt: string | null;
}

export interface YearlyProfileAutomationConfig {
  enabled: boolean;
  teacherAutoEnabled: boolean;
  talabatAutoEnabled: boolean;
  scheduleHourIst: number;
  minCooldownHours: number;
  deadlineText: string;
  channels: {
    email: boolean;
    push: boolean;
    inApp: boolean;
  };
}

export interface AutomationRunLog {
  id: string;
  timestamp: string;
  trigger: "AUTO" | "MANUAL";
  audience: "BOTH" | "TEACHERS" | "TALABAT";
  teachersTargeted: number;
  teachersNotified: number;
  talabatTargeted: number;
  talabatNotified: number;
  skippedCooldown: number;
  errors: string[];
}
