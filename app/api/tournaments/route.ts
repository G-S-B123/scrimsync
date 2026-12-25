import { NextRequest, NextResponse } from "next/server";
import { dbAddAuditLog, dbListSquads, dbRegisterSquad } from "@/lib/db-repo";
import { calculateStandings, formatInstaSlotList, SquadMatchResult } from "@/lib/scoring";
import { scrimStore } from "@/lib/store";

export async function GET() {
  const squads = await dbListSquads();
  const standings = calculateStandings(scrimStore.results);
  const instaSlotText = formatInstaSlotList(
    "SCRIMSYNC NIGHT SERIES #14",
    "Bermuda",
    "9:00 PM IST",
    squads.map((s) => ({
      slotNumber: s.slotNumber,
      squadName: s.name,
      checkedIn: s.checkedIn,
    }))
  );

  return NextResponse.json({
    tournament: {
      id: "ff-bermuda-night-01",
      title: "SCRIMSYNC NIGHT SERIES #14",
      map: "Bermuda",
      mode: "Squad (4v4)",
      timeLabel: "9:00 PM IST",
      maxSlots: 12,
    },
    squads,
    standings,
    instaSlotText,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action } = body as { action?: string };

    if (action === "register_squad") {
      const { squadName, captainUid } = body as { squadName?: string; captainUid?: string };
      if (!squadName || !captainUid) {
        return NextResponse.json({ error: "Squad name and Captain UID required." }, { status: 400 });
      }
      const newSquad = await dbRegisterSquad(squadName, captainUid);
      return NextResponse.json({ ok: true, squad: newSquad });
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
