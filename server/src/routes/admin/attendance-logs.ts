import { Router } from "express";
import fs from "fs";
import path from "path";
import prisma from "../../lib/prisma";
import { requireRole, requireAuth } from "../../middleware";
import { normalizeDateToUTC } from "../../lib/leave-service";
import { AttendanceStatus, AttendanceSource } from "@prisma/client";
import { runAutoMarkAbsentJob, runAutoMarkFacultyAbsentJob, markSheetSyncRan, syncGateRegistryToClassAttendance } from "../../lib/attendance-scheduler";
import {
  sheetSyncStatus,
  isSheetSyncConfigured,
  loadSheetConfigFromDb,
  syncDailyAttendanceToSheet,
  syncMonthlyAttendanceToSheet,
  syncManualAttendanceToSheet,
  syncTalabatDirectoryToSheet,
  syncFacultyDirectoryToSheet,
  testSheetConnection,
  saveSheetConfiguration,
  queueAutoSheetSync,
  elearningSheetSyncStatus,
  isELearningSheetConfigured,
  syncELearningAttendanceToSheet,
  createELearningSpreadsheet,
  extractSpreadsheetId,
} from "../../lib/google-attendance-sync";
import { eventRangeForRole, hasFacultyTimer, isLegacyFacultyRow, getStartOfDayIST, broadcastAttendanceEvent, getWindowType, getAudienceType, isELearningWindow } from "../../lib/biometric";
import { getStartOfTodayIST, pullAllDevicesScansForRange } from "../../lib/hikvision";
import { reconcileAttendanceFromScanLogs, reconcileAllHistoricalAttendanceStrict } from "../../lib/attendance-scan-reconcile";
import { generateMonthlyAttendanceExcel } from "../../lib/monthly-attendance-excel";
import { getHijriMonthInfo, HIJRI_MONTHS, gregorianToJulianDay, julianDayToHijri } from "../../lib/fatimi-calendar";
import { sendPushToUser } from "../../lib/push";
import { sendEmail } from "../../lib/email";

const router = Router();

// Prevent overlapping background full-month pulls
let monthPullRunning = false;

// Match check-in timestamp to scheduled scan event strictly for the member's specific role
function matchScheduledEvent(
  checkInTime: Date | string | null | undefined,
  windows: Array<any>,
  isFaculty: boolean,
  isManualScan: boolean = false
): { id: string; name: string; timeWindow: string; audience: string; windowType: string } | null {
  if (!checkInTime) return null;
  const d = new Date(checkInTime);
  if (Number.isNaN(d.getTime())) return null;

  // Convert to IST minutes
  const istMinutes = (d.getUTCHours() * 60 + d.getUTCMinutes() + 330) % 1440;

  // Evaluate scheduled windows for THIS member's role
  const inWindow = windows.filter((w) => {
    const ww = w as any;
    if (isFaculty ? (!w.enabled && !ww.facultyEnabled) : !w.enabled) return false;
    const windowType = getWindowType(ww);
    const isManualWin = windowType === "MANUAL";
    const isBothWin = windowType === "BOTH";

    if (isManualScan) {
      if (!isManualWin && !isBothWin) return false;
    } else {
      if (isManualWin) return false;
    }
    // Students must NEVER match faculty-only windows
    if (!isFaculty && (isLegacyFacultyRow(ww) || isELearningWindow(ww) || getAudienceType(ww) === "FACULTY")) {
      return false;
    }
    // Faculty must NEVER match student-only windows
    if (isFaculty && !hasFacultyTimer(ww) && !isLegacyFacultyRow(ww) && !/tilawat/i.test(w.name)) {
      return false;
    }
    const range = eventRangeForRole(ww, isFaculty ? "TEACHER" : "STUDENT");
    if (!range || !range.enabled) return false;
    const windowStartBuffer = Math.max(0, range.startMin - 120);
    return istMinutes >= windowStartBuffer && istMinutes <= range.lateMin;
  });

  if (inWindow.length === 0) {
    return null;
  }

  // Pick the window closest to the actual scan time
  inWindow.sort((a, b) => {
    const rA = eventRangeForRole(a as any, isFaculty ? "TEACHER" : "STUDENT");
    const rB = eventRangeForRole(b as any, isFaculty ? "TEACHER" : "STUDENT");
    const distA = rA ? Math.abs(istMinutes - rA.startMin) : 9999;
    const distB = rB ? Math.abs(istMinutes - rB.startMin) : 9999;
    return distA - distB;
  });

  const matched = inWindow[0];
  const ww = matched as any;
  const windowType = getWindowType(ww);
  const audType = getAudienceType(ww);
  const eventAudience = audType === "ALL_STUDENTS" ? "STUDENT" : audType;

  return {
    id: matched.id,
    name: matched.name,
    windowType,
    timeWindow:
      isFaculty && ww.facultyStartTime
        ? `${ww.facultyStartTime} - ${ww.facultyLateEndTime || ww.facultyEndTime}`
        : `${matched.startTime} - ${matched.lateEndTime || matched.endTime}`,
    audience: eventAudience,
  };
}

// Robust resolver guaranteeing that ALL users (scanned or unscanned) get their proper window schedule time sync display
function resolveUserScheduledEvent(
  checkInTime: Date | string | null | undefined,
  windows: Array<any>,
  isFaculty: boolean,
  isManualScan: boolean = false,
  requestedEventWindowId?: string
): {
  id: string;
  name: string;
  timeWindow: string;
  startTime: string;
  endTime: string;
  audience: string;
  windowType: string;
  syncStatus: "SYNCED" | "LIVE_IN_WINDOW" | "WINDOW_CLOSED" | "UPCOMING" | "UNSCANNED";
  isLiveInWindow: boolean;
} | null {
  if (!windows || windows.length === 0) return null;

  // 1. If checkInTime is present, try exact time match first
  let targetWindow = checkInTime ? matchScheduledEvent(checkInTime, windows, isFaculty, isManualScan) : null;
  let targetWinObj = targetWindow ? windows.find((w) => w.id === targetWindow!.id) : null;

  // 2. If no time match or unscanned, check if a specific eventWindowId was requested
  if (!targetWinObj && requestedEventWindowId && requestedEventWindowId !== "ALL") {
    const requested = windows.find(
      (w) => w.id === requestedEventWindowId && (w.enabled || (isFaculty && (w as any).facultyEnabled))
    );
    // A student must never be attached to a faculty-only schedule (e.g. E-Learning),
    // even when the caller explicitly requests that window.
    const requestedIsFacultyOnly = Boolean(
      requested &&
      (isELearningWindow(requested as any) ||
        isLegacyFacultyRow(requested as any) ||
        getAudienceType(requested as any) === "FACULTY")
    );
    if (requested && (isFaculty || !requestedIsFacultyOnly)) {
      targetWinObj = requested;
    }
  }

  // 3. Fallback to the currently active schedule window or primary window for this member's role
  if (!targetWinObj) {
    const roleWindows = windows.filter((w) => {
      const ww = w as any;
      if (isFaculty ? (!w.enabled && !ww.facultyEnabled) : !w.enabled) return false;
      if (isFaculty) {
        return isELearningWindow(ww) || hasFacultyTimer(ww) || isLegacyFacultyRow(ww) || /tilawat/i.test(w.name);
      } else {
        return !isELearningWindow(ww) && !isLegacyFacultyRow(ww) && getAudienceType(ww) !== "FACULTY";
      }
    });

    const now = new Date();
    const nowMin = (now.getUTCHours() * 60 + now.getUTCMinutes() + 330) % 1440;

    // Pick currently LIVE window if active right now
    const liveWindow = roleWindows.find((w) => {
      const range = eventRangeForRole(w as any, isFaculty ? "TEACHER" : "STUDENT");
      return range && range.enabled && nowMin >= range.startMin && nowMin <= range.lateMin;
    });

    targetWinObj = liveWindow || roleWindows[0] || (isFaculty ? windows[0] : null);
  }

  if (!targetWinObj) return null;

  const ww = targetWinObj as any;
  const windowType = getWindowType(ww);
  const audType = getAudienceType(ww);
  const eventAudience = audType === "ALL_STUDENTS" ? "STUDENT" : audType;

  const startTime = isFaculty && ww.facultyStartTime ? ww.facultyStartTime : targetWinObj.startTime;
  const endTime = isFaculty && (ww.facultyLateEndTime || ww.facultyEndTime)
    ? (ww.facultyLateEndTime || ww.facultyEndTime)
    : (targetWinObj.lateEndTime || targetWinObj.endTime);

  const parseMin = (t: string) => {
    if (!t) return 0;
    const [h, m] = t.split(":").map(Number);
    return (h || 0) * 60 + (m || 0);
  };

  const now = new Date();
  const nowMin = (now.getUTCHours() * 60 + now.getUTCMinutes() + 330) % 1440;
  const sMin = parseMin(startTime);
  const eMin = parseMin(endTime);
  const isLiveInWindow = Boolean(targetWinObj.enabled && nowMin >= sMin && nowMin <= eMin);

  let syncStatus: "SYNCED" | "LIVE_IN_WINDOW" | "WINDOW_CLOSED" | "UPCOMING" | "UNSCANNED" = "UNSCANNED";
  if (checkInTime) {
    syncStatus = "SYNCED";
  } else if (isLiveInWindow) {
    syncStatus = "LIVE_IN_WINDOW";
  } else if (nowMin > eMin) {
    syncStatus = "WINDOW_CLOSED";
  } else {
    syncStatus = "UPCOMING";
  }

  return {
    id: targetWinObj.id,
    name: targetWinObj.name,
    windowType,
    startTime,
    endTime,
    timeWindow: `${startTime} - ${endTime} IST`,
    audience: eventAudience,
    syncStatus,
    isLiveInWindow,
  };
}

// GET /api/admin/attendance-logs/events — Get available scheduled scan & manual windows for toggling
router.get("/events", requireAuth, async (req, res) => {
  try {
    const windows = await prisma.biometricScanWindow.findMany({
      orderBy: { startTime: "asc" },
    });

    const now = new Date();
    const nowMinutes = (now.getUTCHours() * 60 + now.getUTCMinutes() + 330) % 1440;

    const events = windows.map((w) => {
      const ww = w as any;
      const windowType = getWindowType(ww);
      const isTilawatDua = /tilawat/i.test(w.name);
      const isELearning = isELearningWindow(ww);
      const unifiedFaculty = hasFacultyTimer(ww);
      const legacyFaculty = isLegacyFacultyRow(ww);
      const audType = getAudienceType(ww);
      const audience: "FACULTY" | "BOTH" | "STUDENT" = audType === "ALL_STUDENTS" ? "STUDENT" : audType;

      const studentRange = eventRangeForRole(ww, "STUDENT");
      const facultyRange = eventRangeForRole(ww, "TEACHER");
      const activeRange = [studentRange, facultyRange].find(
        (r) => r && r.enabled && nowMinutes >= r.startMin && nowMinutes <= r.lateMin,
      );

      let status: "ACTIVE" | "UPCOMING" | "CLOSED" = "CLOSED";
      if (!w.enabled) {
        status = "CLOSED";
      } else if (activeRange) {
        status = "ACTIVE";
      } else if (
        studentRange &&
        nowMinutes < studentRange.startMin &&
        studentRange.startMin - nowMinutes <= 120
      ) {
        status = "UPCOMING";
      } else {
        status = "CLOSED";
      }

      return {
        id: w.id,
        name: w.name,
        windowType,
        startTime: w.startTime,
        endTime: w.endTime,
        lateEndTime: (w as any).lateEndTime || w.endTime,
        facultyStartTime: ww.facultyStartTime ?? null,
        facultyEndTime: ww.facultyEndTime ?? null,
        facultyLateEndTime: ww.facultyLateEndTime ?? ww.facultyEndTime ?? null,
        facultyEnabled: ww.facultyEnabled ?? true,
        hasFacultyTimer: unifiedFaculty || legacyFaculty || isTilawatDua || isELearning,
        isTilawatDua,
        isELearning,
        enabled: w.enabled,
        audience,
        status,
        timeDisplay: `${w.startTime} - ${(w as any).lateEndTime || w.endTime}`,
      };
    });

    return res.json({ success: true, data: events });
  } catch (error) {
    console.error("[attendance-logs] /events error:", error);
    return res.status(500).json({ success: false, error: "Failed to fetch scheduled events" });
  }
});

// Helper: convert Date to IST minutes of day (0..1439)
function toISTMinutes(d: Date): number {
  return (d.getUTCHours() * 60 + d.getUTCMinutes() + 330) % 1440;
}

