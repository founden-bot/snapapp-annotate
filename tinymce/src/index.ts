/**
 * TinyMCE 6, 7 and 8 plugin: crop, rotate, annotate and safely redact images inside the editor
 * with SnapApp Annotate. Adds an "Edit image" button on the image context toolbar, toolbar,
 * menu, double-click, and `mceEditImage` command. One undo step; zero external requests.
 */
import { annotate, type AnnotateResult, type AnnotationState, type AnnotatorOptions } from "snapapp-annotate";

export type { AnnotatorOptions } from "snapapp-annotate";

export interface ImageEditorOptions {
  /** Saves the edited image and returns its URL. Without it, the image is stored as a data URL. */
  upload?: (file: File, about: { src: string; alt: string }) => string | Promise<string>;
  /** Options forwarded to snapapp-annotate (tools, cropRatios, language, colors, licenseKey, output). */
  editor?: Omit<AnnotatorOptions, "onSave" | "onCancel" | "state">;
  /** Label/tooltip for the Edit image button. Default: "Edit image" (localized). */
  label?: string;
  /** Show the Edit image button in a context toolbar whenever an image is clicked. Default: true. */
  contextToolbar?: boolean;
  /** Open the editor on double-clicking an image. Default: true. */
  doubleClick?: boolean;
  /** Resolve a cross-origin image URL or Blob before opening the editor. */
  load?: (src: string) => string | Blob | Promise<string | Blob>;
  /** Called if an image fails to open or upload. Default: console.error. */
  onError?: (error: Error) => void;
}

/** Structural subset of TinyMCE 6/7/8 Editor API so consumers need no version lock. */
export interface TinyMceEditorLike {
  getBody(): HTMLElement;
  dom: {
    getAttrib(node: Node, name: string): string;
    setAttrib(node: Node, name: string, value: string | null): void;
  };
  selection: {
    getNode(): Node;
    select(node: Node): Node;
  };
  undoManager: {
    transact(fn: () => void): unknown;
  };
  mode?: {
    isReadOnly(): boolean;
  };
  options?: {
    register?(name: string, spec: { processor: string; default: unknown }): void;
    get?<T = unknown>(name: string): T;
  };
  ui: {
    registry: {
      addIcon?(name: string, svg: string): void;
      addButton(name: string, spec: Record<string, unknown>): void;
      addMenuItem?(name: string, spec: Record<string, unknown>): void;
      addContextToolbar?(name: string, spec: Record<string, unknown>): void;
    };
  };
  addCommand(name: string, callback: () => void): void;
  on(event: string, callback: (event: unknown) => void): unknown;
  off?(event: string, callback: (event: unknown) => void): unknown;
  nodeChanged?(): void;
  destroyed?: boolean;
}

export interface TinyMceGlobalLike {
  PluginManager: {
    add(name: string, callback: (editor: TinyMceEditorLike) => void): void;
  };
}

const LABELS: Record<string, string> = {
  en: "Edit image", ar: "تعديل الصورة", cs: "Upravit obrázek", da: "Rediger billede", de: "Bild bearbeiten",
  es: "Editar imagen", fi: "Muokkaa kuvaa", fr: "Modifier l’image", he: "עריכת התמונה", hu: "Kép szerkesztése",
  it: "Modifica immagine", ja: "画像を編集", ko: "이미지 편집", nb: "Rediger bilde", nl: "Afbeelding bewerken",
  pl: "Edytuj obraz", pt: "Editar imagem", ru: "Изменить изображение", sv: "Redigera bild", tr: "Resmi düzenle",
  uk: "Редагувати зображення", zh: "编辑图片", "zh-hant": "編輯圖片",
};
const labelIn = (lang: string): string => {
  const tag = lang.toLowerCase();
  return LABELS[/^zh.*(hant|tw|hk|mo)/.test(tag) ? "zh-hant" : tag.split(/[-_]/)[0]!] ?? LABELS.en!;
};

