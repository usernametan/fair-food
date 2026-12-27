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
      const res = await apiFetch<{ partial: boolean; collected_meals: number }>(
        `/api/v1/provider/allocations/${otpTarget.id}/handover`,
        {
          method: "POST",
          body: JSON.stringify({
            pickup_code: otp,
            collected_meals: Number(actualMeals),
          }),
        }
      );
      setMsg(
        res.partial
          ? `Partial handover verified (${res.collected_meals} meals).`
          : `Handover completed and verified (${res.collected_meals} meals).`
      );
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
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-olivecharcoal">
          Allocations &amp; Pickups
        </h1>
        <p className="mt-1 text-sm text-muted">
          Track confirmed assignments, verify the taker&apos;s 4-digit OTP at handover, and record exact collected quantities.
        </p>
      </div>

      {msg && <div className="rounded-xl bg-[#E2EAD1] border border-[#C5D3A8] px-4 py-3 text-sm text-[#3F5328]">{msg}</div>}
      {err && <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-terracotta">{err}</div>}

      <div className="flex flex-wrap gap-2">
        {["all", "awaiting_confirmation", "confirmed", "collected", "no_show", "expired"].map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold capitalize transition ${
              filter === s ? "bg-olivecharcoal text-cornsilk" : "bg-beige/70 text-olivecharcoal hover:bg-beige"
            }`}
          >
            {s.replaceAll("_", " ")}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {allocs.length === 0 ? (
          <div className="lg:col-span-2 provider-card p-8 text-center text-sm text-muted">
            No pickups found for this filter.
          </div>
        ) : (
          allocs.map((a) => (
            <div key={a.id} className="provider-card p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-display text-xl font-bold text-olivecharcoal">{a.batch_title}</h3>
                  <p className="text-sm font-medium text-sage-dark">{a.taker_name}</p>
                </div>
                <BatchStatusPill status={a.status} />
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-xl bg-cornsilk border border-[#EAE3C9] p-3 text-xs">
                <div>
                  <p className="text-muted">Allocated</p>
                  <p className="font-display font-bold text-base text-olivecharcoal">{a.allocated_meals} meals</p>
                </div>
                <div>
                  <p className="text-muted">Actual</p>
                  <p className="font-display font-bold text-base text-sage-dark">{a.collected_meals ?? "—"}</p>
                </div>
                <div>
                  <p className="text-muted">ETA</p>
                  <p className="font-display font-bold text-base text-olivecharcoal">~{Math.round(a.eta_minutes)}m</p>
                </div>
              </div>

              <div className="text-xs text-muted space-y-1">
                <p className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" /> {a.taker_address}</p>
                {a.taker_phone && <p className="flex items-center gap-1.5"><Phone className="h-3.5 w-3.5" /> {a.taker_phone}</p>}
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                {["confirmed", "on_the_way", "arrived"].includes(a.status) && (
                  <>
                    <button
                      onClick={() => {
                        setOtpTarget(a);
                        setActualMeals(String(a.allocated_meals));
                      }}
                      className="btn-bronze !py-2 !px-4 !text-xs"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Verify OTP &amp; Handover
                    </button>
                    <button onClick={() => reportNoShow(a.id)} className="btn-secondary !py-2 !px-3 !text-xs">
                      Report No-show
                    </button>
                  </>
                )}
                {a.status === "collected" && (
                  <button onClick={() => viewReceipt(a.id)} className="btn-secondary !py-2 !px-4 !text-xs">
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
        <div className="fixed inset-0 z-50 bg-olivecharcoal/40 backdrop-blur-[1px] flex items-center justify-center p-4">
          <form onSubmit={verifyOtp} className="provider-card p-6 w-full max-w-sm space-y-4">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="font-display text-xl font-bold">Verify Pickup OTP</h3>
                <p className="text-xs text-muted">{otpTarget.taker_name} · {otpTarget.batch_title}</p>
              </div>
              <button type="button" onClick={() => setOtpTarget(null)}><X className="h-5 w-5 text-muted" /></button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-olivecharcoal mb-1">4-Digit Pickup Code</label>
              <input
                required
                maxLength={4}
                className="input text-center text-2xl font-bold tracking-[0.4em]"
                placeholder="0000"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-olivecharcoal mb-1">
                Actual Meals Handed Over (max {otpTarget.allocated_meals})
              </label>
              <input
                type="number"
                min={0}
                max={otpTarget.allocated_meals}
                className="input font-semibold"
                value={actualMeals}
                onChange={(e) => setActualMeals(e.target.value)}
              />
              {Number(actualMeals) < otpTarget.allocated_meals && (
                <p className="mt-1 text-[11px] text-bronze-dark">This will be recorded as a partial handover.</p>
              )}
            </div>
            <button type="submit" className="btn-bronze w-full">Complete &amp; Verify Handover</button>
          </form>
        </div>
      )}

      {/* Digital Receipt Modal */}
      {receipt && (
        <div className="fixed inset-0 z-50 bg-olivecharcoal/40 flex items-center justify-center p-4">
          <div className="provider-card p-6 w-full max-w-md space-y-4 bg-cornsilk">
            <div className="flex justify-between items-start border-b border-[#E6DFC5] pb-3">
              <div>
                <p className="text-[10px] font-mono uppercase tracking-wider text-muted">{receipt.receipt_no}</p>
                <h3 className="font-display text-2xl font-bold text-olivecharcoal">Handover Receipt</h3>
              </div>
              <button onClick={() => setReceipt(null)}><X className="h-5 w-5 text-muted" /></button>
            </div>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between"><span className="text-muted">Batch</span><strong>{receipt.batch_title}</strong></div>
              <div className="flex justify-between"><span className="text-muted">Provider</span><strong>{receipt.provider_name}</strong></div>
              <div className="flex justify-between"><span className="text-muted">Recipient</span><strong>{receipt.taker_name}</strong></div>
              <div className="flex justify-between"><span className="text-muted">Allocated</span><strong>{receipt.allocated_meals} meals</strong></div>
              <div className="flex justify-between"><span className="text-muted">Collected</span><strong className="text-sage-dark">{receipt.collected_meals} meals</strong></div>
              <div className="flex justify-between"><span className="text-muted">Timestamp</span><span>{formatFriendlyDate(receipt.collected_at)}</span></div>
            </div>
            <div className="rounded-xl bg-[#E2EAD1] px-3.5 py-2 text-xs font-semibold text-[#3F5328] flex items-center gap-2">
              <ShieldCheck className="h-4 w-4" /> OTP Verified Handover
            </div>
            <button onClick={() => window.print()} className="btn-secondary w-full">Print / Save PDF</button>
          </div>
        </div>
      )}
    </div>
  );
}