// Helper: evaluate a member's BiometricScanLog entries strictly within a specific scheduled window
// so multi-schedule days (e.g. Tilawat al Dua + E-Learning) stack independently and mark PRESENT / LATE / ABSENT
// according to that schedule's own timing.
function evaluateScheduleScanForMember(
  memberLogs: Array<{ scannedAt: Date; method: string | null }>,
  fallbackCheckInTime: string | null,
  selectedWin: any,
  role: "STUDENT" | "TEACHER",
  dayStart: Date,
  windows: Array<any>
): {
  hasScan: boolean;
  status: "PRESENT" | "LATE" | "ABSENT" | "NOT_MARKED";
  source: "SCAN" | "AUTO_ABSENT" | "MANUAL";
  checkInTime: string | null;
  checkOutTime: string | null;
  biometricMethod: string | null;
} | null {
  const range = eventRangeForRole(selectedWin, role);
  if (!range) return null;

  // Use a tight 20-minute pre-window buffer when another earlier window exists for this role
  // so an earlier schedule's scan never bleeds into a later schedule (e.g. Tilawat -> E-Learning).
  const hasEarlierWindowForRole = windows.some((w) => {
    if (w.id === selectedWin.id) return false;
    const r = eventRangeForRole(w, role);
    return Boolean(r && r.enabled && r.lateMin < range.startMin);
  });
  const preBuffer = hasEarlierWindowForRole ? 20 : 60;
  const windowStartMin = Math.max(0, range.startMin - preBuffer);

  const candidateTimes: Array<{ scannedAt: Date; method: string | null }> = memberLogs.filter((l) => {
    const m = toISTMinutes(l.scannedAt);
    return m >= windowStartMin && m <= range.lateMin;
  });

  if (candidateTimes.length === 0 && memberLogs.length === 0 && fallbackCheckInTime) {
    const fb = new Date(fallbackCheckInTime);
    if (!Number.isNaN(fb.getTime())) {
      const m = toISTMinutes(fb);
      if (m >= windowStartMin && m <= range.lateMin) {
        candidateTimes.push({ scannedAt: fb, method: null });
      }
    }
  }

  candidateTimes.sort((a, b) => a.scannedAt.getTime() - b.scannedAt.getTime());

  if (candidateTimes.length > 0) {
    const first = candidateTimes[0];
    const last = candidateTimes[candidateTimes.length - 1];
    const scanMin = toISTMinutes(first.scannedAt);
    const status = scanMin <= range.endMin ? "PRESENT" : "LATE";
    return {
      hasScan: true,
      status,
      source: "SCAN",
      checkInTime: first.scannedAt.toISOString(),
      checkOutTime: last.scannedAt.getTime() !== first.scannedAt.getTime() ? last.scannedAt.toISOString() : null,
      biometricMethod: first.method,
    };
  }

  const now = new Date();
  const todayStart = getStartOfDayIST(now);
  const isPastDay = dayStart.getTime() < todayStart.getTime();
  const isFutureDay = dayStart.getTime() > todayStart.getTime();
  const nowMin = toISTMinutes(now);
  const isWindowClosed = isPastDay || (!isFutureDay && nowMin > range.lateMin);

  return {
    hasScan: false,
    status: isWindowClosed ? "ABSENT" : "NOT_MARKED",
    source: isWindowClosed ? "AUTO_ABSENT" : "MANUAL",
    checkInTime: null,
    checkOutTime: null,
    biometricMethod: null,
  };
}

