"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { MapPin } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { LiveMap, type MapMarker } from "@/components/LiveMap";
import type { UserRole } from "@/lib/types";

export default function RegisterPage() {
  const { register } = useAuth();
  const router = useRouter();
  const [role, setRole] = useState<UserRole>("provider");
  const [fullName, setFullName] = useState("");
  const [orgName, setOrgName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [address, setAddress] = useState("");
  const [lat, setLat] = useState(12.9716);
  const [lng, setLng] = useState(77.6412);
  const [maxCapacity, setMaxCapacity] = useState(150);
  const [acceptsNonVeg, setAcceptsNonVeg] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const markers: MapMarker[] = useMemo(
    () => [
      {
        id: "pin",
        lat,
        lng,
        label: orgName || "Selected Location",
        kind: role === "provider" ? "provider" : "taker",
      },
    ],
    [lat, lng, orgName, role]
  );

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const user = await register({
        email,
        password,
        full_name: fullName,
        organization_name: orgName,
        role,
        address,
        latitude: lat,
        longitude: lng,
        max_capacity_meals: maxCapacity,
        accepts_non_veg: acceptsNonVeg,
      });
      router.push(user.role === "provider" ? "/provider" : "/taker");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto py-8">
      <div className="card p-8 space-y-6">
        <h1 className="font-serif text-3xl font-semibold">Create your account</h1>
        <div className="grid grid-cols-2 gap-3">
          <button type="button" onClick={() => setRole("provider")} className={`rounded-xl border py-3 text-sm font-medium ${role === "provider" ? "border-forest bg-forest-soft text-forest" : "border-stone-200 text-muted"}`}>
            Food Provider
          </button>
          <button type="button" onClick={() => setRole("taker")} className={`rounded-xl border py-3 text-sm font-medium ${role === "taker" ? "border-amberwarm bg-amber-50 text-amberwarm" : "border-stone-200 text-muted"}`}>
            Food Taker (NGO)
          </button>
        </div>

        {error && <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-terracotta">{error}</div>}

        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input className="input" required placeholder="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
            <input className="input" required placeholder="Organization name" value={orgName} onChange={(e) => setOrgName(e.target.value)} />
            <input type="email" className="input" required placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <input type="password" minLength={8} className="input" required placeholder="Password (min 8 chars)" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <input className="input" required placeholder="Full pickup / operating address" value={address} onChange={(e) => setAddress(e.target.value)} />

          <div className="space-y-2">
            <p className="text-xs text-muted flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-forest" /> Click map to set location pin ({lat.toFixed(4)}, {lng.toFixed(4)})
            </p>
            <LiveMap markers={markers} height={220} onPickLocation={(a, b) => { setLat(a); setLng(b); }} />
          </div>

          {role === "taker" && (
            <div className="flex flex-wrap items-center gap-6">
              <label className="text-xs text-muted flex items-center gap-2">
                Max capacity (meals)
                <input type="number" min={10} className="input !w-24 font-mono" value={maxCapacity} onChange={(e) => setMaxCapacity(Number(e.target.value))} />
              </label>
              <label className="text-sm flex items-center gap-2">
                <input type="checkbox" checked={acceptsNonVeg} onChange={(e) => setAcceptsNonVeg(e.target.checked)} />
                Accepts non-vegetarian food
              </label>
            </div>
          )}

          <button type="submit" disabled={busy} className="btn-primary w-full">
            {busy ? "Creating account..." : "Create Account"}
          </button>
        </form>
      </div>
    </div>
  );
}
