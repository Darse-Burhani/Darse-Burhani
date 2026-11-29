/**
 * Normal SMS service for sending text messages instead of WhatsApp.
 * Supports:
 *  1. Free Android / HTTP SMS Gateway (Traccar SMS Gateway, sms-gate.app, etc.) via SMS_GATEWAY_URL
 *  2. Fast2SMS via FAST2SMS_API_KEY
 *  3. Twilio via TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_PHONE_NUMBER
 */

import { safeFetch } from "./ssrf";

export interface SendSmsOptions {
  to: string;
  message: string;
}

export interface SendSmsResult {
  success: boolean;
  sentVia?: string;
  error?: string;
}

export function formatSmsPhone(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 10) return null;
  if (trimmed.startsWith("+")) return `+${digits}`;
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 11 && digits.startsWith("0")) return `+91${digits.slice(1)}`;
  return `+${digits}`;
}

export function stripWhatsAppMarkdown(text: string): string {
  return text.replace(/\*([^*\n]+)\*/g, "$1");
}

export async function sendSmsDetailed(options: SendSmsOptions): Promise<SendSmsResult> {
  const formattedTo = formatSmsPhone(options.to);
  if (!formattedTo) {
    return { success: false, error: "Invalid phone number" };
  }

  const cleanMessage = stripWhatsAppMarkdown(options.message);
  const errors: string[] = [];

  // 1. Free Android / HTTP SMS Gateway (e.g. Traccar SMS Gateway / HTTP SMS app)
  const gatewayUrl = process.env.SMS_GATEWAY_URL?.trim();
  if (gatewayUrl) {
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      const gatewayToken = process.env.SMS_GATEWAY_TOKEN?.trim();
      if (gatewayToken) {
        headers["Authorization"] = gatewayToken.startsWith("Bearer ") ? gatewayToken : `Bearer ${gatewayToken}`;
      }
      const resp = await safeFetch(gatewayUrl, {
        method: "POST",
        headers,
        body: JSON.stringify({ to: formattedTo, message: cleanMessage }),
      });
      if (resp.ok) {
        return { success: true, sentVia: "SMSGateway" };
      }
      const errText = await resp.text().catch(() => "");
      errors.push(`SMSGateway HTTP ${resp.status}${errText ? `: ${errText.slice(0, 120)}` : ""}`);
    } catch (err: any) {
      errors.push(`SMSGateway: ${err?.message || err}`);
    }
  }

  // 2. Fast2SMS (if configured)
  const fast2smsKey = process.env.FAST2SMS_API_KEY?.trim();
  if (fast2smsKey) {
    try {
      const local10 = formattedTo.replace(/^\+91/, "").replace(/\D/g, "").slice(-10);
      const resp = await safeFetch("https://www.fast2sms.com/dev/bulkV2", {
        method: "POST",
        headers: {
          authorization: fast2smsKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          route: "q",
          message: cleanMessage,
          language: "english",
          flash: 0,
          numbers: local10,
        }),
      });
      if (resp.ok) {
        return { success: true, sentVia: "Fast2SMS" };
      }
      const errText = await resp.text().catch(() => "");
      errors.push(`Fast2SMS HTTP ${resp.status}${errText ? `: ${errText.slice(0, 120)}` : ""}`);
    } catch (err: any) {
      errors.push(`Fast2SMS: ${err?.message || err}`);
    }
  }

  // 3. Twilio (if configured)
  if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_PHONE_NUMBER) {
    try {
      const accountSid = process.env.TWILIO_ACCOUNT_SID;
      const authToken = process.env.TWILIO_AUTH_TOKEN;
      const fromNumber = process.env.TWILIO_PHONE_NUMBER;

      const response = await safeFetch(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`,
        {
          method: "POST",
          headers: {
            Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString("base64")}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: new URLSearchParams({
            To: formattedTo,
            From: fromNumber,
            Body: cleanMessage,
          }),
        }
      );

      if (response.ok) {
        return { success: true, sentVia: "Twilio" };
      }
      const errorBody = await response.text().catch(() => "");
      errors.push(`Twilio: ${errorBody.slice(0, 120)}`);
    } catch (error: any) {
      errors.push(`Twilio: ${error?.message || error}`);
    }
  }

  if (errors.length === 0) {
    return {
      success: false,
      error: "No SMS gateway configured (set SMS_GATEWAY_URL for free Android SMS Gateway, FAST2SMS_API_KEY, or TWILIO_*)",
    };
  }
  return { success: false, error: errors.join(" | ") };
}

export async function sendSms(options: SendSmsOptions): Promise<boolean> {
  const res = await sendSmsDetailed(options);
  if (!res.success && res.error) {
    console.warn(`[sms] ${res.error}`);
  }
  return res.success;
}
