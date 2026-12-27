# Quill Image Editor

Lets people edit the pictures in a [Quill](https://quilljs.com) text editor. They press the pencil on a pasted screenshot, crop it, point at something with an arrow, number the steps, or cover a card number. The new picture takes the old one's place in the text.

![The editor open over a Quill text: a screenshot of a billing page with an arrow, two numbered steps and a covered card number](https://raw.githubusercontent.com/founden-bot/snapapp-annotate/main/docs/quill.png)

- **Quill 2 and Quill 1.3**, and what is built on them, such as react-quill and react-quill-new.
- **Your upload.** One function that gets a file and answers with its address. The editor stays open until the picture is saved, and nothing drawn is lost when an upload fails.
- **One step to undo.** And it finds the right picture when the text changes meanwhile.
- **Works beside a module that resizes images.** The width in the text stays as it was set.
- **Nothing from other servers.** 3 KB for the module and 24 KB for the editor, gzipped. 24 languages, touch and keyboard.

[Try it](https://snapapp.im/annotate/quill) · [Open in StackBlitz](https://stackblitz.com/github/founden-bot/snapapp-annotate/tree/main/examples/quill-react) · [Commercial License ($199 once)](https://snapapp.im/annotate/quill#license) · [Setup guide](https://snapapp.im/blog/filepond-quill-image-editor-annotations)

## Install

```sh
npm install quill-image-editor
```

```js
import Quill from "quill";
import "quill/dist/quill.snow.css";
import { ImageEditor } from "quill-image-editor";

Quill.register("modules/imageEditor", ImageEditor);

const quill = new Quill("#editor", {
  theme: "snow",
  modules: {
    toolbar: ["bold", "italic", "link", "image"],
    imageEditor: {
      upload: async (file) => {
        const answer = await fetch("/api/images", { method: "POST", body: file });
        if (!answer.ok) throw new Error(`Upload failed: ${answer.status}`);
        return (await answer.json()).url;
      },
    },
  },
});
```

There is no stylesheet of its own to load. Without `upload` the picture goes in the text as a data URL, the way Quill's own image button does it.

### React

```jsx
import ReactQuill, { Quill } from "react-quill-new";
import "react-quill-new/dist/quill.snow.css";
import { ImageEditor } from "quill-image-editor";

Quill.register("modules/imageEditor", ImageEditor);
// Outside the component, or React makes a new Quill every time it draws.
const modules = { toolbar: ["bold", "link", "image"], imageEditor: { upload } };

<ReactQuill theme="snow" modules={modules} value={value} onChange={setValue} />
```

### A script tag

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/quill@2/dist/quill.snow.css">
<script src="https://cdn.jsdelivr.net/npm/quill@2/dist/quill.js"></script>
<script src="https://cdn.jsdelivr.net/npm/quill-image-editor@1"></script>
<script>
  new Quill("#editor", { theme: "snow", modules: { toolbar: ["bold", "image"], imageEditor: true } });
</script>
```

The file registers the module by itself.

## A button of your own

People open a picture with the pencil on it, or with a double-click. From your own code:

```js
quill.getModule("imageEditor").edit();
```

It opens the selected picture, or the one that was pressed last. `edit(img)` opens the `<img>` you give it. It answers `false` when there is no picture, or when the text cannot be changed.

## Options

| Option | What it does | Default |
| --- | --- | --- |
| `upload` | `(file, { src }) => string \| Promise<string>`. Saves the new picture and gives its address | a data URL |
| `editor` | [Options of the picture editor itself](https://snapapp.im/annotate/docs#options): its tools, crop shapes, colors, language, look and license key | crop, arrow, box, ellipse, pen, highlighter, text, step numbers and redaction |
| `button` | Shows the pencil on the picture under the pointer, or on the one that was tapped | `true` |
| `label` | What a screen reader says for the pencil | "Edit image", in the user's language |
| `doubleClick` | Opens a picture on a double-click | `true` |
| `load` | `(src) => string \| Blob`. Gives the editor another address for a picture, such as one through your own server | |
| `onError` | `(error) => void`. Called when a picture cannot be opened or uploaded. The user has already been told | logs it |

For example, only cropping, and only to two shapes:

```js
imageEditor: { upload, editor: { tools: ["crop"], cropRatios: ["16:9", "1:1"] } }
```

## Good to know

**Pictures on another site.** A browser only lets a page read a picture from another site when that site allows it (CORS). When it does not, the editor says that the picture cannot be opened. Send such pictures through your own server with `load`:

```js
imageEditor: { load: (src) => src.startsWith(location.origin) ? src : `/image-proxy?url=${encodeURIComponent(src)}` }
```

**Changing it again.** Until the page is closed, the module remembers the original picture and what was drawn, so the crop and the arrows can still be moved. After that, the edited picture is what there is.

**What was covered stays covered.** Redaction paints the area new, so what was under it is not in the new picture, and the original is not remembered. The original file itself stays wherever you store it. Delete it when nobody may see it.

**The size in the text.** A picture that was resized keeps its width. If it has a height too, that follows the new shape.

**The file type stays.** A JPEG comes back as a JPEG and a WebP as a WebP, except in Safari, which cannot write WebP and gives a PNG. Everything else becomes a PNG.

**Server rendering.** The module can be imported on a server. The editor itself opens only in a browser.

## License

The module is MIT. The editor in it is [SnapApp Annotate](https://snapapp.im/annotate), which is free in any product, commercial ones too, as long as its small SnapApp mark stays in the editor. The finished pictures never have a mark. A license removes it, paid once:

| License | For | Price |
| --- | --- | --- |
| One product | One website or app | $199 once |
| All your products | Every website and app your company makes, client work included | $499 once |
| Tools for developers | A component, template or kit that other developers build with | $1,490 once |

```js
imageEditor: { upload, editor: { licenseKey: "SA1…" } }
```

[Get a license](https://snapapp.im/annotate#license). Questions: hello@snapapp.im