// GET /api/admin/attendance-logs — Day-by-day attendance log with schedule event matching
router.get("/", requireAuth, async (req, res) => {
  try {
    const isTeacher = req.auth?.user.role === "TEACHER";
    const dayStart = getStartOfDayIST(req.query.date as string || new Date());
    const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);

    let { grade, section, status, source, search, eventWindowId, audience = "ALL", logType = "ALL" } = req.query as Record<string, string>;

    // If teacher/faculty is accessing the portal, default to the MANUAL register.
    // The dedicated Hikvision scans page explicitly requests HIKVISION and is
    // read-only, so it must be allowed through for faculty accounts too.
    if (isTeacher && logType !== "HIKVISION") {
      logType = "MANUAL";
    }

    // Fetch scheduled windows for biometric and manual event matching
    const windows = await prisma.biometricScanWindow.findMany({
      orderBy: { startTime: "asc" },
    });

    const selectedWindow = eventWindowId && eventWindowId !== "ALL" ? windows.find((w) => w.id === eventWindowId) : null;

    // Fetch raw scan logs for this IST day so multi-schedule attendance (e.g. Tilawat al Dua + E-Learning)
    // stacks independently per schedule window for today and any historical date.
    const dayScanLogs = selectedWindow
      ? await prisma.biometricScanLog.findMany({
        where: {
          scannedAt: { gte: dayStart, lt: dayEnd },
          outcome: { in: ["MATCHED", "DUPLICATE"] },
        },
        select: {
          studentId: true,
          teacherId: true,
          scannedAt: true,
          method: true,
        },
        orderBy: { scannedAt: "asc" },
      })
      : [];

    const studentScanLogsMap = new Map<string, Array<{ scannedAt: Date; method: string | null }>>();
    const teacherScanLogsMap = new Map<string, Array<{ scannedAt: Date; method: string | null }>>();
    for (const log of dayScanLogs) {
      if (log.studentId) {
        const arr = studentScanLogsMap.get(log.studentId) || [];
        arr.push({ scannedAt: log.scannedAt, method: log.method });
        studentScanLogsMap.set(log.studentId, arr);
      }
      if (log.teacherId) {
        const arr = teacherScanLogsMap.get(log.teacherId) || [];
        arr.push({ scannedAt: log.scannedAt, method: log.method });
        teacherScanLogsMap.set(log.teacherId, arr);
      }
    }
    const isTilawatFilter = Boolean(
      eventWindowId &&
      (eventWindowId === "default" || (selectedWindow && /tilawat/i.test(selectedWindow.name)))
    );
    const isFacultyOnlyWindow = Boolean(
      !isTilawatFilter &&
      (selectedWindow && (
        isELearningWindow(selectedWindow as any) ||
        isLegacyFacultyRow(selectedWindow as any) ||
        ((selectedWindow as any).facultyEnabled && !selectedWindow.enabled)
      ))
    );
    const isStudentOnlyWindow = Boolean(
      selectedWindow && !isFacultyOnlyWindow && !isTilawatFilter && !hasFacultyTimer(selectedWindow as any)
    );
    const isBothWindow = Boolean(
      selectedWindow && (isTilawatFilter || hasFacultyTimer(selectedWindow as any) || (!isFacultyOnlyWindow && !isStudentOnlyWindow))
    );

    // Effective audience resolution: Default to ALL unless explicitly filtered
    let effectiveAudience = audience || "ALL";
    if (audience !== "ALL" && isFacultyOnlyWindow) {
      effectiveAudience = "FACULTY";
    } else if (audience !== "ALL" && isStudentOnlyWindow) {
      effectiveAudience = "STUDENT";
    }

    const shouldFetchStudents = effectiveAudience === "STUDENT" || effectiveAudience === "ALL";
    const shouldFetchFaculty = effectiveAudience === "FACULTY" || effectiveAudience === "ALL";

    // 1. Fetch Students (unless window is Faculty-only)
    const studentWhere: any = {
      user: { isActive: true },
    };

    if (grade && typeof grade === "string") {
      studentWhere.grade = grade;
    }

    if (section && typeof section === "string") {
      studentWhere.section = section;
    }

    if (search && typeof search === "string" && search.trim()) {
      const q = search.trim();
      studentWhere.OR = [
        { user: { firstName: { contains: q, mode: "insensitive" } } },
        { user: { lastName: { contains: q, mode: "insensitive" } } },
        { studentId: { contains: q, mode: "insensitive" } },
        { its: { contains: q, mode: "insensitive" } },
      ];
    }

    let studentRecords: any[] = [];
    if (shouldFetchStudents) {
      const activeStudentWindow =
        selectedWindow && !isFacultyOnlyWindow
          ? selectedWindow
          : windows.find((w) => w.enabled && !isELearningWindow(w as any) && !isLegacyFacultyRow(w as any)) ||
          windows.find((w) => w.enabled);

      const applicableClassIds: string[] = ((activeStudentWindow as any)?.applicableClassIds as string[]) || [];
      const exemptStudentIds: string[] = (((activeStudentWindow as any)?.exemptStudentIds as string[]) || []).filter(
        (id) => !id.startsWith("AUDIENCE_")
      );
      const isWholeSchoolStudentWindow =
        !activeStudentWindow ||
        activeStudentWindow.id === "default" ||
        /tilawat|dua|assembly|morning|general|check-?in/i.test(activeStudentWindow.name || "");
      const hasStudentClassFilter = !isWholeSchoolStudentWindow && applicableClassIds.length > 0;

      const students = await prisma.studentProfile.findMany({
        where: studentWhere,
        include: {
          user: { select: { firstName: true, lastName: true, avatarUrl: true, email: true } },
          classEnrollments: {
            where: { isActive: true },
            include: { class: { select: { id: true, name: true, grade: true, section: true } } },
          },
          attendanceRegistries: {
            where: { date: { gte: dayStart, lt: dayEnd } },
            include: { leave: true },
            take: 1,
          },
          attendanceRecords: {
            where: { date: { gte: dayStart, lt: dayEnd } },
            include: { class: { select: { name: true } } },
            orderBy: [{ checkInTime: "desc" }],
          },
          leaveRequests: {
            where: { status: "APPROVED", startDate: { lte: dayEnd }, endDate: { gte: dayStart } },
            take: 1,
          },
          medicalExemptions: {
            where: { isActive: true, date: { gte: dayStart, lt: dayEnd } },
            take: 1,
          },
        },
        orderBy: [{ grade: "asc" }, { section: "asc" }, { user: { firstName: "asc" } }],
      });

      studentRecords = students.map((s) => {
        const registry = s.attendanceRegistries[0];
        const record = s.attendanceRecords.find((r) => r.status === "PRESENT" || r.status === "LATE") || s.attendanceRecords[0];
        const hasApprovedLeave = s.leaveRequests?.[0];
        const hasMedical = s.medicalExemptions?.[0];

        let effectiveStatus: string = "NOT_MARKED";
        let effectiveSource: string = "MANUAL";
        let checkInTime: string | null = null;
        let checkOutTime: string | null = null;
        let remarks: string | null = null;
        let leaveDetails: any = null;

        // Check if manual attendance was explicitly recorded on either model
        const isManuallyRecorded = Boolean(
          (registry && registry.source === "MANUAL") ||
          (record && record.verificationMethod === "MANUAL")
        );

        // Biometric scan exists only if not manually recorded/overridden
        const hasBiometricScan = !isManuallyRecorded && Boolean(
          record?.checkInTime ||
          registry?.checkInTime ||
          (record && record.verificationMethod === "BIOMETRIC") ||
          (registry && registry.source === "BIOMETRIC")
        );

        const isExplicitManualOverride = Boolean(
          registry &&
          registry.source === "MANUAL" &&
          registry.status !== "ON_LEAVE" &&
          registry.status !== "MEDICAL"
        );

        const hasLeaveEntry = !isExplicitManualOverride && Boolean(
          hasApprovedLeave ||
          registry?.status === "ON_LEAVE" ||
          record?.status === "ON_LEAVE" ||
          registry?.source === "LEAVE_APPROVED" ||
          record?.source === "LEAVE_APPROVED" ||
          registry?.leaveId
        );

        if (hasLeaveEntry) {
          effectiveStatus = "ON_LEAVE";
          effectiveSource = "LEAVE_APPROVED";
          remarks = hasApprovedLeave?.reason || registry?.remarks || record?.justification || "Approved Official Leave (Holiday)";
          leaveDetails = {
            id: hasApprovedLeave?.id || registry?.leaveId || "leave-approved",
            type: hasApprovedLeave?.type || (registry?.leave as any)?.type || "PERSONAL",
            reason: hasApprovedLeave?.reason || registry?.remarks || record?.justification || "Approved Official Leave (Holiday)",
            startDate: hasApprovedLeave?.startDate ? hasApprovedLeave.startDate.toISOString() : dayStart.toISOString(),
            endDate: hasApprovedLeave?.endDate ? hasApprovedLeave.endDate.toISOString() : dayEnd.toISOString(),
          };
        } else if (!isExplicitManualOverride && (hasMedical || registry?.status === "MEDICAL" || record?.status === "MEDICAL")) {
          effectiveStatus = "MEDICAL";
          effectiveSource = "MEDICAL_LEAVE";
          remarks = hasMedical?.reason || registry?.remarks || "Medical Duty Exemption";
        } else if (isManuallyRecorded) {
          effectiveStatus = registry?.status || record?.status || "NOT_MARKED";
          effectiveSource = "MANUAL";
          checkInTime = registry?.checkInTime?.toISOString() || record?.checkInTime?.toISOString() || null;
          checkOutTime = registry?.checkOutTime?.toISOString() || record?.checkOutTime?.toISOString() || null;
          remarks = registry?.remarks || record?.justification || null;
        } else if (registry) {
          effectiveStatus = registry.status;
          checkInTime = registry.checkInTime?.toISOString() || null;
          checkOutTime = registry.checkOutTime?.toISOString() || null;
          remarks = registry.remarks || record?.justification || null;

          if (hasBiometricScan) {
            effectiveSource = "SCAN";
          } else if ((registry.source as string) === "AUTO_SYSTEM") {
            effectiveSource = "AUTO_ABSENT";
          } else if ((registry.status as string) === "MEDICAL") {
            effectiveSource = "MEDICAL_LEAVE";
          } else if (registry.status === "ON_LEAVE" || registry.leave) {
            effectiveSource = "LEAVE_APPROVED";
          } else {
            effectiveSource = "MANUAL";
          }

          if (registry.leave) {
            leaveDetails = {
              id: registry.leave.id,
              type: registry.leave.type,
              reason: registry.leave.reason,
              startDate: registry.leave.startDate.toISOString(),
              endDate: registry.leave.endDate.toISOString(),
              attachmentUrl: registry.leave.attachmentUrl,
            };
          }
        } else if (record) {
          effectiveStatus = record.status;
          checkInTime = record.checkInTime?.toISOString() || null;
          checkOutTime = record.checkOutTime?.toISOString() || null;
          remarks = record.justification || null;

          if (hasBiometricScan) {
            effectiveSource = "SCAN";
          } else if (record.verificationMethod === "AUTO_SYSTEM") {
            effectiveSource = "AUTO_ABSENT";
          } else if ((record.status as string) === "MEDICAL") {
            effectiveSource = "MEDICAL_LEAVE";
          } else if (record.status === "ON_LEAVE") {
            effectiveSource = "LEAVE_APPROVED";
          } else {
            effectiveSource = "MANUAL";
          }
        }

        const isExemptStudent = exemptStudentIds.includes(s.id);
        const isNotEnrolledInClass =
          hasStudentClassFilter && !s.classEnrollments?.some((e) => applicableClassIds.includes(e.classId || e.class?.id));

        if ((isExemptStudent || isNotEnrolledInClass) && (effectiveStatus === "NOT_MARKED" || (effectiveStatus === "ABSENT" && source === "AUTO_ABSENT") || !selectedWindow)) {
          effectiveStatus = "EXEMPT";
          effectiveSource = "NOT_APPLICABLE";
          remarks = remarks || "Not eligible for scanning in this schedule (exempt from absentee tracking)";
        } else if (isExemptStudent || isNotEnrolledInClass) {
          effectiveStatus = "EXEMPT";
          effectiveSource = "NOT_APPLICABLE";
          remarks = remarks || "Not eligible for scanning in this schedule (exempt from absentee tracking)";
        }

        // Stack & evaluate scans strictly within the selected schedule window
        let scheduleBiometricMethod: string | null = null;
        if (
          selectedWindow &&
          logType !== "MANUAL" &&
          effectiveStatus !== "EXEMPT" &&
          effectiveStatus !== "ON_LEAVE" &&
          effectiveStatus !== "MEDICAL"
        ) {
          const schedEval = evaluateScheduleScanForMember(
            studentScanLogsMap.get(s.id) || [],
            checkInTime,
            selectedWindow,
            "STUDENT",
            dayStart,
            windows
          );
          if (schedEval) {
            if (schedEval.hasScan && !isManuallyRecorded) {
              effectiveStatus = schedEval.status;
              effectiveSource = schedEval.source;
              checkInTime = schedEval.checkInTime;
              checkOutTime = schedEval.checkOutTime;
              scheduleBiometricMethod = schedEval.biometricMethod;
            } else if (!schedEval.hasScan && !isManuallyRecorded) {
              effectiveStatus = schedEval.status;
              effectiveSource = schedEval.source;
              checkInTime = null;
              checkOutTime = null;
            }
          }
        }

        const isSunday = dayStart.getUTCDay() === 0;
        if (isSunday) {
          if (effectiveStatus === "ABSENT" || effectiveStatus === "NOT_MARKED") {
            effectiveStatus = "HOLIDAY";
            effectiveSource = "HOLIDAY";
            remarks = remarks || "Sunday Holiday";
          }
        }

        const isManualScan = isManuallyRecorded || !hasBiometricScan;
        const matchedEvent = resolveUserScheduledEvent(checkInTime, windows, false, isManualScan, eventWindowId);
        const biometricMethod = scheduleBiometricMethod || record?.biometricMethod || (hasBiometricScan ? "BIOMETRIC" : null);
        const verificationMethod = isManuallyRecorded ? "MANUAL" : (record?.verificationMethod || (effectiveSource === "SCAN" || hasBiometricScan ? "BIOMETRIC" : "MANUAL"));

        return {
          id: registry?.id || record?.id || `virtual-student-${s.id}`,
          memberId: s.id,
          role: "STUDENT",
          name: `${s.user.firstName} ${s.user.lastName}`.trim(),
          avatarUrl: s.user.avatarUrl,
          its: s.its || s.studentId,
          grade: s.grade,
          section: s.section,
          designationOrClass:
            s.classEnrollments?.find((e) => e.class?.name && !/general/i.test(e.class.name))?.class?.name ||
            s.classEnrollments?.[0]?.class?.name ||
            (s.grade && s.section ? `${s.grade} ${s.section}` : `Grade ${s.grade || "1"}-${s.section || "A"}`),
          status: effectiveStatus,
          source: effectiveSource,
          verificationMethod,
          biometricMethod,
          checkInTime,
          checkOutTime,
          remarks,
          leave: leaveDetails,
          streakDays: s.streakDays || 0,
          scheduledEvent: matchedEvent,
        };
      });
    }

    // 2. Fetch Faculty / Teachers (includes Tilawat Dua scanning)
    let facultyRecords: any[] = [];
    if (shouldFetchFaculty) {
      const teacherWhere: any = {
        user: { isActive: true },
      };
      if (search && typeof search === "string" && search.trim()) {
        const q = search.trim();
        teacherWhere.OR = [
          { user: { firstName: { contains: q, mode: "insensitive" } } },
          { user: { lastName: { contains: q, mode: "insensitive" } } },
          { employeeId: { contains: q, mode: "insensitive" } },
        ];
      }

      const teachers = await prisma.teacherProfile.findMany({
        where: teacherWhere,
        include: {
          user: { select: { firstName: true, lastName: true, avatarUrl: true, email: true } },
          attendanceRecords: {
            where: { date: { gte: dayStart, lt: dayEnd } },
            orderBy: [{ checkInTime: "desc" }],
          },
          medicalExemptions: {
            where: { isActive: true, date: { gte: dayStart, lt: dayEnd } },
            take: 1,
          },
        },
        orderBy: [{ department: "asc" }, { user: { firstName: "asc" } }],
      });

      const isSunday = dayStart.getUTCDay() === 0;

      // Resolve faculty scanning window applicability
      const activeFacultyWindow =
        selectedWindow && (hasFacultyTimer(selectedWindow as any) || isLegacyFacultyRow(selectedWindow as any) || isELearningWindow(selectedWindow as any))
          ? selectedWindow
          : windows.find((w) => (hasFacultyTimer(w as any) && (w as any).facultyEnabled) || isELearningWindow(w as any)) ||
          windows.find((w) => isLegacyFacultyRow(w as any));

      const applicableFacultyIds: string[] = ((activeFacultyWindow as any)?.applicableTeacherIds as string[]) || [];
      const exemptFacultyIds: string[] = ((activeFacultyWindow as any)?.exemptTeacherIds as string[]) || [];
      const hasFacultyFilter = applicableFacultyIds.length > 0;

      // On Tilawat al Dua, exclude E-Learning-assigned faculty unless explicitly listed in Tilawat's applicableTeacherIds
      const eLearningTeacherIds = new Set<string>(
        isTilawatFilter
          ? windows
            .filter((w) => isELearningWindow(w as any))
            .flatMap((w) => ((w as any).applicableTeacherIds as string[]) || [])
          : []
      );

      facultyRecords = teachers.map((t) => {
        const rec = t.attendanceRecords.find((r) => r.status === "PRESENT" || r.status === "LATE") || t.attendanceRecords[0];
        const hasMedical = t.medicalExemptions?.[0];
        const isTeacherManual = rec?.verificationMethod === "MANUAL";

        let status = rec ? rec.status : "NOT_MARKED";
        let checkInTime = rec?.checkInTime?.toISOString() || null;
        let checkOutTime = rec?.checkOutTime?.toISOString() || null;
        let remarks = rec?.notes || null;
        let source = "MANUAL";

        if (isTeacherManual) {
          source = "MANUAL";
        } else if (hasMedical) {
          status = "MEDICAL";
          source = "MEDICAL_LEAVE";
          remarks = remarks || hasMedical.reason || "Medical Duty Exemption";
        } else if (rec) {
          if (rec.verificationMethod === "BIOMETRIC" || (rec.biometricHash && rec.verificationMethod !== "MANUAL")) {
            source = "SCAN";
          } else if (rec.verificationMethod === "AUTO_SYSTEM") {
            source = "AUTO_ABSENT";
          } else if (rec.status === "MEDICAL") {
            source = "MEDICAL_LEAVE";
          } else if (rec.status === "ON_LEAVE") {
            source = "LEAVE_APPROVED";
          } else {
            source = "MANUAL";
          }
        }

        // Faculty eligibility check: If schedule has specific eligible faculty,
        // any teacher NOT in applicableTeacherIds, in exemptTeacherIds, or assigned exclusively to E-Learning
        // (when viewing Tilawat al Dua) is EXEMPT and NOT shown in this schedule's roster.
        const isEligibleForScan = !hasFacultyFilter || applicableFacultyIds.includes(t.id);
        const isExemptTeacher = exemptFacultyIds.includes(t.id);
        const isELearningExcludedOnTilawat =
          isTilawatFilter && eLearningTeacherIds.has(t.id) && !applicableFacultyIds.includes(t.id);

        if (!isEligibleForScan || isExemptTeacher || isELearningExcludedOnTilawat) {
          status = "EXEMPT";
          source = "NOT_APPLICABLE";
          remarks = remarks || "Not eligible for scanning in this schedule (exempt from absentee tracking)";
        }

        // Stack & evaluate scans strictly within the selected schedule window
        let scheduleBiometricMethod: string | null = null;
        if (
          selectedWindow &&
          logType !== "MANUAL" &&
          status !== "EXEMPT" &&
          status !== "MEDICAL" &&
          status !== "ON_LEAVE"
        ) {
          const schedEval = evaluateScheduleScanForMember(
            teacherScanLogsMap.get(t.id) || [],
            checkInTime,
            selectedWindow,
            "TEACHER",
            dayStart,
            windows
          );
          if (schedEval) {
            if (schedEval.hasScan && !isTeacherManual) {
              status = schedEval.status;
              source = schedEval.source;
              checkInTime = schedEval.checkInTime;
              checkOutTime = schedEval.checkOutTime;
              scheduleBiometricMethod = schedEval.biometricMethod;
            } else if (!schedEval.hasScan && !isTeacherManual) {
              status = schedEval.status;
              source = schedEval.source;
              checkInTime = null;
              checkOutTime = null;
            }
          }
        }

        if (isSunday && (status === "ABSENT" || status === "NOT_MARKED")) {
          status = "HOLIDAY";
          source = "HOLIDAY";
          remarks = remarks || "Sunday Holiday";
        }

        const isManualScan = isTeacherManual || (source !== "SCAN" && source !== "BIOMETRIC");
        const matchedEvent = resolveUserScheduledEvent(checkInTime, windows, true, isManualScan, eventWindowId);
        const biometricMethod = scheduleBiometricMethod || rec?.biometricMethod || (source === "SCAN" ? "BIOMETRIC" : null);
        const verificationMethod = isTeacherManual ? "MANUAL" : (rec?.verificationMethod || (source === "SCAN" ? "BIOMETRIC" : "MANUAL"));

        return {
          id: rec?.id || `virtual-faculty-${t.id}`,
          memberId: t.id,
          role: "FACULTY",
          name: `${t.user.firstName} ${t.user.lastName}`.trim(),
          avatarUrl: t.user.avatarUrl,
          its: t.employeeId,
          grade: "Staff",
          section: t.department || "Faculty",
          designationOrClass: `${t.department || "Faculty"} • ${t.subjects?.join(", ") || "Staff"}`,
          status,
          source,
          verificationMethod,
          biometricMethod,
          checkInTime,
          checkOutTime,
          remarks,
          leave: null,
          streakDays: 0,
          scheduledEvent: matchedEvent,
        };
      });
    }

    // For Tilawat Dua or Faculty-only windows, show faculty scanning attendance only.
    // Hikvision mode is exempt: it always renders the full strength roster so the
    // Present / Absent / Medical / Leave KPIs stay complete.
    if ((isTilawatFilter || isFacultyOnlyWindow) && logType !== "HIKVISION") {
      facultyRecords = facultyRecords.filter((r) => r.source === "SCAN" || r.status !== "NOT_MARKED" || !logType || logType === "ALL");
    }

    const allRecords = isFacultyOnlyWindow
      ? facultyRecords
      : isStudentOnlyWindow
        ? studentRecords
        : [...studentRecords, ...facultyRecords];

    // Hikvision vs Manual segregation with full roster visibility
    const isHikScan = (r: (typeof allRecords)[0]) => (r.source === "SCAN" || r.source === "BIOMETRIC") && Boolean(r.checkInTime);
    const hikvisionPunched = allRecords.filter(isHikScan);
    const hikvisionRecords = hikvisionPunched;

    // Full manual records roster with roll-call statuses
    // In manual all student by default mark present; user can mark/change to LATE, ABSENT, MEDICAL, ON_LEAVE
    const manualRecords = allRecords.map((r) => {
      const isStudentUnmarked = r.role === "STUDENT" && (r.status === "NOT_MARKED" || !r.status);
      return {
        ...r,
        status: isStudentUnmarked ? "PRESENT" : r.status,
        isDefaultPresent: isStudentUnmarked,
        verificationMethod: "MANUAL",
        source: r.source === "SCAN" || r.source === "BIOMETRIC" ? "MANUAL" : (isStudentUnmarked ? "MANUAL" : r.source),
      };
    });

    // Helper to identify exempted records (strictly never shown in attendance roster)
    const isExemptRecord = (r: (typeof allRecords)[0]) =>
      r.status === "EXEMPT" || (r as any).source === "NOT_APPLICABLE" || (r as any).source === "EXEMPT";

    let filteredRecords = allRecords.filter((r) => !isExemptRecord(r));

    // In HIKVISION mode, render the full-strength roster without exempted persons. Members who scanned keep
    // their PRESENT/LATE scan status; everyone else keeps their approved
    // MEDICAL / ON_LEAVE status or falls back to ABSENT (NOT_MARKED). This keeps
    // Full Strength = Present + Late + Absent + Medical + On Leave.
    if (logType === "HIKVISION") {
      filteredRecords = allRecords.filter((r) => !isExemptRecord(r));
    } else if (logType === "MANUAL") {
      // In MANUAL mode, ensure the full roster is presented with default PRESENT for all students
      filteredRecords = manualRecords.filter((r) => !isExemptRecord(r));
    }

    // 3. Filter by Event Window if specified
    if (eventWindowId && typeof eventWindowId === "string" && eventWindowId !== "ALL") {
      filteredRecords = filteredRecords.filter((r) => {
        // Faculty-only windows (e.g. E-Learning) must never surface student scans,
        // even when the member's time-based match resolved to this window.
        // Eligible faculty for this window were already filtered by applicableTeacherIds / exemptTeacherIds
        // above, so keep the full eligible faculty roster (even if their daily check-in matched another window).
        if (isFacultyOnlyWindow) return r.role === "FACULTY";

        // In MANUAL mode, preserve the full roster for the selected audience
        if (logType === "MANUAL") {
          if (isFacultyOnlyWindow) return r.role === "FACULTY";
          if (isStudentOnlyWindow) return r.role === "STUDENT";
          return true;
        }

        // If matched directly to this scheduled window
        if (r.scheduledEvent?.id === eventWindowId) return true;
        // If member matched a DIFFERENT scheduled window, they do not belong to this window
        if (r.scheduledEvent && r.scheduledEvent.id !== eventWindowId) return false;
        // If member already has a verified check-in for incompatible mode:
        const selectedWinType = selectedWindow ? getWindowType(selectedWindow as any) : null;
        if (selectedWinType === "MANUAL" && logType === "HIKVISION" && (r.source === "SCAN" || r.source === "BIOMETRIC")) {
          return false;
        }
        if (selectedWinType === "HIKVISION" && logType === "HIKVISION" && (r.source === "MANUAL" && r.status !== "NOT_MARKED")) {
          return false;
        }
        // If full roster is being viewed for an event window, include applicable unscanned members
        if (isFacultyOnlyWindow) return r.role === "FACULTY";
        if (isStudentOnlyWindow) return r.role === "STUDENT";
        // For Tilawat / Both windows, include all active students & faculty
        return true;
      });
    }

    // Filter by Status
    // Members with no scan and no approved medical/leave are absent for the
    // day, so an "ABSENT" filter must also return them — otherwise the filter
    // silently drops exactly the people the admin is looking for.
    if (status && typeof status === "string" && status !== "ALL") {
      filteredRecords = filteredRecords.filter((r) => {
        const effective = r.status === "NOT_MARKED" ? "ABSENT" : r.status;
        return effective === status;
      });
    }

    // Filter by Source
    if (source && typeof source === "string" && source !== "ALL") {
      filteredRecords = filteredRecords.filter((r) => r.source === source);
    }

    function countSummary(list: typeof allRecords) {
      let present = 0, late = 0, absent = 0, medical = 0, onLeave = 0, notMarked = 0;
      let scanned = 0, manual = 0, autoAbsent = 0, medicalLeave = 0, leaveApproved = 0;
      for (const r of list) {
        if (r.status === "PRESENT") present++;
        else if (r.status === "LATE") late++;
        else if (r.status === "ABSENT") absent++;
        else if (r.status === "MEDICAL") medical++;
        else if (r.status === "ON_LEAVE" || r.status === "HOLIDAY") onLeave++;
        else notMarked++;
        if (r.source === "SCAN" || r.source === "BIOMETRIC") scanned++;
        else if (r.source === "MANUAL") manual++;
        else if (r.source === "AUTO_ABSENT") autoAbsent++;
        else if (r.source === "MEDICAL_LEAVE") medicalLeave++;
        else if (r.source === "LEAVE_APPROVED" || r.source === "HOLIDAY") leaveApproved++;
      }
      return {
        total: list.length, present, late, absent, medical, onLeave, notMarked,
        sources: { scanned, manual, autoAbsent, medicalLeave, leaveApproved }
      };
    }

    // Filter-aware summary (strictly isolated per selected logType & filters)
    const studentFiltered = filteredRecords.filter((r) => r.role === "STUDENT");
    const facultyFiltered = filteredRecords.filter((r) => r.role === "FACULTY");

    const summary = countSummary(filteredRecords);
    const talabatSummary = countSummary(studentFiltered);
    const facultySummary = countSummary(facultyFiltered);
    const overallSummary = countSummary(allRecords);

    const hikvisionSummary = countSummary(hikvisionRecords);
    const manualSummary = countSummary(manualRecords);

    // Full Strength (total enrolled roster, strictly excluding exempted persons who are not part of attendance)
    const nonExemptFaculty = facultyRecords.filter((r) => !isExemptRecord(r));
    const nonExemptStudents = studentRecords.filter((r) => !isExemptRecord(r));
    const nonExemptAll = allRecords.filter((r) => !isExemptRecord(r));

    const totalRosterStudents = nonExemptStudents.length;
    const totalRosterFaculty = nonExemptFaculty.length;
    const totalRoster = nonExemptAll.length;

    // Overall roster counts for the audience tabs. These stay global even when
    // the table is scoped to STUDENT or FACULTY, so "All" never shows a
    // filtered count. They still respect grade/section/search filters.
    const overallTeacherWhere: any = { user: { isActive: true } };
    if (search && typeof search === "string" && search.trim()) {
      const q = search.trim();
      overallTeacherWhere.OR = [
        { user: { firstName: { contains: q, mode: "insensitive" } } },
        { user: { lastName: { contains: q, mode: "insensitive" } } },
        { employeeId: { contains: q, mode: "insensitive" } },
      ];
    }
    const [overallRosterStudents, overallRosterFaculty] = await Promise.all([
      prisma.studentProfile.count({ where: studentWhere }),
      prisma.teacherProfile.count({ where: overallTeacherWhere }),
    ]);

    // Per-event live counts strictly aligned with active logType
    const eventLiveCounts: Record<string, number> = {};
    const countSourceRecords = logType === "HIKVISION"
      ? hikvisionRecords
      : logType === "MANUAL"
        ? manualRecords
        : allRecords;

    for (const r of countSourceRecords) {
      const eid = r.scheduledEvent?.id;
      if (eid) eventLiveCounts[eid] = (eventLiveCounts[eid] || 0) + 1;
    }

    const distinctGrades = Array.from(new Set(studentRecords.map((s) => s.grade).filter(Boolean))).sort();
    const distinctSections = Array.from(new Set(studentRecords.map((s) => s.section).filter(Boolean))).sort();

    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    res.setHeader("Pragma", "no-cache");

    return res.json({
      success: true,
      data: {
        date: dayStart.toISOString(),
        summary,
        talabatSummary,
        facultySummary,
        overallSummary,
        hikvisionSummary,
        manualSummary,
        eventLiveCounts,
        audience: effectiveAudience,
        logType,
        isTeacherView: isTeacher,
        isTilawatDua: isTilawatFilter,
        isFacultyOnly: isFacultyOnlyWindow,
        isStudentOnly: isStudentOnlyWindow,
        selectedEventAudience: isFacultyOnlyWindow ? "FACULTY" : isStudentOnlyWindow ? "STUDENT" : isBothWindow ? "BOTH" : null,
        // Full Strength roster counts (total enrolled, independent of logType filter)
        rosterSize: {
          total: totalRoster,
          students: totalRosterStudents,
          faculty: totalRosterFaculty,
        },
        overallRosterSize: {
          total: isFacultyOnlyWindow
            ? overallRosterFaculty
            : isStudentOnlyWindow
              ? overallRosterStudents
              : overallRosterStudents + overallRosterFaculty,
          students: isFacultyOnlyWindow ? 0 : overallRosterStudents,
          faculty: isStudentOnlyWindow ? 0 : overallRosterFaculty,
        },
        filters: {
          grades: distinctGrades,
          sections: distinctSections,
        },
        records: filteredRecords,
      },
    });
  } catch (error) {
    console.error("[attendance-logs] GET error:", error);
    return res.status(500).json({ success: false, error: "Failed to fetch attendance logs" });
  }
});

