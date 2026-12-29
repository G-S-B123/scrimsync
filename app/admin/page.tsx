"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { App as CapacitorApp } from "@capacitor/app";
import { Activity, Database, Lock, RefreshCw, Shield, Trophy, Users } from "lucide-react";

interface AdminOverview {
  source: string;
  users: Array<{
    id: string;
    name: string;
    email: string;
    role: string;
    trustScore: number;
    createdAt?: string;
  }>;
  squads: Array<{
    id: string;
    slotNumber: number;
    name: string;
    captainUid: string;
    captainPhone?: string;
    captainQr?: string;
    entryUtr?: string;
    checkedIn: boolean;
  }>;
  auditLogs: Array<{
    id: string;
    actorId: string;
    action: string;
    targetId: string;
    timestamp: string;
  }>;
  subscription: { planName: string; priceInr: number; lobbiesLimit: string } | null;
  customTournaments: Array<{
    id: string;
    title: string;
    mode: string;
    startsIn: string;
    maxSlots: number;
    entry?: string;
    prize?: string;
  }>;
  winnerAnnouncement: {
    tournamentTitle: string;
    first: { squadName: string; prize: string };
    second: { squadName: string; prize: string };
    third: { squadName: string; prize: string };
  } | null;
  prizeClaims: Array<{
    rank: string;
    squadName: string;
    upiId: string;
    qrImage?: string;
    utr?: string;
    status: string;
    submittedAt?: string;
  }>;
}

