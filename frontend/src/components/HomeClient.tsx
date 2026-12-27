"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ChevronDown,
  LogIn,
  X,
} from "lucide-react";
import { FairFoodLogo } from "@/components/FairFoodLogo";
import { ShineBorder } from "@/components/ShineBorder";
import { AUTH_BUTTON_CLS, AUTH_INPUT_CLS } from "@/components/AuthShell";
import { useAuth } from "@/lib/auth";
import type { UserRole } from "@/lib/types";

type ModalKey = "policy" | "engine" | "help" | null;

const MODAL_CONTENT: Record<
  Exclude<ModalKey, null>,
  { index: string; label: string; title: string; lead: string; foot: string; rows: [string, string][] }
> = {
  engine: {
    index: "01",
    label: "Allocation Engine",
    title: "Built to stay fair when demand spikes.",
    lead: "Every surplus drop opens a shared request window so smaller shelters are never beaten by faster clicks.",
    foot: "Automated · Time-boxed · Auditable",
    rows: [
      [
        "Ten-minute window",
        "All eligible organizations request freely before the timer closes. Speed never buys priority.",
      ],
      [
        "Multi-factor matching",
        "Assignments weigh immediate need, capacity, distance, and recent distribution balance.",
      ],
      [
        "Rollover on expiry",
        "Selected takers confirm within five minutes; unconfirmed meals move immediately to the next requester.",
      ],
      [
        "Verified handover",
        "A one-time pickup code completes each collection and updates the audit record.",
      ],
    ],
  },
  policy: {
    index: "02",
    label: "User Policy",
    title: "Shared standards for safe redistribution.",
    lead: "Providers and takers operate under clear expectations around food handling, privacy, and respect.",
    foot: "Safety confirmed before every listing",
    rows: [
      [
        "Handling confirmation",
        "Every provider affirms storage temperature, prep time, and consumption suitability prior to publishing.",
      ],
      [
        "Private open windows",
        "Requester identities stay hidden during collection windows. Pickup codes unlock only after confirmation.",
      ],
      [
        "Fair accountability",
        "Voluntary declines and provider cancellations carry no penalty. Repeated avoidable no-shows lower priority.",
      ],
      [
        "Zero resale",
        "Meals distributed through FairFood are strictly for community welfare and may never be sold.",
      ],
    ],
  },
  help: {
    index: "03",
    label: "Help",
    title: "Getting connected on FairFood.",
    lead: "Choose the portal that fits your organization, or reach administrators directly after any handover.",
    foot: "Support feedback is available on every completed pickup",
    rows: [
      [
        "Providers",
        "Hotels, restaurants, canteens, and caterers publish surplus batches and confirm handovers with a pickup code.",
      ],
      [
        "Takers",
        "Verified NGOs, kitchens, and shelters browse nearby drops, request quantities, and track scheduled pickups.",
      ],
      [
        "Releasing a pickup",
        "Declining before the confirmation timer ends frees meals immediately so another kitchen can collect them.",
      ],
      [
        "Reporting issues",
        "Post-handover ratings let either side flag quality, packaging, or timing concerns directly to admins.",
      ],
    ],
  },
};

const ROLE_CONFIG: Record<
  UserRole,
  {
    label: string;
    subtitle: string;
    email: string;
    password: string;
    hint: string;
    cta: string;
    redirect: string;
  }
> = {
  provider: {
    label: "Provider",
    subtitle: "Hotels, restaurants, canteens & caterers",
    email: "hotel@fairfood.org",
    password: "Provider123!",
    hint: "hotel@fairfood.org · canteen@fairfood.org",
    cta: "Sign in as Provider",
    redirect: "/provider",
  },
  taker: {
    label: "Taker",
    subtitle: "NGOs, community kitchens & shelters",
    email: "hope@fairfood.org",
    password: "Taker123!",
    hint: "hope@fairfood.org · shelter@fairfood.org · care@fairfood.org",
    cta: "Sign in as Taker",
    redirect: "/taker",
  },
  admin: {
    label: "Admin",
    subtitle: "Operations, engine rules & audit overrides",
    email: "admin@fairfood.org",
    password: "AdminPass123!",
    hint: "admin@fairfood.org",
    cta: "Enter Control Center",
    redirect: "/admin",
  },
};

