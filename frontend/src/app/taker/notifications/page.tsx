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
          <h1 className="font-display text-3xl sm:text-[32px] font-bold text-[var(--text-primary)] tracking-tight">
            Notifications
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Allocation results, 5-minute pickup reminders, and updates.
          </p>
        </div>
        <button onClick={markAll} className="taker-btn-secondary !py-2 !text-xs">
          <CheckCheck className="h-4 w-4 text-[var(--primary)]" /> Mark all read
        </button>
      </div>

      {items.length === 0 ? (
        <TakerEmptyState
          title="You're all caught up!"
          description="Important updates about your requests and pickups will appear here."
        />
      ) : (
        <div className="space-y-3">
          {items.map((n) => (
            <div
              key={n.id}
              className={`rounded-[16px] border p-4 flex items-start gap-3.5 transition ${
                n.is_read
                  ? "bg-[var(--bg-card)] border-[var(--border)] opacity-75"
                  : "bg-[var(--bg-elevated)] border-[var(--border-hover)]"
              }`}
            >
              <span className="h-9 w-9 rounded-full bg-[var(--bg-sidebar)] border border-[var(--border)] flex items-center justify-center shrink-0">
                <Bell className={`h-4 w-4 ${n.is_read ? "text-[var(--text-muted)]" : "text-[var(--primary)]"}`} />
              </span>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-sm text-[var(--text-primary)]">{n.title}</p>
                  <span className="text-[11px] text-[var(--text-muted)] whitespace-nowrap">
                    {new Date(n.created_at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">{n.body}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
