/**
 * FilePond 4 plugin: edit a dropped picture with SnapApp Annotate before or after it is uploaded. A pencil on the file
 * opens the editor; the new picture takes the file's place, so FilePond checks, previews and uploads it like any other.
 */
import type {} from "filepond";
import { annotate, type AnnotationState, type AnnotatorOptions } from "snapapp-annotate";

export type { AnnotatorOptions } from "snapapp-annotate";
export type ImageEditorOptions = Omit<AnnotatorOptions, "onSave" | "onCancel" | "state">;

declare module "filepond" {
  interface FilePondOptions {
    /** Switches the editor on or off. Default: true. */
    allowImageEditor?: boolean;
    /** Options of the picture editor itself: tools, cropRatio, cropRatios, language, colors, licenseKey, and so on. */
    imageEditorOptions?: ImageEditorOptions;
    /** Opens each picture in the editor as it is added. One that is canceled is not added. Default: false. */
    imageEditorOpenOnAdd?: boolean;
    /** What a screen reader says for the pencil. Default: "Edit image". */
    imageEditorLabel?: string;
    /** Where the pencil stands on a preview, such as "right bottom". Default: "center bottom". */
    styleButtonImageEditorPosition?: string;
    /** Which files get a pencil. Default: every image but SVG and GIF. */
    imageEditorFilterItem?: (item: { file: File; fileType: string; filename: string }) => boolean;
    /** Told when a picture cannot be opened. The user has already been told. */
    imageEditorOnError?: (error: Error) => void;
    /** A picture that came from your own store is also taken off it (`server.remove`) when its new version takes its place. Default: false. */
    imageEditorRemoveStored?: boolean;
  }
}

/** What this plugin uses of FilePond's own items, which its types leave out. */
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
  abortProcessing(): Promise<void>;
}
type Query = (name: string, ...rest: unknown[]) => unknown;
type Dispatch = (name: string, action?: Record<string, unknown>) => void;
interface Root { query: Query; dispatch: Dispatch; ref: { pencil?: HTMLButtonElement; editing?: boolean } }
interface ViewApi { is(name: string): boolean; query: Query; view: { element: HTMLElement; registerWriter(writer: unknown): void } }
interface Core {
  addFilter(name: "DID_LOAD_ITEM", filter: (item: Item, tools: { query: Query; dispatch: Dispatch }) => Promise<Item>): void;
  addFilter(name: "DID_CREATE_ITEM", filter: (item: Item, tools: { dispatch: Dispatch }) => void): void;
  addFilter(name: "CREATE_VIEW", filter: (api: ViewApi) => void): void;
  utils: { Type: Record<"BOOLEAN" | "STRING" | "FUNCTION" | "OBJECT", unknown>; createRoute(routes: Record<string, (tools: { root: Root; props: { id: string }; action: { id?: string } }) => void>): unknown };
}

/** FilePond's numbers for a file it got from the server's own store, and for one that waits for or is in an upload. */
const LOCAL = 3, INPUT = 1, BUSY = [9, 3];
/** What other plugins noted about the old picture. The new one is measured again. */
const OF_THE_OLD = ["crop", "resize", "filter", "filters", "colors", "markup", "exif", "output", "poster", "size"];
const PENCIL = '<svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true" focusable="false"><path d="M8.5 17h1.586l7-7L15.5 8.414l-7 7V17zm-1.707-2.707 8-8a1 1 0 0 1 1.414 0l3 3a1 1 0 0 1 0 1.414l-8 8A1 1 0 0 1 10.5 19h-3a1 1 0 0 1-1-1v-3a1 1 0 0 1 .293-.707z" fill="currentColor"/></svg>';

/** The originals, by the file that was made of them, so that a crop can be made wider again. */
const kept = new WeakMap<Blob, { from: File; state: AnnotationState }>();
const made = new WeakSet<Blob>();

const editable = (item: Item, query: Query): boolean => item.file instanceof Blob && /^image\//.test(item.file.type) && Boolean((query("GET_IMAGE_EDITOR_FILTER_ITEM") as (item: Item) => boolean)(item));

/** The new file, or null when the user canceled or the picture would not open. */
async function edit(file: File, query: Query): Promise<File | null> {
  const own = (query("GET_IMAGE_EDITOR_OPTIONS") ?? {}) as ImageEditorOptions, again = kept.get(file), from = again?.from ?? file;
  // The shape that FilePond's own crop plugin was told to make.
  const ratio = query("GET_IMAGE_CROP_ASPECT_RATIO") as string | null | undefined;
  const type = from.type === "image/jpeg" || from.type === "image/webp" ? from.type : "image/png";
  try {
    const result = await annotate(from, { tools: ["crop", "arrow", "box", "ellipse", "pen", "highlight", "text", "step", "redact"], ...(ratio && /^[\d.]+:[\d.]+$/.test(ratio) && { cropRatio: ratio as `${number}:${number}` }), ...own, state: again?.state ?? null, output: { type, quality: 0.9, ...own.output } });
    if (!result) return null;
    const { blob, state } = result, end = { "image/jpeg": "jpg", "image/webp": "webp" }[blob.type] ?? "png", bare = from.name.replace(/\.\w+$/, "");
    const next = new File([blob], blob.type === from.type ? from.name : `${bare || "image"}.${end}`, { type: blob.type });
    made.add(next);
    if (!state.shapes.some((shape) => shape.kind === "redact")) kept.set(next, { from, state });
    return next;
  } catch (error) {
    (query("GET_IMAGE_EDITOR_ON_ERROR") as ((error: Error) => void) | null)?.(error as Error);
    return null;
  }
}

