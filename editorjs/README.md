# editorjs-image-editor

Crop, rotate, annotate and safely redact images right inside **Editor.js** using SnapApp Annotate. Ships as a native Editor.js **Block Tune** (`ImageEditorTune`) that attaches directly to `@editorjs/image`, `@editorjs/simple-image` or any custom image block without replacing your block schema or backend uploader.

Live demo: [snapapp.im/annotate/editorjs](https://snapapp.im/annotate/editorjs)

## Install

```sh
npm install editorjs-image-editor
```

Works with `@editorjs/editorjs >= 2.25.0`.

## Usage with `@editorjs/image`

Register `ImageEditorTune` in `tools` and attach it to your `image` block's `tunes` array:

```js
import EditorJS from "@editorjs/editorjs";
import ImageTool from "@editorjs/image";
import ImageEditorTune from "editorjs-image-editor";

const editor = new EditorJS({
  holder: "editorjs",
  tools: {
    imageEditor: {
      class: ImageEditorTune,
      config: {
        upload: async (file) => {
          const body = new FormData();
          body.append("image", file);
          const res = await fetch("/api/upload", { method: "POST", body });
          if (!res.ok) throw new Error("Upload failed");
          // Return a URL string or an Editor.js { success: 1, file: { url } } response:
          return await res.json();
        },
      },
    },
    image: {
      class: ImageTool,
      tunes: ["imageEditor"],
      config: {
        endpoints: { byFile: "/api/upload" },
      },
    },
  },
});
```

## How users edit an image

1. Open the block's **Tune menu** (six-dot settings button) and choose **Edit image**.
2. Or hover the image and click the floating **Edit image** pencil button.
3. Or **double-click** the image directly.

When the user presses **Done**, `editorjs-image-editor` calls your `upload(file)` function (or stores a data URL when `upload` is omitted) and updates the block through `api.blocks.update(block.id, nextData)` so `editor.save()` reflects the edited image immediately.

## Works with `@editorjs/simple-image` and custom image blocks

`@editorjs/image` (`data.file.url`) and `@editorjs/simple-image` (`data.url`) are detected automatically. For a custom image block shape, pass `getImage` and `updateImage`:

```js
imageEditor: {
  class: ImageEditorTune,
  config: {
    getImage: (data) => (data?.src ? { src: data.src, caption: data.caption } : null),
    updateImage: (data, { src, width, height }) => ({ ...data, src, width, height }),
    upload,
  },
}
```

## Options

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `upload` | `(file, about) => string \| { file: { url: string } } \| Promise<...>` | data URL | Uploads the edited `File` and returns its URL (or standard Editor.js image response). |
| `editor` | `AnnotatorOptions` | `{}` | Forwarded to `snapapp-annotate` (`tools`, `cropRatios`, `language`, `colors`, `licenseKey`, `output`). |
| `label` | `string` | Localized `"Edit image"` | Label in the Editor.js Block Tune menu and hover button tooltip. |
| `button` | `boolean` | `true` | Show floating pencil button on hover/click over the image. |
| `doubleClick` | `boolean` | `true` | Open the editor when double-clicking the image. |
| `getImage` | `(data, img) => { src, caption? } \| null` | Auto-detects `@editorjs/image` & `@editorjs/simple-image` | Reads the current image URL from a custom block's data. |
| `updateImage` | `(data, update) => nextData` | Auto-updates `file.url` or `url` | Produces the updated block data passed to `api.blocks.update()`. |
| `load` | `(src) => string \| Blob \| Promise<...>` | `src` | Optional custom loader for cross-origin or authenticated images. |
| `onError` | `(error: Error) => void` | `console.error` | Error callback if image loading or upload fails. |

## License

The block tune is MIT. The editor in it is [SnapApp Annotate](https://snapapp.im/annotate), which is free in any product, commercial ones too, as long as its small SnapApp mark stays in the editor. The finished pictures never have a mark. A license removes it, paid once:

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
