/**
 * PDF loading, permanent mark painting, headless redaction pipeline, and realistic sample PDF builder.
 */
import { drawCryptographicMosaic } from "./mosaic";
import { detectMatchesInDocument } from "./pii";
import { buildCleanPdfBytes, canvasToJpegBytes, type CleanPdfPageInput } from "./pdf-writer";
import type {
  DetectPiiOptions,
  HeadlessRedactOptions,
  PdfJsDocumentLike,
  PdfJsLike,
  PdfMark,
  PdfRedactionResult,
  PdfSource,
  PiiMatch,
} from "./types";
import { verifyRedactedPdf } from "./verify";

export async function resolvePdfJs(provided?: PdfJsLike, workerSrc?: string): Promise<PdfJsLike> {
  const mod = provided ?? ((await import("pdfjs-dist")) as unknown as PdfJsLike);
  if (workerSrc && mod.GlobalWorkerOptions) {
    mod.GlobalWorkerOptions.workerSrc = workerSrc;
  }
  return mod;
}

export async function readPdfSourceBytes(source: PdfSource): Promise<{ bytes: Uint8Array; name: string }> {
  if (typeof source === "string") {
    const res = await fetch(source);
    if (!res.ok) throw new Error(`Failed to fetch PDF (${res.status}).`);
    const buf = await res.arrayBuffer();
    const tail = source.split("/").pop()?.split("?")[0] || "document.pdf";
    return { bytes: new Uint8Array(buf), name: tail.endsWith(".pdf") ? tail : `${tail}.pdf` };
  }
  if (source instanceof Uint8Array) {
    return { bytes: source.slice(), name: "document.pdf" };
  }
  if (source instanceof ArrayBuffer) {
    return { bytes: new Uint8Array(source.slice(0)), name: "document.pdf" };
  }
  const buf = await source.arrayBuffer();
  const name = "name" in source && typeof source.name === "string" && source.name ? source.name : "document.pdf";
  return { bytes: new Uint8Array(buf), name };
}

export function deriveRedactedFileName(original: string): string {
  const base = original.replace(/\.pdf$/i, "") || "document";
  return `${base}-redacted.pdf`;
}

/**
 * Paints all redaction boxes, cryptographic mosaics, and annotations directly onto a page canvas.
 * Solid redaction boxes are expanded by 1px on all sides to eliminate anti-aliased fringe bleed.
 */
export function paintMarksOnCanvas(
  canvas: HTMLCanvasElement,
  marks: PdfMark[],
  pageNumber: number,
  options: { highlightSelectedId?: string | null } = {},
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  const unit = Math.max(1, W / 800);

  for (const mark of marks) {
    if (mark.page !== pageNumber) continue;

    if (mark.kind === "redact") {
      const rx = mark.rect.x * W;
      const ry = mark.rect.y * H;
      const rw = mark.rect.w * W;
      const rh = mark.rect.h * H;

      if (mark.style === "mosaic") {
        drawCryptographicMosaic(ctx, canvas, { x: rx, y: ry, w: rw, h: rh }, mark.id);
      } else {
        ctx.save();
        ctx.fillStyle = mark.style === "solid-white" ? "#ffffff" : "#000000";
        ctx.fillRect(Math.floor(rx) - 1, Math.floor(ry) - 1, Math.ceil(rw) + 2, Math.ceil(rh) + 2);
        ctx.restore();
      }
    } else if (mark.kind === "highlight") {
      ctx.save();
      ctx.fillStyle = mark.color || "rgba(250, 204, 21, 0.38)";
      ctx.fillRect(mark.rect.x * W, mark.rect.y * H, mark.rect.w * W, mark.rect.h * H);
      ctx.restore();
    } else if (mark.kind === "box") {
      ctx.save();
      ctx.strokeStyle = mark.color || "#dc2626";
      ctx.lineWidth = (mark.strokeWidth ?? 3) * unit;
      ctx.lineJoin = "round";
      ctx.strokeRect(mark.rect.x * W, mark.rect.y * H, mark.rect.w * W, mark.rect.h * H);
      ctx.restore();
    } else if (mark.kind === "arrow") {
      const x1 = mark.x1 * W;
      const y1 = mark.y1 * H;
      const x2 = mark.x2 * W;
      const y2 = mark.y2 * H;
      const lw = (mark.strokeWidth ?? 3) * unit;
      const head = Math.max(12 * unit, lw * 4);
      const angle = Math.atan2(y2 - y1, x2 - x1);

      ctx.save();
      ctx.strokeStyle = mark.color || "#dc2626";
      ctx.fillStyle = mark.color || "#dc2626";
      ctx.lineWidth = lw;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2 - Math.cos(angle) * head * 0.6, y2 - Math.sin(angle) * head * 0.6);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - head * Math.cos(angle - Math.PI / 6), y2 - head * Math.sin(angle - Math.PI / 6));
      ctx.lineTo(x2 - head * Math.cos(angle + Math.PI / 6), y2 - head * Math.sin(angle + Math.PI / 6));
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (mark.kind === "text") {
      const fontSize = Math.round((mark.fontSize ?? 16) * unit);
      ctx.save();
      ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      const metrics = ctx.measureText(mark.text);
      const padX = 6 * unit;
      const padY = 4 * unit;
      const tx = mark.x * W;
      const ty = mark.y * H;
      ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
      ctx.fillRect(tx - padX, ty - fontSize - padY * 0.5, metrics.width + padX * 2, fontSize + padY * 2);
      ctx.fillStyle = mark.color || "#dc2626";
      ctx.fillText(mark.text, tx, ty);
      ctx.restore();
    }

    if (options.highlightSelectedId && options.highlightSelectedId === mark.id) {
      const box = markBounds(mark, W, H, unit);
      ctx.save();
      ctx.strokeStyle = "#2563eb";
      ctx.lineWidth = 2 * unit;
      ctx.setLineDash([6 * unit, 4 * unit]);
      ctx.strokeRect(box.x - 3 * unit, box.y - 3 * unit, box.w + 6 * unit, box.h + 6 * unit);
      ctx.restore();
    }
  }
}

