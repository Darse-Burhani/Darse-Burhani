import { Router } from "express";
import multer from "multer";
import ExcelJS from "exceljs";
import prisma from "../lib/prisma";
import { requireRole } from "../middleware";
import { broadcastAttendanceEvent } from "../lib/biometric";

const router = Router();

const SETTING_KEY = "imtehan_grid_state";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

export type SeatStatus = "ABSENT" | "PRESENT" | "EXCUSED";

export interface ImtehanPaper {
  id: string;
  hijriDate: string;
  gregorianDate: string; // YYYY-MM-DD
  dateLabel: string;
  dayAr: string;
  dayEn: string;
  session: "MORNING" | "EVENING";
  timeWindow: string;
  titleAr: string;
  titleEn: string;
}

/**
 * Official 1448H (Rajab al-Asab / December 2026) Imtehan Timetable
 * Note: Dec 17th has ONLY the Morning paper (9:30 AM to 12:30 PM), no evening paper.
 */
export const IMTEHAN_1448_SCHEDULE: ImtehanPaper[] = [
  {
    id: "2026-12-14-AM",
    hijriDate: "6 Rajab 1448H",
    gregorianDate: "2026-12-14",
    dateLabel: "14 Dec 2026",
    dayAr: "الاثنين",
    dayEn: "Monday",
    session: "MORNING",
    timeWindow: "9:30 AM – 11:30 AM",
    titleAr: "القرآن المجيد",
    titleEn: "Al-Quran al-Majeed",
  },
  {
    id: "2026-12-14-PM",
    hijriDate: "6 Rajab 1448H",
    gregorianDate: "2026-12-14",
    dateLabel: "14 Dec 2026",
    dayAr: "الاثنين",
    dayEn: "Monday",
    session: "EVENING",
    timeWindow: "2:45 PM – 5:45 PM",
    titleAr: "الفقه",
    titleEn: "Al-Fiqh",
  },
  {
    id: "2026-12-15-AM",
    hijriDate: "7 Rajab 1448H",
    gregorianDate: "2026-12-15",
    dateLabel: "15 Dec 2026",
    dayAr: "الثلاثاء",
    dayEn: "Tuesday",
    session: "MORNING",
    timeWindow: "9:30 AM – 12:30 PM",
    titleAr: "الأخبار",
    titleEn: "Al-Akhbar",
  },
  {
    id: "2026-12-16-AM",
    hijriDate: "8 Rajab 1448H",
    gregorianDate: "2026-12-16",
    dateLabel: "16 Dec 2026",
    dayAr: "الأربعاء",
    dayEn: "Wednesday",
    session: "MORNING",
    timeWindow: "9:30 AM – 12:30 PM",
    titleAr: "English",
    titleEn: "English",
  },
  {
    id: "2026-12-16-PM",
    hijriDate: "8 Rajab 1448H",
    gregorianDate: "2026-12-16",
    dateLabel: "16 Dec 2026",
    dayAr: "الأربعاء",
    dayEn: "Wednesday",
    session: "EVENING",
    timeWindow: "2:45 PM – 5:45 PM",
    titleAr: "الأخلاق الفاضلة",
    titleEn: "Al-Akhlaq al-Fadilah",
  },
  {
    id: "2026-12-17-AM",
    hijriDate: "9 Rajab 1448H",
    gregorianDate: "2026-12-17",
    dateLabel: "17 Dec 2026",
    dayAr: "الخميس",
    dayEn: "Thursday",
    session: "MORNING",
    timeWindow: "9:30 AM – 12:30 PM",
    titleAr: "العلوم الكونية والإنسانية",
    titleEn: "Al-Uloom al-Kawniyah wal-Insaniyah",
  },
  {
    id: "2026-12-18-AM",
    hijriDate: "10 Rajab 1448H",
    gregorianDate: "2026-12-18",
    dateLabel: "18 Dec 2026",
    dayAr: "الجمعة",
    dayEn: "Friday",
    session: "MORNING",
    timeWindow: "9:30 AM – 12:30 PM",
    titleAr: "التدريب - الحكم",
    titleEn: "Al-Tadreeb - Al-Hikam",
  },
  {
    id: "2026-12-19-AM",
    hijriDate: "11 Rajab 1448H",
    gregorianDate: "2026-12-19",
    dateLabel: "19 Dec 2026",
    dayAr: "السبت",
    dayEn: "Saturday",
    session: "MORNING",
    timeWindow: "9:30 AM – 12:30 PM",
    titleAr: "التمرين - التأويل",
    titleEn: "Al-Tamreen - Al-Taweel",
  },
  {
    id: "2026-12-19-PM",
    hijriDate: "11 Rajab 1448H",
    gregorianDate: "2026-12-19",
    dateLabel: "19 Dec 2026",
    dayAr: "السبت",
    dayEn: "Saturday",
    session: "EVENING",
    timeWindow: "2:45 PM – 5:45 PM",
    titleAr: "فيوض الهدايات الجزيلة",
    titleEn: "Fuyood al-Hidayat al-Jazeelah",
  },
  {
    id: "2026-12-20-AM",
    hijriDate: "12 Rajab 1448H",
    gregorianDate: "2026-12-20",
    dateLabel: "20 Dec 2026",
    dayAr: "الأحد",
    dayEn: "Sunday",
    session: "MORNING",
    timeWindow: "9:30 AM – 12:30 PM",
    titleAr: "الأدب",
    titleEn: "Al-Adab",
  },
];

