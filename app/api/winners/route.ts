import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { WinnerStateModel } from "@/lib/models";
import { connectMongoDB } from "@/lib/mongodb";
import { uploadQrToR2IfConfigured } from "@/lib/r2-storage";
import { checkRateLimit, sanitizeText } from "@/lib/security-shield";
import { scrimStore } from "@/lib/store";

export interface WinnerSlot {
  squadName: string;
  prize: string;
}

export interface WinnerAnnouncement {
  tournamentTitle: string;
  first: WinnerSlot;
  second: WinnerSlot;
  third: WinnerSlot;
  announcedAt: string;
}

export interface PrizeClaim {
  rank: "1st" | "2nd" | "3rd";
  squadName: string;
  leaderEmail: string;
  upiId: string;
  qrImage: string;
  status: "PENDING" | "PAID";
  utr?: string;
  submittedAt: string;
}

type ClaimKeys = Record<"1st" | "2nd" | "3rd", string>;

function makeKey(prefix: string): string {
  return `${prefix}-${crypto.randomInt(1000, 9999)}`;
}

async function loadWinnersState() {
  const s = scrimStore as unknown as {
    winnerAnnouncement?: WinnerAnnouncement | null;
    prizeClaims?: PrizeClaim[];
    claimKeys?: ClaimKeys | null;
  };
  if (s.winnerAnnouncement === undefined) s.winnerAnnouncement = null;
  if (!s.prizeClaims) s.prizeClaims = [];
  if (s.claimKeys === undefined) s.claimKeys = null;

  const isMongo = await connectMongoDB();
  if (isMongo) {
    const doc = await WinnerStateModel.findOne({ key: "current" }).lean();
    if (doc) {
      s.winnerAnnouncement = (doc.announcement as WinnerAnnouncement) || null;
      s.claimKeys = (doc.claimKeys as ClaimKeys) || null;
      s.prizeClaims = (doc.prizeClaims as PrizeClaim[]) || [];
    }
  }
  return s as {
    winnerAnnouncement: WinnerAnnouncement | null;
    prizeClaims: PrizeClaim[];
    claimKeys: ClaimKeys | null;
  };
}

async function saveWinnersState(state: {
  winnerAnnouncement: WinnerAnnouncement | null;
  prizeClaims: PrizeClaim[];
  claimKeys: ClaimKeys | null;
}) {
  const isMongo = await connectMongoDB();
  if (isMongo) {
    await WinnerStateModel.findOneAndUpdate(
      { key: "current" },
      {
        $set: {
          announcement: state.winnerAnnouncement,
          claimKeys: state.claimKeys,
          prizeClaims: state.prizeClaims,
        },
      },
      { upsert: true }
    );
  }
}

export async function GET(req: NextRequest) {
  const state = await loadWinnersState();
  const isOrganizer = req.nextUrl.searchParams.get("organizer") === "1";
  return NextResponse.json({
    announcement: state.winnerAnnouncement,
    claims: state.prizeClaims,
    ...(isOrganizer ? { claimKeys: state.claimKeys } : {}),
  });
}

