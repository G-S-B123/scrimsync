import { NextRequest, NextResponse } from "next/server";
import { connectMongoDB } from "@/lib/mongodb";
import {
  AuditLogModel,
  CustomTournamentModel,
  SquadModel,
  SubscriptionModel,
  UserModel,
  VaultModel,
  WinnerStateModel,
} from "@/lib/models";
import { checkRateLimit, safeEqual } from "@/lib/security-shield";
import { scrimStore } from "@/lib/store";

const ADMIN_KEY = process.env.ADMIN_PORTAL_KEY || "BAFILA927@";

export async function GET(req: NextRequest) {
  const limited = checkRateLimit(req, "admin_overview", 10, 60_000);
  if (limited) return limited;

  const key = req.headers.get("x-admin-key") || "";
  if (!safeEqual(key, ADMIN_KEY)) {
    return NextResponse.json({ error: "Invalid Admin Key." }, { status: 401 });
  }

  const db = await connectMongoDB();
  const s = scrimStore as unknown as {
    customTournaments?: unknown[];
    winnerAnnouncement?: unknown;
    prizeClaims?: unknown[];
  };

  if (db) {
    const [users, squads, auditLogs, subscription, customTournaments, winnerState] = await Promise.all([
      UserModel.find().sort({ createdAt: -1 }).limit(100).lean(),
      SquadModel.find().sort({ slotNumber: 1 }).limit(100).lean(),
      AuditLogModel.find().sort({ timestamp: -1 }).limit(50).lean(),
      SubscriptionModel.findOne({ orgKey: "organizer-ceo" }).lean(),
      CustomTournamentModel.find().sort({ createdAt: -1 }).limit(50).lean(),
      WinnerStateModel.findOne({ key: "current" }).lean(),
    ]);

    return NextResponse.json({
      source: "MongoDB Atlas",
      users: users.map((u) => ({
        id: u.userId,
        name: u.name,
        email: u.email,
        role: u.role,
        trustScore: u.trustScore,
        createdAt: u.createdAt,
      })),
      squads: squads.map((sq) => ({
        id: sq.squadId,
        slotNumber: sq.slotNumber,
        name: sq.name,
        captainUid: sq.captainUid,
        captainPhone: sq.captainPhone || "",
        captainQr: sq.captainQr || "",
        entryUtr: sq.entryUtr || "",
        checkedIn: sq.checkedIn,
      })),
      auditLogs: auditLogs.map((l) => ({
        id: l.logId,
        actorId: l.actorId,
        action: l.action,
        targetId: l.targetId,
        metadata: l.metadata,
        timestamp: l.timestamp,
      })),
      subscription: subscription || null,
      customTournaments: customTournaments || [],
      winnerAnnouncement: winnerState?.winnerAnnouncement || null,
      prizeClaims: winnerState?.prizeClaims || [],
    });
  }

  return NextResponse.json({
    source: "In-Memory Store",
    users: Array.from(scrimStore.users.values()),
    squads: scrimStore.squads,
    auditLogs: scrimStore.auditLogs.slice(0, 50),
    subscription: null,
    customTournaments: s.customTournaments || [],
    winnerAnnouncement: s.winnerAnnouncement || null,
    prizeClaims: s.prizeClaims || [],
  });
}

