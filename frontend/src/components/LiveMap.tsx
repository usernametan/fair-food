"use client";

import { useEffect, useRef } from "react";

export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  label: string;
  sublabel?: string;
  kind: "provider" | "taker" | "open_batch";
}

export function LiveMap({
  markers,
  height = 320,
  onPickLocation,
}: {
  markers: MapMarker[];
  height?: number;
  onPickLocation?: (lat: number, lng: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<unknown>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (!containerRef.current) return;
      const L = (await import("leaflet")).default;
      if (cancelled || !containerRef.current) return;

      if (mapRef.current) {
        (mapRef.current as { remove: () => void }).remove();
        mapRef.current = null;
      }

      const center: [number, number] =
        markers.length > 0 ? [markers[0].lat, markers[0].lng] : [12.9716, 77.6245];
      const map = L.map(containerRef.current, { center, zoom: 12, scrollWheelZoom: false });
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 18,
      }).addTo(map);

      const bounds: [number, number][] = [];
      markers.forEach((m) => {
        bounds.push([m.lat, m.lng]);
        const color =
          m.kind === "open_batch" ? "#C2410C" : m.kind === "provider" ? "#1B4332" : "#D97706";
        L.circleMarker([m.lat, m.lng], {
          radius: m.kind === "open_batch" ? 10 : 7,
          fillColor: color,
          color: "#FFFFFF",
          weight: 2,
          fillOpacity: 0.92,
        })
          .bindPopup(
            `<strong>${m.label}</strong>${m.sublabel ? `<br/><span style="font-size:12px;color:#57534E">${m.sublabel}</span>` : ""}`
          )
          .addTo(map);
      });
      if (bounds.length > 1) map.fitBounds(bounds, { padding: [36, 36] });

      if (onPickLocation) {
        map.on("click", (e: { latlng: { lat: number; lng: number } }) => {
          onPickLocation(Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5)));
        });
      }
      mapRef.current = map;
    };
    load();
    return () => {
      cancelled = true;
      if (mapRef.current) {
        (mapRef.current as { remove: () => void }).remove();
        mapRef.current = null;
      }
    };
  }, [markers, onPickLocation]);

  return <div ref={containerRef} style={{ height }} className="w-full rounded-2xl border border-[var(--border)] bg-[#0D1412]" />;
}
