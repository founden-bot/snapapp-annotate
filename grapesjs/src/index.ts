/**
 * GrapesJS plugin: edit the pictures on the canvas with SnapApp Annotate. A pencil in an image's toolbar opens the
 * editor in GrapesJS's own dialog; Done puts the new picture in place, through the Asset Manager.
 */
import type { Component, Editor } from "grapesjs";
import { createAnnotator, type AnnotateResult, type AnnotationState, type Annotator, type AnnotatorOptions } from "snapapp-annotate";

export type { AnnotateResult, AnnotatorOptions } from "snapapp-annotate";

export interface PluginOptions {
  /** Options of the editor itself: tools, cropRatios, language, colors, licenseKey, and so on. */
  editor?: Omit<AnnotatorOptions, "onSave" | "onCancel" | "state">;
  /** The command that opens the editor. Default: "image-editor". Use "tui-image-editor" to keep buttons made for that plugin working. */
  commandId?: string;
  /** SVG of the button in an image's toolbar. An empty string adds no button. */
  toolbarIcon?: string;
  /** Title of the dialog. Default: "Edit image". */
  labelImageEditor?: string;
  /** Height and width of the editor in the dialog. Default: "650px" and "100%". */
  height?: string;
  width?: string;
  /**
   * Sends the new picture through the Asset Manager's uploader and uses the address it answers. Off, the picture is put
   * in the page as a data URL. Default: on when the Asset Manager has an `upload` address or an `uploadFile` function.
   */
  upload?: boolean;
  /** Adds the new picture to the Asset Manager when it is not uploaded. Default: true. */
  addToAssets?: boolean;
  /** Remembers the picture as it was, so a crop or a drawing can be changed later. Never when something was redacted. Default: true. */
  keepOriginal?: boolean;
  /** Gives the editor another address or file for a picture, such as one through your own server when the site it is on refuses to share it. */
  load?: (src: string, component: Component) => string | Blob | Promise<string | Blob>;
  /** Takes over what happens on Done. Close the dialog yourself with `editor.Modal.close()`. */
  onApply?: (result: AnnotateResult, component: Component, editor: Editor) => void | Promise<void>;
  /** Told when a picture cannot be opened or uploaded. The editor says so to the user as well, in their language. */
  onError?: (error: Error, component: Component) => void;
  /** Your own words for when a picture cannot be opened, and when it cannot be uploaded. */
  labelOpenError?: string;
  labelUploadError?: string;
}

