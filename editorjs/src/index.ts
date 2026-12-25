/**
 * Editor.js Block Tune (`ImageEditorTune`): crop, rotate, annotate and safely redact images
 * inside @editorjs/image, @editorjs/simple-image, or any custom Editor.js image block with
 * SnapApp Annotate.
 */
import { annotate, type AnnotateResult, type AnnotationState, type AnnotatorOptions } from "snapapp-annotate";

export type { AnnotatorOptions } from "snapapp-annotate";

export interface EditorJSImageInfo {
  src: string;
  caption?: string;
}

export interface EditorJSImageUpdate {
  src: string;
  width: number;
  height: number;
  file: File;
  result: AnnotateResult;
}

export type EditorJSUploadResult = string | { success?: number; file?: { url?: string }; url?: string };

export interface EditorJSImageEditorConfig {
  /** Uploads the edited File and returns its URL (or an Editor.js `{ success: 1, file: { url } }` object). */
  upload?: (file: File, about: { src: string; caption: string; blockId: string }) => EditorJSUploadResult | Promise<EditorJSUploadResult>;
  /** Options forwarded to snapapp-annotate (tools, cropRatios, language, colors, licenseKey, output). */
  editor?: Omit<AnnotatorOptions, "onSave" | "onCancel" | "state">;
  /** Label in the Block Tune menu and hover button tooltip. Default: localized "Edit image". */
  label?: string;
  /** Show a floating pencil button when hovering or clicking an image in the block. Default: true. */
  button?: boolean;
  /** Open the editor on double-clicking the image. Default: true. */
  doubleClick?: boolean;
  /** Read image metadata from a custom block's saved data. Auto-detects @editorjs/image and @editorjs/simple-image by default. */
  getImage?: (data: Record<string, unknown>, img: HTMLImageElement | null) => EditorJSImageInfo | null;
  /** Produce the updated block data passed to api.blocks.update(block.id, nextData). */
  updateImage?: (data: Record<string, unknown>, update: EditorJSImageUpdate) => Record<string, unknown>;
  /** Resolve a cross-origin or authenticated image URL/Blob before opening the editor. */
  load?: (src: string) => string | Blob | Promise<string | Blob>;
  /** Called if loading or uploading fails. Default: console.error. */
  onError?: (error: Error) => void;
}

interface EditorJSBlockAPI {
  id: string;
  name: string;
  holder: HTMLElement;
  save(): Promise<{ data: Record<string, unknown> } | void>;
}

interface EditorJSAPI {
  blocks: {
    update(id: string, data?: Record<string, unknown>): Promise<unknown>;
  };
  readOnly?: {
    isEnabled: boolean;
  };
}

interface EditorJSBlockTuneConstructorArgs {
  api: EditorJSAPI;
  data?: unknown;
  config?: EditorJSImageEditorConfig;
  block: EditorJSBlockAPI;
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

const ICON_SVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21.2 6.8a2.8 2.8 0 0 0-4-4L4 16l-1.5 5.5L8 20 21.2 6.8Z"/><path d="m15 5 4 4"/></svg>';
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

const extractUrl = (res: EditorJSUploadResult): string => {
  if (typeof res === "string") return res;
  if (res && typeof res === "object") {
    if (res.file && typeof res.file.url === "string") return res.file.url;
    if (typeof res.url === "string") return res.url;
  }
  return "";
};

function defaultGetImage(data: Record<string, unknown>, img: HTMLImageElement | null): EditorJSImageInfo | null {
  const fileObj = data.file && typeof data.file === "object" ? (data.file as Record<string, unknown>) : null;
  const fromFile = fileObj && typeof fileObj.url === "string" ? fileObj.url : "";
  const fromUrl = typeof data.url === "string" ? data.url : "";
  const fromDom = img?.getAttribute("src") || img?.src || "";
  const src = fromFile || fromUrl || fromDom;
  if (!src || /^data:image\/svg\+xml/i.test(src)) return null;
  const caption = typeof data.caption === "string" ? data.caption : "";
  return { src, caption };
}

function defaultUpdateImage(data: Record<string, unknown>, update: EditorJSImageUpdate): Record<string, unknown> {
  const fileObj = data.file && typeof data.file === "object" ? (data.file as Record<string, unknown>) : null;
  if (fileObj && "url" in fileObj) {
    return { ...data, file: { ...fileObj, url: update.src } };
  }
  if (typeof data.url === "string") {
    return { ...data, url: update.src };
  }
  return { ...data, file: { url: update.src } };
}

// Shared per-page edit history map so re-opening keeps original picture + vector shapes until redacted.
const kept = new Map<string, { from: string; state: AnnotationState }>();

/**
 * Editor.js Block Tune class. Register under `tools.imageEditor` and add `"imageEditor"` to
 * your image block's `tunes` array.
 */
export class ImageEditorTune {
  static get isTune(): boolean {
    return true;
  }

  private api: EditorJSAPI;
  private block: EditorJSBlockAPI;
  private config: EditorJSImageEditorConfig;
  private label: string;
  private busy = false;
  private wrapper: HTMLElement | null = null;
  private btn: HTMLButtonElement | null = null;
  private hideTimer: ReturnType<typeof setTimeout> | null = null;

  constructor({ api, config, block }: EditorJSBlockTuneConstructorArgs) {
    this.api = api;
    this.block = block;
    this.config = config ?? {};
    const lang = this.config.editor?.language ?? (typeof document !== "undefined" ? document.documentElement.lang || navigator.language : "en");
    this.label = this.config.label ?? labelIn(lang);
  }

