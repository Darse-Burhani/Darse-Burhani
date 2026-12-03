import ExcelJS from "exceljs";
import prisma from "./prisma.js";

export type MonthlyExcelEventType = "tilawat" | "elearning";

function colLetter(n: number): string {
  let s = "";
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function toISTParts(dt: Date): { isoDate: string; timeStr: string; mins: number } {
  const ist = new Date(dt.getTime() + 330 * 60000);
  const isoDate = ist.toISOString().slice(0, 10);
  const timeStr = ist.toISOString().slice(11, 19);
  const mins = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  return { isoDate, timeStr, mins };
}

function parseHM(hm: string | null | undefined, fallback: number): number {
  if (!hm) return fallback;
  const [h, m] = hm.split(":").map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : fallback;
}

function minToHM(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function cleanName(first?: string | null, last?: string | null): string {
  return `${first || ""} ${last || ""}`.replace(/\s+/g, " ").trim() || "Unknown";
}

function pickEarliest(a: Date | null | undefined, b: Date | null | undefined): Date | null {
  if (a && b) return a.getTime() <= b.getTime() ? a : b;
  return a || b || null;
}

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FFE2E8F0" } },
  left: { style: "thin", color: { argb: "FFE2E8F0" } },
  bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
  right: { style: "thin", color: { argb: "FFE2E8F0" } },
};

function styleCellByCode(cell: ExcelJS.Cell, val: string) {
  cell.alignment = { horizontal: "center", vertical: "middle" };
  cell.font = { name: "Calibri", size: 9, bold: true };
  cell.border = THIN_BORDER;
  if (val.startsWith("P")) {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFD1FAE5" } };
    cell.font = { ...cell.font, color: { argb: "FF065F46" } };
  } else if (val.startsWith("L ") || val === "L") {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFEDD5" } };
    cell.font = { ...cell.font, color: { argb: "FFC2410C" } };
  } else if (val.startsWith("A")) {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEE2E2" } };
    cell.font = { ...cell.font, color: { argb: "FF991B1B" } };
  } else if (val === "LV" || val === "MED") {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDBEAFE" } };
    cell.font = { ...cell.font, color: { argb: "FF1E40AF" } };
  } else if (val === "SUN") {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } };
    cell.font = { ...cell.font, color: { argb: "FF64748B" }, bold: false };
  }
}

function stylePctCell(cell: ExcelJS.Cell, pct: number) {
  cell.numFmt = "0.0%";
  cell.alignment = { horizontal: "center", vertical: "middle" };
  cell.border = THIN_BORDER;
  if (pct >= 0.85) {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFD1FAE5" } };
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF065F46" } };
  } else if (pct >= 0.65) {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFEDD5" } };
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFC2410C" } };
  } else {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEE2E2" } };
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF991B1B" } };
  }
}

function addDynamicRules(
  ws: ExcelJS.Worksheet,
  firstDayCol: number,
  lastDayCol: number,
  firstRow: number,
  lastRow: number,
  pctCol: number,
) {
  if (lastRow < firstRow) return;
  const dayRef = `${colLetter(firstDayCol)}${firstRow}:${colLetter(lastDayCol)}${lastRow}`;
  const pctRef = `${colLetter(pctCol)}${firstRow}:${colLetter(pctCol)}${lastRow}`;

  ws.addConditionalFormatting({
    ref: dayRef,
    rules: [
      {
        type: "containsText",
        operator: "containsText",
        text: "P",
        priority: 1,
        style: {
          fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FFD1FAE5" } },
          font: { color: { argb: "FF065F46" }, bold: true },
        },
      },
      {
        type: "containsText",
        operator: "containsText",
        text: "L ",
        priority: 2,
        style: {
          fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFEDD5" } },
          font: { color: { argb: "FFC2410C" }, bold: true },
        },
      },
      {
        type: "containsText",
        operator: "containsText",
        text: "A",
        priority: 3,
        style: {
          fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEE2E2" } },
          font: { color: { argb: "FF991B1B" }, bold: true },
        },
      },
      {
        type: "cellIs",
        operator: "equal",
        formulae: ['"LV"'],
        priority: 4,
        style: {
          fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FFDBEAFE" } },
          font: { color: { argb: "FF1E40AF" }, bold: true },
        },
      },
      {
        type: "cellIs",
        operator: "equal",
        formulae: ['"MED"'],
        priority: 5,
        style: {
          fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FFDBEAFE" } },
          font: { color: { argb: "FF1E40AF" }, bold: true },
        },
      },
    ],
  });

  ws.addConditionalFormatting({
    ref: pctRef,
    rules: [
      {
        type: "cellIs",
        operator: "greaterThan",
        formulae: ["0.8499"],
        priority: 1,
        style: {
          fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FFD1FAE5" } },
          font: { color: { argb: "FF065F46" }, bold: true },
        },
      },
      {
        type: "cellIs",
        operator: "between",
        formulae: ["0.65", "0.8499"],
        priority: 2,
        style: {
          fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFEDD5" } },
          font: { color: { argb: "FFC2410C" }, bold: true },
        },
      },
      {
        type: "cellIs",
        operator: "lessThan",
        formulae: ["0.65"],
        priority: 3,
        style: {
          fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEE2E2" } },
          font: { color: { argb: "FF991B1B" }, bold: true },
        },
      },
    ],
  });
}

