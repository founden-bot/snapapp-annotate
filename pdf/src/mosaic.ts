/**
 * Irreversible cryptographic mosaic redaction.
 *
 * Unlike standard pixelation or Gaussian blur (which averages source pixels and can be reversed on short
 * strings like card numbers or SSNs), this generates fresh cryptographic random squares blended between
 * two coarse quantized palette tones so zero source character structure survives.
 */

interface PixelRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const randomCache = new Map<string, Uint8Array>();

function randomBytesFor(id: string, count: number): Uint8Array {
  let buf = randomCache.get(id);
  if (!buf || buf.length < count) {
    const next = new Uint8Array(Math.max(1024, count * 2));
    for (let i = 0; i < next.length; i += 65536) {
      crypto.getRandomValues(next.subarray(i, i + 65536));
    }
    if (buf) next.set(buf);
    if (randomCache.size > 400) randomCache.clear();
    randomCache.set(id, (buf = next));
  }
  return buf;
}

function dominantTwoTones(canvas: HTMLCanvasElement, rect: PixelRect): [number[], number[]] {
  const sample = document.createElement("canvas");
  sample.width = Math.max(1, Math.min(64, Math.round(rect.w)));
  sample.height = Math.max(1, Math.min(64, Math.round(rect.h)));
  const ctx = sample.getContext("2d", { willReadFrequently: true });
  if (!ctx) return [[240, 240, 240], [60, 60, 60]];

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, sample.width, sample.height);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(canvas, rect.x, rect.y, rect.w, rect.h, 0, 0, sample.width, sample.height);

  const { data } = ctx.getImageData(0, 0, sample.width, sample.height);
  const histogram = new Map<number, number>();
  for (let i = 0; i < data.length; i += 4) {
    const bucket = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4);
    histogram.set(bucket, (histogram.get(bucket) || 0) + 1);
  }
  const ranked = [...histogram]
    .sort((a, b) => b[1] - a[1])
    .map(([key]) => [(key >> 8) * 17, ((key >> 4) & 15) * 17, (key & 15) * 17]);

  const ground = ranked[0] ?? [245, 245, 245];
  const ink = ranked.find(
    (c) => Math.abs(c[0] - ground[0]) + Math.abs(c[1] - ground[1]) + Math.abs(c[2] - ground[2]) > 140,
  );
  const isLight = ground[0] + ground[1] + ground[2] > 384;
  return [ground, ink ?? ground.map((v) => Math.min(255, Math.round(isLight ? v * 0.72 : v + 55)))];
}

export function drawCryptographicMosaic(
  ctx: CanvasRenderingContext2D,
  sourceCanvas: HTMLCanvasElement,
  rect: PixelRect,
  id: string,
): void {
  const x = Math.max(0, Math.floor(rect.x));
  const y = Math.max(0, Math.floor(rect.y));
  const w = Math.max(4, Math.ceil(rect.w));
  const h = Math.max(4, Math.ceil(rect.h));

  const cell = Math.max(6, Math.min(18, Math.round(Math.min(w, h) / 2.6)));
  const cols = Math.max(2, Math.round(w / cell));
  const rows = Math.max(2, Math.round(h / cell));
  const [ground, ink] = dominantTwoTones(sourceCanvas, { x, y, w, h });
  const rand = randomBytesFor(id, cols * rows);

  const patch = document.createElement("canvas");
  patch.width = cols;
  patch.height = rows;
  const pCtx = patch.getContext("2d");
  if (!pCtx) return;

  const img = pCtx.createImageData(cols, rows);
  for (let i = 0; i < cols * rows; i += 1) {
    const t = (rand[i] / 255) * 0.75;
    img.data[i * 4] = Math.round(ground[0] + (ink[0] - ground[0]) * t);
    img.data[i * 4 + 1] = Math.round(ground[1] + (ink[1] - ground[1]) * t);
    img.data[i * 4 + 2] = Math.round(ground[2] + (ink[2] - ground[2]) * t);
    img.data[i * 4 + 3] = 255;
  }
  pCtx.putImageData(img, 0, 0);

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(patch, x, y, w, h);
  ctx.restore();
}
