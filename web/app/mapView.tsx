"use client";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef } from "react";
import maplibregl, { Map, Marker, Popup } from "maplibre-gl";

type Kind = "LEAD" | "GALVANIZED_REQUIRING_REPLACEMENT" | "UNKNOWN" | "NON_LEAD";

export default function MapView({
  lat, lng, popupHTML, popupKind,
}: {
  lat?: number;
  lng?: number;
  popupHTML?: string;
  popupKind?: Kind;
}) {
  const mapRef = useRef<Map | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const markerRef = useRef<Marker | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    mapRef.current = new maplibregl.Map({
      container: containerRef.current,
      style: `https://api.maptiler.com/maps/streets/style.json?key=${process.env.NEXT_PUBLIC_MAPTILER_KEY}`,
      center: [-98.5795, 39.8283],
      zoom: 3,
    });
    mapRef.current.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
  }, []);

  useEffect(() => {
    if (!mapRef.current || lat == null || lng == null) return;
    mapRef.current.flyTo({ center: [lng, lat], zoom: 16, speed: 1.2 });

    markerRef.current?.remove();
    const m = new maplibregl.Marker().setLngLat([lng, lat]).addTo(mapRef.current);

    const classes = ["leadline-popup"];
if (popupKind) classes.push(`leadline-popup--${popupKind}`);

    if (popupHTML) {
      const p = new Popup({
        offset: 18,
        closeButton: true,
        closeOnClick: false,
        className: classes.join(" "),
      }).setHTML(popupHTML);
      m.setPopup(p).togglePopup();
    }

    markerRef.current = m;
  }, [lat, lng, popupHTML, popupKind]);

  return (
    <div
      ref={containerRef}
      style={{
        width: "100%",
        height: 520,
        borderRadius: 14,
        overflow: "hidden",
        border: "1px solid #e6e6e6",
        boxShadow: "0 2px 6px rgba(0,0,0,0.04)",
        background: "#fff",
      }}
    />
  );
}