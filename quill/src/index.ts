/**
 * Quill module: edit the pictures in the text with SnapApp Annotate. A pencil on the picture or a double-click opens the
 * editor; Done puts the new picture in the old one's place, as one step to undo. Quill 1.3 and 2.
 */
import { annotate, type AnnotateResult, type AnnotationState, type AnnotatorOptions } from "snapapp-annotate";

export type { AnnotatorOptions } from "snapapp-annotate";

export interface ImageEditorOptions {
  /** Saves the new picture and gives its address. The editor waits, and stays open when it fails. Without it the picture goes in the text as a data URL. */
  upload?: (file: File, about: { src: string }) => string | Promise<string>;
  /** Options of the picture editor itself: tools, cropRatios, language, colors, licenseKey, and so on. */
  editor?: Omit<AnnotatorOptions, "onSave" | "onCancel" | "state">;
  /** Shows a pencil on the picture under the pointer, or on the one that was tapped. Default: true. */
  button?: boolean;
  /** What a screen reader says for the pencil. Default: "Edit image", in the user's language. */
  label?: string;
  /** Opens a picture on a double-click. Default: true. */
  doubleClick?: boolean;
  /** Gives the editor another address or file for a picture, such as one through your own server when the site it is on refuses to share it. */
  load?: (src: string) => string | Blob | Promise<string | Blob>;
  /** Told when a picture cannot be opened or uploaded. The user has already been told. Default: logs it. */
  onError?: (error: Error) => void;
}

interface Op { insert?: unknown; attributes?: Record<string, unknown> }
interface DeltaLike { ops: Op[]; retain(length: number): DeltaLike; delete(length: number): DeltaLike; insert(what: unknown, attributes?: Record<string, unknown>): DeltaLike }
/** What this module uses of Quill, the same in 1.3 and 2, so that it needs neither's types. */
interface QuillLike {
  root: HTMLElement;
  container: HTMLElement;
  constructor: { find(node: Node): unknown; import(path: "delta"): new () => DeltaLike };
  addContainer(name: string): HTMLElement;
  getContents(index: number, length: number): DeltaLike;
  getIndex(blot: unknown): number;
  getLeaf(index: number): [{ domNode: Node } | null, number];
  getModule(name: "history"): { cutoff(): void } | undefined;
  getSelection(focus: boolean): { index: number; length: number } | null;
  isEnabled(): boolean;
  on(event: "text-change", handler: () => void): unknown;
  setSelection(index: number, length: number, source: "silent"): void;
  updateContents(delta: DeltaLike, source: "user"): unknown;
}

