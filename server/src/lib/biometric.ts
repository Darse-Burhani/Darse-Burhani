import prisma from "./prisma";
import { cache } from "./cache";
import { appendLocalScanLog } from "./attendance-local-log";
import { queueAutoSheetSync } from "./google-attendance-sync";
import { resolveAliasIts } from "./hikvision/identity-aliases";
import { sendPushToUser, sendPushToUsers } from "./push";

export type ScanOutcome = "MATCHED" | "UNKNOWN" | "NO_CLASS" | "DUPLICATE" | "TOO_EARLY" | "WINDOW_CLOSED";

export interface BiometricClassMatch {
  classId: string;
  className: string;
  subject: string;
  period: number;
  startTime: string;
  endTime: string;
  status: "PRESENT" | "LATE" | "ON_LEAVE" | "MEDICAL" | string;
  attendanceId: string;
}

export interface BiometricEvent {
  id: string;
  type: ScanOutcome | "SYSTEM";
  fingerprint: string;
  deviceId: string | null;
  timestamp: string;
  role?: "STUDENT" | "TEACHER";
  student?: {
    id: string;
    userId: string;
    studentId: string;
    name: string;
    grade: string;
    section: string;
    avatarUrl?: string | null;
    its?: string | null;
    status?: string;
    leaveReason?: string;
    leaveType?: string;
  };
  teacher?: {
    id: string;
    userId: string;
    employeeId: string;
    name: string;
    department: string | null;
    status?: "PRESENT" | "LATE" | "ON_LEAVE" | "MEDICAL" | string;
    attendanceId?: string;
    avatarUrl?: string | null;
    its?: string | null;
    leaveReason?: string;
    leaveType?: string;
  };
  classes?: BiometricClassMatch[];
  message?: string;
  isDuplicate?: boolean;
  scanCount?: number;
  /** The daily scan window (Tilawat al Dua) that was applied to this scan. */
  scanWindow?: {
    name: string;
    startTime: string;
    endTime: string;
    lateEndTime?: string | null;
    graceMinutes: number;
    allowEarlyCheckIn?: boolean;
  };
  /** How the scan was verified: fingerprint, facial, rfid card, or generic biometric. */
  verifyMode?: "FINGERPRINT" | "FACIAL" | "CARD" | "BIOMETRIC";
}

export type BiometricMethod = "FINGERPRINT" | "FACIAL" | "CARD" | "BIOMETRIC";

/**
 * Normalize a device-provided verify mode into a stable method label.
 * Correctly distinguishes Face vs Fingerprint and prevents combo modes (like "cardOrFaceOrFp") from being rejected as CARD.
 */
export function normalizeVerifyMode(mode?: string | number | null): BiometricMethod {
  const raw = String(mode ?? "").trim().toLowerCase();
  if (!raw) return "BIOMETRIC";

  if (/^\d+$/.test(raw)) {
    const n = Number(raw);
    if (n === 6 || n === 11 || n === 12 || n === 75 || n === 76 || n === 77) return "FACIAL";
    if (n === 4 || n === 5 || n === 7 || n === 8 || n === 9 || n === 10 || n === 13 || n === 78) return "FINGERPRINT";
    if (n === 1 || n === 2) return "CARD";
    return "BIOMETRIC";
  }

  // Pure Face mentions
  if (/face|facial/i.test(raw) && !/finger|fp/i.test(raw)) return "FACIAL";
  // Pure Fingerprint mentions
  if (/finger|fp|thumb|palm/i.test(raw) && !/face|facial/i.test(raw)) return "FINGERPRINT";
  // Combined / multi-biometric modes (e.g. "cardOrFaceOrFp", "faceOrFp", "fpOrFace", "faceAndFp")
  if (/face|facial/i.test(raw) && /finger|fp/i.test(raw)) {
    return raw.indexOf("face") <= raw.indexOf("fp") && raw.indexOf("face") <= raw.indexOf("finger") ? "FACIAL" : "FINGERPRINT";
  }
  // Pure card-only mentions (no face or fingerprint component)
  if (/card|rfid/i.test(raw) && !/face|finger|fp|biometric/i.test(raw)) return "CARD";

  return "BIOMETRIC";
}

export interface ScanWindowConfig {
  name: string;
  startTime: string;
  /** On-time window closes here — scans at or before this are PRESENT. */
  endTime: string;
  /** Late window closes here — scans in (endTime, lateEndTime] are LATE. Null = no late zone. */
  lateEndTime: string | null;
  startMinutes: number;
  endMinutes: number;
  lateEndMinutes: number;
  graceMinutes: number;
  enabled: boolean;
  allowEarlyCheckIn?: boolean;
  /** Faculty applicability roster (teacherProfile ids). Empty = applies to everyone. */
  applicableTeacherIds: string[];
  /** Faculty exemption roster (teacherProfile ids). */
  exemptTeacherIds: string[];
  /** Student/Class applicability roster (class ids). Empty = applies to all classes. */
  applicableClassIds: string[];
  /** Student exemption roster (studentProfile ids). */
  exemptStudentIds: string[];
  /** Biometric terminal applicability roster (device ids or hosts). Empty = applies to all terminals. */
  applicableDeviceIds?: string[];
  /** Which role timer this config was built from. */
  role: "STUDENT" | "TEACHER";
  /** Source schedule event (one unified event carries both timers). */
  eventId: string;
  eventName: string;
  /** Subsystem mode: HIKVISION hardware devices, MANUAL register, or BOTH */
  windowType: "HIKVISION" | "MANUAL" | "BOTH";
}

/**
 * Raw schedule-event row shape (unified model: one event carries the Talabat
 * timer in startTime/endTime/lateEndTime plus an optional faculty timer in
 * facultyStartTime/facultyEndTime/facultyLateEndTime).
 */
export interface ScanWindowRowLike {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  lateEndTime?: string | null;
  graceMinutes?: number;
  enabled: boolean;
  applicableTeacherIds?: string[];
  exemptTeacherIds?: string[];
  applicableClassIds?: string[];
  exemptStudentIds?: string[];
  applicableDeviceIds?: string[];
  facultyStartTime?: string | null;
  facultyEndTime?: string | null;
  facultyLateEndTime?: string | null;
  facultyEnabled?: boolean;
}

export type AttendanceWindowType = "HIKVISION" | "MANUAL" | "BOTH";

export function getWindowType(w: ScanWindowRowLike): AttendanceWindowType {
  const exempt = w.exemptStudentIds || [];
  // 1. Explicitly configured windowType tag takes precedence
  if (exempt.includes("TYPE_BOTH") || /\[both\]/i.test(w.name)) {
    return "BOTH";
  }
  if (exempt.includes("TYPE_HIKVISION") || /\[hikvision\]|\[hik\]/i.test(w.name)) {
    return "HIKVISION";
  }
  if (exempt.includes("TYPE_MANUAL") || /\[manual\]/i.test(w.name)) {
    return "MANUAL";
  }
  // 2. Legacy fallback to ID prefix
  if (w.id.startsWith("manual_")) {
    return "MANUAL";
  }
  if (w.id.startsWith("hik_") || w.id === "default") {
    return "HIKVISION";
  }
  return "HIKVISION";
}

/** True when the event row carries a usable faculty timer. */
export function hasFacultyTimer(w: ScanWindowRowLike): boolean {
  return Boolean(w.facultyStartTime && w.facultyEndTime);
}

/**
 * E-Learning sessions are faculty-only by policy: only Asaatizah scan into
 * them. Talabat/student scans must never attach to an E-Learning schedule,
 * even if the row still carries a stale student audience flag.
 */
export function isELearningWindow(w: ScanWindowRowLike): boolean {
  return /e[\s._-]?learning/i.test(w.name || "");
}

/** Legacy standalone faculty rows (pre-unification) double as faculty timer source. */
export function isLegacyFacultyRow(w: ScanWindowRowLike): boolean {
  return (
    !hasFacultyTimer(w) &&
    (w.id === "faculty_default" ||
      w.id === "faculty" ||
      /faculty|teacher|staff|asateezah/i.test(w.name))
  );
}

/** Determine whether an attendance schedule is ONLY FACULTY, ONLY TALABAT, or DUAL (BOTH). */
export function getAudienceType(w: ScanWindowRowLike): "FACULTY" | "ALL_STUDENTS" | "BOTH" {
  const exempt = w.exemptStudentIds || [];
  // E-Learning is always faculty-only. This check deliberately runs before the
  // stored audience flags so a legacy/incorrect student audience cannot leak
  // Talabat scans into an E-Learning schedule.
  if (isELearningWindow(w)) {
    return "FACULTY";
  }
  if (exempt.includes("AUDIENCE_BOTH")) {
    return "BOTH";
  }
  if (exempt.includes("AUDIENCE_FACULTY")) {
    return "FACULTY";
  }
  if (exempt.includes("AUDIENCE_STUDENT")) {
    return "ALL_STUDENTS";
  }
  if (/tilawat/i.test(w.name || "")) {
    return "BOTH";
  }
  if (isLegacyFacultyRow(w)) {
    return "FACULTY";
  }
  if (hasFacultyTimer(w)) {
    return "BOTH";
  }
  return "ALL_STUDENTS";
}

/**
 * IST wall-clock range of an event for a role, in minutes since midnight.
 * Null when the event exposes no usable timer for that role (e.g. a
 * student-only evening event has no faculty timer).
 */
export function eventRangeForRole(
  w: ScanWindowRowLike,
  role: "STUDENT" | "TEACHER",
): { startMin: number; endMin: number; lateMin: number; enabled: boolean } | null {
  const exempt = w.exemptStudentIds || [];
  if (role === "TEACHER") {
    // Strictly exclude student-only rows. E-Learning is the exception: it is
    // faculty-only by policy, so a stale AUDIENCE_STUDENT flag must not hide
    // the faculty timer.
    if (!isELearningWindow(w) && exempt.includes("AUDIENCE_STUDENT")) {
      return null;
    }
    if (hasFacultyTimer(w)) {
      if (w.facultyEnabled === false) return null;
      const s = toMinutes(w.facultyStartTime as string);
      const e = toMinutes(w.facultyEndTime as string);
      const late = Math.max(e, toMinutes(w.facultyLateEndTime ?? w.facultyEndTime ?? ""));
      return { startMin: s, endMin: e, lateMin: late, enabled: w.enabled };
    }
    // Legacy fallback: standalone faculty rows use their own columns.
    if (isLegacyFacultyRow(w) || exempt.includes("AUDIENCE_FACULTY")) {
      if (!w.enabled) return null;
      const s = toMinutes(w.startTime);
      const e = toMinutes(w.endTime);
      const late = Math.max(e, toMinutes(w.lateEndTime ?? w.endTime));
      return { startMin: s, endMin: e, lateMin: late, enabled: w.enabled };
    }
    // Unified schedule fallback: If the row is enabled and faculty is not explicitly disabled
    if (w.enabled && w.facultyEnabled !== false) {
      const s = toMinutes(w.facultyStartTime || w.startTime);
      const e = toMinutes(w.facultyEndTime || w.endTime);
      const late = Math.max(e, toMinutes(w.facultyLateEndTime || w.facultyEndTime || w.lateEndTime || w.endTime));
      return { startMin: s, endMin: e, lateMin: late, enabled: w.enabled };
    }
    return null;
  }
  // Role === "STUDENT": strictly exclude faculty-only rows.
  // E-Learning schedules are faculty-only: no Talabat scan may ever attach.
  if (isELearningWindow(w) || isLegacyFacultyRow(w) || exempt.includes("AUDIENCE_FACULTY")) {
    return null;
  }
  if (!w.enabled) return null;
  const s = toMinutes(w.startTime);
  const e = toMinutes(w.endTime);
  const late = Math.max(e, toMinutes(w.lateEndTime ?? w.endTime));
  return { startMin: s, endMin: e, lateMin: late, enabled: w.enabled };
}

