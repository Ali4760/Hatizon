import { createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

export const adminCookieName = "__session";
export const adminSessionSeconds = 60 * 60 * 4;

const deriveKey = promisify(scrypt);
const attemptLimit = 12;
const windowMilliseconds = 10 * 60 * 1000;
const sharedState = globalThis as typeof globalThis & {
  hazitonDemoSecret?: Buffer;
  hazitonAdminAttempts?: { expires: number; count: number };
  hazitonTotpUsed?: Set<number>;
};

type AdminSession = { email: string; expires: number; demo: boolean };

export function demoAdminAvailable(hostname: string) {
  return process.env.NODE_ENV !== "production" &&
    process.env.HAZITON_DEMO_ADMIN === "1" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
}

function sessionSecret(demo: boolean) {
  if (demo && process.env.NODE_ENV !== "production" && process.env.HAZITON_DEMO_ADMIN === "1") {
    return (sharedState.hazitonDemoSecret ??= randomBytes(32));
  }
  const configured = process.env.HAZITON_SESSION_SECRET;
  return configured && Buffer.byteLength(configured) >= 32 ? Buffer.from(configured) : null;
}

export function ownerLoginAvailable() {
  return Boolean(process.env.HAZITON_ADMIN_EMAIL && process.env.HAZITON_ADMIN_PASSWORD_HASH &&
    sessionSecret(false) && (process.env.NODE_ENV !== "production" || process.env.HAZITON_ADMIN_TOTP_SECRET));
}

function equalText(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

function sign(payload: string, secret: Buffer) {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function createAdminSession(email: string, demo: boolean) {
  const secret = sessionSecret(demo);
  if (!secret) throw new Error("Admin sessions have not been configured.");
  const session: AdminSession = {
    email,
    demo,
    expires: Math.floor(Date.now() / 1000) + adminSessionSeconds,
  };
  const payload = Buffer.from(JSON.stringify(session)).toString("base64url");
  return `${payload}.${sign(payload, secret)}`;
}

export function readAdminSession(value: string | undefined, hostname: string): AdminSession | null {
  if (!value || value.length > 1024) return null;
  const [payload, signature, extra] = value.split(".");
  if (!payload || !signature || extra !== undefined) return null;

  try {
    const session = JSON.parse(Buffer.from(payload, "base64url").toString()) as AdminSession;
    if (typeof session.email !== "string" || typeof session.demo !== "boolean" ||
        !Number.isInteger(session.expires) || session.expires <= Date.now() / 1000) return null;
    if (session.demo ? !demoAdminAvailable(hostname) :
        (!ownerLoginAvailable() || session.email !== process.env.HAZITON_ADMIN_EMAIL?.toLowerCase().trim())) return null;
    const secret = sessionSecret(session.demo);
    return secret && equalText(signature, sign(payload, secret)) ? session : null;
  } catch {
    return null;
  }
}

function configuredOrigins() {
  return (process.env.HAZITON_ORIGIN || "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .flatMap((entry) => {
      try { return [new URL(entry).origin]; } catch { return []; }
    });
}

export function sameAdminOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    const parsed = new URL(origin).origin;
    const allowed = configuredOrigins();
    const matchesHost = allowed.length ? allowed.includes(parsed) : parsed === requestOrigin(request);
    return matchesHost && request.headers.get("sec-fetch-site") !== "cross-site";
  } catch {
    return false;
  }
}

function requestOrigin(request: Request) {
  const allowed = configuredOrigins();
  if (allowed.length) return allowed[0];
  const url = new URL(request.url);
  const host = request.headers.get("x-forwarded-host")?.split(",")[0].trim() || request.headers.get("host");
  if (host && /^[\da-z.:[\]-]+$/i.test(host)) url.host = host;
  return url.origin;
}

export function adminHostname(request: Request) {
  const host = request.headers.get("x-forwarded-host")?.split(",")[0].trim() || request.headers.get("host");
  if (host && /^[\da-z.:[\]-]+$/i.test(host)) {
    return new URL(`https://${host}`).hostname;
  }
  return new URL(request.url).hostname;
}

