"use client";

export function LeafSprig({ className = "w-24 h-24 text-sage/30" }: { className?: string }) {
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

export function MiniSparkline({ color = "#8E9C6F", variant = 0 }: { color?: string; variant?: number }) {
  const paths = [
    "M0 24 C18 22, 32 10, 52 14 C72 18, 86 6, 110 8",
    "M0 22 C22 18, 36 22, 58 12 C78 4, 92 14, 110 10",
    "M0 24 C20 20, 40 8, 60 12 C80 16, 94 4, 110 6",
    "M0 26 C24 22, 42 16, 64 10 C84 4, 96 8, 110 4",
  ];
  const d = paths[variant % paths.length];
  return (
    <svg viewBox="0 0 110 28" fill="none" className="w-full h-7 opacity-80" preserveAspectRatio="none" aria-hidden>
      <path d={`${d} L110 28 L0 28 Z`} fill={color} fillOpacity="0.16" />
      <path d={d} stroke={color} strokeWidth="2" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export function BatchStatusPill({ status }: { status: string }) {
  const styles: Record<string, string> = {
    open: "bg-[#E8E7BD] text-[#4C5320] border-[#CBCB93]",
    draft: "bg-[#F3E8CE] text-[#6E6045] border-[#DFCFAD]",
    allocated: "bg-[#F9DFB0] text-[#8A4F1C] border-[#E7C07D]",
    partially_allocated: "bg-[#F9DFB0] text-[#8A4F1C] border-[#E7C07D]",
    completed: "bg-[#E8E7BD] text-[#4C5320] border-[#CBCB93]",
    collected: "bg-[#E8E7BD] text-[#4C5320] border-[#CBCB93]",
    confirmed: "bg-[#E8E7BD] text-[#4C5320] border-[#CBCB93]",
    awaiting_confirmation: "bg-[#F9DFB0] text-[#8A4F1C] border-[#E7C07D]",
    on_the_way: "bg-[#FBE2B4] text-[#8A4F1C] border-[#E7C07D]",
    arrived: "bg-[#E8E7BD] text-[#4C5320] border-[#CBCB93]",
    expired: "bg-[#FBE1D4] text-[#9B3B1B] border-[#E6B39A]",
    cancelled: "bg-[#F3E8CE] text-[#7A6B50] border-[#DFCFAD]",
    no_show: "bg-[#FBE1D4] text-[#9B3B1B] border-[#E6B39A]",
    declined: "bg-[#F3E8CE] text-[#6E6045] border-[#DFCFAD]",
    unallocated: "bg-[#F3E8CE] text-[#6E6045] border-[#DFCFAD]",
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
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
        styles[status] || "bg-stone-100 text-stone-700 border-stone-200"
      }`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {label[status] || status.replaceAll("_", " ")}
    </span>
  );
}

export function ClocheIllustration({ className = "w-28 h-28" }: { className?: string }) {
  return (
    <svg viewBox="0 0 140 130" fill="none" className={`pointer-events-none select-none shrink-0 ${className}`} aria-hidden>
      <circle cx="72" cy="64" r="50" fill="#F4D7A1" fillOpacity="0.45" />
      <path d="M22 68 C22 44 46 30 72 30 C98 30 122 44 122 68 Z" fill="#C9B48B" stroke="#7A6542" strokeWidth="1.6" />
      <path d="M36 62 C38 48 52 38 72 36" stroke="#FFF8E6" strokeWidth="3" strokeLinecap="round" opacity="0.65" />
      <circle cx="72" cy="25" r="5.5" fill="#D4A373" stroke="#7A6542" strokeWidth="1.5" />
      <rect x="16" y="68" width="112" height="8" rx="4" fill="#B69D74" stroke="#7A6542" strokeWidth="1.4" />
      <path d="M74 14 C74 10 78 7 82 10 C86 7 90 10 90 14 C90 19 82 23 82 23 C82 23 74 19 74 14 Z" fill="#C98A4B" />
      <path d="M10 124 C20 104 38 92 64 84 L96 76 C100 75 103 79 100 82 L68 96 C48 106 38 116 32 128 Z" fill="#DFC09A" stroke="#7A6542" strokeWidth="1.3" />
      <path d="M2 128 L20 106 L34 118 L18 128 Z" fill="#6D7247" />
      <path d="M40 16 L43 22 M32 24 L36 28 M104 18 L101 23" stroke="#C98A4B" strokeWidth="1.8" strokeLinecap="round" opacity="0.7" />
    </svg>
  );
}

export function DeliveryTruckIllustration({ className = "w-28 h-20" }: { className?: string }) {
  return (
    <svg viewBox="0 0 150 90" fill="none" className={`pointer-events-none select-none ${className}`} aria-hidden>
      <ellipse cx="75" cy="78" rx="64" ry="6" fill="#C7B98B" fillOpacity="0.45" />
      <rect x="18" y="24" width="68" height="42" rx="7" fill="#A69F71" stroke="#68633E" strokeWidth="1.5" />
      <path d="M36 45 C42 36 52 34 60 36 C56 46 46 52 36 45 Z" fill="#F8E9C4" fillOpacity="0.6" />
      <path d="M86 38 H114 C119 38 123 41 125 46 L130 56 V66 H86 Z" fill="#D2B67B" stroke="#68633E" strokeWidth="1.5" />
      <path d="M92 43 H111 C114 43 116 45 117 48 L119 52 H92 Z" fill="#FDF4DD" fillOpacity="0.85" />
      <circle cx="42" cy="68" r="10" fill="#4B462D" stroke="#FDF4DD" strokeWidth="2.5" />
      <circle cx="110" cy="68" r="10" fill="#4B462D" stroke="#FDF4DD" strokeWidth="2.5" />
      <circle cx="42" cy="68" r="3.5" fill="#E8D5B0" />
      <circle cx="110" cy="68" r="3.5" fill="#E8D5B0" />
    </svg>
  );
}

export function HeritageSkyline({ className = "w-full h-16" }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 64" fill="none" className={`pointer-events-none select-none ${className}`} preserveAspectRatio="xMidYMax meet" aria-hidden>
      <path
        d="M0 64 V44 H16 V34 H24 V24 C24 18 30 14 34 14 C38 14 44 18 44 24 V34 H56 V46 H74 V32 L82 20 L90 32 V46 H102 V28 H112 V20 C112 10 120 6 128 6 C136 6 144 10 144 20 V28 H154 V46 H166 V36 H178 V24 L184 16 L190 24 V36 H204 V42 H222 V32 H240 V64 Z"
        fill="currentColor"
      />
      <rect x="121" y="34" width="14" height="30" rx="7" fill="#595232" fillOpacity="0.35" />
      <rect x="29" y="42" width="10" height="22" rx="5" fill="#595232" fillOpacity="0.35" />
    </svg>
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
      const apiBase = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8080";
      return `${apiBase}${url}`;
    }
    return url;
  }
  if (category === "bakery") return "/images/bakery-pack.png";
  if (category === "produce") return "/images/paneer-rice.png";
  return "/images/veg-biryani.png";
}
