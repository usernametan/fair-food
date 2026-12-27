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
import { DarkSelect } from "@/components/taker/DarkSelect";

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
          <h1 className="font-display text-3xl sm:text-[32px] font-bold text-[var(--text-primary)] tracking-tight">
            Explore Food
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Discover live surplus batches near your organization. Sorting affects view order only.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <div className="inline-flex rounded-[12px] bg-[var(--bg-card)] p-1 border border-[var(--border)]">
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
                  view === k
                    ? "bg-[var(--primary)] text-[#080C0B]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
                aria-label={`${k} view`}
              >
                <Icon className="h-4 w-4" />
              </button>
            ))}
          </div>
          <button
            onClick={load}
            className="h-10 w-10 rounded-[12px] bg-[var(--bg-card)] border border-[var(--border)] flex items-center justify-center hover:border-[var(--border-hover)] hover:bg-[var(--bg-elevated)] transition"
            aria-label="Refresh feed"
          >
            <RefreshCw className="h-4 w-4 text-[var(--primary)]" />
          </button>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="taker-card-static p-4 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            className="taker-input pl-10"
            placeholder="Search food name, provider, category..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <DarkSelect
          value={diet}
          onChange={setDiet}
          aria-label="Filter by dietary type"
          className="min-w-[155px]"
          options={[
            { value: "all", label: "All Dietary" },
            { value: "veg", label: "Vegetarian" },
            { value: "non_veg", label: "Non-Vegetarian" },
            { value: "mixed", label: "Mixed" },
          ]}
        />
        <DarkSelect
          value={category}
          onChange={setCategory}
          aria-label="Filter by category"
          className="min-w-[165px]"
          options={[
            { value: "all", label: "All Categories" },
            { value: "cooked_meals", label: "Cooked Meals" },
            { value: "bakery", label: "Bakery" },
            { value: "produce", label: "Produce" },
            { value: "packaged", label: "Packaged" },
          ]}
        />
        <DarkSelect
          value={sort}
          onChange={setSort}
          aria-label="Sort batches"
          className="min-w-[205px]"
          options={[
            { value: "ending_soon", label: "Sort: Ending Soon" },
            { value: "nearest", label: "Sort: Nearest First" },
            { value: "highest_qty", label: "Sort: Highest Availability" },
            { value: "recent", label: "Sort: Recently Posted" },
            { value: "soonest", label: "Sort: Soonest Pickup" },
          ]}
        />
      </div>

      {items.length === 0 ? (
        <TakerEmptyState
          title="No surplus food available nearby right now."
          description="New food batches will appear here as providers publish them."
          action={
            <button onClick={load} className="taker-btn-primary">
              Refresh Feed
            </button>
          }
        />
      ) : view === "map" ? (
        <div className="rounded-[20px] overflow-hidden border border-[var(--border)] shadow-2xl">
          <LiveMap markers={mapMarkers} height={460} />
        </div>
      ) : view === "list" ? (
        <div className="space-y-3">
          {items.map((b) => (
            <Link
              key={b.batch_id}
              href={`/taker/batches/${b.batch_id}`}
              className="taker-card p-4 flex flex-col sm:flex-row sm:items-center gap-4"
            >
              <img
                src={resolveFoodImage(b.photo_url, b.category)}
                alt={b.title}
                className="h-20 w-full sm:w-32 rounded-[12px] object-cover shrink-0 bg-[var(--bg-elevated)]"
              />
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">{b.title}</h3>
                  <span className="rounded-full bg-[var(--bg-elevated)] border border-[var(--border-hover)] px-2.5 py-0.5 text-[10px] font-semibold uppercase text-[var(--primary-soft)]">
                    {b.dietary_type}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  {b.provider_organization} · {b.distance_km} km (~{Math.round(b.eta_minutes)}m) · {b.remaining_quantity} meals
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <ServerCountdown targetIso={b.request_window_ends_at} />
                <span
                  className={
                    b.own_request_status
                      ? "taker-btn-secondary !py-2 !px-4 !text-xs"
                      : "taker-btn-primary !py-2 !px-4 !text-xs"
                  }
                >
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
              className="taker-card overflow-hidden hover:-translate-y-0.5 transition flex flex-col"
            >
              <div className="aspect-[16/9] relative bg-[var(--bg-elevated)] overflow-hidden">
                <img src={resolveFoodImage(b.photo_url, b.category)} alt={b.title} className="h-full w-full object-cover" />
                <span className="absolute top-3 left-3 rounded-full bg-[#080C0B]/90 border border-[var(--border-hover)] px-2.5 py-0.5 text-[10px] font-semibold uppercase text-[var(--primary-soft)]">
                  {b.dietary_type === "veg" ? "Vegetarian" : b.dietary_type === "mixed" ? "Mixed" : "Non-Veg"}
                </span>
                <div className="absolute top-3 right-3">
                  <ServerCountdown targetIso={b.request_window_ends_at} />
                </div>
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <h3 className="font-display text-lg font-bold text-[var(--text-primary)] leading-snug">{b.title}</h3>
                  <p className="text-xs text-[var(--text-secondary)]">{b.provider_organization}</p>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)] pt-1">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-[var(--primary)]" /> {b.distance_km} km
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-[var(--primary)]" /> ~{Math.round(b.eta_minutes)}m
                    </span>
                    <span className="ml-auto font-display font-bold text-[var(--text-primary)]">
                      {b.remaining_quantity} meals
                    </span>
                  </div>
                </div>
                <span
                  className={`w-full h-[40px] ${
                    b.own_request_status ? "taker-btn-secondary" : "taker-btn-primary"
                  }`}
                >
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
