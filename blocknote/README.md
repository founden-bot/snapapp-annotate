# blocknote-image-editor

Crop, rotate, annotate and safely redact images inside BlockNote (`@blocknote/core` and `@blocknote/react`) with [SnapApp Annotate](https://snapapp.im/annotate).

Live demo: [https://snapapp.im/annotate/blocknote](https://snapapp.im/annotate/blocknote)

## Install

```bash
npm install blocknote-image-editor
```

`blocknote-image-editor` installs `snapapp-annotate` beside itself and lists `@blocknote/core` (and optionally `react`) as peer dependencies.

## Quick start (React)

Drop `<BlockNoteImageEditor editor={editor} />` right beside `<BlockNoteView editor={editor} />`. If you already pass `uploadFile` to `useCreateBlockNote`, it is reused automatically.

```tsx
import { useCreateBlockNote } from "@blocknote/react";
import { BlockNoteView } from "@blocknote/mantine";
import { BlockNoteImageEditor } from "blocknote-image-editor/react";

export function Editor({ uploadFile }: { uploadFile: (file: File) => Promise<string> }) {
  const editor = useCreateBlockNote({ uploadFile });
  return (
    <>
      <BlockNoteView editor={editor} />
      <BlockNoteImageEditor editor={editor} />
    </>
  );
}
```

## Hook or vanilla BlockNote

```ts
import { attachBlockNoteImageEditor, editBlockNoteImage } from "blocknote-image-editor";

const detach = attachBlockNoteImageEditor(editor, {
  // Optional: override editor.uploadFile
  async upload(file) {
    const body = new FormData();
    body.append("file", file);
    const res = await fetch("/api/upload", { method: "POST", body });
    return (await res.json()).url;
  },
});

// Trigger from any custom toolbar button:
await editBlockNoteImage(editor, blockId);
```

## Features

- **Reuses `editor.uploadFile` automatically**: zero extra wiring if your BlockNote editor already uploads files, or pass a custom `upload` callback.
- **Hover button, double-click & command**: hovering or clicking an image block shows a floating Edit image pencil button in its corner. Double-clicking or calling `editBlockNoteImage(editor, blockId)` opens the editor too.
- **One undo step**: calls `editor.updateBlock(id, { props: { url } })` so Ctrl+Z / Cmd+Z reverts the entire edit cleanly.
- **Irreversible redaction**: flattened pixels with the original image cleared from memory.
- **Zero external requests**: runs 100% locally in the browser under strict CSP.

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
