"use client";

import * as React from "react";
import { Bug, Check, Loader2 } from "lucide-react";
import { annotateScreen } from "snapapp-annotate";
import type { AnnotateResult, RedactStyle, Tool } from "snapapp-annotate";
import { Button } from "@/components/ui/button";

export interface BugReportButtonProps {
  /** Optional API endpoint that accepts multipart/form-data (screenshot, state, url). */
  endpoint?: string;
  /** Called with the annotated screenshot blob and JSON state when the user clicks Done. */
  onReport?: (result: AnnotateResult) => unknown;
  /** Button label. Defaults to "Report a bug". */
  label?: string;
  /** Button variant passed to shadcn Button. */
  variant?: "default" | "outline" | "secondary" | "ghost";
  /** Tools shown in the bug-report editor. */
  tools?: Tool[];
  /** Redaction style for hiding emails, API keys, or customer PII. */
  redactStyle?: RedactStyle;
  /** Optional SnapApp Annotate license key (defaults to NEXT_PUBLIC_SNAPAPP_LICENSE_KEY). */
  licenseKey?: string;
  className?: string;
}

const DEFAULT_BUG_TOOLS: Tool[] = ["arrow", "box", "step", "text", "redact", "crop"];

/**
 * One-click self-hosted bug-report button: captures the user's current screen or tab
 * (or picks a photo on mobile), opens SnapApp Annotate for markup and Safe Redact,
 * and sends the resulting PNG to your callback or API endpoint. Zero third-party SaaS.
 */
export function BugReportButton({
  endpoint,
  onReport,
  label = "Report a bug",
  variant = "outline",
  tools = DEFAULT_BUG_TOOLS,
  redactStyle = "solid",
  licenseKey,
  className,
}: BugReportButtonProps) {
  const [status, setStatus] = React.useState<"idle" | "capturing" | "sent" | "error">("idle");
  const [errorMessage, setErrorMessage] = React.useState<string>("");

  const resolvedKey = licenseKey;

  const handleClick = React.useCallback(async () => {
    setStatus("capturing");
    setErrorMessage("");
    try {
      const result = await annotateScreen({
        tool: "arrow",
        tools,
        redactStyle,
        licenseKey: resolvedKey,
        onSave: async (saved) => {
          if (endpoint) {
            const form = new FormData();
            form.append("screenshot", saved.blob, "bug-report.png");
            form.append("state", JSON.stringify(saved.state));
            form.append("url", typeof window !== "undefined" ? window.location.href : "");
            const response = await fetch(endpoint, { method: "POST", body: form });
            if (!response.ok) {
              throw new Error(`Upload failed with status ${response.status}`);
            }
          }
          if (onReport) {
            await onReport(saved);
          }
        },
      });
      if (!result) {
        setStatus("idle");
        return;
      }
      setStatus("sent");
      window.setTimeout(() => setStatus("idle"), 2400);
    } catch (err) {
      setStatus("error");
      setErrorMessage(err instanceof Error ? err.message : "Could not capture screen.");
    }
  }, [endpoint, onReport, tools, redactStyle, resolvedKey]);

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <Button
        type="button"
        variant={variant}
        disabled={status === "capturing"}
        onClick={handleClick}
        className={className}
      >
        {status === "capturing" ? (
          <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
        ) : status === "sent" ? (
          <Check className="mr-2 size-4" aria-hidden="true" />
        ) : (
          <Bug className="mr-2 size-4" aria-hidden="true" />
        )}
        {status === "capturing" ? "Capturing..." : status === "sent" ? "Report sent" : label}
      </Button>
      {status === "error" && errorMessage ? (
        <p className="text-xs text-destructive" role="alert">
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}
