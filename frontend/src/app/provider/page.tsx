"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  BarChart3,
  Bell,
  Box,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Heart,
  Leaf,
  Plus,
  Truck,
  Users,
  Utensils,
  Zap,
} from "lucide-react";
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from "recharts";
import { apiFetch } from "@/lib/api";
import { useLiveUpdates } from "@/lib/useLiveUpdates";
import {
  BatchStatusPill,
  MiniSparkline,
  ProviderLeafMark,
  formatFriendlyDate,
  resolveMediaUrl,
} from "@/components/provider/ProviderHelpers";

interface DashboardData {
  organization_name: string;
  kpis: {
    total_meals_donated: number;
    total_batches: number;
    successful_pickups: number;
    active_batches: number;
    organizations_reached: number;
    pickup_completion_rate: number;
  };
  active_batches: {
    id: number;
    title: string;
    category: string;
    dietary_type: string;
    total_quantity: number;
    request_count: number;
    status: string;
    photo_url: string | null;
    request_window_ends_at: string;
    allocations: { eta_minutes: number; taker_name: string }[];
  }[];
  recent_activity: {
    id: number;
    event_type: string;
    title: string;
    description: string;
    created_at: string;
  }[];
  monthly_trend: { month: string; meals: number }[];
}

function LiveRemaining({ endsAt }: { endsAt: string }) {
  const [label, setLabel] = useState("—");
  const [pct, setPct] = useState(55);

  useEffect(() => {
    const tick = () => {
      const diff = new Date(endsAt).getTime() - Date.now();
      if (diff <= 0) {
        setLabel("Closing...");
        setPct(100);
        return;
      }
      const m = Math.floor(diff / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      setLabel(`${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")} left`);
      setPct(Math.max(5, Math.min(100, 100 - (diff / (10 * 60 * 1000)) * 100)));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [endsAt]);

  return (
    <div className="space-y-1.5 w-full">
      <div className="h-1.5 w-full rounded-full bg-[#0D1412] overflow-hidden">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#6F9B47] to-[#A8D66D] transition-all duration-700"
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--primary-soft)] tabular-nums">
        <Clock className="h-3 w-3 text-[var(--primary)]" /> {label}
      </span>
    </div>
  );
}

const CARD_BASE =
  "rounded-[18px] bg-[var(--bg-card)] border border-[var(--border)] transition-colors duration-200 hover:border-[var(--border-hover)] shadow-[0_10px_30px_rgba(0,0,0,0.22),0_0_0_1px_rgba(168,214,109,0.02)]";

export default function ProviderDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<DashboardData>("/api/v1/provider/dashboard");
      setData(res);
    } catch {
      // handled gracefully
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useLiveUpdates(load);

  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Good morning," : hour < 17 ? "Good afternoon," : "Good evening,";
  const orgName = data?.organization_name || "Partner";
  const mealsTotal = data?.kpis.total_meals_donated ?? 0;
  const wasteTons = ((mealsTotal * 0.42) / 1000).toFixed(2);
  const completion = data?.kpis.pickup_completion_rate ?? 0;

  const trendData =
    data?.monthly_trend && data.monthly_trend.length > 0
      ? data.monthly_trend
      : [
          { month: "W1", meals: 0 },
          { month: "W2", meals: 0 },
          { month: "W3", meals: 0 },
          { month: "Now", meals: mealsTotal },
        ];

  const kpiCards = [
    {
      label: "Meals Donated",
      value: mealsTotal.toLocaleString(),
      sub: `${wasteTons} t waste diverted`,
      icon: Utensils,
      variant: 0,
    },
    {
      label: "Total Batches",
      value: String(data?.kpis.total_batches ?? 0),
      sub: `${data?.kpis.active_batches ?? 0} active now`,
      icon: Box,
      variant: 1,
    },
    {
      label: "Successful Pickups",
      value: String(data?.kpis.successful_pickups ?? 0),
      sub: `${completion}% completion rate`,
      icon: CheckCircle2,
      variant: 2,
    },
    {
      label: "Partners Reached",
      value: String(data?.kpis.organizations_reached ?? 0),
      sub: "Verified NGOs",
      icon: Leaf,
      variant: 3,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Top Welcome Header */}
      <header className="flex items-center justify-between gap-4 py-1.5">
        <div className="flex items-center gap-4 min-w-0">
          <span className="h-[52px] w-[52px] rounded-full bg-[var(--bg-elevated)] border border-[var(--border)] flex items-center justify-center shrink-0">
            <ProviderLeafMark className="w-7 h-6" />
          </span>
          <div className="leading-tight min-w-0 space-y-0.5">
            <p className="text-[12.5px] text-[var(--text-secondary)]">{greeting}</p>
            <h1 className="font-display text-[28px] sm:text-[30px] font-bold text-[var(--text-primary)] tracking-[-0.02em] leading-[1.12] truncate">
              {orgName}
            </h1>
            <p className="text-[12.5px] text-[var(--text-muted)] flex items-center gap-1.5 pt-0.5">
              Good food deserves a fair destination
              <Leaf className="h-3.5 w-3.5 text-[var(--primary)]" />
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3.5 shrink-0">
          <Link
            href="/provider/notifications"
            className="relative h-11 w-11 rounded-full hover:bg-[var(--bg-elevated)] flex items-center justify-center transition"
            aria-label="Notifications"
          >
            <Bell className="h-5 w-5 text-[var(--text-primary)]" />
          </Link>
          <Link href="/provider/profile" className="flex items-center gap-2 group">
            <span className="h-11 w-11 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-hover)] text-[var(--primary-soft)] font-display font-bold text-[15px] flex items-center justify-center group-hover:border-[var(--primary)] transition">
              {orgName.charAt(0).toUpperCase()}
            </span>
            <ChevronDown className="h-4 w-4 text-[var(--text-secondary)]" />
          </Link>
        </div>
      </header>

      {/* Hero Motivational Banner */}
      <section className="relative rounded-[20px] border border-[var(--border)] bg-[var(--bg-card)] overflow-hidden min-h-[186px] sm:min-h-[192px] flex items-center shadow-[0_14px_40px_rgba(0,0,0,0.28)] hover:border-[var(--border-hover)] transition-colors">
        <img
          src="/images/provider-hero-banner.jpg"
          alt="Fresh surplus catering spread ready to share"
          className="absolute inset-0 h-full w-full object-cover object-[78%_48%] brightness-105 saturate-105"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(92deg, rgba(16,23,22,0.95) 0%, rgba(23,36,26,0.84) 36%, rgba(27,46,31,0.38) 62%, rgba(8,12,11,0.06) 100%)",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 left-1/4 h-48 w-80 rounded-full bg-[#A8D66D]/15 blur-3xl"
        />

        <div className="relative z-10 px-7 sm:px-9 py-7 max-w-2xl space-y-2.5">
          <div className="flex items-center gap-3">
            <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--primary-soft)]">
              Zero surplus waste · Fair distribution
            </span>
            <span className="hidden sm:block h-px w-14 bg-[#A8D66D]/45" />
          </div>
          <h2 className="font-display text-[34px] sm:text-[38px] lg:text-[40px] font-bold tracking-[-0.025em] leading-[1.06] text-[var(--text-primary)] drop-shadow-[0_2px_12px_rgba(0,0,0,0.28)]">
            Sharing every <span className="text-[var(--primary)]">meal</span> fairly
          </h2>
          <p className="text-[14.5px] text-[var(--text-secondary)] flex items-center gap-1.5 pt-0.5">
            Let&apos;s make today&apos;s surplus count for local communities.
            <Heart className="h-3.5 w-3.5 text-[var(--accent-coral)]" />
          </p>
        </div>
      </section>

      {/* 4-Column Statistics Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpiCards.map((c) => {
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
                <MiniSparkline color="#A8D66D" variant={c.variant} />
              </div>
            </div>
          );
        })}
      </section>

      {/* Main 60:40 Asymmetric Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-[1.5fr_1fr] gap-4 items-stretch">
        {/* Left Column: Active Batches */}
        <div className={`${CARD_BASE} p-6 flex flex-col gap-5`}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-[19px] font-bold text-[var(--text-primary)] flex items-center gap-2.5">
              <span className="h-8 w-8 rounded-full bg-[var(--bg-elevated)] border border-[var(--border)] flex items-center justify-center text-[var(--primary)]">
                <Activity className="h-4 w-4" />
              </span>
              Active Batches
            </h2>
            <Link
              href="/provider/batches"
              className="text-xs font-semibold text-[var(--primary)] hover:underline inline-flex items-center gap-1 shrink-0"
            >
              View All <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="flex-1 flex flex-col justify-center gap-3">
            {(data?.active_batches ?? []).length === 0 ? (
              <div className="flex flex-col sm:flex-row items-center justify-center gap-6 py-8 px-4 rounded-[14px] bg-[#0D1412] border border-dashed border-[var(--border)]">
                <img
                  src="/images/provider-empty-batches.jpg"
                  alt="No active batches"
                  className="w-32 h-32 object-cover rounded-xl shrink-0"
                  style={{
                    WebkitMaskImage:
                      "radial-gradient(ellipse 90% 90% at 50% 50%, black 65%, transparent 100%)",
                  }}
                />
                <div className="text-center sm:text-left space-y-2 max-w-xs">
                  <p className="font-display text-lg font-bold text-[var(--text-primary)]">
                    No active batches right now
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    Publish surplus food to open a fixed 10-minute request window for verified NGOs.
                  </p>
                  <div className="pt-1">
                    <Link href="/provider/post" className="taker-btn-primary !py-2 !px-4 !text-xs">
                      <Plus className="h-3.5 w-3.5" /> List Surplus Food
                    </Link>
                  </div>
                </div>
              </div>
            ) : (
              data?.active_batches.map((b) => (
                <Link
                  key={b.id}
                  href="/provider/batches"
                  className="flex flex-col sm:flex-row sm:items-center gap-4 rounded-[14px] border border-[var(--border)] bg-[#0D1412] p-3.5 hover:border-[var(--border-hover)] transition group"
                >
                  <img
                    src={resolveMediaUrl(b.photo_url, b.category)}
                    alt={b.title}
                    className="h-20 w-full sm:w-28 rounded-xl object-cover shrink-0 border border-[var(--border)]"
                  />
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-display text-[16px] font-bold text-[var(--text-primary)] truncate">
                        {b.title}
                      </h3>
                      <BatchStatusPill status={b.status} />
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] capitalize">
                      {b.total_quantity} meals · {b.dietary_type.replace("_", " ")} ·{" "}
                      {b.category.replace("_", " ")}
                    </p>
                    {b.status === "open" ? (
                      <div className="flex flex-wrap items-center gap-4 pt-0.5">
                        <div className="flex-1 min-w-[140px]">
                          <LiveRemaining endsAt={b.request_window_ends_at} />
                        </div>
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)] shrink-0">
                          <Users className="h-3.5 w-3.5 text-[var(--primary)]" />
                          {b.request_count} request{b.request_count === 1 ? "" : "s"}
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)] pt-0.5">
                        <span className="truncate">
                          {b.allocations?.[0]
                            ? `Assigned: ${b.allocations[0].taker_name} · ETA ~${Math.round(
                                b.allocations[0].eta_minutes
                              )}m`
                            : "Pickup assignment ready"}
                        </span>
                        <span className="h-7 w-7 rounded-full bg-[var(--bg-elevated)] border border-[var(--border)] flex items-center justify-center group-hover:bg-[var(--primary)] group-hover:text-[#080C0B] transition shrink-0">
                          <ArrowRight className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    )}
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>

        {/* Right Column: Post Surplus CTA + Pickups Shortcut */}
        <div className="flex flex-col gap-4">
          <div className={`${CARD_BASE} p-6 flex items-center justify-between gap-4 relative overflow-hidden`}>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-[#A8D66D]/10 blur-2xl"
            />
            <div className="space-y-2.5 flex-1 min-w-0 relative z-10">
              <div className="flex items-center gap-2">
                <span className="h-8 w-8 rounded-full bg-[var(--bg-elevated)] border border-[var(--border)] flex items-center justify-center text-[var(--primary)] shrink-0">
                  <Plus className="h-4 w-4" />
                </span>
                <h2 className="font-display text-[18px] font-bold text-[var(--text-primary)] truncate">
                  Have surplus today?
                </h2>
              </div>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                List fresh food batches in seconds and let FAIR-FOOD route them equitably.
              </p>
              <Link href="/provider/post" className="taker-btn-primary !py-2 !px-4 !text-xs mt-1">
                List Surplus Food <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <img
              src="/images/provider-post-cta.jpg"
              alt="Post food batch"
              className="hidden sm:block w-28 h-28 object-cover rounded-xl shrink-0"
              style={{
                WebkitMaskImage:
                  "radial-gradient(ellipse 88% 88% at 50% 50%, black 65%, transparent 100%)",
              }}
            />
          </div>

          <div className={`${CARD_BASE} p-6 flex-1 flex flex-col gap-4`}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-[18px] font-bold text-[var(--text-primary)] flex items-center gap-2">
                <Truck className="h-4 w-4 text-[var(--primary)]" />
                Allocations &amp; Pickups
              </h2>
              <Link
                href="/provider/pickups"
                className="text-xs font-semibold text-[var(--primary)] hover:underline inline-flex items-center gap-1 shrink-0"
              >
                View All <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="flex items-center gap-4 flex-1">
              <img
                src="/images/provider-pickups-card.jpg"
                alt="Pickup handover parcel"
                className="w-24 h-24 object-cover rounded-xl shrink-0"
                style={{
                  WebkitMaskImage:
                    "radial-gradient(ellipse 88% 88% at 50% 50%, black 65%, transparent 100%)",
                }}
              />
              <div className="space-y-1.5 min-w-0">
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  {data?.kpis.successful_pickups ?? 0} verified handover
                  {(data?.kpis.successful_pickups ?? 0) === 1 ? "" : "s"}
                </p>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Verify each arriving NGO with their 4-digit OTP and issue a digital receipt.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Bottom 60:40 Row: Your Impact (Wide Chart) + Recent Activity */}
      <section className="grid grid-cols-1 lg:grid-cols-[1.5fr_1fr] gap-4 items-stretch">
        <div className={`${CARD_BASE} p-6 flex flex-col sm:flex-row items-stretch justify-between gap-6`}>
          <div className="flex flex-col justify-between gap-4 sm:min-w-[270px]">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-[18px] font-bold text-[var(--text-primary)] flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[var(--primary)]" />
                Your Impact
              </h2>
              <Link
                href="/provider/analytics"
                className="text-[11px] font-semibold text-[var(--primary)] hover:underline"
              >
                Full Report →
              </Link>
            </div>
            <div className="grid grid-cols-3 divide-x divide-[#29332E]">
              <div className="pr-4">
                <p className="font-display text-[22px] font-bold text-[var(--text-primary)] tabular-nums">
                  {wasteTons} t
                </p>
                <p className="text-[10.5px] text-[var(--text-muted)] mt-0.5">Waste Diverted</p>
              </div>
              <div className="px-4">
                <p className="font-display text-[22px] font-bold text-[var(--text-primary)] tabular-nums">
                  {mealsTotal.toLocaleString()}
                </p>
                <p className="text-[10.5px] text-[var(--text-muted)] mt-0.5">Meals Shared</p>
              </div>
              <div className="pl-4">
                <p className="font-display text-[22px] font-bold text-[var(--primary)] tabular-nums">
                  {completion}%
                </p>
                <p className="text-[10.5px] text-[var(--text-muted)] mt-0.5">Completion</p>
              </div>
            </div>
          </div>

          <div className="flex-1 min-h-[120px] h-32">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="providerImpactGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#A8D66D" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#A8D66D" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 10, fill: "#78847B" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 12,
                    borderColor: "#455B43",
                    background: "#101716",
                    color: "#E7EBDD",
                    fontSize: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="meals"
                  stroke="#A8D66D"
                  strokeWidth={2.2}
                  fill="url(#providerImpactGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className={`${CARD_BASE} p-6 space-y-4`}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-[18px] font-bold text-[var(--text-primary)] flex items-center gap-2">
              <Zap className="h-4 w-4 text-[var(--primary)]" />
              Recent Activity
            </h2>
            <Link
              href="/provider/batches"
              className="text-xs font-semibold text-[var(--primary)] hover:underline inline-flex items-center gap-1"
            >
              View All <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {(data?.recent_activity ?? []).length === 0 ? (
            <div className="flex items-center gap-3 text-xs text-[var(--text-secondary)]">
              <span className="h-8 w-8 rounded-full bg-[var(--primary)] text-[#080C0B] flex items-center justify-center shrink-0">
                <Check className="h-4 w-4 stroke-[2.8]" />
              </span>
              <div>
                <p className="font-semibold text-[var(--text-primary)]">Welcome to FAIR-FOOD!</p>
                <p className="text-[var(--text-muted)]">Your partner account is ready to donate.</p>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {data?.recent_activity.slice(0, 3).map((ev) => (
                <div key={ev.id} className="flex items-start gap-3">
                  <span
                    className={`mt-1.5 h-2 w-2 rounded-full shrink-0 ${
                      ev.event_type === "allocated"
                        ? "bg-[var(--warning)]"
                        : "bg-[var(--primary)]"
                    }`}
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                      {ev.title}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)] truncate">
                      {ev.description}
                    </p>
                  </div>
                  <span className="text-[10.5px] text-[var(--text-muted)] shrink-0">
                    {formatFriendlyDate(ev.created_at)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
