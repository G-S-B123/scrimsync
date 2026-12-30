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

function drawSkewedRibbon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  skew = 16
) {
  ctx.beginPath();
  ctx.moveTo(x + skew, y);
  ctx.lineTo(x + w + skew, y);
  ctx.lineTo(x + w - skew, y + h);
  ctx.lineTo(x - skew, y + h);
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

  const lowerTitle = (t.title || "").toLowerCase();
  const isWinter = lowerTitle.includes("winter") || lowerTitle.includes("frost") || lowerTitle.includes("snow") || lowerTitle.includes("cold") || lowerTitle.includes("frozen");
  const isEvening = (t.startsIn || "").toLowerCase().includes("pm") || lowerTitle.includes("evening") || lowerTitle.includes("night");
  const chosenBg =
    t.bgSrc ||
    (isWinter
      ? "/ff-winterlands.jpg"
      : lowerTitle.includes("custom") || lowerTitle.includes("duel") || lowerTitle.includes("1v1")
        ? "/ff-custom-clash.jpg"
        : isEvening
          ? "/ff-cobra-mp40.jpg"
          : "/poster-bg.jpg");
  const [bgImg, iconImg] = await Promise.all([
    loadImage(chosenBg),
    loadImage(t.iconSrc || "/icon.png"),
  ]);

  // 1. Full-bleed Free Fire MAX artwork with proportional cover crop & cinematic vignette
  if (bgImg) {
    const scale = Math.max(W / bgImg.width, H / bgImg.height);
    const dw = bgImg.width * scale;
    const dh = bgImg.height * scale;
    ctx.drawImage(bgImg, (W - dw) / 2, (H - dh) / 2, dw, dh);
    // Warm orange/gold & cyan Free Fire esports lighting overlay
    const topScrim = ctx.createLinearGradient(0, 0, 0, 340);
    topScrim.addColorStop(0, "rgba(6, 9, 16, 0.88)");
    topScrim.addColorStop(1, "rgba(6, 9, 16, 0.0)");
    ctx.fillStyle = topScrim;
    ctx.fillRect(0, 0, W, 340);

    const botScrim = ctx.createLinearGradient(0, 560, 0, H);
    botScrim.addColorStop(0, "rgba(6, 9, 16, 0.0)");
    botScrim.addColorStop(0.28, "rgba(6, 9, 16, 0.88)");
    botScrim.addColorStop(1, "rgba(6, 9, 16, 0.99)");
    ctx.fillStyle = botScrim;
    ctx.fillRect(0, 560, W, H - 560);
  } else {
    ctx.fillStyle = "#080c14";
    ctx.fillRect(0, 0, W, H);
  }

  // Fiery diagonal speed slashes for pro esports flyer energy
  ctx.save();
  ctx.strokeStyle = "rgba(250, 204, 21, 0.14)";
  ctx.lineWidth = 4;
  for (let i = -200; i < W + 300; i += 140) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i - 260, H);
    ctx.stroke();
  }
  ctx.restore();

  // Outer glowing esports border
  ctx.strokeStyle = "rgba(250, 204, 21, 0.45)";
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 20, W - 40, H - 40);

  // 2. TOP HEADER: Centered/Balanced UK App Icon + Organizer Brand + Mode Ribbon
  if (iconImg) {
    ctx.save();
    ctx.shadowColor = "rgba(0, 240, 255, 0.65)";
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.arc(92, 82, 34, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(iconImg, 58, 48, 68, 68);
    ctx.restore();
    ctx.beginPath();
    ctx.arc(92, 82, 34, 0, Math.PI * 2);
    ctx.strokeStyle = "#00f0ff";
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  ctx.fillStyle = "#facc15";
  ctx.font = "900 22px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    `${(t.organizerName || "UK02 BLOODY").toUpperCase()} PRESENTS`,
    iconImg ? 142 : 56,
    78
  );
  ctx.fillStyle = "#e2e8f0";
  ctx.font = "800 17px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    isWinter ? "FREE FIRE INDIA • WINTERLANDS EDITION" : "FREE FIRE INDIA • OFFICIAL CUSTOM TOURNAMENT",
    iconImg ? 142 : 56,
    102
  );

  const modeBadge = `${(t.map || "BERMUDA").toUpperCase()} • ${(t.mode || "4v4 SQUAD").toUpperCase()}`;
  ctx.font = "900 21px system-ui, -apple-system, sans-serif";
  const bw = ctx.measureText(modeBadge).width + 44;
  drawSkewedRibbon(ctx, W - 64 - bw, 56, bw, 46, 12);
  ctx.fillStyle = "#ff4655";
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.fillText(modeBadge, W - 64 - bw + 22, 87);

  // 3. MASSIVE 3D METALLIC / GOLD TITLE BANNER
  ctx.save();
  ctx.textAlign = "center";
  ctx.shadowColor = "rgba(0, 0, 0, 0.95)";
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 6;
  ctx.font = "900 72px system-ui, -apple-system, sans-serif";
  const titleLines = wrapTextLines(
    ctx,
    (t.title || "UK02 MORNING CLASH #1").toUpperCase(),
    W - 140,
    2
  );
  let ty = 192;
  for (const line of titleLines) {
    const tGrad = ctx.createLinearGradient(0, ty - 58, 0, ty + 8);
    tGrad.addColorStop(0, "#ffffff");
    tGrad.addColorStop(0.55, "#fef08a");
    tGrad.addColorStop(1, "#f59e0b");
    ctx.strokeStyle = "#090d16";
    ctx.lineWidth = 10;
    ctx.strokeText(line, W / 2, ty);
    ctx.fillStyle = tGrad;
    ctx.fillText(line, W / 2, ty);
    ty += 76;
  }
  ctx.restore();

  // 4. HERO PRIZE POOL & ENTRY RIBBONS (Lower-center over dramatic gradient, leaving fighters clear!)
  let y = 720;

  if (hasVal(t.prize)) {
    // Huge Glowing Gold Prize Pool Centerpiece
    drawSkewedRibbon(ctx, 130, y, W - 260, 108, 22);
    const pGrad = ctx.createLinearGradient(130, y, W - 130, y + 108);
    pGrad.addColorStop(0, "#b45309");
    pGrad.addColorStop(0.5, "#facc15");
    pGrad.addColorStop(1, "#ea580c");
    ctx.fillStyle = pGrad;
    ctx.fill();
    ctx.strokeStyle = "#fef08a";
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.save();
    ctx.textAlign = "center";
    ctx.fillStyle = "#1c1917";
    ctx.font = "900 22px system-ui, -apple-system, sans-serif";
    ctx.fillText("🏆 WINNER PRIZE POOL", W / 2, y + 34);
    ctx.font = "900 56px system-ui, -apple-system, sans-serif";
    ctx.fillText(t.prize!.trim(), W / 2, y + 92);
    ctx.restore();
    y += 128;
  }

  // Optional 1st/2nd/3rd breakdown (only if filled)
  const subPrizes: string[] = [];
  if (hasVal(t.firstPrize)) subPrizes.push(`🥇 1ST: ${t.firstPrize!.trim()}`);
  if (hasVal(t.secondPrize)) subPrizes.push(`🥈 2ND: ${t.secondPrize!.trim()}`);
  if (hasVal(t.thirdPrize)) subPrizes.push(`🥉 3RD: ${t.thirdPrize!.trim()}`);
  if (subPrizes.length > 0) {
    ctx.save();
    ctx.textAlign = "center";
    ctx.fillStyle = "#fde047";
    ctx.font = "900 26px system-ui, -apple-system, sans-serif";
    ctx.fillText(subPrizes.join("   •   "), W / 2, y + 24);
    ctx.restore();
    y += 46;
  }

  // Slanted Match Info Ribbons: Entry | Matches | Match Time | Form Closes
  const pills: Array<{ label: string; val: string; bg: string; fg: string }> = [];
  if (hasVal(t.entry)) {
    pills.push({ label: "ENTRY", val: t.entry!.trim(), bg: "#00f0ff", fg: "#06101a" });
  }
  pills.push({
    label: "FORMAT",
    val: `${t.totalMatches || 1} ${(t.totalMatches || 1) === 1 ? "MATCH" : "MATCHES"}`,
    bg: "#1e293b",
    fg: "#ffffff",
  });
  pills.push({
    label: "START",
    val: (t.startsIn || "11:30 AM").toUpperCase(),
    bg: "#ff4655",
    fg: "#ffffff",
  });
  if ((t.formDeadline || "").trim()) {
    pills.push({
      label: "FORM CUTOFF",
      val: t.formDeadline!.trim().toUpperCase(),
      bg: "#facc15",
      fg: "#0f172a",
    });
  }

  const gap = 22;
  const totalW = W - 120;
  const pw = (totalW - gap * (pills.length - 1)) / pills.length;
  pills.forEach((p, idx) => {
    const px = 60 + idx * (pw + gap);
    drawSkewedRibbon(ctx, px, y, pw, 82, 12);
    ctx.fillStyle = p.bg;
    ctx.fill();
    ctx.save();
    ctx.textAlign = "center";
    ctx.fillStyle = p.fg;
    ctx.font = "800 16px system-ui, -apple-system, sans-serif";
    ctx.fillText(p.label, px + pw / 2, y + 28);
    ctx.font = "900 28px system-ui, -apple-system, sans-serif";
    ctx.fillText(p.val, px + pw / 2, y + 66);
    ctx.restore();
  });

  y += 108;

  // 5. FULL OFFICIAL RULES STRIP
  drawSkewedRibbon(ctx, 76, y, W - 152, 40, 10);
  ctx.fillStyle = "#ff4655";
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 20px system-ui, -apple-system, sans-serif";
  ctx.fillText("⚡ OFFICIAL RULES: 5-MIN WAIT  •  MOBILE ONLY  •  12-DIGIT UTR VERIFIED", 96, y + 27);

  y += 56;
  ctx.fillStyle = "#e2e8f0";
  ctx.font = "700 18px system-ui, -apple-system, sans-serif";
  const shortRules = [
    "• MOBILE ONLY: No Emulator, No Hack/Panel, No Teaming (Permanent Ban)",
    "• BANS: No Grenade, No Double Vector, No Roof Camping, No Forbidden Revive/Tool",
    "• NO REFUND AFTER ROOM ID • Fake UTR / Unknown UID / Room Leak = Squad Ban",
    "• NET/CALL/CRASH = Player Risk (No Rematch) • 5-Min Screen-Rec Proof Rule",
    "• PRIZE: Leader QR/UPI par milega • Custom Settings & Organizer Decision FINAL",
  ];
  for (const r of shortRules) {
    ctx.fillText(r, 76, y);
    y += 28;
  }

  // 6. BOTTOM APP DOWNLOAD BAR WITH UK ICON
  drawSkewedRibbon(ctx, 74, H - 122, W - 148, 72, 14);
  ctx.fillStyle = "rgba(0, 240, 255, 0.14)";
  ctx.fill();
  ctx.strokeStyle = "#00f0ff";
  ctx.lineWidth = 2.5;
  ctx.stroke();

  if (iconImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(114, H - 86, 24, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(iconImg, 90, H - 110, 48, 48);
    ctx.restore();
  }

  const fx = iconImg ? 154 : 98;
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 21px system-ui, -apple-system, sans-serif";
  ctx.fillText("📲 APP LINK IN INSTAGRAM BIO (@uk_02__bloody_) — TAP TO DOWNLOAD", fx, H - 92);
  ctx.fillStyle = "#facc15";
  ctx.font = "800 18px system-ui, -apple-system, sans-serif";
  ctx.fillText("DOWNLOAD NOW: scrimsync-red.vercel.app/ScrimSync.apk", fx, H - 64);

  return canvas.toDataURL("image/png");
}