const MAX_EVENTS = 300;
const MOCK_INTERVAL_MS = 4000;

type SseClient = (payload: string) => void;

const events: BiometricEvent[] = [];
const sseClients = new Set<SseClient>();
const startedAt = Date.now();

let mockTimer: ReturnType<typeof setInterval> | null = null;
let lastMockWarningAt = 0;

// Fingerprints that scanned but matched no talabat (for onboarding real devices).
const MAX_UNMATCHED = 200;
const unmatchedFp = new Map<string, { count: number; firstSeen: number; lastSeen: number }>();

function makeId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function pushEvent(
  event: Omit<BiometricEvent, "id" | "timestamp">,
  scanTime?: Date,
  /** If true, store in history but do NOT broadcast via SSE (e.g. duplicate re-scans). */
  silent = false,
): BiometricEvent {
  prunePreviousDayEvents();
  const full: BiometricEvent = {
    ...event,
    id: makeId(),
    timestamp: (scanTime ?? new Date()).toISOString(),
  };
  events.push(full);
  if (events.length > MAX_EVENTS) {
    events.splice(0, events.length - MAX_EVENTS);
  }
  // Mirror every scan outcome to the local daily log file
  // (server/logs/attendance/YYYY-MM-DD.jsonl) so no scan is ever only
  // in memory — even UNKNOWN / duplicate scans are auditable.
  try {
    const teacher = (full as BiometricEvent).teacher;
    const student = (full as BiometricEvent).student;
    const personId =
      teacher?.employeeId ?? student?.studentId ?? (full.fingerprint || null);
    const name = teacher?.name ?? student?.name ?? null;
    const status =
      teacher?.status ??
      (full.classes && full.classes.length > 0 ? full.classes[0].status : null);
    appendLocalScanLog({
      timestamp: full.timestamp,
      eventId: full.id,
      outcome: full.type,
      role: full.role ?? (teacher ? "TEACHER" : student ? "STUDENT" : null),
      fingerprint: full.fingerprint,
      deviceId: full.deviceId,
      personId,
      name,
      status,
      checkInIST: full.timestamp
        ? getISTDetails(parseScanTime(full.timestamp)).timeFormatted12
        : null,
      verifyMode: full.verifyMode ?? null,
      message: full.message ?? null,
    });
  } catch {
    // Local logging must never break scan processing.
  }

  // Always broadcast live events to all connected SSE clients (even duplicate re-scans)
  // so live ticker and dashboards update instantaneously.
  const payload = `data: ${JSON.stringify(full)}\n\n`;
  for (const send of sseClients) {
    try {
      send(payload);
    } catch {
      // A slow/disconnected client must not break the loop.
    }
  }
  return full;
}

/**
 * Broadcast an arbitrary attendance update or system notification to all connected SSE clients.
 */
export function broadcastAttendanceEvent(data: Record<string, any>): void {
  const payload = `data: ${JSON.stringify({
    ...data,
    id: data.id || makeId(),
    timestamp: data.timestamp || new Date().toISOString(),
  })}\n\n`;

  for (const send of sseClients) {
    try {
      send(payload);
    } catch {
      // Ignore disconnected clients
    }
  }
}

function toMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

/**
 * Parse an incoming scan timestamp from any biometric device or manual entry,
 * ensuring it accurately converts to a valid Date in Indian Standard Time (UTC+05:30).
 */
export function parseScanTime(input?: string | number | Date | null): Date {
  if (!input) return new Date();
  if (input instanceof Date) return isNaN(input.getTime()) ? new Date() : input;
  if (typeof input === "number") return new Date(input);

  const raw = String(input).trim();
  if (!raw) return new Date();

  // If already contains offset like +05:30, Z, or timezone offset
  if (/[Zz]|([+-]\d{2}:?\d{2})$/.test(raw)) {
    const d = new Date(raw);
    if (!isNaN(d.getTime())) return d;
  }

  // Format "YYYY-MM-DDTHH:mm:ss" or "YYYY/MM/DD HH:mm:ss" or "YYYY-MM-DD HH:mm:ss" without offset
  const normalized = raw.replace(/\//g, "-").replace(" ", "T");
  const isoMatch = normalized.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?/);
  if (isoMatch) {
    const [_, y, m, d, h, min, s, ms] = isoMatch;
    const isoWithIST = `${y}-${m}-${d}T${h}:${min}:${s}${ms ? `.${ms}` : ""}+05:30`;
    const parsed = new Date(isoWithIST);
    if (!isNaN(parsed.getTime())) return parsed;
  }

  // Format "DD-MM-YYYY HH:mm:ss" or "DD/MM/YYYY HH:mm:ss"
  const dmyMatch = raw.match(/^(\d{2})[/-](\d{2})[/-](\d{4})[ T](\d{2}):(\d{2}):(\d{2})/);
  if (dmyMatch) {
    const [_, d, m, y, h, min, s] = dmyMatch;
    const isoWithIST = `${y}-${m}-${d}T${h}:${min}:${s}+05:30`;
    const parsed = new Date(isoWithIST);
    if (!isNaN(parsed.getTime())) return parsed;
  }

  const fallback = new Date(raw);
  return isNaN(fallback.getTime()) ? new Date() : fallback;
}

/**
 * Get accurate Indian Standard Time (IST - Asia/Kolkata, UTC+05:30) values for a Date.
 */
export function getISTDetails(date: Date = new Date()) {
  const formatter = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value || "00";
  const year = parseInt(get("year"), 10);
  const month = parseInt(get("month"), 10) - 1; // 0-indexed
  const day = parseInt(get("day"), 10);
  let hours = parseInt(get("hour"), 10);
  if (hours === 24) hours = 0;
  const minutes = parseInt(get("minute"), 10);
  const seconds = parseInt(get("second"), 10);

  const scanMinutes = hours * 60 + minutes;

  // Calendar day start in UTC for this IST calendar day
  const calendarDayUTC = new Date(Date.UTC(year, month, day));

  const timeFormatted12 = date.toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  return {
    year,
    month,
    day,
    hours,
    minutes,
    seconds,
    scanMinutes,
    calendarDayUTC,
    timeFormatted12,
  };
}

export function getStartOfDayIST(dateInput: Date | string = new Date()): Date {
  const d = typeof dateInput === "string" ? new Date(dateInput.includes("T") ? dateInput : `${dateInput}T00:00:00Z`) : dateInput;
  const valid = isNaN(d.getTime()) ? new Date() : d;
  return getISTDetails(valid).calendarDayUTC;
}

/**
 * Get the daily biometric scan configuration for a specific role.
 *
 * Unified-event model: ONE schedule event carries BOTH the Talabat timer
 * (startTime/endTime/lateEndTime) and the faculty timer
 * (facultyStartTime/facultyEndTime/facultyLateEndTime). When several events
 * expose a timer for the role, the event containing `when` wins; otherwise
 * the earliest event is returned (preserves old single-window behaviour).
 */
export async function getScanWindow(
  role?: "STUDENT" | "TEACHER",
  when: Date = new Date(),
  hardwareOnly = false,
  deviceId?: string,
  deviceHost?: string,
): Promise<ScanWindowConfig | null> {
  let windows = await getRoleWindows(role ?? "STUDENT", hardwareOnly);
  if (deviceId || deviceHost) {
    const matching = windows.filter((w) => {
      if (!w.applicableDeviceIds || w.applicableDeviceIds.length === 0) return true;
      return (
        (deviceId && w.applicableDeviceIds.includes(deviceId)) ||
        (deviceHost && w.applicableDeviceIds.includes(deviceHost))
      );
    });
    if (matching.length > 0) {
      windows = matching;
    } else {
      return null;
    }
  }
  if (windows.length === 0) return null;
  const { scanMinutes } = getISTDetails(when);
  return (
    windows.find((w) => scanMinutes >= w.startMinutes && scanMinutes <= w.lateEndMinutes) ??
    windows[0]
  );
}

/**
 * Every schedule event exposing a usable timer for the role, earliest first.
 * TEACHER falls back to legacy standalone faculty rows (pre-unification).
 */
export async function getRoleWindows(
  role: "STUDENT" | "TEACHER",
  hardwareOnly = false,
): Promise<ScanWindowConfig[]> {
  const rows = (await prisma.biometricScanWindow.findMany({
    orderBy: { startTime: "asc" },
  })) as unknown as ScanWindowRowLike[];

  const out: ScanWindowConfig[] = [];
  for (const row of rows) {
    if (hardwareOnly && getWindowType(row) === "MANUAL") {
      continue;
    }
    const cfg = toWindowConfig(row, role);
    if (cfg) out.push(cfg);
  }

  // Preferred-event ordering: the primary "default" event first, then by start.
  out.sort((a, b) => {
    const aFirst = a.eventId === "default" ? 0 : 1;
    const bFirst = b.eventId === "default" ? 0 : 1;
    return aFirst - bFirst || a.startMinutes - b.startMinutes;
  });
  return out;
}

export interface RoleWindowStatus {
  isOpen: boolean;
  isUpcoming: boolean;
  isExceeded: boolean;
  isDisabled: boolean;
  window: ScanWindowConfig | null;
  message: string;
}

/**
 * Build a ScanWindowConfig for one role from a unified event row.
 * Returns null when the event exposes no usable timer for the role
 * (e.g. a student-only event has no faculty timer).
 */
