# prosemirror-image-editor

Crop, rotate, annotate and safely redact images inside any ProseMirror editor with [SnapApp Annotate](https://snapapp.im/annotate).

Live demo: [https://snapapp.im/annotate/prosemirror](https://snapapp.im/annotate/prosemirror)

## Install

```bash
npm install prosemirror-image-editor
```

`prosemirror-image-editor` installs `snapapp-annotate` beside itself and lists `prosemirror-model`, `prosemirror-state` and `prosemirror-view` as peer dependencies.

## Quick start

```ts
import { EditorState } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { history } from "prosemirror-history";
import { schema } from "prosemirror-schema-basic";
import { imageEditor, editImageAt } from "prosemirror-image-editor";

const view = new EditorView(document.querySelector("#editor")!, {
  state: EditorState.create({
    schema,
    plugins: [
      history(),
      imageEditor({
        async upload(file) {
          const body = new FormData();
          body.append("file", file);
          const res = await fetch("/api/upload", { method: "POST", body });
          const { url } = await res.json();
          return url;
        },
      }),
    ],
  }),
});

// Trigger from any custom toolbar button (edits selected image or image at pos):
editImageAt(view);
```

## Features

- **Hover button, double-click & command**: hovering or clicking an image shows a floating Edit image pencil button in its corner. Double-clicking the image or calling `editImageAt(view, pos)` opens the editor too.
- **Collab-safe position tracking**: maps the editing image position through `tr.mapping.mapResult` so concurrent document edits or collaborative updates never overwrite the wrong node.
- **Single undo step**: writes the updated `src` (and proportional `height` if numeric `width` and `height` attributes exist) in one `setNodeMarkup` transaction so `prosemirror-history` undo reverts cleanly in one step.
- **Irreversible redaction**: redacted areas are flattened with fresh pixels and the original image is cleared from memory.
- **Zero external requests**: runs 100% in the browser, works under strict CSP.

## Options

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `upload` | `(file, about) => string \| Promise<string>` | data URL | Uploads the edited image and returns its URL. |
| `editor` | `AnnotatorOptions` | `{}` | Options forwarded to `snapapp-annotate` (`tools`, `cropRatios`, `language`, `colors`, `licenseKey`, `output`). |
| `types` | `string[]` | `["image"]` | ProseMirror node type names to treat as editable images. |
| `srcAttr` | `string` | `"src"` | Attribute name storing the image URL. |
| `label` | `string` | localized `"Edit image"` | Tooltip and `aria-label` for the floating button. |
| `button` | `boolean` | `true` | Show the floating pencil button on hover/click. |
| `doubleClick` | `boolean` | `true` | Open the editor when double-clicking an image. |
| `load` | `(src) => string \| Blob \| Promise<string \| Blob>` | `undefined` | Proxy or fetch cross-origin images before opening. |
| `onError` | `(error: Error) => void` | `console.error` | Error callback when loading or uploading fails. |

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
