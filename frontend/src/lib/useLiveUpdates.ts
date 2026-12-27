"use client";

import { useEffect, useRef } from "react";
import { WS_BASE } from "@/lib/api";

export function useLiveUpdates(onEvent: () => void) {
  const ref = useRef(onEvent);
  ref.current = onEvent;

  useEffect(() => {
    let ws: WebSocket | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let alive = true;

    const connect = () => {
      if (!alive) return;
      try {
        ws = new WebSocket(`${WS_BASE}/ws`);
        ws.onmessage = () => ref.current();
        ws.onclose = () => {
          if (alive) timer = setTimeout(connect, 4000);
        };
      } catch {
        if (alive) timer = setTimeout(connect, 5000);
      }
    };
    connect();
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
      ws?.close();
    };
  }, []);
}
