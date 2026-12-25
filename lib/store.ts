import { AuditLogEntry, ScrimUser } from "./auth-security";
import { EncryptedPayload, encryptRoomCredentials } from "./crypto-vault";
import { SquadMatchResult } from "./scoring";

export interface SquadRecord {
  id: string;
  slotNumber: number;
  name: string;
  captainUid: string;
  checkedIn: boolean;
  trustScore: number;
}

export interface RoomVaultRecord {
  matchId: string;
  encrypted: EncryptedPayload;
  authorizedSquadIds: string[];
  revokedSquadIds: string[];
  releaseTimeIso: string;
  updatedBy: string;
}

export interface OrganizerSubscription {
  planId: "FREE" | "PRO_MONTHLY" | "ORG_SEASON";
  planName: string;
  priceInr: number;
  status: "ACTIVE" | "FREE_TIER";
  expiresAt: string | null;
  lobbiesLimit: string;
}

// Global singleton store for local MVP / preview
const globalForStore = globalThis as unknown as {
  scrimStore?: {
    users: Map<string, ScrimUser>;
    uidIndex: Map<string, string>; // freeFireUid -> userId (1:1 lock)
    phoneIndex: Map<string, string>; // phoneNumber -> userId (1:1 lock)
    squads: SquadRecord[];
    vault: RoomVaultRecord;
    results: SquadMatchResult[];
    auditLogs: AuditLogEntry[];
    subscription: OrganizerSubscription;
  };
};

function createInitialStore() {
  const squads: SquadRecord[] = [];
  const defaultResults: SquadMatchResult[] = [];

  // Pre-seed encrypted room vault (empty until organizer whitelists squads)
  const vault: RoomVaultRecord = {
    matchId: "ff-bermuda-night-01",
    encrypted: encryptRoomCredentials("88492014", "FF2026"),
    authorizedSquadIds: [],
    revokedSquadIds: [],
    releaseTimeIso: new Date(Date.now() - 60_000).toISOString(),
    updatedBy: "organizer-ceo",
  };

  return {
    users: new Map<string, ScrimUser>(),
    uidIndex: new Map<string, string>(),
    phoneIndex: new Map<string, string>(),
    squads,
    vault,
    results: defaultResults,
    auditLogs: [
      {
        id: "log-init-1",
        actorId: "organizer-ceo",
        action: "VAULT_CREATED",
        targetId: "ff-bermuda-night-01",
        metadata: { encryption: "AES-256-GCM", authorizedCount: "4" },
        timestamp: new Date().toISOString(),
      },
    ] as AuditLogEntry[],
    subscription: {
      planId: "FREE",
      planName: "Starter (Free)",
      priceInr: 0,
      status: "FREE_TIER",
      expiresAt: null,
      lobbiesLimit: "2 Lobbies / Week",
    } as OrganizerSubscription,
  };
}

export const scrimStore = globalForStore.scrimStore ?? createInitialStore();
if (!globalForStore.scrimStore) {
  globalForStore.scrimStore = scrimStore;
}
