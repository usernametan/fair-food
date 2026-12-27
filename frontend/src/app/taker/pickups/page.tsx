"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, ExternalLink, MapPin, Phone, Star, X } from "lucide-react";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import { useLiveUpdates } from "@/lib/useLiveUpdates";
import { LiveMap } from "@/components/LiveMap";
import {
  ServerCountdown,
  TakerEmptyState,
  TakerStatusPill,
  resolveFoodImage,
} from "@/components/taker/TakerHelpers";
import { DarkSelect } from "@/components/taker/DarkSelect";

interface PickupRow {
  id: number;
  batch_id: number;
  batch_title: string;
  batch_category: string;
  batch_photo_url: string | null;
  provider_name: string;
  provider_phone: string;
  pickup_address: string;
  pickup_instructions: string;
  pickup_lat: number;
  pickup_lng: number;
  allocated_meals: number;
  collected_meals: number | null;
  pickup_code: string | null;
  status: string;
  confirm_expires_at: string;
  distance_km: number;
  eta_minutes: number;
  assigned_coordinator: string | null;
  is_rated: boolean;
}

export default function PickupManagementPage() {
  const [pickups, setPickups] = useState<PickupRow[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [team, setTeam] = useState<{ id: number; full_name: string }[]>([]);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const [p, t] = await Promise.all([
      apiFetch<PickupRow[]>("/api/v1/taker/pickups"),
      apiFetch<{ id: number; full_name: string }[]>("/api/v1/taker/team"),
    ]);
    setPickups(p);
    setTeam(t);
    setSelectedId((prev) => prev ?? (p[0]?.id ?? null));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useLiveUpdates(load);

  const selected = pickups.find((p) => p.id === selectedId) || pickups[0] || null;

  const confirm = async (id: number) => {
    setErr("");
    try {
      const r = await apiFetch<{ pickup_code: string }>(`/api/v1/taker/allocations/${id}/confirm`, { method: "POST" });
      setMsg(`Confirmed! Show OTP ${r.pickup_code} at handover.`);
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not confirm pickup");
    }
  };

  const decline = async (id: number) => {
    setErr("");
    try {
      await apiFetch(`/api/v1/taker/allocations/${id}/decline`, { method: "POST" });
      setMsg("Allocation released for another organization.");
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not decline");
    }
  };

  const assignCoord = async (allocId: number, name: string) => {
    await apiFetch(`/api/v1/taker/allocations/${allocId}/coordinator`, {
      method: "POST",
      body: JSON.stringify({ coordinator_name: name }),
    });
    setMsg(`Assigned ${name} to this pickup.`);
    await load();
  };

  const actionReq = pickups.filter((p) => p.status === "awaiting_confirmation").length;
  const confirmed = pickups.filter((p) => p.status === "confirmed").length;
  const collected = pickups.filter((p) => p.status === "collected").length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl sm:text-[32px] font-bold text-[var(--text-primary)] tracking-tight">
          Pickup Management
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Confirm allocations within 5 minutes, coordinate collection, and show your 4-digit OTP at handover.
        </p>
      </div>

      {msg && <div className="taker-alert-ok">{msg}</div>}
      {err && <div className="taker-alert-err">{err}</div>}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="taker-card p-5 border-[#574124]">
          <p className="text-xs text-[var(--text-muted)]">Action Required</p>
          <p className="font-display text-3xl font-bold text-[var(--warning)] mt-1">{actionReq}</p>
        </div>
        <div className="taker-card p-5">
          <p className="text-xs text-[var(--text-muted)]">Confirmed Pickups</p>
          <p className="font-display text-3xl font-bold text-[var(--primary)] mt-1">{confirmed}</p>
        </div>
        <div className="taker-card p-5">
          <p className="text-xs text-[var(--text-muted)]">Collected</p>
          <p className="font-display text-3xl font-bold text-[var(--primary-soft)] mt-1">{collected}</p>
        </div>
        <div className="taker-card p-5">
          <p className="text-xs text-[var(--text-muted)]">Total Records</p>
          <p className="font-display text-3xl font-bold text-[var(--text-primary)] mt-1">{pickups.length}</p>
        </div>
      </div>

      {pickups.length === 0 ? (
        <TakerEmptyState title="No upcoming pickups." description="Your confirmed food collections will appear here." />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.4fr] gap-5 items-start">
          {/* Left: Pickup List */}
          <div className="space-y-3">
            {pickups.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedId(p.id)}
                className={`w-full text-left rounded-[16px] border p-4 flex items-center gap-3.5 transition ${
                  selected?.id === p.id
                    ? "bg-[var(--bg-elevated)] border-[var(--primary)]"
                    : "bg-[var(--bg-card)] border-[var(--border)] hover:border-[var(--border-hover)]"
                }`}
              >
                <img
                  src={resolveFoodImage(p.batch_photo_url, p.batch_category)}
                  alt={p.batch_title}
                  className="h-14 w-14 rounded-[12px] object-cover shrink-0 bg-[var(--bg-sidebar)]"
                />
                <div className="flex-1 min-w-0">
                  <p className="font-display font-bold text-sm text-[var(--text-primary)] truncate">{p.batch_title}</p>
                  <p className="text-xs text-[var(--text-secondary)] truncate">{p.provider_name} · {p.allocated_meals} meals</p>
                  <div className="mt-1.5"><TakerStatusPill status={p.status} /></div>
                </div>
              </button>
            ))}
          </div>

          {/* Right: Selected Pickup Details + OTP Card */}
          {selected && (
            <div className="taker-card-static p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl font-bold text-[var(--text-primary)]">{selected.batch_title}</h2>
                  <p className="text-sm text-[var(--text-secondary)]">
                    {selected.provider_name} · {selected.allocated_meals} meals · {selected.distance_km} km (~{Math.round(selected.eta_minutes)} min)
                  </p>
                </div>
                <TakerStatusPill status={selected.status} />
              </div>

              {selected.status === "awaiting_confirmation" && (
                <div className="rounded-[16px] bg-[#2D2315] border border-[#5C4422] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-bold text-[var(--warning)]">Please confirm within 5 minutes</p>
                    <ServerCountdown targetIso={selected.confirm_expires_at} prefix="Expires in" variant="copper" />
                  </div>
                  <div className="flex gap-2.5">
                    <button onClick={() => confirm(selected.id)} className="taker-btn-primary">
                      <Check className="h-4 w-4" /> Confirm Pickup
                    </button>
                    <button onClick={() => decline(selected.id)} className="taker-btn-secondary">
                      <X className="h-4 w-4" /> Can&apos;t Make It
                    </button>
                  </div>
                </div>
              )}

              {selected.pickup_code && (
                <div className="rounded-[18px] bg-[var(--bg-elevated)] border border-[var(--border-hover)] p-5 space-y-3">
                  <p className="text-xs uppercase tracking-[0.16em] text-[var(--primary)] font-semibold text-center">
                    4-Digit Pickup Verification OTP
                  </p>
                  <div className="flex items-center justify-center gap-3">
                    {selected.pickup_code.split("").map((digit, i) => (
                      <span
                        key={i}
                        className="h-14 w-12 rounded-[12px] bg-[var(--bg-primary)] border border-[var(--border-hover)] text-[var(--primary)] font-display text-3xl font-bold flex items-center justify-center tabular-nums"
                      >
                        {digit}
                      </span>
                    ))}
                  </div>
                  <p className="text-xs text-center text-[var(--text-secondary)]">
                    Share this code with <strong className="text-[var(--text-primary)]">{selected.provider_name}</strong> at handover to verify your pickup.
                  </p>
                </div>
              )}

              {selected.status === "collected" && (
                <div className="rounded-[14px] bg-[#1D2D1E] border border-[var(--border-hover)] p-4 flex items-center justify-between">
                  <span className="text-sm font-semibold text-[var(--primary)]">
                    Collection Completed ({selected.collected_meals ?? selected.allocated_meals} meals)
                  </span>
                  {!selected.is_rated && (
                    <Link href="/taker/feedback" className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary-soft)] hover:underline">
                      <Star className="h-3.5 w-3.5" /> Rate Food →
                    </Link>
                  )}
                </div>
              )}

              <div className="space-y-3 text-sm">
                <p className="flex items-center gap-2 text-[var(--text-secondary)]">
                  <MapPin className="h-4 w-4 text-[var(--primary)] shrink-0" /> {selected.pickup_address}
                </p>
                {selected.provider_phone && (
                  <p className="flex items-center gap-2 text-[var(--text-secondary)]">
                    <Phone className="h-4 w-4 text-[var(--primary)] shrink-0" /> {selected.provider_phone}
                  </p>
                )}
                {selected.pickup_instructions && (
                  <p className="text-xs bg-[var(--bg-sidebar)] border border-[var(--border)] rounded-[12px] p-3 text-[var(--text-secondary)]">
                    <strong className="text-[var(--text-primary)]">Instructions:</strong> {selected.pickup_instructions}
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  {team.length > 0 && (
                    <div className="text-xs text-[var(--text-secondary)] flex items-center gap-2">
                      <span>Coordinator:</span>
                      <DarkSelect
                        size="sm"
                        className="min-w-[160px]"
                        aria-label="Assign coordinator"
                        value={selected.assigned_coordinator || ""}
                        onChange={(val) => assignCoord(selected.id, val)}
                        options={[
                          { value: "", label: "Unassigned" },
                          ...team.map((m) => ({ value: m.full_name, label: m.full_name })),
                        ]}
                      />
                    </div>
                  )}
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${selected.pickup_lat},${selected.pickup_lng}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--primary)] hover:underline"
                  >
                    Open in Google Maps <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>

              <div className="rounded-[16px] overflow-hidden border border-[var(--border)]">
                <LiveMap
                  markers={[{ id: `p-${selected.id}`, lat: selected.pickup_lat, lng: selected.pickup_lng, label: selected.provider_name, kind: "provider" }]}
                  height={200}
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
