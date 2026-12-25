import { redactionPatch } from "./redact";
import type { LineShape, Rect, Shape, SpotlightShape, StrokeShape, TextShape } from "./types";

export const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans", "Helvetica Neue", Arial, sans-serif';
const LINE_HEIGHT = 1.25;
const RTL = /^[^A-Za-z\u00C0-\u024F\u0370-\u04FF]*[\u0591-\u07FF\uFB1D-\uFDFD\uFE70-\uFEFC]/;

export const isLine = (shape: Shape): shape is LineShape => shape.kind === "arrow" || shape.kind === "line";
export const isStroke = (shape: Shape): shape is StrokeShape => shape.kind === "pen" || shape.kind === "highlight";

/** A rectangle with positive sides, whatever corner it was drawn from. */
export const upright = ({ x, y, w, h }: Rect): Rect => ({ x: Math.min(x, x + w), y: Math.min(y, y + h), w: Math.abs(w), h: Math.abs(h) });

/**
 * What a new redaction covers. Dragging along a line of text is how most people hide it, and a cover as thin as that drag would
 * only strike it through: so it is at least a line of text high and wide, with the drag in its middle. Its handles can still
 * make it smaller.
 */
export function covering(drawn: Rect, unit: number): Rect {
  const line = Math.max(30 * unit, 18), { x, y, w, h } = upright(drawn), wide = Math.max(w, line), high = Math.max(h, line);
  return { x: x - (wide - w) / 2, y: y - (high - h) / 2, w: wide, h: high };
}
/** Whole pixels that cover a rectangle, inside the picture: a redaction never leaves half a pixel of what is under it. */
export function wholePixels(rect: Rect, width: number, height: number): Rect {
  const r = upright(rect), x = Math.max(0, Math.floor(r.x)), y = Math.max(0, Math.floor(r.y));
  return { x, y, w: Math.max(0, Math.min(width, Math.ceil(r.x + r.w)) - x), h: Math.max(0, Math.min(height, Math.ceil(r.y + r.h)) - y) };
}

let measuring: CanvasRenderingContext2D | null = null;
export function textLines(shape: Pick<TextShape, "text" | "size">): { lines: string[]; w: number; h: number } {
  measuring ??= document.createElement("canvas").getContext("2d")!;
  measuring.font = `600 ${shape.size}px ${FONT}`;
  const lines = shape.text.split("\n");
  return { lines, w: Math.max(shape.size * 0.5, ...lines.map((line) => measuring!.measureText(line).width)), h: lines.length * shape.size * LINE_HEIGHT };
}

export function boundsOf(shape: Shape): Rect {
  switch (shape.kind) {
    case "arrow": case "line": return upright({ x: shape.x1, y: shape.y1, w: shape.x2 - shape.x1, h: shape.y2 - shape.y1 });
    case "pen": case "highlight": {
      const xs = shape.points.filter((_, i) => i % 2 === 0), ys = shape.points.filter((_, i) => i % 2 === 1);
      const x = Math.min(...xs), y = Math.min(...ys);
      return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
    }
    case "text": { const { w, h } = textLines(shape); return { x: shape.x, y: shape.y, w, h }; }
    case "step": return { x: shape.x - shape.size, y: shape.y - shape.size, w: shape.size * 2, h: shape.size * 2 };
    default: return upright(shape);
  }
}

export function moved<T extends Shape>(shape: T, dx: number, dy: number): T {
  if (isLine(shape)) return { ...shape, x1: shape.x1 + dx, y1: shape.y1 + dy, x2: shape.x2 + dx, y2: shape.y2 + dy };
  if (isStroke(shape)) return { ...shape, points: shape.points.map((v, i) => v + (i % 2 ? dy : dx)) };
  const at = shape as Shape & { x: number; y: number };
  return { ...shape, x: at.x + dx, y: at.y + dy };
}

/** A shape where it belongs after its picture (of this size) was turned a quarter to the right, or mirrored. Words and numbers stay upright. */
export function turned(shape: Shape, how: "rotate" | "flip", width: number, height: number): Shape {
  const at = (x: number, y: number) => (how === "rotate" ? { x: height - y, y: x } : { x: width - x, y });
  if (isLine(shape)) { const a = at(shape.x1, shape.y1), b = at(shape.x2, shape.y2); return { ...shape, x1: a.x, y1: a.y, x2: b.x, y2: b.y }; }
  if (isStroke(shape)) return { ...shape, points: shape.points.flatMap((v, i, all) => { if (i % 2) return []; const p = at(v, all[i + 1]); return [p.x, p.y]; }) };
  if (shape.kind === "step") return { ...shape, ...at(shape.x, shape.y) };
  if (shape.kind === "text") { const b = boundsOf(shape), middle = at(b.x + b.w / 2, b.y + b.h / 2); return { ...shape, x: middle.x - b.w / 2, y: middle.y - b.h / 2 }; }
  return { ...shape, ...turnedRect(shape, how, width, height) };
}
export function turnedRect(rect: Rect, how: "rotate" | "flip", width: number, height: number): Rect {
  const r = upright(rect);
  return how === "rotate" ? { x: height - r.y - r.h, y: r.x, w: r.h, h: r.w } : { ...r, x: width - r.x - r.w };
}

