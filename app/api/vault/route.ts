import { NextRequest, NextResponse } from "next/server";
import { canRevealVault } from "@/lib/auth-security";
import { decryptRoomCredentials, encryptRoomCredentials } from "@/lib/crypto-vault";
import { checkRateLimit, SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/security-shield";
import { getFiveMinBeforeMatchIso } from "@/lib/deadline";
import { connectMongoDB } from "@/lib/mongodb";
import { CustomTournamentModel } from "@/lib/models";
import { scrimStore } from "@/lib/store";
import {
  dbAddAuditLog,
  dbGetUser,
  dbGetVault,
  dbListAuditLogs,
  dbListSquads,
  dbUpdateVault,
} from "@/lib/db-repo";

export async function GET(req: NextRequest) {
  const matchId = req.nextUrl.searchParams.get("matchId")?.trim() || "ff-bermuda-night-01";
  const [vault, squads, auditLogs] = await Promise.all([
    dbGetVault(matchId),
    dbListSquads(),
    dbListAuditLogs(),
  ]);

  return NextResponse.json({
    matchId: vault.matchId,
    authorizedSquadIds: vault.authorizedSquadIds,
    revokedSquadIds: vault.revokedSquadIds,
    releaseTimeIso: vault.releaseTimeIso,
    squads,
    auditLogs,
    encryptedPreview: {
      algorithm: "AES-256-GCM",
      ciphertextSample: vault.encrypted.ciphertext.slice(0, 28) + "...",
    },
  });
}

// Organizer updates Room ID, Password & Squad Whitelist
export async function POST(req: NextRequest) {
  const limited = checkRateLimit(req, "vault_post", 20, 60_000);
  if (limited) return limited;
  try {
    const body = await req.json();
    const { matchId, roomId, password, authorizedSquadIds, revokedSquadIds, releaseMinutesFromNow = 0 } = body as {
      matchId?: string;
      roomId?: string;
      password?: string;
      authorizedSquadIds?: string[];
      revokedSquadIds?: string[];
      releaseMinutesFromNow?: number;
    };

    let computedReleaseIso = new Date(Date.now() + releaseMinutesFromNow * 60_000).toISOString();
    if (releaseMinutesFromNow === 0) {
      const isMongo = await connectMongoDB();
      const latestT = isMongo
        ? await CustomTournamentModel.findOne().sort({ createdAt: -1 }).lean()
        : ((scrimStore as unknown as { customTournaments?: Array<{ startsIn?: string }> }).customTournaments?.[0] || null);
      if (latestT?.startsIn) {
        computedReleaseIso = getFiveMinBeforeMatchIso(String(latestT.startsIn));
      }
    }

    const updates: Record<string, unknown> = {
      releaseTimeIso: computedReleaseIso,
    };
    if (roomId && password) {
      updates.encrypted = encryptRoomCredentials(roomId, password);
    }
    const approvedIds = (await dbListSquads()).filter((s) => s.checkedIn).map((s) => s.id);
    if (Array.isArray(authorizedSquadIds)) {
      updates.authorizedSquadIds = Array.from(new Set([...authorizedSquadIds, ...approvedIds]));
    } else if (approvedIds.length > 0) {
      updates.authorizedSquadIds = approvedIds;
    }
    if (Array.isArray(revokedSquadIds)) {
      updates.revokedSquadIds = revokedSquadIds;
    }

    const updated = await dbUpdateVault(updates, matchId || "ff-bermuda-night-01");

    await dbAddAuditLog({
      id: `log_${Date.now()}`,
      actorId: "organizer-ceo",
      action: "VAULT_CREATED",
      targetId: updated.matchId,
      metadata: {
        authorizedCount: String(updated.authorizedSquadIds.length),
        encryption: "AES-256-GCM",
      },
      timestamp: new Date().toISOString(),
    });

    return NextResponse.json({
      ok: true,
      authorizedSquadIds: updated.authorizedSquadIds,
      releaseTimeIso: updated.releaseTimeIso,
    });
  } catch {
    return NextResponse.json({ error: "Failed to update Room Vault." }, { status: 400 });
  }
}

// Player requests conditional decryption for their squad
export async function PUT(req: NextRequest) {
  const limited = checkRateLimit(req, "vault_reveal", 30, 60_000);
  if (limited) return limited;
  try {
    const body = await req.json();
    const { userId, squadId, matchId } = body as { userId?: string; squadId?: string; matchId?: string };

    const sessionCookie = req.cookies.get(SESSION_COOKIE_NAME)?.value;
    const session = verifySessionToken(sessionCookie);
    const effectiveUserId = session?.userId || userId;

    const user = effectiveUserId ? await dbGetUser(effectiveUserId) : null;
    if (!user) {
      return NextResponse.json(
        { allowed: false, error: "Please complete verification first." },
        { status: 401 }
      );
    }

    const [vault, squads] = await Promise.all([dbGetVault(matchId || "ff-bermuda-night-01"), dbListSquads()]);
    const squad = squads.find((s) => s.id === squadId);
    if (!squad || !squad.checkedIn) {
      return NextResponse.json(
        {
          allowed: false,
          error: "⏳ Aapka UTR abhi Organizer ne approve nahi kiya hai — approve hote hi match se 15–20 min pehle Room ID unlock hoga.",
        },
        { status: 403 }
      );
    }

    const check = canRevealVault({
      user,
      userSquadId: squadId || null,
      squadCaptainUid: squad?.captainUid ?? null,
      authorizedSquadIds: vault.authorizedSquadIds,
      revokedSquadIds: vault.revokedSquadIds,
      releaseTimeIso: vault.releaseTimeIso,
    });

    if (!check.allowed) {
      return NextResponse.json({ allowed: false, error: check.reason }, { status: 403 });
    }

    const credentials = decryptRoomCredentials(vault.encrypted);

    await dbAddAuditLog({
      id: `log_${Date.now()}`,
      actorId: user.id,
      action: "VAULT_VIEWED",
      targetId: squadId || "unknown",
      metadata: { uid: user.freeFireUid || "", squadId: squadId || "" },
      timestamp: new Date().toISOString(),
    });

    return NextResponse.json({
      allowed: true,
      roomId: credentials.roomId,
      password: credentials.password,
      watermark: `${user.name} • UID:${user.freeFireUid}`,
    });
  } catch {
    return NextResponse.json({ allowed: false, error: "Decryption check failed." }, { status: 400 });
  }
}
