/** The same component and hook in a browser (Expo for web), where the editor needs no WebView. */
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, type ReactElement } from "react";
import { annotate, createAnnotator, type AnnotateResult, type Annotator, type AnnotatorOptions } from "snapapp-annotate";
import type { ImageMarkupHandle, ImageMarkupProps, Look, MarkupOptions, MarkupResult, OpenMarkup } from "./types";
import { kindOf, SIZE, TOOLS } from "./wire";

export type * from "./types";

const asError = (reason: unknown): Error => (reason instanceof Error ? reason : new Error(String(reason)));

async function pictureOf(image: ImageMarkupProps["image"]): Promise<Blob> {
  if (typeof image === "object" && "base64" in image) {
    const plain = image.base64.replace(/^data:[^,]*,/, "");
    return (await fetch(`data:${kindOf(plain)};base64,${plain}`)).blob();
  }
  const uri = typeof image === "string" ? image : image?.uri;
  if (!uri) throw new Error("There is no picture to open: `image` is empty.");
  const answer = await fetch(uri);
  if (!answer.ok) throw new Error(`The picture could not be read: ${uri.slice(0, 200)}`);
  return answer.blob();
}

async function toResult({ blob, width, height, state }: AnnotateResult): Promise<MarkupResult> {
  const uri = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  const file = new File([blob], `photo.${blob.type === "image/jpeg" ? "jpg" : blob.type.slice(6)}`, { type: blob.type });
  return { uri, file, base64: uri.slice(uri.indexOf(",") + 1), type: blob.type as MarkupResult["type"], width, height, state };
}

const looks = (look: Look = {}): Record<string, string> => Object.fromEntries(Object.entries({ accent: look.accent, "accent-text": look.accentText, background: look.background, panel: look.panel, text: look.text, radius: look.radius, font: look.font }).filter(([, value]) => value).map(([name, value]) => [`--annotate-${name}`, value as string]));
const optionsOf = (options: MarkupOptions, blob: Blob): AnnotatorOptions => {
  const { tools, tool, colors, color, size, redactStyle, cropRatios, cropRatio, state, language, strings, theme, cancelButton, doneButton, licenseKey, output } = options;
  return { tools: tools ?? TOOLS, tool, colors, color, size: size ?? SIZE, redactStyle, cropRatios, cropRatio, state, language, strings, theme, cancelButton, doneButton, licenseKey, output: { type: blob.type === "image/jpeg" ? "image/jpeg" : "image/png", quality: 0.92, ...output } };
};

export const ImageMarkup = forwardRef<ImageMarkupHandle, ImageMarkupProps>(function ImageMarkup(props, ref) {
  const box = useRef<HTMLDivElement>(null), editor = useRef<Annotator | null>(null), now = useRef(props);
  now.current = props;
  const { image } = props, key = typeof image === "string" ? image : image && "base64" in image ? image.base64 : image?.uri;
  useEffect(() => {
    let left = false;
    pictureOf(now.current.image).then((blob) => {
      if (left || !box.current) return;
      const options = optionsOf(now.current, blob);
      let saving = false;
      editor.current = createAnnotator(box.current, blob, {
        ...options,
        onSave: async (result) => { saving = true; try { await now.current.onDone(await toResult(result)); saving = false; } catch (reason) { throw asError(reason); } },
        onCancel: () => now.current.onCancel?.(),
        onChange: (state) => now.current.onChange?.(state),
        onError: (error) => { now.current.onError?.(error, saving ? "saving" : "opening"); saving = false; },
      });
    }).catch((reason) => { if (!left) now.current.onError?.(asError(reason), "opening"); });
    return () => { left = true; editor.current?.destroy(); editor.current = null; };
  }, [key]);
  useImperativeHandle(ref, () => ({ done: () => { void editor.current?.["done"](); }, undo: () => editor.current?.undo(), redo: () => editor.current?.redo(), clear: () => editor.current?.clear() }), []);
  const style = useMemo(() => ({ display: "flex", flex: 1, minHeight: 0, flexDirection: "column", ...looks(props.look), ...flat(props.style) }) as React.CSSProperties, [props.look, props.style]);
  return <div style={style}><div ref={box} style={{ flex: 1, minHeight: 0 }} /></div>;
});

/** React Native style arrays, one after the other. */
function flat(style: unknown): Record<string, unknown> {
  return Array.isArray(style) ? Object.assign({}, ...style.map(flat)) : style && typeof style === "object" ? (style as Record<string, unknown>) : {};
}

export function useImageMarkup(defaults: MarkupOptions = {}): [OpenMarkup, ReactElement] {
  const base = useRef(defaults);
  base.current = defaults;
  const markup = useCallback<OpenMarkup>(async (image, given = {}) => {
    const { onDone, ...options } = { ...base.current, ...given }, blob = await pictureOf(image);
    let last: MarkupResult | null = null;
    // The dialog hangs on the page itself, so its colours stand there while it is open.
    const page = document.documentElement.style, look = Object.entries(looks(options.look)), before = look.map(([name]) => page.getPropertyValue(name));
    look.forEach(([name, value]) => page.setProperty(name, value));
    const done = await annotate(blob, { ...optionsOf(options, blob), onSave: async (result) => { last = await toResult(result); await onDone?.(last); } }).finally(() => look.forEach(([name], at) => (before[at] ? page.setProperty(name, before[at]!) : page.removeProperty(name))));
    return done ? last : null;
  }, []);
  return [markup, <></>];
}
