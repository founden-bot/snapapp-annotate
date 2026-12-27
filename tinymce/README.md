# tinymce-image-editor

An image editor plugin for [TinyMCE](https://www.tiny.cloud) (v6, v7, and v8) powered by [SnapApp Annotate](https://snapapp.im/annotate).

TinyMCE removed the open-source `imagetools` plugin in TinyMCE 6 and moved image editing to a commercial subscription. `tinymce-image-editor` brings back client-side image editing directly inside TinyMCE with crop, rotate, flip, arrows, boxes, ellipses, highlights, text, numbered steps, and real redaction that paints over sensitive text.

[Live demo](https://snapapp.im/annotate/tinymce) · [Commercial License ($199 once)](https://snapapp.im/annotate/tinymce#license) · [Migration guide](https://snapapp.im/blog/tinymce-imagetools-alternative) · [Interactive Playground](https://snapapp.im/annotate#playground)

## Install

```bash
npm install tinymce-image-editor
```

## Quick start (with `setup`)

```js
import tinymce from "tinymce";
import { setupImageEditor } from "tinymce-image-editor";

tinymce.init({
  selector: "#editor",
  plugins: "image",
  toolbar: "bold italic | image editimage",
  setup(editor) {
    setupImageEditor(editor, {
      upload: async (file) => {
        const body = new FormData();
        body.append("file", file);
        const res = await fetch("/api/upload", { method: "POST", body });
        return (await res.json()).url;
      },
    });
  },
});
```

## Or register as a named TinyMCE plugin

```js
import tinymce from "tinymce";
import registerImageEditor from "tinymce-image-editor";

registerImageEditor(tinymce);

tinymce.init({
  selector: "#editor",
  plugins: "image imageEditor",
  toolbar: "bold italic | image editimage",
  image_editor: {
    upload: uploadFile,
    editor: { licenseKey: "YOUR_KEY" },
  },
});
```

## Script tag (no bundler)

```html
<script src="https://cdn.jsdelivr.net/npm/tinymce@8/tinymce.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/tinymce-image-editor@1"></script>
<script>
  tinymce.init({ selector: "#editor", plugins: "image imageEditor", toolbar: "image editimage" });
</script>
```

## Options

| Option | Default | Description |
| --- | --- | --- |
| `upload` | data URL | Async function `(file, { src, alt }) => url`. The dialog waits while uploading and stays open on error. |
| `editor` | `{}` | Any `snapapp-annotate` option (`tools`, `cropRatios`, `language`, `colors`, `licenseKey`, `output`). |
| `contextToolbar` | `true` | Show the Edit image button right beside any clicked image. |
| `doubleClick` | `true` | Open the editor when double-clicking an image. |
| `label` | localized `"Edit image"` | Tooltip and accessible label for the button. |
| `load` | image `src` | Fetch or proxy a cross-origin image before opening. |
| `onError` | `console.error` | Called if loading or uploading fails. |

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

[Get a license or download the 1-page Security & Procurement Brief PDF](https://snapapp.im/annotate/tinymce#license). Questions: hello@snapapp.im
