"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Clock,
  LogOut,
  Menu,
  Pause,
  Play,
  RefreshCw,
  Save,
  Scale,
  ScrollText,
  ShieldCheck,
  Sliders,
  X,
  Zap,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useLiveUpdates } from "@/lib/useLiveUpdates";
import { LiveMap, type MapMarker } from "@/components/LiveMap";
import { DarkSelect } from "@/components/taker/DarkSelect";

interface AdminLive {
  kpis: {
    total_batches: number;
    open_batches: number;
    pending_requests: number;
    awaiting_confirmation: number;
    active_allocations: number;
    completed_allocations: number;
    total_meals_listed: number;
    total_meals_allocated: number;
    total_meals_collected: number;
    utilization_pct: number;
    fairness_disparity_g: number;
    reported_issues_count: number;
  };
  batches: {
    id: number;
    title: string;
    provider_organization: string;
    dietary_type: string;
    total_quantity: number;
    remaining_quantity: number;
    status: string;
    auto_allocate_paused: boolean;
    request_window_ends_at: string;
    latitude: number;
    longitude: number;
    requests: {
      id: number;
      taker_id: number;
      taker_organization: string;
      requested_meals: number;
      urgency_level: string;
      status: string;
    }[];
    allocations: {
      id: number;
      taker_id: number;
      taker_organization: string;
      allocated_meals: number;
      pickup_code: string;
      status: string;
      is_manual_override: boolean;
      priority_score: number | null;
      eta_minutes: number | null;
    }[];
  }[];
  takers: {
    id: number;
    organization_name: string;
    latitude: number;
    longitude: number;
    reliability_score: number;
  }[];
  providers: {
    id: number;
    organization_name: string;
    latitude: number;
    longitude: number;
    quality_score: number;
  }[];
  reported_issues: {
    feedback_id: number;
    allocation_id: number;
    target_role: string;
    comment: string | null;
  }[];
}

interface EngineConfig {
  request_window_minutes: number;
  confirmation_ttl_minutes: number;
  weight_urgency: number;
  weight_demand: number;
  weight_fairness: number;
  weight_travel: number;
  weight_quality: number;
  weight_reliability: number;
  split_penalty_k: number;
  logistics_weight_mu: number;
  min_pickup_base_meals: number;
}

interface AuditEntry {
  id: number;
  actor_email: string;
  action: string;
  target_type: string;
  target_id: number | null;
  reason: string;
  created_at: string;
}

function AdminLeafMark({ className = "w-9 h-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 32" fill="none" className={`select-none ${className}`} aria-hidden>
      <path d="M20 29 C12 24 6 15 6 6 C14 7 20 14 20 24 Z" fill="#A8D66D" />
      <path d="M20 29 C28 24 34 15 34 6 C26 7 20 14 20 24 Z" fill="#6F9B47" />
      <path d="M20 29 C18 20 19 10 20 3 C21 10 22 20 20 29 Z" fill="#C5DEA0" fillOpacity="0.85" />
    </svg>
  );
}

