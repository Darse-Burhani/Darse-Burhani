import { createHash, createDecipheriv } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const prisma = new PrismaClient();
const ALGO = 'aes-256-gcm';

// ── CLI Options ──────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const getArg = (prefix, fallback) => {
  const hit = args.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : fallback;
};

const CDP_PORT = Number(getArg('--cdp-port=', process.env.AJS_CDP_PORT || '9333'));
const POLL_MS = Number(getArg('--poll-ms=', '1500'));
const FIELD_MODE = getArg('--field=', 'auto'); // auto | card | its
const HOST_FILTER = getArg('--host=', process.env.AJS_HIK_HOST || '192.168.0.4')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const INCLUDE_ALL_SCANS = args.includes('--all');
const DRY_RUN = args.includes('--dry-run');
const TEST_VALUE = getArg('--test=', '');

// ── Hikvision Auth & Helpers ─────────────────────────────────────────────────
function encKey() {
  const secret = process.env.NEXTAUTH_SECRET ?? 'dev-biometric-secret';
  return createHash('sha256').update(secret).digest();
}

function decryptPassword(enc, iv) {
  if (!enc || !iv) return process.env.HIKVISION_PASSWORD || 'DARSEBURHANI5253';
  try {
    const buf = Buffer.from(enc, 'base64');
    const tag = buf.subarray(buf.length - 16);
    const data = buf.subarray(0, buf.length - 16);
    const decipher = createDecipheriv(ALGO, encKey(), Buffer.from(iv, 'base64'));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    return process.env.HIKVISION_PASSWORD || 'DARSEBURHANI5253';
  }
}

function parseDigestHeader(header) {
  const params = {};
  const re = /(\w+)=(?:"([^"]+)"|([^\s,]+))/g;
  let match;
  while ((match = re.exec(header)) !== null) {
    params[match[1]] = match[2] || match[3];
  }
  return params;
}

function md5(str) {
  return createHash('md5').update(str).digest('hex');
}

async function digestFetch(url, { method = 'GET', username, password, body, headers = {}, timeoutMs = 10000 }) {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const initial = await fetch(url, { method, headers, body, signal: controller.signal });
    if (initial.status !== 401) {
      clearTimeout(t);
      return initial;
    }
    const authHeader = initial.headers.get('www-authenticate') || '';
    if (!authHeader.toLowerCase().startsWith('digest')) {
      clearTimeout(t);
      return initial;
    }
    const chal = parseDigestHeader(authHeader.slice(7));
    const realm = chal.realm || '';
    const nonce = chal.nonce || '';
    const qop = chal.qop;
    const uri = new URL(url).pathname + new URL(url).search;
    const ha1 = md5(`${username}:${realm}:${password}`);
    const ha2 = md5(`${method}:${uri}`);
    let authStr = `Digest username="${username}", realm="${realm}", nonce="${nonce}", uri="${uri}"`;

    if (qop) {
      const nc = '00000001';
      const cnonce = Math.random().toString(36).slice(2, 10);
      const responseVal = md5(`${ha1}:${nonce}:${nc}:${cnonce}:${qop}:${ha2}`);
      authStr += `, qop=${qop}, nc=${nc}, cnonce="${cnonce}", response="${responseVal}"`;
    } else {
      const responseVal = md5(`${ha1}:${nonce}:${ha2}`);
      authStr += `, response="${responseVal}"`;
    }
    if (chal.opaque) authStr += `, opaque="${chal.opaque}"`;

    const authed = await fetch(url, {
      method,
      headers: { ...headers, Authorization: authStr },
      body,
      signal: controller.signal,
    });
    clearTimeout(t);
    return authed;
  } catch (err) {
    clearTimeout(t);
    throw err;
  }
}

