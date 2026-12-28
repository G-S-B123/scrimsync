export function isRegistrationClosed(formDeadlineIso?: string | null): boolean {
  const raw = (formDeadlineIso || "").trim();
  if (!raw) return false;
  // Treat naive datetime-local strings (YYYY-MM-DDTHH:mm) as IST (+05:30)
  const normalized =
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw) ? `${raw}:00+05:30` : raw;
  const ts = Date.parse(normalized);
  if (Number.isNaN(ts)) return false;
  return Date.now() > ts;
}

export function getTomorrow1030IstLocal(): string {
  const now = new Date();
  const istMs = now.getTime() + 5.5 * 60 * 60 * 1000;
  const istTomorrow = new Date(istMs + 24 * 60 * 60 * 1000);
  const y = istTomorrow.getUTCFullYear();
  const m = String(istTomorrow.getUTCMonth() + 1).padStart(2, "0");
  const d = String(istTomorrow.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}T10:30`;
}
