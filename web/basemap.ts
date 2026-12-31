import L from "leaflet";

// Keep the provider identical across the globe drill-down and analytical maps.
export function streets() {
  return L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 20,
    maxNativeZoom: 19,
    attribution:
      '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
  });
}

export function openMap(
  map: L.Map,
  dark: boolean,
  warn?: (failed: boolean) => void,
) {
  let live = true,
    remove: (() => void) | undefined,
    fallback: L.TileLayer | undefined;
  function useStreets() {
    if (!live || fallback) return;
    remove?.();
    remove = undefined;
    fallback = streets()
      .on("tileerror", () => warn?.(true))
      .on("tileload", () => warn?.(false))
      .addTo(map);
  }
  const start = () => {
    import("./vector")
      .then(({ vector }) => {
        if (live)
          remove = vector(map, dark, () => queueMicrotask(useStreets), false);
      })
      .catch(useStreets);
  };
  map.whenReady(start);
  return () => {
    live = false;
    map.off("load", start);
    remove?.();
    fallback?.remove();
  };
}