// POST /api/admin/attendance-logs/poll-now — Instant sync & pull hardware biometric scans (supports today or past dates)
router.post("/poll-now", requireAuth, async (req, res) => {
  try {
    const targetDateStr = (req.query.date || req.body?.date) as string | undefined;
    const isToday = !targetDateStr || targetDateStr === new Date().toISOString().split("T")[0];
    // getStartOfDayIST returns 00:00 IST expressed in UTC — no extra offset needed
    const dayStartIST = targetDateStr ? getStartOfDayIST(targetDateStr) : getStartOfTodayIST();
    const deviceRangeStart = targetDateStr ? dayStartIST : getStartOfTodayIST();
    const rangeEnd = isToday ? new Date() : new Date(dayStartIST.getTime() + 24 * 60 * 60 * 1000);

    // MANUAL pull: never gate on the active schedule window — the admin is
    // explicitly backfilling the whole day (works at any hour and for past dates).
    const result = await pullAllDevicesScansForRange(deviceRangeStart, rangeEnd, {
      enforceWindowGate: false,
      pullDeadlineMs: 240_000,
    });

    // No-bridge fallback: in the cloud the LAN terminals are unreachable by
    // design. Every punch the terminals push is already stored in Supabase
    // (`biometric_scan_logs`), so rebuild attendance from that ledger instead.
    const allDevicesUnreachable = result.totalFetched === 0 && result.devices.every((d) => !d.success);
    const ledger = allDevicesUnreachable
      ? await reconcileAttendanceFromScanLogs(targetDateStr || new Date())
      : null;

    // Class-record propagation scans land in the registry first; propagate to
    // per-class records in the background so the response returns promptly
    // (the sync alone can take several minutes against the cloud DB, and it
    // previously blew the request budget AFTER a successful pull).
    void syncGateRegistryToClassAttendance(dayStartIST).catch((syncErr) =>
      console.warn("[attendance-logs] poll-now background registry sync notice:", syncErr?.message ?? syncErr)
    );
    const unreachable = result.devices.filter((d) => !d.success);
    const dateLabel = isToday ? "today" : targetDateStr;
    const summary = ledger
      ? `Terminals are not reachable from the cloud. Reconciled ${ledger.logsConsidered} Hikvision punch log(s) already stored in Supabase for ${dateLabel} — ${ledger.matched} matched.`
      : `Pulled ${result.totalFetched} scans for ${dateLabel} across ${result.devices.length} terminal(s) (${result.totalProcessed} processed into attendance).`;
    return res.json({
      success: true,
      message: unreachable.length && !ledger
        ? `${summary} ${unreachable.length} terminal(s) unreachable: ${unreachable
          .map((d) => `${d.name || d.host} — ${d.error || "no response"}`)
          .join(" | ")}`
        : summary,
      data: { ...result, ledger },
    });
  } catch (error) {
    console.error("[attendance-logs] /poll-now error:", error);
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : "Failed to poll hardware devices",
    });
  }
});

// POST /api/admin/attendance-logs/sync-from-supabase — Pure ledger reconciliation
// (no LAN access required; reads Hikvision punches already persisted in Supabase).
router.post("/sync-from-supabase", requireAuth, async (req, res) => {
  try {
    const targetDateStr = (req.query.date || req.body?.date) as string | undefined;
    const ledger = await reconcileAttendanceFromScanLogs(targetDateStr || new Date());
    return res.json({
      success: true,
      message: `Reconciled ${ledger.logsConsidered} Hikvision punch log(s) from Supabase for ${ledger.date} — ${ledger.matched} matched, ${ledger.stillUnmatched} still unmatched.`,
      data: ledger,
    });
  } catch (error) {
    console.error("[attendance-logs] /sync-from-supabase error:", error);
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : "Failed to reconcile Supabase scan logs",
    });
  }
});

// POST /api/admin/attendance-logs/reconcile-all-history — Strict schedule reconciliation across ALL historical dates
router.post("/reconcile-all-history", requireRole("ADMIN"), async (_req, res) => {
  try {
    const result = await reconcileAllHistoricalAttendanceStrict();
    return res.json({
      success: true,
      message: `Strictly reconciled ${result.datesProcessed} historical dates: ${result.totalStudentsUpdated} student records & ${result.totalTeachersUpdated} teacher records updated strictly to schedule rules.`,
      data: result,
    });
  } catch (error) {
    console.error("[attendance-logs] /reconcile-all-history error:", error);
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : "Failed to reconcile historical attendance records",
    });
  }
});

// GET /api/admin/attendance-logs/scan-ledger — Raw Hikvision punch ledger from Supabase
router.get("/scan-ledger", requireAuth, async (req, res) => {
  try {
    const targetDateStr = (req.query.date as string) || undefined;
    const dayStart = getStartOfDayIST(targetDateStr || new Date());
    const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
    const outcome = (req.query.outcome as string) || undefined;
    const limit = Math.min(Number(req.query.limit) || 500, 2000);

    const logs = await prisma.biometricScanLog.findMany({
      where: {
        scannedAt: { gte: dayStart, lt: dayEnd },
        ...(outcome ? { outcome } : {}),
      },
      orderBy: { scannedAt: "desc" },
      take: limit,
    });
    const summary = await prisma.biometricScanLog.groupBy({
      by: ["outcome"],
      where: { scannedAt: { gte: dayStart, lt: dayEnd } },
      _count: { id: true },
    });

    return res.json({
      success: true,
      data: {
        date: dayStart.toISOString().slice(0, 10),
        total: summary.reduce((sum, row) => sum + row._count.id, 0),
        summary: Object.fromEntries(summary.map((row) => [row.outcome, row._count.id])),
        logs,
      },
    });
  } catch (error) {
    console.error("[attendance-logs] /scan-ledger error:", error);
    return res.status(500).json({ success: false, error: "Failed to read Supabase scan ledger" });
  }
});

// GET /api/admin/attendance-logs/ping — Fast latency check and heartbeat probe
router.get("/ping", (_req, res) => {
  return res.json({
    success: true,
    status: "ok",
    pong: true,
    service: "Attendance & Biometric Logs Engine",
    timestamp: new Date().toISOString(),
    timeIST: new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }),
    uptimeSeconds: Math.round(process.uptime()),
  });
});

// POST /api/admin/attendance-logs/poll-month — Full month run: pull all hardware scans and process full month attendance.
// Runs in the BACKGROUND (responds immediately): a month of scans takes many
// minutes even with parallel processing, so the request would always time out.
// The month is chunked day-by-day to stay under the terminal's event-page cap.
router.post("/poll-month", requireAuth, async (req, res) => {
  try {
    const monthParam = (req.query.month || req.body?.month) as string | undefined;
    const now = new Date();
    const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const targetMonth = monthParam || defaultMonth;
    const [yearStr, monthStr] = targetMonth.split("-");
    const year = parseInt(yearStr, 10);
    const month = parseInt(monthStr, 10);
    if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) {
      return res.status(400).json({ success: false, error: "Invalid month — use YYYY-MM." });
    }
    const lastDay = new Date(year, month, 0).getDate();

    if (monthPullRunning) {
      return res.json({
        success: true,
        month: targetMonth,
        message: `A full-month pull is already running — it continues in the background. Refresh the page in a few minutes to see landed scans.`,
        data: { alreadyRunning: true },
      });
    }
    monthPullRunning = true;

    console.log(`[attendance-logs] Starting background poll-month for ${targetMonth}...`);

    // Fire-and-forget background job
    void (async () => {
      try {
        let totalFetched = 0;
        let totalProcessed = 0;
        for (let d = 1; d <= lastDay; d++) {
          const dayStart = new Date(Date.UTC(year, month - 1, d, 0, 0, 0) - 5.5 * 60 * 60 * 1000);
          const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
          // Never pull future days
          if (dayStart.getTime() > Date.now()) break;
          try {
            const dayResult = await pullAllDevicesScansForRange(dayStart, dayEnd, {
              enforceWindowGate: false,
              pullDeadlineMs: 240_000,
            });
            totalFetched += dayResult.totalFetched;
            totalProcessed += dayResult.totalProcessed;
            await syncGateRegistryToClassAttendance(dayStart).catch(() => { });
            console.log(`[attendance-logs] poll-month ${targetMonth} day ${d}: +${dayResult.totalFetched} fetched / +${dayResult.totalProcessed} processed`);
          } catch (dayErr: any) {
            console.warn(`[attendance-logs] poll-month ${targetMonth} day ${d} failed:`, dayErr?.message ?? dayErr);
          }
        }

        // Sync monthly Google Sheet register
        let sheetResult: any = null;
        try {
          sheetResult = await syncMonthlyAttendanceToSheet(targetMonth);
        } catch (sheetErr: any) {
          console.warn("[attendance-logs] Monthly sheet sync notice:", sheetErr?.message);
        }

        console.log(`[attendance-logs] ✅ Background poll-month ${targetMonth} finished: ${totalFetched} scans fetched, ${totalProcessed} processed into attendance records.`);
      } catch (bgErr: any) {
        console.error("[attendance-logs] Background poll-month failed:", bgErr?.message ?? bgErr);
      } finally {
        monthPullRunning = false;
      }
    })();

    return res.json({
      success: true,
      month: targetMonth,
      message: `Full month ${targetMonth} pull started in the background — scans land progressively (day by day). The monthly sheet register syncs automatically when the run completes.`,
      data: { started: true, month: targetMonth },
    });
  } catch (error) {
    monthPullRunning = false;
    console.error("[attendance-logs] /poll-month error:", error);
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : "Failed to run full month attendance sync",
    });
  }
});

