"use client";
import { forwardRef, useEffect, useRef, type CSSProperties } from "react";
import { Annotator as Editor } from "./editor";
import type { AnnotationState, AnnotatorOptions, ImageSource } from "./types";

export { annotate, annotateScreen, canCaptureScreen, captureScreen, imageFrom, pickImage } from "./index";
export type * from "./types";

export interface AnnotatorProps extends AnnotatorOptions {
  /** The picture to open. A new one replaces it, with nothing drawn on it. */
  image?: ImageSource | null;
  className?: string;
  /** Give the editor a height here or in `className`. */
  style?: CSSProperties;
}

/** The editor as a React component. The ref holds the editor: `ref.current.toBlob()`, `.getState()`, `.undo()`. */
export const Annotator = forwardRef<Editor | null, AnnotatorProps>(function Annotator({ image, className, style, ...options }, ref) {
  const element = useRef<HTMLDivElement>(null), editor = useRef<Editor | null>(null), latest = useRef(options), kept = useRef<{ image: ImageSource; state: AnnotationState } | null>(null);
  latest.current = options;
  // What only the start of the editor reads: a change of these makes it anew, with the drawings kept.
  const { language, theme, licenseKey, cancelButton, doneButton, tools, colors, strings, cropRatio, cropRatios } = options, made = JSON.stringify({ language, theme, licenseKey, cancelButton, doneButton, tools, colors, strings, cropRatio, cropRatios });

  useEffect(() => {
    const now = new Editor(element.current!, {
      ...latest.current,
      onSave: (result) => latest.current.onSave?.(result),
      onCancel: () => latest.current.onCancel?.(),
      onChange: (state) => latest.current.onChange?.(state),
      onError: (error) => latest.current.onError?.(error),
    });
    const give = (value: Editor | null) => { editor.current = value; if (typeof ref === "function") ref(value); else if (ref) ref.current = value; };
    give(now);
    return () => { if (kept.current) kept.current.state = now.getState(); now.destroy(); give(null); };
    // The ref is read when the editor is made.
  }, [made]);

  useEffect(() => {
    if (!image) { kept.current = null; return; }
    const again = kept.current?.image === image ? kept.current.state : undefined;
    void editor.current?.load(image, again).then(() => { kept.current = { image, state: editor.current?.getState() ?? { version: 1, width: 0, height: 0, crop: null, shapes: [] } }; }, () => {});
  }, [image, made]);

  return <div ref={element} className={className} style={style} />;
});
