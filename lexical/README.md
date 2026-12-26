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

The plugin is MIT. The editor in it is [SnapApp Annotate](https://snapapp.im/annotate), which is free in any product, commercial ones too, as long as its small SnapApp mark stays in the editor. The finished pictures never have a mark. A license removes it, paid once:

| License | For | Price |
| --- | --- | --- |
| One product | One website or app | $199 once |
| All your products | Every website and app your company makes, client work included | $499 once |
| Tools for developers | A component, template or kit that other developers build with | $1,490 once |

The key goes in this package's own options:

```js
{ editor: { licenseKey: "SA1…" } }
```

[Get a license](https://snapapp.im/annotate#license). Questions: hello@snapapp.im
