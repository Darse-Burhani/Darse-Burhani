import prisma from "./prisma";
import { sendEmail, isDeliverableEmail } from "./email";
import { sendPushToUsers } from "./push";
import { cache } from "./cache";
import {
  buildRemarksReminderEmailHtml,
  buildTalabatProfileReminderEmailHtml,
  TAB_DEPARTMENT_LABELS,
} from "./yearly-profile-email";

interface EmailJob {
  to: string;
  subject: string;
  html: string;
}

async function sendEmailWithTimeout(job: EmailJob, timeoutMs = 8000): Promise<boolean> {
  try {
    return await Promise.race([
      sendEmail(job),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), timeoutMs)),
    ]);
  } catch {
    return false;
  }
}

async function runEmailBatch(jobs: EmailJob[], concurrency = 4): Promise<{ sent: number; failed: string[] }> {
  const deliverable = jobs.filter((j) => isDeliverableEmail(j.to));
  if (deliverable.length === 0) return { sent: 0, failed: [] };

  let sent = 0;
  const failed: string[] = [];
  for (let i = 0; i < deliverable.length; i += concurrency) {
    const chunk = deliverable.slice(i, i + concurrency);
    const results = await Promise.allSettled(chunk.map((job) => sendEmailWithTimeout(job)));
    results.forEach((res, idx) => {
      if (res.status === "fulfilled" && res.value) sent++;
      else failed.push(chunk[idx].to);
    });
  }
  return { sent, failed };
}

const CONFIG_KEY = "yearly_profile_automation_config";
const LOGS_KEY = "yearly_profile_automation_logs";
const REMINDER_TIMESTAMPS_KEY = "yearly_profile_reminder_timestamps";

export const ALL_EVALUATION_TABS = [
  "masool",
  "tahfeez",
  "taleem",
  "tadeeb",
  "tanzeem",
  "sports",
  "maktabat",
  "skills",
  "otherExams",
  "ratings",
] as const;

export type EvaluationTabId = (typeof ALL_EVALUATION_TABS)[number];

export interface YearlyProfileAutomationConfig {
  enabled: boolean;
  teacherAutoEnabled: boolean;
  talabatAutoEnabled: boolean;
  scheduleHourIst: number; // 0-23 (IST)
  minCooldownHours: number; // minimum hours between auto-reminders to same recipient
  deadlineText: string;
  channels: {
    email: boolean;
    push: boolean;
    inApp: boolean;
  };
}

export const DEFAULT_AUTOMATION_CONFIG: YearlyProfileAutomationConfig = {
  enabled: false,
  teacherAutoEnabled: true,
  talabatAutoEnabled: true,
  scheduleHourIst: 9,
  minCooldownHours: 48,
  deadlineText: "8 December",
  channels: {
    email: true,
    push: true,
    inApp: true,
  },
};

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

interface ReminderTimestampsMap {
  teachers: Record<string, string>;
  talabat: Record<string, string>;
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
  completedTabs: string[];
  pendingTabs: string[];
  completedDepartmentLabel: string;
  pendingDepartmentLabel: string;
  tabBreakdown: TeacherTabProgress[];
  sectionNote: string | null;
  masoolSections: string[];
  totalCount: number;
  completedCount: number;
  pendingCount: number;
  completedTabSlots: number;
  totalTabSlots: number;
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
  remarksCompletedCount: number;
  remarksTotalCount: number;
  filledDepartments: string[];
  pendingDepartments: string[];
  reviewedAt: string | null;
  updatedAt: string | null;
  parentEmails: string[];
  parentUserIds: string[];
  lastRemindedAt: string | null;
}

const RABEA_GRADE_FILTER = {
  OR: [
    { grade: "4" },
    { grade: "4th" },
    { grade: "IV" },
    { grade: { contains: "4" } },
    { grade: { contains: "rabea", mode: "insensitive" as const } },
    { grade: { contains: "rabia", mode: "insensitive" as const } },
  ],
};

