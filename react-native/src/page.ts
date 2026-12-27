/** The page inside the WebView: the editor, and the talk with the app around it. It is built into one string (build.mjs) and loads nothing. */
import { createAnnotator, type Annotator } from "snapapp-annotate";
import { PART, type ToApp, type ToPage } from "./wire";

declare global { interface Window { ReactNativeWebView: { postMessage(text: string): void }; markup(message: ToPage): void } }

const box = document.getElementById("editor")!;
const tell = (message: ToApp) => window.ReactNativeWebView.postMessage(JSON.stringify(message));
let editor: Annotator | undefined, opening: Extract<ToPage, { t: "open" }> | undefined, parts: Uint8Array[] = [], waits: { resolve(): void; reject(error: Error): void } | undefined;

const bytes = (base64: string) => {
  const text = atob(base64), out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i);
  return out;
};

const base64 = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve((reader.result as string).slice((reader.result as string).indexOf(",") + 1));
  reader.onerror = () => reject(reader.error ?? new Error("The finished picture could not be read."));
  reader.readAsDataURL(blob);
});

function open({ id, type, options: { look, ...options } }: Extract<ToPage, { t: "open" }>, picture: Blob) {
  editor?.destroy();
  for (const [name, value] of Object.entries({ accent: look?.accent, "accent-text": look?.accentText, background: look?.background, panel: look?.panel, text: look?.text, radius: look?.radius, font: look?.font }))
    if (value) box.style.setProperty(`--annotate-${name}`, value); else box.style.removeProperty(`--annotate-${name}`);
  editor = createAnnotator(box, null, {
    ...options,
    output: { type: type === "image/jpeg" || type === "image/heic" ? "image/jpeg" : "image/png", quality: 0.92, ...options.output },
    onCancel: () => tell({ t: "cancel", id }),
    onChange: (state) => tell({ t: "change", id, state }),
    onError: (error) => tell({ t: "failed", id, message: error.message, saving: Boolean(waits) }),
    onSave: async ({ blob, width, height, state }) => {
      const data = await base64(blob), count = Math.ceil(data.length / PART);
      for (let at = 0; at < count; at++) tell({ t: "part", id, at, data: data.slice(at * PART, (at + 1) * PART) });
      const answer = new Promise<void>((resolve, reject) => { waits = { resolve, reject }; });
      tell({ t: "save", id, type: blob.type, width, height, state, parts: count });
      await answer;
    },
  });
  editor.load(picture, options.state).then(() => tell({ t: "opened", id }), () => { /* onError has told it */ });
}

window.markup = (message) => {
  if (message.t === "open") { opening = message; parts = []; return; }
  if (message.t === "part") {
    if (!opening || opening.id !== message.id) return;
    parts[message.at] = bytes(message.data);
    if (parts.filter(Boolean).length < opening.parts) return;
    const now = opening, picture = new Blob(parts as BlobPart[], { type: now.type });
    opening = undefined;
    parts = [];
    return open(now, picture);
  }
  if (message.t === "saved") {
    const waiting = waits;
    // The error's own words go to the app; the editor tells the user in their language.
    if (message.error) waiting?.reject(new Error(message.error)); else waiting?.resolve();
    // After the editor has told its story, so that "failed" still knows a save was under way.
    setTimeout(() => { if (waits === waiting) waits = undefined; }, 0);
    return;
  }
  if (message.what === "done") return void editor?.["done"]();
  editor?.[message.what]();
};
tell({ t: "ready" });
