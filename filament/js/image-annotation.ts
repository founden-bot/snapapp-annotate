// The browser half of filament-image-annotation: our FilePond plugin, given to the FilePond that Filament's upload field brings.
// The editor itself is a file of its own, loaded when a picture is first opened.
import type { AnnotateResult, AnnotatorOptions, ImageSource } from "../../src/types";
import plugin from "../../filepond/src/index";

type Editor = typeof import("../../src/index");
type Options = AnnotatorOptions & { src?: string };
interface Pond { addFile(file: File): Promise<unknown>; getFiles(): { id: string }[]; removeFile(id: string, how: { revert: boolean }): void; allowMultiple: boolean; maxFiles: number | null; imageEditorOptions: Options | null }
interface FilePond { registerPlugin(plugin: unknown): void; setOptions(options: object): void; find(root: HTMLElement): Pond | null }

let editor: Promise<Editor> | undefined;
const load = (src = "") => (editor ??= import(/* @vite-ignore */ src) as Promise<Editor>).catch((error) => { editor = undefined; throw error; });

/** What the plugin calls `annotate`: build.mjs points its import of the editor here. */
export async function annotate(image: ImageSource, { src, ...options }: Options = {}): Promise<AnnotateResult | null> {
  return (await load(src)).annotate(image, options);
}

/** Only the fields of this package have the pencil. Filament's other uploads stay as they are. */
const register = (there: FilePond) => { there.registerPlugin(plugin); there.setOptions({ allowImageEditor: false }); };

// Set by Filament's upload field as its script loads, just before the first field is made.
const page = window as unknown as { FilePond?: FilePond };
let there = page.FilePond;
if (there) register(there);
else Object.defineProperty(page, "FilePond", { configurable: true, enumerable: true, get: () => there, set: (now: FilePond) => { there = now; register(now); } });

/**
 * Filament draws its list of files anew when the server says that a file is gone, unless a new one is on its way. Its own
 * image editor says so with the same switch, before it puts a new version in the place of the old one.
 */
const replacing = (root: EventTarget | null) => { ((window as unknown as { Alpine: { $data(root: EventTarget | null): { shouldUpdateState: boolean } } }).Alpine.$data(root)).shouldUpdateState = false; };
document.addEventListener("FilePond:editimage", (event) => replacing(event.target));

/** The button for a picture of the screen, under the field. Phones cannot take one, and have the camera in the field itself. */
document.addEventListener("FilePond:init", (event) => {
  const root = event.target as HTMLElement, field = root.closest<HTMLElement>("[data-image-capture]"), pond = there?.find(root);
  if (!field || !pond || !navigator.mediaDevices?.getDisplayMedia || field.querySelector(".sa-capture")) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "sa-capture";
  button.textContent = field.dataset.imageCapture!;
  Object.assign(button.style, { marginTop: ".5rem", padding: ".25rem 0", font: "inherit", fontSize: ".875rem", fontWeight: "600", color: "inherit", textDecoration: "underline", textUnderlineOffset: "3px", cursor: "pointer" });
  const { src, ...options } = pond.imageEditorOptions ?? {};
  // Browsers let a page ask for the screen only right after a click, so the editor is fetched as the pointer or the focus arrives.
  for (const kind of ["pointerenter", "pointerdown", "focus"]) button.addEventListener(kind, () => void load(src).catch(() => {}));
  button.addEventListener("click", async () => {
    const { captureScreen } = await load(src);
    const picture = await captureScreen();
    const made = picture && (await annotate(picture, { ...options, src }));
    if (!made) return;
    const old = pond.allowMultiple ? undefined : pond.getFiles()[0];
    if (old) {
      replacing(root);
      pond.removeFile(old.id, { revert: true });
      for (let wait = 0; wait < 100 && pond.getFiles().length; wait++) await new Promise((done) => setTimeout(done, 100));
    }
    const end = { "image/jpeg": "jpg", "image/webp": "webp" }[made.blob.type] ?? "png";
    await pond.addFile(new File([made.blob], `screenshot-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-")}.${end}`, { type: made.blob.type }));
  });
  (root.parentElement ?? field).append(button);
});
