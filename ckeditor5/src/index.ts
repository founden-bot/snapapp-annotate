/**
 * CKEditor 5 plugin: crop, rotate, annotate and safely redact images inside CKEditor 5
 * with SnapApp Annotate. Registers the `editImage` command and toolbar button (for
 * `image.toolbar` or main toolbar), supports double-click editing, integrates with
 * CKEditor 5's FileRepository upload adapter or a custom `upload(file)` callback,
 * and records every edit in one undo step.
 */
import { ButtonView, Command, Plugin, type Editor } from "ckeditor5";
import { annotate, type AnnotateResult, type AnnotationState, type AnnotatorOptions } from "snapapp-annotate";

export type { AnnotatorOptions } from "snapapp-annotate";

export interface ImageEditorOptions {
  /** Saves the edited image and returns its URL. Takes precedence over CKEditor's FileRepository adapter. */
  upload?: (file: File, about: { src: string; alt: string }) => string | Promise<string>;
  /** When `upload` is omitted, upload edited files through CKEditor's configured FileRepository adapter if present. Default: true. */
  useUploadAdapter?: boolean;
  /** Options forwarded to snapapp-annotate (tools, cropRatios, language, colors, licenseKey, output). */
  editor?: Omit<AnnotatorOptions, "onSave" | "onCancel" | "state">;
  /** Label/tooltip for the Edit image toolbar button. Default: "Edit image" (localized). */
  label?: string;
  /** Open the editor on double-clicking an image inside CKEditor 5. Default: true. */
  doubleClick?: boolean;
  /** Resolve a cross-origin image URL or Blob before opening the editor. */
  load?: (src: string) => string | Blob | Promise<string | Blob>;
  /** Called if an image fails to open or upload. Default: console.error. */
  onError?: (error: Error) => void;
}

declare module "ckeditor5" {
  interface EditorConfig {
    imageEditor?: ImageEditorOptions;
  }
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

const ICON_SVG = '<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg"><path d="M15.8 2.9a2.1 2.1 0 0 1 3 3l-9.9 9.9-4.1 1.1 1.1-4.1 9.9-9.9zm-8.6 10.6-.5 1.8 1.8-.5 8.9-8.9-1.3-1.3-8.9 8.9z"/></svg>';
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

interface ModelElementLike {
  is(type: string, name?: string): boolean;
  name: string;
  getAttribute(key: string): unknown;
  hasAttribute(key: string): boolean;
  root?: { rootName?: string };
}

interface FileRepoLike {
  createUploadAdapter?: (loader: unknown) => unknown;
  createLoader(file: File): { upload(): Promise<Record<string, string>>; destroy?(): void } | null;
  destroyLoader?(loader: unknown): void;
}

const isEditableImageElement = (el: unknown): el is ModelElementLike => {
  if (!el || typeof el !== "object") return false;
  const node = el as ModelElementLike;
  if (typeof node.is !== "function" || !node.is("element")) return false;
  if (node.name !== "imageBlock" && node.name !== "imageInline") return false;
  const src = String(node.getAttribute("src") ?? "");
  return Boolean(src) && !/^data:image\/svg\+xml/i.test(src);
};

const selectedImageElement = (editor: Editor): ModelElementLike | null => {
  const selection = editor.model.document.selection;
  const direct = selection.getSelectedElement();
  if (isEditableImageElement(direct)) return direct;
  const parent = selection.getFirstPosition()?.parent;
  if (isEditableImageElement(parent)) return parent;
  return null;
};

class EditImageCommand extends Command {
  private readonly kept = new Map<string, { from: string; state: AnnotationState }>();
  private busy = false;
  private readonly defaults: ImageEditorOptions;

  constructor(editor: Editor, defaults: ImageEditorOptions = {}) {
    super(editor);
    this.defaults = defaults;
  }

  public override refresh(): void {
    const img = selectedImageElement(this.editor);
    this.isEnabled = !this.busy && !this.editor.isReadOnly && Boolean(img);
  }

  private getOptions(): ImageEditorOptions {
    const cfg = (this.editor.config.get("imageEditor") as ImageEditorOptions | undefined) ?? {};
    return { ...this.defaults, ...cfg };
  }

  private async saveFile(file: File, src: string, alt: string, opts: ImageEditorOptions): Promise<string> {
    if (opts.upload) {
      const url = await opts.upload(file, { src, alt });
      if (!url) throw new Error("The upload returned no image URL.");
      return url;
    }
    if (opts.useUploadAdapter !== false && this.editor.plugins.has("FileRepository")) {
      const repo = this.editor.plugins.get("FileRepository") as unknown as FileRepoLike;
      if (repo && typeof repo.createUploadAdapter === "function") {
        const loader = repo.createLoader(file);
        if (loader) {
          try {
            const uploaded = await loader.upload();
            const url = uploaded?.default ?? Object.values(uploaded ?? {})[0];
            if (url) return url;
          } finally {
            repo.destroyLoader?.(loader);
          }
        }
      }
    }
    return asDataUrl(file);
  }