export async function POST(req: NextRequest) {
  const limited = checkRateLimit(req, "admin_post", 20, 60_000);
  if (limited) return limited;

  const key = req.headers.get("x-admin-key") || "";
  if (!safeEqual(key, ADMIN_KEY)) {
    return NextResponse.json({ error: "Invalid Admin Key." }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      action?: string;
      userId?: string;
      role?: "PLAYER" | "ORGANIZER";
      squadId?: string;
      checkedIn?: boolean;
      rank?: "1st" | "2nd" | "3rd";
    };
    if (body.action === "set_user_role" && body.userId) {
      const nextRole = body.role === "ORGANIZER" ? "ORGANIZER" : "PLAYER";
      const db = await connectMongoDB();
      if (db) {
        await UserModel.findOneAndUpdate(
          { userId: body.userId },
          { $set: { role: nextRole } }
        );
        await AuditLogModel.create({
          logId: `log_${Date.now()}`,
          actorId: "admin-ceo",
          action: "VAULT_CREATED",
          targetId: body.userId,
          metadata: { role: nextRole },
          timestamp: new Date().toISOString(),
        }).catch(() => {});
      }
      const memUser = scrimStore.users.get(body.userId);
      if (memUser) {
        memUser.role = nextRole;
      }
      return NextResponse.json({ ok: true, userId: body.userId, role: nextRole });
    }

    if (body.action === "set_squad_status" && body.squadId) {
      const isApproved = Boolean(body.checkedIn);
      const db = await connectMongoDB();
      if (db) {
        await SquadModel.findOneAndUpdate(
          { squadId: body.squadId },
          { $set: { checkedIn: isApproved } }
        );
        if (isApproved) {
          await VaultModel.updateMany(
            {},
            {
              $addToSet: { authorizedSquadIds: body.squadId },
              $pull: { revokedSquadIds: body.squadId },
            }
          );
        } else {
          await VaultModel.updateMany(
            {},
            {
              $pull: { authorizedSquadIds: body.squadId },
              $addToSet: { revokedSquadIds: body.squadId },
            }
          );
        }
      }
      const memSq = scrimStore.squads.find((s) => s.id === body.squadId);
      if (memSq) memSq.checkedIn = isApproved;
      if (isApproved) {
        if (!scrimStore.vault.authorizedSquadIds.includes(body.squadId)) {
          scrimStore.vault.authorizedSquadIds.push(body.squadId);
        }
        scrimStore.vault.revokedSquadIds = scrimStore.vault.revokedSquadIds.filter(
          (id) => id !== body.squadId
        );
      } else {
        scrimStore.vault.authorizedSquadIds = scrimStore.vault.authorizedSquadIds.filter(
          (id) => id !== body.squadId
        );
      }
      return NextResponse.json({ ok: true, squadId: body.squadId, checkedIn: isApproved });
    }

    if (body.action === "delete_squad" && body.squadId) {
      const db = await connectMongoDB();
      if (db) {
        await SquadModel.deleteOne({ squadId: body.squadId });
        await VaultModel.updateMany(
          {},
          { $pull: { authorizedSquadIds: body.squadId, revokedSquadIds: body.squadId } }
        );
      }
      scrimStore.squads = scrimStore.squads.filter((s) => s.id !== body.squadId);
      scrimStore.vault.authorizedSquadIds = scrimStore.vault.authorizedSquadIds.filter(
        (id) => id !== body.squadId
      );
      return NextResponse.json({ ok: true, deletedSquadId: body.squadId });
    }

    if (body.action === "mark_claim_paid" && body.rank) {
      const db = await connectMongoDB();
      const sRef = scrimStore as unknown as {
        prizeClaims?: Array<{ rank: string; status: string; utr?: string }>;
      };
      if (db) {
        const doc = await WinnerStateModel.findOne({ key: "current" }).lean();
        const claims = Array.isArray(doc?.prizeClaims) ? doc.prizeClaims : [];
        const updated = claims.map((c: { rank: string; status: string; utr?: string }) =>
          c.rank === body.rank ? { ...c, status: "PAID", utr: c.utr || `PAID-${Date.now().toString().slice(-6)}` } : c
        );
        await WinnerStateModel.findOneAndUpdate(
          { key: "current" },
          { $set: { prizeClaims: updated } },
          { upsert: true }
        );
      }
      if (Array.isArray(sRef.prizeClaims)) {
        sRef.prizeClaims = sRef.prizeClaims.map((c) =>
          c.rank === body.rank ? { ...c, status: "PAID", utr: c.utr || `PAID-${Date.now().toString().slice(-6)}` } : c
        );
      }
      return NextResponse.json({ ok: true });
    }

    if (body.action === "reset_lobby") {
      const sRef = scrimStore as unknown as {
        squadContacts?: Record<string, unknown>;
        winnerAnnouncement?: unknown;
        prizeClaims?: unknown[];
        claimKeys?: unknown;
      };
      scrimStore.squads = [];
      scrimStore.results = [];
      sRef.squadContacts = {};
      sRef.winnerAnnouncement = null;
      sRef.prizeClaims = [];
      sRef.claimKeys = null;
      scrimStore.vault.authorizedSquadIds = [];
      scrimStore.vault.revokedSquadIds = [];
      const db = await connectMongoDB();
      if (db) {
        await Promise.all([
          SquadModel.deleteMany({}),
          VaultModel.updateOne(
            { matchId: "ff-bermuda-night-01" },
            { $set: { authorizedSquadIds: [], revokedSquadIds: [] } }
          ),
          WinnerStateModel.findOneAndUpdate(
            { key: "current" },
            { $set: { winnerAnnouncement: null, prizeClaims: [], claimKeys: null } },
            { upsert: true }
          ),
        ]);
      }
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "Unsupported admin action." }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
}
