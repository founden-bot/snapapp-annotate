# dropzone-image-editor

Crop, rotate, annotate and safely redact images before upload in **Dropzone** (v5 and v6) and **`react-dropzone`** (React 18 and 19) using SnapApp Annotate.

Live demo: [snapapp.im/annotate/dropzone](https://snapapp.im/annotate/dropzone)

## Install

```sh
npm install dropzone-image-editor
```

## Usage with `react-dropzone`

```tsx
import { useDropzone } from "react-dropzone";
import { useDropzoneEditor } from "dropzone-image-editor/react";

export function Uploader() {
  const { items, onDrop, edit, remove } = useDropzoneEditor({
    openOnDrop: false,
    editor: { tools: ["crop", "arrow", "box", "text", "step", "redact"] },
  });
  const { getRootProps, getInputProps } = useDropzone({
    accept: { "image/*": [] },
    onDrop,
  });

  return (
    <div>
      <div {...getRootProps()}>
        <input {...getInputProps()} />
        <p>Drop screenshots here, or click to pick</p>
      </div>
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            {item.preview && <img src={item.preview} alt={item.file.name} />}
            {item.isImage && <button type="button" onClick={() => edit(item.id)}>Edit</button>}
            <button type="button" onClick={() => remove(item.id)}>Remove</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
```

Set `openOnDrop: true` to open the editor automatically as soon as an image is dropped (for avatars, bug reports or compliance uploads). Canceling a new drop removes that file unless `removeOnCancel: false` is set.

## Usage with vanilla `dropzone`

### Option A: clickable Edit button on every thumbnail (`attachImageEditor`)

```js
import Dropzone from "dropzone";
import { attachImageEditor } from "dropzone-image-editor";
import "dropzone/dist/dropzone.css";

const dz = new Dropzone("#uploader", {
  url: "/api/upload",
  autoProcessQueue: false,
});

attachImageEditor(dz, {
  editor: { tools: ["crop", "arrow", "box", "text", "step", "redact"] },
});
```

Every queued image preview gets an **Edit image** button. When the user clicks **Done**, the thumbnail updates immediately and `dz.processQueue()` uploads the edited file.

### Option B: automatic edit right before upload (`createTransformFile`)

```js
import Dropzone from "dropzone";
import { createTransformFile } from "dropzone-image-editor";

const dz = new Dropzone("#uploader", {
  url: "/api/upload",
  transformFile: createTransformFile({
    editor: { tools: ["crop"], cropRatio: "1:1", output: { maxWidth: 512 } },
  }),
});
```

## License

Plugin wrapper: MIT. The bundled editor (`snapapp-annotate`) is free in any product (commercial included) with a small SnapApp mark in the editor corner; exported images never carry a watermark. A one-time license key from [snapapp.im/annotate#license](https://snapapp.im/annotate#license) removes the mark.