// POST /api/admin/attendance-logs/quick-mark — Quick one-tap inline status change for manual roll-call
router.post("/quick-mark", requireRole("ADMIN", "TEACHER"), async (req, res) => {
  try {
    const session = req.auth!;
    const { memberId, studentId, teacherId, role = "STUDENT", date, status, remarks } = req.body;

    const targetStudentId = studentId || (role === "STUDENT" ? memberId : null);
    const targetTeacherId = teacherId || (role === "FACULTY" ? memberId : null);
    const targetDate = getStartOfDayIST(date || new Date());

    const validStatus = Object.values(AttendanceStatus).includes(status);
    if (!validStatus) {
      return res.status(400).json({ success: false, error: "Invalid attendance status" });
    }

    const actorName = `${session.user.firstName || ""} ${session.user.lastName || ""}`.trim() || session.user.email;
    const note = remarks?.trim() || `Marked ${status} via Manual Register by ${actorName}`;

    if (targetStudentId) {
      await prisma.attendanceRegistry.upsert({
        where: { studentId_date: { studentId: targetStudentId, date: targetDate } },
        create: {
          studentId: targetStudentId,
          date: targetDate,
          status: status as AttendanceStatus,
          source: AttendanceSource.MANUAL,
          remarks: note,
          recordedById: session.user.id,
        },
        update: {
          status: status as AttendanceStatus,
          source: AttendanceSource.MANUAL,
          remarks: note,
          recordedById: session.user.id,
        },
      });

      // Dual-sync class attendance records
      const enrollments = await prisma.classEnrollment.findMany({
        where: { studentId: targetStudentId, isActive: true },
        select: { classId: true },
      });

      for (const e of enrollments) {
        await prisma.attendanceRecord.upsert({
          where: { studentId_classId_date: { studentId: targetStudentId, classId: e.classId, date: targetDate } },
          create: {
            studentId: targetStudentId,
            classId: e.classId,
            date: targetDate,
            status: status as AttendanceStatus,
            source: AttendanceSource.MANUAL,
            verificationMethod: "MANUAL",
            justification: note,
            recordedById: session.user.id,
          },
          update: {
            status: status as AttendanceStatus,
            source: AttendanceSource.MANUAL,
            verificationMethod: "MANUAL",
            justification: note,
            recordedById: session.user.id,
          },
        }).catch(() => { });
      }

      broadcastAttendanceEvent({
        type: "MANUAL_ENTRY",
        studentId: targetStudentId,
        status,
        timestamp: new Date().toISOString(),
      });

      return res.json({ success: true, memberId: targetStudentId, status, role: "STUDENT" });
    } else if (targetTeacherId) {
      await prisma.teacherAttendanceRecord.upsert({
        where: { teacherId_date: { teacherId: targetTeacherId, date: targetDate } },
        create: {
          teacherId: targetTeacherId,
          date: targetDate,
          status: status as AttendanceStatus,
          verificationMethod: "MANUAL",
          notes: note,
        },
        update: {
          status: status as AttendanceStatus,
          verificationMethod: "MANUAL",
          notes: note,
        },
      });

      broadcastAttendanceEvent({
        type: "MANUAL_ENTRY",
        teacherId: targetTeacherId,
        status,
        timestamp: new Date().toISOString(),
      });

      return res.json({ success: true, memberId: targetTeacherId, status, role: "FACULTY" });
    }

    return res.status(400).json({ success: false, error: "Missing studentId or teacherId" });
  } catch (error: any) {
    console.error("[attendance-logs] /quick-mark error:", error);
    return res.status(500).json({ success: false, error: error?.message || "Failed to update attendance" });
  }
});

// POST /api/admin/attendance-logs/override — Manual log override
router.post("/override", requireRole("ADMIN", "TEACHER"), async (req, res) => {
  try {
    const session = req.auth!;
    const { studentId, teacherId, date, status, source, remarks } = req.body;

    const targetDate = getStartOfDayIST(date || new Date());
    const validStatus = Object.values(AttendanceStatus).includes(status);

    if (!validStatus) {
      return res.status(400).json({ success: false, error: "Invalid attendance status" });
    }

    const mappedSource = source === "SCAN" ? AttendanceSource.BIOMETRIC : (source || AttendanceSource.MANUAL);

    const actorName = `${session.user.firstName || ""} ${session.user.lastName || ""}`.trim() || session.user.email;
    const note = remarks?.trim() || `Status override to ${status} by Admin (${actorName})`;

    if (studentId) {
      const existingReg = await prisma.attendanceRegistry.findUnique({
        where: { studentId_date: { studentId, date: targetDate } },
      });

      const updated = await prisma.attendanceRegistry.upsert({
        where: {
          studentId_date: {
            studentId,
            date: targetDate,
          },
        },
        create: {
          studentId,
          date: targetDate,
          status: status as AttendanceStatus,
          source: mappedSource,
          remarks: note,
          recordedById: session.user.id,
        },
        update: {
          status: status as AttendanceStatus,
          source: mappedSource,
          remarks: note,
          recordedById: session.user.id,
        },
      });

      // Also dual-sync to student's class attendance records
      const enrollments = await prisma.classEnrollment.findMany({
        where: { studentId, isActive: true },
        select: { classId: true },
      });

      const recVerificationMethod =
        mappedSource === AttendanceSource.MANUAL
          ? "MANUAL"
          : mappedSource === AttendanceSource.BIOMETRIC
          ? "BIOMETRIC"
          : "MANUAL";

      for (const e of enrollments) {
        await prisma.attendanceRecord.upsert({
          where: { studentId_classId_date: { studentId, classId: e.classId, date: targetDate } },
          create: {
            studentId,
            classId: e.classId,
            date: targetDate,
            status: status as AttendanceStatus,
            source: mappedSource,
            verificationMethod: recVerificationMethod,
            justification: note,
            recordedById: session.user.id,
          },
          update: {
            status: status as AttendanceStatus,
            source: mappedSource,
            verificationMethod: recVerificationMethod,
            justification: note,
            recordedById: session.user.id,
          },
        }).catch(() => { });
      }

      // Create Audit Log
      await prisma.attendanceAuditLog.create({
        data: {
          date: targetDate,
          entityType: "STUDENT_REGISTRY",
          entityId: studentId,
          studentId,
          action: "OVERRIDE",
          oldStatus: existingReg?.status || null,
          newStatus: status,
          oldSource: existingReg?.source || null,
          newSource: String(mappedSource),
          actorId: session.user.id,
          actorName,
          actorRole: session.user.role,
          reason: note,
        },
      }).catch(() => { });

      // Broadcast live event to all connected portals
      broadcastAttendanceEvent({
        type: "ATTENDANCE_OVERRIDE",
        role: "STUDENT",
        studentId,
        status,
        date: targetDate.toISOString(),
        actorName,
      });

      // Auto-sync to Google Sheet
      queueAutoSheetSync(targetDate);

      return res.json({ success: true, data: updated });
    }

    if (teacherId) {
      const existingTeacher = await prisma.teacherAttendanceRecord.findUnique({
        where: { teacherId_date: { teacherId, date: targetDate } },
      });

      const updatedTeacher = await prisma.teacherAttendanceRecord.upsert({
        where: {
          teacherId_date: {
            teacherId,
            date: targetDate,
          },
        },
        create: {
          teacherId,
          date: targetDate,
          status: status as AttendanceStatus,
          verificationMethod: "MANUAL",
          notes: note,
        },
        update: {
          status: status as AttendanceStatus,
          verificationMethod: "MANUAL",
          notes: note,
        },
      });

      // Create Audit Log
      await prisma.attendanceAuditLog.create({
        data: {
          date: targetDate,
          entityType: "TEACHER_RECORD",
          entityId: teacherId,
          teacherId,
          action: "OVERRIDE",
          oldStatus: existingTeacher?.status || null,
          newStatus: status,
          oldSource: existingTeacher?.verificationMethod || null,
          newSource: "MANUAL",
          actorId: session.user.id,
          actorName,
          actorRole: session.user.role,
          reason: note,
        },
      }).catch(() => { });

      // Broadcast live event to all connected portals
      broadcastAttendanceEvent({
        type: "ATTENDANCE_OVERRIDE",
        role: "TEACHER",
        teacherId,
        status,
        date: targetDate.toISOString(),
        actorName,
      });

      // Auto-sync to Google Sheet
      queueAutoSheetSync(targetDate);

      return res.json({ success: true, data: updatedTeacher });
    }

    return res.status(400).json({ success: false, error: "studentId or teacherId is required" });
  } catch (error) {
    console.error("[attendance-logs] Override error:", error);
    return res.status(500).json({ success: false, error: "Failed to override attendance log record" });
  }
});

// POST /api/admin/attendance-logs/finalize-event — Save all event scans & mark absences in DB storage
router.post("/finalize-event", requireRole("ADMIN"), async (req, res) => {
  try {
    const targetDate = getStartOfDayIST(req.body.date ? new Date(req.body.date) : new Date());

    if (targetDate.getUTCDay() === 0) {
      return res.json({
        success: true,
        message: "Sunday is an institutional holiday — biometric scanning and absence finalization is disabled",
        data: {
          students: { markedCount: 0, defaultPresentMode: false, alreadyLoggedCount: 0, totalStudents: 0, markedStudents: [] },
          faculty: { markedCount: 0, alreadyLoggedCount: 0, medicalCount: 0, skippedCount: 0, totalExpected: 0, markedTeachers: [] },
        },
      });
    }

    // Run automated absence & storage sync for both students and faculty
    const studentResult = await runAutoMarkAbsentJob(targetDate);
    const facultyResult = await runAutoMarkFacultyAbsentJob(targetDate);

    return res.json({
      success: true,
      message: "Event attendance finalized and permanently stored in database",
      data: {
        students: studentResult,
        faculty: facultyResult,
      },
    });
  } catch (error) {
    console.error("[attendance-logs] Finalize event error:", error);
    return res.status(500).json({ success: false, error: "Failed to finalize event attendance storage" });
  }
});

// GET /api/admin/attendance-logs/sync-sheet/status — Google Sheet daily log status
router.get("/sync-sheet/status", requireRole("ADMIN"), async (_req, res) => {
  try {
    await loadSheetConfigFromDb();
    return res.json({ success: true, data: sheetSyncStatus() });
  } catch (error) {
    console.error("[attendance-logs] sync-sheet status error:", error);
    return res.status(500).json({ success: false, error: "Failed to read sheet sync status" });
  }
});

// POST /api/admin/attendance-logs/sync-sheet/test — Test Google Sheet connection & permissions
router.post("/sync-sheet/test", requireRole("ADMIN"), async (req, res) => {
  try {
    await loadSheetConfigFromDb();
    const { spreadsheetId, serviceAccountJson, serviceAccountEmail, serviceAccountPrivateKey } = req.body || {};
    const result = await testSheetConnection({
      spreadsheetId,
      serviceAccountJson,
      serviceAccountEmail,
      serviceAccountPrivateKey,
    });
    return res.json({ success: true, message: `Connected to "${result.title}" successfully`, data: result });
  } catch (error) {
    console.error("[attendance-logs] sync-sheet test error:", error);
    return res.status(400).json({ success: false, error: (error as Error)?.message || "Failed to connect to Google Sheet" });
  }
});

// POST /api/admin/attendance-logs/sync-sheet/config — Save/Update Google Sheet sync configuration
router.post("/sync-sheet/config", requireRole("ADMIN"), async (req, res) => {
  try {
    const { spreadsheetId, serviceAccountJson, serviceAccountEmail, serviceAccountPrivateKey, manualSpreadsheetId, elearningSpreadsheetId, enabled, syncHourUtc, testNow } = req.body || {};
    await saveSheetConfiguration({
      spreadsheetId,
      serviceAccountJson,
      serviceAccountEmail,
      serviceAccountPrivateKey,
      manualSpreadsheetId,
      elearningSpreadsheetId,
      enabled,
      syncHourUtc,
    });

    const status = sheetSyncStatus();
    let testResult: { success: boolean; title: string; sheetNames: string[]; url: string; serviceAccountEmail: string } | null = null;
    let testError: string | null = null;

    if (testNow && status.configured) {
      try {
        testResult = await testSheetConnection();
      } catch (err) {
        testError = (err as Error)?.message || "Failed to verify connection with provided credentials";
      }
    }

    if (testError) {
      return res.status(200).json({
        success: true,
        saved: true,
        testFailed: true,
        error: `Configuration saved to database, but connection test failed: ${testError}`,
        message: `Saved, but connection notice: ${testError}`,
        data: status,
      });
    }

    return res.json({
      success: true,
      message: testResult
        ? `Configuration saved and successfully connected to spreadsheet: "${testResult.title}"`
        : "Google Sheet sync configuration saved successfully",
      data: status,
      testResult,
    });
  } catch (error) {
    console.error("[attendance-logs] sync-sheet config error:", error);
    return res.status(500).json({ success: false, error: (error as Error)?.message || "Failed to save configuration" });
  }
});