const toSegment = (px: number, py: number, x1: number, y1: number, x2: number, y2: number) => {
  const dx = x2 - x1, dy = y2 - y1, along = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - x1 - dx * along, py - y1 - dy * along);
};

/** How a point meets a shape: 2 on its line or its body, 1 inside an empty outline, 0 not at all. */
export function hit(shape: Shape, x: number, y: number, reach: number): 0 | 1 | 2 {
  if (isLine(shape)) return toSegment(x, y, shape.x1, shape.y1, shape.x2, shape.y2) <= shape.size + reach ? 2 : 0;
  if (isStroke(shape)) {
    const p = shape.points;
    if (p.length === 2) return Math.hypot(x - p[0], y - p[1]) <= shape.size / 2 + reach ? 2 : 0;
    for (let i = 0; i + 3 < p.length; i += 2) if (toSegment(x, y, p[i], p[i + 1], p[i + 2], p[i + 3]) <= shape.size / 2 + reach) return 2;
    return 0;
  }
  const b = boundsOf(shape), edge = (shape.kind === "box" || shape.kind === "ellipse" ? shape.size / 2 : 0) + reach;
  if (x < b.x - edge || y < b.y - edge || x > b.x + b.w + edge || y > b.y + b.h + edge) return 0;
  if ((shape.kind !== "box" && shape.kind !== "ellipse") || shape.filled) return 2;
  if (shape.kind === "box") return x < b.x + edge || y < b.y + edge || x > b.x + b.w - edge || y > b.y + b.h - edge ? 2 : 1;
  const from = Math.hypot((x - b.x - b.w / 2) / (b.w / 2 || 1), (y - b.y - b.h / 2) / (b.h / 2 || 1)), wide = edge / Math.max(1, Math.min(b.w, b.h) / 2);
  return from > 1 + wide ? 0 : from >= 1 - wide ? 2 : 1;
}

/** Black or white, whichever reads better on or around a colour. */
export function against(color: string): string {
  const [r, g, b] = rgbOf(color);
  return (r * 299 + g * 587 + b * 114) / 1000 > 165 ? "#111827" : "#ffffff";
}

const known = new Map<string, [number, number, number]>();
export function rgbOf(color: string): [number, number, number] {
  let rgb = known.get(color);
  if (!rgb) {
    const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    known.set(color, (rgb = [r, g, b]));
  }
  return rgb;
}

function strokePath(ctx: CanvasRenderingContext2D, p: number[]) {
  ctx.beginPath();
  ctx.moveTo(p[0], p[1]);
  if (p.length < 6) ctx.lineTo(p[2] ?? p[0] + 0.01, p[3] ?? p[1]);
  else {
    for (let i = 2; i + 3 < p.length; i += 2) ctx.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2);
    ctx.lineTo(p[p.length - 2], p[p.length - 1]);
  }
}

/** The arrow of SnapApp: thin at its tail, wider towards the head, one closed outline. */
function arrowPath(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, size: number) {
  const length = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / length, uy = (y2 - y1) / length;
  const head = Math.min(size * 4.4, length * 0.6), wing = head * 0.52, neck = Math.min(size * 0.62, wing * 0.55), tail = Math.max(size * 0.22, 0.6);
  const at = (along: number, side: number): [number, number] => [x1 + ux * along - uy * side, y1 + uy * along + ux * side];
  ctx.beginPath();
  ctx.moveTo(...at(0, tail));
  ctx.lineTo(...at(length - head * 0.86, neck));
  ctx.lineTo(...at(length - head, wing));
  ctx.lineTo(...at(length, 0));
  ctx.lineTo(...at(length - head, -wing));
  ctx.lineTo(...at(length - head * 0.86, -neck));
  ctx.lineTo(...at(0, -tail));
  ctx.closePath();
}

export interface Picture { image: HTMLCanvasElement; shapes: Shape[]; /** The part of the picture that is kept. */ frame: Rect; /** One "ordinary" pixel of this picture: large pictures get larger lines. */ unit: number; /** The number of the first step; 1 when left out. */ firstStep?: number }

