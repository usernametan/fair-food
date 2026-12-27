"use client";

import { API_BASE } from "@/lib/api";

export function LeafSprig({ className = "w-24 h-24 text-[#A8D66D]/20" }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" fill="none" className={`pointer-events-none select-none ${className}`} aria-hidden>
      <path d="M18 106C36 74 62 46 102 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M44 76C32 62 34 46 46 38C56 50 56 66 44 76Z" fill="currentColor" fillOpacity="0.55" />
      <path d="M64 56C66 38 80 28 96 30C90 46 78 58 64 56Z" fill="currentColor" fillOpacity="0.45" />
      <path d="M52 68C68 70 84 62 94 50C76 48 60 54 52 68Z" fill="currentColor" fillOpacity="0.35" />
      <path d="M30 88C20 78 20 66 28 60C36 68 38 80 30 88Z" fill="currentColor" fillOpacity="0.45" />
    </svg>
  );
}

export function ProviderLeafMark({ className = "w-7 h-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 32" fill="none" className={`select-none ${className}`} aria-hidden>
      <path d="M20 29 C12 24 6 15 6 6 C14 7 20 14 20 24 Z" fill="#A8D66D" />
      <path d="M20 29 C28 24 34 15 34 6 C26 7 20 14 20 24 Z" fill="#6F9B47" />
      <path d="M20 29 C18 20 19 10 20 3 C21 10 22 20 20 29 Z" fill="#C5DEA0" fillOpacity="0.8" />
    </svg>
  );
}

export function MiniSparkline({ color = "#A8D66D", variant = 0 }: { color?: string; variant?: number }) {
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
        <linearGradient id={`p-spark-fill-${variant}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0.01" />
        </linearGradient>
      </defs>
      <path d={`${d} L110 28 L0 28 Z`} fill={`url(#p-spark-fill-${variant})`} />
      <path d={d} stroke={color} strokeWidth="1.6" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export function BatchStatusPill({ status }: { status: string }) {
  const styles: Record<string, string> = {
    open: "bg-[#1D2F22] text-[#B8DF94] border-[#335139]",
    draft: "bg-[#1E2521] text-[#98A89E] border-[#2E3A33]",
    allocated: "bg-[#312618] text-[#F2C382] border-[#574124]",
    partially_allocated: "bg-[#312618] text-[#F2C382] border-[#574124]",
    completed: "bg-[#1B2E22] text-[#95CE69] border-[#2E4E37]",
    collected: "bg-[#1B2E22] text-[#95CE69] border-[#2E4E37]",
    confirmed: "bg-[#1F3424] text-[#9BE074] border-[#3B6242]",
    on_the_way: "bg-[#1F3424] text-[#9BE074] border-[#3B6242]",
    arrived: "bg-[#243D29] text-[#A9EA85] border-[#426E4A]",
    awaiting_confirmation: "bg-[#312618] text-[#F2C382] border-[#574124]",
    expired: "bg-[#331E1B] text-[#F29C8A] border-[#59312B]",
    cancelled: "bg-[#1E2521] text-[#98A89E] border-[#2E3A33]",
    no_show: "bg-[#331E1B] text-[#F29C8A] border-[#59312B]",
    declined: "bg-[#1E2521] text-[#98A89E] border-[#2E3A33]",
    unallocated: "bg-[#1E2521] text-[#98A89E] border-[#2E3A33]",
  };
  const label: Record<string, string> = {
    open: "Requests Open",
    partially_allocated: "Partially Allocated",
    awaiting_confirmation: "Awaiting Confirmation",
    on_the_way: "On the Way",
    no_show: "No-show",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize shrink-0 ${
        styles[status] || "bg-[#1D2A22] text-[#9DB0A3] border-[#2C3F33]"
      }`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {label[status] || status.replaceAll("_", " ")}
    </span>
  );
}

export function formatFriendlyDate(iso?: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function resolveMediaUrl(url?: string | null, category?: string) {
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
