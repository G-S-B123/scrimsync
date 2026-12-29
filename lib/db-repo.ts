import { AuditLogEntry, ScrimUser } from "./auth-security";
import { EncryptedPayload, encryptRoomCredentials } from "./crypto-vault";
import {
  AuditLogModel,
  SquadModel,
  SubscriptionModel,
  UserModel,
  VaultModel,
} from "./models";
import { connectMongoDB } from "./mongodb";
import { OrganizerSubscription, RoomVaultRecord, scrimStore, SquadRecord } from "./store";

/**
 * Unified Data Repository:
 * Uses MongoDB Atlas via Mongoose when MONGODB_URI is set,
 * and falls back gracefully to in-memory scrimStore for local preview.
 */

export async function dbUpsertUser(user: ScrimUser): Promise<{ conflict?: string }> {
  const isMongo = await connectMongoDB();
  if (!isMongo) {
    if (user.phoneNumber) {
      const existingPhone = scrimStore.phoneIndex.get(user.phoneNumber);
      if (existingPhone && existingPhone !== user.id) {
        return { conflict: "Security Block: This mobile number is already linked to another account." };
      }
      scrimStore.phoneIndex.set(user.phoneNumber, user.id);
    }
    if (user.freeFireUid) {
      const existingUid = scrimStore.uidIndex.get(user.freeFireUid);
      if (existingUid && existingUid !== user.id) {
        return { conflict: "Anti-Smurf Block: This Free Fire UID is already locked to another account." };
      }
      scrimStore.uidIndex.set(user.freeFireUid, user.id);
    }
    scrimStore.users.set(user.id, user);
    return {};
  }

  if (user.phoneNumber) {
    const phoneConflict = await UserModel.findOne({
      phoneNumber: user.phoneNumber,
      userId: { $ne: user.id },
    }).lean();
    if (phoneConflict) {
      return { conflict: "Security Block: This mobile number is already linked to another account." };
    }
  }

  if (user.freeFireUid) {
    const uidConflict = await UserModel.findOne({
      freeFireUid: user.freeFireUid,
      userId: { $ne: user.id },
    }).lean();
    if (uidConflict) {
      return { conflict: "Anti-Smurf Block: This Free Fire UID is already locked to another account." };
    }
  }

  const docUpdate: Record<string, unknown> = {
    userId: user.id,
    email: user.email,
    googleSub: user.googleSub,
    name: user.name,
    phoneVerified: user.phoneVerified,
    uidVerified: user.uidVerified,
    role: user.role,
    trustScore: user.trustScore,
    deviceHash: user.deviceHash,
  };
  if (user.phoneNumber) docUpdate.phoneNumber = user.phoneNumber;
  if (user.freeFireUid) docUpdate.freeFireUid = user.freeFireUid;
  if (user.discordHandle) docUpdate.discordHandle = user.discordHandle;

  await UserModel.findOneAndUpdate(
    { userId: user.id },
    { $set: docUpdate },
    { upsert: true, new: true }
  );
  return {};
}

export async function dbGetUser(userId: string): Promise<ScrimUser | null> {
  const isMongo = await connectMongoDB();
  if (!isMongo) {
    return scrimStore.users.get(userId) ?? null;
  }
  const doc = await UserModel.findOne({ userId }).lean();
  if (!doc) return null;
  return {
    id: doc.userId,
    email: doc.email,
    googleSub: doc.googleSub,
    name: doc.name,
    phoneNumber: doc.phoneNumber ?? null,
    phoneVerified: Boolean(doc.phoneVerified),
    freeFireUid: doc.freeFireUid ?? null,
    uidVerified: Boolean(doc.uidVerified),
    discordHandle: doc.discordHandle,
    role: doc.role,
    trustScore: doc.trustScore,
    deviceHash: doc.deviceHash,
  };
}