function isTabFilledOnProfile(prof: any, tabId: string): boolean {
  if (!prof) return false;
  switch (tabId) {
    case "masool":
      return Boolean(prof.remarksMasool || prof.masoolRemarks);
    case "tahfeez":
      return Boolean(prof.remarksTahfeez);
    case "taleem":
      return Boolean(prof.remarksTaleem);
    case "tadeeb":
      return Boolean(prof.remarksTadeeb);
    case "tanzeem":
      return Boolean(prof.remarksTanzeem);
    case "sports":
      return Boolean(prof.remarksSports);
    case "maktabat":
      return Boolean(prof.remarksMaktabat);
    case "skills":
      return Boolean(prof.remarksSkills);
    case "otherExams":
      return Boolean(prof.remarksOtherExams);
    case "ratings":
      return Boolean(
        prof.behaviourRating ||
          prof.communicationRating ||
          prof.dedicationRating ||
          prof.disciplineRating
      );
    default:
      return false;
  }
}

export async function getAutomationConfig(): Promise<YearlyProfileAutomationConfig> {
  try {
    const row = await prisma.systemSetting.findUnique({ where: { key: CONFIG_KEY } });
    if (row && row.value && typeof row.value === "object") {
      const val = row.value as Partial<YearlyProfileAutomationConfig>;
      return {
        ...DEFAULT_AUTOMATION_CONFIG,
        ...val,
        channels: {
          ...DEFAULT_AUTOMATION_CONFIG.channels,
          ...(val.channels || {}),
        },
      };
    }
  } catch (err) {
    console.warn("[yearly-profile-automation] Failed to read config:", err);
  }
  return { ...DEFAULT_AUTOMATION_CONFIG };
}

export async function saveAutomationConfig(
  patch: Partial<YearlyProfileAutomationConfig>
): Promise<YearlyProfileAutomationConfig> {
  const current = await getAutomationConfig();
  const next: YearlyProfileAutomationConfig = {
    enabled: typeof patch.enabled === "boolean" ? patch.enabled : current.enabled,
    teacherAutoEnabled:
      typeof patch.teacherAutoEnabled === "boolean"
        ? patch.teacherAutoEnabled
        : current.teacherAutoEnabled,
    talabatAutoEnabled:
      typeof patch.talabatAutoEnabled === "boolean"
        ? patch.talabatAutoEnabled
        : current.talabatAutoEnabled,
    scheduleHourIst:
      typeof patch.scheduleHourIst === "number" && patch.scheduleHourIst >= 0 && patch.scheduleHourIst <= 23
        ? Math.floor(patch.scheduleHourIst)
        : current.scheduleHourIst,
    minCooldownHours:
      typeof patch.minCooldownHours === "number" && patch.minCooldownHours >= 1 && patch.minCooldownHours <= 720
        ? Math.floor(patch.minCooldownHours)
        : current.minCooldownHours,
    deadlineText:
      typeof patch.deadlineText === "string" && patch.deadlineText.trim()
        ? patch.deadlineText.trim()
        : current.deadlineText,
    channels: {
      email: typeof patch.channels?.email === "boolean" ? patch.channels.email : current.channels.email,
      push: typeof patch.channels?.push === "boolean" ? patch.channels.push : current.channels.push,
      inApp: typeof patch.channels?.inApp === "boolean" ? patch.channels.inApp : current.channels.inApp,
    },
  };

  await prisma.systemSetting.upsert({
    where: { key: CONFIG_KEY },
    create: { key: CONFIG_KEY, value: next as any },
    update: { value: next as any },
  });

  return next;
}

export async function getAutomationLogs(): Promise<AutomationRunLog[]> {
  try {
    const row = await prisma.systemSetting.findUnique({ where: { key: LOGS_KEY } });
    if (row && Array.isArray(row.value)) {
      return row.value as unknown as AutomationRunLog[];
    }
  } catch (err) {
    console.warn("[yearly-profile-automation] Failed to read logs:", err);
  }
  return [];
}

async function appendAutomationLog(entry: AutomationRunLog): Promise<void> {
  try {
    const logs = await getAutomationLogs();
    const updated = [entry, ...logs].slice(0, 30);
    await prisma.systemSetting.upsert({
      where: { key: LOGS_KEY },
      create: { key: LOGS_KEY, value: updated as any },
      update: { value: updated as any },
    });
  } catch (err) {
    console.warn("[yearly-profile-automation] Failed to append log:", err);
  }
}

