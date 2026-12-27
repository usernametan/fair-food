"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Bell,
  Box,
  Calendar,
  Check,
  ChevronDown,
  ClipboardList,
  Clock,
  Heart,
  Leaf,
  MapPin,
  Search,
  Truck,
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
  ServerCountdown,
  TakerLeafMark,
  TakerSparkline,
  TakerStatusPill,
  resolveFoodImage,
} from "@/components/taker/TakerHelpers";

interface TakerDash {
  organization_name: string;
  kpis: {
    total_meals_collected: number;
    active_requests: number;
    upcoming_pickups: number;
    successful_collections: number;
    unread_notifications: number;
  };
  nearby_batches: {
    id: number;
    title: string;
    provider_name: string;
    category: string;
    dietary_type: string;
    remaining_quantity: number;
    distance_km: number;
    eta_minutes: number;
    photo_url: string | null;
    request_window_ends_at: string;
    my_request: { status: string } | null;
  }[];
  upcoming_pickups: {
    id: number;
    batch_title: string;
    provider_name: string;
    allocated_meals: number;
    status: string;
    pickup_end: string;
    confirm_expires_at: string;
  }[];
  active_requests: {
    id: number;
    batch_id: number;
    batch_title: string;
    batch_photo_url: string | null;
    provider_name: string;
    requested_meals: number;
    status: string;
    request_window_ends_at: string;
  }[];
  recent_activity: {
    id: number;
    title: string;
    body: string;
    created_at: string;
  }[];
}

interface InsightsMini {
  providers_collected_from: number;
  monthly_trend: { month: string; meals: number }[];
}

const FILTER_PILLS = [
  ["all", "All"],
  ["veg", "Veg"],
  ["non_veg", "Non-Veg"],
  ["cooked_meals", "Cooked Meals"],
  ["bakery", "Bakery"],
  ["produce", "Produce"],
] as const;

const CARD_BASE =
  "rounded-[18px] bg-[var(--bg-card)] border border-[var(--border)] transition-colors duration-200 hover:border-[var(--border-hover)] shadow-[0_10px_30px_rgba(0,0,0,0.22),0_0_0_1px_rgba(168,214,109,0.02)]";

