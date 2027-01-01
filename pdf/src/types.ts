/** Public types for pdf-redaction-editor. Zero runtime dependencies. */

export type PdfSource = File | Blob | ArrayBuffer | Uint8Array | string;

export type PiiKind = "email" | "ssn" | "card" | "phone" | "iban" | "custom";

export type RedactionStyle = "solid-black" | "solid-white" | "mosaic";

export type EditorTool =
  | "redact-black"
  | "redact-white"
  | "mosaic"
  | "box"
  | "arrow"
  | "highlight"
  | "text"
  | "select";

/** Coordinates normalized to 0..1 relative to a page's rendered width and height. */
export interface NormalizedRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface RedactMark {
  id: string;
  kind: "redact";
  page: number;
  style: RedactionStyle;
  rect: NormalizedRect;
  /** Optional text matched when created from PII or search detection (used for post-export leak verification). */
  matchedText?: string;
  piiKind?: PiiKind;
}

export interface BoxMark {
  id: string;
  kind: "box";
  page: number;
  rect: NormalizedRect;
  color: string;
  strokeWidth?: number;
}

export interface HighlightMark {
  id: string;
  kind: "highlight";
  page: number;
  rect: NormalizedRect;
  color: string;
}

export interface ArrowMark {
  id: string;
  kind: "arrow";
  page: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  strokeWidth?: number;
}

export interface TextMark {
  id: string;
  kind: "text";
  page: number;
  x: number;
  y: number;
  text: string;
  color: string;
  fontSize?: number;
}

export type PdfMark = RedactMark | BoxMark | HighlightMark | ArrowMark | TextMark;

export interface PiiMatch {
  id: string;
  page: number;
  kind: PiiKind;
  text: string;
  masked: string;
  rect: NormalizedRect;
}

export interface PdfVerificationReport {
  clean: boolean;
  pageCount: number;
  textStreamsFound: number;
  fontObjectsFound: number;
  annotationsFound: number;
  metadataFieldsFound: string[];
  xmpFound: boolean;
  javascriptFound: boolean;
  forbiddenMatchesFound: string[];
}

export interface PdfRedactionResult {
  blob: Blob;
  file: File;
  bytes: Uint8Array;
  pageCount: number;
  redactionCount: number;
  annotationCount: number;
  dpi: number;
  verification: PdfVerificationReport;
}

export interface PdfJsLike {
  GlobalWorkerOptions?: { workerSrc: string };
  Util?: {
    transform(m1: number[], m2: number[]): number[];
  };
  getDocument(params: { data: Uint8Array } | string): { promise: Promise<PdfJsDocumentLike> };
}

export interface PdfJsDocumentLike {
  numPages: number;
  getPage(pageNumber: number): Promise<PdfJsPageLike>;
  destroy?: () => Promise<void> | void;
}

export interface PdfJsViewportLike {
  width: number;
  height: number;
  transform: number[];
}

export interface PdfJsTextItemLike {
  str?: string;
  transform?: number[];
  width?: number;
  height?: number;
  hasEOL?: boolean;
}

export interface PdfJsPageLike {
  getViewport(params: { scale: number }): PdfJsViewportLike;
  render(params: {
    canvasContext: CanvasRenderingContext2D;
    viewport: PdfJsViewportLike;
    canvas?: HTMLCanvasElement;
  }): { promise: Promise<void> };
  getTextContent(): Promise<{ items: PdfJsTextItemLike[] }>;
}

export interface DetectPiiOptions {
  pdfjs?: PdfJsLike;
  workerSrc?: string;
  kinds?: PiiKind[];
  customPatterns?: (string | RegExp)[];
}

export interface HeadlessRedactOptions {
  pdfjs?: PdfJsLike;
  workerSrc?: string;
  dpi?: number;
  quality?: number;
  fileName?: string;
  forbiddenStrings?: string[];
  /** Optional page range limit (1-indexed inclusive). Defaults to all pages. */
  maxPages?: number;
  onProgress?: (page: number, totalPages: number) => void;
}

export interface PdfRedactorOptions {
  /** Optional SnapApp Annotate SA1.* license key to remove the editor's SnapApp mark. */
  licenseKey?: string | null;
  /** Optional pre-loaded pdfjs-dist module. If omitted, dynamic import("pdfjs-dist") is used. */
  pdfjs?: PdfJsLike;
  /** Optional URL to pdf.worker.min.mjs (recommended for Next.js, Vite, and strict CSP apps). */
  workerSrc?: string;
  /** Output DPI for flattened PDF pages (default 150; 200 or 300 for print). */
  dpi?: number;
  /** JPEG quality 0.5..1.0 for flattened pages (default 0.9). */
  quality?: number;
  /** Output filename for result.file (default derived from source file or "redacted.pdf"). */
  fileName?: string;
  /** Optional initial tool (default "redact-black"). */
  initialTool?: EditorTool;
  /** Optional initial marks to preload onto pages. */
  initialMarks?: PdfMark[];
  /** Automatically scan for PII when the document loads (default false). */
  autoDetectPii?: boolean;
  /** Which PII categories to scan when Find PII is clicked (default all 5 built-in types). */
  piiKinds?: Exclude<PiiKind, "custom">[];
  /** Optional extra forbidden strings to verify are absent from the exported PDF. */
  forbiddenStrings?: string[];
  /** Optional custom button labels. */
  saveLabel?: string;
  cancelLabel?: string;
  /** Optional host export guard (e.g., page limit gate before export). Return false to pause export. */
  beforeExport?: (info: { pageCount: number; redactionCount: number; dpi: number }) => boolean | Promise<boolean>;
  onSave?: (result: PdfRedactionResult) => void | Promise<void>;
  onCancel?: () => void;
  onChange?: (marks: PdfMark[]) => void;
  onLoaded?: (info: { pageCount: number; piiMatches: PiiMatch[] }) => void;
  onError?: (error: Error) => void;
}

export interface PdfRedactorInstance {
  /** Permanently flatten, scrub metadata, verify 0 leaks, and return the clean PDF. */
  save(): Promise<PdfRedactionResult>;
  /** Trigger cancel callback and close if opened via modal. */
  cancel(): void;
  /** Run automatic PII detection across all pages and display matches in the bar. */
  detectPii(kinds?: Exclude<PiiKind, "custom">[]): Promise<PiiMatch[]>;
  /** Search all pages for a literal string or RegExp and return matching rects. */
  searchText(query: string | RegExp): Promise<PiiMatch[]>;
  /** Apply solid black redaction boxes over all supplied matches. */
  redactMatches(matches: PiiMatch[], style?: RedactionStyle): void;
  /** Navigate to a 1-indexed page number. */
  goToPage(page: number): Promise<void>;
  /** Get a snapshot of current marks. */
  getMarks(): PdfMark[];
  /** Add a mark programmatically. */
  addMark(mark: PdfMark): void;
  /** Undo the last mark edit. */
  undo(): void;
  /** Redo the last undone mark edit. */
  redo(): void;
  /** Change export DPI (150, 200, or 300). */
  setDpi(dpi: number): void;
  /** Destroy the editor and release PDF.js resources. */
  destroy(): void;
}
