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
        <h1 className="font-display text-3xl sm:text-[32px] font-bold text-[var(--text-primary)] tracking-tight">
          My Requests
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Track submitted requests, allocation outcomes, and confirm winning pickups within 5 minutes.
        </p>
      </div>

      {msg && <div className="taker-alert-ok">{msg}</div>}
      {err && <div className="taker-alert-err">{err}</div>}

      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold capitalize transition border ${
              tab === t
                ? "bg-[var(--primary)] text-[#080C0B] border-[var(--primary)]"
                : "bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border)] hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]"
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
            <Link href="/taker/explore" className="taker-btn-primary">
              Explore Food
            </Link>
          }
        />
      ) : (
        <div className="taker-card-static overflow-x-auto no-scrollbar">
          <table className="w-full text-sm">
            <thead className="bg-[var(--bg-sidebar)] text-left text-xs uppercase tracking-wider text-[var(--text-muted)] border-b border-[var(--border)]">
              <tr>
                <th className="px-5 py-3.5">Food</th>
                <th className="px-5 py-3.5">Provider</th>
                <th className="px-5 py-3.5">Requested</th>
                <th className="px-5 py-3.5">Allocated</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {rows.map((r) => (
                <tr
                  key={r.id}
                  className="hover:bg-[#202A25]/60 transition cursor-pointer"
                  onClick={() => setSelected(r)}
                >
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-3">
                      <img src={resolveFoodImage(r.batch_photo_url)} alt={r.batch_title} className="h-10 w-10 rounded-lg object-cover shrink-0 bg-[var(--bg-elevated)]" />
                      <div>
                        <p className="font-semibold text-[var(--text-primary)]">{r.batch_title}</p>
                        <p className="text-[11px] text-[var(--text-muted)] font-mono">REQ #{r.id}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3.5 text-[var(--text-secondary)]">{r.provider_name}</td>
                  <td className="px-5 py-3.5 font-semibold text-[var(--text-primary)]">{r.requested_meals} meals</td>
                  <td className="px-5 py-3.5 font-semibold text-[var(--primary)]">
                    {r.allocated_meals ? `${r.allocated_meals} meals` : "—"}
                  </td>
                  <td className="px-5 py-3.5"><TakerStatusPill status={r.status} /></td>
                  <td className="px-5 py-3.5 text-right">
                    <span className="text-xs font-semibold text-[var(--primary)] hover:underline">View Details</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Right-Side Request Details Drawer */}
      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-sm" onClick={() => setSelected(null)}>
          <div
            className="w-full max-w-md bg-[var(--bg-sidebar)] border-l border-[var(--border)] h-full shadow-2xl p-6 overflow-y-auto no-scrollbar space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-mono text-[var(--text-muted)]">Request #{selected.id}</p>
                <h2 className="font-display text-2xl font-bold text-[var(--text-primary)]">{selected.batch_title}</h2>
              </div>
              <button
                onClick={() => setSelected(null)}
                className="h-9 w-9 rounded-full bg-[var(--bg-elevated)] border border-[var(--border)] text-[var(--text-primary)] flex items-center justify-center hover:border-[var(--border-hover)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <TakerStatusPill status={selected.status} />
              {selected.status === "awaiting_confirmation" && selected.confirm_expires_at && (
                <ServerCountdown targetIso={selected.confirm_expires_at} prefix="Confirm in" variant="copper" />
              )}
            </div>

            <div className="rounded-[16px] bg-[var(--bg-card)] border border-[var(--border)] p-4 space-y-2.5 text-sm">
              <div className="flex justify-between"><span className="text-[var(--text-muted)]">Provider</span><strong className="text-[var(--text-primary)]">{selected.provider_name}</strong></div>
              <div className="flex justify-between"><span className="text-[var(--text-muted)]">Requested</span><strong className="text-[var(--text-primary)]">{selected.requested_meals} meals</strong></div>
              <div className="flex justify-between"><span className="text-[var(--text-muted)]">Allocated</span><strong className="text-[var(--primary)]">{selected.allocated_meals ? `${selected.allocated_meals} meals` : "Pending"}</strong></div>
              <div className="flex justify-between"><span className="text-[var(--text-muted)]">Urgency</span><strong className="capitalize text-[var(--text-primary)]">{selected.urgency_level}</strong></div>
            </div>

            {selected.status === "not_selected" && (
              <div className="rounded-[14px] bg-[var(--bg-elevated)] border border-[var(--border)] p-4 text-xs text-[var(--text-secondary)] leading-relaxed">
                This batch was allocated to other organizations. Allocation considers multiple factors and does not use first-come-first-served selection.
                <div className="pt-2">
                  <Link href="/taker/explore" className="font-semibold text-[var(--primary)] hover:underline">
                    Browse Available Food →
                  </Link>
                </div>
              </div>
            )}

            {selected.status === "awaiting_confirmation" && selected.allocation_id && (
              <div className="flex gap-2.5">
                <button onClick={() => confirm(selected.allocation_id!)} className="taker-btn-primary flex-1">
                  <Check className="h-4 w-4" /> Confirm Pickup
                </button>
                <button onClick={() => decline(selected.allocation_id!)} className="taker-btn-secondary">
                  Can&apos;t Make It
                </button>
              </div>
            )}

            <div className="space-y-2.5 pt-3 border-t border-[var(--border)]">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Lifecycle</p>
              {["Request Submitted", "Request Window Closed", "Allocation Result", "Pickup Confirmation", "Handover Verified"].map((step, idx) => {
                const done =
                  idx === 0 ||
                  (idx === 1 && selected.status !== "pending") ||
                  (idx === 2 && !["pending"].includes(selected.status)) ||
                  (idx === 3 && ["confirmed", "collected"].includes(selected.status)) ||
                  (idx === 4 && selected.status === "collected");
                return (
                  <div key={step} className="flex items-center gap-2.5 text-xs">
                    <span className={`h-2.5 w-2.5 rounded-full ${done ? "bg-[var(--primary)]" : "bg-[var(--border)]"}`} />
                    <span className={done ? "font-semibold text-[var(--text-primary)]" : "text-[var(--text-muted)]"}>{step}</span>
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
