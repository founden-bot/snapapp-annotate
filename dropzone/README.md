# dropzone-image-editor

Crop, rotate, annotate and safely redact images before upload in **Dropzone** (v5 and v6) and **`react-dropzone`** (React 18 and 19) using SnapApp Annotate.

[Live demo](https://snapapp.im/annotate/dropzone) · [Commercial License ($199 once)](https://snapapp.im/annotate/dropzone#license) · [Setup guide](https://snapapp.im/blog/dropzone-react-dropzone-image-editor) · [Interactive Playground](https://snapapp.im/annotate#playground)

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

The add-on is MIT. The editor in it is [SnapApp Annotate](https://snapapp.im/annotate), which is free in any product, commercial ones too, as long as its small SnapApp mark stays in the editor. The finished pictures never have a mark. A license removes it, paid once:

| License | For | Price |
| --- | --- | --- |
| One product | One website or app | $199 once |
| All your products | Every website and app your company makes, client work included | $499 once |
| Tools for developers | A component, template or kit that other developers build with | $1,490 once |

The key goes in this package's own options:

```js
{ editor: { licenseKey: "SA1…" } }
```

[Get a license or download the 1-page Security & Procurement Brief PDF](https://snapapp.im/annotate/dropzone#license). Questions: hello@snapapp.im
