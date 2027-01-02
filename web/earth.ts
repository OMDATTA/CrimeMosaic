// Invert the same orthographic rotation as the country hit-test. Sample only
// the visible rectangle so that zooming never allocates a planet-sized canvas.
export async function earthTexture(dark: boolean) {
  const img = new Image();
  img.src = dark ? "/night.webp" : "/day.webp";
  await img.decode();
  const scratch = document.createElement("canvas");
  const tw = (scratch.width = img.naturalWidth),
    th = (scratch.height = img.naturalHeight);
  const paint = scratch.getContext("2d", { willReadFrequently: true })!;
  paint.drawImage(img, 0, 0);
  const source = paint.getImageData(0, 0, tw, th).data;
  const rad = Math.PI / 180;
  let output: ImageData;
  return (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    r: number,
    lon: number,
    lat: number,
    moving: boolean,
  ) => {
    const width = Math.min(w, 2 * r),
      height = Math.min(h, 2 * r);
    const scale = Math.min(
      devicePixelRatio,
      (moving ? 350 : 1400) / Math.max(width, height),
    );
    const cols = Math.max(1, Math.round(width * scale)),
      rows = Math.max(1, Math.round(height * scale));
    if (!output || scratch.width !== cols || scratch.height !== rows) {
      scratch.width = cols;
      scratch.height = rows;
      output = paint.createImageData(cols, rows);
    }
    const dst = output.data,
      cos = Math.cos(lat * rad),
      sin = Math.sin(lat * rad);
    for (let row = 0, i = 0; row < rows; row++) {
      const v = ((0.5 - (row + 0.5) / rows) * height) / r;
      for (let col = 0; col < cols; col++, i += 4) {
        const u = (((col + 0.5) / cols - 0.5) * width) / r;
        const z2 = 1 - u * u - v * v;
        if (z2 < 0) {
          dst[i + 3] = 0;
          continue;
        }
        const z = Math.sqrt(z2);
        const lambda =
          lon / 360 + 0.5 + Math.atan2(u, z * cos - v * sin) / (2 * Math.PI);
        const phi = Math.asin(Math.min(1, Math.max(-1, v * cos + z * sin)));
        const s =
          4 *
          (Math.min(th - 1, Math.floor(th * (0.5 - phi / Math.PI))) * tw +
            Math.floor(tw * (lambda - Math.floor(lambda))));
        const light = dark
          ? 1.12 + Math.min(0.85, Math.max(0, (source[s] - 35) / 115))
          : 0.52 +
            0.65 * Math.sqrt(Math.max(0, 0.82 * z - 0.44 * u + 0.36 * v));
        const limb = (1 - z) ** 3 * (dark ? 0.23 : 0.64);
        dst[i] = source[s] * light + limb * 104;
        dst[i + 1] = source[s + 1] * light + limb * 163;
        dst[i + 2] = source[s + 2] * light + limb * 223;
        dst[i + 3] = 255;
      }
    }
    paint.putImageData(output, 0, 0);
    ctx.drawImage(scratch, (w - width) / 2, (h - height) / 2, width, height);
  };
}
