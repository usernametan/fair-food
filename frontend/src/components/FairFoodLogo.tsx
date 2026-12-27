export function FairFoodLogo({ className = "" }: { className?: string }) {
  return (
    <span className={`group inline-flex items-center gap-2.5 select-none ${className}`}>
      {/* Minimal monochrome mark: circle bisected by an equal horizon — one plate, shared fairly */}
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0 text-white drop-shadow-[0_2px_10px_rgba(2,16,22,0.55)] transition-transform duration-300 group-hover:rotate-12"
      >
        <path
          d="M2.5 10.5C3.2 5.9 7.2 2.5 12 2.5C16.8 2.5 20.8 5.9 21.5 10.5H2.5Z"
          fill="currentColor"
        />
        <path
          d="M21.5 13.5C20.8 18.1 16.8 21.5 12 21.5C7.2 21.5 3.2 18.1 2.5 13.5H21.5Z"
          fill="currentColor"
          fillOpacity="0.45"
        />
      </svg>

      {/* Clean single-color optical serif wordmark — restrained, timeless, bespoke */}
      <span className="font-brand text-[21px] font-semibold tracking-[-0.035em] leading-none text-white text-depth-nav">
        FairFood
      </span>
    </span>
  );
}