function AdminSparkline({ color = "#A8D66D", variant = 0 }: { color?: string; variant?: number }) {
  const paths = [
    "M0 24 C20 22, 34 14, 56 17 C78 20, 92 8, 110 6",
    "M0 23 C22 22, 42 18, 62 12 C80 7, 94 12, 110 8",
    "M0 25 C24 22, 44 16, 68 13 C86 11, 98 6, 110 5",
    "M0 24 C26 23, 46 19, 68 15 C88 12, 98 8, 110 6",
  ];
  const d = paths[variant % paths.length];
  return (
    <svg viewBox="0 0 110 28" fill="none" className="w-full h-9 opacity-90" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id={`a-spark-${variant}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0.01" />
        </linearGradient>
      </defs>
      <path d={`${d} L110 28 L0 28 Z`} fill={`url(#a-spark-${variant})`} />
      <path d={d} stroke={color} strokeWidth="1.6" strokeLinecap="round" fill="none" />
    </svg>
  );
}

function AdminCountdown({ targetIso }: { targetIso: string }) {
  const [label, setLabel] = useState("—");
  useEffect(() => {
    const tick = () => {
      const diff = new Date(targetIso).getTime() - Date.now();
      if (diff <= 0) {
        setLabel("Closing");
        return;
      }
      const m = Math.floor(diff / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      setLabel(`${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [targetIso]);
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[#1D2F22] border border-[#335139] px-2.5 py-1 text-[11px] font-semibold text-[#B8DF94] tabular-nums">
      <Clock className="h-3 w-3" /> {label}
    </span>
  );
}

function StatusPill({ status }: { status: string }) {
  const styles: Record<string, string> = {
    open: "bg-[#1D2F22] text-[#B8DF94] border-[#335139]",
    allocated: "bg-[#312618] text-[#F2C382] border-[#574124]",
    awaiting_confirmation: "bg-[#312618] text-[#F2C382] border-[#574124]",
    confirmed: "bg-[#1F3424] text-[#9BE074] border-[#3B6242]",
    on_the_way: "bg-[#1F3424] text-[#9BE074] border-[#3B6242]",
    arrived: "bg-[#243D29] text-[#A9EA85] border-[#426E4A]",
    collected: "bg-[#1B2E22] text-[#95CE69] border-[#2E4E37]",
    completed: "bg-[#1B2E22] text-[#95CE69] border-[#2E4E37]",
    expired: "bg-[#331E1B] text-[#F29C8A] border-[#59312B]",
    cancelled: "bg-[#1E2521] text-[#98A89E] border-[#2E3A33]",
    no_show: "bg-[#331E1B] text-[#F29C8A] border-[#59312B]",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize shrink-0 ${
        styles[status] || "bg-[#1D2A22] text-[#9DB0A3] border-[#2C3F33]"
      }`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {status.replaceAll("_", " ")}
    </span>
  );
}

const CARD_BASE =
  "rounded-[18px] bg-[var(--bg-card)] border border-[var(--border)] transition-colors duration-200 hover:border-[var(--border-hover)] shadow-[0_10px_30px_rgba(0,0,0,0.22),0_0_0_1px_rgba(168,214,109,0.02)]";

const WEIGHT_FIELDS = [
  ["weight_urgency", "Urgency Weight"],
  ["weight_demand", "Demand Weight"],
  ["weight_fairness", "Fairness Weight"],
  ["weight_travel", "Travel Weight"],
  ["weight_quality", "Quality Weight"],
  ["weight_reliability", "Reliability Weight"],
] as const;

export default function AdminControlCenter() {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const [live, setLive] = useState<AdminLive | null>(null);
  const [cfg, setCfg] = useState<EngineConfig | null>(null);
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [tab, setTab] = useState<"monitor" | "rules" | "audit">("monitor");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    if (!user || user.role !== "admin") return;
    try {
      const [l, c, a] = await Promise.all([
        apiFetch<AdminLive>("/api/v1/admin/live"),
        apiFetch<EngineConfig>("/api/v1/admin/engine-config"),
        apiFetch<AuditEntry[]>("/api/v1/admin/audit-logs"),
      ]);
      setLive(l);
      setCfg(c);
      setLogs(a);
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Failed to load admin console");
    }
  }, [user]);

  useEffect(() => {
    load();
  }, [load]);

  useLiveUpdates(load);

  const handleLogout = () => {
    logout();
    router.push("/admin/login");
  };

  const saveRules = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cfg) return;
    setErr("");
    setMsg("");
    try {
      await apiFetch("/api/v1/admin/engine-config", {
        method: "PUT",
        body: JSON.stringify(cfg),
      });
      setMsg("Engine rules updated live and logged to audit trail.");
      await load();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Save failed");
    }
  };

  const forceAllocate = async (batchId: number) => {
    setErr("");
    try {
      await apiFetch(`/api/v1/admin/batches/${batchId}/force-allocate`, {
        method: "POST",
        body: JSON.stringify({ reason: "Admin triggered early allocation" }),
      });
      setMsg(`Batch #${batchId} allocated early.`);
      await load();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Force allocate failed");
    }
  };

  const togglePause = async (batchId: number) => {
    setErr("");
    try {
      await apiFetch(`/api/v1/admin/batches/${batchId}/toggle-pause`, { method: "POST" });
      await load();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Toggle pause failed");
    }
  };

  const cancelAlloc = async (allocId: number) => {
    setErr("");
    try {
      await apiFetch(`/api/v1/admin/allocations/${allocId}/cancel`, {
        method: "POST",
        body: JSON.stringify({ reason: "Cancelled manually by admin" }),
      });
      setMsg(`Allocation #${allocId} cancelled & meals released.`);
      await load();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Cancel allocation failed");
    }
  };

  const reassignAlloc = async (allocId: number, newTakerId: number) => {
    setErr("");
    try {
      await apiFetch(`/api/v1/admin/allocations/${allocId}/override`, {
        method: "PATCH",
        body: JSON.stringify({
          taker_id: newTakerId,
          reason: "Manual taker reassignment by admin",
        }),
      });
      setMsg(`Allocation #${allocId} reassigned.`);
      await load();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Reassignment failed");
    }
  };

  const markers: MapMarker[] = useMemo(() => {
    if (!live) return [];
    const m: MapMarker[] = [];
    live.batches.forEach((b) => {
      if (b.status === "open") {
        m.push({
          id: `b-${b.id}`,
          lat: b.latitude,
          lng: b.longitude,
          label: b.title,
          sublabel: `OPEN · ${b.requests.length} requests`,
          kind: "open_batch",
        });
      }
    });
    live.providers.forEach((p) =>
      m.push({
        id: `p-${p.id}`,
        lat: p.latitude,
        lng: p.longitude,
        label: p.organization_name,
        sublabel: `Provider (Q: ${p.quality_score})`,
        kind: "provider",
      })
    );
    live.takers.forEach((t) =>
      m.push({
        id: `t-${t.id}`,
        lat: t.latitude,
        lng: t.longitude,
        label: t.organization_name,
        sublabel: `Taker (R: ${t.reliability_score})`,
        kind: "taker",
      })
    );
    return m;
  }, [live]);

  const takerOptions = useMemo(
    () =>
      (live?.takers ?? []).map((t) => ({
        value: String(t.id),
        label: t.organization_name,
      })),
    [live?.takers]
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--bg-primary)] flex items-center justify-center text-sm text-[var(--text-secondary)]">
        Loading Admin Control Center...
      </div>
    );
  }

  if (!user || user.role !== "admin") {
    return (
      <div className="min-h-screen bg-[var(--bg-primary)] flex items-center justify-center p-6">
        <div className="rounded-[20px] bg-[var(--bg-card)] border border-[var(--border)] p-8 max-w-md w-full text-center space-y-4 shadow-2xl">
          <AdminLeafMark className="w-12 h-10 mx-auto" />
          <h1 className="font-display text-2xl font-bold text-[var(--text-primary)]">
            Admin access required
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Sign in with your administrator credentials to manage live operations and engine rules.
          </p>
          <Link href="/admin/login" className="taker-btn-primary w-full">
            Go to Admin Login
          </Link>
        </div>
      </div>
    );
  }

  const navItems: {
    id: "monitor" | "rules" | "audit";
    label: string;
    icon: typeof Activity;
  }[] = [
    { id: "monitor", label: "Live Monitor", icon: Activity },
    { id: "rules", label: "Engine Rules", icon: Sliders },
    { id: "audit", label: "Audit Log", icon: ScrollText },
  ];

  const weightSumPct = cfg
    ? Math.round(
        (cfg.weight_urgency +
          cfg.weight_demand +
          cfg.weight_fairness +
          cfg.weight_travel +
          cfg.weight_quality +
          cfg.weight_reliability) *
          100
      )
    : 0;

  const sidebar = (
    <div className="flex flex-col h-full bg-[var(--bg-sidebar)] text-[var(--text-primary)] border-r border-[var(--border)] relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-16 -left-16 h-56 w-56 rounded-full bg-[#A8D66D]/10 blur-3xl"
      />

      <div className="px-5 pt-5 pb-4 flex flex-col items-center text-center relative z-10 shrink-0">
        <button
          onClick={() => setMobileOpen(false)}
          className="lg:hidden absolute top-4 right-4 p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          aria-label="Close menu"
        >
          <X className="h-5 w-5" />
        </button>
        <Link href="/admin" className="flex flex-col items-center gap-2 group">
          <AdminLeafMark className="w-10 h-8 transition-transform group-hover:scale-105" />
          <span className="font-display text-[20px] font-extrabold tracking-[0.06em] text-[var(--text-primary)] leading-none">
            FAIR-FOOD
          </span>
          <span className="text-[11px] tracking-wide text-[var(--text-muted)]">
            Admin Control Center
          </span>
        </Link>
      </div>

      <nav className="flex-1 overflow-y-auto no-scrollbar px-3 space-y-1 pb-2 relative z-10">
        <p className="px-3.5 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)] pb-1">
          Operations
        </p>
        {navItems.map((item) => {
          const active = tab === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => {
                setTab(item.id);
                setMobileOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-4 h-[40px] rounded-full text-[13px] font-medium transition duration-200 ${
                active
                  ? "bg-gradient-to-r from-[#526B41] to-[#3B4F30] text-[var(--text-primary)] font-semibold border border-[var(--border-hover)] shadow-[0_6px_22px_rgba(168,214,109,0.12)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Icon
                className={`h-[17px] w-[17px] shrink-0 transition-colors ${
                  active ? "text-[var(--primary)]" : "text-[var(--text-muted)]"
                }`}
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-3 space-y-2 relative z-10 shrink-0">
        <div className="rounded-[14px] bg-[var(--bg-card)] border border-[var(--border)] px-3 py-2.5 flex items-center gap-2.5">
          <span className="h-7 w-7 rounded-full bg-[var(--primary)] text-[#080C0B] flex items-center justify-center shrink-0 shadow-[0_0_12px_rgba(168,214,109,0.22)]">
            <ShieldCheck className="h-3.5 w-3.5 stroke-[2.5]" />
          </span>
          <div className="leading-tight min-w-0">
            <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
              System Admin
            </p>
            <p className="text-[10px] text-[var(--text-muted)] truncate">{user.email}</p>
          </div>
        </div>

        <button
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-2 rounded-[12px] border border-[var(--border)] bg-[var(--bg-card)] py-2 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-hover)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] transition"
        >
          <LogOut className="h-3.5 w-3.5" /> Sign out
        </button>
      </div>
    </div>
  );

  const kpiCards = live
    ? [
        {
          label: "Open 10m Windows",
          value: String(live.kpis.open_batches),
          sub: `${live.kpis.total_batches} total batches`,
          icon: Clock,
          color: "#A8D66D",
        },
        {
          label: "Pending Requests",
          value: String(live.kpis.pending_requests),
          sub: `${live.kpis.awaiting_confirmation} awaiting confirm`,
          icon: Activity,
          color: "#E9B96E",
        },
        {
          label: "Utilization",
          value: `${live.kpis.utilization_pct}%`,
          sub: `${live.kpis.total_meals_collected}/${live.kpis.total_meals_listed} collected`,
          icon: BarChart3,
          color: "#A8D66D",
        },
        {
          label: "Fairness Disparity G",
          value: String(live.kpis.fairness_disparity_g),
          sub: `${live.kpis.reported_issues_count} reported issue${
            live.kpis.reported_issues_count === 1 ? "" : "s"
          }`,
          icon: Scale,
          color: "#82B9C5",
        },
      ]
    : [];

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)] flex">
      <aside className="hidden lg:block w-[226px] xl:w-[15.5%] xl:min-w-[220px] xl:max-w-[240px] shrink-0 h-screen sticky top-0">
        {sidebar}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-[244px] h-full shadow-2xl">{sidebar}</div>
          <div
            className="flex-1 bg-black/65 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col bg-[var(--bg-primary)]">
        <header className="lg:hidden px-4 py-3 border-b border-[var(--border)] bg-[var(--bg-sidebar)] flex items-center justify-between">
          <button
            onClick={() => setMobileOpen(true)}
            className="h-9 w-9 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border)] flex items-center justify-center"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5 text-[var(--text-primary)]" />
          </button>
          <span className="font-display font-bold tracking-wide text-[var(--text-primary)]">
            FAIR-FOOD
          </span>
          <button
            onClick={load}
            className="h-9 w-9 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border)] flex items-center justify-center"
            aria-label="Refresh"
          >
            <RefreshCw className="h-4 w-4 text-[var(--text-primary)]" />
          </button>
        </header>

        <div className="flex-1 px-4 sm:px-6 lg:px-7 py-5 w-full max-w-[1600px] mx-auto space-y-5">
          {/* Page Header */}
          <div className="flex flex-wrap items-center justify-between gap-4 py-1">
            <div className="flex items-center gap-4 min-w-0">
              <span className="h-[52px] w-[52px] rounded-full bg-[var(--bg-elevated)] border border-[var(--border)] flex items-center justify-center shrink-0">
                <AdminLeafMark className="w-7 h-6" />
              </span>
              <div className="leading-tight min-w-0 space-y-0.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--primary-soft)]">
                  Admin Control Center
                </p>
                <h1 className="font-display text-[26px] sm:text-[30px] font-bold tracking-[-0.02em] text-[var(--text-primary)] truncate">
                  {tab === "monitor"
                    ? "Live Operations & Allocation"
                    : tab === "rules"
                    ? "Fair Allocation Engine Rules"
                    : "System Audit Log"}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {live && live.kpis.reported_issues_count > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#574124] bg-[#312618] px-3 py-1.5 text-xs font-semibold text-[#F2C382]">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {live.kpis.reported_issues_count} issue
                  {live.kpis.reported_issues_count === 1 ? "" : "s"}
                </span>
              )}
              <button
                onClick={load}
                className="taker-btn-secondary !py-2 !px-3.5 !text-xs"
                title="Refresh live data"
              >
                <RefreshCw className="h-3.5 w-3.5 text-[var(--primary)]" /> Refresh
              </button>
            </div>
          </div>

          {msg && <div className="taker-alert-ok">{msg}</div>}
          {err && <div className="taker-alert-err">{err}</div>}

          {/* Loading State while initial live snapshot settles */}
          {!live && tab === "monitor" && (
            <div className="taker-card-static p-10 text-center text-sm text-[var(--text-secondary)]">
              Loading live operations data...
            </div>
          )}

          {/* Tab 1: Live Monitor */}
          {live && tab === "monitor" && (
            <div className="space-y-5">
              {/* 4 KPI Stat Cards */}
              <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {kpiCards.map((c, idx) => {
                  const Icon = c.icon;
                  return (
                    <div
                      key={c.label}
                      className={`${CARD_BASE} relative overflow-hidden h-[138px] px-4 pt-5 pb-0 flex flex-col justify-between`}
                    >
                      <div className="flex items-start gap-3.5 relative z-10">
                        <span className="h-[56px] w-[56px] rounded-full bg-[var(--bg-elevated)] border border-[var(--border)] flex items-center justify-center shrink-0 text-[var(--primary)]">
                          <Icon className="h-6 w-6 stroke-[1.9]" />
                        </span>
                        <div className="min-w-0 pt-0.5">
                          <p className="font-display text-[32px] font-bold leading-none text-[var(--text-primary)] tabular-nums tracking-[-0.02em]">
                            {c.value}
                          </p>
                          <p className="mt-1.5 text-[13px] font-medium text-[var(--text-primary)] truncate">
                            {c.label}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[var(--text-muted)] truncate">
                            {c.sub}
                          </p>
                        </div>
                      </div>
                      <div className="-mx-4 mt-1">
                        <AdminSparkline color={c.color} variant={idx} />
                      </div>
                    </div>
                  );
                })}
              </section>

              {/* Live Operations Map */}
              <section className="taker-card-static overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-[17px] font-bold text-[var(--text-primary)]">
                    Live Redistribution Network
                  </h2>
                  <div className="flex items-center gap-4 text-[11px] text-[var(--text-secondary)]">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-[var(--warning)]" /> Open Batches
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-[var(--primary)]" /> Providers (
                      {live.providers.length})
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-[var(--info)]" /> Takers (
                      {live.takers.length})
                    </span>
                  </div>
                </div>
                <div className="[&_.leaflet-tile-pane]:[filter:invert(1)_hue-rotate(180deg)_brightness(0.82)_contrast(0.95)_saturate(0.42)] [&_.leaflet-control-zoom_a]:!bg-[#101716] [&_.leaflet-control-zoom_a]:!text-[#E7EBDD] [&_.leaflet-control-zoom_a]:!border-[#29332E] [&_.leaflet-control-attribution]:!bg-[#080C0B]/80 [&_.leaflet-control-attribution]:!text-[#78847B] [&_.leaflet-control-attribution_a]:!text-[#A8D66D]">
                  <LiveMap markers={markers} height={310} />
                </div>
              </section>

              {/* Active & Recent Batches */}
              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                    Batches &amp; Manual Overrides
                  </h2>
                  <span className="text-xs text-[var(--text-muted)]">
                    {live.batches.length} total
                  </span>
                </div>

                {live.batches.length === 0 ? (
                  <div className="taker-card-static p-10 text-center text-sm text-[var(--text-muted)]">
                    No food batches recorded yet.
                  </div>
                ) : (
                  live.batches.map((b) => (
                    <div key={b.id} className="taker-card-static p-5 space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-0.5 min-w-0">
                          <h3 className="font-display text-xl font-bold text-[var(--text-primary)]">
                            #{b.id} · {b.title}
                          </h3>
                          <p className="text-xs text-[var(--text-secondary)]">
                            {b.provider_organization} ·{" "}
                            <span className="text-[var(--primary-soft)] font-medium tabular-nums">
                              {b.remaining_quantity}/{b.total_quantity} meals left
                            </span>{" "}
                            · {b.requests.length} request{b.requests.length === 1 ? "" : "s"}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {b.status === "open" && (
                            <>
                              <AdminCountdown targetIso={b.request_window_ends_at} />
                              <button
                                onClick={() => togglePause(b.id)}
                                className="taker-btn-secondary !py-1.5 !px-3 !text-xs"
                              >
                                {b.auto_allocate_paused ? (
                                  <>
                                    <Play className="h-3.5 w-3.5 text-[var(--primary)]" /> Resume
                                    Auto
                                  </>
                                ) : (
                                  <>
                                    <Pause className="h-3.5 w-3.5 text-[var(--warning)]" /> Pause
                                    Auto
                                  </>
                                )}
                              </button>
                              <button
                                onClick={() => forceAllocate(b.id)}
                                className="taker-btn-primary !py-1.5 !px-3.5 !text-xs"
                              >
                                <Zap className="h-3.5 w-3.5" /> Allocate Now
                              </button>
                            </>
                          )}
                          <StatusPill status={b.status} />
                        </div>
                      </div>

                      {b.allocations.length > 0 && (
                        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                          {b.allocations.map((a) => (
                            <div
                              key={a.id}
                              className="rounded-[14px] border border-[var(--border)] bg-[#0D1412] p-4 space-y-3"
                            >
                              <div className="flex items-start justify-between gap-2 text-sm">
                                <div className="min-w-0">
                                  <span className="font-semibold text-[var(--text-primary)]">
                                    {a.taker_organization}
                                  </span>{" "}
                                  <span className="text-xs text-[var(--text-secondary)] tabular-nums">
                                    ({a.allocated_meals} meals)
                                  </span>
                                  {a.is_manual_override && (
                                    <span className="ml-2 rounded-full bg-[#331E1B] border border-[#59312B] px-2 py-0.5 text-[9.5px] font-mono font-semibold text-[#F29C8A]">
                                      OVERRIDE
                                    </span>
                                  )}
                                </div>
                                <span className="font-mono text-xs text-[var(--primary)] shrink-0 tabular-nums">
                                  {a.priority_score != null
                                    ? `Score ${a.priority_score.toFixed(1)}`
                                    : "Manual"}
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                                <StatusPill status={a.status} />
                                <span className="font-mono text-[var(--text-muted)]">
                                  OTP <span className="text-[var(--text-primary)]">{a.pickup_code}</span>
                                </span>
                                {["awaiting_confirmation", "confirmed"].includes(a.status) && (
                                  <div className="flex items-center gap-2 flex-wrap sm:ml-auto">
                                    <DarkSelect
                                      value={String(a.taker_id)}
                                      onChange={(v) => reassignAlloc(a.id, Number(v))}
                                      options={takerOptions}
                                      size="sm"
                                      className="min-w-[170px]"
                                      aria-label={`Reassign allocation ${a.id}`}
                                    />
                                    <button
                                      onClick={() => cancelAlloc(a.id)}
                                      className="rounded-full border border-[#59312B] bg-[#331E1B] px-3 py-1.5 text-[11px] font-semibold text-[#F29C8A] hover:bg-[#422723] transition"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </section>
            </div>
          )}

          {/* Tab 2: Engine Rules */}
          {cfg && tab === "rules" && (
            <form onSubmit={saveRules} className="taker-card-static p-6 sm:p-7 space-y-6 max-w-4xl">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
                <h2 className="font-display text-xl font-bold text-[var(--text-primary)] flex items-center gap-2.5">
                  <Sliders className="h-5 w-5 text-[var(--primary)]" /> Allocation Parameters
                </h2>
                <span className="rounded-full bg-[#1D2F22] border border-[#335139] px-3 py-1 text-xs font-mono text-[#B8DF94] tabular-nums">
                  Weight Sum: {weightSumPct}%
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                <label className="space-y-1.5 text-[var(--text-secondary)]">
                  <span>Request Window (min)</span>
                  <input
                    type="number"
                    className="taker-input font-mono tabular-nums"
                    value={cfg.request_window_minutes}
                    onChange={(e) =>
                      setCfg({ ...cfg, request_window_minutes: Number(e.target.value) })
                    }
                  />
                </label>
                <label className="space-y-1.5 text-[var(--text-secondary)]">
                  <span>Confirm TTL (min)</span>
                  <input
                    type="number"
                    className="taker-input font-mono tabular-nums"
                    value={cfg.confirmation_ttl_minutes}
                    onChange={(e) =>
                      setCfg({ ...cfg, confirmation_ttl_minutes: Number(e.target.value) })
                    }
                  />
                </label>
                <label className="space-y-1.5 text-[var(--text-secondary)]">
                  <span>Min Pickup Meals</span>
                  <input
                    type="number"
                    className="taker-input font-mono tabular-nums"
                    value={cfg.min_pickup_base_meals}
                    onChange={(e) =>
                      setCfg({ ...cfg, min_pickup_base_meals: Number(e.target.value) })
                    }
                  />
                </label>
                <label className="space-y-1.5 text-[var(--text-secondary)]">
                  <span>Split Penalty (K)</span>
                  <input
                    type="number"
                    step="0.5"
                    className="taker-input font-mono tabular-nums"
                    value={cfg.split_penalty_k}
                    onChange={(e) =>
                      setCfg({ ...cfg, split_penalty_k: Number(e.target.value) })
                    }
                  />
                </label>
                <label className="space-y-1.5 text-[var(--text-secondary)]">
                  <span>Logistics Weight (μ)</span>
                  <input
                    type="number"
                    step="0.1"
                    className="taker-input font-mono tabular-nums"
                    value={cfg.logistics_weight_mu}
                    onChange={(e) =>
                      setCfg({ ...cfg, logistics_weight_mu: Number(e.target.value) })
                    }
                  />
                </label>
              </div>

              <div className="border-t border-[var(--border)] pt-5 space-y-4">
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
                  Priority Scoring Weights (0.00 – 0.60)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {WEIGHT_FIELDS.map(([k, lbl]) => {
                    const pct = Math.round(cfg[k] * 100);
                    return (
                      <div
                        key={k}
                        className="rounded-[14px] bg-[#0D1412] border border-[var(--border)] p-4 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[var(--text-primary)]">{lbl}</span>
                          <span className="font-mono font-semibold text-[var(--primary)] tabular-nums">
                            {pct}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#6F9B47] to-[#A8D66D] transition-all"
                            style={{ width: `${Math.min(100, (cfg[k] / 0.6) * 100)}%` }}
                          />
                        </div>
                        <input
                          type="number"
                          min={0}
                          max={0.6}
                          step={0.05}
                          className="taker-input !h-9 font-mono text-xs tabular-nums"
                          value={cfg[k]}
                          onChange={(e) =>
                            setCfg({
                              ...cfg,
                              [k]: Math.max(0, Math.min(0.6, Number(e.target.value) || 0)),
                            })
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              <button type="submit" className="taker-btn-primary">
                <Save className="h-4 w-4" /> Save Engine Rules Live
              </button>
            </form>
          )}

          {/* Tab 3: Audit Log */}
          {tab === "audit" && (
            <div className="taker-card-static overflow-x-auto no-scrollbar">
              <table className="w-full text-sm">
                <thead className="bg-[#0D1412] border-b border-[var(--border)] text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  <tr>
                    <th className="px-5 py-3.5">Action</th>
                    <th className="px-5 py-3.5">Actor</th>
                    <th className="px-5 py-3.5">Target</th>
                    <th className="px-5 py-3.5">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#29332E]">
                  {logs.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-5 py-10 text-center text-sm text-[var(--text-muted)]"
                      >
                        No audit entries recorded yet.
                      </td>
                    </tr>
                  ) : (
                    logs.map((l) => (
                      <tr key={l.id} className="hover:bg-[#202A25]/60 transition">
                        <td className="px-5 py-3 font-mono text-xs font-semibold text-[var(--primary)]">
                          {l.action}
                        </td>
                        <td className="px-5 py-3 text-xs text-[var(--text-primary)]">
                          {l.actor_email}
                        </td>
                        <td className="px-5 py-3 font-mono text-xs text-[var(--text-secondary)]">
                          {l.target_type} #{l.target_id ?? "-"}
                        </td>
                        <td className="px-5 py-3 text-xs text-[var(--text-muted)]">{l.reason}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
