"use client";

import { useCallback, useEffect, useState } from "react";
import { Star } from "lucide-react";
import { apiFetch } from "@/lib/api";

interface PickupItem {
  id: number;
  batch_title: string;
  provider_name: string;
  collected_meals: number;
  is_rated: boolean;
}

interface FeedbackHistory {
  id: number;
  batch_title: string;
  provider_name: string;
  freshness_rating: number;
  quality_rating: number;
  packaging_rating: number;
  accuracy_rating: number;
  comment: string;
  issue_reported: boolean;
}

function Stars({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm font-medium text-taker-brownDark">{label}</span>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" onClick={() => onChange(n)} aria-label={`${label} ${n}`}>
            <Star className={`h-5 w-5 ${n <= value ? "fill-taker-copper text-taker-copper" : "text-taker-brown/25"}`} />
          </button>
        ))}
      </div>
    </div>
  );
}

export default function FoodFeedbackPage() {
  const [pending, setPending] = useState<PickupItem[]>([]);
  const [history, setHistory] = useState<FeedbackHistory[]>([]);
  const [selected, setSelected] = useState<PickupItem | null>(null);
  const [fresh, setFresh] = useState(5);
  const [qual, setQual] = useState(5);
  const [pack, setPack] = useState(5);
  const [acc, setAcc] = useState(5);
  const [comment, setComment] = useState("");
  const [issue, setIssue] = useState(false);
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    const [p, h] = await Promise.all([
      apiFetch<PickupItem[]>("/api/v1/taker/pickups?status=collected"),
      apiFetch<FeedbackHistory[]>("/api/v1/taker/feedback"),
    ]);
    setPending(p.filter((x) => !x.is_rated));
    setHistory(h);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    await apiFetch(`/api/v1/taker/allocations/${selected.id}/feedback`, {
      method: "POST",
      body: JSON.stringify({
        freshness_rating: fresh,
        quality_rating: qual,
        packaging_rating: pack,
        accuracy_rating: acc,
        comment,
        issue_reported: issue,
      }),
    });
    setMsg("Thank you! Your food quality feedback has been recorded.");
    setSelected(null);
    setComment("");
    setIssue(false);
    await load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-taker-brownDark">Food Feedback</h1>
        <p className="mt-1 text-sm text-taker-brown/75">
          Share feedback on freshness, quality, packaging, and accuracy. Feedback is not food-safety certification.
        </p>
      </div>

      {msg && <div className="rounded-[14px] bg-taker-tea border border-taker-olive px-4 py-3 text-sm text-taker-brownDark">{msg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-[20px] bg-taker-surface border border-taker-brown/12 p-6 space-y-4 shadow-editorial">
          <h2 className="font-display text-xl font-bold text-taker-brownDark">Awaiting Feedback</h2>
          {pending.length === 0 ? (
            <p className="text-sm text-taker-brown/70">You&apos;ve rated all your collected meals.</p>
          ) : (
            <div className="space-y-2.5">
              {pending.map((p) => (
                <div key={p.id} className="rounded-[14px] border border-taker-brown/12 p-4 flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-sm text-taker-brownDark">{p.batch_title}</p>
                    <p className="text-xs text-taker-brown/70">{p.provider_name} · {p.collected_meals} meals</p>
                  </div>
                  <button onClick={() => setSelected(p)} className="rounded-[10px] bg-taker-copper px-4 py-1.5 text-xs font-semibold text-white hover:bg-taker-copperHover transition">
                    Rate Food
                  </button>
                </div>
              ))}
            </div>
          )}

          {selected && (
            <form onSubmit={submit} className="rounded-[16px] bg-taker-tea/50 border border-taker-olive/50 p-5 space-y-3">
              <p className="font-display font-bold text-taker-brownDark">{selected.batch_title} · {selected.provider_name}</p>
              <Stars label="Freshness" value={fresh} onChange={setFresh} />
              <Stars label="Taste & Quality" value={qual} onChange={setQual} />
              <Stars label="Packaging" value={pack} onChange={setPack} />
              <Stars label="Listing Accuracy" value={acc} onChange={setAcc} />
              <label className="flex items-center gap-2 text-xs text-[#84432C] pt-1">
                <input type="checkbox" checked={issue} onChange={(e) => setIssue(e.target.checked)} />
                Report an issue with this batch to Admin
              </label>
              <textarea rows={2} className="w-full rounded-[10px] border border-taker-brown/20 bg-white p-2.5 text-sm" placeholder="Optional comments..." value={comment} onChange={(e) => setComment(e.target.value)} />
              <div className="flex gap-2">
                <button type="submit" className="rounded-[10px] bg-taker-copper px-4 py-2 text-xs font-semibold text-white">Submit Feedback</button>
                <button type="button" onClick={() => setSelected(null)} className="rounded-[10px] border border-taker-brown/20 bg-white px-4 py-2 text-xs">Cancel</button>
              </div>
            </form>
          )}
        </div>

        <div className="rounded-[20px] bg-taker-surface border border-taker-brown/12 p-6 space-y-4 shadow-editorial">
          <h2 className="font-display text-xl font-bold text-taker-brownDark">Submitted Feedback</h2>
          {history.length === 0 ? (
            <p className="text-sm text-taker-brown/70">No feedback submitted yet.</p>
          ) : (
            <div className="space-y-3">
              {history.map((h) => (
                <div key={h.id} className="rounded-[14px] border border-taker-brown/12 p-4 space-y-1">
                  <div className="flex justify-between">
                    <span className="font-semibold text-sm text-taker-brownDark">{h.batch_title}</span>
                    <span className="text-xs font-semibold text-taker-copper">
                      ★ {((h.freshness_rating + h.quality_rating + h.packaging_rating + h.accuracy_rating) / 4).toFixed(1)}
                    </span>
                  </div>
                  <p className="text-xs text-taker-brown/70">{h.provider_name}</p>
                  {h.comment && <p className="text-xs italic text-taker-brown/85">&ldquo;{h.comment}&rdquo;</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
