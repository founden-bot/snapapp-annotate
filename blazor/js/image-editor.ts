// The browser half of Blazor.ImageEditor. Built into src/wwwroot/image-editor.js by build.mjs.
import { bindImageInput } from "./input";
import { Annotator, annotate, canCaptureScreen, captureScreen, pickImage, type AnnotateResult, type AnnotationState, type AnnotatorOptions, type ImageSource } from "../../src/index";

type Calls = { invokeMethodAsync(name: string, ...values: unknown[]): Promise<unknown> };
declare const DotNet: { createJSStreamReference(from: Blob | Uint8Array): unknown };

const bytes = (state: AnnotationState) => DotNet.createJSStreamReference(new TextEncoder().encode(JSON.stringify(state)));
const read = (state?: string | null): AnnotationState | null => (state ? (JSON.parse(state) as AnnotationState) : null);
const picture = (url?: string | null, data?: Uint8Array | null): ImageSource | null => (data ? new Blob([data as BlobPart]) : url || null);

/** Hands the finished picture to C#, and waits until your code has kept it. An error there keeps the editor open. */
const save = (calls: Calls) => async ({ blob, state, width, height }: AnnotateResult) => {
  await calls.invokeMethodAsync("Save", DotNet.createJSStreamReference(blob), bytes(state), blob.type, width, height);
};

/** Over the whole page. True once saved, false when cancelled. */
async function over(calls: Calls, options: string, state: string | null, image: ImageSource | null): Promise<boolean> {
  return image !== null && (await annotate(image, { ...(JSON.parse(options) as AnnotatorOptions), state: read(state), onSave: save(calls) })) !== null;
}

export const open = (calls: Calls, options: string, state: string | null, url: string | null, data: Uint8Array | null) => over(calls, options, state, picture(url, data));
export const pick = async (calls: Calls, options: string, state: string | null) => over(calls, options, state, await pickImage());
export const capture = async (calls: Calls, options: string, state: string | null) => over(calls, options, state, await (canCaptureScreen() ? captureScreen() : pickImage()));

/** Source selection never goes through a .NET file input. The first stream starts inside onSave. */
export function input(button: HTMLButtonElement, calls: Calls) {
  const field = bindImageInput(button, async (file, signal) => {
    const made = await annotate(file, {
      ...(JSON.parse(button.dataset.editorOptions ?? "{}") as AnnotatorOptions),
      cancelButton: true, doneButton: true, onSave: save(calls),
    }, signal);
    if (!made && !signal.aborted) await calls.invokeMethodAsync("Cancel");
  }, message => { void calls.invokeMethodAsync("Fail", message); });
  return { destroy: field.destroy };
}

/** In an element of the page. */
export function create(host: HTMLElement, calls: Calls, options: string, state: string | null, url: string | null, data: Uint8Array | null, changes: boolean) {
  const make = (json: string) => new Annotator(host, {
    ...(JSON.parse(json) as AnnotatorOptions),
    onSave: save(calls),
    onCancel: () => void calls.invokeMethodAsync("Cancel"),
    onChange: changes ? (now) => void calls.invokeMethodAsync("Change", bytes(now)) : undefined,
    onError: (error) => void calls.invokeMethodAsync("Fail", error.message),
  });
  // What cannot be opened is told through Failed, by onError.
  const load = (image: ImageSource | null, from: AnnotationState | null) => { if (image !== null) void editor.load(image, from).catch(() => {}); };
  let editor = make(options), shown = picture(url, data);
  load(shown, read(state));
  return {
    load(src: string | null, bytes: Uint8Array | null) { load((shown = picture(src, bytes)), null); },
    options(json: string, other: boolean, src: string | null, bytes: Uint8Array | null) {
      const drawn = other ? null : editor.getState();
      editor.destroy();
      editor = make(json);
      if (other) shown = picture(src, bytes);
      load(shown, drawn);
    },
    undo: () => editor.undo(),
    redo: () => editor.redo(),
    // What the Done button does, for a page that has a button of its own: a failed save is told over the picture.
    save: () => (editor as unknown as { done(): Promise<void> }).done(),
    destroy: () => editor.destroy(),
  };
}
