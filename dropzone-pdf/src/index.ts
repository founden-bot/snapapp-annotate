/**
 * Dropzone (v5 and v6) plugin: permanent client-side PDF redaction and automatic PII detection
 * before upload with pdf-redaction-editor. Provides both `attachPdfRedaction(dropzone, options)`
 * (per-item Redact button + transformFile upload replacement) and `createPdfTransformFile(options)`
 * (Dropzone's built-in transformFile hook).
 */
import { redactPdf, type PdfRedactionResult, type PdfRedactorOptions } from "pdf-redaction-editor";

export type { PdfRedactionResult, PdfRedactorOptions } from "pdf-redaction-editor";
export type PdfRedactionEditorOptions = Omit<PdfRedactorOptions, "onSave" | "onCancel">;

export interface DropzoneFileLike extends File {
  previewElement?: HTMLElement | null;
  status?: string;
  accepted?: boolean;
}

export interface DropzoneLike {
  options: {
    transformFile?: (file: DropzoneFileLike, done: (file: File | Blob) => void) => void;
    [key: string]: unknown;
  };
  files: DropzoneFileLike[];
  on(event: string, listener: (...args: unknown[]) => void): unknown;
  off?(event: string, listener: (...args: unknown[]) => void): unknown;
  emit?(event: string, ...args: unknown[]): unknown;
  removeFile(file: DropzoneFileLike): void;
}

export interface DropzonePdfRedactionOptions {
  /** Options forwarded to pdf-redaction-editor (workerSrc, pdfjs, autoDetectPii, dpi, piiKinds, licenseKey, etc.). */
  editor?: PdfRedactionEditorOptions;
  /** Open the PDF redaction editor automatically as soon as a PDF is added. Default: false. */
  openOnAdd?: boolean;
  /** Remove an auto-opened PDF if the user clicks Cancel so unredacted PDFs are never uploaded. Default: true. */
  removeOnCancel?: boolean;
  /** Accessible label for the Redact PDF button added to each PDF preview card. Default: "Redact PDF". */
  label?: string;
  /** Called after a PDF is permanently flattened and verified clean. */
  onRedacted?: (redacted: File, original: DropzoneFileLike, result: PdfRedactionResult) => void;
  /** Called if redaction fails. Default: console.error. */
  onError?: (error: Error, file: DropzoneFileLike) => void;
}

export interface PdfTransformFileOptions {
  /** Options forwarded to pdf-redaction-editor. */
  editor?: PdfRedactionEditorOptions;
  /** Called after a PDF is permanently flattened and verified clean. */
  onRedacted?: (redacted: File, original: DropzoneFileLike, result: PdfRedactionResult) => void;
  /** Called if the user cancels the editor. Default: removes the file from Dropzone so unredacted PDFs are not uploaded. */
  onCancel?: (file: DropzoneFileLike) => void;
  /** Called if redaction fails. Default: console.error. */
  onError?: (error: Error, file: DropzoneFileLike) => void;
}

export interface DropzonePdfRedactionController {
  /** Opens the permanent PDF redaction editor for a queued Dropzone PDF. Returns the clean File, or null if cancelled. */
  redact(file: DropzoneFileLike): Promise<File | null>;
  /** Returns the clean redacted File for a Dropzone item, or the original file if not redacted yet. */
  getRedactedFile(file: DropzoneFileLike): File;
  /** Removes listeners, injected buttons, and restores any prior transformFile callback. */
  destroy(): void;
}

const SHIELD_ICON =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="M9 12h6"/></svg>';

const isPdfFile = (file: Blob | File | null | undefined): boolean => {
  if (!file) return false;
  const type = (file.type || "").toLowerCase();
  if (type === "application/pdf") return true;
  if ("name" in file && typeof file.name === "string") {
    return file.name.toLowerCase().endsWith(".pdf");
  }
  return false;
};

/**
 * Returns a Dropzone `transformFile(file, done)` callback that opens pdf-redaction-editor
 * for every PDF right before Dropzone uploads it. Non-PDF files pass straight through.
 */
export function createPdfTransformFile(
  options: PdfTransformFileOptions = {},
): (this: DropzoneLike | void, file: DropzoneFileLike, done: (file: File | Blob) => void) => void {
  let queue: Promise<void> = Promise.resolve();
  return function transformFile(this: DropzoneLike | void, file: DropzoneFileLike, done: (file: File | Blob) => void): void {
    if (!isPdfFile(file)) {
      done(file);
      return;
    }
    const dz = this;
    queue = queue.then(async () => {
      const own = options.editor ?? {};
      try {
        const result = await redactPdf(file, {
          autoDetectPii: true,
          dpi: 150,
          fileName: file.name || "document.pdf",
          ...own,
        });
        if (!result) {
          if (options.onCancel) {
            options.onCancel(file);
          } else if (dz && typeof dz.removeFile === "function") {
            dz.removeFile(file);
          }
          return;
        }
        options.onRedacted?.(result.file, file, result);
        done(result.file);
      } catch (error) {
        if (options.onError) options.onError(error as Error, file);
        else console.error("dropzone-pdf-redaction:", error);
      }
    });
  };
}

