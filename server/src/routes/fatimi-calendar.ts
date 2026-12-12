import { Router } from "express";
import { cache } from "../lib/cache";
import { getMonth, getToday, getYearMiqaats } from "../lib/aajnodin-calendar";
import type { AajNoDinToday } from "../lib/aajnodin-calendar";
import {
  getTodayHijri,
  getHijriMonthInfo,
  getEventsForMonth,
  getUpcomingEvents,
  getTodayEvent,
  getYearEvents,
  formatHijriDate,
  hijriToJulianDay,
  julianDayToHijri,
  gregorianToJulianDay,
  HIJRI_MONTHS,
} from "../lib/fatimi-calendar";
import {
  getIcsIndex,
  getIcsToday,
  getIcsUpcomingEvents,
  getTodayISTString,
  searchIcsEvents,
} from "../lib/ics-calendar";

const router = Router();

function monthsPayload() {
  return HIJRI_MONTHS.map((m, i) => ({ index: i + 1, ...m }));
}

function monthNavigation(year: number, month: number) {
  return {
    prev: month === 1
      ? { year: year - 1, month: 12 }
      : { year, month: month - 1 },
    next: month === 12
      ? { year: year + 1, month: 1 }
      : { year, month: month + 1 },
  };
}

/**
 * Upcoming miqaats (next ~10) computed from the authoritative AajNoDin year
 * events, measured in exact Hijri days from today.
 */
async function buildUpcoming(year: number, todayInfo: AajNoDinToday) {
  const todayJd = hijriToJulianDay(todayInfo.year, todayInfo.month, todayInfo.day);
  const yearEvents = (await Promise.all([
    getYearMiqaats(year),
    getYearMiqaats(year + 1),
  ])).flat();

  const upcoming: {
    date: ReturnType<typeof formatHijriDate>;
    event: (typeof yearEvents)[number];
    daysUntil: number;
  }[] = [];

  for (const event of yearEvents) {
    let jd = hijriToJulianDay(year, event.month, event.day);
    if (jd < todayJd) jd = hijriToJulianDay(year + 1, event.month, event.day);
    const daysUntil = jd - todayJd;
    if (daysUntil < 0) continue;
    const hijri = julianDayToHijri(jd);
    upcoming.push({
      date: formatHijriDate(hijri.year, hijri.month, hijri.day),
      event,
      daysUntil,
    });
  }

  return upcoming.sort((a, b) => a.daysUntil - b.daysUntil).slice(0, 10);
}

/**
 * Primary path — build the calendar from the bundled Fatemi Dawat ICS if available.
 */
