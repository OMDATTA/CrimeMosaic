import L from "leaflet";
import type { Cell } from "./data";

// Smooth only occupied, publishable cells. The kernel is in grid units,
// independent of the zoom level. Use a bounded raster even for large local files.
export function heatLayer(
  points: Cell[],
  dx: number,
  dy: number,
  layer: L.LayerGroup,
  logarithmic = false,
) {
  if (!points.length) return false;
  let left = 180,
    right = -180,
    top = -90,
    bottom = 90;
  for (const p of points) {
    left = Math.min(left, p.lng);
    right = Math.max(right, p.lng);
    top = Math.max(top, p.lat);
    bottom = Math.min(bottom, p.lat);
  }
  if (right - left > 2 || top - bottom > 2 || points.length > 10000)
    return false;
  const width = Math.round((right - left) / dx) + 5,
    height = Math.round((top - bottom) / dy) + 5;
  const scale = Math.max(
    1,
    Math.min(12, Math.floor(1024 / Math.max(width, height))),
  );
  const canvas = document.createElement("canvas");
  const w = (canvas.width = scale * width),
    h = (canvas.height = scale * height);
  const pixels = new Float32Array(w * h);
  let peak = 0;
  for (const p of points) {
    const x0 = Math.round(scale * ((p.lng - left) / dx + 2.5)),
      y0 = Math.round(scale * ((top - p.lat) / dy + 2.5));
    for (let y = y0 - 2 * scale; y <= y0 + 2 * scale && y < h; y++)
      for (let x = x0 - 2 * scale; x <= x0 + 2 * scale && x < w; x++) {
        const d = ((x - x0) ** 2 + (y - y0) ** 2) / (scale * scale);
        if (d <= 4)
          peak = Math.max(
            peak,
            (pixels[y * w + x] += p.count * Math.exp(-d / (2 * 0.74 * 0.74))),
          );
      }
  }
  const ctx = canvas.getContext("2d")!,
    image = ctx.createImageData(w, h);
  const ramp = [
    [19, 130, 148],
    [58, 181, 152],
    [246, 201, 75],
    [245, 98, 50],
    [172, 24, 75],
  ];
  for (let i = 0; i < pixels.length; i++) {
    const u =
        (logarithmic
          ? Math.log1p(pixels[i]) / Math.log1p(peak)
          : Math.sqrt(pixels[i] / peak)) * 4,
      ix = Math.min(3, Math.floor(u)),
      f = u - ix;
    for (let j = 0; j < 3; j++)
      image.data[4 * i + j] = ramp[ix][j] * (1 - f) + ramp[ix + 1][j] * f;
    image.data[4 * i + 3] = Math.min(220, u * 142);
  }
  ctx.putImageData(image, 0, 0);
  L.imageOverlay(
    canvas.toDataURL(),
    [
      [bottom - dy * 2.5, left - dx * 2.5],
      [top + dy * 2.5, right + dx * 2.5],
    ],
    { interactive: false },
  ).addTo(layer);
  return true;
}
