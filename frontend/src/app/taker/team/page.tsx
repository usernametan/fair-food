"use client";

import { useCallback, useEffect, useState } from "react";
import { Trash2, UserPlus } from "lucide-react";
import { apiFetch } from "@/lib/api";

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
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-taker-brownDark">Team Management</h1>
        <p className="mt-1 text-sm text-taker-brown/75">Manage coordinators and volunteers who handle food pickups.</p>
      </div>

      {msg && <div className="rounded-[14px] bg-taker-tea border border-taker-olive px-4 py-3 text-sm text-taker-brownDark">{msg}</div>}

      <form onSubmit={add} className="rounded-[20px] bg-taker-surface border border-taker-brown/12 p-6 shadow-editorial space-y-4">
        <h2 className="font-display text-lg font-bold flex items-center gap-2 text-taker-brownDark"><UserPlus className="h-5 w-5 text-taker-copper" /> Add Team Member</h2>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input required className="input" placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} />
          <input required type="email" className="input" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input className="input" placeholder="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <select className="input" value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="org_admin">Org Admin</option>
            <option value="pickup_coordinator">Pickup Coordinator</option>
            <option value="viewer">Viewer</option>
          </select>
        </div>
        <button type="submit" className="rounded-[12px] bg-taker-copper px-5 py-2 text-sm font-semibold text-white hover:bg-taker-copperHover transition">Add Member</button>
      </form>

      <div className="rounded-[20px] bg-taker-surface border border-taker-brown/12 overflow-x-auto shadow-editorial">
        <table className="w-full text-sm">
          <thead className="bg-taker-tea/55 text-left text-xs uppercase text-taker-brown/80">
            <tr>
              <th className="px-5 py-3">Name</th>
              <th className="px-5 py-3">Email</th>
              <th className="px-5 py-3">Role</th>
              <th className="px-5 py-3 text-right"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-taker-brown/10">
            {members.map((m) => (
              <tr key={m.id}>
                <td className="px-5 py-3 font-semibold text-taker-brownDark">{m.full_name}</td>
                <td className="px-5 py-3 text-taker-brown/80">{m.email}</td>
                <td className="px-5 py-3 capitalize text-xs">{m.role.replaceAll("_", " ")}</td>
                <td className="px-5 py-3 text-right">
                  <button onClick={() => remove(m.id)} className="p-1.5 text-taker-brown/60 hover:text-[#84432C]" aria-label="Remove member">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
