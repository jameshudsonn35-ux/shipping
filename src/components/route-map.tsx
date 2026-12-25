"use client";

import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import { useTranslation } from "react-i18next";
import type { CircleMarker, Map as LeafletMap } from "leaflet";

type Stop = { lat: number; lng: number; label: string };

function unwrapStops(stops: Stop[]) {
  const unwrapped: Stop[] = [];
  for (const stop of stops) {
    const previous = unwrapped[unwrapped.length - 1];
    const lng = previous ? stop.lng + 360 * Math.round((previous.lng - stop.lng) / 360) : stop.lng;
    unwrapped.push({ ...stop, lng });
  }
  return unwrapped;
}

function addSafeTooltip(marker: CircleMarker, label: string) {
  const content = document.createElement("span");
  content.textContent = label;
  marker.bindTooltip(content);
}

export function RouteMapClient({ origin, destination, scans, delivered }: { origin: Stop; destination: Stop; scans: Stop[]; delivered: boolean }) {
  const container = useRef<HTMLDivElement>(null);
  const [mapError, setMapError] = useState(false);
  const { t } = useTranslation();

  useEffect(() => {
    let disposed = false;
    let map: LeafletMap | undefined;

    async function initializeMap() {
      try {
        const { default: L } = await import("leaflet");
        if (disposed || !container.current) return;

        const activeMap = L.map(container.current, { scrollWheelZoom: false });
        map = activeMap;
        setMapError(false);
        const tileLayer = L.tileLayer(
          process.env.NEXT_PUBLIC_MAP_TILE_URL?.trim() || "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
          {
            maxZoom: 19,
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>',
          },
        );
        tileLayer.on("tileerror", () => {
          if (!disposed) setMapError(true);
        });
        tileLayer.addTo(activeMap);

        const stops = unwrapStops([origin, ...scans, destination]);
        const mapPoints = stops.map((stop) => L.latLng(stop.lat, stop.lng));
        const originPoint = stops[0];
        const scanPoints = stops.slice(1, -1);
        const destinationPoint = stops[stops.length - 1];
        const lastVisited = scanPoints[scanPoints.length - 1] ?? originPoint;
        const visited = [originPoint, ...scanPoints, ...(delivered ? [destinationPoint] : [])];

        if (visited.length > 1) {
          L.polyline(visited.map((stop) => [stop.lat, stop.lng] as [number, number]), {
            color: "#c65d32",
            weight: 4,
            opacity: 0.9,
          }).addTo(activeMap);
        }
        if (!delivered) {
          L.polyline([[lastVisited.lat, lastVisited.lng], [destinationPoint.lat, destinationPoint.lng]] as [number, number][], {
            color: "#191919",
            weight: 2,
            opacity: 0.65,
            dashArray: "3 8",
          }).addTo(activeMap);
        }

        const originMarker = L.circleMarker([originPoint.lat, originPoint.lng], {
          radius: 7,
          color: "#fff",
          weight: 2,
          fillColor: "#191919",
          fillOpacity: 1,
        }).addTo(activeMap);
        addSafeTooltip(originMarker, originPoint.label);

        scanPoints.forEach((scan, index) => {
          const isCurrent = !delivered && index === scanPoints.length - 1;
          const marker = L.circleMarker([scan.lat, scan.lng], {
            radius: isCurrent ? 7 : 5,
            color: isCurrent ? "#fff" : "#c65d32",
            weight: 2,
            fillColor: isCurrent ? "#c65d32" : "#fff",
            fillOpacity: 1,
            className: isCurrent ? "pulse-dot" : "",
          }).addTo(activeMap);
          addSafeTooltip(marker, scan.label);
        });

        const destinationMarker = L.circleMarker([destinationPoint.lat, destinationPoint.lng], {
          radius: 7,
          color: "#191919",
          weight: 2,
          fillColor: "#f4ebdd",
          fillOpacity: 1,
        }).addTo(activeMap);
        addSafeTooltip(destinationMarker, destinationPoint.label);

        activeMap.fitBounds(L.latLngBounds(mapPoints), { padding: [24, 24], maxZoom: 5 });
      } catch (error) {
        console.error("Could not load shipment tracking map", error);
        if (!disposed) setMapError(true);
      }
    }

    void initializeMap();
    return () => {
      disposed = true;
      map?.remove();
    };
  }, [origin, destination, scans, delivered]);

  return (
    <div>
      <div
        ref={container}
        role="region"
        aria-label={t("Shipment route map with confirmed scan positions")}
        className="h-[min(52vw,400px)] min-h-[260px] w-full bg-[#ebe1d1]"
      />
      {mapError && <p role="status" className="px-5 py-3 text-sm text-muted-deep">{t("Map tiles could not be loaded. Scan positions remain available in tracking history.")}</p>}
    </div>
  );
}