const ICON_SVG = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.2 6.8a2.8 2.8 0 0 0-4-4L4 16l-1.5 5.5L8 20 21.2 6.8Z"/><path d="m15 5 4 4"/></svg>';
const TYPES: Record<string, "image/jpeg" | "image/webp"> = { jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" };

const typeOf = (src: string): "image/png" | "image/jpeg" | "image/webp" =>
  TYPES[(/^data:image\/(\w+)/.exec(src) ?? /\.(\w+)(?:[?#]|$)/.exec(src))?.[1]?.toLowerCase() ?? ""] ?? "image/png";

const nameOf = (src: string, type: string): string => {
  const last = /^(data|blob):/.test(src) ? "" : src.split(/[?#]/)[0]!.split("/").pop()!;
  const bare = last.replace(/\.\w+$/, "");
  let name = bare;
  try { name = decodeURIComponent(bare); } catch { /* keep as-is */ }
  return `${name || "image"}.${type === "image/jpeg" ? "jpg" : type.slice(6)}`;
};

const asDataUrl = (blob: Blob): Promise<string> => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result as string);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

const isEditableImage = (node: unknown): node is HTMLImageElement => {
  if (!node || typeof node !== "object") return false;
  const el = node as Element;
  if (el.nodeType !== 1 || el.tagName !== "IMG") return false;
  if (el.hasAttribute("data-mce-object") || el.hasAttribute("data-mce-placeholder")) return false;
  const src = el.getAttribute("src") ?? "";
  return Boolean(src) && !/^data:image\/svg\+xml/i.test(src);
};

/**
 * Attaches SnapApp Annotate directly to a TinyMCE 6, 7, or 8 editor instance.
 * Call inside TinyMCE's `setup(editor)` callback, or use `registerImageEditor(tinymce)` to register as a plugin.
 */
export function setupImageEditor(editor: TinyMceEditorLike, directOptions: ImageEditorOptions = {}): { edit: (img?: HTMLImageElement | null) => boolean } {
  editor.options?.register?.("image_editor", { processor: "object", default: {} });
  const getOpts = (): ImageEditorOptions => ({ ...(editor.options?.get?.<ImageEditorOptions>("image_editor") ?? {}), ...directOptions });

  const kept = new Map<string, { from: string; state: AnnotationState }>();
  let busy = false;

  const isReadOnly = () => Boolean(editor.mode?.isReadOnly?.());
  const selectedImage = (): HTMLImageElement | null => {
    const node = editor.selection.getNode();
    return isEditableImage(node) ? node : null;
  };

  const open = async (img: HTMLImageElement): Promise<void> => {
    const opts = getOpts();
    const own = opts.editor ?? {};
    const src = editor.dom.getAttrib(img, "src") || img.getAttribute("src") || "";
    const alt = editor.dom.getAttrib(img, "alt") || img.getAttribute("alt") || "";
    if (!src) return;
    const again = kept.get(src);
    const from = again?.from ?? src;
    let told: unknown = null;
    const fail = (error: Error) => {
      if (error === told) return;
      told = error;
      if (opts.onError) opts.onError(error);
      else console.error("tinymce-image-editor:", error);
    };

    let made = src;
    let result: AnnotateResult | null = null;
    busy = true;
    try {
      result = await annotate(await (opts.load?.(from) ?? from), {
        tools: ["crop", "arrow", "box", "ellipse", "pen", "highlight", "text", "step", "redact"],
        ...own,
        state: again?.state ?? null,
        output: { type: typeOf(from), quality: 0.9, ...own.output },
        onSave: async ({ blob }) => {
          made = opts.upload
            ? await opts.upload(new File([blob], nameOf(from, blob.type), { type: blob.type }), { src, alt })
            : await asDataUrl(blob);
          if (!made) throw new Error("The upload returned no image URL.");
        },
        onError: (error) => { own.onError?.(error); fail(error); },
      });
    } catch (error) {
      fail(error as Error);
    } finally {
      busy = false;
    }

    if (!result || editor.destroyed) return;
    const body = editor.getBody();
    if (!body || !body.contains(img)) return;

    const prevW = parseFloat(editor.dom.getAttrib(img, "width"));
    const prevH = parseFloat(editor.dom.getAttrib(img, "height"));
    editor.undoManager.transact(() => {
      editor.dom.setAttrib(img, "src", made);
      editor.dom.setAttrib(img, "data-mce-src", made);
      if (prevW > 0 && prevH > 0) {
        editor.dom.setAttrib(img, "height", String(Math.round((prevW * result.height) / result.width)));
      }
    });
    editor.nodeChanged?.();

    if (result.state.shapes.some((shape) => shape.kind === "redact")) {
      kept.delete(made);
    } else {
      kept.set(made, { from, state: result.state });
    }
  };

  const edit = (img?: HTMLImageElement | null): boolean => {
    const target = img ?? selectedImage();
    if (busy || isReadOnly() || !target || !isEditableImage(target)) return false;
    void open(target);
    return true;
  };

  const initialOpts = getOpts();
  const label = initialOpts.label ?? labelIn(initialOpts.editor?.language ?? (typeof document !== "undefined" ? document.documentElement.lang || navigator.language : "en"));

  editor.ui.registry.addIcon?.("snapapp-edit-image", ICON_SVG);

  editor.ui.registry.addButton("editimage", {
    icon: "snapapp-edit-image",
    tooltip: label,
    onAction: () => { edit(); },
    onSetup: (api: { setEnabled(state: boolean): void }) => {
      const update = () => api.setEnabled(!isReadOnly() && Boolean(selectedImage()));
      update();
      editor.on("NodeChange", update);
      return () => { editor.off?.("NodeChange", update); };
    },
  });

  editor.ui.registry.addMenuItem?.("editimage", {
    icon: "snapapp-edit-image",
    text: label,
    onAction: () => { edit(); },
    onSetup: (api: { setEnabled(state: boolean): void }) => {
      api.setEnabled(!isReadOnly() && Boolean(selectedImage()));
      return () => {};
    },
  });

  if (initialOpts.contextToolbar !== false) {
    editor.ui.registry.addContextToolbar?.("imageeditor", {
      predicate: (node: Node) => !isReadOnly() && isEditableImage(node),
      items: "editimage",
      position: "node",
      scope: "node",
    });
  }

  editor.addCommand("mceEditImage", () => { edit(); });

  if (initialOpts.doubleClick !== false) {
    editor.on("dblclick", (event: unknown) => {
      const target = (event as { target?: unknown })?.target;
      if (isEditableImage(target) && edit(target)) {
        (event as { preventDefault?: () => void })?.preventDefault?.();
      }
    });
  }

  return { edit };
}

/**
 * Registers `"imageEditor"` on `tinymce.PluginManager`.
 * Then include `"imageEditor"` in TinyMCE's `plugins` list and pass per-editor options in `image_editor`.
 */
export function registerImageEditor(tinymce: TinyMceGlobalLike, defaults: ImageEditorOptions = {}): void {
  tinymce.PluginManager.add("imageEditor", (editor) => {
    setupImageEditor(editor, defaults);
  });
}

export default registerImageEditor;