// POST /api/admin/attendance-logs/sync-sheet — Push a day's roster to the online Google Sheet
// Body: { date?: "YYYY-MM-DD" } (defaults to today UTC)
router.post("/sync-sheet", requireRole("ADMIN"), async (req, res) => {
  try {
    await loadSheetConfigFromDb();
    if (!isSheetSyncConfigured()) {
      const status = sheetSyncStatus();
      return res.status(400).json({
        success: false,
        needsConfig: true,
        error: !status.hasSpreadsheetId
          ? "Google Spreadsheet ID/URL is missing. Please paste your Google Sheet link or ID in Settings."
          : "Google Service Account is not configured yet. Please paste your Service Account JSON key to enable live syncing.",
        data: status,
      });
    }
    const raw = typeof req.body?.date === "string" ? req.body.date.trim() : "";
    const target = raw ? new Date(`${raw}T00:00:00Z`) : new Date();
    if (Number.isNaN(target.getTime())) {
      return res.status(400).json({ success: false, error: "Invalid date (expected YYYY-MM-DD)" });
    }
    const result = await syncDailyAttendanceToSheet(target);
    markSheetSyncRan(target.toISOString().slice(0, 10));
    return res.json({ success: true, message: `Synced ${result.rowsSynced} rows to tab '${result.tabTitle}'`, data: result });
  } catch (error) {
    console.error("[attendance-logs] sync-sheet error:", error);
    return res.status(400).json({ success: false, error: (error as Error)?.message || "Failed to sync Google Sheet" });
  }
});

// GET /api/admin/attendance-logs/sync-elearning-sheet/status — Dedicated E-Learning sheet status
router.get("/sync-elearning-sheet/status", requireAuth, async (_req, res) => {
  try {
    await loadSheetConfigFromDb();
    return res.json({ success: true, data: elearningSheetSyncStatus() });
  } catch (error) {
    console.error("[attendance-logs] elearning-sheet status error:", error);
    return res.status(500).json({ success: false, error: (error as Error)?.message || "Failed to read E-Learning sheet status" });
  }
});

// POST /api/admin/attendance-logs/sync-elearning-sheet — Push one day of E-Learning faculty scans
router.post("/sync-elearning-sheet", requireRole("ADMIN"), async (req, res) => {
  try {
    await loadSheetConfigFromDb();
    if (!isELearningSheetConfigured()) {
      const status = elearningSheetSyncStatus();
      return res.status(400).json({
        success: false,
        needsConfig: true,
        error: !status.hasSpreadsheetId
          ? "E-Learning Google Spreadsheet is not linked. Create or paste a dedicated E-Learning sheet first."
          : "Google Service Account is not configured yet. Please paste your Service Account JSON key in Google Sheets Settings.",
        data: status,
      });
    }
    const raw = typeof req.body?.date === "string" ? req.body.date.trim() : "";
    const target = raw ? new Date(`${raw}T00:00:00Z`) : new Date();
    if (Number.isNaN(target.getTime())) {
      return res.status(400).json({ success: false, error: "Invalid date (expected YYYY-MM-DD)" });
    }
    const result = await syncELearningAttendanceToSheet(target);
    return res.json({
      success: true,
      message: `Synced ${result.rowsSynced} E-Learning faculty row(s) to tab '${result.tabTitle}'`,
      data: result,
    });
  } catch (error) {
    console.error("[attendance-logs] sync-elearning-sheet error:", error);
    return res.status(400).json({ success: false, error: (error as Error)?.message || "Failed to sync E-Learning Google Sheet" });
  }
});

// POST /api/admin/attendance-logs/sync-elearning-sheet/create — Create a dedicated E-Learning spreadsheet
router.post("/sync-elearning-sheet/create", requireRole("ADMIN"), async (req, res) => {
  try {
    await loadSheetConfigFromDb();
    const title = typeof req.body?.title === "string" ? req.body.title.trim() : undefined;
    const result = await createELearningSpreadsheet(title);
    return res.json({ success: true, message: `Created E-Learning spreadsheet "${result.title}"`, data: result });
  } catch (error) {
    console.error("[attendance-logs] create-elearning-sheet error:", error);
    return res.status(400).json({ success: false, error: (error as Error)?.message || "Failed to create E-Learning Google Sheet" });
  }
});

// POST /api/admin/attendance-logs/sync-elearning-sheet/link — Link an existing E-Learning spreadsheet
router.post("/sync-elearning-sheet/link", requireRole("ADMIN"), async (req, res) => {
  try {
    const cleanId = extractSpreadsheetId(String(req.body?.spreadsheetId || ""));
    if (!cleanId) {
      return res.status(400).json({ success: false, error: "Valid Google Sheet ID or URL is required" });
    }
    await saveSheetConfiguration({ elearningSpreadsheetId: cleanId });
    return res.json({
      success: true,
      message: "E-Learning Google Sheet linked successfully",
      data: elearningSheetSyncStatus(),
    });
  } catch (error) {
    console.error("[attendance-logs] link-elearning-sheet error:", error);
    return res.status(500).json({ success: false, error: (error as Error)?.message || "Failed to link E-Learning Google Sheet" });
  }
});

// POST /api/admin/attendance-logs/sync-monthly-sheet — Push monthly summary register to Google Sheet
router.post("/sync-monthly-sheet", requireRole("ADMIN"), async (req, res) => {
  try {
    await loadSheetConfigFromDb();
    if (!isSheetSyncConfigured()) {
      const status = sheetSyncStatus();
      return res.status(400).json({
        success: false,
        needsConfig: true,
        error: !status.hasSpreadsheetId
          ? "Google Spreadsheet ID/URL is missing. Please paste your Google Sheet link or ID in Settings."
          : "Google Service Account is not configured yet. Please paste your Service Account JSON key to enable live syncing.",
        data: status,
      });
    }
    const rawMonth = typeof req.body?.month === "string" ? req.body.month.trim() : undefined;
    const result = await syncMonthlyAttendanceToSheet(rawMonth);
    return res.json({ success: true, message: `Synced monthly register to tab '${result.tabTitle}'`, data: result });
  } catch (error) {
    console.error("[attendance-logs] sync-monthly-sheet error:", error);
    return res.status(400).json({ success: false, error: (error as Error)?.message || "Failed to sync monthly Google Sheet" });
  }
});

// POST /api/admin/attendance-logs/sync-manual-sheet — Push manual roll-call attendance to Google Sheet
router.post("/sync-manual-sheet", requireRole("ADMIN"), async (req, res) => {
  try {
    await loadSheetConfigFromDb();
    if (!isSheetSyncConfigured()) {
      const status = sheetSyncStatus();
      return res.status(400).json({
        success: false,
        needsConfig: true,
        error: "Google Sheets sync is not configured yet. Please configure your Spreadsheet ID and Service Account in Google Sheets Settings.",
        data: status,
      });
    }
    const raw = typeof req.body?.date === "string" ? req.body.date.trim() : "";
    const target = raw ? new Date(`${raw}T00:00:00Z`) : new Date();
    const result = await syncManualAttendanceToSheet(target);
    return res.json({ success: true, message: `Synced manual attendance to tab '${result.tabTitle}'`, data: result });
  } catch (error) {
    console.error("[attendance-logs] sync-manual-sheet error:", error);
    return res.status(400).json({ success: false, error: (error as Error)?.message || "Failed to sync manual Google Sheet" });
  }
});

// POST /api/admin/attendance-logs/sync-talabat-sheet — Push Talabat student directory to Google Sheet
router.post("/sync-talabat-sheet", requireRole("ADMIN"), async (_req, res) => {
  try {
    await loadSheetConfigFromDb();
    if (!isSheetSyncConfigured()) {
      const status = sheetSyncStatus();
      return res.status(400).json({
        success: false,
        needsConfig: true,
        error: "Google Sheets sync is not configured yet. Please configure your Spreadsheet ID and Service Account in Google Sheets Settings.",
        data: status,
      });
    }
    const result = await syncTalabatDirectoryToSheet();
    return res.json({ success: true, message: `Synced ${result.rowsSynced} talabat students to tab '${result.tabTitle}'`, data: result });
  } catch (error) {
    console.error("[attendance-logs] sync-talabat-sheet error:", error);
    return res.status(400).json({ success: false, error: (error as Error)?.message || "Failed to sync talabat directory to Google Sheet" });
  }
});

// POST /api/admin/attendance-logs/sync-faculty-sheet — Push faculty roster to Google Sheet
router.post("/sync-faculty-sheet", requireRole("ADMIN"), async (_req, res) => {
  try {
    await loadSheetConfigFromDb();
    if (!isSheetSyncConfigured()) {
      const status = sheetSyncStatus();
      return res.status(400).json({
        success: false,
        needsConfig: true,
        error: "Google Sheets sync is not configured yet. Please configure your Spreadsheet ID and Service Account in Google Sheets Settings.",
        data: status,
      });
    }
    const result = await syncFacultyDirectoryToSheet();
    return res.json({ success: true, message: `Synced ${result.rowsSynced} faculty members to tab '${result.tabTitle}'`, data: result });
  } catch (error) {
    console.error("[attendance-logs] sync-faculty-sheet error:", error);
    return res.status(400).json({ success: false, error: (error as Error)?.message || "Failed to sync faculty directory to Google Sheet" });
  }
});

// POST /api/admin/attendance-logs/sync-all-records — Batch push all active records to Google Sheet
router.post("/sync-all-records", requireRole("ADMIN"), async (req, res) => {
  try {
    await loadSheetConfigFromDb();
    if (!isSheetSyncConfigured()) {
      return res.status(400).json({
        success: false,
        needsConfig: true,
        error: "Google Sheets sync is not configured yet. Please configure your Spreadsheet ID and Google Service Account in Admin → Google Sheets Settings before syncing.",
      });
    }
    const raw = typeof req.body?.date === "string" ? req.body.date.trim() : "";
    const target = raw ? new Date(`${raw}T00:00:00Z`) : new Date();
    const rawMonth = typeof req.body?.month === "string" ? req.body.month.trim() : undefined;

    const results: Record<string, any> = {};
    const errors: string[] = [];

    // 1. Daily Attendance
    try {
      results.daily = await syncDailyAttendanceToSheet(target);
    } catch (err: any) {
      console.error("[attendance-logs] sync-all daily error:", err);
      errors.push(`Daily attendance sync failed: ${err.message}`);
    }

    // 2. Monthly Summary
    try {
      results.monthly = await syncMonthlyAttendanceToSheet(rawMonth);
    } catch (err: any) {
      console.error("[attendance-logs] sync-all monthly error:", err);
      errors.push(`Monthly register sync failed: ${err.message}`);
    }

    // 3. Talabat Directory
    try {
      results.talabat = await syncTalabatDirectoryToSheet();
    } catch (err: any) {
      console.error("[attendance-logs] sync-all talabat error:", err);
      errors.push(`Talabat directory sync failed: ${err.message}`);
    }

    // 4. Faculty Directory
    try {
      results.faculty = await syncFacultyDirectoryToSheet();
    } catch (err: any) {
      console.error("[attendance-logs] sync-all faculty error:", err);
      errors.push(`Faculty roster sync failed: ${err.message}`);
    }

    markSheetSyncRan(target.toISOString().slice(0, 10));

    if (errors.length > 0 && Object.keys(results).length === 0) {
      return res.status(400).json({
        success: false,
        error: errors.join(" | "),
        data: results,
      });
    }

    return res.json({
      success: true,
      message: errors.length > 0
        ? `Partially synced with notices: ${errors.join(" | ")}`
        : "Successfully synchronized Daily Attendance, Monthly Register, Talabat Directory, and Faculty Roster to Google Sheets!",
      data: results,
      errors: errors.length > 0 ? errors : undefined,
    });
  } catch (error) {
    console.error("[attendance-logs] sync-all-records error:", error);
    return res.status(400).json({ success: false, error: (error as Error)?.message || "Failed to sync all records to Google Sheet" });
  }
});