const plugin = ({ addFilter, utils: { Type, createRoute } }: Core) => {
  // Pictures dropped together open one after the other.
  let line: Promise<unknown> = Promise.resolve();
  addFilter("DID_LOAD_ITEM", (item, { query, dispatch }) => {
    if (item.origin !== INPUT || !query("GET_ALLOW_IMAGE_EDITOR") || !query("GET_IMAGE_EDITOR_OPEN_ON_ADD") || made.has(item.file) || !editable(item, query)) return Promise.resolve(item);
    const turn = line.then(async () => {
      const file = await edit(item.file, query);
      if (!file) throw item;
      item.setFile(file);
      return item;
    });
    line = turn.catch(() => {});
    // FilePond's own clock may stand still while nothing moves on the page.
    void line.then(() => setTimeout(() => dispatch("KICK")));
    return turn;
  });

  addFilter("DID_CREATE_ITEM", (item, { dispatch }) => { item.extend("edit", () => dispatch("OPEN_IMAGE_EDITOR", { id: item.id })); });

  addFilter("CREATE_VIEW", ({ is, view, query }) => {
    if (!query("GET_ALLOW_IMAGE_EDITOR")) return;
    const preview = Boolean(query("GET_ALLOW_IMAGE_PREVIEW"));
    if (!is(preview ? "file" : "file-info")) return;

    const open = async (root: Root, id: string) => {
      const item = query("GET_ITEM", id) as Item | null;
      if (root.ref.editing || !item || item.archived || query("GET_DISABLED") || !editable(item, query)) return;
      root.ref.editing = true;
      const file = await edit(item.file, query);
      root.ref.editing = false;
      const index = (query("GET_ACTIVE_ITEMS") as Item[]).findIndex((other) => other.id === id);
      // Removed while it was open: then it stays removed.
      if (!file || index < 0) return;
      const metadata = Object.fromEntries(Object.entries(item.getMetadata()).filter(([name]) => !OF_THE_OLD.includes(name)));
      // Still on its way: stop it, and wait no longer than a moment, since a site's own upload may stop without saying so.
      if (BUSY.includes(item.status) && item.serverId === null) await Promise.race([item.abortProcessing(), new Promise((done) => setTimeout(done, 300))]);
      // For a page that must know before the list changes. It bubbles, like FilePond's own events.
      view.element.dispatchEvent(new CustomEvent("FilePond:editimage", { bubbles: true, detail: { file } }));
      const add = () => root.dispatch("ADD_ITEMS", { items: [{ source: file, options: { metadata } }], index, interactionMethod: "NONE" });
      // A field that tells its server which stored files stay: the new picture comes once the old one is gone.
      if (item.origin === LOCAL && query("GET_IMAGE_EDITOR_REMOVE_STORED")) return root.dispatch("REMOVE_ITEM", { query: id, remove: true, success: add, failure: () => {} });
      // An upload of the old picture is taken back. A file from the server's own store is only taken off the list.
      root.dispatch("REMOVE_ITEM", { query: id, revert: item.origin !== LOCAL, remove: false });
      add();
    };

    view.registerWriter(createRoute({
      DID_LOAD_ITEM: ({ root, props }) => {
        const item = query("GET_ITEM", props.id) as Item | null;
        if (root.ref.pencil || !item || !editable(item, query)) return;
        const pencil = root.ref.pencil = document.createElement("button");
        pencil.type = "button";
        // FilePond's own round button, from its own stylesheet.
        pencil.className = "filepond--file-action-button filepond--action-image-editor";
        pencil.innerHTML = PENCIL;
        // Where it stands on a preview, in FilePond's own words for its other buttons.
        if (preview) pencil.dataset.align = query("GET_STYLE_BUTTON_IMAGE_EDITOR_POSITION") as string;
        const label = document.createElement("span");
        label.textContent = query("GET_IMAGE_EDITOR_LABEL") as string;
        pencil.append(label);
        // The row of the name takes no clicks, so the pencil says that it does.
        pencil.style.pointerEvents = "auto";
        Object.assign(pencil.style, preview ? { position: "absolute", width: "2em", height: "2em", padding: ".1875em", margin: "0 -.1875em -.1875em" } : { position: "absolute", right: "0", top: "calc(50% - .8125em)" });
        pencil.addEventListener("click", (event) => { event.stopPropagation(); void open(root, props.id); });
        // Not the start of dragging the file to another place.
        pencil.addEventListener("pointerdown", (event) => event.stopPropagation());
        // Beside the file's name, and not in it: FilePond hides the name from screen readers, which hear it elsewhere.
        if (!preview) Object.assign(view.element.style, { position: "relative", paddingRight: "2.25em" });
        view.element.append(pencil);
      },
      OPEN_IMAGE_EDITOR: ({ root, props }) => void open(root, props.id),
    }));
  });

  return {
    options: {
      allowImageEditor: [true, Type.BOOLEAN],
      imageEditorOptions: [null, Type.OBJECT],
      imageEditorOpenOnAdd: [false, Type.BOOLEAN],
      imageEditorLabel: ["Edit image", Type.STRING],
      styleButtonImageEditorPosition: ["center bottom", Type.STRING],
      imageEditorFilterItem: [(item: Item) => !/svg|gif/.test(item.file.type), Type.FUNCTION],
      imageEditorOnError: [null, Type.FUNCTION],
      imageEditorRemoveStored: [false, Type.BOOLEAN],
    },
  };
};

/** For `FilePond.registerPlugin`. */
export default plugin as unknown as (core: unknown) => unknown;
