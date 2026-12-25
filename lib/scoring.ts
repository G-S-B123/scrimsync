/**
 * Free Fire Scoring Engine & WhatsApp Slot List Formatter.
 */

export const FF_PLACEMENT_POINTS: Record<number, number> = {
  1: 12, // Booyah!
  2: 9,
  3: 8,
  4: 7,
  5: 6,
  6: 5,
  7: 4,
  8: 3,
  9: 2,
  10: 1,
  11: 0,
  12: 0,
};

export interface SquadMatchResult {
  squadId: string;
  squadName: string;
  slotNumber: number;
  placement: number;
  kills: number;
}

export interface CalculatedStanding extends SquadMatchResult {
  placementPoints: number;
  killPoints: number;
  totalPoints: number;
  isBooyah: boolean;
}

export function calculateStandings(
  results: SquadMatchResult[],
  killMultiplier = 1
): CalculatedStanding[] {
  return results
    .map((entry) => {
      const placementPoints = FF_PLACEMENT_POINTS[entry.placement] ?? 0;
      const killPoints = entry.kills * killMultiplier;
      return {
        ...entry,
        placementPoints,
        killPoints,
        totalPoints: placementPoints + killPoints,
        isBooyah: entry.placement === 1,
      };
    })
    .sort((a, b) => {
      if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
      if (b.placementPoints !== a.placementPoints) return b.placementPoints - a.placementPoints;
      return b.kills - a.kills;
    });
}

export function formatInstaSlotList(
  tournamentTitle: string,
  mapName: string,
  timeLabel: string,
  slots: { slotNumber: number; squadName: string; checkedIn: boolean }[]
): string {
  const header = `🔥 ${tournamentTitle} 🔥\n🗺️ Map: ${mapName} | ⏰ ${timeLabel}\n\n📋 OFFICIAL INSTA SLOT LIST\n`;
  const lines =
    slots.length > 0
      ? slots
          .sort((a, b) => a.slotNumber - b.slotNumber)
          .map((s) => `Slot #${String(s.slotNumber).padStart(2, "0")} — ${s.squadName} ${s.checkedIn ? "✅" : "⏳"}`)
          .join("\n")
      : "No squads registered yet (0/12)";
  const footer = `\n\n🔐 Room ID & Pass unlocks 10 min before match on ScrimSync\n#FreeFire #Bermuda #ScrimSync`;
  return `${header}${lines}${footer}`;
}
