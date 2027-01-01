"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { createPdfRedactor, redactPdf } from "./index.js";
import type { PdfRedactionResult, PdfRedactorInstance, PdfRedactorOptions, PdfSource } from "./types";

export interface PdfRedactionEditorProps extends PdfRedactorOptions {
  source: PdfSource;
  className?: string;
  style?: CSSProperties;
  editorRef?: { current: PdfRedactorInstance | null };
}

/** Inline React component wrapping pdf-redaction-editor. */
export function PdfRedactionEditor({
  source,
  className,
  style,
  editorRef,
  ...options
}: PdfRedactionEditorProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const instance = createPdfRedactor(host, source, optionsRef.current);
    if (editorRef) editorRef.current = instance;
    return () => {
      instance.destroy();
      if (editorRef) editorRef.current = null;
    };
  }, [source, options.licenseKey, options.workerSrc, editorRef]);

  return <div ref={hostRef} className={className} style={{ height: 640, ...style }} />;
}

export interface PdfRedactionDialogProps extends Omit<PdfRedactorOptions, "onCancel"> {
  open: boolean;
  source: PdfSource | null;
  onClose: () => void;
}

/** Controlled modal React dialog for PDF redaction. */
export function PdfRedactionDialog({ open, source, onClose, onSave, ...options }: PdfRedactionDialogProps) {
  if (!open || !source) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 99999,
        background: "rgba(15, 23, 42, 0.65)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
    >
      <div style={{ width: "min(1120px, 100%)", height: "min(92vh, 880px)" }}>
        <PdfRedactionEditor
          {...options}
          source={source}
          style={{ height: "100%" }}
          onSave={async (res) => {
            await onSave?.(res);
            onClose();
          }}
          onCancel={onClose}
        />
      </div>
    </div>
  );
}

/** React hook that opens a modal PDF redaction dialog on demand and resolves with the clean PDF. */
export function usePdfRedaction(defaults: Omit<PdfRedactorOptions, "onSave" | "onCancel"> = {}) {
  const [busy, setBusy] = useState(false);
  const defaultsRef = useRef(defaults);
  defaultsRef.current = defaults;

  const redact = useCallback(
    async (
      source: PdfSource,
      overrides: Omit<PdfRedactorOptions, "onSave" | "onCancel"> = {},
    ): Promise<PdfRedactionResult | null> => {
      setBusy(true);
      try {
        return await redactPdf(source, { ...defaultsRef.current, ...overrides });
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  return { redact, busy };
}
