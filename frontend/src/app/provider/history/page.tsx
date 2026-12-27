"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, Search } from "lucide-react";
import { API_BASE, apiFetch, TOKEN_KEY } from "@/lib/api";
import { BatchStatusPill, formatFriendlyDate } from "@/components/provider/ProviderHelpers";

interface HistoryRow {
  id: number;
  title: string;
  category: string;
  dietary_type: string;
  total_quantity: number;
  allocated_total: number;
  winner_count: number;
  status: string;
  created_at: string;
}

export default function DonationHistoryPage() {
  const [rows, setRows] = useState<HistoryRow[]>([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const p = new URLSearchParams();
    if (search.trim()) p.set("search", search.trim());
    if (status !== "all") p.set("status", status);
    const data = await apiFetch<HistoryRow[]>(`/api/v1/provider/history?${p.toString()}`);
    setRows(data);
  }, [search, status]);

  useEffect(() => {
    load();
  }, [load]);

  const exportCsv = async () => {
    setErr("");
    try {
      const token = localStorage.getItem(TOKEN_KEY);
      const res = await fetch(`${API_BASE}/api/v1/provider/history/export`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        let msg = `Export failed (${res.status})`;
        try {
          const b = await res.json();
          msg = b.detail || msg;
        } catch {
          // ignore
        }
        throw new Error(msg);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "fairfood-donations.csv";
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not export CSV");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-olivecharcoal">
            Donation History
          </h1>
          <p className="mt-1 text-sm text-muted">
            Search, filter, and export completed, allocated, cancelled, and expired batches.
          </p>
        </div>
        <button onClick={exportCsv} className="btn-secondary">
          <Download className="h-4 w-4" /> Export CSV
        </button>
      </div>

      {err && <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-terracotta">{err}</div>}

      <div className="provider-card p-4 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="h-4 w-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input className="input pl-10" placeholder="Search food name..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className="input !w-auto min-w-[160px]" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">All Statuses</option>
          <option value="completed">Completed</option>
          <option value="allocated">Allocated</option>
          <option value="cancelled">Cancelled</option>
          <option value="expired">Expired</option>
        </select>
      </div>

      <div className="provider-card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-beige/55 text-left text-xs uppercase tracking-wider text-muted">
            <tr>
              <th className="px-5 py-3.5">Batch</th>
              <th className="px-5 py-3.5">Category</th>
              <th className="px-5 py-3.5">Meals</th>
              <th className="px-5 py-3.5">Recipients</th>
              <th className="px-5 py-3.5">Date</th>
              <th className="px-5 py-3.5">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAE3C9]">
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-cornsilk/60 transition">
                <td className="px-5 py-3.5 font-semibold text-olivecharcoal">
                  #{r.id} · {r.title}
                </td>
                <td className="px-5 py-3.5 capitalize text-muted">{r.category.replace("_", " ")}</td>
                <td className="px-5 py-3.5 font-semibold">{r.total_quantity}</td>
                <td className="px-5 py-3.5 text-muted">{r.winner_count || "—"}</td>
                <td className="px-5 py-3.5 text-xs text-muted">{formatFriendlyDate(r.created_at)}</td>
                <td className="px-5 py-3.5"><BatchStatusPill status={r.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
