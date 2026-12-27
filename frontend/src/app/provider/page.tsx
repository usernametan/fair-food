"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  ArrowUp,
  Box,
  CheckCircle2,
  Clock,
  Leaf,
  Plus,
  Users,
  Utensils,
} from "lucide-react";
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from "recharts";
import { apiFetch } from "@/lib/api";
import { useLiveUpdates } from "@/lib/useLiveUpdates";
import {
  BatchStatusPill,
  ClocheIllustration,
  DeliveryTruckIllustration,
  LeafSprig,
  MiniSparkline,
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
      setLabel(`${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")} remaining`);
      setPct(Math.max(5, Math.min(100, 100 - (diff / (10 * 60 * 1000)) * 100)));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [endsAt]);

  return (
    <div className="space-y-1.5 w-full">
      <div className="h-1.5 w-full rounded-full bg-[#EBDCBA] overflow-hidden">
        <div className="h-full rounded-full bg-gradient-to-r from-[#7A764C] to-[#9AA16A] transition-all duration-700" style={{ width: `${pct}%` }} />
      </div>
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted">
        <Clock className="h-3 w-3 text-sage" /> {label}
      </span>
    </div>
  );
}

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
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  const completion = data?.kpis.pickup_completion_rate ?? 68;
  const donutData = [
    { name: "Completed", value: Math.max(completion, 1) },
    { name: "Remaining", value: Math.max(100 - completion, 0) },
  ];

  const kpiCards = [
    {
      label: "Meals Donated",
      delta: "12%",
      value: (data?.kpis.total_meals_donated ?? 0).toLocaleString(),
      icon: Utensils,
      chip: "bg-[#EAE6BF] text-[#5B5828]",
      spark: "#8B884E",
      bg: "bg-gradient-to-b from-[#FFFBF0] to-[#F3ECD0]",
    },
    {
      label: "Total Batches",
      delta: "2",
      value: data?.kpis.total_batches ?? 0,
      icon: Box,
      chip: "bg-[#F7DCAC] text-[#8F5822]",
      spark: "#C98A4B",
      bg: "bg-gradient-to-b from-[#FFFBF0] to-[#FBEAD0]",
    },
    {
      label: "Successful Pickups",
      delta: "8%",
      value: data?.kpis.successful_pickups ?? 0,
      icon: CheckCircle2,
      chip: "bg-[#EAE6BF] text-[#5B5828]",
      spark: "#8B884E",
      bg: "bg-gradient-to-b from-[#FFFBF0] to-[#F3ECD0]",
    },
    {
      label: "Organizations Reached",
      delta: "4",
      value: data?.kpis.organizations_reached ?? 0,
      icon: Leaf,
      chip: "bg-[#F7DCAC] text-[#8F5822]",
      spark: "#C98A4B",
      bg: "bg-gradient-to-b from-[#FFFBF0] to-[#FBEAD0]",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Editorial Welcome Hero with softly blended food bowl & botanical leaves */}
      <section className="relative overflow-hidden rounded-[26px] px-1 pt-1 pb-2 flex items-center justify-between gap-6">
        <div className="relative z-10 max-w-2xl">
          <h1 className="font-display text-4xl sm:text-[44px] font-bold tracking-tight leading-[1.08] text-olivecharcoal">
            {greeting}, {data?.organization_name || "Partner"}!
          </h1>
          <p className="mt-2 text-[15px] text-muted">
            Let&apos;s make today&apos;s surplus count.
          </p>
        </div>

        <div className="hidden md:flex items-center relative shrink-0 pr-2">
          <LeafSprig className="w-28 h-28 text-sage/35 -mr-10 -mt-2 -rotate-12" />
          <div className="relative h-28 w-52">
            <div className="absolute -inset-3 rounded-full bg-gradient-to-r from-[#E6DFB5]/70 via-[#F8DFB0]/55 to-transparent blur-md" />
            <img
              src="/images/paneer-rice.png"
              alt="Fresh surplus food"
              className="relative h-full w-full object-cover rounded-[999px] border-4 border-[#FFF8E6]/90 shadow-editorial"
              style={{
                WebkitMaskImage: "radial-gradient(ellipse 92% 88% at 55% 50%, black 72%, transparent 100%)",
              }}
            />
          </div>
          <LeafSprig className="w-20 h-20 text-sage/40 -ml-6 mt-10 rotate-45" />
        </div>
      </section>

      {/* 4 Compact Stat Cards with Delta Indicators & Sparklines */}
      <section className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        {kpiCards.map((c, idx) => {
          const Icon = c.icon;
          return (
            <div
              key={c.label}
              className={`rounded-[20px] border border-[#E7D3AC] p-4 pb-2 shadow-editorial flex flex-col justify-between gap-1.5 overflow-hidden hover:border-bronze/60 transition ${c.bg}`}
            >
              <div className="flex items-start gap-3">
                <span className={`h-11 w-11 rounded-full flex items-center justify-center shrink-0 shadow-sm ${c.chip}`}>
                  <Icon className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-display text-2xl sm:text-[28px] font-bold leading-none text-olivecharcoal">
                    {c.value}
                  </p>
                  <div className="mt-1.5 flex items-center justify-between gap-1">
                    <p className="text-[11.5px] font-medium text-muted truncate">{c.label}</p>
                    <span className="inline-flex items-center text-[10px] font-semibold text-[#5C662C] shrink-0">
                      <ArrowUp className="h-2.5 w-2.5" /> {c.delta}
                    </span>
                  </div>
                </div>
              </div>
              <div className="-mx-4 -mb-2 mt-1">
                <MiniSparkline color={c.spark} variant={idx} />
              </div>
            </div>
          );
        })}
      </section>

      {/* Asymmetric 2-Column Core Workspace */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Active Batches */}
        <div className="lg:col-span-7 provider-card p-5 sm:p-6 space-y-4 relative overflow-hidden">
          <LeafSprig className="w-28 h-28 text-sage/18 absolute bottom-1 -right-4 rotate-12" />
          <div className="flex items-center justify-between relative z-10">
            <h2 className="font-display text-xl font-bold flex items-center gap-2.5 text-olivecharcoal">
              <span className="h-8 w-8 rounded-full bg-beige flex items-center justify-center text-sage-dark">
                <Activity className="h-4 w-4" />
              </span>
              Active Batches
            </h2>
            <Link href="/provider/batches" className="text-xs font-semibold text-sage-dark hover:underline flex items-center gap-1">
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="space-y-3 relative z-10">
            {(data?.active_batches ?? []).length === 0 ? (
              <div className="rounded-2xl bg-cornsilk border border-dashed border-[#D8C49A] p-6 text-center text-sm text-muted">
                No active batches right now. List surplus food to start a 10-minute request window.
              </div>
            ) : (
              data?.active_batches.map((b) => (
                <Link
                  key={b.id}
                  href="/provider/batches"
                  className="flex flex-col sm:flex-row sm:items-center gap-4 rounded-2xl border border-[#EBDBB8] bg-[#FFF8E6] p-3.5 hover:border-bronze/75 transition group relative overflow-hidden"
                >
                  <img
                    src={resolveMediaUrl(b.photo_url, b.category)}
                    alt={b.title}
                    className="h-20 w-full sm:w-28 rounded-xl object-cover shrink-0 shadow-sm"
                  />
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-display text-[17px] font-bold text-olivecharcoal truncate">
                        {b.title}
                      </h3>
                      <BatchStatusPill status={b.status} />
                    </div>
                    <p className="text-xs text-muted">
                      {b.total_quantity} meals · <span className="capitalize">{b.dietary_type}</span> ·{" "}
                      <span className="capitalize">{b.category.replace("_", " ")}</span>
                    </p>
                    {b.status === "open" ? (
                      <div className="flex flex-wrap items-center gap-4 pt-0.5">
                        <div className="flex-1 min-w-[140px]">
                          <LiveRemaining endsAt={b.request_window_ends_at} />
                        </div>
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-olivecharcoal shrink-0">
                          <Users className="h-3.5 w-3.5 text-sage" />
                          {b.request_count} organization{b.request_count === 1 ? "" : "s"} requested
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between text-xs text-muted pt-0.5">
                        <span>
                          {b.allocations?.[0]
                            ? `Assigned: ${b.allocations[0].taker_name} · ETA ~${b.allocations[0].eta_minutes}m`
                            : "Pickup assignment ready"}
                        </span>
                        <span className="h-7 w-7 rounded-full bg-beige flex items-center justify-center group-hover:bg-bronze group-hover:text-white transition">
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

        {/* Right: Illustrated CTA Card + Your Impact Chart */}
        <div className="lg:col-span-5 space-y-5">
          <div className="provider-card-warm p-5 sm:p-6 relative overflow-hidden flex items-center gap-3">
            <LeafSprig className="w-24 h-24 text-bronze/25 absolute -bottom-5 -right-5 rotate-12" />
            <ClocheIllustration className="w-28 h-28 hidden sm:block -ml-2 -mb-4" />
            <div className="relative z-10 space-y-2.5 flex-1">
              <h2 className="font-display text-2xl font-bold text-olivecharcoal leading-tight">
                Have surplus today?
              </h2>
              <p className="text-xs sm:text-[13px] text-muted leading-relaxed">
                Give good food another destination. Create a new donation batch.
              </p>
              <Link href="/provider/post" className="btn-bronze !py-2.5 !px-4 !text-xs sm:!text-sm mt-1">
                <Plus className="h-4 w-4" /> List Surplus Food <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          <div className="provider-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-olivecharcoal">Your Impact</h2>
              <Link href="/provider/analytics" className="text-xs font-semibold text-sage-dark hover:underline">
                View detailed report →
              </Link>
            </div>
            <div className="grid grid-cols-12 gap-2 items-center">
              <div className="col-span-5 h-32 relative flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donutData}
                      dataKey="value"
                      innerRadius={36}
                      outerRadius={48}
                      startAngle={90}
                      endAngle={-270}
                      stroke="none"
                    >
                      <Cell fill="#7A764C" />
                      <Cell fill="#EFE1BC" />
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-display text-xl font-bold text-olivecharcoal">{completion}%</span>
                  <span className="text-[9px] text-muted leading-tight">Pickup<br />Completion</span>
                </div>
              </div>
              <div className="col-span-7 h-32">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data?.monthly_trend ?? []}>
                    <XAxis dataKey="month" tick={{ fontSize: 10, fill: "#6E634D" }} axisLine={false} tickLine={false} />
                    <Tooltip cursor={{ fill: "#F8DFB0" }} contentStyle={{ borderRadius: 10, borderColor: "#E8D5B0", background: "#FFF9EB", fontSize: 12 }} />
                    <Bar dataKey="meals" radius={[6, 6, 0, 0]}>
                      {(data?.monthly_trend ?? []).map((_, i, arr) => (
                        <Cell key={i} fill={i === arr.length - 1 ? "#C98A4B" : "#D6C896"} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Bottom Row: Recent Activity + "Small actions. Big change." + Greener Tomorrow Banner */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 provider-card p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-12 gap-4 items-stretch relative overflow-hidden">
          <div className="sm:col-span-7 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-olivecharcoal flex items-center gap-2">
                <Clock className="h-5 w-5 text-sage" /> Recent Activity
              </h2>
              <Link href="/provider/batches" className="text-xs font-semibold text-sage-dark hover:underline">
                View all →
              </Link>
            </div>
            <div className="space-y-3">
              {(data?.recent_activity ?? []).slice(0, 3).map((ev) => (
                <div key={ev.id} className="flex items-start gap-3">
                  <span className={`mt-1.5 h-2.5 w-2.5 rounded-full shrink-0 ${ev.event_type === "allocated" ? "bg-bronze" : "bg-sage"}`} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-olivecharcoal truncate">{ev.title}</p>
                    <p className="text-xs text-muted truncate">{ev.description}</p>
                  </div>
                  <span className="text-[11px] text-muted shrink-0">
                    {new Date(ev.created_at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="sm:col-span-5 rounded-2xl bg-gradient-to-br from-[#F7E5BE]/80 to-[#EEE2B8]/70 border border-[#E6D4AA] p-4 flex flex-col items-center justify-between text-center relative overflow-hidden">
            <p className="font-display italic text-xl font-semibold text-sage-dark leading-tight pt-1">
              Small actions.<br />Big change.
            </p>
            <DeliveryTruckIllustration className="w-32 h-20 -mb-1" />
          </div>
        </div>

        <div className="lg:col-span-5 provider-card-warm overflow-hidden grid grid-cols-12 items-stretch relative">
          <LeafSprig className="w-20 h-20 text-sage/25 absolute -bottom-4 left-24 rotate-45" />
          <div className="col-span-7 p-6 flex flex-col justify-between gap-3 relative z-10">
            <div>
              <h3 className="font-display text-xl font-bold text-olivecharcoal leading-snug">
                A Greener Tomorrow Together
              </h3>
              <p className="mt-1.5 text-xs text-muted leading-relaxed">
                Your donations help reduce food waste and support communities in need.
              </p>
            </div>
            <Link href="/provider/analytics" className="btn-bronze !py-2 !px-4 !text-xs w-fit">
              Learn More <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="col-span-5 relative min-h-[156px] overflow-hidden">
            <img
              src="/images/greener-tomorrow.png"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = "/images/bakery-pack.png";
              }}
              alt="Sustainability impact"
              className="h-full w-full object-cover"
              style={{
                WebkitMaskImage: "linear-gradient(to left, black 62%, transparent 100%)",
              }}
            />
          </div>
        </div>
      </section>
    </div>
  );
}