// GET /api/admin/attendance-logs/monthly-view — Catchy display table for monthly attendance register (Gregorian & Hijri aware)
router.get("/monthly-view", requireAuth, async (req, res) => {
  try {
    const rawMonth = typeof req.query?.month === "string" ? req.query.month.trim() : "";
    const rawHijriMonth = typeof req.query?.hijriMonth === "string" ? parseInt(req.query.hijriMonth, 10) : 0;
    const rawHijriYear = typeof req.query?.hijriYear === "string" ? parseInt(req.query.hijriYear, 10) : 1448;

    let monthStartDate: Date;
    let monthEndDate: Date;
    let monthName: string;
    let monthKey: string;
    let hijriMeta: any;

    if (rawHijriMonth >= 1 && rawHijriMonth <= 12) {
      const hInfo = getHijriMonthInfo(rawHijriYear, rawHijriMonth);
      monthStartDate = new Date(Date.UTC(hInfo.gregorianStart.year, hInfo.gregorianStart.month - 1, hInfo.gregorianStart.day, 0, 0, 0));
      monthEndDate = new Date(Date.UTC(hInfo.gregorianEnd.year, hInfo.gregorianEnd.month - 1, hInfo.gregorianEnd.day, 23, 59, 59));
      monthKey = `H${rawHijriYear}-${String(rawHijriMonth).padStart(2, "0")}`;
      monthName = `${hInfo.monthName} ${rawHijriYear}H (${hInfo.monthNameAr})`;
      hijriMeta = {
        year: rawHijriYear,
        month: rawHijriMonth,
        monthName: hInfo.monthName,
        monthNameAr: hInfo.monthNameAr,
        isJumadaAlUla: rawHijriMonth === 5,
        isRabiAlAkhir: rawHijriMonth === 4,
        status: rawHijriMonth === 5 ? "ACTIVE_NEW_RECORDS" : rawHijriMonth === 4 ? "ENDED" : "HISTORICAL",
      };
    } else {
      const now = new Date();
      monthKey = rawMonth || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
      const [yearStr, monthStr] = monthKey.split("-");
      const year = parseInt(yearStr, 10);
      const monthNum = parseInt(monthStr, 10);

      monthStartDate = new Date(Date.UTC(year, monthNum - 1, 1, 0, 0, 0));
      monthEndDate = new Date(Date.UTC(year, monthNum, 0, 23, 59, 59));
      monthName = monthStartDate.toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "Asia/Kolkata" });

      const midJd = gregorianToJulianDay(year, monthNum, 15);
      const hMid = julianDayToHijri(midJd);
      hijriMeta = {
        year: hMid.year,
        month: hMid.month,
        monthName: HIJRI_MONTHS[hMid.month - 1]?.en || "",
        monthNameAr: HIJRI_MONTHS[hMid.month - 1]?.ar || "",
        isJumadaAlUla: hMid.month === 5,
        isRabiAlAkhir: hMid.month === 4,
        status: hMid.month === 5 ? "ACTIVE_NEW_RECORDS" : hMid.month === 4 ? "ENDED" : "HISTORICAL",
      };
    }

    const [students, teachers, studentRecords, studentRegistries, teacherRecords] = await Promise.all([
      prisma.studentProfile.findMany({
        where: { user: { isActive: true, deletedAt: null } },
        include: { user: { select: { firstName: true, lastName: true, avatarUrl: true } } },
        orderBy: [{ grade: "asc" }, { section: "asc" }, { user: { firstName: "asc" } }],
      }),
      prisma.teacherProfile.findMany({
        where: { user: { isActive: true, deletedAt: null } },
        include: { user: { select: { firstName: true, lastName: true, avatarUrl: true } } },
        orderBy: [{ department: "asc" }, { employeeId: "asc" }],
      }),
      prisma.attendanceRecord.findMany({
        where: { date: { gte: monthStartDate, lte: monthEndDate } },
        select: { studentId: true, status: true, date: true },
      }),
      prisma.attendanceRegistry.findMany({
        where: { date: { gte: monthStartDate, lte: monthEndDate } },
        select: { studentId: true, status: true, date: true },
      }),
      prisma.teacherAttendanceRecord.findMany({
        where: { date: { gte: monthStartDate, lte: monthEndDate } },
        select: { teacherId: true, status: true, date: true },
      }),
    ]);

    const daysInMonth = Math.max(
      1,
      Math.round((monthEndDate.getTime() - monthStartDate.getTime()) / (1000 * 60 * 60 * 24)) + 1
    );

    const daysList: Array<{ date: string; day: number; weekday: string; isWeekend: boolean }> = [];
    const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const curDate = new Date(monthStartDate.getTime());
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = curDate.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
      const dayOfWeek = curDate.getDay();
      daysList.push({
        date: dateStr,
        day: d,
        weekday: weekdays[dayOfWeek],
        isWeekend: dayOfWeek === 0,
      });
      curDate.setDate(curDate.getDate() + 1);
    }

    const dateToDayIndex = new Map<string, number>();
    daysList.forEach((d) => dateToDayIndex.set(d.date, d.day));

    const daySet = new Set<string>();
    studentRecords.forEach((r) => daySet.add(r.date.toISOString().slice(0, 10)));
    studentRegistries.forEach((r) => daySet.add(r.date.toISOString().slice(0, 10)));
    teacherRecords.forEach((r) => daySet.add(r.date.toISOString().slice(0, 10)));
    const totalWorkingDays = Math.max(daySet.size, 1);

    const studentStatsMap = new Map<string, { present: number; late: number; leave: number; absent: number }>();
    const studentDailyMap = new Map<string, Record<number, "P" | "L" | "LV" | "A">>();

    const recordStudentDay = (studentId: string, status: string, date: Date) => {
      if (!studentDailyMap.has(studentId)) {
        studentDailyMap.set(studentId, {});
      }
      const daily = studentDailyMap.get(studentId)!;
      const istStr = date.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
      const dayNum = dateToDayIndex.get(istStr);
      if (dayNum) {
        let code: "P" | "L" | "LV" | "A" = "A";
        if (status === "PRESENT") code = "P";
        else if (status === "LATE") code = "L";
        else if (status === "ON_LEAVE" || status === "MEDICAL") code = "LV";
        else if (status === "ABSENT") code = "A";

        const existing = daily[dayNum];
        // Priority: P > L > LV > A
        if (!existing || code === "P" || (code === "L" && existing !== "P") || (code === "LV" && existing === "A")) {
          daily[dayNum] = code;
        }
      }
    };

    for (const r of studentRecords) {
      if (!studentStatsMap.has(r.studentId)) {
        studentStatsMap.set(r.studentId, { present: 0, late: 0, leave: 0, absent: 0 });
      }
      const s = studentStatsMap.get(r.studentId)!;
      if (r.status === "PRESENT") s.present++;
      else if (r.status === "LATE") s.late++;
      else if (r.status === "ON_LEAVE" || r.status === "MEDICAL") s.leave++;
      else if (r.status === "ABSENT") s.absent++;

      recordStudentDay(r.studentId, r.status, r.date);
    }

    for (const reg of studentRegistries) {
      recordStudentDay(reg.studentId, reg.status, reg.date);
    }

    const talabatList = students.map((st, idx) => {
      const s = studentStatsMap.get(st.id) || { present: 0, late: 0, leave: 0, absent: 0 };
      const attended = s.present + s.late;
      const totalSessions = s.present + s.late + s.leave + s.absent;
      const effectiveTotal = Math.max(totalSessions, totalWorkingDays);
      const rate = effectiveTotal > 0 ? Math.round((attended / effectiveTotal) * 100) : 0;
      const tier = rate >= 90 ? "MUMTAZ 🌟" : rate >= 80 ? "JAYYID JIDDAN" : rate >= 70 ? "JAYYID" : "MAQBOOL";
      return {
        sNo: idx + 1,
        id: st.id,
        name: `${st.user.firstName} ${st.user.lastName}`.trim(),
        avatarUrl: st.user.avatarUrl,
        its: st.its || st.studentId,
        studentId: st.studentId,
        grade: st.grade,
        section: st.section,
        gradeDisplay: st.section ? `Grade ${st.grade}-${st.section}` : `Grade ${st.grade || "--"}`,
        present: s.present,
        late: s.late,
        leave: s.leave,
        absent: s.absent,
        total: effectiveTotal,
        rate,
        tier,
        daily: studentDailyMap.get(st.id) || {},
      };
    });

    const teacherStatsMap = new Map<string, { present: number; late: number; absent: number }>();
    const teacherDailyMap = new Map<string, Record<number, "P" | "L" | "A">>();

    for (const tr of teacherRecords) {
      if (!teacherStatsMap.has(tr.teacherId)) {
        teacherStatsMap.set(tr.teacherId, { present: 0, late: 0, absent: 0 });
      }
      const t = teacherStatsMap.get(tr.teacherId)!;
      if (tr.status === "PRESENT") t.present++;
      else if (tr.status === "LATE") t.late++;
      else if (tr.status === "ABSENT") t.absent++;

      if (!teacherDailyMap.has(tr.teacherId)) {
        teacherDailyMap.set(tr.teacherId, {});
      }
      const daily = teacherDailyMap.get(tr.teacherId)!;
      const istStr = tr.date.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
      const dayNum = dateToDayIndex.get(istStr);
      if (dayNum) {
        let code: "P" | "L" | "A" = "A";
        if (tr.status === "PRESENT") code = "P";
        else if (tr.status === "LATE") code = "L";
        else if (tr.status === "ABSENT") code = "A";

        const existing = daily[dayNum];
        if (!existing || code === "P" || (code === "L" && existing !== "P")) {
          daily[dayNum] = code;
        }
      }
    }

    const facultyList = teachers.map((tc, idx) => {
      const t = teacherStatsMap.get(tc.id) || { present: 0, late: 0, absent: 0 };
      const attended = t.present + t.late;
      const totalSessions = t.present + t.late + t.absent;
      const effectiveTotal = Math.max(totalSessions, totalWorkingDays);
      const rate = effectiveTotal > 0 ? Math.round((attended / effectiveTotal) * 100) : 0;
      const compliance = rate >= 85 ? "EXCELLENT" : rate >= 75 ? "GOOD" : "ATTENTION";
      return {
        sNo: idx + 1,
        id: tc.id,
        name: `${tc.user.firstName} ${tc.user.lastName}`.trim(),
        avatarUrl: tc.user.avatarUrl,
        employeeId: tc.employeeId || tc.its || "—",
        its: tc.its,
        department: tc.department || "Faculty",
        khidmatMauze: tc.khidmatMauze || "PAKHTI",
        present: t.present,
        late: t.late,
        absent: t.absent,
        total: effectiveTotal,
        rate,
        compliance,
        daily: teacherDailyMap.get(tc.id) || {},
      };
    });

    const talabatAvgRate = talabatList.length > 0 ? Math.round(talabatList.reduce((acc, c) => acc + c.rate, 0) / talabatList.length) : 0;
    const facultyAvgRate = facultyList.length > 0 ? Math.round(facultyList.reduce((acc, c) => acc + c.rate, 0) / facultyList.length) : 0;
    const overallRate = Math.round((talabatAvgRate + facultyAvgRate) / 2);

    const payload = {
      monthKey,
      monthName,
      daysInMonth,
      daysList,
      totalWorkingDays,
      talabatCount: talabatList.length,
      facultyCount: facultyList.length,
      talabatAvgRate,
      facultyAvgRate,
      overallRate,
      talabat: talabatList,
      faculty: facultyList,
      hijri: hijriMeta,
    };

    return res.json({
      success: true,
      ...payload,
      data: payload,
    });
  } catch (error) {
    console.error("[attendance-logs] monthly-view error:", error);
    return res.status(500).json({ success: false, error: (error as Error)?.message || "Failed to load monthly attendance view" });
  }
});