/** Kept with the image in the project's data, never in the page's HTML. */
interface Kept { from: string; made: string; state: AnnotationState }
const KEPT = "image-editor-original";
const ICON = '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M20.7 7a1 1 0 0 0 0-1.4l-2.3-2.3a1 1 0 0 0-1.4 0l-1.9 1.8 3.8 3.8M3 17.3V21h3.8L17.8 9.9l-3.7-3.7L3 17.3z"/></svg>';
const TYPES: Record<string, NonNullable<NonNullable<AnnotatorOptions["output"]>["type"]>> = { jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" };

const typeOf = (src: string) => TYPES[(/^data:image\/(\w+)/.exec(src) ?? /\.(\w+)(?:[?#]|$)/.exec(src))?.[1]?.toLowerCase() ?? ""] ?? "image/png";
const nameOf = (src: string, type: string) => {
  const last = src.startsWith("data:") ? "" : src.split(/[?#]/)[0]!.split("/").pop()!, bare = last.replace(/\.\w+$/, "");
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
/** The dialog's own look: a light editor in a light dialog, a dark one in GrapesJS's own dark. */
const themeOf = (node: HTMLElement): "light" | "dark" => {
  for (let at: HTMLElement | null = node; at; at = at.parentElement) {
    const [r, g, b, a = 1] = (getComputedStyle(at).backgroundColor.match(/[\d.]+/g) ?? []).map(Number);
    if (r !== undefined && a > 0.5) return r * 0.3 + g! * 0.59 + b! * 0.11 < 128 ? "dark" : "light";
  }
  return "light";
};

const plugin = (editor: Editor, options: PluginOptions = {}): void => {
  const { commandId = "image-editor", toolbarIcon = ICON, labelImageEditor = "Edit image", height = "650px", width = "100%", addToAssets = true, keepOriginal = true } = options;
  let open: Annotator | null = null;

  editor.Components.addType("image", {
    extendFn: ["initToolbar"],
    model: {
      initToolbar(this: Component) {
        const toolbar = this.get("toolbar");
        if (!toolbar) return;
        // GrapesJS adds a pencil of its own for a command named "image-editor", drawn with an icon font from elsewhere.
        const others = toolbar.filter((item) => item.command !== commandId);
        this.set("toolbar", toolbarIcon ? [{ command: commandId, label: toolbarIcon, attributes: { title: labelImageEditor } }, ...others] : others);
      },
    },
  });

  const upload = async (file: File): Promise<string> => {
    let src: string | undefined;
    // An uploader of the site's own may add the picture to the assets without answering here: that address counts too.
    const added = (asset: { getSrc(): string }) => { src ??= asset.getSrc(); };
    editor.on("asset:add", added);
    try {
      await editor.Assets.FileUploader().uploadFile({ dataTransfer: { files: [file] } } as unknown as DragEvent, (answer: unknown) => {
        const first = (answer as { data?: (string | { src?: string })[] } | undefined)?.data?.[0];
        src = (typeof first === "string" ? first : first?.src) ?? src;
      });
    } finally { editor.off("asset:add", added); }
    if (!src) throw new Error("The uploader gave no address for the picture.");
    return src;
  };

  const apply = async (result: AnnotateResult, component: Component, from: string) => {
    if (options.onApply) return options.onApply(result, component, editor);
    const { blob, state } = result, name = nameOf(from, blob.type), assets = editor.Assets.getConfig();
    let src: string;
    if (options.upload ?? Boolean(assets.upload || assets.uploadFile)) src = await upload(new File([blob], name, { type: blob.type }));
    else {
      src = await asDataUrl(blob);
      if (addToAssets) editor.Assets.add({ src, name });
    }
    const hides = state.shapes.some((shape) => shape.kind === "redact"), kept: Kept | null = keepOriginal && !hides && !from.startsWith("data:") ? { from, made: src, state } : null;
    component.set({ src, [KEPT]: kept });
    // A picture for wide screens beside the old one would still show the old one.
    if (component.getAttributes().srcset) component.removeAttributes("srcset");
    editor.Modal.close();
  };

  editor.Commands.add(commandId, {
    run(_editor: Editor, _sender: unknown, opts: { target?: Component } = {}) {
      const component = opts.target ?? editor.getSelected(), src = component?.get("src") as string | undefined;
      if (!component || !src) { editor.log("Select an image first.", { level: "warning", ns: commandId }); editor.stopCommand(commandId); return; }
      const box = document.createElement("div");
      Object.assign(box.style, { height, width, maxHeight: "calc(100vh - 140px)" });
      const failed = (error: Error) => { editor.log(error.message, { level: "error", ns: commandId }); options.onError?.(error, component); };
      editor.Modal.open({ title: labelImageEditor, content: box }).onceClose(() => editor.stopCommand(commandId));
      editor.getModel().setEditing(true);
      const kept = component.get(KEPT) as Kept | null | undefined, again = kept && kept.made === src ? kept : null, from = again?.from ?? src;
      const own = options.editor ?? {};
      const made = (open = createAnnotator(box, null, {
        tools: ["crop", "text", "arrow", "box", "ellipse", "pen", "highlight", "redact"],
        theme: themeOf(box),
        language: editor.I18n.getLocale(),
        ...own,
        strings: { ...(options.labelOpenError && { openError: options.labelOpenError }), ...(options.labelUploadError && { saveError: options.labelUploadError }), ...own.strings },
        output: { type: typeOf(from), quality: 0.9, ...own.output },
        // The editor waits for this. When it fails, it stays open with everything in it.
        onSave: (result) => apply(result, component, from),
        onCancel: () => editor.Modal.close(),
        onError: (error) => { own.onError?.(error); failed(error); },
      }));
      void (async () => {
        let picture: string | Blob = from;
        // A loader of the site's own that fails: the editor finds the same out about the address itself, and says so.
        try { picture = await (options.load?.(from, component) ?? from); } catch (error) { failed(error as Error); }
        await made.load(picture, again?.state ?? null).catch(() => {});
      })();
    },
    stop() {
      open?.destroy();
      open = null;
      editor.getModel().setEditing(false);
    },
  });
};

export default plugin;
