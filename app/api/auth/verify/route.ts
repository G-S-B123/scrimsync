import { NextRequest, NextResponse } from "next/server";
import {
  hashDeviceFingerprint,
  ScrimUser,
  validateFreeFireUid,
  validateIndianMobile,
} from "@/lib/auth-security";
import {
  attachSessionCookie,
  checkRateLimit,
  sanitizeText,
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifySessionToken,
} from "@/lib/security-shield";
import { dbAddAuditLog, dbGetUser, dbUpsertUser } from "@/lib/db-repo";

function isEnvOrganizer(email: string): boolean {
  const raw = process.env.ORGANIZER_EMAILS || "";
  if (!raw.trim()) return false;
  return raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
    .includes(email.toLowerCase());
}

export async function GET(req: NextRequest) {
  const email = req.nextUrl.searchParams.get("email")?.toLowerCase().trim() || "";
  if (!email) {
    return NextResponse.json({ role: "PLAYER" });
  }
  const existing = await dbGetUser(`usr_${email}`).catch(() => null);
  const role =
    existing?.role === "ADMIN" || existing?.role === "ORGANIZER" || isEnvOrganizer(email)
      ? existing?.role || "ORGANIZER"
      : "PLAYER";
  return NextResponse.json({ role });
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return res;
}

interface VerifiedIdentity {
  email?: string;
  name?: string;
  phone?: string;
  sub?: string;
}

async function verifyGoogleIdToken(idToken: string): Promise<VerifiedIdentity | null> {
  try {
    const res = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`,
      { cache: "no-store" }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      email?: string;
      email_verified?: string | boolean;
      name?: string;
      sub?: string;
    };
    const isVerified = data.email_verified === true || data.email_verified === "true";
    if (!data.email || !isVerified) return null;
    return {
      email: data.email.toLowerCase().trim(),
      name: data.name,
      sub: data.sub,
    };
  } catch {
    return null;
  }
}

async function verifyFirebaseIdToken(firebaseIdToken: string): Promise<VerifiedIdentity | null> {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  if (!apiKey) return null;
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken: firebaseIdToken }),
        cache: "no-store",
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
        displayName?: string;
        phoneNumber?: string;
      }>;
    };
    const u = data.users?.[0];
    if (!u || (!u.email && !u.phoneNumber)) return null;
    return {
      email: u.email?.toLowerCase().trim(),
      name: u.displayName,
      phone: u.phoneNumber,
      sub: u.localId,
    };
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  const limited = checkRateLimit(req, "auth_verify", 15, 60_000);
  if (limited) return limited;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  try {
    const {
      loginMethod = "google",
      idToken,
      firebaseIdToken,
      email,
      name,
      phone,
      freeFireUid,
      discordHandle,
      role = "PLAYER",
      clientToken = "browser-session",
    } = body as {
      loginMethod?: "google" | "phone";
      idToken?: string;
      firebaseIdToken?: string;
      email?: string;
      name?: string;
      phone?: string;
      freeFireUid?: string;
      discordHandle?: string;
      role?: "PLAYER" | "ORGANIZER";
      clientToken?: string;
    };

    const sessionCookie = req.cookies.get(SESSION_COOKIE_NAME)?.value;
    const activeSession = verifySessionToken(sessionCookie);

    let verified: VerifiedIdentity | null = null;
    if (typeof idToken === "string" && idToken.trim().length > 20) {
      verified = await verifyGoogleIdToken(idToken.trim());
    }
    if (!verified && typeof firebaseIdToken === "string" && firebaseIdToken.trim().length > 20) {
      verified = await verifyFirebaseIdToken(firebaseIdToken.trim());
    }

    // Allow authenticated users with a valid HMAC session cookie to update their profile
    const isProfileUpdateWithValidSession =
      !verified &&
      activeSession &&
      (!email || activeSession.email === email.toLowerCase().trim());

    if (!verified && !isProfileUpdateWithValidSession) {
      return NextResponse.json(
        { error: "Real Google / Firebase verification token required. Please sign in again." },
        { status: 401 }
      );
    }

    let normalizedPhone: string | null = null;
    let normalizedEmail = (
      verified?.email ||
      activeSession?.email ||
      ""
    )
      .toLowerCase()
      .trim();

    if (loginMethod === "phone") {
      const phoneSource = verified?.phone || phone || "";
      const phoneCheck = validateIndianMobile(phoneSource);
      if (!phoneCheck.valid) {
        return NextResponse.json({ error: phoneCheck.reason }, { status: 400 });
      }
      normalizedPhone = phoneCheck.normalized;
      if (!normalizedEmail) {
        normalizedEmail = `${normalizedPhone.replace("+", "")}@phone.scrimsync`;
      }
    } else if (!normalizedEmail || !normalizedEmail.includes("@")) {
      return NextResponse.json({ error: "Verified Google email is required." }, { status: 400 });
    }

    const userId = `usr_${normalizedEmail}`;
    const existing = await dbGetUser(userId).catch(() => null);

    let verifiedUid: string | null = null;
    if (freeFireUid && freeFireUid.trim().length > 0) {
      const uidCheck = validateFreeFireUid(freeFireUid);
      if (!uidCheck.valid) {
        return NextResponse.json({ error: uidCheck.reason }, { status: 400 });
      }
      verifiedUid = uidCheck.normalized;
    }

    const deviceHash = hashDeviceFingerprint(req.headers.get("user-agent") || "unknown", clientToken);
    const cleanName = sanitizeText(name || verified?.name, 48);
    const cleanDiscord = sanitizeText(discordHandle, 40);

    const resolvedRole: ScrimUser["role"] =
      existing?.role === "ADMIN" || existing?.role === "ORGANIZER" || isEnvOrganizer(normalizedEmail)
        ? existing?.role || "ORGANIZER"
        : "PLAYER";

    const user: ScrimUser = {
      id: userId,
      email: normalizedEmail,
      googleSub:
        verified?.sub ||
        existing?.googleSub ||
        `google_${Buffer.from(normalizedEmail).toString("hex").slice(0, 12)}`,
      name: (cleanName || existing?.name || normalizedEmail.split("@")[0]).trim(),
      phoneNumber: normalizedPhone ?? existing?.phoneNumber ?? null,
      phoneVerified: Boolean(normalizedPhone || existing?.phoneVerified),
      freeFireUid: verifiedUid ?? existing?.freeFireUid ?? null,
      uidVerified: Boolean(verifiedUid || existing?.uidVerified),
      discordHandle: cleanDiscord || existing?.discordHandle,
      role: resolvedRole,
      trustScore: 95,
      deviceHash,
    };

    const { conflict } = await dbUpsertUser(user);
    if (conflict) {
      return NextResponse.json({ error: conflict }, { status: 409 });
    }

    if (verifiedUid) {
      await dbAddAuditLog({
        id: `log_${Date.now()}`,
        actorId: userId,
        action: "UID_LINKED",
        targetId: verifiedUid,
        metadata: { deviceHash },
        timestamp: new Date().toISOString(),
      }).catch(() => {});
    }

    const token = signSessionToken({
      userId: user.id,
      email: user.email,
      role: user.role,
    });
    const res = NextResponse.json({ user, message: "Login Successful!" });
    attachSessionCookie(res, token);
    return res;
  } catch (err) {
    console.error("Verify route error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Server error during login." },
      { status: 500 }
    );
  }
}
