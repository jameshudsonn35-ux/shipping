import { geoGraticule10, geoNaturalEarth1, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import type { FeatureCollection, Geometry } from "geojson";
import atlas from "world-atlas/countries-110m.json";
import { LocalizedContent } from "./localized-text";
import { RouteMapClient } from "./route-map";

const topology = atlas as unknown as Topology<{ countries: GeometryCollection<{ name: string }> }>;
const world = feature(topology, topology.objects.countries) as FeatureCollection<Geometry, { name: string }>;
const lands = world.features
  .filter((item) => item.id !== "010") // Antarctica adds height, not information
  .map((item) => {
    // The atlas merges French Guiana into France. Serving France does not mean serving it.
    if (item.id !== "250" || item.geometry.type !== "MultiPolygon") return item;
    return { ...item, geometry: { ...item.geometry, coordinates: item.geometry.coordinates.filter((polygon) => polygon[0][0][0] > -20) } };
  });

const W = 1200;
const H = 560;
const projection = geoNaturalEarth1().fitExtent([[10, 10], [W - 10, H + 40]], { type: "FeatureCollection", features: lands });
const worldPath = geoPath(projection).digits(1);
const landPaths = lands.map((item) => ({ id: String(item.id), name: item.properties.name, d: worldPath(item) ?? "" }));
const graticule = worldPath(geoGraticule10()) ?? "";

export type MapCountry = { code: string; numericCode: string; name: string; lat: number; lng: number; origin: boolean; destination: boolean };

/** Real country shapes; only countries enabled in the shipping configuration are highlighted. */
export function CoverageMap({ countries, dark = false }: { countries: MapCountry[]; dark?: boolean }) {
  const supported = new Map(countries.map((country) => [country.numericCode, country]));
  return (
    <LocalizedContent><svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label="Map of supported countries">
      <path d={graticule} fill="none" stroke={dark ? "#ffffff12" : "#19191912"} />
      {landPaths.map((land) => {
        const match = supported.get(land.id);
        const fill = match ? (match.origin ? "var(--color-burnt)" : "#dda184") : dark ? "#3a3734" : "#ddd2c0";
        return (
          <path key={land.id} d={land.d} fill={fill} stroke={dark ? "var(--color-ink)" : "var(--color-cream)"} strokeWidth={0.7}>
            {match && <title>{`${match.name}: ${match.origin ? "ship from and to" : "deliveries only"}`}</title>}
          </path>
        );
      })}
      {countries.map((country) => {
        const point = projection([country.lng, country.lat]);
        if (!point || landPaths.some((land) => land.id === country.numericCode)) return null;
        return <circle key={country.code} cx={point[0]} cy={point[1]} r={5} fill="var(--color-burnt)" stroke={dark ? "#191919" : "#fff"}><title>{country.name}</title></circle>;
      })}
    </svg></LocalizedContent>
  );
}

type Stop = { lat: number; lng: number; label: string };

/** Scan-based route map. Shows confirmed positions only; it never implies live GPS. */
export function RouteMap({ origin, destination, scans, delivered }: { origin: Stop; destination: Stop; scans: Stop[]; delivered: boolean }) {
  return <RouteMapClient origin={origin} destination={destination} scans={scans} delivered={delivered} />;
}

/** The brand's background motif: bearings radiating from wind-rose points, as on portolan charts. */
export function RhumbLines({ className = "" }: { className?: string }) {
  const nodes = [[180, 90], [620, 300], [1080, 60], [980, 480]];
  return (
    <svg viewBox="0 0 1200 560" preserveAspectRatio="xMidYMid slice" className={`pointer-events-none absolute inset-0 size-full ${className}`} aria-hidden="true">
      {nodes.map(([x, y]) =>
        Array.from({ length: 16 }, (_, index) => {
          const angle = (index * Math.PI) / 16;
          const reach = 1600;
          return <line key={`${x}-${index}`} x1={(x - Math.cos(angle) * reach).toFixed(1)} y1={(y - Math.sin(angle) * reach).toFixed(1)} x2={(x + Math.cos(angle) * reach).toFixed(1)} y2={(y + Math.sin(angle) * reach).toFixed(1)} stroke="currentColor" strokeWidth={index % 4 ? 0.5 : 1} />;
        }),
      )}
    </svg>
  );
}
