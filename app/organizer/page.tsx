"use client";

import Link from "next/link";
import React, { useEffect, useState } from "react";

interface Squad {
  id: string;
  slotNumber: number;
  name: string;
  captainUid: string;
  checkedIn: boolean;
  trustScore: number;
}

interface AuditLog {
  id: string;
  actorId: string;
  action: string;
  targetId: string;
  timestamp: string;
}

interface PlanInfo {
  planId: "FREE" | "PRO_MONTHLY" | "ORG_SEASON";
  planName: string;
  priceInr: number;
  lobbiesLimit: string;
  features: string[];
}

interface CurrentSub {
  planId: "FREE" | "PRO_MONTHLY" | "ORG_SEASON";
  planName: string;
  priceInr: number;
  status: "ACTIVE" | "FREE_TIER";
  expiresAt: string | null;
  lobbiesLimit: string;
}

export default function OrganizerDashboard() {
  const [orgName, setOrgName] = useState("UK02 Official");
  const [tournamentTitle] = useState("ScrimSync Night Series #14");
  const [squads, setSquads] = useState<Squad[]>([]);
  const [authorizedSquadIds, setAuthorizedSquadIds] = useState<string[]>([]);
  const [roomIdInput, setRoomIdInput] = useState("88492014");
  const [roomPassInput, setRoomPassInput] = useState("FF2026");
  const [cipherPreview, setCipherPreview] = useState("");
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [saveMsg, setSaveMsg] = useState("");

  // Subscription State
  const [currentSub, setCurrentSub] = useState<CurrentSub | null>(null);
  const [plans, setPlans] = useState<PlanInfo[]>([]);
  const [subMsg, setSubMsg] = useState("");

  async function loadOrganizerData() {
    const [tRes, vRes, sRes] = await Promise.all([
      fetch("/api/tournaments"),
      fetch("/api/vault"),
      fetch("/api/subscription"),
    ]);
    if (tRes.ok) {
      const tData = await tRes.json();
      setSquads(tData.squads || []);
    }
    if (vRes.ok) {
      const vData = await vRes.json();
      setAuthorizedSquadIds(vData.authorizedSquadIds || []);
      setAuditLogs(vData.auditLogs || []);
      setCipherPreview(vData.encryptedPreview?.ciphertextSample || "");
    }
    if (sRes.ok) {
      const sData = await sRes.json();
      setCurrentSub(sData.current);
      setPlans(sData.plans || []);
    }
  }

  useEffect(() => {
    loadOrganizerData();
  }, []);

  function toggleSquadWhitelist(squadId: string) {
    setAuthorizedSquadIds((prev) =>
      prev.includes(squadId) ? prev.filter((id) => id !== squadId) : [...prev, squadId]
    );
  }

  async function handleActivatePlan(planId: "FREE" | "PRO_MONTHLY" | "ORG_SEASON") {
    setSubMsg("");
    const res = await fetch("/api/subscription", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ planId, upiRef: `UPI_${Date.now().toString().slice(-6)}` }),
    });
    const data = await res.json();
    if (res.ok) {
      setCurrentSub(data.subscription);
      setSubMsg(`✓ ${data.message}`);
      await loadOrganizerData();
    }
  }

  async function handleSaveVault(e: React.FormEvent) {
    e.preventDefault();
    setSaveMsg("");
    const res = await fetch("/api/vault", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        roomId: roomIdInput,
        password: roomPassInput,
        authorizedSquadIds,
        releaseMinutesFromNow: 0,
      }),
    });
    if (res.ok) {
      setSaveMsg("✓ Room ID & Password AES-256 encrypted! Sirf selected Team Leaders ko dikhega.");
      await loadOrganizerData();
    }
  }

  return (
    <div className="min-h-screen bg-[#09080f] text-white pb-16">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-purple-500/20 bg-[#09080f]/95 backdrop-blur-md">
        <div className="mx-auto max-w-5xl px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img
              src="/uk-icon.svg"
              alt="UK Gaming Logo"
              className="h-9 w-9 drop-shadow-[0_0_10px_rgba(0,180,255,0.4)]"
            />
            <div>
              <h1 className="font-extrabold text-sm tracking-tight">
                ScrimSync <span className="text-amber-300 text-xs ml-1">ORGANIZER</span>
              </h1>
              <p className="text-[11px] text-purple-200/60">
                Host Control & Subscription
              </p>
            </div>
          </div>

          <Link
            href="/"
            className="rounded-xl bg-[#141122] hover:bg-purple-900/40 border border-purple-500/30 px-3.5 py-1.5 text-xs font-bold text-purple-100"
          >
            ← Back to App
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 space-y-6">
        {/* Host Summary & Current Plan Banner */}
        <section className="rounded-3xl border border-purple-500/30 bg-gradient-to-br from-[#231546] via-[#141122] to-[#0d0b16] p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="text-[11px] font-bold text-amber-300 uppercase">
              Organization Host
            </span>
            <div className="flex flex-wrap items-center gap-3">
              <input
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                className="rounded-xl bg-[#09080f] border border-purple-500/30 px-3 py-1.5 text-sm font-bold text-white"
              />
              <span className="rounded-full bg-purple-600/30 border border-purple-400/40 px-3 py-1 text-xs font-bold text-amber-300">
                Plan: {currentSub?.planName ?? "Starter (Free)"}
              </span>
            </div>
          </div>

          <div className="text-right">
            <p className="text-xs text-purple-200/70">Active Lobby: {tournamentTitle}</p>
            <p className="text-xs font-bold text-emerald-300 mt-0.5">
              {currentSub?.lobbiesLimit ?? "2 Lobbies / Week"}
              {currentSub?.expiresAt &&
                ` • Valid till ${new Date(currentSub.expiresAt).toLocaleDateString("en-IN")}`}
            </p>
          </div>
        </section>

        {/* ORGANIZER SUBSCRIPTION PLANS */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold text-white">
              Organizer Subscription Plans
            </h2>
            {subMsg && (
              <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-3 py-1 text-xs font-bold text-emerald-300">
                {subMsg}
              </span>
            )}
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {plans.map((plan) => {
              const isCurrent = currentSub?.planId === plan.planId;
              const isPro = plan.planId === "PRO_MONTHLY";
              return (
                <div
                  key={plan.planId}
                  className={`rounded-3xl p-5 flex flex-col justify-between space-y-4 border ${
                    isCurrent
                      ? "border-amber-400 bg-[#1c1535]"
                      : isPro
                        ? "border-purple-500/50 bg-[#141122]"
                        : "border-purple-500/20 bg-[#141122]"
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-purple-200">
                        {plan.planName}
                      </span>
                      {isPro && (
                        <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-[10px] font-black text-slate-950">
                          POPULAR
                        </span>
                      )}
                    </div>
                    <div>
                      <span className="text-2xl font-black text-white font-mono-tabular">
                        ₹{plan.priceInr}
                      </span>
                      <span className="text-xs text-purple-200/60 ml-1">
                        {plan.planId === "FREE"
                          ? "/ forever"
                          : plan.planId === "PRO_MONTHLY"
                            ? "/ month"
                            : "/ 3 months"}
                      </span>
                    </div>
                    <ul className="space-y-1.5 text-xs text-purple-100/80">
                      {plan.features.map((f) => (
                        <li key={f}>✓ {f}</li>
                      ))}
                    </ul>
                  </div>

                  <button
                    onClick={() => handleActivatePlan(plan.planId)}
                    disabled={isCurrent}
                    className={`w-full rounded-2xl py-2.5 text-xs font-black transition ${
                      isCurrent
                        ? "bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 cursor-default"
                        : isPro
                          ? "bg-gradient-to-r from-amber-400 to-yellow-300 hover:from-amber-300 hover:to-yellow-200 text-slate-950"
                          : "bg-purple-600 hover:bg-purple-500 text-white"
                    }`}
                  >
                    {isCurrent
                      ? "Current Active Plan"
                      : plan.priceInr === 0
                        ? "Switch to Free"
                        : `Activate ₹${plan.priceInr}`}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Room Vault & Audit Logs */}
        <div className="grid gap-6 md:grid-cols-2">
          <form
            onSubmit={handleSaveVault}
            className="rounded-3xl border border-purple-500/25 bg-[#141122] p-5 space-y-4"
          >
            <div>
              <h2 className="text-base font-extrabold">Room ID & Password Vault (AES-256)</h2>
              <p className="text-xs text-purple-200/60 mt-1">
                Ciphertext: <code className="text-amber-300 font-mono-tabular">{cipherPreview}</code>
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-purple-200/70 block mb-1">Custom Room ID</label>
                <input
                  value={roomIdInput}
                  onChange={(e) => setRoomIdInput(e.target.value)}
                  className="w-full rounded-2xl bg-[#0d0b16] border border-purple-500/25 px-3 py-2 text-sm font-mono-tabular text-white"
                />
              </div>
              <div>
                <label className="text-xs text-purple-200/70 block mb-1">Room Password</label>
                <input
                  value={roomPassInput}
                  onChange={(e) => setRoomPassInput(e.target.value)}
                  className="w-full rounded-2xl bg-[#0d0b16] border border-purple-500/25 px-3 py-2 text-sm font-mono-tabular text-white"
                />
              </div>
            </div>

            <div>
              <label className="text-xs text-purple-200/70 block mb-2">
                Authorized Team Leaders:
              </label>
              <div className="grid grid-cols-2 gap-2">
                {squads.map((sq) => {
                  const checked = authorizedSquadIds.includes(sq.id);
                  return (
                    <button
                      type="button"
                      key={sq.id}
                      onClick={() => toggleSquadWhitelist(sq.id)}
                      className={`text-left rounded-2xl px-3 py-2 text-xs border transition ${
                        checked
                          ? "bg-purple-600/25 border-purple-400 text-amber-300 font-bold"
                          : "bg-[#0d0b16] border-purple-500/20 text-purple-200/60"
                      }`}
                    >
                      {checked ? "✓ " : "○ "} {sq.name}
                      <span className="block text-[10px] text-purple-200/50 font-mono-tabular">
                        UID: {sq.captainUid}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {saveMsg && (
              <div className="rounded-2xl bg-emerald-500/15 border border-emerald-500/40 px-3 py-2 text-xs text-emerald-300">
                {saveMsg}
              </div>
            )}

            <button
              type="submit"
              className="w-full rounded-2xl bg-purple-600 hover:bg-purple-500 text-white font-extrabold py-2.5 text-xs"
            >
              Encrypt & Push to Selected Leaders
            </button>
          </form>

          <div className="rounded-3xl border border-purple-500/25 bg-[#141122] p-5 space-y-4">
            <div>
              <h2 className="text-base font-extrabold">Security & Billing Audit Logs</h2>
              <p className="text-xs text-purple-200/60 mt-1">
                Live log of Room Vault views, UID locks, and Subscription activations.
              </p>
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto">
              {auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="text-xs font-mono-tabular bg-[#0d0b16] border border-purple-500/20 rounded-2xl px-3 py-2 text-purple-100 flex justify-between"
                >
                  <span>
                    <strong className="text-amber-300">{log.action}</strong> • {log.targetId}
                  </span>
                  <span className="text-purple-200/50">
                    {new Date(log.timestamp).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
