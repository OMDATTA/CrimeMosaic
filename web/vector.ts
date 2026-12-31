/// <reference types="vite/client" />
import { setWorkerUrl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-csp-worker.js?url";
import L from "leaflet";
import "@maplibre/maplibre-gl-leaflet";
import "maplibre-gl/dist/maplibre-gl.css";
// Keep the prebuilt worker outside Vite’s main-thread minification scope.
setWorkerUrl(workerUrl);
let available: boolean | undefined;
function hasWebGL() {
  if (available === undefined) {
    const test = document.createElement("canvas").getContext("webgl2");
    available = !!test;
    test?.getExtension("WEBGL_lose_context")?.loseContext();
  }
  return available;
}
export function vector(
  m: L.Map,
  dark: boolean,
  onError: () => void,
  terrain: boolean,
) {
  if (!hasWebGL()) throw Error("WebGL 2 unavailable");
  const layer = L.maplibreGL({
    style:
      "https://tiles.openfreemap.org/styles/" + (dark ? "dark" : "liberty"),
    attributionControl: false,
    interactive: false,
  }) as L.MaplibreGL & {
    _transitionEnd: () => void;
    _resizeContainer: () => void;
    _zoomEnd: () => void;
  };
  // Bridge 0.1.3 defers resize and zoom work even after removal. Coalesce
  // frames and check ownership before reading a possibly detached map.
  let frame = 0;
  layer._transitionEnd = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (!m.hasLayer(layer)) return;
      layer._resizeContainer();
      layer.getMaplibreMap().resize();
      layer._zoomEnd();
    });
  };
  layer.addTo(m);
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
    cancelAnimationFrame(frame);
    m.attributionControl.removeAttribution(visible);
    layer.remove();
  };
}
