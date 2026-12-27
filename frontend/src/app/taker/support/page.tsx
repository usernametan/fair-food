"use client";

import { useState } from "react";
import { HelpCircle, Send } from "lucide-react";
import { apiFetch } from "@/lib/api";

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
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-taker-brownDark">Help &amp; Support</h1>
        <p className="mt-1 text-sm text-taker-brown/75">Browse common questions or report a pickup/quality concern.</p>
      </div>

      {msg && <div className="rounded-[14px] bg-taker-tea border border-taker-olive px-4 py-3 text-sm text-taker-brownDark">{msg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-[20px] bg-taker-surface border border-taker-brown/12 p-6 space-y-3 shadow-editorial">
          <h2 className="font-display text-xl font-bold flex items-center gap-2 text-taker-brownDark"><HelpCircle className="h-5 w-5 text-taker-olive" /> FAQs</h2>
          {FAQS.map(([q, a]) => (
            <div key={q} className="rounded-[14px] bg-taker-cream/70 p-4 space-y-1">
              <p className="font-semibold text-sm text-taker-brownDark">{q}</p>
              <p className="text-xs text-taker-brown/80">{a}</p>
            </div>
          ))}
        </div>

        <form onSubmit={submit} className="rounded-[20px] bg-taker-surface border border-taker-brown/12 p-6 space-y-4 shadow-editorial h-fit">
          <h2 className="font-display text-xl font-bold flex items-center gap-2 text-taker-brownDark"><Send className="h-5 w-5 text-taker-copper" /> Contact Support</h2>
          <input required className="input" placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
          <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="general">General Question</option>
            <option value="pickup">Pickup Issue</option>
            <option value="quality">Food Quality Concern</option>
            <option value="technical">Technical Problem</option>
          </select>
          <textarea required rows={4} className="input" placeholder="Describe your issue..." value={message} onChange={(e) => setMessage(e.target.value)} />
          <button type="submit" className="w-full rounded-[12px] bg-taker-copper py-2.5 text-sm font-semibold text-white hover:bg-taker-copperHover transition">Submit Support Request</button>
        </form>
      </div>
    </div>
  );
}
