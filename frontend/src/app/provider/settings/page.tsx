"use client";

import { useState } from "react";
import { HelpCircle, Lock, Send } from "lucide-react";
import { apiFetch } from "@/lib/api";

const FAQS = [
  [
    "How long does the request window last?",
    "Every published surplus batch stays open for a fixed 10-minute request window so multiple eligible organizations have a fair chance to request.",
  ],
  [
    "Can I choose which NGO gets my food?",
    "No—during the window you only see the request count. Our automated system assigns pickups fairly behind the scenes.",
  ],
  [
    "What if an organization misses its 5-minute confirmation?",
    "Unconfirmed meals are automatically rolled over to the next eligible requester without any manual work from you.",
  ],
  [
    "How do I verify a pickup?",
    "Ask the arriving taker for their 4-digit OTP, enter it under Allocations & Pickups, and record the exact meal count handed over.",
  ],
];

export default function SettingsSupportPage() {
  const [curPw, setCurPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    try {
      await apiFetch("/api/v1/provider/account/change-password", {
        method: "POST",
        body: JSON.stringify({ current_password: curPw, new_password: newPw }),
      });
      setCurPw("");
      setNewPw("");
      setMsg("Password updated successfully.");
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Failed to update password");
    }
  };

  const sendTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    try {
      await apiFetch("/api/v1/provider/support/tickets", {
        method: "POST",
        body: JSON.stringify({ subject, category: "support", message }),
      });
      setSubject("");
      setMessage("");
      setMsg("Support ticket submitted! Our team will follow up shortly.");
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Could not submit ticket");
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display text-3xl sm:text-[34px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
          Settings &amp; Support
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Manage account security, browse FAQs, or report an issue.
        </p>
      </div>

      {msg && <div className="taker-alert-ok">{msg}</div>}
      {err && <div className="taker-alert-err">{err}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <form onSubmit={changePassword} className="taker-card-static p-6 space-y-4">
          <h2 className="font-display text-xl font-bold text-[var(--text-primary)] flex items-center gap-2">
            <Lock className="h-5 w-5 text-[var(--primary)]" /> Change Password
          </h2>
          <input
            type="password"
            required
            className="taker-input"
            placeholder="Current password"
            value={curPw}
            onChange={(e) => setCurPw(e.target.value)}
          />
          <input
            type="password"
            required
            minLength={8}
            className="taker-input"
            placeholder="New password (min 8 chars)"
            value={newPw}
            onChange={(e) => setNewPw(e.target.value)}
          />
          <button type="submit" className="taker-btn-primary">
            Update Password
          </button>
        </form>

        <form onSubmit={sendTicket} className="taker-card-static p-6 space-y-4">
          <h2 className="font-display text-xl font-bold text-[var(--text-primary)] flex items-center gap-2">
            <Send className="h-5 w-5 text-[var(--primary)]" /> Report an Issue / Support
          </h2>
          <input
            required
            className="taker-input"
            placeholder="Subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
          />
          <textarea
            rows={3}
            required
            className="taker-input"
            placeholder="Describe your question or issue..."
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
          <button type="submit" className="taker-btn-secondary">
            Submit Ticket
          </button>
        </form>
      </div>

      <div className="taker-card-static p-6 space-y-4">
        <h2 className="font-display text-xl font-bold text-[var(--text-primary)] flex items-center gap-2">
          <HelpCircle className="h-5 w-5 text-[var(--primary)]" /> Frequently Asked Questions
        </h2>
        <div className="space-y-3">
          {FAQS.map(([q, a]) => (
            <div
              key={q}
              className="rounded-[14px] bg-[#0D1412] border border-[var(--border)] p-4 space-y-1"
            >
              <p className="font-semibold text-sm text-[var(--text-primary)]">{q}</p>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{a}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
