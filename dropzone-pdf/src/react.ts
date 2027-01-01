/**
 * React hook for `react-dropzone` (and any file input): wraps `onDrop` to manage
 * sequential or on-demand permanent PDF redaction with pdf-redaction-editor,
 * removing cancelled PDFs when `openOnDrop` is enabled so unredacted files never leave the browser.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { redactPdf, type PdfRedactionResult, type PdfRedactorOptions, type PdfVerificationReport } from "pdf-redaction-editor";

export type { PdfRedactionResult, PdfRedactorOptions, PdfVerificationReport } from "pdf-redaction-editor";
export type PdfRedactionEditorOptions = Omit<PdfRedactorOptions, "onSave" | "onCancel">;

export interface DropzonePdfItem {
  /** Stable identifier for this queued file. */
  id: string;
  /** The latest File (verified clean flattened PDF once redacted, otherwise originally dropped File). */
  file: File;
  /** True after the user has permanently redacted and exported this PDF. */
  redacted: boolean;
  /** True when the file is a PDF handled by pdf-redaction-editor. */
  isPdf: boolean;
  /** Post-export leak verification report once redacted. */
  verification: PdfVerificationReport | null;
  /** Number of redactions applied on export. */
  redactionCount: number;
}

export interface UseDropzonePdfRedactionOptions {
  /** Options forwarded to pdf-redaction-editor (workerSrc, pdfjs, autoDetectPii, dpi, piiKinds, licenseKey, etc.). */
  editor?: PdfRedactionEditorOptions;
  /** Open the PDF redaction editor automatically as soon as PDFs are dropped. Default: false. */
  openOnDrop?: boolean;
  /** When `openOnDrop` is true, remove a PDF if the user clicks Cancel. Default: true. */
  removeOnCancel?: boolean;
  /** Initial files to pre-populate the queue. */
  initialFiles?: File[];
  /** Called whenever the file list changes (add, redact, remove, clear). */
  onChange?: (files: File[]) => void;
  /** Called after a PDF is permanently flattened and verified clean. */
  onRedacted?: (redacted: File, result: PdfRedactionResult) => void;
  /** Called if redaction fails. Default: console.error. */
  onError?: (error: Error) => void;
}

export interface UseDropzonePdfRedactionResult {
  items: DropzonePdfItem[];
  /** Pass straight to `useDropzone({ onDrop })`. */
  onDrop: (acceptedFiles: File[]) => void;
  /** Opens pdf-redaction-editor for the item with the given `id`. */
  redact: (id: string) => Promise<File | null>;
  /** Removes one item from the queue. */
  remove: (id: string) => void;
  /** Clears all items from the queue. */
  clear: () => void;
}

const isPdfFile = (file: File): boolean => {
  const type = (file.type || "").toLowerCase();
  return type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
};

let seq = 0;
const makeItem = (file: File): DropzonePdfItem => ({
  id: `dzpdf-${++seq}`,
  file,
  redacted: false,
  isPdf: isPdfFile(file),
  verification: null,
  redactionCount: 0,
});

export function useDropzonePdfRedaction(options: UseDropzonePdfRedactionOptions = {}): UseDropzonePdfRedactionResult {
  const optsRef = useRef(options);
  optsRef.current = options;

  const [items, setItems] = useState<DropzonePdfItem[]>(() => (options.initialFiles ?? []).map(makeItem));
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const queueRef = useRef<Promise<void>>(Promise.resolve());
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const commit = useCallback((updater: (prev: DropzonePdfItem[]) => DropzonePdfItem[]) => {
    setItems((prev) => {
      const next = updater(prev);
      itemsRef.current = next;
      optsRef.current.onChange?.(next.map((item) => item.file));
      return next;
    });
  }, []);

  const remove = useCallback(
    (id: string) => {
      commit((prev) => prev.filter((item) => item.id !== id));
    },
    [commit],
  );

  const clear = useCallback(() => {
    commit(() => []);
  }, [commit]);

  const runRedact = useCallback(
    async (id: string, fromAutoOpen: boolean): Promise<File | null> => {
      if (!aliveRef.current) return null;
      const current = itemsRef.current.find((item) => item.id === id);
      if (!current || !current.isPdf) return null;

      const opts = optsRef.current;
      const own = opts.editor ?? {};
      let result: PdfRedactionResult | null = null;
      try {
        result = await redactPdf(current.file, {
          autoDetectPii: true,
          dpi: 150,
          fileName: current.file.name || "document.pdf",
          ...own,
        });
      } catch (error) {
        if (opts.onError) opts.onError(error as Error);
        else console.error("dropzone-pdf-redaction:", error);
        return null;
      }

      if (!aliveRef.current || !itemsRef.current.some((item) => item.id === id)) return null;
      if (!result) {
        if (fromAutoOpen && opts.removeOnCancel !== false) {
          remove(id);
        }
        return null;
      }

      commit((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                file: result!.file,
                redacted: true,
                verification: result!.verification,
                redactionCount: result!.redactionCount,
              }
            : item,
        ),
      );
      opts.onRedacted?.(result.file, result);
      return result.file;
    },
    [commit, remove],
  );

  const redact = useCallback(
    (id: string): Promise<File | null> => {
      let out: File | null = null;
      queueRef.current = queueRef.current.then(async () => {
        out = await runRedact(id, false);
      });
      return queueRef.current.then(() => out);
    },
    [runRedact],
  );

  const onDrop = useCallback(
    (acceptedFiles: File[]) => {
      const added = acceptedFiles.map(makeItem);
      if (!added.length) return;
      commit((prev) => [...prev, ...added]);
      if (optsRef.current.openOnDrop) {
        for (const item of added) {
          if (!item.isPdf) continue;
          queueRef.current = queueRef.current.then(async () => {
            await runRedact(item.id, true);
          });
        }
      }
    },
    [commit, runRedact],
  );

  return { items, onDrop, redact, remove, clear };
}

export default useDropzonePdfRedaction;
