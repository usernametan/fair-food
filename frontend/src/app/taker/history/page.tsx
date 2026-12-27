"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, Search } from "lucide-react";
import { API_BASE, apiFetch, TOKEN_KEY } from "@/lib/api";
import { TakerEmptyState, TakerStatusPill, resolveFoodImage } from "@/components/taker/TakerHelpers";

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
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-taker-brownDark">Collection History</h1>
          <p className="mt-1 text-sm text-taker-brown/75">Complete record of meals collected and past pickup outcomes.</p>
        </div>
        <button onClick={exportCsv} className="inline-flex items-center gap-2 rounded-[12px] border border-taker-brown/20 bg-taker-surface px-4 py-2.5 text-sm font-medium text-taker-brown hover:bg-taker-tea/60 transition">
          <Download className="h-4 w-4" /> Export CSV
        </button>
      </div>

      {err && <div className="rounded-[14px] bg-[#EED9D0] border border-[#D9B1A1] px-4 py-3 text-sm text-[#84432C]">{err}</div>}

      <div className="rounded-[18px] bg-taker-surface border border-taker-brown/12 p-4 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="h-4 w-4 text-taker-brown/50 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input className="w-full h-11 rounded-[12px] border border-taker-brown/20 bg-taker-cream/40 pl-10 pr-3 text-sm" placeholder="Search food or provider..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className="h-11 rounded-[12px] border border-taker-brown/20 bg-taker-cream/40 px-3 text-sm" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">All Statuses</option>
          <option value="collected">Collected</option>
          <option value="confirmed">Confirmed</option>
          <option value="awaiting_confirmation">Awaiting Confirmation</option>
          <option value="declined">Declined</option>
          <option value="expired">Expired</option>
        </select>
      </div>

      {rows.length === 0 ? (
        <TakerEmptyState title="No collection history available yet." description="Your successfully completed food collections will appear here." />
      ) : (
        <div className="rounded-[20px] bg-taker-surface border border-taker-brown/12 overflow-x-auto shadow-editorial">
          <table className="w-full text-sm">
            <thead className="bg-taker-tea/55 text-left text-xs uppercase tracking-wider text-taker-brown/80">
              <tr>
                <th className="px-5 py-3.5">Food</th>
                <th className="px-5 py-3.5">Provider</th>
                <th className="px-5 py-3.5">Allocated</th>
                <th className="px-5 py-3.5">Collected</th>
                <th className="px-5 py-3.5">Date</th>
                <th className="px-5 py-3.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-taker-brown/10">
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-taker-cream/60 transition">
                  <td className="px-5 py-3.5 flex items-center gap-3">
                    <img src={resolveFoodImage(r.batch_photo_url)} alt={r.batch_title} className="h-10 w-10 rounded-lg object-cover shrink-0" />
                    <span className="font-semibold text-taker-brownDark">{r.batch_title}</span>
                  </td>
                  <td className="px-5 py-3.5 text-taker-brown/80">{r.provider_name}</td>
                  <td className="px-5 py-3.5 font-semibold">{r.allocated_meals}</td>
                  <td className="px-5 py-3.5 font-semibold text-[#49572B]">{r.collected_meals ?? "—"}</td>
                  <td className="px-5 py-3.5 text-xs text-taker-brown/70">{new Date(r.collected_at || r.created_at).toLocaleDateString()}</td>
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