export function toWindowConfig(w: ScanWindowRowLike, role: "STUDENT" | "TEACHER" = "STUDENT"): ScanWindowConfig | null {
  const range = eventRangeForRole(w, role);
  if (!range) return null;
  const startTime =
    role === "TEACHER" ? (w.facultyStartTime || w.startTime) : w.startTime;
  const endTime =
    role === "TEACHER" ? (w.facultyEndTime || w.endTime) : w.endTime;
  const lateEndTime =
    role === "TEACHER"
      ? (w.facultyLateEndTime || w.facultyEndTime || w.lateEndTime || w.endTime)
      : (w.lateEndTime ?? w.endTime);
  return {
    name: `${w.name} — ${role === "TEACHER" ? "Faculty" : "Students"}`,
    startTime,
    endTime,
    lateEndTime,
    startMinutes: range.startMin,
    endMinutes: range.endMin,
    lateEndMinutes: range.lateMin,
    graceMinutes: w.graceMinutes ?? 0,
    enabled: range.enabled,
    allowEarlyCheckIn: false,
    applicableTeacherIds: w.applicableTeacherIds ?? [],
    exemptTeacherIds: w.exemptTeacherIds ?? [],
    applicableClassIds: w.applicableClassIds ?? [],
    exemptStudentIds: w.exemptStudentIds ?? [],
    applicableDeviceIds:
      (w.applicableDeviceIds && w.applicableDeviceIds.length > 0)
        ? w.applicableDeviceIds
        : (w.exemptStudentIds || []).filter((s) => s.startsWith("DEV_")).map((s) => s.replace(/^DEV_/, "")),
    role,
    eventId: w.id,
    eventName: w.name,
    windowType: getWindowType(w),
  };
}

/**
 * Resolve the attendance outcome for a scan minute inside an open window:
 * [start, end] => PRESENT (on-time), (end, lateEnd] => LATE,
 * before start => TOO_EARLY, after lateEnd => CLOSED.
 */
export function resolveScanStatus(
  window: ScanWindowConfig,
  scanMinutes: number,
): "TOO_EARLY" | "PRESENT" | "LATE" | "CLOSED" {
  if (scanMinutes < window.startMinutes) return "PRESENT"; // Early arrivals are PRESENT (on-time)

  // The admin-configured grace period extends the ON-TIME boundary: a scan
  // after endTime but within endTime + graceMinutes still counts as PRESENT.
  // The grace period was previously stored on the window but never applied, so
  // scans inside the grace were wrongly marked LATE.
  const grace = Math.max(0, window.graceMinutes || 0);
  const presentUntil = window.endMinutes + grace;
  if (scanMinutes <= presentUntil) return "PRESENT";

  // Late zone still ends at the configured late boundary; a grace period can
  // never push the late cut-off earlier than the on-time boundary itself.
  const lateUntil = Math.max(window.lateEndMinutes, presentUntil);
  if (scanMinutes <= lateUntil) return "LATE";

  return "CLOSED";
}

export function windowPayload(window: ScanWindowConfig | null) {
  if (!window) return undefined;
  return {
    name: window.eventName,
    eventId: window.eventId,
    role: window.role,
    startTime: window.startTime,
    endTime: window.endTime,
    lateEndTime: window.lateEndTime,
    graceMinutes: window.graceMinutes,
    allowEarlyCheckIn: window.allowEarlyCheckIn,
    windowType: window.windowType,
  };
}

/**
 * Check if scanning is open for a specific role (STUDENT or TEACHER).
 * A role is open when ANY schedule event exposing that role's timer contains
 * the scan time: [startTime, endTime] scans mark PRESENT (on-time),
 * (endTime, lateEndTime] scans mark LATE. Before the first timer is too
 * early, after the last timer is closed — unscanned members become ABSENT
 * via auto-mark.
 */
export async function isRoleWindowOpen(
  role: "STUDENT" | "TEACHER",
  scanTime: Date = new Date(),
  hardwareOnly = false,
): Promise<RoleWindowStatus> {
  const windows = await getRoleWindows(role, hardwareOnly);
  const roleName = role === "STUDENT" ? "Students" : "Faculty (Teacher)";

  const usable = windows.filter((w) => w.enabled);
  if (usable.length === 0) {
    return {
      isOpen: false,
      isUpcoming: false,
      isExceeded: false,
      isDisabled: true,
      window: windows[0] ?? null,
      message: `${roleName} scanning is DISABLED by Admin schedule`,
    };
  }

  const { scanMinutes } = getISTDetails(scanTime);
  const containing = usable.find(
    (w) =>
      scanMinutes >= w.startMinutes &&
      scanMinutes <= Math.max(w.lateEndMinutes, w.endMinutes + Math.max(0, w.graceMinutes || 0)),
  );
  if (containing) {
    const phase = resolveScanStatus(containing, scanMinutes);
    const phaseLabel = phase === "PRESENT" ? "ON-TIME" : "LATE";
    return {
      isOpen: true,
      isUpcoming: false,
      isExceeded: false,
      isDisabled: false,
      window: containing,
      message: `${roleName} scanning is ACTIVE (${phaseLabel} in "${containing.eventName}": ${containing.startTime}–${containing.endTime} on-time, till ${containing.lateEndTime} late IST)`,
    };
  }

  const upcoming = usable
    .filter((w) => scanMinutes < w.startMinutes)
    .sort((a, b) => a.startMinutes - b.startMinutes)[0];
  if (upcoming) {
    return {
      isOpen: false,
      isUpcoming: true,
      isExceeded: false,
      isDisabled: false,
      window: upcoming,
      message: `${roleName} scanning window has not opened yet (Opens at ${upcoming.startTime} IST in "${upcoming.eventName}")`,
    };
  }

  const last = [...usable].sort((a, b) => b.lateEndMinutes - a.lateEndMinutes)[0];
  return {
    isOpen: false,
    isUpcoming: false,
    isExceeded: true,
    isDisabled: false,
    window: last,
    message: `${roleName} scanning window is closed (Late window closed at ${last.lateEndTime} IST in "${last.eventName}" — unscanned members are ABSENT)`,
  };
}

/**
 * Check if ANY hardware biometric scan window (Student or Faculty) is currently active,
 * or opening within a pre-start buffer (default 5 mins) to accept scans.
 */
export async function isAnyHardwareWindowOpen(
  when: Date = new Date(),
  preBufferMinutes = 5,
  targetDeviceId?: string,
  targetDeviceHost?: string,
  postBufferMinutes = 2,
): Promise<{ isOpen: boolean; activeWindows: ScanWindowConfig[]; reason: string }> {
  const [studentWindows, teacherWindows] = await Promise.all([
    getRoleWindows("STUDENT", true),
    getRoleWindows("TEACHER", true),
  ]);

  const allWindows = [...studentWindows, ...teacherWindows].filter((w) => w.enabled);
  if (allWindows.length === 0) {
    return { isOpen: false, activeWindows: [], reason: "No active hardware scan windows configured" };
  }

  const { scanMinutes } = getISTDetails(when);
  let activeWindows = allWindows.filter(
    (w) =>
      scanMinutes >= Math.max(0, w.startMinutes - preBufferMinutes) &&
      scanMinutes <= Math.min(1439, w.lateEndMinutes + postBufferMinutes),
  );

  if (targetDeviceId || targetDeviceHost) {
    activeWindows = activeWindows.filter((w) => {
      if (!w.applicableDeviceIds || w.applicableDeviceIds.length === 0) return true;
      return (
        (targetDeviceId && w.applicableDeviceIds.includes(targetDeviceId)) ||
        (targetDeviceHost && w.applicableDeviceIds.includes(targetDeviceHost))
      );
    });
  }

  if (activeWindows.length > 0) {
    return { isOpen: true, activeWindows, reason: `Active window(s): ${activeWindows.map((w) => w.name).join(", ")}` };
  }

  return { isOpen: false, activeWindows: [], reason: "All hardware scan windows are currently closed for today (or terminal is restricted for active window)" };
}

/**
 * Strict hardware-schedule gate used by scan processing.
 *
 * Evaluates the hardware scan windows ACTIVE at `when` and answers three
 * questions in one pass:
 * - `open`             — is any hardware event running right now?
 * - `facultyOnlyOpen`  — is the active event FACULTY-only (talabat excluded)?
 * - `terminalRestricted` — is this terminal excluded from polling because the
 *   active event restricts polling to specific terminals (applicableDeviceIds)?
 *
 * When `terminalRestricted` is true, scans arriving from that terminal must be
 * acknowledged without marking attendance — strict polling enforcement at the
 * single choke-point every scan path (ISAPI poller + webhook push) funnels
 * through (processBiometricScan).
 */
export async function getHardwareWindowGate(
  when: Date = new Date(),
  deviceId?: string | null,
  deviceHost?: string | null,
  preBufferMinutes = 5,
): Promise<{
  open: boolean;
  facultyOnlyOpen: boolean;
  restricted: boolean;
  eventName: string | null;
}> {
  const rows = (await prisma.biometricScanWindow.findMany({
    orderBy: { startTime: "asc" },
  })) as unknown as ScanWindowRowLike[];

  const { scanMinutes } = getISTDetails(when);

  const active = rows.filter((row) => {
    if (!row.enabled) return false;
    // Hardware events only — MANUAL roll-call rows never gate terminal polling
    if (getWindowType(row) === "MANUAL") return false;
    const studentRange = eventRangeForRole(row, "STUDENT");
    const facultyRange = eventRangeForRole(row, "TEACHER");
    const startMin = Math.min(
      studentRange ? studentRange.startMin : Number.POSITIVE_INFINITY,
      facultyRange ? facultyRange.startMin : Number.POSITIVE_INFINITY,
    );
    const lateMin = Math.max(
      studentRange ? studentRange.lateMin : Number.NEGATIVE_INFINITY,
      facultyRange ? facultyRange.lateMin : Number.NEGATIVE_INFINITY,
    );
    if (!Number.isFinite(startMin) || !Number.isFinite(lateMin)) return false;
    return scanMinutes >= Math.max(0, startMin - preBufferMinutes) && scanMinutes <= lateMin;
  });

  if (active.length === 0) {
    return { open: false, facultyOnlyOpen: false, restricted: false, eventName: null };
  }

  // Terminal eligibility: evaluate per-window so overlapping Student and Staff
  // windows on different devices never cross-block or overlay each other.
  const eligibleActive = active.filter((row) => {
    if (!deviceId && !deviceHost) return true;
    const devs = Array.isArray(row.applicableDeviceIds) ? row.applicableDeviceIds : [];
    if (devs.length === 0) return true;
    return (
      (Boolean(deviceId) && devs.includes(deviceId as string)) ||
      (Boolean(deviceHost) && devs.includes(deviceHost as string))
    );
  });

  if (eligibleActive.length === 0) {
    return {
      open: true,
      facultyOnlyOpen: false,
      restricted: true,
      eventName: active.map((row) => row.name).join(", "),
    };
  }

  // Only treat as faculty-only if EVERY eligible active window on this device is FACULTY-only.
  const facultyOnlyOpen = eligibleActive.every((row) => getAudienceType(row) === "FACULTY");
  const eventName = facultyOnlyOpen
    ? (eligibleActive.find((row) => getAudienceType(row) === "FACULTY")?.name ?? null)
    : null;

  return { open: true, facultyOnlyOpen, restricted: false, eventName };
}