  /** Renders the "Edit image" item inside the Editor.js Block Tune menu. */
  render(): { icon: string; label: string; onActivate: () => void; closeOnActivate: boolean } {
    return {
      icon: ICON_SVG,
      label: this.label,
      closeOnActivate: true,
      onActivate: () => {
        void this.open();
      },
    };
  }

  /** Wraps the block's DOM element to attach double-click and floating pencil button triggers. */
  wrap(blockContent: HTMLElement): HTMLElement {
    this.wrapper = blockContent;

    if (this.config.doubleClick !== false) {
      blockContent.addEventListener("dblclick", (event) => {
        const target = event.target as HTMLElement | null;
        if (!target || target.tagName !== "IMG") return;
        if (this.api.readOnly?.isEnabled) return;
        event.preventDefault();
        this.hideButton();
        void this.open(target as HTMLImageElement);
      });
    }

    if (this.config.button !== false) {
      blockContent.addEventListener("mouseover", (event) => {
        const target = event.target as HTMLElement | null;
        if (target && target.tagName === "IMG") this.showButton(target as HTMLImageElement);
      });
      blockContent.addEventListener("mouseout", (event) => {
        const target = event.target as HTMLElement | null;
        const related = event.relatedTarget as Node | null;
        if (target && target.tagName === "IMG" && (!this.btn || (related !== this.btn && !this.btn.contains(related)))) {
          this.hideTimer = setTimeout(() => this.hideButton(), 180);
        }
      });
      blockContent.addEventListener("click", (event) => {
        const target = event.target as HTMLElement | null;
        if (target && target.tagName === "IMG") this.showButton(target as HTMLImageElement);
      });
    }

    return blockContent;
  }

  /** Opens SnapApp Annotate for this Editor.js block's image. */
  async open(targetImg?: HTMLImageElement | null): Promise<boolean> {
    if (this.busy || this.api.readOnly?.isEnabled) return false;

    const saved = await this.block.save();
    const data: Record<string, unknown> = saved && saved.data && typeof saved.data === "object" ? { ...saved.data } : {};
    const img = targetImg ?? this.findImg();
    const getImage = this.config.getImage ?? defaultGetImage;
    const info = getImage(data, img);
    if (!info || !info.src) return false;

    const { src, caption = "" } = info;
    const own = this.config.editor ?? {};
    const again = kept.get(src);
    const from = again?.from ?? src;

    let told: unknown = null;
    const fail = (error: Error) => {
      if (error === told) return;
      told = error;
      if (this.config.onError) this.config.onError(error);
      else console.error("editorjs-image-editor:", error);
    };

    let made = src;
    let savedFile: File | null = null;
    let result: AnnotateResult | null = null;
    this.busy = true;
    try {
      result = await annotate(await (this.config.load?.(from) ?? from), {
        tools: ["crop", "arrow", "box", "ellipse", "pen", "highlight", "text", "step", "redact"],
        ...own,
        state: again?.state ?? null,
        output: { type: typeOf(from), quality: 0.9, ...own.output },
        onSave: async ({ blob }) => {
          savedFile = new File([blob], nameOf(from, blob.type), { type: blob.type });
          if (this.config.upload) {
            made = extractUrl(await this.config.upload(savedFile, { src, caption, blockId: this.block.id }));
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
      this.busy = false;
    }

    if (!result || !savedFile) return false;

    const updateImage = this.config.updateImage ?? defaultUpdateImage;
    const nextData = updateImage(data, {
      src: made,
      width: result.width,
      height: result.height,
      file: savedFile,
      result,
    });

    await this.api.blocks.update(this.block.id, nextData);

    if (result.state.shapes.some((shape) => shape.kind === "redact")) {
      kept.delete(made);
    } else {
      kept.set(made, { from, state: result.state });
    }
    return true;
  }

  save(): undefined {
    return undefined;
  }

  private findImg(): HTMLImageElement | null {
    return (this.wrapper?.querySelector("img") ?? this.block.holder?.querySelector("img") ?? null) as HTMLImageElement | null;
  }

  private showButton(img: HTMLImageElement): void {
    if (this.api.readOnly?.isEnabled || this.busy) return;
    if (/^data:image\/svg\+xml/i.test(img.getAttribute("src") || "")) return;
    if (this.hideTimer) { clearTimeout(this.hideTimer); this.hideTimer = null; }
    const rect = img.getBoundingClientRect();
    if (rect.width < 24 || rect.height < 24) return;

    if (!this.btn) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "editorjs-edit-image-btn";
      btn.title = this.label;
      btn.setAttribute("aria-label", this.label);
      btn.innerHTML = ICON_SVG;
      btn.style.cssText = "position:fixed;z-index:40;display:none;align-items:center;justify-content:center;width:30px;height:30px;border:none;border-radius:9999px;background:rgba(15,23,42,0.82);color:#fff;cursor:pointer;padding:0;box-shadow:0 2px 6px rgba(0,0,0,0.22);";
      btn.addEventListener("mouseenter", () => { if (this.hideTimer) { clearTimeout(this.hideTimer); this.hideTimer = null; } });
      btn.addEventListener("mouseleave", () => { this.hideTimer = setTimeout(() => this.hideButton(), 160); });
      btn.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        this.hideButton();
        void this.open(img);
      });
      document.body.appendChild(btn);
      this.btn = btn;
    }

    this.btn.style.display = "inline-flex";
    this.btn.style.top = `${Math.round(rect.top + 8)}px`;
    this.btn.style.left = `${Math.round(rect.right - 38)}px`;
  }

  private hideButton(): void {
    if (this.btn) {
      this.btn.remove();
      this.btn = null;
    }
  }
}

export default ImageEditorTune;
