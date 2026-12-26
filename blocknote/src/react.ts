/**
 * React hook and drop-in component for blocknote-image-editor.
 * Drop <BlockNoteImageEditor editor={editor} /> beside <BlockNoteView editor={editor} />
 * or call useBlockNoteImageEditor(editor, options) inside your editor component.
 */
import { useCallback, useEffect, useRef } from "react";
import {
  attachBlockNoteImageEditor,
  editBlockNoteImage,
  type BlockNoteEditorLike,
  type BlockNoteImageEditorOptions,
} from "./index";

export {
  attachBlockNoteImageEditor,
  editBlockNoteImage,
  type BlockNoteBlockLike,
  type BlockNoteEditorLike,
  type BlockNoteImageEditorOptions,
  type AnnotateResult,
  type AnnotatorOptions,
} from "./index";

/**
 * Attaches SnapApp Annotate to a BlockNote editor instance for the component's lifetime
 * and returns `{ editImage(blockId?) }` for custom toolbar triggers.
 */
export function useBlockNoteImageEditor(
  editor: BlockNoteEditorLike | null | undefined,
  options: BlockNoteImageEditorOptions = {},
) {
  const optsRef = useRef(options);
  optsRef.current = options;

  useEffect(() => {
    if (!editor) return;
    return attachBlockNoteImageEditor(editor, {
      get upload() { return optsRef.current.upload; },
      get editor() { return optsRef.current.editor; },
      get types() { return optsRef.current.types; },
      get urlProp() { return optsRef.current.urlProp; },
      get label() { return optsRef.current.label; },
      get button() { return optsRef.current.button; },
      get doubleClick() { return optsRef.current.doubleClick; },
      get load() { return optsRef.current.load; },
      get onError() { return optsRef.current.onError; },
    });
  }, [editor]);

  const editImage = useCallback(
    (blockId?: string) => (editor ? editBlockNoteImage(editor, blockId, optsRef.current) : Promise.resolve(false)),
    [editor],
  );

  return { editImage };
}

export interface BlockNoteImageEditorProps extends Omit<BlockNoteImageEditorOptions, "editor"> {
  editor: BlockNoteEditorLike | null | undefined;
  /** Options forwarded to snapapp-annotate (tools, cropRatios, language, colors, licenseKey, output). */
  annotatorOptions?: BlockNoteImageEditorOptions["editor"];
}

/** Zero-markup React component: render right beside <BlockNoteView editor={editor} />. */
export function BlockNoteImageEditor({ editor, annotatorOptions, ...rest }: BlockNoteImageEditorProps): null {
  useBlockNoteImageEditor(editor, { ...rest, editor: annotatorOptions });
  return null;
}

export default BlockNoteImageEditor;
