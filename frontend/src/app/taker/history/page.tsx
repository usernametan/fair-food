"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, Search } from "lucide-react";
import { API_BASE, apiFetch, TOKEN_KEY } from "@/lib/api";
import { TakerEmptyState, TakerStatusPill, resolveFoodImage } from "@/components/taker/TakerHelpers";
import { DarkSelect } from "@/components/taker/DarkSelect";

interface HistRow {
  id: number;
  batch_title: string;
  batch_photo_url: string | null;
  provider_name: string;
  allocated_meals: number;
  collected_meals: number | null;
  status: string;
  collected_at: string | null;
  created_at: string;
}

export default function CollectionHistoryPage() {
  const [rows, setRows] = useState<HistRow[]>([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const p = new URLSearchParams();
    if (search.trim()) p.set("search", search.trim());
    if (status !== "all") p.set("status", status);
    const data = await apiFetch<HistRow[]>(`/api/v1/taker/history?${p.toString()}`);
    setRows(data);
  }, [search, status]);

  useEffect(() => {
    load();
  }, [load]);

  const exportCsv = async () => {
    setErr("");
    try {
      const token = localStorage.getItem(TOKEN_KEY);
      const res = await fetch(`${API_BASE}/api/v1/taker/history/export`, {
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
      a.download = "fairfood-collections.csv";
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
          <h1 className="font-display text-3xl sm:text-[32px] font-bold text-[var(--text-primary)] tracking-tight">
            Collection History
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Complete record of meals collected and past pickup outcomes.
          </p>
        </div>
        <button onClick={exportCsv} className="taker-btn-secondary">
          <Download className="h-4 w-4 text-[var(--primary)]" /> Export CSV
        </button>
      </div>

      {err && <div className="taker-alert-err">{err}</div>}

      <div className="taker-card-static p-4 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            className="taker-input pl-10"
            placeholder="Search food or provider..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <DarkSelect
          value={status}
          onChange={setStatus}
          aria-label="Filter by status"
          className="min-w-[190px]"
          options={[
            { value: "all", label: "All Statuses" },
            { value: "collected", label: "Collected" },
            { value: "confirmed", label: "Confirmed" },
            { value: "awaiting_confirmation", label: "Awaiting Confirmation" },
            { value: "declined", label: "Declined" },
            { value: "expired", label: "Expired" },
          ]}
        />
      </div>

      {rows.length === 0 ? (
        <TakerEmptyState
          title="No collection history available yet."
          description="Your successfully completed food collections will appear here."
        />
      ) : (
        <div className="taker-card-static overflow-x-auto no-scrollbar">
          <table className="w-full text-sm">
            <thead className="bg-[var(--bg-sidebar)] text-left text-xs uppercase tracking-wider text-[var(--text-muted)] border-b border-[var(--border)]">
              <tr>
                <th className="px-5 py-3.5">Food</th>
                <th className="px-5 py-3.5">Provider</th>
                <th className="px-5 py-3.5">Allocated</th>
                <th className="px-5 py-3.5">Collected</th>
                <th className="px-5 py-3.5">Date</th>
                <th className="px-5 py-3.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-[#202A25]/60 transition">
                  <td className="px-5 py-3.5 flex items-center gap-3">
                    <img src={resolveFoodImage(r.batch_photo_url)} alt={r.batch_title} className="h-10 w-10 rounded-lg object-cover shrink-0 bg-[var(--bg-elevated)]" />
                    <span className="font-semibold text-[var(--text-primary)]">{r.batch_title}</span>
                  </td>
                  <td className="px-5 py-3.5 text-[var(--text-secondary)]">{r.provider_name}</td>
                  <td className="px-5 py-3.5 font-semibold text-[var(--text-primary)]">{r.allocated_meals}</td>
                  <td className="px-5 py-3.5 font-semibold text-[var(--primary)]">{r.collected_meals ?? "—"}</td>
                  <td className="px-5 py-3.5 text-xs text-[var(--text-muted)]">
                    {new Date(r.collected_at || r.created_at).toLocaleDateString()}
                  </td>
                  <td className="px-5 py-3.5"><TakerStatusPill status={r.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
