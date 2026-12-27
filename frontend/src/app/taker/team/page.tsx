"use client";

import { useCallback, useEffect, useState } from "react";
import { Trash2, UserPlus } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { DarkSelect } from "@/components/taker/DarkSelect";

interface Member {
  id: number;
  full_name: string;
  email: string;
  phone: string;
  role: string;
}

export default function TeamManagementPage() {
  const [members, setMembers] = useState<Member[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState("pickup_coordinator");
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    setMembers(await apiFetch<Member[]>("/api/v1/taker/team"));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch("/api/v1/taker/team", {
      method: "POST",
      body: JSON.stringify({ full_name: name, email, phone, role }),
    });
    setName("");
    setEmail("");
    setPhone("");
    setMsg("Team member added!");
    await load();
  };

  const remove = async (id: number) => {
    await apiFetch(`/api/v1/taker/team/${id}`, { method: "DELETE" });
    await load();
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display text-3xl sm:text-[32px] font-bold text-[var(--text-primary)] tracking-tight">
          Team Management
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Manage coordinators and volunteers who handle food pickups.
        </p>
      </div>

      {msg && <div className="taker-alert-ok">{msg}</div>}

      <form onSubmit={add} className="taker-card-static p-6 space-y-4">
        <h2 className="font-display text-lg font-bold flex items-center gap-2 text-[var(--text-primary)]">
          <UserPlus className="h-5 w-5 text-[var(--primary)]" /> Add Team Member
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input required className="taker-input" placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} />
          <input required type="email" className="taker-input" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input className="taker-input" placeholder="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <DarkSelect
            value={role}
            onChange={setRole}
            aria-label="Team member role"
            options={[
              { value: "org_admin", label: "Org Admin" },
              { value: "pickup_coordinator", label: "Pickup Coordinator" },
              { value: "viewer", label: "Viewer" },
            ]}
          />
        </div>
        <button type="submit" className="taker-btn-primary">
          Add Member
        </button>
      </form>

      <div className="taker-card-static overflow-x-auto no-scrollbar">
        <table className="w-full text-sm">
          <thead className="bg-[var(--bg-sidebar)] text-left text-xs uppercase text-[var(--text-muted)] border-b border-[var(--border)]">
            <tr>
              <th className="px-5 py-3.5">Name</th>
              <th className="px-5 py-3.5">Email</th>
              <th className="px-5 py-3.5">Role</th>
              <th className="px-5 py-3.5 text-right"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {members.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-5 py-8 text-center text-xs text-[var(--text-muted)]">
                  No team members added yet.
                </td>
              </tr>
            ) : (
              members.map((m) => (
                <tr key={m.id} className="hover:bg-[#202A25]/60 transition">
                  <td className="px-5 py-3.5 font-semibold text-[var(--text-primary)]">{m.full_name}</td>
                  <td className="px-5 py-3.5 text-[var(--text-secondary)]">{m.email}</td>
                  <td className="px-5 py-3.5 capitalize text-xs text-[var(--primary-soft)]">
                    {m.role.replaceAll("_", " ")}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <button
                      onClick={() => remove(m.id)}
                      className="p-1.5 text-[var(--text-muted)] hover:text-[var(--danger)] transition"
                      aria-label="Remove member"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
