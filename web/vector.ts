import L from "leaflet";
import "@maplibre/maplibre-gl-leaflet";
import "maplibre-gl/dist/maplibre-gl.css";
export function vector(
  m: L.Map,
  dark: boolean,
  onError: () => void,
  terrain: boolean,
) {
  const layer = L.maplibreGL({
    style:
      "https://tiles.openfreemap.org/styles/" + (dark ? "dark" : "liberty"),
    attributionControl: false,
    interactive: false,
  }).addTo(m);
  const gl = layer.getMaplibreMap();
  const credit =
    '<a href="https://openfreemap.org/">OpenFreeMap</a> · <a href="https://openmaptiles.org/">OpenMapTiles</a> · © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
  const visible = terrain
    ? credit +
      ' · <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Mapzen Terrain</a>'
    : credit;
  m.attributionControl.addAttribution(visible);
  if (terrain)
    gl.once("load", () => {
      gl.addSource("relief", {
        type: "raster-dem",
        tiles: [
          "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png",
        ],
        tileSize: 256,
        maxzoom: 14,
        encoding: "terrarium",
        attribution: "Mapzen Terrain Tiles",
      });
      gl.addLayer(
        {
          id: "terrain-shade",
          type: "hillshade",
          source: "relief",
          paint: { "hillshade-exaggeration": 0.5 },
        },
        gl.getStyle().layers.find((l) => l.type === "symbol")?.id,
      );
    });
  let errors = 0;
  gl.on("error", () => {
    if (++errors > 5 || !gl.getStyle()) onError();
  });
  return () => {
    m.attributionControl.removeAttribution(visible);
    layer.remove();
  };
}
