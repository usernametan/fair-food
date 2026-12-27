"use client";

import { useState } from "react";
import { Lock } from "lucide-react";
import Link from "next/link";
import { apiFetch } from "@/lib/api";

export default function TakerSettingsPage() {
  const [curPw, setCurPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const changePw = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    try {
      await apiFetch("/api/v1/taker/account/change-password", {
        method: "POST",
        body: JSON.stringify({ current_password: curPw, new_password: newPw }),
      });
      setCurPw("");
      setNewPw("");
      setMsg("Password updated successfully.");
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Could not update password");
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="font-display text-3xl sm:text-[32px] font-bold text-[var(--text-primary)] tracking-tight">
          Settings
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Account security and quick links to profile and team controls.
        </p>
      </div>

      {msg && <div className="taker-alert-ok">{msg}</div>}
      {err && <div className="taker-alert-err">{err}</div>}

      <form onSubmit={changePw} className="taker-card-static p-6 space-y-4">
        <h2 className="font-display text-xl font-bold flex items-center gap-2 text-[var(--text-primary)]">
          <Lock className="h-5 w-5 text-[var(--primary)]" /> Change Password
        </h2>
        <input required type="password" className="taker-input" placeholder="Current password" value={curPw} onChange={(e) => setCurPw(e.target.value)} />
        <input required minLength={8} type="password" className="taker-input" placeholder="New password (min 8 chars)" value={newPw} onChange={(e) => setNewPw(e.target.value)} />
        <button type="submit" className="taker-btn-primary">
          Update Password
        </button>
      </form>

      <div className="taker-card-static p-5 flex flex-wrap gap-3">
        <Link href="/taker/profile" className="taker-btn-secondary !text-xs">
          Edit Organization Profile
        </Link>
        <Link href="/taker/team" className="taker-btn-secondary !text-xs">
          Manage Team Members
        </Link>
      </div>
    </div>
  );
}
