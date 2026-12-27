import type { AnnotationState, AnnotatorOptions, ExportOptions } from "snapapp-annotate";

export type { AnnotationState, RedactStyle, Shape, Strings, Tool } from "snapapp-annotate";

/** The finished picture. */
export interface MarkupResult {
  /** A `data:` address of the picture: works in `<Image source={{ uri }} />`. */
  uri: string;
  /** The picture as a file to upload: `form.append("photo", result.file)`. Works with Expo's `fetch`, React Native's own, XMLHttpRequest and in a browser. */
  file: Blob;
  /** The same picture as base64, without the `data:` part, to write to a file. */
  base64: string;
  type: "image/png" | "image/jpeg" | "image/webp";
  /** Pixels of the finished picture. */
  width: number;
  height: number;
  /** What was drawn, as plain JSON without the picture: give it back as `state` to change the marks later. */
  state: AnnotationState;
}

/** The colours and shape of the editor's own bars and buttons. CSS colours, and lengths such as "8px". */
export interface Look { accent?: string; accentText?: string; background?: string; panel?: string; text?: string; radius?: string; font?: string }

export interface MarkupOptions extends Pick<AnnotatorOptions, "tools" | "tool" | "colors" | "color" | "size" | "redactStyle" | "cropRatios" | "cropRatio" | "state" | "language" | "strings" | "theme" | "cancelButton" | "doneButton" | "licenseKey"> {
  /** How the finished picture is written. Without a type, a photo (JPEG) stays a JPEG and everything else becomes a PNG. */
  output?: ExportOptions;
  look?: Look;
}

export interface ImageMarkupProps extends MarkupOptions {
  /** The picture: a file, content or web address (what an image picker or camera gives you), a `data:` address, or `{ base64 }`. */
  image: string | { uri: string } | { base64: string };
  /** The user pressed Done. Return a promise, such as an upload: the editor waits for it, and stays open when it fails. */
  onDone: (result: MarkupResult) => unknown;
  onCancel?: () => void;
  /** Called after every change with what is drawn so far. */
  onChange?: (state: AnnotationState) => void;
  /** The picture could not be opened (`"opening"`), or `onDone` failed (`"saving"`). */
  onError?: (error: Error, during: "opening" | "saving") => void;
  /** Style of the view around the editor. It fills its parent by default. */
  style?: unknown;
}

export interface ImageMarkupHandle {
  /** The same as pressing Done. */
  done(): void;
  undo(): void;
  redo(): void;
  clear(): void;
}

/** Opens the editor over the whole screen. Answers with the finished picture, or null when the user cancels. */
export type OpenMarkup = (image: ImageMarkupProps["image"], options?: MarkupOptions & { onDone?: ImageMarkupProps["onDone"] }) => Promise<MarkupResult | null>;
