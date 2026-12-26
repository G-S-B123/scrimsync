import { NextRequest, NextResponse } from "next/server";
import { dbAddAuditLog, dbListSquads, dbRegisterSquad } from "@/lib/db-repo";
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

export async function GET() {
  const seriesTitle = `SCRIMSYNC NIGHT SERIES #${getDailySeriesNumber()}`;
  const squads = await dbListSquads();
  const contacts =
    (scrimStore as unknown as {
      squadContacts?: Record<string, { phone?: string; qr?: string; utr?: string }>;
    }).squadContacts || {};
  const enrichedSquads = squads.map((s) => ({
    ...s,
    captainPhone: s.captainPhone || contacts[s.id]?.phone || "",
    captainQr: s.captainQr || contacts[s.id]?.qr || "",
    entryUtr: s.entryUtr || contacts[s.id]?.utr || "",
  }));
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
  return NextResponse.json({
    tournament: {
      id: "ff-bermuda-night-01",
      title: seriesTitle,
      map: "Bermuda",
      mode: "Squad (4v4)",
      timeLabel: "9:00 PM IST",
      maxSlots: 12,
    },
    customTournaments: storeMeta.customTournaments || [],
    defaultEntry: storeMeta.defaultEntry || { hostUpi: "", hostQr: "" },
    squads: enrichedSquads,
    standings,
    instaSlotText,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action } = body as { action?: string };

    if (action === "register_squad") {
      const { squadName, captainUid, captainPhone, captainQr, entryUtr } = body as {
        squadName?: string;
        captainUid?: string;
        captainPhone?: string;
        captainQr?: string;
        entryUtr?: string;
      };
      if (!squadName || !captainUid) {
        return NextResponse.json({ error: "Squad name and Captain UID required." }, { status: 400 });
      }
      const newSquad = await dbRegisterSquad(squadName, captainUid, {
        captainPhone,
        captainQr,
        entryUtr,
      });
      const storeRef = scrimStore as unknown as {
        squadContacts?: Record<string, { phone?: string; qr?: string; utr?: string }>;
      };
      if (!storeRef.squadContacts) storeRef.squadContacts = {};
      storeRef.squadContacts[newSquad.id] = {
        phone: captainPhone?.trim() || "",
        qr: captainQr || "",
        utr: entryUtr?.trim() || "",
      };
      return NextResponse.json({ ok: true, squad: newSquad });
    }

    if (action === "create_tournament") {
      const {
        title,
        mode,
        timeLabel,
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
        mode?: string;
        timeLabel?: string;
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
          status: string;
          slotsFilled: number;
          maxSlots: number;
          organizerName: string;
        }>;
        defaultEntry?: { hostUpi?: string; hostQr?: string };
      };
      if (!storeRef.customTournaments) storeRef.customTournaments = [];
      if (hostUpi?.trim() || hostQr) {
        storeRef.defaultEntry = {
          hostUpi: hostUpi?.trim() || storeRef.defaultEntry?.hostUpi || "",
          hostQr: hostQr || storeRef.defaultEntry?.hostQr || "",
        };
      }
      const created = {
        id: `org_${Date.now()}`,
        title: title.trim(),
        mode: mode || "4v4 Squad",
        map: "Bermuda",
        entry: entryFee?.trim() || "Free Entry",
        hostUpi: hostUpi?.trim() || "",
        hostQr: hostQr || "",
        prize: prize?.trim() || "₹0",
        totalMatches: Number(totalMatches) || 1,
        firstPrize: firstPrize?.trim() || "₹0",
        secondPrize: secondPrize?.trim() || "₹0",
        thirdPrize: thirdPrize?.trim() || "₹0",
        startsIn: timeLabel || "Tonight 9:00 PM",
        status: "OPEN",
        slotsFilled: 0,
        maxSlots: Number(maxSlots) || 12,
        organizerName: organizerName || "Organizer",
      };
      storeRef.customTournaments.unshift(created);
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

    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
}