export interface WinnerPosterData {
  tournamentTitle: string;
  winnerTeam: string;
  teamColor: "BLUE" | "RED";
  prizePool: string;
  payoutUtr?: string;
  organizerName?: string;
}

export async function generateWinnerPosterDataUrl(data: WinnerPosterData): Promise<string> {
  const W = 1080;
  const H = 1080;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  const isBlue = data.teamColor === "BLUE";
  const primary = isBlue ? "#00d4ff" : "#ff4655";
  const secondary = isBlue ? "#2563eb" : "#b91c1c";
  const badgeBg = isBlue ? "rgba(0, 212, 255, 0.20)" : "rgba(255, 70, 85, 0.22)";

  const [bgImg, iconImg] = await Promise.all([
    loadImage(isBlue ? "/ff-winterlands.jpg" : "/ff-cobra-mp40.jpg"),
    loadImage("/icon.png"),
  ]);

  ctx.fillStyle = "#080b12";
  ctx.fillRect(0, 0, W, H);

  if (bgImg) {
    ctx.save();
    ctx.globalAlpha = 0.45;
    const scale = Math.max(W / bgImg.width, H / bgImg.height);
    const dw = bgImg.width * scale;
    const dh = bgImg.height * scale;
    ctx.drawImage(bgImg, (W - dw) / 2, (H - dh) / 2, dw, dh);
    ctx.restore();
  }

  const grad = ctx.createRadialGradient(W / 2, H * 0.42, 60, W / 2, H * 0.42, 620);
  grad.addColorStop(0, isBlue ? "rgba(37, 99, 235, 0.42)" : "rgba(185, 28, 28, 0.42)");
  grad.addColorStop(1, "rgba(8, 11, 18, 0.94)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = primary;
  ctx.lineWidth = 6;
  ctx.strokeRect(26, 26, W - 52, H - 52);

  // Header Badge
  drawSkewedRibbon(ctx, 290, 74, 500, 56, 14);
  ctx.fillStyle = secondary;
  ctx.fill();
  ctx.strokeStyle = primary;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 24px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("🏆 OFFICIAL MATCH CHAMPION", W / 2, 110);

  // Tournament Title
  ctx.fillStyle = "#cbd5e1";
  ctx.font = "800 30px system-ui, -apple-system, sans-serif";
  ctx.fillText(data.tournamentTitle.toUpperCase().slice(0, 44), W / 2, 190);

  // Team Side Pill
  drawSkewedRibbon(ctx, 320, 240, 440, 54, 12);
  ctx.fillStyle = badgeBg;
  ctx.fill();
  ctx.strokeStyle = primary;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = primary;
  ctx.font = "900 25px system-ui, -apple-system, sans-serif";
  ctx.fillText(isBlue ? "🔵 BLUE TEAM WINNER" : "🔴 RED TEAM WINNER", W / 2, 276);

  // Trophy + Winner Team Name
  ctx.fillStyle = "#facc15";
  ctx.font = "900 120px system-ui, -apple-system, sans-serif";
  ctx.fillText("🏆", W / 2, 435);

  ctx.fillStyle = "#ffffff";
  ctx.font = "900 68px system-ui, -apple-system, sans-serif";
  ctx.fillText((data.winnerTeam || "CHAMPION").toUpperCase().slice(0, 22), W / 2, 540);

  // Prize Pool Box
  drawSkewedRibbon(ctx, 210, 600, 660, 125, 16);
  ctx.fillStyle = "rgba(15, 23, 42, 0.90)";
  ctx.fill();
  ctx.strokeStyle = "#facc15";
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = "#94a3b8";
  ctx.font = "800 22px system-ui, -apple-system, sans-serif";
  ctx.fillText("TOTAL PRIZE WON", W / 2, 644);
  ctx.fillStyle = "#facc15";
  ctx.font = "900 56px system-ui, -apple-system, sans-serif";
  ctx.fillText(data.prizePool || "₹0", W / 2, 706);

  // Verified Payout Status
  drawSkewedRibbon(ctx, 240, 770, 600, 68, 12);
  ctx.fillStyle = "rgba(16, 185, 129, 0.18)";
  ctx.fill();
  ctx.strokeStyle = "#34d399";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#6ee7b7";
  ctx.font = "900 24px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    data.payoutUtr ? `✓ PRIZE PAID  •  UTR: ${data.payoutUtr}` : "✓ VERIFIED TOURNAMENT RESULT",
    W / 2,
    812
  );

  // Footer
  ctx.textAlign = "left";
  if (iconImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(104, H - 84, 28, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(iconImg, 76, H - 112, 56, 56);
    ctx.restore();
  }
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 24px system-ui, -apple-system, sans-serif";
  ctx.fillText(`HOSTED BY ${(data.organizerName || "UK_02_BLOODY").toUpperCase()}`, 152, H - 86);
  ctx.fillStyle = primary;
  ctx.font = "800 20px system-ui, -apple-system, sans-serif";
  ctx.fillText("SCRIMSYNC ESPORTS • PLAY FAIR • WIN REAL", 152, H - 56);

  return canvas.toDataURL("image/png");
}