export interface ImtehanSeat {
  seatNumber: number;
  studentId: string | null;
  studentCode: string | null;
  its: string | null;
  name: string | null;
  grade: string | null;
  section: string | null;
  avatarUrl: string | null;
  status: SeatStatus;
  scannedAt: string | null;
  method: string | null;
  note: string | null;
}

export interface ImtehanGridState {
  activePaperId: string;
  sessionTitle: string;
  examDate: string; // YYYY-MM-DD (IST)
  scanningEnabled: boolean;
  seats: Record<string, ImtehanSeat>;
  updatedAt: string;
}

/**
 * Physical 114-seat layout matching Sheet1:
 * - Row 5: 1..13
 * - Row 6: 14..22, BLANK, 23..24, BLANK
 * - Row 7: 25..37
 * - Row 8: 38..50
 * - Row 9: 51..63
 * - (Aisle gap)
 * - Row 12: 64..76
 * - Row 13: 77..89
 * - Row 14: 90..98, BLANK, 99..101
 * - Row 15: 102..114
 */
export const IMTEHAN_LAYOUT_ROWS: Array<{
  rowLabel: string;
  zone: "FRONT" | "REAR";
  aisleBefore?: boolean;
  cells: Array<{ type: "SEAT"; seatNumber: number } | { type: "BLANK" }>;
}> = [
  {
    rowLabel: "R1",
    zone: "FRONT",
    cells: Array.from({ length: 13 }, (_, i) => ({ type: "SEAT" as const, seatNumber: 1 + i })),
  },
  {
    rowLabel: "R2",
    zone: "FRONT",
    cells: [
      ...Array.from({ length: 9 }, (_, i) => ({ type: "SEAT" as const, seatNumber: 14 + i })),
      { type: "BLANK" as const },
      { type: "SEAT" as const, seatNumber: 23 },
      { type: "SEAT" as const, seatNumber: 24 },
      { type: "BLANK" as const },
    ],
  },
  {
    rowLabel: "R3",
    zone: "FRONT",
    cells: Array.from({ length: 13 }, (_, i) => ({ type: "SEAT" as const, seatNumber: 25 + i })),
  },
  {
    rowLabel: "R4",
    zone: "FRONT",
    cells: Array.from({ length: 13 }, (_, i) => ({ type: "SEAT" as const, seatNumber: 38 + i })),
  },
  {
    rowLabel: "R5",
    zone: "FRONT",
    cells: Array.from({ length: 13 }, (_, i) => ({ type: "SEAT" as const, seatNumber: 51 + i })),
  },
  {
    rowLabel: "R6",
    zone: "REAR",
    aisleBefore: true,
    cells: Array.from({ length: 13 }, (_, i) => ({ type: "SEAT" as const, seatNumber: 64 + i })),
  },
  {
    rowLabel: "R7",
    zone: "REAR",
    cells: Array.from({ length: 13 }, (_, i) => ({ type: "SEAT" as const, seatNumber: 77 + i })),
  },
  {
    rowLabel: "R8",
    zone: "REAR",
    cells: [
      ...Array.from({ length: 9 }, (_, i) => ({ type: "SEAT" as const, seatNumber: 90 + i })),
      { type: "BLANK" as const },
      { type: "SEAT" as const, seatNumber: 99 },
      { type: "SEAT" as const, seatNumber: 100 },
      { type: "SEAT" as const, seatNumber: 101 },
    ],
  },
  {
    rowLabel: "R9",
    zone: "REAR",
    cells: Array.from({ length: 13 }, (_, i) => ({ type: "SEAT" as const, seatNumber: 102 + i })),
  },
];

