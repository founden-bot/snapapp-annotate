/**
 * Tiptap extension: crop, mark up and redact the images in the document with SnapApp Annotate. `editor.commands.editImage()`
 * or a double-click opens the selected image in a dialog; Done puts the new picture in its place, as one step to undo.
 */
import { Extension, type Editor } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { NodeSelection, Plugin, PluginKey } from "@tiptap/pm/state";
import { annotate, type AnnotateResult, type AnnotationState, type AnnotatorOptions } from "snapapp-annotate";

export type { AnnotateResult, AnnotatorOptions } from "snapapp-annotate";

export interface ImageEditorOptions {
  /**
   * Sends the new picture to your server and answers with its address. The editor stays open until it does, and says so when
   * it fails. Without this option the picture goes in the document as a data URL.
   */
  upload: ((file: File, image: { src: string; attrs: Record<string, unknown>; editor: Editor }) => string | Promise<string>) | null;
  /** Options of the picture editor itself: tools, cropRatios, language, colors, output, licenseKey, and so on. */
  editor: Omit<AnnotatorOptions, "onSave" | "onCancel" | "state">;
  /** The names of the image nodes it works on. */
  types: string[];
  /** Opens an image on a double-click. */
  doubleClick: boolean;
  /**
   * Remembers in the document's JSON which picture it was and what was drawn, so a crop or an arrow can be changed later.
   * It is never in the HTML, and never kept when something was redacted.
   */
  keepOriginal: boolean;
  /** Gives the editor another address or file for a picture, such as one through your own server when the site it is on refuses to share it. */
  load: ((src: string) => string | Blob | Promise<string | Blob>) | null;
  /** Told when a picture cannot be opened or uploaded. The user has already been told. */
  onError: ((error: Error) => void) | null;
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    imageEditor: {
      /** Opens the selected image, or the one at `pos`, in the image editor. */
      editImage: (options?: { pos?: number }) => ReturnType;
    };
  }
}