async function getReminderTimestamps(): Promise<ReminderTimestampsMap> {
  try {
    const row = await prisma.systemSetting.findUnique({ where: { key: REMINDER_TIMESTAMPS_KEY } });
    if (row && row.value && typeof row.value === "object") {
      const v = row.value as Partial<ReminderTimestampsMap>;
      return {
        teachers: v.teachers || {},
        talabat: v.talabat || {},
      };
    }
  } catch {
    // ignore
  }
  return { teachers: {}, talabat: {} };
}

async function saveReminderTimestamps(map: ReminderTimestampsMap): Promise<void> {
  await prisma.systemSetting.upsert({
    where: { key: REMINDER_TIMESTAMPS_KEY },
    create: { key: REMINDER_TIMESTAMPS_KEY, value: map as any },
    update: { value: map as any },
  });
}

function isWithinCooldown(lastIso: string | null | undefined, cooldownHours: number): boolean {
  if (!lastIso) return false;
  const lastMs = new Date(lastIso).getTime();
  if (!Number.isFinite(lastMs)) return false;
  return Date.now() - lastMs < cooldownHours * 3600 * 1000;
}

export async function getYearlyProfileTrackingSnapshot() {
  const [rabeaStudents, teachers, timestamps] = await Promise.all([
    prisma.studentProfile.findMany({
      where: {
        user: { isActive: true, deletedAt: null },
        ...RABEA_GRADE_FILTER,
      },
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            avatarUrl: true,
          },
        },
        parentLinks: {
          include: {
            parent: {
              include: {
                user: {
                  select: { id: true, email: true, isActive: true, deletedAt: true },
                },
              },
            },
          },
        },
        talabatProfile1447: true,
      },
      orderBy: [{ section: "asc" }, { studentId: "asc" }, { its: "asc" }],
    }),
    prisma.teacherProfile.findMany({
      where: { user: { isActive: true, deletedAt: null } },
      include: {
        user: {
          select: { id: true, firstName: true, lastName: true, email: true, avatarUrl: true },
        },
        portalAssignments: { where: { isActive: true } },
        masoolClasses: { select: { name: true, grade: true, section: true } },
      },
      orderBy: { user: { firstName: "asc" } },
    }),
    getReminderTimestamps(),
  ]);

  // ── 1. Teacher Tracking ──
  const teacherItems: TeacherTrackingItem[] = [];
  for (const tp of teachers) {
    if (!tp.user) continue;
    const rawKeys = tp.portalAssignments.map((a) => a.portalType.trim().toLowerCase());
    const assignedTabsSet = new Set<string>();

    for (const raw of rawKeys) {
      const m = raw.match(/^(?:tab:)?(?:yearly[-_]profile:?|yearly[-_]profile[-_]tab:?)(.+)$/);
      if (m) {
        const keyLower = m[1].trim().toLowerCase();
        const canonical = ALL_EVALUATION_TABS.find((t) => t.toLowerCase() === keyLower);
        if (canonical) assignedTabsSet.add(canonical);
      }
    }

    if (assignedTabsSet.size === 0) continue;
    const assignedTabs = Array.from(assignedTabsSet);

    const masoolSections = tp.masoolClasses
      .filter((c) => {
        const g = (c.grade || c.name || "").toLowerCase();
        return g.includes("4") || g.includes("rabea") || g.includes("rabia");
      })
      .map((c) => (c.section || "").trim().toUpperCase())
      .filter(Boolean);

    const isMasoolScoped =
      assignedTabs.length > 0 &&
      assignedTabs.every((t) => t === "masool" || t === "ratings");
    const scopedStudents =
      isMasoolScoped && masoolSections.length > 0
        ? rabeaStudents.filter((s) =>
            masoolSections.includes((s.section || "").trim().toUpperCase())
          )
        : rabeaStudents;

    // Build accurate per-department breakdown (scoping "masool" & "ratings" to masoolSections for class masools)
    const tabBreakdown: TeacherTabProgress[] = assignedTabs.map((tabId) => {
      const tabScopedStudents =
        (tabId === "masool" || tabId === "ratings") && masoolSections.length > 0
          ? rabeaStudents.filter((s) =>
              masoolSections.includes((s.section || "").trim().toUpperCase())
            )
          : rabeaStudents;

      const tabTotal = tabScopedStudents.length;
      let tabCompleted = 0;
      for (const s of tabScopedStudents) {
        if (isTabFilledOnProfile(s.talabatProfile1447, tabId)) {
          tabCompleted++;
        }
      }
      const tabPending = Math.max(0, tabTotal - tabCompleted);
      return {
        tabId,
        label: TAB_DEPARTMENT_LABELS[tabId] || tabId,
        totalCount: tabTotal,
        completedCount: tabCompleted,
        pendingCount: tabPending,
        completionPct: tabTotal > 0 ? Math.round((tabCompleted / tabTotal) * 100) : 100,
        isComplete: tabPending === 0,
      };
    });

    const completedTabs = tabBreakdown.filter((t) => t.isComplete).map((t) => t.tabId);
    const pendingTabs = tabBreakdown.filter((t) => !t.isComplete).map((t) => t.tabId);
    const completedDepartmentLabel = tabBreakdown
      .filter((t) => t.isComplete)
      .map((t) => t.label)
      .join(" / ");
    const pendingDepartmentLabel = tabBreakdown
      .filter((t) => !t.isComplete)
      .map((t) => t.label)
      .join(" / ");

    const totalTabSlots = tabBreakdown.reduce((acc, t) => acc + t.totalCount, 0);
    const completedTabSlots = tabBreakdown.reduce((acc, t) => acc + t.completedCount, 0);

    let pendingCount = 0;
    const pendingStudents: Array<{ studentId: string; name: string; section: string }> = [];
    for (const s of scopedStudents) {
      const prof = s.talabatProfile1447;
      const sec = (s.section || "").trim().toUpperCase();
      const needsAny = assignedTabs.some((tabId) => {
        if ((tabId === "masool" || tabId === "ratings") && masoolSections.length > 0 && !masoolSections.includes(sec)) {
          return false;
        }
        return !isTabFilledOnProfile(prof, tabId);
      });
      if (needsAny) {
        pendingCount++;
        pendingStudents.push({
          studentId: s.id,
          name: `${s.user.firstName} ${s.user.lastName}`.trim(),
          section: s.section || "A",
        });
      }
    }

    const totalCount = scopedStudents.length;
    const completedCount = Math.max(0, totalCount - pendingCount);
    const completionPct =
      totalTabSlots > 0 ? Math.round((completedTabSlots / totalTabSlots) * 100) : 100;
    const status: TeacherTrackingItem["status"] =
      pendingTabs.length === 0
        ? "COMPLETED"
        : completedTabSlots > 0
          ? "IN_PROGRESS"
          : "NOT_STARTED";

    const deptParts = assignedTabs.map((t) => TAB_DEPARTMENT_LABELS[t] || t);
    const sectionNote =
      (assignedTabs.includes("masool") || assignedTabs.includes("ratings")) && masoolSections.length > 0
        ? (isMasoolScoped ? "" : "Masool: ") +
          masoolSections
            .map((s) =>
              s === "A"
                ? "Darajah 4 A (Rabea Alif)"
                : s === "B"
                  ? "Darajah 4 B (Rabea Ba)"
                  : `Darajah 4 ${s}`
            )
            .join(", ")
        : null;

    teacherItems.push({
      teacherId: tp.id,
      userId: tp.user.id,
      name: `${tp.user.firstName} ${tp.user.lastName}`.trim(),
      email: tp.user.email,
      avatarUrl: tp.user.avatarUrl || tp.photoUrl || null,
      assignedTabs,
      departmentLabel: deptParts.join(" / "),
      completedTabs,
      pendingTabs,
      completedDepartmentLabel,
      pendingDepartmentLabel,
      tabBreakdown,
      sectionNote,
      masoolSections,
      totalCount,
      completedCount,
      pendingCount,
      completedTabSlots,
      totalTabSlots,
      completionPct,
      status,
      lastRemindedAt: timestamps.teachers[tp.id] || null,
      pendingStudents: pendingStudents.slice(0, 12),
    });
  }

  // ── 2. Talabat Tracking ──
  const talabatItems: TalabatTrackingItem[] = rabeaStudents.map((s) => {
    const prof = s.talabatProfile1447;
    const profileStatus = prof?.status || "NOT_STARTED";
    const hasStudentPhoto = Boolean(prof?.studentPhotoUrl || s.user.avatarUrl);
    const hasFatherPhoto = Boolean(prof?.fatherPhotoUrl);
    const hasMotherPhoto = Boolean(prof?.motherPhotoUrl);

    const isFormSubmitted = profileStatus === "SUBMITTED" || profileStatus === "REVIEWED";
    const missingItems: string[] = [];
    if (!isFormSubmitted) {
      missingItems.push(
        profileStatus === "DRAFT" ? "Submit Yearly Profile Draft" : "Complete & Submit Yearly Profile"
      );
    }
    if (!hasStudentPhoto) missingItems.push("Student Photo");
    if (!hasFatherPhoto) missingItems.push("Father Photo");
    if (!hasMotherPhoto) missingItems.push("Mother Photo");

    // 4 milestones: Form Submitted + 3 Photos
    const doneMilestones =
      (isFormSubmitted ? 1 : profileStatus === "DRAFT" ? 0.5 : 0) +
      (hasStudentPhoto ? 1 : 0) +
      (hasFatherPhoto ? 1 : 0) +
      (hasMotherPhoto ? 1 : 0);
    const completionPct = Math.round((doneMilestones / 4) * 100);
    const isCompleteForStudent = missingItems.length === 0;

    const parentEmails: string[] = [];
    const parentUserIds: string[] = [];
    for (const pl of s.parentLinks || []) {
      const pu = pl.parent?.user;
      if (pu && pu.isActive && !pu.deletedAt) {
        if (pu.email && !parentEmails.includes(pu.email)) parentEmails.push(pu.email);
        if (pu.id && !parentUserIds.includes(pu.id)) parentUserIds.push(pu.id);
      }
    }

    const filledDepartments = ALL_EVALUATION_TABS.filter((tabId) => isTabFilledOnProfile(prof, tabId));
    const pendingDepartments = ALL_EVALUATION_TABS.filter((tabId) => !isTabFilledOnProfile(prof, tabId));

    return {
      studentId: s.id,
      userId: s.userId,
      idNo: s.studentId,
      its: s.its || s.studentId || "",
      name: `${s.user.firstName} ${s.user.lastName}`.trim(),
      email: s.user.email,
      section: s.section || "A",
      avatarUrl: prof?.studentPhotoUrl || s.user.avatarUrl || null,
      profileStatus,
      hasStudentPhoto,
      hasFatherPhoto,
      hasMotherPhoto,
      missingItems,
      completionPct,
      isCompleteForStudent,
      remarksCompletedCount: filledDepartments.length,
      remarksTotalCount: ALL_EVALUATION_TABS.length,
      filledDepartments,
      pendingDepartments,
      reviewedAt: prof?.reviewedAt ? new Date(prof.reviewedAt).toISOString() : null,
      updatedAt: prof?.updatedAt ? new Date(prof.updatedAt).toISOString() : null,
      parentEmails,
      parentUserIds,
      lastRemindedAt: timestamps.talabat[s.id] || null,
    };
  });

  const teacherSummary = {
    total: teacherItems.length,
    completed: teacherItems.filter((t) => t.status === "COMPLETED").length,
    inProgress: teacherItems.filter((t) => t.status === "IN_PROGRESS").length,
    notStarted: teacherItems.filter((t) => t.status === "NOT_STARTED").length,
    totalPendingRemarks: teacherItems.reduce((acc, t) => acc + t.pendingCount, 0),
    avgCompletionPct:
      teacherItems.length > 0
        ? Math.round(teacherItems.reduce((acc, t) => acc + t.completionPct, 0) / teacherItems.length)
        : 100,
  };

  const talabatSummary = {
    total: talabatItems.length,
    complete: talabatItems.filter((t) => t.isCompleteForStudent).length,
    incompleteForm: talabatItems.filter(
      (t) => t.profileStatus !== "SUBMITTED" && t.profileStatus !== "REVIEWED"
    ).length,
    missingPhotos: talabatItems.filter(
      (t) => !t.hasStudentPhoto || !t.hasFatherPhoto || !t.hasMotherPhoto
    ).length,
    avgCompletionPct:
      talabatItems.length > 0
        ? Math.round(talabatItems.reduce((acc, t) => acc + t.completionPct, 0) / talabatItems.length)
        : 100,
  };

  return {
    summary: { teachers: teacherSummary, talabat: talabatSummary },
    teachers: teacherItems,
    talabat: talabatItems,
  };
}

