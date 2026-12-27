"use client";

import { useCallback, useEffect, useState } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { formatFriendlyDate } from "@/components/provider/ProviderHelpers";

interface Notif {
  id: number;
  title: string;
  body: string;
  is_read: boolean;
  created_at: string;
}

export default function NotificationsPage() {
  const [items, setItems] = useState<Notif[]>([]);

  const load = useCallback(async () => {
    const data = await apiFetch<Notif[]>("/api/v1/provider/notifications");
    setItems(data);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const markAll = async () => {
    await apiFetch("/api/v1/provider/notifications/read-all", { method: "POST" });
    await load();
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-[34px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
            Notifications
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Stay updated on batch windows, pickups, and milestones.
          </p>
        </div>
        <button onClick={markAll} className="taker-btn-secondary !py-2 !text-xs">
          <CheckCheck className="h-4 w-4 text-[var(--primary)]" /> Mark all read
        </button>
      </div>

      <div className="space-y-3">
        {items.length === 0 ? (
          <div className="taker-card-static p-10 text-center text-sm text-[var(--text-muted)]">
            No notifications yet.
          </div>
        ) : (
          items.map((n) => (
            <div
              key={n.id}
              className={`taker-card p-5 flex items-start gap-3.5 ${
                n.is_read ? "opacity-75" : "!border-[var(--border-hover)] !bg-[#1A261E]"
              }`}
            >
              <span
                className={`h-9 w-9 rounded-full flex items-center justify-center shrink-0 border ${
                  n.is_read
                    ? "bg-[var(--bg-elevated)] border-[var(--border)] text-[var(--text-muted)]"
                    : "bg-[#1D2F22] border-[#3B6242] text-[var(--primary)]"
                }`}
              >
                <Bell className="h-4 w-4" />
              </span>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-sm text-[var(--text-primary)] truncate">
                    {n.title}
                  </p>
                  <span className="text-[11px] text-[var(--text-muted)] shrink-0">
                    {formatFriendlyDate(n.created_at)}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                  {n.body}
                </p>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
