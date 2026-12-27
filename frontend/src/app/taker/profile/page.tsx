"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Save } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { LiveMap } from "@/components/LiveMap";
import { DarkSelect } from "@/components/taker/DarkSelect";

interface TakerProfile {
  organization_name: string;
  taker_type: string;
  contact_person: string;
  contact_phone: string;
  registration_number: string;
  description: string;
  address: string;
  latitude: number;
  longitude: number;
  service_radius_km: number;
  typical_beneficiaries: number;
  daily_meal_requirement: number;
  max_capacity_meals: number;
  accepts_veg: boolean;
  accepts_non_veg: boolean;
  verification_status: string;
}

export default function TakerProfilePage() {
  const [p, setP] = useState<TakerProfile | null>(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    apiFetch<TakerProfile>("/api/v1/taker/profile").then(setP).catch(() => {});
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!p) return;
    setErr("");
    setMsg("");
    try {
      const updated = await apiFetch<TakerProfile>("/api/v1/taker/profile", {
        method: "PUT",
        body: JSON.stringify(p),
      });
      setP(updated);
      setMsg("Organization profile and capacity updated.");
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Save failed");
    }
  };

  if (!p) return <p className="text-sm text-[var(--text-muted)] py-12">Loading profile...</p>;

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl sm:text-[32px] font-bold text-[var(--text-primary)] tracking-tight">
            Organization Profile
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Keep your operating location, capacity, and food preferences up to date.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-hover)] px-3.5 py-1 text-xs font-semibold text-[var(--primary)] capitalize">
          <CheckCircle2 className="h-3.5 w-3.5" /> {p.verification_status}
        </span>
      </div>

      {msg && <div className="taker-alert-ok">{msg}</div>}
      {err && <div className="taker-alert-err">{err}</div>}

      <form onSubmit={save} className="taker-card-static p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-medium text-[var(--text-secondary)]">
          <label className="space-y-1.5">
            Organization Name
            <input className="taker-input" value={p.organization_name} onChange={(e) => setP({ ...p, organization_name: e.target.value })} />
          </label>
          <div className="space-y-1.5">
            <span>Organization Type</span>
            <DarkSelect
              value={p.taker_type}
              onChange={(val) => setP({ ...p, taker_type: val })}
              aria-label="Organization type"
              options={[
                { value: "ngo", label: "NGO / Trust" },
                { value: "community_kitchen", label: "Community Kitchen" },
                { value: "shelter", label: "Shelter" },
              ]}
            />
          </div>
          <label className="space-y-1.5">
            Contact Person
            <input className="taker-input" value={p.contact_person} onChange={(e) => setP({ ...p, contact_person: e.target.value })} />
          </label>
          <label className="space-y-1.5">
            Phone
            <input className="taker-input" value={p.contact_phone} onChange={(e) => setP({ ...p, contact_phone: e.target.value })} />
          </label>
          <label className="space-y-1.5">
            Max Meals / Pickup
            <input type="number" className="taker-input" value={p.max_capacity_meals} onChange={(e) => setP({ ...p, max_capacity_meals: Number(e.target.value) })} />
          </label>
          <label className="space-y-1.5">
            Service Radius (km)
            <input type="number" className="taker-input" value={p.service_radius_km} onChange={(e) => setP({ ...p, service_radius_km: Number(e.target.value) })} />
          </label>
          <label className="space-y-1.5 sm:col-span-2">
            Operating Address
            <input className="taker-input" value={p.address} onChange={(e) => setP({ ...p, address: e.target.value })} />
          </label>
        </div>

        <div className="flex flex-wrap gap-6 text-sm text-[var(--text-secondary)]">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              className="accent-[#A8D66D]"
              checked={p.accepts_veg}
              onChange={(e) => setP({ ...p, accepts_veg: e.target.checked })}
            />
            Accepts Vegetarian
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              className="accent-[#A8D66D]"
              checked={p.accepts_non_veg}
              onChange={(e) => setP({ ...p, accepts_non_veg: e.target.checked })}
            />
            Accepts Non-Vegetarian
          </label>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            Operating Location Pin ({p.latitude.toFixed(4)}, {p.longitude.toFixed(4)})
          </p>
          <div className="rounded-[16px] overflow-hidden border border-[var(--border)]">
            <LiveMap
              markers={[{ id: "taker-org", lat: p.latitude, lng: p.longitude, label: p.organization_name, kind: "taker" }]}
              height={230}
              onPickLocation={(lat, lng) => setP({ ...p, latitude: lat, longitude: lng })}
            />
          </div>
        </div>

        <button type="submit" className="taker-btn-primary">
          <Save className="h-4 w-4" /> Save Changes
        </button>
      </form>
    </div>
  );
}