const STUDENT_SELECT = {
  id: true,
  userId: true,
  studentId: true,
  grade: true,
  section: true,
  biometricHash: true,
  its: true,
  darsId: true,
  trNo: true,
  mobileNumber: true,
  user: { select: { firstName: true, lastName: true, email: true, avatarUrl: true } },
} as const;

export interface ResolvedStudent {
  id: string;
  userId: string;
  studentId: string;
  grade: string;
  section: string;
  its?: string | null;
  trNo?: string | null;
  darsId?: string | null;
  user: { firstName: string; lastName: string; email?: string; avatarUrl?: string | null };
}

export interface ResolvedTeacher {
  id: string;
  userId: string;
  employeeId: string;
  department: string | null;
  user: { firstName: string; lastName: string; email?: string; avatarUrl?: string | null };
}

/**
 * Ultra-resilient student resolver matching against multiple identifier variations:
 * 1. Exact biometricHash
 * 2. Exact its, studentId, darsId, trNo
 * 3. Leading zero-stripped numeric matches (e.g. Hikvision "0000000030382757" -> "30382757")
 * 4. User ID or Email
 * 5. Prefix variations (e.g. "STU-30382757", "ITS-30382757")
 * 6. Mobile number / phone matches
 */
export async function resolveStudent(ref: string): Promise<ResolvedStudent | null> {
  const raw = String(ref || "").trim();
  if (!raw) return null;

  const strippedNum = raw.replace(/^0+/, "");
  const candidates = Array.from(new Set([raw, strippedNum])).filter(Boolean);

  // 1. Direct match by biometricHash
  const byHash = await prisma.studentProfile.findFirst({
    where: { biometricHash: { in: candidates } },
    select: STUDENT_SELECT,
  });
  if (byHash) return byHash;

  // 2. Direct match across all standard IDs (studentId, its, darsId, trNo, id, userId, mobileNumber)
  const byId = await prisma.studentProfile.findFirst({
    where: {
      OR: [
        { id: { in: candidates } },
        { userId: { in: candidates } },
        { studentId: { in: candidates } },
        { its: { in: candidates } },
        { darsId: { in: candidates } },
        { trNo: { in: candidates } },
        { mobileNumber: { in: candidates } },
      ],
    },
    select: STUDENT_SELECT,
  });
  if (byId) return byId;

  // 3. Match by User email or User ID
  const byUser = await prisma.studentProfile.findFirst({
    where: {
      user: {
        OR: [
          { email: { equals: raw, mode: "insensitive" } },
          { id: raw },
        ],
      },
    },
    select: STUDENT_SELECT,
  });
  if (byUser) return byUser;

  // 4. Prefix-stripped normalization (e.g. "STU-30382757", "ITS-30382757", "FP-...")
  const prefixMatch = raw.match(/^(?:STU|ITS|FP|CARD|ID|TALABAT)[-_:.]?(.*)$/i);
  if (prefixMatch && prefixMatch[1]) {
    const inner = prefixMatch[1].trim();
    const innerStripped = inner.replace(/^0+/, "");
    const innerCandidates = Array.from(new Set([inner, innerStripped])).filter(Boolean);
    const byPrefix = await prisma.studentProfile.findFirst({
      where: {
        OR: [
          { studentId: { in: innerCandidates } },
          { its: { in: innerCandidates } },
          { darsId: { in: innerCandidates } },
          { trNo: { in: innerCandidates } },
          { biometricHash: { in: innerCandidates } },
          { id: { in: innerCandidates } },
        ],
      },
      select: STUDENT_SELECT,
    });
    if (byPrefix) return byPrefix;
  }

  // 5. Device-enrolled alias names / typo employee numbers (e.g. "30450861" -> "30150861")
  const aliasIts = resolveAliasIts(raw);
  if (aliasIts) {
    const byAlias = await prisma.studentProfile.findFirst({
      where: {
        OR: [
          { its: aliasIts },
          { studentId: aliasIts },
          { biometricHash: aliasIts },
        ],
      },
      select: STUDENT_SELECT,
    });
    if (byAlias) return byAlias;
  }

  // 6. Case-insensitive studentId / its check
  return prisma.studentProfile.findFirst({
    where: {
      OR: [
        { studentId: { equals: raw, mode: "insensitive" } },
        { its: { equals: raw, mode: "insensitive" } },
        ...(strippedNum ? [
          { studentId: { equals: strippedNum, mode: "insensitive" as const } },
          { its: { equals: strippedNum, mode: "insensitive" as const } },
        ] : []),
      ],
    },
    select: STUDENT_SELECT,
  });
}

/**
 * Resolve Teacher / Faculty for biometric passes
 */
export async function resolveTeacher(ref: string): Promise<ResolvedTeacher | null> {
  const raw = String(ref || "").trim();
  if (!raw) return null;

  const teacherSelect = {
    id: true,
    userId: true,
    employeeId: true,
    its: true,
    department: true,
    user: { select: { firstName: true, lastName: true, email: true, avatarUrl: true } },
  } as const;

  const strippedNum = raw.replace(/^0+/, "");
  const candidates = Array.from(new Set([raw, strippedNum])).filter(Boolean);

  // 1. Direct match by biometricHash
  const byHash = await prisma.teacherProfile.findFirst({
    where: { biometricHash: { in: candidates } },
    select: teacherSelect,
  });
  if (byHash) return byHash as any;

  // 2. Direct match by standard IDs (employeeId, its, id, userId, mobile)
  const byId = await prisma.teacherProfile.findFirst({
    where: {
      OR: [
        { id: { in: candidates } },
        { userId: { in: candidates } },
        { employeeId: { in: candidates } },
        { its: { in: candidates } },
        { mobile: { in: candidates } },
        { user: { email: { equals: raw, mode: "insensitive" } } },
      ],
    },
    select: teacherSelect,
  });
  if (byId) return byId as any;

  // 3. Prefix-stripped normalization (e.g. "EMP-50463544", "FAC-50463544", "TEA-50463544", "ITS-50463544")
  const prefixMatch = raw.match(/^(?:EMP|TEA|FAC|STAFF|TEACHER|FACULTY|ITS|FP|CARD|ID)[-_:.]?(.*)$/i);
  if (prefixMatch && prefixMatch[1]) {
    const inner = prefixMatch[1].trim();
    const innerStripped = inner.replace(/^0+/, "");
    const innerCandidates = Array.from(new Set([inner, innerStripped])).filter(Boolean);
    const byPrefix = await prisma.teacherProfile.findFirst({
      where: {
        OR: [
          { employeeId: { in: innerCandidates } },
          { its: { in: innerCandidates } },
          { biometricHash: { in: innerCandidates } },
          { id: { in: innerCandidates } },
        ],
      },
      select: teacherSelect,
    });
    if (byPrefix) return byPrefix as any;
  }

  // 4. Device-enrolled alias names (e.g. "Mustafa Bhai Moiz Bhai Manpur") → canonical ITS
  const aliasIts = resolveAliasIts(raw);
  if (aliasIts) {
    const byAlias = await prisma.teacherProfile.findFirst({
      where: { OR: [{ its: aliasIts }, { employeeId: aliasIts }, { biometricHash: aliasIts }] },
      select: teacherSelect,
    });
    if (byAlias) return byAlias as any;
  }

  // 5. Case-insensitive employeeId / its check
  return prisma.teacherProfile.findFirst({
    where: {
      OR: [
        { employeeId: { equals: raw, mode: "insensitive" } },
        { its: { equals: raw, mode: "insensitive" } },
        ...(strippedNum ? [
          { employeeId: { equals: strippedNum, mode: "insensitive" as const } },
          { its: { equals: strippedNum, mode: "insensitive" as const } },
        ] : []),
      ],
    },
    select: teacherSelect,
  }) as any;
}

/**
 * Ensure a student has at least one active class enrollment.
 * If none exists, links them to the class matching their grade and section.
 */
async function ensureStudentEnrollment(student: ResolvedStudent) {
  const enrollments = await prisma.classEnrollment.findMany({
    where: { studentId: student.id, isActive: true },
    include: { class: { select: { id: true, name: true, subject: true, isActive: true } } },
  });

  const active = enrollments.filter((e) => e.class?.isActive !== false);
  if (active.length > 0) return active;

  // Find or create class for student's grade & section
  let targetClass = await prisma.class.findFirst({
    where: { grade: student.grade, section: student.section, isActive: true },
  });

  if (!targetClass) {
    targetClass = await prisma.class.findFirst({
      where: { grade: student.grade, isActive: true },
    });
  }

  if (!targetClass) {
    targetClass = await prisma.class.findFirst({
      where: { isActive: true },
    });
  }

  if (!targetClass) {
    const defaultTeacher = await prisma.teacherProfile.findFirst({ select: { id: true } });
    if (defaultTeacher) {
      targetClass = await prisma.class.create({
        data: {
          name: `Grade ${student.grade || "1"}-${student.section || "A"}`,
          grade: student.grade || "1",
          section: student.section || "A",
          subject: "General",
          academicYear: "1446-1447",
          teacherId: defaultTeacher.id,
          isActive: true,
        },
      }).catch(() => null);
    }
  }

  if (targetClass) {
    try {
      const newEnrollment = await prisma.classEnrollment.upsert({
        where: { classId_studentId: { classId: targetClass.id, studentId: student.id } },
        create: { classId: targetClass.id, studentId: student.id, isActive: true },
        update: { isActive: true },
        include: { class: { select: { id: true, name: true, subject: true, isActive: true } } },
      });
      return [newEnrollment];
    } catch {
      return [];
    }
  }

  return [];
}

/**
 * Process a single biometric scan.
 * First check-in of the day wins; later scans never downgrade an earlier status.
 */
