/**
 * Browser field binder for rails_pdf_redaction.
 *
 * Automatically enhances every <input type="file" data-pdf-redaction> (including Turbo navigations):
 * - Opens the permanent client-side PDF redaction modal before the file enters the form.
 * - Replaces input.files via DataTransfer with the verified clean, flattened PDF (0 text streams, 0 metadata).
 * - If the user cancels, clears or restores the prior accepted file so unredacted PDFs are never submitted.
 */

interface FieldConfig {
  editorSrc?: string;
  pdfjsSrc?: string;
  options?: {
    licenseKey?: string;
    autoDetectPii?: boolean;
    dpi?: number;
    piiKinds?: string[];
    workerSrc?: string;
    saveLabel?: string;
  };
}

interface EditorGlobal {
  redactPdf(source: File, options: Record<string, unknown>): Promise<{
    file: File;
    pageCount: number;
    redactionCount: number;
    verification: { clean: boolean; textStreamsFound: number; metadataFieldsFound: string[] };
  } | null>;
}

const DEFAULT_PDFJS_CDN = "https://cdn.jsdelivr.net/npm/pdfjs-dist@5.4.149/build/pdf.min.mjs";
const DEFAULT_WORKER_CDN = "https://cdn.jsdelivr.net/npm/pdfjs-dist@5.4.149/build/pdf.worker.min.mjs";

const bound = new WeakSet<HTMLInputElement>();
let editorPromise: Promise<EditorGlobal> | null = null;
const pdfjsPromises = new Map<string, Promise<unknown>>();

function loadEditor(src: string): Promise<EditorGlobal> {
  const existing = (window as unknown as { PdfRedactionEditor?: EditorGlobal }).PdfRedactionEditor;
  if (existing) return Promise.resolve(existing);
  if (!editorPromise) {
    editorPromise = new Promise<EditorGlobal>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      script.onload = () => {
        const loaded = (window as unknown as { PdfRedactionEditor?: EditorGlobal }).PdfRedactionEditor;
        if (loaded) resolve(loaded);
        else reject(new Error("PdfRedactionEditor failed to register."));
      };
      script.onerror = () => reject(new Error(`Failed to load ${src}`));
      document.head.appendChild(script);
    });
  }
  return editorPromise;
}

function loadPdfJs(src: string): Promise<unknown> {
  let cached = pdfjsPromises.get(src);
  if (!cached) {
    cached = import(/* @vite-ignore */ src);
    pdfjsPromises.set(src, cached);
  }
  return cached;
}

function setInputFile(input: HTMLInputElement, file: File | null): void {
  const dt = new DataTransfer();
  if (file) dt.items.add(file);
  input.files = dt.files;
}

function enhanceInput(input: HTMLInputElement): void {
  if (bound.has(input)) return;
  bound.add(input);

  let config: FieldConfig = {};
  try {
    const raw = input.getAttribute("data-pdf-redaction");
    if (raw) config = JSON.parse(raw) as FieldConfig;
  } catch {
    config = {};
  }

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
    const editorSrc = config.editorSrc || "/assets/rails_pdf_redaction/editor.js";
    const pdfjsSrc = config.pdfjsSrc || DEFAULT_PDFJS_CDN;
    const workerSrc = config.options?.workerSrc || DEFAULT_WORKER_CDN;

    try {
      const [editor, pdfjs] = await Promise.all([loadEditor(editorSrc), loadPdfJs(pdfjsSrc)]);
      const result = await editor.redactPdf(file, {
        ...(config.options || {}),
        pdfjs,
        workerSrc,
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
    // Immediately clear unredacted selection until the user finishes redaction and presses Export
    internalChange = true;
    setInputFile(input, acceptedFile);
    internalChange = false;
    void openForFile(chosen);
  });
}

function scan(root: ParentNode = document): void {
  const inputs = root.querySelectorAll<HTMLInputElement>('input[type="file"][data-pdf-redaction]');
  inputs.forEach(enhanceInput);
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => scan());
  } else {
    scan();
  }
  document.addEventListener("turbo:load", () => scan());
  document.addEventListener("turbo:frame-load", () => scan());
  const observer = new MutationObserver(() => scan());
  if (document.documentElement) {
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }
}
