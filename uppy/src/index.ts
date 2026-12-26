/**
 * Uppy plugin: crop, rotate, annotate and safely redact images before upload with SnapApp Annotate.
 * Registers as a native Uppy editor target so Dashboard shows its pencil button on every image,
 * or opens automatically as images are added (`openOnAdd: true`).
 */
import { BasePlugin, type Body, type Meta, type PluginOpts, type Uppy, type UppyFile } from "@uppy/core";
import { annotate, type AnnotationState, type AnnotatorOptions } from "snapapp-annotate";

export type { AnnotatorOptions } from "snapapp-annotate";
export type ImageEditorOptions = Omit<AnnotatorOptions, "onSave" | "onCancel" | "state">;

export interface UppyImageEditorOptions extends PluginOpts {
  /** Dashboard plugin class, instance, or id. When omitted, attaches to any installed Dashboard automatically. */
  target?: unknown;
  /** Options of the picture editor itself: tools, cropRatio, cropRatios, language, colors, licenseKey, output. */
  editor?: ImageEditorOptions;
  /** Opens each added image in the editor automatically, one after another. Default: false. */
  openOnAdd?: boolean;
  /** When `openOnAdd` is true, removes a file if the user cancels the editor. Default: true. */
  removeOnCancel?: boolean;
  /** Which files can be edited. Default: every local image except SVG and GIF. */
  filter?: (file: { id: string; name: string; type: string; data: unknown; isRemote?: boolean }) => boolean;
  /** Called when a picture cannot be opened. The user has already been told in the dialog. */
  onError?: (error: Error, file: { id: string; name: string; type: string }) => void;
}

interface DashboardLike {
  id: string;
  addTarget?(plugin: unknown): HTMLElement | null;
  removeTarget?(plugin: unknown): void;
  closeFileEditor?(): void;
  hideAllPanels?(): void;
  getPluginState?(): { metaFields?: unknown[] };
}

/** Originals kept by edited Blob so crops and annotations stay adjustable until a redaction is drawn. */
const kept = new WeakMap<Blob, { from: Blob; name: string; state: AnnotationState }>();
const made = new WeakSet<Blob>();

const defaultFilter = (file: { type: string; data: unknown; isRemote?: boolean }): boolean =>
  !file.isRemote &&
  file.data instanceof Blob &&
  /^image\//.test(file.type || file.data.type) &&
  !/svg|gif/i.test(file.type || file.data.type);

export class UppyImageEditor<M extends Meta = Meta, B extends Body = Body> extends BasePlugin<UppyImageEditorOptions, M, B> {
  static VERSION = "1.0.1";
  title = "Image Editor";
  private host: DashboardLike | null = null;
  private busy = false;
  private queue: Promise<unknown> = Promise.resolve();
  private ownedPreviews = new Map<string, string>();
  private readonly onFileAdded: (file: UppyFile<M, B>) => void;
  private readonly onFileRemoved: (file: UppyFile<M, B>) => void;
  private readonly onPluginAdded: () => void;
  private readonly onPluginRemoved: (plugin: { id: string }) => void;

  constructor(uppy: Uppy<M, B>, opts?: UppyImageEditorOptions) {
    super(uppy, { id: "UppyImageEditor", ...opts });
    this.id = this.opts.id || "UppyImageEditor";
    this.type = "editor";
    this.title = "Image Editor";

    this.onFileAdded = (file) => {
      if (!this.opts.openOnAdd) return;
      if (!this.canEditFile(file)) return;
      if (file.data instanceof Blob && made.has(file.data)) return;
      const turn = this.queue.then(async () => {
        const current = this.uppy.getFile(file.id);
        if (!current) return;
        const saved = await this.edit(file.id);
        if (!saved && this.opts.removeOnCancel !== false && this.uppy.getFile(file.id)) {
          this.uppy.removeFile(file.id);
        }
      });
      this.queue = turn.catch(() => {});
    };

    this.onFileRemoved = (file) => {
      const url = this.ownedPreviews.get(file.id);
      if (url) {
        URL.revokeObjectURL(url);
        this.ownedPreviews.delete(file.id);
      }
    };

    // A Dashboard may come later than this plugin, and go and come again: a React, Vue or Svelte one does with its component.
    this.onPluginAdded = () => { if (!this.host) this.attach(); };
    this.onPluginRemoved = (plugin) => { if (plugin.id === this.host?.id) this.host = null; };
  }

  /** Called by a Dashboard that was added after this plugin, when no `target` was named. */
  mount(host: unknown): void {
    this.attach(host as DashboardLike);
  }

  private attach(host = this.resolveTarget()): void {
    this.host = host;
    host?.addTarget?.(this);
  }

  /** Called by Uppy Dashboard to decide whether to show the pencil button on a file. */
  canEditFile = (file: UppyFile<M, B>): boolean => {
    if (!file || file.isRemote) return false;
    const progress = file.progress as { uploadStarted?: unknown; uploadComplete?: boolean } | undefined;
    if (progress?.uploadStarted || progress?.uploadComplete) return false;
    const check = this.opts.filter ?? defaultFilter;
    return file.data instanceof Blob && Boolean(check({ id: file.id, name: file.name ?? "", type: file.type ?? file.data.type, data: file.data, isRemote: file.isRemote }));
  };

  /** Called by Uppy Dashboard when the user presses its Edit button on a file. */
  selectFile = (file: UppyFile<M, B>): void => {
    this.closeDashboardPanel();
    void this.edit(file.id);
  };