export async function dispatchTeacherReminders(options: {
  teacherIds?: string[];
  onlyWithPending?: boolean;
  deadlineText?: string;
  departmentLabelOverride?: string;
  respectCooldown?: boolean;
  cooldownHours?: number;
  channels?: { email: boolean; push: boolean; inApp: boolean };
}) {
  const snapshot = await getYearlyProfileTrackingSnapshot();
  const timestamps = await getReminderTimestamps();
  const onlyWithPending = options.onlyWithPending ?? true;
  const deadlineText = options.deadlineText || "8 December";
  const channels = options.channels || { email: true, push: true, inApp: true };

  let selected =
    Array.isArray(options.teacherIds) && options.teacherIds.length > 0
      ? snapshot.teachers.filter((t) => options.teacherIds!.includes(t.teacherId))
      : snapshot.teachers;

  if (onlyWithPending) {
    selected = selected.filter((t) => t.pendingCount > 0);
  }

  let skippedCooldown = 0;
  let sent = 0;
  const failed: string[] = [];
  const emailJobs: EmailJob[] = [];
  const notificationRows: Array<{
    userId: string;
    title: string;
    body: string;
    type: "ANNOUNCEMENT";
    link: string;
    priority: string;
  }> = [];
  const pushPromises: Array<Promise<any>> = [];
  const nowIso = new Date().toISOString();

  for (const target of selected) {
    if (options.respectCooldown && isWithinCooldown(target.lastRemindedAt, options.cooldownHours || 48)) {
      skippedCooldown++;
      continue;
    }

    const dept =
      options.departmentLabelOverride && selected.length === 1
        ? options.departmentLabelOverride
        : target.pendingDepartmentLabel || target.departmentLabel;
    const completedDept =
      options.departmentLabelOverride && selected.length === 1
        ? undefined
        : target.completedDepartmentLabel || undefined;

    if (channels.email && target.email && isDeliverableEmail(target.email)) {
      const html = buildRemarksReminderEmailHtml({
        facultyName: `Janab ${target.name}`,
        departmentLabel: dept,
        completedDepartmentLabel: completedDept,
        deadlineText,
        pendingCount: target.pendingCount,
        totalCount: target.totalCount,
        sectionNote: target.sectionNote || undefined,
      });
      emailJobs.push({
        to: target.email,
        subject: `Action Required (Before ${deadlineText}): Darajah 4 Yearly Profile Remarks — ${dept}`,
        html,
      });
    }

    if (channels.inApp && target.userId) {
      notificationRows.push({
        userId: target.userId,
        title: `Yearly Profile Remarks Pending (${dept})`,
        body: `${target.pendingCount} of ${target.totalCount} Darajah 4 Talabat await your ${dept} remarks before ${deadlineText}.${completedDept ? ` (${completedDept} already completed.)` : ""}`,
        type: "ANNOUNCEMENT",
        link: "/teacher/talabat-profiles",
        priority: "HIGH",
      });
    }

    if (channels.push && target.userId) {
      pushPromises.push(
        sendPushToUsers([target.userId], {
          title: `Yearly Profile Remarks Pending (${dept})`,
          body: `${target.pendingCount} Darajah 4 Talabat await your ${dept} remarks before ${deadlineText}.`,
          url: "/teacher/talabat-profiles",
        }).catch(() => {}),
      );
    }

    sent++;
    timestamps.teachers[target.teacherId] = nowIso;
  }

  if (notificationRows.length > 0) {
    await prisma.notification.createMany({ data: notificationRows }).catch(() => {});
    cache.invalidateTag("notifications");
  }
  if (pushPromises.length > 0) {
    void Promise.allSettled(pushPromises);
  }

  if (emailJobs.length > 0) {
    if (emailJobs.length <= 3) {
      const res = await runEmailBatch(emailJobs, 3);
      failed.push(...res.failed);
    } else {
      // Dispatch bulk emails in background to prevent 504 Gateway Timeout on HTTP requests
      void runEmailBatch(emailJobs, 4).catch((err) =>
        console.warn("[yearly-profile-automation] Background teacher email batch error:", err),
      );
    }
  }

  await saveReminderTimestamps(timestamps);

  return {
    targeted: selected.length,
    sent,
    skippedCooldown,
    failed,
  };
}

