"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Save } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { LiveMap } from "@/components/LiveMap";
import { DarkSelect } from "@/components/taker/DarkSelect";

interface ProfileData {
  organization_name: string;
  provider_type: string;
  contact_phone: string;
  contact_person: string;
  address: string;
  latitude: number;
  longitude: number;
  operating_hours: string;
  pickup_instructions: string;
  verification_status: string;
}

const PROVIDER_TYPE_OPTIONS = [
  { value: "hotel", label: "Hotel" },
  { value: "restaurant", label: "Restaurant" },
  { value: "canteen", label: "Canteen" },
  { value: "caterer", label: "Caterer" },
];

export default function OrganizationProfilePage() {
  const [p, setP] = useState<ProfileData | null>(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    apiFetch<ProfileData>("/api/v1/provider/profile").then(setP).catch(() => {});
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!p) return;
    setErr("");
    setMsg("");
    try {
      const updated = await apiFetch<ProfileData>("/api/v1/provider/profile", {
        method: "PUT",
        body: JSON.stringify(p),
      });
      setP(updated);
      setMsg("Organization profile updated successfully.");
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Save failed");
    }
  };

  if (!p) {
    return (
      <p className="text-sm text-[var(--text-secondary)] py-12">Loading profile...</p>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl sm:text-[34px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
            Organization Profile
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Manage establishment details, pickup instructions, and map location.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1D2F22] border border-[#3B6242] px-3.5 py-1 text-xs font-semibold text-[#9BE074] capitalize">
          <CheckCircle2 className="h-3.5 w-3.5" /> {p.verification_status}
        </span>
      </div>

      {msg && <div className="taker-alert-ok">{msg}</div>}
      {err && <div className="taker-alert-err">{err}</div>}

      <form onSubmit={save} className="taker-card-static p-6 sm:p-7 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="text-xs font-semibold text-[var(--text-secondary)] space-y-1.5">
            Organization Name
            <input
              className="taker-input"
              value={p.organization_name}
              onChange={(e) => setP({ ...p, organization_name: e.target.value })}
            />
          </label>
          <div className="text-xs font-semibold text-[var(--text-secondary)] space-y-1.5">
            <span className="block">Organization Type</span>
            <DarkSelect
              value={p.provider_type}
              onChange={(v) => setP({ ...p, provider_type: v })}
              options={PROVIDER_TYPE_OPTIONS}
              aria-label="Organization Type"
            />
          </div>
          <label className="text-xs font-semibold text-[var(--text-secondary)] space-y-1.5">
            Contact Person
            <input
              className="taker-input"
              value={p.contact_person}
              onChange={(e) => setP({ ...p, contact_person: e.target.value })}
            />
          </label>
          <label className="text-xs font-semibold text-[var(--text-secondary)] space-y-1.5">
            Contact Phone
            <input
              className="taker-input"
              value={p.contact_phone}
              onChange={(e) => setP({ ...p, contact_phone: e.target.value })}
            />
          </label>
          <label className="text-xs font-semibold text-[var(--text-secondary)] sm:col-span-2 space-y-1.5">
            Address
            <input
              className="taker-input"
              value={p.address}
              onChange={(e) => setP({ ...p, address: e.target.value })}
            />
          </label>
          <label className="text-xs font-semibold text-[var(--text-secondary)] sm:col-span-2 space-y-1.5">
            Operating Hours
            <input
              className="taker-input"
              value={p.operating_hours}
              onChange={(e) => setP({ ...p, operating_hours: e.target.value })}
            />
          </label>
          <label className="text-xs font-semibold text-[var(--text-secondary)] sm:col-span-2 space-y-1.5">
            Pickup Instructions
            <textarea
              rows={2}
              className="taker-input"
              value={p.pickup_instructions}
              onChange={(e) => setP({ ...p, pickup_instructions: e.target.value })}
            />
          </label>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-[var(--text-secondary)]">
            Establishment Pin (click map to update: {p.latitude.toFixed(4)}, {p.longitude.toFixed(4)})
          </p>
          <div className="rounded-2xl overflow-hidden border border-[var(--border)]">
            <LiveMap
              markers={[
                { id: "org", lat: p.latitude, lng: p.longitude, label: p.organization_name, kind: "provider" },
              ]}
              height={240}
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
