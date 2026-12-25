# ckeditor5-image-editor

Crop, rotate, annotate and safely redact images right inside **CKEditor 5** without CKBox or any external cloud service. Adds an **Edit image** button to CKEditor 5's image balloon toolbar (`image.toolbar`), supports double-click editing, works with your existing CKEditor 5 upload adapter or a custom `upload(file)` function, and records every edit as a single undo step.

Live demo: [snapapp.im/annotate/ckeditor5](https://snapapp.im/annotate/ckeditor5)

## Install

```sh
npm install ckeditor5-image-editor
```

Works with CKEditor 5 (`ckeditor5 >= 42`).

## Usage

Add `ImageEditor` to `plugins` and `'editImage'` to `image.toolbar`:

```js
import { ClassicEditor, Essentials, Paragraph, Bold, Italic, Image, ImageToolbar } from "ckeditor5";
import { ImageEditor } from "ckeditor5-image-editor";
import "ckeditor5/ckeditor5.css";

await ClassicEditor.create(document.querySelector("#editor"), {
  licenseKey: "GPL",
  plugins: [Essentials, Paragraph, Bold, Italic, Image, ImageToolbar, ImageEditor],
  toolbar: ["undo", "redo", "|", "bold", "italic"],
  image: {
    toolbar: ["editImage", "|", "imageTextAlternative"],
  },
  imageEditor: {
    upload: async (file) => {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/images", { method: "POST", body });
      if (!res.ok) throw new Error("Upload failed");
      return (await res.json()).url;
    },
  },
});
```

If you already configured a CKEditor 5 upload adapter (`SimpleUploadAdapter`, `Base64UploadAdapter`, or a custom `FileRepository.createUploadAdapter`), you can omit `imageEditor.upload` and edited images will automatically upload through it. If neither is configured, edited images are written back as data URLs.

### React (`@ckeditor/ckeditor5-react`)

```tsx
import { CKEditor } from "@ckeditor/ckeditor5-react";
import { ClassicEditor, Essentials, Paragraph, Image, ImageToolbar } from "ckeditor5";
import { ImageEditor } from "ckeditor5-image-editor";
import "ckeditor5/ckeditor5.css";

<CKEditor
  editor={ClassicEditor}
  config={{
    licenseKey: "GPL",
    plugins: [Essentials, Paragraph, Image, ImageToolbar, ImageEditor],
    image: { toolbar: ["editImage", "|", "imageTextAlternative"] },
    imageEditor: { upload },
  }}
/>;
```

## Options (`imageEditor` config or `createImageEditor(options)`)

| Option | Default | Description |
| --- | --- | --- |
| `upload` | `undefined` | `async (file, { src, alt }) => url`. Takes precedence over CKEditor 5's `FileRepository` upload adapter. |
| `useUploadAdapter` | `true` | When `upload` is omitted, upload edited images through CKEditor 5's configured `FileRepository` adapter if present. |
| `editor` | `{}` | Options forwarded to [`snapapp-annotate`](https://snapapp.im/annotate/docs) (`tools`, `cropRatios`, `language`, `colors`, `licenseKey`, `output`). |
| `label` | `"Edit image"` | Tooltip / ARIA label for the `editImage` toolbar button (auto-localized across 24 languages). |
| `doubleClick` | `true` | Open the editor when a user double-clicks an image inside CKEditor 5. |
| `load` | `undefined` | Resolve a cross-origin image URL or Blob before opening the editor. |
| `onError` | `console.error` | Called if loading or uploading an image fails. |

## Programmatic command

```js
editor.execute("editImage");
```

The command is enabled automatically whenever an image block or inline image is selected and the editor is not read-only.

## License

Plugin wrapper: MIT. The bundled editor (`snapapp-annotate`) is free in any product (commercial included) with a small SnapApp mark in the editor corner; exported images never carry a watermark. A one-time license key from [snapapp.im/annotate#license](https://snapapp.im/annotate#license) removes the mark.
