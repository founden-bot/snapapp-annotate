/**
 * Slate & slate-react image editor plugin: crop, rotate, annotate and safely redact images
 * inside any Slate editor with SnapApp Annotate. Uses Editor.pathRef to stay safe across
 * concurrent edits, writes updates in one Transforms.setNodes step for single-step undo,
 * and ships <EditableImage />, useImageEditor() and withImageEditor().
 */
import React, { useCallback, useState, type CSSProperties, type ReactNode } from "react";
import { Editor, Element, Node, Path, Transforms } from "slate";
import { ReactEditor, useReadOnly, useSlateStatic, type RenderElementProps } from "slate-react";
import { annotate, type AnnotateResult, type AnnotationState, type AnnotatorOptions } from "snapapp-annotate";

export type { AnnotateResult, AnnotatorOptions } from "snapapp-annotate";

export interface SlateImageElement {
  type?: string;
  url?: string;
  src?: string;
  alt?: string;
  width?: number;
  height?: number;
  [key: string]: unknown;
}

export interface SlateImageEditorOptions {
  /** Saves the edited image and returns its URL. Without it, the image is stored as a data URL. */
  upload?: (file: File, about: { src: string; element: SlateImageElement; path: Path }) => string | Promise<string>;
  /** Options forwarded to snapapp-annotate (tools, cropRatios, language, colors, licenseKey, output). */
  editor?: Omit<AnnotatorOptions, "onSave" | "onCancel" | "state">;
  /** Element `type` values recognized as images. Default: ["image"]. */
  types?: string[];
  /** Property holding the image URL on the Slate element. Auto-detects `url` or `src` when omitted. */
  urlKey?: string;
  /** Label/tooltip for the floating Edit image button. Default: "Edit image" (localized). */
  label?: string;
  /** Show a floating Edit image pencil button when hovering an image. Default: true. */
  button?: boolean;
  /** Open the editor on double-clicking an image. Default: true. */
  doubleClick?: boolean;
  /** Resolve a cross-origin image URL or Blob before opening the editor. */
  load?: (src: string) => string | Blob | Promise<string | Blob>;
  /** Called if an image fails to open or upload. Default: console.error. */
  onError?: (error: Error) => void;
}

export type ImageEditorSlate<T extends Editor = Editor> = T & {
  editImage: (at?: Path | SlateImageElement) => Promise<boolean>;
};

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

const editorMemory = new WeakMap<Editor, Map<string, { from: string; state: AnnotationState }>>();
const editorBusy = new WeakSet<Editor>();

function getMemory(editor: Editor) {
  let map = editorMemory.get(editor);
  if (!map) {
    map = new Map();
    editorMemory.set(editor, map);
  }
  return map;
}

function getSrcKey(el: SlateImageElement, explicit?: string): string {
  if (explicit) return explicit;
  if (typeof el.url === "string") return "url";
  if (typeof el.src === "string") return "src";
  return "url";
}

function resolveTarget(
  editor: Editor,
  at: Path | SlateImageElement | undefined,
  types: string[],
): { path: Path; element: SlateImageElement } | null {
  if (Array.isArray(at)) {
    if (!Node.has(editor, at)) return null;
    const node = Node.get(editor, at);
    if (!Element.isElement(node)) return null;
    const el = node as unknown as SlateImageElement;
    if (el.type && !types.includes(el.type)) return null;
    return { path: at, element: el };
  }
  if (at && typeof at === "object") {
    try {
      const path = ReactEditor.findPath(editor as unknown as ReactEditor, at as unknown as Node);
      return { path, element: at };
    } catch {
      return null;
    }
  }
  const match = Editor.nodes(editor, {
    match: (n) => Element.isElement(n) && types.includes(String((n as unknown as SlateImageElement).type ?? "")),
  }).next();
  if (match.done || !match.value) return null;
  return { path: match.value[1], element: match.value[0] as unknown as SlateImageElement };
}

/**
 * Opens SnapApp Annotate for a Slate image element (by Path, Element, or current selection)
 * and writes the updated URL and proportional height back in one Transforms.setNodes step.
 */
export async function editSlateImage(
  editor: Editor,
  at?: Path | SlateImageElement,
  options: SlateImageEditorOptions = {},
): Promise<boolean> {
  if (editorBusy.has(editor)) return false;
  const types = options.types && options.types.length > 0 ? options.types : ["image"];
  const target = resolveTarget(editor, at, types);
  if (!target) return false;

  const key = getSrcKey(target.element, options.urlKey);
  const src = target.element[key];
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
    else console.error("slate-image-editor:", error);
  };

  const pathRef = Editor.pathRef(editor, target.path);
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
        const currentPath = pathRef.current ?? target.path;
        made = options.upload
          ? await options.upload(file, { src, element: target.element, path: currentPath })
          : await asDataUrl(blob);
        if (!made) throw new Error("The upload returned no image URL.");
      },
      onError: (error) => { own.onError?.(error); fail(error); },
    });
  } catch (error) {
    fail(error as Error);
  } finally {
    editorBusy.delete(editor);
  }

  const latestPath = pathRef.unref();
  if (!result) return false;
  if (!latestPath || !Node.has(editor, latestPath)) {
    fail(new Error("The image was removed while it was being edited."));
    return false;
  }

  const currentNode = Node.get(editor, latestPath);
  if (!Element.isElement(currentNode)) return false;
  const currentEl = currentNode as unknown as SlateImageElement;
  if (currentEl[key] !== src) {
    fail(new Error("The image was replaced while it was being edited."));
    return false;
  }

  const patch: Record<string, unknown> = { [key]: made };
  const width = Number(currentEl.width);
  const height = Number(currentEl.height);
  if (width > 0 && height > 0) {
    patch.height = Math.round((width * result.height) / result.width);
  }

  Transforms.setNodes(editor, patch as unknown as Partial<Element>, { at: latestPath });

  if (result.state.shapes.some((shape) => shape.kind === "redact")) {
    kept.delete(made);
  } else {
    kept.set(made, { from, state: result.state });
  }
  return true;
}

