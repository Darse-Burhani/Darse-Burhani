import express from "express";
import cookieParser from "cookie-parser";
import compression from "compression";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "node:url";
import { buildSampleTilawatPdf } from "./lib/tilawat-sample-pdf";
import { loginHandler, sessionHandler, logoutHandler, changePasswordHandler, verify2FaHandler, profileLookupHandler, forgotPasswordHandler, resetPasswordHandler, getSessionUser } from "./auth";
import { getProfilePermissions } from "./lib/profile-permissions";
import { getPersistentUpload } from "./lib/persistent-uploads";
import { cache } from "./lib/cache";
import { normalizeCanonicalPageId, toAssignedPageIds, TEACHER_AVAILABLE_PAGES } from "./routes/admin/portal-assignments";

import pointsRoutes from "./routes/points";
import attendanceRoutes from "./routes/attendance";
import notificationsRoutes from "./routes/notifications";
import uploadRoutes from "./routes/upload";
import fatimiCalendarRoutes from "./routes/fatimi-calendar";
import biometricRoutes from "./routes/biometric";
import hikvisionRoutes from "./routes/hikvision";
import membersRoutes from "./routes/members";
import publicLibraryTvRoutes from "./routes/public/library-tv";
import procurementRoutes from "./routes/procurement";
import healthRoutes from "./lib/health";
import devAccessRoutes from "./routes/dev-access";
import tilawatDuaRoutes from "./routes/tilawat-dua";
import imtehanRoutes from "./routes/imtehan";

// ── Admin routes ──
import adminClassesRoutes from "./routes/admin/classes";
import adminUsersRoutes from "./routes/admin/users";
import adminTimetableRoutes from "./routes/admin/timetable";
import adminPointRulesRoutes from "./routes/admin/point-rules";
import adminNotificationsRoutes from "./routes/admin/notifications";
import adminStatsRoutes from "./routes/admin/stats";
import adminStudentsRoutes from "./routes/admin/students";
import adminParentsRoutes from "./routes/admin/parents";
import adminParentStudentLinksRoutes from "./routes/admin/parent-student-links";
import adminPortalAssignmentsRoutes from "./routes/admin/portal-assignments";
import adminTakhteetRoutes from "./routes/admin/takhteet";
import adminMonitoringRoutes from "./routes/admin/monitoring";
import adminActivityRoutes from "./routes/admin/activity";
import adminLibraryRoutes from "./routes/admin/library";
import adminLibraryOverviewRoutes from "./routes/admin/library/overview";
import adminAnalyticsRoutes from "./routes/admin/analytics";
import adminLibraryStudentsRoutes from "./routes/admin/library/students";
import adminLibraryShelvesRoutes from "./routes/admin/library/shelves";
import adminLibraryReturnRoutes from "./routes/admin/library/return";
import adminLibraryOverdueRoutes from "./routes/admin/library/overdue";
import adminLibrarySendRemindersRoutes from "./routes/admin/library/overdue/send-reminders";
import adminLibraryHistoryRoutes from "./routes/admin/library/history";
import adminLibraryExportRoutes from "./routes/admin/library/export";
import adminLibraryCheckoutRoutes from "./routes/admin/library/checkout";
import adminLibraryBulkRoutes from "./routes/admin/library/bulk";
import adminLibraryAuditorRoutes from "./routes/admin/library/auditor";
import adminLibraryStackingRecordsRoutes from "./routes/admin/library/stacking-records";
import adminLibraryAttendanceRoutes from "./routes/admin/library/attendance";
import adminAttendanceEmailsRoutes from "./routes/admin/attendance-emails";
import adminAttendanceScheduleRoutes from "./routes/admin/attendance-schedule";
import adminProfilePermissionsRoutes from "./routes/admin/profile-permissions";
import adminTrackingRoutes from "./routes/admin/tracking";
import adminSecurityRoutes from "./routes/admin/security";
import adminLeaveRoutes from "./routes/admin/leave";
import adminAttendanceRegistryRoutes from "./routes/admin/attendance-registry";
import adminAttendanceLogsRoutes from "./routes/admin/attendance-logs";
import adminWarasMubarakRoutes from "./routes/admin/waras-mubarak";
import adminWhatsAppRoutes from "./routes/admin/whatsapp";
import adminMailflareRoutes from "./routes/admin/mailflare";
import adminGrievancesRoutes from "./routes/admin/grievances";
import publicMailflareInboundRoutes from "./routes/public/mailflare-inbound";
import manualAttendanceRoutes from "./routes/manual-attendance";
import medicalRoutes from "./routes/medical";
import {
  securityHeadersMiddleware,
  corsGuardMiddleware,
  csrfGuardMiddleware,
  sanitizeInputsMiddleware,
  requestTimeoutMiddleware,
  globalApiRateLimiter,
  createRateLimiter,
} from "./lib/security";
import { webApplicationFirewallMiddleware } from "./lib/waf";

