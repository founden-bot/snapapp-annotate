/**
 * Drop-in HTML form field enhancer for pdf-redaction-editor.
 *
 * Works with zero JavaScript build step on plain HTML, Django, Rails, Laravel Blade, PHP, HTMX,
 * Turbo, FastAPI, Express, and Go templates:
 *
 *   <script src="https://cdn.jsdelivr.net/npm/pdf-redaction-editor@1/dist/field.min.js" defer></script>
 *   <input type="file" name="statement" accept="application/pdf" data-pdf-redaction>
 *
 * - Immediately clears the unredacted file until redaction finishes so raw PDFs are never uploaded.
 * - Replaces input.files via DataTransfer with the verified 0-leak flattened PDF on Export.
 * - Restores prior clean file (or empty input) if the user cancels.
 */
import { redactPdf } from "./editor";
import type { PdfJsLike, PdfRedactionResult, PdfRedactorOptions } from "./types";

export interface PdfRedactionFieldConfig {
  pdfjsSrc?: string;
  workerSrc?: string;
  options?: Omit<PdfRedactorOptions, "pdfjs" | "onSave" | "onCancel">;
}

const DEFAULT_PDFJS_CDN = "https://cdn.jsdelivr.net/npm/pdfjs-dist@5.4.149/build/pdf.min.mjs";
const DEFAULT_WORKER_CDN = "https://cdn.jsdelivr.net/npm/pdfjs-dist@5.4.149/build/pdf.worker.min.mjs";

const bound = new WeakSet<HTMLInputElement>();
const pdfjsCache = new Map<string, Promise<PdfJsLike>>();

function loadPdfJs(src: string): Promise<PdfJsLike> {
  let cached = pdfjsCache.get(src);
  if (!cached) {
    cached = import(/* @vite-ignore */ src) as Promise<PdfJsLike>;
    pdfjsCache.set(src, cached);
  }
  return cached;
}

function setInputFile(input: HTMLInputElement, file: File | null): void {
  const dt = new DataTransfer();
  if (file) dt.items.add(file);
  input.files = dt.files;
}

