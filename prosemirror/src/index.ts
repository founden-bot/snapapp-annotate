/**
 * ProseMirror image editor plugin: crop, rotate, annotate and safely redact images inside
 * any ProseMirror editor with SnapApp Annotate. Tracks image positions through concurrent
 * transactions via tr.mapping, updates in one undoable transaction, and adds a floating
 * Edit image button plus double-click and programmatic editImageAt() triggers.
 */
import type { Attrs, Node as ProseMirrorNode } from "prosemirror-model";
import { NodeSelection, Plugin, PluginKey, type EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { annotate, type AnnotateResult, type AnnotationState, type AnnotatorOptions } from "snapapp-annotate";

export type { AnnotateResult, AnnotatorOptions } from "snapapp-annotate";

export interface ProseMirrorImageEditorOptions {
  /** Saves the edited image and returns its URL. Without it, the image is stored as a data URL. */
  upload?: (file: File, about: { src: string; attrs: Attrs; view: EditorView }) => string | Promise<string>;
  /** Options forwarded to snapapp-annotate (tools, cropRatios, language, colors, licenseKey, output). */
  editor?: Omit<AnnotatorOptions, "onSave" | "onCancel" | "state">;
  /** Names of ProseMirror image node types to handle. Default: ["image"]. */
  types?: string[];
  /** Attribute name that holds the image URL. Default: "src". */
  srcAttr?: string;
  /** Label/tooltip for the floating Edit image button. Default: "Edit image" (localized). */
  label?: string;
  /** Show a floating Edit image pencil button when hovering or clicking an image. Default: true. */
  button?: boolean;
  /** Open the editor on double-clicking an image. Default: true. */
  doubleClick?: boolean;
  /** Resolve a cross-origin image URL or Blob before opening the editor. */
  load?: (src: string) => string | Blob | Promise<string | Blob>;
  /** Called if an image fails to open or upload. Default: console.error. */
  onError?: (error: Error) => void;
}

interface PluginState {
  editingPos: number | null;
}

interface InternalRef {
  openAt: (view: EditorView, pos?: number) => boolean;
}

/** Tracks the document position of an image currently open in SnapApp Annotate across concurrent transactions. */
export const imageEditorKey = new PluginKey<PluginState>("prosemirrorImageEditor");

const viewControllers = new WeakMap<EditorView, InternalRef>();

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

function findImagePos(state: EditorState, types: string[], srcAttr: string, explicitPos?: number): { pos: number; node: ProseMirrorNode } | null {
  const candidate = explicitPos ?? (state.selection instanceof NodeSelection ? state.selection.from : -1);
  if (candidate < 0 || candidate > state.doc.content.size) return null;
  const node = state.doc.nodeAt(candidate);
  if (!node || !types.includes(node.type.name)) return null;
  const src = node.attrs[srcAttr];
  if (typeof src !== "string" || !src || /^data:image\/svg\+xml/i.test(src)) return null;
  return { pos: candidate, node };
}

/**
 * Opens SnapApp Annotate for the currently selected image node (or the image at `pos`)
 * in a ProseMirror EditorView that has `imageEditor()` installed.
 */
export function editImageAt(view: EditorView, pos?: number): boolean {
  const ctrl = viewControllers.get(view);
  return ctrl ? ctrl.openAt(view, pos) : false;
}

/**
 * Creates a ProseMirror plugin that attaches SnapApp Annotate to image nodes in the document.
 */
export function imageEditor(options: ProseMirrorImageEditorOptions = {}): Plugin<PluginState> {
  const types = options.types && options.types.length > 0 ? options.types : ["image"];
  const srcAttr = options.srcAttr ?? "src";
  const kept = new Map<string, { from: string; state: AnnotationState }>();

  const lang = options.editor?.language ?? (typeof document !== "undefined" ? document.documentElement.lang || navigator.language : "en");
  const label = options.label ?? labelIn(lang);

  async function runEdit(view: EditorView, node: ProseMirrorNode): Promise<void> {
    const src = node.attrs[srcAttr] as string;
    const again = kept.get(src);
    const from = again?.from ?? src;
    const own = options.editor ?? {};
    let told: unknown = null;
    const fail = (error: Error) => {
      if (error === told) return;
      told = error;
      if (options.onError) options.onError(error);
      else console.error("prosemirror-image-editor:", error);
    };

    let made = src;
    let result: AnnotateResult | null = null;
    try {
      result = await annotate(await (options.load?.(from) ?? from), {
        tools: ["crop", "arrow", "box", "ellipse", "pen", "highlight", "text", "step", "redact"],
        ...own,
        state: again?.state ?? null,
        output: { type: typeOf(from), quality: 0.9, ...own.output },
        onSave: async ({ blob }) => {
          const file = new File([blob], nameOf(from, blob.type), { type: blob.type });
          made = options.upload ? await options.upload(file, { src, attrs: node.attrs, view }) : await asDataUrl(blob);
          if (!made) throw new Error("The upload returned no image URL.");
        },
        onError: (error) => { own.onError?.(error); fail(error); },
      });
    } catch (error) {
      fail(error as Error);
    }

    if (view.isDestroyed) return;
    const pluginState = imageEditorKey.getState(view.state);
    const at = pluginState?.editingPos ?? null;
    const now = at === null ? null : view.state.doc.nodeAt(at);
    const tr = view.state.tr.setMeta(imageEditorKey, null);

    if (result && at !== null && now && now.type === node.type && now.attrs[srcAttr] === src) {
      const nextAttrs: Record<string, unknown> = { ...now.attrs, [srcAttr]: made };
      const specAttrs = now.type.spec.attrs ?? {};
      const width = Number(now.attrs.width);
      const height = Number(now.attrs.height);
      if ("height" in specAttrs && width > 0 && height > 0) {
        nextAttrs.height = Math.round((width * result.height) / result.width);
      }
      tr.setNodeMarkup(at, undefined, nextAttrs);
      if (result.state.shapes.some((shape) => shape.kind === "redact")) {
        kept.delete(made);
      } else {
        kept.set(made, { from, state: result.state });
      }
    } else if (result) {
      fail(new Error("The image was removed or replaced while it was being edited."));
    }

    view.dispatch(tr);
    view.focus();
  }

  return new Plugin<PluginState>({
    key: imageEditorKey,
    state: {
      init: () => ({ editingPos: null }),
      apply(tr, value) {
        const meta = tr.getMeta(imageEditorKey) as number | null | undefined;
        let editingPos = meta !== undefined ? meta : value.editingPos;
        if (editingPos === null) return { editingPos: null };
        const moved = tr.mapping.mapResult(editingPos, 1);
        return { editingPos: moved.deletedAfter ? null : moved.pos };
      },
    },
    view(editorView) {
      let btn: HTMLButtonElement | null = null;
      let activeImg: HTMLImageElement | null = null;
      let activePos: number | null = null;
      let hideTimer: ReturnType<typeof setTimeout> | null = null;

      const hideButton = () => {
        if (btn) btn.style.display = "none";
        activeImg = null;
        activePos = null;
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

      const findPosForImg = (img: HTMLImageElement): number | null => {
        try {
          const near = editorView.posAtDOM(img, 0);
          for (const candidate of [near, near - 1]) {
            if (findImagePos(editorView.state, types, srcAttr, candidate)) return candidate;
          }
        } catch {
          return null;
        }
        return null;
      };

      const openAt = (view: EditorView, explicitPos?: number): boolean => {
        if (!view.editable) return false;
        if (imageEditorKey.getState(view.state)?.editingPos != null) return false;
        const found = findImagePos(view.state, types, srcAttr, explicitPos);
        if (!found) return false;
        hideButton();
        view.dispatch(view.state.tr.setMeta(imageEditorKey, found.pos));
        queueMicrotask(() => void runEdit(view, found.node));
        return true;
      };

      viewControllers.set(editorView, { openAt });

      const showButtonFor = (img: HTMLImageElement) => {
        if (options.button === false || !editorView.editable) return;
        if (imageEditorKey.getState(editorView.state)?.editingPos != null) return;
        const pos = findPosForImg(img);
        if (pos === null) return;
        if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
        if (!btn) {
          btn = document.createElement("button");
          btn.type = "button";
          btn.className = "pm-edit-image-btn";
          btn.title = label;
          btn.setAttribute("aria-label", label);
          btn.innerHTML = ICON_SVG;
          btn.style.cssText = "position:fixed;z-index:40;display:none;align-items:center;justify-content:center;width:30px;height:30px;border:none;border-radius:9999px;background:rgba(15,23,42,0.82);color:#fff;cursor:pointer;padding:0;box-shadow:0 2px 6px rgba(0,0,0,0.22);";
          btn.addEventListener("mouseenter", () => { if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; } });
          btn.addEventListener("mouseleave", () => { hideTimer = setTimeout(hideButton, 160); });
          btn.addEventListener("click", (event) => {
            event.preventDefault();
            event.stopPropagation();
            const targetPos = activePos;
            hideButton();
            if (targetPos !== null) openAt(editorView, targetPos);
          });
          document.body.appendChild(btn);
        }
        activeImg = img;
        activePos = pos;
        positionButton();
      };

      const onDblClick = (event: MouseEvent) => {
        if (options.doubleClick === false || !editorView.editable) return;
        const target = event.target as HTMLElement | null;
        if (!target || target.tagName !== "IMG") return;
        const pos = findPosForImg(target as HTMLImageElement);
        if (pos !== null && openAt(editorView, pos)) {
          event.preventDefault();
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

      editorView.dom.addEventListener("dblclick", onDblClick, true);
      editorView.dom.addEventListener("mouseover", onMouseOver);
      editorView.dom.addEventListener("mouseout", onMouseOut);
      editorView.dom.addEventListener("click", onClick);
      if (typeof window !== "undefined") {
        window.addEventListener("scroll", onScrollOrResize, true);
        window.addEventListener("resize", onScrollOrResize);
      }

      return {
        update() {
          if (activeImg) positionButton();
        },
        destroy() {
          viewControllers.delete(editorView);
          if (hideTimer) clearTimeout(hideTimer);
          editorView.dom.removeEventListener("dblclick", onDblClick, true);
          editorView.dom.removeEventListener("mouseover", onMouseOver);
          editorView.dom.removeEventListener("mouseout", onMouseOut);
          editorView.dom.removeEventListener("click", onClick);
          if (typeof window !== "undefined") {
            window.removeEventListener("scroll", onScrollOrResize, true);
            window.removeEventListener("resize", onScrollOrResize);
          }
          btn?.remove();
          btn = null;
        },
      };
    },
  });
}

export default imageEditor;