const LABELS: Record<string, string> = { en: "Edit image", ar: "تعديل الصورة", cs: "Upravit obrázek", da: "Rediger billede", de: "Bild bearbeiten", es: "Editar imagen", fi: "Muokkaa kuvaa", fr: "Modifier l’image", he: "עריכת התמונה", hu: "Kép szerkesztése", it: "Modifica immagine", ja: "画像を編集", ko: "이미지 편집", nb: "Rediger bilde", nl: "Afbeelding bewerken", pl: "Edytuj obraz", pt: "Editar imagem", ru: "Изменить изображение", sv: "Redigera bild", tr: "Resmi düzenle", uk: "Редагувати зображення", zh: "编辑图片", "zh-hant": "編輯圖片" };
const labelIn = (language: string) => { const tag = language.toLowerCase(); return LABELS[/^zh.*(hant|tw|hk|mo)/.test(tag) ? "zh-hant" : tag.split(/[-_]/)[0]!] ?? LABELS.en!; };
const ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21.2 6.8a2.8 2.8 0 0 0-4-4L4 16l-1.5 5.5L8 20 21.2 6.8Z"/><path d="m15 5 4 4"/></svg>';
const TYPES: Record<string, "image/jpeg" | "image/webp"> = { jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" };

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
const isPicture = (node: unknown): node is HTMLImageElement => node instanceof Element && node.tagName === "IMG" && Boolean(node.getAttribute("src"));

export class ImageEditor {
  private readonly quill: QuillLike;
  private readonly options: ImageEditorOptions;
  /** The originals of the pictures edited since the page was opened, by the address of what came out. */
  private readonly kept = new Map<string, { from: string; state: AnnotationState }>();
  private readonly pencil: HTMLElement | null = null;
  /** The picture the pencil is on, or was last on. */
  private picture: HTMLImageElement | null = null;
  private busy = false;

  constructor(quill: unknown, options: ImageEditorOptions = {}) {
    this.quill = quill as QuillLike;
    this.options = options;
    const { container, root } = this.quill;
    if (options.button !== false) {
      this.pencil = this.quill.addContainer("ql-image-editor");
      Object.assign(this.pencil.style, { position: "absolute", display: "none", zIndex: "2" });
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("aria-label", options.label ?? labelIn(options.editor?.language ?? (document.documentElement.lang || navigator.language)));
      button.innerHTML = ICON;
      Object.assign(button.style, { display: "flex", alignItems: "center", justifyContent: "center", width: "36px", height: "36px", padding: "0", border: "1px solid rgba(15,23,42,.14)", borderRadius: "10px", background: "#fff", color: "#1c2733", boxShadow: "0 2px 8px rgba(15,23,42,.18)", cursor: "pointer" });
      // The text keeps its selection while the pencil is pressed.
      button.addEventListener("mousedown", (event) => event.preventDefault());
      button.addEventListener("click", () => { if (this.picture) this.edit(this.picture); });
      this.pencil.append(button);
      root.addEventListener("pointerover", (event) => this.show(isPicture(event.target) ? event.target : null));
      root.addEventListener("scroll", () => this.show(null), { passive: true });
      container.addEventListener("pointerleave", (event) => { if (event.pointerType === "mouse") this.show(null); });
      this.quill.on("text-change", () => this.show(null));
    }
    container.addEventListener("click", (event) => { const picture = this.under(event); if (picture) this.show(picture); }, true);
    if (options.doubleClick !== false) container.addEventListener("dblclick", (event) => {
      const picture = this.under(event);
      if (picture && this.edit(picture)) event.preventDefault();
    }, true);
  }

  /**
   * Opens a picture: the one given, else the selected one, else the one last pressed. Answers false when there is none,
   * or when the text cannot be changed.
   */
  edit(picture?: HTMLImageElement | null): boolean {
    const found = picture ?? this.selected() ?? this.picture;
    if (this.busy || !found || !this.quill.root.contains(found) || !this.quill.isEnabled()) return false;
    this.show(null);
    void this.open(found);
    return true;
  }

  /** The picture at a click, also when a resize module has laid its handles over it. */
  private under(event: MouseEvent): HTMLImageElement | null {
    if (this.pencil?.contains(event.target as Node)) return null;
    const { root } = this.quill, at = isPicture(event.target) ? [event.target] : document.elementsFromPoint(event.clientX, event.clientY);
    return (at.find((node) => isPicture(node) && root.contains(node)) as HTMLImageElement | undefined) ?? null;
  }

  private selected(): HTMLImageElement | null {
    const range = this.quill.getSelection(true);
    if (!range) return null;
    const node = this.quill.getLeaf(range.index + 1)[0]?.domNode;
    return isPicture(node) ? node : null;
  }

  private show(picture: HTMLImageElement | null): void {
    if (picture) this.picture = picture;
    if (!this.pencil) return;
    const box = picture?.getBoundingClientRect(), frame = this.quill.container.getBoundingClientRect(), on = Boolean(box && box.width >= 60 && box.height >= 52 && !this.busy && this.quill.isEnabled());
    this.pencil.style.display = on ? "block" : "none";
    if (!on || !box) return;
    // Inside the picture's corner, and never outside the part of it that can be seen.
    this.pencil.style.left = `${Math.min(box.right, frame.right) - frame.left - this.quill.container.clientLeft - 44}px`;
    this.pencil.style.top = `${Math.max(box.top, frame.top) - frame.top - this.quill.container.clientTop + 8}px`;
  }

  private async open(picture: HTMLImageElement): Promise<void> {
    const { quill, options, kept } = this, own = options.editor ?? {}, src = picture.getAttribute("src")!, again = kept.get(src), from = again?.from ?? src;
    let told: unknown = null;
    // The editor reports a picture that will not open, and then rejects with the same error once the user closes it.
    const fail = (error: Error) => { if (error === told) return; told = error; if (options.onError) options.onError(error); else console.error("quill-image-editor:", error); };
    let made = src, result: AnnotateResult | null = null;
    this.busy = true;
    try {
      result = await annotate(await (options.load?.(from) ?? from), {
        tools: ["crop", "arrow", "box", "ellipse", "pen", "highlight", "text", "step", "redact"],
        ...own,
        state: again?.state ?? null,
        output: { type: typeOf(from), quality: 0.9, ...own.output },
        // The editor waits for this. When it fails, it stays open with everything in it.
        onSave: async ({ blob }) => {
          made = options.upload ? await options.upload(new File([blob], nameOf(from, blob.type), { type: blob.type }), { src }) : await asDataUrl(blob);
          if (!made) throw new Error("The upload gave no address for the picture.");
        },
        onError: (error) => { own.onError?.(error); fail(error); },
      });
    } catch (error) { fail(error as Error); }
    this.busy = false;
    if (!result || !quill.root.isConnected) return;
    // The text can have changed meanwhile. A page that set it anew has a new element for the same picture.
    const same = [...quill.root.querySelectorAll("img")].filter((image) => image.getAttribute("src") === src), now = same.includes(picture) ? picture : same.length === 1 ? same[0]! : null, blot = now && quill.constructor.find(now);
    if (!blot) return fail(new Error("The image was removed or replaced while it was being edited."));
    const index = quill.getIndex(blot), { insert, attributes = {} } = quill.getContents(index, 1).ops[0]!, [name, value] = Object.entries(insert as Record<string, unknown>)[0]!;
    // A size set by hand keeps its width; its height follows the new shape.
    const { width, height } = attributes as { width?: unknown; height?: unknown }, sized = parseFloat(String(width)) > 0 && parseFloat(String(height)) > 0;
    const look = sized ? { ...attributes, height: String(Math.round((parseFloat(String(width)) * result.height) / result.width)) } : attributes;
    const history = quill.getModule("history"), Delta = quill.constructor.import("delta");
    history?.cutoff();
    quill.updateContents(new Delta().retain(index).insert({ [name]: typeof value === "string" ? made : { ...(value as object), src: made } }, look).delete(1), "user");
    history?.cutoff();
    if (result.state.shapes.some((shape) => shape.kind === "redact")) kept.delete(made); else kept.set(made, { from, state: result.state });
    const next = quill.getLeaf(index + 1)[0]?.domNode;
    this.picture = isPicture(next) ? next : null;
    // The cursor goes after it: a selected picture is tinted, and hides what was just made.
    quill.setSelection(index + 1, 0, "silent");
  }
}

export default ImageEditor;
