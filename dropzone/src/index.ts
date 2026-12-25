/**
 * Dropzone (v5 and v6) plugin: crop, rotate, annotate and safely redact images
 * before upload with SnapApp Annotate. Provides both `attachImageEditor(dropzone, options)`
 * (per-thumbnail Edit button + automatic upload replacement) and `createTransformFile(options)`
 * (Dropzone's built-in transformFile hook).
 */
import { annotate, type AnnotateResult, type AnnotationState, type AnnotatorOptions } from "snapapp-annotate";

export type { AnnotatorOptions } from "snapapp-annotate";

export interface DropzoneFileLike extends File {
  previewElement?: HTMLElement | null;
  status?: string;
  accepted?: boolean;
}

export interface DropzoneLike {
  options: {
    transformFile?: (file: DropzoneFileLike, done: (file: File | Blob) => void) => void;
    [key: string]: unknown;
  };
  files: DropzoneFileLike[];
  on(event: string, listener: (...args: unknown[]) => void): unknown;
  off?(event: string, listener: (...args: unknown[]) => void): unknown;
  emit?(event: string, ...args: unknown[]): unknown;
  removeFile(file: DropzoneFileLike): void;
  createThumbnailFromUrl?(file: DropzoneFileLike, width?: number, height?: number, crop?: string, crossOrigin?: string, callback?: () => void): void;
}

export interface DropzoneImageEditorOptions {
  /** Options forwarded to snapapp-annotate (tools, cropRatios, language, colors, licenseKey, output). */
  editor?: Omit<AnnotatorOptions, "onSave" | "onCancel" | "state">;
  /** Open the editor automatically as soon as an image is added. Default: false. */
  openOnAdd?: boolean;
  /** Remove an auto-opened file when the user cancels. Default: true. */
  removeOnCancel?: boolean;
  /** Accessible label / tooltip for the Edit button added to each image preview. Default: "Edit image" (localized). */
  label?: string;
  /** Called after an image is edited and saved. */
  onEdit?: (edited: File, original: DropzoneFileLike, result: AnnotateResult) => void;
  /** Called if editing fails. Default: console.error. */
  onError?: (error: Error, file: DropzoneFileLike) => void;
}

export interface TransformFileOptions {
  /** Options forwarded to snapapp-annotate. */
  editor?: Omit<AnnotatorOptions, "onSave" | "onCancel" | "state">;
  /** Called after an image is edited. */
  onEdit?: (edited: File, original: DropzoneFileLike, result: AnnotateResult) => void;
  /** Called if the user cancels the editor. Default: cancels upload by passing null / removing file when Dropzone instance is bound. */
  onCancel?: (file: DropzoneFileLike) => void;
  /** Called if editing fails. Default: console.error. */
  onError?: (error: Error, file: DropzoneFileLike) => void;
}

export interface DropzoneImageEditorController {
  /** Opens the editor for a queued Dropzone image file. Returns the edited File, or null if canceled. */
  edit(file: DropzoneFileLike): Promise<File | null>;
  /** Returns the latest edited File for a Dropzone file, or the original file if unedited. */
  getEditedFile(file: DropzoneFileLike): File;
  /** Removes listeners and injected buttons. */
  destroy(): void;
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

const ICON_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21.2 6.8a2.8 2.8 0 0 0-4-4L4 16l-1.5 5.5L8 20 21.2 6.8Z"/><path d="m15 5 4 4"/></svg>';

const isEditableImage = (file: Blob | File | null | undefined): boolean => {
  if (!file) return false;
  const type = (file.type || "").toLowerCase();
  if (type.startsWith("image/") && type !== "image/svg+xml") return true;
  if (!type && "name" in file && typeof file.name === "string") {
    return /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(file.name);
  }
  return false;
};

const outputType = (file: File): "image/png" | "image/jpeg" | "image/webp" => {
  const t = (file.type || "").toLowerCase();
  if (t === "image/jpeg" || t === "image/jpg") return "image/jpeg";
  if (t === "image/webp") return "image/webp";
  return "image/png";
};

const outputName = (name: string, type: string): string => {
  const ext = type === "image/jpeg" ? "jpg" : type.slice(6);
  const bare = (name || "image").replace(/\.\w+$/, "");
  return `${bare}.${ext}`;
};

const asDataUrl = (blob: Blob): Promise<string> => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result as string);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

/**
 * Returns a Dropzone `transformFile(file, done)` callback that opens SnapApp Annotate
 * for every image before Dropzone uploads it. Non-image files pass straight through.
 */
export function createTransformFile(options: TransformFileOptions = {}): (this: DropzoneLike | void, file: DropzoneFileLike, done: (file: File | Blob) => void) => void {
  let queue: Promise<void> = Promise.resolve();
  return function transformFile(this: DropzoneLike | void, file: DropzoneFileLike, done: (file: File | Blob) => void): void {
    if (!isEditableImage(file)) {
      done(file);
      return;
    }
    const dz = this;
    queue = queue.then(async () => {
      const own = options.editor ?? {};
      let told: unknown = null;
      const fail = (error: Error) => {
        if (error === told) return;
        told = error;
        if (options.onError) options.onError(error, file);
        else console.error("dropzone-image-editor:", error);
      };
      try {
        const result = await annotate(file, {
          tools: ["crop", "arrow", "box", "ellipse", "pen", "highlight", "text", "step", "redact"],
          ...own,
          output: { type: outputType(file), quality: 0.9, ...own.output },
          onError: (error) => { own.onError?.(error); fail(error); },
        });
        if (!result) {
          if (options.onCancel) {
            options.onCancel(file);
          } else if (dz && typeof dz.removeFile === "function") {
            dz.removeFile(file);
          }
          return;
        }
        const edited = new File([result.blob], outputName(file.name, result.blob.type), {
          type: result.blob.type,
          lastModified: Date.now(),
        });
        options.onEdit?.(edited, file, result);
        done(edited);
      } catch (error) {
        fail(error as Error);
      }
    });
  };
}

