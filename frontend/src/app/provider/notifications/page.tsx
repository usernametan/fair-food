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
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-olivecharcoal">
            Notifications
          </h1>
          <p className="mt-1 text-sm text-muted">Stay updated on batch windows, pickups, and milestones.</p>
        </div>
        <button onClick={markAll} className="btn-secondary !py-2 !text-xs">
          <CheckCheck className="h-4 w-4" /> Mark all read
        </button>
      </div>

      <div className="space-y-3">
        {items.length === 0 ? (
          <div className="provider-card p-8 text-center text-sm text-muted">No notifications yet.</div>
        ) : (
          items.map((n) => (
            <div
              key={n.id}
              className={`provider-card p-5 flex items-start gap-3.5 ${
                n.is_read ? "opacity-75" : "border-bronze/50 bg-[#FFFDF2]"
              }`}
            >
              <span className={`h-9 w-9 rounded-full flex items-center justify-center shrink-0 ${n.is_read ? "bg-beige text-sage" : "bg-papaya text-bronze-dark"}`}>
                <Bell className="h-4 w-4" />
              </span>
              <div className="flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-sm text-olivecharcoal">{n.title}</p>
                  <span className="text-[11px] text-muted">{formatFriendlyDate(n.created_at)}</span>
                </div>
                <p className="text-xs text-muted mt-0.5">{n.body}</p>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
