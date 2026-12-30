"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { App as CapacitorApp } from "@capacitor/app";
import { SocialLogin } from "@capgo/capacitor-social-login";
import { GoogleAuthProvider, signInWithCredential, signInWithPopup } from "firebase/auth";
import { getFirebaseAuth, googleProvider, isFirebaseConfigured } from "@/lib/firebase";
import { generateEsportsPosterDataUrl, generateWinnerPosterDataUrl } from "@/lib/poster-generator";
import { getTomorrow1030IstLocal } from "@/lib/deadline";
import {
  CheckCircle2,
  Crown,
  KeyRound,
  QrCode,
  ShieldCheck,
  Sparkles,
  Swords,
  Trophy,
} from "lucide-react";

interface Squad {
  id: string;
  slotNumber: number;
  name: string;
  captainUid: string;
  captainPhone?: string;
  captainQr?: string;
  entryUtr?: string;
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
  const [orgAuthChecked, setOrgAuthChecked] = useState(false);
  const [orgUser, setOrgUser] = useState<{ email: string; name: string } | null>(null);
  const [orgRole, setOrgRole] = useState<"PLAYER" | "ORGANIZER" | "ADMIN" | null>(null);
  const [orgLoginError, setOrgLoginError] = useState("");
  const [orgName, setOrgName] = useState("UK02 Official");
  const [tournamentTitle, setTournamentTitle] = useState("ScrimSync Night Series #14");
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
  const [pendingPlan, setPendingPlan] = useState<PlanInfo | null>(null);
  const [planUtrInput, setPlanUtrInput] = useState("");
  const [planPayError, setPlanPayError] = useState("");
  const [isPayingPlan, setIsPayingPlan] = useState(false);
  const router = useRouter();
  const [orgStep, setOrgStep] = useState<"plans" | "create" | "vault" | "winners">("plans");
  const isOrgPoppingRef = useRef(false);
  const orgStepRef = useRef(orgStep);
  orgStepRef.current = orgStep;

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const handle = CapacitorApp.addListener("backButton", () => {
      const cur = orgStepRef.current;
      if (cur === "winners") setOrgStep("vault");
      else if (cur === "vault") setOrgStep("create");
      else if (cur === "create") setOrgStep("plans");
      else router.push("/");
    });
    return () => {
      void handle.then((l) => l.remove());
    };
  }, [router]);
  const [winner1, setWinner1] = useState("");
  const [winner1Prize, setWinner1Prize] = useState("₹0");
  const [winner2, setWinner2] = useState("");
  const [winner2Prize, setWinner2Prize] = useState("₹0");
  const [winner3, setWinner3] = useState("");
  const [winner3Prize, setWinner3Prize] = useState("₹0");
  const [winnerTotalPrizePool, setWinnerTotalPrizePool] = useState("");
  const [winnerScreenshot, setWinnerScreenshot] = useState("");
  const [winnerTeamColor, setWinnerTeamColor] = useState<"BLUE" | "RED">("BLUE");
  const [winnerPosterUrl, setWinnerPosterUrl] = useState("");
  const [selectedTournamentId, setSelectedTournamentId] = useState("");
  const [activeLeague, setActiveLeague] = useState<"SMALL_LEAGUE" | "GRAND_LEAGUE">("SMALL_LEAGUE");
  const [winnerMsg, setWinnerMsg] = useState("");
  const [approvalAlert, setApprovalAlert] = useState("");
  const knownSquadIdsRef = useRef<Set<string>>(new Set());
  const firstOrgLoadRef = useRef(false);
  const [directPayoutRank, setDirectPayoutRank] = useState<"1st" | "2nd" | "3rd">("1st");
  const [directPayoutMsg, setDirectPayoutMsg] = useState("");
  const [claimKeys, setClaimKeys] = useState<Record<"1st" | "2nd" | "3rd", string> | null>(null);
  const [copiedKeyRank, setCopiedKeyRank] = useState("");
  const [orgClaimRank, setOrgClaimRank] = useState<"1st" | "2nd" | "3rd">("1st");
  const [orgUpiInput, setOrgUpiInput] = useState("");
  const [orgUpiMsg, setOrgUpiMsg] = useState("");
  const [orgQrInput, setOrgQrInput] = useState("");
  const [orgQrMsg, setOrgQrMsg] = useState("");
  const [payoutUtrInputs, setPayoutUtrInputs] = useState<Record<string, string>>({});
  const [payoutProofInputs, setPayoutProofInputs] = useState<Record<string, string>>({});
  const [winnerClaims, setWinnerClaims] = useState<
    Array<{
      rank: "1st" | "2nd" | "3rd";
      squadName: string;
      upiId: string;
      qrImage: string;
      status: "PENDING" | "PAID";
      utr?: string;
      paymentProofScreenshot?: string;
    }>
  >([]);
  const [newTitle, setNewTitle] = useState("");
  const [newMode, setNewMode] = useState<"4v4 Squad" | "3v3 Trio" | "2v2 Duo" | "1v1 Solo">("4v4 Squad");
  const [newTime, setNewTime] = useState("9:00 PM");
  const [newFormDeadline, setNewFormDeadline] = useState("7:00 PM");
  const [newFormDeadlineIso, setNewFormDeadlineIso] = useState("");
  useEffect(() => {
    setNewFormDeadlineIso((prev) => prev || getTomorrow1030IstLocal());
  }, []);
  const [editingTournamentId, setEditingTournamentId] = useState<string | null>(null);
  const [newTotalMatches, setNewTotalMatches] = useState(1);
  const [newEntryFee, setNewEntryFee] = useState("");
  const [newHostUpi, setNewHostUpi] = useState("");
  const [newHostQr, setNewHostQr] = useState("");
  const [newPrize, setNewPrize] = useState("");
  const [newFirstPrize, setNewFirstPrize] = useState("");
  const [newSecondPrize, setNewSecondPrize] = useState("");
  const [newThirdPrize, setNewThirdPrize] = useState("");
  const [launchMsg, setLaunchMsg] = useState("");
  const [isLaunching, setIsLaunching] = useState(false);
  const [isAnnouncing, setIsAnnouncing] = useState(false);
  const [updatingSquadId, setUpdatingSquadId] = useState<string | null>(null);
  const [scoreInputs, setScoreInputs] = useState<Record<string, { placement: number; kills: number }>>({});
  const [pointsMsg, setPointsMsg] = useState("");
  const [isResettingLobby, setIsResettingLobby] = useState(false);
  const [liveTournaments, setLiveTournaments] = useState<
    Array<{
      id: string;
      leagueType?: "SMALL_LEAGUE" | "GRAND_LEAGUE";
      title: string;
      mode: string;
      map?: string;
      startsIn: string;
      formDeadline?: string;
      formDeadlineIso?: string;
      entry?: string;
      prize?: string;
      totalMatches?: number;
      firstPrize?: string;
      secondPrize?: string;
      thirdPrize?: string;
      organizerName?: string;
      status?: string;
      winnerTeam?: string;
      prizePoolPaid?: string;
      resultScreenshot?: string;
    }>
  >([]);
  const [orgPosterUrl, setOrgPosterUrl] = useState("");
  const [orgPosterTitle, setOrgPosterTitle] = useState("");

  async function loadOrganizerData() {
    const [tRes, vRes, sRes, wRes] = await Promise.all([
      fetch("/api/tournaments?includeQr=1&includeCompleted=1"),
      fetch("/api/vault"),
      fetch("/api/subscription"),
      fetch("/api/winners?organizer=1"),
    ]);
    if (wRes.ok) {
      const wData = await wRes.json();
      if (Array.isArray(wData.claims)) setWinnerClaims(wData.claims);
      if (wData.claimKeys) setClaimKeys(wData.claimKeys);
    }
    if (tRes.ok) {
      const tData = await tRes.json();
      const nextSquads = (tData.squads || []) as Squad[];
      if (firstOrgLoadRef.current) {
        const newPending = nextSquads.filter(
          (sq) => !knownSquadIdsRef.current.has(sq.id) && !sq.checkedIn
        );
        if (newPending.length > 0) {
          const latest = newPending[0];
          const msg = `🔔 New Form Approval Request: ${latest.name} (UID: ${latest.captainUid}${latest.entryUtr ? ` • UTR: ${latest.entryUtr}` : ""})`;
          setApprovalAlert(msg);
          if (typeof Notification !== "undefined" && Notification.permission === "granted") {
            new Notification("ScrimSync — Form Approval Request!", {
              body: `${latest.name} ne form submit kiya hai. Approve karne ke liye click karein.`,
              icon: "/uk-icon.svg",
            });
          }
        }
      }
      nextSquads.forEach((sq) => knownSquadIdsRef.current.add(sq.id));
      firstOrgLoadRef.current = true;
      setSquads(nextSquads);
      if (Array.isArray(tData.customTournaments)) {
        setLiveTournaments(tData.customTournaments);
      }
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
    const istNow = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
    const start = new Date(2026, 11, 26);
    const today = new Date(istNow.getFullYear(), istNow.getMonth(), istNow.getDate());
    const diffDays = Math.floor((today.getTime() - start.getTime()) / 86400000);
    setTournamentTitle(`ScrimSync Night Series #${14 + Math.max(0, diffDays)}`);
    loadOrganizerData();
    if (typeof Notification !== "undefined" && Notification.permission === "default") {
      Notification.requestPermission().catch(() => {});
    }
    const pollTimer = setInterval(() => {
      void loadOrganizerData();
    }, 15000);
    try {
      const saved = localStorage.getItem("scrimsync_organizer");
      if (saved) {
        const parsed = JSON.parse(saved) as { email: string; name: string };
        setOrgUser(parsed);
        if (parsed.name) setOrgName(parsed.name);
        if (parsed.email) {
          fetch(`/api/auth/verify?email=${encodeURIComponent(parsed.email)}`)
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => {
              setOrgRole(d?.role || "PLAYER");
            })
            .catch(() => setOrgRole("PLAYER"));
        }
      }
    } catch {
      // ignore storage errors
    } finally {
      setOrgAuthChecked(true);
    }

    const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
    if (Capacitor.isNativePlatform() && googleClientId) {
      SocialLogin.initialize({
        google: { webClientId: googleClientId },
      }).catch(() => {});
    }

    const onPopState = (ev: PopStateEvent) => {
      const nextStep = (ev.state as { orgStep?: "plans" | "create" | "vault" | "winners" } | null)?.orgStep;
      if (nextStep) {
        isOrgPoppingRef.current = true;
        setOrgStep(nextStep);
        setTimeout(() => {
          isOrgPoppingRef.current = false;
        }, 0);
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => {
      clearInterval(pollTimer);
      window.removeEventListener("popstate", onPopState);
    };
  }, []);

  useEffect(() => {
    if (isOrgPoppingRef.current) return;
    if (orgStep !== "plans") {
      window.history.pushState({ orgStep }, "", window.location.pathname);
    }
  }, [orgStep]);

  async function handleOrganizerGoogleLogin() {
    setOrgLoginError("");
    const auth = getFirebaseAuth();
    try {
      let gEmail = "";
      let gName = "";
      let orgIdToken = "";
      let orgFirebaseToken = "";
      if (Capacitor.isNativePlatform()) {
        const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
        if (googleClientId) {
          await SocialLogin.initialize({
            google: { webClientId: googleClientId },
          }).catch(() => {});
        }
        const res = await SocialLogin.login({
          provider: "google",
          options: {},
        });
        const result = res.result as {
          idToken?: string | null;
          profile?: { email?: string | null; name?: string | null };
        };
        const idToken = result?.idToken;
        if (!idToken) throw new Error("No Google ID token returned.");
        orgIdToken = idToken;
        gEmail = result?.profile?.email || "";
        gName = result?.profile?.name || "";
        if (auth) {
          const cred = await signInWithCredential(
            auth,
            GoogleAuthProvider.credential(idToken)
          );
          gEmail = cred.user.email || gEmail;
          gName = cred.user.displayName || gName || gEmail.split("@")[0];
        }
      } else if (auth && isFirebaseConfigured) {
        const cred = await signInWithPopup(auth, googleProvider);
        orgFirebaseToken = await cred.user.getIdToken().catch(() => "");
        gEmail = cred.user.email || "";
        gName = cred.user.displayName || gEmail.split("@")[0];
      } else {
        throw new Error("Google Sign-In is not configured.");
      }

      const orgProfile = {
        email: gEmail.toLowerCase(),
        name: gName || gEmail.split("@")[0],
      };
      setOrgUser(orgProfile);
      setOrgName(orgProfile.name);
      localStorage.setItem("scrimsync_organizer", JSON.stringify(orgProfile));
      fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          loginMethod: "google",
          idToken: orgIdToken,
          firebaseIdToken: orgFirebaseToken,
          email: orgProfile.email,
          name: orgProfile.name,
          role: "PLAYER",
        }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          setOrgRole(d?.user?.role || "PLAYER");
        })
        .catch(() => setOrgRole("PLAYER"));
    } catch (err) {
      setOrgLoginError(err instanceof Error ? err.message : "Organizer login failed.");
    }
  }

  function toggleSquadWhitelist(squadId: string) {
    setAuthorizedSquadIds((prev) =>
      prev.includes(squadId) ? prev.filter((id) => id !== squadId) : [...prev, squadId]
    );
  }

  function handleSelectPlan(plan: PlanInfo) {
    setSubMsg("");
    setPlanPayError("");
    if (currentSub?.planId === plan.planId) {
      setOrgStep("create");
      return;
    }
    setPlanUtrInput("");
    setPendingPlan(plan);
  }

  async function handleConfirmPlanPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!pendingPlan || isPayingPlan) return;
    const cleanUtr = planUtrInput.trim();
    if (cleanUtr.length < 8) {
      setPlanPayError("Please enter a valid 8–12 digit UPI UTR / Transaction ID after scanning the QR.");
      return;
    }
    setIsPayingPlan(true);
    setPlanPayError("");
    try {
      const res = await fetch("/api/subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: pendingPlan.planId, upiRef: cleanUtr }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPlanPayError(data.error || "Payment verification failed.");
        return;
      }
      setCurrentSub(data.subscription);
      setSubMsg(`✓ ${data.message} (UTR: ${cleanUtr})`);
      setPendingPlan(null);
      setPlanUtrInput("");
      await loadOrganizerData();
      setOrgStep("create");
    } finally {
      setIsPayingPlan(false);
    }
  }

  function handleHostQrFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setNewHostQr(reader.result);
    };
    reader.readAsDataURL(file);
  }

  async function handleCreateTournament(e: React.FormEvent) {
    e.preventDefault();
    if (isLaunching) return;
    setLaunchMsg("");
    setIsLaunching(true);
    try {
      const isEdit = Boolean(editingTournamentId);
      const res = await fetch("/api/tournaments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: isEdit ? "update_tournament" : "create_tournament",
          ...(isEdit ? { tournamentId: editingTournamentId } : {}),
          leagueType: activeLeague,
          title: newTitle,
          mode: newMode,
          timeLabel: newTime,
          formDeadline: newFormDeadline,
          formDeadlineIso: newFormDeadlineIso,
          maxSlots: activeLeague === "SMALL_LEAGUE" ? 2 : newMode === "1v1 Solo" ? 48 : 12,
          totalMatches: newTotalMatches,
          entryFee: newEntryFee,
          hostUpi: newHostUpi,
          hostQr: newHostQr,
          prize: newPrize,
          firstPrize: activeLeague === "SMALL_LEAGUE" ? newPrize : newFirstPrize,
          secondPrize: activeLeague === "SMALL_LEAGUE" ? "" : newSecondPrize,
          thirdPrize: activeLeague === "SMALL_LEAGUE" ? "" : newThirdPrize,
          organizerName: orgName,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        const targetId = editingTournamentId || data?.tournament?.id;
        const posterDataUrl = await generateEsportsPosterDataUrl({
          title: newTitle,
          mode: newMode,
          map: "Bermuda",
          startsIn: newTime,
          formDeadline: newFormDeadline,
          entry: newEntryFee,
          prize: newPrize,
          totalMatches: newTotalMatches,
          firstPrize: activeLeague === "SMALL_LEAGUE" ? newPrize : newFirstPrize,
          secondPrize: activeLeague === "SMALL_LEAGUE" ? "" : newSecondPrize,
          thirdPrize: activeLeague === "SMALL_LEAGUE" ? "" : newThirdPrize,
          organizerName: orgName,
        });
        let socialNote = "";
        if (targetId && posterDataUrl) {
          setOrgPosterTitle(newTitle);
          setOrgPosterUrl(posterDataUrl);
          try {
            const pubRes = await fetch("/api/social/publish-poster", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                tournamentId: targetId,
                posterDataUrl,
                title: newTitle,
                mode: newMode,
                startsIn: newTime,
                formDeadline: newFormDeadline,
              }),
            });
            const pubData = await pubRes.json();
            if (pubData?.socialConfigured) {
              socialNote = " • FB & IG Post + Story auto-updated!";
            } else {
              socialNote = " • Poster ready (Preview/Download below)!";
            }
          } catch {
            socialNote = " • Poster ready below!";
          }
        }
        setNewTitle("");
        setEditingTournamentId(null);
        setLaunchMsg(
          `${isEdit ? "✓ Live Tournament updated" : "✓ Tournament Live ho gaya"}${socialNote}`
        );
        await loadOrganizerData();
      } else {
        setLaunchMsg(data.error || "Could not create tournament.");
      }
    } catch {
      setLaunchMsg("Network error while launching tournament.");
    } finally {
      setIsLaunching(false);
    }
  }

  async function handleDeleteTournament(tournamentId: string) {
    const res = await fetch("/api/tournaments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete_tournament", tournamentId }),
    });
    if (res.ok) {
      await loadOrganizerData();
    }
  }

  async function handleSetSquadStatus(squadId: string, checkedIn: boolean) {
    if (updatingSquadId) return;
    setUpdatingSquadId(squadId);
    try {
      const res = await fetch("/api/tournaments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set_squad_status", squadId, checkedIn }),
      });
      if (res.ok) {
        await loadOrganizerData();
      }
    } finally {
      setUpdatingSquadId(null);
    }
  }

  function handleWinnerScreenshotFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setWinnerScreenshot(reader.result);
    };
    reader.readAsDataURL(file);
  }

  async function handleAnnounceWinners(e: React.FormEvent) {
    e.preventDefault();
    if (isAnnouncing) return;
    setWinnerMsg("");
    setIsAnnouncing(true);
    const activeT =
      liveTournaments.find((t) => t.id === selectedTournamentId) ||
      liveTournaments.find((t) => t.status !== "COMPLETED") ||
      liveTournaments[0];
    try {
      const posterDataUrl = await generateWinnerPosterDataUrl({
        tournamentTitle: activeT?.title || tournamentTitle,
        winnerTeam: winner1,
        teamColor: winnerTeamColor,
        prizePool: winnerTotalPrizePool || activeT?.prize || winner1Prize,
        payoutUtr: payoutUtrInputs["1st"]?.trim() || "",
        organizerName: activeT?.organizerName || orgName,
      });
      if (posterDataUrl) setWinnerPosterUrl(posterDataUrl);

      const res = await fetch("/api/winners", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "announce",
          tournamentId: activeT?.id || "",
          leagueType: activeLeague,
          tournamentTitle: activeT?.title || tournamentTitle,
          winnerTeamColor,
          winnerPosterUrl: posterDataUrl,
          totalPrizePool: winnerTotalPrizePool || activeT?.prize || winner1Prize,
          resultScreenshot: winnerScreenshot,
          first: { squadName: winner1, prize: winner1Prize || winnerTotalPrizePool || activeT?.prize || "₹0" },
          second:
            activeLeague === "SMALL_LEAGUE"
              ? { squadName: "", prize: "" }
              : { squadName: winner2, prize: winner2Prize },
          third:
            activeLeague === "SMALL_LEAGUE"
              ? { squadName: "", prize: "" }
              : { squadName: winner3, prize: winner3Prize },
        }),
      });
      const data = await res.json();
      if (res.ok) {
        if (data.claimKeys) setClaimKeys(data.claimKeys);
        setWinnerMsg("🏆 Winner Poster ready hai! Winners + Screenshot + Prize Pool announce ho gaye aur tournament CLOSE ho gaya.");
        await loadOrganizerData();
      } else {
        setWinnerMsg(data.error || "Failed to announce winners.");
      }
    } catch {
      setWinnerMsg("Network error while announcing winners.");
    } finally {
      setIsAnnouncing(false);
    }
  }

  async function handleOrgSaveUpi(e: React.FormEvent) {
    e.preventDefault();
    setOrgUpiMsg("");
    if (!orgUpiInput.trim()) {
      setOrgUpiMsg("Pehle Winner ka UPI ID type karein.");
      return;
    }
    const squadName =
      (orgClaimRank === "1st" ? winner1 : orgClaimRank === "2nd" ? winner2 : winner3) ||
      `${orgClaimRank} Winner`;
    const res = await fetch("/api/winners", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "submit_claim",
        rank: orgClaimRank,
        squadName,
        upiId: orgUpiInput.trim(),
        qrImage: orgQrInput,
        isOrganizer: true,
      }),
    });
    if (res.ok) {
      setOrgUpiInput("");
      setOrgUpiMsg("✓ Winner UPI ID save ho gaya!");
      await loadOrganizerData();
    }
  }

  function handleOrgQrFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setOrgQrInput(reader.result);
    };
    reader.readAsDataURL(file);
  }

  async function handleOrgSaveQr(e: React.FormEvent) {
    e.preventDefault();
    setOrgQrMsg("");
    if (!orgQrInput) {
      setOrgQrMsg("Pehle QR Picture select karein.");
      return;
    }
    const squadName =
      (orgClaimRank === "1st" ? winner1 : orgClaimRank === "2nd" ? winner2 : winner3) ||
      `${orgClaimRank} Winner`;
    const res = await fetch("/api/winners", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "submit_claim",
        rank: orgClaimRank,
        squadName,
        upiId: orgUpiInput.trim(),
        qrImage: orgQrInput,
        isOrganizer: true,
      }),
    });
    if (res.ok) {
      setOrgQrInput("");
      setOrgQrMsg("✓ Winner QR Picture upload ho gaya!");
      await loadOrganizerData();
    }
  }

  function handlePayoutProofFile(rank: string, e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setPayoutProofInputs((prev) => ({ ...prev, [rank]: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleMarkPaid(rank: "1st" | "2nd" | "3rd") {
    setDirectPayoutMsg("");
    const res = await fetch("/api/winners", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "mark_paid",
        rank,
        utr: payoutUtrInputs[rank]?.trim() || "",
        paymentProofScreenshot: payoutProofInputs[rank] || "",
      }),
    });
    if (res.ok) {
      setDirectPayoutMsg(`✓ ${rank} Winner ka UTR & Payment Screenshot Proof save ho gaya!`);
      await loadOrganizerData();
    }
  }

  async function handleSaveVault(e: React.FormEvent) {
    e.preventDefault();
    setSaveMsg("");
    const activeT =
      liveTournaments.find((t) => t.id === selectedTournamentId) ||
      liveTournaments.find((t) => (t.leagueType || "SMALL_LEAGUE") === activeLeague && t.status !== "COMPLETED") ||
      liveTournaments[0];
    const res = await fetch("/api/vault", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        matchId: activeT?.id || "ff-bermuda-night-01",
        roomId: roomIdInput,
        password: roomPassInput,
        authorizedSquadIds,
        releaseMinutesFromNow: 0,
      }),
    });
    if (res.ok) {
      setSaveMsg("✓ Room ID & Password AES-256 encrypted! Team Leaders ko match se 15–20 minute pehle Receipt tab mein unlock ho jayega.");
      await loadOrganizerData();
    }
  }

  if (!orgAuthChecked) {
    return (
      <div className="min-h-screen bg-[#0b0e14] text-white flex items-center justify-center p-4">
        <img
          src="/uk-icon.svg"
          alt="ScrimSync Organizer"
          className="h-16 w-16 animate-pulse drop-shadow-[0_0_16px_rgba(250,204,21,0.45)]"
        />
      </div>
    );
  }

  if (!orgUser) {
    return (
      <div className="min-h-screen bg-[#0b0e14] text-white flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl border border-[#ff4655]/35 bg-gradient-to-b from-[#192231] to-[#111722] p-7 space-y-6 shadow-2xl shadow-cyan-950/40">
          <div className="text-center space-y-2">
            <img
              src="/uk-icon.svg"
              alt="UK Gaming Logo"
              className="mx-auto h-16 w-16 drop-shadow-[0_0_14px_rgba(250,204,21,0.45)]"
            />
            <span className="inline-block rounded-full bg-[#00f0ff]/15 border border-[#ff4655]/40 px-3 py-0.5 text-[10px] font-black text-[#00f0ff] uppercase">
              Organizer Portal
            </span>
            <h1 className="text-2xl font-black tracking-tight text-white">
              Organizer Login
            </h1>
            <p className="text-xs text-slate-300/75">
              Tournaments host karne aur Room ID send karne ke liye apne Google account se login karein
            </p>
          </div>

          {orgLoginError && (
            <div className="rounded-2xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">
              {orgLoginError}
            </div>
          )}

          <div className="space-y-3">
            <button
              type="button"
              onClick={handleOrganizerGoogleLogin}
              className="w-full rounded-2xl bg-white hover:bg-slate-100 text-slate-950 font-extrabold py-3.5 text-xs flex items-center justify-center gap-2.5 shadow-lg transition"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
                <path fill="#4285F4" d="M23.7 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.6c-.3 1.5-1.1 2.8-2.4 3.6v3h3.9c2.3-2.1 3.6-5.2 3.6-8.8Z" />
                <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-3l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.2 0-5.9-2.1-6.8-5H1.2v3.1C3.2 21.3 7.3 24 12 24Z" />
                <path fill="#FBBC05" d="M5.2 14.2c-.2-.7-.4-1.4-.4-2.2s.2-1.5.4-2.2V6.7H1.2C.4 8.3 0 10.1 0 12s.4 3.7 1.2 5.3l4-3.1Z" />
                <path fill="#EA4335" d="M12 4.8c1.8 0 3.4.6 4.6 1.8l3.5-3.5C18 1.2 15.2 0 12 0 7.3 0 3.2 2.7 1.2 6.7l4 3.1c.9-2.9 3.6-5 6.8-5Z" />
              </svg>
              Continue with Google
            </button>

            <a
              href="/"
              className="w-full rounded-2xl border border-cyan-400/25 bg-[#0b0e14] hover:bg-purple-950/60 py-2.5 text-xs font-bold text-slate-300 flex items-center justify-center transition"
            >
              ← Back to App
            </a>
          </div>
        </div>
      </div>
    );
  }

  if (orgRole === "PLAYER") {
    return (
      <div className="min-h-screen bg-[#0b0e14] text-white flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl border border-rose-500/40 bg-[#161b22] p-7 space-y-5 text-center shadow-2xl">
          <ShieldCheck className="h-12 w-12 text-rose-400 mx-auto" />
          <h1 className="text-xl font-black text-white">Organizer Access Restricted 🔒</h1>
          <p className="text-xs text-slate-300/80 leading-relaxed">
            Aapka account (<strong className="text-[#00f0ff]">{orgUser.email}</strong>) abhi <strong>PLAYER</strong> role par hai. Sirf <strong>Admin</strong> se approved Organizers hi tournaments host kar sakte hain.
          </p>
          <div className="flex flex-col gap-2.5">
            <a
              href="/"
              className="w-full rounded-2xl bg-[#00f0ff] hover:bg-cyan-300 py-3 text-xs font-black text-slate-950 transition"
            >
              ← Back to Player App
            </a>
            <button
              type="button"
              onClick={() => {
                localStorage.removeItem("scrimsync_organizer");
                setOrgUser(null);
                setOrgRole(null);
              }}
              className="w-full rounded-2xl border border-white/15 bg-[#0b0e14] py-2.5 text-xs font-bold text-slate-300"
            >
              Switch Google Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen esports-grid-bg text-white pb-16 overflow-x-hidden">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0b0e14]/95 backdrop-blur-md">
        <div className="mx-auto max-w-5xl px-3 py-2.5 min-h-[60px] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <img
              src="/uk-icon.svg"
              alt="UK Gaming Logo"
              className="h-8 w-8 shrink-0 drop-shadow-[0_0_10px_rgba(0,180,255,0.4)]"
            />
            <div className="min-w-0">
              <h1 className="font-extrabold text-sm tracking-tight whitespace-nowrap truncate">
                ScrimSync <span className="text-[#00f0ff] text-xs ml-1">ORGANIZER</span>
              </h1>
              <p className="text-[11px] text-slate-300/60 truncate">
                Host Control &amp; Subscription
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                localStorage.removeItem("scrimsync_organizer");
                setOrgUser(null);
              }}
              className="rounded-xl bg-[#161b22] hover:bg-rose-500/20 border border-cyan-400/25 px-2.5 py-1.5 text-[11px] font-bold text-rose-300 whitespace-nowrap"
            >
              Logout
            </button>
            <button
              type="button"
              onClick={() => {
                if (typeof Notification !== "undefined") {
                  Notification.requestPermission().catch(() => {});
                }
              }}
              className="rounded-xl bg-[#161b22] hover:bg-cyan-500/20 border border-cyan-400/25 px-2.5 py-1.5 text-[11px] font-bold text-[#00f0ff] whitespace-nowrap"
            >
              🔔 Alerts
            </button>
            <Link
              href="/"
              className="rounded-xl bg-[#161b22] hover:bg-purple-900/40 border border-cyan-400/25 px-3 py-1.5 text-[11px] font-bold text-slate-100 whitespace-nowrap"
            >
              ← App
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-5 space-y-5">
        {approvalAlert && (
          <div className="rounded-2xl border border-amber-400/60 bg-gradient-to-r from-amber-500/20 to-rose-500/20 px-4 py-3 flex items-center justify-between gap-2 text-xs shadow-lg">
            <span className="font-bold text-amber-200">{approvalAlert}</span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setOrgStep("vault");
                  setApprovalAlert("");
                }}
                className="rounded-xl bg-[#00f0ff] px-3 py-1 text-[11px] font-black text-slate-950"
              >
                Approve →
              </button>
              <button
                type="button"
                onClick={() => setApprovalAlert("")}
                className="rounded-xl bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white"
              >
                ✕
              </button>
            </div>
          </div>
        )}
        {/* Modern Segmented Glass Step Bar */}
        <div className="grid grid-cols-4 gap-1 rounded-2xl bg-[#111722] p-1 border border-white/10 shadow-lg">
          {(
            [
              { key: "plans", label: "Plan", icon: <Crown className="h-3.5 w-3.5" /> },
              { key: "create", label: "Match", icon: <Swords className="h-3.5 w-3.5" /> },
              { key: "vault", label: "Room ID", icon: <KeyRound className="h-3.5 w-3.5" /> },
              { key: "winners", label: "Winners", icon: <Trophy className="h-3.5 w-3.5" /> },
            ] as const
          ).map((step) => (
            <button
              key={step.key}
              type="button"
              onClick={() => setOrgStep(step.key)}
              className={`rounded-xl py-2 px-1.5 text-[11px] font-extrabold transition flex items-center justify-center gap-1 ${
                orgStep === step.key
                  ? "bg-gradient-to-r from-[#ff4655] to-rose-600 text-white shadow-[0_0_16px_rgba(124,58,237,0.45)]"
                  : "text-slate-300/65 hover:text-white"
              }`}
            >
              {step.icon}
              <span>{step.label}</span>
            </button>
          ))}
        </div>

        {/* SCREEN 1: HOST SUMMARY & SUBSCRIPTION PLANS */}
        {orgStep === "plans" && (
          <div className="space-y-5">
            <section className="relative overflow-hidden rounded-2xl border border-white/10 ring-1 ring-cyan-400/20 bg-gradient-to-br from-[#1b1424] via-[#131022] to-[#0a0812] p-5 flex flex-wrap items-center justify-between gap-4 shadow-xl">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#00f0ff] via-sky-400 to-[#ff4655]" />
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-black tracking-wider text-[#00f0ff] uppercase">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Organization Host
                </span>
                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    className="rounded-xl bg-[#0b0e14] border border-white/15 focus:border-[#ff4655] outline-none px-3 py-1.5 text-sm font-bold text-white transition"
                  />
                  <span className="rounded-full bg-[#00f0ff]/15 border border-[#ff4655]/35 px-3 py-1 text-[11px] font-extrabold text-[#00f0ff]">
                    {currentSub?.planName ?? "Starter Pass (₹10)"}
                  </span>
                </div>
              </div>

              <div className="text-right">
                <p className="text-xs text-slate-300/70">Active Lobby: {tournamentTitle}</p>
                <p className="text-xs font-bold text-emerald-300 mt-0.5">
                  {currentSub?.lobbiesLimit ?? "2 Lobbies / Week"}
                  {currentSub?.expiresAt &&
                    ` • Valid till ${new Date(currentSub.expiresAt).toLocaleDateString("en-IN")}`}
                </p>
              </div>
            </section>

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
                      className={`relative overflow-hidden rounded-2xl p-5 flex flex-col justify-between space-y-4 border shadow-xl transition ${
                        isCurrent
                          ? "border-[#ff4655]/70 ring-1 ring-amber-400/30 bg-gradient-to-b from-[#21173e] to-[#161b22]"
                          : isPro
                            ? "border-purple-400/50 bg-gradient-to-b from-[#192231] to-[#111722]"
                            : "border-white/10 bg-[#161b22]"
                      }`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-extrabold tracking-wide text-slate-100">
                            {plan.planName}
                          </span>
                          {isPro && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#ff4655] to-rose-500 px-2.5 py-0.5 text-[10px] font-black text-slate-950 shadow-sm">
                              <Sparkles className="h-2.5 w-2.5" />
                              POPULAR
                            </span>
                          )}
                        </div>
                        <div>
                          <span className="text-3xl font-black text-white font-mono-tabular">
                            ₹{plan.priceInr}
                          </span>
                          <span className="text-xs text-slate-300/60 ml-1">
                            {plan.planId === "FREE"
                              ? "/ week"
                              : plan.planId === "PRO_MONTHLY"
                                ? "/ month"
                                : "/ 3 months"}
                          </span>
                        </div>
                        <ul className="space-y-2 text-xs text-slate-100/85">
                          {plan.features.map((f) => (
                            <li key={f} className="flex items-center gap-2">
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                              <span>{f}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <button
                        onClick={() => handleSelectPlan(plan)}
                        className={`w-full rounded-xl py-3 text-xs font-black transition active:scale-[0.98] ${
                          isCurrent
                            ? "bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-300"
                            : isPro
                              ? "bg-gradient-to-r from-[#ff4655] to-rose-500 hover:brightness-105 text-slate-950 shadow-lg shadow-amber-500/20"
                              : "bg-[#ff4655] hover:bg-rose-500 text-white"
                        }`}
                      >
                        {isCurrent
                          ? "Active Plan — Create Match →"
                          : plan.priceInr === 0
                            ? "Switch to Free →"
                            : `Activate ₹${plan.priceInr} →`}
                      </button>
                    </div>
                  );
                })}
              </div>

              {pendingPlan && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
                  <div className="w-full max-w-md rounded-2xl border border-[#ff4655]/50 bg-[#161b22] p-5 space-y-4 shadow-2xl">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="text-[10px] font-black uppercase tracking-wider text-cyan-300">
                          Organizer Plan Checkout
                        </span>
                        <h3 className="text-lg font-extrabold text-white">
                          Pay ₹{pendingPlan.priceInr} — {pendingPlan.planName}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPendingPlan(null)}
                        className="rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1 text-xs font-bold text-slate-200"
                      >
                        ✕
                      </button>
                    </div>

                    <div className="flex flex-col items-center gap-2 rounded-2xl bg-white p-4">
                      <img
                        src="/host-entry-qr.png"
                        alt="UK02 Official UPI QR"
                        className="h-52 w-52 object-contain"
                      />
                      <span className="text-[11px] font-extrabold text-slate-800">
                        Scan QR & Pay ₹{pendingPlan.priceInr} via any UPI App
                      </span>
                    </div>

                    <form onSubmit={handleConfirmPlanPayment} className="space-y-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-300 mb-1">
                          Enter UPI UTR / Transaction ID (after payment)
                        </label>
                        <input
                          type="text"
                          required
                          value={planUtrInput}
                          onChange={(e) => setPlanUtrInput(e.target.value)}
                          placeholder="e.g. 436198274512"
                          className="w-full rounded-xl bg-[#0b0e14] border border-white/15 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 outline-none"
                        />
                      </div>
                      {planPayError && (
                        <p className="text-xs font-bold text-rose-400">{planPayError}</p>
                      )}
                      <button
                        type="submit"
                        disabled={isPayingPlan}
                        className="w-full rounded-xl bg-gradient-to-r from-[#ff4655] to-rose-500 hover:brightness-105 disabled:opacity-60 py-3 text-xs font-black text-white shadow-lg"
                      >
                        {isPayingPlan ? "Verifying..." : `Verify Payment & Unlock ₹${pendingPlan.priceInr} Plan →`}
                      </button>
                    </form>
                  </div>
                </div>
              )}
            </section>
          </div>
        )}

        {/* 2-SLIDE LEAGUE SWITCHER: SMALL LEAGUE vs GRAND LEAGUE */}
        <div className="rounded-3xl border border-cyan-400/25 bg-[#161b22] p-3 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => {
              setActiveLeague("SMALL_LEAGUE");
              if (orgStep === "plans") setOrgStep("create");
            }}
            className={`rounded-2xl p-3 text-left border transition ${
              activeLeague === "SMALL_LEAGUE"
                ? "bg-gradient-to-r from-[#00d4ff]/20 to-blue-600/20 border-[#00d4ff] ring-1 ring-[#00d4ff]/40"
                : "bg-[#0f141d] border-white/10 hover:border-white/25"
            }`}
          >
            <span className="text-xs font-black text-white block">
              ⚔️ Small League
            </span>
            <span className="text-[10px] text-slate-300/75 block mt-0.5">
              2 Teams Match • Room ID/Pass, Payment &amp; Winner
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveLeague("GRAND_LEAGUE");
              if (orgStep === "plans") setOrgStep("create");
            }}
            className={`rounded-2xl p-3 text-left border transition ${
              activeLeague === "GRAND_LEAGUE"
                ? "bg-gradient-to-r from-[#ff4655]/20 to-amber-500/20 border-[#ff4655] ring-1 ring-[#ff4655]/40"
                : "bg-[#0f141d] border-white/10 hover:border-white/25"
            }`}
          >
            <span className="text-xs font-black text-white block">
              🏟️ Grand League
            </span>
            <span className="text-[10px] text-slate-300/75 block mt-0.5">
              Multi-Team Lobby • Room ID/Pass, Payment &amp; Winner
            </span>
          </button>
        </div>

        {/* SCREEN 2: CREATE & LAUNCH TOURNAMENT */}
        {orgStep === "create" && (
          <section className="relative overflow-hidden rounded-2xl border border-white/10 ring-1 ring-amber-400/25 bg-[#161b22] p-5 space-y-4 shadow-xl">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#ff4655] via-rose-500 to-[#00f0ff]" />
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setOrgStep("plans")}
                className="rounded-xl bg-[#0b0e14] border border-white/10 px-3 py-1.5 text-[11px] font-bold text-slate-300 hover:text-white transition"
              >
                ← Plans
              </button>
              <button
                type="button"
                onClick={() => setOrgStep("vault")}
                className="rounded-xl bg-[#ff4655] hover:bg-rose-500 px-3 py-1.5 text-[11px] font-bold text-white transition"
              >
                Room ID →
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-white flex items-center gap-1.5">
                  <Swords className="h-4 w-4 text-[#00f0ff]" />
                  Create &amp; Launch Match
                </h2>
                <p className="text-xs text-slate-300/65 mt-0.5">
                  Bermuda match banayein — seedha Home screen par live ho jayega.
                </p>
              </div>
              <span className="rounded-full bg-[#00f0ff]/15 border border-[#ff4655]/35 px-2.5 py-1 text-[10px] font-black text-[#00f0ff] shrink-0">
                BERMUDA
              </span>
            </div>

          <form onSubmit={handleCreateTournament} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs text-slate-300/70 block mb-1">
                  Tournament Name
                </label>
                <input
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. UK Morning Scrims"
                  className="w-full rounded-2xl bg-[#0f141d] border border-cyan-400/20 px-3.5 py-2.5 text-sm text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs text-slate-300/70 block mb-1">Match Start Time</label>
                  <input
                    required
                    value={newTime}
                    onChange={(e) => setNewTime(e.target.value)}
                    placeholder="11:30 AM"
                    className="w-full rounded-2xl bg-[#0f141d] border border-cyan-400/20 px-3 py-2.5 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-300/70 block mb-1">Form Closes Label</label>
                  <input
                    value={newFormDeadline}
                    onChange={(e) => setNewFormDeadline(e.target.value)}
                    placeholder="10:30 AM"
                    className="w-full rounded-2xl bg-[#0f141d] border border-cyan-400/20 px-3 py-2.5 text-xs text-white"
                  />
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-[#0f141d] border border-amber-400/25 p-3 space-y-1.5">
              <label className="text-xs font-bold text-amber-300 block">
                ⏰ Payment &amp; UID Auto-Lock Deadline (Iske baad Join band hoga)
              </label>
              <input
                type="datetime-local"
                value={newFormDeadlineIso}
                onChange={(e) => setNewFormDeadlineIso(e.target.value)}
                className="w-full rounded-xl bg-[#161b22] border border-cyan-400/20 px-3 py-2 text-xs text-white"
              />
              <p className="text-[10px] text-slate-400">
                Is time ke baad players UID, payment aur UTR submit nahi kar payenge.
              </p>
            </div>

            <div>
              <label className="text-xs text-slate-300/70 block mb-1">Mode</label>
              <select
                value={newMode}
                onChange={(e) => {
                  const m = e.target.value as "4v4 Squad" | "3v3 Trio" | "2v2 Duo" | "1v1 Solo";
                  setNewMode(m);
                }}
                className="w-full rounded-2xl bg-[#0f141d] border border-cyan-400/20 px-3 py-2.5 text-xs text-white"
              >
                <option value="4v4 Squad">4v4 Squad</option>
                <option value="3v3 Trio">3v3 Trio</option>
                <option value="2v2 Duo">2v2 Duo</option>
                <option value="1v1 Solo">1v1 Solo</option>
              </select>
            </div>

            <div className="grid gap-3 grid-cols-2">
              <div>
                <label className="text-xs text-slate-300/70 block mb-1">Entry Fee (Optional)</label>
                <input
                  value={newEntryFee}
                  onChange={(e) => setNewEntryFee(e.target.value)}
                  placeholder="Optional (e.g. ₹40)"
                  className="w-full rounded-2xl bg-[#0f141d] border border-cyan-400/20 px-3 py-2.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-300/70 block mb-1">Entry UPI ID (Optional)</label>
                <input
                  value={newHostUpi}
                  onChange={(e) => setNewHostUpi(e.target.value)}
                  placeholder="e.g. host@okicici"
                  className="w-full rounded-2xl bg-[#0f141d] border border-cyan-400/20 px-3 py-2.5 text-xs text-white"
                />
              </div>
            </div>

            <div>
              <label className="text-xs text-slate-300/70 block mb-1">
                Host Entry QR Code (Players scan karke entry fee pay karenge)
              </label>
              <label className="block rounded-2xl border border-dashed border-cyan-400/35 bg-[#0f141d] p-3 text-center cursor-pointer hover:bg-purple-950/30 transition">
                <span className="text-xs font-bold text-slate-300 block">
                  {newHostQr ? "✓ Entry QR Selected (Tap to change)" : "Tap to upload your Entry Fee QR Picture"}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleHostQrFile}
                  className="hidden"
                />
              </label>
              {newHostQr && (
                <img
                  src={newHostQr}
                  alt="Host Entry QR"
                  className="mt-2 mx-auto h-28 w-28 object-contain rounded-xl bg-white p-1"
                />
              )}
            </div>

            <div className="grid gap-3 grid-cols-2">
              <div>
                <label className="text-xs text-slate-300/70 block mb-1">Total Matches</label>
                <select
                  value={newTotalMatches}
                  onChange={(e) => setNewTotalMatches(Number(e.target.value))}
                  className="w-full rounded-2xl bg-[#0f141d] border border-cyan-400/20 px-3 py-2.5 text-xs text-white"
                >
                  <option value={1}>1 Match</option>
                  <option value={2}>2 Matches</option>
                  <option value={3}>3 Matches</option>
                  <option value={4}>4 Matches</option>
                  <option value={6}>6 Matches</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-300/70 block mb-1">Total Prize Pool (Optional)</label>
                <input
                  value={newPrize}
                  onChange={(e) => setNewPrize(e.target.value)}
                  placeholder="Optional (e.g. ₹500)"
                  className="w-full rounded-2xl bg-[#0f141d] border border-cyan-400/20 px-3 py-2.5 text-xs text-white"
                />
              </div>
            </div>

            {activeLeague === "GRAND_LEAGUE" && (
              <div className="grid gap-2 grid-cols-3">
                <div>
                  <label className="text-[11px] text-[#00f0ff]/90 block mb-1">1st Prize (Opt.)</label>
                  <input
                    value={newFirstPrize}
                    onChange={(e) => setNewFirstPrize(e.target.value)}
                    placeholder="Optional"
                    className="w-full rounded-2xl bg-[#0f141d] border border-cyan-400/20 px-2.5 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-300/80 block mb-1">2nd Prize (Opt.)</label>
                  <input
                    value={newSecondPrize}
                    onChange={(e) => setNewSecondPrize(e.target.value)}
                    placeholder="Optional"
                    className="w-full rounded-2xl bg-[#0f141d] border border-cyan-400/20 px-2.5 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-300/70 block mb-1">3rd Prize (Opt.)</label>
                  <input
                    value={newThirdPrize}
                    onChange={(e) => setNewThirdPrize(e.target.value)}
                    placeholder="Optional"
                    className="w-full rounded-2xl bg-[#0f141d] border border-cyan-400/20 px-2.5 py-2 text-xs text-white"
                  />
                </div>
              </div>
            )}

            {launchMsg && (
              <div className="rounded-2xl bg-emerald-500/15 border border-emerald-500/30 p-3 text-xs text-emerald-300 font-bold">
                {launchMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={isLaunching}
              className="w-full rounded-2xl bg-gradient-to-r from-[#ff4655] to-rose-500 hover:from-amber-300 hover:to-yellow-200 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-black py-3 text-xs shadow-lg transition"
            >
              {isLaunching ? "Launching Match..." : "Launch Tournament Live"}
            </button>
          </form>

          {liveTournaments.filter((t) => (t.leagueType || "SMALL_LEAGUE") === activeLeague).length > 0 && (
            <div className="pt-2 border-t border-white/10 space-y-2">
              <p className="text-xs font-bold text-slate-300/80">
                {activeLeague === "SMALL_LEAGUE" ? "⚔️ Small League" : "🏟️ Grand League"} — Organized Matches (Room ID, Prize &amp; Status)
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {liveTournaments
                  .filter((t) => (t.leagueType || "SMALL_LEAGUE") === activeLeague)
                  .map((t) => {
                  const isCompleted = String(t.status || "").toUpperCase() === "COMPLETED";
                  return (
                  <div
                    key={t.id}
                    className={`rounded-2xl bg-[#0f141d] border px-3.5 py-2.5 space-y-2 text-xs ${
                      isCompleted ? "border-amber-400/30" : "border-white/10"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-bold text-white block truncate">{t.title}</span>
                        <span className="text-[11px] text-slate-300/60">
                          {t.mode} • {t.startsIn} {t.prize ? `• Pool ${t.prize}` : ""}
                        </span>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold shrink-0 ${
                          isCompleted
                            ? "bg-amber-500/15 text-amber-300 border border-amber-400/30"
                            : "bg-emerald-500/15 text-emerald-300"
                        }`}
                      >
                        {isCompleted ? "🏆 COMPLETED" : "LIVE"}
                      </span>
                    </div>
                    {isCompleted && t.winnerTeam && (
                      <div className="rounded-xl bg-[#161b22] border border-amber-400/20 px-2.5 py-1.5 text-[11px] flex items-center justify-between gap-2">
                        <span className="text-amber-300 font-bold truncate">
                          🏆 {t.winnerTeam} {t.prizePoolPaid ? `• ${t.prizePoolPaid}` : ""}
                        </span>
                        {t.resultScreenshot && (
                          <img src={t.resultScreenshot} alt="Match Result" className="h-7 w-12 rounded object-cover border border-white/15 shrink-0" />
                        )}
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTournamentId(t.id);
                          setOrgStep("vault");
                        }}
                        className="rounded-lg bg-purple-500/15 hover:bg-purple-500/25 border border-purple-400/35 px-2 py-0.5 text-[10px] font-bold text-purple-200"
                      >
                        🔑 Room ID/Pass
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTournamentId(t.id);
                          setWinnerTotalPrizePool(t.prize || "");
                          if (t.firstPrize) setWinner1Prize(t.firstPrize);
                          if (t.secondPrize) setWinner2Prize(t.secondPrize);
                          if (t.thirdPrize) setWinner3Prize(t.thirdPrize);
                          setOrgStep("winners");
                        }}
                        className="rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 px-2 py-0.5 text-[10px] font-bold text-emerald-300"
                      >
                        🏆 Winner &amp; Prize
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTournamentId(t.id);
                          setNewTitle(t.title);
                          setNewMode((t.mode as "4v4 Squad" | "3v3 Trio" | "2v2 Duo" | "1v1 Solo") || "4v4 Squad");
                          setNewTime(t.startsIn || "11:30 AM");
                          setNewFormDeadline(t.formDeadline || "10:30 AM");
                          setNewFormDeadlineIso(t.formDeadlineIso || getTomorrow1030IstLocal());
                          setNewEntryFee(t.entry || "");
                          setNewPrize(t.prize || "");
                          setNewTotalMatches(t.totalMatches || 1);
                          setNewFirstPrize(t.firstPrize || "");
                          setNewSecondPrize(t.secondPrize || "");
                          setNewThirdPrize(t.thirdPrize || "");
                          setLaunchMsg("Editing tournament — save karte hi naya poster auto-update hoga!");
                        }}
                        className="rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/35 px-2 py-0.5 text-[10px] font-bold text-amber-300"
                      >
                        ✏️ Edit
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          setOrgPosterTitle(t.title);
                          const url = await generateEsportsPosterDataUrl({
                            title: t.title,
                            mode: t.mode,
                            map: t.map,
                            startsIn: t.startsIn,
                            formDeadline: t.formDeadline,
                            entry: t.entry,
                            prize: t.prize,
                            totalMatches: t.totalMatches,
                            firstPrize: t.firstPrize,
                            secondPrize: t.secondPrize,
                            thirdPrize: t.thirdPrize,
                            organizerName: t.organizerName || orgName,
                          });
                          setOrgPosterUrl(url);
                        }}
                        className="rounded-lg bg-cyan-400/15 hover:bg-cyan-400/25 border border-cyan-400/35 px-2 py-0.5 text-[10px] font-bold text-[#00f0ff]"
                      >
                        🖼️ Poster
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTournament(t.id)}
                        className="rounded-lg bg-rose-500/15 hover:bg-rose-500/30 border border-rose-500/30 px-2 py-0.5 text-[10px] font-bold text-rose-300"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => setOrgStep("vault")}
                className="w-full rounded-2xl bg-[#ff4655] hover:bg-rose-500 py-2.5 text-xs font-bold text-white"
              >
                Next: Send Room ID &amp; Password →
              </button>
              {orgPosterUrl && (
                <div className="rounded-2xl bg-[#0f141d] border border-cyan-400/30 p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#00f0ff]">🖼️ {orgPosterTitle}</span>
                    <button
                      type="button"
                      onClick={() => setOrgPosterUrl("")}
                      className="text-xs text-slate-400 hover:text-white"
                    >
                      ✕
                    </button>
                  </div>
                  <img src={orgPosterUrl} alt="Tournament Poster" className="w-full max-w-xs mx-auto rounded-xl border border-white/10" />
                  <a
                    href={orgPosterUrl}
                    download={`${orgPosterTitle.replace(/[^a-z0-9]+/gi, "_").toLowerCase()}_poster.png`}
                    className="block w-full text-center rounded-xl bg-[#00f0ff] hover:bg-cyan-300 py-2 text-xs font-black text-slate-950"
                  >
                    ⬇ Download Free PNG Poster
                  </a>
                </div>
              )}
            </div>
          )}
          {squads.length > 0 && (
            <div className="pt-3 border-t border-white/10 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-extrabold text-[#00f0ff]">
                  Joined Leaders — UTR, Phone &amp; QR ({squads.length})
                </p>
                <button
                  type="button"
                  onClick={loadOrganizerData}
                  className="rounded-lg bg-[#0f141d] border border-cyan-400/20 px-2.5 py-1 text-[10px] font-bold text-slate-300"
                >
                  Refresh
                </button>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {squads.map((sq) => (
                  <div
                    key={sq.id}
                    className="rounded-2xl bg-[#0f141d] border border-cyan-400/20 p-3 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-black text-white">
                        #{sq.slotNumber} • {sq.name}
                      </span>
                      <span className="font-mono-tabular text-[10px] text-slate-300/70">
                        UID: {sq.captainUid}
                      </span>
                    </div>
                    {sq.captainPhone && (
                      <p className="text-[11px] text-slate-300/80 font-mono-tabular">
                        Phone: {sq.captainPhone}
                      </p>
                    )}
                    {sq.entryUtr && (
                      <p className="text-[11px] font-bold text-emerald-300 bg-emerald-500/10 rounded-lg px-2.5 py-1 font-mono-tabular">
                        UTR: {sq.entryUtr}
                      </p>
                    )}
                    {sq.captainQr && (
                      <img
                        src={sq.captainQr}
                        alt={`${sq.name} QR`}
                        className="h-28 w-28 object-contain rounded-xl bg-white p-1"
                      />
                    )}
                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/10">
                      <span
                        className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                          sq.checkedIn
                            ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                            : "bg-rose-500/15 text-rose-300 border border-rose-500/30"
                        }`}
                      >
                        {sq.checkedIn ? "Approved ✓" : "Rejected ✕"}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={updatingSquadId === sq.id || sq.checkedIn}
                          onClick={() => handleSetSquadStatus(sq.id, true)}
                          className="rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 disabled:opacity-40 border border-emerald-500/30 px-2 py-1 text-[10px] font-bold text-emerald-300 transition"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={updatingSquadId === sq.id || !sq.checkedIn}
                          onClick={() => handleSetSquadStatus(sq.id, false)}
                          className="rounded-lg bg-rose-500/20 hover:bg-rose-500/30 disabled:opacity-40 border border-rose-500/30 px-2 py-1 text-[10px] font-bold text-rose-300 transition"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
        )}

        {/* SCREEN 3: SEND ROOM ID & PASSWORD + ACTIVITY LOGS */}
        {orgStep === "vault" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setOrgStep("create")}
                className="rounded-xl bg-[#161b22] border border-cyan-400/20 px-3 py-1.5 text-[11px] font-bold text-slate-300 hover:text-white"
              >
                ← Back to Create Match
              </button>
              <button
                type="button"
                onClick={() => setOrgStep("winners")}
                className="rounded-xl bg-[#00f0ff] hover:bg-cyan-300 px-3 py-1.5 text-[11px] font-black text-slate-950"
              >
                Announce Winners →
              </button>
            </div>
            <div className="grid gap-6 md:grid-cols-2">
          <form
            onSubmit={handleSaveVault}
            className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#161b22] p-5 space-y-4 shadow-xl"
          >
            <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-purple-500 to-amber-400" />
            <div>
              <h2 className="text-base font-extrabold text-white flex items-center gap-1.5">
                <KeyRound className="h-4 w-4 text-[#00f0ff]" />
                Send Room ID &amp; Password
              </h2>
              <p className="text-xs text-slate-300/60 mt-1">
                Registered Squad Leaders ko yahan se Room ID &amp; Password bhejein.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-bold text-slate-300/75 block mb-1">Room ID</label>
                <input
                  value={roomIdInput}
                  onChange={(e) => setRoomIdInput(e.target.value)}
                  className="w-full rounded-xl bg-[#0b0e14] border border-white/15 focus:border-[#ff4655] outline-none px-3 py-2.5 text-sm font-mono-tabular text-white transition"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-300/75 block mb-1">Password</label>
                <input
                  value={roomPassInput}
                  onChange={(e) => setRoomPassInput(e.target.value)}
                  className="w-full rounded-xl bg-[#0b0e14] border border-white/15 focus:border-[#ff4655] outline-none px-3 py-2.5 text-sm font-mono-tabular text-white transition"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-300/75 block mb-2">
                {activeLeague === "SMALL_LEAGUE"
                  ? "Authorized Team Leaders (2 Teams — Small League):"
                  : "Authorized Team Leaders:"}
              </label>
              {activeLeague === "SMALL_LEAGUE" ? (
                <div className="grid grid-cols-2 gap-2">
                  {[0, 1].map((idx) => {
                    const sq = squads[idx];
                    if (!sq) {
                      return (
                        <div
                          key={`small-empty-${idx}`}
                          className="rounded-2xl border border-dashed border-white/15 bg-[#0b0e14]/70 px-3 py-2.5 text-xs space-y-0.5"
                        >
                          <span className={`text-[10px] font-black block ${idx === 0 ? "text-[#00d4ff]" : "text-[#ff4655]"}`}>
                            {idx === 0 ? "🔵 TEAM 1" : "🔴 TEAM 2"}
                          </span>
                          <span className="text-[11px] font-semibold text-slate-400 block">
                            Waiting to join...
                          </span>
                        </div>
                      );
                    }
                    const checked = authorizedSquadIds.includes(sq.id);
                    const code = `TL-${String(sq.slotNumber).padStart(2, "0")}-${sq.captainUid.slice(-4)}`;
                    return (
                      <button
                        type="button"
                        key={sq.id}
                        onClick={() => toggleSquadWhitelist(sq.id)}
                        className={`text-left rounded-2xl px-3 py-2 text-xs border transition ${
                          checked
                            ? "bg-[#ff4655]/25 border-purple-400 text-[#00f0ff] font-bold"
                            : "bg-[#0f141d] border-white/10 text-slate-300/80"
                        }`}
                      >
                        <span className={`text-[9px] font-black block ${idx === 0 ? "text-[#00d4ff]" : "text-[#ff4655]"}`}>
                          {idx === 0 ? "🔵 TEAM 1" : "🔴 TEAM 2"} • {code}
                        </span>
                        <span className="block truncate">
                          {checked ? "✓ " : "○ "} {sq.name}
                        </span>
                        <span className="block text-[10px] text-slate-300/60 font-mono-tabular">
                          UID: {sq.captainUid}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : squads.length === 0 ? (
                <p className="rounded-xl bg-[#0b0e14] border border-white/10 p-3 text-xs text-slate-300/55">
                  Abhi koi Squad join nahi hui hai.
                </p>
              ) : (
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
                          ? "bg-[#ff4655]/25 border-purple-400 text-[#00f0ff] font-bold"
                          : "bg-[#0f141d] border-white/10 text-slate-300/60"
                      }`}
                    >
                      {checked ? "✓ " : "○ "} {sq.name}
                      <span className="block text-[10px] text-slate-300/50 font-mono-tabular">
                        UID: {sq.captainUid}
                      </span>
                    </button>
                  );
                })}
              </div>
              )}
            </div>

            {saveMsg && (
              <div className="rounded-2xl bg-emerald-500/15 border border-emerald-500/40 px-3 py-2 text-xs text-emerald-300">
                {saveMsg}
              </div>
            )}

            <button
              type="submit"
              className="w-full rounded-2xl bg-[#ff4655] hover:bg-rose-500 text-white font-extrabold py-2.5 text-xs"
            >
              Encrypt & Push to Selected Leaders
            </button>
          </form>

            <div className="rounded-2xl border border-white/10 bg-[#161b22] p-5 space-y-4 shadow-xl">
              <div>
                <h2 className="text-sm font-extrabold text-white">Recent Activity</h2>
                <p className="text-xs text-slate-300/60 mt-0.5">
                  Room ID pushes, squad joins, aur plan updates ka live feed.
                </p>
              </div>

              {auditLogs.length === 0 ? (
                <p className="text-xs text-slate-300/50">Abhi koi activity record nahi hai.</p>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {auditLogs.map((log) => (
                    <div
                      key={log.id}
                      className="text-xs bg-[#0b0e14] border border-white/10 rounded-xl px-3.5 py-2.5 text-slate-100 flex items-center justify-between gap-2"
                    >
                      <span className="truncate">
                        <strong className="text-[#00f0ff]">
                          {log.action === "VAULT_CREATED"
                            ? "Room ID Updated"
                            : log.action === "VAULT_VIEWED"
                              ? "Leader Viewed Room ID"
                              : log.action === "POINTS_UPDATED"
                                ? "Points Updated"
                                : log.action}
                        </strong>{" "}
                        <span className="text-slate-300/60">• {log.actorId}</span>
                      </span>
                      <span className="text-[10px] font-mono-tabular text-slate-300/50 shrink-0">
                        {new Date(log.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
        </div>
          </div>
        )}

        {/* SCREEN 4: ANNOUNCE WINNERS & PAYOUT REQUESTS */}
        {orgStep === "winners" && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setOrgStep("vault")}
                className="rounded-xl bg-[#161b22] border border-cyan-400/20 px-3 py-1.5 text-[11px] font-bold text-slate-300 hover:text-white"
              >
                ← Back to Room ID
              </button>
            </div>

            <form
              onSubmit={handleAnnounceWinners}
              className="rounded-3xl border border-[#ff4655]/35 bg-[#161b22] p-5 space-y-4"
            >
              <div>
                <h2 className="text-base font-extrabold text-white">
                  🏆 {activeLeague === "SMALL_LEAGUE" ? "Small League — Announce Match Winner" : "Grand League — Announce 1st, 2nd & 3rd Winners"}
                </h2>
                <p className="text-xs text-slate-300/70 mt-1">
                  {activeLeague === "SMALL_LEAGUE"
                    ? "Winner Team ka naam aur Free Fire custom result list ka screenshot daalein — ek clean Winner poster ban jayega."
                    : "1st, 2nd aur 3rd jeetne wali teams ka naam aur result screenshot daalein — Winner Poster ready ho jayega."}
                </p>
              </div>

              <div className={`grid gap-3 ${activeLeague === "SMALL_LEAGUE" ? "sm:grid-cols-1" : "sm:grid-cols-3"}`}>
                {(
                  activeLeague === "SMALL_LEAGUE"
                    ? [{ label: "🏆 Winner Team Name", val: winner1, setVal: setWinner1, prize: winner1Prize, setPrize: setWinner1Prize, border: "border-[#facc15]/45", text: "text-[#facc15]" }]
                    : ([
                        { label: "🥇 1st Winner", val: winner1, setVal: setWinner1, prize: winner1Prize, setPrize: setWinner1Prize, border: "border-[#ff4655]/35", text: "text-[#00f0ff]" },
                        { label: "🥈 2nd Winner", val: winner2, setVal: setWinner2, prize: winner2Prize, setPrize: setWinner2Prize, border: "border-cyan-400/25", text: "text-slate-300" },
                        { label: "🥉 3rd Winner", val: winner3, setVal: setWinner3, prize: winner3Prize, setPrize: setWinner3Prize, border: "border-white/10", text: "text-slate-300/80" },
                      ] as const)
                ).map((slot, idx) => {
                  const matched = squads.find((s) => s.name === slot.val);
                  return (
                    <div key={slot.label} className={`rounded-2xl bg-[#0f141d] border ${slot.border} p-3 space-y-2`}>
                      <label className={`text-xs font-black ${slot.text} block`}>
                        {slot.label}
                      </label>
                      {squads.length > 0 && (
                        <select
                          value={matched ? matched.name : ""}
                          onChange={(e) => slot.setVal(e.target.value)}
                          className="w-full rounded-xl bg-[#161b22] border border-cyan-400/20 px-2.5 py-2 text-xs text-white"
                        >
                          <option value="">Select Registered Team</option>
                          {squads.map((sq) => (
                            <option key={sq.id} value={sq.name}>
                              #{sq.slotNumber} — {sq.name}
                            </option>
                          ))}
                        </select>
                      )}
                      <input
                        required={idx === 0}
                        value={slot.val}
                        onChange={(e) => slot.setVal(e.target.value)}
                        placeholder={activeLeague === "SMALL_LEAGUE" ? "Winner Team Name" : `${idx + 1}${idx === 0 ? "st" : idx === 1 ? "nd" : "rd"} Team Name`}
                        className="w-full rounded-xl bg-[#161b22] border border-cyan-400/20 px-3 py-2 text-xs text-white"
                      />
                      <input
                        value={slot.prize}
                        onChange={(e) => slot.setPrize(e.target.value)}
                        placeholder="Prize (e.g. ₹300)"
                        className={`w-full rounded-xl bg-[#161b22] border border-cyan-400/20 px-3 py-2 text-xs ${slot.text} font-bold`}
                      />
                      {matched && (matched.captainPhone || matched.captainQr) && (
                        <div className="rounded-xl bg-[#161b22] border border-white/10 p-2 space-y-1.5 text-[11px]">
                          {matched.captainPhone && (
                            <p className="font-mono-tabular text-emerald-300">
                              Phone/UPI: {matched.captainPhone}
                            </p>
                          )}
                          {matched.captainQr && (
                            <img
                              src={matched.captainQr}
                              alt={`${matched.name} QR`}
                              className="h-24 w-24 object-contain rounded-lg bg-white p-1"
                            />
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {winnerMsg && (
                <div className="rounded-2xl bg-emerald-500/15 border border-emerald-500/30 p-3 text-xs text-emerald-300 font-bold">
                  {winnerMsg}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2 rounded-2xl bg-[#0f141d] border border-amber-400/25 p-3.5">
                <div>
                  <label className="text-[11px] font-bold text-slate-200 block mb-1.5">
                    🎨 Winner Team Side (Poster Theme)
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setWinnerTeamColor("BLUE")}
                      className={`rounded-xl py-2 text-xs font-black border transition ${
                        winnerTeamColor === "BLUE"
                          ? "bg-blue-500/25 border-[#00d4ff] text-[#00d4ff]"
                          : "bg-[#161b22] border-white/10 text-slate-300"
                      }`}
                    >
                      🔵 Blue Team
                    </button>
                    <button
                      type="button"
                      onClick={() => setWinnerTeamColor("RED")}
                      className={`rounded-xl py-2 text-xs font-black border transition ${
                        winnerTeamColor === "RED"
                          ? "bg-rose-500/25 border-[#ff4655] text-[#ff4655]"
                          : "bg-[#161b22] border-white/10 text-slate-300"
                      }`}
                    >
                      🔴 Red Team
                    </button>
                  </div>
                </div>
                <div>
                  <label className="text-[11px] font-bold text-amber-300 block mb-1">
                    💰 Total Prize Pool (₹)
                  </label>
                  <input
                    value={winnerTotalPrizePool}
                    onChange={(e) => setWinnerTotalPrizePool(e.target.value)}
                    placeholder="e.g. ₹500 Prize Pool"
                    className="w-full rounded-xl bg-[#161b22] border border-cyan-400/20 px-3 py-2 text-xs text-white font-bold"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-[11px] font-bold text-[#00f0ff] block mb-1">
                    📸 Custom Match Result Screenshot
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleWinnerScreenshotFile}
                    className="w-full text-[11px] text-slate-300 file:mr-2 file:rounded-lg file:border-0 file:bg-cyan-400/20 file:px-2.5 file:py-1 file:text-[11px] file:font-bold file:text-[#00f0ff]"
                  />
                  {winnerScreenshot && (
                    <img
                      src={winnerScreenshot}
                      alt="Match Result Preview"
                      className="mt-2 h-24 w-full rounded-xl object-contain bg-black/40 border border-white/15"
                    />
                  )}
                </div>
              </div>

              {winnerPosterUrl && (
                <div className="rounded-2xl bg-[#0f141d] border border-[#00f0ff]/35 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-[#00f0ff]">
                      🏆 Ready Winner Poster ({winnerTeamColor} TEAM)
                    </span>
                    <a
                      href={winnerPosterUrl}
                      download={`winner-poster-${winner1 || "champion"}.png`}
                      className="rounded-xl bg-[#00f0ff] hover:bg-cyan-300 px-3 py-1 text-[11px] font-black text-slate-950"
                    >
                      Download Poster ↓
                    </a>
                  </div>
                  <img
                    src={winnerPosterUrl}
                    alt="Generated Winner Poster"
                    className="w-full max-w-sm mx-auto rounded-2xl border border-white/15"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={isAnnouncing}
                className="w-full rounded-2xl bg-gradient-to-r from-[#ff4655] to-rose-500 hover:from-amber-300 hover:to-yellow-200 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-black py-3 text-xs shadow-lg transition"
              >
                {isAnnouncing ? "Announcing & Closing Tournament..." : "Announce Winners + Screenshot & Close Match 🏆"}
              </button>

              {claimKeys && (
                <div className="rounded-2xl bg-[#0f141d] border border-[#ff4655]/35 p-4 space-y-2.5">
                  <p className="text-xs font-extrabold text-[#00f0ff]">
                    🔐 Winner Secret Keys (Sirf Jeetne Wale Leaders ko Bhejein)
                  </p>
                  <div className="grid gap-2 sm:grid-cols-3 text-xs">
                    {(["1st", "2nd", "3rd"] as const).map((r) => (
                      <div
                        key={r}
                        className="rounded-xl bg-[#161b22] border border-cyan-400/20 px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <div>
                          <span className="text-[10px] text-slate-300/70 block">{r} Key</span>
                          <span className="font-mono-tabular font-black text-white">
                            {claimKeys[r]}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(claimKeys[r]);
                            setCopiedKeyRank(r);
                            setTimeout(() => setCopiedKeyRank(""), 1500);
                          }}
                          className="rounded-lg bg-[#ff4655] hover:bg-rose-500 px-2 py-1 text-[10px] font-bold text-white"
                        >
                          {copiedKeyRank === r ? "Copied!" : "Copy"}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </form>

            {/* All Registered Squads from Home (Phone, UTR & QR + 1-tap Winner Select) */}
            <div className="rounded-3xl border border-cyan-400/20 bg-[#161b22] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-white">
                  Registered Squads — Phone, UTR &amp; QR ({squads.length})
                </h3>
                <button
                  type="button"
                  onClick={loadOrganizerData}
                  className="rounded-xl bg-[#0f141d] border border-cyan-400/20 px-3 py-1 text-[11px] font-bold text-slate-300 hover:text-white"
                >
                  Refresh
                </button>
              </div>
              {squads.length === 0 ? (
                <p className="text-xs text-slate-300/60">
                  Abhi koi Squad Home Page se join nahi hui hai. Jaise hi koi Squad join karegi, uska Phone, UTR aur QR Code yahan automatically dikh jayega.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {squads.map((sq) => (
                    <div
                      key={sq.id}
                      className="rounded-2xl bg-[#0f141d] border border-cyan-400/20 p-3.5 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-black text-white">
                          #{sq.slotNumber} • {sq.name}
                        </span>
                        <span className="font-mono-tabular text-[10px] text-slate-300/70">
                          UID: {sq.captainUid}
                        </span>
                      </div>
                      {sq.captainPhone && (
                        <p className="font-mono-tabular text-[11px] text-slate-300/85">
                          Phone: {sq.captainPhone}
                        </p>
                      )}
                      {sq.entryUtr && (
                        <p className="font-mono-tabular text-[11px] font-bold text-emerald-300">
                          UTR: {sq.entryUtr}
                        </p>
                      )}
                      {sq.captainQr && (
                        <img
                          src={sq.captainQr}
                          alt={`${sq.name} QR`}
                          className="h-28 w-28 object-contain rounded-xl bg-white p-1"
                        />
                      )}
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => setWinner1(sq.name)}
                          className="w-full rounded-lg bg-[#00f0ff]/20 hover:bg-[#00f0ff]/35 border border-[#00f0ff]/40 py-1.5 text-[10px] font-black text-[#00f0ff]"
                        >
                          🏆 Set as Winner
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Direct Prize Payment Proof (UTR + Payment Screenshot) */}
            <div className="rounded-3xl border border-emerald-400/30 bg-[#161b22] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-emerald-300">
                    💸 Winner Prize Payment Proof (UTR + Screenshot)
                  </h3>
                  <p className="text-[11px] text-slate-300/70 mt-0.5">
                    Winner ko prize bhejne ke baad UTR aur Payment Screenshot yahan daalein — Home screen par proof live dikhega.
                  </p>
                </div>
                {activeLeague === "GRAND_LEAGUE" ? (
                  <select
                    value={directPayoutRank}
                    onChange={(e) => setDirectPayoutRank(e.target.value as "1st" | "2nd" | "3rd")}
                    className="rounded-xl bg-[#0f141d] border border-cyan-400/25 px-3 py-1.5 text-xs font-bold text-white"
                  >
                    <option value="1st">1st Winner</option>
                    <option value="2nd">2nd Winner</option>
                    <option value="3rd">3rd Winner</option>
                  </select>
                ) : (
                  <span className="rounded-xl bg-amber-500/15 border border-amber-400/35 px-3 py-1 text-[11px] font-black text-amber-300">
                    🏆 Match Winner
                  </span>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-[11px] font-bold text-slate-200 block mb-1">
                    1. Payout UTR / Ref No.
                  </label>
                  <input
                    value={payoutUtrInputs[directPayoutRank] || ""}
                    onChange={(e) =>
                      setPayoutUtrInputs((prev) => ({ ...prev, [directPayoutRank]: e.target.value }))
                    }
                    placeholder="12-digit UPI UTR Number"
                    className="w-full rounded-xl bg-[#0f141d] border border-cyan-400/25 px-3 py-2 text-xs text-white font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-200 block mb-1">
                    2. Payment Proof Screenshot
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handlePayoutProofFile(directPayoutRank, e)}
                    className="w-full text-[11px] text-slate-300 file:mr-2 file:rounded-lg file:border-0 file:bg-emerald-500/20 file:px-2.5 file:py-1 file:text-[11px] file:font-bold file:text-emerald-300"
                  />
                </div>
              </div>
              {payoutProofInputs[directPayoutRank] && (
                <img
                  src={payoutProofInputs[directPayoutRank]}
                  alt="Payment Proof Preview"
                  className="h-32 rounded-xl object-contain bg-black/40 border border-white/15 p-1"
                />
              )}
              {directPayoutMsg && (
                <p className="text-xs font-bold text-emerald-300">{directPayoutMsg}</p>
              )}
              <button
                type="button"
                onClick={() => handleMarkPaid(directPayoutRank)}
                className="w-full rounded-2xl bg-emerald-500 hover:bg-emerald-400 py-2.5 text-xs font-black text-slate-950"
              >
                Save UTR + Payment Proof &amp; Mark {directPayoutRank} Paid ✓
              </button>
            </div>

            {/* Clean Read-Only Winner UPI & QR Inbox (Submitted from Home Page) */}
            <div className="rounded-3xl border border-cyan-400/20 bg-[#161b22] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-white">
                  Winner UPI ID &amp; QR Inbox
                </h3>
                <button
                  type="button"
                  onClick={loadOrganizerData}
                  className="rounded-xl bg-[#0f141d] border border-cyan-400/20 px-3 py-1 text-[11px] font-bold text-slate-300 hover:text-white"
                >
                  Refresh
                </button>
              </div>
              {winnerClaims.length === 0 ? (
                <p className="text-xs text-slate-300/60">
                  Jab Winner Leader Home Page par Secret Key se apna UPI ID ya QR upload karega, woh yahan dikhega.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {winnerClaims.map((c) => (
                    <div
                      key={c.rank}
                      className="rounded-2xl bg-[#0f141d] border border-cyan-400/20 p-4 space-y-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-black text-[#00f0ff]">
                          {c.rank} • {c.squadName}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            c.status === "PAID"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-[#00f0ff]/15 text-[#00f0ff]"
                          }`}
                        >
                          {c.status === "PAID" ? "PAID ✓" : "PENDING"}
                        </span>
                      </div>
                      {c.upiId && (
                        <p className="font-mono-tabular text-white bg-[#161b22] rounded-xl px-3 py-2">
                          UPI: {c.upiId}
                        </p>
                      )}
                      {c.qrImage && (
                        <img
                          src={c.qrImage}
                          alt={`${c.squadName} QR`}
                          className="h-36 w-36 object-contain rounded-xl bg-white p-1"
                        />
                      )}
                      {c.paymentProofScreenshot && (
                        <img
                          src={c.paymentProofScreenshot}
                          alt={`${c.squadName} Payment Proof`}
                          className="h-36 w-full object-contain rounded-xl bg-black/40 border border-emerald-400/30 p-1"
                        />
                      )}
                      {c.status !== "PAID" && (
                        <div className="space-y-2">
                          <input
                            value={payoutUtrInputs[c.rank] || ""}
                            onChange={(e) =>
                              setPayoutUtrInputs((prev) => ({ ...prev, [c.rank]: e.target.value }))
                            }
                            placeholder="Payout UTR / Ref No."
                            className="w-full rounded-xl bg-[#161b22] border border-cyan-400/20 px-3 py-1.5 text-[11px] text-white font-mono-tabular"
                          />
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => handlePayoutProofFile(c.rank, e)}
                            className="w-full text-[10px] text-slate-300 file:mr-2 file:rounded-lg file:border-0 file:bg-emerald-500/20 file:px-2 file:py-1 file:text-[10px] file:font-bold file:text-emerald-300"
                          />
                          <button
                            type="button"
                            onClick={() => handleMarkPaid(c.rank)}
                            className="w-full rounded-xl bg-emerald-500 hover:bg-emerald-400 py-2 text-xs font-black text-slate-950"
                          >
                            Mark Prize Paid ✓
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Live Points Table Updater + Reset Lobby */}
            <div className="rounded-3xl border border-cyan-400/25 bg-[#161b22] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-[#00f0ff]">
                    📊 Update Live Points Table
                  </h3>
                  <p className="text-[11px] text-slate-300/70">
                    Har squad ka Placement (#1–#12) aur Kills daalein — Points tab live update hoga.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isResettingLobby}
                  onClick={async () => {
                    if (isResettingLobby) return;
                    setIsResettingLobby(true);
                    try {
                      const res = await fetch("/api/tournaments", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ action: "reset_lobby" }),
                      });
                      if (res.ok) {
                        setPointsMsg("✓ Lobby reset! Naye match ke liye 0/12 slots ready hain.");
                        setClaimKeys(null);
                        setWinnerMsg("");
                        await loadOrganizerData();
                      }
                    } finally {
                      setIsResettingLobby(false);
                    }
                  }}
                  className="shrink-0 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 px-3 py-1.5 text-[10px] font-black text-rose-300 disabled:opacity-50"
                >
                  {isResettingLobby ? "Resetting..." : "Start Fresh Lobby 🔄"}
                </button>
              </div>

              {squads.length > 0 && (
                <div className="space-y-2">
                  {squads.map((sq) => {
                    const cur = scoreInputs[sq.id] || { placement: sq.slotNumber, kills: 0 };
                    return (
                      <div
                        key={`pts-${sq.id}`}
                        className="rounded-xl bg-[#0f141d] border border-white/10 p-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="font-bold text-white truncate flex-1">
                          #{sq.slotNumber} • {sq.name}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <label className="text-[10px] text-slate-400">Rank</label>
                          <input
                            type="number"
                            min={1}
                            max={48}
                            value={cur.placement}
                            onChange={(e) =>
                              setScoreInputs((prev) => ({
                                ...prev,
                                [sq.id]: { ...cur, placement: Number(e.target.value) || 1 },
                              }))
                            }
                            className="w-12 rounded-lg bg-[#161b22] border border-white/15 px-2 py-1 text-center text-white font-mono-tabular"
                          />
                          <label className="text-[10px] text-slate-400">Kills</label>
                          <input
                            type="number"
                            min={0}
                            max={99}
                            value={cur.kills}
                            onChange={(e) =>
                              setScoreInputs((prev) => ({
                                ...prev,
                                [sq.id]: { ...cur, kills: Number(e.target.value) || 0 },
                              }))
                            }
                            className="w-12 rounded-lg bg-[#161b22] border border-white/15 px-2 py-1 text-center text-[#00f0ff] font-mono-tabular"
                          />
                        </div>
                      </div>
                    );
                  })}
                  <button
                    type="button"
                    onClick={async () => {
                      const results = squads.map((sq) => {
                        const cur = scoreInputs[sq.id] || { placement: sq.slotNumber, kills: 0 };
                        return {
                          squadId: sq.id,
                          squadName: sq.name,
                          matchNumber: 1,
                          placement: cur.placement,
                          kills: cur.kills,
                        };
                      });
                      const res = await fetch("/api/tournaments", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ action: "update_results", results }),
                      });
                      if (res.ok) {
                        setPointsMsg("✓ Live Points Table update ho gaya!");
                      }
                    }}
                    className="w-full rounded-xl bg-[#00f0ff] hover:bg-cyan-300 py-2.5 text-xs font-black text-slate-950"
                  >
                    Save &amp; Update Points Table 📊
                  </button>
                </div>
              )}

              {pointsMsg && (
                <p className="text-xs font-bold text-emerald-300">{pointsMsg}</p>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