function evaluateScan(
  scanTime: Date | null,
  dbStatus: string | undefined,
  isLeave: boolean,
  isMed: boolean,
  presentUntil: number,
  lateUntil: number,
): { code: string; bucket: "P" | "L" | "A" | "LV" } {
  if (scanTime) {
    const { timeStr, mins } = toISTParts(scanTime);
    if (mins <= presentUntil) return { code: `P ${timeStr}`, bucket: "P" };
    if (mins <= lateUntil) return { code: `L ${timeStr}`, bucket: "L" };
    if (isMed || dbStatus === "MEDICAL") return { code: "MED", bucket: "LV" };
    if (isLeave || dbStatus === "ON_LEAVE") return { code: "LV", bucket: "LV" };
    return { code: `A ${timeStr}`, bucket: "A" };
  }
  if (isMed || dbStatus === "MEDICAL") return { code: "MED", bucket: "LV" };
  if (isLeave || dbStatus === "ON_LEAVE") return { code: "LV", bucket: "LV" };
  return { code: "A", bucket: "A" };
}

export async function generateMonthlyAttendanceExcel(options: {
  month: string; // YYYY-MM
  eventType: MonthlyExcelEventType;
}): Promise<{
  filename: string;
  buffer: Buffer;
  talabatCount: number;
  facultyCount: number;
}> {
  const match = /^(\d{4})-(\d{2})$/.exec(options.month);
  if (!match) {
    throw new Error("Invalid month format. Expected YYYY-MM.");
  }
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1; // 0-based
  const daysInMonth = new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate();
  const monthShort = new Date(Date.UTC(year, monthIdx, 1)).toLocaleString("en-US", {
    month: "short",
    timeZone: "UTC",
  });
  const monthLong = new Date(Date.UTC(year, monthIdx, 1)).toLocaleString("en-US", {
    month: "long",
    timeZone: "UTC",
  });

  const days: Array<{ iso: string; label: string; dateUTC: Date; isSunday: boolean }> = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${year}-${String(monthIdx + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const dateUTC = new Date(`${iso}T00:00:00.000Z`);
    days.push({
      iso,
      label: `${String(d).padStart(2, "0")} ${monthShort}`,
      dateUTC,
      isSunday: dateUTC.getUTCDay() === 0,
    });
  }

  const startUTC = days[0].dateUTC;
  const endUTC = new Date(Date.UTC(year, monthIdx + 1, 1));
  const scanStartUTC = new Date(startUTC.getTime() - 6 * 3600 * 1000);

  const [windows, students, teachers, stuRegs, teaRecs, scanLogs, approvedLeaves, medExempts] =
    await Promise.all([
      prisma.biometricScanWindow.findMany(),
      prisma.studentProfile.findMany({
        where: { user: { isActive: true, deletedAt: null } },
        include: { user: { select: { firstName: true, lastName: true } } },
      }),
      prisma.teacherProfile.findMany({
        where: { user: { isActive: true, deletedAt: null } },
        include: { user: { select: { firstName: true, lastName: true } } },
      }),
      prisma.attendanceRegistry.findMany({
        where: { date: { gte: startUTC, lt: endUTC } },
        select: { studentId: true, date: true, status: true, checkInTime: true },
      }),
      prisma.teacherAttendanceRecord.findMany({
        where: { date: { gte: startUTC, lt: endUTC } },
        select: { teacherId: true, date: true, status: true, checkInTime: true },
      }),
      prisma.biometricScanLog.findMany({
        where: {
          scannedAt: { gte: scanStartUTC, lt: endUTC },
          outcome: { in: ["MATCHED", "DUPLICATE"] },
        },
        select: { studentId: true, teacherId: true, scannedAt: true },
      }),
      prisma.leaveRequest.findMany({
        where: {
          status: "APPROVED",
          startDate: { lt: endUTC },
          endDate: { gte: startUTC },
        },
        select: {
          studentId: true,
          startDate: true,
          endDate: true,
          grantedStartDate: true,
          grantedEndDate: true,
        },
      }),
      prisma.medicalExemption.findMany({
        where: { date: { gte: startUTC, lt: endUTC } },
        select: { studentId: true, teacherId: true, date: true },
      }),
    ]);

  const eLearnWin = windows.find((w) => /e-?learning/i.test(w.name));
  const tilawatWin = windows.find((w) => w.id === "default" || /tilawat/i.test(w.name));

  const eLearnTeacherIds = new Set((eLearnWin?.applicableTeacherIds as string[]) || []);
  const tilawatTeacherIds = new Set((tilawatWin?.applicableTeacherIds as string[]) || []);

  const eLearnFacPresentUntil =
    parseHM(eLearnWin?.facultyEndTime || eLearnWin?.endTime, 7 * 60 + 30) +
    Math.max(0, eLearnWin?.graceMinutes ?? 0);
  const eLearnFacLateUntil = Math.max(
    eLearnFacPresentUntil,
    parseHM(eLearnWin?.facultyLateEndTime || eLearnWin?.lateEndTime, 7 * 60 + 31),
  );

  const tilawatStuPresentUntil =
    parseHM(tilawatWin?.endTime, 7 * 60 + 53) + Math.max(0, tilawatWin?.graceMinutes ?? 10);
  const tilawatStuLateUntil = Math.max(
    tilawatStuPresentUntil,
    parseHM(tilawatWin?.lateEndTime, 8 * 60 + 15),
  );

  const tilawatFacPresentUntil =
    parseHM(tilawatWin?.facultyEndTime || tilawatWin?.endTime, 8 * 60 + 4) +
    Math.max(0, tilawatWin?.graceMinutes ?? 10);
  const tilawatFacLateUntil = Math.max(
    tilawatFacPresentUntil,
    parseHM(tilawatWin?.facultyLateEndTime || tilawatWin?.lateEndTime, 8 * 60 + 20),
  );

  const stuScanMap = new Map<string, Date>();
  const teaScanMap = new Map<string, Date>();
  for (const log of scanLogs) {
    const { isoDate } = toISTParts(log.scannedAt);
    if (log.studentId) {
      const k = `${log.studentId}|${isoDate}`;
      stuScanMap.set(k, pickEarliest(stuScanMap.get(k), log.scannedAt)!);
    }
    if (log.teacherId) {
      const k = `${log.teacherId}|${isoDate}`;
      teaScanMap.set(k, pickEarliest(teaScanMap.get(k), log.scannedAt)!);
    }
  }

  const stuRegMap = new Map<string, { status: string; checkInTime: Date | null }>();
  for (const r of stuRegs) {
    stuRegMap.set(`${r.studentId}|${r.date.toISOString().slice(0, 10)}`, {
      status: r.status,
      checkInTime: r.checkInTime,
    });
  }

  const teaRecMap = new Map<string, { status: string; checkInTime: Date | null }>();
  for (const r of teaRecs) {
    teaRecMap.set(`${r.teacherId}|${r.date.toISOString().slice(0, 10)}`, {
      status: r.status,
      checkInTime: r.checkInTime,
    });
  }

  const stuLeaveSet = new Set<string>();
  for (const lv of approvedLeaves) {
    const s = (lv.grantedStartDate || lv.startDate).toISOString().slice(0, 10);
    const e = (lv.grantedEndDate || lv.endDate).toISOString().slice(0, 10);
    for (const d of days) {
      if (d.iso >= s && d.iso <= e) stuLeaveSet.add(`${lv.studentId}|${d.iso}`);
    }
  }

  const stuMedSet = new Set<string>();
  const teaMedSet = new Set<string>();
  for (const m of medExempts) {
    const iso = m.date.toISOString().slice(0, 10);
    if (m.studentId) stuMedSet.add(`${m.studentId}|${iso}`);
    if (m.teacherId) teaMedSet.add(`${m.teacherId}|${iso}`);
  }

  const wb = new ExcelJS.Workbook();
  wb.calcProperties.fullCalcOnLoad = true;

  function buildFacultySheet(
    sheetName: string,
    title: string,
    list: typeof teachers,
    presentUntil: number,
    lateUntil: number,
  ) {
    const ws = wb.addWorksheet(sheetName, { views: [{ state: "frozen", xSplit: 4, ySplit: 3 }] });
    const headers = [
      "#",
      "Name",
      "Employee ID / ITS",
      "Department",
      ...days.map((d) => d.label),
      "Working Days",
      "Present",
      "Late",
      "Absent",
      "Leave/Med",
      "Overall %",
    ];
    ws.mergeCells(1, 1, 1, headers.length);
    ws.getCell(1, 1).value = title;
    ws.getCell(1, 1).font = { name: "Calibri", size: 13, bold: true, color: { argb: "FFFFFFFF" } };
    ws.getCell(1, 1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } };
    ws.getCell(1, 1).alignment = { horizontal: "left", vertical: "middle" };
    ws.getRow(1).height = 28;

    ws.mergeCells(2, 1, 2, headers.length);
    ws.getCell(2, 1).value =
      `Window Rules (IST): P HH:MM:SS = Present (<= ${minToHM(presentUntil)}) | L HH:MM:SS = Late (${minToHM(presentUntil + 1)}-${minToHM(lateUntil)}) | A / A HH:MM:SS = Absent / Outside Window (> ${minToHM(lateUntil)}) | LV/MED = Leave/Medical | SUN = Sunday`;
    ws.getCell(2, 1).font = { name: "Calibri", size: 9.5, italic: true, color: { argb: "FF475569" } };
    ws.getRow(2).height = 18;

    const hRow = ws.getRow(3);
    headers.forEach((h, i) => {
      const c = hRow.getCell(i + 1);
      c.value = h;
      c.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E293B" } };
      c.alignment = { horizontal: i < 4 ? "left" : "center", vertical: "middle" };
    });
    hRow.height = 24;

    const computed = list
      .map((t) => {
        const name = cleanName(t.user.firstName, t.user.lastName);
        let pCount = 0,
          lCount = 0,
          aCount = 0,
          lvCount = 0,
          workDays = 0;
        const dayVals = days.map((d) => {
          if (d.isSunday) return "SUN";
          workDays++;
          const key = `${t.id}|${d.iso}`;
          const rec = teaRecMap.get(key);
          const scanTime = pickEarliest(teaScanMap.get(key), rec?.checkInTime);
          const res = evaluateScan(
            scanTime,
            rec?.status,
            false,
            teaMedSet.has(key),
            presentUntil,
            lateUntil,
          );
          if (res.bucket === "P") pCount++;
          else if (res.bucket === "L") lCount++;
          else if (res.bucket === "LV") lvCount++;
          else aCount++;
          return res.code;
        });
        const pct = workDays > 0 ? (pCount + lCount) / workDays : 0;
        return {
          name,
          empId: t.employeeId || t.its || "",
          dept: t.department || "",
          dayVals,
          workDays,
          pCount,
          lCount,
          aCount,
          lvCount,
          pct,
        };
      })
      .sort((a, b) => b.pct - a.pct || a.name.localeCompare(b.name));

    const firstDayCol = 5;
    const lastDayCol = 4 + days.length;
    const workCol = lastDayCol + 1;
    const pCol = workCol + 1;
    const lCol = pCol + 1;
    const aCol = lCol + 1;
    const lvCol = aCol + 1;
    const pctCol = lvCol + 1;

    let maxNameLen = 20;
    let maxDeptLen = 14;

    computed.forEach((item, idx) => {
      maxNameLen = Math.max(maxNameLen, item.name.length);
      maxDeptLen = Math.max(maxDeptLen, item.dept.length);
      const rowNum = 4 + idx;
      const row = ws.getRow(rowNum);
      row.getCell(1).value = idx + 1;
      row.getCell(1).alignment = { horizontal: "center", vertical: "middle" };
      row.getCell(1).border = THIN_BORDER;

      row.getCell(2).value = item.name;
      row.getCell(2).font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF0F172A" } };
      row.getCell(2).alignment = { horizontal: "left", vertical: "middle" };
      row.getCell(2).border = THIN_BORDER;

      row.getCell(3).value = item.empId;
      row.getCell(3).alignment = { horizontal: "center", vertical: "middle" };
      row.getCell(3).border = THIN_BORDER;

      row.getCell(4).value = item.dept;
      row.getCell(4).alignment = { horizontal: "left", vertical: "middle" };
      row.getCell(4).border = THIN_BORDER;

      item.dayVals.forEach((v, dIdx) => {
        const cell = row.getCell(firstDayCol + dIdx);
        cell.value = v;
        styleCellByCode(cell, v);
      });

      const dayRange = `${colLetter(firstDayCol)}${rowNum}:${colLetter(lastDayCol)}${rowNum}`;
      row.getCell(workCol).value = item.workDays;
      row.getCell(pCol).value = { formula: `COUNTIF(${dayRange},"P*")`, result: item.pCount };
      row.getCell(lCol).value = { formula: `COUNTIF(${dayRange},"L *")`, result: item.lCount };
      row.getCell(aCol).value = { formula: `COUNTIF(${dayRange},"A*")`, result: item.aCount };
      row.getCell(lvCol).value = {
        formula: `COUNTIF(${dayRange},"LV")+COUNTIF(${dayRange},"MED")`,
        result: item.lvCount,
      };
      row.getCell(pctCol).value = {
        formula: `IF(${colLetter(workCol)}${rowNum}>0,(${colLetter(pCol)}${rowNum}+${colLetter(lCol)}${rowNum})/${colLetter(workCol)}${rowNum},0)`,
        result: item.pct,
      };
      [workCol, pCol, lCol, aCol, lvCol].forEach((c) => {
        row.getCell(c).alignment = { horizontal: "center", vertical: "middle" };
        row.getCell(c).font = { name: "Calibri", size: 10, bold: true };
        row.getCell(c).border = THIN_BORDER;
      });
      stylePctCell(row.getCell(pctCol), item.pct);
      row.height = 21;
    });

    ws.getColumn(1).width = 6;
    ws.getColumn(2).width = Math.max(44, maxNameLen + 5);
    ws.getColumn(3).width = 16;
    ws.getColumn(4).width = Math.max(18, maxDeptLen + 4);
    for (let i = firstDayCol; i <= lastDayCol; i++) ws.getColumn(i).width = 12;
    for (let i = workCol; i <= pctCol; i++) ws.getColumn(i).width = 13;

    ws.autoFilter = {
      from: { row: 3, column: 1 },
      to: { row: 3 + computed.length, column: headers.length },
    };
    addDynamicRules(ws, firstDayCol, lastDayCol, 4, 3 + computed.length, pctCol);
  }

  function buildStudentSheet(sheetName: string, title: string) {
    const ws = wb.addWorksheet(sheetName, { views: [{ state: "frozen", xSplit: 4, ySplit: 3 }] });
    const headers = [
      "#",
      "Name",
      "ITS",
      "Grade / Sec",
      ...days.map((d) => d.label),
      "Working Days",
      "Present",
      "Late",
      "Absent",
      "Leave/Med",
      "Overall %",
    ];
    ws.mergeCells(1, 1, 1, headers.length);
    ws.getCell(1, 1).value = title;
    ws.getCell(1, 1).font = { name: "Calibri", size: 13, bold: true, color: { argb: "FFFFFFFF" } };
    ws.getCell(1, 1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } };
    ws.getCell(1, 1).alignment = { horizontal: "left", vertical: "middle" };
    ws.getRow(1).height = 28;

    ws.mergeCells(2, 1, 2, headers.length);
    ws.getCell(2, 1).value =
      `Window Rules (IST): P HH:MM:SS = Present (<= ${minToHM(tilawatStuPresentUntil)}) | L HH:MM:SS = Late (${minToHM(tilawatStuPresentUntil + 1)}-${minToHM(tilawatStuLateUntil)}) | A / A HH:MM:SS = Absent / Outside Window (> ${minToHM(tilawatStuLateUntil)}) | LV/MED = Leave/Medical | SUN = Sunday`;
    ws.getCell(2, 1).font = { name: "Calibri", size: 9.5, italic: true, color: { argb: "FF475569" } };
    ws.getRow(2).height = 18;

    const hRow = ws.getRow(3);
    headers.forEach((h, i) => {
      const c = hRow.getCell(i + 1);
      c.value = h;
      c.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E293B" } };
      c.alignment = { horizontal: i < 4 ? "left" : "center", vertical: "middle" };
    });
    hRow.height = 24;

    const computed = students
      .map((s) => {
        const name = cleanName(s.user.firstName, s.user.lastName);
        const gradeSec = `Gr ${s.grade || ""}${s.section ? `-${s.section}` : ""}`;
        let pCount = 0,
          lCount = 0,
          aCount = 0,
          lvCount = 0,
          workDays = 0;
        const dayVals = days.map((d) => {
          if (d.isSunday) return "SUN";
          workDays++;
          const key = `${s.id}|${d.iso}`;
          const rec = stuRegMap.get(key);
          const scanTime = pickEarliest(stuScanMap.get(key), rec?.checkInTime);
          const res = evaluateScan(
            scanTime,
            rec?.status,
            stuLeaveSet.has(key),
            stuMedSet.has(key),
            tilawatStuPresentUntil,
            tilawatStuLateUntil,
          );
          if (res.bucket === "P") pCount++;
          else if (res.bucket === "L") lCount++;
          else if (res.bucket === "LV") lvCount++;
          else aCount++;
          return res.code;
        });
        const pct = workDays > 0 ? (pCount + lCount) / workDays : 0;
        return {
          name,
          its: s.its || s.studentId || "",
          gradeSec,
          dayVals,
          workDays,
          pCount,
          lCount,
          aCount,
          lvCount,
          pct,
        };
      })
      .sort((a, b) => b.pct - a.pct || a.name.localeCompare(b.name));

    const firstDayCol = 5;
    const lastDayCol = 4 + days.length;
    const workCol = lastDayCol + 1;
    const pCol = workCol + 1;
    const lCol = pCol + 1;
    const aCol = lCol + 1;
    const lvCol = aCol + 1;
    const pctCol = lvCol + 1;

    let maxNameLen = 20;

    computed.forEach((item, idx) => {
      maxNameLen = Math.max(maxNameLen, item.name.length);
      const rowNum = 4 + idx;
      const row = ws.getRow(rowNum);
      row.getCell(1).value = idx + 1;
      row.getCell(1).alignment = { horizontal: "center", vertical: "middle" };
      row.getCell(1).border = THIN_BORDER;

      row.getCell(2).value = item.name;
      row.getCell(2).font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF0F172A" } };
      row.getCell(2).alignment = { horizontal: "left", vertical: "middle" };
      row.getCell(2).border = THIN_BORDER;

      row.getCell(3).value = item.its;
      row.getCell(3).alignment = { horizontal: "center", vertical: "middle" };
      row.getCell(3).border = THIN_BORDER;

      row.getCell(4).value = item.gradeSec;
      row.getCell(4).alignment = { horizontal: "center", vertical: "middle" };
      row.getCell(4).border = THIN_BORDER;

      item.dayVals.forEach((v, dIdx) => {
        const cell = row.getCell(firstDayCol + dIdx);
        cell.value = v;
        styleCellByCode(cell, v);
      });

      const dayRange = `${colLetter(firstDayCol)}${rowNum}:${colLetter(lastDayCol)}${rowNum}`;
      row.getCell(workCol).value = item.workDays;
      row.getCell(pCol).value = { formula: `COUNTIF(${dayRange},"P*")`, result: item.pCount };
      row.getCell(lCol).value = { formula: `COUNTIF(${dayRange},"L *")`, result: item.lCount };
      row.getCell(aCol).value = { formula: `COUNTIF(${dayRange},"A*")`, result: item.aCount };
      row.getCell(lvCol).value = {
        formula: `COUNTIF(${dayRange},"LV")+COUNTIF(${dayRange},"MED")`,
        result: item.lvCount,
      };
      row.getCell(pctCol).value = {
        formula: `IF(${colLetter(workCol)}${rowNum}>0,(${colLetter(pCol)}${rowNum}+${colLetter(lCol)}${rowNum})/${colLetter(workCol)}${rowNum},0)`,
        result: item.pct,
      };
      [workCol, pCol, lCol, aCol, lvCol].forEach((c) => {
        row.getCell(c).alignment = { horizontal: "center", vertical: "middle" };
        row.getCell(c).font = { name: "Calibri", size: 10, bold: true };
        row.getCell(c).border = THIN_BORDER;
      });
      stylePctCell(row.getCell(pctCol), item.pct);
      row.height = 21;
    });

    ws.getColumn(1).width = 6;
    ws.getColumn(2).width = Math.max(44, maxNameLen + 5);
    ws.getColumn(3).width = 16;
    ws.getColumn(4).width = 14;
    for (let i = firstDayCol; i <= lastDayCol; i++) ws.getColumn(i).width = 12;
    for (let i = workCol; i <= pctCol; i++) ws.getColumn(i).width = 13;

    ws.autoFilter = {
      from: { row: 3, column: 1 },
      to: { row: 3 + computed.length, column: headers.length },
    };
    addDynamicRules(ws, firstDayCol, lastDayCol, 4, 3 + computed.length, pctCol);
  }

  let talabatCount = 0;
  let facultyCount = 0;
  let filename = "";

  if (options.eventType === "elearning") {
    const eLearnTeachers = teachers.filter((t) => eLearnTeacherIds.has(t.id));
    facultyCount = eLearnTeachers.length;
    buildFacultySheet(
      "Faculty",
      `Darse Burhani — E-Learning Attendance Report (1 ${monthShort} ${year} – ${daysInMonth} ${monthShort} ${year}) — Faculty`,
      eLearnTeachers,
      eLearnFacPresentUntil,
      eLearnFacLateUntil,
    );
    filename = `${monthLong}_${year}_E-Learning_Attendance.xlsx`;
  } else {
    talabatCount = students.length;
    const tilawatTeachers = teachers.filter((t) => tilawatTeacherIds.has(t.id));
    facultyCount = tilawatTeachers.length;
    buildStudentSheet(
      "Talabat",
      `Darse Burhani — Tilawat al Dua Attendance Report (1 ${monthShort} ${year} – ${daysInMonth} ${monthShort} ${year}) — Talabat`,
    );
    buildFacultySheet(
      "Faculty",
      `Darse Burhani — Tilawat al Dua Attendance Report (1 ${monthShort} ${year} – ${daysInMonth} ${monthShort} ${year}) — Faculty`,
      tilawatTeachers,
      tilawatFacPresentUntil,
      tilawatFacLateUntil,
    );
    filename = `${monthLong}_${year}_Tilawat_al_Dua_Attendance.xlsx`;
  }

  const rawBuffer = await wb.xlsx.writeBuffer();
  return {
    filename,
    buffer: Buffer.from(rawBuffer as ArrayBuffer),
    talabatCount,
    facultyCount,
  };
}
