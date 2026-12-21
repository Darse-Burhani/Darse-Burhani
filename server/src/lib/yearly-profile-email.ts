export interface RemarksReminderEmailParams {
  facultyName: string;
  departmentLabel: string;
  completedDepartmentLabel?: string;
  deadlineText?: string;
  portalUrl?: string;
  logoUrl?: string;
  pendingCount?: number;
  totalCount?: number;
  sectionNote?: string;
}

export const TAB_DEPARTMENT_LABELS: Record<string, string> = {
  masool: "Masool (Darajah 4 Incharge)",
  tahfeez: "Tahfeez",
  taleem: "Taleem",
  tadeeb: "Tadeeb",
  tanzeem: "Tanzeem",
  sports: "Sports & Physical",
  maktabat: "Maktabat (Library)",
  skills: "Tadreeb al fanni",
  otherExams: "External Board Exams",
  ratings: "Behaviour & Discipline Ratings",
};

function escapeHtml(str: string): string {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildRemarksReminderEmailHtml(params: RemarksReminderEmailParams): string {
  const facultyName = escapeHtml(params.facultyName || "Faculty Member");
  const departmentLabel = escapeHtml(params.departmentLabel || "Tadreeb al fanni");
  const deadlineText = escapeHtml(params.deadlineText || "8 December");
  const rawUrl = (
    params.portalUrl ||
    process.env.PUBLIC_APP_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.APP_URL ||
    "https://www.darseburhani-galiakot.org"
  ).replace(/\/+$/, "");
  const baseUrl =
    rawUrl.includes("localhost") || rawUrl.includes("127.0.0.1")
      ? "https://www.darseburhani-galiakot.org"
      : rawUrl;
  const loginUrl = `${baseUrl}/login`;
  const targetPortalUrl = `${baseUrl}/teacher/talabat-profiles`;
  const logoSrc = params.logoUrl || `${baseUrl}/logo.png`;
  const pendingLine =
    typeof params.pendingCount === "number" && typeof params.totalCount === "number" && params.totalCount > 0
      ? `<div style="margin-top:8px;font-size:12px;color:#92400e;font-weight:700;">Pending Profiles in Your Department: ${params.pendingCount} of ${params.totalCount} Darajah 4 Talabat</div>`
      : "";
  const sectionLine = params.sectionNote
    ? `<div style="margin-top:6px;font-size:12px;color:#78350f;font-weight:600;">Assigned Section: ${escapeHtml(params.sectionNote)}</div>`
    : "";
  const completedLine = params.completedDepartmentLabel
    ? `<div style="margin-top:8px;padding:6px 10px;border-radius:8px;background-color:#ecfdf5;border:1px solid #a7f3d0;font-size:11.5px;color:#065f46;font-weight:700;">✓ Already Completed (no action needed): ${escapeHtml(params.completedDepartmentLabel)}</div>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Darajah 4 Yearly Profile Remarks — ${departmentLabel}</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f1ea;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1e293b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f1ea;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="620" cellspacing="0" cellpadding="0" style="max-width:620px;width:100%;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2ddd2;box-shadow:0 8px 24px rgba(15,23,42,0.06);">
          <!-- Header with Darse Burhani Logo -->
          <tr>
            <td align="center" style="background:linear-gradient(135deg,#1c1c1c 0%,#0d0d0d 100%);padding:26px 28px;text-align:center;border-bottom:4px solid #f59e0b;">
              <img src="${logoSrc}" alt="Darse Burhani Logo" width="78" height="78" style="display:block;margin:0 auto 12px auto;border-radius:14px;background:#ffffff;padding:6px;object-fit:contain;" />
              <div style="text-align:center;font-size:13px;letter-spacing:2.5px;text-transform:uppercase;color:#fbbf24;font-weight:800;">DARSE BURHANI</div>
              <h1 style="margin:6px 0 0 0;text-align:center;font-size:20px;line-height:1.3;color:#ffffff;font-weight:700;">Darajah 4 Yearly Profile Remarks</h1>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:28px 30px;">
              <p style="margin:0 0 14px 0;font-size:15px;font-weight:700;color:#221C12;">
                Salam ul jameel, <span style="color:#92400e;">${facultyName}</span>
              </p>

              <p style="margin:0 0 12px 0;font-size:14px;line-height:1.65;color:#334155;">
                You are requested to kindly share your remarks and observations regarding the students of <strong>Darajah 4</strong> from your respective departments.
              </p>
              <p style="margin:0 0 18px 0;font-size:14px;line-height:1.65;color:#334155;">
                Please provide brief feedback on their academic performance, participation, behaviour, strengths, and areas requiring improvement.
              </p>

              <!-- Department Card -->
              <div style="background-color:#faf7f0;border:1px solid #e6dcc5;border-left:4px solid #f59e0b;border-radius:10px;padding:14px 16px;margin-bottom:20px;">
                <div style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#78350f;font-weight:700;">Pending Department</div>
                <div style="margin-top:4px;font-size:16px;font-weight:800;color:#1c1c1c;">${departmentLabel}</div>
                ${sectionLine}
                ${pendingLine}
                ${completedLine}
              </div>

              <!-- Process: Faculty Portal Guide -->
              <div style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:18px 20px;margin-bottom:20px;">
                <div style="font-size:13px;font-weight:800;text-transform:uppercase;letter-spacing:0.6px;color:#1c1c1c;margin-bottom:12px;">
                  Process — Faculty Portal Guide Steps
                </div>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="font-size:13.5px;line-height:1.6;color:#334155;">
                  <tr>
                    <td valign="top" width="26" style="padding-bottom:8px;font-weight:700;color:#92400e;">1.</td>
                    <td style="padding-bottom:8px;">Sign in to the Faculty Portal at <a href="${loginUrl}" style="color:#1c1c1c;font-weight:600;text-decoration:underline;">${loginUrl}</a> using your institutional account.</td>
                  </tr>
                  <tr>
                    <td valign="top" width="26" style="padding-bottom:8px;font-weight:700;color:#92400e;">2.</td>
                    <td style="padding-bottom:8px;">From the left navigation menu, open <strong>Yearly Profile (1447 H)</strong>.</td>
                  </tr>
                  <tr>
                    <td valign="top" width="26" style="padding-bottom:8px;font-weight:700;color:#92400e;">3.</td>
                    <td style="padding-bottom:8px;">Select a Darajah 4 student (you may use the <strong>Section</strong> filter or <strong>Pending Only</strong> toggle to view students awaiting your remarks) and open your assigned <strong>${departmentLabel}</strong> tab.</td>
                  </tr>
                  <tr>
                    <td valign="top" width="26" style="padding-bottom:8px;font-weight:700;color:#92400e;">4.</td>
                    <td style="padding-bottom:8px;">Add your remarks and observations in the remarks section (both English and Arabic / Lisan al-Dawat in Al-Kanz font are supported).</td>
                  </tr>
                  <tr>
                    <td valign="top" width="26" style="font-weight:700;color:#92400e;">5.</td>
                    <td>Click <strong>Save Tab</strong> or <strong>Save &amp; Next Student &rarr;</strong> to save and proceed to the next student.</td>
                  </tr>
                </table>
              </div>

              <p style="margin:0 0 12px 0;font-size:14px;line-height:1.6;color:#334155;">
                This will help us complete and update the students' profiles.
              </p>

              <!-- Deadline Banner -->
              <div style="background-color:#fef2f2;border:1px solid #fecaca;border-radius:10px;padding:12px 16px;margin-bottom:22px;text-align:center;">
                <span style="font-size:14px;font-weight:700;color:#991b1b;">
                  Kindly ensure that the remarks are added before ${deadlineText}
                </span>
              </div>

              <!-- CTA Button -->
              <div style="text-align:center;margin:8px 0 4px 0;">
                <a href="${targetPortalUrl}" style="display:inline-block;background:linear-gradient(135deg,#1c1c1c 0%,#0d0d0d 100%);color:#fbbf24;text-decoration:none;font-size:14px;font-weight:700;padding:12px 28px;border-radius:10px;border:1px solid #f59e0b;">
                  Open Yearly Profile Portal &rarr;
                </a>
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export interface TalabatReminderEmailParams {
  studentName: string;
  its: string;
  section?: string | null;
  missingItems: string[];
  deadlineText?: string;
  portalUrl?: string;
  logoUrl?: string;
}

export function buildTalabatProfileReminderEmailHtml(params: TalabatReminderEmailParams): string {
  const studentName = escapeHtml(params.studentName || "Talib");
  const its = escapeHtml(params.its || "—");
  const section = escapeHtml(params.section || "Darajah 4");
  const deadlineText = escapeHtml(params.deadlineText || "8 December");
  const rawUrl = (
    params.portalUrl ||
    process.env.PUBLIC_APP_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.APP_URL ||
    "https://www.darseburhani-galiakot.org"
  ).replace(/\/+$/, "");
  const baseUrl =
    rawUrl.includes("localhost") || rawUrl.includes("127.0.0.1")
      ? "https://www.darseburhani-galiakot.org"
      : rawUrl;
  const targetPortalUrl = `${baseUrl}/talabat/profile-1447`;
  const logoSrc = params.logoUrl || `${baseUrl}/logo.png`;
  const missingListHtml = (params.missingItems || [])
    .map(
      (item) =>
        `<li style="margin-bottom:6px;color:#78350f;font-weight:600;">${escapeHtml(item)}</li>`
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Action Required: Complete Yearly Profile (1447 H) — ${studentName}</title>
</head>
<body style="margin:0;padding:0;background-color:#faf7f0;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#221c12;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#faf7f0;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="620" cellspacing="0" cellpadding="0" style="max-width:620px;width:100%;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e6dcc5;box-shadow:0 8px 24px rgba(34,28,18,0.06);">
          <tr>
            <td align="center" style="background:linear-gradient(135deg,#18181b 0%,#221c12 100%);padding:26px 28px;text-align:center;border-bottom:4px solid #f3b833;">
              <img src="${logoSrc}" alt="Darse Burhani Logo" width="72" height="72" style="display:block;margin:0 auto 12px auto;border-radius:14px;background:#ffffff;padding:6px;object-fit:contain;" />
              <div style="text-align:center;font-size:12px;letter-spacing:2.5px;text-transform:uppercase;color:#f3b833;font-weight:800;">DARSE BURHANI</div>
              <h1 style="margin:6px 0 0 0;text-align:center;font-size:20px;line-height:1.3;color:#ffffff;font-weight:700;">Yearly Profile (1447 H) — Action Required</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 30px;">
              <p style="margin:0 0 12px 0;font-size:15px;font-weight:700;color:#221c12;">
                Salam ul jameel, <span style="color:#92400e;">${studentName}</span>
              </p>
              <p style="margin:0 0 16px 0;font-size:14px;line-height:1.65;color:#4a4033;">
                Your Darajah 4 Yearly Profile (1447 H) is currently incomplete. Please log in to the Talabat Portal and complete the pending items listed below so your official institutional dossier can be finalized.
              </p>

              <div style="background-color:#faf7f0;border:1px solid #e6dcc5;border-left:4px solid #c59b27;border-radius:10px;padding:14px 16px;margin-bottom:18px;">
                <div style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#6b5f4b;font-weight:700;">Student Record</div>
                <div style="margin-top:4px;font-size:15px;font-weight:800;color:#221c12;">${studentName} &bull; ITS ${its}</div>
                <div style="margin-top:2px;font-size:12px;color:#6b5f4b;">Darajah 4 (${section})</div>
              </div>

              <div style="background-color:#fffbeb;border:1px solid #fde68a;border-radius:12px;padding:16px 18px;margin-bottom:20px;">
                <div style="font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:0.6px;color:#92400e;margin-bottom:10px;">
                  Pending Items to Complete
                </div>
                <ul style="margin:0;padding-left:18px;font-size:13.5px;line-height:1.6;">
                  ${missingListHtml || '<li style="color:#78350f;font-weight:600;">Complete and submit Yearly Profile form</li>'}
                </ul>
              </div>

              <div style="background-color:#fef2f2;border:1px solid #fecaca;border-radius:10px;padding:12px 16px;margin-bottom:22px;text-align:center;">
                <span style="font-size:13.5px;font-weight:700;color:#991b1b;">
                  Kindly complete and submit your profile before ${deadlineText}
                </span>
              </div>

              <div style="text-align:center;margin:8px 0 4px 0;">
                <a href="${targetPortalUrl}" style="display:inline-block;background:linear-gradient(135deg,#18181b 0%,#221c12 100%);color:#f3b833;text-decoration:none;font-size:14px;font-weight:700;padding:12px 28px;border-radius:10px;border:1px solid #c59b27;">
                  Complete Yearly Profile &rarr;
                </a>
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
