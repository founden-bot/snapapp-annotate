"use client";

import * as React from "react";
import { Annotator } from "snapapp-annotate/react";
import type {
  AnnotateResult,
  AnnotationState,
  AnnotatorOptions,
  ImageSource,
  RedactStyle,
  Tool,
} from "snapapp-annotate";

export interface ImageEditorProps {
  /** Image to edit: File, Blob, URL, data URL, or HTMLImageElement. */
  image?: ImageSource | null;
  /** Tools shown in the toolbar, in order. */
  tools?: Tool[];
  /** Active tool when the editor opens. */
  tool?: Tool;
  /** Initial pixel-destroying redaction style ("solid", "mosaic", or "blur"). */
  redactStyle?: RedactStyle;
  /** Optional locked crop aspect ratio (for example "1:1" or "16:9"). */
  cropRatio?: string;
  /** Previously saved AnnotationState JSON for non-destructive re-editing. */
  state?: AnnotationState | null;
  /** Light, dark, or automatic theme matching. Defaults to "auto". */
  theme?: "light" | "dark" | "auto";
  /** Optional SnapApp Annotate license key to remove the corner mark (falls back to NEXT_PUBLIC_SNAPAPP_LICENSE_KEY). */
  licenseKey?: string;
  /** Show the Cancel button in the toolbar. Defaults to false for inline editors. */
  cancelButton?: boolean;
  /** Additional SnapApp Annotate options. */
  options?: Omit<
    AnnotatorOptions,
    "tools" | "tool" | "redactStyle" | "cropRatio" | "state" | "theme" | "licenseKey" | "cancelButton" | "onSave" | "onCancel" | "onChange" | "onError"
  >;
  /** Height of the editor container in CSS pixels or string. Defaults to 560. */
  height?: number | string;
  className?: string;
  /** Called when the user clicks Done with the exported image blob and JSON state. */
  onSave?: (result: AnnotateResult) => unknown;
  /** Called when the user clicks Cancel. */
  onCancel?: () => void;
  /** Called whenever shapes or crop change. */
  onChange?: (state: AnnotationState) => void;
  /** Called if loading or saving the image fails. */
  onError?: (error: Error) => void;
}

/**
 * Local-first screenshot and image annotation editor powered by SnapApp Annotate.
 * Free in any app with a small corner mark; remove the mark with a one-time offline key:
 * https://snapapp.im/annotate/shadcn#license
 */
export function ImageEditor({
  image,
  tools,
  tool,
  redactStyle = "solid",
  cropRatio,
  state,
  theme = "auto",
  licenseKey,
  cancelButton = false,
  options,
  height = 560,
  className,
  onSave,
  onCancel,
  onChange,
  onError,
}: ImageEditorProps) {
  const resolvedKey = licenseKey;

  return (
    <div
      className={
        className
          ? `overflow-hidden rounded-xl border border-border bg-card shadow-xs ${className}`
          : "overflow-hidden rounded-xl border border-border bg-card shadow-xs"
      }
      style={{ height: typeof height === "number" ? `${height}px` : height }}
    >
      <Annotator
        image={image}
        tools={tools}
        tool={tool}
        redactStyle={redactStyle}
        cropRatio={cropRatio}
        state={state}
        theme={theme}
        licenseKey={resolvedKey}
        cancelButton={cancelButton}
        {...options}
        style={{ height: "100%", width: "100%" }}
        onSave={onSave}
        onCancel={onCancel}
        onChange={onChange}
        onError={onError}
      />
    </div>
  );
}
