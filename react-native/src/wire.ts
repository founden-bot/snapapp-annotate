/** What the app and the editor's page say to each other. A picture travels as base64 in parts, so no single message is huge. */
import type { AnnotationState, Tool } from "snapapp-annotate";
import type { MarkupOptions } from "./types";

/** All the tools, the most used first: a phone shows about eight of them, the rest are a swipe away. */
export const TOOLS: Tool[] = ["select", "arrow", "text", "box", "step", "redact", "crop", "pen", "highlight", "ellipse", "line", "spotlight"];

/** Lines and letters one size larger than on a computer: a photo is about as wide as a thumb is long. */
export const SIZE = 3;

/** A multiple of 4, so every part can be decoded by itself. */
export const PART = 512 * 1024;

export type ToPage =
  | { t: "open"; id: number; type: string; parts: number; options: Omit<MarkupOptions, "look"> & { look?: MarkupOptions["look"] } }
  | { t: "part"; id: number; at: number; data: string }
  | { t: "saved"; error?: string }
  | { t: "do"; what: "done" | "undo" | "redo" | "clear" };

export type ToApp =
  | { t: "ready" }
  | { t: "opened"; id: number }
  | { t: "failed"; id: number; message: string; saving?: boolean }
  | { t: "change"; id: number; state: AnnotationState }
  | { t: "cancel"; id: number }
  | { t: "part"; id: number; at: number; data: string }
  | { t: "save"; id: number; type: string; width: number; height: number; state: AnnotationState; parts: number };

export const split = (text: string): string[] => {
  const parts: string[] = [];
  for (let at = 0; at < text.length; at += PART) parts.push(text.slice(at, at + PART));
  return parts;
};

/** The kind of picture, read from its first bytes: what a phone says of a file is often no more than "a file". */
export function kindOf(base64: string): string {
  if (base64.startsWith("/9j/")) return "image/jpeg";
  if (base64.startsWith("iVBOR")) return "image/png";
  if (base64.startsWith("R0lG")) return "image/gif";
  if (base64.startsWith("UklGR")) return "image/webp";
  if (base64.startsWith("Qk")) return "image/bmp";
  if (/^AAAA..ZnR5cGF2aW/.test(base64)) return "image/avif";
  if (/^AAAA..ZnR5cGhl|^AAAA..ZnR5cG1pZj/.test(base64)) return "image/heic";
  return "application/octet-stream";
}
