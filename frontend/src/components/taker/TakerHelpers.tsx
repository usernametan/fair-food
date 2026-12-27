"use client";

import { useEffect, useState } from "react";
import { Clock } from "lucide-react";

export function TakerStatusPill({ status }: { status: string }) {
  const styles: Record<string, string> = {
    pending: "bg-taker-tea text-taker-brown border-taker-olive/60",
    awaiting_confirmation: "bg-[#F3E2CF] text-[#7D5535] border-taker-copper/50",
    confirmed: "bg-taker-olive/35 text-taker-brownDark border-taker-olive",
    on_the_way: "bg-taker-olive/35 text-taker-brownDark border-taker-olive",
    arrived: "bg-taker-olive/50 text-taker-brownDark border-taker-olive",
    collected: "bg-taker-tea text-[#49572B] border-taker-olive/70",
    completed: "bg-taker-tea text-[#49572B] border-taker-olive/70",
    allocated: "bg-[#F3E2CF] text-[#7D5535] border-taker-copper/50",
    not_selected: "bg-[#EAE3D2] text-taker-brown/80 border-[#D6CCB4]",
    declined: "bg-[#EAE3D2] text-taker-brown/80 border-[#D6CCB4]",
    expired: "bg-[#EED9D0] text-[#84432C] border-[#D9B1A1]",
    cancelled: "bg-[#EAE3D2] text-taker-brown/75 border-[#D6CCB4]",
    no_show: "bg-[#EED9D0] text-[#84432C] border-[#D9B1A1]",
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
        styles[status] || "bg-taker-tea/60 text-taker-brown border-taker-olive/40"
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
    ? "bg-[#EED9D0] text-[#84432C]"
    : variant === "copper"
    ? "bg-taker-copper text-white"
    : "bg-taker-surface/95 text-taker-brown border border-taker-olive/50";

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
      return `${process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8080"}${url}`;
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
      <path d="M20 29 C12 24 6 15 6 6 C14 7 20 14 20 24 Z" fill="#8C9A63" />
      <path d="M20 29 C28 24 34 15 34 6 C26 7 20 14 20 24 Z" fill="#687246" />
      <path d="M20 29 C18 20 19 10 20 3 C21 10 22 20 20 29 Z" fill="#4A4F30" fillOpacity="0.45" />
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

export function TakerSparkline({ color = "#8E9D60", variant = 0 }: { color?: string; variant?: number }) {
  const paths = [
    "M0 24 C20 22, 34 10, 56 14 C78 18, 92 6, 110 8",
    "M0 24 C22 20, 40 20, 60 10 C80 2, 94 12, 110 9",
    "M0 26 C24 22, 42 14, 66 10 C86 6, 98 4, 110 6",
  ];
  const d = paths[variant % paths.length];
  return (
    <svg viewBox="0 0 110 28" fill="none" className="w-full h-7 opacity-85" preserveAspectRatio="none" aria-hidden>
      <path d={`${d} L110 28 L0 28 Z`} fill={color} fillOpacity="0.22" />
      <path d={d} stroke={color} strokeWidth="2" strokeLinecap="round" fill="none" />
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
    <div className="rounded-[20px] bg-taker-surface border border-taker-brown/15 p-10 text-center space-y-2.5">
      <h3 className="font-display text-lg font-bold text-taker-brown">{title}</h3>
      <p className="text-sm text-taker-brown/75 max-w-md mx-auto">{description}</p>
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}
