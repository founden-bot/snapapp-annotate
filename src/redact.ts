/**
 * Redactions that hold nothing of what they cover.
 *
 * A usual mosaic or blur is worked out from the pixels under it, and short text (a card number, a password) can be worked
 * back from it by trying every possibility and comparing. Here a mosaic or a blur is painted new: from the area only two
 * colours are read, its background and its ink, each rounded to 16 steps a channel, and every square is a random mix of
 * the two. The random numbers come from the browser's own cryptographic source and are kept nowhere, so the same area
 * looks different every time it is covered and there is nothing to compare with.
 */
import type { Rect, RedactShape } from "./types";

const patches = new Map<string, { key: string; canvas: HTMLCanvasElement }>();
const mixes = new Map<string, Uint8Array>();

/** Random numbers of one shape. They stay the same while it is dragged, so its squares do not flicker. */
function mixesOf(id: string, count: number): Uint8Array {
  let kept = mixes.get(id);
  if (!kept || kept.length < count) {
    const more = new Uint8Array(Math.max(1024, count * 2));
    for (let i = 0; i < more.length; i += 65536) crypto.getRandomValues(more.subarray(i, i + 65536));
    if (kept) more.set(kept);
    if (mixes.size > 400) mixes.clear();
    mixes.set(id, (kept = more));
  }
  return kept;
}

/** The area's two colours: the one most of it has, and the most common one that stands out from it. */
function twoColours(image: HTMLCanvasElement, area: Rect): [number[], number[]] {
  const small = document.createElement("canvas");
  small.width = Math.min(96, area.w);
  small.height = Math.min(96, area.h);
  const ctx = small.getContext("2d", { willReadFrequently: true })!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, small.width, small.height);
  // Single pixels, not averages: an average would say how much ink the area holds.
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, area.x, area.y, area.w, area.h, 0, 0, small.width, small.height);
  const { data } = ctx.getImageData(0, 0, small.width, small.height), counted = new Map<number, number>();
  for (let i = 0; i < data.length; i += 4) { const key = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4); counted.set(key, (counted.get(key) || 0) + 1); }
  const common = [...counted].sort((a, b) => b[1] - a[1]).map(([key]) => [(key >> 8) * 17, ((key >> 4) & 15) * 17, (key & 15) * 17]), ground = common[0];
  const ink = common.find((color) => color.reduce((sum, v, c) => sum + Math.abs(v - ground[c]), 0) > 150);
  const light = ground[0] + ground[1] + ground[2] > 384;
  return [ground, ink ?? ground.map((v) => Math.min(255, light ? v * 0.8 : v + 50))];
}

export function redactionPatch(image: HTMLCanvasElement, shape: RedactShape, area: Rect, unit: number): HTMLCanvasElement {
  const key = `${shape.style},${area.x},${area.y},${area.w},${area.h},${image.width}`, kept = patches.get(shape.id);
  if (kept?.key === key) return kept.canvas;
  const canvas = cover(image, shape.style, area, Math.max(6 * unit, Math.min(26 * unit, Math.min(area.w, area.h) / 3)), shape.id);
  if (patches.size > 200) patches.clear();
  patches.set(shape.id, { key, canvas });
  return canvas;
}

/** An area painted new, in squares of about `cell` pixels. `id` keeps its random numbers the same from one drawing to the next. */
export function cover(image: HTMLCanvasElement, style: RedactShape["style"], area: Rect, cell: number, id: string): HTMLCanvasElement {
  const cols = Math.max(2, Math.round(area.w / cell)), rows = Math.max(2, Math.round(area.h / cell));
  const [ground, ink] = twoColours(image, area), mix = mixesOf(id, cols * rows);
  let canvas = document.createElement("canvas");
  canvas.width = cols;
  canvas.height = rows;
  let ctx = canvas.getContext("2d")!;
  const squares = ctx.createImageData(cols, rows);
  for (let i = 0; i < cols * rows; i += 1) {
    const share = (mix[i] / 255) * 0.7;
    for (let c = 0; c < 3; c += 1) squares.data[i * 4 + c] = ground[c] + (ink[c] - ground[c]) * share;
    squares.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(squares, 0, 0);
  // Doubling a few times rounds the squares into a soft blur without `filter`, which not every browser has.
  if (style === "blur") while (canvas.width < area.w && canvas.width < 1024 && canvas.height < 1024) {
    const larger = document.createElement("canvas");
    larger.width = canvas.width * 2;
    larger.height = canvas.height * 2;
    ctx = larger.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(canvas, 0, 0, larger.width, larger.height);
    canvas = larger;
  }
  return canvas;
}
