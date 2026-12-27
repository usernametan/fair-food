"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, Search } from "lucide-react";
import { API_BASE, apiFetch, TOKEN_KEY } from "@/lib/api";
import { BatchStatusPill, formatFriendlyDate } from "@/components/provider/ProviderHelpers";
import { DarkSelect } from "@/components/taker/DarkSelect";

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

const STATUS_OPTIONS = [
  { value: "all", label: "All Statuses" },
  { value: "completed", label: "Completed" },
  { value: "allocated", label: "Allocated" },
  { value: "cancelled", label: "Cancelled" },
  { value: "expired", label: "Expired" },
];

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
          <h1 className="font-display text-3xl sm:text-[34px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
            Donation History
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Search, filter, and export completed, allocated, cancelled, and expired batches.
          </p>
        </div>
        <button onClick={exportCsv} className="taker-btn-secondary">
          <Download className="h-4 w-4 text-[var(--primary)]" /> Export CSV
        </button>
      </div>

      {err && <div className="taker-alert-err">{err}</div>}

      <div className="taker-card-static p-4 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            className="taker-input pl-10"
            placeholder="Search food name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <DarkSelect
          value={status}
          onChange={setStatus}
          options={STATUS_OPTIONS}
          className="min-w-[175px]"
          aria-label="Filter by status"
        />
      </div>

      <div className="taker-card-static overflow-x-auto no-scrollbar">
        <table className="w-full text-sm">
          <thead className="bg-[#0D1412] border-b border-[var(--border)] text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
            <tr>
              <th className="px-5 py-3.5">Batch</th>
              <th className="px-5 py-3.5">Category</th>
              <th className="px-5 py-3.5">Meals</th>
              <th className="px-5 py-3.5">Recipients</th>
              <th className="px-5 py-3.5">Date</th>
              <th className="px-5 py-3.5">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#29332E]">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-5 py-10 text-center text-sm text-[var(--text-muted)]">
                  No donation history matches your current filter.
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id} className="hover:bg-[#202A25]/60 transition">
                  <td className="px-5 py-3.5 font-semibold text-[var(--text-primary)]">
                    #{r.id} · {r.title}
                  </td>
                  <td className="px-5 py-3.5 capitalize text-[var(--text-secondary)]">
                    {r.category.replace("_", " ")}
                  </td>
                  <td className="px-5 py-3.5 font-semibold text-[var(--primary)] tabular-nums">
                    {r.total_quantity}
                  </td>
                  <td className="px-5 py-3.5 text-[var(--text-secondary)] tabular-nums">
                    {r.winner_count || "—"}
                  </td>
                  <td className="px-5 py-3.5 text-xs text-[var(--text-muted)]">
                    {formatFriendlyDate(r.created_at)}
                  </td>
                  <td className="px-5 py-3.5">
                    <BatchStatusPill status={r.status} />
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
