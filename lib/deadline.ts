export function isRegistrationClosed(formDeadlineIso?: string | null): boolean {
  const raw = (formDeadlineIso || "").trim();
  if (!raw) return false;
  const normalized =
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw) ? `${raw}:00+05:30` : raw;
  const ts = Date.parse(normalized);
  if (Number.isNaN(ts)) return false;
  return Date.now() > ts;
}

export function getDefault1015IstLocal(): string {
  const istNow = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  const y = istNow.getUTCFullYear();
  const m = String(istNow.getUTCMonth() + 1).padStart(2, "0");
  const d = String(istNow.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}T19:00`;
}

export function getTomorrow1030IstLocal(): string {
  return getDefault1015IstLocal();
}

/** Parses human time like "10:30 AM", "11:00 AM", "9:00 PM" into IST Date. */
export function parseMatchStartIst(
  timeStr?: string | null,
  createdAt?: string | Date | null
): Date | null {
  const s = (timeStr || "").trim();
  const m = /(\d{1,2}):(\d{2})\s*(am|pm)?/i.exec(s);
  if (!m) return null;
  let hh = parseInt(m[1], 10);
  const mm = parseInt(m[2], 10);
  const ap = (m[3] || "").toLowerCase();
  if (ap === "pm" && hh < 12) hh += 12;
  if (ap === "am" && hh === 12) hh = 0;

  const baseMs = createdAt ? new Date(createdAt).getTime() : Date.now();
  const istBase = new Date((Number.isNaN(baseMs) ? Date.now() : baseMs) + 5.5 * 60 * 60 * 1000);
  let targetUtcMs =
    Date.UTC(istBase.getUTCFullYear(), istBase.getUTCMonth(), istBase.getUTCDate(), hh, mm, 0) -
    5.5 * 60 * 60 * 1000;

  if (createdAt) {
    // If created after that time today, the match was meant for the next day
    if (s.toLowerCase().includes("tomorrow") || targetUtcMs < baseMs - 30 * 60 * 1000) {
      targetUtcMs += 24 * 3600 * 1000;
    }
  } else if (s.toLowerCase().includes("tomorrow") || Date.now() - targetUtcMs > 3 * 3600 * 1000) {
    targetUtcMs += 24 * 3600 * 1000;
  }
  return new Date(targetUtcMs);
}

/** Auto-expires live tournament 2 hours after match start time. */
export function isTournamentExpired(
  startsIn?: string | null,
  createdAt?: string | Date | null
): boolean {
  const start = parseMatchStartIst(startsIn, createdAt);
  if (!start) return false;
  return Date.now() > start.getTime() + 2 * 60 * 60 * 1000;
}

export function getPreMatchReleaseIso(startsIn?: string | null, minutesBefore = 20): string {
  const start = parseMatchStartIst(startsIn);
  if (!start) return new Date().toISOString();
  const releaseMs = Math.max(Date.now(), start.getTime() - minutesBefore * 60 * 1000);
  return new Date(releaseMs).toISOString();
}

export function getFiveMinBeforeMatchIso(startsIn?: string | null): string {
  return getPreMatchReleaseIso(startsIn, 20);
}
