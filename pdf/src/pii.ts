/**
 * Client-side PDF text search and automatic PII detection with exact page-normalized bounding boxes.
 *
 * Uses PDF.js text items and viewport transforms to map regex/literal matches (including matches spanning
 * adjacent text runs on the same line) back to tight, padded 0..1 page coordinates.
 */
import type {
  NormalizedRect,
  PdfJsDocumentLike,
  PdfJsLike,
  PdfJsPageLike,
  PdfJsTextItemLike,
  PiiKind,
  PiiMatch,
} from "./types";

const ALL_BUILTIN_KINDS: Exclude<PiiKind, "custom">[] = ["email", "ssn", "card", "phone", "iban"];

/** Luhn checksum validator to eliminate false positives on order/invoice IDs. */
export function passesLuhn(digits: string): boolean {
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let n = digits.charCodeAt(i) - 48;
    if (n < 0 || n > 9) return false;
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

/** ISO 13616 Mod-97 IBAN checksum validator. */
export function passesIbanMod97(raw: string): boolean {
  const clean = raw.replace(/[\s-]+/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(clean)) return false;
  const rearranged = clean.slice(4) + clean.slice(0, 4);
  let remainder = 0;
  for (let i = 0; i < rearranged.length; i += 1) {
    const code = rearranged.charCodeAt(i);
    const chunk = code >= 65 && code <= 90 ? String(code - 55) : rearranged[i];
    for (let j = 0; j < chunk.length; j += 1) {
      remainder = (remainder * 10 + (chunk.charCodeAt(j) - 48)) % 97;
    }
  }
  return remainder === 1;
}

/** Masks sensitive strings for safe display in UI lists. */
export function maskSensitiveValue(value: string, kind: PiiKind): string {
  const trimmed = value.trim();
  if (kind === "email") {
    const [local, domain] = trimmed.split("@");
    if (!domain) return "•••@•••";
    return `${local.slice(0, 1)}***@${domain}`;
  }
  if (kind === "card") {
    const digits = trimmed.replace(/\D+/g, "");
    return `•••• ${digits.slice(-4)}`;
  }
  if (kind === "ssn") {
    const digits = trimmed.replace(/\D+/g, "");
    return `•••-••-${digits.slice(-4)}`;
  }
  if (kind === "iban") {
    const compact = trimmed.replace(/\s+/g, "");
    return `${compact.slice(0, 4)} •••• ${compact.slice(-4)}`;
  }
  if (kind === "phone") {
    const digits = trimmed.replace(/\D+/g, "");
    return `•••-•••-${digits.slice(-4)}`;
  }
  return trimmed.length > 24 ? `${trimmed.slice(0, 21)}...` : trimmed;
}

interface CharBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface TextLineBuffer {
  text: string;
  boxes: (CharBox | null)[];
}

function multiplyTransform(m1: number[], m2: number[]): number[] {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

function buildTextLines(
  items: PdfJsTextItemLike[],
  viewportTransform: number[],
  pageWidth: number,
  pageHeight: number,
  pdfjs?: PdfJsLike,
): TextLineBuffer[] {
  const transformFn = pdfjs?.Util?.transform ?? multiplyTransform;

  interface PositionedRun {
    str: string;
    x: number;
    y: number;
    w: number;
    h: number;
    baselineY: number;
  }

  const runs: PositionedRun[] = [];
  for (const item of items) {
    if (!item.str || !item.transform || item.transform.length < 6) continue;
    const tx = transformFn(viewportTransform, item.transform);
    const fontHeight = Math.max(6, Math.hypot(tx[2], tx[3]) || Math.hypot(tx[0], tx[1]) || item.height || 10);
    const x = tx[4];
    const baselineY = tx[5];
    const y = baselineY - fontHeight * 0.85;
    const w = Math.max(item.width ?? item.str.length * fontHeight * 0.52, fontHeight * 0.35);
    runs.push({ str: item.str, x, y, w, h: fontHeight * 1.15, baselineY });
  }

  // Group runs into horizontal lines by baseline proximity
  const lines: PositionedRun[][] = [];
  for (const run of runs) {
    let target = lines.find((line) => Math.abs(line[0].baselineY - run.baselineY) <= Math.max(4, run.h * 0.45));
    if (!target) {
      target = [];
      lines.push(target);
    }
    target.push(run);
  }

  const buffers: TextLineBuffer[] = [];
  for (const line of lines) {
    line.sort((a, b) => a.x - b.x);
    let text = "";
    const boxes: (CharBox | null)[] = [];

    for (let rIdx = 0; rIdx < line.length; rIdx += 1) {
      const run = line[rIdx];
      if (rIdx > 0) {
        const prev = line[rIdx - 1];
        const gap = run.x - (prev.x + prev.w);
        if (gap > Math.max(1.5, run.h * 0.16) && !text.endsWith(" ") && !run.str.startsWith(" ")) {
          text += " ";
          boxes.push(null);
        }
      }
      const len = run.str.length;
      const charW = run.w / Math.max(1, len);
      for (let i = 0; i < len; i += 1) {
        text += run.str[i];
        boxes.push({
          x: (run.x + i * charW) / pageWidth,
          y: run.y / pageHeight,
          w: charW / pageWidth,
          h: run.h / pageHeight,
        });
      }
    }

    if (text.trim().length > 0) {
      buffers.push({ text, boxes });
    }
  }

  return buffers;
}

function rectForSlice(boxes: (CharBox | null)[], start: number, end: number): NormalizedRect | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (let i = start; i < end && i < boxes.length; i += 1) {
    const b = boxes[i];
    if (!b) continue;
    if (b.x < minX) minX = b.x;
    if (b.y < minY) minY = b.y;
    if (b.x + b.w > maxX) maxX = b.x + b.w;
    if (b.y + b.h > maxY) maxY = b.y + b.h;
  }

  if (!Number.isFinite(minX) || !Number.isFinite(minY)) return null;

  // Add slight normalized padding so ascenders, descenders, and anti-aliased fringes are completely covered
  const padX = 0.004;
  const padY = 0.003;
  const x = Math.max(0, minX - padX);
  const y = Math.max(0, minY - padY);
  const x2 = Math.min(1, maxX + padX);
  const y2 = Math.min(1, maxY + padY);
  return { x, y, w: Math.max(0.005, x2 - x), h: Math.max(0.005, y2 - y) };
}

interface PatternSpec {
  kind: PiiKind;
  regex: RegExp;
  validate?: (match: string) => boolean;
}

function builtinSpecs(kinds: PiiKind[]): PatternSpec[] {
  const wanted = new Set(kinds);
  const specs: PatternSpec[] = [];

  if (wanted.has("email")) {
    specs.push({
      kind: "email",
      regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    });
  }
  if (wanted.has("ssn")) {
    specs.push({
      kind: "ssn",
      regex: /\b(?!000|666|9\d\d)\d{3}[-\s](?!00)\d{2}[-\s](?!0000)\d{4}\b/g,
    });
  }
  if (wanted.has("card")) {
    specs.push({
      kind: "card",
      regex: /(?<!\d)(?:\d[ -]?){13,19}(?!\d)/g,
      validate: (raw) => {
        const digits = raw.replace(/\D+/g, "");
        return digits.length >= 13 && digits.length <= 19 && passesLuhn(digits);
      },
    });
  }
  if (wanted.has("iban")) {
    specs.push({
      kind: "iban",
      regex: /\b[A-Z]{2}\d{2}(?:[ -]?[A-Z0-9]{4}){2,7}(?:[ -]?[A-Z0-9]{1,4})?\b/g,
      validate: (raw) => passesIbanMod97(raw),
    });
  }
  if (wanted.has("phone")) {
    specs.push({
      kind: "phone",
      regex: /(?<!\d)(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)|\d{2,4})[\s.-]\d{3,4}[\s.-]\d{3,4}\b/g,
      validate: (raw) => {
        const digits = raw.replace(/\D+/g, "");
        // Exclude 9-digit SSNs and 13+ digit cards
        return digits.length >= 10 && digits.length <= 15 && !passesLuhn(digits);
      },
    });
  }

  return specs;
}

