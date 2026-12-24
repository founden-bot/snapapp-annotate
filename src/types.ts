export type Tool = "select" | "arrow" | "line" | "box" | "ellipse" | "pen" | "highlight" | "text" | "step" | "redact" | "spotlight" | "crop";
export type RedactStyle = "solid" | "mosaic" | "blur";
export interface Rect { x: number; y: number; w: number; h: number }
interface Drawn { id: string; color: string; /** Line width, letter height or badge radius, in pixels of the picture. */ size: number }
export interface LineShape extends Drawn { kind: "arrow" | "line"; x1: number; y1: number; x2: number; y2: number }
export interface AreaShape extends Drawn, Rect { kind: "box" | "ellipse"; filled: boolean }
export interface StrokeShape extends Drawn { kind: "pen" | "highlight"; /** x, y, x, y, … */ points: number[] }
export interface TextShape extends Drawn { kind: "text"; x: number; y: number; text: string }
export interface StepShape extends Drawn { kind: "step"; x: number; y: number }
export interface RedactShape extends Drawn, Rect { kind: "redact"; style: RedactStyle }
export interface SpotlightShape extends Drawn, Rect { kind: "spotlight" }
export type Shape = LineShape | AreaShape | StrokeShape | TextShape | StepShape | RedactShape | SpotlightShape;

/** What was drawn, as plain data: keep it to open the same picture again later. It never holds the picture itself. */
export interface AnnotationState {
  version: 1;
  /** The picture's size as it stands, after a quarter turn too. */
  width: number;
  height: number;
  crop: Rect | null;
  shapes: Shape[];
  /** Quarter turns to the right, then mirrored, before anything is drawn. Left out when the picture stands as it came. */
  turned?: 0 | 1 | 2 | 3;
  flipped?: boolean;
}

/** Anything that is a picture: a file, a blob, an address, a data URL, an image, canvas or video on the page. */
export type ImageSource = Blob | string | HTMLImageElement | HTMLCanvasElement | HTMLVideoElement | ImageBitmap | ImageData;

export interface ExportOptions {
  /** "image/png" (default), "image/jpeg" or "image/webp". */
  type?: "image/png" | "image/jpeg" | "image/webp";
  /** 0 to 1, for JPEG and WebP. */
  quality?: number;
  /** Make the picture smaller when it is wider or taller than this, in pixels. */
  maxWidth?: number;
  maxHeight?: number;
}

export interface AnnotateResult { blob: Blob; width: number; height: number; state: AnnotationState }

export interface AnnotatorOptions {
  /** The tools to offer, in this order. All of them when left out. */
  tools?: Tool[];
  /** The tool that is ready when the editor opens. The first drawing tool when left out. */
  tool?: Tool;
  /** The colours to offer (CSS colours). */
  colors?: string[];
  /** The colour that is ready when the editor opens. */
  color?: string;
  /** Line and letter size when the editor opens, 1 to 4. */
  size?: 1 | 2 | 3 | 4;
  /** How a redaction looks at first. Each style is equally safe. */
  redactStyle?: RedactStyle;
  /** The shapes offered while cropping, as width:height. Default: "1:1", "4:3" and "16:9". An empty list offers none. */
  cropRatios?: string[];
  /** Every finished picture gets this shape, such as "1:1" for a profile picture: it opens cropped to it, and the user moves or resizes the crop. */
  cropRatio?: string;
  /** Drawings to open with, from an earlier result's `state`. */
  state?: AnnotationState | null;
  /** The editor's language (BCP-47, "de", "pt-BR"). The page's, else the browser's, when left out. */
  language?: string;
  /** Your own words for any label. */
  strings?: Partial<Strings>;
  theme?: "light" | "dark" | "auto";
  /** Shows a Cancel button. Default: true. */
  cancelButton?: boolean;
  /** Shows a Done button. Default: true. */
  doneButton?: boolean;
  /** How the finished picture is written. */
  output?: ExportOptions;
  /** Removes the SnapApp mark: https://snapapp.im/annotate#license */
  licenseKey?: string;
  /** Added to `crossorigin` requests for a picture given as an address. Default: "anonymous". */
  crossOrigin?: "anonymous" | "use-credentials";
  /**
   * Called when the user presses Done. Return a promise, such as an upload, and the editor waits for it with Done switched
   * off. When it fails, the editor stays open, tells the user, calls `onError`, and Done can be pressed again.
   */
  onSave?: (result: AnnotateResult) => unknown;
  onCancel?: () => void;
  onChange?: (state: AnnotationState) => void;
  onError?: (error: Error) => void;
}

export interface Strings {
  select: string; arrow: string; line: string; box: string; ellipse: string; pen: string; highlight: string; text: string; step: string;
  redact: string; spotlight: string; crop: string; undo: string; redo: string; remove: string; duplicate: string; done: string; cancel: string;
  color: string; size: string; solid: string; mosaic: string; blur: string; filled: string; zoomIn: string; zoomOut: string; fit: string; picture: string; rotate: string; flip: string; saveError: string; openError: string;
}