// GET /api/admin/attendance-logs/export — Bifurcated CSV (Talabat + Faculty)
// Now includes BOTH audiences, highlights Name/ITS/Scan Time/Status, IST formatting, and full roster (ABSENT rows included).
router.get("/export", requireRole("ADMIN"), async (req, res) => {
  try {
    const rawStart = req.query.startDate ? new Date(req.query.startDate as string) : new Date();
    const rawEnd = req.query.endDate ? new Date(req.query.endDate as string) : rawStart;

    const start = normalizeDateToUTC(rawStart);
    const end = normalizeDateToUTC(rawEnd);
    const endExclusive = new Date(end.getTime() + 24 * 60 * 60 * 1000);

    const { grade, section, audience, logType } = req.query as Record<string, string | undefined>;
    const wantStudents = !audience || audience === "ALL" || audience === "STUDENT";
    const wantFaculty = !audience || audience === "ALL" || audience === "FACULTY";

    const fmtDateIST = (d: Date) => d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
    const fmtTimeIST = (t: Date | null | undefined) => t ? new Date(t).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }) : "--";
    const esc = (v: string) => `"${String(v ?? "").replace(/"/g, '""')}"`;

    const studentWhere: any = { user: { isActive: true } };
    if (grade) studentWhere.grade = grade as string;
    if (section) studentWhere.section = section as string;

    const [students, teachers] = await Promise.all([
      wantStudents ? prisma.studentProfile.findMany({
        where: studentWhere,
        include: {
          user: { select: { firstName: true, lastName: true } },
          attendanceRegistries: { where: { date: { gte: start, lt: endExclusive } } },
          attendanceRecords: { where: { date: { gte: start, lt: endExclusive } } },
        },
        orderBy: [{ grade: "asc" }, { section: "asc" }, { user: { firstName: "asc" } }],
      }) : Promise.resolve([] as any[]),
      wantFaculty ? prisma.teacherProfile.findMany({
        where: { user: { isActive: true } },
        include: {
          user: { select: { firstName: true, lastName: true } },
          attendanceRecords: { where: { date: { gte: start, lt: endExclusive } } },
        },
        orderBy: [{ employeeId: "asc" }],
      }) : Promise.resolve([] as any[]),
    ]);

    // Build day list for full roster export (ABSENT for missing)
    const dayKeys: string[] = [];
    const dayDates: Date[] = [];
    const cur = new Date(start);
    while (cur < endExclusive) { dayKeys.push(cur.toISOString().slice(0, 10)); dayDates.push(new Date(cur)); cur.setUTCDate(cur.getUTCDate() + 1); }

    const titleFrom = fmtDateIST(start);
    const titleTo = fmtDateIST(end);
    const titleRange = dayKeys.length === 1 ? titleFrom : `${titleFrom} → ${titleTo}`;

    const rows: string[] = [];
    // Title + meta rows with nice theme (visible when opened in Excel/Sheets)
    rows.push(esc(`DARSE BURHANI — ATTENDANCE LOG (${logType || "ALL"}) — ${titleRange}`));
    rows.push(esc(`Generated: ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST | Range: ${dayKeys[0]} to ${dayKeys[dayKeys.length - 1]} | Talabat: ${students.length} | Faculty: ${teachers.length}`));
    rows.push(""); // blank

    const header = ["Name", "ITS / Employee ID", "Grade / Department", "Role", "Date", "Scan Time (IST)", "Status (Present/Late/Absent)", "Source", "Remarks"].map(esc).join(",");

    function findRecForDay(list: any[], day: Date) {
      const key = day.toISOString().slice(0, 10);
      return list.find((r: any) => r.date.toISOString().slice(0, 10) === key) || null;
    }

    if (wantStudents) {
      rows.push(esc("──────── TALABAT (STUDENTS) ────────"));
      rows.push(header);
      for (const day of dayDates) {
        const formattedDate = fmtDateIST(day);
        for (const s of students) {
          const reg = findRecForDay(s.attendanceRegistries, day);
          const rec = findRecForDay(s.attendanceRecords, day);
          const src = reg || rec;
          let status = "ABSENT";
          let checkIn: string | null = null;
          let source = "--";
          let remarks = "";
          if (src) {
            status = src.status || "ABSENT";
            checkIn = src.checkInTime || rec?.checkInTime || null;
            const rawSrc = (src as any).source || (src as any).verificationMethod || "SCAN";
            source = rawSrc === "BIOMETRIC" ? "SCAN" : rawSrc;
            remarks = (src as any).remarks || (src as any).justification || (src as any).notes || "";
          }

          const isScan = (source === "SCAN" || source === "BIOMETRIC") && Boolean(checkIn);
          if (logType === "HIKVISION" && !isScan) continue;
          if (logType === "MANUAL") {
            source = "MANUAL";
          }

          const name = `${s.user.firstName} ${s.user.lastName}`.trim();
          const itsVal = s.its || s.studentId;
          const gradeDept = s.section ? `Grade ${s.grade}-${s.section}` : `Grade ${s.grade || "--"}`;
          rows.push([esc(name), esc(itsVal), esc(gradeDept), esc("Talabat"), esc(formattedDate), esc(fmtTimeIST(checkIn as any)), esc(status), esc(source), esc(remarks)].join(","));
        }
      }
      rows.push(""); // gap between sections
    }

    if (wantFaculty) {
      rows.push(esc("──────── FACULTY (TEACHERS) ────────"));
      rows.push(header);
      for (const day of dayDates) {
        const formattedDate = fmtDateIST(day);
        for (const t of teachers) {
          const rec = findRecForDay(t.attendanceRecords, day);
          const status = rec ? (rec.status as string) : "ABSENT";
          const checkIn = rec?.checkInTime || null;
          let source = rec ? ((rec as any).verificationMethod === "AUTO_SYSTEM" ? "AUTO_ABSENT" : ((rec as any).verificationMethod || "SCAN")) : "--";
          const remarks = (rec as any)?.notes || "";

          const isScan = (source === "SCAN" || source === "BIOMETRIC") && Boolean(checkIn);
          if (logType === "HIKVISION" && !isScan) continue;
          if (logType === "MANUAL") {
            source = "MANUAL";
          }

          const name = `${t.user.firstName} ${t.user.lastName}`.trim();
          const empId = (t as any).employeeId || (t as any).its || t.id;
          const dept = (t as any).department || (t as any).roleTitle || "Faculty";
          rows.push([esc(name), esc(empId), esc(dept), esc("Faculty"), esc(formattedDate), esc(fmtTimeIST(checkIn as any)), esc(status), esc(source), esc(remarks)].join(","));
        }
      }
    }

    if (!wantStudents && !wantFaculty) {
      rows.push(esc("No audience selected"));
    }

    const csv = "\uFEFF" + rows.join("\r\n");
    const rangeLabel = dayKeys.length === 1 ? dayKeys[0] : `${dayKeys[0]}_to_${dayKeys[dayKeys.length - 1]}`;
    const audLabel = audience && audience !== "ALL" ? `-${audience.toLowerCase()}` : "-bifurcated";
    const modeLabel = logType && logType !== "ALL" ? `-${logType.toLowerCase()}` : "";
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="attendance-logs${modeLabel}${audLabel}-${rangeLabel}.csv"`);
    return res.send(csv);
  } catch (error) {
    console.error("[attendance-logs] Export error:", error);
    return res.status(500).json({ success: false, error: "Failed to export attendance logs" });
  }
});

// GET /api/admin/attendance-logs/export-monthly-excel?month=YYYY-MM&event=tilawat|elearning
router.get("/export-monthly-excel", requireRole("ADMIN"), async (req, res) => {
  try {
    const rawMonth = typeof req.query.month === "string" ? req.query.month.trim() : "";
    const nowIST = new Date(Date.now() + 330 * 60000);
    const defaultMonth = nowIST.toISOString().slice(0, 7);
    const month = /^\d{4}-\d{2}$/.test(rawMonth) ? rawMonth : defaultMonth;
    const rawEvent = typeof req.query.event === "string" ? req.query.event.trim().toLowerCase() : "tilawat";
    const eventType = rawEvent === "elearning" ? "elearning" : "tilawat";

    const { filename, buffer } = await generateMonthlyAttendanceExcel({ month, eventType });

    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    return res.send(buffer);
  } catch (err) {
    console.error("[attendance-logs] Monthly Excel export error:", err);
    return res.status(500).json({ success: false, error: "Failed to generate monthly Excel report" });
  }
});

// GET /api/admin/attendance-logs/export-faculty-excel — Download 19 Oct to 24 Oct Faculty Biometric Attendance Excel
router.get("/export-faculty-excel", requireRole("ADMIN"), async (req, res) => {
  try {
    const candidates = [
      path.resolve("server/exports/Faculty_Attendance_October_2026_Full_Month.xlsx"),
      path.resolve("Faculty_Attendance_October_2026_Full_Month.xlsx"),
      path.resolve("server/exports/Faculty_Attendance_19Oct_to_24Oct_2026.xlsx"),
      path.resolve("Faculty_Attendance_19Oct_to_24Oct_2026.xlsx"),
      path.join(process.cwd(), "server/exports/Faculty_Attendance_October_2026_Full_Month.xlsx"),
      path.join(process.cwd(), "server/exports/Faculty_Attendance_19Oct_to_24Oct_2026.xlsx"),
    ];

    const targetFile = candidates.find((p) => fs.existsSync(p));
    if (!targetFile) {
      return res.status(404).json({
        success: false,
        error: "Faculty Attendance Excel file not found. Run generateFacultyExcel() first.",
      });
    }

    const filename = path.basename(targetFile);
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${filename}"`
    );
    return res.sendFile(targetFile);
  } catch (err) {
    console.error("[attendance-logs] Excel download error:", err);
    return res.status(500).json({ success: false, error: "Failed to download Faculty Excel report" });
  }
});

/**
 * POST /api/admin/attendance-logs/send-parent-grievance-notices
 *
 * Dispatches an official absence notification to linked parents of Talabat who are ABSENT (or LATE)
 * on a given date, prompting them to file a grievance or submit an excused justification via Idarah Connect.
 * Supports notifying all absent parents in bulk or targeting a specific student.
 */
router.post("/send-parent-grievance-notices", requireRole("ADMIN"), async (req, res) => {
  try {
    const { date, studentId, studentIds, statuses = ["ABSENT"] } = req.body || {};
    const dayStart = getStartOfDayIST(date ? new Date(date) : new Date());
    const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
    const dateFormatted = dayStart.toLocaleDateString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
    });

    // 1. Gather Target Students (Handles virtual absentees with no physical AttendanceRecord row yet)
    let targetStudents: Array<{
      id: string;
      studentId: string;
      status: string;
      user: { id: string; firstName: string | null; lastName: string | null; email: string };
      parentLinks: Array<{
        parent: {
          user: { id: string; firstName: string | null; lastName: string | null; email: string };
        };
      }>;
    }> = [];

    const studentInclude = {
      user: { select: { id: true, firstName: true, lastName: true, email: true } },
      parentLinks: {
        include: {
          parent: {
            include: {
              user: { select: { id: true, firstName: true, lastName: true, email: true } },
            },
          },
        },
      },
    };

    if (studentId) {
      const sp = await prisma.studentProfile.findFirst({
        where: { OR: [{ id: studentId }, { userId: studentId }, { studentId }] },
        include: studentInclude,
      });
      if (sp) {
        const existingRec = await prisma.attendanceRecord.findFirst({
          where: { studentId: sp.id, date: { gte: dayStart, lt: dayEnd } },
        });
        targetStudents.push({
          id: sp.id,
          studentId: sp.studentId,
          status: existingRec?.status || "ABSENT",
          user: sp.user,
          parentLinks: sp.parentLinks as any,
        });
      }
    } else if (Array.isArray(studentIds) && studentIds.length > 0) {
      const sps = await prisma.studentProfile.findMany({
        where: { id: { in: studentIds } },
        include: studentInclude,
      });
      const recs = await prisma.attendanceRecord.findMany({
        where: { studentId: { in: sps.map((s) => s.id) }, date: { gte: dayStart, lt: dayEnd } },
      });
      const recMap = new Map(recs.map((r) => [r.studentId, r.status]));
      for (const sp of sps) {
        targetStudents.push({
          id: sp.id,
          studentId: sp.studentId,
          status: recMap.get(sp.id) || "ABSENT",
          user: sp.user,
          parentLinks: sp.parentLinks as any,
        });
      }
    } else {
      // Bulk: all active students (strictly exclude exempt)
      const allActive = await prisma.studentProfile.findMany({
        where: {
          status: { notIn: ["EXEMPT", "ARCHIVED", "TRANSFERRED"] as any },
        },
        include: studentInclude,
      });
      const allRecs = await prisma.attendanceRecord.findMany({
        where: { date: { gte: dayStart, lt: dayEnd } },
      });
      const recMap = new Map(allRecs.map((r) => [r.studentId, r.status]));

      for (const sp of allActive) {
        const currentStatus = recMap.get(sp.id);
        if (currentStatus === "PRESENT" || currentStatus === "MEDICAL" || currentStatus === "ON_LEAVE") {
          continue;
        }
        if (
          (currentStatus && statuses.includes(currentStatus)) ||
          (!currentStatus && statuses.includes("ABSENT"))
        ) {
          targetStudents.push({
            id: sp.id,
            studentId: sp.studentId,
            status: currentStatus || "ABSENT",
            user: sp.user,
            parentLinks: sp.parentLinks as any,
          });
        }
      }
    }

    if (targetStudents.length === 0) {
      return res.json({
        success: true,
        count: 0,
        parentsNotified: 0,
        message: "No students matching absent criteria found for this date.",
      });
    }

    let notifiedParentsCount = 0;
    const notificationsToCreate: any[] = [];
    const pushTasks: Array<() => Promise<any>> = [];
    const emailTasks: Array<() => Promise<any>> = [];

    for (const item of targetStudents) {
      const studentName = `${item.user?.firstName || ""} ${item.user?.lastName || ""}`.trim() || item.user?.email || "Talib";
      const statusLabel = item.status === "LATE" ? "LATE" : "ABSENT";
      const notifTitle = `⚠️ Attendance Notice: ${studentName} Marked ${statusLabel}`;
      const notifBody = `${studentName} was marked ${statusLabel} on ${dateFormatted}. If your child attended or if this was due to an excused medical/urgent reason, please submit an attendance grievance or justification via Parent Connect.`;

      // Auto-ensure attendance registry exists if absent
      if (!item.status || item.status === "ABSENT") {
        await prisma.attendanceRegistry.upsert({
          where: {
            studentId_date: {
              studentId: item.id,
              date: dayStart,
            },
          },
          update: {},
          create: {
            studentId: item.id,
            date: dayStart,
            status: "ABSENT",
            source: AttendanceSource.AUTO_ABSENT,
            remarks: `Unscanned absentee on ${dateFormatted} - Parent grievance notification sent`,
          },
        }).catch(() => { });
      }

      for (const pl of item.parentLinks || []) {
        const parentUser = pl.parent?.user;
        if (!parentUser || !parentUser.id) continue;

        notificationsToCreate.push({
          userId: parentUser.id,
          title: notifTitle,
          body: notifBody,
          type: "ATTENDANCE" as any,
          link: "/parent/grievances",
        });

        pushTasks.push(() =>
          sendPushToUser(parentUser.id, {
            title: notifTitle,
            body: notifBody,
            url: "/parent/grievances",
          }).catch(() => { })
        );

        if (parentUser.email) {
          const parentName = `${parentUser.firstName || "Mohteram"} ${parentUser.lastName || "Valed"}`.trim();
          emailTasks.push(() =>
            sendEmail({
              to: parentUser.email!,
              from: `"Qism al-Tahfeez Galiakot" <admin.galiakot@darseburhani.org>`,
              subject: `[Attendance Notice] ${studentName} marked ${statusLabel} on ${dateFormatted}`,
              transactional: true,
              html: `
                <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 16px; background-color: #ffffff;">
                  <div style="text-align: center; margin-bottom: 24px;">
                    <h2 style="color: #0f172a; margin: 0 0 6px 0; font-size: 20px;">Qism al-Tahfeez Galiakot</h2>
                    <p style="color: #64748b; font-size: 13px; margin: 0;">Attendance Department · Parent Connect</p>
                  </div>
                  <div style="background-color: ${statusLabel === "ABSENT" ? "#fef2f2" : "#fefce8"}; border: 1px solid ${statusLabel === "ABSENT" ? "#fecaca" : "#fef08a"}; border-radius: 12px; padding: 18px; margin-bottom: 20px;">
                    <h3 style="color: ${statusLabel === "ABSENT" ? "#991b1b" : "#854d0e"}; margin: 0 0 8px 0; font-size: 16px;">
                      Attendance Status: ${statusLabel}
                    </h3>
                    <p style="color: #334155; font-size: 14px; line-height: 1.5; margin: 0;">
                      Mohteram <strong>${parentName}</strong>, your child <strong>${studentName}</strong> (ITS: ${item.studentId || "—"}) was recorded as <strong>${statusLabel}</strong> on <strong>${dateFormatted}</strong>.
                    </p>
                  </div>
                  <p style="color: #475569; font-size: 13px; line-height: 1.6; margin-bottom: 20px;">
                    If your child was present in the class, or if their absence was due to illness, approved travel, or an emergency, you may file an attendance grievance or submit an excused justification directly to Idarah.
                  </p>
                  <div style="text-align: center; margin: 28px 0;">
                    <a href="https://darseburhani.org/parent/grievances" style="display: inline-block; background-color: #0f172a; color: #ffffff; text-decoration: none; font-weight: bold; font-size: 14px; padding: 12px 24px; border-radius: 8px;">
                      File Attendance Grievance / Justification →
                    </a>
                  </div>
                  <hr style="border: 0; border-top: 1px solid #f1f5f9; margin: 24px 0 16px 0;" />
                  <p style="color: #94a3b8; font-size: 11px; text-align: center; margin: 0;">
                    This is an automated notification from Qism al-Tahfeez Galiakot. All timestamps are in Indian Standard Time (Asia/Kolkata).
                  </p>
                </div>
              `,
            }).catch((err) => console.warn("[attendance-logs] Email dispatch notice:", err?.message || err))
          );
        }

        notifiedParentsCount++;
      }
    }

    if (notificationsToCreate.length > 0) {
      await prisma.notification.createMany({ data: notificationsToCreate });
    }

    // Run push and emails in parallel
    await Promise.allSettled([...pushTasks.map((t) => t()), ...emailTasks.map((t) => t())]);

    return res.json({
      success: true,
      count: targetStudents.length,
      parentsNotified: notifiedParentsCount,
      message: `Successfully dispatched attendance grievance notices to ${notifiedParentsCount} parent(s) for ${targetStudents.length} talabat.`,
    });
  } catch (error: any) {
    console.error("[attendance-logs] Send parent grievance error:", error);
    return res.status(500).json({ success: false, error: "Failed to dispatch parent grievance notices" });
  }
});

export default router;
