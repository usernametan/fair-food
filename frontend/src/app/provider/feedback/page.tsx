"use client";

import { useCallback, useEffect, useState } from "react";
import { Star } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { formatFriendlyDate } from "@/components/provider/ProviderHelpers";

interface PendingAlloc {
  id: number;
  batch_title: string;
  taker_name: string;
  collected_meals: number;
  is_rated: boolean;
}

interface FeedbackRow {
  id: number;
  batch_title: string;
  taker_name: string;
  punctuality_rating: number;
  communication_rating: number;
  comment: string;
  created_at: string;
}

export default function PickupFeedbackPage() {
  const [pending, setPending] = useState<PendingAlloc[]>([]);
  const [history, setHistory] = useState<FeedbackRow[]>([]);
  const [selected, setSelected] = useState<PendingAlloc | null>(null);
  const [punctuality, setPunctuality] = useState(5);
  const [comm, setComm] = useState(5);
  const [comment, setComment] = useState("");
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    const [a, h] = await Promise.all([
      apiFetch<PendingAlloc[]>("/api/v1/provider/allocations?status=collected"),
      apiFetch<FeedbackRow[]>("/api/v1/provider/feedback"),
    ]);
    setPending(a.filter((x) => !x.is_rated));
    setHistory(h);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    await apiFetch(`/api/v1/provider/allocations/${selected.id}/feedback`, {
      method: "POST",
      body: JSON.stringify({ punctuality_rating: punctuality, communication_rating: comm, comment }),
    });
    setMsg("Feedback submitted — thank you!");
    setSelected(null);
    setComment("");
    await load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl sm:text-[34px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
          Pickup Feedback
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Rate punctuality and communication after handovers to improve platform reliability.
        </p>
      </div>

      {msg && <div className="taker-alert-ok">{msg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        <div className="taker-card-static p-6 space-y-4">
          <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
            Awaiting Your Rating
          </h2>
          {pending.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">All completed pickups have been rated.</p>
          ) : (
            <div className="space-y-3">
              {pending.map((p) => (
                <div
                  key={p.id}
                  className="rounded-[14px] border border-[var(--border)] bg-[#0D1412] p-4 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-[var(--text-primary)] truncate">
                      {p.batch_title}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {p.taker_name} · {p.collected_meals} meals
                    </p>
                  </div>
                  <button
                    onClick={() => setSelected(p)}
                    className="taker-btn-primary !py-1.5 !px-3.5 !text-xs shrink-0"
                  >
                    Rate
                  </button>
                </div>
              ))}
            </div>
          )}

          {selected && (
            <form
              onSubmit={submit}
              className="rounded-[14px] bg-[#101716] border border-[var(--border-hover)] p-4 space-y-3"
            >
              <p className="text-sm font-bold text-[var(--text-primary)]">
                Rating: {selected.taker_name}
              </p>
              <div className="grid grid-cols-2 gap-3 text-xs text-[var(--text-secondary)]">
                <label className="space-y-1.5">
                  Punctuality (1-5)
                  <input
                    type="number"
                    min={1}
                    max={5}
                    className="taker-input tabular-nums"
                    value={punctuality}
                    onChange={(e) => setPunctuality(Number(e.target.value))}
                  />
                </label>
                <label className="space-y-1.5">
                  Communication (1-5)
                  <input
                    type="number"
                    min={1}
                    max={5}
                    className="taker-input tabular-nums"
                    value={comm}
                    onChange={(e) => setComm(Number(e.target.value))}
                  />
                </label>
              </div>
              <textarea
                rows={2}
                className="taker-input"
                placeholder="Optional notes..."
                value={comment}
                onChange={(e) => setComment(e.target.value)}
              />
              <div className="flex gap-2">
                <button type="submit" className="taker-btn-primary !py-2 !text-xs">
                  Submit Feedback
                </button>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="taker-btn-secondary !py-2 !text-xs"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>

        <div className="taker-card-static p-6 space-y-4">
          <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
            Submitted History
          </h2>
          {history.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">No feedback submitted yet.</p>
          ) : (
            <div className="space-y-3">
              {history.map((h) => (
                <div
                  key={h.id}
                  className="rounded-[14px] border border-[var(--border)] bg-[#0D1412] p-4 space-y-1.5"
                >
                  <div className="flex justify-between items-center gap-2">
                    <span className="font-semibold text-sm text-[var(--text-primary)]">
                      {h.taker_name}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--warning)] tabular-nums">
                      <Star className="h-3.5 w-3.5 fill-[#E9B96E] text-[#E9B96E]" />
                      {((h.punctuality_rating + h.communication_rating) / 2).toFixed(1)}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-muted)]">
                    {h.batch_title} · {formatFriendlyDate(h.created_at)}
                  </p>
                  {h.comment && (
                    <p className="text-xs text-[var(--text-secondary)] italic">
                      &ldquo;{h.comment}&rdquo;
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
