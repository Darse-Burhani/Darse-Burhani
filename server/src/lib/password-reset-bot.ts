import crypto from "node:crypto";
import prisma from "./prisma";
import { sendLeaveEmailDetailed, isDeliverableEmail } from "./email";

const RESET_TTL_MS = 15 * 60 * 1000; // 15 minutes
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const MAX_RESETS_PER_HOUR = 3;

const resetRateMap = new Map<string, number[]>();

function getResetSecret(): string {
  const secret = process.env.NEXTAUTH_SECRET || process.env.JWT_SECRET || "";
  if (!secret || secret.length < 16) {
    throw new Error("NEXTAUTH_SECRET / JWT_SECRET is not configured for password reset tokens");
  }
  return secret;
}

function passwordVersionFingerprint(passwordHash: string): string {
  return crypto.createHash("sha256").update(passwordHash).digest("hex").slice(0, 16);
}

/**
 * Creates a 15-minute, single-use HMAC-SHA256 password reset token bound to
 * both userId and the current passwordHash fingerprint (so changing the
 * password immediately invalidates all prior reset tokens).
 */
export function createPasswordResetToken(user: { id: string; passwordHash: string }): string {
  const payload = {
    uid: user.id,
    pv: passwordVersionFingerprint(user.passwordHash),
    exp: Date.now() + RESET_TTL_MS,
    nonce: crypto.randomBytes(8).toString("hex"),
  };
  const data = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", getResetSecret()).update(data).digest("base64url");
  return `${data}.${sig}`;
}

export function verifyPasswordResetToken(
  token: string
): { valid: true; uid: string; pv: string } | { valid: false; error: string } {
  try {
    const parts = String(token || "").trim().split(".");
    if (parts.length !== 2) return { valid: false, error: "Invalid reset link." };
    const [data, sig] = parts;
    const expectedSig = crypto.createHmac("sha256", getResetSecret()).update(data).digest("base64url");
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return { valid: false, error: "Invalid or tampered reset link." };
    }
    const payload = JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
    if (!payload?.uid || !payload?.pv || !payload?.exp) {
      return { valid: false, error: "Malformed reset link." };
    }
    if (Date.now() > Number(payload.exp)) {
      return { valid: false, error: "This reset link has expired (valid for 15 minutes). Please request a new one." };
    }
    return { valid: true, uid: String(payload.uid), pv: String(payload.pv) };
  } catch {
    return { valid: false, error: "Invalid reset link." };
  }
}

export function isPasswordVersionMatch(currentPasswordHash: string, tokenPv: string): boolean {
  return passwordVersionFingerprint(currentPasswordHash) === tokenPv;
}

function checkRateLimit(userId: string): boolean {
  const now = Date.now();
  const recent = (resetRateMap.get(userId) || []).filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
  if (recent.length >= MAX_RESETS_PER_HOUR) {
    resetRateMap.set(userId, recent);
    return false;
  }
  recent.push(now);
  resetRateMap.set(userId, recent);
  return true;
}

export function getPublicAppOrigin(): string {
  const raw =
    process.env.PUBLIC_APP_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "https://www.darseburhani-galiakot.org";
  const cleaned = raw.replace(/\/+$/, "");
  return cleaned.includes("localhost") ? "https://www.darseburhani-galiakot.org" : cleaned;
}

export function isPasswordResetEmailContent(subject: string, body: string): boolean {
  const combined = `${subject} ${body}`.toLowerCase();
  return /\b(reset\s*(my\s*)?password|forgot\s*(my\s*)?password|password\s*reset|new\s*password|login\s*password)\b/i.test(
    combined
  );
}

/**
 * Generates a 15-minute single-use reset link and emails it ONLY to the
 * verified deliverable email address(es) on file for the account.
 */