export async function dispatchTalabatReminders(options: {
  studentIds?: string[];
  onlyIncomplete?: boolean;
  deadlineText?: string;
  respectCooldown?: boolean;
  cooldownHours?: number;
  channels?: { email: boolean; push: boolean; inApp: boolean };
}) {
  const snapshot = await getYearlyProfileTrackingSnapshot();
  const timestamps = await getReminderTimestamps();
  const onlyIncomplete = options.onlyIncomplete ?? true;
  const deadlineText = options.deadlineText || "8 December";
  const channels = options.channels || { email: true, push: true, inApp: true };

  let selected =
    Array.isArray(options.studentIds) && options.studentIds.length > 0
      ? snapshot.talabat.filter((s) => options.studentIds!.includes(s.studentId))
      : snapshot.talabat;

  if (onlyIncomplete) {
    selected = selected.filter((s) => !s.isCompleteForStudent);
  }

  let skippedCooldown = 0;
  let sent = 0;
  const failed: string[] = [];
  const emailJobs: EmailJob[] = [];
  const notificationRows: Array<{
    userId: string;
    title: string;
    body: string;
    type: "ANNOUNCEMENT";
    link: string;
    priority: string;
  }> = [];
  const pushPromises: Array<Promise<any>> = [];
  const nowIso = new Date().toISOString();

  for (const target of selected) {
    if (options.respectCooldown && isWithinCooldown(target.lastRemindedAt, options.cooldownHours || 48)) {
      skippedCooldown++;
      continue;
    }

    const missingSummary = target.missingItems.join(", ");

    if (channels.email) {
      const recipients = Array.from(
        new Set([target.email, ...target.parentEmails].filter((e) => isDeliverableEmail(e)))
      );
      if (recipients.length > 0) {
        const html = buildTalabatProfileReminderEmailHtml({
          studentName: target.name,
          its: target.its,
          section: target.section,
          missingItems: target.missingItems,
          deadlineText,
        });
        for (const to of recipients) {
          emailJobs.push({
            to,
            subject: `Action Required (Before ${deadlineText}): Complete Yearly Profile 1447 H — ${target.name}`,
            html,
          });
        }
      }
    }

    const userIds = Array.from(
      new Set([target.userId, ...target.parentUserIds].filter(Boolean))
    );

    if (channels.inApp && userIds.length > 0) {
      for (const uid of userIds) {
        notificationRows.push({
          userId: uid,
          title: "Yearly Profile (1447 H) Action Required",
          body: `${target.name}: Pending items — ${missingSummary}. Please complete before ${deadlineText}.`,
          type: "ANNOUNCEMENT",
          link: "/talabat/profile-1447",
          priority: "HIGH",
        });
      }
    }

    if (channels.push && userIds.length > 0) {
      pushPromises.push(
        sendPushToUsers(userIds, {
          title: "Yearly Profile (1447 H) Pending",
          body: `Pending: ${missingSummary}. Complete before ${deadlineText}.`,
          url: "/talabat/profile-1447",
        }).catch(() => {}),
      );
    }

    sent++;
    timestamps.talabat[target.studentId] = nowIso;
  }

  if (notificationRows.length > 0) {
    await prisma.notification.createMany({ data: notificationRows }).catch(() => {});
    cache.invalidateTag("notifications");
  }
  if (pushPromises.length > 0) {
    void Promise.allSettled(pushPromises);
  }

  if (emailJobs.length > 0) {
    if (emailJobs.length <= 3) {
      const res = await runEmailBatch(emailJobs, 3);
      failed.push(...res.failed);
    } else {
      // Dispatch bulk emails in background to prevent 504 Gateway Timeout on HTTP requests
      void runEmailBatch(emailJobs, 4).catch((err) =>
        console.warn("[yearly-profile-automation] Background talabat email batch error:", err),
      );
    }
  }

  await saveReminderTimestamps(timestamps);

  return {
    targeted: selected.length,
    sent,
    skippedCooldown,
    failed,
  };
}