function parseJsonAttr(raw: string | null): Record<string, unknown> {
  if (!raw) return {};
  const trimmed = raw.trim();
  if (!trimmed || trimmed === "true" || trimmed === "1") return {};
  try {
    const parsed = JSON.parse(trimmed);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function readScriptDefaults(): PdfRedactionFieldConfig {
  if (typeof document === "undefined") return {};
  const script =
    (document.currentScript as HTMLScriptElement | null) ||
    document.querySelector<HTMLScriptElement>('script[src*="pdf-redaction-editor"][data-options], script[src*="field.js"][data-options], script[src*="field.min.js"][data-options]');
  if (!script) return {};
  const parsed = parseJsonAttr(script.getAttribute("data-options"));
  const { pdfjsSrc, workerSrc, options, ...rest } = parsed as PdfRedactionFieldConfig & Record<string, unknown>;
  return {
    pdfjsSrc: typeof pdfjsSrc === "string" ? pdfjsSrc : undefined,
    workerSrc: typeof workerSrc === "string" ? workerSrc : undefined,
    options: {
      ...(rest as Omit<PdfRedactorOptions, "pdfjs" | "onSave" | "onCancel">),
      ...(options && typeof options === "object" ? options : {}),
    },
  };
}

function mergeConfig(
  defaults: PdfRedactionFieldConfig,
  inputAttr: Record<string, unknown>,
): { pdfjsSrc: string; workerSrc: string; options: Omit<PdfRedactorOptions, "pdfjs" | "onSave" | "onCancel"> } {
  const nested =
    inputAttr.options && typeof inputAttr.options === "object"
      ? (inputAttr.options as Omit<PdfRedactorOptions, "pdfjs" | "onSave" | "onCancel">)
      : {};
  const { pdfjsSrc: attrPdfjs, workerSrc: attrWorker, options: _omit, ...flatOpts } = inputAttr;
  const mergedOptions: Omit<PdfRedactorOptions, "pdfjs" | "onSave" | "onCancel"> = {
    autoDetectPii: true,
    dpi: 150,
    ...(defaults.options || {}),
    ...(flatOpts as Omit<PdfRedactorOptions, "pdfjs" | "onSave" | "onCancel">),
    ...nested,
  };
  const pdfjsSrc =
    (typeof attrPdfjs === "string" && attrPdfjs) ||
    (typeof defaults.pdfjsSrc === "string" && defaults.pdfjsSrc) ||
    DEFAULT_PDFJS_CDN;
  const workerSrc =
    (typeof attrWorker === "string" && attrWorker) ||
    (typeof mergedOptions.workerSrc === "string" && mergedOptions.workerSrc) ||
    (typeof defaults.workerSrc === "string" && defaults.workerSrc) ||
    DEFAULT_WORKER_CDN;
  return { pdfjsSrc, workerSrc, options: { ...mergedOptions, workerSrc } };
}

function enhanceInput(input: HTMLInputElement, defaults: PdfRedactionFieldConfig): void {
  if (bound.has(input)) return;
  bound.add(input);

  const attrObj = parseJsonAttr(input.getAttribute("data-pdf-redaction"));
  const cfg = mergeConfig(defaults, attrObj);

  let acceptedFile: File | null = null;
  let internalChange = false;

  const statusBar = document.createElement("div");
  statusBar.setAttribute("data-pdf-redaction-status", "true");
  statusBar.style.cssText =
    "display:none;align-items:center;flex-wrap:wrap;gap:8px;margin-top:8px;padding:8px 12px;border-radius:10px;border:1px solid #e2e8f0;background:#f8fafc;color:#0f172a;font-size:13px;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;";
  const statusText = document.createElement("span");
  const reviewBtn = document.createElement("button");
  reviewBtn.type = "button";
  reviewBtn.textContent = "Edit again";
  reviewBtn.style.cssText =
    "padding:4px 10px;border-radius:8px;border:1px solid #cbd5e1;background:#ffffff;color:#0f172a;font-size:12px;font-weight:500;cursor:pointer;";
  const clearBtn = document.createElement("button");
  clearBtn.type = "button";
  clearBtn.textContent = "Remove";
  clearBtn.style.cssText =
    "padding:4px 10px;border-radius:8px;border:1px solid #fecaca;background:#fef2f2;color:#b91c1c;font-size:12px;font-weight:500;cursor:pointer;";
  statusBar.append(statusText, reviewBtn, clearBtn);
  input.insertAdjacentElement("afterend", statusBar);

  async function openForFile(file: File): Promise<void> {
    try {
      const pdfjs = await loadPdfJs(cfg.pdfjsSrc);
      const result: PdfRedactionResult | null = await redactPdf(file, {
        ...cfg.options,
        pdfjs,
        workerSrc: cfg.workerSrc,
      });

      internalChange = true;
      if (result) {
        acceptedFile = result.file;
        setInputFile(input, result.file);
        statusText.textContent = `Redacted (${result.pageCount} page${result.pageCount === 1 ? "" : "s"}, ${result.redactionCount} redaction${result.redactionCount === 1 ? "" : "s"}, ${result.verification.clean ? "verified 0 leaks" : "flattened"})`;
        statusBar.style.display = "flex";
        input.dispatchEvent(new CustomEvent("pdf-redaction:saved", { detail: result, bubbles: true }));
      } else {
        setInputFile(input, acceptedFile);
        if (!acceptedFile) statusBar.style.display = "none";
        input.dispatchEvent(new CustomEvent("pdf-redaction:cancelled", { bubbles: true }));
      }
      input.dispatchEvent(new Event("change", { bubbles: true }));
    } catch (err) {
      internalChange = true;
      setInputFile(input, acceptedFile);
      statusText.textContent = err instanceof Error ? `Redaction failed: ${err.message}` : "Could not open PDF.";
      statusBar.style.display = "flex";
    } finally {
      internalChange = false;
    }
  }

  reviewBtn.addEventListener("click", () => {
    if (acceptedFile) void openForFile(acceptedFile);
  });

  clearBtn.addEventListener("click", () => {
    acceptedFile = null;
    internalChange = true;
    setInputFile(input, null);
    statusBar.style.display = "none";
    input.dispatchEvent(new Event("change", { bubbles: true }));
    internalChange = false;
  });

  input.addEventListener("change", () => {
    if (internalChange) return;
    const chosen = input.files?.[0];
    if (!chosen) {
      acceptedFile = null;
      statusBar.style.display = "none";
      return;
    }
    internalChange = true;
    setInputFile(input, acceptedFile);
    internalChange = false;
    void openForFile(chosen);
  });
}

/** Binds all `<input type="file" data-pdf-redaction>` elements inside `root`. */
export function bindPdfRedactionFields(
  root: ParentNode = document,
  defaults: PdfRedactionFieldConfig = {},
): void {
  const inputs = root.querySelectorAll<HTMLInputElement>('input[type="file"][data-pdf-redaction]');
  inputs.forEach((input) => enhanceInput(input, defaults));
}

if (typeof document !== "undefined") {
  const scriptDefaults = readScriptDefaults();
  const scan = () => bindPdfRedactionFields(document, scriptDefaults);
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", scan);
  } else {
    scan();
  }
  document.addEventListener("turbo:load", scan);
  document.addEventListener("turbo:frame-load", scan);
  document.addEventListener("htmx:afterSwap", scan);
  const observer = new MutationObserver(scan);
  if (document.documentElement) {
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }
}
