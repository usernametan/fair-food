export function FairFoodLogo({ className = "" }: { className?: string }) {
  return (
    <span className={`group inline-flex items-center gap-2.5 select-none ${className}`}>
      {/* Unified 3-leaf botanical mark matching Taker & Provider portals */}
      <svg
        viewBox="0 0 40 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="w-8 h-[26px] shrink-0 drop-shadow-[0_2px_10px_rgba(2,16,22,0.55)] transition-transform duration-300 group-hover:scale-105"
      >
        <path d="M20 29 C12 24 6 15 6 6 C14 7 20 14 20 24 Z" fill="#A8D66D" />
        <path d="M20 29 C28 24 34 15 34 6 C26 7 20 14 20 24 Z" fill="#6F9B47" />
        <path d="M20 29 C18 20 19 10 20 3 C21 10 22 20 20 29 Z" fill="#C5DEA0" fillOpacity="0.85" />
      </svg>

      {/* Unified FAIR-FOOD wordmark matching Taker & Provider sidebars */}
      <span className="font-display text-[20px] font-extrabold tracking-[0.06em] leading-none text-[#E7EBDD] text-depth-nav">
        FAIR-FOOD
      </span>
    </span>
  );
}