/** Paints the picture with everything drawn on it, in the picture's own pixels. The screen and the export both use this. */
export function paint(ctx: CanvasRenderingContext2D, { image, shapes, frame, unit, firstStep = 1 }: Picture, hidden?: string) {
  ctx.drawImage(image, 0, 0);
  for (const shape of shapes) if (shape.kind === "redact") {
    const area = wholePixels(shape, image.width, image.height);
    if (!area.w || !area.h) continue;
    if (shape.style === "solid") { ctx.fillStyle = shape.color; ctx.globalAlpha = 1; ctx.fillRect(area.x, area.y, area.w, area.h); }
    else { ctx.imageSmoothingEnabled = shape.style === "blur"; ctx.drawImage(redactionPatch(image, shape, area, unit), area.x, area.y, area.w, area.h); ctx.imageSmoothingEnabled = true; }
  }
  const lit = shapes.filter((shape): shape is SpotlightShape => shape.kind === "spotlight");
  if (lit.length) {
    // Two spotlights that overlap stay lit where they do: the holes are cut one by one out of a layer of their own.
    const veil = document.createElement("canvas"), scale = Math.min(1, 1600 / Math.max(frame.w, frame.h));
    veil.width = Math.max(1, Math.round(frame.w * scale));
    veil.height = Math.max(1, Math.round(frame.h * scale));
    const dark = veil.getContext("2d")!;
    dark.fillStyle = "rgba(8, 12, 22, 0.6)";
    dark.fillRect(0, 0, veil.width, veil.height);
    dark.globalCompositeOperation = "destination-out";
    dark.fillStyle = "#000";
    dark.scale(veil.width / frame.w, veil.height / frame.h);
    dark.translate(-frame.x, -frame.y);
    for (const shape of lit) { const r = upright(shape); roundRect(dark, r, Math.min(8 * unit, r.w / 2, r.h / 2)); dark.fill(); }
    ctx.drawImage(veil, frame.x, frame.y, frame.w, frame.h);
  }
  let step = firstStep - 1;
  for (const shape of shapes) {
    if (shape.kind === "step") step += 1;
    if (shape.id === hidden || shape.kind === "redact" || shape.kind === "spotlight") continue;
    ctx.save();
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.strokeStyle = ctx.fillStyle = shape.color;
    ctx.lineWidth = shape.size;
    if (shape.kind === "arrow") {
      arrowPath(ctx, shape.x1, shape.y1, shape.x2, shape.y2, shape.size);
      ctx.strokeStyle = against(shape.color);
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = Math.max(1, shape.size * 0.42);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fill();
    } else if (shape.kind === "line") {
      ctx.beginPath(); ctx.moveTo(shape.x1, shape.y1); ctx.lineTo(shape.x2, shape.y2); ctx.stroke();
    } else if (shape.kind === "box") {
      const r = upright(shape);
      ctx.lineJoin = "round";
      roundRect(ctx, r, Math.min(shape.size * 0.9, r.w / 2, r.h / 2));
      if (shape.filled) ctx.fill();
      ctx.stroke();
    } else if (shape.kind === "ellipse") {
      const r = upright(shape);
      ctx.beginPath(); ctx.ellipse(r.x + r.w / 2, r.y + r.h / 2, r.w / 2, r.h / 2, 0, 0, Math.PI * 2);
      if (shape.filled) ctx.fill();
      ctx.stroke();
    } else if (shape.kind === "pen") {
      strokePath(ctx, shape.points); ctx.stroke();
    } else if (shape.kind === "highlight") {
      ctx.globalCompositeOperation = "multiply";
      ctx.globalAlpha = 0.45;
      ctx.lineCap = "butt";
      strokePath(ctx, shape.points); ctx.stroke();
    } else if (shape.kind === "step") {
      ctx.beginPath(); ctx.arc(shape.x, shape.y, shape.size, 0, Math.PI * 2);
      ctx.strokeStyle = against(shape.color);
      ctx.lineWidth = Math.max(1, shape.size * 0.2);
      ctx.stroke(); ctx.fill();
      ctx.fillStyle = against(shape.color);
      ctx.font = `700 ${shape.size * (step > 99 ? 0.85 : step > 9 ? 1.02 : 1.2)}px ${FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      const m = ctx.measureText(String(step));
      ctx.fillText(String(step), shape.x, shape.y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    } else if (shape.kind === "text") {
      const { lines, w } = textLines(shape);
      ctx.font = `600 ${shape.size}px ${FONT}`;
      ctx.textBaseline = "alphabetic";
      ctx.lineWidth = shape.size * 0.2;
      ctx.strokeStyle = against(shape.color);
      lines.forEach((line, i) => {
        const rtl = RTL.test(line), x = rtl ? shape.x + w : shape.x, y = shape.y + shape.size * (LINE_HEIGHT * i + 0.98);
        ctx.direction = rtl ? "rtl" : "ltr";
        ctx.textAlign = rtl ? "right" : "left";
        ctx.strokeText(line, x, y);
        ctx.fillText(line, x, y);
      });
    }
    ctx.restore();
  }
}

export function roundRect(ctx: CanvasRenderingContext2D, { x, y, w, h }: Rect, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
