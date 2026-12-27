"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Save } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { LiveMap } from "@/components/LiveMap";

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

  if (!p) return <p className="text-sm text-taker-brown/70 py-12">Loading profile...</p>;

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-taker-brownDark">Organization Profile</h1>
          <p className="mt-1 text-sm text-taker-brown/75">Keep your operating location, capacity, and food preferences up to date.</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-taker-tea border border-taker-olive px-3 py-1 text-xs font-semibold text-[#49572B] capitalize">
          <CheckCircle2 className="h-3.5 w-3.5" /> {p.verification_status}
        </span>
      </div>

      {msg && <div className="rounded-[14px] bg-taker-tea border border-taker-olive px-4 py-3 text-sm text-taker-brownDark">{msg}</div>}
      {err && <div className="rounded-[14px] bg-[#EED9D0] border border-[#D9B1A1] px-4 py-3 text-sm text-[#84432C]">{err}</div>}

      <form onSubmit={save} className="rounded-[20px] bg-taker-surface border border-taker-brown/12 p-6 shadow-editorial space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-semibold text-taker-brownDark">
          <label>Organization Name<input className="input mt-1" value={p.organization_name} onChange={(e) => setP({ ...p, organization_name: e.target.value })} /></label>
          <label>Organization Type
            <select className="input mt-1" value={p.taker_type} onChange={(e) => setP({ ...p, taker_type: e.target.value })}>
              <option value="ngo">NGO / Trust</option>
              <option value="community_kitchen">Community Kitchen</option>
              <option value="shelter">Shelter</option>
              <option value="food_bank">Food Bank</option>
            </select>
          </label>
          <label>Contact Person<input className="input mt-1" value={p.contact_person} onChange={(e) => setP({ ...p, contact_person: e.target.value })} /></label>
          <label>Phone<input className="input mt-1" value={p.contact_phone} onChange={(e) => setP({ ...p, contact_phone: e.target.value })} /></label>
          <label>Max Meals / Pickup<input type="number" className="input mt-1" value={p.max_capacity_meals} onChange={(e) => setP({ ...p, max_capacity_meals: Number(e.target.value) })} /></label>
          <label>Service Radius (km)<input type="number" className="input mt-1" value={p.service_radius_km} onChange={(e) => setP({ ...p, service_radius_km: Number(e.target.value) })} /></label>
          <label className="sm:col-span-2">Operating Address<input className="input mt-1" value={p.address} onChange={(e) => setP({ ...p, address: e.target.value })} /></label>
        </div>

        <div className="flex flex-wrap gap-6 text-sm text-taker-brown">
          <label className="flex items-center gap-2"><input type="checkbox" checked={p.accepts_veg} onChange={(e) => setP({ ...p, accepts_veg: e.target.checked })} /> Accepts Vegetarian</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={p.accepts_non_veg} onChange={(e) => setP({ ...p, accepts_non_veg: e.target.checked })} /> Accepts Non-Vegetarian</label>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-taker-brownDark">Operating Location Pin ({p.latitude.toFixed(4)}, {p.longitude.toFixed(4)})</p>
          <LiveMap
            markers={[{ id: "taker-org", lat: p.latitude, lng: p.longitude, label: p.organization_name, kind: "taker" }]}
            height={230}
            onPickLocation={(lat, lng) => setP({ ...p, latitude: lat, longitude: lng })}
          />
        </div>

        <button type="submit" className="inline-flex items-center gap-2 rounded-[12px] bg-taker-copper px-5 py-2.5 text-sm font-semibold text-white hover:bg-taker-copperHover transition">
          <Save className="h-4 w-4" /> Save Changes
        </button>
      </form>
    </div>
  );
}
