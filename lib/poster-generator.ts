export interface PosterTournamentData {
  title: string;
  mode: string;
  map?: string;
  startsIn: string;
  formDeadline?: string;
  entry?: string;
  prize?: string;
  totalMatches?: number;
  firstPrize?: string;
  secondPrize?: string;
  thirdPrize?: string;
  organizerName?: string;
}

function hasVal(v?: string | null): boolean {
  const s = (v || "").trim();
  if (!s) return false;
  return !["₹0", "rs 0", "rs. 0", "0", "none", "n/a", "na", "-"].includes(s.toLowerCase());
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    const test = current ? `${current} ${w}` : w;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = w;
      if (lines.length === maxLines) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines;
}

export function generateEsportsPosterDataUrl(t: PosterTournamentData): string {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  const modeLower = (t.mode || "").toLowerCase();
  const accentA = modeLower.includes("1v1")
    ? "#ff6b35"
    : modeLower.includes("2v2")
      ? "#a855f7"
      : modeLower.includes("3v3")
        ? "#10b981"
        : "#00f0ff";
  const accentB = modeLower.includes("1v1")
    ? "#facc15"
    : modeLower.includes("2v2")
      ? "#00f0ff"
      : "#ff4655";

  // Dark esports gradient background
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#080c14");
  bg.addColorStop(0.5, "#101726");
  bg.addColorStop(1, "#090b12");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Glowing corner radial highlights
  const g1 = ctx.createRadialGradient(180, 180, 20, 180, 180, 520);
  g1.addColorStop(0, `${accentA}33`);
  g1.addColorStop(1, "transparent");
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, W, H);

  const g2 = ctx.createRadialGradient(W - 140, H - 220, 20, W - 140, H - 220, 520);
  g2.addColorStop(0, `${accentB}2b`);
  g2.addColorStop(1, "transparent");
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, W, H);

  // Subtle diagonal tactical grid
  ctx.strokeStyle = "rgba(255,255,255,0.035)";
  ctx.lineWidth = 2;
  for (let i = -H; i < W + H; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + H * 0.4, H);
    ctx.stroke();
  }

  // Outer frame
  drawRoundedRect(ctx, 36, 36, W - 72, H - 72, 34);
  ctx.strokeStyle = `${accentA}55`;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Top bar
  const topGrad = ctx.createLinearGradient(36, 36, W - 36, 36);
  topGrad.addColorStop(0, accentA);
  topGrad.addColorStop(0.5, "#facc15");
  topGrad.addColorStop(1, accentB);
  ctx.fillStyle = topGrad;
  ctx.fillRect(70, 36, W - 140, 8);

  // Header brand + mode pill
  ctx.fillStyle = "#facc15";
  ctx.font = "900 24px system-ui, -apple-system, sans-serif";
  ctx.fillText("SCRIMSYNC OFFICIAL ESPORTS", 78, 108);

  const modeBadge = `${(t.map || "BERMUDA").toUpperCase()} • ${(t.mode || "4v4 SQUAD").toUpperCase()}`;
  ctx.font = "800 22px system-ui, -apple-system, sans-serif";
  const badgeW = ctx.measureText(modeBadge).width + 44;
  drawRoundedRect(ctx, W - 78 - badgeW, 74, badgeW, 48, 14);
  ctx.fillStyle = "rgba(0,240,255,0.12)";
  ctx.fill();
  ctx.strokeStyle = accentA;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = accentA;
  ctx.fillText(modeBadge, W - 78 - badgeW + 22, 106);

  // Big Tournament Title
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 66px system-ui, -apple-system, sans-serif";
  const titleLines = wrapTextLines(ctx, (t.title || "FREE FIRE TOURNAMENT").toUpperCase(), W - 156, 2);
  let y = 215;
  for (const line of titleLines) {
    ctx.fillText(line, 78, y);
    y += 76;
  }

  // Schedule & 5-Min Grace Banner
  y += 10;
  const hasDeadline = Boolean((t.formDeadline || "").trim());
  drawRoundedRect(ctx, 78, y, W - 156, hasDeadline ? 104 : 86, 20);
  ctx.fillStyle = "rgba(255,255,255,0.06)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.14)";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = "#94a3b8";
  ctx.font = "700 18px system-ui, -apple-system, sans-serif";
  ctx.fillText("MATCH TIME", 108, y + 32);
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 30px system-ui, -apple-system, sans-serif";
  ctx.fillText(t.startsIn || "11:30 AM", 108, y + 66);
  if (hasDeadline) {
    ctx.fillStyle = "#00f0ff";
    ctx.font = "800 20px system-ui, -apple-system, sans-serif";
    ctx.fillText(`FORM CLOSES: ${t.formDeadline!.trim()}`, 108, y + 94);
  }

  const graceText = "⏱ 5-MIN MAX WAIT";
  ctx.font = "900 22px system-ui, -apple-system, sans-serif";
  const gw = ctx.measureText(graceText).width + 38;
  drawRoundedRect(ctx, W - 104 - gw, y + (hasDeadline ? 28 : 19), gw, 48, 12);
  ctx.fillStyle = "rgba(255,70,85,0.2)";
  ctx.fill();
  ctx.strokeStyle = "#ff4655";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#fda4af";
  ctx.fillText(graceText, W - 104 - gw + 19, y + (hasDeadline ? 60 : 51));

  y += hasDeadline ? 132 : 120;

  // Dynamic Info Cards (ONLY show filled fields!)
  const cards: Array<{ label: string; value: string; color: string; border: string }> = [];
  if (hasVal(t.entry)) {
    cards.push({ label: "ENTRY FEE", value: t.entry!.trim(), color: "#00f0ff", border: "rgba(0,240,255,0.4)" });
  }
  cards.push({
    label: "MATCHES",
    value: `${t.totalMatches || 1} ${(t.totalMatches || 1) === 1 ? "Match" : "Matches"}`,
    color: "#ffffff",
    border: "rgba(255,255,255,0.18)",
  });
  if (hasVal(t.prize)) {
    cards.push({ label: "PRIZE POOL", value: t.prize!.trim(), color: "#facc15", border: "rgba(250,204,21,0.45)" });
  }

  const gap = 20;
  const cardW = (W - 156 - gap * (cards.length - 1)) / cards.length;
  cards.forEach((c, idx) => {
    const cx = 78 + idx * (cardW + gap);
    drawRoundedRect(ctx, cx, y, cardW, 130, 22);
    ctx.fillStyle = "#0d131f";
    ctx.fill();
    ctx.strokeStyle = c.border;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = "#94a3b8";
    ctx.font = "800 20px system-ui, -apple-system, sans-serif";
    ctx.fillText(c.label, cx + 28, y + 45);
    ctx.fillStyle = c.color;
    ctx.font = "900 42px system-ui, -apple-system, sans-serif";
    ctx.fillText(c.value, cx + 28, y + 100);
  });

  y += 156;

  // Dynamic 1st / 2nd / 3rd Prize Pills (ONLY show filled ones!)
  const prizes: Array<{ label: string; value: string; color: string; bg: string }> = [];
  if (hasVal(t.firstPrize)) {
    prizes.push({ label: "🥇 1ST", value: t.firstPrize!.trim(), color: "#facc15", bg: "rgba(250,204,21,0.14)" });
  }
  if (hasVal(t.secondPrize)) {
    prizes.push({ label: "🥈 2ND", value: t.secondPrize!.trim(), color: "#00f0ff", bg: "rgba(0,240,255,0.12)" });
  }
  if (hasVal(t.thirdPrize)) {
    prizes.push({ label: "🥉 3RD", value: t.thirdPrize!.trim(), color: "#e2e8f0", bg: "rgba(255,255,255,0.08)" });
  }
  if (prizes.length > 0) {
    const pw = (W - 156 - gap * (prizes.length - 1)) / prizes.length;
    prizes.forEach((p, idx) => {
      const px = 78 + idx * (pw + gap);
      drawRoundedRect(ctx, px, y, pw, 86, 18);
      ctx.fillStyle = p.bg;
      ctx.fill();
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = p.color;
      ctx.font = "900 28px system-ui, -apple-system, sans-serif";
      ctx.fillText(`${p.label}: ${p.value}`, px + 24, y + 53);
    });
    y += 116;
  }

  // Crisp 1-Line 4v4 Esports Rulebook Box
  const ruleBoxH = H - y - 150;
  drawRoundedRect(ctx, 78, y, W - 156, ruleBoxH, 24);
  ctx.fillStyle = "rgba(13,19,31,0.92)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,70,85,0.35)";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = "#ff4655";
  ctx.font = "900 24px system-ui, -apple-system, sans-serif";
  ctx.fillText("OFFICIAL TOURNAMENT RULES", 108, y + 48);

  const rules = [
    "• Timing & Cutoff: Form deadline ke baad entry lock • Start pe sirf 5 min wait.",
    "• Device & 4v4: Mobile only • No Emulator, Grenade, Double Vector, Roof, Hack.",
    "• Revive/Tool: Forbidden revive ya tool pe team usi time out + No refund.",
    "• No Refund/Wrong QR: Room ID baad no refund • Galat QR pe repay nahi.",
    "• Net & Proof: Player net/crash pe rematch nahi • Dispute proof 5 min mein do.",
    "• 18+ Skill Game & UTR: 12-digit UTR verified • Organizer decision final.",
  ];
  ctx.fillStyle = "#e2e8f0";
  ctx.font = "700 23px system-ui, -apple-system, sans-serif";
  let ry = y + 96;
  const step = Math.min(48, Math.floor((ruleBoxH - 115) / rules.length));
  for (const r of rules) {
    ctx.fillText(r, 108, ry);
    ry += step;
  }

  // Footer CTA: IG Bio Download Link
  drawRoundedRect(ctx, 78, H - 128, W - 156, 72, 16);
  ctx.fillStyle = "rgba(0,240,255,0.1)";
  ctx.fill();
  ctx.strokeStyle = "rgba(0,240,255,0.35)";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = "#ffffff";
  ctx.font = "800 20px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    "📲 APP LINK IN INSTAGRAM BIO (@uk_02__bloody_) — TAP TO DOWNLOAD",
    104,
    H - 96
  );
  ctx.fillStyle = accentA;
  ctx.font = "800 18px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    `HOSTED BY ${(t.organizerName || "UK02 BLOODY").toUpperCase()}  •  scrimsync-red.vercel.app/ScrimSync.apk`,
    104,
    H - 68
  );

  return canvas.toDataURL("image/png");
}
