"use client";

import * as React from "react";
import { Download, RotateCcw, ShieldCheck, Upload } from "lucide-react";
import { Annotator } from "snapapp-annotate/react";
import type { AnnotateResult, RedactStyle } from "snapapp-annotate";
import { Button } from "@/components/ui/button";

export interface SafeRedactDropzoneProps {
  /** Initial pixel-destroying redaction style ("solid", "mosaic", or "blur"). */
  redactStyle?: RedactStyle;
  /** Called with the permanently redacted image blob and state when the user clicks Done. */
  onRedacted?: (result: AnnotateResult) => unknown;
  /** Optional SnapApp Annotate license key (defaults to NEXT_PUBLIC_SNAPAPP_LICENSE_KEY). */
  licenseKey?: string;
  /** Height of the inline editor once an image is loaded. Defaults to 540. */
  height?: number;
  className?: string;
}

/**
 * Drop or paste a screenshot to irreversibly redact PII (emails, API keys, card numbers)
 * locally in the browser before uploading or downloading. Original pixels are painted over
 * in the exported PNG so nothing under the redaction can be recovered.
 */
export function SafeRedactDropzone({
  redactStyle = "mosaic",
  onRedacted,
  licenseKey,
  height = 540,
  className,
}: SafeRedactDropzoneProps) {
  const [sourceFile, setSourceFile] = React.useState<File | null>(null);
  const [exportedUrl, setExportedUrl] = React.useState<string | null>(null);
  const [dragging, setDragging] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement | null>(null);

  const resolvedKey = licenseKey;

  React.useEffect(() => {
    return () => {
      if (exportedUrl) URL.revokeObjectURL(exportedUrl);
    };
  }, [exportedUrl]);

  const loadFile = React.useCallback((file: File | null | undefined) => {
    if (!file || !file.type.startsWith("image/")) return;
    setExportedUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setSourceFile(file);
  }, []);

  const handlePaste = React.useCallback(
    (event: React.ClipboardEvent<HTMLDivElement>) => {
      const items = event.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i += 1) {
        if (items[i]?.type.startsWith("image/")) {
          loadFile(items[i]?.getAsFile());
          break;
        }
      }
    },
    [loadFile],
  );

  const handleSave = React.useCallback(
    async (result: AnnotateResult) => {
      if (onRedacted) await onRedacted(result);
      const nextUrl = URL.createObjectURL(result.blob);
      setExportedUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
    },
    [onRedacted],
  );

  const reset = React.useCallback(() => {
    setSourceFile(null);
    setExportedUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }, []);

  if (exportedUrl) {
    return (
      <div className={className ? `space-y-4 rounded-xl border border-border bg-card p-5 ${className}` : "space-y-4 rounded-xl border border-border bg-card p-5"}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-medium text-foreground">
            <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
            <span>Pixels permanently replaced locally</span>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={reset}>
              <RotateCcw className="mr-1.5 size-3.5" aria-hidden="true" />
              Redact another
            </Button>
            <Button asChild size="sm">
              <a href={exportedUrl} download="redacted-screenshot.png">
                <Download className="mr-1.5 size-3.5" aria-hidden="true" />
                Download safe PNG
              </a>
            </Button>
          </div>
        </div>
        <img
          src={exportedUrl}
          alt="Redacted screenshot preview"
          className="max-h-[480px] w-full rounded-lg border border-border object-contain"
        />
      </div>
    );
  }

  if (sourceFile) {
    return (
      <div className={className ? `space-y-2 ${className}` : "space-y-2"}>
        <div className="overflow-hidden rounded-xl border border-border bg-card" style={{ height }}>
          <Annotator
            image={sourceFile}
            tool="redact"
            tools={["redact", "arrow", "box", "step", "text", "crop"]}
            redactStyle={redactStyle}
            licenseKey={resolvedKey}
            cancelButton
            style={{ height: "100%", width: "100%" }}
            onSave={handleSave}
            onCancel={reset}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      tabIndex={0}
      onPaste={handlePaste}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        loadFile(e.dataTransfer.files?.[0]);
      }}
      className={[
        "flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-10 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        dragging ? "border-primary bg-muted/60" : "border-border bg-card",
        className ?? "",
      ].join(" ")}
    >
      <div className="flex size-11 items-center justify-center rounded-full bg-muted text-foreground">
        <ShieldCheck className="size-5" aria-hidden="true" />
      </div>
      <div className="space-y-1">
        <p className="text-sm font-medium text-foreground">
          Drop, paste, or upload a screenshot to redact locally
        </p>
        <p className="text-xs text-muted-foreground">
          Zero uploads. Pixels under redactions are permanently replaced before export.
        </p>
      </div>
      <Button type="button" variant="outline" size="sm" onClick={() => inputRef.current?.click()}>
        <Upload className="mr-1.5 size-3.5" aria-hidden="true" />
        Choose image
      </Button>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => loadFile(e.target.files?.[0])}
      />
    </div>
  );
}
