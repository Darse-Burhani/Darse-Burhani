import fs from "fs";
import path from "path";
import {
  HIJRI_MONTHS,
  gregorianToJulianDay,
  julianDayToHijri,
  type FatimiEvent,
} from "./fatimi-calendar";

export type IcsEventType = FatimiEvent["type"];

export interface IcsCalendarEvent {
  id: string;
  title: string;
  type: IcsEventType;
  description?: string;
  amalUrl?: string;
  gregorianDate: string; // YYYY-MM-DD
  hijriYear: number;
  hijriMonth: number;
  hijriDay: number;
  hijriMonthName: string;
  hijriFormatted: string;
}

export interface IcsDayEntry {
  gregorianDate: string; // YYYY-MM-DD
  gregorian: { year: number; month: number; day: number };
  dayOfWeek: number; // 0 = Sun .. 6 = Sat
  hijri: {
    year: number;
    month: number;
    day: number;
    monthName: string;
    monthNameAr: string;
    monthNameShort: string;
    label: string; // e.g. "4th Rajab ul Asabb"
  };
  events: IcsCalendarEvent[];
}

interface RawVEvent {
  dtstart: string;
  summary: string;
  description?: string;
  location?: string;
  uid?: string;
}

const ICS_MONTH_PREFIXES: Array<{ month: number; prefix: string }> = [
  { month: 1, prefix: "moharram ul haraam" },
  { month: 2, prefix: "safar ul muzaffar" },
  { month: 3, prefix: "rabi ul awwal" },
  { month: 4, prefix: "rabi ul aakhir" },
  { month: 5, prefix: "jumad ul ula" },
  { month: 6, prefix: "jumad ul ukhra" },
  { month: 7, prefix: "rajab ul asabb" },
  { month: 8, prefix: "shaban ul kareem" },
  { month: 9, prefix: "ramadan ul mo'azzam" },
  { month: 10, prefix: "shawwal ul mukarram" },
  { month: 11, prefix: "zilqadat il haraam" },
  { month: 12, prefix: "zilhijjat il haraam" },
];