  /** Dashboard's EditorPanel calls render() before closeFileEditor() settles; return null (SnapApp Annotate uses its own dialog). */
  render = (): null => null;

  /**
   * Opens the image editor for a file in Uppy by id (or UppyFile object).
   * Returns true if the user saved changes, false if canceled, unavailable, or failed.
   */
  edit = async (fileOrId: string | UppyFile<M, B>): Promise<boolean> => {
    const id = typeof fileOrId === "string" ? fileOrId : fileOrId?.id;
    const file = id ? this.uppy.getFile(id) : undefined;
    if (this.busy || !file || !this.canEditFile(file) || !(file.data instanceof Blob)) return false;

    const currentBlob = file.data;
    const again = kept.get(currentBlob);
    const from = again?.from ?? currentBlob;
    const origName = again?.name ?? file.name ?? "image.png";
    const own = this.opts.editor ?? {};
    const outType = from.type === "image/jpeg" || from.type === "image/webp" ? from.type : "image/png";

    this.busy = true;
    (this.uppy as unknown as { emit(event: string, ...args: unknown[]): void }).emit("file-editor:start", file);
    let result = null;
    try {
      result = await annotate(from, {
        tools: ["crop", "arrow", "box", "ellipse", "pen", "highlight", "text", "step", "redact"],
        ...own,
        state: again?.state ?? null,
        output: { type: outType, quality: 0.9, ...own.output },
      });
    } catch (error) {
      this.opts.onError?.(error as Error, { id: file.id, name: origName, type: file.type ?? outType });
    } finally {
      this.busy = false;
    }

    const latest = this.uppy.getFile(file.id);
    if (!result || !latest) {
      if (latest) (this.uppy as unknown as { emit(event: string, ...args: unknown[]): void }).emit("file-editor:cancel", latest);
      return false;
    }

    const { blob, state } = result;
    const ext = ({ "image/jpeg": "jpg", "image/webp": "webp" } as Record<string, string>)[blob.type] ?? "png";
    const bare = origName.replace(/\.\w+$/, "");
    const nextName = blob.type === from.type ? origName : `${bare || "image"}.${ext}`;
    const nextFile = new File([blob], nextName, { type: blob.type });
    made.add(nextFile);
    if (!state.shapes.some((shape) => shape.kind === "redact")) {
      kept.set(nextFile, { from, name: origName, state });
    }

    const oldOwned = this.ownedPreviews.get(file.id);
    if (oldOwned) URL.revokeObjectURL(oldOwned);
    const previewUrl = URL.createObjectURL(nextFile);
    this.ownedPreviews.set(file.id, previewUrl);

    this.uppy.setFileState(file.id, {
      data: nextFile,
      size: nextFile.size,
      type: nextFile.type,
      name: nextName,
      preview: previewUrl,
      meta: { ...latest.meta, name: nextName, type: nextFile.type },
    });

    const updated = this.uppy.getFile(file.id);
    if (updated) {
      const emit = (this.uppy as unknown as { emit(event: string, ...args: unknown[]): void }).emit.bind(this.uppy);
      emit("file-editor:complete", updated);
    }
    return true;
  };

  private resolveTarget(): DashboardLike | null {
    const target = this.opts.target;
    if (typeof target === "string") {
      return (this.uppy.getPlugin(target) as unknown as DashboardLike) ?? null;
    }
    if (target && typeof target === "object" && "addTarget" in target) {
      return target as DashboardLike;
    }
    if (typeof target === "function") {
      let matched: DashboardLike | null = null;
      this.uppy.iteratePlugins((plugin) => {
        if (!matched && plugin instanceof (target as new (...args: unknown[]) => unknown)) {
          matched = plugin as unknown as DashboardLike;
        }
      });
      if (matched) return matched;
    }
    // Auto-discover an installed Dashboard plugin when target is omitted.
    const byId = this.uppy.getPlugin("Dashboard") as unknown as DashboardLike | undefined;
    if (byId?.addTarget) return byId;
    let found: DashboardLike | null = null;
    this.uppy.iteratePlugins((plugin) => {
      const candidate = plugin as unknown as DashboardLike & { type?: string };
      if (!found && candidate.type === "orchestrator" && typeof candidate.addTarget === "function") {
        found = candidate;
      }
    });
    return found;
  }

  private closeDashboardPanel(): void {
    if (!this.host) return;
    if (typeof this.host.closeFileEditor === "function") {
      this.host.closeFileEditor();
    } else if (typeof this.host.hideAllPanels === "function") {
      this.host.hideAllPanels();
    }
  }

  override install(): void {
    this.attach();
    this.uppy.on("file-added", this.onFileAdded);
    this.uppy.on("file-removed", this.onFileRemoved);
    this.uppy.on("plugin-added", this.onPluginAdded);
    this.uppy.on("plugin-remove", this.onPluginRemoved);
  }

  override uninstall(): void {
    const state = this.host?.getPluginState?.() as { targets?: unknown[] } | undefined;
    if (this.host && this.uppy.getPlugin(this.host.id) && Array.isArray(state?.targets)) {
      this.host.removeTarget?.(this);
    }
    this.host = null;
    this.uppy.off("file-added", this.onFileAdded);
    this.uppy.off("file-removed", this.onFileRemoved);
    this.uppy.off("plugin-added", this.onPluginAdded);
    this.uppy.off("plugin-remove", this.onPluginRemoved);
    for (const url of this.ownedPreviews.values()) URL.revokeObjectURL(url);
    this.ownedPreviews.clear();
  }
}

export default UppyImageEditor;