export async function processBiometricScan(
  fingerprint: string,
  timestamp?: string | number | Date,
  deviceId?: string | null,
  verifyMode?: string | number | null,
): Promise<BiometricEvent> {
  const when = parseScanTime(timestamp);
  const { scanMinutes, calendarDayUTC, timeFormatted12 } = getISTDetails(when);
  const date = calendarDayUTC;
  const method = normalizeVerifyMode(verifyMode);

  // Sunday is institutional holiday — Hikvision biometric terminal scan is disabled on Sunday
  if (calendarDayUTC.getUTCDay() === 0) {
    return {
      id: `holiday-sunday-${Date.now()}`,
      type: "WINDOW_CLOSED",
      fingerprint,
      deviceId: deviceId ?? null,
      timestamp: when.toISOString(),
      message: "Hikvision biometric terminal scan is disabled on Sunday (Institutional Holiday). All members marked on Holiday.",
    };
  }

  // Strict Biometric Device Restriction: If scan originated from a hardware terminal, verify device is enabled
  let matchedDevice: { id: string; name: string; host: string; enabled: boolean } | null = null;
  if (deviceId && deviceId !== "simulator" && deviceId !== "admin-simulator" && !deviceId.startsWith("mock")) {
    const rawHost = deviceId.replace(/^hikvision:(push:)?/, "").trim();
    if (rawHost) {
      matchedDevice = await prisma.biometricDevice.findFirst({
        where: {
          OR: [
            { id: rawHost },
            { host: rawHost },
            { name: { contains: rawHost } },
          ],
        },
        select: { id: true, name: true, host: true, enabled: true },
      });
      if (matchedDevice && !matchedDevice.enabled) {
        console.warn(`[biometric] Scan rejected from disabled terminal "${matchedDevice.name}" (${matchedDevice.host}): attendance polling restricted.`);
        return {
          id: `restricted-device-${Date.now()}`,
          type: "SYSTEM",
          fingerprint,
          deviceId,
          timestamp: when.toISOString(),
          message: `Terminal "${matchedDevice.name}" (${matchedDevice.host}) is disabled. Attendance polling and scanning are strictly restricted.`,
        };
      }
    }
  }

  // ── Strict Terminal Polling Eligibility ──
  // When the active schedule event restricts polling to specific terminals
  // (applicableDeviceIds), scans from any other terminal are acknowledged
  // WITHOUT marking attendance — only eligible terminals may poll.
  if (matchedDevice) {
    const gate = await getHardwareWindowGate(when, matchedDevice.id, matchedDevice.host).catch(() => null);
    if (gate?.restricted) {
      console.warn(
        `[biometric] Scan rejected from terminal "${matchedDevice.name}" (${matchedDevice.host}): not eligible to poll during "${gate.eventName}".`,
      );
      return pushEvent({
        type: "SYSTEM",
        fingerprint,
        deviceId: deviceId ?? null,
        message: `Terminal "${matchedDevice.name}" (${matchedDevice.host}) is not eligible to poll attendance during "${gate.eventName}". Scan acknowledged without marking.`,
        verifyMode: method,
      }, when, true);
    }
  }

  // 1. Attempt to resolve Student
  const student = await resolveStudent(fingerprint);

  if (!student) {
    // 2. Check if this is a Teacher / Faculty Member
    const teacher = await resolveTeacher(fingerprint);
    if (teacher) {
      const teacherInfo = {
        id: teacher.id,
        userId: teacher.userId,
        employeeId: teacher.employeeId,
        name: `${teacher.user.firstName} ${teacher.user.lastName}`.trim(),
        department: teacher.department,
        avatarUrl: teacher.user.avatarUrl,
        its: (teacher as any).its || teacher.employeeId,
      };

      // 1. Check if faculty member is on active Medical Exemption or Authorized Leave / Holiday today
      const startOfDay = new Date(date);
      startOfDay.setUTCHours(0, 0, 0, 0);
      const endOfDay = new Date(date);
      endOfDay.setUTCHours(23, 59, 59, 999);

      const [activeMedical, existingTeacherRecord] = await Promise.all([
        prisma.medicalExemption.findFirst({
          where: {
            teacherId: teacher.id,
            date: { gte: startOfDay, lte: endOfDay },
            isActive: true,
          },
        }),
        prisma.teacherAttendanceRecord.findFirst({
          where: {
            teacherId: teacher.id,
            date: { gte: startOfDay, lte: endOfDay },
          },
        }),
      ]);

      const isFacultyOnLeaveOrExempt =
        Boolean(activeMedical) ||
        (existingTeacherRecord &&
          (existingTeacherRecord.status === "ON_LEAVE" ||
            existingTeacherRecord.status === "MEDICAL" ||
            (existingTeacherRecord.status as any) === "HOLIDAY"));

      if (isFacultyOnLeaveOrExempt) {
        const isMedical =
          (activeMedical && /medical|sick|hospital|health/i.test(activeMedical.eventName || "")) ||
          existingTeacherRecord?.status === "MEDICAL";
        const isHoliday = (existingTeacherRecord?.status as any) === "HOLIDAY";
        const preservedStatus = isMedical ? "MEDICAL" : isHoliday ? "HOLIDAY" : "ON_LEAVE";
        const reasonText =
          activeMedical?.reason ||
          existingTeacherRecord?.notes ||
          (isMedical ? "Medical Exemption" : isHoliday ? "Institutional Holiday" : "Authorized Leave");

        // Record check-in / check-out time without overriding their leave / holiday status
        if (existingTeacherRecord) {
          const firstCheckIn = existingTeacherRecord.checkInTime;
          if (firstCheckIn && when.getTime() - new Date(firstCheckIn).getTime() > 5 * 60 * 1000) {
            await prisma.teacherAttendanceRecord.update({
              where: { id: existingTeacherRecord.id },
              data: { checkOutTime: when },
            });
          } else if (!firstCheckIn) {
            await prisma.teacherAttendanceRecord.update({
              where: { id: existingTeacherRecord.id },
              data: {
                checkInTime: when,
                verificationMethod: "BIOMETRIC",
                biometricMethod: method === "BIOMETRIC" ? null : method,
                biometricHash: fingerprint,
              },
            });
          }
        } else {
          await prisma.teacherAttendanceRecord.create({
            data: {
              teacherId: teacher.id,
              date,
              status: preservedStatus as any,
              checkInTime: when,
              verificationMethod: "BIOMETRIC",
              biometricMethod: method === "BIOMETRIC" ? null : method,
              biometricHash: fingerprint,
              notes: `[LEAVE_SCAN] ${reasonText}`,
            },
          });
        }

        cache.invalidateTag("teacherAttendanceRecord");
        cache.invalidateTag("dashboard");

        const statusLabel = isMedical ? "Medical Leave" : isHoliday ? "Holiday" : "Approved Leave";
        return pushEvent({
          type: "MATCHED",
          fingerprint,
          deviceId: deviceId ?? null,
          role: "TEACHER",
          teacher: {
            ...teacherInfo,
            status: preservedStatus as any,
            attendanceId: existingTeacherRecord?.id,
          },
          message: `Faculty Verified (On ${statusLabel}): ${teacherInfo.name}`,
          verifyMode: method,
        }, when, false);
      }

      // Fetch the faculty timer from the unified schedule event (hardware biometric devices)
      const facultyWindow = await getScanWindow("TEACHER", when, true, matchedDevice?.id, matchedDevice?.host);
      const facultyWindowStatus = await isRoleWindowOpen("TEACHER", when, true);

      // Determine attendance status (PRESENT / LATE) with resilient schedule handling
      let teacherStatus: "PRESENT" | "LATE" = "PRESENT";
      if (facultyWindow && facultyWindow.enabled) {
        if (facultyWindowStatus.isUpcoming) {
          // Early arrival: Faculty member arrived early before official start time -> marked PRESENT
          teacherStatus = "PRESENT";
        } else if (facultyWindowStatus.isExceeded || resolveScanStatus(facultyWindow, scanMinutes) === "CLOSED") {
          if (
            existingTeacherRecord &&
            (existingTeacherRecord.status === "PRESENT" ||
              existingTeacherRecord.status === "LATE")
          ) {
            const firstCheckIn = existingTeacherRecord.checkInTime;
            if (!firstCheckIn) {
              await prisma.teacherAttendanceRecord.update({
                where: { teacherId_date: { teacherId: teacher.id, date } },
                data: {
                  checkInTime: when,
                  verificationMethod: "BIOMETRIC",
                  biometricMethod: method === "BIOMETRIC" ? null : method,
                  biometricHash: fingerprint,
                  notes: `Premises check-in scan (${timeFormatted12} IST via ${method})`,
                },
              });
            } else if (when.getTime() - new Date(firstCheckIn).getTime() > 5 * 60 * 1000) {
              await prisma.teacherAttendanceRecord.update({
                where: { teacherId_date: { teacherId: teacher.id, date } },
                data: { checkOutTime: when },
              });
            }

            const timeStr = firstCheckIn
              ? getISTDetails(new Date(firstCheckIn)).timeFormatted12
              : timeFormatted12;

            return pushEvent({
              type: "DUPLICATE",
              fingerprint,
              deviceId: deviceId ?? null,
              role: "TEACHER",
              isDuplicate: true,
              teacher: {
                ...teacherInfo,
                status: existingTeacherRecord.status as "PRESENT" | "LATE",
                attendanceId: existingTeacherRecord.id,
              },
              message: `Faculty Verified (Checked in at ${timeStr || "earlier"} IST): ${teacherInfo.name}`,
              verifyMode: method,
              scanWindow: windowPayload(facultyWindow),
            }, when, false);
          }

          // Unscanned during event window was marked ABSENT -> scanning in premises marks PRESENT!
          teacherStatus = "PRESENT";
        } else {
          teacherStatus = resolveScanStatus(facultyWindow, scanMinutes) === "LATE" ? "LATE" : "PRESENT";
        }

        // Strict Exemption: Excluded from schedule session
        if (facultyWindow.exemptTeacherIds && facultyWindow.exemptTeacherIds.includes(teacher.id)) {
          return pushEvent({
            type: "SYSTEM",
            fingerprint,
            deviceId: deviceId ?? null,
            role: "TEACHER",
            teacher: teacherInfo,
            message: `Faculty ${teacherInfo.name} is exempt from "${facultyWindow.eventName}". Scan acknowledged.`,
            verifyMode: method,
            scanWindow: windowPayload(facultyWindow),
          }, when, true);
        }

        // Strict Roster Applicability: If roster is specified, only assigned faculty are processed
        if (facultyWindow.applicableTeacherIds && facultyWindow.applicableTeacherIds.length > 0) {
          if (!facultyWindow.applicableTeacherIds.includes(teacher.id)) {
            return pushEvent({
              type: "SYSTEM",
              fingerprint,
              deviceId: deviceId ?? null,
              role: "TEACHER",
              teacher: teacherInfo,
              message: `Faculty ${teacherInfo.name} is not in the applicability roster for "${facultyWindow.eventName}".`,
              verifyMode: method,
              scanWindow: windowPayload(facultyWindow),
            }, when, true);
          }
        }
      } else {
        // Post-event premises arrival: Any scan in premises marks PRESENT
        teacherStatus = "PRESENT";
      }

      if (
        existingTeacherRecord &&
        existingTeacherRecord.status === "ABSENT"
      ) {
        const corrected = await prisma.teacherAttendanceRecord.update({
          where: { teacherId_date: { teacherId: teacher.id, date } },
          data: {
            status: teacherStatus,
            checkInTime: when,
            verificationMethod: "BIOMETRIC",
            biometricMethod: method === "BIOMETRIC" ? null : method,
            biometricHash: fingerprint,
            notes: `Premises check-in scan (${timeFormatted12} IST via ${method})`,
          },
        });

        cache.invalidateTag("teacherAttendanceRecord");
        cache.invalidateTag("attendanceRecord");
        cache.invalidateTag("dashboard");
        cache.invalidateTag("stats");

        queueAutoSheetSync(when);

        return pushEvent({
          type: "MATCHED",
          fingerprint,
          deviceId: deviceId ?? null,
          role: "TEACHER",
          teacher: {
            ...teacherInfo,
            status: corrected.status as "PRESENT" | "LATE",
            attendanceId: corrected.id,
          },
          message: `Faculty late check-in corrected from ABSENT to ${teacherStatus} for ${teacherInfo.name} at ${timeFormatted12} IST`,
          verifyMode: method,
          scanWindow: windowPayload(facultyWindow),
        }, when, false);
      }

      if (existingTeacherRecord) {
        const firstCheckIn = existingTeacherRecord.checkInTime;
        const timeStr = firstCheckIn
          ? getISTDetails(new Date(firstCheckIn)).timeFormatted12
          : timeFormatted12;

        if (firstCheckIn && when.getTime() - new Date(firstCheckIn).getTime() > 5 * 60 * 1000) {
          await prisma.teacherAttendanceRecord.update({
            where: { teacherId_date: { teacherId: teacher.id, date } },
            data: { checkOutTime: when },
          });
        }

        // A row without a real check-in time (manual/quick-mark stub) must not
        // swallow the scan — heal the real time in before reporting duplicate.
        if (firstCheckIn) {
          return pushEvent({
            type: "DUPLICATE",
            fingerprint,
            deviceId: deviceId ?? null,
            role: "TEACHER",
            isDuplicate: true,
            teacher: {
              ...teacherInfo,
              status: existingTeacherRecord.status as "PRESENT" | "LATE",
              attendanceId: existingTeacherRecord.id,
            },
            message: `Faculty Verified (Already checked in at ${timeStr || "earlier"} IST): ${teacherInfo.name}`,
            verifyMode: method,
            scanWindow: windowPayload(facultyWindow),
          }, when, false);
        }

        await prisma.teacherAttendanceRecord.update({
          where: { teacherId_date: { teacherId: teacher.id, date } },
          data: {
            checkInTime: when,
            verificationMethod: "BIOMETRIC",
            biometricMethod: method === "BIOMETRIC" ? null : method,
            biometricHash: fingerprint,
          },
        });
        cache.invalidateTag("teacherAttendanceRecord");
      }

      const teacherRecord = await prisma.teacherAttendanceRecord.upsert({
        where: { teacherId_date: { teacherId: teacher.id, date } },
        create: {
          teacherId: teacher.id,
          date,
          status: teacherStatus,
          checkInTime: when,
          verificationMethod: "BIOMETRIC",
          biometricMethod: method === "BIOMETRIC" ? null : method,
          biometricHash: fingerprint,
        },
        update: {
          status: teacherStatus,
          checkInTime: when,
          verificationMethod: "BIOMETRIC",
          biometricMethod: method === "BIOMETRIC" ? null : method,
          biometricHash: fingerprint,
        },
      });

      cache.invalidateTag("teacherAttendanceRecord");
      cache.invalidateTag("attendanceRecord");
      cache.invalidateTag("dashboard");
      cache.invalidateTag("stats");

      // Auto-sync daily attendance log to Google Sheet
      queueAutoSheetSync(when);

      // ── Dispatch notification to faculty member ──
      try {
        if (teacher.userId) {
          await prisma.notification.create({
            data: {
              userId: teacher.userId,
              title: `⚡ Faculty Check-In: ${teacherInfo.name}`,
              body: `${teacherInfo.name} checked in (${teacherStatus}) at ${timeFormatted12} IST via ${method || "Biometric Scan"}.`,
              type: "ATTENDANCE" as any,
              link: "/faculty/attendance",
            },
          });
          sendPushToUser(teacher.userId, {
            title: `⚡ Faculty Check-In: ${teacherInfo.name}`,
            body: `${teacherInfo.name} checked in (${teacherStatus}) at ${timeFormatted12} IST via ${method || "Biometric Scan"}.`,
            url: "/faculty/attendance",
          }).catch(() => {});
        }
      } catch (notifErr) {
        console.warn("[biometric] faculty notification dispatch notice:", notifErr);
      }

      return pushEvent({
        type: "MATCHED",
        fingerprint,
        deviceId: deviceId ?? null,
        role: "TEACHER",
        teacher: {
          ...teacherInfo,
          status: teacherRecord.status as "PRESENT" | "LATE",
          attendanceId: teacherRecord.id,
        },
        message: `Faculty Attendance marked ${teacherStatus} for ${teacherInfo.name} at ${timeFormatted12} IST`,
        verifyMode: method,
        scanWindow: windowPayload(facultyWindow),
      }, when, false);
    }

    recordUnmatched(fingerprint);
    return pushEvent({
      type: "UNKNOWN",
      fingerprint,
      deviceId: deviceId ?? null,
      message: `Unrecognized ID "${fingerprint}" scanned at ${timeFormatted12} IST. Assign this ID in Admin → Biometric.`,
      verifyMode: method,
    }, when, false);
  }

  const studentInfo = {
    id: student.id,
    userId: student.userId,
    studentId: student.studentId,
    its: student.its || student.studentId,
    name: `${student.user.firstName} ${student.user.lastName}`.trim(),
    grade: student.grade,
    section: student.section,
    avatarUrl: student.user.avatarUrl,
  };

  // Fetch the Talabat timer from the unified schedule event (hardware biometric devices)
  const studentWindow = await getScanWindow("STUDENT", when, true, matchedDevice?.id, matchedDevice?.host);
  const studentWindowStatus = await isRoleWindowOpen("STUDENT", when, true);

  // ── Faculty-only period guard ──
  // When the active hardware event is FACULTY-only (e.g. a faculty-exclusive
  // clearing session), talabat scans are acknowledged but NEVER marked — only
  // eligible faculty are polled and marked for that period of scan.
  if (!studentWindowStatus.isOpen) {
    const gate = await getHardwareWindowGate(when, matchedDevice?.id, matchedDevice?.host).catch(() => null);
    if (gate?.facultyOnlyOpen) {
      console.log(
        `[biometric] Talabat scan from ${studentInfo.name} acknowledged without marking — active event "${gate.eventName ?? "unknown"}" is faculty-only.`,
      );
      return pushEvent({
        type: "SYSTEM",
        fingerprint,
        deviceId: deviceId ?? null,
        role: "STUDENT",
        student: studentInfo,
        message: `Talabat scanning is not scheduled during "${gate.eventName ?? "the active event"}" (faculty-only session). Scan acknowledged without marking.`,
        verifyMode: method,
      }, when, true);
    }
    if (!studentWindowStatus.isUpcoming) {
      console.log(
        `[biometric] Talabat scan from ${studentInfo.name} acknowledged without marking — student scanning window is closed.`,
      );
      return pushEvent({
        type: "SYSTEM",
        fingerprint,
        deviceId: deviceId ?? null,
        role: "STUDENT",
        student: studentInfo,
        message: `Talabat scanning window is closed for "${studentWindow?.eventName ?? "today"}". Scan acknowledged without marking.`,
        verifyMode: method,
      }, when, true);
    }
  }

  // Ensure active class enrollment exists
  const activeClasses = await ensureStudentEnrollment(student);

  // Check if student is on approved leave, holiday, or medical exemption today
  const startOfDay = new Date(date);
  startOfDay.setUTCHours(0, 0, 0, 0);
  const endOfDay = new Date(date);
  endOfDay.setUTCHours(23, 59, 59, 999);

  const [leave, existingRegistry, activeStudentMedical] = await Promise.all([
    prisma.leaveRequest.findFirst({
      where: {
        studentId: student.id,
        status: "APPROVED",
        startDate: { lte: endOfDay },
        endDate: { gte: startOfDay },
      },
    }),
    prisma.attendanceRegistry.findFirst({
      where: {
        studentId: student.id,
        date: { gte: startOfDay, lte: endOfDay },
      },
    }),
    prisma.medicalExemption.findFirst({
      where: {
        studentId: student.id,
        date: { gte: startOfDay, lte: endOfDay },
        isActive: true,
      },
    }),
  ]);

  const isStudentOnLeaveOrHoliday =
    Boolean(leave) ||
    Boolean(activeStudentMedical) ||
    (existingRegistry &&
      (existingRegistry.status === "ON_LEAVE" ||
        existingRegistry.status === "MEDICAL" ||
        (existingRegistry.status as any) === "HOLIDAY"));

  if (isStudentOnLeaveOrHoliday) {
    const isMedical =
      leave?.type === "MEDICAL" ||
      Boolean(activeStudentMedical) ||
      existingRegistry?.status === "MEDICAL";
    const isHoliday = (existingRegistry?.status as any) === "HOLIDAY";
    const leaveStatus = isMedical ? "MEDICAL" : isHoliday ? "HOLIDAY" : "ON_LEAVE";
    const leaveSource = isMedical ? "MEDICAL_LEAVE" : "LEAVE_APPROVED";
    const reasonText =
      leave?.reason ||
      activeStudentMedical?.reason ||
      existingRegistry?.remarks ||
      (isMedical ? "Medical Exemption" : isHoliday ? "Institutional Holiday" : "Approved Leave");

    // Heal check-in time into AttendanceRegistry and AttendanceRecord without overriding leave/holiday status
    if (existingRegistry) {
      const firstCheckIn = existingRegistry.checkInTime;
      if (firstCheckIn && when.getTime() - new Date(firstCheckIn).getTime() > 5 * 60 * 1000) {
        await prisma.attendanceRegistry.update({
          where: { id: existingRegistry.id },
          data: { checkOutTime: when },
        });
        await prisma.attendanceRecord.updateMany({
          where: { studentId: student.id, date: { gte: startOfDay, lte: endOfDay } },
          data: { checkOutTime: when },
        });
      } else if (!firstCheckIn) {
        await prisma.attendanceRegistry.update({
          where: { id: existingRegistry.id },
          data: { checkInTime: when },
        });
        await prisma.attendanceRecord.updateMany({
          where: { studentId: student.id, date: { gte: startOfDay, lte: endOfDay } },
          data: {
            checkInTime: when,
            verificationMethod: "BIOMETRIC",
            biometricMethod: method === "BIOMETRIC" ? "FACIAL" : method,
            biometricHash: fingerprint,
          },
        });
      }
    } else {
      await prisma.attendanceRegistry.create({
        data: {
          studentId: student.id,
          date,
          status: leaveStatus as any,
          source: leaveSource as any,
          checkInTime: when,
          remarks: `Premises scan during approved leave: ${reasonText.slice(0, 80)}`,
        },
      });
      for (const cl of activeClasses) {
        await prisma.attendanceRecord.upsert({
          where: {
            studentId_classId_date: {
              studentId: student.id,
              classId: cl.classId,
              date,
            },
          },
          create: {
            studentId: student.id,
            classId: cl.classId,
            date,
            status: leaveStatus as any,
            source: leaveSource as any,
            checkInTime: when,
            verificationMethod: "BIOMETRIC",
            biometricMethod: method === "BIOMETRIC" ? "FACIAL" : method,
            biometricHash: fingerprint,
            recordedById: student.userId,
          },
          update: {
            checkInTime: when,
          },
        });
      }
    }

    cache.invalidateTag("attendanceRecord");
    cache.invalidateTag("attendanceRegistry");
    cache.invalidateTag("dashboard");
    cache.invalidateTag("stats");

    const statusLabel = isMedical ? "Medical Leave" : isHoliday ? "Holiday" : "Approved Leave";
    return pushEvent({
      type: "MATCHED",
      fingerprint,
      deviceId: deviceId ?? null,
      role: "STUDENT",
      student: {
        ...studentInfo,
        status: leaveStatus as any,
        leaveReason: reasonText,
        leaveType: leave?.type || leaveStatus,
      },
      classes: activeClasses.map((c) => ({
        classId: c.classId,
        className: c.class.name,
        subject: c.class.subject,
        period: 1,
        startTime: studentWindow?.startTime || "07:30",
        endTime: studentWindow?.endTime || "08:15",
        status: leaveStatus,
        attendanceId: leave ? `leave_${leave.id}` : `holiday_${student.id}`,
      })),
      message: `Learner Verified (On ${statusLabel}): ${studentInfo.name}`,
      verifyMode: method,
      scanWindow: windowPayload(studentWindow),
    }, when, false);
  }

  // Determine status (PRESENT / LATE) with resilient schedule handling
  let status: "PRESENT" | "LATE" = "PRESENT";
  if (studentWindow && studentWindow.enabled) {
    if (studentWindowStatus.isUpcoming) {
      // Early arrival: Student arrived early before official start time -> marked PRESENT
      status = "PRESENT";
    } else if (studentWindowStatus.isExceeded || resolveScanStatus(studentWindow, scanMinutes) === "CLOSED") {
      const existingRecords = await prisma.attendanceRecord.findMany({
        where: { studentId: student.id, date },
        include: { class: { select: { name: true, subject: true } } },
      });

      // A "prior valid" row must carry a REAL scan time. The scheduler's
      // default-present fallback (checkInTime: null) must not be treated as an
      // already-checked-in scan — that swallowed genuine late/caught-up scans
      // and left the row without a time on the cloud deployment.
      const priorValidRecord = existingRecords.find(
        (r) =>
          (r.status === "PRESENT" ||
            r.status === "LATE" ||
            r.status === "ON_LEAVE" ||
            r.status === "MEDICAL") &&
          r.checkInTime
      );
      if (priorValidRecord) {
        const firstCheckIn = priorValidRecord.checkInTime;
        const timeStr = firstCheckIn
          ? getISTDetails(new Date(firstCheckIn)).timeFormatted12
          : timeFormatted12;

        if (firstCheckIn && when.getTime() - new Date(firstCheckIn).getTime() > 5 * 60 * 1000) {
          await prisma.attendanceRecord.updateMany({
            where: { studentId: student.id, date },
            data: { checkOutTime: when },
          });
          await prisma.attendanceRegistry.updateMany({
            where: { studentId: student.id, date },
            data: { checkOutTime: when },
          });
        }

        return pushEvent({
          type: "DUPLICATE",
          fingerprint,
          deviceId: deviceId ?? null,
          role: "STUDENT",
          isDuplicate: true,
          student: studentInfo,
          classes: existingRecords.map((r) => ({
            classId: r.classId,
            className: r.class?.name ?? `Grade ${student.grade}-${student.section}`,
            subject: r.class?.subject ?? "Core",
            period: 1,
            startTime: studentWindow?.startTime ?? "08:00",
            endTime: studentWindow?.endTime ?? "08:30",
            status: r.status as "PRESENT" | "LATE",
            attendanceId: r.id,
          })),
          message: `Learner Verified (Checked in at ${timeStr || "earlier"} IST): ${studentInfo.name}`,
          verifyMode: method,
          scanWindow: windowPayload(studentWindow),
        }, when, false);
      }

      // Self-heal: auto-present fallback rows (status PRESENT/LATE… but
      // checkInTime: null, written by the scheduler cutoff) must be filled in
      // with the real scan time instead of silently hiding it forever.
      const staleAutoPresent = existingRecords.filter(
        (r) => (r.status === "PRESENT" || r.status === "LATE") && !r.checkInTime
      );
      if (staleAutoPresent.length > 0) {
        await prisma.attendanceRecord.updateMany({
          where: { studentId: student.id, date, checkInTime: null },
          data: {
            checkInTime: when,
            source: "BIOMETRIC",
            verificationMethod: "BIOMETRIC",
            biometricMethod: method === "BIOMETRIC" ? "FACIAL" : method,
            biometricHash: fingerprint,
            justification: null,
          },
        });
        await prisma.attendanceRegistry.updateMany({
          where: { studentId: student.id, date, checkInTime: null },
          data: {
            checkInTime: when,
            source: "BIOMETRIC",
            remarks: deviceId || "hikvision:scan",
          },
        });

        cache.invalidateTag("attendanceRecord");
        cache.invalidateTag("attendanceRegistry");
        cache.invalidateTag("dashboard");
        cache.invalidateTag("stats");
      }

      // Unscanned during event window was marked ABSENT -> scanning in premises marks PRESENT!
      status = "PRESENT";
    } else {
      status = resolveScanStatus(studentWindow, scanMinutes) === "LATE" ? "LATE" : "PRESENT";
    }

    // Strict Exemption: Excluded from schedule session (filter out metadata tags like TYPE_HIKVISION)
    const validExemptStudentIds = (studentWindow.exemptStudentIds || []).filter(
      (id: string) => !id.startsWith("TYPE_")
    );
    if (validExemptStudentIds.length > 0 && validExemptStudentIds.includes(student.id)) {
      return pushEvent({
        type: "SYSTEM",
        fingerprint,
        deviceId: deviceId ?? null,
        role: "STUDENT",
        student: studentInfo,
        message: `Student ${studentInfo.name} is exempt from "${studentWindow.eventName}". Scan acknowledged.`,
        verifyMode: method,
        scanWindow: windowPayload(studentWindow),
      }, when, true);
    }

    // Class Applicability: Whole-school assemblies / general daily check-in (like Tilawat al Dua or default event) apply to ALL students unconditionally.
    const isWholeSchoolWindow =
      studentWindow.eventId === "default" ||
      /tilawat|dua|assembly|morning|general|check-?in/i.test(studentWindow.eventName);

    if (!isWholeSchoolWindow && studentWindow.applicableClassIds && studentWindow.applicableClassIds.length > 0) {
      const isEnrolledInApplicable = activeClasses.some((c) =>
        studentWindow.applicableClassIds!.includes(c.classId),
      );
      if (!isEnrolledInApplicable) {
        console.log(
          `[biometric] Student ${studentInfo.name} is not eligible for class-specific event "${studentWindow.eventName}" — scan acknowledged without marking.`
        );
        return pushEvent({
          type: "SYSTEM",
          fingerprint,
          deviceId: deviceId ?? null,
          role: "STUDENT",
          student: studentInfo,
          message: `Student is not enrolled in an eligible class for "${studentWindow.eventName}". Scan acknowledged without marking.`,
          verifyMode: method,
          scanWindow: windowPayload(studentWindow),
        }, when, true);
      }
    }
  } else {
    // Post-event premises arrival: Any scan in premises marks PRESENT
    status = "PRESENT";
  }

  // Check if attendance is already recorded for this talabat today.
  // Only rows carrying a REAL scan time count — auto-present fallback rows
  // (checkInTime: null) must fall through so the genuine scan time lands.
  const existingRecords = await prisma.attendanceRecord.findMany({
    where: { studentId: student.id, date, verificationMethod: "BIOMETRIC" },
    include: { class: { select: { name: true, subject: true } } },
  });
  const checkedRecords = existingRecords.filter((r) => r.checkInTime);

  if (checkedRecords.length > 0) {
    const firstCheckIn = checkedRecords[0].checkInTime;
    const timeStr = firstCheckIn
      ? getISTDetails(new Date(firstCheckIn)).timeFormatted12
      : timeFormatted12;

    if (firstCheckIn && when.getTime() - new Date(firstCheckIn).getTime() > 5 * 60 * 1000) {
      await prisma.attendanceRecord.updateMany({
        where: { studentId: student.id, date },
        data: { checkOutTime: when },
      });
      await prisma.attendanceRegistry.updateMany({
        where: { studentId: student.id, date },
        data: { checkOutTime: when },
      });
    }

    // Ensure all active enrolled classes have attendance records
    const recordedClassIds = new Set(existingRecords.map((r) => r.classId));
    const missingEnrollments = activeClasses.filter((en) => !recordedClassIds.has(en.classId));
    if (missingEnrollments.length > 0) {
      for (const en of missingEnrollments) {
        await prisma.attendanceRecord.upsert({
          where: { studentId_classId_date: { studentId: student.id, classId: en.classId, date } },
          create: {
            studentId: student.id,
            classId: en.classId,
            date,
            status,
            source: "BIOMETRIC",
            checkInTime: firstCheckIn || when,
            verificationMethod: "BIOMETRIC",
            biometricMethod: method === "BIOMETRIC" ? "FACIAL" : method,
            biometricHash: fingerprint,
            recordedById: student.userId,
          },
          update: {
            status,
            source: "BIOMETRIC",
            checkInTime: firstCheckIn || when,
            verificationMethod: "BIOMETRIC",
            biometricMethod: method === "BIOMETRIC" ? "FACIAL" : method,
            biometricHash: fingerprint,
            justification: null,
          },
        });
      }
    }

    return pushEvent({
      type: "DUPLICATE",
      fingerprint,
      deviceId: deviceId ?? null,
      role: "STUDENT",
      isDuplicate: true,
      student: studentInfo,
      classes: existingRecords.map((r) => ({
        classId: r.classId,
        className: r.class?.name ?? `Grade ${student.grade}-${student.section}`,
        subject: r.class?.subject ?? "Core",
        period: 1,
        startTime: studentWindow?.startTime ?? "08:00",
        endTime: studentWindow?.endTime ?? "08:30",
        status: r.status as "PRESENT" | "LATE",
        attendanceId: r.id,
      })),
      message: `Already verified today at ${timeStr || "earlier"} IST. Attendance recorded.`,
      verifyMode: method,
      scanWindow: windowPayload(studentWindow),
    }, when, false);
  }

  const classMatches: BiometricClassMatch[] = [];

  // Write attendance record for every enrolled/assigned class
  if (activeClasses.length > 0) {
    for (const enrollment of activeClasses) {
      const record = await prisma.attendanceRecord.upsert({
        where: { studentId_classId_date: { studentId: student.id, classId: enrollment.classId, date } },
        create: {
          studentId: student.id,
          classId: enrollment.classId,
          date,
          status,
          source: "BIOMETRIC",
          checkInTime: when,
          verificationMethod: "BIOMETRIC",
          biometricMethod: method === "BIOMETRIC" ? "FACIAL" : method,
          biometricHash: fingerprint,
          recordedById: student.userId,
        },
        update: {
          status,
          source: "BIOMETRIC",
          checkInTime: when,
          verificationMethod: "BIOMETRIC",
          biometricMethod: method === "BIOMETRIC" ? "FACIAL" : method,
          biometricHash: fingerprint,
          justification: null,
        },
      });

      classMatches.push({
        classId: enrollment.classId,
        className: enrollment.class?.name ?? `Grade ${student.grade}-${student.section}`,
        subject: enrollment.class?.subject ?? "Core",
        period: 1,
        startTime: studentWindow?.startTime ?? "08:00",
        endTime: studentWindow?.endTime ?? "08:30",
        status: record.status as "PRESENT" | "LATE",
        attendanceId: record.id,
      });
    }
  }

  // Persist daily attendance log in storage
  const dayUTC = calendarDayUTC;
  await prisma.attendanceRegistry.upsert({
    where: { studentId_date: { studentId: student.id, date: dayUTC } },
    create: {
      studentId: student.id,
      date: dayUTC,
      status: status as any,
      source: "BIOMETRIC",
      checkInTime: when,
      remarks: deviceId || "hikvision:192.168.0.4",
      recordedById: student.userId,
    },
    update: {
      status: status as any,
      source: "BIOMETRIC",
      checkInTime: when,
      remarks: deviceId || "hikvision:192.168.0.4",
    },
  }).catch((err) => console.error("[biometric] AttendanceRegistry upsert warning:", err));

  // Invalidate caches so student, parent, and admin dashboards update immediately
  cache.invalidateTag("attendanceRecord");
  cache.invalidateTag("attendanceRegistry");
  cache.invalidateTag("dashboard");
  cache.invalidateTag("stats");

  // Auto-sync daily attendance log to Google Sheet
  queueAutoSheetSync(when);

  // ── Dispatch notifications to student and linked parents (STRICT: ONE TIME ONLY & DURING ACTIVE WINDOW ONLY) ──
  const isOffHours = !studentWindowStatus.isOpen && !studentWindowStatus.isUpcoming;
  try {
    // 1. Only send parent check-in notifications if the scan is during an active schedule window
    if (isOffHours) {
      console.log(`[biometric] Scan for ${studentInfo.name} occurred outside active window (${timeFormatted12} IST) — suppressing parent notification.`);
    } else {
      const parentLinks = await prisma.parentStudentLink.findMany({
        where: { studentId: student.id },
        select: { parent: { select: { userId: true } } },
      });

      const recipientUserIds = new Set<string>();
      if (student.userId) recipientUserIds.add(student.userId);
      for (const pl of parentLinks) {
        if (pl.parent?.userId) recipientUserIds.add(pl.parent.userId);
      }

      if (recipientUserIds.size > 0) {
        // 2. Strict Deduplication: Check if notification was ALREADY sent today for this child to prevent notification flooding
        const dayStart = calendarDayUTC;
        const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);

        const alreadyNotified = await prisma.notification.findFirst({
          where: {
            userId: { in: Array.from(recipientUserIds) },
            type: "ATTENDANCE" as any,
            createdAt: { gte: dayStart, lt: dayEnd },
            title: { contains: studentInfo.name, mode: "insensitive" },
          },
        });

        if (alreadyNotified) {
          console.log(`[biometric] Parent notification already sent today for ${studentInfo.name} — suppressing duplicate.`);
        } else {
          const notifTitle = `⚡ Attendance Scanned: ${studentInfo.name}`;
          const notifMsg = `${studentInfo.name} has checked in (${status}) at ${timeFormatted12} IST via ${method || "Biometric Scan"}.`;

          await prisma.notification.createMany({
            data: Array.from(recipientUserIds).map((userId) => ({
              userId,
              title: notifTitle,
              body: notifMsg,
              type: "ATTENDANCE" as any,
              link: userId === student.userId ? "/talabat/attendance" : `/parent/activity?childId=${student.id}`,
            })),
          });

          // Send targeted push notifications with correct portal links (ONE TIME ONLY)
          if (student.userId) {
            sendPushToUser(student.userId, {
              title: notifTitle,
              body: notifMsg,
              url: "/talabat/attendance",
            }).catch(() => {});
          }
          const parentUserIdsOnly = Array.from(recipientUserIds).filter((id) => id !== student.userId);
          if (parentUserIdsOnly.length > 0) {
            sendPushToUsers(parentUserIdsOnly, {
              title: notifTitle,
              body: notifMsg,
              url: `/parent/activity?childId=${student.id}`,
            }).catch(() => {});
          }
        }
      }
    }
  } catch (notifErr) {
    console.warn("[biometric] scan notification dispatch notice:", notifErr);
  }

  return pushEvent({
    type: "MATCHED",
    fingerprint,
    deviceId: deviceId ?? null,
    role: "STUDENT",
    student: studentInfo,
    classes: classMatches,
    verifyMode: method,
    message: isOffHours
      ? `Off-hours check-in recorded for ${studentInfo.name}`
      : `Attendance marked ${status} for ${studentInfo.name}`,
    scanWindow: windowPayload(studentWindow),
  }, when, isOffHours);
}