function buildFromIcsHijri(hy: number, hm: number) {
  const index = getIcsIndex();
  const icsToday = getIcsToday();
  if (!index || !icsToday) return null;

  const year = hy > 0 ? hy : icsToday.hijri.year;
  const month = hm > 0 ? hm : icsToday.hijri.month;
  const entries = index.daysByHijriMonth.get(`${year}-${month}`);
  if (!entries || entries.length === 0) return null;

  const sorted = [...entries].sort((a, b) => a.hijri.day - b.hijri.day);
  const monthMeta = HIJRI_MONTHS[month - 1] || HIJRI_MONTHS[0];
  const todayStr = getTodayISTString();

  const calendarDays = sorted.map((d) => ({
    day: d.hijri.day,
    gregorian: d.gregorian,
    gregorianDate: d.gregorianDate,
    isToday: d.gregorianDate === todayStr,
    dayOfWeek: d.dayOfWeek,
    hijriLabel: d.hijri.label,
    events: d.events.map((e) => ({
      id: e.id,
      month,
      day: d.hijri.day,
      name: e.title,
      type: e.type,
      description: e.description,
      amalUrl: e.amalUrl,
    })),
  }));

  const upcoming = getIcsUpcomingEvents(12).map((u) => ({
    date: formatHijriDate(u.hijriYear, u.hijriMonth, u.hijriDay),
    gregorianDate: u.gregorianDate,
    event: {
      id: u.id,
      month: u.hijriMonth,
      day: u.hijriDay,
      name: u.title,
      type: u.type,
      description: u.description,
      amalUrl: u.amalUrl,
    },
    daysUntil: u.daysUntil,
  }));

  const yearEvents = index.allEvents
    .filter((e) => e.hijriYear === year)
    .map((e) => ({
      id: e.id,
      month: e.hijriMonth,
      day: e.hijriDay,
      name: e.title,
      type: e.type,
      description: e.description,
      amalUrl: e.amalUrl,
      gregorianDate: e.gregorianDate,
    }));

  const first = sorted[0];
  const last = sorted[sorted.length - 1];

  return {
    source: "ics",
    today: {
      gregorianDate: icsToday.gregorianDate,
      hijri: {
        year: icsToday.hijri.year,
        month: icsToday.hijri.month,
        day: icsToday.hijri.day,
        monthName: icsToday.hijri.monthName,
        monthNameAr: icsToday.hijri.monthNameAr,
        monthNameShort: icsToday.hijri.monthNameShort,
        label: icsToday.hijri.label,
      },
      events: icsToday.events,
      event: icsToday.events[0]
        ? {
            month: icsToday.hijri.month,
            day: icsToday.hijri.day,
            name: icsToday.events[0].title,
            type: icsToday.events[0].type,
            description: icsToday.events[0].description,
            amalUrl: icsToday.events[0].amalUrl,
          }
        : null,
    },
    month: {
      year,
      month,
      monthName: monthMeta.en,
      monthNameAr: monthMeta.ar,
      monthNameShort: monthMeta.short,
      days: sorted.length,
      startDay: first.dayOfWeek,
      calendarDays,
      gregorianStart: first.gregorian,
      gregorianEnd: last.gregorian,
    },
    upcoming,
    yearEvents,
    navigation: monthNavigation(year, month),
    months: monthsPayload(),
  };
}

/**
 * Fallback path — build the calendar from the authoritative AajNoDin API.
 */
async function buildFromAajNoDin(hy: number, hm: number) {
  const todayInfo = await getToday();

  const year = hy > 0 ? hy : todayInfo.year;
  const month = hm > 0 ? hm : todayInfo.month;

  const [monthData, currentMonth] = await Promise.all([
    getMonth(year, month),
    getMonth(todayInfo.year, todayInfo.month),
  ]);

  const todayEvent =
    currentMonth.miqaats.find((m) => m.day === todayInfo.day) || null;

  const calendarDays = monthData.days.map((d) => ({
    day: d.hijriDay,
    gregorian: d.gregorian,
    isToday:
      d.hijriDay === todayInfo.day &&
      month === todayInfo.month &&
      year === todayInfo.year,
    events: monthData.miqaats
      .filter((m) => m.day === d.hijriDay)
      .map((m) => ({
        month: m.month,
        day: m.day,
        name: m.name,
        nameAr: m.nameAr,
        type: m.type,
        description: m.description,
      })),
    dayOfWeek: d.dayOfWeek,
  }));

  const [upcoming, yearEvents] = await Promise.all([
    buildUpcoming(year, todayInfo),
    getYearMiqaats(year),
  ]);

  return {
    today: {
      hijri: {
        year: todayInfo.year,
        month: todayInfo.month,
        day: todayInfo.day,
        monthName: todayInfo.monthName,
        monthNameAr: todayInfo.monthNameAr,
        monthNameShort: todayInfo.monthNameShort,
        dayOfWeek: todayInfo.dayOfWeek,
        dayOfWeekAr: todayInfo.dayOfWeekAr,
      },
      event: todayEvent,
    },
    month: {
      year: monthData.year,
      month: monthData.month,
      monthName: monthData.monthName,
      monthNameAr: monthData.monthNameAr,
      days: monthData.days.length,
      startDay: monthData.startDay,
      calendarDays,
      gregorianStart: monthData.gregorianStart,
      gregorianEnd: monthData.gregorianEnd,
    },
    upcoming,
    yearEvents,
    navigation: monthNavigation(year, month),
    months: monthsPayload(),
  };
}

