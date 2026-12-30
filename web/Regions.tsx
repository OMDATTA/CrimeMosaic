import { geoIdentity, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";
import { useState, useEffect } from "react";
import { archive, fmt } from "./data";
type Geo = GeometryCollection<{ st_nm: string; district?: string }>;
type MapData = Topology<{ states: Geo; districts: Geo }>;
const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/^the /, "")
    .replaceAll("&", "and")
    .replace(/[^a-z0-9]/g, "");
export default function Regions({
  state,
  district,
  values,
  colors,
  choose,
}: {
  state: string;
  district: string;
  values: Map<string, number>;
  colors: string[];
  choose: (name: string) => void;
}) {
  const [d, set] = useState<MapData>();
  const [hover, show] = useState("");
  const [failed, fail] = useState(false);
  useEffect(() => {
    archive<MapData>("regions")
      .then(set)
      .catch(() => fail(true));
  }, []);
  if (!d)
    return (
      <p>
        {failed
          ? "Boundary file unavailable. Use the list or tiles."
          : "Loading administrative areas…"}
      </p>
    );
  const collection = feature(d, state ? d.objects.districts : d.objects.states);
  if (state)
    collection.features = collection.features.filter(
      (f) => norm(f.properties.st_nm) === norm(state),
    );
  const path = geoPath(
    geoIdentity()
      .reflectY(true)
      .fitExtent(
        [
          [12, 12],
          [620, 462],
        ],
        collection,
      ),
  );
  const names = new Map([...values.keys()].map((k) => [norm(k), k]));
  const ranks = [...values.values()].sort((a, b) => a - b);
  const matched = new Set<string>();
  return (
    <>
      <svg
        className="inmap"
        viewBox="0 0 632 474"
        aria-label={state || "India"}
      >
        {collection.features.map((f, i) => {
          const label = state
            ? f.properties.district || ""
            : f.properties.st_nm;
          const k = names.get(norm(label));
          if (k) matched.add(k);
          const v = k ? values.get(k) : undefined;
          const text = label + " · " + (v === undefined ? "No match" : fmt(v));
          return (
            <path
              key={i}
              d={path(f) || ""}
              fillRule="evenodd"
              fill={
                v === undefined
                  ? "#a5b1ba"
                  : colors[Math.floor((5 * ranks.indexOf(v)) / ranks.length)]
              }
              aria-label={text}
              role={k ? "button" : undefined}
              tabIndex={k ? 0 : undefined}
              aria-pressed={!!k && district === k}
              onMouseEnter={() => show(text)}
              onMouseLeave={() => show("")}
              onFocus={() => show(text)}
              onBlur={() => show("")}
              onClick={() => {
                if (k) {
                  show("");
                  choose(k);
                }
              }}
              onKeyDown={(e) => {
                if (k && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  show("");
                  choose(k);
                }
              }}
            >
              <title>{text}</title>
            </path>
          );
        })}
      </svg>
      <div className="instatus">
        {hover ||
          (state || "India") +
            " · " +
            matched.size +
            " of " +
            values.size +
            " names mapped"}
      </div>
      <p>
        Grey areas lack a matching count. The full list includes unmatched
        names. Reference boundaries may differ from the reporting year.
      </p>
    </>
  );
}