export default function AdminDashboard() {
  const router = useRouter();
  const [adminKey, setAdminKey] = useState("");
  const [savedKey, setSavedKey] = useState("");
  const [authError, setAuthError] = useState("");
  const [loading, setLoading] = useState(false);
  const [roleUpdatingId, setRoleUpdatingId] = useState<string | null>(null);
  const [adminActionBusy, setAdminActionBusy] = useState(false);
  const [data, setData] = useState<AdminOverview | null>(null);
  const [tab, setTab] = useState<"users" | "payments" | "matches" | "squads" | "logs">("users");

  async function fetchOverview(keyToUse: string) {
    setLoading(true);
    setAuthError("");
    try {
      const res = await fetch("/api/admin/overview", {
        headers: { "x-admin-key": keyToUse },
      });
      const json = await res.json();
      if (!res.ok) {
        setAuthError(json.error || "Invalid Admin Key.");
        setData(null);
        localStorage.removeItem("scrimsync_admin_key");
        setSavedKey("");
      } else {
        setData(json);
        setSavedKey(keyToUse);
        localStorage.setItem("scrimsync_admin_key", keyToUse);
      }
    } catch {
      setAuthError("Could not reach admin server.");
    } finally {
      setLoading(false);
    }
  }

  async function handleToggleUserRole(userId: string, nextRole: "PLAYER" | "ORGANIZER") {
    if (!savedKey || roleUpdatingId) return;
    setRoleUpdatingId(userId);
    try {
      const res = await fetch("/api/admin/overview", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-key": savedKey,
        },
        body: JSON.stringify({ action: "set_user_role", userId, role: nextRole }),
      });
      if (res.ok) {
        await fetchOverview(savedKey);
      }
    } finally {
      setRoleUpdatingId(null);
    }
  }

  async function handleAdminAction(payload: Record<string, unknown>) {
    if (!savedKey || adminActionBusy) return;
    setAdminActionBusy(true);
    try {
      const res = await fetch("/api/admin/overview", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-key": savedKey,
        },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        await fetchOverview(savedKey);
      }
    } finally {
      setAdminActionBusy(false);
    }
  }

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const handle = CapacitorApp.addListener("backButton", () => {
      router.push("/");
    });
    return () => {
      void handle.then((l) => l.remove());
    };
  }, [router]);

  useEffect(() => {
    try {
      const stored = localStorage.getItem("scrimsync_admin_key");
      if (stored) {
        setAdminKey(stored);
        void fetchOverview(stored);
      }
    } catch {
      // ignore
    }
  }, []);

  if (!savedKey || !data) {
    return (
      <div className="min-h-screen bg-[#0b0e14] text-white flex items-center justify-center p-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void fetchOverview(adminKey.trim());
          }}
          className="w-full max-w-md rounded-3xl border border-purple-500/35 bg-gradient-to-b from-[#192231] to-[#111722] p-7 space-y-5 shadow-2xl"
        >
          <div className="text-center space-y-2">
            <img
              src="/uk-icon.svg"
              alt="UK Gaming Logo"
              className="mx-auto h-14 w-14 drop-shadow-[0_0_14px_rgba(0,180,255,0.45)]"
            />
            <span className="inline-flex items-center gap-1 rounded-full bg-[#ff4655]/25 border border-cyan-400/35 px-3 py-0.5 text-[10px] font-black text-slate-300 uppercase">
              <Database className="h-3 w-3 text-[#00f0ff]" />
              Company Admin Portal
            </span>
            <h1 className="text-xl font-black text-white">ScrimSync Data Observer</h1>
            <p className="text-xs text-slate-300/70">
              Users, Logins, Squads, Tournaments aur Activity Logs dekhne ke liye Admin Key daalein.
            </p>
          </div>

          <input
            type="password"
            required
            value={adminKey}
            onChange={(e) => setAdminKey(e.target.value)}
            placeholder="Enter Admin PIN"
            className="w-full rounded-2xl bg-[#0b0e14] border border-cyan-400/25 px-4 py-3 text-xs font-mono-tabular text-white"
          />

          {authError && (
            <p className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">
              {authError}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-2xl bg-[#00f0ff] hover:bg-cyan-300 py-3 text-xs font-black text-slate-950 transition"
          >
            {loading ? "Checking..." : "Open Admin Dashboard"}
          </button>

          <Link
            href="/"
            className="w-full rounded-2xl border border-cyan-400/25 bg-[#0b0e14] py-2.5 text-xs font-bold text-slate-300 flex items-center justify-center"
          >
            ← Back to App
          </Link>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen esports-grid-bg text-white pb-16 overflow-x-hidden">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0b0e14]/95 backdrop-blur-md">
        <div className="mx-auto max-w-5xl px-3 py-2.5 min-h-[60px] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <img src="/uk-icon.svg" alt="UK" className="h-8 w-8 shrink-0" />
            <div className="min-w-0">
              <h1 className="font-extrabold text-sm tracking-tight whitespace-nowrap truncate">
                ScrimSync <span className="text-[#00f0ff] text-xs ml-1">ADMIN</span>
              </h1>
              <p className="text-[10px] text-emerald-300 truncate">
                Live • {data.source}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void fetchOverview(savedKey)}
              className="rounded-xl bg-[#161b22] border border-cyan-400/25 p-2 text-slate-300 hover:text-white"
              title="Refresh Data"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              onClick={() => {
                localStorage.removeItem("scrimsync_admin_key");
                setSavedKey("");
                setData(null);
              }}
              className="rounded-xl bg-[#161b22] border border-cyan-400/25 px-2.5 py-1.5 text-[11px] font-bold text-rose-300"
            >
              Lock
            </button>
            <Link
              href="/"
              className="rounded-xl bg-[#161b22] border border-cyan-400/25 px-2.5 py-1.5 text-[11px] font-bold text-slate-100"
            >
              ← App
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-5 space-y-5">
        {/* KPI Summary + Payment Collection Overview */}
        {(() => {
          const parseInr = (s?: string) => {
            const m = /(\d+)/.exec((s || "").replace(/,/g, ""));
            return m ? parseInt(m[1], 10) : 0;
          };
          const activeT = data.customTournaments[0];
          const entryAmt = parseInr(activeT?.entry) || 40;
          const approvedSquads = data.squads.filter((s) => s.checkedIn);
          const pendingSquads = data.squads.filter((s) => !s.checkedIn);
          const collectedInr = approvedSquads.length * entryAmt;
          const pendingInr = pendingSquads.length * entryAmt;
          const prizePoolInr = parseInr(activeT?.prize);
          const paidClaimsCount = data.prizeClaims.filter((c) => c.status === "PAID").length;
          const subRevenueInr = data.subscription?.priceInr || 0;
          const netBalanceInr = collectedInr + subRevenueInr - prizePoolInr;
          return (
            <div className="space-y-3">
              <div className="rounded-3xl border border-emerald-500/35 bg-gradient-to-r from-emerald-950/35 via-[#161b22] to-[#111722] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xs font-black uppercase tracking-wider text-emerald-300">
                    💰 Payment &amp; Collection Summary {activeT ? `(${activeT.title} • Entry ₹${entryAmt})` : ""}
                  </h2>
                  <span className="text-[10px] font-bold text-slate-300/75">
                    {approvedSquads.length} Approved • {pendingSquads.length} Pending
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-2xl bg-[#0b0e14] border border-emerald-500/30 p-3">
                    <span className="text-[10px] text-slate-400 block">Approved Collected</span>
                    <span className="text-xl font-black text-emerald-300 font-mono-tabular">₹{collectedInr}</span>
                    <span className="text-[10px] text-slate-400 block">{approvedSquads.length} × ₹{entryAmt}</span>
                  </div>
                  <div className="rounded-2xl bg-[#0b0e14] border border-amber-400/30 p-3">
                    <span className="text-[10px] text-slate-400 block">Pending Verify</span>
                    <span className="text-xl font-black text-amber-300 font-mono-tabular">₹{pendingInr}</span>
                    <span className="text-[10px] text-slate-400 block">{pendingSquads.length} Squads</span>
                  </div>
                  <div className="rounded-2xl bg-[#0b0e14] border border-rose-500/30 p-3">
                    <span className="text-[10px] text-slate-400 block">Prize Pool / Paid</span>
                    <span className="text-xl font-black text-rose-300 font-mono-tabular">₹{prizePoolInr}</span>
                    <span className="text-[10px] text-slate-400 block">{paidClaimsCount}/{data.prizeClaims.length} Claims Paid</span>
                  </div>
                  <div className="rounded-2xl bg-[#0b0e14] border border-cyan-400/35 p-3">
                    <span className="text-[10px] text-slate-400 block">Net Balance (+Plan ₹{subRevenueInr})</span>
                    <span className="text-xl font-black text-[#00f0ff] font-mono-tabular">₹{netBalanceInr}</span>
                    <span className="text-[10px] text-slate-400 block">Collected - Prize</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-2xl border border-cyan-400/20 bg-[#161b22] p-4">
                  <div className="flex items-center justify-between text-slate-300/70 text-xs">
                    <span>Logged-in Users</span>
                    <Users className="h-4 w-4 text-[#00f0ff]" />
                  </div>
                  <p className="text-2xl font-black text-white mt-1 font-mono-tabular">
                    {data.users.length}
                  </p>
                </div>
                <div className="rounded-2xl border border-cyan-400/20 bg-[#161b22] p-4">
                  <div className="flex items-center justify-between text-slate-300/70 text-xs">
                    <span>Squads</span>
                    <Shield className="h-4 w-4 text-purple-300" />
                  </div>
                  <p className="text-2xl font-black text-white mt-1 font-mono-tabular">
                    {data.squads.length}
                  </p>
                </div>
                <div className="rounded-2xl border border-cyan-400/20 bg-[#161b22] p-4">
                  <div className="flex items-center justify-between text-slate-300/70 text-xs">
                    <span>Prize Claims</span>
                    <Trophy className="h-4 w-4 text-[#00f0ff]" />
                  </div>
                  <p className="text-2xl font-black text-white mt-1 font-mono-tabular">
                    {data.prizeClaims.length}
                  </p>
                </div>
                <div className="rounded-2xl border border-cyan-400/20 bg-[#161b22] p-4">
                  <div className="flex items-center justify-between text-slate-300/70 text-xs">
                    <span>Activity Logs</span>
                    <Activity className="h-4 w-4 text-emerald-300" />
                  </div>
                  <p className="text-2xl font-black text-white mt-1 font-mono-tabular">
                    {data.auditLogs.length}
                  </p>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Navigation Tabs */}
        <div className="grid grid-cols-5 gap-1.5">
          {(
            [
              { key: "users", label: "Users" },
              { key: "payments", label: "Payments" },
              { key: "matches", label: "Matches" },
              { key: "squads", label: "Squads" },
              { key: "logs", label: "Logs" },
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`rounded-2xl py-2 text-xs font-extrabold border transition ${
                tab === t.key
                  ? "bg-[#ff4655] border-purple-400 text-white"
                  : "bg-[#161b22] border-white/10 text-slate-300/70"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* TAB 1: USERS */}
        {tab === "users" && (
          <div className="rounded-3xl border border-cyan-400/20 bg-[#161b22] p-5 space-y-3">
            <h2 className="text-sm font-extrabold text-white">
              Registered &amp; Logged-in Users ({data.users.length})
            </h2>
            {data.users.length === 0 ? (
              <p className="text-xs text-slate-300/60">Abhi koi user registered nahi hai.</p>
            ) : (
              <div className="space-y-2">
                {data.users.map((u) => (
                  <div
                    key={u.id}
                    className="rounded-2xl bg-[#0f141d] border border-white/10 p-3.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-white truncate">{u.name}</p>
                      <p className="text-[11px] text-slate-300/70 truncate">{u.email}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            u.role === "ORGANIZER" || u.role === "ADMIN"
                              ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/35"
                              : "bg-white/10 text-slate-300"
                          }`}
                        >
                          {u.role}
                        </span>
                        <p className="text-[10px] text-slate-300/50 mt-1">
                          Trust {u.trustScore}%
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={roleUpdatingId === u.id}
                        onClick={() =>
                          void handleToggleUserRole(
                            u.id,
                            u.role === "ORGANIZER" ? "PLAYER" : "ORGANIZER"
                          )
                        }
                        className={`rounded-xl px-2.5 py-1.5 text-[10px] font-black border transition disabled:opacity-50 ${
                          u.role === "ORGANIZER"
                            ? "bg-rose-500/15 border-rose-500/35 text-rose-300 hover:bg-rose-500/25"
                            : "bg-[#00f0ff]/15 border-[#00f0ff]/35 text-[#00f0ff] hover:bg-[#00f0ff]/25"
                        }`}
                      >
                        {roleUpdatingId === u.id
                          ? "Saving..."
                          : u.role === "ORGANIZER"
                            ? "Revoke"
                            : "Make Organizer ✓"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: PAYMENTS & ERRORS */}
        {tab === "payments" && (
          <div className="space-y-4">
            {/* Payment Error / Missing UTR Summary */}
            <div className="rounded-3xl border border-rose-500/30 bg-[#161b22] p-5 space-y-2.5">
              <h2 className="text-sm font-extrabold text-rose-300">
                ⚠️ Payment Alerts &amp; Verification Issues
              </h2>
              {(() => {
                const issues = data.squads.filter((sq) => !sq.checkedIn || !sq.entryUtr);
                if (issues.length === 0) {
                  return (
                    <p className="text-xs text-emerald-300">
                      ✓ Sabhi joined squads ke UTR verified hain — abhi koi payment error nahi hai.
                    </p>
                  );
                }
                return (
                  <div className="space-y-2">
                    {issues.map((sq) => (
                      <div
                        key={`issue-${sq.id}`}
                        className="rounded-2xl bg-rose-500/10 border border-rose-500/30 p-3 flex items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <p className="font-bold text-white">
                            #{sq.slotNumber} • {sq.name} (UID: {sq.captainUid})
                          </p>
                          <p className="text-[11px] text-rose-300">
                            {!sq.entryUtr
                              ? "Missing UTR / Free Entry"
                              : "Slot Rejected / Pending Verification"}
                          </p>
                        </div>
                        <span className="rounded-full bg-rose-500/20 px-2.5 py-0.5 text-[10px] font-black text-rose-300">
                          {sq.checkedIn ? "No UTR" : "Rejected ✕"}
                        </span>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>

            {/* In-App Entry Fee Payments (Players -> Host) */}
            <div className="rounded-3xl border border-cyan-400/20 bg-[#161b22] p-5 space-y-3">
              <h2 className="text-sm font-extrabold text-[#00f0ff]">
                💳 In-App Entry Fee Payments ({data.squads.length})
              </h2>
              {data.squads.length === 0 ? (
                <p className="text-xs text-slate-300/60">Abhi koi entry payment record nahi hai.</p>
              ) : (
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {data.squads.map((sq) => (
                    <div
                      key={`pay-${sq.id}`}
                      className="rounded-2xl bg-[#0f141d] border border-white/10 p-3.5 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-white">
                          #{sq.slotNumber} • {sq.name}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                            sq.checkedIn
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "bg-rose-500/15 text-rose-300"
                          }`}
                        >
                          {sq.checkedIn ? "Approved ✓" : "Rejected ✕"}
                        </span>
                      </div>
                      <p className="font-mono-tabular text-[11px] text-slate-300/75">
                        UID: {sq.captainUid} {sq.captainPhone ? `• ${sq.captainPhone}` : ""}
                      </p>
                      <p className={`font-mono-tabular text-[11px] font-bold rounded-lg px-2.5 py-1 ${
                        sq.entryUtr && /^\d{12}$/.test(sq.entryUtr)
                          ? "text-emerald-300 bg-emerald-500/10"
                          : "text-amber-300 bg-amber-500/10"
                      }`}>
                        UTR: {sq.entryUtr || "Not Provided"} {sq.entryUtr && !/^\d{12}$/.test(sq.entryUtr) ? "⚠️ CHECK" : ""}
                      </p>
                      {sq.captainQr && (
                        <img
                          src={sq.captainQr}
                          alt={`${sq.name} QR`}
                          className="h-24 w-24 object-contain rounded-xl bg-white p-1"
                        />
                      )}
                      <div className="flex items-center gap-2 pt-1.5 border-t border-white/10">
                        <button
                          type="button"
                          disabled={adminActionBusy || sq.checkedIn}
                          onClick={() => void handleAdminAction({ action: "set_squad_status", squadId: sq.id, checkedIn: true })}
                          className="flex-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 disabled:opacity-40 border border-emerald-500/35 py-1.5 text-[10px] font-black text-emerald-300"
                        >
                          Approve ✓
                        </button>
                        <button
                          type="button"
                          disabled={adminActionBusy || !sq.checkedIn}
                          onClick={() => void handleAdminAction({ action: "set_squad_status", squadId: sq.id, checkedIn: false })}
                          className="flex-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 disabled:opacity-40 border border-rose-500/35 py-1.5 text-[10px] font-black text-rose-300"
                        >
                          Reject ✕
                        </button>
                        <button
                          type="button"
                          disabled={adminActionBusy}
                          onClick={() => void handleAdminAction({ action: "delete_squad", squadId: sq.id })}
                          className="rounded-lg bg-slate-800 hover:bg-rose-600/30 disabled:opacity-40 border border-white/15 px-2.5 py-1.5 text-[10px] font-black text-slate-300"
                          title="Delete Fake/Spam Squad"
                        >
                          🗑️
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Winner Prize Payouts */}
            <div className="rounded-3xl border border-[#facc15]/30 bg-[#161b22] p-5 space-y-3">
              <h2 className="text-sm font-extrabold text-[#facc15]">
                🏆 Winner Prize Payout Claims ({data.prizeClaims.length})
              </h2>
              {data.prizeClaims.length === 0 ? (
                <p className="text-xs text-slate-300/60">Abhi koi winner payout claim nahi aaya hai.</p>
              ) : (
                <div className="space-y-2">
                  {data.prizeClaims.map((c, idx) => (
                    <div
                      key={`claim-${idx}`}
                      className="rounded-2xl bg-[#0f141d] border border-white/10 p-3 flex items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <p className="font-bold text-white">
                          {c.rank} • {c.squadName}
                        </p>
                        <p className="font-mono-tabular text-[11px] text-slate-300/75">
                          UPI: {c.upiId || "QR Only"} {c.utr ? `• Payout UTR: ${c.utr}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                            c.status === "PAID"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-amber-500/20 text-amber-300"
                          }`}
                        >
                          {c.status}
                        </span>
                        {c.status !== "PAID" && (
                          <button
                            type="button"
                            disabled={adminActionBusy}
                            onClick={() => void handleAdminAction({ action: "mark_claim_paid", rank: c.rank })}
                            className="rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 px-2.5 py-1 text-[10px] font-black text-slate-950"
                          >
                            Mark Paid ✓
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: MATCHES & WINNERS */}
        {tab === "matches" && (
          <div className="space-y-4">
            <div className="rounded-3xl border border-cyan-400/20 bg-[#161b22] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold text-white">
                  Custom Tournaments Created ({data.customTournaments.length})
                </h2>
                <button
                  type="button"
                  disabled={adminActionBusy}
                  onClick={() => void handleAdminAction({ action: "reset_lobby" })}
                  className="rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 px-3 py-1.5 text-[10px] font-black text-rose-300 disabled:opacity-50"
                >
                  Reset Lobby for Next Match
                </button>
              </div>
              {data.customTournaments.length === 0 ? (
                <p className="text-xs text-slate-300/60">
                  Abhi sirf default 4 Bermuda matches active hain.
                </p>
              ) : (
                <div className="space-y-2">
                  {data.customTournaments.map((t) => (
                    <div
                      key={t.id}
                      className="rounded-2xl bg-[#0f141d] border border-white/10 p-3 flex justify-between text-xs"
                    >
                      <span className="font-bold text-white">{t.title}</span>
                      <span className="text-[#00f0ff] font-bold">
                        {t.mode} • {t.prize || "₹0"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {data.winnerAnnouncement && (
              <div className="rounded-3xl border border-[#ff4655]/35 bg-[#161b22] p-5 space-y-2 text-xs">
                <h3 className="text-sm font-extrabold text-[#00f0ff]">
                  🏆 Active Winner Announcement
                </h3>
                <p className="text-white font-bold">{data.winnerAnnouncement.tournamentTitle}</p>
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <div className="rounded-xl bg-[#0f141d] p-2">
                    1st: {data.winnerAnnouncement.first.squadName} ({data.winnerAnnouncement.first.prize})
                  </div>
                  <div className="rounded-xl bg-[#0f141d] p-2">
                    2nd: {data.winnerAnnouncement.second.squadName} ({data.winnerAnnouncement.second.prize})
                  </div>
                  <div className="rounded-xl bg-[#0f141d] p-2">
                    3rd: {data.winnerAnnouncement.third.squadName} ({data.winnerAnnouncement.third.prize})
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: SQUADS */}
        {tab === "squads" && (
          <div className="rounded-3xl border border-cyan-400/20 bg-[#161b22] p-5 space-y-3">
            <h2 className="text-sm font-extrabold text-white">
              Registered Squads ({data.squads.length})
            </h2>
            {data.squads.length === 0 ? (
              <p className="text-xs text-slate-300/60">Abhi koi squad registered nahi hai.</p>
            ) : (
              <div className="space-y-2">
                {data.squads.map((sq) => (
                  <div
                    key={sq.id}
                    className="rounded-2xl bg-[#0f141d] border border-white/10 p-3 flex items-center justify-between text-xs"
                  >
                    <div>
                      <p className="font-bold text-white">
                        #{sq.slotNumber} • {sq.name}
                      </p>
                      <p className="font-mono-tabular text-[11px] text-slate-300/60">
                        Leader UID: {sq.captainUid}
                      </p>
                    </div>
                    <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                      {sq.checkedIn ? "Ready" : "Pending"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: ACTIVITY LOGS */}
        {tab === "logs" && (
          <div className="rounded-3xl border border-cyan-400/20 bg-[#161b22] p-5 space-y-3">
            <h2 className="text-sm font-extrabold text-white flex items-center gap-1.5">
              <Lock className="h-4 w-4 text-[#00f0ff]" />
              Live App Activity Logs
            </h2>
            {data.auditLogs.length === 0 ? (
              <p className="text-xs text-slate-300/60">Abhi koi activity log nahi hai.</p>
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {data.auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-2xl bg-[#0f141d] border border-white/10 p-3 text-xs flex justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <span className="font-black text-[#00f0ff]">{log.action}</span>
                      <p className="text-[11px] text-slate-300/70 truncate">
                        Actor: {log.actorId} • Target: {log.targetId}
                      </p>
                    </div>
                    <span className="text-[10px] text-slate-300/50 shrink-0 font-mono-tabular">
                      {new Date(log.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