export async function requireAdmin(request: Request) {
  if (!["GET", "HEAD"].includes(request.method) && !sameAdminOrigin(request)) return false;
  const token = request.headers.get("cookie")?.split(";")
    .map((part) => part.trim()).find((part) => part.startsWith(`${adminCookieName}=`))
    ?.slice(adminCookieName.length + 1);
  return Boolean(readAdminSession(token, adminHostname(request)));
}

function otpKey(value: string) {
  const normalized = value.toUpperCase().replace(/[\s-]/g, "").replace(/=+$/, "");
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  if (!/^[A-Z2-7]{26,128}$/.test(normalized)) return null;
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const character of normalized) {
    buffer = (buffer << 5) | alphabet.indexOf(character);
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 255);
    }
  }
  return Buffer.from(bytes);
}

function verifyOtp(code: string, encodedKey: string) {
  const key = otpKey(encodedKey);
  if (!key || !/^\d{6}$/.test(code)) return false;
  const current = Math.floor(Date.now() / 30_000);
  const used = (sharedState.hazitonTotpUsed ??= new Set<number>());
  for (const interval of used) if (interval < current - 1) used.delete(interval);

  for (const interval of [current - 1, current, current + 1]) {
    const counter = Buffer.alloc(8);
    counter.writeBigUInt64BE(BigInt(interval));
    const mac = createHmac("sha1", key).update(counter).digest();
    const offset = mac[mac.length - 1] & 15;
    const expected = String((mac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0");
    if (!used.has(interval) && equalText(code, expected)) {
      used.add(interval);
      return true;
    }
  }
  return false;
}

export async function authenticateAdmin(input: unknown, hostname: string) {
  if (!input || typeof input !== "object") return { status: 400 as const };
  const credentials = input as Record<string, unknown>;
  if (credentials.demo === true) {
    if (!demoAdminAvailable(hostname)) return { status: 403 as const };
    return { status: 200 as const, token: createAdminSession("local-demo@hatizon.invalid", true) };
  }
  if (!ownerLoginAvailable()) return { status: 503 as const };
  if (typeof credentials.email !== "string" || typeof credentials.password !== "string" ||
      credentials.email.length > 254 || credentials.password.length > 256) return { status: 400 as const };

  const now = Date.now();
  if (!sharedState.hazitonAdminAttempts || now >= sharedState.hazitonAdminAttempts.expires) {
    sharedState.hazitonAdminAttempts = { count: 0, expires: now + windowMilliseconds };
  }
  if (sharedState.hazitonAdminAttempts.count >= attemptLimit) return { status: 429 as const };
  sharedState.hazitonAdminAttempts.count += 1;

  const [scheme, salt, digest, extra] = process.env.HAZITON_ADMIN_PASSWORD_HASH!.split(":");
  if (scheme !== "scrypt" || !/^[0-9a-f]{32}$/i.test(salt || "") ||
      !/^[0-9a-f]{128}$/i.test(digest || "") || extra !== undefined) return { status: 503 as const };
  const key = await deriveKey(credentials.password, Buffer.from(salt, "hex"), 64) as Buffer;
  const email = credentials.email.toLowerCase().trim();
  const sameEmail = equalText(email, process.env.HAZITON_ADMIN_EMAIL!.toLowerCase().trim());
  const sameKey = timingSafeEqual(key, Buffer.from(digest, "hex"));
  if (!sameEmail || !sameKey) return { status: 401 as const };

  const totpSecret = process.env.HAZITON_ADMIN_TOTP_SECRET;
  if (totpSecret && (typeof credentials.code !== "string" || !verifyOtp(credentials.code, totpSecret))) {
    return { status: 401 as const };
  }
  sharedState.hazitonAdminAttempts.count = 0;
  return { status: 200 as const, token: createAdminSession(email, false) };
}