export async function dispatchSecurePasswordResetEmail(
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    passwordHash: string;
    role: string;
  },
  options?: { deliveryEmails?: string[]; origin?: string }
): Promise<{ sent: boolean; deliveredTo?: string[]; rateLimited?: boolean; error?: string }> {
  const candidates = (options?.deliveryEmails && options.deliveryEmails.length > 0
    ? options.deliveryEmails
    : [user.email]
  )
    .map((e) => String(e || "").trim().toLowerCase())
    .filter((e, idx, arr) => e && arr.indexOf(e) === idx && isDeliverableEmail(e));

  if (candidates.length === 0) {
    return { sent: false, error: "No deliverable email address is registered for this account." };
  }

  if (!checkRateLimit(user.id)) {
    return { sent: false, rateLimited: true, error: "Too many reset requests. Please wait an hour and try again." };
  }

  const origin =
    options?.origin && !options.origin.includes("localhost")
      ? options.origin.replace(/\/+$/, "")
      : getPublicAppOrigin();
  const token = createPasswordResetToken({ id: user.id, passwordHash: user.passwordHash });
  const resetUrl = `${origin}/reset-password?token=${encodeURIComponent(token)}`;
  const fullName = `${user.firstName || ""} ${user.lastName || ""}`.trim() || "Member";

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: auto; padding: 28px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 14px; color: #1e293b;">
      <h2 style="color: #0f172a; margin-top: 0; margin-bottom: 10px; font-size: 20px; border-bottom: 2px solid #f59e0b; padding-bottom: 10px;">
        Secure Password Reset — Darse Burhani
      </h2>
      <p style="font-size: 14px; margin-bottom: 12px; color: #334155;">Salaam-e-Jameel,</p>
      <p style="font-size: 15px; font-weight: bold; margin-bottom: 14px; color: #0f172a;">${fullName}</p>
      <p style="font-size: 14px; line-height: 1.6; margin-bottom: 18px; color: #334155;">
        We received a password reset request for your <strong>Darse Burhani (${user.role})</strong> account (<code>${user.email}</code>).
        For your security, passwords are never sent in plain text. Click the button below to set a new password:
      </p>
      <div style="text-align: center; margin: 24px 0;">
        <a href="${resetUrl}" style="display: inline-block; padding: 13px 28px; background: #0f172a; color: #fbbf24; font-weight: bold; font-size: 14px; text-decoration: none; border-radius: 10px;">
          Reset My Password
        </a>
      </div>
      <p style="font-size: 12px; line-height: 1.6; color: #64748b; margin-bottom: 14px;">
        <strong>Security Notice:</strong> This link expires in <strong>15 minutes</strong> and can only be used <strong>once</strong>.
        If you did not request a password reset, you can safely ignore this email — your current password has not been changed.
      </p>
      <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 18px 0;" />
      <p style="font-size: 13px; font-weight: bold; margin: 0; color: #0f172a;">Maktab Tanzeem · IT Support</p>
      <p style="font-size: 12px; color: #64748b; margin: 2px 0 0 0;">Darse Burhani — Galiakot</p>
    </div>
  `;

  const deliveredTo: string[] = [];
  let lastError: string | undefined;

  for (const recipient of candidates) {
    const emailRes = await sendLeaveEmailDetailed({
      to: recipient,
      subject: "Secure Password Reset Link — Darse Burhani",
      html,
      from: `"Darse Burhani Support" <support.darseburhani.galiakot@gmail.com>`,
      transactional: true,
    });
    if (emailRes.success) {
      deliveredTo.push(recipient);
    } else {
      lastError = emailRes.error;
    }
  }

  if (deliveredTo.length > 0) {
    await prisma.notification
      .create({
        data: {
          userId: user.id,
          title: "Password Reset Link Sent",
          body: `A secure 15-minute single-use password reset link was sent to ${deliveredTo.join(", ")}.`,
          type: "SECURITY_ALERT",
          link: "/login",
        },
      })
      .catch(() => { });
    return { sent: true, deliveredTo };
  }

  return { sent: false, error: lastError || "Failed to deliver password reset email." };
}
