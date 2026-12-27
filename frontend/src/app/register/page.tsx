"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, HeartHandshake, MapPin } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { LiveMap, type MapMarker } from "@/components/LiveMap";
import { AUTH_BUTTON_CLS, AUTH_INPUT_CLS, AuthShell } from "@/components/AuthShell";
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
    <AuthShell
      eyebrow="Join FAIR-FOOD"
      title="Create your account"
      subtitle="Register as a food provider or verified community taker to share surplus fairly."
      maxWidthClass="max-w-[660px]"
    >
      {/* Segmented Role Switcher */}
      <div className="grid grid-cols-2 gap-2.5 p-1 rounded-xl border border-white/10 bg-white/[0.04]">
        <button
          type="button"
          onClick={() => setRole("provider")}
          className={`flex items-center justify-center gap-2 rounded-lg py-2.5 px-3 font-sans text-xs sm:text-[13px] font-medium transition ${
            role === "provider"
              ? "bg-[#A8D66D]/20 border border-[#A8D66D]/50 text-[#E7EBDD] shadow-[0_0_20px_rgba(168,214,109,0.12)]"
              : "border border-transparent text-white/55 hover:text-white/85 hover:bg-white/[0.05]"
          }`}
        >
          <Building2 className={`h-4 w-4 ${role === "provider" ? "text-[#A8D66D]" : "text-white/50"}`} />
          Food Provider
        </button>
        <button
          type="button"
          onClick={() => setRole("taker")}
          className={`flex items-center justify-center gap-2 rounded-lg py-2.5 px-3 font-sans text-xs sm:text-[13px] font-medium transition ${
            role === "taker"
              ? "bg-[#4FD1C5]/20 border border-[#4FD1C5]/50 text-[#E7EBDD] shadow-[0_0_20px_rgba(79,209,197,0.12)]"
              : "border border-transparent text-white/55 hover:text-white/85 hover:bg-white/[0.05]"
          }`}
        >
          <HeartHandshake className={`h-4 w-4 ${role === "taker" ? "text-[#4FD1C5]" : "text-white/50"}`} />
          Food Taker (NGO)
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-3.5 py-2.5 font-sans text-xs sm:text-sm text-rose-200">
          {error}
        </div>
      )}

      <form onSubmit={onSubmit} className="space-y-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <label className="block font-sans text-[11.5px] font-medium text-white/65">
              Full name
            </label>
            <input
              className={AUTH_INPUT_CLS}
              required
              placeholder="Alex Sharma"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <label className="block font-sans text-[11.5px] font-medium text-white/65">
              Organization name
            </label>
            <input
              className={AUTH_INPUT_CLS}
              required
              placeholder={role === "provider" ? "Grand Horizon Hotel" : "Hope Community Kitchen"}
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <label className="block font-sans text-[11.5px] font-medium text-white/65">
              Email address
            </label>
            <input
              type="email"
              className={AUTH_INPUT_CLS}
              required
              placeholder="name@organization.org"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <label className="block font-sans text-[11.5px] font-medium text-white/65">
              Password
            </label>
            <input
              type="password"
              minLength={8}
              className={AUTH_INPUT_CLS}
              required
              placeholder="Minimum 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block font-sans text-[11.5px] font-medium text-white/65">
            Full pickup / operating address
          </label>
          <input
            className={AUTH_INPUT_CLS}
            required
            placeholder="Street, neighborhood, city"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
        </div>

        <div className="space-y-2">
          <p className="font-sans text-[11.5px] text-white/60 flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-[#A8D66D] shrink-0" />
            <span>
              Click map to set location pin{" "}
              <span className="font-mono text-white/80 tabular-nums">
                ({lat.toFixed(4)}, {lng.toFixed(4)})
              </span>
            </span>
          </p>
          <div className="rounded-xl overflow-hidden border border-white/15 [&_.leaflet-tile-pane]:[filter:invert(1)_hue-rotate(180deg)_brightness(0.82)_contrast(0.95)_saturate(0.42)] [&_.leaflet-control-zoom_a]:!bg-[#101716] [&_.leaflet-control-zoom_a]:!text-[#E7EBDD] [&_.leaflet-control-zoom_a]:!border-[#29332E] [&_.leaflet-control-attribution]:!bg-[#080C0B]/80 [&_.leaflet-control-attribution]:!text-[#78847B] [&_.leaflet-control-attribution_a]:!text-[#A8D66D]">
            <LiveMap
              markers={markers}
              height={165}
              onPickLocation={(a, b) => {
                setLat(a);
                setLng(b);
              }}
            />
          </div>
        </div>

        {role === "taker" && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3">
            <label className="font-sans text-xs text-white/75 flex items-center gap-2.5">
              <span>Max capacity (meals)</span>
              <input
                type="number"
                min={10}
                className={`${AUTH_INPUT_CLS} !h-9 !w-24 font-mono text-xs tabular-nums`}
                value={maxCapacity}
                onChange={(e) => setMaxCapacity(Number(e.target.value))}
              />
            </label>
            <label className="font-sans text-xs text-white/80 flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={acceptsNonVeg}
                onChange={(e) => setAcceptsNonVeg(e.target.checked)}
                className="h-4 w-4 accent-[#A8D66D]"
              />
              Accepts non-vegetarian food
            </label>
          </div>
        )}

        <button type="submit" disabled={busy} className={AUTH_BUTTON_CLS}>
          {busy ? "Creating account..." : "Create Account"}
        </button>

        <p className="text-center font-sans text-xs text-white/55 pt-1">
          Already have an account?{" "}
          <Link
            href={role === "provider" ? "/login/provider" : "/login/taker"}
            className="text-[#A8D66D] hover:underline font-medium"
          >
            Sign in here
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
