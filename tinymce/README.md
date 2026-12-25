# tinymce-image-editor

An image editor plugin for [TinyMCE](https://www.tiny.cloud) (v6, v7, and v8) powered by [SnapApp Annotate](https://snapapp.im/annotate).

TinyMCE removed the open-source `imagetools` plugin in TinyMCE 6 and moved image editing to a commercial subscription. `tinymce-image-editor` brings back client-side image editing directly inside TinyMCE with crop, rotate, flip, arrows, boxes, ellipses, highlights, text, numbered steps, and real redaction that paints over sensitive text.

Live demo: [snapapp.im/annotate/tinymce](https://snapapp.im/annotate/tinymce)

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

This plugin is MIT licensed. It opens `snapapp-annotate`, which is free in commercial and non-commercial apps with a small SnapApp mark in the editor corner (exported images never carry a watermark). A one-time license key removes the mark: [snapapp.im/annotate#license](https://snapapp.im/annotate#license).