function getTodayIST(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function getISTDayBounds(dateStr: string): { start: Date; end: Date } {
  const start = new Date(`${dateStr}T00:00:00+05:30`);
  const end = new Date(`${dateStr}T23:59:59.999+05:30`);
  return { start, end };
}

function formatScanTimeIST(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).format(d);
}

function createEmptySeats(): Record<string, ImtehanSeat> {
  const seats: Record<string, ImtehanSeat> = {};
  for (let n = 1; n <= 114; n++) {
    seats[String(n)] = {
      seatNumber: n,
      studentId: null,
      studentCode: null,
      its: null,
      name: null,
      grade: null,
      section: null,
      avatarUrl: null,
      status: "ABSENT",
      scannedAt: null,
      method: null,
      note: null,
    };
  }
  return seats;
}

function createDefaultState(): ImtehanGridState {
  const firstPaper = IMTEHAN_1448_SCHEDULE[0];
  return {
    activePaperId: firstPaper.id,
    sessionTitle: `${firstPaper.titleAr} — ${firstPaper.titleEn}`,
    examDate: getTodayIST(),
    scanningEnabled: false,
    seats: createEmptySeats(),
    updatedAt: new Date().toISOString(),
  };
}

function normalizeStatus(status: unknown): SeatStatus {
  if (status === "PRESENT" || status === "LATE") return "PRESENT";
  if (status === "EXCUSED") return "EXCUSED";
  return "ABSENT";
}

async function loadState(): Promise<ImtehanGridState> {
  const row = await prisma.systemSetting.findUnique({ where: { key: SETTING_KEY } });
  if (!row || !row.value || typeof row.value !== "object") {
    return createDefaultState();
  }
  const raw = row.value as Partial<ImtehanGridState>;
  const defaults = createDefaultState();
  const mergedSeats = createEmptySeats();
  if (raw.seats && typeof raw.seats === "object") {
    for (let n = 1; n <= 114; n++) {
      const k = String(n);
      if (raw.seats[k]) {
        const s = raw.seats[k];
        mergedSeats[k] = {
          ...mergedSeats[k],
          ...s,
          seatNumber: n,
          status: normalizeStatus(s.status),
        };
      }
    }
  }
  return {
    activePaperId: raw.activePaperId || defaults.activePaperId,
    sessionTitle: raw.sessionTitle || defaults.sessionTitle,
    examDate: raw.examDate || defaults.examDate,
    scanningEnabled: typeof raw.scanningEnabled === "boolean" ? raw.scanningEnabled : defaults.scanningEnabled,
    seats: mergedSeats,
    updatedAt: raw.updatedAt || new Date().toISOString(),
  };
}

async function saveState(state: ImtehanGridState): Promise<ImtehanGridState> {
  const next: ImtehanGridState = {
    ...state,
    updatedAt: new Date().toISOString(),
  };
  await prisma.systemSetting.upsert({
    where: { key: SETTING_KEY },
    create: { key: SETTING_KEY, value: next as any },
    update: { value: next as any },
  });
  return next;
}

async function fetchRoster() {
  const students = await prisma.studentProfile.findMany({
    where: {
      user: { isActive: true, deletedAt: null },
    },
    orderBy: [{ grade: "asc" }, { section: "asc" }, { user: { firstName: "asc" } }],
    select: {
      id: true,
      studentId: true,
      its: true,
      grade: true,
      section: true,
      user: {
        select: {
          firstName: true,
          lastName: true,
          avatarUrl: true,
        },
      },
      talabatProfile1447: {
        select: {
          studentPhotoUrl: true,
        },
      },
    },
  });

  return students.map((s) => {
    const rawAvatar = s.user.avatarUrl || s.talabatProfile1447?.studentPhotoUrl || null;
    return {
      id: s.id,
      studentCode: s.studentId,
      its: s.its ? String(s.its).trim() : null,
      name: `${s.user.firstName} ${s.user.lastName}`.trim(),
      grade: s.grade,
      section: s.section,
      avatarUrl: rawAvatar && !rawAvatar.startsWith("data:") ? rawAvatar : null,
    };
  });
}

/**
 * Reconcile today's biometric scan logs onto assigned seats ONLY when scanningEnabled is true.
 * One person per scan: once a seat is PRESENT or EXCUSED, subsequent scans never overwrite it.
 */