/**
 * Fallback path — local tabular calendar when AajNoDin is unreachable.
 */
function buildTabular(hy: number, hm: number) {
  const today = getTodayHijri();
  const todayEvent = getTodayEvent();

  const year = hy > 0 ? hy : today.year;
  const month = hm > 0 ? hm : today.month;

  const monthInfo = getHijriMonthInfo(year, month);
  const monthEvents = getEventsForMonth(month);

  const calendarDays: {
    day: number;
    gregorian: { year: number; month: number; day: number };
    isToday: boolean;
    events: (typeof monthEvents)[0]["event"][];
    dayOfWeek: number;
  }[] = [];

  for (let d = 1; d <= monthInfo.days; d++) {
    const gregDate = new Date(
      monthInfo.gregorianStart.year,
      monthInfo.gregorianStart.month - 1,
      monthInfo.gregorianStart.day + (d - 1),
    );

    calendarDays.push({
      day: d,
      gregorian: {
        year: gregDate.getFullYear(),
        month: gregDate.getMonth() + 1,
        day: gregDate.getDate(),
      },
      isToday: d === today.day && month === today.month && year === today.year,
      events: monthEvents.filter((e) => e.day === d).map((e) => e.event),
      dayOfWeek: gregDate.getDay(),
    });
  }

  return {
    today: { hijri: today, event: todayEvent },
    month: {
      ...monthInfo,
      calendarDays,
    },
    upcoming: getUpcomingEvents(10),
    yearEvents: getYearEvents(year),
    navigation: monthNavigation(year, month),
    months: monthsPayload(),
  };
}

router.get("/", async (req, res) => {
  try {
    const hy = parseInt((req.query.hy as string) || "0");
    const hm = parseInt((req.query.hm as string) || "0");
    const forceSync = req.query.sync === "1" || req.query.refresh === "1";

    if (forceSync) {
      cache.invalidateTag("fatimi-calendar");
      cache.invalidateTag("aajnodin");
    }

    const data = await cache.getOrSet(
      `fatimi-calendar:hy${hy}:hm${hm}`,
      async () => {
        const icsData = buildFromIcsHijri(hy, hm);
        if (icsData) return icsData;

        try {
          return await buildFromAajNoDin(hy, hm);
        } catch (err) {
          console.error("AajNoDin unavailable, using tabular fallback:", err);
          return buildTabular(hy, hm);
        }
      },
      { ttl: 3600_000, tags: ["fatimi-calendar"] }, // Cache for 1 hour — calendar data doesn't change
    );

    return res.json({ success: true, data });
  } catch (error) {
    console.error("Fatimi calendar error:", error);
    return res.status(500).json({
      success: false,
      error: "Failed to fetch Fatimi calendar",
    });
  }
});

/**
 * GET /api/fatimi-calendar/gregorian?year=2026&month=12
 * Returns a Gregorian month grid enriched with Fatemi Dawat Hijri dates & events.
 */
