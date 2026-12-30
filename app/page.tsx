"use client";

import Link from "next/link";
import React, { useEffect, useRef, useState } from "react";
import {
  ConfirmationResult,
  getRedirectResult,
  GoogleAuthProvider,
  RecaptchaVerifier,
  signInWithCredential,
  signInWithPhoneNumber,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from "firebase/auth";
import { getFirebaseAuth, googleProvider, isFirebaseConfigured } from "@/lib/firebase";
import { generateEsportsPosterDataUrl } from "@/lib/poster-generator";
import { isRegistrationClosed } from "@/lib/deadline";

const HOST_SAFETY_RULES: Array<[string, string]> = [
  ["1. 100% Skill Game (No Gambling):", "ScrimSync sirf skill-based Free Fire tournaments host karta hai — koi betting ya satta nahi."],
  ["2. 18+ & Restricted States:", "Paid matches sirf 18+ ke liye hain. Assam, Odisha, Telangana, Nagaland, Sikkim aur Andhra Pradesh allowed nahi."],
  ["3. Payment & UID Cutoff Deadline:", "Entry fee, 12-digit UTR aur UID sirf Organizer ki set deadline tak valid hain — cutoff ke baad registration auto-lock."],
  ["4. 5-Min Max Wait:", "Match start time ke baad sirf 5 min wait hoga — late aane ya kick hone par no entry, no refund."],
  ["5. No Refund After Room ID:", "Room ID/Pass release hone ke baad koi refund nahi milega. Refund sirf Host-side match cancel hone par hoga."],
  ["6. Wrong QR/UPI = Player Risk:", "Prize sirf registration wale Leader QR/UPI par jayega — galat QR/UPI dene par dubara pay nahi hoga."],
  ["7. 4v4 & Fair Play Bans:", "Mobile only — No Emulator, No Grenade, No Double Vector, No Roof Camping, No Forbidden Revive/Tool, No Hack/Teaming."],
  ["8. Net / Call / Crash = No Rematch:", "Player ke internet, ping, call, ya phone crash par Host ki koi zimmedari nahi aur rematch nahi hoga."],
  ["9. Fake UTR / Fraud = Permanent Ban:", "Fake/duplicate 12-digit UTR ya edited screenshot pe slot reject, Room ID block aur permanent ban."],
  ["10. 5-Min Proof & Prize Hold:", "Complaint proof match ke 5 min ke andar screen-recording se dena hoga — verification tak prize hold rahega."],
  ["11. Substitute / UID Mismatch:", "Bina permission player badalne ya unknown UID room mein aane par turant kick + no refund."],
  ["12. Room ID Leak = Squad Ban:", "Room ID/Pass bahar share karne par poori squad disqualify aur permanent ban hogi."],
  ["13. Server Crash / Reschedule:", "Match restart sirf game server crash ya 90%+ disconnect pe hoga; kam teams pe Host reschedule/cancel kar sakta hai."],
  ["14. Organizer Final Decision:", "Har dispute, draw, ya disqualification par Organizer / Admin ka decision final hoga. Abuse/blackmail pe permanent ban."],
  ["15. Custom Room Settings Final:", "Custom Room Admin/Organizer ke according banega — jaise bana hai waise hi khelna padega (setting change ki demand allowed nahi)."],
];
import { Capacitor } from "@capacitor/core";
import { App as CapacitorApp } from "@capacitor/app";
import { SocialLogin } from "@capgo/capacitor-social-login";
import {
  Check,
  Copy,
  Crown,
  Download,
  Headphones,
  HelpCircle,
  Home,
  Lock,
  LogOut,
  Settings,
  ShieldCheck,
  Swords,
  Trophy,
  User,
} from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

type NavKey = "home" | "squads" | "vault" | "standings";

interface VerifiedUser {
  id: string;
  email: string;
  name: string;
  phoneNumber: string;
  freeFireUid: string;
  role: "PLAYER" | "ORGANIZER" | "ADMIN";
  trustScore: number;
}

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

interface Standing {
  squadId: string;
  squadName: string;
  slotNumber: number;
  placement: number;
  kills: number;
  placementPoints: number;
  killPoints: number;
  totalPoints: number;
  isBooyah: boolean;
}

interface AuditLog {
  id: string;
  actorId: string;
  action: string;
  targetId: string;
  timestamp: string;
}

const SOCIAL_LINKS = [
  {
    name: "YouTube",
    href: "https://youtube.com",
    svg: (
      <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden="true">
        <rect width="24" height="24" rx="6" fill="#FF0000" />
        <path d="M10 15.5v-7l6 3.5-6 3.5Z" fill="#FFFFFF" />
      </svg>
    ),
  },
  {
    name: "Instagram",
    href: "https://www.instagram.com/uk_02__bloody_/",
    svg: (
      <span className="h-7 w-7 rounded-lg bg-gradient-to-tr from-[#feda75] via-[#d62976] to-[#4f5bd5] flex items-center justify-center shadow-sm">
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
          <rect x="4" y="4" width="16" height="16" rx="4.5" fill="none" stroke="#FFFFFF" strokeWidth="2" />
          <circle cx="12" cy="12" r="3.6" fill="none" stroke="#FFFFFF" strokeWidth="2" />
          <circle cx="17" cy="7" r="1.2" fill="#FFFFFF" />
        </svg>
      </span>
    ),
  },
  {
    name: "Facebook",
    href: "https://facebook.com",
    svg: (
      <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden="true">
        <rect width="24" height="24" rx="6" fill="#1877F2" />
        <path
          d="M15.4 13.5l.4-2.8h-2.7V8.9c0-.8.4-1.5 1.6-1.5H16V5s-1.1-.2-2.2-.2c-2.3 0-3.8 1.4-3.8 3.9v2H7.5v2.8H10V22h3.1v-8.5h2.3Z"
          fill="#FFFFFF"
        />
      </svg>
    ),
  },
  {
    name: "Discord",
    href: "https://discord.com",
    svg: (
      <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden="true">
        <rect width="24" height="24" rx="6" fill="#5865F2" />
        <path
          d="M17.3 7.6a12 12 0 0 0-3-.9l-.2.3a11 11 0 0 1 2.7 1.1 9 9 0 0 0-9.6 0A11 11 0 0 1 9.9 7l-.2-.3a12 12 0 0 0-3 .9C4.8 10.4 4.3 13.2 4.6 16a12 12 0 0 0 3.7 1.8l.5-.8a8 8 0 0 1-1.3-.6l.3-.2a8.7 8.7 0 0 0 8.4 0l.3.2a8 8 0 0 1-1.3.6l.5.8A12 12 0 0 0 19.4 16c.3-3.1-.5-5.9-2.1-8.4ZM9.7 14.3c-.7 0-1.3-.7-1.3-1.5s.6-1.5 1.3-1.5 1.3.7 1.3 1.5-.6 1.5-1.3 1.5Zm4.6 0c-.7 0-1.3-.7-1.3-1.5s.6-1.5 1.3-1.5 1.3.7 1.3 1.5-.6 1.5-1.3 1.5Z"
          fill="#FFFFFF"
        />
      </svg>
    ),
  },
];

function hasDisplayValue(v?: string | null): boolean {
  const s = (v || "").trim();
  if (!s) return false;
  return !["₹0", "rs 0", "rs. 0", "0", "none", "n/a", "na", "-"].includes(s.toLowerCase());
}

const FEATURED_EVENTS: Array<{
  id: string;
  title: string;
  map: string;
  mode: string;
  prize: string;
  prizeBreakdown: string;
  entry: string;
  startsIn: string;
  formDeadline?: string;
  formDeadlineIso?: string;
  status: string;
  slotsFilled: number;
  maxSlots: number;
  totalMatches?: number;
  hostUpi?: string;
  hostQr?: string;
  firstPrize?: string;
  secondPrize?: string;
  thirdPrize?: string;
}> = [
  {
    id: "ff-bermuda-night-01",
    title: "ScrimSync Night Series #14",
    map: "Bermuda",
    mode: "4v4 Squad",
    prize: "₹80",
    prizeBreakdown: "Squad Entry ₹40 • Prize ₹80",
    entry: "₹40",
    startsIn: "Starts in 18m",
    status: "LIVE",
    slotsFilled: 0,
    maxSlots: 12,
  },
  {
    id: "ff-bermuda-duo-02",
    title: "Bermuda 2v2 Duo Custom",
    map: "Bermuda",
    mode: "2v2 Duo",
    prize: "₹40",
    prizeBreakdown: "Duo Entry ₹20 • Prize ₹40",
    entry: "₹20",
    startsIn: "Today • 10:30 PM",
    status: "OPEN",
    slotsFilled: 0,
    maxSlots: 24,
  },
  {
    id: "ff-bermuda-solo-03",
    title: "Bermuda 1v1 Solo Clash",
    map: "Bermuda",
    mode: "1v1 Solo",
    prize: "₹20",
    prizeBreakdown: "Solo Entry ₹10 • Prize ₹20",
    entry: "₹10",
    startsIn: "Tomorrow • 7:00 PM",
    status: "OPEN",
    slotsFilled: 0,
    maxSlots: 48,
  },
  {
    id: "ff-bermuda-trio-04",
    title: "Bermuda 3v3 Trio Custom",
    map: "Bermuda",
    mode: "3v3 Trio",
    prize: "₹60",
    prizeBreakdown: "Trio Entry ₹30 • Prize ₹60",
    entry: "₹30",
    startsIn: "Tomorrow • 8:30 PM",
    status: "OPEN",
    slotsFilled: 0,
    maxSlots: 16,
  },
];

function MatchCountdown({ fallback }: { fallback: string }) {
  return <>⏰ {fallback || "10:30 AM"}</>;
}

export default function ScrimSyncApp() {
  const [activeNav, setActiveNav] = useState<NavKey>("home");
  const [filterMode, setFilterMode] = useState<"ALL" | "1v1 Solo" | "2v2 Duo" | "3v3 Trio" | "4v4 Squad">("ALL");
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [introStep, setIntroStep] = useState<"welcome" | "login">("welcome");
  const [settingsTab, setSettingsTab] = useState<"none" | "care" | "help">("none");
  const [dailySeriesTitle, setDailySeriesTitle] = useState("ScrimSync Night Series #14");
  const [customEvents, setCustomEvents] = useState<typeof FEATURED_EVENTS>([]);
  const [loginMode, setLoginMode] = useState<"google" | "phone">("google");
  const [otpSent, setOtpSent] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showInstallTip, setShowInstallTip] = useState(false);
  const [isInstalledApp, setIsInstalledApp] = useState(false);
  const [smsConfirmation, setSmsConfirmation] = useState<ConfirmationResult | null>(null);
  const [gsiButtonReady, setGsiButtonReady] = useState(false);
  const googleBtnRef = useRef<HTMLDivElement | null>(null);
  const [joiningEvent, setJoiningEvent] = useState<(typeof FEATURED_EVENTS)[number] | null>(null);
  const [joinSuccessSlot, setJoinSuccessSlot] = useState<{ slotNumber: number; name: string } | null>(null);
  const [isJoiningSubmitting, setIsJoiningSubmitting] = useState(false);
  const [joinError, setJoinError] = useState("");
  const [myRegistration, setMyRegistration] = useState<{
    squadId: string;
    slotNumber: number;
    squadName: string;
    captainUid: string;
    captainPhone: string;
    captainQr: string;
    entryUtr: string;
    tournamentTitle: string;
  } | null>(null);
  const [showLegalModal, setShowLegalModal] = useState(false);

  // Auth State (Clean empty inputs, persisted in localStorage)
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState<VerifiedUser | null>(null);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [uid, setUid] = useState("");
  const [discord, setDiscord] = useState("");
  const [authStatus, setAuthStatus] = useState("");
  const [authError, setAuthError] = useState("");

  // Tournament & Squads State
  const [squads, setSquads] = useState<Squad[]>([]);
  const [standings, setStandings] = useState<Standing[]>([]);
  const [instaSlotText, setInstaSlotText] = useState("");
  const [newSquadName, setNewSquadName] = useState("");
  const [newSquadUid, setNewSquadUid] = useState("");
  const [newSquadPhone, setNewSquadPhone] = useState("");
  const [newSquadQr, setNewSquadQr] = useState("");
  const [entryUtr, setEntryUtr] = useState("");
  const [copyToast, setCopyToast] = useState("");
  const [defaultEntry, setDefaultEntry] = useState<{ hostUpi?: string; hostQr?: string }>({});
  const [winnerAnnouncement, setWinnerAnnouncement] = useState<{
    tournamentId?: string;
    leagueType?: "SMALL_LEAGUE" | "GRAND_LEAGUE";
    tournamentTitle: string;
    winnerTeamColor?: "BLUE" | "RED";
    winnerPosterUrl?: string;
    totalPrizePool?: string;
    resultScreenshot?: string;
    first: { squadName: string; prize: string };
    second: { squadName: string; prize: string };
    third: { squadName: string; prize: string };
  } | null>(null);
  const [prizeClaims, setPrizeClaims] = useState<
    Array<{ rank: "1st" | "2nd" | "3rd"; status: "PENDING" | "PAID"; utr?: string; paymentProofScreenshot?: string }>
  >([]);
  const [claimRank, setClaimRank] = useState<"1st" | "2nd" | "3rd">("1st");
  const [claimSquad, setClaimSquad] = useState("");
  const [claimUpi, setClaimUpi] = useState("");
  const [upiMsg, setUpiMsg] = useState("");
  const [claimQr, setClaimQr] = useState("");
  const [qrMsg, setQrMsg] = useState("");
  const [showCreateMatch, setShowCreateMatch] = useState(false);
  const [cTitle, setCTitle] = useState("");
  const [cMode, setCMode] = useState<"4v4 Squad" | "2v2 Duo" | "1v1 Solo">("4v4 Squad");
  const [cMatches, setCMatches] = useState(1);
  const [cTime, setCTime] = useState("Tonight 9:00 PM");
  const [cPrize, setCPrize] = useState("");
  const [cP1, setCP1] = useState("");
  const [cP2, setCP2] = useState("");
  const [cP3, setCP3] = useState("");
  const [posterPreviewUrl, setPosterPreviewUrl] = useState("");
  const [posterTitle, setPosterTitle] = useState("");
  const [cMsg, setCMsg] = useState("");
  const [showSetWinners, setShowSetWinners] = useState(false);
  const [w1, setW1] = useState("");
  const [w1Prize, setW1Prize] = useState("₹0");
  const [w2, setW2] = useState("");
  const [w2Prize, setW2Prize] = useState("₹0");
  const [w3, setW3] = useState("");
  const [w3Prize, setW3Prize] = useState("₹0");
  const [wMsg, setWMsg] = useState("");
  const [hostKeys, setHostKeys] = useState<Record<"1st" | "2nd" | "3rd", string> | null>(null);
  const [claimKeyInput, setClaimKeyInput] = useState("");
  const [showClaimBox, setShowClaimBox] = useState(false);
  const [unlockedRank, setUnlockedRank] = useState<"1st" | "2nd" | "3rd" | null>(null);
  const [keyError, setKeyError] = useState("");

  // Room Vault State
  const [authorizedSquadIds, setAuthorizedSquadIds] = useState<string[]>([]);
  const [roomIdInput, setRoomIdInput] = useState("88492014");
  const [roomPassInput, setRoomPassInput] = useState("FF2026");
  const [selectedPlayerSquadId, setSelectedPlayerSquadId] = useState("");
  const [vaultReveal, setVaultReveal] = useState<{
    roomId?: string;
    password?: string;
    watermark?: string;
    error?: string;
  } | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [cipherPreview, setCipherPreview] = useState("");
  const [liveAlert, setLiveAlert] = useState<string>("");
  const knownTournamentIdsRef = useRef<Set<string>>(new Set());
  const firstLoadDoneRef = useRef(false);
  const isPoppingRef = useRef(false);
  const backStateRef = useRef({
    activeNav: "home" as NavKey,
    joiningEvent: false,
    showAuthModal: false,
    showClaimBox: false,
    isLoggedIn: false,
    introStep: "welcome" as "welcome" | "login",
  });
  backStateRef.current = {
    activeNav,
    joiningEvent: Boolean(joiningEvent),
    showAuthModal,
    showClaimBox,
    isLoggedIn: Boolean(user),
    introStep,
  };

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const handle = CapacitorApp.addListener("backButton", () => {
      const s = backStateRef.current;
      if (!s.isLoggedIn) {
        if (s.introStep === "login") {
          setIntroStep("welcome");
        } else {
          void CapacitorApp.exitApp();
        }
        return;
      }
      if (s.joiningEvent) {
        setJoiningEvent(null);
      } else if (s.showAuthModal) {
        setShowAuthModal(false);
      } else if (s.showClaimBox) {
        setShowClaimBox(false);
      } else if (s.activeNav !== "home") {
        setActiveNav("home");
      } else {
        void CapacitorApp.exitApp();
      }
    });
    return () => {
      void handle.then((l) => l.remove());
    };
  }, []);

  async function loadData() {
    let activeUidForFetch = "";
    try {
      const savedU = localStorage.getItem("scrimsync_user");
      if (savedU) activeUidForFetch = (JSON.parse(savedU)?.freeFireUid || "").trim();
      if (!activeUidForFetch) {
        const savedR = localStorage.getItem("scrimsync_my_reg");
        if (savedR) activeUidForFetch = (JSON.parse(savedR)?.captainUid || "").trim();
      }
    } catch {
      // ignore
    }
    const [tRes, vRes, wRes] = await Promise.all([
      fetch(activeUidForFetch ? `/api/tournaments?uid=${encodeURIComponent(activeUidForFetch)}` : "/api/tournaments"),
      fetch("/api/vault"),
      fetch("/api/winners"),
    ]);
    if (wRes.ok) {
      const wData = await wRes.json();
      setWinnerAnnouncement(wData.announcement || null);
      if (Array.isArray(wData.claims)) setPrizeClaims(wData.claims);
    }
    if (tRes.ok) {
      const tData = await tRes.json();
      setSquads(tData.squads || []);
      setStandings(tData.standings || []);
      setInstaSlotText(tData.instaSlotText || "");
      if (tData.defaultEntry) {
        setDefaultEntry(tData.defaultEntry);
      }
      if (Array.isArray(tData.customTournaments)) {
        const list = tData.customTournaments as typeof FEATURED_EVENTS;
        let seenSaved: string[] = [];
        try {
          const rawSeen = localStorage.getItem("scrimsync_seen_tournaments");
          if (rawSeen) seenSaved = JSON.parse(rawSeen) as string[];
        } catch {
          // ignore
        }
        const seenSet = new Set([...knownTournamentIdsRef.current, ...seenSaved]);
        const newest = list.find((t) => !seenSet.has(t.id));
        if (newest && (firstLoadDoneRef.current || seenSaved.length > 0)) {
          const msg = `🔥 New Match Live: ${newest.title} (${newest.mode}${newest.entry ? ` • ${newest.entry}` : ""})`;
          setLiveAlert(msg);
          if (typeof Notification !== "undefined" && Notification.permission === "granted") {
            new Notification("ScrimSync — New Match Live!", {
              body: `${newest.title} • ${newest.mode} • ${newest.startsIn}`,
              icon: "/uk-icon.svg",
            });
          }
        }
        list.forEach((t) => knownTournamentIdsRef.current.add(t.id));
        try {
          localStorage.setItem(
            "scrimsync_seen_tournaments",
            JSON.stringify(Array.from(knownTournamentIdsRef.current).slice(-30))
          );
        } catch {
          // ignore
        }
        firstLoadDoneRef.current = true;
        setCustomEvents(list);
      }
    }
    if (vRes.ok) {
      const vData = await vRes.json();
      setAuthorizedSquadIds(vData.authorizedSquadIds || []);
      setAuditLogs(vData.auditLogs || []);
      setCipherPreview(vData.encryptedPreview?.ciphertextSample || "");
    }
  }

  useEffect(() => {
    const istNow = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
    const start = new Date(2026, 11, 26);
    const today = new Date(istNow.getFullYear(), istNow.getMonth(), istNow.getDate());
    const diffDays = Math.floor((today.getTime() - start.getTime()) / 86400000);
    setDailySeriesTitle(`ScrimSync Night Series #${14 + Math.max(0, diffDays)}`);
    loadData();
    try {
      const savedReg = localStorage.getItem("scrimsync_my_reg");
      if (savedReg) setMyRegistration(JSON.parse(savedReg));
    } catch {
      // ignore storage errors
    }
    try {
      const saved = localStorage.getItem("scrimsync_user");
      if (saved) {
        const parsed = JSON.parse(saved) as VerifiedUser;
        setUser(parsed);
        setName(parsed.name || "");
        if (parsed.email) {
          fetch(`/api/auth/verify?email=${encodeURIComponent(parsed.email)}`)
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => {
              if (d?.role && d.role !== parsed.role) {
                const updated = { ...parsed, role: d.role };
                setUser(updated);
                localStorage.setItem("scrimsync_user", JSON.stringify(updated));
              }
            })
            .catch(() => {});
        }
      }
    } catch {
      // ignore storage errors
    } finally {
      setAuthChecked(true);
    }

    const auth = getFirebaseAuth();
    if (auth) {
      getRedirectResult(auth)
        .then(async (cred) => {
          if (!cred?.user) return;
          const gEmail = cred.user.email || "";
          const gName = cred.user.displayName || gEmail.split("@")[0];
          const firebaseIdToken = await cred.user.getIdToken().catch(() => "");
          const res = await fetch("/api/auth/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              loginMethod: "google",
              firebaseIdToken,
              email: gEmail,
              name: gName,
              role: "ORGANIZER",
            }),
          });
          const data = await res.json();
          if (res.ok && data.user) {
            setUser(data.user);
            setName(data.user.name || "");
            localStorage.setItem("scrimsync_user", JSON.stringify(data.user));
          }
        })
        .catch(() => {});
    }
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
    if (standalone) {
      setIsInstalledApp(true);
    }
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const installedHandler = () => {
      setIsInstalledApp(true);
      setInstallPrompt(null);
      setShowInstallTip(false);
    };
    window.addEventListener("beforeinstallprompt", handler);
    window.addEventListener("appinstalled", installedHandler);
    const pollTimer = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      void loadData();
    }, 30000);
    if (typeof Notification !== "undefined" && Notification.permission === "default") {
      Notification.requestPermission().catch(() => {});
    }
    const onPopState = (ev: PopStateEvent) => {
      isPoppingRef.current = true;
      const cur = backStateRef.current;
      if (!cur.isLoggedIn) {
        if (cur.introStep === "login") {
          setIntroStep("welcome");
        }
      } else if (cur.joiningEvent) {
        setJoiningEvent(null);
      } else if (cur.showAuthModal) {
        setShowAuthModal(false);
      } else if (cur.showClaimBox) {
        setShowClaimBox(false);
      } else {
        const targetNav = (ev.state as { nav?: NavKey } | null)?.nav || "home";
        setActiveNav(targetNav);
      }
      setTimeout(() => {
        isPoppingRef.current = false;
      }, 0);
    };
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
      clearInterval(pollTimer);
      window.removeEventListener("beforeinstallprompt", handler);
      window.removeEventListener("appinstalled", installedHandler);
    };
  }, []);

  useEffect(() => {
    if (isPoppingRef.current) return;
    if ((!user && introStep === "login") || activeNav !== "home" || joiningEvent || showAuthModal || showClaimBox) {
      window.history.pushState(
        { nav: activeNav, introStep },
        "",
        window.location.pathname
      );
    }
  }, [user, introStep, activeNav, joiningEvent, showAuthModal, showClaimBox]);

  // Native Android Google Credential Manager (ChatGPT-style native popup) OR Web Google One Tap
  useEffect(() => {
    const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
    if (Capacitor.isNativePlatform()) {
      setIsInstalledApp(true);
      if (googleClientId) {
        SocialLogin.initialize({
          google: { webClientId: googleClientId },
        }).catch(() => {});
      }
      return;
    }
    if (!authChecked || user || !googleClientId || introStep !== "login") return;

    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => {
      const gsi = (
        window as unknown as {
          google?: {
            accounts?: {
              id?: {
                initialize: (cfg: {
                  client_id: string;
                  callback: (resp: { credential?: string }) => void;
                  auto_select?: boolean;
                  use_fedcm_for_prompt?: boolean;
                  cancel_on_tap_outside?: boolean;
                }) => void;
                prompt: (
                  cb?: (notification: {
                    isNotDisplayed: () => boolean;
                    isSkippedMoment: () => boolean;
                  }) => void
                ) => void;
                renderButton: (
                  parent: HTMLElement,
                  options: {
                    theme?: "outline" | "filled_blue" | "filled_black";
                    size?: "large" | "medium" | "small";
                    shape?: "rectangular" | "pill" | "circle" | "square";
                    text?: "signin_with" | "signup_with" | "continue_with" | "signin";
                    width?: number;
                    logo_alignment?: "left" | "center";
                  }
                ) => void;
              };
            };
          };
        }
      ).google;

      if (!gsi?.accounts?.id) return;
      gsi.accounts.id.initialize({
        client_id: googleClientId,
        auto_select: false,
        use_fedcm_for_prompt: true,
        cancel_on_tap_outside: false,
        callback: async (resp: { credential?: string }) => {
          if (!resp.credential) return;
          const auth = getFirebaseAuth();
          if (!auth) return;
          try {
            const cred = await signInWithCredential(
              auth,
              GoogleAuthProvider.credential(resp.credential)
            );
            const gEmail = cred.user.email || "";
            const gName = cred.user.displayName || gEmail.split("@")[0];
            const instantUser: VerifiedUser = {
              id: `usr_${gEmail.toLowerCase()}`,
              email: gEmail.toLowerCase(),
              name: gName,
              phoneNumber: "",
              freeFireUid: "",
              role: "PLAYER",
              trustScore: 95,
            };
            setUser(instantUser);
            setName(instantUser.name);
            localStorage.setItem("scrimsync_user", JSON.stringify(instantUser));
            fetch("/api/auth/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                loginMethod: "google",
                idToken: resp.credential,
                email: gEmail,
                name: gName,
                role: "PLAYER",
              }),
            })
              .then((r) => (r.ok ? r.json() : null))
              .then((d) => {
                if (d?.user) {
                  setUser(d.user);
                  localStorage.setItem("scrimsync_user", JSON.stringify(d.user));
                }
              })
              .catch(() => {});
          } catch {
            // fallback to popup button
          }
        },
      });
      if (googleBtnRef.current) {
        googleBtnRef.current.innerHTML = "";
        gsi.accounts.id.renderButton(googleBtnRef.current, {
          theme: "outline",
          size: "large",
          shape: "pill",
          text: "continue_with",
          width: 320,
          logo_alignment: "center",
        });
        setGsiButtonReady(true);
      }
      gsi.accounts.id.prompt();
    };
    document.head.appendChild(script);
    return () => {
      script.remove();
    };
  }, [authChecked, user, introStep]);

  async function handleInstallApp() {
    if (installPrompt) {
      await installPrompt.prompt();
      setInstallPrompt(null);
    } else {
      setShowInstallTip((prev) => !prev);
    }
  }

  async function openFirebaseGooglePopup() {
    const auth = getFirebaseAuth();
    if (!auth) return;
    setAuthError("");
    setAuthStatus("Opening Google accounts...");
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const gEmail = cred.user.email || "";
      const gName = cred.user.displayName || gEmail.split("@")[0];
      const instantUser: VerifiedUser = {
        id: `usr_${gEmail.toLowerCase()}`,
        email: gEmail.toLowerCase(),
        name: gName,
        phoneNumber: "",
        freeFireUid: "",
        role: "PLAYER",
        trustScore: 95,
      };
      setUser(instantUser);
      setName(instantUser.name);
      localStorage.setItem("scrimsync_user", JSON.stringify(instantUser));

      // Sync to MongoDB in background without making the user wait
      const firebaseIdToken = await cred.user.getIdToken().catch(() => "");
      fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          loginMethod: "google",
          firebaseIdToken,
          email: gEmail,
          name: gName,
          role: "ORGANIZER",
        }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.user) {
            setUser(data.user);
            localStorage.setItem("scrimsync_user", JSON.stringify(data.user));
          }
        })
        .catch(() => {});
    } catch (err) {
      const code = (err as { code?: string })?.code || "";
      if (code === "auth/popup-blocked" || code === "auth/operation-not-supported-in-this-environment") {
        setAuthStatus("Opening Google Sign-In...");
        await signInWithRedirect(auth, googleProvider).catch(() => {});
        return;
      }
      setAuthStatus("");
      setAuthError(err instanceof Error ? err.message : "Google Sign-In cancelled.");
    }
  }

  async function handleGooglePopupLogin() {
    setAuthError("");
    if (Capacitor.isNativePlatform()) {
      const auth = getFirebaseAuth();
      setAuthStatus("Opening Google accounts...");
      try {
        const res = await SocialLogin.login({
          provider: "google",
          options: {},
        });
        const result = res.result as {
          idToken?: string | null;
          profile?: { email?: string | null; name?: string | null };
        };
        const idToken = result?.idToken;
        if (!idToken) {
          throw new Error("No Google ID token returned.");
        }
        let gEmail = result?.profile?.email || "";
        let gName = result?.profile?.name || "";
        if (auth) {
          const cred = await signInWithCredential(
            auth,
            GoogleAuthProvider.credential(idToken)
          );
          gEmail = cred.user.email || gEmail;
          gName = cred.user.displayName || gName || gEmail.split("@")[0];
        }
        const instantUser: VerifiedUser = {
          id: `usr_${gEmail.toLowerCase()}`,
          email: gEmail.toLowerCase(),
          name: gName || gEmail.split("@")[0],
          phoneNumber: "",
          freeFireUid: "",
          role: "PLAYER",
          trustScore: 95,
        };
        setUser(instantUser);
        setName(instantUser.name);
        localStorage.setItem("scrimsync_user", JSON.stringify(instantUser));
        fetch("/api/auth/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            loginMethod: "google",
            idToken,
            email: gEmail,
            name: instantUser.name,
            role: "PLAYER",
          }),
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d?.user) {
              setUser(d.user);
              localStorage.setItem("scrimsync_user", JSON.stringify(d.user));
            }
          })
          .catch(() => {});
      } catch (err) {
        setAuthStatus("");
        setAuthError(err instanceof Error ? err.message : "Google Sign-In cancelled.");
      }
      return;
    }

    const gsi = (
      window as unknown as {
        google?: {
          accounts?: {
            id?: {
              prompt: (
                cb?: (notification: {
                  isNotDisplayed: () => boolean;
                  isSkippedMoment: () => boolean;
                }) => void
              ) => void;
            };
          };
        };
      }
    ).google;

    if (gsi?.accounts?.id) {
      setAuthStatus("Select your Google account...");
      gsi.accounts.id.prompt((notification) => {
        if (notification.isNotDisplayed() || notification.isSkippedMoment()) {
          void openFirebaseGooglePopup();
        }
      });
      return;
    }

    await openFirebaseGooglePopup();
  }

  async function handleSendOtp() {
    setAuthError("");
    const cleaned = phone.replace(/[\s\-()]/g, "");
    const normalized = cleaned.startsWith("+91") ? cleaned.slice(3) : cleaned;
    if (!/^[6-9]\d{9}$/.test(normalized)) {
      setAuthError("Please enter a valid 10-digit Indian mobile number.");
      return;
    }

    const auth = getFirebaseAuth();
    if (auth) {
      try {
        setAuthStatus("Sending SMS OTP...");
        const verifier = new RecaptchaVerifier(auth, "recaptcha-container", {
          size: "invisible",
        });
        const confirmation = await signInWithPhoneNumber(auth, `+91${normalized}`, verifier);
        setSmsConfirmation(confirmation);
        setOtpSent(true);
        setAuthStatus(`OTP sent to +91 ${normalized}`);
      } catch (err) {
        const code = (err as { code?: string })?.code || "";
        if (code === "auth/billing-not-enabled") {
          setAuthStatus("");
          setAuthError(
            "Phone SMS OTP ke liye Firebase Blaze billing chahiye. Abhi aap 'Google' tab se 1-tap free login kar sakte hain!"
          );
          return;
        }
        setAuthStatus("");
        setAuthError(err instanceof Error ? err.message : "Failed to send SMS OTP.");
      }
      return;
    }

    setOtpSent(true);
    setAuthStatus(`OTP sent to +91 ${normalized} (Demo OTP: 123456)`);
  }

  async function handleLogout() {
    const auth = getFirebaseAuth();
    if (auth) {
      await signOut(auth).catch(() => {});
    }
    await fetch("/api/auth/verify", { method: "DELETE" }).catch(() => {});
    localStorage.removeItem("scrimsync_user");
    setUser(null);
    setOtpSent(false);
    setSmsConfirmation(null);
    setAuthError("");
    setAuthStatus("");
    setShowAuthModal(false);
    setIntroStep("welcome");
    setActiveNav("home");
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setAuthError("");
    setAuthStatus("Saving profile...");
    const res = await fetch("/api/auth/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        loginMethod: user?.email.endsWith("@phone.scrimsync") ? "phone" : "google",
        email: user?.email || email,
        name,
        phone: user?.phoneNumber || phone,
        otp: "123456",
        role: "ORGANIZER",
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setAuthStatus("");
      setAuthError(data.error || "Could not update profile.");
      return;
    }
    setUser(data.user);
    setName(data.user.name || "");
    localStorage.setItem("scrimsync_user", JSON.stringify(data.user));
    setAuthStatus("Profile updated!");
  }

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    if (loginMode === "google" && isFirebaseConfigured) {
      await handleGooglePopupLogin();
      return;
    }
    if (loginMode === "phone" && !otpSent) {
      await handleSendOtp();
      return;
    }
    setAuthError("");
    setAuthStatus("Signing in...");

    let firebaseIdToken = "";
    if (loginMode === "phone" && smsConfirmation) {
      try {
        const phoneCred = await smsConfirmation.confirm(otp.trim());
        firebaseIdToken = await phoneCred.user.getIdToken().catch(() => "");
      } catch {
        setAuthStatus("");
        setAuthError("Wrong OTP. Please check the SMS code.");
        return;
      }
    }

    const res = await fetch("/api/auth/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        loginMethod: loginMode,
        firebaseIdToken,
        email,
        name,
        phone,
        role: "ORGANIZER",
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setAuthStatus("");
      setAuthError(data.error || "Login failed");
      return;
    }
    setUser(data.user);
    setName(data.user.name || "");
    localStorage.setItem("scrimsync_user", JSON.stringify(data.user));
    setAuthStatus("Login Successful!");
    setTimeout(() => setShowAuthModal(false), 600);
  }

  async function handleRegisterSquad(e: React.FormEvent) {
    e.preventDefault();
    if (!newSquadName.trim() || !newSquadUid.trim() || isJoiningSubmitting) return;
    setJoinError("");
    setIsJoiningSubmitting(true);
    try {
      const res = await fetch("/api/tournaments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "register_squad",
          squadName: newSquadName,
          captainUid: newSquadUid,
          captainPhone: newSquadPhone,
          captainQr: newSquadQr,
          entryUtr,
          maxSlots: joiningEvent?.maxSlots || 12,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const submittedReg = {
          squadId: data?.squad?.id || "",
          slotNumber: data?.squad?.slotNumber || 1,
          squadName: data?.squad?.name || newSquadName.trim().toUpperCase(),
          captainUid: newSquadUid.trim(),
          captainPhone: newSquadPhone.trim(),
          captainQr: newSquadQr || "",
          entryUtr: entryUtr.trim(),
          tournamentTitle: joiningEvent?.title || "ScrimSync Custom",
        };
        setMyRegistration(submittedReg);
        if (submittedReg.squadId) setSelectedPlayerSquadId(submittedReg.squadId);
        try {
          localStorage.setItem("scrimsync_my_reg", JSON.stringify(submittedReg));
        } catch {
          // ignore quota error
        }
        setNewSquadName("");
        setNewSquadUid("");
        setNewSquadPhone("");
        setNewSquadQr("");
        setEntryUtr("");
        if (joiningEvent && data.squad) {
          setJoinSuccessSlot({ slotNumber: data.squad.slotNumber, name: data.squad.name });
        }
        await loadData();
      } else {
        const errData = await res.json().catch(() => ({}));
        setJoinError(errData.error || "Slot register nahi ho paya. Dobara check karein.");
      }
    } catch {
      setJoinError("Network error. Dobara try karein.");
    } finally {
      setIsJoiningSubmitting(false);
    }
  }

  function compressImageToDataUrl(file: File, cb: (url: string) => void) {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") return;
      const img = new Image();
      img.onload = () => {
        const maxSide = 480;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          cb(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        cb(canvas.toDataURL("image/jpeg", 0.78));
      };
      img.onerror = () => cb(reader.result as string);
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  function handleRegQrFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    compressImageToDataUrl(file, (url) => setNewSquadQr(url));
  }

  function downloadWinnerPoster() {
    if (!winnerAnnouncement) return;
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1080;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 1080, 1080);
    grad.addColorStop(0, "#0b0e14");
    grad.addColorStop(0.5, "#161b2e");
    grad.addColorStop(1, "#1e0f24");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1080);

    ctx.strokeStyle = "#00f0ff";
    ctx.lineWidth = 8;
    ctx.strokeRect(28, 28, 1024, 1024);

    ctx.fillStyle = "#ff4655";
    ctx.font = "900 34px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("SCRIMSYNC • OFFICIAL RESULT", 540, 120);

    ctx.fillStyle = "#ffffff";
    ctx.font = "900 54px sans-serif";
    ctx.fillText(winnerAnnouncement.tournamentTitle.toUpperCase(), 540, 195);

    const rows = [
      { label: "🥇 1ST WINNER", slot: winnerAnnouncement.first, color: "#facc15", y: 340 },
      { label: "🥈 2ND RUNNER-UP", slot: winnerAnnouncement.second, color: "#00f0ff", y: 540 },
      { label: "🥉 3RD PLACE", slot: winnerAnnouncement.third, color: "#f472b6", y: 740 },
    ];
    rows.forEach((row) => {
      ctx.fillStyle = "#111722";
      ctx.fillRect(110, row.y - 60, 860, 150);
      ctx.strokeStyle = row.color;
      ctx.lineWidth = 3;
      ctx.strokeRect(110, row.y - 60, 860, 150);

      ctx.fillStyle = row.color;
      ctx.font = "900 28px sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(row.label, 150, row.y - 12);

      ctx.fillStyle = "#ffffff";
      ctx.font = "900 44px sans-serif";
      ctx.fillText(row.slot.squadName || "TBD", 150, row.y + 48);

      ctx.fillStyle = "#34d399";
      ctx.font = "900 42px sans-serif";
      ctx.textAlign = "right";
      ctx.fillText(row.slot.prize || "₹0", 930, row.y + 30);
    });

    ctx.fillStyle = "#94a3b8";
    ctx.font = "700 26px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Powered by UK Gaming • ScrimSync Esports", 540, 980);

    const link = document.createElement("a");
    link.download = "scrimsync-winner-poster.png";
    link.href = canvas.toDataURL("image/png");
    link.click();
  }

  function openJoinModal(ev: (typeof FEATURED_EVENTS)[number]) {
    if (!ev || !ev.id.startsWith("org_")) return;
    setJoinSuccessSlot(null);
    setJoinError("");
    if (user?.freeFireUid && !newSquadUid) {
      setNewSquadUid(user.freeFireUid);
    }
    setJoiningEvent(ev);
  }

  async function handleSaveVault(e: React.FormEvent) {
    e.preventDefault();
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
      setVaultReveal(null);
      await loadData();
    }
  }

  useEffect(() => {
    if (!user) return;
    const activeUid = (user?.freeFireUid || myRegistration?.captainUid || "").trim();
    const matched = activeUid ? squads.find((s) => s.captainUid.trim() === activeUid) : null;
    const targetSquadId = matched?.id || myRegistration?.squadId || selectedPlayerSquadId || "";
    if (!targetSquadId) {
      if (activeNav === "vault") setVaultReveal(null);
      return;
    }
    fetch("/api/vault", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: user.id,
        squadId: targetSquadId,
        matchId: primaryLiveEvent?.id || "",
      }),
    })
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (ok && d.roomId) {
          setVaultReveal({
            roomId: d.roomId,
            password: d.password,
            watermark: d.watermark,
          });
        } else if (activeNav === "vault") {
          setVaultReveal({ error: d.error });
        }
      })
      .catch(() => {});
  }, [activeNav, user, selectedPlayerSquadId, squads, myRegistration]);

  async function handleRevealVault() {
    if (!user) {
      setShowAuthModal(true);
      return;
    }
    const activeUid = (user?.freeFireUid || myRegistration?.captainUid || "").trim();
    const matched = activeUid ? squads.find((s) => s.captainUid.trim() === activeUid) : null;
    const targetSquadId = matched?.id || myRegistration?.squadId || selectedPlayerSquadId || "";
    if (!targetSquadId) {
      setVaultReveal({ error: "Aapne abhi apni team register nahi ki hai — Home ya Custom se apni team join karein." });
      return;
    }
    const res = await fetch("/api/vault", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: user.id,
        squadId: targetSquadId,
        matchId: primaryLiveEvent?.id || "",
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setVaultReveal({ error: data.error });
    } else {
      setVaultReveal({
        roomId: data.roomId,
        password: data.password,
        watermark: data.watermark,
      });
    }
    await loadData();
  }

  function handleQrFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    compressImageToDataUrl(file, (url) => setClaimQr(url));
  }

  async function handleSubmitUpiOnly(e: React.FormEvent) {
    e.preventDefault();
    setUpiMsg("");
    if (!claimUpi.trim()) {
      setUpiMsg("Pehle apna UPI ID type karein.");
      return;
    }
    const fallbackSquad =
      claimSquad.trim() ||
      (claimRank === "1st"
        ? winnerAnnouncement?.first.squadName
        : claimRank === "2nd"
          ? winnerAnnouncement?.second.squadName
          : winnerAnnouncement?.third.squadName) ||
      `${claimRank} Winner`;
    const res = await fetch("/api/winners", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "submit_claim",
        rank: claimRank,
        squadName: fallbackSquad,
        leaderEmail: user?.email || "",
        upiId: claimUpi.trim(),
        qrImage: claimQr,
        claimKey: claimKeyInput,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setUpiMsg("✓ UPI ID save ho gaya! Organizer ko dikh jayega.");
      await loadData();
    } else {
      setUpiMsg(data.error || "Could not save UPI ID.");
    }
  }

  async function handleSubmitQrOnly(e: React.FormEvent) {
    e.preventDefault();
    setQrMsg("");
    if (!claimQr) {
      setQrMsg("Pehle apna QR picture select karein.");
      return;
    }
    const fallbackSquad =
      claimSquad.trim() ||
      (claimRank === "1st"
        ? winnerAnnouncement?.first.squadName
        : claimRank === "2nd"
          ? winnerAnnouncement?.second.squadName
          : winnerAnnouncement?.third.squadName) ||
      `${claimRank} Winner`;
    const res = await fetch("/api/winners", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "submit_claim",
        rank: claimRank,
        squadName: fallbackSquad,
        leaderEmail: user?.email || "",
        upiId: claimUpi.trim(),
        qrImage: claimQr,
        claimKey: claimKeyInput,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setQrMsg("✓ QR Picture upload ho gaya! Organizer ko dikh jayega.");
      await loadData();
    } else {
      setQrMsg(data.error || "Could not upload QR.");
    }
  }

  async function handleAppCreateMatch(e: React.FormEvent) {
    e.preventDefault();
    setCMsg("");
    const res = await fetch("/api/tournaments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_tournament",
        title: cTitle,
        mode: cMode,
        timeLabel: cTime,
        maxSlots: 999,
        totalMatches: cMatches,
        prize: cPrize,
        firstPrize: cP1,
        secondPrize: cP2,
        thirdPrize: cP3,
        organizerName: user?.name || "Host",
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setCTitle("");
      setCMsg("✓ Match live ho gaya!");
      await loadData();
      setTimeout(() => {
        setShowCreateMatch(false);
        setCMsg("");
      }, 900);
    } else {
      setCMsg(data.error || "Could not create match.");
    }
  }

  async function handleAppSetWinners(e: React.FormEvent) {
    e.preventDefault();
    setWMsg("");
    const res = await fetch("/api/winners", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "announce",
        tournamentTitle: allEvents[0]?.title || "ScrimSync Night Series #14",
        first: { squadName: w1, prize: w1Prize },
        second: { squadName: w2, prize: w2Prize },
        third: { squadName: w3, prize: w3Prize },
      }),
    });
    const data = await res.json();
    if (res.ok) {
      if (data.claimKeys) setHostKeys(data.claimKeys);
      setWMsg("🏆 1st, 2nd, 3rd Winners set ho gaye!");
      setShowSetWinners(false);
      await loadData();
    } else {
      setWMsg(data.error || "Failed to set winners.");
    }
  }

  async function handleUnlockPrizeClaim(e: React.FormEvent) {
    e.preventDefault();
    setKeyError("");
    const res = await fetch("/api/winners", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "verify_key",
        rank: claimRank,
        claimKey: claimKeyInput,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setUnlockedRank(claimRank);
    } else {
      setUnlockedRank(null);
      setKeyError(data.error || "Galat Secret Key!");
    }
  }

  function toggleSquadWhitelist(squadId: string) {
    setAuthorizedSquadIds((prev) =>
      prev.includes(squadId) ? prev.filter((id) => id !== squadId) : [...prev, squadId]
    );
  }

  function downloadResultPoster() {
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 1080, 1350);
    grad.addColorStop(0, "#09090b");
    grad.addColorStop(1, "#18181b");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1350);

    ctx.fillStyle = "#f97316";
    ctx.fillRect(0, 0, 1080, 18);

    ctx.fillStyle = "#f97316";
    ctx.font = "bold 34px sans-serif";
    ctx.fillText("SCRIMSYNC OFFICIAL STANDINGS", 70, 95);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 58px sans-serif";
    ctx.fillText("NIGHT SERIES #14 • BERMUDA", 70, 165);

    ctx.fillStyle = "#27272a";
    ctx.fillRect(70, 220, 940, 64);
    ctx.fillStyle = "#a1a1aa";
    ctx.font = "bold 26px sans-serif";
    ctx.fillText("RANK", 95, 262);
    ctx.fillText("SQUAD", 220, 262);
    ctx.fillText("KILLS", 680, 262);
    ctx.fillText("TOTAL PTS", 830, 262);

    standings.slice(0, 10).forEach((row, idx) => {
      const y = 310 + idx * 88;
      ctx.fillStyle = idx === 0 ? "#431407" : "#18181b";
      ctx.fillRect(70, y, 940, 74);
      ctx.strokeStyle = idx === 0 ? "#f97316" : "#27272a";
      ctx.lineWidth = 2;
      ctx.strokeRect(70, y, 940, 74);

      ctx.fillStyle = idx === 0 ? "#fb923c" : "#ffffff";
      ctx.font = "bold 30px sans-serif";
      ctx.fillText(`#${idx + 1}`, 95, y + 48);
      ctx.fillText(`${row.squadName}${row.isBooyah ? " 🏆" : ""}`, 220, y + 48);
      ctx.fillText(String(row.kills), 700, y + 48);
      ctx.fillStyle = "#f97316";
      ctx.fillText(`${row.totalPoints} PTS`, 845, y + 48);
    });

    ctx.fillStyle = "#71717a";
    ctx.font = "24px sans-serif";
    ctx.fillText("Verified by ScrimSync • 100% Anti-Smurf Protected", 70, 1280);

    const link = document.createElement("a");
    link.download = "scrimsync-standings.png";
    link.href = canvas.toDataURL("image/png");
    link.click();
  }

  const allEvents = customEvents;
  const primaryLiveEvent = customEvents[0] || null;
  const filteredEvents = allEvents.filter((ev) => {
    if (filterMode === "ALL") return true;
    return ev.mode === filterMode;
  });

  const shortName = (() => {
    const raw = (user?.name || "U").trim();
    const parts = raw.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return raw.slice(0, 2).toUpperCase();
  })();

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-[#0b0e14] text-white flex items-center justify-center p-4">
        <img
          src="/uk-icon.svg"
          alt="ScrimSync"
          className="h-16 w-16"
        />
      </div>
    );
  }

  // Initial App Launch: 1) Pro-Esports "Free Fire Tournaments" Welcome Page -> 2) Google Sign-In
  if (!user && introStep === "welcome") {
    return (
      <div className="min-h-screen esports-grid-bg text-white flex flex-col justify-between p-5 relative overflow-hidden">
        {/* Top Brand Header */}
        <div className="relative mx-auto w-full max-w-md flex items-center justify-between pt-2">
          <div className="flex items-center gap-2.5">
            <img
              src="/uk-icon.svg"
              alt="UK Gaming Logo"
              className="h-10 w-10"
            />
            <div>
              <span className="font-black text-base tracking-tight text-white block leading-none">
                ScrimSync
              </span>
              <span className="text-[10px] font-bold tracking-widest text-[#00f0ff] uppercase">
                UK Gaming Esports
              </span>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ff4655]/15 border border-[#ff4655]/40 px-3 py-1 text-[10px] font-black text-[#ff4655] uppercase">
            <span className="h-1.5 w-1.5 rounded-full bg-[#ff4655]" />
            Live Arena
          </span>
        </div>

        {/* Center Hero Showcase */}
        <div className="relative mx-auto w-full max-w-md my-auto py-6 space-y-5">
          <div className="relative overflow-hidden rounded-2xl border border-cyan-400/30 bg-gradient-to-br from-[#1b1424] via-[#131924] to-[#0b0e14] p-6 shadow-2xl">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#ff4655] via-purple-500 to-[#00f0ff]" />
            <div className="space-y-4 text-center">
              <span className="inline-block clip-esports-btn bg-[#00f0ff]/15 border border-[#00f0ff]/40 px-3.5 py-1 text-[10px] font-black tracking-widest text-[#00f0ff] uppercase">
                Official Bermuda Custom Arena
              </span>
              <h1 className="text-3xl sm:text-4xl font-black tracking-tight uppercase text-white leading-tight">
                Free Fire <span className="text-[#00f0ff]">Tournaments</span>
              </h1>
              <p className="text-xs text-slate-300/85 leading-relaxed">
                Compete in daily Bermuda custom lobbies, track live squad standings, and get instant Room IDs with verified leaders.
              </p>

              {/* Pure Esports Highlights (No Payment / Entry / Format clutter) */}
              <div className="grid grid-cols-3 gap-2 pt-2 text-center">
                <div className="rounded-xl bg-[#0b0e14]/90 border border-white/10 p-2.5">
                  <span className="text-[10px] font-bold text-slate-400 block uppercase">Mode</span>
                  <span className="text-xs font-black text-white">Custom</span>
                </div>
                <div className="rounded-xl bg-[#0b0e14]/90 border border-[#ff4655]/35 p-2.5">
                  <span className="text-[10px] font-bold text-slate-400 block uppercase">Map</span>
                  <span className="text-xs font-black text-[#ff4655]">Bermuda</span>
                </div>
                <div className="rounded-xl bg-[#0b0e14]/90 border border-[#00f0ff]/35 p-2.5">
                  <span className="text-[10px] font-bold text-slate-400 block uppercase">Access</span>
                  <span className="text-xs font-black text-[#00f0ff]">Verified</span>
                </div>
              </div>
            </div>
          </div>

          {/* Trust Pills */}
          <div className="grid grid-cols-3 gap-2 text-center text-[10px] font-bold text-slate-300">
            <div className="rounded-xl bg-[#161b22]/90 border border-white/10 py-2 px-1.5">
              ✓ Verified Hosts
            </div>
            <div className="rounded-xl bg-[#161b22]/90 border border-white/10 py-2 px-1.5">
              🔒 Anti-Leak ID
            </div>
            <div className="rounded-xl bg-[#161b22]/90 border border-white/10 py-2 px-1.5">
              🏆 Live Points
            </div>
          </div>
        </div>

        {/* Bottom NEXT CTA Button */}
        <div className="relative mx-auto w-full max-w-md pb-3 space-y-2">
          <button
            type="button"
            onClick={() => setIntroStep("login")}
            className="w-full clip-esports-btn bg-gradient-to-r from-[#ff4655] to-rose-600 hover:brightness-110 active:scale-[0.98] py-4 text-sm font-black uppercase tracking-widest text-white shadow-[0_10px_30px_rgba(255,70,85,0.4)] flex items-center justify-center gap-2 transition"
          >
            <span>Next</span>
            <span className="text-lg leading-none">→</span>
          </button>
          <p className="text-[10px] text-center text-slate-400">
            Powered by UK Gaming • 100% Skill-Based Esports •{" "}
            <button
              type="button"
              onClick={() => setShowLegalModal(true)}
              className="underline text-cyan-300 hover:text-white"
            >
              Terms, Privacy &amp; Rules
            </button>
          </p>
        </div>

        {showLegalModal && (
          <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/85 p-4">
            <div className="w-full max-w-md max-h-[85vh] overflow-y-auto rounded-3xl border border-cyan-400/30 bg-[#161b22] p-5 space-y-3 text-xs text-slate-200">
              <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                <h3 className="text-sm font-black text-white">⚖️ Terms, Privacy &amp; Fair Play Rules</h3>
                <button
                  type="button"
                  onClick={() => setShowLegalModal(false)}
                  className="rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-bold text-slate-300 hover:text-white"
                >
                  Close
                </button>
              </div>
              <div className="space-y-2 leading-relaxed">
                {HOST_SAFETY_RULES.map(([heading, body]) => (
                  <p key={heading}>
                    <strong className="text-[#00f0ff]">{heading}</strong> {body}
                  </p>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Step 2: Google Sign-In Only (Fast 1-Tap Account Chooser)
  if (!user) {
    return (
      <div className="min-h-screen esports-grid-bg text-white flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl border border-cyan-400/25 bg-gradient-to-b from-[#192231] to-[#111722] p-7 space-y-6 shadow-2xl shadow-cyan-950/40 relative">
          <button
            type="button"
            onClick={() => setIntroStep("welcome")}
            className="absolute left-5 top-5 rounded-xl bg-[#0b0e14] border border-white/10 px-2.5 py-1 text-[11px] font-bold text-slate-300 hover:text-white"
          >
            ← Back
          </button>
          <div className="text-center space-y-2">
            <img
              src="/uk-icon.svg"
              alt="UK Gaming Logo"
              className="mx-auto h-16 w-16"
            />
            <h1 className="text-2xl font-black tracking-tight text-white">
              Welcome to ScrimSync
            </h1>
            <p className="text-xs text-slate-300/75">
              Apna Google account choose karke 1-tap mein login karein
            </p>
          </div>

          <div className="space-y-4">
            {!isFirebaseConfigured && (
              <div>
                <label className="text-xs text-slate-300/70 block mb-1">Google Email</label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@gmail.com"
                  className="w-full rounded-2xl bg-[#0b0e14] border border-cyan-400/25 px-3.5 py-2.5 text-sm text-white"
                />
              </div>
            )}

            {authError && (
              <div className="rounded-2xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">
                {authError}
              </div>
            )}
            {authStatus && (
              <div className="rounded-2xl bg-emerald-500/15 border border-emerald-500/30 px-3 py-2 text-xs text-emerald-300">
                {authStatus}
              </div>
            )}

            <div ref={googleBtnRef} className={gsiButtonReady ? "flex justify-center w-full" : "hidden"} />

            {!gsiButtonReady && (
              <button
                type="button"
                onClick={() => {
                  if (isFirebaseConfigured) {
                    void handleGooglePopupLogin();
                  } else {
                    void handleVerify({ preventDefault: () => {} } as React.FormEvent);
                  }
                }}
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
            )}
          </div>

          {!isInstalledApp && (
            <div className="pt-2 border-t border-white/10 space-y-2 text-center">
              <button
                type="button"
                onClick={handleInstallApp}
                className="w-full rounded-2xl border border-cyan-400/25 bg-[#0b0e14] hover:bg-purple-950/60 py-2.5 text-xs font-bold text-slate-300 flex items-center justify-center gap-2 transition"
              >
                <Download className="h-3.5 w-3.5 text-[#00f0ff]" />
                Install App on Phone
              </button>
              {showInstallTip && (
                <p className="text-[11px] text-slate-300/70 leading-relaxed">
                  Chrome/Safari menu (⋮ ya Share) kholkar <strong>&quot;Add to Home screen&quot;</strong> / <strong>&quot;Install App&quot;</strong> dabayein.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  const winnerClaimPanel = (
    <div className="space-y-4">
      {winnerAnnouncement && (
        <div className="hud-card p-5 space-y-4 border-t-2 border-[#facc15]/60">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="-skew-x-12 inline-block bg-[#facc15]/15 border border-[#facc15]/45 px-3 py-0.5 text-[10px] font-black text-[#facc15] uppercase tracking-wider">
                🏆 Winners Announced
              </span>
              <h2 className="text-base font-extrabold text-white mt-1.5">
                {winnerAnnouncement.tournamentTitle}
              </h2>
              <div className="flex flex-wrap items-center gap-2 mt-1">
                {winnerAnnouncement.winnerTeamColor && (
                  <span
                    className={`rounded-lg px-2 py-0.5 text-[11px] font-black border ${
                      winnerAnnouncement.winnerTeamColor === "BLUE"
                        ? "bg-blue-500/20 border-[#00d4ff]/45 text-[#00d4ff]"
                        : "bg-rose-500/20 border-[#ff4655]/45 text-[#ff4655]"
                    }`}
                  >
                    {winnerAnnouncement.winnerTeamColor === "BLUE" ? "🔵 BLUE TEAM" : "🔴 RED TEAM"}
                  </span>
                )}
                <span className="rounded-lg bg-amber-400/15 border border-amber-400/35 px-2 py-0.5 text-[11px] font-black text-amber-300">
                  🏆 Winner: {winnerAnnouncement.first.squadName}
                </span>
                {(winnerAnnouncement.totalPrizePool || winnerAnnouncement.first.prize) && (
                  <span className="rounded-lg bg-emerald-500/15 border border-emerald-400/35 px-2 py-0.5 text-[11px] font-black text-emerald-300">
                    💰 Prize Pool: {winnerAnnouncement.totalPrizePool || winnerAnnouncement.first.prize}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-300/75 mt-1">
                Apni jeeti hui rank par tap karke Secret Key daalein aur prize claim karein
              </p>
            </div>
            <button
              type="button"
              onClick={downloadWinnerPoster}
              className="shrink-0 rounded-xl bg-[#00f0ff]/15 hover:bg-[#00f0ff]/25 border border-[#00f0ff]/40 px-3 py-1.5 text-[10px] font-black text-[#00f0ff] flex items-center gap-1 transition"
            >
              <Download className="h-3.5 w-3.5" />
              Poster
            </button>
          </div>

          {(() => {
            const isSmallLeague =
              winnerAnnouncement.leagueType === "SMALL_LEAGUE" ||
              ((!winnerAnnouncement.second.squadName || winnerAnnouncement.second.squadName === "TBD") &&
                (!winnerAnnouncement.third.squadName || winnerAnnouncement.third.squadName === "TBD"));
            const cards = isSmallLeague
              ? [{ r: "1st" as const, badge: "🏆 MATCH WINNER", slot: winnerAnnouncement.first, border: "border-[#facc15]/55", prizeColor: "text-[#facc15]" }]
              : [
                  { r: "1st" as const, badge: "🥇 1ST", slot: winnerAnnouncement.first, border: "border-[#facc15]/55", prizeColor: "text-[#facc15]" },
                  { r: "2nd" as const, badge: "🥈 2ND", slot: winnerAnnouncement.second, border: "border-[#00f0ff]/40", prizeColor: "text-[#00f0ff]" },
                  { r: "3rd" as const, badge: "🥉 3RD", slot: winnerAnnouncement.third, border: "border-[#ff4655]/35", prizeColor: "text-rose-300" },
                ];
            return (
          <div className={`grid gap-2 text-center text-xs ${isSmallLeague ? "grid-cols-1" : "grid-cols-3"}`}>
            {cards.map((item) => {
              const isSelected = showClaimBox && claimRank === item.r;
              const claimObj = prizeClaims.find((c) => c.rank === item.r);
              const isPaid = claimObj?.status === "PAID";
              return (
                <button
                  key={item.r}
                  type="button"
                  onClick={() => {
                    setClaimRank(item.r);
                    setShowClaimBox(true);
                    setKeyError("");
                    if (unlockedRank !== item.r) setUnlockedRank(null);
                  }}
                  className={`rounded-2xl bg-[#0f141d] border p-2.5 space-y-1 text-center transition active:scale-[0.97] ${
                    isSelected
                      ? "border-[#ff4655] ring-2 ring-amber-400/30"
                      : `${item.border} hover:border-[#ff4655]/60`
                  }`}
                >
                  <span className={`text-[10px] font-black block ${item.prizeColor}`}>
                    {item.badge}
                  </span>
                  <span className="font-bold text-white block truncate">
                    {item.slot.squadName}
                  </span>
                  <span className={`text-[11px] font-black block font-mono-tabular ${item.prizeColor}`}>
                    {item.slot.prize}
                  </span>
                  <span className="inline-block rounded-full bg-[#ff4655]/30 px-2 py-0.5 text-[9px] font-bold text-slate-100">
                    {isPaid ? (claimObj?.utr ? `Paid ✓ (${claimObj.utr})` : "Paid ✓") : "Claim →"}
                  </span>
                </button>
              );
            })}
          </div>
            );
          })()}
          {winnerAnnouncement.winnerPosterUrl && (
            <div className="rounded-2xl bg-[#0f141d] border border-[#facc15]/35 p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-[#facc15]">
                  🏆 Official Winner Poster
                </span>
                <a
                  href={winnerAnnouncement.winnerPosterUrl}
                  download="winner-poster.png"
                  className="rounded-lg bg-[#facc15] px-2.5 py-0.5 text-[10px] font-black text-slate-950"
                >
                  Save Poster ↓
                </a>
              </div>
              <img
                src={winnerAnnouncement.winnerPosterUrl}
                alt="Official Winner Poster"
                className="w-full max-w-xs mx-auto rounded-xl border border-white/15"
              />
            </div>
          )}
          {winnerAnnouncement.resultScreenshot && (
            <div className="rounded-2xl bg-[#0f141d] border border-cyan-400/25 p-2.5 space-y-1.5">
              <span className="text-[10px] font-black uppercase tracking-wider text-[#00f0ff] block">
                📸 Official Custom Match Result Screenshot
              </span>
              <img
                src={winnerAnnouncement.resultScreenshot}
                alt="Custom Match Result Screenshot"
                className="w-full max-h-64 rounded-xl object-contain bg-black/50 border border-white/10"
              />
            </div>
          )}
          {prizeClaims.some((c) => c.status === "PAID") && (
            <div className="rounded-2xl bg-emerald-500/10 border border-emerald-400/35 p-3 space-y-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-emerald-300 block">
                💸 Official Prize Payment Proof (Verified)
              </span>
              <div className="grid gap-2 sm:grid-cols-2">
                {prizeClaims
                  .filter((c) => c.status === "PAID")
                  .map((c) => (
                    <div key={c.rank} className="rounded-xl bg-[#0f141d] border border-emerald-400/25 p-2.5 space-y-1.5 text-[11px]">
                      <div className="flex items-center justify-between">
                        <span className="font-black text-white">{c.rank} Winner Paid ✓</span>
                        {c.utr && <span className="font-mono-tabular text-emerald-300 font-bold">UTR: {c.utr}</span>}
                      </div>
                      {c.paymentProofScreenshot && (
                        <img
                          src={c.paymentProofScreenshot}
                          alt={`${c.rank} Payment Proof`}
                          className="w-full max-h-40 rounded-lg object-contain bg-black/40 border border-white/10"
                        />
                      )}
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* LOCKED WINNER KEY GATE (Opens directly when user taps a Winner card) */}
      {showClaimBox && (
      <form
        onSubmit={handleUnlockPrizeClaim}
        className="rounded-3xl border border-[#ff4655]/35 bg-[#161b22] p-5 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-white flex items-center gap-1.5">
            <Lock className="h-4 w-4 text-[#00f0ff]" />
            {claimRank} Winner Prize Unlock
          </h3>
          <div className="flex items-center gap-2">
            {unlockedRank === claimRank && (
              <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                Unlocked ✓
              </span>
            )}
            <button
              type="button"
              onClick={() => setShowClaimBox(false)}
              className="rounded-lg bg-[#0f141d] px-2 py-0.5 text-[11px] text-slate-300"
            >
              ✕
            </button>
          </div>
        </div>
        <p className="text-xs text-slate-300/70">
          {claimRank} Winner ke liye Organizer se mili Secret Key daalein, tabhi UPI ID / Number aur QR upload khulega.
        </p>
        <div className="flex gap-2">
          <input
            type="text"
            value={claimKeyInput}
            onChange={(e) => setClaimKeyInput(e.target.value)}
            placeholder={`Enter ${claimRank} Secret Key (e.g. WIN1-1234)`}
            className="min-w-0 flex-1 rounded-xl bg-[#0f141d] border border-cyan-400/20 px-3 py-2 text-xs font-mono-tabular text-white"
          />
          <button
            type="submit"
            className="shrink-0 rounded-xl bg-[#00f0ff] hover:bg-cyan-300 px-4 py-2 text-xs font-black text-slate-950"
          >
            Unlock
          </button>
        </div>
        {keyError && <p className="text-xs font-bold text-rose-300">{keyError}</p>}
      </form>
      )}

      {/* BOX 1 & BOX 2 ONLY UNLOCK WHEN RANK SECRET KEY IS VERIFIED */}
      {showClaimBox && unlockedRank === claimRank && (
        <>
          <form
            onSubmit={handleSubmitUpiOnly}
            className="rounded-3xl border border-cyan-400/20 bg-[#161b22] p-5 space-y-3"
          >
            <h3 className="text-sm font-extrabold text-white">
              1. {claimRank} Winner UPI ID / Number
            </h3>
            <input
              type="text"
              value={claimSquad}
              onChange={(e) => setClaimSquad(e.target.value)}
              placeholder="Your Squad Name (e.g. UK02 BLOODY)"
              className="w-full rounded-xl bg-[#0f141d] border border-cyan-400/20 px-3 py-2.5 text-xs text-white"
            />
            <input
              type="text"
              value={claimUpi}
              onChange={(e) => setClaimUpi(e.target.value)}
              placeholder="Enter UPI ID or UPI Number (e.g. name@okicici)"
              className="w-full rounded-xl bg-[#0f141d] border border-cyan-400/20 px-3 py-2.5 text-xs text-white"
            />
            {upiMsg && <p className="text-xs font-bold text-emerald-300">{upiMsg}</p>}
            <button
              type="submit"
              className="w-full rounded-xl bg-[#00f0ff] hover:bg-cyan-300 py-2.5 text-xs font-black text-slate-950"
            >
              Submit UPI ID
            </button>
          </form>

          <form
            onSubmit={handleSubmitQrOnly}
            className="rounded-3xl border border-cyan-400/20 bg-[#161b22] p-5 space-y-3"
          >
            <h3 className="text-sm font-extrabold text-white">
              2. Winner QR Code Picture Upload
            </h3>
            <label className="block rounded-2xl border border-dashed border-cyan-400/35 bg-[#0f141d] p-4 text-center cursor-pointer hover:bg-purple-950/30 transition">
              <span className="text-xs font-bold text-slate-300 block">
                {claimQr ? "✓ QR Picture Selected (Tap to change)" : "Tap here to select QR Picture"}
              </span>
              <input type="file" accept="image/*" onChange={handleQrFile} className="hidden" />
            </label>
            {claimQr && (
              <img
                src={claimQr}
                alt="Selected QR"
                className="mx-auto h-32 w-32 object-contain rounded-xl bg-white p-1"
              />
            )}
            {qrMsg && <p className="text-xs font-bold text-emerald-300">{qrMsg}</p>}
            <button
              type="submit"
              className="w-full rounded-xl bg-[#ff4655] hover:bg-rose-500 py-2.5 text-xs font-black text-white"
            >
              Upload QR Picture
            </button>
          </form>
        </>
      )}
    </div>
  );

  return (
    <div className="min-h-screen esports-grid-bg text-white pb-28 overflow-x-hidden">
      {/* Pro Esports HUD Top Bar */}
      <header className="sticky top-0 z-30 bg-[#0b0e14]/95 border-b border-cyan-400/25 shadow-[0_4px_20px_rgba(0,0,0,0.6)]">
        <div className="mx-auto max-w-3xl px-3 py-2 flex items-center justify-between gap-2">
          <button
            onClick={() => setActiveNav("home")}
            className="flex items-center gap-2 text-left shrink-0"
          >
            <img
              src="/uk-icon.svg"
              alt="UK Gaming Logo"
              className="h-9 w-9 shrink-0"
            />
            <span className="font-extrabold text-base tracking-tight text-white">
              ScrimSync
            </span>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:flex items-center gap-2 pr-2 border-r border-white/10">
              {SOCIAL_LINKS.map((s) => (
                <a
                  key={s.name}
                  href={s.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={s.name}
                  aria-label={s.name}
                  className="hover:scale-110 transition-transform"
                >
                  {s.svg}
                </a>
              ))}
            </div>

            {/* Organizer & Admin Front Buttons */}
            {(user.role === "ORGANIZER" || user.role === "ADMIN") && (
              <a
                href="/organizer"
                title="Organizer Panel"
                aria-label="Organizer Panel"
                className="rounded-full bg-[#0f141d] border border-[#ff4655]/60 hover:border-amber-300 px-2.5 py-1.5 text-[10px] font-black text-[#00f0ff] flex items-center gap-1 shadow-[0_0_12px_rgba(250,204,21,0.2)] transition"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-[#00f0ff]" />
                <span className="hidden sm:inline">Host</span>
              </a>
            )}
            <a
              href="/admin"
              title="Admin Portal"
              aria-label="Admin Portal"
              className="rounded-full bg-[#0f141d] border border-amber-400/50 hover:border-amber-300 px-2.5 py-1.5 text-[10px] font-black text-amber-300 flex items-center gap-1 transition"
            >
              <span>🛡️ Admin</span>
            </a>

            {/* Personal Avatar Circle (Short Name) */}
            <button
              type="button"
              onClick={() => {
                setAuthError("");
                setAuthStatus("");
                setShowAuthModal(true);
              }}
              title={`${user.name} — Profile`}
              aria-label="Profile"
              className="h-9 w-9 rounded-full bg-gradient-to-br from-[#ff4655] to-rose-600 hover:from-purple-500 hover:to-violet-400 flex items-center justify-center text-xs font-black text-white shadow-md shadow-purple-600/35 border border-purple-300/30 transition"
            >
              {shortName}
            </button>

            {/* Settings Icon Next to Profile Circle */}
            <button
              type="button"
              onClick={() => {
                setAuthError("");
                setAuthStatus("");
                setShowAuthModal(true);
              }}
              title="Settings"
              aria-label="Settings"
              className="h-9 w-9 rounded-full border border-cyan-400/25 bg-[#161b22] hover:bg-rose-500/20 flex items-center justify-center text-slate-300 transition"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-5 space-y-5">
        {liveAlert && (
          <div className="rounded-2xl border border-[#ff4655]/50 bg-gradient-to-r from-amber-400/20 to-purple-600/25 px-4 py-3 flex items-center justify-between gap-2 text-xs shadow-lg">
            <span className="font-bold text-amber-200">{liveAlert}</span>
            <button
              type="button"
              onClick={() => {
                setLiveAlert("");
                setActiveNav("home");
              }}
              className="shrink-0 rounded-xl bg-[#00f0ff] px-3 py-1 text-[11px] font-black text-slate-950"
            >
              View
            </button>
          </div>
        )}
        {/* HOME: Mobile App Big Visual Cards */}
        {activeNav === "home" && (
          <div className="space-y-5">
            {/* Pro Esports Hero Arena Card */}
            <section className="relative overflow-hidden rounded-2xl border border-cyan-400/30 ring-1 ring-white/10 bg-gradient-to-br from-[#1d1424] via-[#131924] to-[#0b0e14] p-5 shadow-lg">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#ff4655] via-purple-500 to-[#00f0ff]" />

              <div className="relative space-y-4">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 clip-esports-btn bg-[#00f0ff]/20 border border-[#ff4655]/45 px-3.5 py-1 text-[10px] font-black tracking-widest text-[#00f0ff] uppercase">
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-[#00f0ff]" />
                    LIVE ARENA • BERMUDA
                  </span>
                  <span className="rounded-lg bg-black/50 border border-white/15 px-2.5 py-1 font-mono-tabular text-[11px] font-black text-[#00f0ff]">
                    {squads.length}/12
                  </span>
                </div>

                <div>
                  <h1 className="text-2xl sm:text-3xl font-black tracking-tight uppercase text-white">
                    {primaryLiveEvent ? primaryLiveEvent.title : dailySeriesTitle}
                  </h1>
                  <div className="mt-2.5 grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl bg-black/40 border border-white/10 py-1.5 px-2">
                      <span className="text-[9px] font-bold uppercase text-slate-300/60 block">Mode</span>
                      <span className="text-[11px] font-black text-white">
                        {primaryLiveEvent ? primaryLiveEvent.mode : "Waiting"}
                      </span>
                    </div>
                    <div className="rounded-xl bg-black/40 border border-[#ff4655]/25 py-1.5 px-2">
                      <span className="text-[9px] font-bold uppercase text-slate-300/60 block">Entry</span>
                      <span className="text-[11px] font-black text-[#00f0ff]">
                        {primaryLiveEvent ? primaryLiveEvent.entry : "—"}
                      </span>
                    </div>
                    <div className="rounded-xl bg-black/40 border border-white/10 py-1.5 px-2">
                      <span className="text-[9px] font-bold uppercase text-slate-300/60 block">Map</span>
                      <span className="text-[11px] font-black text-emerald-300">Bermuda</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 pt-1">
                  <button
                    disabled={!primaryLiveEvent}
                    onClick={() => primaryLiveEvent && openJoinModal(primaryLiveEvent)}
                    className={`flex-1 clip-esports-btn py-3.5 text-xs font-black uppercase tracking-wider transition ${
                      !primaryLiveEvent
                        ? "bg-slate-800 text-slate-400 cursor-not-allowed border border-white/10"
                        : "bg-gradient-to-r from-[#00f0ff] via-cyan-300 to-[#00f0ff] hover:brightness-105 active:scale-[0.98] text-slate-950 shadow-[0_8px_24px_rgba(250,204,21,0.3)]"
                    }`}
                  >
                    {!primaryLiveEvent ? "No Live Match 🔒" : "Join Custom →"}
                  </button>
                  <button
                    onClick={() => setActiveNav("vault")}
                    className="clip-esports-btn border border-cyan-400/35 bg-white/10 hover:bg-rose-500/25 active:scale-[0.98] px-5 py-3.5 text-xs font-extrabold uppercase tracking-wide text-slate-100 transition flex items-center gap-1.5"
                  >
                    <Lock className="h-3.5 w-3.5 text-[#00f0ff]" />
                    Receipt
                  </button>
                </div>

                {/* Mobile Social Icons Row */}
                <div className="flex sm:hidden items-center gap-3 pt-1">
                  {SOCIAL_LINKS.map((s) => (
                    <a
                      key={s.name}
                      href={s.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={s.name}
                      aria-label={s.name}
                    >
                      {s.svg}
                    </a>
                  ))}
                </div>
              </div>
            </section>

            {/* Show Winners Announcement & Prize Claim Gate right on Home Page when announced */}
            {winnerAnnouncement && winnerClaimPanel}

            {/* Sharp Gaming Filter Chips */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {(["ALL", "1v1 Solo", "2v2 Duo", "3v3 Trio", "4v4 Squad"] as const).map((pill) => (
                <button
                  key={pill}
                  onClick={() => setFilterMode(pill)}
                  className={`px-4 py-2 clip-esports-btn text-[11px] font-black uppercase tracking-wide whitespace-nowrap transition ${
                    filterMode === pill
                      ? "bg-gradient-to-r from-[#ff4655] to-rose-600 text-white shadow-[0_0_16px_rgba(124,58,237,0.45)]"
                      : "bg-[#161b22] border border-white/10 text-slate-300/70 hover:text-white"
                  }`}
                >
                  {pill === "ALL" ? "All Matches" : pill}
                </button>
              ))}
            </div>

            {/* My Live Match Status Tracker + Submitted Form Details */}
            {(() => {
              const activeUid = (user?.freeFireUid || myRegistration?.captainUid || newSquadUid || "").trim();
              const mySquad = activeUid
                ? squads.find((s) => s.captainUid.trim() === activeUid)
                : null;
              if (!mySquad && !myRegistration) return null;
              const displayName = mySquad?.name || myRegistration?.squadName || "";
              const displaySlot = mySquad?.slotNumber || myRegistration?.slotNumber || 1;
              const displayUid = mySquad?.captainUid || myRegistration?.captainUid || activeUid;
              const displayPhone = mySquad?.captainPhone || myRegistration?.captainPhone || "";
              const displayUtr = mySquad?.entryUtr || myRegistration?.entryUtr || "";
              const displayQr = mySquad?.captainQr || myRegistration?.captainQr || "";
              const isApproved = Boolean(mySquad?.checkedIn);
              const roomReady = Boolean(mySquad && authorizedSquadIds.includes(mySquad.id));
              return (
                <div className="rounded-2xl border border-[#00f0ff]/35 bg-gradient-to-r from-[#0f172a] via-[#161b22] to-[#1a1325] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-black text-white">
                      📋 My Submitted Form • <span className="text-[#00f0ff]">Slot #{String(displaySlot).padStart(2, "0")} ({displayName})</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveNav("vault")}
                      className="rounded-lg bg-[#ff4655] hover:bg-rose-500 px-2.5 py-1 text-[10px] font-black text-white transition"
                    >
                      Receipt →
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 rounded-xl bg-[#0b0e14]/85 border border-white/10 p-2.5 text-[11px]">
                    <div>
                      <span className="text-[9px] uppercase text-slate-400 block">Leader UID</span>
                      <span className="font-mono-tabular font-bold text-white">{displayUid}</span>
                    </div>
                    <div>
                      <span className="text-[9px] uppercase text-slate-400 block">Team Leader Code</span>
                      <button
                        type="button"
                        onClick={() => {
                          const code = `TL-${String(displaySlot).padStart(2, "0")}-${displayUid.slice(-4)}`;
                          navigator.clipboard?.writeText(code);
                          setCopyToast(`Team Leader Code copied: ${code}`);
                          setTimeout(() => setCopyToast(""), 2500);
                        }}
                        className="font-mono-tabular font-black text-[#facc15] hover:underline"
                      >
                        TL-{String(displaySlot).padStart(2, "0")}-{displayUid.slice(-4)} 📋
                      </button>
                    </div>
                    {displayPhone && (
                      <div>
                        <span className="text-[9px] uppercase text-slate-400 block">Phone / WhatsApp</span>
                        <span className="font-mono-tabular font-bold text-white">{displayPhone}</span>
                      </div>
                    )}
                    {displayUtr && (
                      <div>
                        <span className="text-[9px] uppercase text-slate-400 block">12-Digit UTR</span>
                        <span className="font-mono-tabular font-bold text-[#00f0ff]">{displayUtr}</span>
                      </div>
                    )}
                    {displayQr && (
                      <div className="flex items-center gap-2">
                        <img src={displayQr} alt="Your QR" className="h-8 w-8 rounded bg-white p-0.5 object-contain" />
                        <span className="text-[10px] text-emerald-300 font-bold">✓ Leader QR Saved</span>
                      </div>
                    )}
                  </div>
                  {vaultReveal?.roomId ? (
                    <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/45 p-3 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="text-[10px] font-bold text-emerald-300 block">🔑 ROOM ID &amp; PASSWORD READY</span>
                        <span className="font-mono-tabular font-black text-white">
                          ID: <span className="text-[#00f0ff]">{vaultReveal.roomId}</span> • PASS: <span className="text-[#facc15]">{vaultReveal.password}</span>
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveNav("vault")}
                        className="rounded-lg bg-emerald-500 px-2.5 py-1 text-[10px] font-black text-slate-950"
                      >
                        Copy
                      </button>
                    </div>
                  ) : (
                    <div className="rounded-xl bg-[#0b0e14]/80 border border-white/10 px-3 py-2 text-[10px] text-slate-300/80 flex items-center justify-between gap-2">
                      <span>
                        {isApproved
                          ? "🔑 Approved! Match start se 15–20 min pehle Custom Room ID & Password Receipt tab mein unlock ho jayega."
                          : "⏳ Payment UTR verify hote hi Receipt tab mein Room ID 15–20 min pehle unlock hoga."}
                      </span>
                    </div>
                  )}
                  <div className="grid grid-cols-4 gap-1.5 text-center text-[10px] font-bold">
                    <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/35 py-1.5 px-1 text-emerald-300">
                      ✓ Joined
                    </div>
                    <div
                      className={`rounded-xl border py-1.5 px-1 ${
                        isApproved
                          ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
                          : "bg-amber-500/15 border-amber-500/35 text-amber-300"
                      }`}
                    >
                      {isApproved ? "✓ Approved" : "⏳ Pending"}
                    </div>
                    <div
                      className={`rounded-xl border py-1.5 px-1 ${
                        roomReady
                          ? "bg-[#00f0ff]/15 border-[#00f0ff]/40 text-[#00f0ff]"
                          : "bg-white/5 border-white/10 text-slate-400"
                      }`}
                    >
                      {roomReady ? "🔑 5m Before Match" : "🔒 Locked"}
                    </div>
                    <div
                      className={`rounded-xl border py-1.5 px-1 ${
                        winnerAnnouncement
                          ? "bg-amber-400/20 border-amber-400/40 text-amber-300"
                          : "bg-white/5 border-white/10 text-slate-400"
                      }`}
                    >
                      {winnerAnnouncement ? "🏆 Result Live" : "⚔️ Match"}
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Pro Esports Match Cards (Only Live Organizer Matches) */}
            {filteredEvents.length === 0 ? (
              <div className="hud-card p-6 text-center space-y-2">
                <p className="text-sm font-black text-white uppercase tracking-wide">
                  Abhi Koi Match Live Nahi Hai 🔒
                </p>
                <p className="text-xs text-slate-300/75">
                  Sirf wahi matches join aur payment ke liye khulte hain jo Organizer ne live launch kiye hon.
                </p>
              </div>
            ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {filteredEvents.map((ev) => {
                const showEntry = hasDisplayValue(ev.entry);
                const showPrize = hasDisplayValue(ev.prize);
                const showP1 = hasDisplayValue(ev.firstPrize);
                const showP2 = hasDisplayValue(ev.secondPrize);
                const showP3 = hasDisplayValue(ev.thirdPrize);
                const infoCount = 1 + (showEntry ? 1 : 0) + (showPrize ? 1 : 0);
                const prizeCount = (showP1 ? 1 : 0) + (showP2 ? 1 : 0) + (showP3 ? 1 : 0);
                const isClosed = isRegistrationClosed(ev.formDeadlineIso);
                return (
                  <div
                    key={ev.id}
                    className="hud-card relative overflow-hidden flex flex-col justify-between transition"
                  >
                    <div className="h-1 w-full bg-gradient-to-r from-[#00f0ff] via-[#facc15] to-[#ff4655]" />
                    {/* Visual Card Header */}
                    <div className="relative h-14 bg-gradient-to-r from-[#121826] via-[#171225] to-[#1a111a] border-b border-white/10 px-4 flex items-center justify-between gap-2">
                      <span className="-skew-x-12 bg-black/75 border border-[#00f0ff]/40 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-[#00f0ff]">
                        {ev.map} • {ev.mode}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="rounded-lg bg-white/5 border border-white/10 px-2.5 py-0.5 text-[10px] font-bold text-slate-100 font-mono-tabular">
                          <MatchCountdown fallback={ev.startsIn} />
                        </span>
                      </div>
                    </div>

                    <div className="p-4 space-y-3.5">
                      <div>
                        <h3 className="text-base font-black tracking-tight text-white uppercase">
                          {ev.title}
                        </h3>
                        {ev.formDeadline && (
                          <p className="mt-1 text-[10px] font-bold text-[#00f0ff]">
                            📝 Form Closes: {ev.formDeadline} • ⏱ 5-Min Max Wait
                          </p>
                        )}
                        <div className={`mt-2.5 grid ${infoCount === 3 ? "grid-cols-3" : infoCount === 2 ? "grid-cols-2" : "grid-cols-1"} gap-1.5 text-center`}>
                          {showEntry && (
                            <div className="rounded-xl bg-[#0b0e14] border border-white/10 py-1.5 px-1">
                              <span className="text-[9px] font-bold uppercase text-slate-300/55 block">Entry</span>
                              <span className="text-[11px] font-black text-[#00f0ff]">{ev.entry}</span>
                            </div>
                          )}
                          <div className="rounded-xl bg-[#0b0e14] border border-white/10 py-1.5 px-1">
                            <span className="text-[9px] font-bold uppercase text-slate-300/55 block">Matches</span>
                            <span className="text-[11px] font-black text-white">{ev.totalMatches || 1}</span>
                          </div>
                          {showPrize && (
                            <div className="rounded-xl bg-[#0b0e14] border border-[#facc15]/30 py-1.5 px-1">
                              <span className="text-[9px] font-bold uppercase text-slate-300/55 block">Prize</span>
                              <span className="text-[11px] font-black text-[#facc15] font-mono-tabular">{ev.prize}</span>
                            </div>
                          )}
                        </div>
                        {prizeCount > 0 && (
                          <div className={`mt-2 grid ${prizeCount === 3 ? "grid-cols-3" : prizeCount === 2 ? "grid-cols-2" : "grid-cols-1"} gap-1.5 text-[10px] font-bold font-mono-tabular`}>
                            {showP1 && (
                              <span className="rounded-lg bg-[#facc15]/15 border border-[#facc15]/40 px-2 py-1 text-[#facc15] text-center">
                                🥇 {ev.firstPrize}
                              </span>
                            )}
                            {showP2 && (
                              <span className="rounded-lg bg-[#00f0ff]/10 border border-[#00f0ff]/30 px-2 py-1 text-[#00f0ff] text-center">
                                🥈 {ev.secondPrize}
                              </span>
                            )}
                            {showP3 && (
                              <span className="rounded-lg bg-white/5 border border-white/15 px-2 py-1 text-slate-300 text-center">
                                🥉 {ev.thirdPrize}
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          disabled={isClosed}
                          onClick={() => !isClosed && openJoinModal(ev)}
                          className={`flex-1 clip-esports-btn py-3 text-xs font-black uppercase tracking-wider transition ${
                            isClosed
                              ? "bg-slate-800 text-slate-400 cursor-not-allowed border border-white/10"
                              : "bg-gradient-to-r from-[#ff4655] to-rose-600 hover:brightness-110 active:scale-[0.98] text-white shadow-[0_6px_20px_rgba(124,58,237,0.35)]"
                          }`}
                        >
                          {isClosed ? "Registration Closed 🔒" : "Join Match →"}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            setPosterTitle(ev.title);
                            const url = await generateEsportsPosterDataUrl({
                              title: ev.title,
                              mode: ev.mode,
                              map: ev.map,
                              startsIn: ev.startsIn,
                              formDeadline: ev.formDeadline,
                              entry: ev.entry,
                              prize: ev.prize,
                              totalMatches: ev.totalMatches,
                              firstPrize: ev.firstPrize,
                              secondPrize: ev.secondPrize,
                              thirdPrize: ev.thirdPrize,
                            });
                            setPosterPreviewUrl(url);
                          }}
                          className="rounded-xl border border-cyan-400/35 bg-[#0b0e14] hover:bg-cyan-400/15 px-3.5 py-3 text-xs font-black text-[#00f0ff] transition"
                          title="Free Esports Poster Download"
                        >
                          🖼️ Poster
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            )}
          </div>
        )}

        {/* CUSTOM LOBBY SLOTS & WHATSAPP */}
        {activeNav === "squads" && (
          <div className="space-y-5">
            <div className="rounded-3xl border border-cyan-400/20 bg-[#161b22] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-extrabold text-white">
                  Custom Slots ({squads.length})
                </h2>
                <span className="rounded-full bg-[#00f0ff]/15 px-3 py-0.5 text-xs font-bold text-[#00f0ff]">
                  Bermuda
                </span>
              </div>

              {/* Progressive 2-Team Match Slots (Ek slot mein 2 teams; 2/2 full hone par hi agla slot unlock hoga) */}
              <div className="grid gap-3 sm:grid-cols-2">
                {Array.from({ length: 6 }, (_, matchIdx) => {
                  const slotNo = matchIdx + 1;
                  const teamA = squads[matchIdx * 2];
                  const teamB = squads[matchIdx * 2 + 1];
                  const isPrevFull =
                    matchIdx === 0 ||
                    Boolean(squads[(matchIdx - 1) * 2] && squads[(matchIdx - 1) * 2 + 1]);
                  const isFull = Boolean(teamA && teamB);
                  const isUnlocked = isPrevFull;
                  const filledCount = (teamA ? 1 : 0) + (teamB ? 1 : 0);

                  return (
                    <div
                      key={`match-slot-${slotNo}`}
                      className={`rounded-2xl border p-3.5 space-y-2.5 transition ${
                        !isUnlocked
                          ? "bg-[#0b0e14]/60 border-white/10 opacity-60"
                          : isFull
                            ? "bg-emerald-500/10 border-emerald-500/35"
                            : "bg-[#0f141d] border-[#00f0ff]/40 ring-1 ring-[#00f0ff]/20"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-tabular text-xs font-black text-white">
                          ⚔️ Match Slot #{slotNo}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[9px] font-black ${
                            !isUnlocked
                              ? "bg-slate-700/40 text-slate-400"
                              : isFull
                                ? "bg-emerald-500/20 text-emerald-300"
                                : "bg-[#00f0ff]/15 text-[#00f0ff]"
                          }`}
                        >
                          {!isUnlocked
                            ? "🔒 LOCKED"
                            : isFull
                              ? "✅ FULL (2/2)"
                              : `🟢 OPEN (${filledCount}/2)`}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs">
                        {/* Team A (Blue Side) */}
                        {teamA ? (
                          <div className="rounded-xl bg-[#161b22] border border-blue-400/35 p-2.5 space-y-1">
                            <span className="text-[9px] font-black text-[#00d4ff] block">
                              🔵 TEAM A
                            </span>
                            <p className="font-extrabold text-white truncate">{teamA.name}</p>
                            <p className="font-mono-tabular text-[10px] text-slate-300/70 truncate">
                              UID: {teamA.captainUid}
                            </p>
                            <span
                              className={`inline-block rounded-full px-1.5 py-0.5 text-[9px] font-bold ${
                                teamA.checkedIn
                                  ? "bg-emerald-500/20 text-emerald-300"
                                  : "bg-amber-500/20 text-amber-300"
                              }`}
                            >
                              {teamA.checkedIn ? "Approved ✓" : "Pending"}
                            </span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={!isUnlocked || !primaryLiveEvent}
                            onClick={() => isUnlocked && primaryLiveEvent && openJoinModal(primaryLiveEvent)}
                            className="rounded-xl border border-dashed border-blue-400/35 hover:border-[#00d4ff] disabled:opacity-50 disabled:cursor-not-allowed bg-[#0b0e14]/80 p-2.5 text-left space-y-1 transition"
                          >
                            <span className="text-[9px] font-black text-[#00d4ff] block">
                              🔵 TEAM A
                            </span>
                            <p className="text-[11px] font-bold text-slate-200">
                              {!isUnlocked ? "Locked 🔒" : primaryLiveEvent ? "Open — Join →" : "No Live Match"}
                            </p>
                            <p className="text-[9px] text-slate-400">
                              {!isUnlocked ? `Slot #${slotNo - 1} full hone de` : "Tap to book"}
                            </p>
                          </button>
                        )}

                        {/* Team B (Red Side) */}
                        {teamB ? (
                          <div className="rounded-xl bg-[#161b22] border border-rose-400/35 p-2.5 space-y-1">
                            <span className="text-[9px] font-black text-[#ff4655] block">
                              🔴 TEAM B
                            </span>
                            <p className="font-extrabold text-white truncate">{teamB.name}</p>
                            <p className="font-mono-tabular text-[10px] text-slate-300/70 truncate">
                              UID: {teamB.captainUid}
                            </p>
                            <span
                              className={`inline-block rounded-full px-1.5 py-0.5 text-[9px] font-bold ${
                                teamB.checkedIn
                                  ? "bg-emerald-500/20 text-emerald-300"
                                  : "bg-amber-500/20 text-amber-300"
                              }`}
                            >
                              {teamB.checkedIn ? "Approved ✓" : "Pending"}
                            </span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={!isUnlocked || !teamA || !primaryLiveEvent}
                            onClick={() => isUnlocked && teamA && primaryLiveEvent && openJoinModal(primaryLiveEvent)}
                            className="rounded-xl border border-dashed border-rose-400/35 hover:border-[#ff4655] disabled:opacity-50 disabled:cursor-not-allowed bg-[#0b0e14]/80 p-2.5 text-left space-y-1 transition"
                          >
                            <span className="text-[9px] font-black text-[#ff4655] block">
                              🔴 TEAM B
                            </span>
                            <p className="text-[11px] font-bold text-slate-200">
                              {!isUnlocked
                                ? "Locked 🔒"
                                : !teamA
                                  ? "Waiting Team A"
                                  : primaryLiveEvent
                                    ? "2nd Part Open →"
                                    : "No Live Match"}
                            </p>
                            <p className="text-[9px] text-slate-400">
                              {!isUnlocked
                                ? `Slot #${slotNo - 1} full hone de`
                                : !teamA
                                  ? "Pehle Team A bharegi"
                                  : "Tap to join vs Team A"}
                            </p>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <form
                onSubmit={handleRegisterSquad}
                className="pt-2 grid grid-cols-1 sm:grid-cols-[1fr_140px_auto] gap-2"
              >
                <input
                  value={newSquadName}
                  onChange={(e) => setNewSquadName(e.target.value)}
                  placeholder="Squad Name"
                  className="min-w-0 w-full rounded-2xl bg-[#0f141d] border border-cyan-400/20 px-3.5 py-2.5 text-xs text-white"
                />
                <input
                  value={newSquadUid}
                  onChange={(e) => setNewSquadUid(e.target.value)}
                  placeholder="Leader UID"
                  className="min-w-0 w-full rounded-2xl bg-[#0f141d] border border-cyan-400/20 px-3.5 py-2.5 text-xs font-mono-tabular text-white"
                />
                <button
                  type="submit"
                  className="w-full sm:w-auto rounded-2xl bg-[#00f0ff] hover:bg-cyan-300 px-4 py-2.5 text-xs font-black text-slate-950"
                >
                  Add
                </button>
              </form>
            </div>

            <div className="rounded-3xl border border-cyan-400/20 bg-[#161b22] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-extrabold text-white">Insta Slot List</h2>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(instaSlotText);
                    setCopyToast("Copied!");
                    setTimeout(() => setCopyToast(""), 2000);
                  }}
                  className="rounded-2xl bg-[#ff4655] hover:bg-rose-500 px-4 py-2 text-xs font-bold text-white flex items-center gap-1.5"
                >
                  {copyToast ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copyToast || "Copy for Insta"}
                </button>
              </div>
              <pre className="rounded-2xl bg-[#0f141d] border border-white/10 p-4 text-xs text-slate-100 whitespace-pre-wrap font-mono-tabular">
                {instaSlotText}
              </pre>
            </div>
          </div>
        )}

        {/* ROOM ID & PASSWORD (Auto-delivered to registered Squad Leader) */}
        {activeNav === "vault" && (
          <div className="space-y-4">
            <div className="rounded-3xl border border-cyan-400/20 bg-[#161b22] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-extrabold text-white">
                    🧾 Match Receipt &amp; Room Pass
                  </h2>
                  <p className="text-xs text-slate-300/70 mt-1">
                    Sirf Team Leader ke liye — Custom Room ID aur Password match start se 15–20 min pehle unlock honge.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRevealVault}
                  className="shrink-0 rounded-xl border border-cyan-400/25 bg-[#0f141d] hover:bg-rose-500/20 px-3 py-1.5 text-[11px] font-bold text-slate-300 transition"
                >
                  Refresh
                </button>
              </div>

              {(() => {
                const activeUid = (user?.freeFireUid || myRegistration?.captainUid || "").trim();
                const matchedSq =
                  (activeUid ? squads.find((s) => s.captainUid.trim() === activeUid) : null) ||
                  (myRegistration?.squadId ? squads.find((s) => s.id === myRegistration.squadId) : null) ||
                  null;
                const slotNum = matchedSq?.slotNumber || myRegistration?.slotNumber || 0;
                const capUid = matchedSq?.captainUid || myRegistration?.captainUid || "";
                const squadLabel = matchedSq?.name || myRegistration?.squadName || "";
                const leaderCode = capUid && slotNum ? `TL-${String(slotNum).padStart(2, "0")}-${capUid.slice(-4)}` : "";
                if (!matchedSq && !myRegistration) return null;
                return (
                  <div className="rounded-2xl bg-[#0f141d] border border-[#facc15]/35 p-3.5 flex items-center justify-between gap-3">
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-wider text-[#facc15] block">
                        🪪 Your Team Leader Code ({squadLabel})
                      </span>
                      <span className="font-mono-tabular text-base font-black text-white">
                        {leaderCode || `SLOT-${String(slotNum || 1).padStart(2, "0")}`}
                      </span>
                      <span className="text-[10px] text-slate-300/70 block">
                        Slot #{String(slotNum || 1).padStart(2, "0")} • UID: {capUid || "—"}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const val = leaderCode || `SLOT-${String(slotNum || 1).padStart(2, "0")}`;
                        navigator.clipboard?.writeText(val);
                        setCopyToast(`Code copied: ${val}`);
                        setTimeout(() => setCopyToast(""), 2500);
                      }}
                      className="rounded-xl bg-[#facc15] hover:bg-amber-300 px-3 py-1.5 text-[11px] font-black text-slate-950 shrink-0"
                    >
                      Copy Code
                    </button>
                  </div>
                );
              })()}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className={`rounded-2xl border p-4 space-y-2 ${vaultReveal?.roomId ? "bg-[#0f141d] border-[#00f0ff]/45" : "bg-[#0f141d]/80 border-white/10"}`}>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black uppercase tracking-wider text-[#00f0ff]">
                      1. Custom Room ID
                    </span>
                    <span className={`rounded-full px-2 py-0.5 text-[9px] font-black ${vaultReveal?.roomId ? "bg-emerald-500/20 text-emerald-300" : "bg-amber-500/15 text-amber-300"}`}>
                      {vaultReveal?.roomId ? "🔓 UNLOCKED" : "🔒 LOCKED"}
                    </span>
                  </div>
                  {vaultReveal?.roomId ? (
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(vaultReveal.roomId || "");
                        setCopyToast(`Room ID copied: ${vaultReveal.roomId}`);
                        setTimeout(() => setCopyToast(""), 2500);
                      }}
                      className="font-mono-tabular text-xl font-black text-white hover:text-[#00f0ff] block"
                    >
                      {vaultReveal.roomId} 📋
                    </button>
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-slate-300/75 py-1">
                      <Lock className="h-4 w-4 text-amber-400 shrink-0" />
                      <span>Match se 15–20 min pehle sirf Team Leader ko dikhega</span>
                    </div>
                  )}
                </div>

                <div className={`rounded-2xl border p-4 space-y-2 ${vaultReveal?.password ? "bg-[#0f141d] border-purple-400/45" : "bg-[#0f141d]/80 border-white/10"}`}>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black uppercase tracking-wider text-purple-300">
                      2. Custom Room Password
                    </span>
                    <span className={`rounded-full px-2 py-0.5 text-[9px] font-black ${vaultReveal?.password ? "bg-emerald-500/20 text-emerald-300" : "bg-amber-500/15 text-amber-300"}`}>
                      {vaultReveal?.password ? "🔓 UNLOCKED" : "🔒 LOCKED"}
                    </span>
                  </div>
                  {vaultReveal?.password ? (
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(vaultReveal.password || "");
                        setCopyToast(`Password copied: ${vaultReveal.password}`);
                        setTimeout(() => setCopyToast(""), 2500);
                      }}
                      className="font-mono-tabular text-xl font-black text-white hover:text-purple-300 block"
                    >
                      {vaultReveal.password} 📋
                    </button>
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-slate-300/75 py-1">
                      <Lock className="h-4 w-4 text-amber-400 shrink-0" />
                      <span>Organizer 15–20 min pehle password add karega</span>
                    </div>
                  )}
                </div>
              </div>

              {vaultReveal?.watermark && (
                <div className="pointer-events-none select-none text-[11px] font-mono-tabular text-purple-300/45 text-center">
                  {vaultReveal.watermark}
                </div>
              )}

              {!vaultReveal?.roomId && (
                <div className="rounded-2xl bg-[#0f141d] border border-white/10 p-3.5 text-center space-y-2">
                  <p className="text-xs font-semibold text-slate-200">
                    {squads.length === 0
                      ? "Abhi aapne koi match join nahi kiya hai — form submit karte hi Receipt unlock timer active ho jayega."
                      : vaultReveal?.error ||
                        "🔒 Room ID & Password locked hai — Organizer match se 15–20 min pehle daalega aur sirf Team Leader ko dikhega."}
                  </p>
                  {squads.length === 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveNav("home")}
                      className="rounded-xl bg-[#ff4655] hover:bg-rose-500 px-4 py-2 text-xs font-bold text-white transition"
                    >
                      Home par Match Join Karein
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* LEADERBOARD (Clean Points Table & Poster Only) */}
        {activeNav === "standings" && (
          <div className="space-y-4">
            <div className="rounded-3xl border border-cyan-400/20 bg-[#161b22] p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-extrabold text-white">Points Table</h2>
              <button
                onClick={downloadResultPoster}
                className="rounded-2xl bg-[#00f0ff] hover:bg-cyan-300 px-4 py-2 text-xs font-black text-slate-950 flex items-center gap-1.5"
              >
                <Download className="h-3.5 w-3.5" />
                Poster PNG
              </button>
            </div>

            <div className="space-y-2">
              {standings.map((row, idx) => (
                <div
                  key={row.squadId}
                  className={`flex items-center justify-between rounded-2xl px-4 py-3 text-xs border ${
                    idx === 0
                      ? "bg-[#00f0ff]/10 border-[#ff4655]/40"
                      : "bg-[#0f141d] border-white/10"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono-tabular font-black text-amber-400">
                      #{idx + 1}
                    </span>
                    <span className="font-bold text-white">
                      {row.squadName} {row.isBooyah && "🏆"}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 font-mono-tabular">
                    <span className="text-slate-300/70">{row.kills} kills</span>
                    <span className="font-black text-[#00f0ff]">{row.totalPoints} pts</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
          </div>
        )}
      </main>

      {/* Always-Visible Tactical HUD Bottom Navigation Bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-50 w-full border-t border-[#00f0ff]/30 bg-[#0b0e14] shadow-[0_-10px_30px_rgba(0,0,0,0.75)] pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-md px-3 py-1.5 grid grid-cols-4 gap-1.5">
          {(
            [
              {
                key: "home",
                label: "Home",
                icon: (
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2">
                    <path d="M3 10.5L12 3l9 7.5V21h-6v-6H9v6H3V10.5z" />
                  </svg>
                ),
              },
              {
                key: "squads",
                label: "Custom",
                icon: (
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2">
                    <path d="M4 20l6-6M20 4l-9 9M15 4h5v5M4 4l6 6M10 14l-6 6" />
                  </svg>
                ),
              },
              {
                key: "vault",
                label: "Receipt",
                icon: (
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2">
                    <path d="M5 10h14v11H5zM8 10V7a4 4 0 018 0v3M12 14v3" />
                  </svg>
                ),
              },
              {
                key: "standings",
                label: "Points",
                icon: (
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2">
                    <path d="M6 4h12v5a6 6 0 01-12 0V4zM9 20h6M12 15v5M4 5h2v3H4zM18 5h2v3h-2z" />
                  </svg>
                ),
              },
            ] as { key: NavKey; label: string; icon: React.ReactNode }[]
          ).map((item) => {
            const isActive = activeNav === item.key;
            return (
              <button
                key={item.key}
                onClick={() => setActiveNav(item.key)}
                className={`relative py-2 clip-esports-btn text-[10px] font-esports font-bold uppercase tracking-wider transition flex flex-col items-center gap-1 ${
                  isActive
                    ? "bg-gradient-to-b from-[#ff4655] to-rose-700 text-white shadow-[0_0_16px_rgba(255,70,85,0.45)]"
                    : "text-slate-400 hover:text-[#00f0ff]"
                }`}
              >
                {isActive && (
                  <span className="absolute top-0 inset-x-3 h-0.5 bg-[#00f0ff] shadow-[0_0_8px_#00f0ff]" />
                )}
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Create Match Modal inside Main App */}
      {showCreateMatch && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl border border-[#ff4655]/35 bg-[#161b22] p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-white">
                Create Match (Matches &amp; Prizes)
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateMatch(false)}
                className="rounded-xl bg-[#0b0e14] border border-cyan-400/20 px-2.5 py-1 text-xs text-slate-300"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAppCreateMatch} className="space-y-3">
              <input
                required
                value={cTitle}
                onChange={(e) => setCTitle(e.target.value)}
                placeholder="Match Name (e.g. UK Night Scrims #15)"
                className="w-full rounded-xl bg-[#0f141d] border border-cyan-400/20 px-3 py-2.5 text-xs text-white"
              />
              <div>
                <select
                  value={cMode}
                  onChange={(e) => setCMode(e.target.value as "4v4 Squad" | "2v2 Duo" | "1v1 Solo")}
                  className="w-full rounded-xl bg-[#0f141d] border border-cyan-400/20 px-3 py-2 text-xs text-white"
                >
                  <option value="4v4 Squad">4v4 Squad</option>
                  <option value="2v2 Duo">2v2 Duo</option>
                  <option value="1v1 Solo">1v1 Solo</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={cMatches}
                  onChange={(e) => setCMatches(Number(e.target.value))}
                  className="w-full rounded-xl bg-[#0f141d] border border-cyan-400/20 px-3 py-2 text-xs text-white"
                >
                  <option value={1}>1 Match</option>
                  <option value={2}>2 Matches</option>
                  <option value={3}>3 Matches</option>
                  <option value={4}>4 Matches</option>
                  <option value={6}>6 Matches</option>
                </select>
                <input
                  value={cTime}
                  onChange={(e) => setCTime(e.target.value)}
                  placeholder="Time (Tonight 9:00 PM)"
                  className="w-full rounded-xl bg-[#0f141d] border border-cyan-400/20 px-3 py-2 text-xs text-white"
                />
              </div>
              <input
                value={cPrize}
                onChange={(e) => setCPrize(e.target.value)}
                placeholder="Total Prize Pool (e.g. ₹500)"
                className="w-full rounded-xl bg-[#0f141d] border border-cyan-400/20 px-3 py-2 text-xs text-white"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  value={cP1}
                  onChange={(e) => setCP1(e.target.value)}
                  placeholder="1st: ₹300"
                  className="w-full rounded-xl bg-[#0f141d] border border-[#ff4655]/30 px-2.5 py-2 text-xs text-[#00f0ff]"
                />
                <input
                  value={cP2}
                  onChange={(e) => setCP2(e.target.value)}
                  placeholder="2nd: ₹150"
                  className="w-full rounded-xl bg-[#0f141d] border border-cyan-400/20 px-2.5 py-2 text-xs text-slate-300"
                />
                <input
                  value={cP3}
                  onChange={(e) => setCP3(e.target.value)}
                  placeholder="3rd: ₹50"
                  className="w-full rounded-xl bg-[#0f141d] border border-cyan-400/20 px-2.5 py-2 text-xs text-slate-300"
                />
              </div>
              {cMsg && <p className="text-xs font-bold text-emerald-300">{cMsg}</p>}
              <button
                type="submit"
                className="w-full rounded-xl bg-[#00f0ff] hover:bg-cyan-300 py-2.5 text-xs font-black text-slate-950"
              >
                Launch Match Live
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Join Tournament & Registration Modal (With Entry Fee Section) */}
      {joiningEvent && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl border border-purple-500/35 bg-[#161b22] p-6 space-y-4 shadow-2xl shadow-purple-950/60 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold text-[#00f0ff] uppercase">
                  {joiningEvent.map} • {joiningEvent.mode}
                </span>
                <h2 className="text-lg font-extrabold text-white">{joiningEvent.title}</h2>
              </div>
              <button
                onClick={() => setJoiningEvent(null)}
                className="rounded-xl bg-[#0f141d] border border-cyan-400/20 px-2.5 py-1 text-xs text-slate-300"
              >
                ✕
              </button>
            </div>

            {joinSuccessSlot ? (
              <div className="space-y-4">
                <div className="rounded-2xl bg-emerald-500/15 border border-emerald-500/40 p-4 space-y-1.5">
                  <p className="text-sm font-extrabold text-emerald-300">
                    ✓ Slot #{String(joinSuccessSlot.slotNumber).padStart(2, "0")} Confirmed!
                  </p>
                  <p className="text-xs text-slate-100">
                    Squad <strong>{joinSuccessSlot.name}</strong> successfully register ho gayi hai.
                  </p>
                  <p className="text-[11px] text-slate-300/70">
                    Room ID aur Password match se 10 min pehle Room ID tab mein unlock hoga.
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      setJoiningEvent(null);
                      setActiveNav("vault");
                    }}
                    className="flex-1 rounded-2xl bg-[#00f0ff] hover:bg-cyan-300 py-2.5 text-xs font-black text-slate-950"
                  >
                    Open Room ID
                  </button>
                  <button
                    onClick={() => {
                      setJoiningEvent(null);
                      setActiveNav("squads");
                    }}
                    className="rounded-2xl bg-[#0f141d] border border-cyan-400/25 px-4 py-2.5 text-xs font-bold text-slate-300"
                  >
                    View Slot List
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleRegisterSquad} className="space-y-3">
                {hasDisplayValue(joiningEvent.entry) && (
                  <div className="rounded-2xl bg-[#0f141d] border border-[#ff4655]/30 p-3.5 flex items-center justify-between text-xs">
                    <span className="text-slate-300/80 font-bold">Entry Fee</span>
                    <span className="font-black text-[#00f0ff] text-sm">
                      {joiningEvent.entry}
                    </span>
                  </div>
                )}

                <div>
                  <label className="text-xs text-slate-300/75 block mb-1">Your Squad / Player Name</label>
                  <input
                    required
                    value={newSquadName}
                    onChange={(e) => setNewSquadName(e.target.value)}
                    placeholder="e.g. UK02 BLOODY"
                    className="w-full rounded-2xl bg-[#0f141d] border border-cyan-400/20 px-3.5 py-2.5 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-300/75 block mb-1">
                    Team Leader Free Fire UID (Only Leader)
                  </label>
                  <input
                    required
                    value={newSquadUid}
                    onChange={(e) => setNewSquadUid(e.target.value)}
                    placeholder="e.g. 7788994455"
                    className="w-full rounded-2xl bg-[#0f141d] border border-cyan-400/20 px-3.5 py-2.5 text-xs font-mono-tabular text-white"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-300/75 block mb-1">
                    Leader Phone / WhatsApp Number
                  </label>
                  <input
                    required
                    type="tel"
                    value={newSquadPhone}
                    onChange={(e) => setNewSquadPhone(e.target.value)}
                    placeholder="10-digit mobile number"
                    className="w-full rounded-2xl bg-[#0f141d] border border-cyan-400/20 px-3.5 py-2.5 text-xs font-mono-tabular text-white"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-300/75 block mb-1">
                    Leader Prize QR Code (Jeetne par payment ke liye)
                  </label>
                  <label className="block rounded-2xl border border-dashed border-cyan-400/35 bg-[#0f141d] p-3 text-center cursor-pointer hover:bg-purple-950/30 transition">
                    <span className="text-xs font-bold text-slate-300 block">
                      {newSquadQr ? "✓ QR Selected (Tap to change)" : "Tap to upload your QR Picture"}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleRegQrFile}
                      className="hidden"
                    />
                  </label>
                  {newSquadQr && (
                    <img
                      src={newSquadQr}
                      alt="Leader QR"
                      className="mt-2 mx-auto h-24 w-24 object-contain rounded-xl bg-white p-1"
                    />
                  )}
                </div>

                {hasDisplayValue(joiningEvent.entry) &&
                  !joiningEvent.entry.toLowerCase().includes("free") && (
                    <div className="rounded-2xl bg-[#0f141d] border border-cyan-400/25 p-3.5 space-y-2.5">
                      <p className="text-xs font-extrabold text-[#00f0ff]">
                        Entry Fee Payment ({joiningEvent.entry})
                      </p>
                      <p className="text-[11px] text-slate-300/80">
                        Is QR ko scan karke entry fee pay karein, phir neeche UTR number daalein:
                      </p>
                      <div className="mx-auto w-56 h-56 rounded-2xl bg-white p-3 shadow-xl flex items-center justify-center">
                        <img
                          src={
                            joiningEvent.hostQr ||
                            (joiningEvent.id.startsWith("org_")
                              ? defaultEntry.hostQr || "/host-entry-qr.png"
                              : "/host-entry-qr.png")
                          }
                          alt="Scan QR to Pay Entry Fee"
                          className="h-full w-full object-contain [image-rendering:pixelated]"
                        />
                      </div>
                      {hasDisplayValue(joiningEvent.hostUpi || defaultEntry.hostUpi) && (
                        <p className="text-[11px] font-mono-tabular text-slate-100 bg-[#161b22] rounded-xl px-3 py-2">
                          Pay to UPI: <strong>{joiningEvent.hostUpi || defaultEntry.hostUpi}</strong>
                        </p>
                      )}
                      <input
                        required
                        inputMode="numeric"
                        minLength={12}
                        maxLength={12}
                        pattern="\d{12}"
                        value={entryUtr}
                        onChange={(e) => setEntryUtr(e.target.value.replace(/\D/g, "").slice(0, 12))}
                        placeholder="Enter 12-digit UPI UTR / Ref No."
                        className="w-full rounded-xl bg-[#161b22] border border-cyan-400/20 px-3 py-2 text-xs font-mono-tabular text-white"
                      />
                      <p className="text-[10px] text-amber-300/85">
                        Organizer aapka 12-digit UTR bank app mein verify karega — galat/fake UTR par slot reject hoga aur Room ID nahi milega.
                      </p>
                    </div>
                  )}

                {joinError && (
                  <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-3 py-2 text-xs font-bold text-rose-300">
                    {joinError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isJoiningSubmitting}
                  className="w-full rounded-2xl bg-gradient-to-r from-[#ff4655] to-rose-500 hover:brightness-105 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-black py-3 text-xs shadow-lg transition"
                >
                  {isJoiningSubmitting
                    ? "Confirming Slot..."
                    : !hasDisplayValue(joiningEvent.entry) ||
                        joiningEvent.entry.toLowerCase().includes("free")
                      ? "Confirm Free Entry Slot"
                      : `Confirm Entry (${joiningEvent.entry})`}
                </button>
                <p className="text-[10px] text-center text-slate-400">
                  Join karke aap 18+ Skill-Gaming{" "}
                  <button
                    type="button"
                    onClick={() => setShowLegalModal(true)}
                    className="underline text-cyan-300"
                  >
                    Terms, Privacy &amp; Anti-Cheat Rules
                  </button>{" "}
                  se agree karte hain.
                </p>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Profile & Settings Modal (Simple Profile, Edit Name, Logout) */}
      {showAuthModal && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl border border-cyan-400/25 bg-[#161b22] p-6 space-y-5 shadow-2xl shadow-cyan-950/40">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-purple-600 to-amber-400 flex items-center justify-center font-black text-slate-950 text-base">
                  {(user.name || "U").slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-white">{user.name}</h2>
                  <p className="text-xs text-slate-300/70">
                    {user.phoneNumber || user.email}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowAuthModal(false)}
                className="rounded-xl bg-[#0b0e14] border border-cyan-400/20 px-2.5 py-1 text-xs text-slate-300"
              >
                ✕
              </button>
            </div>

            {/* Edit Profile Form */}
            <form onSubmit={handleSaveProfile} className="space-y-3">
              <div>
                <label className="text-xs text-slate-300/70 block mb-1">
                  Display Name
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Apna naam likhein"
                  className="w-full rounded-2xl bg-[#0b0e14] border border-cyan-400/25 px-3.5 py-2.5 text-sm text-white"
                />
              </div>

              {authError && (
                <div className="rounded-2xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">
                  {authError}
                </div>
              )}
              {authStatus && (
                <div className="rounded-2xl bg-emerald-500/15 border border-emerald-500/30 px-3 py-2 text-xs text-emerald-300">
                  {authStatus}
                </div>
              )}

              <button
                type="submit"
                className="w-full rounded-2xl bg-[#ff4655] hover:bg-rose-500 text-white font-extrabold py-2.5 text-xs transition"
              >
                Save Profile
              </button>
            </form>

            {/* Customer Care & Help Buttons */}
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setSettingsTab((prev) => (prev === "care" ? "none" : "care"))}
                className={`rounded-2xl border py-2.5 px-3 text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                  settingsTab === "care"
                    ? "bg-[#ff4655]/25 border-purple-400 text-white"
                    : "bg-[#0b0e14] border-cyan-400/20 text-slate-300 hover:bg-rose-500/15"
                }`}
              >
                <Headphones className="h-4 w-4 text-[#00f0ff]" />
                Customer Care
              </button>
              <button
                type="button"
                onClick={() => setSettingsTab((prev) => (prev === "help" ? "none" : "help"))}
                className={`rounded-2xl border py-2.5 px-3 text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                  settingsTab === "help"
                    ? "bg-[#ff4655]/25 border-purple-400 text-white"
                    : "bg-[#0b0e14] border-cyan-400/20 text-slate-300 hover:bg-rose-500/15"
                }`}
              >
                <HelpCircle className="h-4 w-4 text-emerald-300" />
                Help
              </button>
            </div>

            {settingsTab === "care" && (
              <div className="rounded-2xl bg-[#0b0e14] border border-[#ff4655]/30 p-3.5 space-y-2 text-xs">
                <p className="font-extrabold text-[#00f0ff]">ScrimSync Customer Care</p>
                <p className="text-slate-300/80">
                  Kisi bhi match, slot ya Room ID issue ke liye humse contact karein:
                </p>
                <div className="rounded-xl bg-[#161b22] px-3 py-2 font-mono-tabular text-[11px] text-white space-y-1">
                  <div>Email: support@scrimsync.app</div>
                  <div>User ID: {user.id}</div>
                </div>
              </div>
            )}

            {settingsTab === "help" && (
              <div className="rounded-2xl bg-[#0b0e14] border border-emerald-400/30 p-3.5 space-y-1.5 text-xs">
                <p className="font-extrabold text-emerald-300">App Kaise Use Karein?</p>
                <p className="text-slate-300/85">1. <strong>Home</strong> par apna match choose karke <strong>Join</strong> karein.</p>
                <p className="text-slate-300/85">2. <strong>Custom</strong> tab mein apni squad ka slot aur Insta list dekhein.</p>
                <p className="text-slate-300/85">3. <strong>Room ID</strong> tab mein match se pehle Room ID &amp; Password mil jayega.</p>
              </div>
            )}

            {/* Legal & Fair Play Button */}
            <button
              type="button"
              onClick={() => setShowLegalModal(true)}
              className="w-full rounded-2xl bg-[#0b0e14] border border-cyan-400/20 hover:border-cyan-400/40 py-2.5 px-3 text-xs font-bold text-cyan-300 flex items-center justify-center gap-1.5 transition"
            >
              ⚖️ Terms, Privacy &amp; Fair Play Rules
            </button>

            {/* Logout Button */}
            <div className="pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full rounded-2xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 font-extrabold py-2.5 text-xs flex items-center justify-center gap-2 transition"
              >
                <LogOut className="h-4 w-4" />
                Logout
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Global Legal, Terms & Fair Play Modal */}
      {showLegalModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4">
          <div className="w-full max-w-md max-h-[85vh] overflow-y-auto rounded-3xl border border-cyan-400/30 bg-[#161b22] p-5 space-y-3 text-xs text-slate-200">
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <h3 className="text-sm font-black text-white">⚖️ Terms, Privacy &amp; Fair Play Rules</h3>
              <button
                type="button"
                onClick={() => setShowLegalModal(false)}
                className="rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-bold text-slate-300 hover:text-white"
              >
                Close
              </button>
            </div>
            <div className="space-y-2 leading-relaxed">
              {HOST_SAFETY_RULES.map(([heading, body]) => (
                <p key={heading}>
                  <strong className="text-[#00f0ff]">{heading}</strong> {body}
                </p>
              ))}
            </div>
          </div>
        </div>
      )}

      {posterPreviewUrl && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl border border-cyan-400/35 bg-[#161b22] p-4 space-y-3 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-white truncate pr-2">
                🖼️ {posterTitle} — Free Poster
              </h3>
              <button
                type="button"
                onClick={() => setPosterPreviewUrl("")}
                className="rounded-xl bg-[#0b0e14] border border-cyan-400/20 px-2.5 py-1 text-xs text-slate-300"
              >
                ✕
              </button>
            </div>
            <img
              src={posterPreviewUrl}
              alt="Tournament Poster"
              className="w-full rounded-2xl border border-white/10"
            />
            <a
              href={posterPreviewUrl}
              download={`${posterTitle.replace(/[^a-z0-9]+/gi, "_").toLowerCase()}_poster.png`}
              className="block w-full text-center rounded-2xl bg-[#00f0ff] hover:bg-cyan-300 py-2.5 text-xs font-black text-slate-950"
            >
              ⬇ Download Free PNG Poster
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
