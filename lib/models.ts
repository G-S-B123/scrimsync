import mongoose, { Schema } from "mongoose";

// 1. User Schema (1:1 Phone & 1:1 Free Fire UID Unique Locks)
const UserSchema = new Schema(
  {
    userId: { type: String, required: true, unique: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    googleSub: { type: String, required: true },
    name: { type: String, required: true },
    phoneNumber: { type: String, unique: true, sparse: true },
    phoneVerified: { type: Boolean, default: false },
    freeFireUid: { type: String, unique: true, sparse: true },
    uidVerified: { type: Boolean, default: false },
    discordHandle: { type: String },
    role: { type: String, enum: ["PLAYER", "ORGANIZER", "ADMIN"], default: "PLAYER" },
    trustScore: { type: Number, default: 95 },
    deviceHash: { type: String },
  },
  { timestamps: true }
);

// 2. Squad Schema
const SquadSchema = new Schema(
  {
    squadId: { type: String, required: true, unique: true },
    tournamentId: { type: String, default: "ff-bermuda-night-01" },
    slotNumber: { type: Number, required: true },
    name: { type: String, required: true },
    captainUid: { type: String, required: true },
    captainPhone: { type: String, default: "" },
    captainQr: { type: String, default: "" },
    entryUtr: { type: String, default: "" },
    checkedIn: { type: Boolean, default: true },
    trustScore: { type: Number, default: 90 },
  },
  { timestamps: true }
);

// 3. Encrypted Room Vault Schema (AES-256-GCM)
const VaultSchema = new Schema(
  {
    matchId: { type: String, required: true, unique: true },
    encrypted: {
      ciphertext: { type: String, required: true },
      iv: { type: String, required: true },
      authTag: { type: String, required: true },
    },
    authorizedSquadIds: { type: [String], default: [] },
    revokedSquadIds: { type: [String], default: [] },
    releaseTimeIso: { type: String, required: true },
    updatedBy: { type: String, default: "organizer-ceo" },
  },
  { timestamps: true }
);

// 4. Audit Log Schema
const AuditLogSchema = new Schema(
  {
    logId: { type: String, required: true, unique: true },
    actorId: { type: String, required: true },
    action: { type: String, required: true },
    targetId: { type: String, required: true },
    metadata: { type: Schema.Types.Mixed, default: {} },
    timestamp: { type: String, required: true },
  },
  { timestamps: true }
);

// 5. Organizer Subscription Schema
const SubscriptionSchema = new Schema(
  {
    orgKey: { type: String, required: true, unique: true },
    planId: { type: String, enum: ["FREE", "PRO_MONTHLY", "ORG_SEASON"], default: "FREE" },
    planName: { type: String, default: "Starter (Free)" },
    priceInr: { type: Number, default: 0 },
    status: { type: String, enum: ["ACTIVE", "FREE_TIER"], default: "FREE_TIER" },
    expiresAt: { type: String, default: null },
    lobbiesLimit: { type: String, default: "2 Lobbies / Week" },
  },
  { timestamps: true }
);

export const UserModel = mongoose.models.User || mongoose.model("User", UserSchema);
export const SquadModel = mongoose.models.Squad || mongoose.model("Squad", SquadSchema);
export const VaultModel = mongoose.models.Vault || mongoose.model("Vault", VaultSchema);
export const AuditLogModel = mongoose.models.AuditLog || mongoose.model("AuditLog", AuditLogSchema);
export const SubscriptionModel =
  mongoose.models.Subscription || mongoose.model("Subscription", SubscriptionSchema);

const CustomTournamentSchema = new Schema(
  {
    tournamentId: { type: String, required: true, unique: true },
    leagueType: { type: String, default: "SMALL_LEAGUE" },
    title: { type: String, required: true },
    mode: { type: String, default: "4v4 Squad" },
    map: { type: String, default: "Bermuda" },
    entry: { type: String, default: "₹40" },
    hostUpi: { type: String, default: "" },
    hostQr: { type: String, default: "" },
    prize: { type: String, default: "₹80" },
    totalMatches: { type: Number, default: 1 },
    firstPrize: { type: String, default: "₹0" },
    secondPrize: { type: String, default: "₹0" },
    thirdPrize: { type: String, default: "₹0" },
    startsIn: { type: String, default: "Tonight 9:00 PM" },
    formDeadline: { type: String, default: "" },
    formDeadlineIso: { type: String, default: "" },
    posterUrl: { type: String, default: "" },
    fbPostId: { type: String, default: "" },
    igMediaId: { type: String, default: "" },
    status: { type: String, default: "OPEN" },
    slotsFilled: { type: Number, default: 0 },
    maxSlots: { type: Number, default: 12 },
    organizerName: { type: String, default: "Organizer" },
    winnerTeam: { type: String, default: "" },
    prizePoolPaid: { type: String, default: "" },
    resultScreenshot: { type: String, default: "" },
    completedAt: { type: String, default: "" },
  },
  { timestamps: true }
);

const WinnerStateSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    announcement: { type: Schema.Types.Mixed, default: null },
    claimKeys: { type: Schema.Types.Mixed, default: null },
    prizeClaims: { type: Schema.Types.Mixed, default: [] },
    defaultEntry: { type: Schema.Types.Mixed, default: { hostUpi: "", hostQr: "" } },
  },
  { timestamps: true }
);

export const CustomTournamentModel =
  mongoose.models.CustomTournament || mongoose.model("CustomTournament", CustomTournamentSchema);
export const WinnerStateModel =
  mongoose.models.WinnerState || mongoose.model("WinnerState", WinnerStateSchema);
