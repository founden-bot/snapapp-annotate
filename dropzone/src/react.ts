/**
 * React hook for `react-dropzone` (and any file input): wraps `onDrop` to manage
 * preview object URLs, sequential or on-demand image editing with SnapApp Annotate,
 * re-editing until redacted, and clean object URL revocation on remove/unmount.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { annotate, type AnnotateResult, type AnnotationState, type AnnotatorOptions } from "snapapp-annotate";

export type { AnnotatorOptions } from "snapapp-annotate";

export interface DropzoneEditorItem {
  /** Stable identifier for this queued file. */
  id: string;
  /** The latest File (edited if saved, otherwise the originally dropped File). */
  file: File;
  /** Object URL for rendering an `<img>` preview (null for non-image files). */
  preview: string | null;
  /** True after the user has edited and saved this image at least once. */
  edited: boolean;
  /** True when the file is a raster image editable by SnapApp Annotate. */
  isImage: boolean;
}

export interface UseDropzoneEditorOptions {
  /** Options forwarded to snapapp-annotate (tools, cropRatios, language, colors, licenseKey, output). */
  editor?: Omit<AnnotatorOptions, "onSave" | "onCancel" | "state">;
  /** Open the editor automatically for each image as soon as files are dropped. Default: false. */
  openOnDrop?: boolean;
  /** When `openOnDrop` is true, remove an image if the user cancels the editor. Default: true. */
  removeOnCancel?: boolean;
  /** Initial files to pre-populate the queue (e.g. a sample image). */
  initialFiles?: File[];
  /** Called whenever the file list changes (add, edit, remove, clear). */
  onChange?: (files: File[]) => void;
  /** Called after an image is edited and saved. */
  onEdit?: (edited: File, result: AnnotateResult) => void;
  /** Called if editing fails. Default: console.error. */
  onError?: (error: Error) => void;
}

export interface UseDropzoneEditorResult {
  items: DropzoneEditorItem[];
  /** Pass straight to `useDropzone({ onDrop })`. */
  onDrop: (acceptedFiles: File[]) => void;
  /** Opens SnapApp Annotate for the item with the given `id`. */
  edit: (id: string) => Promise<File | null>;
  /** Removes one item and revokes its preview URL. */
  remove: (id: string) => void;
  /** Clears all items and revokes all preview URLs. */
  clear: () => void;
}

const isEditableImage = (file: File): boolean => {
  const type = (file.type || "").toLowerCase();
  if (type.startsWith("image/") && type !== "image/svg+xml") return true;
  if (!type) return /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(file.name);
  return false;
};

const outputType = (file: File): "image/png" | "image/jpeg" | "image/webp" => {
  const t = (file.type || "").toLowerCase();
  if (t === "image/jpeg" || t === "image/jpg") return "image/jpeg";
  if (t === "image/webp") return "image/webp";
  return "image/png";
};

const outputName = (name: string, type: string): string => {
  const ext = type === "image/jpeg" ? "jpg" : type.slice(6);
  const bare = (name || "image").replace(/\.\w+$/, "");
  return `${bare}.${ext}`;
};

let seq = 0;
const makeItem = (file: File): DropzoneEditorItem => {
  const isImage = isEditableImage(file);
  return {
    id: `dz-${++seq}`,
    file,
    preview: isImage && typeof URL !== "undefined" ? URL.createObjectURL(file) : null,
    edited: false,
    isImage,
  };
};

export function useDropzoneEditor(options: UseDropzoneEditorOptions = {}): UseDropzoneEditorResult {
  const optsRef = useRef(options);
  optsRef.current = options;

  const [items, setItems] = useState<DropzoneEditorItem[]>(() => (options.initialFiles ?? []).map(makeItem));
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const keptRef = useRef(new Map<string, { from: File; state: AnnotationState }>());
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      for (const item of itemsRef.current) {
        if (item.preview) URL.revokeObjectURL(item.preview);
      }
      keptRef.current.clear();
    };
  }, []);

  const commit = useCallback((updater: (prev: DropzoneEditorItem[]) => DropzoneEditorItem[]) => {
    setItems((prev) => {
      const next = updater(prev);
      itemsRef.current = next;
      optsRef.current.onChange?.(next.map((item) => item.file));
      return next;
    });
  }, []);

  const remove = useCallback((id: string) => {
    keptRef.current.delete(id);
    commit((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target?.preview) URL.revokeObjectURL(target.preview);
      return prev.filter((i) => i.id !== id);
    });
  }, [commit]);

  const clear = useCallback(() => {
    keptRef.current.clear();
    commit((prev) => {
      for (const item of prev) {
        if (item.preview) URL.revokeObjectURL(item.preview);
      }
      return [];
    });
  }, [commit]);

  const runEdit = useCallback(async (id: string, fromAutoOpen: boolean): Promise<File | null> => {
    if (!aliveRef.current) return null;
    const current = itemsRef.current.find((i) => i.id === id);
    if (!current || !current.isImage) return null;

    const opts = optsRef.current;
    const own = opts.editor ?? {};
    const again = keptRef.current.get(id);
    const source = again?.from ?? current.file;
    let told: unknown = null;
    const fail = (error: Error) => {
      if (error === told) return;
      told = error;
      if (opts.onError) opts.onError(error);
      else console.error("dropzone-image-editor:", error);
    };

    let result: AnnotateResult | null = null;
    try {
      result = await annotate(source, {
        tools: ["crop", "arrow", "box", "ellipse", "pen", "highlight", "text", "step", "redact"],
        ...own,
        state: again?.state ?? null,
        output: { type: outputType(source), quality: 0.9, ...own.output },
        onError: (error) => { own.onError?.(error); fail(error); },
      });
    } catch (error) {
      fail(error as Error);
      return null;
    }

    if (!aliveRef.current || !itemsRef.current.some((i) => i.id === id)) return null;
    if (!result) {
      if (fromAutoOpen && opts.removeOnCancel !== false) {
        remove(id);
      }
      return null;
    }

    const edited = new File([result.blob], outputName(current.file.name, result.blob.type), {
      type: result.blob.type,
      lastModified: Date.now(),
    });
    if (result.state.shapes.some((shape) => shape.kind === "redact")) {
      keptRef.current.delete(id);
    } else {
      keptRef.current.set(id, { from: source, state: result.state });
    }

    const preview = URL.createObjectURL(edited);
    commit((prev) => prev.map((item) => {
      if (item.id !== id) return item;
      if (item.preview) URL.revokeObjectURL(item.preview);
      return { ...item, file: edited, preview, edited: true };
    }));
    opts.onEdit?.(edited, result);
    return edited;
  }, [commit, remove]);

  const edit = useCallback((id: string): Promise<File | null> => {
    let out: File | null = null;
    queueRef.current = queueRef.current.then(async () => {
      out = await runEdit(id, false);
    });
    return queueRef.current.then(() => out);
  }, [runEdit]);

  const onDrop = useCallback((acceptedFiles: File[]) => {
    const added = acceptedFiles.map(makeItem);
    if (!added.length) return;
    commit((prev) => [...prev, ...added]);
    if (optsRef.current.openOnDrop) {
      for (const item of added) {
        if (!item.isImage) continue;
        queueRef.current = queueRef.current.then(async () => {
          await runEdit(item.id, true);
        });
      }
    }
  }, [commit, runEdit]);

  return { items, onDrop, edit, remove, clear };
}

export default useDropzoneEditor;