  public override execute(): void {
    const img = selectedImageElement(this.editor);
    if (!img || this.busy || this.editor.isReadOnly) return;
    void this.open(img);
  }

  private async open(img: ModelElementLike): Promise<void> {
    const opts = this.getOptions();
    const own = opts.editor ?? {};
    const src = String(img.getAttribute("src") ?? "");
    const alt = String(img.getAttribute("alt") ?? "");
    if (!src) return;

    const again = this.kept.get(src);
    const from = again?.from ?? src;
    let told: unknown = null;
    const fail = (error: Error) => {
      if (error === told) return;
      told = error;
      if (opts.onError) opts.onError(error);
      else console.error("ckeditor5-image-editor:", error);
    };

    let made = src;
    let result: AnnotateResult | null = null;
    this.busy = true;
    this.refresh();
    try {
      result = await annotate(await (opts.load?.(from) ?? from), {
        tools: ["crop", "arrow", "box", "ellipse", "pen", "highlight", "text", "step", "redact"],
        ...own,
        state: again?.state ?? null,
        output: { type: typeOf(from), quality: 0.9, ...own.output },
        onSave: async ({ blob }) => {
          const file = new File([blob], nameOf(from, blob.type), { type: blob.type });
          made = await this.saveFile(file, src, alt, opts);
        },
        onError: (error) => { own.onError?.(error); fail(error); },
      });
    } catch (error) {
      fail(error as Error);
    } finally {
      this.busy = false;
      if (this.editor.state !== "destroyed") this.refresh();
    }

    if (!result || this.editor.state === "destroyed") return;
    if (img.root?.rootName === "$graveyard") return;

    const prevW = parseFloat(String(img.getAttribute("width") ?? ""));
    const prevH = parseFloat(String(img.getAttribute("height") ?? ""));
    this.editor.model.change((writer) => {
      writer.setAttribute("src", made, img as unknown as Parameters<typeof writer.setAttribute>[2]);
      if (img.hasAttribute("srcset")) {
        writer.removeAttribute("srcset", img as unknown as Parameters<typeof writer.removeAttribute>[1]);
      }
      if (prevW > 0 && prevH > 0) {
        writer.setAttribute(
          "height",
          String(Math.round((prevW * result!.height) / result!.width)),
          img as unknown as Parameters<typeof writer.setAttribute>[2],
        );
      }
    });

    if (result.state.shapes.some((shape) => shape.kind === "redact")) {
      this.kept.delete(made);
    } else {
      this.kept.set(made, { from, state: result.state });
    }
  }
}

export class ImageEditor extends Plugin {
  public static get pluginName() {
    return "ImageEditor" as const;
  }

  protected get defaultOptions(): ImageEditorOptions {
    return {};
  }

  private domRoot: HTMLElement | null = null;
  private onDblClick: ((event: MouseEvent) => void) | null = null;

  public init(): void {
    const editor = this.editor;
    const cfg = (editor.config.get("imageEditor") as ImageEditorOptions | undefined) ?? {};
    const opts: ImageEditorOptions = { ...this.defaultOptions, ...cfg };
    const command = new EditImageCommand(editor, this.defaultOptions);
    editor.commands.add("editImage", command);

    const lang = opts.editor?.language
      ?? editor.locale?.uiLanguage
      ?? (typeof document !== "undefined" ? document.documentElement.lang || navigator.language : "en");
    const label = opts.label ?? labelIn(lang);

    editor.ui.componentFactory.add("editImage", (locale) => {
      const view = new ButtonView(locale);
      view.set({
        label,
        icon: ICON_SVG,
        tooltip: true,
      });
      view.bind("isEnabled").to(command, "isEnabled");
      this.listenTo(view, "execute", () => {
        editor.execute("editImage");
      });
      return view;
    });

    if (opts.doubleClick !== false) {
      this.listenTo(editor, "ready", () => {
        const root = editor.editing.view.getDomRoot();
        if (!root) return;
        this.domRoot = root;
        this.onDblClick = (event: MouseEvent) => {
          const target = event.target as HTMLElement | null;
          if (!target || target.tagName !== "IMG") return;
          if (command.isEnabled) {
            event.preventDefault();
            editor.execute("editImage");
          }
        };
        root.addEventListener("dblclick", this.onDblClick);
      });
    }
  }

  public override destroy(): void {
    if (this.domRoot && this.onDblClick) {
      this.domRoot.removeEventListener("dblclick", this.onDblClick);
      this.domRoot = null;
      this.onDblClick = null;
    }
    super.destroy();
  }
}

/** Creates an ImageEditor plugin class with pre-bound default options. */
export function createImageEditor(options: ImageEditorOptions = {}): typeof ImageEditor {
  return class ConfiguredImageEditor extends ImageEditor {
    protected override get defaultOptions(): ImageEditorOptions {
      return options;
    }
  };
}

export default ImageEditor;
