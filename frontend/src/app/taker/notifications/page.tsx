"use client";

import { useCallback, useEffect, useState } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { TakerEmptyState } from "@/components/taker/TakerHelpers";

interface Notif {
  id: number;
  title: string;
  body: string;
  is_read: boolean;
  created_at: string;
}

export default function TakerNotificationsPage() {
  const [items, setItems] = useState<Notif[]>([]);

  const load = useCallback(async () => {
    setItems(await apiFetch<Notif[]>("/api/v1/taker/notifications"));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const markAll = async () => {
    await apiFetch("/api/v1/taker/notifications/read-all", { method: "POST" });
    await load();
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-taker-brownDark">Notifications</h1>
          <p className="mt-1 text-sm text-taker-brown/75">Allocation results, 5-minute pickup reminders, and updates.</p>
        </div>
        <button onClick={markAll} className="inline-flex items-center gap-1.5 rounded-[12px] border border-taker-brown/20 bg-taker-surface px-4 py-2 text-xs font-semibold text-taker-brown hover:bg-taker-tea/60 transition">
          <CheckCheck className="h-4 w-4" /> Mark all read
        </button>
      </div>

      {items.length === 0 ? (
        <TakerEmptyState title="You're all caught up!" description="Important updates about your requests and pickups will appear here." />
      ) : (
        <div className="space-y-3">
          {items.map((n) => (
            <div key={n.id} className={`rounded-[16px] border p-4 flex items-start gap-3.5 ${n.is_read ? "bg-taker-surface/75 border-taker-brown/10" : "bg-taker-tea/65 border-taker-olive"}`}>
              <span className="h-9 w-9 rounded-full bg-taker-surface flex items-center justify-center shrink-0">
                <Bell className="h-4 w-4 text-taker-copper" />
              </span>
              <div className="flex-1">
                <p className="font-semibold text-sm text-taker-brownDark">{n.title}</p>
                <p className="text-xs text-taker-brown/80 mt-0.5">{n.body}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
