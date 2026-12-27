"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

export interface SelectOption {
  value: string;
  label: string;
}

interface DarkSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  className?: string;
  size?: "sm" | "md";
  "aria-label"?: string;
}

export function DarkSelect({
  value,
  onChange,
  options,
  placeholder = "Select option",
  className = "",
  size = "md",
  "aria-label": ariaLabel,
}: DarkSelectProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const heightCls = size === "sm" ? "h-9 text-xs px-3" : "h-[44px] text-[13.5px] px-3.5";

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((v) => !v)}
        className={`w-full ${heightCls} rounded-[12px] border bg-[#0D1412] flex items-center justify-between gap-2.5 text-left transition ${
          open
            ? "border-[var(--primary)] shadow-[0_0_0_3px_rgba(168,214,109,0.14)]"
            : "border-[var(--border)] hover:border-[var(--border-hover)]"
        }`}
      >
        <span
          className={`truncate leading-none ${
            selected ? "text-[var(--text-primary)]" : "text-[var(--text-muted)]"
          }`}
        >
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform duration-150 ${
            open ? "rotate-180 text-[var(--primary)]" : ""
          }`}
        />
      </button>

      {open && (
        <ul
          role="listbox"
          className="absolute left-0 right-0 z-40 mt-1.5 min-w-full rounded-[12px] border border-[var(--border-hover)] bg-[#101716] shadow-[0_16px_48px_rgba(0,0,0,0.6)] overflow-hidden divide-y divide-[#29332E]"
        >
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <li key={opt.value} role="option" aria-selected={active}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition ${
                    size === "sm" ? "text-xs" : "text-[13px]"
                  } ${
                    active
                      ? "bg-[#202A25] text-[var(--primary)] font-semibold"
                      : "text-[var(--text-primary)] hover:bg-[#171E1C]"
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {active && <Check className="h-3.5 w-3.5 shrink-0 text-[var(--primary)]" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