async function reconcileScansWithState(state: ImtehanGridState): Promise<ImtehanGridState> {
  if (!state.scanningEnabled) {
    return state;
  }

  const { start, end } = getISTDayBounds(getTodayIST());
  const assignedStudentIds: string[] = [];
  const assignedIts: string[] = [];

  for (const seat of Object.values(state.seats)) {
    if (seat.studentId) assignedStudentIds.push(seat.studentId);
    if (seat.its) assignedIts.push(seat.its);
  }

  if (assignedStudentIds.length === 0 && assignedIts.length === 0) {
    return state;
  }

  const logs = await prisma.biometricScanLog.findMany({
    where: {
      scannedAt: { gte: start, lte: end },
      OR: [
        ...(assignedStudentIds.length > 0 ? [{ studentId: { in: assignedStudentIds } }] : []),
        ...(assignedIts.length > 0 ? [{ employeeNo: { in: assignedIts } }] : []),
      ],
    },
    orderBy: { scannedAt: "asc" },
    select: {
      studentId: true,
      employeeNo: true,
      scannedAt: true,
      method: true,
    },
  });

  if (logs.length === 0) return state;

  const firstScanByStudent = new Map<string, { scannedAt: Date; method: string | null }>();
  const firstScanByIts = new Map<string, { scannedAt: Date; method: string | null }>();

  for (const log of logs) {
    if (log.studentId && !firstScanByStudent.has(log.studentId)) {
      firstScanByStudent.set(log.studentId, { scannedAt: log.scannedAt, method: log.method });
    }
    if (log.employeeNo && !firstScanByIts.has(log.employeeNo)) {
      firstScanByIts.set(log.employeeNo, { scannedAt: log.scannedAt, method: log.method });
    }
  }

  let changed = false;
  for (const seat of Object.values(state.seats)) {
    if (!seat.studentId && !seat.its) continue;
    // One person per scan: never overwrite PRESENT or EXCUSED
    if (seat.status === "EXCUSED" || seat.status === "PRESENT") continue;

    const match =
      (seat.studentId ? firstScanByStudent.get(seat.studentId) : undefined) ||
      (seat.its ? firstScanByIts.get(seat.its) : undefined);

    if (match) {
      seat.status = "PRESENT";
      seat.scannedAt = match.scannedAt.toISOString();
      seat.method = match.method || "BIOMETRIC";
      changed = true;
    }
  }

  if (changed) {
    return saveState(state);
  }
  return state;
}

// GET /api/imtehan/student/:studentId - Dynamic full talabat profile for seat inspector
router.get("/student/:studentId", requireRole("ADMIN", "TEACHER"), async (req, res) => {
  try {
    const studentId = String(req.params.studentId || "").trim();
    if (!studentId) {
      return res.status(400).json({ success: false, error: "studentId is required" });
    }

    const student = await prisma.studentProfile.findUnique({
      where: { id: studentId },
      select: {
        id: true,
        studentId: true,
        its: true,
        trNo: true,
        grade: true,
        section: true,
        status: true,
        nameAr: true,
        fatherName: true,
        fatherPhone: true,
        mobileNumber: true,
        watan: true,
        residentCity: true,
        dobHijri: true,
        hafizYear: true,
        user: {
          select: {
            firstName: true,
            lastName: true,
            email: true,
            avatarUrl: true,
          },
        },
        talabatProfile1447: {
          select: {
            studentPhotoUrl: true,
            fatherName: true,
          },
        },
      },
    });

    if (!student) {
      return res.status(404).json({ success: false, error: "Talabat not found" });
    }

    const { start, end } = getISTDayBounds(getTodayIST());
    const todayScans = await prisma.biometricScanLog.findMany({
      where: {
        scannedAt: { gte: start, lte: end },
        OR: [
          { studentId: student.id },
          ...(student.its ? [{ employeeNo: String(student.its).trim() }] : []),
        ],
      },
      orderBy: { scannedAt: "desc" },
      take: 5,
      select: {
        id: true,
        scannedAt: true,
        deviceName: true,
        method: true,
        verifyMode: true,
        outcome: true,
      },
    });

    const rawAvatar = student.user.avatarUrl || student.talabatProfile1447?.studentPhotoUrl || null;
    return res.json({
      success: true,
      data: {
        id: student.id,
        studentCode: student.studentId,
        its: student.its ? String(student.its).trim() : null,
        trNo: student.trNo,
        name: `${student.user.firstName} ${student.user.lastName}`.trim(),
        nameAr: student.nameAr,
        grade: student.grade,
        section: student.section,
        academicStatus: student.status,
        fatherName: student.fatherName || student.talabatProfile1447?.fatherName || null,
        fatherPhone: student.fatherPhone,
        mobileNumber: student.mobileNumber,
        watan: student.watan,
        residentCity: student.residentCity,
        dobHijri: student.dobHijri,
        hafizYear: student.hafizYear,
        email: student.user.email,
        avatarUrl: rawAvatar && !rawAvatar.startsWith("data:") ? rawAvatar : null,
        todayScans,
      },
    });
  } catch (error) {
    console.error("Imtehan student profile fetch error:", error);
    return res.status(500).json({ success: false, error: "Failed to load talabat profile" });
  }
});