export function HomeClient() {
  const router = useRouter();
  const { login } = useAuth();
  const [modal, setModal] = useState<ModalKey>(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const [role, setRole] = useState<UserRole>("provider");
  const [email, setEmail] = useState(ROLE_CONFIG.provider.email);
  const [password, setPassword] = useState(ROLE_CONFIG.provider.password);
  const [loginErr, setLoginErr] = useState("");
  const [busy, setBusy] = useState(false);

  const selectRole = (next: UserRole) => {
    setRole(next);
    setEmail(ROLE_CONFIG[next].email);
    setPassword(ROLE_CONFIG[next].password);
    setLoginErr("");
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginErr("");
    setBusy(true);
    try {
      await login(email, password, role);
      setLoginOpen(false);
      router.push(ROLE_CONFIG[role].redirect);
    } catch (err) {
      setLoginErr(err instanceof Error ? err.message : "Login failed");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setModal(null);
        setLoginOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <div className="relative z-10 min-h-screen w-full flex flex-col">
      {/* Minimal floating top header */}
      <header className="relative z-20 w-full max-w-[1360px] mx-auto px-6 sm:px-10 lg:px-14 h-20 flex items-center justify-between gap-6">
        {/* Upper Left: Monochrome geometric logo + Fraunces wordmark */}
        <Link href="/" className="hover:opacity-90 transition">
          <FairFoodLogo />
        </Link>

        {/* Center Options: bare floating links */}
        <nav className="hidden md:flex items-center gap-9 lg:gap-11">
          {(
            [
              ["policy", "User Policy"],
              ["engine", "About Engine"],
              ["help", "Help"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setModal(key)}
              className="group inline-flex items-center gap-1 font-sans text-[13px] font-medium text-white/75 hover:text-white text-depth-nav transition-colors"
            >
              <span>{label}</span>
              <ChevronDown className="h-3 w-3 text-white/35 group-hover:text-white/75 transition-colors" />
            </button>
          ))}
        </nav>

        {/* Upper Right: Glassmorphism Login Button */}
        <div>
          <button
            type="button"
            onClick={() => {
              setModal(null);
              setLoginOpen(true);
            }}
            aria-expanded={loginOpen}
            className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 sm:px-5 py-2 font-sans text-[13px] font-medium text-white text-depth-nav shadow-[0_8px_28px_rgba(6,33,43,0.35)] backdrop-blur-xl transition duration-200 hover:border-white/45 hover:bg-white/20 active:scale-[0.98]"
          >
            <LogIn className="h-3.5 w-3.5 text-white/85" />
            <span>Login</span>
          </button>
        </div>
      </header>

      {/* Mobile Nav Strip */}
      <nav className="flex md:hidden items-center justify-center gap-6 px-4 pt-1">
        {(
          [
            ["policy", "User Policy"],
            ["engine", "About Engine"],
            ["help", "Help"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setModal(key)}
            className="font-sans text-xs font-medium text-white/75 hover:text-white text-depth-nav transition-colors"
          >
            {label}
          </button>
        ))}
      </nav>

      {/* Main Hero Area */}
      <main className="flex-1 w-full max-w-[1360px] mx-auto px-6 sm:px-10 lg:px-14 flex items-center py-12 lg:py-16">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
          {/* Left Hero Copy */}
          <div className="lg:col-span-7 flex flex-col items-start">
            {/* Understated editorial eyebrow trigger (replaces AI-slop sparkle pill) */}
            <button
              type="button"
              onClick={() => setModal("engine")}
              className="group mb-7 inline-flex items-center gap-2.5 border-b border-white/30 pb-1.5 font-sans text-[11px] font-medium uppercase tracking-[0.18em] text-white/75 text-depth-nav transition hover:border-white/75 hover:text-white"
            >
              <span>How fair allocation works</span>
              <ArrowRight className="h-3 w-3 text-white/55 drop-shadow-[0_1px_4px_rgba(2,16,22,0.6)] transition-transform group-hover:translate-x-0.5 group-hover:text-white" />
            </button>

            <h1 className="font-editorial text-[60px] sm:text-[78px] lg:text-[94px] leading-[0.94] tracking-[-0.025em] font-normal text-white text-depth-hero">
              <span className="block">No meal wasted.</span>
              <span className="block mt-1 sm:pl-6 italic text-[#C6F4EE]">
                No table forgotten.
              </span>
            </h1>

            <div className="mt-8 mb-6 h-px w-16 bg-white/35 shadow-[0_2px_10px_rgba(2,16,22,0.6)]" />

            <p className="max-w-md font-sans text-[15.5px] sm:text-[16px] font-normal leading-[1.6] tracking-[-0.005em] text-white/85 text-depth-body">
              Connect today to share surplus, care with dignity, and serve every
              table equally.
            </p>
          </div>

          {/* Right Editorial Charter Card */}
          <div className="lg:col-span-5 flex lg:justify-end">
            <div className="w-full max-w-[390px] rounded-2xl border border-white/[0.14] bg-[#04171F]/70 p-7 shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_28px_90px_rgba(0,0,0,0.55)] backdrop-blur-2xl">
              <div className="flex items-center justify-between pb-5 border-b border-white/[0.1]">
                <span className="font-sans text-[10.5px] font-medium uppercase tracking-[0.2em] text-white/60">
                  Our Charter
                </span>
                <span className="inline-flex items-center gap-1.5 font-sans text-[10.5px] font-medium uppercase tracking-[0.14em] text-white/45">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#4FD1C5]" />
                  Active
                </span>
              </div>

              <div className="divide-y divide-white/[0.08]">
                {[
                  {
                    num: "01",
                    title: "Share",
                    desc: "Safe surplus from kitchens turned into warm meals before it spoils.",
                  },
                  {
                    num: "02",
                    title: "Care",
                    desc: "Equal opportunity windows—guided by need, never by click speed.",
                  },
                  {
                    num: "03",
                    title: "Welfare",
                    desc: "Verified OTP handovers that protect dignity at every table.",
                  },
                ].map(({ num, title, desc }) => (
                  <div key={num} className="py-5 flex items-baseline gap-5">
                    <span className="font-sans text-[11px] font-medium tabular-nums text-white/35 shrink-0">
                      {num}
                    </span>
                    <div className="space-y-1">
                      <h3 className="font-editorial italic text-[30px] leading-none text-white text-depth-body">
                        {title}
                      </h3>
                      <p className="font-sans text-[12.5px] leading-[1.55] text-white/60">
                        {desc}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-4 border-t border-white/[0.1] flex items-center justify-between font-sans text-[10.5px] uppercase tracking-[0.12em] text-white/40">
                <span>10m window</span>
                <span>OTP verified</span>
                <span>Zero waste</span>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Centered Glassmorphism Login Modal with animated ShineBorder strictly on perimeter */}
      {loginOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#020E13]/45 backdrop-blur-md"
          onClick={() => setLoginOpen(false)}
        >
          <div
            className="relative w-full max-w-[400px] overflow-hidden rounded-2xl border border-white/10 bg-[#051820]/65 p-7 sm:p-8 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_32px_100px_rgba(0,0,0,0.6)] backdrop-blur-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <ShineBorder
              borderWidth={1.5}
              duration={7}
              shineColor={["#4FD1C5", "#38BDF8", "#34D399", "#FACC15", "#FB7185", "#4FD1C5"]}
            />

            <div className="relative z-10 space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="font-brand text-[28px] font-medium leading-none tracking-[-0.025em] text-white">
                    Login
                  </h2>
                  <p className="font-sans text-[12.5px] text-white/60">
                    {ROLE_CONFIG[role].subtitle}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setLoginOpen(false)}
                  aria-label="Close login modal"
                  className="text-white/50 hover:text-white transition-colors p-1 -mr-1"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Minimal role switcher tabs */}
              <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-white/[0.05] p-1">
                {(["provider", "taker", "admin"] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => selectRole(r)}
                    className={`rounded-lg py-1.5 font-sans text-[12px] font-medium transition ${
                      role === r
                        ? "bg-white/15 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.15)]"
                        : "text-white/55 hover:text-white/85"
                    }`}
                  >
                    {ROLE_CONFIG[r].label}
                  </button>
                ))}
              </div>

              {loginErr && (
                <div className="rounded-xl border border-[#FE8FB5]/35 bg-[#FE8FB5]/10 px-3.5 py-2.5 font-sans text-xs text-[#FFD1E0]">
                  {loginErr}
                </div>
              )}

              <form onSubmit={handleLogin} className="space-y-3.5">
                <div className="space-y-1.5">
                  <label
                    htmlFor="home-login-email"
                    className="block font-sans text-[12px] font-medium text-white/70"
                  >
                    Email
                  </label>
                  <input
                    id="home-login-email"
                    type="email"
                    required
                    className={AUTH_INPUT_CLS}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@organization.org"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="home-login-password"
                    className="block font-sans text-[12px] font-medium text-white/70"
                  >
                    Password
                  </label>
                  <input
                    id="home-login-password"
                    type="password"
                    required
                    className={AUTH_INPUT_CLS}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                  />
                </div>
                <button type="submit" disabled={busy} className={AUTH_BUTTON_CLS}>
                  {busy ? "Signing in..." : ROLE_CONFIG[role].cta}
                </button>
              </form>

              <div className="border-t border-white/10 pt-3.5 space-y-2 text-center font-sans">
                <p className="font-mono text-[10.5px] leading-relaxed text-white/45">
                  {ROLE_CONFIG[role].hint}
                </p>
                <p className="text-[12px] text-white/50">
                  New organization?{" "}
                  <Link
                    href="/register"
                    className="text-white/85 underline underline-offset-4 hover:text-white transition"
                  >
                    Register here
                  </Link>
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Glassmorphism Editorial Index Sheet Modal (User Policy / About Engine / Help) */}
      {modal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#020E13]/45 backdrop-blur-md"
          onClick={() => setModal(null)}
        >
          <div
            className="w-full max-w-[540px] rounded-2xl border border-white/20 bg-[#051820]/50 px-7 py-6 sm:px-9 sm:py-8 shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_32px_100px_rgba(0,0,0,0.55)] backdrop-blur-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top rule bar */}
            <div className="flex items-center justify-between pb-5 border-b border-white/[0.1]">
              <span className="font-sans text-[11px] font-medium uppercase tracking-[0.18em] text-white/50">
                {MODAL_CONTENT[modal].index} / {MODAL_CONTENT[modal].label}
              </span>
              <button
                type="button"
                onClick={() => setModal(null)}
                aria-label="Close dialog"
                className="text-white/50 hover:text-white transition-colors p-1 -mr-1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Editorial title & lead */}
            <div className="pt-6 pb-6 space-y-2.5">
              <h2 className="font-brand text-[26px] sm:text-[31px] font-medium leading-[1.12] tracking-[-0.025em] text-white">
                {MODAL_CONTENT[modal].title}
              </h2>
              <p className="font-sans text-[13.5px] leading-[1.6] text-white/60 max-w-md">
                {MODAL_CONTENT[modal].lead}
              </p>
            </div>

            {/* Stacked hairline-divided rows */}
            <div className="border-t border-white/[0.1] divide-y divide-white/[0.08]">
              {MODAL_CONTENT[modal].rows.map(([heading, body], idx) => (
                <div
                  key={heading}
                  className="grid grid-cols-[28px_1fr] gap-3 sm:gap-4 py-4 items-baseline"
                >
                  <span className="font-sans text-[11px] tabular-nums text-white/35">
                    0{idx + 1}
                  </span>
                  <div className="space-y-0.5">
                    <p className="font-sans text-[13.5px] font-medium text-white">
                      {heading}
                    </p>
                    <p className="font-sans text-[12.5px] leading-[1.55] text-white/55">
                      {body}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Quiet footer */}
            <div className="mt-2 pt-4 border-t border-white/[0.1] flex items-center justify-between gap-4 font-sans text-[11px] text-white/40">
              <span>{MODAL_CONTENT[modal].foot}</span>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="font-medium text-white/70 hover:text-white transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
