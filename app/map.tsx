"use client";
import { idsOf } from "../lib/edition.js";
import {
  MapContainer,
  Pane,
  GeoJSON,
  CircleMarker,
  Tooltip,
  useMap,
  Marker,
  useMapEvents,
} from "react-leaflet";
import {
  useState,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import {
  heatBounds,
  noWeatherColor,
  renderWeatherField,
  weatherColor,
} from "../lib/weather-heat";
import type { Path } from "leaflet";
import { divIcon, DomEvent } from "leaflet";
import { Button } from "./ui/button";
import { Minus, Plus } from "lucide-react";
import {
  colors,
  places,
  noNewsColor,
  districtColor,
  bn,
  unit,
  type Boundaries,
  type Log,
  type Metric,
  type Mode,
} from "../lib/atlas";
type Props = {
  geo: Boundaries;
  world: boolean;
  log: Log | null;
  mode: Mode;
  metric: Metric;
  choose: (
    type: "district" | "event" | "weather" | "markets",
    id: string,
  ) => void;
  highlight: string[];
  station: string;
  market?: string;
};
function MapZoom() {
  const root = useRef<HTMLDivElement>(null);
  const map = useMap();
  const [zoom, setZoom] = useState(map.getZoom());
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) });
  useEffect(() => {
    const node = root.current;
    if (!node) return;
    DomEvent.disableClickPropagation(node);
    return () => {
      DomEvent.off(node);
    };
  }, []);
  return (
    <div
      ref={root}
      className="map-zoom leaflet-control-zoom"
      role="group"
      aria-label="ম্যাপের আকার"
    >
      <Button
        size="icon"
        aria-label="ম্যাপ বড় করুন"
        disabled={zoom >= map.getMaxZoom()}
        onClick={() => map.zoomIn(0.5)}
      >
        <Plus />
      </Button>
      <Button
        size="icon"
        aria-label="ম্যাপ ছোট করুন"
        disabled={zoom <= map.getMinZoom()}
        onClick={() => map.zoomOut(0.5)}
      >
        <Minus />
      </Button>
    </div>
  );
}
function MapResize({ world }: { world: boolean }) {
  const map = useMap();
  useEffect(() => {
    const fit = () => {
      map.invalidateSize({ pan: false });
      const small = map.getSize().y < 500;
      map.fitBounds(
        world
          ? [
              [-56, -179],
              [79, 179],
            ]
          : [
              [20.58, 88],
              [26.65, 92.68],
            ],
        {
          paddingTopLeft: [14, small ? 56 : 76],
          paddingBottomRight: [14, small ? 56 : 78],
          animate: false,
        },
      );
    };
    const observer = new ResizeObserver(fit);
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map, world]);
  return null;
}
function Neighbours() {
  const [data, setData] = useState<Boundaries>();
  useEffect(() => {
    const controller = new AbortController();
    fetch("/neighbours.geojson", { signal: controller.signal })
      .then((r) => r.json())
      .then(setData)
      .catch(() => {});
    return () => controller.abort();
  }, []);
  return (
    <Pane name="surroundings" style={{ zIndex: 250, pointerEvents: "none" }}>
      {data && (
        <GeoJSON
          pane="surroundings"
          interactive={false}
          data={data}
          style={{
            color: "#c8d0c8",
            weight: 1,
            fillColor: "#f5f4ec",
            fillOpacity: 1,
          }}
        />
      )}
      {(
        [
          [25.5, 86.9, "ভারত"],
          [25.45, 92.2, "ভারত"],
          [21.1, 93.6, "মিয়ানমার"],
          [21.3, 89.65, "বঙ্গোপসাগর"],
        ] as const
      ).map(([lat, lng, name]) => (
        <Marker
          key={lat}
          interactive={false}
          keyboard={false}
          pane="surroundings"
          position={[lat, lng]}
          icon={divIcon({
            className: "country-name",
            html: name,
            iconSize: [100, 26],
          })}
        />
      ))}
    </Pane>
  );
}
function WeatherPattern({ id, image }: { id: string; image: string }) {
  const map = useMap();
  const ref = useRef<SVGPatternElement>(null);
  useLayoutEffect(() => {
    const align = () => {
      const pattern = ref.current;
      if (!pattern) return;
      const { west, north, east, south } = heatBounds;
      const nw = map.latLngToLayerPoint([north, west]);
      const se = map.latLngToLayerPoint([south, east]);
      pattern.setAttribute("x", String(nw.x));
      pattern.setAttribute("y", String(nw.y));
      pattern.setAttribute("width", String(se.x - nw.x));
      pattern.setAttribute("height", String(se.y - nw.y));
    };
    align();
    map.on("zoom viewreset moveend resize", align);
    return () => {
      map.off("zoom viewreset moveend resize", align);
    };
  }, [map]);
  return (
    <svg
      aria-hidden="true"
      width="0"
      height="0"
      style={{ position: "absolute" }}
    >
      <defs>
        <pattern
          ref={ref}
          id={id}
          patternUnits="userSpaceOnUse"
          viewBox="0 0 1 1"
          preserveAspectRatio="none"
        >
          <image href={image} width="1" height="1" preserveAspectRatio="none" />
        </pattern>
      </defs>
    </svg>
  );
}
export default function AtlasMap({
  world,
  geo,
  log,
  mode,
  metric,
  choose,
  highlight,
  station,
  market,
}: Props) {
  const events = log?.events ?? [];
  const heatId = "weather-field-" + useId().replace(/[^a-z0-9_-]/gi, "");
  const readings = log?.weather;
  const heatImage = useMemo(
    () =>
      mode === "weather" && readings
        ? renderWeatherField(readings, metric)?.toDataURL()
        : null,
    [mode, metric, readings],
  );
  return (
    <MapContainer
      bounds={
        world
          ? [
              [-56, -177],
              [79, 177],
            ]
          : [
              [20.6, 88],
              [26.65, 92.7],
            ]
      }
      zoomControl={false}
      boundsOptions={{ padding: [16, 70] }}
      zoomSnap={0.1}
      zoomDelta={0.5}
      minZoom={world ? -1 : 4}
      maxZoom={11}
      scrollWheelZoom={false}
      attributionControl={false}
      className="atlas-map"
    >
      <MapResize world={world} />
      <MapZoom />
      {!world && <Neighbours />}
      {heatImage && <WeatherPattern id={heatId} image={heatImage} />}
      <Pane name="district-boundaries" style={{ zIndex: 390 }}>
        <GeoJSON
          pane="district-boundaries"
          key={[
            ...highlight,
            market,
            log?.updated,
            log?.day,
            mode,
            metric,
            ...events.map((e) => e.id),
          ].join("/")}
          data={geo}
          style={(f) => ({
            color: highlight.includes(f?.properties.id)
              ? "#113e38"
              : world
                ? "#f8fcfa"
                : "#fff",
            weight: highlight.includes(f?.properties.id)
              ? 3
              : world
                ? 0.65
                : 1.3,
            fillOpacity: 1,
            fillColor: market
              ? noNewsColor
              : mode === "news"
                ? districtColor(
                    events.filter((e) => idsOf(e).includes(f?.properties.id)),
                  )
                : heatImage
                  ? `url(#${heatId})`
                  : noWeatherColor,
          })}
          onEachFeature={(feature, layer) => {
            const p = feature.properties;
            const active = highlight.includes(p.id);
            if (active)
              requestAnimationFrame(() => {
                if ((layer as Path).getElement())
                  (layer as Path).bringToFront();
              });
            const text = document.createElement("span");
            const story =
              !market &&
              mode === "news" &&
              events.find((e) => idsOf(e).includes(p.id));
            if (story) {
              const flag = document.createElement("i");
              if (!world) flag.className = "bd-flag";
              flag.setAttribute("aria-hidden", "true");
              text.className = "map-story-tip";
              text.append(
                flag,
                document.createTextNode((p.bn || p.name) + " · " + story.title),
              );
            } else {
              text.textContent = p.bn || p.name;
            }
            layer.bindTooltip(text, { sticky: true });
            layer.on({
              click: () =>
                market
                  ? choose("markets", p.division.toLowerCase())
                  : mode === "weather"
                    ? choose("weather", p.division.toLowerCase())
                    : choose("district", p.id),
              mouseover: () => {
                (layer as Path).bringToFront();
                (layer as Path).setStyle({ weight: 2, color: "#484842" });
              },
              mouseout: () => {
                (layer as Path).setStyle({
                  weight: active ? 3 : world ? 0.65 : 1.3,
                  color: active ? "#113e38" : "#fff",
                });
              },
            });
          }}
        />
      </Pane>
      {!world &&
        places.map(([id, name, lat, lon]) => {
          const active = id === market || id === station;
          const type = market
            ? "markets"
            : mode === "weather"
              ? "weather"
              : "district";
          const value = readings?.find((w) => w.id === id)?.[metric];
          const el = document.createElement("span");
          el.textContent =
            name +
            (!market && mode === "weather" && value != null
              ? " " + bn(value) + unit(metric)
              : "");
          return (
            <Marker
              key={id}
              position={[lat, lon]}
              title={name}
              alt={name}
              icon={divIcon({
                className:
                  "city-label " +
                  (active ? "current " : "") +
                  (market || mode === "weather" ? "dot-label" : "plain-label"),
                html: el,
                iconSize: [1, 1],
              })}
              eventHandlers={{ click: () => choose(type, id) }}
            />
          );
        })}
      {!market && mode === "news"
        ? events
            .filter((e) => e.point)
            .map((e) => (
              <CircleMarker
                key={e.id}
                center={e.point!}
                radius={8}
                pathOptions={{
                  color: "white",
                  weight: 3,
                  fillColor: colors[e.impact],
                  fillOpacity: 1,
                }}
                eventHandlers={{ click: () => choose("event", e.id) }}
              >
                <Tooltip>
                  <span className="map-story-tip">
                    <i className="bd-flag" aria-hidden="true" />
                    {e.title}
                  </span>
                </Tooltip>
              </CircleMarker>
            ))
        : market
          ? null
          : log?.weather.map((w) => (
              <CircleMarker
                key={w.id}
                center={[w.lat, w.lon]}
                radius={5}
                pathOptions={{
                  color: "white",
                  weight: 2,
                  fillColor: weatherColor(w[metric], metric),
                  fillOpacity: 0.95,
                }}
                eventHandlers={{ click: () => choose("weather", w.id) }}
              >
                <Tooltip>
                  {w.name} ·{" "}
                  {w[metric] === null
                    ? "তথ্য নেই"
                    : bn(w[metric]!) + unit(metric)}
                </Tooltip>
              </CircleMarker>
            ))}
    </MapContainer>
  );
}