export async function POST(req: NextRequest) {
  const limited = checkRateLimit(req, "winners_post", 12, 60_000);
  if (limited) return limited;

  try {
    const body = await req.json();
    const { action } = body as { action?: string };
    const state = await loadWinnersState();

    if (action === "announce") {
      const { tournamentTitle, first, second, third } = body as {
        tournamentTitle?: string;
        first?: WinnerSlot;
        second?: WinnerSlot;
        third?: WinnerSlot;
      };
      if (!first?.squadName?.trim()) {
        return NextResponse.json(
          { error: "Kam se kam 1st Winner ka naam daalein." },
          { status: 400 }
        );
      }
      state.winnerAnnouncement = {
        tournamentTitle: sanitizeText(tournamentTitle, 80) || "ScrimSync Night Series #14",
        first: { squadName: sanitizeText(first.squadName, 50), prize: sanitizeText(first.prize, 20) || "₹0" },
        second: {
          squadName: sanitizeText(second?.squadName, 50) || "TBD",
          prize: sanitizeText(second?.prize, 20) || "₹0",
        },
        third: {
          squadName: sanitizeText(third?.squadName, 50) || "TBD",
          prize: sanitizeText(third?.prize, 20) || "₹0",
        },
        announcedAt: new Date().toISOString(),
      };
      state.claimKeys = {
        "1st": makeKey("WIN1"),
        "2nd": makeKey("WIN2"),
        "3rd": makeKey("WIN3"),
      };
      state.prizeClaims = [];
      await saveWinnersState(state);
      return NextResponse.json({
        ok: true,
        announcement: state.winnerAnnouncement,
        claimKeys: state.claimKeys,
      });
    }

    if (action === "verify_key") {
      const { rank, claimKey } = body as {
        rank?: "1st" | "2nd" | "3rd";
        claimKey?: string;
      };
      if (!rank || !claimKey?.trim()) {
        return NextResponse.json(
          { error: "Apni rank aur Secret Key daalein." },
          { status: 400 }
        );
      }
      const expected = state.claimKeys?.[rank];
      if (!expected) {
        return NextResponse.json(
          { error: "Abhi winners announce nahi huye hain." },
          { status: 400 }
        );
      }
      if (claimKey.trim().toUpperCase() !== expected.toUpperCase()) {
        return NextResponse.json(
          { error: `Galat Key! ${rank} Winner ke liye sahi Secret Key daalein.` },
          { status: 403 }
        );
      }
      return NextResponse.json({ ok: true, rank });
    }

    if (action === "submit_claim") {
      const { rank, squadName, leaderEmail, upiId, qrImage, claimKey, isOrganizer } = body as {
        rank?: "1st" | "2nd" | "3rd";
        squadName?: string;
        leaderEmail?: string;
        upiId?: string;
        qrImage?: string;
        claimKey?: string;
        isOrganizer?: boolean;
      };
      if (!rank || (!upiId?.trim() && !qrImage)) {
        return NextResponse.json(
          { error: "UPI ID ya QR Code picture mein se kam se kam ek upload karein." },
          { status: 400 }
        );
      }
      if (!isOrganizer) {
        const expected = state.claimKeys?.[rank];
        if (!expected || !claimKey || claimKey.trim().toUpperCase() !== expected.toUpperCase()) {
          return NextResponse.json(
            { error: `Locked! ${rank} Winner ki sahi Secret Key daal kar pehle unlock karein.` },
            { status: 403 }
          );
        }
      }
      const existingPaid = state.prizeClaims.find(
        (c) => c.rank === rank && c.status === "PAID"
      );
      if (existingPaid) {
        return NextResponse.json(
          { error: `${rank} rank ka prize pehle hi PAID ho chuka hai.` },
          { status: 409 }
        );
      }
      const storedWinnerQr = await uploadQrToR2IfConfigured(
        qrImage,
        "winners",
        `${rank}-${squadName || "winner"}`
      );
      const claim: PrizeClaim = {
        rank,
        squadName: squadName?.trim() || `${rank} Winner`,
        leaderEmail: leaderEmail || "",
        upiId: upiId?.trim() || "",
        qrImage: storedWinnerQr || "",
        status: "PENDING",
        submittedAt: new Date().toISOString(),
      };
      state.prizeClaims = [
        ...state.prizeClaims.filter((c) => c.rank !== rank),
        claim,
      ];
      await saveWinnersState(state);
      return NextResponse.json({ ok: true, claim, claims: state.prizeClaims });
    }

    if (action === "mark_paid") {
      const { rank, utr } = body as { rank?: "1st" | "2nd" | "3rd"; utr?: string };
      state.prizeClaims = state.prizeClaims.map((c) =>
        c.rank === rank
          ? { ...c, status: "PAID", utr: utr?.trim() || `UPI_${Date.now().toString().slice(-6)}` }
          : c
      );
      await saveWinnersState(state);
      return NextResponse.json({ ok: true, claims: state.prizeClaims });
    }

    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
}
