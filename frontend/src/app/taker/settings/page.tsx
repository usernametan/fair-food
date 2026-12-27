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
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-taker-brownDark">Settings</h1>
        <p className="mt-1 text-sm text-taker-brown/75">Account security and quick links to profile and team controls.</p>
      </div>

      {msg && <div className="rounded-[14px] bg-taker-tea border border-taker-olive px-4 py-3 text-sm text-taker-brownDark">{msg}</div>}
      {err && <div className="rounded-[14px] bg-[#EED9D0] border border-[#D9B1A1] px-4 py-3 text-sm text-[#84432C]">{err}</div>}

      <form onSubmit={changePw} className="rounded-[20px] bg-taker-surface border border-taker-brown/12 p-6 shadow-editorial space-y-4">
        <h2 className="font-display text-xl font-bold flex items-center gap-2 text-taker-brownDark"><Lock className="h-5 w-5 text-taker-olive" /> Change Password</h2>
        <input required type="password" className="input" placeholder="Current password" value={curPw} onChange={(e) => setCurPw(e.target.value)} />
        <input required minLength={8} type="password" className="input" placeholder="New password (min 8 chars)" value={newPw} onChange={(e) => setNewPw(e.target.value)} />
        <button type="submit" className="rounded-[12px] bg-taker-copper px-5 py-2.5 text-sm font-semibold text-white hover:bg-taker-copperHover transition">Update Password</button>
      </form>

      <div className="rounded-[20px] bg-taker-tea/50 border border-taker-olive/40 p-5 flex flex-wrap gap-3">
        <Link href="/taker/profile" className="rounded-[10px] bg-taker-surface border border-taker-brown/15 px-4 py-2 text-xs font-semibold text-taker-brown hover:bg-taker-cream">Edit Organization Profile</Link>
        <Link href="/taker/team" className="rounded-[10px] bg-taker-surface border border-taker-brown/15 px-4 py-2 text-xs font-semibold text-taker-brown hover:bg-taker-cream">Manage Team Members</Link>
      </div>
    </div>
  );
}
