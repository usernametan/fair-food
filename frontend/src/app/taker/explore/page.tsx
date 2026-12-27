"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Clock, LayoutGrid, List, Map as MapIcon, MapPin, RefreshCw, Search } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useLiveUpdates } from "@/lib/useLiveUpdates";
import { LiveMap, type MapMarker } from "@/components/LiveMap";
import {
  ServerCountdown,
  TakerEmptyState,
  resolveFoodImage,
} from "@/components/taker/TakerHelpers";

interface FeedItem {
  batch_id: number;
  title: string;
  provider_organization: string;
  category: string;
  dietary_type: string;
  remaining_quantity: number;
  pickup_address: string;
  latitude: number;
  longitude: number;
  distance_km: number;
  eta_minutes: number;
  photo_url: string | null;
  request_window_ends_at: string;
  own_request_status: string | null;
  own_requested_meals: number | null;
}

export default function ExploreFoodPage() {
  const [items, setItems] = useState<FeedItem[]>([]);
  const [search, setSearch] = useState("");
  const [diet, setDiet] = useState("all");
  const [category, setCategory] = useState("all");
  const [sort, setSort] = useState("ending_soon");
  const [view, setView] = useState<"grid" | "list" | "map">("grid");

  const load = useCallback(async () => {
    const p = new URLSearchParams();
    if (search.trim()) p.set("search", search.trim());
    if (diet !== "all") p.set("diet", diet);
    if (category !== "all") p.set("category", category);
    p.set("sort", sort);
    const data = await apiFetch<FeedItem[]>(`/api/v1/taker/feed?${p.toString()}`);
    setItems(data);
  }, [search, diet, category, sort]);

  useEffect(() => {
    load();
  }, [load]);

  useLiveUpdates(load);

  const mapMarkers: MapMarker[] = useMemo(
    () =>
      items.map((b) => ({
        id: `batch-${b.batch_id}`,
        lat: b.latitude,
        lng: b.longitude,
        label: b.title,
        sublabel: `${b.provider_organization} · ${b.remaining_quantity} meals`,
        kind: "open_batch",
      })),
    [items]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-taker-brownDark">
            Explore Food
          </h1>
          <p className="mt-1 text-sm text-taker-brown/75">
            Discover live surplus batches near your organization. Sorting affects view order only.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-[12px] bg-taker-tea/70 p-1 border border-taker-brown/10">
            {(
              [
                ["grid", LayoutGrid],
                ["list", List],
                ["map", MapIcon],
              ] as const
            ).map(([k, Icon]) => (
              <button
                key={k}
                onClick={() => setView(k)}
                className={`h-8 w-8 rounded-[8px] flex items-center justify-center transition ${
                  view === k ? "bg-taker-surface text-taker-brownDark shadow-sm" : "text-taker-brown/70 hover:text-taker-brownDark"
                }`}
                aria-label={`${k} view`}
              >
                <Icon className="h-4 w-4" />
              </button>
            ))}
          </div>
          <button onClick={load} className="h-10 w-10 rounded-[12px] bg-taker-surface border border-taker-brown/15 flex items-center justify-center hover:bg-taker-tea/50 transition" aria-label="Refresh feed">
            <RefreshCw className="h-4 w-4 text-taker-brown" />
          </button>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="rounded-[20px] bg-taker-surface border border-taker-brown/12 p-4 flex flex-wrap gap-3 items-center shadow-editorial">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="h-4 w-4 text-taker-brown/55 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            className="w-full h-11 rounded-[12px] border border-taker-brown/20 bg-taker-cream/40 pl-10 pr-3.5 text-sm text-taker-brownDark placeholder:text-taker-brown/50 focus:outline-none focus:ring-2 focus:ring-taker-olive"
            placeholder="Search food name, provider, category..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select className="h-11 rounded-[12px] border border-taker-brown/20 bg-taker-cream/40 px-3 text-sm text-taker-brownDark" value={diet} onChange={(e) => setDiet(e.target.value)}>
          <option value="all">All Dietary</option>
          <option value="veg">Vegetarian</option>
          <option value="non_veg">Non-Vegetarian</option>
        </select>
        <select className="h-11 rounded-[12px] border border-taker-brown/20 bg-taker-cream/40 px-3 text-sm text-taker-brownDark" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="all">All Categories</option>
          <option value="cooked_meals">Cooked Meals</option>
          <option value="bakery">Bakery</option>
          <option value="produce">Produce</option>
          <option value="packaged">Packaged</option>
        </select>
        <select className="h-11 rounded-[12px] border border-taker-brown/20 bg-taker-cream/40 px-3 text-sm text-taker-brownDark" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="ending_soon">Sort: Ending Soon</option>
          <option value="nearest">Sort: Nearest First</option>
          <option value="highest_qty">Sort: Highest Availability</option>
          <option value="recent">Sort: Recently Posted</option>
          <option value="soonest">Sort: Soonest Pickup</option>
        </select>
      </div>

      {items.length === 0 ? (
        <TakerEmptyState
          title="No surplus food available nearby right now."
          description="New food batches will appear here as providers publish them."
          action={
            <button onClick={load} className="rounded-[12px] bg-taker-copper px-5 py-2.5 text-sm font-semibold text-white hover:bg-taker-copperHover transition">
              Refresh Feed
            </button>
          }
        />
      ) : view === "map" ? (
        <div className="rounded-[20px] overflow-hidden border border-taker-brown/15 shadow-editorial">
          <LiveMap markers={mapMarkers} height={460} />
        </div>
      ) : view === "list" ? (
        <div className="space-y-3">
          {items.map((b) => (
            <Link
              key={b.batch_id}
              href={`/taker/batches/${b.batch_id}`}
              className="rounded-[16px] bg-taker-surface border border-taker-brown/12 p-4 flex flex-col sm:flex-row sm:items-center gap-4 hover:border-taker-olive transition shadow-editorial"
            >
              <img src={resolveFoodImage(b.photo_url, b.category)} alt={b.title} className="h-20 w-full sm:w-32 rounded-[12px] object-cover shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-lg font-bold text-taker-brownDark">{b.title}</h3>
                  <span className="rounded-full bg-taker-tea px-2 py-0.5 text-[10px] font-semibold uppercase text-taker-brown">{b.dietary_type}</span>
                </div>
                <p className="text-xs text-taker-brown/75 mt-0.5">{b.provider_organization} · {b.distance_km} km (~{Math.round(b.eta_minutes)}m) · {b.remaining_quantity} meals</p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <ServerCountdown targetIso={b.request_window_ends_at} />
                <span className={`rounded-[10px] px-4 py-2 text-xs font-semibold ${b.own_request_status ? "bg-taker-tea text-taker-brown" : "bg-taker-copper text-white"}`}>
                  {b.own_request_status ? "Requested" : "Request Food"}
                </span>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {items.map((b) => (
            <Link
              key={b.batch_id}
              href={`/taker/batches/${b.batch_id}`}
              className="rounded-[16px] bg-taker-surface border border-taker-brown/12 overflow-hidden shadow-editorial hover:-translate-y-0.5 hover:border-taker-olive transition flex flex-col"
            >
              <div className="aspect-[16/9] relative bg-taker-tea/40 overflow-hidden">
                <img src={resolveFoodImage(b.photo_url, b.category)} alt={b.title} className="h-full w-full object-cover" />
                <span className="absolute top-3 left-3 rounded-full bg-taker-surface/95 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-taker-brown shadow-sm">
                  {b.dietary_type === "veg" ? "Vegetarian" : b.dietary_type === "mixed" ? "Mixed" : "Non-Veg"}
                </span>
                <div className="absolute top-3 right-3">
                  <ServerCountdown targetIso={b.request_window_ends_at} />
                </div>
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <h3 className="font-display text-lg font-bold text-taker-brownDark leading-snug">{b.title}</h3>
                  <p className="text-xs text-taker-brown/75">{b.provider_organization}</p>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-taker-brown/80 pt-1">
                    <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5 text-taker-olive" /> {b.distance_km} km</span>
                    <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5 text-taker-olive" /> ~{Math.round(b.eta_minutes)}m</span>
                    <span className="ml-auto font-display font-bold text-taker-brownDark">{b.remaining_quantity} meals</span>
                  </div>
                </div>
                <span className={`w-full inline-flex items-center justify-center rounded-[12px] h-[42px] text-sm font-semibold transition ${
                  b.own_request_status ? "bg-taker-tea text-taker-brown" : "bg-taker-copper text-white hover:bg-taker-copperHover"
                }`}>
                  {b.own_request_status ? "Request Submitted" : "Request Food"}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
