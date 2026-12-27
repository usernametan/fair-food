"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Save } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { LiveMap } from "@/components/LiveMap";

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

  if (!p) return <p className="text-sm text-muted py-12">Loading profile...</p>;

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-olivecharcoal">
            Organization Profile
          </h1>
          <p className="mt-1 text-sm text-muted">
            Manage establishment details, pickup instructions, and map location.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E2EAD1] border border-[#C5D3A8] px-3 py-1 text-xs font-semibold text-[#3F5328] capitalize">
          <CheckCircle2 className="h-3.5 w-3.5" /> {p.verification_status}
        </span>
      </div>

      {msg && <div className="rounded-xl bg-[#E2EAD1] border border-[#C5D3A8] px-4 py-3 text-sm text-[#3F5328]">{msg}</div>}
      {err && <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-terracotta">{err}</div>}

      <form onSubmit={save} className="provider-card p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="text-xs font-semibold text-olivecharcoal">
            Organization Name
            <input className="input mt-1" value={p.organization_name} onChange={(e) => setP({ ...p, organization_name: e.target.value })} />
          </label>
          <label className="text-xs font-semibold text-olivecharcoal">
            Organization Type
            <select className="input mt-1" value={p.provider_type} onChange={(e) => setP({ ...p, provider_type: e.target.value })}>
              <option value="hotel">Hotel</option>
              <option value="restaurant">Restaurant</option>
              <option value="canteen">Canteen</option>
              <option value="catering">Catering Service</option>
              <option value="event_venue">Event Venue</option>
            </select>
          </label>
          <label className="text-xs font-semibold text-olivecharcoal">
            Contact Person
            <input className="input mt-1" value={p.contact_person} onChange={(e) => setP({ ...p, contact_person: e.target.value })} />
          </label>
          <label className="text-xs font-semibold text-olivecharcoal">
            Contact Phone
            <input className="input mt-1" value={p.contact_phone} onChange={(e) => setP({ ...p, contact_phone: e.target.value })} />
          </label>
          <label className="text-xs font-semibold text-olivecharcoal sm:col-span-2">
            Address
            <input className="input mt-1" value={p.address} onChange={(e) => setP({ ...p, address: e.target.value })} />
          </label>
          <label className="text-xs font-semibold text-olivecharcoal sm:col-span-2">
            Operating Hours
            <input className="input mt-1" value={p.operating_hours} onChange={(e) => setP({ ...p, operating_hours: e.target.value })} />
          </label>
          <label className="text-xs font-semibold text-olivecharcoal sm:col-span-2">
            Pickup Instructions
            <textarea rows={2} className="input mt-1" value={p.pickup_instructions} onChange={(e) => setP({ ...p, pickup_instructions: e.target.value })} />
          </label>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-olivecharcoal">
            Establishment Pin (click map to update: {p.latitude.toFixed(4)}, {p.longitude.toFixed(4)})
          </p>
          <LiveMap
            markers={[{ id: "org", lat: p.latitude, lng: p.longitude, label: p.organization_name, kind: "provider" }]}
            height={240}
            onPickLocation={(lat, lng) => setP({ ...p, latitude: lat, longitude: lng })}
          />
        </div>

        <button type="submit" className="btn-bronze">
          <Save className="h-4 w-4" /> Save Changes
        </button>
      </form>
    </div>
  );
}
