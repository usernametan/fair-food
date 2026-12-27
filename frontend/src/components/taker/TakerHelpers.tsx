"use client";

import { useEffect, useState } from "react";
import { Clock } from "lucide-react";
import { API_BASE } from "@/lib/api";

export function TakerStatusPill({ status }: { status: string }) {
  const styles: Record<string, string> = {
    pending: "bg-[#1D2F22] text-[#B8DF94] border-[#335139]",
    awaiting_confirmation: "bg-[#312618] text-[#F2C382] border-[#574124]",
    confirmed: "bg-[#1F3424] text-[#9BE074] border-[#3B6242]",
    on_the_way: "bg-[#1F3424] text-[#9BE074] border-[#3B6242]",
    arrived: "bg-[#243D29] text-[#A9EA85] border-[#426E4A]",
    collected: "bg-[#1B2E22] text-[#95CE69] border-[#2E4E37]",
    completed: "bg-[#1B2E22] text-[#95CE69] border-[#2E4E37]",
    allocated: "bg-[#312618] text-[#F2C382] border-[#574124]",
    not_selected: "bg-[#1E2521] text-[#98A89E] border-[#2E3A33]",
    declined: "bg-[#1E2521] text-[#98A89E] border-[#2E3A33]",
    expired: "bg-[#331E1B] text-[#F29C8A] border-[#59312B]",
    cancelled: "bg-[#1E2521] text-[#98A89E] border-[#2E3A33]",
    no_show: "bg-[#331E1B] text-[#F29C8A] border-[#59312B]",
  };
  const labels: Record<string, string> = {
    awaiting_confirmation: "Confirm Pickup",
    not_selected: "Not Selected",
    on_the_way: "On the Way",
    no_show: "No-show",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
        styles[status] || "bg-[#1D2A22] text-[#9DB0A3] border-[#2C3F33]"
      }`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {labels[status] || status.replaceAll("_", " ")}
    </span>
  );
}

export function ServerCountdown({
  targetIso,
  prefix = "",
  variant = "olive",
}: {
  targetIso: string;
  prefix?: string;
  variant?: "olive" | "copper";
}) {
  const [text, setText] = useState("—");
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    const tick = () => {
      const diff = new Date(targetIso).getTime() - Date.now();
      if (diff <= 0) {
        setText("Ended");
        setExpired(true);
        return;
      }
      const m = Math.floor(diff / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      setText(`${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`);
      setExpired(false);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [targetIso]);

  const cls = expired
    ? "bg-[#3A211C]/90 text-[#F2A18E] border border-[#5B322A]"
    : variant === "copper"
    ? "bg-[#92C667] text-[#0E1712]"
    : "bg-[#0F1B14]/90 text-[#B8DF94] border border-[#34543C]";

  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums ${cls}`}>
      <Clock className="h-3 w-3" />
      {prefix ? `${prefix} ${text}` : text}
    </span>
  );
}

export function resolveFoodImage(url?: string | null, category?: string) {
  if (url) {
    if (url.startsWith("/uploads/")) {
      return `${API_BASE}${url}`;
    }
    return url;
  }
  if (category === "bakery") return "/images/bakery-pack.png";
  if (category === "produce") return "/images/paneer-rice.png";
  return "/images/veg-biryani.png";
}

export function TakerLeafMark({ className = "w-7 h-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 32" fill="none" className={`select-none ${className}`} aria-hidden>
      <path d="M20 29 C12 24 6 15 6 6 C14 7 20 14 20 24 Z" fill="#A8D66D" />
      <path d="M20 29 C28 24 34 15 34 6 C26 7 20 14 20 24 Z" fill="#6F9B47" />
      <path d="M20 29 C18 20 19 10 20 3 C21 10 22 20 20 29 Z" fill="#C5DEA0" fillOpacity="0.8" />
    </svg>
  );
}

export function FoodCrateIllustration({ className = "w-20 h-16" }: { className?: string }) {
  return (
    <svg viewBox="0 0 110 86" fill="none" className={`pointer-events-none select-none shrink-0 ${className}`} aria-hidden>
      <ellipse cx="55" cy="76" rx="46" ry="6" fill="#C4B68C" fillOpacity="0.45" />
      <circle cx="34" cy="30" r="11" fill="#8E9E58" />
      <circle cx="52" cy="24" r="12" fill="#D59A4B" />
      <circle cx="72" cy="28" r="11" fill="#C9734A" />
      <path d="M22 36 Q32 18 46 34 Q60 14 76 34 Q88 22 90 38 Z" fill="#778649" />
      <polygon points="16,38 94,38 88,74 22,74" fill="#B58E63" stroke="#6C584C" strokeWidth="1.6" strokeLinejoin="round" />
      <line x1="20" y1="50" x2="90" y2="50" stroke="#6C584C" strokeWidth="1.2" opacity="0.55" />
      <line x1="22" y1="62" x2="88" y2="62" stroke="#6C584C" strokeWidth="1.2" opacity="0.55" />
      <path d="M46 56 C46 53 50 51 55 54 C60 51 64 53 64 56 C64 60 55 64 55 64 C55 64 46 60 46 56 Z" fill="#F0EAD2" fillOpacity="0.7" />
    </svg>
  );
}

export function TakerLeafSprig({ className = "w-28 h-28 text-[#8C9A63]/35" }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" fill="none" className={`pointer-events-none select-none ${className}`} aria-hidden>
      <path d="M18 106 C38 72 64 44 104 16" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M44 76 C32 62 34 46 46 38 C56 50 56 66 44 76 Z" fill="currentColor" fillOpacity="0.6" />
      <path d="M64 56 C66 38 80 28 96 30 C90 46 78 58 64 56 Z" fill="currentColor" fillOpacity="0.5" />
      <path d="M52 68 C68 70 84 62 94 50 C76 48 60 54 52 68 Z" fill="currentColor" fillOpacity="0.4" />
      <path d="M30 88 C20 78 20 66 28 60 C36 68 38 80 30 88 Z" fill="currentColor" fillOpacity="0.5" />
    </svg>
  );
}

export function TakerSparkline({ color = "#A8D66D", variant = 0 }: { color?: string; variant?: number }) {
  const paths = [
    "M0 24 C20 22, 34 14, 56 17 C78 20, 92 8, 110 6",
    "M0 23 C22 22, 42 18, 62 12 C80 7, 94 12, 110 8",
    "M0 25 C24 22, 44 16, 68 13 C86 11, 98 6, 110 5",
    "M0 24 C26 23, 46 19, 68 15 C88 12, 98 8, 110 6",
  ];
  const d = paths[variant % paths.length];
  return (
    <svg viewBox="0 0 110 28" fill="none" className="w-full h-9 opacity-90" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id={`spark-fill-${variant}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0.01" />
        </linearGradient>
      </defs>
      <path d={`${d} L110 28 L0 28 Z`} fill={`url(#spark-fill-${variant})`} />
      <path d={d} stroke={color} strokeWidth="1.6" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export function TakerEmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-[20px] bg-[#131D18] border border-[#223228] p-10 text-center space-y-2.5">
      <h3 className="font-display text-lg font-bold text-[#EAF1EC]">{title}</h3>
      <p className="text-sm text-[#8CA093] max-w-md mx-auto">{description}</p>
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}
