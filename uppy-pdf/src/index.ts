/**
 * Uppy plugin: permanent client-side PDF redaction and automatic PII detection before upload.
 *
 * Registers as a native Uppy editor target so Dashboard shows an Edit button on every PDF,
 * or opens automatically when PDFs are added (`openOnAdd: true`) and removes cancelled files
 * so unredacted PDFs never reach your server or S3 bucket.
 */
import { BasePlugin, type Body, type Meta, type PluginOpts, type Uppy, type UppyFile } from "@uppy/core";
import { redactPdf, type PdfRedactionResult, type PdfRedactorOptions } from "pdf-redaction-editor";

export type { PdfRedactionResult, PdfRedactorOptions } from "pdf-redaction-editor";
export type PdfRedactionEditorOptions = Omit<PdfRedactorOptions, "onSave" | "onCancel">;

export interface UppyPdfRedactionOptions extends PluginOpts {
  /** Dashboard plugin class, instance, or id. When omitted, attaches to any installed Dashboard automatically. */
  target?: unknown;
  /** Options passed to pdf-redaction-editor: workerSrc, pdfjs, autoDetectPii, dpi, piiKinds, licenseKey, etc. */
  editor?: PdfRedactionEditorOptions;
  /** Opens each added PDF in the redaction editor automatically, one after another. Default: false. */
  openOnAdd?: boolean;
  /** When `openOnAdd` is true, removes the PDF from Uppy if the user clicks Cancel. Default: true. */
  removeOnCancel?: boolean;
  /** Which files can be redacted. Default: every local PDF (application/pdf or .pdf filename). */
  filter?: (file: { id: string; name: string; type: string; data: unknown; isRemote?: boolean }) => boolean;
  /** Called after a PDF is permanently flattened and verified clean. */
  onRedacted?: (result: PdfRedactionResult, file: { id: string; name: string }) => void;
  /** Called when a PDF cannot be opened or exported. */
  onError?: (error: Error, file: { id: string; name: string; type: string }) => void;
}

interface DashboardLike {
  id: string;
  addTarget?(plugin: unknown): HTMLElement | null;
  removeTarget?(plugin: unknown): void;
  closeFileEditor?(): void;
  hideAllPanels?(): void;
  getPluginState?(): { targets?: unknown[] };
}

const redactedBlobs = new WeakSet<Blob>();

const defaultPdfFilter = (file: { name: string; type: string; data: unknown; isRemote?: boolean }): boolean => {
  if (file.isRemote || !(file.data instanceof Blob)) return false;
  const mime = (file.type || file.data.type || "").toLowerCase();
  return mime === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
};

export class UppyPdfRedaction<M extends Meta = Meta, B extends Body = Body> extends BasePlugin<
  UppyPdfRedactionOptions,
  M,
  B
