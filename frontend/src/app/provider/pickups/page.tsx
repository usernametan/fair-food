"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, FileText, MapPin, Phone, ShieldCheck, X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useLiveUpdates } from "@/lib/useLiveUpdates";
import { BatchStatusPill, formatFriendlyDate } from "@/components/provider/ProviderHelpers";

interface AllocRow {
  id: number;
  batch_id: number;
  batch_title: string;
  taker_name: string;
  taker_type: string;
  taker_address: string;
  taker_phone: string;
  allocated_meals: number;
  collected_meals: number | null;
  status: string;
  eta_minutes: number;
  distance_km: number;
  confirm_expires_at: string;
  collected_at: string | null;
}

interface Receipt {
  receipt_no: string;
  batch_id: number;
  batch_title: string;
  provider_name: string;
  taker_name: string;
  allocated_meals: number;
  collected_meals: number;
  distributed_meals: number;
  otp_verified: boolean;
  collected_at: string | null;
}

const FILTER_TABS = [
  "all",
  "awaiting_confirmation",
  "confirmed",
  "collected",
  "no_show",
  "expired",
];

export default function AllocationsAndPickupsPage() {
  const [allocs, setAllocs] = useState<AllocRow[]>([]);
  const [filter, setFilter] = useState("all");
  const [otpTarget, setOtpTarget] = useState<AllocRow | null>(null);
  const [otp, setOtp] = useState("");
  const [actualMeals, setActualMeals] = useState("");
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const q = filter !== "all" ? `?status=${filter}` : "";
    const data = await apiFetch<AllocRow[]>(`/api/v1/provider/allocations${q}`);
    setAllocs(data);
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  useLiveUpdates(load);

  const verifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpTarget) return;
    setErr("");
    try {
      const res = await apiFetch<{
        status: string;
        allocation_status: string;
        remaining_quantity: number;
        message: string;
      }>(`/api/v1/provider/allocations/${otpTarget.id}/handover`, {
        method: "POST",
        body: JSON.stringify({
          pickup_code: otp,
          collected_meals: Number(actualMeals),
        }),
      });
      setMsg(res.message || `Handover verified (${actualMeals} meals).`);
      setOtpTarget(null);
      setOtp("");
      await load();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Invalid OTP or handover failed");
    }
  };

  const reportNoShow = async (id: number) => {
    setErr("");
    try {
      await apiFetch(`/api/v1/provider/allocations/${id}/no-show`, { method: "POST" });
      setMsg("No-show reported. Remaining meals have been released for reallocation.");
      await load();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Could not report no-show");
    }
  };

  const viewReceipt = async (id: number) => {
    const r = await apiFetch<Receipt>(`/api/v1/provider/allocations/${id}/receipt`);
    setReceipt(r);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl sm:text-[34px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
          Allocations &amp; Pickups
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Track confirmed assignments, verify the taker&apos;s 4-digit OTP at handover, and record exact collected quantities.
        </p>
      </div>

      {msg && <div className="taker-alert-ok">{msg}</div>}
      {err && <div className="taker-alert-err">{err}</div>}

      <div className="flex flex-wrap gap-2">
        {FILTER_TABS.map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold capitalize transition border ${
              filter === s
                ? "bg-[var(--primary)] text-[#080C0B] border-[var(--primary)]"
                : "bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border)] hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]"
            }`}
          >
            {s.replaceAll("_", " ")}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {allocs.length === 0 ? (
          <div className="lg:col-span-2 taker-card-static p-10 text-center text-sm text-[var(--text-secondary)]">
            No pickups found for this filter.
          </div>
        ) : (
          allocs.map((a) => (
            <div key={a.id} className="taker-card p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-display text-xl font-bold text-[var(--text-primary)] truncate">
                    {a.batch_title}
                  </h3>
                  <p className="text-sm font-medium text-[var(--primary-soft)]">{a.taker_name}</p>
                </div>
                <BatchStatusPill status={a.status} />
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-[14px] bg-[#0D1412] border border-[var(--border)] p-3.5 text-xs">
                <div>
                  <p className="text-[var(--text-muted)]">Allocated</p>
                  <p className="font-display font-bold text-base text-[var(--text-primary)] tabular-nums">
                    {a.allocated_meals} meals
                  </p>
                </div>
                <div>
                  <p className="text-[var(--text-muted)]">Actual</p>
                  <p className="font-display font-bold text-base text-[var(--primary)] tabular-nums">
                    {a.collected_meals ?? "—"}
                  </p>
                </div>
                <div>
                  <p className="text-[var(--text-muted)]">ETA</p>
                  <p className="font-display font-bold text-base text-[var(--text-primary)] tabular-nums">
                    ~{Math.round(a.eta_minutes)}m
                  </p>
                </div>
              </div>

              <div className="text-xs text-[var(--text-secondary)] space-y-1.5">
                <p className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-[var(--primary)] shrink-0" />
                  <span className="truncate">{a.taker_address}</span>
                </p>
                {a.taker_phone && (
                  <p className="flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-[var(--primary)] shrink-0" /> {a.taker_phone}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                {["confirmed", "on_the_way", "arrived"].includes(a.status) && (
                  <>
                    <button
                      onClick={() => {
                        setOtpTarget(a);
                        setActualMeals(String(a.allocated_meals));
                      }}
                      className="taker-btn-primary !py-2 !px-4 !text-xs"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Verify OTP &amp; Handover
                    </button>
                    <button
                      onClick={() => reportNoShow(a.id)}
                      className="taker-btn-secondary !py-2 !px-3.5 !text-xs"
                    >
                      Report No-show
                    </button>
                  </>
                )}
                {a.status === "collected" && (
                  <button
                    onClick={() => viewReceipt(a.id)}
                    className="taker-btn-secondary !py-2 !px-4 !text-xs"
                  >
                    <FileText className="h-3.5 w-3.5" /> Digital Receipt
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* OTP Handover Modal */}
      {otpTarget && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={verifyOtp}
            className="taker-card-static p-6 w-full max-w-sm space-y-4 !bg-[#101716] !border-[var(--border-hover)]"
          >
            <div className="flex justify-between items-start gap-2">
              <div>
                <h3 className="font-display text-xl font-bold text-[var(--text-primary)]">
                  Verify Pickup OTP
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  {otpTarget.taker_name} · {otpTarget.batch_title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOtpTarget(null)}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                4-Digit Pickup Code
              </label>
              <input
                required
                maxLength={4}
                className="taker-input text-center text-2xl font-bold tracking-[0.4em] tabular-nums"
                placeholder="0000"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Actual Meals Handed Over (max {otpTarget.allocated_meals})
              </label>
              <input
                type="number"
                min={0}
                max={otpTarget.allocated_meals}
                className="taker-input font-semibold tabular-nums"
                value={actualMeals}
                onChange={(e) => setActualMeals(e.target.value)}
              />
              {Number(actualMeals) < otpTarget.allocated_meals && (
                <p className="mt-1.5 text-[11px] text-[var(--warning)]">
                  This will be recorded as a partial handover.
                </p>
              )}
            </div>
            <button type="submit" className="taker-btn-primary w-full">
              Complete &amp; Verify Handover
            </button>
          </form>
        </div>
      )}

      {/* Digital Receipt Modal */}
      {receipt && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="taker-card-static p-6 w-full max-w-md space-y-4 !bg-[#101716] !border-[var(--border-hover)]">
            <div className="flex justify-between items-start border-b border-[var(--border)] pb-3">
              <div>
                <p className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                  {receipt.receipt_no}
                </p>
                <h3 className="font-display text-2xl font-bold text-[var(--text-primary)]">
                  Handover Receipt
                </h3>
              </div>
              <button
                onClick={() => setReceipt(null)}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between gap-2">
                <span className="text-[var(--text-muted)]">Batch</span>
                <strong className="text-[var(--text-primary)] text-right">{receipt.batch_title}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--text-muted)]">Provider</span>
                <strong className="text-[var(--text-primary)] text-right">{receipt.provider_name}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--text-muted)]">Recipient</span>
                <strong className="text-[var(--text-primary)] text-right">{receipt.taker_name}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--text-muted)]">Allocated</span>
                <strong className="text-[var(--text-primary)] tabular-nums">{receipt.allocated_meals} meals</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--text-muted)]">Collected</span>
                <strong className="text-[var(--primary)] tabular-nums">{receipt.collected_meals} meals</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--text-muted)]">Timestamp</span>
                <span className="text-[var(--text-secondary)]">{formatFriendlyDate(receipt.collected_at)}</span>
              </div>
            </div>
            <div className="taker-alert-ok flex items-center gap-2 font-semibold !text-xs">
              <ShieldCheck className="h-4 w-4 text-[var(--primary)]" /> OTP Verified Handover
            </div>
            <button onClick={() => window.print()} className="taker-btn-secondary w-full">
              Print / Save PDF
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
