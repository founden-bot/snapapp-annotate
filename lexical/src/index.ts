/**
 * Lexical image editor plugin: crop, rotate, annotate and safely redact images inside
 * Lexical with SnapApp Annotate. Works with any custom Lexical image DecoratorNode
 * (via getImage/updateImage or standard getSrc/setSrc methods) as well as the included
 * `EditableImageNode` in `lexical-image-editor/react`.
 */
import {
  COMMAND_PRIORITY_EDITOR,
  createCommand,
  $getNearestNodeFromDOMNode,
  $getNodeByKey,
  $getSelection,
  $isNodeSelection,
  type LexicalCommand,
  type LexicalEditor,
  type LexicalNode,
  type NodeKey,
} from "lexical";
import { annotate, type AnnotateResult, type AnnotationState, type AnnotatorOptions } from "snapapp-annotate";

export type { AnnotatorOptions } from "snapapp-annotate";

export interface LexicalImageInfo {
  src: string;
  alt?: string;
  width?: number;
  height?: number;
}

export interface LexicalImageUpdate {
  src: string;
  width: number;
  height: number;
  file: File;
  result: AnnotateResult;
}

export interface LexicalImageEditorOptions {
  /** Saves the edited image and returns its URL. Without it, the image is stored as a data URL. */
  upload?: (file: File, about: { src: string; alt: string }) => string | Promise<string>;
  /** Options forwarded to snapapp-annotate (tools, cropRatios, language, colors, licenseKey, output). */
  editor?: Omit<AnnotatorOptions, "onSave" | "onCancel" | "state">;
  /** Label/tooltip for the floating Edit image button. Default: "Edit image" (localized). */
  label?: string;
  /** Show a floating Edit image pencil button when hovering or clicking an image. Default: true. */
  button?: boolean;
  /** Open the editor on double-clicking an image. Default: true. */
  doubleClick?: boolean;
  /** Read image metadata from a custom Lexical node. Auto-detects getSrc()/setSrc() or __src when omitted. */
  getImage?: (node: LexicalNode) => LexicalImageInfo | null;
  /** Write the updated image URL and dimensions back onto a custom Lexical node inside editor.update(). */
  updateImage?: (node: LexicalNode, update: LexicalImageUpdate) => void;
  /** Resolve a cross-origin image URL or Blob before opening the editor. */
  load?: (src: string) => string | Blob | Promise<string | Blob>;
  /** Called if an image fails to open or upload. Default: console.error. */
  onError?: (error: Error) => void;
}

/** Dispatch with an optional NodeKey (or omit to edit the currently selected image node). */
export const EDIT_IMAGE_COMMAND: LexicalCommand<NodeKey | undefined> = createCommand("SNAPAPP_EDIT_IMAGE_COMMAND");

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

interface DuckImageNode extends LexicalNode {
  getSrc?: () => string;
  setSrc?: (src: string) => void;
  getAltText?: () => string;
  setWidthAndHeight?: (width: number | "inherit", height: number | "inherit") => void;
  __src?: string;
  __altText?: string;
  __width?: number | "inherit";
  __height?: number | "inherit";
}

function defaultGetImage(node: LexicalNode): LexicalImageInfo | null {
  const duck = node as DuckImageNode;
  const src = typeof duck.getSrc === "function" ? duck.getSrc() : typeof duck.__src === "string" ? duck.__src : "";
  if (!src || /^data:image\/svg\+xml/i.test(src)) return null;
  const alt = typeof duck.getAltText === "function" ? duck.getAltText() : typeof duck.__altText === "string" ? duck.__altText : "";
  const width = typeof duck.__width === "number" ? duck.__width : undefined;
  const height = typeof duck.__height === "number" ? duck.__height : undefined;
  return { src, alt, width, height };
}

