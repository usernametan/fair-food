"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Check, X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useLiveUpdates } from "@/lib/useLiveUpdates";
import {
  ServerCountdown,
  TakerEmptyState,
  TakerStatusPill,
  resolveFoodImage,
} from "@/components/taker/TakerHelpers";

interface ReqRow {
  id: number;
  batch_id: number;
  batch_title: string;
  batch_photo_url: string | null;
  provider_name: string;
  requested_meals: number;
  allocated_meals: number | null;
  urgency_level: string;
  notes: string;
  status: string;
  allocation_id: number | null;
  confirm_expires_at: string | null;
  created_at: string;
}

const TABS = ["all", "pending", "awaiting_confirmation", "confirmed", "collected", "not_selected", "cancelled"];

export default function MyRequestsPage() {
  const [rows, setRows] = useState<ReqRow[]>([]);
  const [tab, setTab] = useState("all");
  const [selected, setSelected] = useState<ReqRow | null>(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const q = tab !== "all" ? `?status=${tab}` : "";
    const data = await apiFetch<ReqRow[]>(`/api/v1/taker/requests${q}`);
    setRows(data);
  }, [tab]);

  useEffect(() => {
    load();
  }, [load]);

  useLiveUpdates(load);

  const confirm = async (allocId: number) => {
    setErr("");
    try {
      const r = await apiFetch<{ pickup_code: string }>(`/api/v1/taker/allocations/${allocId}/confirm`, { method: "POST" });
      setMsg(`Pickup confirmed! Your 4-digit OTP is ${r.pickup_code}`);
      setSelected(null);
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not confirm");
    }
  };

  const decline = async (allocId: number) => {
    setErr("");
    try {
      await apiFetch(`/api/v1/taker/allocations/${allocId}/decline`, { method: "POST" });
      setMsg("Allocation released so another organization can collect it.");
      setSelected(null);
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not release");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-taker-brownDark">My Requests</h1>
        <p className="mt-1 text-sm text-taker-brown/75">
          Track submitted requests, allocation outcomes, and confirm winning pickups within 5 minutes.
        </p>
      </div>

      {msg && <div className="rounded-[14px] bg-taker-tea border border-taker-olive px-4 py-3 text-sm text-taker-brownDark">{msg}</div>}
      {err && <div className="rounded-[14px] bg-[#EED9D0] border border-[#D9B1A1] px-4 py-3 text-sm text-[#84432C]">{err}</div>}

      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold capitalize transition ${
              tab === t ? "bg-taker-brown text-taker-cream" : "bg-taker-tea/70 text-taker-brown hover:bg-taker-olive/40"
            }`}
          >
            {t.replaceAll("_", " ")}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <TakerEmptyState
          title="You haven't submitted any food requests yet."
          description="Explore nearby surplus food and submit your first request."
          action={
            <Link href="/taker/explore" className="inline-flex rounded-[12px] bg-taker-copper px-5 py-2.5 text-sm font-semibold text-white hover:bg-taker-copperHover transition">
              Explore Food
            </Link>
          }
        />
      ) : (
        <div className="rounded-[20px] bg-taker-surface border border-taker-brown/12 overflow-x-auto shadow-editorial">
          <table className="w-full text-sm">
            <thead className="bg-taker-tea/55 text-left text-xs uppercase tracking-wider text-taker-brown/80">
              <tr>
                <th className="px-5 py-3.5">Food</th>
                <th className="px-5 py-3.5">Provider</th>
                <th className="px-5 py-3.5">Requested</th>
                <th className="px-5 py-3.5">Allocated</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-taker-brown/10">
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-taker-cream/60 transition cursor-pointer" onClick={() => setSelected(r)}>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-3">
                      <img src={resolveFoodImage(r.batch_photo_url)} alt={r.batch_title} className="h-10 w-10 rounded-lg object-cover shrink-0" />
                      <div>
                        <p className="font-semibold text-taker-brownDark">{r.batch_title}</p>
                        <p className="text-[11px] text-taker-brown/65 font-mono">REQ #{r.id}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3.5 text-taker-brown/85">{r.provider_name}</td>
                  <td className="px-5 py-3.5 font-semibold">{r.requested_meals} meals</td>
                  <td className="px-5 py-3.5 font-semibold text-[#49572B]">{r.allocated_meals ? `${r.allocated_meals} meals` : "—"}</td>
                  <td className="px-5 py-3.5"><TakerStatusPill status={r.status} /></td>
                  <td className="px-5 py-3.5 text-right">
                    <span className="text-xs font-semibold text-taker-copper hover:underline">View Details</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Right-Side Request Details Drawer */}
      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end bg-taker-brownDark/40">
          <div className="w-full max-w-md bg-taker-cream h-full shadow-2xl p-6 overflow-y-auto space-y-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-mono text-taker-brown/70">Request #{selected.id}</p>
                <h2 className="font-display text-2xl font-bold text-taker-brownDark">{selected.batch_title}</h2>
              </div>
              <button onClick={() => setSelected(null)} className="h-9 w-9 rounded-full bg-taker-surface border border-taker-brown/15 flex items-center justify-center">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <TakerStatusPill status={selected.status} />
              {selected.status === "awaiting_confirmation" && selected.confirm_expires_at && (
                <ServerCountdown targetIso={selected.confirm_expires_at} prefix="Confirm in" variant="copper" />
              )}
            </div>

            <div className="rounded-[16px] bg-taker-surface border border-taker-brown/12 p-4 space-y-2 text-sm">
              <div className="flex justify-between"><span className="text-taker-brown/70">Provider</span><strong>{selected.provider_name}</strong></div>
              <div className="flex justify-between"><span className="text-taker-brown/70">Requested</span><strong>{selected.requested_meals} meals</strong></div>
              <div className="flex justify-between"><span className="text-taker-brown/70">Allocated</span><strong>{selected.allocated_meals ? `${selected.allocated_meals} meals` : "Pending"}</strong></div>
              <div className="flex justify-between"><span className="text-taker-brown/70">Urgency</span><strong className="capitalize">{selected.urgency_level}</strong></div>
            </div>

            {selected.status === "not_selected" && (
              <div className="rounded-[14px] bg-taker-tea/60 p-4 text-xs text-taker-brown leading-relaxed">
                This batch was allocated to other organizations. Allocation considers multiple factors and does not use first-come-first-served selection.
                <div className="pt-2">
                  <Link href="/taker/explore" className="font-semibold text-taker-copper hover:underline">Browse Available Food →</Link>
                </div>
              </div>
            )}

            {selected.status === "awaiting_confirmation" && selected.allocation_id && (
              <div className="flex gap-2.5">
                <button onClick={() => confirm(selected.allocation_id!)} className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-[12px] bg-taker-copper py-2.5 text-sm font-semibold text-white hover:bg-taker-copperHover transition">
                  <Check className="h-4 w-4" /> Confirm Pickup
                </button>
                <button onClick={() => decline(selected.allocation_id!)} className="inline-flex items-center justify-center gap-1.5 rounded-[12px] border border-taker-brown/20 bg-taker-surface px-4 py-2.5 text-sm font-medium text-taker-brown hover:bg-taker-tea/50 transition">
                  Can&apos;t Make It
                </button>
              </div>
            )}

            {/* Simple Lifecycle */}
            <div className="space-y-2.5 pt-2 border-t border-taker-brown/10">
              <p className="text-xs font-semibold uppercase tracking-wider text-taker-brown/70">Lifecycle</p>
              {["Request Submitted", "Request Window Closed", "Allocation Result", "Pickup Confirmation", "Handover Verified"].map((step, idx) => {
                const done =
                  idx === 0 ||
                  (idx === 1 && selected.status !== "pending") ||
                  (idx === 2 && !["pending"].includes(selected.status)) ||
                  (idx === 3 && ["confirmed", "collected"].includes(selected.status)) ||
                  (idx === 4 && selected.status === "collected");
                return (
                  <div key={step} className="flex items-center gap-2.5 text-xs">
                    <span className={`h-2.5 w-2.5 rounded-full ${done ? "bg-taker-olive" : "bg-taker-brown/20"}`} />
                    <span className={done ? "font-semibold text-taker-brownDark" : "text-taker-brown/55"}>{step}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
