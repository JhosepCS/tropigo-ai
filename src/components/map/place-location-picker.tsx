"use client";

import { useEffect, useRef, useState } from "react";
import type { Map as LeafletMap, Marker } from "leaflet";
import { IVIRGARZAMA_CENTER } from "./ivirgarzama-map";

type LeafletNamespace = typeof import("leaflet");

function unwrapLeaflet(loaded: LeafletNamespace): LeafletNamespace {
  const maybeDefault = loaded as LeafletNamespace & {
    default?: LeafletNamespace;
  };
  return maybeDefault.default ?? loaded;
}

/**
 * Mapa pequeño para marcar la ubicación de un negocio dentro del formulario.
 * Tocar el mapa o arrastrar el pin actualiza las coordenadas.
 */
export function PlaceLocationPicker({
  value,
  onChange,
}: {
  value: { lat: number; lng: number } | null;
  onChange: (coord: { lat: number; lng: number }) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const leafletRef = useRef<LeafletNamespace | null>(null);
  const onChangeRef = useRef(onChange);
  const initialValueRef = useRef(value);
  onChangeRef.current = onChange;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !containerRef.current) return;

    if (!document.getElementById("leaflet-css-cdn")) {
      const link = document.createElement("link");
      link.id = "leaflet-css-cdn";
      link.rel = "stylesheet";
      link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
      document.head.appendChild(link);
    }

    let cancelled = false;
    let observer: ResizeObserver | null = null;

    import("leaflet").then((loaded) => {
      if (cancelled || !containerRef.current || mapRef.current) return;
      const L = unwrapLeaflet(loaded);
      leafletRef.current = L;

      const start = initialValueRef.current;
      const center: [number, number] = start
        ? [start.lat, start.lng]
        : [IVIRGARZAMA_CENTER.lat, IVIRGARZAMA_CENTER.lng];

      const map = L.map(containerRef.current, {
        center,
        zoom: 16,
        zoomControl: false,
        attributionControl: false,
      });

      L.tileLayer("https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}", {
        maxZoom: 20,
        attribution: "© Google Maps",
      }).addTo(map);

      map.on("click", (event) => {
        onChangeRef.current({
          lat: Number(event.latlng.lat.toFixed(6)),
          lng: Number(event.latlng.lng.toFixed(6)),
        });
      });

      mapRef.current = map;
      setReady(true);
      window.setTimeout(() => map.invalidateSize(), 120);

      if (typeof ResizeObserver !== "undefined") {
        observer = new ResizeObserver(() => mapRef.current?.invalidateSize());
        observer.observe(containerRef.current);
      }
    });

    return () => {
      cancelled = true;
      observer?.disconnect();
      if (mapRef.current) {
        mapRef.current.remove();
      }
      mapRef.current = null;
      markerRef.current = null;
      leafletRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map) return;

    if (!value) {
      if (markerRef.current) {
        map.removeLayer(markerRef.current);
        markerRef.current = null;
      }
      return;
    }

    const target: [number, number] = [value.lat, value.lng];
    if (!markerRef.current) {
      const icon = L.divIcon({
        className: "tropigo-place-picker-pin",
        html: `<span style="display:flex;width:34px;height:34px;border-radius:9999px;background:#C84B09;border:3px solid #fff;box-shadow:0 4px 12px rgba(42,27,44,0.4);align-items:center;justify-content:center;font-size:17px;line-height:1;">📍</span>`,
        iconSize: [34, 34],
        iconAnchor: [17, 17],
      });
      const marker = L.marker(target, {
        icon,
        draggable: true,
        autoPan: true,
        keyboard: false,
      }).addTo(map);
      marker.on("dragend", () => {
        const point = marker.getLatLng();
        onChangeRef.current({
          lat: Number(point.lat.toFixed(6)),
          lng: Number(point.lng.toFixed(6)),
        });
      });
      markerRef.current = marker;
      return;
    }

    const current = markerRef.current.getLatLng();
    if (
      Math.abs(current.lat - value.lat) > 0.0000005 ||
      Math.abs(current.lng - value.lng) > 0.0000005
    ) {
      markerRef.current.setLatLng(target);
      if (!map.getBounds().contains(target)) {
        map.panTo(target, { animate: true });
      }
    }
  }, [ready, value]);

  return (
    <div
      ref={containerRef}
      role="application"
      aria-label="Mapa para marcar la ubicación del negocio. Toca el punto exacto o mueve el pin."
      className="z-0 h-52 w-full overflow-hidden rounded-xl border border-[#EDE4D7] bg-[#EDE4D7]"
    />
  );
}
