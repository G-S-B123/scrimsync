import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";

const SESSION_SECRET =
  process.env.SESSION_HMAC_SECRET ||
  process.env.VAULT_ENCRYPTION_KEY ||
  "scrimsync-hmac-enterprise-secret-2026-v1";

export const SESSION_COOKIE_NAME = "scrimsync_session";

// --- 1. Sliding-Window Rate Limiter (Anti-Brute-Force & Anti-Spam) ---
interface RateBucket {
  count: number;
  resetAt: number;
}

const globalForRate = globalThis as unknown as {
  __scrimsyncRateLimits?: Map<string, RateBucket>;
};

const rateStore = globalForRate.__scrimsyncRateLimits ?? new Map<string, RateBucket>();
globalForRate.__scrimsyncRateLimits = rateStore;

export function getClientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "unknown-ip";
}

export function checkRateLimit(
  req: NextRequest,
  bucketKey: string,
  maxRequests = 30,
  windowMs = 60_000
): NextResponse | null {
  const ip = getClientIp(req);
  const key = `${bucketKey}:${ip}`;
  const now = Date.now();
  const existing = rateStore.get(key);

  if (!existing || now > existing.resetAt) {
    rateStore.set(key, { count: 1, resetAt: now + windowMs });
    return null;
  }

  if (existing.count >= maxRequests) {
    const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    return NextResponse.json(
      { error: `Too many requests. Please wait ${retryAfterSec}s and try again.` },
      {
        status: 429,
        headers: { "Retry-After": String(retryAfterSec) },
      }
    );
  }

  existing.count += 1;
  return null;
}

// --- 2. Constant-Time Secret Comparison (Prevents Timing Attacks) ---
export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// --- 3. HMAC-SHA256 Signed HttpOnly Session Token ---
export interface SessionPayload {
  userId: string;
  email: string;
  role: "PLAYER" | "ORGANIZER" | "ADMIN";
  exp: number;
}

export function signSessionToken(payload: Omit<SessionPayload, "exp">, ttlDays = 30): string {
  const full: SessionPayload = {
    ...payload,
    exp: Date.now() + ttlDays * 24 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(full), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined | null): SessionPayload | null {
  if (!token || !token.includes(".")) return null;
  const [encoded, sig] = token.split(".");
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(encoded)
    .digest("base64url");

  if (!safeEqual(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SessionPayload;
    if (!parsed.userId || !parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function attachSessionCookie(res: NextResponse, token: string): void {
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 30 * 24 * 60 * 60,
  });
}

// --- 4. Input Sanitizer (XSS & Injection Guard) ---
export function sanitizeText(input: unknown, maxLen = 120): string {
  if (typeof input !== "string") return "";
  return input
    .replace(/<[^>]*>?/gm, "")
    .replace(/javascript:/gi, "")
    .replace(/on\w+=/gi, "")
    .trim()
    .slice(0, maxLen);
}
