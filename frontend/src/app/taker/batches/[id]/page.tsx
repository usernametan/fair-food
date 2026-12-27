"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, Clock, Flame, MapPin, ShieldCheck, Timer, Zap } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { ServerCountdown, resolveFoodImage } from "@/components/taker/TakerHelpers";

interface BatchDetail {
  id: number;
  title: string;
  provider_name: string;
  provider_verified: boolean;
  provider_phone: string;
  category: string;
  dietary_type: string;
  remaining_quantity: number;
  remaining_capacity: number;
  max_requestable: number;
  pickup_address: string;
  pickup_instructions: string;
  description: string;
  handling_notes: string;
  photo_url: string | null;
  pickup_end: string;
  request_window_ends_at: string;
  distance_km: number;
  eta_minutes: number;
  status: string;
  my_request: { requested_meals: number; urgency_level: string; status: string } | null;
}

const URGENCY_OPTIONS = [
  { key: "immediate", label: "Immediate", desc: "Needed within 1 hour", icon: Flame, hours: 0.8 },
  { key: "soon", label: "Soon", desc: "Needed within 2–3 hours", icon: Zap, hours: 2.5 },
  { key: "flexible", label: "Flexible", desc: "Within pickup window", icon: Timer, hours: 5 },
] as const;

export default function FoodBatchDetailsPage() {
  const params = useParams<{ id: string }>();
  const [batch, setBatch] = useState<BatchDetail | null>(null);
  const [meals, setMeals] = useState("50");
  const [urgency, setUrgency] = useState<"immediate" | "soon" | "flexible">("soon");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    try {
      const d = await apiFetch<BatchDetail>(`/api/v1/taker/batches/${params.id}`);
      setBatch(d);
      setMeals(String(Math.max(1, Math.min(d.max_requestable || 50, 80))));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not load batch");
    }
  }, [params.id]);

  useEffect(() => {
    load();
  }, [load]);

  const submitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!batch) return;
    setErr("");
    setSuccessMsg("");
    setBusy(true);
    try {
      const opt = URGENCY_OPTIONS.find((u) => u.key === urgency) || URGENCY_OPTIONS[1];
      const res = await apiFetch<{
        id: number;
        batch_title: string;
        requested_meals: number;
        status: string;
      }>(`/api/v1/taker/batches/${batch.id}/request`, {
        method: "POST",
        body: JSON.stringify({
          requested_meals: Number(meals),
          urgency_level: urgency,
          needed_within_hours: opt.hours,
          notes,
        }),
      });
      setSuccessMsg(
        `Request submitted for ${res.requested_meals} meals of "${res.batch_title}". Status: ${res.status}.`
      );
      await load();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Submission failed");
    } finally {
      setBusy(false);
    }
  };

  if (!batch) {
    return <p className="text-sm text-taker-brown/75 py-12">{err || "Loading food details..."}</p>;
  }

  return (
    <div className="space-y-6">
      <Link href="/taker/explore" className="inline-flex items-center gap-1.5 text-sm font-medium text-taker-brown hover:text-taker-brownDark">
        <ArrowLeft className="h-4 w-4" /> Back to Explore Food
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Food & Provider Info (60%) */}
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-[20px] overflow-hidden border border-taker-brown/12 shadow-editorial bg-taker-surface">
            <div className="aspect-[4/3] relative bg-taker-tea/40">
              <img src={resolveFoodImage(batch.photo_url, batch.category)} alt={batch.title} className="h-full w-full object-cover" />
              <span className="absolute top-4 left-4 rounded-full bg-taker-surface/95 px-3 py-1 text-xs font-semibold uppercase text-taker-brown">
                {batch.dietary_type === "veg" ? "Vegetarian" : "Non-Vegetarian"}
              </span>
            </div>
            <div className="p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h1 className="font-display text-3xl font-bold text-taker-brownDark">{batch.title}</h1>
                  <p className="text-sm text-taker-brown/75 capitalize mt-0.5">
                    {batch.category.replace("_", " ")} · {batch.remaining_quantity} meals available
                  </p>
                </div>
                <ServerCountdown targetIso={batch.request_window_ends_at} prefix="Closes in" />
              </div>

              {batch.description && <p className="text-sm text-taker-brown leading-relaxed">{batch.description}</p>}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-taker-brown/10 text-sm">
                <div className="rounded-[14px] bg-taker-cream/70 p-4 space-y-1">
                  <p className="text-xs font-semibold uppercase tracking-wider text-taker-brown/65">Handling Notes</p>
                  <p className="text-xs text-taker-brown">{batch.handling_notes || "Standard safe food handling."}</p>
                </div>
                <div className="rounded-[14px] bg-taker-tea/50 p-4 space-y-1">
                  <p className="text-xs font-semibold uppercase tracking-wider text-taker-brown/65">Pickup Instructions</p>
                  <p className="text-xs text-taker-brown">{batch.pickup_instructions || "Coordinate at main service desk."}</p>
                </div>
              </div>

              <div className="rounded-[14px] border border-taker-brown/12 p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-sm text-taker-brownDark flex items-center gap-1.5">
                    {batch.provider_name}
                    {batch.provider_verified && <CheckCircle2 className="h-4 w-4 text-[#556B2F]" />}
                  </p>
                  <p className="text-xs text-taker-brown/75 flex items-center gap-1 mt-0.5">
                    <MapPin className="h-3.5 w-3.5" /> {batch.pickup_address}
                  </p>
                </div>
                <div className="text-right text-xs text-taker-brown/80">
                  <p className="font-semibold">{batch.distance_km} km away</p>
                  <p className="inline-flex items-center gap-1"><Clock className="h-3 w-3" /> ~{Math.round(batch.eta_minutes)} min ETA</p>
                </div>
              </div>

              <p className="text-[11px] text-taker-brown/70 flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-taker-olive" />
                User feedback is not food-safety certification. Inspect food on handover.
              </p>
            </div>
          </div>
        </div>

        {/* Right: Sticky Request Food Form (40%) */}
        <div className="lg:col-span-5 lg:sticky lg:top-6">
          <div className="rounded-[20px] bg-taker-surface border border-taker-brown/15 p-6 shadow-editorial space-y-5">
            <h2 className="font-display text-2xl font-bold text-taker-brownDark">Request Food</h2>

            {successMsg && (
              <div className="rounded-[14px] bg-taker-tea border border-taker-olive p-4 text-xs text-taker-brownDark leading-relaxed">
                {successMsg}
              </div>
            )}
            {err && (
              <div className="rounded-[14px] bg-[#EED9D0] border border-[#D9B1A1] p-3 text-xs text-[#84432C]">
                {err}
              </div>
            )}

            {batch.my_request ? (
              <div className="rounded-[16px] bg-taker-tea/60 border border-taker-olive/60 p-5 space-y-2 text-sm">
                <p className="font-bold text-taker-brownDark">Request Already Submitted</p>
                <p className="text-xs text-taker-brown">
                  You requested <strong>{batch.my_request.requested_meals} meals</strong> ({batch.my_request.urgency_level} urgency).
                  Current status: <strong className="capitalize">{batch.my_request.status}</strong>.
                </p>
                <Link href="/taker/requests" className="inline-block pt-2 text-xs font-semibold text-taker-copper hover:underline">
                  Track in My Requests →
                </Link>
              </div>
            ) : batch.status !== "open" ? (
              <div className="rounded-[16px] bg-taker-cream p-5 text-sm text-taker-brown/80">
                This batch is no longer accepting new requests.
              </div>
            ) : (
              <form onSubmit={submitRequest} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-taker-brownDark mb-1.5">
                    Meals Needed (max {batch.max_requestable})
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, batch.max_requestable)}
                    required
                    className="w-full h-11 rounded-[12px] border border-taker-brown/20 bg-taker-cream/40 px-3.5 text-sm font-semibold text-taker-brownDark focus:outline-none focus:ring-2 focus:ring-taker-olive"
                    value={meals}
                    onChange={(e) => setMeals(e.target.value)}
                  />
                  <p className="mt-1 text-[11px] text-taker-brown/65">
                    Your remaining capacity: {batch.remaining_capacity} meals · Batch available: {batch.remaining_quantity} meals
                  </p>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-taker-brownDark">Urgency</label>
                  <div className="grid grid-cols-3 gap-2">
                    {URGENCY_OPTIONS.map((u) => {
                      const Icon = u.icon;
                      const sel = urgency === u.key;
                      return (
                        <button
                          key={u.key}
                          type="button"
                          onClick={() => setUrgency(u.key)}
                          className={`rounded-[12px] border p-2.5 text-left transition ${
                            sel
                              ? "bg-taker-tea border-taker-olive ring-1 ring-taker-olive"
                              : "bg-taker-cream/40 border-taker-brown/15 hover:bg-taker-tea/30"
                          }`}
                        >
                          <Icon className="h-4 w-4 text-taker-brownDark mb-1" />
                          <p className="text-xs font-semibold text-taker-brownDark">{u.label}</p>
                          <p className="text-[10px] text-taker-brown/70 leading-tight">{u.desc}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-taker-brownDark mb-1.5">Pickup Notes (optional)</label>
                  <textarea
                    rows={3}
                    className="w-full rounded-[12px] border border-taker-brown/20 bg-taker-cream/40 p-3 text-sm text-taker-brownDark focus:outline-none focus:ring-2 focus:ring-taker-olive"
                    placeholder="e.g. We will bring our own insulated containers..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>

                <div className="rounded-[12px] bg-taker-cream/70 p-3 text-[11px] text-taker-brown/80">
                  Submitting a request does not guarantee allocation. You&apos;ll be notified automatically when the 10-minute request window closes.
                </div>

                <button
                  type="submit"
                  disabled={busy || batch.max_requestable <= 0}
                  className="w-full h-12 rounded-[12px] bg-taker-copper text-white text-sm font-semibold hover:bg-taker-copperHover transition disabled:opacity-50"
                >
                  {busy ? "Submitting..." : "Submit Food Request"}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
