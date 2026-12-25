/**
 * React plugin (`<ImageEditorPlugin />`) and drop-in `EditableImageNode` for `@lexical/react`.
 */
import React, { useEffect, useRef, type ReactElement } from "react";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import {
  DecoratorNode,
  type DOMConversionMap,
  type DOMExportOutput,
  type EditorConfig,
  type LexicalNode,
  type NodeKey,
  type SerializedLexicalNode,
  type Spread,
} from "lexical";
import {
  EDIT_IMAGE_COMMAND,
  registerImageEditor,
  type LexicalImageEditorOptions,
} from "./index";

export { EDIT_IMAGE_COMMAND, registerImageEditor, type LexicalImageEditorOptions, type LexicalImageInfo, type LexicalImageUpdate } from "./index";

export interface EditableImagePayload {
  src: string;
  altText?: string;
  width?: number;
  height?: number;
  key?: NodeKey;
}

export type SerializedEditableImageNode = Spread<
  {
    src: string;
    altText: string;
    width?: number;
    height?: number;
  },
  SerializedLexicalNode
>;

/** Ready-to-use Lexical DecoratorNode for images that works out of the box with ImageEditorPlugin. */
export class EditableImageNode extends DecoratorNode<ReactElement> {
  __src: string;
  __altText: string;
  __width?: number;
  __height?: number;

  static getType(): string {
    return "editable-image";
  }

  static clone(node: EditableImageNode): EditableImageNode {
    return new EditableImageNode(node.__src, node.__altText, node.__width, node.__height, node.__key);
  }

  static importJSON(serialized: SerializedEditableImageNode): EditableImageNode {
    return $createEditableImageNode({
      src: serialized.src,
      altText: serialized.altText,
      width: serialized.width,
      height: serialized.height,
    });
  }

  static importDOM(): DOMConversionMap | null {
    return {
      img: () => ({
        conversion: (domNode: Node) => {
          const img = domNode as HTMLImageElement;
          const src = img.getAttribute("src");
          if (!src) return null;
          const altText = img.getAttribute("alt") ?? "";
          const w = parseInt(img.getAttribute("width") ?? "", 10);
          const h = parseInt(img.getAttribute("height") ?? "", 10);
          return {
            node: $createEditableImageNode({
              src,
              altText,
              width: Number.isFinite(w) && w > 0 ? w : undefined,
              height: Number.isFinite(h) && h > 0 ? h : undefined,
            }),
          };
        },
        priority: 0,
      }),
    };
  }

  constructor(src: string, altText = "", width?: number, height?: number, key?: NodeKey) {
    super(key);
    this.__src = src;
    this.__altText = altText;
    this.__width = width;
    this.__height = height;
  }

  exportJSON(): SerializedEditableImageNode {
    return {
      type: "editable-image",
      version: 1,
      src: this.__src,
      altText: this.__altText,
      ...(this.__width ? { width: this.__width } : {}),
      ...(this.__height ? { height: this.__height } : {}),
    };
  }

  exportDOM(): DOMExportOutput {
    const img = document.createElement("img");
    img.src = this.__src;
    if (this.__altText) img.alt = this.__altText;
    if (this.__width) img.width = this.__width;
    if (this.__height) img.height = this.__height;
    return { element: img };
  }

  getSrc(): string {
    return this.getLatest().__src;
  }

  getAltText(): string {
    return this.getLatest().__altText;
  }

  setSrc(src: string): void {
    const writable = this.getWritable();
    writable.__src = src;
  }

  setWidthAndHeight(width?: number | "inherit", height?: number | "inherit"): void {
    const writable = this.getWritable();
    writable.__width = typeof width === "number" ? width : undefined;
    writable.__height = typeof height === "number" ? height : undefined;
  }

  createDOM(_config: EditorConfig): HTMLElement {
    const span = document.createElement("span");
    span.style.display = "inline-block";
    span.style.maxWidth = "100%";
    return span;
  }

  updateDOM(): false {
    return false;
  }

  decorate(): ReactElement {
    return React.createElement("img", {
      src: this.__src,
      alt: this.__altText,
      width: this.__width,
      height: this.__height,
      style: { maxWidth: "100%", height: "auto", display: "block", cursor: "pointer" },
      draggable: false,
    });
  }
}

export function $createEditableImageNode({ src, altText = "", width, height, key }: EditableImagePayload): EditableImageNode {
  return new EditableImageNode(src, altText, width, height, key);
}

export function $isEditableImageNode(node: LexicalNode | null | undefined): node is EditableImageNode {
  return node instanceof EditableImageNode;
}

/** Drop inside `<LexicalComposer>` to enable SnapApp Annotate on all images in the editor. */
export function ImageEditorPlugin(options: LexicalImageEditorOptions): null {
  const [editor] = useLexicalComposerContext();
  const optsRef = useRef(options);
  optsRef.current = options;

  useEffect(() => {
    return registerImageEditor(editor, {
      button: optsRef.current.button,
      doubleClick: optsRef.current.doubleClick,
      label: optsRef.current.label,
      editor: optsRef.current.editor,
      getImage: optsRef.current.getImage ? (node) => optsRef.current.getImage!(node) : undefined,
      updateImage: optsRef.current.updateImage
        ? (node, update) => optsRef.current.updateImage!(node, update)
        : undefined,
      upload: optsRef.current.upload
        ? (file, about) => optsRef.current.upload!(file, about)
        : undefined,
      load: optsRef.current.load ? (src) => optsRef.current.load!(src) : undefined,
      onError: optsRef.current.onError ? (err) => optsRef.current.onError!(err) : undefined,
    });
  }, [editor]);

  return null;
}

export default ImageEditorPlugin;
