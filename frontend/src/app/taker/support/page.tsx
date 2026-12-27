"use client";

import { useState } from "react";
import { HelpCircle, Send } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { DarkSelect } from "@/components/taker/DarkSelect";

const FAQS = [
  ["Does requesting early increase my chances?", "No. All requests received during the fixed 10-minute window are evaluated fairly together."],
  ["What happens if I miss the 5-minute confirmation timer?", "Your allocation is automatically released and rolled over to the next eligible organization."],
  ["How do I collect my approved food?", "Once confirmed, show your 4-digit OTP code to the provider at pickup so they can verify handover."],
  ["What if a provider cancels?", "External or provider-side cancellations never unfairly penalize your organization's reliability."],
];

export default function TakerSupportPage() {
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState("general");
  const [message, setMessage] = useState("");
  const [msg, setMsg] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch("/api/v1/taker/support/tickets", {
      method: "POST",
      body: JSON.stringify({ subject, category, message }),
    });
    setSubject("");
    setMessage("");
    setMsg("Support request submitted! Our team will respond shortly.");
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display text-3xl sm:text-[32px] font-bold text-[var(--text-primary)] tracking-tight">
          Help &amp; Support
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Browse common questions or report a pickup/quality concern.
        </p>
      </div>

      {msg && <div className="taker-alert-ok">{msg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="taker-card-static p-6 space-y-3">
          <h2 className="font-display text-xl font-bold flex items-center gap-2 text-[var(--text-primary)]">
            <HelpCircle className="h-5 w-5 text-[var(--primary)]" /> FAQs
          </h2>
          {FAQS.map(([q, a]) => (
            <div key={q} className="rounded-[14px] bg-[var(--bg-sidebar)] border border-[var(--border)] p-4 space-y-1">
              <p className="font-semibold text-sm text-[var(--text-primary)]">{q}</p>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{a}</p>
            </div>
          ))}
        </div>

        <form onSubmit={submit} className="taker-card-static p-6 space-y-4 h-fit">
          <h2 className="font-display text-xl font-bold flex items-center gap-2 text-[var(--text-primary)]">
            <Send className="h-5 w-5 text-[var(--primary)]" /> Contact Support
          </h2>
          <input required className="taker-input" placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
          <DarkSelect
            value={category}
            onChange={setCategory}
            aria-label="Support category"
            options={[
              { value: "general", label: "General Question" },
              { value: "pickup", label: "Pickup Issue" },
              { value: "quality", label: "Food Quality Concern" },
              { value: "technical", label: "Technical Problem" },
            ]}
          />
          <textarea required rows={4} className="taker-input" placeholder="Describe your issue..." value={message} onChange={(e) => setMessage(e.target.value)} />
          <button type="submit" className="taker-btn-primary w-full">
            Submit Support Request
          </button>
        </form>
      </div>
    </div>
  );
}