// GET /api/imtehan/grid - Load layout, 1448H schedule, seats, and student roster
router.get("/grid", requireRole("ADMIN", "TEACHER"), async (_req, res) => {
  try {
    const rawState = await loadState();
    const state = await reconcileScansWithState(rawState);
    const roster = await fetchRoster();

    return res.json({
      success: true,
      data: {
        ...state,
        schedule: IMTEHAN_1448_SCHEDULE,
        layout: IMTEHAN_LAYOUT_ROWS,
        roster,
      },
    });
  } catch (error) {
    console.error("Imtehan grid fetch error:", error);
    return res.status(500).json({ success: false, error: "Failed to load Imtehan grid" });
  }
});

// POST /api/imtehan/config - Toggle scanning ON/OFF or switch active Imtehan paper
router.post("/config", requireRole("ADMIN", "TEACHER"), async (req, res) => {
  try {
    const state = await loadState();
    const { scanningEnabled, activePaperId, sessionTitle, resetSeats } = req.body || {};

    if (typeof scanningEnabled === "boolean") {
      state.scanningEnabled = scanningEnabled;
    }

    if (typeof activePaperId === "string") {
      const paper = IMTEHAN_1448_SCHEDULE.find((p) => p.id === activePaperId);
      if (paper) {
        state.activePaperId = paper.id;
        state.sessionTitle = `${paper.titleAr} — ${paper.titleEn}`;
        state.examDate = paper.gregorianDate;
        if (resetSeats === true) {
          for (const seat of Object.values(state.seats)) {
            seat.status = "ABSENT";
            seat.scannedAt = null;
            seat.method = null;
            seat.note = null;
          }
        }
      }
    }

    if (typeof sessionTitle === "string" && sessionTitle.trim()) {
      state.sessionTitle = sessionTitle.trim();
    }

    const saved = await saveState(state);
    const reconciled = await reconcileScansWithState(saved);
    broadcastAttendanceEvent({
      type: "IMTEHAN_SYNC",
      source: "imtehan-config",
      state: reconciled,
    });

    return res.json({ success: true, data: reconciled });
  } catch (error) {
    console.error("Imtehan config error:", error);
    return res.status(500).json({ success: false, error: "Failed to update exam config" });
  }
});

