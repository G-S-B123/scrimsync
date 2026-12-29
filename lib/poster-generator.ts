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
  bgSrc?: string;
  iconSrc?: string;
}

function hasVal(v?: string | null): boolean {
  const s = (v || "").trim();
  if (!s) return false;
  return !["₹0", "rs 0", "rs. 0", "0", "none", "n/a", "na", "-"].includes(s.toLowerCase());
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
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

export async function generateEsportsPosterDataUrl(
  t: PosterTournamentData
): Promise<string> {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  const [bgImg, iconImg] = await Promise.all([
    loadImage(t.bgSrc || "/poster-bg.jpg"),
    loadImage(t.iconSrc || "/icon.png"),
  ]);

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

  // 1. Base esports artwork background (or dark fallback)
  if (bgImg) {
    ctx.drawImage(bgImg, 0, 0, W, H);
    // Left-side subtle readability scrim + bottom dark gradient
    const leftGrad = ctx.createLinearGradient(0, 0, W * 0.62, 0);
    leftGrad.addColorStop(0, "rgba(7, 11, 20, 0.84)");
    leftGrad.addColorStop(0.65, "rgba(7, 11, 20, 0.35)");
    leftGrad.addColorStop(1, "rgba(7, 11, 20, 0.0)");
    ctx.fillStyle = leftGrad;
    ctx.fillRect(0, 0, W, 620);

    const bottomGrad = ctx.createLinearGradient(0, 440, 0, H);
    bottomGrad.addColorStop(0, "rgba(8, 12, 20, 0.0)");
    bottomGrad.addColorStop(0.24, "rgba(8, 12, 20, 0.86)");
    bottomGrad.addColorStop(1, "rgba(8, 12, 20, 0.98)");
    ctx.fillStyle = bottomGrad;
    ctx.fillRect(0, 440, W, H - 440);
  } else {
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#080c14");
    bg.addColorStop(1, "#090b12");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
  }

  // Outer frame + top accent bar
  drawRoundedRect(ctx, 32, 32, W - 64, H - 64, 30);
  ctx.strokeStyle = `${accentA}66`;
  ctx.lineWidth = 3;
  ctx.stroke();

  const topGrad = ctx.createLinearGradient(70, 32, W - 70, 32);
  topGrad.addColorStop(0, accentA);
  topGrad.addColorStop(0.5, "#facc15");
  topGrad.addColorStop(1, accentB);
  ctx.fillStyle = topGrad;
  ctx.fillRect(70, 32, W - 140, 7);

  // 2. Top Header: Real UK App Icon + Brand + Mode Pill
  if (iconImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(106, 98, 32, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(iconImg, 74, 66, 64, 64);
    ctx.restore();
    ctx.beginPath();
    ctx.arc(106, 98, 32, 0, Math.PI * 2);
    ctx.strokeStyle = accentA;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  ctx.fillStyle = "#facc15";
  ctx.font = "900 25px system-ui, -apple-system, sans-serif";
  ctx.fillText("SCRIMSYNC ESPORTS", iconImg ? 154 : 74, 96);
  ctx.fillStyle = "#cbd5e1";
  ctx.font = "700 17px system-ui, -apple-system, sans-serif";
  ctx.fillText("OFFICIAL FREE FIRE TOURNAMENT", iconImg ? 154 : 74, 120);

  const modeBadge = `${(t.map || "BERMUDA").toUpperCase()} • ${(t.mode || "4v4 SQUAD").toUpperCase()}`;
  ctx.font = "800 21px system-ui, -apple-system, sans-serif";
  const badgeW = ctx.measureText(modeBadge).width + 40;
  drawRoundedRect(ctx, W - 70 - badgeW, 70, badgeW, 48, 14);
  ctx.fillStyle = "rgba(8,12,20,0.78)";
  ctx.fill();
  ctx.strokeStyle = accentA;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = accentA;
  ctx.fillText(modeBadge, W - 70 - badgeW + 20, 101);

  // 3. Tournament Title (Left-aligned in upper-left so artwork fighters shine on the right!)
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.9)";
  ctx.shadowBlur = 18;
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 62px system-ui, -apple-system, sans-serif";
  const titleLines = wrapTextLines(ctx, (t.title || "FREE FIRE TOURNAMENT").toUpperCase(), 500, 3);
  let ty = 225;
  for (const line of titleLines) {
    ctx.fillText(line, 74, ty);
    ty += 70;
  }
  ctx.restore();

  // 4. Match Time + Form Closes + 5-Min Max Wait Bar
  let y = 515;
  const hasDeadline = Boolean((t.formDeadline || "").trim());
  drawRoundedRect(ctx, 70, y, W - 140, hasDeadline ? 104 : 86, 20);
  ctx.fillStyle = "rgba(13, 19, 31, 0.88)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.18)";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = "#94a3b8";
  ctx.font = "700 17px system-ui, -apple-system, sans-serif";
  ctx.fillText("MATCH TIME", 98, y + 31);
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 30px system-ui, -apple-system, sans-serif";
  ctx.fillText(t.startsIn || "11:30 AM", 98, y + 64);
  if (hasDeadline) {
    ctx.fillStyle = "#00f0ff";
    ctx.font = "800 20px system-ui, -apple-system, sans-serif";
    ctx.fillText(`FORM CLOSES: ${t.formDeadline!.trim()}`, 98, y + 92);
  }

  const graceText = "⏱ 5-MIN MAX WAIT";
  ctx.font = "900 21px system-ui, -apple-system, sans-serif";
  const gw = ctx.measureText(graceText).width + 36;
  drawRoundedRect(ctx, W - 96 - gw, y + (hasDeadline ? 28 : 19), gw, 48, 12);
  ctx.fillStyle = "rgba(255,70,85,0.24)";
  ctx.fill();
  ctx.strokeStyle = "#ff4655";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#fda4af";
  ctx.fillText(graceText, W - 96 - gw + 18, y + (hasDeadline ? 59 : 50));

  y += hasDeadline ? 124 : 106;

  // 5. Dynamic Info Cards (ONLY filled fields!)
  const cards: Array<{ label: string; value: string; color: string; border: string }> = [];
  if (hasVal(t.entry)) {
    cards.push({ label: "ENTRY FEE", value: t.entry!.trim(), color: "#00f0ff", border: "rgba(0,240,255,0.45)" });
  }
  cards.push({
    label: "MATCHES",
    value: `${t.totalMatches || 1} ${(t.totalMatches || 1) === 1 ? "Match" : "Matches"}`,
    color: "#ffffff",
    border: "rgba(255,255,255,0.2)",
  });
  if (hasVal(t.prize)) {
    cards.push({ label: "PRIZE POOL", value: t.prize!.trim(), color: "#facc15", border: "rgba(250,204,21,0.5)" });
  }

  const gap = 18;
  const cardW = (W - 140 - gap * (cards.length - 1)) / cards.length;
  cards.forEach((c, idx) => {
    const cx = 70 + idx * (cardW + gap);
    drawRoundedRect(ctx, cx, y, cardW, 118, 20);
    ctx.fillStyle = "rgba(13, 19, 31, 0.94)";
    ctx.fill();
    ctx.strokeStyle = c.border;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = "#94a3b8";
    ctx.font = "800 18px system-ui, -apple-system, sans-serif";
    ctx.fillText(c.label, cx + 24, y + 40);
    ctx.fillStyle = c.color;
    ctx.font = "900 40px system-ui, -apple-system, sans-serif";
    ctx.fillText(c.value, cx + 24, y + 92);
  });

  y += 136;

  // 6. Optional 1st / 2nd / 3rd Prize Pills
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
    const pw = (W - 140 - gap * (prizes.length - 1)) / prizes.length;
    prizes.forEach((p, idx) => {
      const px = 70 + idx * (pw + gap);
      drawRoundedRect(ctx, px, y, pw, 74, 16);
      ctx.fillStyle = p.bg;
      ctx.fill();
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = p.color;
      ctx.font = "900 26px system-ui, -apple-system, sans-serif";
      ctx.fillText(`${p.label}: ${p.value}`, px + 22, y + 47);
    });
    y += 94;
  }

  // 7. Crisp 1-Line Rules Box
  const ruleBoxH = H - y - 146;
  drawRoundedRect(ctx, 70, y, W - 140, ruleBoxH, 22);
  ctx.fillStyle = "rgba(11, 16, 26, 0.94)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,70,85,0.38)";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = "#ff4655";
  ctx.font = "900 22px system-ui, -apple-system, sans-serif";
  ctx.fillText("OFFICIAL TOURNAMENT RULES", 98, y + 42);

  const rules = [
    "• Timing & Cutoff: Form deadline ke baad entry lock • Start pe sirf 5 min wait.",
    "• Device & 4v4: Mobile only • No Emulator, Grenade, Double Vector, Roof, Hack.",
    "• Revive/Tool: Forbidden revive ya tool pe team usi time out + No refund.",
    "• No Refund/Wrong QR: Room ID baad no refund • Galat QR pe repay nahi.",
    "• Net & Proof: Player net/crash pe rematch nahi • Dispute proof 5 min mein do.",
    "• 18+ Skill Game & UTR: 12-digit UTR verified • Organizer decision final.",
  ];
  ctx.fillStyle = "#e2e8f0";
  ctx.font = "700 21px system-ui, -apple-system, sans-serif";
  let ry = y + 84;
  const step = Math.min(44, Math.floor((ruleBoxH - 96) / rules.length));
  for (const r of rules) {
    ctx.fillText(r, 98, ry);
    ry += step;
  }

  // 8. Footer CTA with App Icon
  drawRoundedRect(ctx, 70, H - 126, W - 140, 72, 16);
  ctx.fillStyle = "rgba(0,240,255,0.12)";
  ctx.fill();
  ctx.strokeStyle = "rgba(0,240,255,0.4)";
  ctx.lineWidth = 2;
  ctx.stroke();

  if (iconImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(108, H - 90, 22, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(iconImg, 86, H - 112, 44, 44);
    ctx.restore();
  }

  const fx = iconImg ? 144 : 96;
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 20px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    "📲 APP LINK IN INSTAGRAM BIO (@uk_02__bloody_) — TAP TO DOWNLOAD",
    fx,
    H - 95
  );
  ctx.fillStyle = accentA;
  ctx.font = "800 18px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    `HOSTED BY ${(t.organizerName || "UK02 BLOODY").toUpperCase()}  •  scrimsync-red.vercel.app/ScrimSync.apk`,
    fx,
    H - 67
  );

  return canvas.toDataURL("image/png");
}