function getTodayIstStartDate(): Date {
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const istNow = new Date(Date.now() + istOffsetMs);
  const utcMidnightIst = Date.UTC(
    istNow.getUTCFullYear(),
    istNow.getUTCMonth(),
    istNow.getUTCDate(),
    0,
    0,
    0,
    0
  );
  return new Date(utcMidnightIst - istOffsetMs);
}

function getTodayIstKey(): string {
  const istNow = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  return istNow.toISOString().slice(0, 10);
}

export async function dbListSquads(): Promise<
  Array<SquadRecord & { captainPhone?: string; captainQr?: string; entryUtr?: string }>
> {
  const isMongo = await connectMongoDB();
  if (!isMongo) {
    const storeMeta = scrimStore as unknown as { lastIstDate?: string };
    const todayKey = getTodayIstKey();
    if (storeMeta.lastIstDate && storeMeta.lastIstDate !== todayKey) {
      scrimStore.squads = [];
      scrimStore.results = [];
    }
    storeMeta.lastIstDate = todayKey;
    return scrimStore.squads;
  }
  await SquadModel.deleteMany({ createdAt: { $lt: getTodayIstStartDate() } });
  const docs = await SquadModel.find().sort({ slotNumber: 1 }).lean();
  return docs.map((d) => ({
    id: d.squadId,
    slotNumber: d.slotNumber,
    name: d.name,
    captainUid: d.captainUid,
    captainPhone: d.captainPhone || "",
    captainQr: d.captainQr || "",
    entryUtr: d.entryUtr || "",
    checkedIn: d.checkedIn,
    trustScore: d.trustScore,
  }));
}

export async function dbRegisterSquad(
  squadName: string,
  captainUid: string,
  extra?: { captainPhone?: string; captainQr?: string; entryUtr?: string; checkedIn?: boolean }
): Promise<SquadRecord & { captainPhone?: string; captainQr?: string; entryUtr?: string }> {
  const isMongo = await connectMongoDB();
  if (!isMongo) {
    const dupUid = scrimStore.squads.some(
      (s) => s.captainUid.trim() === captainUid.trim()
    );
    if (dupUid) {
      throw new Error("Yeh Leader UID pehle se is match mein registered hai.");
    }
    const nextSlot = scrimStore.squads.length + 1;
    const newSquad: SquadRecord = {
      id: `sq-${Date.now()}`,
      slotNumber: nextSlot,
      name: squadName.trim().toUpperCase(),
      captainUid: captainUid.trim(),
      checkedIn: extra?.checkedIn ?? true,
      trustScore: 90,
    };
    scrimStore.squads.push(newSquad);
    scrimStore.results.push({
      squadId: newSquad.id,
      squadName: newSquad.name,
      slotNumber: newSquad.slotNumber,
      placement: Math.min(nextSlot, 12),
      kills: 0,
    });
    return newSquad;
  }

  const count = await SquadModel.countDocuments();
  const newSquad = {
    id: `sq-${Date.now()}`,
    slotNumber: count + 1,
    name: squadName.trim().toUpperCase(),
    captainUid: captainUid.trim(),
    captainPhone: extra?.captainPhone?.trim() || "",
    captainQr: extra?.captainQr || "",
    entryUtr: extra?.entryUtr?.trim() || "",
    checkedIn: extra?.checkedIn ?? true,
    trustScore: 90,
  };
  await SquadModel.create({
    squadId: newSquad.id,
    slotNumber: newSquad.slotNumber,
    name: newSquad.name,
    captainUid: newSquad.captainUid,
    captainPhone: newSquad.captainPhone,
    captainQr: newSquad.captainQr,
    entryUtr: newSquad.entryUtr,
    checkedIn: newSquad.checkedIn,
    trustScore: newSquad.trustScore,
  });
  return newSquad;
}