export async function runYearlyProfileAutomation(options: {
  trigger: "AUTO" | "MANUAL";
  audience?: "BOTH" | "TEACHERS" | "TALABAT";
  respectCooldown?: boolean;
}): Promise<AutomationRunLog> {
  const config = await getAutomationConfig();
  const audience = options.audience || "BOTH";
  const respectCooldown = options.respectCooldown ?? true;
  const errors: string[] = [];

  let teacherRes = { targeted: 0, sent: 0, skippedCooldown: 0, failed: [] as string[] };
  let talabatRes = { targeted: 0, sent: 0, skippedCooldown: 0, failed: [] as string[] };

  if (
    (audience === "BOTH" || audience === "TEACHERS") &&
    (options.trigger === "MANUAL" || config.teacherAutoEnabled)
  ) {
    try {
      teacherRes = await dispatchTeacherReminders({
        onlyWithPending: true,
        deadlineText: config.deadlineText,
        respectCooldown,
        cooldownHours: config.minCooldownHours,
        channels: config.channels,
      });
      errors.push(...teacherRes.failed.map((e) => `Teacher email failed: ${e}`));
    } catch (err: any) {
      errors.push(`Teacher automation error: ${err?.message || err}`);
    }
  }

  if (
    (audience === "BOTH" || audience === "TALABAT") &&
    (options.trigger === "MANUAL" || config.talabatAutoEnabled)
  ) {
    try {
      talabatRes = await dispatchTalabatReminders({
        onlyIncomplete: true,
        deadlineText: config.deadlineText,
        respectCooldown,
        cooldownHours: config.minCooldownHours,
        channels: config.channels,
      });
      errors.push(...talabatRes.failed.map((e) => `Talabat email failed: ${e}`));
    } catch (err: any) {
      errors.push(`Talabat automation error: ${err?.message || err}`);
    }
  }

  const logEntry: AutomationRunLog = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    trigger: options.trigger,
    audience,
    teachersTargeted: teacherRes.targeted,
    teachersNotified: teacherRes.sent,
    talabatTargeted: talabatRes.targeted,
    talabatNotified: talabatRes.sent,
    skippedCooldown: teacherRes.skippedCooldown + talabatRes.skippedCooldown,
    errors: errors.slice(0, 15),
  };

  await appendAutomationLog(logEntry);
  return logEntry;
}