/**
 * Attaches SnapApp Annotate to a Dropzone instance: adds an "Edit image" button to each
 * image thumbnail preview, updates the thumbnail on save, supports re-editing until
 * redacted, and ensures Dropzone uploads the edited file when the queue processes.
 */
export function attachImageEditor(dropzone: DropzoneLike, options: DropzoneImageEditorOptions = {}): DropzoneImageEditorController {
  const editedFiles = new WeakMap<DropzoneFileLike, File>();
  const keptState = new WeakMap<DropzoneFileLike, { from: File; state: AnnotationState }>();
  const buttons = new WeakMap<DropzoneFileLike, HTMLButtonElement>();
  let queue: Promise<void> = Promise.resolve();
  let destroyed = false;

  const lang = options.editor?.language ?? (typeof document !== "undefined" ? document.documentElement.lang || navigator.language : "en");
  const label = options.label ?? labelIn(lang);

  const prevTransform = dropzone.options.transformFile;
  dropzone.options.transformFile = function wrappedTransform(file: DropzoneFileLike, done: (file: File | Blob) => void) {
    const edited = editedFiles.get(file);
    if (edited) {
      if (prevTransform) {
        prevTransform.call(dropzone, edited as unknown as DropzoneFileLike, done);
      } else {
        done(edited);
      }
      return;
    }
    if (prevTransform) {
      prevTransform.call(dropzone, file, done);
    } else {
      done(file);
    }
  };

  const runEdit = async (file: DropzoneFileLike, fromAutoOpen: boolean): Promise<File | null> => {
    if (destroyed || !isEditableImage(file)) return null;
    if (!dropzone.files.includes(file)) return null;

    const own = options.editor ?? {};
    const again = keptState.get(file);
    const source: File = again?.from ?? editedFiles.get(file) ?? file;
    let told: unknown = null;
    const fail = (error: Error) => {
      if (error === told) return;
      told = error;
      if (options.onError) options.onError(error, file);
      else console.error("dropzone-image-editor:", error);
    };

    let result: AnnotateResult | null = null;
    try {
      result = await annotate(source, {
        tools: ["crop", "arrow", "box", "ellipse", "pen", "highlight", "text", "step", "redact"],
        ...own,
        state: again?.state ?? null,
        output: { type: outputType(source), quality: 0.9, ...own.output },
        onError: (error) => { own.onError?.(error); fail(error); },
      });
    } catch (error) {
      fail(error as Error);
      return null;
    }

    if (destroyed || !dropzone.files.includes(file)) return null;
    if (!result) {
      if (fromAutoOpen && options.removeOnCancel !== false) {
        dropzone.removeFile(file);
      }
      return null;
    }

    const edited = new File([result.blob], outputName(file.name, result.blob.type), {
      type: result.blob.type,
      lastModified: Date.now(),
    });
    editedFiles.set(file, edited);

    if (result.state.shapes.some((shape) => shape.kind === "redact")) {
      keptState.delete(file);
    } else {
      keptState.set(file, { from: source, state: result.state });
    }

    try {
      const dataUrl = await asDataUrl(result.blob);
      dropzone.emit?.("thumbnail", file, dataUrl);
      const img = file.previewElement?.querySelector("img");
      if (img) img.src = dataUrl;
    } catch {
      /* thumbnail refresh is best-effort */
    }

    options.onEdit?.(edited, file, result);
    return edited;
  };

  const edit = (file: DropzoneFileLike): Promise<File | null> => {
    let out: File | null = null;
    queue = queue.then(async () => {
      out = await runEdit(file, false);
    });
    return queue.then(() => out);
  };

  const addButton = (file: DropzoneFileLike) => {
    if (destroyed || !isEditableImage(file) || !file.previewElement || buttons.has(file)) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "dz-edit-image";
    btn.title = label;
    btn.setAttribute("aria-label", label);
    btn.innerHTML = ICON_SVG;
    btn.style.cssText = "position:absolute;top:6px;right:6px;z-index:30;display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border:none;border-radius:9999px;background:rgba(15,23,42,0.78);color:#fff;cursor:pointer;padding:0;";
    btn.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      void edit(file);
    });
    const host = file.previewElement;
    if (getComputedStyle(host).position === "static") {
      host.style.position = "relative";
    }
    host.appendChild(btn);
    buttons.set(file, btn);
  };

  const onAdded = (raw: unknown) => {
    const file = raw as DropzoneFileLike;
    addButton(file);
    if (options.openOnAdd && isEditableImage(file)) {
      queue = queue.then(async () => {
        await runEdit(file, true);
      });
    }
  };

  const onRemoved = (raw: unknown) => {
    const file = raw as DropzoneFileLike;
    editedFiles.delete(file);
    keptState.delete(file);
    const btn = buttons.get(file);
    if (btn) {
      btn.remove();
      buttons.delete(file);
    }
  };

  dropzone.on("addedfile", onAdded);
  dropzone.on("removedfile", onRemoved);
  for (const existing of dropzone.files) addButton(existing);

  return {
    edit,
    getEditedFile: (file) => editedFiles.get(file) ?? file,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      dropzone.off?.("addedfile", onAdded);
      dropzone.off?.("removedfile", onRemoved);
      dropzone.options.transformFile = prevTransform;
      for (const file of dropzone.files) {
        const btn = buttons.get(file);
        if (btn) { btn.remove(); buttons.delete(file); }
      }
    },
  };
}

export default attachImageEditor;
