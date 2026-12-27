"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Shield } from "lucide-react";
import { useAuth } from "@/lib/auth";

export default function AdminLoginPage() {
  const { login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("admin@fairfood.org");
  const [password, setPassword] = useState("AdminPass123!");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await login(email, password, "admin");
      router.push("/admin");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Access denied");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-md mx-auto py-12">
      <div className="card p-8 space-y-6 border-stone-300">
        <div className="flex items-center gap-3">
          <span className="h-11 w-11 rounded-xl bg-ink text-cream flex items-center justify-center">
            <Shield className="h-5 w-5" />
          </span>
          <div>
            <h1 className="font-serif text-2xl font-semibold">Admin Control Center</h1>
            <p className="text-xs text-muted">Restricted operations, engine rules &amp; overrides</p>
          </div>
        </div>

        {error && <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-terracotta">{error}</div>}

        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-muted mb-1">Admin Email</label>
            <input type="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1">Password</label>
            <input type="password" required className="input" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <button type="submit" disabled={busy} className="btn-primary !bg-ink hover:!bg-stone-800 w-full">
            {busy ? "Verifying..." : "Enter Control Center"}
          </button>
        </form>
      </div>
    </div>
  );
}