function parseEventTime(isoOrLocal) {
  if (!isoOrLocal) return new Date();
  const raw = String(isoOrLocal).trim();
  if (!raw) return new Date();
  if (/[Zz]|[+-]\d{2}:?\d{2}$/.test(raw)) {
    const d = new Date(raw);
    if (!Number.isNaN(d.getTime())) return d;
  }
  const normalized = raw.replace(/\//g, '-').replace(' ', 'T');
  const m = normalized.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?/);
  if (m) {
    const [, y, mo, d, h, mi, s, ms] = m;
    const parsed = new Date(`${y}-${mo}-${d}T${h}:${mi}:${s}${ms ? `.${ms}` : ''}+05:30`);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  const fallback = new Date(raw);
  return Number.isNaN(fallback.getTime()) ? new Date() : fallback;
}

function formatHikLocalTime(date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const get = (t) => parts.find((p) => p.type === t)?.value || '00';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return `${get('year')}-${get('month')}-${get('day')}T${hour}:${get('minute')}:${get('second')}+05:30`;
}

async function measureDeviceDriftMs(dev, password) {
  try {
    const t0 = Date.now();
    const res = await digestFetch(`http://${dev.host}:${dev.port}/ISAPI/System/time`, {
      method: 'GET',
      username: dev.username,
      password,
      timeoutMs: 5000,
    });
    if (!res.ok) return 0;
    const xml = await res.text();
    const m = xml.match(/<localTime>([^<]+)<\/localTime>/);
    if (!m) return 0;
    const devTime = parseEventTime(m[1]).getTime();
    return devTime - Math.round((t0 + Date.now()) / 2);
  } catch {
    return 0;
  }
}

function isRfidOrAllowedEvent(ev) {
  if (Number(ev.major) !== 5) return false;
  const minor = Number(ev.minor);
  // Ignore failed attempts (1? No: minor 1 on major 5 can be card pass on some firmware, minor 2/21/22 are door sensors)
  if (minor === 21 || minor === 22) return false;

  const cardNo = String(ev.cardNo ?? '').trim();
  const empNo = String(ev.employeeNoString ?? '').trim();
  if (!cardNo && !empNo) return false;

  if (INCLUDE_ALL_SCANS) {
    return [1, 2, 4, 5, 6, 8, 9, 10, 11, 12, 13, 20, 38, 39, 40, 75, 76, 77, 78].includes(minor) || Boolean(cardNo || empNo);
  }

  // RFID card scan detection
  const mode = String(ev.currentVerifyMode ?? '').toLowerCase();
  const isCardMode =
    mode === '1' ||
    mode === '2' ||
    mode.includes('card') ||
    [1, 5, 6, 20, 76].includes(minor) ||
    Boolean(cardNo);

  return isCardMode;
}

function normalizeIts(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  const m = s.match(/^(?:STU|ITS|FP|CARD|ID|TALABAT)[-_:.]?(.*)$/i);
  return m && m[1] ? m[1].trim() : s;
}

function extractScanValue(ev) {
  const cardNo = String(ev.cardNo ?? '').trim();
  const empNo = normalizeIts(ev.employeeNoString ?? '');
  if (FIELD_MODE === 'card') return cardNo;
  if (FIELD_MODE === 'its') return empNo || cardNo;
  return cardNo || empNo;
}

async function fetchRecentEvents(dev, password, sinceDate) {
  const startTime = formatHikLocalTime(sinceDate);
  const endTime = formatHikLocalTime(new Date(Date.now() + 120_000));
  const all = [];
  let position = 0;

  while (true) {
    const body = JSON.stringify({
      AcsEventCond: {
        searchID: `ajs_bridge_${Date.now()}`,
        searchResultPosition: position,
        maxResults: 30,
        major: 5,
        minor: 0,
        startTime,
        endTime,
      },
    });
    const res = await digestFetch(`http://${dev.host}:${dev.port}/ISAPI/AccessControl/AcsEvent?format=json`, {
      method: 'POST',
      username: dev.username,
      password,
      headers: { 'Content-Type': 'application/json' },
      body,
      timeoutMs: 8000,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} from ${dev.host}`);
    }
    const data = await res.json();
    const list = data?.AcsEvent?.InfoList || [];
    all.push(...list);
    const totalMatches = Number(data?.AcsEvent?.totalMatches) || 0;
    if (list.length === 0 || all.length >= totalMatches || position > 300) break;
    position += list.length;
  }

  return all;
}

// ── Chrome DevTools Protocol (CDP) Client ────────────────────────────────────
class CdpTabClient {
  constructor(port) {
    this.port = port;
    this.ws = null;
    this.msgId = 0;
    this.pending = new Map();
    this.targetUrl = '';
  }

  async findAjsTarget() {
    const res = await fetch(`http://127.0.0.1:${this.port}/json/list`);
    if (!res.ok) throw new Error(`CDP HTTP ${res.status}`);
    const targets = await res.json();
    // Prefer an authenticated AJS page (not on OneLogin/login)
    const pages = targets.filter((t) => t.type === 'page' && t.webSocketDebuggerUrl);
    const ready = pages.find(
      (t) =>
        t.url.includes('ajsapplications.jameasaifiyah.org') &&
        !t.url.toLowerCase().includes('/onelogin/login')
    );
    if (ready) return { target: ready, state: 'ready' };

    const loginTab = pages.find((t) => t.url.includes('ajsapplications.jameasaifiyah.org'));
    if (loginTab) return { target: loginTab, state: 'login' };

    return { target: null, state: 'missing' };
  }

  async ensureConnected() {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return true;
    }
    const { target, state } = await this.findAjsTarget();
    if (state === 'missing') {
      throw new Error('AJS tab not found in Chrome. Open https://ajsapplications.jameasaifiyah.org/OneLogin/login?a=imt');
    }
    if (state === 'login') {
      throw new Error('AJS tab is still on OneLogin. Please sign in and open the Student Attendance Sticker page.');
    }

    await new Promise((resolve, reject) => {
      const ws = new WebSocket(target.webSocketDebuggerUrl);
      const timer = setTimeout(() => {
        ws.terminate();
        reject(new Error('CDP WebSocket connect timeout'));
      }, 5000);

      ws.on('open', () => {
        clearTimeout(timer);
        this.ws = ws;
        this.targetUrl = target.url;
        resolve();
      });
      ws.on('message', (raw) => {
        try {
          const msg = JSON.parse(raw.toString());
          if (msg.id && this.pending.has(msg.id)) {
            const { resolve: res, reject: rej } = this.pending.get(msg.id);
            this.pending.delete(msg.id);
            if (msg.error) rej(new Error(msg.error.message || 'CDP error'));
            else res(msg.result);
          }
        } catch {
          // ignore malformed messages
        }
      });
      ws.on('close', () => {
        this.ws = null;
        for (const { reject: rej } of this.pending.values()) {
          rej(new Error('CDP connection closed'));
        }
        this.pending.clear();
      });
      ws.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });

    await this.send('Runtime.enable');
    return true;
  }

  send(method, params = {}) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error('CDP not connected'));
    }
    const id = ++this.msgId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async submitScanToAjs(scanValue) {
    await this.ensureConnected();

    // Set value and trigger ASP.NET WebForms onchange (__doPostBack) inside the iframe
    const submitRes = await this.send('Runtime.evaluate', {
      expression: `(() => {
        const selectors = [
          '#txt_user',
          'input[placeholder*="Scan card" i]',
          'input[placeholder*="RFID" i]',
          'input[placeholder*="Trno" i]',
          'input[placeholder*="ITS" i]',
          'input[type="text"]',
          'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"])'
        ];
        function findInDoc(doc) {
          if (!doc) return null;
          for (const sel of selectors) {
            const candidates = Array.from(doc.querySelectorAll(sel));
            const match = candidates.find(c => !c.disabled && c.offsetParent !== null);
            if (match) return { el: match, doc };
          }
          const iframes = Array.from(doc.querySelectorAll('iframe'));
          for (const frame of iframes) {
            try {
              const found = findInDoc(frame.contentDocument);
              if (found) return found;
            } catch {
              // cross-origin iframe, skip
            }
          }
          return null;
        }
        const hit = findInDoc(document);
        if (!hit) return { ok: false, reason: 'Scan input box not found on page or iframes' };
        hit.doc.defaultView?.focus?.();
        hit.el.focus();
        hit.el.value = ${JSON.stringify(String(scanValue))};
        hit.el.dispatchEvent(new Event('input', { bubbles: true }));
        hit.el.dispatchEvent(new Event('change', { bubbles: true }));
        return { ok: true, id: hit.el.id || '', placeholder: hit.el.placeholder || '' };
      })()`,
      returnByValue: true,
    });

    const info = submitRes?.result?.value;
    if (!info?.ok) {
      throw new Error(info?.reason || 'Could not locate scan input on AJS page');
    }

    // Wait briefly for ASP.NET postback to settle before next queued scan
    await new Promise((r) => setTimeout(r, 800));
  }
}