// POST /api/imtehan/allocate - Swap two seats, clear a seat, or auto-allocate from roster
router.post("/allocate", requireRole("ADMIN", "TEACHER"), async (req, res) => {
  try {
    const state = await loadState();
    const { action, seatNumber, studentId, fromSeat, toSeat, grade, section, shuffle } = req.body || {};

    if (action === "swap") {
      const a = state.seats[String(fromSeat)];
      const b = state.seats[String(toSeat)];
      if (!a || !b) {
        return res.status(400).json({ success: false, error: "Invalid seat numbers for swap" });
      }
      const temp = { ...a };
      state.seats[String(fromSeat)] = { ...b, seatNumber: a.seatNumber };
      state.seats[String(toSeat)] = { ...temp, seatNumber: b.seatNumber };
    } else if (action === "auto") {
      let roster = await fetchRoster();
      if (grade && grade !== "ALL") {
        roster = roster.filter((r) => r.grade === grade);
      }
      if (section && section !== "ALL") {
        roster = roster.filter((r) => r.section === section);
      }
      if (shuffle) {
        for (let i = roster.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [roster[i], roster[j]] = [roster[j], roster[i]];
        }
      }
      const empty = createEmptySeats();
      for (let i = 0; i < Math.min(114, roster.length); i++) {
        const s = roster[i];
        const seatNo = i + 1;
        empty[String(seatNo)] = {
          seatNumber: seatNo,
          studentId: s.id,
          studentCode: s.studentCode,
          its: s.its,
          name: s.name,
          grade: s.grade,
          section: s.section,
          avatarUrl: s.avatarUrl,
          status: "ABSENT",
          scannedAt: null,
          method: null,
          note: null,
        };
      }
      state.seats = empty;
    } else {
      const seatKey = String(seatNumber);
      if (!state.seats[seatKey]) {
        return res.status(400).json({ success: false, error: "Seat number must be between 1 and 114" });
      }

      if (!studentId) {
        state.seats[seatKey] = {
          seatNumber: Number(seatNumber),
          studentId: null,
          studentCode: null,
          its: null,
          name: null,
          grade: null,
          section: null,
          avatarUrl: null,
          status: "ABSENT",
          scannedAt: null,
          method: null,
          note: null,
        };
      } else {
        const student = await prisma.studentProfile.findUnique({
          where: { id: String(studentId) },
          include: {
            user: { select: { firstName: true, lastName: true, avatarUrl: true } },
            talabatProfile1447: { select: { studentPhotoUrl: true } },
          },
        });
        if (!student) {
          return res.status(404).json({ success: false, error: "Talabat not found" });
        }
        for (const existing of Object.values(state.seats)) {
          if (existing.studentId === student.id && existing.seatNumber !== Number(seatNumber)) {
            state.seats[String(existing.seatNumber)] = {
              seatNumber: existing.seatNumber,
              studentId: null,
              studentCode: null,
              its: null,
              name: null,
              grade: null,
              section: null,
              avatarUrl: null,
              status: "ABSENT",
              scannedAt: null,
              method: null,
              note: null,
            };
          }
        }

        const rawAvatar = student.user.avatarUrl || student.talabatProfile1447?.studentPhotoUrl || null;
        state.seats[seatKey] = {
          seatNumber: Number(seatNumber),
          studentId: student.id,
          studentCode: student.studentId,
          its: student.its ? String(student.its).trim() : null,
          name: `${student.user.firstName} ${student.user.lastName}`.trim(),
          grade: student.grade,
          section: student.section,
          avatarUrl: rawAvatar && !rawAvatar.startsWith("data:") ? rawAvatar : null,
          status: "ABSENT",
          scannedAt: null,
          method: null,
          note: null,
        };
      }
    }

    const saved = await saveState(state);
    const reconciled = await reconcileScansWithState(saved);
    broadcastAttendanceEvent({
      type: "IMTEHAN_SYNC",
      source: "imtehan-allocate",
      state: reconciled,
    });

    return res.json({ success: true, data: reconciled });
  } catch (error) {
    console.error("Imtehan allocate error:", error);
    return res.status(500).json({ success: false, error: "Failed to allocate seat" });
  }
});

// POST /api/imtehan/upload-excel - Parse .xlsx/.csv seat-to-talabat mapping
router.post("/upload-excel", requireRole("ADMIN", "TEACHER"), upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: "Please upload an Excel (.xlsx) file" });
    }

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(req.file.buffer as any);
    const sheet = workbook.worksheets[0];
    if (!sheet) {
      return res.status(400).json({ success: false, error: "Workbook has no worksheets" });
    }

    const roster = await fetchRoster();
    const byIts = new Map<string, (typeof roster)[number]>();
    const byCode = new Map<string, (typeof roster)[number]>();
    const byName = new Map<string, (typeof roster)[number]>();

    for (const r of roster) {
      if (r.its) byIts.set(r.its.toLowerCase(), r);
      if (r.studentCode) byCode.set(r.studentCode.toLowerCase(), r);
      byName.set(r.name.toLowerCase(), r);
    }

    const state = await loadState();
    let assignedCount = 0;
    const unmatched: Array<{ seatNumber: number; identifier: string }> = [];

    let seatCol = -1;
    let idCol = -1;
    let headerRowIdx = -1;

    sheet.eachRow((row, rowNumber) => {
      if (headerRowIdx !== -1) return;
      row.eachCell((cell, colNumber) => {
        const val = String(cell.value ?? "").trim().toLowerCase();
        if (val === "seat" || val === "seatno" || val === "seat_number" || val === "seat #") {
          seatCol = colNumber;
          headerRowIdx = rowNumber;
        } else if (val === "its" || val === "its_no" || val === "studentid" || val === "student_id" || val === "name") {
          idCol = colNumber;
        }
      });
    });

    if (seatCol !== -1 && idCol !== -1) {
      sheet.eachRow((row, rowNumber) => {
        if (rowNumber <= headerRowIdx) return;
        const rawSeat = Number(String(row.getCell(seatCol).value ?? "").trim());
        const rawId = String(row.getCell(idCol).value ?? "").trim();
        if (!Number.isInteger(rawSeat) || rawSeat < 1 || rawSeat > 114 || !rawId) return;

        const match =
          byIts.get(rawId.toLowerCase()) ||
          byCode.get(rawId.toLowerCase()) ||
          byName.get(rawId.toLowerCase());

        if (match) {
          state.seats[String(rawSeat)] = {
            seatNumber: rawSeat,
            studentId: match.id,
            studentCode: match.studentCode,
            its: match.its,
            name: match.name,
            grade: match.grade,
            section: match.section,
            avatarUrl: match.avatarUrl,
            status: "ABSENT",
            scannedAt: null,
            method: null,
            note: null,
          };
          assignedCount++;
        } else {
          unmatched.push({ seatNumber: rawSeat, identifier: rawId });
        }
      });
    } else {
      return res.status(400).json({
        success: false,
        error: "Could not find 'Seat' and 'ITS' (or 'StudentID'/'Name') columns in the first worksheet.",
      });
    }

    const saved = await saveState(state);
    const reconciled = await reconcileScansWithState(saved);
    broadcastAttendanceEvent({
      type: "IMTEHAN_SYNC",
      source: "imtehan-excel",
      state: reconciled,
    });

    return res.json({
      success: true,
      data: reconciled,
      summary: {
        assignedCount,
        unmatchedCount: unmatched.length,
        unmatched: unmatched.slice(0, 25),
      },
    });
  } catch (error) {
    console.error("Imtehan Excel upload error:", error);
    return res.status(500).json({ success: false, error: "Failed to parse Excel file" });
  }
});

