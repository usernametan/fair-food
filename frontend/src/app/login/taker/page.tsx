"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { AUTH_BUTTON_CLS, AUTH_INPUT_CLS, AuthShell } from "@/components/AuthShell";

export default function TakerLoginPage() {
  const { login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("hope@fairfood.org");
  const [password, setPassword] = useState("Taker123!");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await login(email, password, "taker");
      router.push("/taker");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      eyebrow="02 / Taker Portal"
      title="Taker Login"
      subtitle="NGOs, community kitchens & shelters"
    >
      {error && (
        <div className="rounded-xl border border-[#FE8FB5]/35 bg-[#FE8FB5]/10 px-3.5 py-2.5 font-sans text-xs text-[#FFD1E0]">
          {error}
        </div>
      )}

      <form onSubmit={onSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label className="block font-sans text-[12px] font-medium text-white/70">
            Email
          </label>
          <input
            type="email"
            required
            className={AUTH_INPUT_CLS}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@organization.org"
          />
        </div>
        <div className="space-y-1.5">
          <label className="block font-sans text-[12px] font-medium text-white/70">
            Password
          </label>
          <input
            type="password"
            required
            className={AUTH_INPUT_CLS}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
          />
        </div>
        <button type="submit" disabled={busy} className={AUTH_BUTTON_CLS}>
          {busy ? "Signing in..." : "Sign in to Live Food Feed"}
        </button>
      </form>

      <div className="border-t border-white/10 pt-4 space-y-1.5 font-sans text-[11.5px] text-white/50">
        <p className="font-medium text-white/70">Demo taker accounts (pre-filled):</p>
        <p className="font-mono text-white/60">hope@fairfood.org · shelter@fairfood.org</p>
        <p className="font-mono text-white/60">care@fairfood.org</p>
      </div>

      <p className="text-center font-sans text-[12px] text-white/50">
        Donating surplus food?{" "}
        <Link
          href="/login/provider"
          className="text-white/85 underline underline-offset-4 hover:text-white transition"
        >
          Provider Login
        </Link>
      </p>
    </AuthShell>
  );
}