/**
 * Slate editor plugin wrapper: adds `editor.editImage(at?)` and marks configured image element types as void.
 */
export function withImageEditor<T extends Editor>(
  editor: T,
  options: SlateImageEditorOptions = {},
): ImageEditorSlate<T> {
  const types = options.types && options.types.length > 0 ? options.types : ["image"];
  const { isVoid } = editor;
  editor.isVoid = (element) => {
    const type = String((element as unknown as SlateImageElement).type ?? "");
    return types.includes(type) ? true : isVoid(element);
  };
  const augmented = editor as ImageEditorSlate<T>;
  augmented.editImage = (at?: Path | SlateImageElement) => editSlateImage(editor, at, options);
  return augmented;
}

/**
 * React hook for custom Slate `renderElement` image components.
 */
export function useImageEditor(options: SlateImageEditorOptions = {}) {
  const editor = useSlateStatic();
  const readOnly = useReadOnly();
  const [editing, setEditing] = useState(false);

  const editImage = useCallback(async (at?: Path | SlateImageElement): Promise<boolean> => {
    if (readOnly) return false;
    setEditing(true);
    try {
      return await editSlateImage(editor, at, options);
    } finally {
      setEditing(false);
    }
  }, [editor, readOnly, options]);

  return { editImage, editing, readOnly };
}

export interface EditableImageProps {
  attributes: RenderElementProps["attributes"];
  children: ReactNode;
  element: SlateImageElement;
  options?: SlateImageEditorOptions;
  className?: string;
  imgClassName?: string;
  imgStyle?: CSSProperties;
}

const pencilIcon = React.createElement(
  "svg",
  { width: 15, height: 15, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true },
  React.createElement("path", { d: "M21.2 6.8a2.8 2.8 0 0 0-4-4L4 16l-1.5 5.5L8 20 21.2 6.8Z" }),
  React.createElement("path", { d: "m15 5 4 4" }),
);

/**
 * Drop-in Slate `renderElement` component for image void nodes. Shows a floating Edit image
 * pencil button on hover/focus and opens SnapApp Annotate on click or double-click.
 */
export function EditableImage({
  attributes,
  children,
  element,
  options = {},
  className,
  imgClassName,
  imgStyle,
}: EditableImageProps) {
  const { editImage, readOnly } = useImageEditor(options);
  const [hovered, setHovered] = useState(false);

  const key = getSrcKey(element, options.urlKey);
  const src = String(element[key] ?? "");
  const alt = typeof element.alt === "string" ? element.alt : "";
  const width = typeof element.width === "number" ? element.width : undefined;
  const height = typeof element.height === "number" ? element.height : undefined;
  const lang = options.editor?.language ?? (typeof document !== "undefined" ? document.documentElement.lang || navigator.language : "en");
  const label = options.label ?? labelIn(lang);
  const showButton = !readOnly && options.button !== false;

  return React.createElement(
    "div",
    {
      ...attributes,
      className,
      style: { margin: "12px 0" },
    },
    React.createElement(
      "div",
      {
        contentEditable: false,
        onMouseEnter: () => setHovered(true),
        onMouseLeave: () => setHovered(false),
        style: { position: "relative", display: "inline-block", maxWidth: "100%" },
      },
      React.createElement("img", {
        src,
        alt,
        width,
        height,
        className: imgClassName,
        style: { display: "block", maxWidth: "100%", borderRadius: 10, ...imgStyle },
        onDoubleClick: (event: React.MouseEvent) => {
          if (readOnly || options.doubleClick === false) return;
          event.preventDefault();
          void editImage(element);
        },
      }),
      showButton
        ? React.createElement(
            "button",
            {
              type: "button",
              className: "slate-edit-image-btn",
              title: label,
              "aria-label": label,
              onMouseDown: (event: React.MouseEvent) => event.preventDefault(),
              onClick: (event: React.MouseEvent) => {
                event.preventDefault();
                event.stopPropagation();
                void editImage(element);
              },
              style: {
                position: "absolute",
                top: 8,
                right: 8,
                zIndex: 10,
                display: hovered ? "inline-flex" : "none",
                alignItems: "center",
                justifyContent: "center",
                width: 30,
                height: 30,
                border: "none",
                borderRadius: 9999,
                background: "rgba(15,23,42,0.82)",
                color: "#fff",
                cursor: "pointer",
                padding: 0,
                boxShadow: "0 2px 6px rgba(0,0,0,0.22)",
              },
            },
            pencilIcon,
          )
        : null,
    ),
    children,
  );
}

export default withImageEditor;
