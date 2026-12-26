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
  signSessionToken,
} from "@/lib/security-shield";
import { dbAddAuditLog, dbGetUser, dbUpsertUser } from "@/lib/db-repo";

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
      email,
      name,
      phone,
      otp,
      freeFireUid,
      discordHandle,
      role = "PLAYER",
      clientToken = "browser-session",
    } = body as {
      loginMethod?: "google" | "phone";
      email?: string;
      name?: string;
      phone?: string;
      otp?: string;
      freeFireUid?: string;
      discordHandle?: string;
      role?: "PLAYER" | "ORGANIZER";
      clientToken?: string;
    };

    let normalizedPhone: string | null = null;
    let normalizedEmail = (email || "").toLowerCase().trim();

    if (loginMethod === "phone") {
      const phoneCheck = validateIndianMobile(phone || "");
      if (!phoneCheck.valid) {
        return NextResponse.json({ error: phoneCheck.reason }, { status: 400 });
      }
      if (!otp || otp.trim() !== "123456") {
        return NextResponse.json(
          { error: "Invalid OTP. (Demo OTP is 123456 for local testing)" },
          { status: 401 }
        );
      }
      normalizedPhone = phoneCheck.normalized;
      if (!normalizedEmail) {
        normalizedEmail = `${normalizedPhone.replace("+", "")}@phone.scrimsync`;
      }
    } else {
      if (!normalizedEmail || !normalizedEmail.includes("@")) {
        return NextResponse.json({ error: "Valid Google email is required." }, { status: 400 });
      }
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

    const cleanName = sanitizeText(name, 48);
    const cleanDiscord = sanitizeText(discordHandle, 40);

    const user: ScrimUser = {
      id: userId,
      email: normalizedEmail,
      googleSub: `google_${Buffer.from(normalizedEmail).toString("hex").slice(0, 12)}`,
      name: (cleanName || existing?.name || normalizedEmail.split("@")[0]).trim(),
      phoneNumber: normalizedPhone ?? existing?.phoneNumber ?? null,
      phoneVerified: Boolean(normalizedPhone || existing?.phoneVerified),
      freeFireUid: verifiedUid ?? existing?.freeFireUid ?? null,
      uidVerified: Boolean(verifiedUid || existing?.uidVerified),
      discordHandle: cleanDiscord || existing?.discordHandle,
      role: role === "ORGANIZER" ? "ORGANIZER" : "PLAYER",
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
