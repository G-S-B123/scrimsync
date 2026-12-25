import crypto from "crypto";

/**
 * 3-Layer Security, 1:1 UID Lock, Anti-Smurfing & RBAC Helpers for ScrimSync.
 */

export type UserRole = "PLAYER" | "ORGANIZER" | "ADMIN";

export interface ScrimUser {
  id: string;
  email: string;
  googleSub: string;
  name: string;
  phoneNumber: string | null;
  phoneVerified: boolean;
  freeFireUid: string | null;
  uidVerified: boolean;
  discordHandle?: string;
  role: UserRole;
  trustScore: number; // 0 - 100
  deviceHash?: string;
}

export interface AuditLogEntry {
  id: string;
  actorId: string;
  action: "VAULT_CREATED" | "VAULT_VIEWED" | "VAULT_REVOKED" | "UID_LINKED" | "POINTS_UPDATED";
  targetId: string;
  metadata: Record<string, string>;
  timestamp: string;
}

// Block common VoIP / disposable Indian virtual prefixes (demo guard; pair with carrier lookup in prod)
const DISPOSABLE_PREFIXES = ["+1999", "+4470", "00000"];

export function validateIndianMobile(phone: string): { valid: boolean; normalized: string; reason?: string } {
  const cleaned = phone.replace(/[\s\-()]/g, "");
  const normalized = cleaned.startsWith("+91")
    ? cleaned
    : cleaned.startsWith("91") && cleaned.length === 12
      ? `+${cleaned}`
      : cleaned.length === 10
        ? `+91${cleaned}`
        : cleaned;

  if (DISPOSABLE_PREFIXES.some((p) => normalized.startsWith(p))) {
    return { valid: false, normalized, reason: "Virtual / VoIP numbers are blocked for anti-smurfing." };
  }

  const indianRegex = /^\+91[6-9]\d{9}$/;
  if (!indianRegex.test(normalized)) {
    return { valid: false, normalized, reason: "Valid 10-digit Indian mobile number required." };
  }

  return { valid: true, normalized };
}

export function validateFreeFireUid(uid: string): { valid: boolean; normalized: string; reason?: string } {
  const normalized = uid.trim();
  if (!/^\d{8,12}$/.test(normalized)) {
    return { valid: false, normalized, reason: "Free Fire UID must be 8 to 12 digits." };
  }
  return { valid: true, normalized };
}

export function hashDeviceFingerprint(userAgent: string, clientToken: string): string {
  return crypto
    .createHash("sha256")
    .update(`${userAgent}::${clientToken}`)
    .digest("hex")
    .slice(0, 24);
}

export function canRevealVault(params: {
  user: ScrimUser;
  userSquadId: string | null;
  squadCaptainUid: string | null;
  authorizedSquadIds: string[];
  releaseTimeIso: string;
  revokedSquadIds: string[];
  now?: Date;
}): { allowed: boolean; reason?: string } {
  const {
    user,
    userSquadId,
    squadCaptainUid,
    authorizedSquadIds,
    releaseTimeIso,
    revokedSquadIds,
    now = new Date(),
  } = params;

  if (!user.phoneVerified || !user.uidVerified) {
    return { allowed: false, reason: "Complete Google + Mobile OTP + Team Leader UID verification first." };
  }

  if (!userSquadId || !authorizedSquadIds.includes(userSquadId)) {
    return { allowed: false, reason: "Locked: Your squad is not in the organizer's authorized list." };
  }

  if (!squadCaptainUid || user.freeFireUid !== squadCaptainUid) {
    return {
      allowed: false,
      reason: `Team Leader Only: Room ID & Password sirf Squad Leader (UID ${squadCaptainUid ?? "N/A"}) ko hi show hoga.`,
    };
  }

  if (revokedSquadIds.includes(userSquadId)) {
    return { allowed: false, reason: "Access revoked by tournament organizer." };
  }

  const releaseTime = new Date(releaseTimeIso);
  if (now.getTime() < releaseTime.getTime()) {
    return {
      allowed: false,
      reason: `Locked until ${releaseTime.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`,
    };
  }

  return { allowed: true };
}