function defaultUpdateImage(node: LexicalNode, update: LexicalImageUpdate): void {
  const duck = node as DuckImageNode;
  if (typeof duck.setSrc === "function") {
    duck.setSrc(update.src);
  } else {
    const writable = duck.getWritable() as DuckImageNode;
    writable.__src = update.src;
  }
  if (typeof duck.__width === "number" && typeof duck.__height === "number" && duck.__width > 0 && duck.__height > 0) {
    const nextH = Math.round((duck.__width * update.height) / update.width);
    if (typeof duck.setWidthAndHeight === "function") {
      duck.setWidthAndHeight(duck.__width, nextH);
    } else {
      const writable = duck.getWritable() as DuckImageNode;
      writable.__height = nextH;
    }
  }
}

/**
 * Registers SnapApp Annotate on a Lexical editor instance.
 * Returns a cleanup function that removes all listeners, commands, and floating UI.
 */
export function registerImageEditor(editor: LexicalEditor, options: LexicalImageEditorOptions = {}): () => void {
  const kept = new Map<string, { from: string; state: AnnotationState }>();
  let busy = false;
  let disposed = false;

  const getImage = options.getImage ?? defaultGetImage;
  const updateImage = options.updateImage ?? defaultUpdateImage;
  const lang = options.editor?.language ?? (typeof document !== "undefined" ? document.documentElement.lang || navigator.language : "en");
  const label = options.label ?? labelIn(lang);

  const findNodeKeyForImg = (img: HTMLImageElement): NodeKey | null => {
    if (img.hasAttribute("data-lexical-managed-linebreak")) return null;
    let found: NodeKey | null = null;
    editor.read(() => {
      let el: HTMLElement | null = img;
      while (el) {
        const node = $getNearestNodeFromDOMNode(el);
        if (node && getImage(node)) {
          found = node.getKey();
          return;
        }
        el = el.parentElement;
      }
    });
    return found;
  };

  const openForKey = async (nodeKey: NodeKey): Promise<void> => {
    if (busy || disposed || !editor.isEditable()) return;
    let info: LexicalImageInfo | null = null;
    editor.read(() => {
      const node = $getNodeByKey(nodeKey);
      if (node) info = getImage(node);
    });
    if (!info) return;
    const { src, alt = "" } = info as LexicalImageInfo;
    if (!src) return;

    const own = options.editor ?? {};
    const again = kept.get(src);
    const from = again?.from ?? src;
    let told: unknown = null;
    const fail = (error: Error) => {
      if (error === told) return;
      told = error;
      if (options.onError) options.onError(error);
      else console.error("lexical-image-editor:", error);
    };

    let made = src;
    let savedFile: File | null = null;
    let result: AnnotateResult | null = null;
    busy = true;
    try {
      result = await annotate(await (options.load?.(from) ?? from), {
        tools: ["crop", "arrow", "box", "ellipse", "pen", "highlight", "text", "step", "redact"],
        ...own,
        state: again?.state ?? null,
        output: { type: typeOf(from), quality: 0.9, ...own.output },
        onSave: async ({ blob }) => {
          savedFile = new File([blob], nameOf(from, blob.type), { type: blob.type });
          made = options.upload ? await options.upload(savedFile, { src, alt }) : await asDataUrl(blob);
          if (!made) throw new Error("The upload returned no image URL.");
        },
        onError: (error) => { own.onError?.(error); fail(error); },
      });
    } catch (error) {
      fail(error as Error);
    } finally {
      busy = false;
    }

    if (!result || disposed || !savedFile) return;
    const finalFile = savedFile;
    const finalResult = result;
    editor.update(() => {
      const node = $getNodeByKey(nodeKey);
      if (!node || !node.isAttached()) return;
      updateImage(node, {
        src: made,
        width: finalResult.width,
        height: finalResult.height,
        file: finalFile,
        result: finalResult,
      });
    });

    if (finalResult.state.shapes.some((shape) => shape.kind === "redact")) {
      kept.delete(made);
    } else {
      kept.set(made, { from, state: finalResult.state });
    }
  };

  const unregisterCmd = editor.registerCommand(
    EDIT_IMAGE_COMMAND,
    (explicitKey) => {
      if (busy || !editor.isEditable()) return false;
      let key = explicitKey ?? null;
      if (!key) {
        editor.read(() => {
          const sel = $getSelection();
          if ($isNodeSelection(sel)) {
            for (const node of sel.getNodes()) {
              if (getImage(node)) {
                key = node.getKey();
                break;
              }
            }
          }
        });
      }
      if (!key) return false;
      void openForKey(key);
      return true;
    },
    COMMAND_PRIORITY_EDITOR,
  );

  // Floating pencil button on hovered / clicked image inside the editor root
  let btn: HTMLButtonElement | null = null;
  let activeImg: HTMLImageElement | null = null;
  let activeKey: NodeKey | null = null;
  let hideTimer: ReturnType<typeof setTimeout> | null = null;

  const hideButton = () => {
    if (btn) btn.style.display = "none";
    activeImg = null;
    activeKey = null;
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

  const showButtonFor = (img: HTMLImageElement) => {
    if (options.button === false || !editor.isEditable() || busy) return;
    const key = findNodeKeyForImg(img);
    if (!key) return;
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
    if (!btn) {
      btn = document.createElement("button");
      btn.type = "button";
      btn.className = "lexical-edit-image-btn";
      btn.title = label;
      btn.setAttribute("aria-label", label);
      btn.innerHTML = ICON_SVG;
      btn.style.cssText = "position:fixed;z-index:40;display:none;align-items:center;justify-content:center;width:30px;height:30px;border:none;border-radius:9999px;background:rgba(15,23,42,0.82);color:#fff;cursor:pointer;padding:0;box-shadow:0 2px 6px rgba(0,0,0,0.22);";
      btn.addEventListener("mouseenter", () => { if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; } });
      btn.addEventListener("mouseleave", () => { hideTimer = setTimeout(hideButton, 160); });
      btn.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        const k = activeKey;
        hideButton();
        if (k) editor.dispatchCommand(EDIT_IMAGE_COMMAND, k);
      });
      document.body.appendChild(btn);
    }
    activeImg = img;
    activeKey = key;
    positionButton();
  };

  const onDblClick = (event: MouseEvent) => {
    if (options.doubleClick === false || !editor.isEditable()) return;
    const target = event.target as HTMLElement | null;
    if (!target || target.tagName !== "IMG") return;
    const key = findNodeKeyForImg(target as HTMLImageElement);
    if (key) {
      event.preventDefault();
      hideButton();
      editor.dispatchCommand(EDIT_IMAGE_COMMAND, key);
    }
  };

  const onMouseOver = (event: MouseEvent) => {
    const target = event.target as HTMLElement | null;
    if (target && target.tagName === "IMG") {
      showButtonFor(target as HTMLImageElement);
    }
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

  let currentRoot: HTMLElement | null = null;
  const detachRoot = (root: HTMLElement | null) => {
    if (!root) return;
    root.removeEventListener("dblclick", onDblClick);
    root.removeEventListener("mouseover", onMouseOver);
    root.removeEventListener("mouseout", onMouseOut);
    root.removeEventListener("click", onClick);
  };
  const attachRoot = (root: HTMLElement | null) => {
    if (!root) return;
    root.addEventListener("dblclick", onDblClick);
    root.addEventListener("mouseover", onMouseOver);
    root.addEventListener("mouseout", onMouseOut);
    root.addEventListener("click", onClick);
  };

  const unregisterRoot = editor.registerRootListener((nextRoot, prevRoot) => {
    detachRoot(prevRoot);
    currentRoot = nextRoot;
    attachRoot(nextRoot);
    if (!nextRoot) hideButton();
  });

  if (typeof window !== "undefined") {
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
  }

  return () => {
    disposed = true;
    if (hideTimer) clearTimeout(hideTimer);
    unregisterCmd();
    unregisterRoot();
    detachRoot(currentRoot);
    if (typeof window !== "undefined") {
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
    }
    btn?.remove();
    btn = null;
  };
}

export default registerImageEditor;
