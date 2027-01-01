/**
 * FilePond 4 plugin: permanent client-side PDF redaction and automatic PII detection before upload.
 *
 * Adds a Redact button on every PDF file row, or intercepts PDFs immediately on drop when
 * `pdfRedactionOpenOnAdd: true` is set so unredacted PDFs are never uploaded if the user cancels.
 */
import type {} from "filepond";
import { redactPdf, type PdfRedactionResult, type PdfRedactorOptions } from "pdf-redaction-editor";

export type { PdfRedactionResult, PdfRedactorOptions } from "pdf-redaction-editor";
export type PdfRedactionPluginOptions = Omit<PdfRedactorOptions, "onSave" | "onCancel">;

declare module "filepond" {
  interface FilePondOptions {
    /** Enables or disables PDF redaction on this FilePond instance. Default: true. */
    allowPdfRedaction?: boolean;
    /** Options forwarded to pdf-redaction-editor (workerSrc, pdfjs, autoDetectPii, dpi, piiKinds, licenseKey, etc.). */
    pdfRedactionOptions?: PdfRedactionPluginOptions;
    /** Opens each dropped PDF in the redaction editor immediately before upload. Cancelled PDFs are rejected. Default: false. */
    pdfRedactionOpenOnAdd?: boolean;
    /** Accessible label for the Redact PDF button on file rows. Default: "Redact PDF". */
    pdfRedactionLabel?: string;
    /** Predicate selecting which files can be redacted. Default: application/pdf or .pdf files. */
    pdfRedactionFilterItem?: (item: { file: File; fileType: string; filename: string }) => boolean;
    /** Called after a PDF is permanently flattened and verified clean. */
    pdfRedactionOnSaved?: (result: PdfRedactionResult) => void;
    /** Called when a PDF fails to load or export. */
    pdfRedactionOnError?: (error: Error) => void;
  }
}

interface Item {
  id: string;
  file: File;
  fileType: string;
  filename: string;
  origin: number;
  status: number;
  serverId: string | null;
  archived: boolean;
  setFile(file: File): void;
  extend(name: string, method: () => void): void;
  getMetadata(): Record<string, unknown>;
  setMetadata(key: string, value: unknown): void;
  abortProcessing(): Promise<void>;
}

type Query = (name: string, ...rest: unknown[]) => unknown;
type Dispatch = (name: string, action?: Record<string, unknown>) => void;

interface Root {
  query: Query;
  dispatch: Dispatch;
  ref: { pdfRedactBtn?: HTMLButtonElement; pdfRedacting?: boolean };
}

interface ViewApi {
  is(name: string): boolean;
  query: Query;
  view: { element: HTMLElement; registerWriter(writer: unknown): void };
}

interface Core {
  addFilter(name: "DID_LOAD_ITEM", filter: (item: Item, tools: { query: Query; dispatch: Dispatch }) => Promise<Item>): void;
  addFilter(name: "DID_CREATE_ITEM", filter: (item: Item, tools: { dispatch: Dispatch }) => void): void;
  addFilter(name: "CREATE_VIEW", filter: (api: ViewApi) => void): void;
  utils: {
    Type: Record<"BOOLEAN" | "STRING" | "FUNCTION" | "OBJECT", unknown>;
    createRoute(routes: Record<string, (tools: { root: Root; props: { id: string } }) => void>): unknown;
  };
}

const INPUT = 1;
const BUSY = [9, 3];
const SHIELD_ICON =
  '<svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true" focusable="false"><path d="M13 5.5 7.5 7.8v4.6c0 3.7 2.4 7.1 5.5 8.1 3.1-1 5.5-4.4 5.5-8.1V7.8L13 5.5zm-2.5 6.8h5v1.6h-5v-1.6z" fill="currentColor"/></svg>';

const redactedFiles = new WeakSet<Blob>();

function isPdfFile(item: { file: File; fileType: string; filename: string }): boolean {
  if (!(item.file instanceof Blob)) return false;
  const mime = (item.fileType || item.file.type || "").toLowerCase();
  const name = (item.filename || item.file.name || "").toLowerCase();
  return mime === "application/pdf" || name.endsWith(".pdf");
}

function canRedact(item: Item, query: Query): boolean {
  if (!isPdfFile(item)) return false;
  const filter = query("GET_PDF_REDACTION_FILTER_ITEM") as ((item: Item) => boolean) | null;
  return filter ? Boolean(filter(item)) : true;
}

async function runRedaction(file: File, query: Query): Promise<PdfRedactionResult | null> {
  const own = (query("GET_PDF_REDACTION_OPTIONS") ?? {}) as PdfRedactionPluginOptions;
  try {
    const result = await redactPdf(file, {
      autoDetectPii: true,
      dpi: 150,
      fileName: file.name || "document.pdf",
      ...own,
    });
    if (!result) return null;
    redactedFiles.add(result.file);
    (query("GET_PDF_REDACTION_ON_SAVED") as ((res: PdfRedactionResult) => void) | null)?.(result);
    return result;
  } catch (error) {
    (query("GET_PDF_REDACTION_ON_ERROR") as ((err: Error) => void) | null)?.(error as Error);
    return null;
  }
}

