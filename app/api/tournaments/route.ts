import { NextRequest, NextResponse } from "next/server";
import { dbAddAuditLog, dbListSquads, dbRegisterSquad } from "@/lib/db-repo";
import {
  CustomTournamentModel,
  SquadModel,
  VaultModel,
  WinnerStateModel,
} from "@/lib/models";
import { connectMongoDB } from "@/lib/mongodb";
import { uploadQrToR2IfConfigured } from "@/lib/r2-storage";
import { checkRateLimit, sanitizeText } from "@/lib/security-shield";
import { isRegistrationClosed, isTournamentExpired } from "@/lib/deadline";
import { calculateStandings, formatInstaSlotList, SquadMatchResult } from "@/lib/scoring";
import { scrimStore } from "@/lib/store";

function getDailySeriesNumber(): number {
  const istNow = new Date(
    new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" })
  );
  const start = new Date(2026, 11, 26);
  const today = new Date(istNow.getFullYear(), istNow.getMonth(), istNow.getDate());
  const diffDays = Math.floor((today.getTime() - start.getTime()) / 86400000);
  return 14 + Math.max(0, diffDays);
}

export async function GET(req: NextRequest) {
  const includeQr = req.nextUrl.searchParams.get("includeQr") === "1";
  const includeCompleted = req.nextUrl.searchParams.get("includeCompleted") === "1";
  const reqUid = req.nextUrl.searchParams.get("uid")?.trim() || "";
  const seriesTitle = `SCRIMSYNC NIGHT SERIES #${getDailySeriesNumber()}`;
  const squads = await dbListSquads();
  const contacts =
    (scrimStore as unknown as {
      squadContacts?: Record<string, { phone?: string; qr?: string; utr?: string }>;
    }).squadContacts || {};
  const enrichedSquads = squads.map((s) => {
    const isOwn = Boolean(reqUid && s.captainUid.trim() === reqUid);
    const showPrivate = includeQr || isOwn;
    return {
      ...s,
      captainPhone: showPrivate ? (s.captainPhone || contacts[s.id]?.phone || "") : "",
      captainQr: showPrivate ? (s.captainQr || contacts[s.id]?.qr || "") : "",
      entryUtr: showPrivate ? (s.entryUtr || contacts[s.id]?.utr || "") : "",
    };
  });
  const standings = calculateStandings(scrimStore.results);
  const instaSlotText = formatInstaSlotList(
    seriesTitle,
    "Bermuda",
    "9:00 PM IST",
    squads.map((s) => ({
      slotNumber: s.slotNumber,
      squadName: s.name,
      checkedIn: s.checkedIn,
    }))
  );

  const storeMeta = scrimStore as unknown as {
    customTournaments?: unknown[];
    defaultEntry?: { hostUpi?: string; hostQr?: string };
  };

  let customTournaments = storeMeta.customTournaments || [];
  let defaultEntry = storeMeta.defaultEntry || { hostUpi: "", hostQr: "" };

  const isMongo = await connectMongoDB();
  if (isMongo) {
    const [tDocs, wDoc] = await Promise.all([
      CustomTournamentModel.find().sort({ createdAt: -1 }).lean(),
      WinnerStateModel.findOne({ key: "current" }).lean(),
    ]);
    if (tDocs.length > 0) {
      const cleanOpt = (v?: string) => {
        const s = (v || "").trim();
        return ["₹0", "rs 0", "rs. 0", "0", "none", "n/a", "na", "-"].includes(s.toLowerCase()) ? "" : s;
      };
      customTournaments = tDocs
        .filter((t) => {
          const isDone = String(t.status || "").toUpperCase() === "COMPLETED";
          if (!includeCompleted && isDone) return false;
          if (!includeCompleted && isTournamentExpired(t.startsIn, (t as { createdAt?: Date }).createdAt)) return false;
          return true;
        })
        .map((t) => ({
        id: t.tournamentId,
        title: t.title,
        mode: t.mode,
        map: t.map,
        entry: cleanOpt(t.entry),
        hostUpi: cleanOpt(t.hostUpi),
        hostQr: t.hostQr || "",
        prize: cleanOpt(t.prize),
        totalMatches: t.totalMatches,
        firstPrize: cleanOpt(t.firstPrize),
        secondPrize: cleanOpt(t.secondPrize),
        thirdPrize: cleanOpt(t.thirdPrize),
        startsIn: t.startsIn,
        formDeadline: t.formDeadline || "",
        formDeadlineIso: t.formDeadlineIso || "",
        posterUrl: t.posterUrl || "",
        status: t.status,
        leagueType: (t as { leagueType?: string }).leagueType || "SMALL_LEAGUE",
        slotsFilled: t.slotsFilled,
        maxSlots: t.maxSlots || (String(t.mode || "").includes("1v1") ? 48 : 12),
        organizerName: t.organizerName,
        winnerTeam: (t as { winnerTeam?: string }).winnerTeam || "",
        prizePoolPaid: (t as { prizePoolPaid?: string }).prizePoolPaid || "",
        resultScreenshot: (t as { resultScreenshot?: string }).resultScreenshot || "",
        completedAt: (t as { completedAt?: string }).completedAt || "",
      }));
    } else if (!includeCompleted && Array.isArray(customTournaments)) {
      customTournaments = customTournaments.filter(
        (t) => String((t as { status?: string }).status || "").toUpperCase() !== "COMPLETED"
      );
    }
    if (wDoc?.defaultEntry) {
      defaultEntry = wDoc.defaultEntry;
    }
  }

  return NextResponse.json({
    tournament: {
      id: "ff-bermuda-night-01",
      title: seriesTitle,
      map: "Bermuda",
      mode: "Squad (4v4)",
      timeLabel: "9:00 PM IST",
      maxSlots: 12,
    },
    customTournaments,
    defaultEntry,
    squads: enrichedSquads,
    standings,
    instaSlotText,
  });
}