// ── Event store / SSE ──

/**
 * Automatically purge any in-memory events that belong to previous calendar days (in IST).
 * Guarantees that every new day / post-holiday morning begins with a 100% fresh live stream.
 */
export function prunePreviousDayEvents(): void {
  try {
    const todayIST = getISTDetails().calendarDayUTC.getTime();
    const valid = events.filter((ev) => {
      try {
        const evDate = getISTDetails(parseScanTime(ev.timestamp)).calendarDayUTC.getTime();
        return evDate === todayIST;
      } catch {
        return true;
      }
    });
    if (valid.length !== events.length) {
      events.length = 0;
      events.push(...valid);
    }
  } catch {}
}

export function getEvents(limit = 100): BiometricEvent[] {
  prunePreviousDayEvents();
  return [...events].reverse().slice(0, limit);
}

export function clearEvents(role?: "STUDENT" | "TEACHER"): void {
  if (role) {
    const remaining = events.filter((ev) => {
      if (role === "TEACHER") {
        return ev.role !== "TEACHER" && !ev.teacher;
      }
      if (role === "STUDENT") {
        return ev.role !== "STUDENT" && !ev.student;
      }
      return true;
    });
    events.length = 0;
    events.push(...remaining);
  } else {
    events.length = 0;
  }

  for (const send of sseClients) {
    try {
      send(
        `data: ${JSON.stringify({
          type: "SYSTEM",
          message: role ? `${role}_EVENTS_CLEARED` : "EVENTS_CLEARED",
          id: makeId(),
          timestamp: new Date().toISOString(),
        })}\n\n`,
      );
    } catch {}
  }
}

