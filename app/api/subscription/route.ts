import { NextRequest, NextResponse } from "next/server";
import { dbAddAuditLog, dbGetSubscription, dbSaveSubscription } from "@/lib/db-repo";

export const SUBSCRIPTION_PLANS = [
  {
    planId: "FREE" as const,
    planName: "Starter Pass",
    priceInr: 10,
    durationDays: 7,
    lobbiesLimit: "2 Lobbies / Week",
    features: ["2 Bermuda Lobbies / Week", "Basic Slot List", "Manual Points"],
  },
  {
    planId: "PRO_MONTHLY" as const,
    planName: "Pro Organizer",
    priceInr: 299,
    durationDays: 30,
    lobbiesLimit: "Unlimited Lobbies",
    features: [
      "Unlimited Bermuda Lobbies",
      "AES-256 Room Vault + Leader Watermark",
      "1-Click HD Result Poster (PNG)",
      "Insta Auto Slot List",
    ],
  },
  {
    planId: "ORG_SEASON" as const,
    planName: "Esports Org (3 Months)",
    priceInr: 799,
    durationDays: 90,
    lobbiesLimit: "Unlimited + Multi-Host",
    features: [
      "Everything in Pro Organizer",
      "Multi-Admin Host Team",
      "Custom Org Logo on Posters",
      "Priority Anti-Smurf Audit Logs",
    ],
  },
];

export async function GET() {
  const current = await dbGetSubscription();
  return NextResponse.json({
    current,
    plans: SUBSCRIPTION_PLANS,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { planId, upiRef } = body as {
      planId?: "FREE" | "PRO_MONTHLY" | "ORG_SEASON";
      upiRef?: string;
    };

    const chosen = SUBSCRIPTION_PLANS.find((p) => p.planId === planId);
    if (!chosen) {
      return NextResponse.json({ error: "Invalid subscription plan." }, { status: 400 });
    }

    const cleanUtr = String(upiRef || "").trim();
    if (chosen.priceInr > 0 && cleanUtr.length < 8) {
      return NextResponse.json(
        { error: "Valid UPI UTR / Transaction ID is required after QR payment." },
        { status: 400 },
      );
    }

    const expiresAt =
      chosen.durationDays > 0
        ? new Date(Date.now() + chosen.durationDays * 86_400_000).toISOString()
        : null;

    const updated = await dbSaveSubscription({
      planId: chosen.planId,
      planName: chosen.planName,
      priceInr: chosen.priceInr,
      status: chosen.priceInr > 0 ? "ACTIVE" : "FREE_TIER",
      expiresAt,
      lobbiesLimit: chosen.lobbiesLimit,
    });

    await dbAddAuditLog({
      id: `log_${Date.now()}`,
      actorId: "organizer-ceo",
      action: "VAULT_CREATED",
      targetId: `PLAN_${chosen.planId}`,
      metadata: {
        price: `₹${chosen.priceInr}`,
        upiRef: upiRef || "DEMO_UPI_INSTANT",
      },
      timestamp: new Date().toISOString(),
    });

    return NextResponse.json({
      ok: true,
      subscription: updated,
      message: `${chosen.planName} activated!`,
    });
  } catch {
    return NextResponse.json({ error: "Failed to update subscription." }, { status: 400 });
  }
}