> {
  static VERSION = "1.0.0";
  title = "PDF Redaction";
  private host: DashboardLike | null = null;
  private busy = false;
  private queue: Promise<unknown> = Promise.resolve();
  private readonly onFileAdded: (file: UppyFile<M, B>) => void;
  private readonly onPluginAdded: () => void;
  private readonly onPluginRemoved: (plugin: { id: string }) => void;

  constructor(uppy: Uppy<M, B>, opts?: UppyPdfRedactionOptions) {
    super(uppy, { id: "UppyPdfRedaction", ...opts });
    this.id = this.opts.id || "UppyPdfRedaction";
    this.type = "editor";
    this.title = "PDF Redaction";

    this.onFileAdded = (file) => {
      if (!this.opts.openOnAdd) return;
      if (!this.canEditFile(file)) return;
      if (file.data instanceof Blob && redactedBlobs.has(file.data)) return;
      const turn = this.queue.then(async () => {
        const current = this.uppy.getFile(file.id);
        if (!current) return;
        const saved = await this.redact(file.id);
        if (!saved && this.opts.removeOnCancel !== false && this.uppy.getFile(file.id)) {
          this.uppy.removeFile(file.id);
        }
      });
      this.queue = turn.catch(() => {});
    };

    this.onPluginAdded = () => {
      if (!this.host) this.attach();
    };
    this.onPluginRemoved = (plugin) => {
      if (plugin.id === this.host?.id) this.host = null;
    };
  }

  /** Called by a Dashboard added after this plugin when no explicit target was provided. */
  mount(host: unknown): void {
    this.attach(host as DashboardLike);
  }

  private attach(host = this.resolveTarget()): void {
    this.host = host;
    host?.addTarget?.(this);
  }

  /** Called by Uppy Dashboard to decide whether to show the Edit button on a file. */
  canEditFile = (file: UppyFile<M, B>): boolean => {
    if (!file || file.isRemote) return false;
    const progress = file.progress as { uploadStarted?: unknown; uploadComplete?: boolean } | undefined;
    if (progress?.uploadStarted || progress?.uploadComplete) return false;
    const check = this.opts.filter ?? defaultPdfFilter;
    return (
      file.data instanceof Blob &&
      Boolean(
        check({
          id: file.id,
          name: file.name ?? "",
          type: file.type ?? file.data.type,
          data: file.data,
          isRemote: file.isRemote,
        }),
      )
    );
  };

  /** Called by Uppy Dashboard when the user clicks Edit on a PDF file. */
  selectFile = (file: UppyFile<M, B>): void => {
    this.closeDashboardPanel();
    void this.redact(file.id);
  };

  /** Dashboard's EditorPanel calls render() before closeFileEditor() settles; return null (uses own modal). */
  render = (): null => null;

  /**
   * Opens the permanent PDF redaction editor for a file in Uppy by id or UppyFile object.
   * Returns the PdfRedactionResult if exported, or null if cancelled or unavailable.
   */
  redact = async (fileOrId: string | UppyFile<M, B>): Promise<PdfRedactionResult | null> => {
    const id = typeof fileOrId === "string" ? fileOrId : fileOrId?.id;
    const file = id ? this.uppy.getFile(id) : undefined;
    if (this.busy || !file || !this.canEditFile(file) || !(file.data instanceof Blob)) return null;

    const origName = file.name ?? "document.pdf";
    const own = this.opts.editor ?? {};
    const emit = (this.uppy as unknown as { emit(event: string, ...args: unknown[]): void }).emit.bind(this.uppy);

    this.busy = true;
    emit("file-editor:start", file);
    let result: PdfRedactionResult | null = null;
    try {
      result = await redactPdf(file.data, {
        autoDetectPii: true,
        dpi: 150,
        fileName: origName,
        ...own,
      });
    } catch (error) {
      this.opts.onError?.(error as Error, { id: file.id, name: origName, type: file.type ?? "application/pdf" });
    } finally {
      this.busy = false;
    }

    const latest = this.uppy.getFile(file.id);
    if (!result || !latest) {
      if (latest) {
        emit("file-editor:cancel", latest);
        emit("pdf-redaction:cancel", latest);
      }
      return null;
    }

    const nextFile = result.file;
    redactedBlobs.add(nextFile);

    this.uppy.setFileState(file.id, {
      data: nextFile,
      size: nextFile.size,
      type: "application/pdf",
      name: nextFile.name,
      meta: {
        ...latest.meta,
        name: nextFile.name,
        type: "application/pdf",
        pdfRedacted: true,
        pdfVerificationClean: result.verification.clean,
        pdfRedactionCount: result.redactionCount,
      },
    });

    this.opts.onRedacted?.(result, { id: file.id, name: nextFile.name });
    const updated = this.uppy.getFile(file.id);
    if (updated) {
      emit("file-editor:complete", updated);
      emit("pdf-redaction:complete", updated, result);
    }
    return result;
  };

  /** Alias matching UppyImageEditor.edit(). */
  edit = async (fileOrId: string | UppyFile<M, B>): Promise<boolean> => Boolean(await this.redact(fileOrId));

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
    this.uppy.on("plugin-added", this.onPluginAdded);
    this.uppy.on("plugin-remove", this.onPluginRemoved);
  }

  override uninstall(): void {
    const state = this.host?.getPluginState?.();
    if (this.host && this.uppy.getPlugin(this.host.id) && Array.isArray(state?.targets)) {
      this.host.removeTarget?.(this);
    }
    this.host = null;
    this.uppy.off("file-added", this.onFileAdded);
    this.uppy.off("plugin-added", this.onPluginAdded);
    this.uppy.off("plugin-remove", this.onPluginRemoved);
  }
}

export default UppyPdfRedaction;