export function getEventCount(): number {
  return events.length;
}

export function getUptimeMs(): number {
  return Date.now() - startedAt;
}

export function subscribeSse(send: SseClient): () => void {
  sseClients.add(send);
  return () => {
    sseClients.delete(send);
  };
}

// ── Unmatched fingerprints ──

export interface UnmatchedFingerprint {
  fingerprint: string;
  count: number;
  firstSeen: string;
  lastSeen: string;
}

function recordUnmatched(fingerprint: string): void {
  const now = Date.now();
  const rec = unmatchedFp.get(fingerprint);
  if (rec) {
    rec.count++;
    rec.lastSeen = now;
  } else if (unmatchedFp.size < MAX_UNMATCHED) {
    unmatchedFp.set(fingerprint, { count: 1, firstSeen: now, lastSeen: now });
  }
}

export function getUnmatchedFingerprints(): UnmatchedFingerprint[] {
  return [...unmatchedFp.entries()]
    .map(([fingerprint, r]) => ({
      fingerprint,
      count: r.count,
      firstSeen: new Date(r.firstSeen).toISOString(),
      lastSeen: new Date(r.lastSeen).toISOString(),
    }))
    .sort((a, b) => b.lastSeen.localeCompare(a.lastSeen));
}

export function clearUnmatchedFingerprint(fingerprint?: string): void {
  if (fingerprint) unmatchedFp.delete(fingerprint);
  else unmatchedFp.clear();
}

