import type { ImageSource } from "./types";

/** Safari on iPhone and iPad refuses a canvas over 16.7 million pixels; elsewhere 50 million keeps memory sane. */
const mostPixels = () => (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) ? 16_777_216 : 50_000_000);

function onCanvas(source: CanvasImageSource, width: number, height: number): HTMLCanvasElement {
  if (!width || !height) throw new Error("The picture is empty.");
  const scale = Math.min(1, Math.sqrt(mostPixels() / (width * height))), canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.floor(width * scale));
  canvas.height = Math.max(1, Math.floor(height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser could not open a canvas.");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Any picture as a canvas of its own, turned the way its camera held it. */
export async function decode(source: ImageSource, crossOrigin: "anonymous" | "use-credentials" = "anonymous"): Promise<HTMLCanvasElement> {
  if (source instanceof HTMLCanvasElement) return onCanvas(source, source.width, source.height);
  if (source instanceof HTMLVideoElement) return onCanvas(source, source.videoWidth, source.videoHeight);
  if (typeof ImageBitmap === "function" && source instanceof ImageBitmap) return onCanvas(source, source.width, source.height);
  if (source instanceof ImageData) {
    const canvas = document.createElement("canvas");
    canvas.width = source.width;
    canvas.height = source.height;
    canvas.getContext("2d")!.putImageData(source, 0, 0);
    return onCanvas(canvas, source.width, source.height);
  }
  const image = new Image(), address = source instanceof HTMLImageElement ? source.currentSrc || source.src : source instanceof Blob ? URL.createObjectURL(source) : (source as string);
  try {
    // An image already on the page is loaded once more with permission to read it, else the result could not be saved.
    if (!/^(data|blob):/.test(address)) image.crossOrigin = crossOrigin;
    image.src = address;
    await image.decode();
  } catch {
    throw new Error(source instanceof Blob ? "This file is not a picture the browser can open." : "The picture could not be loaded. If it is on another site, that site has to allow it (CORS).");
  } finally {
    if (source instanceof Blob) setTimeout(() => URL.revokeObjectURL(address), 0);
  }
  return onCanvas(image, image.naturalWidth, image.naturalHeight);
}

/** Whether this browser can take a picture of a tab, window or screen. Phones cannot. */
export const canCaptureScreen = (): boolean => typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getDisplayMedia === "function";

/**
 * A picture of the visitor's tab, window or screen. The browser asks them which one, so call it from a click.
 * Null when they say no.
 */
export async function captureScreen(): Promise<HTMLCanvasElement | null> {
  if (!canCaptureScreen()) throw new Error("This browser cannot take a picture of the screen.");
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({ video: { displaySurface: "browser" }, audio: false, preferCurrentTab: true, selfBrowserSurface: "include", surfaceSwitching: "exclude" } as DisplayMediaStreamOptions);
  } catch (error) {
    if (error instanceof DOMException && (error.name === "NotAllowedError" || error.name === "AbortError")) return null;
    throw error;
  }
  try {
    const video = document.createElement("video");
    video.srcObject = stream;
    video.muted = true;
    video.playsInline = true;
    await video.play();
    // The browser's own question fades out over the page; a third of a second later it is gone from the picture.
    await new Promise((resolve) => setTimeout(resolve, 350));
    return onCanvas(video, video.videoWidth, video.videoHeight);
  } finally {
    stream.getTracks().forEach((track) => track.stop());
  }
}

/** Asks for a picture file, or on a phone the camera or photos. Null when none is chosen. */
export function pickImage(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.addEventListener("change", () => resolve(input.files?.[0] ?? null), { once: true });
    input.addEventListener("cancel", () => resolve(null), { once: true });
    input.click();
  });
}

/** The picture in a paste or a drop, or null: `addEventListener("paste", (event) => imageFrom(event))`. */
export function imageFrom(event: ClipboardEvent | DragEvent): File | null {
  const data = "clipboardData" in event ? event.clipboardData : event.dataTransfer;
  return [...(data?.files ?? [])].find((file) => file.type.startsWith("image/")) ?? null;
}