// ── Teacher routes ──
import teacherStudentsRoutes from "./routes/teacher/students";
import teacherPortfolioRoutes from "./routes/teacher/portfolio";
import teacherDashboardRoutes from "./routes/teacher/dashboard";
import teacherClassesRoutes from "./routes/teacher/classes";
import teacherJustificationsRoutes from "./routes/teacher/justifications";
import teacherTakhteetRoutes from "./routes/teacher/takhteet";
import teacherProfileRoutes from "./routes/teacher/profile";
import teacherLeaveRoutes from "./routes/teacher/leave";
import teacherTimetableRoutes from "./routes/teacher/timetable";
import teacherMyAttendanceRoutes from "./routes/teacher/my-attendance";

// ── Talabat (Student) routes ──
import talabatSkillTreeRoutes from "./routes/talabat/skill-tree";
import talabatBadgesRoutes from "./routes/talabat/badges";
import talabatProfileRoutes from "./routes/talabat/profile";
import talabatAttendanceRoutes from "./routes/talabat/attendance";
import talabatScansRoutes from "./routes/talabat/scans";
import talabatLibraryRoutes from "./routes/talabat/library";
import talabatDashboardRoutes from "./routes/talabat/dashboard";
import talabatLeaveRoutes from "./routes/talabat/leave";
import talabatProfile1447Routes from "./routes/talabat-profile";
import talabatTimetableRoutes from "./routes/talabat/timetable";
import talabatSupportRoutes from "./routes/talabat/support";
import assignmentsRoutes from "./routes/assignments";
import hobbiesRoutes from "./routes/hobbies";
import skillsRoutes from "./routes/skills";

// ── Parent routes ──
import parentDashboardRoutes from "./routes/parent/dashboard";
import parentActivityRoutes from "./routes/parent/activity";
import parentProfileRoutes from "./routes/parent/profile";
import parentLeaveRoutes from "./routes/parent/leave";
import parentTimetableRoutes from "./routes/parent/timetable";
import parentLibraryRoutes from "./routes/parent/library";
import parentSupportRoutes from "./routes/parent/support";

import prisma from "./lib/prisma";
import {
  repoRoot,
  uploadsDir,
  tilawatUploadsDir,
  clientPublicDir,
  clientPublicUploadsDir,
  clientDistDir,
  clientDistUploadsDir,
} from "./lib/paths";

async function findFirstExistingFile(candidates: string[]): Promise<string | null> {
  for (const candidatePath of candidates) {
    try {
      const stat = await fs.promises.stat(candidatePath);
      if (stat.isFile()) {
        return candidatePath;
      }
    } catch {
      // Ignore missing/inaccessible candidate path
    }
  }
  return null;
}

