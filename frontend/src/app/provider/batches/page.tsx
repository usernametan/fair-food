"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Clock, Plus, Search, Users, X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useLiveUpdates } from "@/lib/useLiveUpdates";
import {
  BatchStatusPill,
  formatFriendlyDate,
  resolveMediaUrl,
} from "@/components/provider/ProviderHelpers";

interface BatchItem {
  id: number;
  title: string;
  category: string;
  dietary_type: string;
  total_quantity: number;
  remaining_quantity: number;
  description: string;
  handling_notes: string;
  photo_url: string | null;
  status: string;
  request_count: number;
  allocated_total: number;
  winner_count: number;
  pickup_end: string;
  request_window_ends_at: string;
  created_at: string;
  events?: { id: number; title: string; description: string; created_at: string }[];
}

const TABS = ["all", "open", "draft", "allocated", "completed", "cancelled"];

export default function MyFoodBatchesPage() {
  const router = useRouter();
  const [batches, setBatches] = useState<BatchItem[]>([]);
  const [tab, setTab] = useState("all");
  const [category, setCategory] = useState("all");
  const [search, setSearch] = useState("");
  const [detail, setDetail] = useState<BatchItem | null>(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (tab !== "all") params.set("status", tab);
    if (category !== "all") params.set("category", category);
    if (search.trim()) params.set("search", search.trim());
    const data = await apiFetch<BatchItem[]>(`/api/v1/provider/batches?${params.toString()}`);
    setBatches(data);
  }, [tab, category, search]);

  useEffect(() => {
    load();
  }, [load]);

  useLiveUpdates(load);

  const openDetail = async (id: number) => {
    const d = await apiFetch<BatchItem>(`/api/v1/provider/batches/${id}`);
    setDetail(d);
  };

  const publishDraft = async (id: number) => {
    setErr("");
    try {
      await apiFetch(`/api/v1/provider/batches/${id}`, {
        method: "PUT",
        body: JSON.stringify({ safety_confirmed: true, publish: true }),
      });
      setMsg("Draft published! 10-minute request window is now open.");
      setDetail(null);
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to publish");
    }
  };

  const cancelBatch = async (id: number) => {
    setErr("");
    try {
      await apiFetch(`/api/v1/provider/batches/${id}/cancel`, {
        method: "POST",
        body: JSON.stringify({ reason: "Cancelled by provider" }),
      });
      setMsg("Batch cancelled.");
      setDetail(null);
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to cancel");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-olivecharcoal">
            My Food Batches
          </h1>
          <p className="mt-1 text-sm text-muted">
            Monitor drafts, active 10-minute request windows, allocations, and completed donations.
          </p>
        </div>
        <Link href="/provider/post" className="btn-bronze">
          <Plus className="h-4 w-4" /> Post Surplus Food
        </Link>
      </div>

      {msg && <div className="rounded-xl bg-[#E2EAD1] border border-[#C5D3A8] px-4 py-3 text-sm text-[#3F5328]">{msg}</div>}
      {err && <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-terracotta">{err}</div>}

      {/* Filters */}
      <div className="provider-card p-4 space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="h-4 w-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              className="input pl-10"
              placeholder="Search food name or description..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select className="input !w-auto min-w-[160px]" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="all">All Categories</option>
            <option value="cooked_meals">Cooked Meals</option>
            <option value="bakery">Bakery</option>
            <option value="produce">Produce</option>
            <option value="packaged">Packaged Food</option>
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
          {TABS.map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold capitalize transition ${
                tab === t
                  ? "bg-olivecharcoal text-cornsilk"
                  : "bg-beige/70 text-olivecharcoal hover:bg-beige"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* Grid */}
      {batches.length === 0 ? (
        <div className="provider-card p-10 text-center text-sm text-muted">
          No batches match the current filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {batches.map((b) => (
            <div
              key={b.id}
              onClick={() => openDetail(b.id)}
              className="provider-card overflow-hidden cursor-pointer group flex flex-col"
            >
              <div className="aspect-[16/10] w-full bg-beige/40 overflow-hidden relative">
                <img
                  src={resolveMediaUrl(b.photo_url, b.category)}
                  alt={b.title}
                  className="h-full w-full object-cover group-hover:scale-105 transition duration-300"
                />
                <div className="absolute top-3 left-3">
                  <BatchStatusPill status={b.status} />
                </div>
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-bold text-olivecharcoal">{b.title}</h3>
                  <p className="text-xs text-muted capitalize mt-0.5">
                    {b.category.replace("_", " ")} · {b.dietary_type} · {b.total_quantity} meals
                  </p>
                </div>
                <div className="pt-2 border-t border-[#EAE3C9] flex items-center justify-between text-xs text-muted">
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3.5 w-3.5 text-sage" /> {b.request_count} requests
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" /> {formatFriendlyDate(b.created_at)}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Slide-over Batch Detail Drawer */}
      {detail && (
        <div className="fixed inset-0 z-50 flex justify-end bg-olivecharcoal/35 backdrop-blur-[1px]">
          <div className="w-full max-w-md bg-cornsilk h-full shadow-2xl p-6 overflow-y-auto space-y-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-mono text-muted">Batch #{detail.id}</p>
                <h2 className="font-display text-2xl font-bold text-olivecharcoal">{detail.title}</h2>
              </div>
              <button onClick={() => setDetail(null)} className="h-9 w-9 rounded-full bg-white border border-[#E6DFC5] flex items-center justify-center">
                <X className="h-4 w-4" />
              </button>
            </div>
            <img src={resolveMediaUrl(detail.photo_url, detail.category)} alt={detail.title} className="w-full aspect-[16/10] object-cover rounded-2xl" />
            <div className="flex items-center gap-2">
              <BatchStatusPill status={detail.status} />
              <span className="text-xs font-medium text-muted">{detail.total_quantity} meals · {detail.request_count} requests</span>
            </div>
            {detail.description && <p className="text-sm text-olivecharcoal/85">{detail.description}</p>}
            {detail.handling_notes && (
              <div className="rounded-xl bg-papaya/60 p-3 text-xs text-olivecharcoal">
                <strong>Handling notes:</strong> {detail.handling_notes}
              </div>
            )}

            {/* Activity Timeline */}
            <div className="space-y-3 pt-2 border-t border-[#E6DFC5]">
              <h3 className="font-display text-base font-bold text-olivecharcoal">Batch Activity Timeline</h3>
              {(detail.events ?? []).length === 0 ? (
                <p className="text-xs text-muted">No timeline events yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {detail.events?.map((ev) => (
                    <div key={ev.id} className="flex items-start gap-2.5 text-xs">
                      <span className="mt-1 h-2 w-2 rounded-full bg-sage shrink-0" />
                      <div>
                        <p className="font-semibold text-olivecharcoal">{ev.title}</p>
                        <p className="text-muted">{ev.description}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2 pt-3 border-t border-[#E6DFC5]">
              {detail.status === "draft" && (
                <button onClick={() => publishDraft(detail.id)} className="btn-bronze flex-1">
                  Confirm Safety &amp; Publish
                </button>
              )}
              {["draft", "open", "allocated"].includes(detail.status) && (
                <button onClick={() => cancelBatch(detail.id)} className="btn-danger">
                  Cancel Batch
                </button>
              )}
              <button onClick={() => router.push("/provider/post")} className="btn-secondary">
                Repost
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
