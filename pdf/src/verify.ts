/**
 * Zero-dependency binary PDF redaction leak verifier.
 *
 * Inspects both raw PDF bytes and decompressed FlateDecode streams to verify that a redacted PDF
 * contains zero surviving text streams, zero font objects, zero annotations, zero metadata fields,
 * zero XMP packets, zero JavaScript, and zero occurrences of caller-supplied forbidden strings.
 */
import type { PdfVerificationReport } from "./types";

const METADATA_KEYS = ["/Author", "/Title", "/Creator", "/Producer", "/Subject", "/Keywords", "/CreationDate", "/ModDate"];
const latin1 = new TextDecoder("latin1");

async function tryInflate(compressed: Uint8Array): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === "undefined") return null;
  for (const format of ["deflate", "deflate-raw"] as const) {
    try {
      const ds = new DecompressionStream(format);
      const writer = ds.writable.getWriter();
      const copy = new Uint8Array(new ArrayBuffer(compressed.byteLength));
      copy.set(compressed);
      void writer.write(copy).then(() => writer.close()).catch(() => {});
      const out = await new Response(ds.readable).arrayBuffer();
      if (out.byteLength > 0) return new Uint8Array(out);
    } catch {
      // Try next stream wrapper
    }
  }
  return null;
}

/**
 * Inspects a PDF byte buffer and returns a structured leak verification report.
 */
export async function verifyRedactedPdf(
  bytes: Uint8Array | ArrayBuffer,
  forbiddenStrings: string[] = [],
): Promise<PdfVerificationReport> {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const rawText = latin1.decode(data);

  // Count pages cleanly
  const pageMatches = rawText.match(/\/Type\s*\/Page\b(?!s)/g);
  const pageCount = pageMatches ? pageMatches.length : 0;

  // Count font objects and annotation arrays/subtypes
  const fontMatches = rawText.match(/\/Type\s*\/Font\b/g);
  const fontObjectsFound = fontMatches ? fontMatches.length : 0;

  const annotMatches = rawText.match(/\/Annots\s*\[|\/Subtype\s*\/(?:Redact|Square|Highlight|FreeText|Ink|Line|Popup|Text)\b/g);
  const annotationsFound = annotMatches ? annotMatches.length : 0;

  // Check Info metadata keys
  const metadataFieldsFound: string[] = [];
  for (const key of METADATA_KEYS) {
    const escaped = key.replace("/", "\\/");
    if (new RegExp(`${escaped}\\s*(?:\\(|<[0-9a-fA-F])`).test(rawText)) {
      metadataFieldsFound.push(key.slice(1));
    }
  }

  const xmpFound = /<x:xmpmeta\b|\/Subtype\s*\/XML\b/i.test(rawText);
  const javascriptFound = /\/JavaScript\b|\/JS\s*(?:\(|<)/i.test(rawText);

  // Extract and inspect all non-image streams (including FlateDecode streams)
  const decodedTexts: string[] = [rawText];
  let textStreamsFound = 0;

  const streamRe = /<<([\s\S]{0,800}?)>>\s*stream\r?\n/g;
  let match: RegExpExecArray | null;
  while ((match = streamRe.exec(rawText)) !== null) {
    const dict = match[1];
    const isImage = /\/Subtype\s*\/Image\b/.test(dict) || /\/DCTDecode\b/.test(dict);
    if (isImage) continue;

    const start = match.index + match[0].length;
    const end = rawText.indexOf("endstream", start);
    if (end < 0) break;

    let streamText = rawText.slice(start, end);
    if (/\/FlateDecode\b/.test(dict)) {
      const slice = data.subarray(start, end);
      const inflated = await tryInflate(slice);
      if (inflated) {
        streamText = latin1.decode(inflated);
        decodedTexts.push(streamText);
      }
    }

    if (/\bBT\b[\s\S]*?(?:\bTj\b|\bTJ\b|\b'\b|\b"\b)[\s\S]*?\bET\b/.test(streamText)) {
      textStreamsFound += 1;
    }
  }

  // Also check raw text for uncompressed BT...Tj...ET operators outside stream regex edge cases
  if (textStreamsFound === 0 && /\bBT\b[\s\S]{0,4000}?(?:\bTj\b|\bTJ\b)[\s\S]{0,4000}?\bET\b/.test(rawText)) {
    textStreamsFound = 1;
  }

  // Check forbidden strings (case-insensitive, plus stripped-whitespace variant for split tokens)
  const haystack = decodedTexts.join("\n").toLowerCase();
  const haystackCompact = haystack.replace(/\s+/g, "");
  const forbiddenMatchesFound: string[] = [];
  const seen = new Set<string>();

  for (const rawForbidden of forbiddenStrings) {
    const cleaned = rawForbidden.trim();
    if (cleaned.length < 2) continue;
    const lower = cleaned.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);

    const compact = lower.replace(/\s+/g, "");
    if (haystack.includes(lower) || (compact.length >= 4 && haystackCompact.includes(compact))) {
      forbiddenMatchesFound.push(cleaned);
    }
  }

  const clean =
    textStreamsFound === 0 &&
    fontObjectsFound === 0 &&
    annotationsFound === 0 &&
    metadataFieldsFound.length === 0 &&
    !xmpFound &&
    !javascriptFound &&
    forbiddenMatchesFound.length === 0;

  return {
    clean,
    pageCount,
    textStreamsFound,
    fontObjectsFound,
    annotationsFound,
    metadataFieldsFound,
    xmpFound,
    javascriptFound,
    forbiddenMatchesFound,
  };
}