export async function POST(req: NextRequest) {
  const limited = checkRateLimit(req, "tournaments_post", 25, 60_000);
  if (limited) return limited;

  try {
    const body = await req.json();
    const { action } = body as { action?: string };

    if (action === "register_squad") {
      const { squadName: rawSquadName, captainUid: rawCaptainUid, captainPhone: rawPhone, captainQr, entryUtr: rawUtr, maxSlots } = body as {
        squadName?: string;
        captainUid?: string;
        captainPhone?: string;
        captainQr?: string;
        entryUtr?: string;
        maxSlots?: number;
      };
      const squadName = sanitizeText(rawSquadName, 50);
      const captainUid = sanitizeText(rawCaptainUid, 24);
      const captainPhone = sanitizeText(rawPhone, 20);
      const entryUtr = sanitizeText(rawUtr, 40);
      if (!squadName || !captainUid) {
        return NextResponse.json({ error: "Squad name and Captain UID required." }, { status: 400 });
      }
      const isMongoForCount = await connectMongoDB();
      const rawTournaments = isMongoForCount
        ? await CustomTournamentModel.find().sort({ createdAt: -1 }).lean()
        : ((scrimStore as unknown as { customTournaments?: Array<{ entry?: string; formDeadline?: string; formDeadlineIso?: string; status?: string; maxSlots?: number; mode?: string }> }).customTournaments || []);
      const liveTournaments = rawTournaments.filter(
        (t) => String(t.status || "").toUpperCase() !== "COMPLETED"
      );
      if (liveTournaments.length === 0) {
        return NextResponse.json(
          { error: "Abhi koi match live nahi hai. Organizer ke match launch karne ka wait karein." },
          { status: 400 }
        );
      }
      if (isRegistrationClosed(liveTournaments[0]?.formDeadlineIso)) {
        return NextResponse.json(
          {
            error: `Registration, Payment & UID deadline (${liveTournaments[0]?.formDeadline || "Cutoff"}) khatam ho chuki hai.`,
          },
          { status: 400 }
        );
      }
      const existing = await dbListSquads();
      const activeMax =
        Number(liveTournaments[0]?.maxSlots) ||
        Number(maxSlots) ||
        (String(liveTournaments[0]?.mode || "").includes("1v1") ? 48 : 12);
      const capLimit = activeMax;
      if (existing.length >= capLimit) {
        return NextResponse.json(
          { error: `Lobby Full! Saari ${capLimit} slots book ho chuki hain.` },
          { status: 409 }
        );
      }
      if (existing.some((s) => s.captainUid.trim() === captainUid.trim())) {
        return NextResponse.json(
          { error: "Yeh Leader Free Fire UID pehle se registered hai." },
          { status: 409 }
        );
      }
      if (
        captainPhone &&
        existing.some((s) => (s.captainPhone || "").trim() === captainPhone.trim())
      ) {
        return NextResponse.json(
          { error: "Is Phone / WhatsApp number se ek squad pehle se registered hai." },
          { status: 409 }
        );
      }
      if (
        existing.some(
          (s) => s.name.trim().toLowerCase() === squadName.trim().toLowerCase()
        )
      ) {
        return NextResponse.json(
          { error: "Is naam ki Squad pehle se registered hai. Alag naam daalein." },
          { status: 400 }
        );
      }
      const activeEntry = String(liveTournaments[0]?.entry || "").trim();
      const isPaidEntry =
        Boolean(activeEntry) &&
        !["₹0", "rs 0", "rs. 0", "0", "free", "free entry"].includes(activeEntry.toLowerCase()) &&
        !activeEntry.toLowerCase().includes("free");
      const cleanUtr = entryUtr?.trim() || "";
      const isFakePattern = (u: string) =>
        !/^\d{12}$/.test(u) ||
        /^(\d)\1{11}$/.test(u) ||
        "01234567890123456789".includes(u) ||
        "98765432109876543210".includes(u);
      if (isPaidEntry && !cleanUtr) {
        return NextResponse.json(
          { error: "Paid match ke liye 12-digit UPI UTR / Ref No. daalna zaroori hai." },
          { status: 400 }
        );
      }
      if (cleanUtr && isFakePattern(cleanUtr)) {
        return NextResponse.json(
          { error: "Invalid UTR! Real 12-digit UPI Reference / UTR Number daalein (random ya repeated digits allowed nahi)." },
          { status: 400 }
        );
      }
      if (
        cleanUtr &&
        existing.some((s) => (s.entryUtr || "").trim() === cleanUtr)
      ) {
        return NextResponse.json(
          { error: "Yeh 12-digit UPI UTR pehle hi use ho chuka hai. Fake/duplicate UTR par ban hoga." },
          { status: 400 }
        );
      }

      const storedCaptainQr = await uploadQrToR2IfConfigured(
        captainQr,
        "squads",
        captainUid
      );

      const newSquad = await dbRegisterSquad(squadName, captainUid, {
        captainPhone,
        captainQr: storedCaptainQr,
        entryUtr: cleanUtr,
        checkedIn: !isPaidEntry,
      });
      const storeRef = scrimStore as unknown as {
        squadContacts?: Record<string, { phone?: string; qr?: string; utr?: string }>;
      };
      if (!storeRef.squadContacts) storeRef.squadContacts = {};
      storeRef.squadContacts[newSquad.id] = {
        phone: captainPhone?.trim() || "",
        qr: storedCaptainQr || "",
        utr: cleanUtr,
      };
      return NextResponse.json({ ok: true, squad: newSquad });
    }

    if (action === "set_squad_status") {
      const { squadId, checkedIn } = body as { squadId?: string; checkedIn?: boolean };
      if (!squadId || typeof checkedIn !== "boolean") {
        return NextResponse.json({ error: "Invalid squad status request." }, { status: 400 });
      }
      const isMongo = await connectMongoDB();
      if (isMongo) {
        await SquadModel.updateOne({ squadId }, { $set: { checkedIn } });
        if (checkedIn) {
          await VaultModel.updateMany(
            {},
            { $addToSet: { authorizedSquadIds: squadId }, $pull: { revokedSquadIds: squadId } }
          );
        } else {
          await VaultModel.updateMany(
            {},
            { $pull: { authorizedSquadIds: squadId }, $addToSet: { revokedSquadIds: squadId } }
          );
        }
      } else {
        scrimStore.squads = scrimStore.squads.map((s) =>
          s.id === squadId ? { ...s, checkedIn } : s
        );
        if (checkedIn) {
          if (!scrimStore.vault.authorizedSquadIds.includes(squadId)) {
            scrimStore.vault.authorizedSquadIds.push(squadId);
          }
          scrimStore.vault.revokedSquadIds = scrimStore.vault.revokedSquadIds.filter(
            (id) => id !== squadId
          );
        } else {
          scrimStore.vault.authorizedSquadIds = scrimStore.vault.authorizedSquadIds.filter(
            (id) => id !== squadId
          );
        }
      }
      return NextResponse.json({ ok: true });
    }

    if (action === "create_tournament") {
      const {
        tournamentId: editTournamentId,
        leagueType,
        title,
        mode,
        timeLabel,
        formDeadline,
        formDeadlineIso,
        maxSlots,
        totalMatches,
        entryFee,
        hostUpi,
        hostQr,
        prize,
        firstPrize,
        secondPrize,
        thirdPrize,
        organizerName,
      } = body as {
        title?: string;
        leagueType?: "SMALL_LEAGUE" | "GRAND_LEAGUE";
        tournamentId?: string;
        mode?: string;
        timeLabel?: string;
        formDeadline?: string;
        formDeadlineIso?: string;
        maxSlots?: number;
        totalMatches?: number;
        entryFee?: string;
        hostUpi?: string;
        hostQr?: string;
        prize?: string;
        firstPrize?: string;
        secondPrize?: string;
        thirdPrize?: string;
        organizerName?: string;
      };
      if (!title) {
        return NextResponse.json({ error: "Tournament title is required." }, { status: 400 });
      }
      const storeRef = scrimStore as unknown as {
        customTournaments?: Array<{
          id: string;
          title: string;
          mode: string;
          map: string;
          entry: string;
          hostUpi?: string;
          hostQr?: string;
          prize: string;
          totalMatches: number;
          firstPrize: string;
          secondPrize: string;
          thirdPrize: string;
          startsIn: string;
          formDeadline?: string;
          formDeadlineIso?: string;
          status: string;
          slotsFilled: number;
          maxSlots: number;
          organizerName: string;
        }>;
        defaultEntry?: { hostUpi?: string; hostQr?: string };
      };
      if (!storeRef.customTournaments) storeRef.customTournaments = [];
      const storedHostQr = await uploadQrToR2IfConfigured(
        hostQr,
        "hosts",
        title.trim()
      );
      const cleanLeague = leagueType === "GRAND_LEAGUE" ? "GRAND_LEAGUE" : "SMALL_LEAGUE";
      const resolvedMaxSlots =
        Number(maxSlots) && Number(maxSlots) < 999
          ? Number(maxSlots)
          : cleanLeague === "SMALL_LEAGUE"
            ? 2
            : String(mode || "").includes("1v1")
              ? 48
              : 12;
      const created = {
        id: `org_${Date.now()}`,
        leagueType: cleanLeague,
        title: title.trim(),
        mode: mode || "4v4 Squad",
        map: "Bermuda",
        entry: entryFee?.trim() || "",
        hostUpi: hostUpi?.trim() || "",
        hostQr: storedHostQr || "",
        prize: prize?.trim() || "",
        totalMatches: Number(totalMatches) || 1,
        firstPrize: firstPrize?.trim() || "",
        secondPrize: secondPrize?.trim() || "",
        thirdPrize: thirdPrize?.trim() || "",
        startsIn: sanitizeText(timeLabel, 40) || "11:30 AM",
        formDeadline: sanitizeText(formDeadline, 40) || "",
        formDeadlineIso: sanitizeText(formDeadlineIso, 40) || "",
        status: "OPEN",
        slotsFilled: 0,
        maxSlots: resolvedMaxSlots,
        organizerName: sanitizeText(organizerName, 48) || "Organizer",
      };
      storeRef.customTournaments.unshift(created);

      const isMongo = await connectMongoDB();
      if (isMongo) {
        const activeBefore = await CustomTournamentModel.countDocuments({
          status: { $ne: "COMPLETED" },
        });
        if (activeBefore === 0) {
          await SquadModel.deleteMany({});
          scrimStore.squads = [];
          scrimStore.results = [];
        }
        await CustomTournamentModel.create({
          tournamentId: created.id,
          leagueType: created.leagueType,
          title: created.title,
          mode: created.mode,
          map: created.map,
          entry: created.entry,
          hostUpi: created.hostUpi,
          hostQr: created.hostQr,
          prize: created.prize,
          totalMatches: created.totalMatches,
          firstPrize: created.firstPrize,
          secondPrize: created.secondPrize,
          thirdPrize: created.thirdPrize,
          startsIn: created.startsIn,
          formDeadline: created.formDeadline,
          formDeadlineIso: created.formDeadlineIso,
          status: created.status,
          slotsFilled: created.slotsFilled,
          maxSlots: created.maxSlots,
          organizerName: created.organizerName,
        });
      }

      await dbAddAuditLog({
        id: `log_${Date.now()}`,
        actorId: organizerName || "organizer",
        action: "VAULT_CREATED",
        targetId: created.id,
        metadata: { event: "TOURNAMENT_CREATED", title: created.title, mode: created.mode },
        timestamp: new Date().toISOString(),
      });
      return NextResponse.json({ ok: true, tournament: created });
    }

    if (action === "update_tournament") {
      const {
        tournamentId,
        title,
        mode,
        timeLabel,
        formDeadline,
        formDeadlineIso,
        totalMatches,
        entryFee,
        hostUpi,
        hostQr,
        prize,
        firstPrize,
        secondPrize,
        thirdPrize,
      } = body as {
        tournamentId?: string;
        title?: string;
        mode?: string;
        timeLabel?: string;
        formDeadline?: string;
        formDeadlineIso?: string;
        totalMatches?: number;
        entryFee?: string;
        hostUpi?: string;
        hostQr?: string;
        prize?: string;
        firstPrize?: string;
        secondPrize?: string;
        thirdPrize?: string;
      };
      if (!tournamentId || !title) {
        return NextResponse.json({ error: "tournamentId and title required." }, { status: 400 });
      }
      const storedHostQr = await uploadQrToR2IfConfigured(hostQr, "hosts", title.trim());
      const updates = {
        title: title.trim(),
        mode: mode || "4v4 Squad",
        entry: entryFee?.trim() || "",
        hostUpi: hostUpi?.trim() || "",
        ...(storedHostQr ? { hostQr: storedHostQr } : {}),
        prize: prize?.trim() || "",
        totalMatches: Number(totalMatches) || 1,
        firstPrize: firstPrize?.trim() || "",
        secondPrize: secondPrize?.trim() || "",
        thirdPrize: thirdPrize?.trim() || "",
        startsIn: sanitizeText(timeLabel, 40) || "11:30 AM",
        formDeadline: sanitizeText(formDeadline, 40) || "",
        formDeadlineIso: sanitizeText(formDeadlineIso, 40) || "",
      };
      const storeRef = scrimStore as unknown as {
        customTournaments?: Array<Record<string, unknown>>;
      };
      if (storeRef.customTournaments) {
        storeRef.customTournaments = storeRef.customTournaments.map((t) =>
          t.id === tournamentId ? { ...t, ...updates } : t
        );
      }
      const isMongo = await connectMongoDB();
      if (isMongo) {
        await CustomTournamentModel.updateOne({ tournamentId }, { $set: updates });
      }
      return NextResponse.json({ ok: true, tournament: { id: tournamentId, ...updates } });
    }

    if (action === "delete_tournament") {
      const { tournamentId } = body as { tournamentId?: string };
      const storeRef = scrimStore as unknown as {
        customTournaments?: Array<{ id: string }>;
      };
      if (storeRef.customTournaments && tournamentId) {
        storeRef.customTournaments = storeRef.customTournaments.filter(
          (t) => t.id !== tournamentId
        );
      }
      const isMongo = await connectMongoDB();
      if (isMongo && tournamentId) {
        await CustomTournamentModel.deleteOne({ tournamentId });
      }
      return NextResponse.json({ ok: true });
    }

    if (action === "update_results") {
      const { results } = body as { results?: SquadMatchResult[] };
      if (Array.isArray(results)) {
        scrimStore.results = results;
        await dbAddAuditLog({
          id: `log_${Date.now()}`,
          actorId: "organizer-ceo",
          action: "POINTS_UPDATED",
          targetId: "ff-bermuda-night-01",
          metadata: { teamsUpdated: String(results.length) },
          timestamp: new Date().toISOString(),
        });
      }
      return NextResponse.json({ ok: true, standings: calculateStandings(scrimStore.results) });
    }

    if (action === "reset_lobby") {
      const storeRef = scrimStore as unknown as {
        squadContacts?: Record<string, { phone?: string; qr?: string; utr?: string }>;
        winnerAnnouncement?: unknown;
        prizeClaims?: unknown[];
        claimKeys?: unknown;
      };
      scrimStore.squads = [];
      scrimStore.results = [];
      storeRef.squadContacts = {};
      storeRef.winnerAnnouncement = null;
      storeRef.prizeClaims = [];
      storeRef.claimKeys = null;
      scrimStore.vault.authorizedSquadIds = [];
      scrimStore.vault.revokedSquadIds = [];

      const isMongo = await connectMongoDB();
      if (isMongo) {
        await Promise.all([
          SquadModel.deleteMany({}),
          VaultModel.updateOne(
            { matchId: "ff-bermuda-night-01" },
            { $set: { authorizedSquadIds: [], revokedSquadIds: [] } }
          ),
          WinnerStateModel.findOneAndUpdate(
            { key: "current" },
            {
              $set: {
                winnerAnnouncement: null,
                prizeClaims: [],
                claimKeys: null,
              },
            },
            { upsert: true }
          ),
        ]);
      }

      await dbAddAuditLog({
        id: `log_${Date.now()}`,
        actorId: "organizer-ceo",
        action: "VAULT_CREATED",
        targetId: "ff-bermuda-night-01",
        metadata: { event: "LOBBY_RESET" },
        timestamp: new Date().toISOString(),
      });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid request." },
      { status: 400 }
    );
  }
}