function escapeRegExp(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function toCustomSpecs(patterns: (string | RegExp)[]): PatternSpec[] {
  const specs: PatternSpec[] = [];
  for (const pat of patterns) {
    if (typeof pat === "string") {
      const trimmed = pat.trim();
      if (!trimmed) continue;
      specs.push({ kind: "custom", regex: new RegExp(escapeRegExp(trimmed), "gi") });
    } else {
      const flags = pat.flags.includes("g") ? pat.flags : `${pat.flags}g`;
      specs.push({ kind: "custom", regex: new RegExp(pat.source, flags) });
    }
  }
  return specs;
}

/** Scans a single loaded PDF.js page for PII and/or custom search matches. */
export async function detectMatchesOnPage(
  page: PdfJsPageLike,
  pageNumber: number,
  options: {
    kinds?: PiiKind[];
    customPatterns?: (string | RegExp)[];
    pdfjs?: PdfJsLike;
  } = {},
): Promise<PiiMatch[]> {
  const viewport = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  const lines = buildTextLines(content.items, viewport.transform, viewport.width, viewport.height, options.pdfjs);

  const specs = [
    ...builtinSpecs(options.kinds ?? (options.customPatterns?.length ? [] : ALL_BUILTIN_KINDS)),
    ...toCustomSpecs(options.customPatterns ?? []),
  ];

  const matches: PiiMatch[] = [];
  let seq = 0;

  for (const line of lines) {
    const claimedRanges: [number, number][] = [];
    for (const spec of specs) {
      spec.regex.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = spec.regex.exec(line.text)) !== null) {
        const text = m[0];
        if (!text) {
          spec.regex.lastIndex += 1;
          continue;
        }
        const start = m.index;
        const end = start + text.length;
        if (spec.validate && !spec.validate(text)) continue;

        // Avoid duplicating an already-claimed overlapping range (e.g., card matched as phone)
        const overlaps = claimedRanges.some(([s, e]) => start < e && end > s);
        if (overlaps) continue;

        const rect = rectForSlice(line.boxes, start, end);
        if (!rect) continue;

        claimedRanges.push([start, end]);
        seq += 1;
        matches.push({
          id: `pii-p${pageNumber}-${seq}`,
          page: pageNumber,
          kind: spec.kind,
          text,
          masked: maskSensitiveValue(text, spec.kind),
          rect,
        });
      }
    }
  }

  return matches;
}

/** Scans every page of an already-opened PDF.js document. */
export async function detectMatchesInDocument(
  doc: PdfJsDocumentLike,
  options: {
    kinds?: PiiKind[];
    customPatterns?: (string | RegExp)[];
    pdfjs?: PdfJsLike;
  } = {},
): Promise<PiiMatch[]> {
  const all: PiiMatch[] = [];
  for (let p = 1; p <= doc.numPages; p += 1) {
    const page = await doc.getPage(p);
    const pageMatches = await detectMatchesOnPage(page, p, options);
    all.push(...pageMatches);
  }
  return all;
}