let lastAutoRunDateIst: string | null = null;
let schedulerInterval: NodeJS.Timeout | null = null;

function getCurrentIstDateAndHour() {
  const now = new Date();
  const istMs = now.getTime() + 5.5 * 60 * 60 * 1000;
  const ist = new Date(istMs);
  return {
    dateStr: ist.toISOString().slice(0, 10),
    hour: ist.getUTCHours(),
  };
}

export function startYearlyProfileAutomationScheduler() {
  if (schedulerInterval) return;

  const tick = async () => {
    try {
      const config = await getAutomationConfig();
      if (!config.enabled) return;

      const { dateStr, hour } = getCurrentIstDateAndHour();
      if (lastAutoRunDateIst === dateStr) return;
      if (hour < config.scheduleHourIst) return;

      lastAutoRunDateIst = dateStr;
      console.log(
        `[yearly-profile-automation] Running scheduled check for ${dateStr} (IST hour ${hour})`
      );
      await runYearlyProfileAutomation({
        trigger: "AUTO",
        audience: "BOTH",
        respectCooldown: true,
      });
    } catch (err) {
      console.warn("[yearly-profile-automation] Scheduler tick error:", err);
    }
  };

  // Check every 15 minutes
  schedulerInterval = setInterval(tick, 15 * 60 * 1000);
  schedulerInterval.unref();
}