// ── Main Loop ────────────────────────────────────────────────────────────────
async function loadDevices() {
  let devices = [];
  try {
    devices = await prisma.biometricDevice.findMany({
      where: { type: 'HIKVISION' },
    });
  } catch (err) {
    console.warn(`⚠️ Could not query Prisma devices (${err.message}). Checking .env fallback...`);
  }
  if (devices.length === 0 && process.env.HIKVISION_HOST) {
    devices = [
      {
        id: 'env-hikvision',
        name: 'Hikvision Terminal',
        host: process.env.HIKVISION_HOST,
        port: Number(process.env.HIKVISION_PORT || 80),
        username: process.env.HIKVISION_USERNAME || 'admin',
        passwordEnc: null,
        passwordIv: null,
      },
    ];
  }
  if (HOST_FILTER.length > 0 && !HOST_FILTER.includes('*')) {
    devices = devices.filter((d) => HOST_FILTER.includes(String(d.host).trim()));
  }
  return devices;
}

async function main() {
  console.log('====================================================');
  console.log('💳 HIKVISION RFID -> AJS PORTAL BRIDGE (SEPARATE)');
  console.log(`   CDP Port: ${CDP_PORT} | Poll: ${POLL_MS}ms | Field: ${FIELD_MODE}${DRY_RUN ? ' | DRY RUN' : ''}`);
  console.log('====================================================');

  const cdp = new CdpTabClient(CDP_PORT);

  if (TEST_VALUE) {
    console.log(`🧪 Test mode: sending "${TEST_VALUE}" to open AJS tab...`);
    await cdp.submitScanToAjs(TEST_VALUE);
    console.log('✅ Test value sent!');
    return;
  }

  const devices = await loadDevices();
  if (devices.length === 0) {
    console.error('❌ No active HIKVISION devices found in database or .env (HIKVISION_HOST).');
    process.exit(1);
  }

  const deviceStates = new Map();
  const seenKeys = new Set();
  const recentSubmitted = new Map(); // scanValue -> timestampMs (15s dedupe cooldown)

  for (const dev of devices) {
    const password = decryptPassword(dev.passwordEnc, dev.passwordIv);
    const driftMs = await measureDeviceDriftMs(dev, password);
    const sinceDate = new Date(Date.now() + driftMs - 5000);
    deviceStates.set(dev.id, { dev, password, driftMs, sinceDate });
    console.log(`📡 Watching ${dev.name} (${dev.host}:${dev.port}) [clock drift: ${Math.round(driftMs / 1000)}s]`);

    // Seed seenKeys with any event in the last 5 seconds so we never replay old scans on startup
    try {
      const initial = await fetchRecentEvents(dev, password, sinceDate);
      for (const ev of initial) {
        const key = `${dev.id}|${ev.serialNo ?? ''}|${ev.time ?? ''}|${ev.cardNo ?? ''}|${ev.employeeNoString ?? ''}`;
        seenKeys.add(key);
      }
    } catch (err) {
      console.warn(`  ⚠️ Initial poll failed for ${dev.host}: ${err.message}`);
    }
  }

  console.log('\n⏳ Ready! Tap an RFID card on the Hikvision terminal (Ctrl+C to stop)...\n');

  let lastCdpWarn = '';
  while (true) {
    for (const state of deviceStates.values()) {
      const { dev, password, driftMs } = state;
      try {
        const windowStart = new Date(Date.now() + driftMs - 30_000);
        const events = await fetchRecentEvents(dev, password, windowStart);

        for (const ev of events) {
          const key = `${dev.id}|${ev.serialNo ?? ''}|${ev.time ?? ''}|${ev.cardNo ?? ''}|${ev.employeeNoString ?? ''}`;
          if (seenKeys.has(key)) continue;
          seenKeys.add(key);

          if (!isRfidOrAllowedEvent(ev)) {
            console.log(`  ⏭️ Ignored non-RFID event on ${dev.host} (minor=${ev.minor}, mode=${ev.currentVerifyMode || '-'}, emp=${ev.employeeNoString || '-'})`);
            continue;
          }

          const scanValue = extractScanValue(ev);
          if (!scanValue) continue;

          const nowMs = Date.now();
          const lastAt = recentSubmitted.get(scanValue) || 0;
          if (nowMs - lastAt < 15_000) {
            continue;
          }
          recentSubmitted.set(scanValue, nowMs);

          const timeStr = new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' });
          console.log(`💳 [${timeStr}] Scan on ${dev.name}: cardNo="${ev.cardNo || ''}" empNo="${ev.employeeNoString || ''}" -> Sending "${scanValue}"`);

          if (!DRY_RUN) {
            try {
              await cdp.submitScanToAjs(scanValue);
              lastCdpWarn = '';
              console.log(`   ✅ Sent "${scanValue}" to AJS!`);
            } catch (cdpErr) {
              const msg = cdpErr?.message || String(cdpErr);
              if (msg !== lastCdpWarn) {
                console.warn(`   ⚠️ AJS Browser: ${msg}`);
                lastCdpWarn = msg;
              }
            }
          }
        }
      } catch (err) {
        console.warn(`⚠️ Poll error on ${dev.host}: ${err.message}`);
      }
    }

    await new Promise((r) => setTimeout(r, POLL_MS));
  }
}

main()
  .catch((e) => {
    console.error('FATAL:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect().catch(() => {});
  });