export default function TakerDashboardPage() {
  const [data, setData] = useState<TakerDash | null>(null);
  const [insights, setInsights] = useState<InsightsMini | null>(null);
  const [pill, setPill] = useState("all");
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    try {
      const [d, i] = await Promise.all([
        apiFetch<TakerDash>("/api/v1/taker/dashboard"),
        apiFetch<InsightsMini>("/api/v1/taker/insights"),
      ]);
      setData(d);
      setInsights(i);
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
  const orgName = data?.organization_name || "Organization";
  const mealsTotal = data?.kpis.total_meals_collected ?? 0;
  const wasteTons = ((mealsTotal * 0.42) / 1000).toFixed(2);
  const nextPickup = data?.upcoming_pickups?.[0];

  const filteredFood = (data?.nearby_batches ?? []).filter((b) => {
    if (pill === "veg" && b.dietary_type !== "veg") return false;
    if (pill === "non_veg" && b.dietary_type !== "non_veg") return false;
    if (["cooked_meals", "bakery", "produce"].includes(pill) && b.category !== pill) return false;
    if (
      search.trim() &&
      !`${b.title} ${b.provider_name}`.toLowerCase().includes(search.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const trendData =
    insights?.monthly_trend && insights.monthly_trend.length > 0
      ? insights.monthly_trend
      : [
          { month: "W1", meals: 0 },
          { month: "W2", meals: 0 },
          { month: "W3", meals: 0 },
          { month: "Now", meals: mealsTotal },
        ];

  return (
    <div className="space-y-5">
      {/* Top Welcome Header */}
      <header className="flex items-center justify-between gap-4 py-1.5">
        <div className="flex items-center gap-4 min-w-0">
          <span className="h-[52px] w-[52px] rounded-full bg-[var(--bg-elevated)] border border-[var(--border)] flex items-center justify-center shrink-0">
            <TakerLeafMark className="w-7 h-6" />
          </span>
          <div className="leading-tight min-w-0 space-y-0.5">
            <p className="text-[12.5px] text-[var(--text-secondary)]">{greeting}</p>
            <h1 className="font-display text-[28px] sm:text-[30px] font-bold text-[var(--text-primary)] tracking-[-0.02em] leading-[1.12] truncate">
              {orgName}
            </h1>
            <p className="text-[12.5px] text-[var(--text-muted)] flex items-center gap-1.5 pt-0.5">
              Together we can make an impact
              <Leaf className="h-3.5 w-3.5 text-[var(--primary)]" />
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3.5 shrink-0">
          <Link
            href="/taker/notifications"
            className="relative h-11 w-11 rounded-full hover:bg-[var(--bg-elevated)] flex items-center justify-center transition"
            aria-label="Notifications"
          >
            <Bell className="h-5 w-5 text-[var(--text-primary)]" />
            {(data?.kpis.unread_notifications ?? 0) > 0 && (
              <span className="absolute top-2.5 right-2.5 h-2 w-2 rounded-full bg-[var(--danger)] ring-2 ring-[var(--bg-primary)]" />
            )}
          </Link>
          <Link href="/taker/profile" className="flex items-center gap-2 group">
            <span className="h-11 w-11 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-hover)] text-[var(--primary-soft)] font-display font-bold text-[15px] flex items-center justify-center group-hover:border-[var(--primary)] transition">
              {orgName.charAt(0).toUpperCase()}
            </span>
            <ChevronDown className="h-4 w-4 text-[var(--text-secondary)]" />
          </Link>
        </div>
      </header>

      {/* Hero Motivational Banner (180–195px, 36–40px heading) */}
      <section className="relative rounded-[20px] border border-[var(--border)] bg-[var(--bg-card)] overflow-hidden min-h-[186px] sm:min-h-[192px] flex items-center shadow-[0_14px_40px_rgba(0,0,0,0.28)] hover:border-[var(--border-hover)] transition-colors">
        <img
          src="/images/taker-hero-bowl.jpg"
          alt="Fresh surplus vegetable and grain bowl"
          className="absolute inset-0 h-full w-full object-cover object-[80%_50%] brightness-110 saturate-110"
        />
        {/* Smooth dark horizontal gradient overlay */}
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
              Reduce food waste · Feed more lives
            </span>
            <span className="hidden sm:block h-px w-14 bg-[#A8D66D]/45" />
          </div>
          <h2 className="font-display text-[34px] sm:text-[38px] lg:text-[40px] font-bold tracking-[-0.025em] leading-[1.06] text-[var(--text-primary)] drop-shadow-[0_2px_12px_rgba(0,0,0,0.28)]">
            Making every{" "}
            <span className="text-[var(--primary)]">meal</span> count
          </h2>
          <p className="text-[14.5px] text-[var(--text-secondary)] flex items-center gap-1.5 pt-0.5">
            Your efforts are helping build a hunger-free community.
            <Heart className="h-3.5 w-3.5 text-[var(--accent-coral)]" />
          </p>
        </div>
      </section>

      {/* 4-Column Statistics Cards (135–145px tall, 60–68px icon chips, 30–34px values) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          {
            label: "Meals Collected",
            value: mealsTotal.toLocaleString(),
            sub: mealsTotal > 0 ? "Verified handovers" : "Awaiting first pickup",
            icon: Utensils,
            variant: 0,
            isCalendar: false,
          },
          {
            label: "Successful Collections",
            value: String(data?.kpis.successful_collections ?? 0),
            sub: `${data?.kpis.active_requests ?? 0} active request(s)`,
            icon: Check,
            variant: 1,
            isCalendar: false,
          },
          {
            label: "Upcoming Pickups",
            value: String(data?.kpis.upcoming_pickups ?? 0),
            sub: nextPickup
              ? `Next: ${new Date(nextPickup.pickup_end).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`
              : "Next: N/A",
            icon: Truck,
            variant: 2,
            isCalendar: true,
          },
          {
            label: "Food Waste Diverted",
            value: `${wasteTons} t`,
            sub: `${Math.round(mealsTotal * 0.42)} kg rescued`,
            icon: Leaf,
            variant: 3,
            isCalendar: false,
          },
        ].map(({ label, value, sub, icon: Icon, variant, isCalendar }) => (
          <div
            key={label}
            className={`${CARD_BASE} min-h-[140px] overflow-hidden flex flex-col justify-between bg-gradient-to-b from-[#1B2320] to-[var(--bg-card)]`}
          >
            <div className="px-5 pt-5 pb-1 flex items-center gap-4">
              <span className="h-[62px] w-[62px] rounded-full bg-[var(--bg-elevated)] border border-[var(--border-hover)] flex items-center justify-center shrink-0 shadow-[0_0_20px_rgba(168,214,109,0.08)]">
                <Icon className="h-6 w-6 text-[var(--primary)]" />
              </span>
              <div className="min-w-0 leading-tight space-y-0.5">
                <p className="font-display text-[32px] font-bold text-[var(--text-primary)] tracking-tight leading-none tabular-nums">
                  {value}
                </p>
                <p className="text-[12.5px] font-medium text-[var(--text-secondary)] pt-1">
                  {label}
                </p>
                <p className="text-[11px] text-[var(--text-muted)] inline-flex items-center gap-1 pt-0.5">
                  {isCalendar && <Calendar className="h-3 w-3 shrink-0" />}
                  <span className="truncate">{sub}</span>
                </p>
              </div>
            </div>
            <TakerSparkline color="#A8D66D" variant={variant} />
          </div>
        ))}
      </section>

      {/* Main Dashboard Grid (~60:40 ratio via 1.5fr / 1fr) */}
      <section className="grid grid-cols-1 lg:grid-cols-[1.5fr_1fr] gap-4 items-start">
        {/* LEFT COLUMN (60%) */}
        <div className="space-y-4 min-w-0">
          {/* Available Surplus Food Near You */}
          <div className={`${CARD_BASE} p-6 space-y-4 relative overflow-hidden`}>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-16 left-1/3 h-40 w-96 rounded-full bg-[#A8D66D]/8 blur-3xl"
            />
            <div className="flex items-center justify-between gap-3 relative z-10">
              <h2 className="font-display text-[18px] font-bold text-[var(--text-primary)] flex items-center gap-2.5 min-w-0">
                <Box className="h-5 w-5 text-[var(--primary)] shrink-0" />
                <span className="truncate">Available Surplus Food Near You</span>
              </h2>
              <Link
                href="/taker/explore"
                className="text-[12.5px] font-semibold text-[var(--primary)] hover:text-[var(--primary-soft)] inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition"
              >
                View All <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {/* Category Filters + Search */}
            <div className="flex flex-wrap xl:flex-nowrap items-center justify-between gap-2.5 relative z-10">
              <div className="flex flex-wrap gap-1.5 min-w-0">
                {FILTER_PILLS.map(([k, lbl]) => (
                  <button
                    key={k}
                    onClick={() => setPill(k)}
                    className={`px-3 py-1.5 rounded-full text-[11.5px] font-semibold transition border whitespace-nowrap ${
                      pill === k
                        ? "bg-[var(--primary)] text-[#080C0B] border-[var(--primary)] shadow-[0_4px_14px_rgba(168,214,109,0.2)]"
                        : "bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border)] hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              <div className="relative w-full sm:w-40 shrink-0">
                <Search className="h-3.5 w-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  className="w-full h-8 rounded-full border border-[var(--border)] bg-[#080C0B]/70 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--border-hover)]"
                  placeholder="Search food..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>

            {/* Empty State (larger illustration, horizontal layout, vertically centered) OR Live Batch Cards */}
            {filteredFood.length === 0 ? (
              <div className="min-h-[214px] flex flex-col sm:flex-row items-center justify-center gap-8 px-4 py-4 relative z-10">
                <img
                  src="/images/taker-empty-box.jpg"
                  alt="Empty surplus box"
                  className="h-44 w-44 object-contain rounded-2xl mix-blend-lighten shrink-0"
                />
                <div className="text-center sm:text-left space-y-1.5">
                  <p className="font-display text-[20px] font-bold text-[var(--text-primary)]">
                    No matching live batches right now.
                  </p>
                  <p className="text-[13.5px] text-[var(--text-muted)]">
                    Check back soon for fresh surplus food!
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5 relative z-10">
                {filteredFood.slice(0, 3).map((b) => (
                  <Link
                    key={b.id}
                    href={`/taker/batches/${b.id}`}
                    className="rounded-[16px] bg-[var(--bg-sidebar)] border border-[var(--border)] overflow-hidden hover:-translate-y-0.5 hover:border-[var(--border-hover)] transition flex flex-col"
                  >
                    <div className="aspect-[16/10] relative overflow-hidden bg-[var(--bg-elevated)]">
                      <img
                        src={resolveFoodImage(b.photo_url, b.category)}
                        alt={b.title}
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute top-2 left-2 rounded-full bg-[#080C0B]/90 border border-[var(--border-hover)] px-2 py-0.5 text-[10px] font-bold text-[var(--primary-soft)]">
                        {b.dietary_type === "veg"
                          ? "Veg"
                          : b.dietary_type === "mixed"
                          ? "Mixed"
                          : "Non-Veg"}
                      </span>
                      <div className="absolute top-2 right-2">
                        <ServerCountdown targetIso={b.request_window_ends_at} />
                      </div>
                    </div>
                    <div className="p-3.5 space-y-2 flex-1 flex flex-col justify-between">
                      <div>
                        <h3 className="font-display text-[15px] font-bold text-[var(--text-primary)] truncate">
                          {b.title}
                        </h3>
                        <p className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1 truncate mt-0.5">
                          <MapPin className="h-3 w-3 text-[var(--primary)] shrink-0" />
                          {b.provider_name} · {b.distance_km} km
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)] mt-1.5 flex items-center gap-2">
                          <span className="font-semibold text-[var(--text-secondary)]">
                            {b.remaining_quantity} meals
                          </span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-0.5">
                            <Clock className="h-3 w-3" /> ~{Math.round(b.eta_minutes)}m
                          </span>
                        </p>
                      </div>
                      <span
                        className={`mt-1 w-full h-9 rounded-full inline-flex items-center justify-center gap-1 text-xs font-semibold transition ${
                          b.my_request
                            ? "bg-[var(--bg-elevated)] border border-[var(--border-hover)] text-[var(--primary-soft)]"
                            : "bg-[var(--primary)] text-[#080C0B] hover:bg-[var(--primary-hover)]"
                        }`}
                      >
                        {b.my_request ? (
                          "Requested"
                        ) : (
                          <>
                            Request Food <ArrowRight className="h-3 w-3" />
                          </>
                        )}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Your Impact (wide horizontal composition: 3 stats left, chart right, message end) */}
          <div className={`${CARD_BASE} px-6 py-5 grid grid-cols-1 md:grid-cols-12 gap-5 items-center`}>
            <div className="md:col-span-6 space-y-3">
              <h2 className="font-display text-[18px] font-bold text-[var(--text-primary)] flex items-center gap-2">
                <BarChart3 className="h-5 w-5 text-[var(--primary)]" /> Your Impact
              </h2>
              <div className="grid grid-cols-3 gap-3 divide-x divide-[var(--border)]">
                <div>
                  <p className="font-display text-[26px] font-bold text-[var(--text-primary)] leading-none tabular-nums whitespace-nowrap">
                    {wasteTons} t
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)] mt-1.5">
                    Food Waste Diverted
                  </p>
                </div>
                <div className="pl-3.5">
                  <p className="font-display text-[26px] font-bold text-[var(--text-primary)] leading-none tabular-nums">
                    {mealsTotal.toLocaleString()}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)] mt-1.5">
                    Meals Supported
                  </p>
                </div>
                <div className="pl-3.5">
                  <p className="font-display text-[26px] font-bold text-[var(--text-primary)] leading-none tabular-nums">
                    {mealsTotal > 0 ? `${mealsTotal}+` : "0+"}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)] mt-1.5">
                    Lives Impacted
                  </p>
                </div>
              </div>
            </div>

            <div className="md:col-span-4 h-[112px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData}>
                  <defs>
                    <linearGradient id="impact-area" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#A8D66D" stopOpacity="0.3" />
                      <stop offset="100%" stopColor="#A8D66D" stopOpacity="0.0" />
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
                      borderRadius: 10,
                      borderColor: "#455B43",
                      background: "#101716",
                      color: "#E7EBDD",
                      fontSize: 11,
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="meals"
                    stroke="#A8D66D"
                    strokeWidth={2}
                    fill="url(#impact-area)"
                    dot={{ r: 3.5, fill: "#C5DEA0", stroke: "#101716", strokeWidth: 1.5 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            <div className="md:col-span-2 text-center md:text-right border-t md:border-t-0 md:border-l border-[var(--border)] pt-3 md:pt-0 md:pl-4">
              <p className="text-[11.5px] font-medium leading-snug text-[var(--text-secondary)]">
                Together for a greener tomorrow
              </p>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN (40%) */}
        <div className="space-y-4 min-w-0">
          {/* My Requests */}
          <div className={`${CARD_BASE} p-6 space-y-3.5`}>
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-[18px] font-bold text-[var(--text-primary)] flex items-center gap-2 whitespace-nowrap">
                <ClipboardList className="h-[18px] w-[18px] text-[var(--primary)] shrink-0" />
                My Requests
              </h2>
              <Link
                href="/taker/requests"
                className="text-[12.5px] font-semibold text-[var(--primary)] hover:text-[var(--primary-soft)] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                View All <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {(data?.active_requests ?? []).length === 0 ? (
              <div className="flex items-center justify-between gap-4 pt-1">
                <div className="space-y-3.5 min-w-0 flex-1">
                  <div className="flex items-start gap-3">
                    <span className="h-10 w-10 rounded-full bg-[var(--bg-elevated)] border border-[var(--border)] flex items-center justify-center shrink-0">
                      <Clock className="h-4 w-4 text-[var(--primary)]" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-semibold text-[var(--text-primary)] leading-snug">
                        No requests submitted yet.
                      </p>
                      <p className="text-[12px] text-[var(--text-muted)] leading-snug mt-0.5">
                        Explore available food and make a request.
                      </p>
                    </div>
                  </div>
                  <Link
                    href="/taker/explore"
                    className="inline-flex items-center gap-1.5 rounded-full bg-[var(--primary)] px-5 py-2 text-[12.5px] font-semibold text-[#080C0B] hover:bg-[var(--primary-hover)] whitespace-nowrap transition shadow-[0_6px_18px_rgba(168,214,109,0.18)]"
                  >
                    Explore Food <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
                <img
                  src="/images/taker-empty-requests.jpg"
                  alt="Requests checklist"
                  className="h-24 w-24 object-contain mix-blend-lighten shrink-0"
                />
              </div>
            ) : (
              <div className="space-y-2.5">
                {data?.active_requests.slice(0, 3).map((r) => (
                  <Link
                    key={r.id}
                    href="/taker/requests"
                    className="flex items-center gap-3 rounded-[14px] bg-[var(--bg-sidebar)] border border-[var(--border)] p-3 hover:border-[var(--border-hover)] transition"
                  >
                    <img
                      src={resolveFoodImage(r.batch_photo_url)}
                      alt={r.batch_title}
                      className="h-11 w-11 rounded-[10px] object-cover shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-[13px] text-[var(--text-primary)] truncate">
                        {r.batch_title}
                      </p>
                      <p className="text-[11.5px] text-[var(--text-muted)]">
                        {r.requested_meals} meals
                      </p>
                    </div>
                    <TakerStatusPill status={r.status} />
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Upcoming Pickups */}
          <div className={`${CARD_BASE} p-6 space-y-3.5`}>
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-[18px] font-bold text-[var(--text-primary)] flex items-center gap-2 whitespace-nowrap">
                <Truck className="h-[18px] w-[18px] text-[var(--primary)] shrink-0" />
                Upcoming Pickups
              </h2>
              <Link
                href="/taker/pickups"
                className="text-[12.5px] font-semibold text-[var(--primary)] hover:text-[var(--primary-soft)] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                View All <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {(data?.upcoming_pickups ?? []).length === 0 ? (
              <div className="flex items-center justify-between gap-4 pt-1">
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <span className="h-10 w-10 rounded-full bg-[var(--bg-elevated)] border border-[var(--border)] flex items-center justify-center shrink-0">
                    <Calendar className="h-4 w-4 text-[var(--primary)]" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-semibold text-[var(--text-primary)] leading-snug">
                      No upcoming pickups yet.
                    </p>
                    <p className="text-[12px] text-[var(--text-muted)] leading-snug mt-0.5">
                      Your scheduled pickups will appear here.
                    </p>
                  </div>
                </div>
                <img
                  src="/images/taker-empty-calendar.jpg"
                  alt="Upcoming calendar"
                  className="h-24 w-24 object-contain mix-blend-lighten shrink-0"
                />
              </div>
            ) : (
              <div className="space-y-2.5">
                {data?.upcoming_pickups.slice(0, 2).map((p) => (
                  <Link
                    key={p.id}
                    href="/taker/pickups"
                    className="rounded-[14px] bg-[var(--bg-sidebar)] border border-[var(--border)] p-3 flex items-center justify-between gap-2 hover:border-[var(--border-hover)] transition"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[13px] text-[var(--text-primary)] truncate">
                        {p.batch_title}
                      </p>
                      <p className="text-[11.5px] text-[var(--text-muted)] truncate">
                        {p.provider_name} · {p.allocated_meals} meals
                      </p>
                    </div>
                    <TakerStatusPill status={p.status} />
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Recent Activity */}
          <div className={`${CARD_BASE} p-6 space-y-3.5`}>
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-[18px] font-bold text-[var(--text-primary)] flex items-center gap-2 whitespace-nowrap">
                <Zap className="h-[18px] w-[18px] text-[var(--primary)] shrink-0" />
                Recent Activity
              </h2>
              <Link
                href="/taker/notifications"
                className="text-[12.5px] font-semibold text-[var(--primary)] hover:text-[var(--primary-soft)] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                View All <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {(data?.recent_activity ?? []).length === 0 ? (
              <div className="flex items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="h-9 w-9 rounded-full bg-[var(--primary)] text-[#080C0B] flex items-center justify-center shrink-0">
                    <Check className="h-4 w-4 stroke-[2.8]" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-[var(--text-primary)] truncate">
                      Welcome to FAIR-FOOD!
                    </p>
                    <p className="text-[11.5px] text-[var(--text-muted)]">
                      Your organization is all set up.
                    </p>
                  </div>
                </div>
                <span className="text-[11px] text-[var(--text-muted)] whitespace-nowrap shrink-0">
                  Just now
                </span>
              </div>
            ) : (
              <div className="space-y-2.5">
                {data?.recent_activity.slice(0, 3).map((ev) => (
                  <div key={ev.id} className="flex items-start justify-between gap-3 text-xs">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span className="mt-1.5 h-2 w-2 rounded-full bg-[var(--primary)] shrink-0" />
                      <div className="min-w-0">
                        <p className="font-medium text-[var(--text-primary)] truncate">
                          {ev.title}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)] truncate">{ev.body}</p>
                      </div>
                    </div>
                    <span className="text-[10.5px] text-[var(--text-muted)] whitespace-nowrap shrink-0">
                      {new Date(ev.created_at).toLocaleTimeString(undefined, {
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
