import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const guestCookieName = "hatizon_guest";
export const guestHeaderName = "x-hatizon-guest";
export const guestSessionSeconds = 60 * 60 * 24 * 365 * 5;

const sharedState = globalThis as typeof globalThis & {
  hatizonGuestFallbackSecret?: Buffer;
};

export interface GuestSession {
  cid: string;
  name: string;
  phone: string;
  iat: number;
}

function guestSecret(): Buffer | null {
  const configured = process.env.HAZITON_SESSION_SECRET;
  if (configured && Buffer.byteLength(configured) >= 32) {
    return Buffer.from(configured);
  }
  if (!process.env.K_SERVICE || process.env.HAZITON_CATALOG === "memory" || process.env.NODE_ENV !== "production") {
    return (sharedState.hatizonGuestFallbackSecret ??= randomBytes(32));
  }
  return null;
}

function sign(payload: string, secret: Buffer): string {
  return createHmac("sha256", secret).update(`guest:${payload}`).digest("base64url");
}

function equalText(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/** Signs a persistent anonymous customer session token (no expiry/logout). */
export function createGuestToken(input: { cid: string; name: string; phone: string }): string | null {
  const secret = guestSecret();
  if (!secret) return null;
  const session: GuestSession = {
    cid: input.cid.slice(0, 80),
    name: input.name.slice(0, 120),
    phone: input.phone.slice(0, 30),
    iat: Math.floor(Date.now() / 1000),
  };
  const payload = Buffer.from(JSON.stringify(session)).toString("base64url");
  return `${payload}.${sign(payload, secret)}`;
}

/** Verifies and decodes a signed anonymous customer session token. */
export function readGuestToken(value: string | undefined | null): GuestSession | null {
  if (!value || value.length > 2048) return null;
  const [payload, signature, extra] = value.split(".");
  if (!payload || !signature || extra !== undefined) return null;
  const secret = guestSecret();
  if (!secret || !equalText(signature, sign(payload, secret))) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString()) as GuestSession;
    if (
      typeof parsed.cid !== "string" ||
      !/^guest_[a-zA-Z0-9_-]{8,72}$/.test(parsed.cid) ||
      typeof parsed.name !== "string" ||
      typeof parsed.phone !== "string" ||
      !Number.isInteger(parsed.iat)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function extractCookieValue(cookieHeader: string | null | undefined, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(";")) {
    const trimmed = part.trim();
    if (trimmed.startsWith(`${name}=`)) {
      return trimmed.slice(name.length + 1);
    }
  }
  return undefined;
}

/** Resolves an anonymous guest session from either the request header or HttpOnly cookie. */
export function readGuestSessionFromRequest(request: Request): GuestSession | null {
  const headerToken = request.headers.get(guestHeaderName);
  const fromHeader = readGuestToken(headerToken);
  if (fromHeader) return fromHeader;

  const cookieToken = extractCookieValue(request.headers.get("cookie"), guestCookieName);
  return readGuestToken(cookieToken);
}

export function buildGuestSetCookieHeader(token: string, request: Request): string {
  const proto = request.headers.get("x-forwarded-proto") || new URL(request.url).protocol.replace(":", "");
  const parts = [
    `${guestCookieName}=${token}`,
    "Path=/",
    `Max-Age=${guestSessionSeconds}`,
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (process.env.NODE_ENV === "production" && proto === "https") {
    parts.push("Secure");
  }
  return parts.join("; ");
}
