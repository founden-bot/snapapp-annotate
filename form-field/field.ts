/**
 * An ordinary file input whose pictures can be marked up, for forms that a server renders (Django, Rails and any other):
 *
 *   <input type="file" data-image-annotation='{"src":"/static/editor.js","stored":"/media/photo.png","openOnAdd":true,"screenCapture":true,"options":{}}'>
 *
 * The finished picture takes the place of the chosen one in the input itself, so the form sends it like any other file.
 * The editor (`src`) is fetched when somebody opens the first picture. In the npm package it lies beside this script, so
 * there one script and the bare attribute are enough:
 *
 *   <script src="https://cdn.jsdelivr.net/npm/snapapp-annotate@1/dist/field.js" data-options='{"licenseKey":"SA1..."}' defer></script>
 *   <input type="file" accept="image/*" data-image-annotation>
 */
import type { AnnotationState, AnnotatorOptions, ImageSource } from "../src/types";
import { installAttachments } from "./attachments";

type Editor = typeof import("../src/index");
interface Settings {
  /** Where the editor's script is. Without it: index.js beside this script. */
  src: string;
  /** The picture the record has now, which can be marked up as long as no new one is chosen. */
  stored?: string | null;
  /** Opens each picture as it is chosen. One that is canceled is not added. */
  openOnAdd?: boolean;
  /** A button that takes a picture of a browser tab, a window or the screen. */
  screenCapture?: boolean;
  options?: AnnotatorOptions;
}

/** "Mark up" and "Take a screenshot". */
const LABELS: Record<string, [string, string]> = {
  "ar": ["إضافة علامات", "التقاط صورة للشاشة"],
  "cs": ["Přidat poznámky", "Pořídit snímek obrazovky"],
  "da": ["Marker på billedet", "Tag et skærmbillede"],
  "de": ["Bild markieren", "Screenshot aufnehmen"],
  "en": ["Mark up", "Take a screenshot"],
  "es": ["Anotar", "Hacer una captura de pantalla"],
  "fi": ["Merkitse kuvaan", "Ota kuvakaappaus"],
  "fr": ["Annoter", "Faire une capture d’écran"],
  "he": ["סימון על התמונה", "צילום מסך"],
  "hu": ["Megjelölés", "Képernyőkép készítése"],
  "it": ["Annota", "Cattura una schermata"],
  "ja": ["画像に書き込む", "スクリーンショットを撮る"],
  "ko": ["이미지에 표시하기", "스크린샷 찍기"],
  "nb": ["Marker på bildet", "Ta et skjermbilde"],
  "nl": ["Tekenen op afbeelding", "Schermafbeelding maken"],
  "pl": ["Zaznacz na obrazie", "Zrób zrzut ekranu"],
  "pt-BR": ["Anotar", "Fazer uma captura de tela"],
  "pt-PT": ["Anotar", "Fazer uma captura de ecrã"],
  "ru": ["Сделать пометки", "Сделать снимок экрана"],
  "sv": ["Markera på bilden", "Ta en skärmbild"],
  "tr": ["Görselde işaretle", "Ekran görüntüsü al"],
  "uk": ["Зробити позначки", "Зробити знімок екрана"],
  "zh-CN": ["标注图片", "截取屏幕"],
  "zh-TW": ["標註圖片", "擷取螢幕畫面"],
};
const words = (language = "en") => LABELS[language] ?? LABELS[Object.keys(LABELS).find((key) => key.split("-")[0].toLowerCase() === language.split("-")[0].toLowerCase()) ?? "en"];

/** This script's own tag: where it came from, and in `data-options` the options of every field on the page. */
const own = document.currentScript as HTMLScriptElement | null;
const beside = own?.src ? new URL("index.js", own.src).href : "", everywhere = JSON.parse(own?.dataset.options || "{}") as AnnotatorOptions;

let editor: Promise<Editor> | undefined;
const load = (src: string) => (editor ??= import(/* @vite-ignore */ src) as Promise<Editor>).catch((error) => { editor = undefined; throw error; });

const seen = new WeakMap<Element, Element>();
/** The originals, by the file that was made of them, so that an arrow can still be moved. A covered picture is never kept. */
const kept = new WeakMap<File, { from: File | string; state: AnnotationState }>();
const editable = (file: File) => /^image\//.test(file.type) && !/svg|gif/.test(file.type);
const END: Record<string, string> = { "image/jpeg": "jpg", "image/webp": "webp", "image/png": "png" };

/** The new file, or null when it was canceled or the picture would not open. The editor has said why. */
async function edit(source: File | string, { src, options = {} }: Settings, screen?: ImageSource, attachment = false): Promise<File | null> {
  // `screen` is a picture of the screen, which is no file yet: `source` is then only the name it gets.
  const again = source instanceof File ? kept.get(source) : undefined, from = again?.from ?? source;
  const name = from instanceof File ? from.name : decodeURIComponent(new URL(from, location.href).pathname.split("/").pop() || "image.png");
  const type = /\.jpe?g$/i.test(name) ? "image/jpeg" : /\.webp$/i.test(name) ? "image/webp" : "image/png";
  try {
    const made = await (await load(src)).annotate(screen ?? from, { ...options, output: { type, ...options.output }, state: again?.state ?? null });
    if (!made) return null;
    const file = new File([made.blob], `${name.replace(/\.\w+$/, "") || "image"}.${made.blob.type === type && /\.jpeg$/i.test(name) ? "jpeg" : END[made.blob.type] ?? "png"}`, { type: made.blob.type });
    if (!attachment && !screen && !made.state.shapes.some((shape) => shape.kind === "redact")) kept.set(file, { from, state: made.state });
    return file;
  } catch (error) {
    if (attachment) throw error;
    console.error(error);
    return null;
  }
}

