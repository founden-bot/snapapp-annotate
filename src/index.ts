/**
 * SnapApp Annotate: a screenshot and image editor for your own web app.
 * https://snapapp.im/annotate
 */
import { Annotator } from "./editor";
import { canCaptureScreen, captureScreen, pickImage } from "./source";
import { dress } from "./styles";
import type { AnnotateResult, AnnotatorOptions, ImageSource } from "./types";

export { Annotator, COLORS, TOOLS } from "./editor";
export { languages } from "./i18n";
export { verifyLicense, type License } from "./license";
export { canCaptureScreen, captureScreen, imageFrom, pickImage } from "./source";
export type * from "./types";

/** Puts the editor in an element of yours and opens a picture in it. Give the element a height. */
export function createAnnotator(element: HTMLElement, image?: ImageSource | null, options?: AnnotatorOptions): Annotator {
  const editor = new Annotator(element, options);
  if (image) void editor.load(image).catch(() => { /* onError has it */ });
  return editor;
}

/**
 * Opens a picture in the editor, over the page, and answers with the finished one when the visitor presses Done.
 * Null when they cancel or the calling form goes away and aborts its signal. A picture that cannot be opened says so
 * to them, and rejects with the reason once they close it.
 */
export async function annotate(image: ImageSource, options: AnnotatorOptions = {}, signal?: AbortSignal): Promise<AnnotateResult | null> {
  if (signal?.aborted) return null;
  const host = document.createElement("div"), shadow = host.attachShadow({ mode: "open" }), dialog = document.createElement("dialog"), inner = document.createElement("div");
  const before = document.activeElement as HTMLElement | null, page = document.documentElement, scrolled = page.style.overflow;
  dress(shadow);
  inner.style.height = "100%";
  dialog.append(inner);
  shadow.append(dialog);
  let editor: Annotator | undefined, failed: Error | undefined, abort: (() => void) | undefined;
  const close = () => {
    if (abort) signal?.removeEventListener("abort", abort);
    editor?.destroy();
    if (dialog.open) dialog.close();
    host.remove();
    page.style.overflow = scrolled;
    if (!signal?.aborted) before?.focus?.({ preventScroll: true });
  };
  try {
    return await new Promise<AnnotateResult | null>((resolve, reject) => {
      abort = () => resolve(null);
      signal?.addEventListener("abort", abort, { once: true });
      let saving = false;
      const leave = () => { if (saving) return; if (failed) return reject(failed); options.onCancel?.(); resolve(null); };
      editor = new Annotator(inner, {
        ...options,
        onSave: async (result) => {
          if (signal?.aborted || !dialog.open) return;
          saving = true;
          try { await options.onSave?.(result); resolve(result); }
          finally { saving = false; }
        },
        onCancel: leave,
      });
      // Escape closes an untouched picture. Once something is drawn only the button does, so no work is lost to one key.
      dialog.addEventListener("cancel", (event) => { event.preventDefault(); if (!editor?.changed && options.cancelButton !== false) leave(); });
      // The page's own keys rest meanwhile: Escape would also close the window that the editor was opened from.
      dialog.addEventListener("keydown", (event) => event.stopPropagation());
      dialog.setAttribute("aria-label", options.strings?.picture ?? "SnapApp Annotate");
      document.body.append(host);
      dialog.showModal();
      page.style.overflow = "hidden";
      editor.load(image).then(() => editor?.focus(), (error: Error) => { failed = error; if (options.cancelButton === false) reject(error); });
    });
  } finally { close(); }
}

/**
 * The button of a bug report: takes a picture of the visitor's screen and opens it in the editor. On a phone, which cannot
 * take one, it asks for a picture from the camera or the photos. Null when the visitor stops on the way.
 */
export async function annotateScreen(options: AnnotatorOptions = {}): Promise<AnnotateResult | null> {
  const picture = canCaptureScreen() ? await captureScreen() : await pickImage();
  return picture ? annotate(picture, options) : null;
}
