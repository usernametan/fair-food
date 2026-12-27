"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Pause, Play, RefreshCw, Save, Sliders, Zap } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useLiveUpdates } from "@/lib/useLiveUpdates";
import { LiveMap, type MapMarker } from "@/components/LiveMap";
import { Countdown } from "@/components/Countdown";

interface AdminLive {
  kpis: {
    total_batches: number;
    open_batches: number;
    pending_requests: number;
    awaiting_confirmation: number;
    active_allocations: number;
    completed_allocations: number;
    total_meals_listed: number;
    total_meals_allocated: number;
    total_meals_collected: number;
    utilization_pct: number;
    fairness_disparity_g: number;
    reported_issues_count: number;
  };
  batches: {
    id: number;
    title: string;
    provider_organization: string;
    dietary_type: string;
    total_quantity: number;
    remaining_quantity: number;
    status: string;
    auto_allocate_paused: boolean;
    request_window_ends_at: string;
    latitude: number;
    longitude: number;
    requests: { id: number; taker_id: number; taker_organization: string; requested_meals: number; urgency_level: string; status: string }[];
    allocations: { id: number; taker_id: number; taker_organization: string; allocated_meals: number; pickup_code: string; status: string; is_manual_override: boolean; priority_score: number | null; eta_minutes: number | null }[];
  }[];
  takers: { id: number; organization_name: string; latitude: number; longitude: number; reliability_score: number }[];
  providers: { id: number; organization_name: string; latitude: number; longitude: number; quality_score: number }[];
  reported_issues: { feedback_id: number; allocation_id: number; target_role: string; comment: string | null }[];
}

interface EngineConfig {
  request_window_minutes: number;
  confirmation_ttl_minutes: number;
  weight_urgency: number;
  weight_demand: number;
  weight_fairness: number;
  weight_travel: number;
  weight_quality: number;
  weight_reliability: number;
  split_penalty_k: number;
  logistics_weight_mu: number;
  min_pickup_base_meals: number;
}

interface AuditEntry {
  id: number;
  actor_email: string;
  action: string;
  target_type: string;
  target_id: number | null;
  reason: string;
  created_at: string;
}