export function markBounds(
  mark: PdfMark,
  W: number,
  H: number,
  unit: number,
): { x: number; y: number; w: number; h: number } {
  if (mark.kind === "redact" || mark.kind === "box" || mark.kind === "highlight") {
    return { x: mark.rect.x * W, y: mark.rect.y * H, w: mark.rect.w * W, h: mark.rect.h * H };
  }
  if (mark.kind === "arrow") {
    const x1 = mark.x1 * W;
    const y1 = mark.y1 * H;
    const x2 = mark.x2 * W;
    const y2 = mark.y2 * H;
    return {
      x: Math.min(x1, x2) - 8 * unit,
      y: Math.min(y1, y2) - 8 * unit,
      w: Math.abs(x2 - x1) + 16 * unit,
      h: Math.abs(y2 - y1) + 16 * unit,
    };
  }
  const fs = (mark.fontSize ?? 16) * unit;
  const approxW = Math.max(40 * unit, mark.text.length * fs * 0.6);
  return { x: mark.x * W - 6 * unit, y: mark.y * H - fs - 4 * unit, w: approxW + 12 * unit, h: fs + 12 * unit };
}

/**
 * Exports an already-loaded PDF.js document + marks to a permanently flattened, verified clean PDF.
 */
export async function exportDocumentToCleanPdf(
  doc: PdfJsDocumentLike,
  marks: PdfMark[],
  options: {
    dpi?: number;
    quality?: number;
    fileName?: string;
    forbiddenStrings?: string[];
    maxPages?: number;
    onProgress?: (page: number, total: number) => void;
  } = {},
): Promise<PdfRedactionResult> {
  const dpi = Math.min(300, Math.max(72, options.dpi ?? 150));
  const scale = dpi / 72;
  const quality = options.quality ?? 0.9;
  const totalPages = options.maxPages ? Math.min(doc.numPages, options.maxPages) : doc.numPages;

  const renderedPages: CleanPdfPageInput[] = [];
  for (let p = 1; p <= totalPages; p += 1) {
    options.onProgress?.(p, totalPages);
    const page = await doc.getPage(p);
    const baseViewport = page.getViewport({ scale: 1 });
    const renderViewport = page.getViewport({ scale });

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(renderViewport.width));
    canvas.height = Math.max(1, Math.round(renderViewport.height));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("2D canvas context unavailable.");

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvasContext: ctx, viewport: renderViewport, canvas }).promise;
    paintMarksOnCanvas(canvas, marks, p);

    const jpegBytes = await canvasToJpegBytes(canvas, quality);
    renderedPages.push({
      widthPt: baseViewport.width,
      heightPt: baseViewport.height,
      pixelWidth: canvas.width,
      pixelHeight: canvas.height,
      jpegBytes,
    });
  }

  const pdfBytes = buildCleanPdfBytes(renderedPages);

  // Collect all matched texts from PII/search redactions + caller-provided forbidden strings
  const forbidden = new Set<string>(options.forbiddenStrings ?? []);
  let redactionCount = 0;
  let annotationCount = 0;
  for (const mark of marks) {
    if (mark.page > totalPages) continue;
    if (mark.kind === "redact") {
      redactionCount += 1;
      if (mark.matchedText) forbidden.add(mark.matchedText);
    } else {
      annotationCount += 1;
    }
  }

  const verification = await verifyRedactedPdf(pdfBytes, [...forbidden]);
  const outName = options.fileName || "redacted.pdf";
  const blob = new Blob([pdfBytes], { type: "application/pdf" });
  const file = new File([blob], outName, { type: "application/pdf" });

  return {
    blob,
    file,
    bytes: pdfBytes,
    pageCount: totalPages,
    redactionCount,
    annotationCount,
    dpi,
    verification,
  };
}

/**
 * Headless programmatic PII detector: scans a PDF source without rendering UI.
 */
export async function detectPdfPii(source: PdfSource, options: DetectPiiOptions = {}): Promise<PiiMatch[]> {
  const pdfjs = await resolvePdfJs(options.pdfjs, options.workerSrc);
  const { bytes } = await readPdfSourceBytes(source);
  const doc = await pdfjs.getDocument({ data: bytes }).promise;
  try {
    return await detectMatchesInDocument(doc, {
      kinds: options.kinds,
      customPatterns: options.customPatterns,
      pdfjs,
    });
  } finally {
    await doc.destroy?.();
  }
}

/**
 * Headless programmatic permanent PDF redaction pipeline.
 */
export async function redactPdfPages(
  source: PdfSource,
  marks: PdfMark[],
  options: HeadlessRedactOptions = {},
): Promise<PdfRedactionResult> {
  const pdfjs = await resolvePdfJs(options.pdfjs, options.workerSrc);
  const { bytes, name } = await readPdfSourceBytes(source);
  const doc = await pdfjs.getDocument({ data: bytes }).promise;
  try {
    return await exportDocumentToCleanPdf(doc, marks, {
      dpi: options.dpi,
      quality: options.quality,
      fileName: options.fileName ?? deriveRedactedFileName(name),
      forbiddenStrings: options.forbiddenStrings,
      maxPages: options.maxPages,
      onProgress: options.onProgress,
    });
  } finally {
    await doc.destroy?.();
  }
}