router.get("/gregorian", async (req, res) => {
  try {
    const todayStr = getTodayISTString();
    const defaultYear = parseInt(todayStr.slice(0, 4), 10);
    const defaultMonth = parseInt(todayStr.slice(5, 7), 10);

    const gYear = parseInt((req.query.year as string) || "", 10) || defaultYear;
    const gMonthRaw = parseInt((req.query.month as string) || "", 10) || defaultMonth;
    const gMonth = Math.min(12, Math.max(1, gMonthRaw));

    const index = getIcsIndex();
    const icsToday = getIcsToday();
    const daysInMonth = new Date(Date.UTC(gYear, gMonth, 0)).getUTCDate();
    const startDayOfWeek = new Date(Date.UTC(gYear, gMonth - 1, 1)).getUTCDay();

    const days = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${String(gYear).padStart(4, "0")}-${String(gMonth).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const icsEntry = index?.daysByGregorian.get(dateStr);

      if (icsEntry) {
        days.push({
          gregorianDate: dateStr,
          gregorianDay: d,
          dayOfWeek: icsEntry.dayOfWeek,
          isToday: dateStr === todayStr,
          hijri: icsEntry.hijri,
          events: icsEntry.events,
        });
      } else {
        const jd = gregorianToJulianDay(gYear, gMonth, d);
        const h = julianDayToHijri(jd);
        const meta = HIJRI_MONTHS[h.month - 1] || HIJRI_MONTHS[0];
        const tabEvents = getEventsForMonth(h.month)
          .filter((item) => item.day === h.day)
          .map((item, i) => ({
            id: `${dateStr}:tab${i}`,
            title: item.event.name,
            type: item.event.type,
            description: item.event.description,
            gregorianDate: dateStr,
            hijriYear: h.year,
            hijriMonth: h.month,
            hijriDay: h.day,
            hijriMonthName: meta.en,
            hijriFormatted: `${h.day} ${meta.en} ${h.year}H`,
          }));

        days.push({
          gregorianDate: dateStr,
          gregorianDay: d,
          dayOfWeek: new Date(Date.UTC(gYear, gMonth - 1, d)).getUTCDay(),
          isToday: dateStr === todayStr,
          hijri: {
            year: h.year,
            month: h.month,
            day: h.day,
            monthName: meta.en,
            monthNameAr: meta.ar,
            monthNameShort: meta.short,
            label: `${h.day} ${meta.short}`,
          },
          events: tabEvents,
        });
      }
    }

    const hijriSpan = Array.from(
      new Set(days.map((d) => `${d.hijri.monthNameShort} ${d.hijri.year}H`)),
    ).join(" – ");

    const upcoming = getIcsUpcomingEvents(10);

    return res.json({
      success: true,
      data: {
        year: gYear,
        month: gMonth,
        monthLabel: new Date(Date.UTC(gYear, gMonth - 1, 1)).toLocaleString("en-US", {
          month: "long",
          year: "numeric",
          timeZone: "UTC",
        }),
        hijriSpan,
        daysInMonth,
        startDayOfWeek,
        days,
        today: icsToday
          ? {
              gregorianDate: icsToday.gregorianDate,
              hijri: icsToday.hijri,
              events: icsToday.events,
            }
          : {
              gregorianDate: todayStr,
              hijri: getTodayHijri(),
              events: [],
            },
        upcoming,
        bounds: index ? { minDate: index.minDate, maxDate: index.maxDate } : null,
      },
    });
  } catch (error) {
    console.error("Fatimi Gregorian calendar error:", error);
    return res.status(500).json({
      success: false,
      error: "Failed to load Gregorian Fatimi calendar",
    });
  }
});

/**
 * GET /api/fatimi-calendar/events?q=&type=&limit=50
 * Searches Fatemi Dawat Hijri Calendar events.
 */
router.get("/events", (req, res) => {
  try {
    const q = String(req.query.q || "");
    const type = String(req.query.type || "all");
    const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || "50"), 10) || 50));
    const events = searchIcsEvents(q, type, limit);
    return res.json({ success: true, data: { events } });
  } catch (error) {
    console.error("Fatimi calendar search error:", error);
    return res.status(500).json({
      success: false,
      error: "Failed to search Fatimi calendar events",
    });
  }
});

router.all("/sync", async (req, res) => {
  try {
    cache.invalidateTag("fatimi-calendar");
    cache.invalidateTag("aajnodin");
    let data;
    try {
      data = await buildFromAajNoDin(0, 0);
    } catch (err) {
      console.warn("Live AajNoDin fetch failed during sync, using calibrated Fatimi calendar:", err);
      data = buildTabular(0, 0);
    }
    return res.json({
      success: true,
      message: "Hijri calendar synchronized successfully",
      data,
    });
  } catch (error: any) {
    return res.status(500).json({
      success: false,
      error: error?.message || "Failed to sync Fatimi calendar",
    });
  }
});

export default router;