// ── Mock device ──

export function isMockRunning(): boolean {
  return mockTimer !== null;
}

export async function startMock(): Promise<void> {
  if (mockTimer) return;
  try {
    await mockScan();
  } catch (error) {
    console.warn("[biometric] initial mock scan deferred (database not ready):", (error as any)?.message || error);
  }
  mockTimer = setInterval(() => {
    mockScan().catch((error) => {
      console.error("[biometric] mock scan error:", error);
    });
  }, MOCK_INTERVAL_MS);
}

export function stopMock(): void {
  if (mockTimer) {
    clearInterval(mockTimer);
    mockTimer = null;
  }
}

async function mockScan(): Promise<void> {
  const weekday = new Date().getDay();
  const slots = await prisma.timetableSlot.findMany({
    where: { dayOfWeek: weekday, isBreak: false, classId: { not: null } },
    include: {
      class: {
        select: {
          id: true,
          isActive: true,
          enrollments: {
            where: { isActive: true },
            select: { student: { select: { biometricHash: true } } },
          },
        },
      },
    },
  });

  const candidates = slots.flatMap((s) =>
    (s.class?.enrollments ?? [])
      .filter((e) => e.student.biometricHash)
      .map((e) => ({
        fingerprint: e.student.biometricHash as string,
        startHour: Number(s.startTime.split(":")[0]),
        startMin: Number(s.startTime.split(":")[1]),
        endHour: Number(s.endTime.split(":")[0]),
        endMin: Number(s.endTime.split(":")[1]),
      })),
  );

  if (candidates.length === 0) {
    const now = Date.now();
    if (now - lastMockWarningAt > 30_000) {
      lastMockWarningAt = now;
      pushEvent({
        type: "SYSTEM",
        fingerprint: "",
        deviceId: "mock",
        message: "No enrolled talabat with a registered fingerprint to simulate. Enroll fingerprints first.",
      });
    }
    return;
  }

  const pick = candidates[Math.floor(Math.random() * candidates.length)];
  const startMs = (pick.startHour * 60 + pick.startMin) * 60_000;
  const endMs = (pick.endHour * 60 + pick.endMin) * 60_000;
  const window = endMs - startMs;
  // Scan anywhere from 10 minutes before the period starts to the end of the period.
  const offsetMs = Math.floor(Math.random() * (window + 1)) - 10 * 60_000;

  const base = new Date();
  base.setHours(0, 0, 0, 0);
  base.setTime(base.getTime() + startMs + offsetMs);

  // Alternate between fingerprint and facial so the feed exercises both.
  const mode = Math.random() < 0.5 ? "Fingerprint" : "Face";
  await processBiometricScan(pick.fingerprint, base, "mock-device", mode);
}