// GET /api/imtehan/export-excel - Download formatted Final Attendance Sheet (.xlsx)
router.get("/export-excel", requireRole("ADMIN", "TEACHER"), async (_req, res) => {
  try {
    const state = await loadState();
    const activePaper = IMTEHAN_1448_SCHEDULE.find((p) => p.id === state.activePaperId);

    const seats = Object.values(state.seats)
      .filter((s) => Boolean(s.studentId))
      .sort((a, b) => a.seatNumber - b.seatNumber);

    const presentCount = seats.filter((s) => s.status === "PRESENT").length;
    const absentCount = seats.filter((s) => s.status === "ABSENT").length;
    const excusedCount = seats.filter((s) => s.status === "EXCUSED").length;

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "Darse Burhani — Mahad al Zahra";
    workbook.created = new Date();

    const ws = workbook.addWorksheet("Imtehan Attendance", {
      views: [{ state: "frozen", ySplit: 6 }],
    });

    ws.columns = [
      { header: "Seat #", key: "seat", width: 10 },
      { header: "ITS", key: "its", width: 14 },
      { header: "Student ID", key: "studentCode", width: 14 },
      { header: "Talabat Name", key: "name", width: 28 },
      { header: "Grade", key: "grade", width: 14 },
      { header: "Section", key: "section", width: 10 },
      { header: "Status", key: "status", width: 14 },
      { header: "Scan Time (IST)", key: "scanTime", width: 18 },
      { header: "Method", key: "method", width: 14 },
      { header: "Note", key: "note", width: 24 },
    ];

    // Clear auto-header row 1 and build institutional banner
    ws.spliceRows(1, 1);

    ws.mergeCells("A1:J1");
    const titleCell = ws.getCell("A1");
    titleCell.value = "الجامعة السيفية — Mahad al Zahra | Imtehan 1448H Final Attendance Sheet";
    titleCell.font = { name: "Calibri", size: 15, bold: true, color: { argb: "FFF3B833" } };
    titleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF221C12" } };
    titleCell.alignment = { vertical: "middle", horizontal: "center" };
    ws.getRow(1).height = 30;

    ws.mergeCells("A2:J2");
    const paperCell = ws.getCell("A2");
    paperCell.value = activePaper
      ? `Paper: ${activePaper.titleAr} (${activePaper.titleEn})  |  Date: ${activePaper.dateLabel} (${activePaper.hijriDate})  |  Time: ${activePaper.timeWindow}`
      : `Paper: ${state.sessionTitle}  |  Date: ${state.examDate}`;
    paperCell.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FF221C12" } };
    paperCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFAF7F0" } };
    paperCell.alignment = { vertical: "middle", horizontal: "center" };
    ws.getRow(2).height = 22;

    ws.mergeCells("A3:J3");
    const summaryCell = ws.getCell("A3");
    summaryCell.value = `Allocated: ${seats.length}   |   Present (Green): ${presentCount}   |   Pending/Absent (Red): ${absentCount}   |   Excused: ${excusedCount}`;
    summaryCell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF44403C" } };
    summaryCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF4EFE5" } };
    summaryCell.alignment = { vertical: "middle", horizontal: "center" };
    ws.getRow(3).height = 20;

    ws.getRow(4).height = 8;

    const headerRow = ws.getRow(5);
    headerRow.values = [
      "Seat #",
      "ITS",
      "Student ID",
      "Talabat Name",
      "Grade",
      "Section",
      "Status",
      "Scan Time (IST)",
      "Method",
      "Note",
    ];
    headerRow.height = 24;
    headerRow.eachCell((cell) => {
      cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFF3B833" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF221C12" } };
      cell.alignment = { vertical: "middle", horizontal: "center" };
      cell.border = {
        top: { style: "thin", color: { argb: "FFDDD5C4" } },
        bottom: { style: "thin", color: { argb: "FFDDD5C4" } },
      };
    });

    for (const s of seats) {
      const row = ws.addRow([
        s.seatNumber,
        s.its || "—",
        s.studentCode || "—",
        s.name || "—",
        s.grade || "—",
        s.section || "—",
        s.status === "PRESENT" ? "PRESENT" : s.status === "EXCUSED" ? "EXCUSED" : "ABSENT",
        formatScanTimeIST(s.scannedAt),
        s.method || "—",
        s.note || "",
      ]);
      row.height = 20;
      row.eachCell((cell, colNumber) => {
        cell.font = { name: "Calibri", size: 10, color: { argb: "FF221C12" } };
        cell.alignment = {
          vertical: "middle",
          horizontal: colNumber === 4 || colNumber === 10 ? "left" : "center",
        };
        cell.border = {
          bottom: { style: "thin", color: { argb: "FFE7E0D0" } },
        };
      });

      const statusCell = row.getCell(7);
      if (s.status === "PRESENT") {
        statusCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFD1FAE5" } };
        statusCell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF065F46" } };
      } else if (s.status === "EXCUSED") {
        statusCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE7E5E4" } };
        statusCell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF44403C" } };
      } else {
        statusCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEE2E2" } };
        statusCell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF991B1B" } };
      }
    }

    const safePaper = (activePaper?.id || "imtehan").replace(/[^a-zA-Z0-9_-]/g, "_");
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="imtehan-attendance-${safePaper}.xlsx"`
    );

    await workbook.xlsx.write(res);
    return res.end();
  } catch (error) {
    console.error("Imtehan Excel export error:", error);
    return res.status(500).json({ success: false, error: "Failed to export attendance Excel" });
  }
});

// POST /api/imtehan/seat/:seatNumber/status - Manual invigilator override
router.post("/seat/:seatNumber/status", requireRole("ADMIN", "TEACHER"), async (req, res) => {
  try {
    const seatNumber = Number(req.params.seatNumber);
    const { status, note } = req.body || {};
    if (!Number.isInteger(seatNumber) || seatNumber < 1 || seatNumber > 114) {
      return res.status(400).json({ success: false, error: "Invalid seat number" });
    }
    if (!["ABSENT", "PRESENT", "EXCUSED"].includes(status)) {
      return res.status(400).json({ success: false, error: "Invalid status" });
    }

    const state = await loadState();
    const seat = state.seats[String(seatNumber)];
    if (!seat) {
      return res.status(404).json({ success: false, error: "Seat not found" });
    }

    seat.status = status;
    seat.note = typeof note === "string" ? note.trim() || null : seat.note;
    if (status === "PRESENT") {
      seat.scannedAt = seat.scannedAt || new Date().toISOString();
      seat.method = seat.method || "MANUAL";
    } else if (status === "ABSENT") {
      seat.scannedAt = null;
      seat.method = null;
    }

    await saveState(state);
    broadcastAttendanceEvent({
      type: "IMTEHAN_SEAT_UPDATE",
      seatNumber,
      seat,
    });

    return res.json({ success: true, data: seat });
  } catch (error) {
    console.error("Imtehan seat status error:", error);
    return res.status(500).json({ success: false, error: "Failed to update seat status" });
  }
});

// POST /api/imtehan/reset - Reset attendance statuses (or clear allocations too)
router.post("/reset", requireRole("ADMIN", "TEACHER"), async (req, res) => {
  try {
    const { scope = "attendance" } = req.body || {};
    const state = await loadState();

    if (scope === "all") {
      state.seats = createEmptySeats();
    } else {
      for (const seat of Object.values(state.seats)) {
        seat.status = "ABSENT";
        seat.scannedAt = null;
        seat.method = null;
        seat.note = null;
      }
    }

    const saved = await saveState(state);
    broadcastAttendanceEvent({
      type: "IMTEHAN_SYNC",
      source: "imtehan-reset",
      state: saved,
    });

    return res.json({ success: true, data: saved });
  } catch (error) {
    console.error("Imtehan reset error:", error);
    return res.status(500).json({ success: false, error: "Failed to reset Imtehan grid" });
  }
});

export default router;
