/**
 * BlockNote image editor plugin: crop, rotate, annotate and safely redact images inside
 * @blocknote/core and @blocknote/react with SnapApp Annotate. Automatically reuses BlockNote's
 * uploadFile handler (or your custom upload callback), updates image blocks via editor.updateBlock
 * in one undoable step, and adds a floating Edit image button plus double-click and programmatic triggers.
 */
import { annotate, type AnnotateResult, type AnnotationState, type AnnotatorOptions } from "snapapp-annotate";

export type { AnnotateResult, AnnotatorOptions } from "snapapp-annotate";

/** Minimal structural type matching any @blocknote/core BlockNoteEditor regardless of custom schema generics. */
export interface BlockNoteEditorLike {
  isEditable: boolean;
  domElement?: HTMLElement | null;
  uploadFile?: (file: File, blockId?: string) => Promise<string | Record<string, unknown>>;
  getBlock: (blockIdentifier: string) => BlockNoteBlockLike | undefined;
  updateBlock: (blockToUpdate: string, update: { props?: Record<string, unknown> }) => unknown;
  getTextCursorPosition?: () => { block: BlockNoteBlockLike };
}

export interface BlockNoteBlockLike {
  id: string;
  type: string;
  props: Record<string, unknown>;
}

export interface BlockNoteImageEditorOptions {
  /**
   * Saves the edited image and returns its URL. When omitted, uses BlockNote's own
   * `editor.uploadFile(file, blockId)` if configured, or falls back to a data URL.
   */
  upload?: (file: File, about: { src: string; block: BlockNoteBlockLike; editor: BlockNoteEditorLike }) => string | Promise<string>;
  /** Options forwarded to snapapp-annotate (tools, cropRatios, language, colors, licenseKey, output). */
  editor?: Omit<AnnotatorOptions, "onSave" | "onCancel" | "state">;
  /** Block `type` values recognized as editable images. Default: ["image"]. */
  types?: string[];
  /** Prop holding the image URL on the BlockNote block. Default: "url". */
  urlProp?: string;
  /** Label/tooltip for the floating Edit image button. Default: "Edit image" (localized). */
  label?: string;
  /** Show a floating Edit image pencil button when hovering or clicking an image block. Default: true. */
  button?: boolean;
  /** Open the editor on double-clicking an image block. Default: true. */
  doubleClick?: boolean;
  /** Resolve a cross-origin image URL or Blob before opening the editor. */
  load?: (src: string) => string | Blob | Promise<string | Blob>;
  /** Called if an image fails to open or upload. Default: console.error. */
  onError?: (error: Error) => void;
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

const ICON_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21.2 6.8a2.8 2.8 0 0 0-4-4L4 16l-1.5 5.5L8 20 21.2 6.8Z"/><path d="m15 5 4 4"/></svg>';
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

const editorMemory = new WeakMap<object, Map<string, { from: string; state: AnnotationState }>>();
const editorBusy = new WeakSet<object>();

function getMemory(editor: BlockNoteEditorLike) {
  let map = editorMemory.get(editor);
  if (!map) {
    map = new Map();
    editorMemory.set(editor, map);
  }
  return map;
}

/**
 * Opens SnapApp Annotate for a BlockNote image block (by block ID or the currently focused block)
 * and writes the updated URL back via `editor.updateBlock` in one undoable step.
 */
export async function editBlockNoteImage(
  editor: BlockNoteEditorLike,
  blockId?: string,
  options: BlockNoteImageEditorOptions = {},
): Promise<boolean> {
  if (!editor.isEditable || editorBusy.has(editor)) return false;
  const types = options.types && options.types.length > 0 ? options.types : ["image"];
  const urlProp = options.urlProp ?? "url";

  let targetId = blockId;
  if (!targetId && typeof editor.getTextCursorPosition === "function") {
    try {
      const current = editor.getTextCursorPosition().block;
      if (current && types.includes(current.type)) targetId = current.id;
    } catch {
      /* no active cursor */
    }
  }
  if (!targetId) return false;

  const block = editor.getBlock(targetId);
  if (!block || !types.includes(block.type)) return false;
  const src = block.props?.[urlProp];
  if (typeof src !== "string" || !src || /^data:image\/svg\+xml/i.test(src)) return false;

  const kept = getMemory(editor);
  const again = kept.get(src);
  const from = again?.from ?? src;
  const own = options.editor ?? {};
  let told: unknown = null;
  const fail = (error: Error) => {
    if (error === told) return;
    told = error;
    if (options.onError) options.onError(error);
    else console.error("blocknote-image-editor:", error);
  };

  let made = src;
  let result: AnnotateResult | null = null;
  editorBusy.add(editor);
  try {
    result = await annotate(await (options.load?.(from) ?? from), {
      tools: ["crop", "arrow", "box", "ellipse", "pen", "highlight", "text", "step", "redact"],
      ...own,
      state: again?.state ?? null,
      output: { type: typeOf(from), quality: 0.9, ...own.output },
      onSave: async ({ blob }) => {
        const file = new File([blob], nameOf(from, blob.type), { type: blob.type });
        if (options.upload) {
          made = await options.upload(file, { src, block, editor });
        } else if (typeof editor.uploadFile === "function") {
          const uploaded = await editor.uploadFile(file, targetId);
          made = typeof uploaded === "string"
            ? uploaded
            : typeof uploaded?.url === "string"
              ? uploaded.url
              : "";
        } else {
          made = await asDataUrl(blob);
        }
        if (!made) throw new Error("The upload returned no image URL.");
      },
      onError: (error) => { own.onError?.(error); fail(error); },
    });
  } catch (error) {
    fail(error as Error);
  } finally {
    editorBusy.delete(editor);
  }

  if (!result) return false;
  const latest = editor.getBlock(targetId);
  if (!latest || !types.includes(latest.type) || latest.props?.[urlProp] !== src) {
    fail(new Error("The image block was removed or replaced while it was being edited."));
    return false;
  }

  editor.updateBlock(targetId, { props: { [urlProp]: made } });
  if (result.state.shapes.some((shape) => shape.kind === "redact")) {
    kept.delete(made);
  } else {
    kept.set(made, { from, state: result.state });
  }
  return true;
}

/**
 * Attaches a floating Edit image pencil button and double-click editing to a mounted BlockNote editor.
 * Returns a cleanup function that removes all DOM listeners and floating UI.
 */
export function attachBlockNoteImageEditor(
  editor: BlockNoteEditorLike,
  options: BlockNoteImageEditorOptions = {},
): () => void {
  const types = options.types && options.types.length > 0 ? options.types : ["image"];
  const urlProp = options.urlProp ?? "url";
  const lang = options.editor?.language ?? (typeof document !== "undefined" ? document.documentElement.lang || navigator.language : "en");
  const label = options.label ?? labelIn(lang);

  let disposed = false;
  let btn: HTMLButtonElement | null = null;
  let activeImg: HTMLImageElement | null = null;
  let activeBlockId: string | null = null;
  let hideTimer: ReturnType<typeof setTimeout> | null = null;
  let mountTimer: ReturnType<typeof setInterval> | null = null;
  let attachedRoot: HTMLElement | null = null;

  const hideButton = () => {
    if (btn) btn.style.display = "none";
    activeImg = null;
    activeBlockId = null;
  };

  const positionButton = () => {
    if (!btn || !activeImg || !document.contains(activeImg)) {
      hideButton();
      return;
    }
    const rect = activeImg.getBoundingClientRect();
    if (rect.width < 24 || rect.height < 24) {
      hideButton();
      return;
    }
    btn.style.display = "inline-flex";
    btn.style.top = `${Math.round(rect.top + 8)}px`;
    btn.style.left = `${Math.round(rect.right - 38)}px`;
  };

  const findBlockIdForImg = (img: HTMLImageElement): string | null => {
    let el: HTMLElement | null = img;
    while (el && el !== attachedRoot) {
      const id = el.getAttribute("data-id");
      if (id) {
        const block = editor.getBlock(id);
        if (block && types.includes(block.type) && typeof block.props?.[urlProp] === "string" && block.props[urlProp]) {
          return id;
        }
      }
      el = el.parentElement;
    }
    return null;
  };

  const showButtonFor = (img: HTMLImageElement) => {
    if (options.button === false || !editor.isEditable || editorBusy.has(editor)) return;
    const blockId = findBlockIdForImg(img);
    if (!blockId) return;
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
    if (!btn) {
      btn = document.createElement("button");
      btn.type = "button";
      btn.className = "bn-edit-image-btn";
      btn.title = label;
      btn.setAttribute("aria-label", label);
      btn.innerHTML = ICON_SVG;
      btn.style.cssText = "position:fixed;z-index:40;display:none;align-items:center;justify-content:center;width:30px;height:30px;border:none;border-radius:9999px;background:rgba(15,23,42,0.82);color:#fff;cursor:pointer;padding:0;box-shadow:0 2px 6px rgba(0,0,0,0.22);";
      btn.addEventListener("mouseenter", () => { if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; } });
      btn.addEventListener("mouseleave", () => { hideTimer = setTimeout(hideButton, 160); });
      btn.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        const id = activeBlockId;
        hideButton();
        if (id) void editBlockNoteImage(editor, id, options);
      });
      document.body.appendChild(btn);
    }
    activeImg = img;
    activeBlockId = blockId;
    positionButton();
  };

  const onDblClick = (event: MouseEvent) => {
    if (options.doubleClick === false || !editor.isEditable) return;
    const target = event.target as HTMLElement | null;
    if (!target || target.tagName !== "IMG") return;
    const blockId = findBlockIdForImg(target as HTMLImageElement);
    if (blockId) {
      event.preventDefault();
      hideButton();
      void editBlockNoteImage(editor, blockId, options);
    }
  };

  const onMouseOver = (event: MouseEvent) => {
    const target = event.target as HTMLElement | null;
    if (target && target.tagName === "IMG") showButtonFor(target as HTMLImageElement);
  };

  const onMouseOut = (event: MouseEvent) => {
    const target = event.target as HTMLElement | null;
    const related = event.relatedTarget as Node | null;
    if (target && target.tagName === "IMG" && (!btn || (related !== btn && !btn.contains(related)))) {
      hideTimer = setTimeout(hideButton, 180);
    }
  };

  const onClick = (event: MouseEvent) => {
    const target = event.target as HTMLElement | null;
    if (target && target.tagName === "IMG") {
      showButtonFor(target as HTMLImageElement);
    } else if (!btn || (target !== btn && !btn.contains(target))) {
      hideButton();
    }
  };

  const onScrollOrResize = () => { if (activeImg) positionButton(); };

  const bindRoot = (root: HTMLElement) => {
    if (attachedRoot === root) return;
    if (attachedRoot) {
      attachedRoot.removeEventListener("dblclick", onDblClick, true);
      attachedRoot.removeEventListener("mouseover", onMouseOver);
      attachedRoot.removeEventListener("mouseout", onMouseOut);
      attachedRoot.removeEventListener("click", onClick);
    }
    attachedRoot = root;
    root.addEventListener("dblclick", onDblClick, true);
    root.addEventListener("mouseover", onMouseOver);
    root.addEventListener("mouseout", onMouseOut);
    root.addEventListener("click", onClick);
  };

  const tryBind = () => {
    if (disposed) return true;
    const root = editor.domElement;
    if (root) {
      bindRoot(root);
      return true;
    }
    return false;
  };

  if (!tryBind() && typeof window !== "undefined") {
    let attempts = 0;
    mountTimer = setInterval(() => {
      attempts++;
      if (tryBind() || attempts > 100) {
        if (mountTimer) { clearInterval(mountTimer); mountTimer = null; }
      }
    }, 50);
  }

  if (typeof window !== "undefined") {
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
  }

  return () => {
    disposed = true;
    if (hideTimer) clearTimeout(hideTimer);
    if (mountTimer) clearInterval(mountTimer);
    if (attachedRoot) {
      attachedRoot.removeEventListener("dblclick", onDblClick, true);
      attachedRoot.removeEventListener("mouseover", onMouseOver);
      attachedRoot.removeEventListener("mouseout", onMouseOut);
      attachedRoot.removeEventListener("click", onClick);
      attachedRoot = null;
    }
    if (typeof window !== "undefined") {
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
    }
    btn?.remove();
    btn = null;
  };
}

export default attachBlockNoteImageEditor;
