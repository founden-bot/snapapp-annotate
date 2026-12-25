# lexical-image-editor

Crop, rotate, annotate and safely redact images right inside **Lexical** and **`@lexical/react`** using SnapApp Annotate. Works with your existing custom Lexical `ImageNode` or with the included drop-in `EditableImageNode`, adds a floating **Edit image** pencil button on every image, supports double-click and `EDIT_IMAGE_COMMAND`, and records every edit in one `HistoryPlugin` undo step.

Live demo: [snapapp.im/annotate/lexical](https://snapapp.im/annotate/lexical)

## Install

```sh
npm install lexical-image-editor
```

Works with `lexical >= 0.16` and `@lexical/react >= 0.16` (React 18 and 19).

## Usage with `@lexical/react`

```tsx
import { LexicalComposer } from "@lexical/react/LexicalComposer";
import { RichTextPlugin } from "@lexical/react/LexicalRichTextPlugin";
import { ContentEditable } from "@lexical/react/LexicalContentEditable";
import { HistoryPlugin } from "@lexical/react/LexicalHistoryPlugin";
import { LexicalErrorBoundary } from "@lexical/react/LexicalErrorBoundary";
import { EditableImageNode, ImageEditorPlugin } from "lexical-image-editor/react";

export function Editor() {
  return (
    <LexicalComposer
      initialConfig={{
        namespace: "docs",
        nodes: [EditableImageNode],
        onError: console.error,
      }}
    >
      <RichTextPlugin
        contentEditable={<ContentEditable />}
        placeholder={<div>Write here...</div>}
        ErrorBoundary={LexicalErrorBoundary}
      />
      <HistoryPlugin />
      <ImageEditorPlugin
        upload={async (file) => {
          const body = new FormData();
          body.append("file", file);
          const res = await fetch("/api/images", { method: "POST", body });
          if (!res.ok) throw new Error("Upload failed");
          return (await res.json()).url;
        }}
      />
    </LexicalComposer>
  );
}
```

## Using with your own Lexical `ImageNode`

Already have a custom `ImageNode` (from Lexical Playground, Payload CMS, or your own app)? Pass `getImage` and `updateImage` (or expose `getSrc` / `setSrc` on your node):

```tsx
<ImageEditorPlugin
  getImage={(node) => (node instanceof MyImageNode ? { src: node.getSrc(), alt: node.getAltText() } : null)}
  updateImage={(node, { src, width, height }) => {
    if (node instanceof MyImageNode) {
      node.setSrc(src);
      node.setWidthAndHeight(width, height);
    }
  }}
  upload={upload}
/>
```

## Vanilla Lexical (without React)

```js
import { createEditor } from "lexical";
import { registerImageEditor, EDIT_IMAGE_COMMAND } from "lexical-image-editor";

const editor = createEditor({ namespace: "app", nodes: [MyImageNode] });
const unregister = registerImageEditor(editor, { upload });

// Trigger programmatically for a specific node key or selected image:
editor.dispatchCommand(EDIT_IMAGE_COMMAND, nodeKey);
```

## License

Plugin wrapper: MIT. The bundled editor (`snapapp-annotate`) is free in any product (commercial included) with a small SnapApp mark in the editor corner; exported images never carry a watermark. A one-time license key from [snapapp.im/annotate#license](https://snapapp.im/annotate#license) removes the mark.
