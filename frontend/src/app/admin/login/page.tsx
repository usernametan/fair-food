"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { AUTH_BUTTON_CLS, AUTH_INPUT_CLS, AuthShell } from "@/components/AuthShell";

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
    <AuthShell
      eyebrow="03 / Restricted"
      title="Admin Control Center"
      subtitle="Operations, engine rules & audit overrides"
    >
      {error && (
        <div className="rounded-xl border border-[#FE8FB5]/35 bg-[#FE8FB5]/10 px-3.5 py-2.5 font-sans text-xs text-[#FFD1E0]">
          {error}
        </div>
      )}

      <form onSubmit={onSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label className="block font-sans text-[12px] font-medium text-white/70">
            Admin Email
          </label>
          <input
            type="email"
            required
            className={AUTH_INPUT_CLS}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="admin@fairfood.org"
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
          {busy ? "Verifying..." : "Enter Control Center"}
        </button>
      </form>
    </AuthShell>
  );
}
