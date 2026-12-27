"use client";

import { useEffect, useState } from "react";
import { Clock } from "lucide-react";

export function Countdown({
  targetIso,
  prefix = "",
}: {
  targetIso: string;
  prefix?: string;
}) {
  const [text, setText] = useState("");
  const [urgent, setUrgent] = useState(false);

  useEffect(() => {
    const tick = () => {
      const diff = new Date(targetIso).getTime() - Date.now();
      if (diff <= 0) {
        setText("Closing...");
        setUrgent(true);
        return;
      }
      const m = Math.floor(diff / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      setText(`${m}:${s.toString().padStart(2, "0")}`);
      setUrgent(m < 2);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [targetIso]);

  return (
    <span
      className={`inline-flex items-center gap-1 font-mono text-xs font-medium px-2.5 py-1 rounded-full ${
        urgent ? "bg-orange-100 text-terracotta" : "bg-stonepanel text-ink"
      }`}
    >
      <Clock className="h-3 w-3" />
      {prefix ? `${prefix} ${text}` : text}
    </span>
  );
}