export function createApp() {
  const app = express();

  // Dynamic Multi-Tier Reverse Proxy Trust Configuration
  // Supports AWS ALB, Cloudflare, Nginx, Caddy, GCP, Render, Vercel, or custom hop counts
  const trustProxyEnv = process.env.TRUST_PROXY;
  if (trustProxyEnv === "true") {
    app.set("trust proxy", true);
  } else if (trustProxyEnv === "false") {
    app.set("trust proxy", false);
  } else if (trustProxyEnv && !isNaN(Number(trustProxyEnv))) {
    app.set("trust proxy", Number(trustProxyEnv));
  } else if (trustProxyEnv) {
    app.set("trust proxy", trustProxyEnv);
  } else {
    // Default: Trust first-hop upstream load balancer (AWS ALB / Nginx / Cloudflare)
    app.set("trust proxy", 1);
  }

  app.disable("x-powered-by");

  // 0. Zero-Overhead Load Balancer Health & Liveness Probes
  // Fast 200 OK text/plain responses for AWS ALB, Nginx, K8s, GCP with zero parser overhead
  app.get(["/healthz", "/livez", "/ping"], (_req, res) => {
    res.status(200).type("text/plain").send("OK");
  });

  // Live App Version endpoint (memoized 30s to avoid sync disk I/O per request)
  let cachedVersionPayload: { version: string; buildId: string | null; expiresAt: number } | null = null;
  app.get("/api/version", (_req, res) => {
    const now = Date.now();
    if (!cachedVersionPayload || now > cachedVersionPayload.expiresAt) {
      let version = "1.7.0";
      let buildId: string | null = null;
      try {
        const versionFile = path.join(repoRoot, "VERSION");
        if (fs.existsSync(versionFile)) {
          version = fs.readFileSync(versionFile, "utf8").trim() || version;
        }
        const distVersionFile = path.join(repoRoot, "client", "dist", "version.json");
        if (fs.existsSync(distVersionFile)) {
          const parsed = JSON.parse(fs.readFileSync(distVersionFile, "utf8"));
          if (parsed?.version) version = String(parsed.version);
          if (parsed?.buildId) buildId = String(parsed.buildId);
        }
      } catch {}
      cachedVersionPayload = { version, buildId, expiresAt: now + 30_000 };
    }
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    return res.json({ success: true, version: cachedVersionPayload.version, buildId: cachedVersionPayload.buildId });
  });

  // Fast readiness check on root level
  app.get("/readyz", async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.status(200).json({
        status: "ready",
        pid: process.pid,
        uptimeSeconds: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
      });
    } catch (err: any) {
      res.status(503).json({
        status: "degraded",
        pid: process.pid,
        error: err?.message || "database unavailable",
        timestamp: new Date().toISOString(),
      });
    }
  });

  // Load Balancer Diagnostic Telemetry
  app.get("/lb-status", (_req, res) => {
    res.status(200).json({
      status: "healthy",
      pid: process.pid,
      uptimeSeconds: Math.floor(process.uptime()),
      memoryMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
      keepAliveTimeoutMs: 65000,
      headersTimeoutMs: 66000,
      timestamp: new Date().toISOString(),
    });
  });

  // 1. Performance Compression Middleware (Fast gzip level 1 to conserve micro-vCPU cycles)
  app.use(
    compression({
      level: 1,
      threshold: 1024, // compress responses > 1KB
      filter: (req, res) => {
        if (req.headers["x-no-compression"]) return false;
        const accept = req.headers.accept || "";
        if (accept.includes("text/event-stream")) return false;
        if (
          req.path.includes("/events/stream") ||
          req.path.includes("/stream") ||
          req.path.includes("/sse") ||
          req.path.includes("/events")
        ) {
          return false;
        }
        return compression.filter(req, res);
      },
    }),
  );

  // 2. Request Parsers with guarded limits
  app.use(express.json({ limit: "10mb" }));
  app.use(express.urlencoded({ extended: true, limit: "10mb" }));
  app.use(express.text({ type: ["message/rfc822", "text/*"], limit: "25mb" }));
  app.use(cookieParser());

  // 3. Strict CORS Policy Guard
  app.use(corsGuardMiddleware);

  // 4. Security Headers & Defense in Depth
  app.use(securityHeadersMiddleware);

  // 5. Next-Gen Web Application Firewall (WAF) Engine
  app.use(webApplicationFirewallMiddleware());

  // 6. CSRF & Cross-Origin Guard
  app.use(csrfGuardMiddleware);

  // 7. Input Sanitization (Blocks prototype pollution, null bytes, script tags)
  app.use(sanitizeInputsMiddleware);

  // 5. Static uploads with aggressive browser caching & stale-while-revalidate
  const uploadStaticOptions = {
    etag: true,
    maxAge: "30d",
    setHeaders: (res: express.Response) => {
      res.setHeader("Cache-Control", "public, max-age=2592000, stale-while-revalidate=86400");
    },
  };

  const tilawatPdfStaticOptions = {
    etag: true,
    maxAge: "30d",
    setHeaders: (res: express.Response, filePath: string) => {
      res.setHeader("Cache-Control", "public, max-age=2592000, stale-while-revalidate=86400");
      if (filePath.toLowerCase().endsWith(".pdf")) {
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", "inline");
      }
    },
  };

  // Dedicated routes for Tilawat Dua PDF serving with guaranteed inline application/pdf headers
  app.use("/uploads/tilawat-dua", express.static(tilawatUploadsDir, tilawatPdfStaticOptions));
  app.use("/uploads/tilawat-dua", express.static(path.join(clientPublicUploadsDir, "tilawat-dua"), tilawatPdfStaticOptions));
  app.use("/uploads/tilawat-dua", express.static(path.join(clientDistUploadsDir, "tilawat-dua"), tilawatPdfStaticOptions));
  app.use("/uploads/tilawat-dua", express.static(path.join(repoRoot, "public", "uploads", "tilawat-dua"), tilawatPdfStaticOptions));
  app.use("/uploads/tilawat-dua", express.static(path.join(process.cwd(), "public", "uploads", "tilawat-dua"), tilawatPdfStaticOptions));

  // General uploads
  app.use("/uploads", express.static(uploadsDir, uploadStaticOptions));
  app.use("/uploads", express.static(path.join(uploadsDir, "parents"), uploadStaticOptions));
  app.use("/uploads", express.static(path.join(uploadsDir, "talabat"), uploadStaticOptions));
  app.use("/uploads", express.static(path.join(uploadsDir, "Talabat"), uploadStaticOptions));
  app.use("/uploads", express.static(path.join(uploadsDir, "teachers"), uploadStaticOptions));
  app.use("/uploads", express.static(path.join(uploadsDir, "Teachers"), uploadStaticOptions));
  app.use("/uploads", express.static(clientPublicUploadsDir, uploadStaticOptions));
  app.use("/uploads", express.static(clientDistUploadsDir, uploadStaticOptions));
  app.use("/uploads", express.static(path.join(repoRoot, "public", "uploads"), uploadStaticOptions));
  app.use("/uploads", express.static(path.join(process.cwd(), "public", "uploads"), uploadStaticOptions));

  // Fallback for /uploads/*: High-speed static lookup across local upload paths + Supabase Postgres
  app.get("/uploads/*", async (req, res, next) => {
    const rawSubpath = (req.params as any)[0];
    if (!rawSubpath) return next();

    // 1. Direct candidate paths on local disk
    const baseSearchDirs = [
      uploadsDir,
      path.join(repoRoot, "public", "uploads"),
      path.join(process.cwd(), "public", "uploads"),
      clientPublicUploadsDir,
      clientDistUploadsDir,
    ];

    // Variations of subpath: raw, lowercase, capitalized
    const variations = new Set<string>([rawSubpath]);
    const slashIdx = rawSubpath.indexOf("/");
    if (slashIdx > 0) {
      const topDir = rawSubpath.substring(0, slashIdx);
      const remainder = rawSubpath.substring(slashIdx + 1);
      variations.add(`${topDir.toLowerCase()}/${remainder}`);
      variations.add(`${topDir.charAt(0).toUpperCase() + topDir.slice(1).toLowerCase()}/${remainder}`);
    } else {
      // If flat file name like "30116072.jpg", check inside subfolders
      for (const sub of ["talabat", "Talabat", "teachers", "Teachers", "parents"]) {
        variations.add(`${sub}/${rawSubpath}`);
      }
    }

    const candidatePaths: string[] = [];
    for (const bDir of baseSearchDirs) {
      for (const vPath of variations) {
        candidatePaths.push(path.join(bDir, vPath));
      }
    }

    const foundLocalPath = await findFirstExistingFile(candidatePaths);
    if (foundLocalPath) {
      return res.sendFile(foundLocalPath, uploadStaticOptions);
    }

    // 2. Fallback to Supabase Postgres persistent upload storage
    try {
      const baseFilename = path.basename(rawSubpath);
      const persisted = await getPersistentUpload(baseFilename);
      if (persisted) {
        res.setHeader("Content-Type", persisted.mimeType);
        res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        return res.send(persisted.data);
      }
    } catch (err) {
      console.warn("[uploads] Persistent lookup error:", err);
    }

    // Return 404 immediately for missing image files — no circular remote calls, no loops
    if (/\.(jpe?g|png|webp|gif|svg|avif)$/i.test(rawSubpath)) {
      res.setHeader("Cache-Control", "no-cache");
      return res.status(404).send("Image not found");
    }

    next();
  });

  // Serve cmaps and standard_fonts for PDF.js directly from public/dist
  app.use("/cmaps", express.static(path.join(clientPublicDir, "cmaps")));
  app.use("/cmaps", express.static(path.join(clientDistDir, "cmaps")));
  app.use("/standard_fonts", express.static(path.join(clientPublicDir, "standard_fonts")));
  app.use("/standard_fonts", express.static(path.join(clientDistDir, "standard_fonts")));

  // Resilient fallback handler for /uploads/tilawat-dua/:filename to stream PDF directly
  app.get("/uploads/tilawat-dua/:filename", async (req, res, next) => {
    const rawFilename = path.basename(req.params.filename);
    const decodedFilename = decodeURIComponent(rawFilename);
    const candidates = [
      path.join(tilawatUploadsDir, decodedFilename),
      path.join(tilawatUploadsDir, rawFilename),
      path.join(clientPublicUploadsDir, "tilawat-dua", decodedFilename),
      path.join(clientPublicUploadsDir, "tilawat-dua", rawFilename),
      path.join(clientDistUploadsDir, "tilawat-dua", decodedFilename),
      path.join(clientDistUploadsDir, "tilawat-dua", rawFilename),
      path.join(repoRoot, "public", "uploads", "tilawat-dua", decodedFilename),
      path.join(repoRoot, "public", "uploads", "tilawat-dua", rawFilename),
      path.join(process.cwd(), "public", "uploads", "tilawat-dua", decodedFilename),
      path.join(process.cwd(), "public", "uploads", "tilawat-dua", rawFilename),
    ];
    const foundCandidate = await findFirstExistingFile(candidates);
    if (foundCandidate) {
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", "inline");
      res.setHeader("Cache-Control", "public, max-age=2592000, stale-while-revalidate=86400");
      return res.sendFile(path.resolve(foundCandidate), (err) => {
        if (err && !res.headersSent) {
          next(err);
        }
      });
    }

    // If default sample PDF is requested but not found on disk, dynamically generate and deliver it
    if (decodedFilename === "tilawat_daily_sample.pdf" || rawFilename === "tilawat_daily_sample.pdf") {
      const sampleBuffer = buildSampleTilawatPdf();
      try {
        fs.mkdirSync(tilawatUploadsDir, { recursive: true });
        fs.writeFileSync(path.join(tilawatUploadsDir, "tilawat_daily_sample.pdf"), sampleBuffer);
      } catch { }
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", "inline");
      res.setHeader("Cache-Control", "public, max-age=2592000, stale-while-revalidate=86400");
      return res.send(sampleBuffer);
    }

    next();
  });

  // 6. Health & Load Balancer Readiness Probe (exempt from rate limits)
  app.use("/api/health", healthRoutes);

  // Exempt auth session verification from rate limiter so client mounting / polling never gets blocked
  app.get("/api/auth/session", sessionHandler);

  // Single-round-trip startup bootstrap: returns portal module locks + teacher page assignments
  app.get("/api/auth/bootstrap", async (req, res) => {
    try {
      const user = getSessionUser(req);
      const permissions = getProfilePermissions();
      if (!user) {
        return res.json({ success: true, data: { modules: permissions.modules, assignedPages: [], explicitPages: [], canManageTimetable: false } });
      }
      const role = String(user.role || "").toUpperCase();
      if (role !== "TEACHER") {
        return res.json({
          success: true,
          data: {
            modules: permissions.modules,
            assignedPages: role === "ADMIN" ? TEACHER_AVAILABLE_PAGES.map((p) => p.id) : [],
            explicitPages: [],
            canManageTimetable: role === "ADMIN",
          },
        });
      }
      const data = await cache.getOrSet(
        `auth:bootstrap:${user.id}`,
        async () => {
          const tp = await prisma.teacherProfile.findFirst({
            where: { OR: [{ userId: user.id }, { id: user.id }] },
            include: { portalAssignments: { where: { isActive: true } } },
          });
          const rawTypes = (tp?.portalAssignments || []).map((a: any) => a.portalType);
          const isAll = rawTypes.some((t: string) => ["ALL", "*", "PAGE:portal-assignments", "portal-assignments", "PORTAL-ASSIGNMENTS"].includes(t));
          const explicitPages = Array.from(new Set(rawTypes.flatMap((t: string) => normalizeCanonicalPageId(t))));
          const assignedPages = isAll
            ? TEACHER_AVAILABLE_PAGES.map((p) => p.id)
            : rawTypes.length > 0
            ? toAssignedPageIds(rawTypes)
            : ["dashboard", "profile", "my-attendance", "tilawat-dua"];
          const canManageTimetable = isAll || explicitPages.includes("timetable") || explicitPages.includes("badal") || explicitPages.includes("timetable-manage");
          return { modules: permissions.modules, assignedPages, explicitPages, canManageTimetable };
        },
        { ttl: 30_000, tags: ["permissions"] }
      );
      return res.json({ success: true, data });
    } catch (err) {
      const permissions = getProfilePermissions();
      return res.json({ success: true, data: { modules: permissions.modules, assignedPages: [], explicitPages: [], canManageTimetable: false } });
    }
  });

  // 7. Lightweight API latency telemetry (logs slow routes >= 300ms for targeted optimization)
  app.use("/api", (req, res, next) => {
    const startNs = process.hrtime.bigint();
    res.on("finish", () => {
      const durationMs = Number(process.hrtime.bigint() - startNs) / 1_000_000;
      if (durationMs >= 300 && !req.originalUrl.includes("/events/stream")) {
        console.warn(`[perf:slow] ${req.method} ${req.originalUrl} ${res.statusCode} ${Math.round(durationMs)}ms`);
      }
    });
    next();
  });

  // 8. Request Timeout Guard on API routes (30 seconds)
  //    Hardware scan polling legitimately talks to LAN terminals (serial device
  //    pulls), so it is exempted from the global budget and guarded by its own,
  //    longer budget below instead of returning a premature 504.
  app.use(
    "/api",
    requestTimeoutMiddleware(30000, {
      exemptPaths: [
        "/api/admin/attendance-logs/poll-now",
        "/api/admin/attendance-logs/poll-month",
        "/api/biometric/pull-range",
      ],
    })
  );
  // Full-day / full-month pulls process hundreds of scans — give them a real budget.
  app.use("/api/admin/attendance-logs/poll-now", requestTimeoutMiddleware(300_000));
  app.use("/api/biometric/pull-range", requestTimeoutMiddleware(300_000));

  // 8. Global API Rate Limiter for load smoothing
  app.use("/api", globalApiRateLimiter);

  // ── Auth with rate limiting (20 attempts per minute) ──
  const authLimiter = createRateLimiter(60000, 20, "auth_login", { isAuthLockout: true, burstMultiplier: 1.5 });
  const passwordLimiter = createRateLimiter(60000, 10, "auth_password", { isAuthLockout: true, burstMultiplier: 1.2 });
  const lookupLimiter = createRateLimiter(60000, 30, "auth_lookup", { burstMultiplier: 2.0 });
  // Admin APIs: 600 req/min baseline with 2.0x burst (role multiplier scales this up to 6,000 req/min for admins, never stutters)
  const adminLimiter = createRateLimiter(60000, 600, "admin_api", { burstMultiplier: 2.0 });
  const uploadLimiter = createRateLimiter(60000, 180, "upload_api", { burstMultiplier: 1.5 });

  app.post("/api/auth/login", authLimiter, loginHandler);
  app.post("/api/auth/verify-2fa", authLimiter, verify2FaHandler);
  app.post("/api/auth/logout", logoutHandler);
  app.post("/api/auth/change-password", passwordLimiter, changePasswordHandler);
  app.post("/api/auth/forgot-password", passwordLimiter, forgotPasswordHandler);
  app.post("/api/auth/reset-password", passwordLimiter, resetPasswordHandler);
  app.post("/api/auth/profile-lookup", lookupLimiter, profileLookupHandler);

  // Protect all admin APIs with dedicated rate limiter
  app.use("/api/admin", adminLimiter);
  app.use("/api/upload", uploadLimiter);

  // ── Top-level routes ──
  app.use("/api/dev-access", devAccessRoutes);
  app.use("/api/points", pointsRoutes);
  app.use("/api/attendance/manual", manualAttendanceRoutes);
  app.use("/api/admin/attendance/manual", manualAttendanceRoutes);
  app.use("/api/admin/attendance/schedule", adminAttendanceScheduleRoutes);
  app.use("/api/attendance/schedule", adminAttendanceScheduleRoutes);
  app.use("/api/admin/attendance/email-reports", adminAttendanceEmailsRoutes);
  app.use("/api/attendance/email-reports", adminAttendanceEmailsRoutes);
  app.use("/api/attendance", attendanceRoutes);
  app.use("/api/notifications", notificationsRoutes);
  app.use("/api/upload", uploadRoutes);
  app.use("/api/fatimi-calendar", fatimiCalendarRoutes);
  app.use("/api/biometric", biometricRoutes);
  app.use("/api/medical", medicalRoutes);
  app.use("/api/attendance/medical", medicalRoutes);

  // Hikvision HTTP Event Listening & Webhook Gateway
  app.use("/api/hikvision", hikvisionRoutes);
  app.use("/api/events", hikvisionRoutes);

  // Fingerprint enrollment relayed from the local USB-reader bridge.
  app.use("/api/members", membersRoutes);
  app.use("/api/public/library-tv", publicLibraryTvRoutes);
  app.use("/api/procurement", procurementRoutes);
  app.use("/api/tilawat-dua", tilawatDuaRoutes);
  app.use("/api/admin/tilawat-dua", tilawatDuaRoutes);
  app.use("/api/imtehan", imtehanRoutes);
  app.use("/api/admin/imtehan", imtehanRoutes);

  // ── Admin routes ──
  app.use("/api/admin/classes", adminClassesRoutes);
  app.use("/api/admin/users", adminUsersRoutes);
  app.use("/api/admin/timetable", adminTimetableRoutes);
  app.use("/api/admin/point-rules", adminPointRulesRoutes);
  app.use("/api/admin/notifications", adminNotificationsRoutes);
  app.use("/api/admin/stats", adminStatsRoutes);
  app.use("/api/admin/students", adminStudentsRoutes);
  app.use("/api/admin/parents", adminParentsRoutes);
  app.use("/api/admin/parent-student-links", adminParentStudentLinksRoutes);
  app.use("/api/admin/profile-permissions", adminProfilePermissionsRoutes);
  app.use("/api/portal-permissions", adminProfilePermissionsRoutes);
  app.use("/api/admin/tracking", adminTrackingRoutes);
  app.use("/api/admin/portal-assignments", adminPortalAssignmentsRoutes);
  app.use("/api/admin/takhteet", adminTakhteetRoutes);
  app.use("/api/admin/monitoring", adminMonitoringRoutes);
  app.use("/api/admin/activity", adminActivityRoutes);
  app.use("/api/admin/analytics", adminAnalyticsRoutes);
  app.use("/api/admin/library/overview", adminLibraryOverviewRoutes);
  app.use("/api/admin/library/students", adminLibraryStudentsRoutes);
  app.use("/api/admin/library/shelves", adminLibraryShelvesRoutes);
  app.use("/api/admin/library/return", adminLibraryReturnRoutes);
  app.use("/api/admin/library/overdue", adminLibraryOverdueRoutes);
  app.use("/api/admin/library/overdue/send-reminders", adminLibrarySendRemindersRoutes);
  app.use("/api/admin/library/history", adminLibraryHistoryRoutes);
  app.use("/api/admin/library/export", adminLibraryExportRoutes);
  app.use("/api/admin/library/checkout", adminLibraryCheckoutRoutes);
  app.use("/api/admin/library/bulk", adminLibraryBulkRoutes);
  app.use("/api/admin/library/auditor", adminLibraryAuditorRoutes);
  app.use("/api/admin/library/stacking-records", adminLibraryStackingRecordsRoutes);
  app.use("/api/admin/library/attendance", adminLibraryAttendanceRoutes);
  app.use("/api/admin/library", adminLibraryRoutes);
  app.use("/api/admin/security", adminSecurityRoutes);
  app.use("/api/admin/leave", adminLeaveRoutes);
  app.use("/api/admin/attendance-registry", adminAttendanceRegistryRoutes);
  app.use("/api/admin/attendance-logs", adminAttendanceLogsRoutes);
  app.use("/api/admin/waras-mubarak", adminWarasMubarakRoutes);
  app.use("/api/admin/whatsapp", adminWhatsAppRoutes);
  app.use("/api/admin/mailflare", adminMailflareRoutes);
  app.use("/api/admin/grievances", adminGrievancesRoutes);
  app.use("/api/public/mailflare", publicMailflareInboundRoutes);
  app.use("/api/inbound", publicMailflareInboundRoutes);

  // ── Teacher routes ──
  app.use("/api/teacher/students", teacherStudentsRoutes);
  app.use("/api/teacher/portfolio", teacherPortfolioRoutes);
  app.use("/api/teacher/dashboard", teacherDashboardRoutes);
  app.use("/api/teacher/classes", teacherClassesRoutes);
  app.use("/api/teacher/attendance/justifications", teacherJustificationsRoutes);
  app.use("/api/teacher/takhteet", teacherTakhteetRoutes);
  app.use("/api/teacher/profile", teacherProfileRoutes);
  app.use("/api/teacher/leave", teacherLeaveRoutes);
  app.use("/api/teacher/timetable", teacherTimetableRoutes);
  app.use("/api/teacher/my-attendance", teacherMyAttendanceRoutes);

  // ── Talabat (Student) routes ──
  app.use("/api/talabat-profile", talabatProfile1447Routes);
  app.use("/api/talabat/skill-tree", talabatSkillTreeRoutes);
  app.use("/api/talabat/badges", talabatBadgesRoutes);
  app.use("/api/talabat/profile", talabatProfileRoutes);
  app.use("/api/talabat/attendance", talabatAttendanceRoutes);
  app.use("/api/talabat/scans", talabatScansRoutes);
  app.use("/api/talabat/library", talabatLibraryRoutes);
  app.use("/api/talabat/dashboard", talabatDashboardRoutes);
  app.use("/api/talabat/leave", talabatLeaveRoutes);
  app.use("/api/talabat/timetable", talabatTimetableRoutes);
  app.use("/api/talabat/support", talabatSupportRoutes);
  app.use("/api/assignments", assignmentsRoutes);
  app.use("/api/hobbies", hobbiesRoutes);
  app.use("/api/skills", skillsRoutes);

  // ── Parent routes ──
  app.use("/api/parent/dashboard", parentDashboardRoutes);
  app.use("/api/parent/activity", parentActivityRoutes);
  app.use("/api/parent/profile", parentProfileRoutes);
  app.use("/api/parent/avatar", parentProfileRoutes);
  app.use("/api/parent/leave", parentLeaveRoutes);
  app.use("/api/parent/timetable", parentTimetableRoutes);
  app.use("/api/parent/library", parentLibraryRoutes);
  app.use("/api/parent/support", parentSupportRoutes);

  // ── Serve the built SPA (production) with immutable asset caching ──
  const clientDist = path.join(repoRoot, "client", "dist");
  app.use(
    express.static(clientDist, {
      etag: true,
      maxAge: "30d",
      setHeaders: (res, filePath) => {
        const base = path.basename(filePath);
        if (base === "sw.js" || base === "version.json" || base === "index.html") {
          res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
          return;
        }
        // Hashed JS/CSS in assets/ are immutable for 1 year
        if (filePath.includes(path.sep + "assets" + path.sep) || filePath.includes("/assets/")) {
          res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        } else if (/\.(jpg|jpeg|png|webp|svg|ico|webmanifest|woff2?|ttf|eot)$/i.test(filePath)) {
          // Static images, fonts, and icons cache for 30 days with revalidation
          res.setHeader("Cache-Control", "public, max-age=2592000, stale-while-revalidate=86400");
        } else {
          res.setHeader("Cache-Control", "public, max-age=86400, stale-while-revalidate=43200");
        }
      },
    }),
  );
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api/")) return next();
    if (req.path.startsWith("/uploads/")) {
      return res.status(404).json({ success: false, error: "Upload file not found" });
    }
    // Static assets (.js, .css, images, fonts) that do not exist in clientDist must return 404, NEVER index.html!
    // Returning index.html (text/html) causes strict MIME type module failures in browsers.
    if (
      req.path.startsWith("/assets/") ||
      /\.(js|mjs|cjs|css|map|wasm|png|jpg|jpeg|gif|svg|ico|woff2?|ttf|eot)$/i.test(req.path)
    ) {
      res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
      return res.status(404).type("text/plain").send("Resource not found");
    }
    res.setHeader("Cache-Control", "no-cache");
    res.sendFile(path.join(clientDist, "index.html"), (err) => {
      if (err) next();
    });
  });

  // ── 404 for API ──
  app.use("/api", (_req, res) => {
    res.status(404).json({ success: false, error: "API endpoint not found" });
  });

  // ── Hardened Centralized Error handler ──
  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error("[server] unhandled request error:", err);
    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        error: "Internal server error",
        message: err.message || "Internal server error",
      });
    }
  });

  return app;
}
