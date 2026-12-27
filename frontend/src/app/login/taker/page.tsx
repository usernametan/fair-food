"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Users } from "lucide-react";
import { useAuth } from "@/lib/auth";

export default function TakerLoginPage() {
  const { login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("taker@sevafood.org");
  const [password, setPassword] = useState("FairFood2026!");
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
    <div className="max-w-md mx-auto py-12">
      <div className="card p-8 space-y-6">
        <div className="flex items-center gap-3">
          <span className="h-11 w-11 rounded-xl bg-amber-50 text-amberwarm flex items-center justify-center">
            <Users className="h-5 w-5" />
          </span>
          <div>
            <h1 className="font-serif text-2xl font-semibold">Taker Login</h1>
            <p className="text-xs text-muted">NGOs, community kitchens &amp; shelters</p>
          </div>
        </div>

        {error && <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-terracotta">{error}</div>}

        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-muted mb-1">Email</label>
            <input type="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1">Password</label>
            <input type="password" required className="input" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <button type="submit" disabled={busy} className="btn-amber w-full">
            {busy ? "Signing in..." : "Sign in to Live Food Feed"}
          </button>
        </form>

        <div className="text-xs text-muted border-t border-stone-200 pt-4 space-y-1">
          <p className="font-medium text-ink">Demo taker accounts (pre-filled):</p>
          <p className="font-mono">taker@sevafood.org · taker@hopemeals.org</p>
          <p className="font-mono">taker@ashakitchen.org · taker@unityshelter.org</p>
        </div>

        <p className="text-center text-xs text-muted">
          Donating surplus food?{" "}
          <Link href="/login/provider" className="text-forest font-medium hover:underline">Go to Provider Login</Link>
        </p>
      </div>
    </div>
  );
}