export default function AdminControlCenter() {
  const { user, loading } = useAuth();
  const [live, setLive] = useState<AdminLive | null>(null);
  const [cfg, setCfg] = useState<EngineConfig | null>(null);
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [tab, setTab] = useState<"monitor" | "rules" | "audit">("monitor");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    if (!user || user.role !== "admin") return;
    try {
      const [l, c, a] = await Promise.all([
        apiFetch<AdminLive>("/api/v1/admin/live"),
        apiFetch<EngineConfig>("/api/v1/admin/engine-config"),
        apiFetch<AuditEntry[]>("/api/v1/admin/audit-logs"),
      ]);
      setLive(l);
      setCfg(c);
      setLogs(a);
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Failed to load admin console");
    }
  }, [user]);

  useEffect(() => { load(); }, [load]);
  useLiveUpdates(load);

  const saveRules = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cfg) return;
    setErr(""); setMsg("");
    try {
      await apiFetch("/api/v1/admin/engine-config", { method: "PUT", body: JSON.stringify(cfg) });
      setMsg("Engine rules updated live and logged to audit trail.");
      await load();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Save failed");
    }
  };

  const forceAllocate = async (batchId: number) => {
    setErr("");
    try {
      await apiFetch(`/api/v1/admin/batches/${batchId}/force-allocate`, {
        method: "POST",
        body: JSON.stringify({ reason: "Admin triggered early allocation" }),
      });
      setMsg(`Batch #${batchId} allocated early.`);
      await load();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Force allocate failed");
    }
  };

  const togglePause = async (batchId: number) => {
    setErr("");
    try {
      await apiFetch(`/api/v1/admin/batches/${batchId}/toggle-pause`, { method: "POST" });
      await load();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Toggle pause failed");
    }
  };

  const cancelAlloc = async (allocId: number) => {
    setErr("");
    try {
      await apiFetch(`/api/v1/admin/allocations/${allocId}/cancel`, {
        method: "POST",
        body: JSON.stringify({ reason: "Cancelled manually by admin" }),
      });
      setMsg(`Allocation #${allocId} cancelled & meals released.`);
      await load();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Cancel allocation failed");
    }
  };

  const reassignAlloc = async (allocId: number, newTakerId: number) => {
    setErr("");
    try {
      await apiFetch(`/api/v1/admin/allocations/${allocId}/override`, {
        method: "PATCH",
        body: JSON.stringify({ taker_id: newTakerId, reason: "Manual taker reassignment by admin" }),
      });
      setMsg(`Allocation #${allocId} reassigned.`);
      await load();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Reassignment failed");
    }
  };

  const markers: MapMarker[] = useMemo(() => {
    if (!live) return [];
    const m: MapMarker[] = [];
    live.batches.forEach((b) => {
      if (b.status === "open") {
        m.push({ id: `b-${b.id}`, lat: b.latitude, lng: b.longitude, label: b.title, sublabel: `OPEN · ${b.requests.length} requests`, kind: "open_batch" });
      }
    });
    live.providers.forEach((p) => m.push({ id: `p-${p.id}`, lat: p.latitude, lng: p.longitude, label: p.organization_name, sublabel: `Provider (Q: ${p.quality_score})`, kind: "provider" }));
    live.takers.forEach((t) => m.push({ id: `t-${t.id}`, lat: t.latitude, lng: t.longitude, label: t.organization_name, sublabel: `Taker (R: ${t.reliability_score})`, kind: "taker" }));
    return m;
  }, [live]);

  if (loading) return <p className="text-center py-12 text-sm text-muted">Loading...</p>;
  if (!user || user.role !== "admin") {
    return <div className="card p-8 text-center max-w-md mx-auto my-12 text-sm text-muted">Admin login required (/admin/login).</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-wider text-muted font-mono">Admin Control Center</p>
          <h1 className="font-serif text-4xl font-semibold">Live Operations &amp; Engine Rules</h1>
        </div>
        <div className="flex items-center gap-2">
          {(["monitor", "rules", "audit"] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={`px-3.5 py-2 rounded-xl text-xs font-medium capitalize ${tab === t ? "bg-ink text-cream" : "bg-white border border-stone-200 text-ink"}`}>
              {t === "rules" ? "Engine Rules" : t === "audit" ? "Audit Log" : "Live Monitor"}
            </button>
          ))}
          <button onClick={load} className="btn-secondary !py-2 !px-2.5"><RefreshCw className="h-4 w-4" /></button>
        </div>
      </div>

      {msg && <div className="rounded-xl bg-forest-soft border border-forest/20 px-4 py-2.5 text-sm text-forest">{msg}</div>}
      {err && <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-sm text-terracotta">{err}</div>}

      {live && tab === "monitor" && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="card p-4"><p className="text-[11px] uppercase text-muted">Open 10m Windows</p><p className="font-serif text-3xl font-semibold text-terracotta">{live.kpis.open_batches}</p></div>
            <div className="card p-4"><p className="text-[11px] uppercase text-muted">Pending Requests</p><p className="font-serif text-3xl font-semibold text-amberwarm">{live.kpis.pending_requests}</p></div>
            <div className="card p-4"><p className="text-[11px] uppercase text-muted">Utilization</p><p className="font-serif text-3xl font-semibold text-forest">{live.kpis.utilization_pct}%</p></div>
            <div className="card p-4"><p className="text-[11px] uppercase text-muted">Fairness Disparity G</p><p className="font-serif text-3xl font-semibold font-mono">{live.kpis.fairness_disparity_g}</p></div>
          </div>

          <LiveMap markers={markers} height={300} />

          <div className="space-y-4">
            {live.batches.map((b) => (
              <div key={b.id} className="card p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-serif text-xl font-semibold">#{b.id} {b.title}</h3>
                    <p className="text-xs text-muted">{b.provider_organization} · {b.remaining_quantity}/{b.total_quantity} meals left · {b.requests.length} requests</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {b.status === "open" && <Countdown targetIso={b.request_window_ends_at} />}
                    {b.status === "open" && (
                      <>
                        <button onClick={() => togglePause(b.id)} className="btn-secondary !py-1.5 !px-3 !text-xs">
                          {b.auto_allocate_paused ? <><Play className="h-3.5 w-3.5" /> Resume Auto</> : <><Pause className="h-3.5 w-3.5" /> Pause Auto</>}
                        </button>
                        <button onClick={() => forceAllocate(b.id)} className="btn-primary !py-1.5 !px-3 !text-xs">
                          <Zap className="h-3.5 w-3.5" /> Allocate Now
                        </button>
                      </>
                    )}
                    <span className="text-[11px] uppercase font-mono px-2.5 py-1 rounded-full bg-stonepanel">{b.status}</span>
                  </div>
                </div>

                {b.allocations.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {b.allocations.map((a) => (
                      <div key={a.id} className="rounded-xl border border-stone-200 p-3.5 bg-cream/40 space-y-2">
                        <div className="flex justify-between text-sm">
                          <span className="font-semibold">
                            {a.taker_organization} ({a.allocated_meals} meals)
                            {a.is_manual_override && <span className="ml-1.5 text-[10px] font-mono text-terracotta">OVERRIDE</span>}
                          </span>
                          <span className="font-mono text-xs text-forest">
                            {a.priority_score != null ? `Score ${a.priority_score.toFixed(1)}` : "Manual"}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="capitalize px-2 py-0.5 rounded bg-white border border-stone-200">{a.status.replaceAll("_", " ")}</span>
                          <span className="font-mono text-muted">OTP {a.pickup_code}</span>
                          {["awaiting_confirmation", "confirmed"].includes(a.status) && (
                            <>
                              <select
                                className="border border-stone-300 rounded-lg px-2 py-0.5 bg-white text-xs"
                                defaultValue={a.taker_id}
                                onChange={(e) => reassignAlloc(a.id, Number(e.target.value))}
                              >
                                {live.takers.map((t) => (
                                  <option key={t.id} value={t.id}>{t.organization_name}</option>
                                ))}
                              </select>
                              <button onClick={() => cancelAlloc(a.id)} className="text-terracotta hover:underline ml-auto">Cancel</button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {cfg && tab === "rules" && (
        <form onSubmit={saveRules} className="card p-6 space-y-5 max-w-3xl">
          <h2 className="font-serif text-2xl font-semibold flex items-center gap-2"><Sliders className="h-5 w-5 text-forest" /> Live Engine Rules</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
            <label>Request Window (min)<input type="number" className="input font-mono mt-1" value={cfg.request_window_minutes} onChange={(e) => setCfg({ ...cfg, request_window_minutes: Number(e.target.value) })} /></label>
            <label>Confirm TTL (min)<input type="number" className="input font-mono mt-1" value={cfg.confirmation_ttl_minutes} onChange={(e) => setCfg({ ...cfg, confirmation_ttl_minutes: Number(e.target.value) })} /></label>
            <label>Min Pickup Meals<input type="number" className="input font-mono mt-1" value={cfg.min_pickup_base_meals} onChange={(e) => setCfg({ ...cfg, min_pickup_base_meals: Number(e.target.value) })} /></label>
            <label>Split Penalty (K)<input type="number" step="0.5" className="input font-mono mt-1" value={cfg.split_penalty_k} onChange={(e) => setCfg({ ...cfg, split_penalty_k: Number(e.target.value) })} /></label>
            <label>Logistics Weight (μ)<input type="number" step="0.1" className="input font-mono mt-1" value={cfg.logistics_weight_mu} onChange={(e) => setCfg({ ...cfg, logistics_weight_mu: Number(e.target.value) })} /></label>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 border-t border-stone-200 pt-4 text-xs">
            {(
              [
                ["weight_urgency", "Urgency Weight"],
                ["weight_demand", "Demand Weight"],
                ["weight_fairness", "Fairness Weight"],
                ["weight_travel", "Travel Weight"],
                ["weight_quality", "Quality Weight"],
                ["weight_reliability", "Reliability Weight"],
              ] as const
            ).map(([k, lbl]) => (
              <label key={k}>
                {lbl} ({Math.round(cfg[k] * 100)}%)
                <input type="range" min={0} max={0.6} step={0.05} className="w-full accent-forest mt-2" value={cfg[k]} onChange={(e) => setCfg({ ...cfg, [k]: Number(e.target.value) })} />
              </label>
            ))}
          </div>
          <button type="submit" className="btn-primary"><Save className="h-4 w-4" /> Save Engine Rules Live</button>
        </form>
      )}

      {tab === "audit" && (
        <div className="card overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-stonepanel text-left uppercase text-muted">
              <tr>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Target</th>
                <th className="px-4 py-3">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-2.5 font-mono font-semibold text-forest">{l.action}</td>
                  <td className="px-4 py-2.5">{l.actor_email}</td>
                  <td className="px-4 py-2.5 font-mono">{l.target_type} #{l.target_id ?? "-"}</td>
                  <td className="px-4 py-2.5 text-muted">{l.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