function resolveIcsPath(): string | null {
  const candidates = [
    path.resolve(process.cwd(), "src/data/fatimi-calendar.ics"),
    path.resolve(process.cwd(), "server/src/data/fatimi-calendar.ics"),
    path.resolve(__dirname, "../data/fatimi-calendar.ics"),
    path.resolve(__dirname, "../../src/data/fatimi-calendar.ics"),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function unescapeIcs(val?: string): string | undefined {
  if (!val) return undefined;
  return val
    .replace(/\\n/gi, "\n")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\")
    .trim();
}

function classifyEventType(summary: string, description?: string): IcsEventType {
  const hay = `${summary} ${description || ""}`.toLowerCase();
  if (/\b(milad|wiladat)\b/.test(hay)) return "milad";
  if (/\b(eid|navo waras|ghadir|mubahala)\b/.test(hay)) return "eid";
  if (/\b(ashara|ashura|chehlum|shahadat|wafat|zarbat|qatal)\b/.test(hay)) return "commemoration";
  if (/\b(urus|urs|naseemu)\b/.test(hay)) return "urs";
  if (/\b(rozu|ayyamul beez|ayyam-ul-beez|arafah|dasko|shehrullah)\b/.test(hay)) return "fast";
  return "observance";
}

function parseHijriDateSummary(summary: string): {
  day: number;
  month: number;
  suffix?: string;
} | null {
  const m = summary.trim().match(/^(\d{1,2})(?:st|nd|rd|th)\s+(.+)$/i);
  if (!m) return null;
  const day = parseInt(m[1], 10);
  const rest = m[2].trim();
  const restLower = rest.toLowerCase();

  for (const item of ICS_MONTH_PREFIXES) {
    if (restLower.startsWith(item.prefix)) {
      const trailing = rest.slice(item.prefix.length).replace(/^[\s\-–:]+/, "").trim();
      return {
        day,
        month: item.month,
        suffix: trailing || undefined,
      };
    }
  }
  return null;
}

function computeHijriYear(gYear: number, gMonth: number, gDay: number, icsMonth: number): number {
  const jd = gregorianToJulianDay(gYear, gMonth, gDay);
  const tabular = julianDayToHijri(jd);
  if (tabular.month === 12 && icsMonth === 1) return tabular.year + 1;
  if (tabular.month === 1 && icsMonth === 12) return tabular.year - 1;
  return tabular.year;
}

interface IcsIndex {
  daysByGregorian: Map<string, IcsDayEntry>;
  daysByHijriMonth: Map<string, IcsDayEntry[]>;
  daysByGregorianMonth: Map<string, IcsDayEntry[]>;
  allEvents: IcsCalendarEvent[];
  minDate: string;
  maxDate: string;
}

let cachedIndex: IcsIndex | null = null;

function buildIcsIndex(): IcsIndex | null {
  const icsPath = resolveIcsPath();
  if (!icsPath) return null;

  const raw = fs.readFileSync(icsPath, "utf8");
  // Unfold RFC 5545 folded lines
  const unfolded = raw.replace(/\r?\n[ \t]/g, "");
  const blocks = unfolded.split("BEGIN:VEVENT").slice(1);

  const groupedByDate = new Map<string, RawVEvent[]>();

  for (const block of blocks) {
    const endIdx = block.indexOf("END:VEVENT");
    const body = endIdx >= 0 ? block.slice(0, endIdx) : block;
    const lines = body.split(/\r?\n/);

    let dtstart = "";
    let summary = "";
    let description: string | undefined;
    let location: string | undefined;
    let uid: string | undefined;

    for (const line of lines) {
      if (!line) continue;
      if (line.startsWith("DTSTART")) {
        const m = line.match(/:(\d{8})/);
        if (m) dtstart = `${m[1].slice(0, 4)}-${m[1].slice(4, 6)}-${m[1].slice(6, 8)}`;
      } else if (line.startsWith("SUMMARY:")) {
        summary = unescapeIcs(line.slice(8)) || "";
      } else if (line.startsWith("DESCRIPTION:")) {
        description = unescapeIcs(line.slice(12));
      } else if (line.startsWith("LOCATION:")) {
        location = unescapeIcs(line.slice(9));
      } else if (line.startsWith("UID:")) {
        uid = line.slice(4).trim();
      }
    }

    if (!dtstart || !summary) continue;
    const list = groupedByDate.get(dtstart) || [];
    list.push({ dtstart, summary, description, location, uid });
    groupedByDate.set(dtstart, list);
  }

  const daysByGregorian = new Map<string, IcsDayEntry>();
  const daysByHijriMonth = new Map<string, IcsDayEntry[]>();
  const daysByGregorianMonth = new Map<string, IcsDayEntry[]>();
  const allEvents: IcsCalendarEvent[] = [];

  const sortedDates = Array.from(groupedByDate.keys()).sort();
  const minDate = sortedDates[0] || "";
  const maxDate = sortedDates[sortedDates.length - 1] || "";

  for (const dateStr of sortedDates) {
    const rawEvents = groupedByDate.get(dateStr)!;
    const gYear = parseInt(dateStr.slice(0, 4), 10);
    const gMonth = parseInt(dateStr.slice(5, 7), 10);
    const gDay = parseInt(dateStr.slice(8, 10), 10);
    const gDateObj = new Date(Date.UTC(gYear, gMonth - 1, gDay));
    const dayOfWeek = gDateObj.getUTCDay();

    let hijriDay = 0;
    let hijriMonth = 0;
    let hijriLabel = "";
    let dateLevelDesc: string | undefined;
    let dateLevelLoc: string | undefined;
    const suffixEvents: Array<{ title: string; description?: string; amalUrl?: string }> = [];
    const standaloneEvents: RawVEvent[] = [];

    for (const ev of rawEvents) {
      const parsed = parseHijriDateSummary(ev.summary);
      if (parsed) {
        hijriDay = parsed.day;
        hijriMonth = parsed.month;
        hijriLabel = ev.summary.replace(/\s+/g, " ").trim();
        if (ev.description) dateLevelDesc = ev.description;
        if (ev.location) dateLevelLoc = ev.location;
        if (parsed.suffix) {
          suffixEvents.push({
            title: parsed.suffix,
            description: ev.description,
            amalUrl: ev.location,
          });
        }
      } else {
        standaloneEvents.push(ev);
      }
    }

    // Fallback to tabular Hijri if a date only had standalone events
    const tabular = julianDayToHijri(gregorianToJulianDay(gYear, gMonth, gDay));
    if (!hijriDay || !hijriMonth) {
      hijriDay = tabular.day;
      hijriMonth = tabular.month;
    }

    const hijriYear = computeHijriYear(gYear, gMonth, gDay, hijriMonth);
    const monthMeta = HIJRI_MONTHS[hijriMonth - 1] || HIJRI_MONTHS[0];
    const formattedHijri = `${hijriDay} ${monthMeta.en} ${hijriYear}H`;

    const dayEvents: IcsCalendarEvent[] = [];
    const seenTitles = new Set<string>();

    const pushEvent = (
      idSuffix: string,
      title: string,
      description?: string,
      amalUrl?: string,
    ) => {
      const cleanTitle = title.replace(/\s+/g, " ").trim();
      const key = cleanTitle.toLowerCase();
      if (!cleanTitle || seenTitles.has(key)) return;
      seenTitles.add(key);

      const evObj: IcsCalendarEvent = {
        id: `${dateStr}:${idSuffix}`,
        title: cleanTitle,
        type: classifyEventType(cleanTitle, description),
        description,
        amalUrl,
        gregorianDate: dateStr,
        hijriYear,
        hijriMonth,
        hijriDay,
        hijriMonthName: monthMeta.en,
        hijriFormatted: formattedHijri,
      };
      dayEvents.push(evObj);
      allEvents.push(evObj);
    };

    standaloneEvents.forEach((ev, idx) => {
      pushEvent(`s${idx}`, ev.summary, ev.description || dateLevelDesc, ev.location || dateLevelLoc);
    });

    suffixEvents.forEach((ev, idx) => {
      // Avoid duplicating if standalone event already covers the suffix (e.g. Washeq)
      const lowerSuffix = ev.title.toLowerCase();
      const alreadyCovered = dayEvents.some((d) =>
        d.title.toLowerCase().includes(lowerSuffix) || lowerSuffix.includes(d.title.toLowerCase())
      );
      if (!alreadyCovered) {
        pushEvent(`x${idx}`, ev.title, ev.description, ev.amalUrl);
      }
    });

    // If the Hijri date entry had amal details (DESCRIPTION / LOCATION) without a standalone event, surface it
    if (dayEvents.length === 0 && (dateLevelDesc || dateLevelLoc)) {
      pushEvent("amal", dateLevelDesc || hijriLabel, dateLevelDesc, dateLevelLoc);
    }

    const entry: IcsDayEntry = {
      gregorianDate: dateStr,
      gregorian: { year: gYear, month: gMonth, day: gDay },
      dayOfWeek,
      hijri: {
        year: hijriYear,
        month: hijriMonth,
        day: hijriDay,
        monthName: monthMeta.en,
        monthNameAr: monthMeta.ar,
        monthNameShort: monthMeta.short,
        label: hijriLabel || `${hijriDay} ${monthMeta.short}`,
      },
      events: dayEvents,
    };

    daysByGregorian.set(dateStr, entry);

    const hKey = `${hijriYear}-${hijriMonth}`;
    const hList = daysByHijriMonth.get(hKey) || [];
    hList.push(entry);
    daysByHijriMonth.set(hKey, hList);

    const gKey = `${gYear}-${gMonth}`;
    const gList = daysByGregorianMonth.get(gKey) || [];
    gList.push(entry);
    daysByGregorianMonth.set(gKey, gList);
  }

  return {
    daysByGregorian,
    daysByHijriMonth,
    daysByGregorianMonth,
    allEvents,
    minDate,
    maxDate,
  };
}

export function getIcsIndex(): IcsIndex | null {
  if (!cachedIndex) {
    cachedIndex = buildIcsIndex();
  }
  return cachedIndex;
}

export function getTodayISTString(): string {
  // Format current date in Asia/Kolkata
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === "year")?.value || "2026";
  const m = parts.find((p) => p.type === "month")?.value || "01";
  const d = parts.find((p) => p.type === "day")?.value || "01";
  return `${y}-${m}-${d}`;
}

export function getIcsToday(): IcsDayEntry | null {
  const index = getIcsIndex();
  if (!index) return null;
  const todayStr = getTodayISTString();
  return index.daysByGregorian.get(todayStr) || null;
}

export function getIcsUpcomingEvents(limit = 12, fromDate?: string): Array<IcsCalendarEvent & { daysUntil: number }> {
  const index = getIcsIndex();
  if (!index) return [];
  const startStr = fromDate || getTodayISTString();
  const startMs = Date.parse(`${startStr}T00:00:00Z`);

  const results: Array<IcsCalendarEvent & { daysUntil: number }> = [];
  for (const ev of index.allEvents) {
    if (ev.gregorianDate < startStr) continue;
    const evMs = Date.parse(`${ev.gregorianDate}T00:00:00Z`);
    const daysUntil = Math.round((evMs - startMs) / 86400000);
    results.push({ ...ev, daysUntil });
    if (results.length >= limit) break;
  }
  return results;
}

export function searchIcsEvents(
  query: string,
  type?: string,
  limit = 50,
): IcsCalendarEvent[] {
  const index = getIcsIndex();
  if (!index) return [];
  const q = query.trim().toLowerCase();
  const matches: IcsCalendarEvent[] = [];

  for (const ev of index.allEvents) {
    if (type && type !== "all" && ev.type !== type) continue;
    if (q) {
      const hay = `${ev.title} ${ev.description || ""} ${ev.hijriFormatted} ${ev.hijriMonthName}`.toLowerCase();
      if (!hay.includes(q)) continue;
    }
    matches.push(ev);
    if (matches.length >= limit) break;
  }
  return matches;
}