/**
 * Attaches permanent PDF redaction to a Dropzone instance: adds a "Redact PDF" button to each
 * PDF preview card, optionally opens the editor on file add (removing cancelled files), and
 * guarantees Dropzone uploads the verified flattened PDF when the queue processes.
 */
export function attachPdfRedaction(
  dropzone: DropzoneLike,
  options: DropzonePdfRedactionOptions = {},
): DropzonePdfRedactionController {
  const redactedFiles = new WeakMap<DropzoneFileLike, File>();
  const buttons = new WeakMap<DropzoneFileLike, HTMLButtonElement>();
  let queue: Promise<void> = Promise.resolve();
  let destroyed = false;

  const label = options.label ?? "Redact PDF";

  const prevTransform = dropzone.options.transformFile;
  dropzone.options.transformFile = function wrappedTransform(file: DropzoneFileLike, done: (file: File | Blob) => void) {
    const clean = redactedFiles.get(file);
    const target = (clean ?? file) as DropzoneFileLike;
    if (prevTransform) {
      prevTransform.call(dropzone, target, done);
    } else {
      done(target);
    }
  };

  const runRedact = async (file: DropzoneFileLike, fromAutoOpen: boolean): Promise<File | null> => {
    if (destroyed || !isPdfFile(file)) return null;
    if (!dropzone.files.includes(file)) return null;

    const own = options.editor ?? {};
    const source: File = redactedFiles.get(file) ?? file;
    let result: PdfRedactionResult | null = null;
    try {
      result = await redactPdf(source, {
        autoDetectPii: true,
        dpi: 150,
        fileName: file.name || "document.pdf",
        ...own,
      });
    } catch (error) {
      if (options.onError) options.onError(error as Error, file);
      else console.error("dropzone-pdf-redaction:", error);
      return null;
    }

    if (destroyed || !dropzone.files.includes(file)) return null;
    if (!result) {
      if (fromAutoOpen && options.removeOnCancel !== false) {
        dropzone.removeFile(file);
      }
      return null;
    }

    redactedFiles.set(file, result.file);
    options.onRedacted?.(result.file, file, result);
    dropzone.emit?.("pdf-redacted", file, result);
    return result.file;
  };

  const redact = (file: DropzoneFileLike): Promise<File | null> => {
    let out: File | null = null;
    queue = queue.then(async () => {
      out = await runRedact(file, false);
    });
    return queue.then(() => out);
  };

  const addButton = (file: DropzoneFileLike) => {
    if (destroyed || !isPdfFile(file) || !file.previewElement || buttons.has(file)) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "dz-redact-pdf";
    btn.title = label;
    btn.setAttribute("aria-label", label);
    btn.innerHTML = SHIELD_ICON;
    btn.style.cssText =
      "position:absolute;top:6px;right:6px;z-index:30;display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border:none;border-radius:9999px;background:rgba(15,23,42,0.82);color:#fff;cursor:pointer;padding:0;";
    btn.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      void redact(file);
    });
    const host = file.previewElement;
    if (typeof getComputedStyle === "function" && getComputedStyle(host).position === "static") {
      host.style.position = "relative";
    }
    host.appendChild(btn);
    buttons.set(file, btn);
  };

  const onAdded = (raw: unknown) => {
    const file = raw as DropzoneFileLike;
    addButton(file);
    if (options.openOnAdd && isPdfFile(file)) {
      queue = queue.then(async () => {
        await runRedact(file, true);
      });
    }
  };

  const onRemoved = (raw: unknown) => {
    const file = raw as DropzoneFileLike;
    redactedFiles.delete(file);
    const btn = buttons.get(file);
    if (btn) {
      btn.remove();
      buttons.delete(file);
    }
  };

  dropzone.on("addedfile", onAdded);
  dropzone.on("removedfile", onRemoved);
  for (const existing of dropzone.files) addButton(existing);

  return {
    redact,
    getRedactedFile: (file) => redactedFiles.get(file) ?? file,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      dropzone.off?.("addedfile", onAdded);
      dropzone.off?.("removedfile", onRemoved);
      dropzone.options.transformFile = prevTransform;
      for (const file of dropzone.files) {
        const btn = buttons.get(file);
        if (btn) {
          btn.remove();
          buttons.delete(file);
        }
      }
    },
  };
}

export default attachPdfRedaction;