export async function dbGetVault(matchId = "ff-bermuda-night-01"): Promise<RoomVaultRecord> {
  const targetMatchId = matchId || "ff-bermuda-night-01";
  const isMongo = await connectMongoDB();
  if (!isMongo) {
    return scrimStore.vault;
  }
  const doc =
    (await VaultModel.findOne({ matchId: targetMatchId }).lean()) ||
    (targetMatchId !== "ff-bermuda-night-01"
      ? await VaultModel.findOne({ matchId: "ff-bermuda-night-01" }).lean()
      : null);
  if (!doc) {
    const initial: RoomVaultRecord = {
      matchId: targetMatchId,
      encrypted: encryptRoomCredentials("88492014", "FF2026"),
      authorizedSquadIds: [],
      revokedSquadIds: [],
      releaseTimeIso: new Date(Date.now() - 60_000).toISOString(),
      updatedBy: "organizer-ceo",
    };
    await VaultModel.create(initial);
    return initial;
  }
  return {
    matchId: doc.matchId,
    encrypted: doc.encrypted as EncryptedPayload,
    authorizedSquadIds: doc.authorizedSquadIds,
    revokedSquadIds: doc.revokedSquadIds,
    releaseTimeIso: doc.releaseTimeIso,
    updatedBy: doc.updatedBy,
  };
}

export async function dbUpdateVault(
  updates: Partial<RoomVaultRecord>,
  matchId = "ff-bermuda-night-01"
): Promise<RoomVaultRecord> {
  const targetMatchId = matchId || "ff-bermuda-night-01";
  const isMongo = await connectMongoDB();
  if (!isMongo) {
    Object.assign(scrimStore.vault, updates);
    return scrimStore.vault;
  }
  const doc = await VaultModel.findOneAndUpdate(
    { matchId: targetMatchId },
    { $set: updates },
    { upsert: true, new: true }
  ).lean();
  return {
    matchId: doc.matchId,
    encrypted: doc.encrypted as EncryptedPayload,
    authorizedSquadIds: doc.authorizedSquadIds,
    revokedSquadIds: doc.revokedSquadIds,
    releaseTimeIso: doc.releaseTimeIso,
    updatedBy: doc.updatedBy,
  };
}

export async function dbAddAuditLog(entry: AuditLogEntry): Promise<void> {
  const isMongo = await connectMongoDB();
  if (!isMongo) {
    scrimStore.auditLogs.unshift(entry);
    return;
  }
  await AuditLogModel.create({
    logId: entry.id,
    actorId: entry.actorId,
    action: entry.action,
    targetId: entry.targetId,
    metadata: entry.metadata,
    timestamp: entry.timestamp,
  });
}

export async function dbListAuditLogs(): Promise<AuditLogEntry[]> {
  const isMongo = await connectMongoDB();
  if (!isMongo) {
    return scrimStore.auditLogs.slice(0, 12);
  }
  const docs = await AuditLogModel.find().sort({ createdAt: -1 }).limit(12).lean();
  return docs.map((d) => ({
    id: d.logId,
    actorId: d.actorId,
    action: d.action as AuditLogEntry["action"],
    targetId: d.targetId,
    metadata: (d.metadata || {}) as Record<string, string>,
    timestamp: d.timestamp,
  }));
}

export async function dbGetSubscription(): Promise<OrganizerSubscription> {
  const isMongo = await connectMongoDB();
  if (!isMongo) {
    return scrimStore.subscription;
  }
  const doc = await SubscriptionModel.findOne({ orgKey: "default-org" }).lean();
  if (!doc) {
    return scrimStore.subscription;
  }
  return {
    planId: doc.planId,
    planName: doc.planName,
    priceInr: doc.priceInr,
    status: doc.status,
    expiresAt: doc.expiresAt,
    lobbiesLimit: doc.lobbiesLimit,
  };
}

export async function dbSaveSubscription(sub: OrganizerSubscription): Promise<OrganizerSubscription> {
  const isMongo = await connectMongoDB();
  if (!isMongo) {
    scrimStore.subscription = sub;
    return sub;
  }
  await SubscriptionModel.findOneAndUpdate(
    { orgKey: "default-org" },
    { $set: { ...sub, orgKey: "default-org" } },
    { upsert: true, new: true }
  );
  return sub;
}