const plugin = ({ addFilter, utils: { Type, createRoute } }: Core) => {
  let queue: Promise<unknown> = Promise.resolve();

  addFilter("DID_LOAD_ITEM", (item, { query, dispatch }) => {
    if (
      item.origin !== INPUT ||
      !query("GET_ALLOW_PDF_REDACTION") ||
      !query("GET_PDF_REDACTION_OPEN_ON_ADD") ||
      redactedFiles.has(item.file) ||
      !canRedact(item, query)
    ) {
      return Promise.resolve(item);
    }

    const turn = queue.then(async () => {
      const result = await runRedaction(item.file, query);
      if (!result) throw item;
      item.setFile(result.file);
      item.setMetadata("pdfRedacted", true);
      item.setMetadata("pdfVerificationClean", result.verification.clean);
      item.setMetadata("pdfRedactionCount", result.redactionCount);
      if (typeof document !== "undefined") {
        document.dispatchEvent(new CustomEvent("FilePond:redactpdf", { bubbles: true, detail: result }));
      }
      return item;
    });
    queue = turn.catch(() => {});
    void queue.then(() => setTimeout(() => dispatch("KICK")));
    return turn;
  });

  addFilter("DID_CREATE_ITEM", (item, { dispatch }) => {
    item.extend("redactPdf", () => dispatch("OPEN_PDF_REDACTION", { id: item.id }));
  });

  addFilter("CREATE_VIEW", ({ is, view, query }) => {
    if (!query("GET_ALLOW_PDF_REDACTION")) return;
    if (!is("file-info")) return;

    const open = async (root: Root, id: string) => {
      const item = query("GET_ITEM", id) as Item | null;
      if (root.ref.pdfRedacting || !item || item.archived || query("GET_DISABLED") || !canRedact(item, query)) return;
      root.ref.pdfRedacting = true;
      const result = await runRedaction(item.file, query);
      root.ref.pdfRedacting = false;

      const index = (query("GET_ACTIVE_ITEMS") as Item[]).findIndex((other) => other.id === id);
      if (!result || index < 0) return;

      const metadata = {
        ...item.getMetadata(),
        pdfRedacted: true,
        pdfVerificationClean: result.verification.clean,
        pdfRedactionCount: result.redactionCount,
      };
      if (BUSY.includes(item.status) && item.serverId === null) {
        await Promise.race([item.abortProcessing(), new Promise((done) => setTimeout(done, 300))]);
      }
      view.element.dispatchEvent(new CustomEvent("FilePond:redactpdf", { bubbles: true, detail: result }));
      root.dispatch("REMOVE_ITEM", { query: id, revert: true, remove: false });
      root.dispatch("ADD_ITEMS", {
        items: [{ source: result.file, options: { metadata } }],
        index,
        interactionMethod: "NONE",
      });
    };

    view.registerWriter(
      createRoute({
        DID_LOAD_ITEM: ({ root, props }) => {
          const item = query("GET_ITEM", props.id) as Item | null;
          if (root.ref.pdfRedactBtn || !item || !canRedact(item, query)) return;
          const btn = (root.ref.pdfRedactBtn = document.createElement("button"));
          btn.type = "button";
          btn.className = "filepond--file-action-button filepond--action-pdf-redaction";
          btn.innerHTML = SHIELD_ICON;
          const label = document.createElement("span");
          label.textContent = String(query("GET_PDF_REDACTION_LABEL") || "Redact PDF");
          btn.append(label);
          btn.style.pointerEvents = "auto";
          Object.assign(btn.style, {
            position: "absolute",
            right: "0",
            top: "calc(50% - .8125em)",
          });
          btn.addEventListener("click", (event) => {
            event.stopPropagation();
            void open(root, props.id);
          });
          btn.addEventListener("pointerdown", (event) => event.stopPropagation());
          Object.assign(view.element.style, { position: "relative", paddingRight: "2.25em" });
          view.element.append(btn);
        },
        OPEN_PDF_REDACTION: ({ root, props }) => void open(root, props.id),
      }),
    );
  });

  return {
    options: {
      allowPdfRedaction: [true, Type.BOOLEAN],
      pdfRedactionOptions: [null, Type.OBJECT],
      pdfRedactionOpenOnAdd: [false, Type.BOOLEAN],
      pdfRedactionLabel: ["Redact PDF", Type.STRING],
      pdfRedactionFilterItem: [(item: Item) => isPdfFile(item), Type.FUNCTION],
      pdfRedactionOnSaved: [null, Type.FUNCTION],
      pdfRedactionOnError: [null, Type.FUNCTION],
    },
  };
};

/** For `FilePond.registerPlugin(FilePondPluginPdfRedaction)`. */
export default plugin as unknown as (core: unknown) => unknown;
