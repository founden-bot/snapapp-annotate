"use client";

import * as React from "react";
import { Annotator } from "snapapp-annotate/react";
import type {
  AnnotateResult,
  AnnotationState,
  ImageSource,
  RedactStyle,
  Tool,
} from "snapapp-annotate";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface ImageEditorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  image: ImageSource | null;
  title?: string;
  description?: string;
  tools?: Tool[];
  tool?: Tool;
  redactStyle?: RedactStyle;
  cropRatio?: string;
  state?: AnnotationState | null;
  theme?: "light" | "dark" | "auto";
  licenseKey?: string;
  onSave: (result: AnnotateResult) => unknown;
  onError?: (error: Error) => void;
}

/**
 * Controlled shadcn/ui Dialog wrapping SnapApp Annotate for modal image editing,
 * cropping, numbered steps, and irreversible Safe Redact before upload.
 */
export function ImageEditorDialog({
  open,
  onOpenChange,
  image,
  title = "Annotate image",
  description = "Add arrows, numbered steps, crop, or permanently redact sensitive details before saving.",
  tools,
  tool,
  redactStyle = "solid",
  cropRatio,
  state,
  theme = "auto",
  licenseKey,
  onSave,
  onError,
}: ImageEditorDialogProps) {
  const resolvedKey = licenseKey;

  const handleSave = React.useCallback(
    async (result: AnnotateResult) => {
      await onSave(result);
      onOpenChange(false);
    },
    [onSave, onOpenChange],
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[85vh] max-h-[820px] max-w-5xl flex-col gap-3 p-4 sm:p-5">
        <DialogHeader className="shrink-0">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-hidden rounded-lg border border-border bg-card">
          {open && image ? (
            <Annotator
              image={image}
              tools={tools}
              tool={tool}
              redactStyle={redactStyle}
              cropRatio={cropRatio}
              state={state}
              theme={theme}
              licenseKey={resolvedKey}
              cancelButton
              style={{ height: "100%", width: "100%" }}
              onSave={handleSave}
              onCancel={() => onOpenChange(false)}
              onError={onError}
            />
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