function settingsFor(value?: string): Settings {
  const given = JSON.parse(value || "{}") as Partial<Settings>;
  return { ...given, src: given.src ?? beside, options: { ...everywhere, ...given.options } };
}

function dress(input: HTMLInputElement) {
  const before = seen.get(input);
  // A page that updates itself in place (morphing) may have taken our buttons away, since the server knows nothing of them.
  if (before) { if (!before.isConnected) input.after(before); return; }
  const settings = settingsFor(input.dataset.imageAnnotation);
  const [markUp, capture] = words(settings.options?.language ?? (document.documentElement.lang || "en"));
  // A copied form (Django's "Add another", a page that Turbo kept) brings a copy of this too.
  if (input.nextElementSibling?.matches(".image-annotation")) input.nextElementSibling.remove();
  const bar = document.createElement("span");
  bar.className = "image-annotation";
  bar.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;margin:8px 0";
  input.after(bar);
  seen.set(input, bar);
  let addresses: string[] = [], ours = false;

  const button = (text: string, picture: string | null, press: () => Promise<void>) => {
    const made = document.createElement("button");
    made.type = "button";
    made.style.cssText = "display:inline-flex;align-items:center;gap:8px;margin:0;padding:5px 11px;border:1px solid #8885;border-radius:8px;background:transparent;color:inherit;font:inherit;line-height:1.4;cursor:pointer";
    if (picture) {
      const image = document.createElement("img");
      image.src = picture; image.alt = "";
      image.style.cssText = "width:auto;height:44px;max-width:88px;object-fit:cover;border-radius:4px;box-shadow:0 0 0 1px #8885";
      made.append(image);
    }
    made.append(text);
    made.addEventListener("click", async () => { made.disabled = true; await press(); made.disabled = false; });
    bar.append(made);
    return made;
  };

  const put = (files: File[]) => {
    const list = new DataTransfer();
    for (const file of files) list.items.add(file);
    input.files = list.files;
    // For everything else on the page that follows this input.
    ours = true;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
    ours = false;
  };

  const draw = () => {
    addresses.forEach((address) => URL.revokeObjectURL(address));
    addresses = [];
    bar.replaceChildren();
    if (input.disabled) return;
    const files = [...input.files ?? []];
    files.forEach((file, index) => {
      if (!editable(file)) return;
      const address = URL.createObjectURL(file);
      addresses.push(address);
      button(markUp, address, async () => { const made = await edit(file, settings); if (made) put(files.map((other, at) => (at === index ? made : other))); })
        .setAttribute("aria-label", files.length > 1 ? `${markUp}: ${file.name}` : markUp);
    });
    if (!files.length && settings.stored) button(markUp, settings.stored, async () => { const made = await edit(settings.stored!, settings); if (made) put([made]); });
    // Phones cannot take a picture of the screen, and offer their camera in the input itself.
    if (settings.screenCapture && "getDisplayMedia" in (navigator.mediaDevices ?? {})) {
      const shot = button(capture, null, async () => {
        const picture = await (await load(settings.src)).captureScreen();
        const made = picture && await edit(`screenshot-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-")}.png`, settings, picture);
        if (made) put(input.multiple ? [...input.files ?? [], made] : [made]);
      });
      // Browsers let a page ask for the screen only right after a click, so the editor is fetched as the pointer or the focus arrives.
      for (const kind of ["pointerenter", "pointerdown", "focus"]) shot.addEventListener(kind, () => void load(settings.src).catch(() => {}));
    }
  };

  // With openOnAdd, whatever else listens to this input hears of a picture only once it is finished.
  if (settings.openOnAdd) input.addEventListener("input", (event) => { if (!ours) event.stopImmediatePropagation(); }, true);
  input.addEventListener("change", async (event) => {
    if (ours || !settings.openOnAdd) return draw();
    event.stopImmediatePropagation();
    // Out of the form until each is finished, so that nothing unmarked is ever sent.
    const files = [...input.files ?? []], done: File[] = [];
    input.value = "";
    for (const file of files) { const made = editable(file) ? await edit(file, settings) : file; if (made) done.push(made); }
    put(done);
  }, true);
  input.form?.addEventListener("reset", () => setTimeout(draw));
  draw();
}

const all = () => {
  document.querySelectorAll<HTMLInputElement>("input[type=file][data-image-annotation]").forEach(dress);
  document.querySelectorAll("[inert][data-annotation-pending]").forEach((wrapper) => wrapper.removeAttribute("inert"));
};
const page = window as unknown as { imageAnnotationField?: true };
if (!page.imageAnnotationField) {
  page.imageAnnotationField = true;
  installAttachments((file, settings) => edit(file, settingsFor(settings), undefined, true));
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", all); else all();
  // Forms that arrive later or change in place: Turbo, htmx, Django's "Add another".
  new MutationObserver((changes) => { if (changes.some((change) => change.addedNodes.length || change.removedNodes.length)) all(); }).observe(document.documentElement, { childList: true, subtree: true });
}