/** Kept with the image in the document's JSON. */
interface Kept { from: string; made: string; state: AnnotationState }
const KEPT = "imageEditorOriginal";
const TYPES: Record<string, "image/jpeg" | "image/webp"> = { jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" };

/** Where the image that is being edited is now: the document can change under the dialog, from another person's hands too. */
const place = new PluginKey<number | null>("imageEditor");

const typeOf = (src: string) => TYPES[(/^data:image\/(\w+)/.exec(src) ?? /\.(\w+)(?:[?#]|$)/.exec(src))?.[1]?.toLowerCase() ?? ""] ?? "image/png";
const nameOf = (src: string, type: string) => {
  const last = /^(data|blob):/.test(src) ? "" : src.split(/[?#]/)[0]!.split("/").pop()!, bare = last.replace(/\.\w+$/, "");
  let name = bare;
  try { name = decodeURIComponent(bare); } catch { /* a name with a lone percent sign stays as it is */ }
  return `${name || "image"}.${type === "image/jpeg" ? "jpg" : type.slice(6)}`;
};
const asDataUrl = (blob: Blob): Promise<string> => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result as string);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

async function edit(editor: Editor, node: ProseMirrorNode, options: ImageEditorOptions): Promise<void> {
  const src = node.attrs.src as string, kept = node.attrs[KEPT] as Kept | null, again = kept?.made === src ? kept : null, from = again?.from ?? src, own = options.editor;
  let told: unknown = null;
  // The editor reports a picture that will not open, and then rejects with the same error once the user closes it.
  const fail = (error: Error) => { if (error === told) return; told = error; if (options.onError) options.onError(error); else console.error("tiptap-image-editor:", error); };
  let made = src, result: AnnotateResult | null = null;
  try {
    result = await annotate(await (options.load?.(from) ?? from), {
      tools: ["crop", "arrow", "box", "ellipse", "pen", "highlight", "text", "step", "redact"],
      ...own,
      state: again?.state ?? null,
      output: { type: typeOf(from), quality: 0.9, ...own.output },
      // The editor waits for this. When it fails, it stays open with everything in it.
      onSave: async ({ blob }) => {
        made = options.upload ? await options.upload(new File([blob], nameOf(from, blob.type), { type: blob.type }), { src, attrs: node.attrs, editor }) : await asDataUrl(blob);
        if (!made) throw new Error("The upload gave no address for the picture.");
      },
      onError: (error) => { own.onError?.(error); fail(error); },
    });
  } catch (error) { fail(error as Error); }
  if (editor.isDestroyed) return;
  const { state, view } = editor, at = place.getState(state) ?? null, now = at === null ? null : state.doc.nodeAt(at), tr = state.tr.setMeta(place, null);
  // Somebody else can have changed or removed the picture meanwhile: then theirs stays.
  if (result && at !== null && now?.type === node.type && now.attrs.src === src) {
    const hides = result.state.shapes.some((shape) => shape.kind === "redact"), { width, height } = now.attrs as { width?: unknown; height?: unknown };
    tr.setNodeAttribute(at, "src", made);
    if (KEPT in now.attrs) tr.setNodeAttribute(at, KEPT, options.keepOriginal && !hides && !/^(data|blob):/.test(from) ? { from, made, state: result.state } satisfies Kept : null);
    // A size set by hand keeps its width; its height follows the new shape.
    if (Number(width) > 0 && Number(height) > 0) tr.setNodeAttribute(at, "height", Math.round((Number(width) * result.height) / result.width));
  } else if (result) fail(new Error("The image was removed or replaced while it was being edited."));
  view.dispatch(tr);
  view.focus();
}

export const ImageEditor = Extension.create<ImageEditorOptions>({
  name: "imageEditor",

  addOptions() {
    return { upload: null, editor: {}, types: ["image", "imageResize"], doubleClick: true, keepOriginal: true, load: null, onError: null };
  },

  addGlobalAttributes() {
    return this.options.keepOriginal ? [{ types: this.options.types, attributes: { [KEPT]: { default: null, rendered: false, parseHTML: () => null } } }] : [];
  },

  addCommands() {
    return {
      editImage: ({ pos } = {}) => ({ editor, state, tr, dispatch }) => {
        const at = pos ?? (state.selection instanceof NodeSelection ? state.selection.from : -1), node = at < 0 || at > state.doc.content.size ? null : state.doc.nodeAt(at);
        if (!node?.attrs.src || !this.options.types.includes(node.type.name) || !editor.isEditable || place.getState(editor.state) != null) return false;
        if (dispatch) {
          tr.setMeta(place, at);
          // After the command's own transaction, which marks the place.
          queueMicrotask(() => void edit(editor, node, this.options));
        }
        return true;
      },
    };
  },

  addProseMirrorPlugins() {
    const { editor, options } = this;
    return [new Plugin<number | null>({
      key: place,
      state: {
        init: () => null,
        apply(tr, value) {
          const set = tr.getMeta(place) as number | null | undefined;
          if (set !== undefined) value = set;
          if (value === null) return null;
          const moved = tr.mapping.mapResult(value, 1);
          return moved.deletedAfter ? null : moved.pos;
        },
      },
      // On the element itself, because an image with a view of its own (one that can be resized) keeps its clicks from ProseMirror.
      view: (view) => {
        const open = (event: MouseEvent) => {
          const picture = event.target;
          if (!options.doubleClick || !(picture instanceof Element) || picture.tagName !== "IMG") return;
          const near = view.posAtDOM(picture, 0), at = [near, near - 1].find((pos) => pos >= 0 && options.types.includes(view.state.doc.nodeAt(pos)?.type.name ?? ""));
          if (at !== undefined && editor.commands.editImage({ pos: at })) event.preventDefault();
        };
        view.dom.addEventListener("dblclick", open, true);
        return { destroy: () => view.dom.removeEventListener("dblclick", open, true) };
      },
    })];
  },
});

export default ImageEditor;
