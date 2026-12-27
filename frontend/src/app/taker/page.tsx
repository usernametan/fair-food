"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUp,
  Bell,
  Calendar,
  ChevronDown,
  ClipboardList,
  Clock,
  Leaf,
  MapPin,
  Search,
  Star,
  Trophy,
  Truck,
  Users,
  Utensils,
} from "lucide-react";
import {
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from "recharts";
import { apiFetch } from "@/lib/api";
import { useLiveUpdates } from "@/lib/useLiveUpdates";
import {
  FoodCrateIllustration,
  ServerCountdown,
  TakerLeafMark,
  TakerLeafSprig,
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
  const greeting = hour < 12 ? "Good morning," : hour < 17 ? "Good afternoon," : "Good evening,";
  const mealsTotal = data?.kpis.total_meals_collected ?? 0;
  const wasteTons = ((mealsTotal * 0.42) / 1000).toFixed(2);

  const filteredFood = (data?.nearby_batches ?? []).filter((b) => {
    if (pill === "veg" && b.dietary_type !== "veg") return false;
    if (pill === "non_veg" && b.dietary_type !== "non_veg") return false;
    if (["cooked_meals", "bakery", "produce"].includes(pill) && b.category !== pill) return false;
    if (search.trim() && !`${b.title} ${b.provider_name}`.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  return (
    <div className="space-y-4">
      {/* Top Welcome Header matching concept art */}
      <header className="flex items-center justify-between gap-4 relative">
        <div className="flex items-center gap-3.5 relative z-10">
          <span className="h-12 w-12 rounded-full bg-[#ECE7CE] border border-[#D8D2B2] flex items-center justify-center shrink-0">
            <TakerLeafMark className="w-7 h-6" />
          </span>
          <div className="leading-tight">
            <p className="text-xs text-[#6B664E]">{greeting}</p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#383424] tracking-tight">
              {data?.organization_name || "Organization"}
            </h1>
            <p className="text-xs text-[#6B664E] flex items-center gap-1 mt-0.5">
              Find surplus food, make an impact. <Leaf className="h-3 w-3 text-[#8C9A63]" />
            </p>
          </div>
        </div>

        <TakerLeafSprig className="hidden md:block w-28 h-24 text-[#7E8C54]/35 absolute right-36 -top-4 rotate-12" />

        <div className="flex items-center gap-3 relative z-10 shrink-0">
          <Link href="/taker/notifications" className="relative h-10 w-10 rounded-full hover:bg-[#EAE5CC] flex items-center justify-center transition" aria-label="Notifications">
            <Bell className="h-5 w-5 text-[#413D2C]" />
            {(data?.kpis.unread_notifications ?? 0) > 0 && (
              <span className="absolute top-1.5 right-1.5 h-2.5 w-2.5 rounded-full bg-[#C25A34] ring-2 ring-[#F5F0DC]" />
            )}
          </Link>
          <Link href="/taker/profile" className="flex items-center gap-1.5">
            <span className="h-9 w-9 rounded-full bg-[#5F643D] text-[#FAF6E4] font-display font-bold text-sm flex items-center justify-center">
              {(data?.organization_name || "T").charAt(0).toUpperCase()}
            </span>
            <ChevronDown className="h-3.5 w-3.5 text-[#5D5944]" />
          </Link>
        </div>
      </header>

      {/* YOUR COLLECTIONS Dark Olive Hero Banner with feathered bowl photo */}
      <section className="rounded-[22px] bg-gradient-to-r from-[#5D633A] via-[#6B7245] to-[#7D8753] text-[#FAF6E4] overflow-hidden shadow-editorial relative grid grid-cols-1 lg:grid-cols-12 items-center min-h-[146px]">
        <div className="lg:col-span-9 p-5 sm:p-6 flex flex-wrap items-center gap-6 lg:gap-8 relative z-10">
          <div className="space-y-1 pr-2">
            <span className="inline-block rounded-full bg-[#4B502E]/70 px-3 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#DDE3C0]">
              Your Collections
            </span>
            <p className="font-display text-4xl sm:text-[42px] font-extrabold leading-none tracking-tight">
              {mealsTotal.toLocaleString()} <span className="text-2xl sm:text-3xl font-bold">meals</span>
            </p>
            <p className="text-xs text-[#EBE8D3]">Collected via FAIR-FOOD</p>
          </div>

          <div className="hidden sm:block h-14 w-px bg-[#FAF6E4]/25" />

          <div className="flex flex-wrap items-center gap-6 sm:gap-8">
            <div className="text-center space-y-0.5">
              <Utensils className="h-5 w-5 mx-auto text-[#E5E8CA]" />
              <p className="font-display text-2xl font-bold leading-tight">{data?.kpis.successful_collections ?? 0}</p>
              <p className="text-[11px] text-[#E5E8CA] leading-tight">Successful<br />Collections</p>
            </div>
            <div className="h-12 w-px bg-[#FAF6E4]/20" />
            <div className="text-center space-y-0.5">
              <Truck className="h-5 w-5 mx-auto text-[#E5E8CA]" />
              <p className="font-display text-2xl font-bold leading-tight">{data?.kpis.upcoming_pickups ?? 0}</p>
              <p className="text-[11px] text-[#E5E8CA] leading-tight">Upcoming<br />Pickups</p>
            </div>
            <div className="h-12 w-px bg-[#FAF6E4]/20" />
            <div className="text-center space-y-0.5">
              <Leaf className="h-5 w-5 mx-auto text-[#E5E8CA]" />
              <p className="font-display text-2xl font-bold leading-tight">{wasteTons} t</p>
              <p className="text-[11px] text-[#E5E8CA] leading-tight">Food Waste<br />Diverted</p>
            </div>
          </div>
        </div>

        <div className="hidden lg:block lg:col-span-3 h-full min-h-[146px] relative">
          <img
            src="/images/veg-biryani.png"
            alt="Collected meal bowl"
            className="h-full w-full object-cover"
            style={{
              WebkitMaskImage: "linear-gradient(to left, black 58%, transparent 100%)",
            }}
          />
        </div>
      </section>

      {/* 4 Compact Stat Cards with circular chips & sparklines */}
      <section className="grid grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="rounded-[18px] bg-gradient-to-b from-[#FFFDF4] to-[#EFF1DC] border border-[#DFDBBE] p-3.5 pb-0 shadow-editorial overflow-hidden flex flex-col justify-between">
          <div className="flex items-center gap-3 pb-1">
            <span className="h-11 w-11 rounded-full bg-[#EAE2C2] flex items-center justify-center shrink-0">
              <Utensils className="h-5 w-5 text-[#666C3E]" />
            </span>
            <div>
              <p className="text-[11px] text-[#6B664E]">Meals Collected</p>
              <p className="font-display text-2xl font-extrabold text-[#383424] leading-tight">
                {mealsTotal.toLocaleString()}{" "}
                <span className="text-[11px] font-semibold text-[#5C7034] inline-flex items-center"><ArrowUp className="h-3 w-3" />12%</span>
              </p>
            </div>
          </div>
          <div className="-mx-3.5"><TakerSparkline color="#8E9D60" variant={0} /></div>
        </div>

        <div className="rounded-[18px] bg-gradient-to-b from-[#FFFDF4] to-[#EFF1DC] border border-[#DFDBBE] p-3.5 pb-0 shadow-editorial overflow-hidden flex flex-col justify-between">
          <div className="flex items-center gap-3 pb-1">
            <span className="h-11 w-11 rounded-full bg-[#EAE2C2] flex items-center justify-center shrink-0">
              <ClipboardList className="h-5 w-5 text-[#666C3E]" />
            </span>
            <div>
              <p className="text-[11px] text-[#6B664E]">Active Requests</p>
              <p className="font-display text-2xl font-extrabold text-[#383424] leading-tight">
                {data?.kpis.active_requests ?? 0}{" "}
                <span className="text-[11px] font-semibold text-[#5C7034] inline-flex items-center"><ArrowUp className="h-3 w-3" />1</span>
              </p>
            </div>
          </div>
          <div className="-mx-3.5"><TakerSparkline color="#8E9D60" variant={1} /></div>
        </div>

        <div className="rounded-[18px] bg-gradient-to-b from-[#FFFDF4] to-[#FAECD3] border border-[#E6D6B8] p-3.5 pb-0 shadow-editorial overflow-hidden flex flex-col justify-between">
          <div className="flex items-center gap-3 pb-1">
            <span className="h-11 w-11 rounded-full bg-[#F3DFBE] flex items-center justify-center shrink-0">
              <Truck className="h-5 w-5 text-[#8F6033]" />
            </span>
            <div>
              <p className="text-[11px] text-[#6B664E]">Upcoming Pickups</p>
              <p className="font-display text-2xl font-extrabold text-[#383424] leading-tight">
                {data?.kpis.upcoming_pickups ?? 0}{" "}
                <span className="text-[11px] font-semibold text-[#8F6033]">Today</span>
              </p>
            </div>
          </div>
          <div className="-mx-3.5"><TakerSparkline color="#C8935B" variant={2} /></div>
        </div>

        <div className="rounded-[18px] bg-gradient-to-b from-[#FFFDF4] to-[#FAECD3] border border-[#E6D6B8] p-3.5 shadow-editorial flex items-center gap-3">
          <span className="h-11 w-11 rounded-full bg-[#F3DFBE] flex items-center justify-center shrink-0">
            <Star className="h-5 w-5 fill-[#C8935B] text-[#C8935B]" />
          </span>
          <div>
            <p className="text-[11px] text-[#6B664E]">Feedback Rating</p>
            <div className="flex items-center gap-1.5">
              <p className="font-display text-2xl font-extrabold text-[#383424] leading-tight">4.8/5</p>
              <span className="hidden sm:inline-flex gap-0.5 text-[#D89D45]">
                {[1, 2, 3, 4, 5].map((i) => <Star key={i} className="h-3 w-3 fill-current" />)}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Main Asymmetric Workspace (8 / 4) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left column: Food Feed + Zero Waste Banner */}
        <div className="lg:col-span-8 space-y-4">
          <div className="rounded-[20px] bg-[#FFFDF4] border border-[#E3DDC4] p-4 sm:p-5 shadow-editorial space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg sm:text-xl font-bold text-[#383424] flex items-center gap-2">
                <Leaf className="h-5 w-5 text-[#6E7A44]" /> Available Surplus Food Near You
              </h2>
              <Link href="/taker/explore" className="text-xs font-semibold text-[#5A543B] hover:underline flex items-center gap-1 shrink-0">
                View All <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {/* Filter Pills + Search */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap gap-1.5">
                {FILTER_PILLS.map(([k, lbl]) => (
                  <button
                    key={k}
                    onClick={() => setPill(k)}
                    className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition ${
                      pill === k
                        ? "bg-[#5D5342] text-[#FAF6E4] border-[#5D5342]"
                        : "bg-[#F6F1DF] text-[#554F3B] border-[#DDD6BC] hover:bg-[#ECE5CA]"
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              <div className="relative w-full sm:w-48">
                <Search className="h-3.5 w-3.5 text-[#7A745A] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  className="w-full h-8 rounded-full border border-[#DCD5B8] bg-[#FAF6E8] pl-8 pr-3 text-xs focus:outline-none focus:ring-2 focus:ring-[#ADC178]"
                  placeholder="Search food..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>

            {/* 3-Column Marketplace Food Cards */}
            {filteredFood.length === 0 ? (
              <p className="text-sm text-[#6B664E] py-6 text-center">No matching live batches right now.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
                {filteredFood.slice(0, 3).map((b) => (
                  <Link
                    key={b.id}
                    href={`/taker/batches/${b.id}`}
                    className="rounded-[16px] bg-[#FAF6E6] border border-[#E5DEC3] overflow-hidden hover:-translate-y-0.5 hover:border-[#ADC178] transition flex flex-col shadow-xs"
                  >
                    <div className="aspect-[16/10] relative overflow-hidden bg-[#E5E2C8]">
                      <img src={resolveFoodImage(b.photo_url, b.category)} alt={b.title} className="h-full w-full object-cover" />
                      <span className="absolute top-2 left-2 rounded-full bg-[#FAF6E4]/95 px-2 py-0.5 text-[10px] font-bold text-[#49572B]">
                        {b.dietary_type === "veg" ? "Veg" : "Non-Veg"}
                      </span>
                      <div className="absolute top-2 right-2">
                        <ServerCountdown targetIso={b.request_window_ends_at} />
                      </div>
                    </div>
                    <div className="p-3 space-y-1.5 flex-1 flex flex-col justify-between">
                      <div>
                        <h3 className="font-display text-[15px] font-bold text-[#383424] truncate">{b.title}</h3>
                        <p className="text-[11px] text-[#6B664E] flex items-center gap-1 truncate">
                          <MapPin className="h-3 w-3 text-[#7E8C54] shrink-0" /> {b.provider_name} · {b.distance_km} km
                        </p>
                        <p className="text-[11px] text-[#554F3B] mt-1 flex items-center gap-2">
                          <span className="font-semibold">{b.remaining_quantity} meals</span>
                          <span className="text-[#888267]">·</span>
                          <span className="inline-flex items-center gap-0.5"><Clock className="h-3 w-3" /> ~{Math.round(b.eta_minutes)}m</span>
                        </p>
                      </div>
                      <span className={`mt-1 w-full h-9 rounded-full inline-flex items-center justify-center gap-1 text-xs font-semibold ${
                        b.my_request ? "bg-[#DDE3C0] text-[#413D2C]" : "bg-[#B18257] text-white"
                      }`}>
                        {b.my_request ? "Requested" : <>Request Food <ArrowRight className="h-3 w-3" /></>}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Illustrated Zero Food Waste Banner matching concept art */}
          <div className="rounded-[18px] bg-gradient-to-r from-[#F3E9C9] via-[#EFE7C3] to-[#E6E8C4] border border-[#DDD6B4] px-5 py-3 flex items-center justify-between gap-4 relative overflow-hidden">
            <div className="flex items-center gap-4 relative z-10">
              <FoodCrateIllustration className="w-20 h-16 hidden sm:block" />
              <div>
                <h3 className="font-display text-lg font-bold text-[#3E3A2A]">
                  Together for a zero food waste society
                </h3>
                <p className="text-xs text-[#6B664E]">
                  Your actions help provide nutritious meals to those in need.
                </p>
              </div>
            </div>
            <TakerLeafSprig className="w-24 h-24 text-[#7E8C54]/45 -my-5 -mr-2 rotate-12 hidden sm:block" />
          </div>
        </div>

        {/* Right column: My Requests + Upcoming Pickups */}
        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-[20px] bg-[#FFFDF4] border border-[#E3DDC4] p-4 sm:p-5 shadow-editorial space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#383424] flex items-center gap-2">
                <Leaf className="h-4 w-4 text-[#6E7A44]" /> My Requests
              </h2>
              <Link href="/taker/requests" className="text-xs font-semibold text-[#5A543B] hover:underline flex items-center gap-0.5">
                View All <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            <div className="space-y-2.5">
              {(data?.active_requests ?? []).length === 0 ? (
                <p className="text-xs text-[#6B664E]">No requests submitted yet.</p>
              ) : (
                data?.active_requests.slice(0, 3).map((r) => (
                  <Link
                    key={r.id}
                    href="/taker/requests"
                    className="flex items-center gap-3 rounded-[14px] bg-[#FAF6E6] border border-[#E6DFC5] p-2.5 hover:border-[#ADC178] transition"
                  >
                    <img src={resolveFoodImage(r.batch_photo_url)} alt={r.batch_title} className="h-12 w-12 rounded-[10px] object-cover shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-xs text-[#383424] truncate">{r.batch_title}</p>
                      <p className="text-[11px] text-[#6B664E]">{r.requested_meals} meals</p>
                    </div>
                    <TakerStatusPill status={r.status} />
                  </Link>
                ))
              )}
            </div>
          </div>

          <div className="rounded-[20px] bg-[#FFFDF4] border border-[#E3DDC4] p-4 sm:p-5 shadow-editorial space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#383424] flex items-center gap-2">
                <Truck className="h-4 w-4 text-[#5D5342]" /> Upcoming Pickups
              </h2>
              <Link href="/taker/pickups" className="text-xs font-semibold text-[#5A543B] hover:underline flex items-center gap-0.5">
                View All <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            {(data?.upcoming_pickups ?? []).length === 0 ? (
              <p className="text-xs text-[#6B664E]">No upcoming pickups yet.</p>
            ) : (
              data?.upcoming_pickups.slice(0, 1).map((p) => (
                <div key={p.id} className="rounded-[14px] bg-[#FAF6E6] border border-[#E6DFC5] p-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Truck className="h-5 w-5 text-[#665C4B] shrink-0" />
                    <div className="min-w-0 leading-tight">
                      <p className="font-semibold text-xs text-[#383424] truncate">{p.batch_title}</p>
                      <p className="text-[10px] text-[#6B664E] truncate">{p.provider_name} · {p.allocated_meals} meals</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="hidden sm:inline-flex items-center gap-1 text-[10px] text-[#554F3B]">
                      <Calendar className="h-3 w-3" /> Today
                    </span>
                    <Link href="/taker/pickups" className="rounded-full bg-[#686E42] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#555B34] transition">
                      View Details
                    </Link>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Bottom Row: Your Impact (8) + Recent Activity (4) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 rounded-[20px] bg-[#FFFDF4] border border-[#E3DDC4] p-5 shadow-editorial grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
          <div className="md:col-span-7 space-y-3">
            <h2 className="font-display text-lg font-bold text-[#383424]">Your Impact</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <div>
                <Utensils className="h-5 w-5 mx-auto text-[#666C3E] mb-1" />
                <p className="font-display text-lg font-extrabold text-[#383424]">{mealsTotal.toLocaleString()}</p>
                <p className="text-[10px] text-[#6B664E]">Meals Collected</p>
              </div>
              <div>
                <Leaf className="h-5 w-5 mx-auto text-[#7B8B49] mb-1" />
                <p className="font-display text-lg font-extrabold text-[#383424]">{wasteTons} t</p>
                <p className="text-[10px] text-[#6B664E]">Food Diverted</p>
              </div>
              <div>
                <Users className="h-5 w-5 mx-auto text-[#666C3E] mb-1" />
                <p className="font-display text-lg font-extrabold text-[#383424]">{insights?.providers_collected_from ?? 0}</p>
                <p className="text-[10px] text-[#6B664E]">Providers</p>
              </div>
              <div>
                <Trophy className="h-5 w-5 mx-auto text-[#B18257] mb-1" />
                <p className="font-display text-lg font-extrabold text-[#383424]">{data?.kpis.successful_collections ?? 0}</p>
                <p className="text-[10px] text-[#6B664E]">Collections</p>
              </div>
            </div>
          </div>

          <div className="md:col-span-5 space-y-1">
            <p className="text-[11px] font-semibold text-[#554F3B]">Monthly Collection Trend</p>
            <div className="h-24">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={insights?.monthly_trend ?? []}>
                  <XAxis dataKey="month" tick={{ fontSize: 10, fill: "#6B664E" }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ borderRadius: 10, borderColor: "#DDE3C0", background: "#FFFDF4", fontSize: 11 }} />
                  <Line type="monotone" dataKey="meals" stroke="#7E8C54" strokeWidth={2.5} dot={{ r: 3, fill: "#666C3E" }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 rounded-[20px] bg-[#FFFDF4] border border-[#E3DDC4] p-5 shadow-editorial space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#383424] flex items-center gap-2">
              <Star className="h-4 w-4 text-[#8D6F4B] fill-[#8D6F4B]" /> Recent Activity
            </h2>
            <Link href="/taker/notifications" className="text-xs font-semibold text-[#5A543B] hover:underline">View All →</Link>
          </div>
          <div className="space-y-2.5">
            {(data?.recent_activity ?? []).slice(0, 3).map((ev) => (
              <div key={ev.id} className="flex items-start justify-between gap-2 text-xs">
                <div className="flex items-start gap-2 min-w-0">
                  <span className="mt-1.5 h-2 w-2 rounded-full bg-[#7E8C54] shrink-0" />
                  <p className="text-[#413D2C] truncate">{ev.title}</p>
                </div>
                <span className="text-[10px] text-[#7A745A] shrink-0">
                  {new Date(ev.created_at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
