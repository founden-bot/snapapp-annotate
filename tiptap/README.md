# Tiptap Image Editor

Lets people edit the pictures in a [Tiptap](https://tiptap.dev) document. They double-click a pasted screenshot, crop it, point at something with an arrow, number the steps, or cover a card number. The new picture takes the old one's place in the text.

![The editor open over a Tiptap document: a screenshot of a billing page with an arrow, two numbered steps and a covered card number](https://raw.githubusercontent.com/founden-bot/snapapp-annotate/main/docs/tiptap.png)

- **Works with the Image extension you have.** Tiptap's own, with or without resizing, and [tiptap-extension-resize-image](https://www.npmjs.com/package/tiptap-extension-resize-image). Tiptap 2 and 3, in any framework.
- **Your upload.** One function that gets a file and answers with its address. The editor stays open until the picture is saved, and nothing drawn is lost when an upload fails.
- **One step to undo.** And it finds the right picture when somebody else changes the document meanwhile.
- **Can be changed later.** The next time, the editor opens the original picture with the crop and the drawings still movable.
- **Nothing from other servers.** 2 KB for the extension and 24 KB for the editor, gzipped. 24 languages, touch and keyboard.

[Try it](https://snapapp.im/annotate/tiptap) · [License](#license)

## Install

```sh
npm install tiptap-image-editor
```

```js
import { Editor } from "@tiptap/core";
import Image from "@tiptap/extension-image";
import StarterKit from "@tiptap/starter-kit";
import { ImageEditor } from "tiptap-image-editor";

const editor = new Editor({
  element: document.querySelector("#editor"),
  extensions: [
    StarterKit,
    Image,
    ImageEditor.configure({
      upload: async (file) => {
        const answer = await fetch("/api/images", { method: "POST", body: file });
        if (!answer.ok) throw new Error(`Upload failed: ${answer.status}`);
        return (await answer.json()).url;
      },
    }),
  ],
});
```

There is no stylesheet to load. Without `upload` the picture goes in the document as a data URL. Then allow those in the Image extension too: `Image.configure({ allowBase64: true })`.

## A button of your own

A double-click is quick for those who know it. Give the others a button. In React:

```jsx
const canEdit = useEditorState({
  editor,
  selector: ({ editor }) => editor?.can().editImage() ?? false,
});

<button disabled={!canEdit} onClick={() => editor.chain().focus().editImage().run()}>
  Edit image
</button>
```

`editImage()` opens the selected image. `editImage({ pos })` opens the one at that place in the document. It answers `false` when there is no image there, or when the document cannot be changed.

## Options

| Option | What it does | Default |
| --- | --- | --- |
| `upload` | `(file, { src, attrs, editor }) => string \| Promise<string>`. Saves the new picture and gives its address | a data URL |
| `editor` | [Options of the picture editor itself](https://snapapp.im/annotate/docs#options): its tools, crop shapes, colors, language, look and license key | crop, arrow, box, ellipse, pen, highlighter, text, step numbers and redaction |
| `doubleClick` | Opens an image on a double-click | `true` |
| `types` | The names of the image nodes it works on. Any node with a `src` attribute can be one | `["image", "imageResize"]` |
| `keepOriginal` | Remembers the original's address and the drawings in the document's JSON | `true` |
| `load` | `(src) => string \| Blob`. Gives the editor another address for a picture, such as one through your own server | |
| `onError` | `(error) => void`. Called when a picture cannot be opened or uploaded. The user has already been told | logs it |

For example, only cropping, and only to two shapes:

```js
ImageEditor.configure({ upload, editor: { tools: ["crop"], cropRatios: ["16:9", "1:1"] } });
```

## Good to know

**Pictures on another site.** A browser only lets a page read a picture from another site when that site allows it (CORS). When it does not, the editor says that the picture cannot be opened. Send such pictures through your own server with `load`:

```js
ImageEditor.configure({ load: (src) => src.startsWith(location.origin) ? src : `/image-proxy?url=${encodeURIComponent(src)}` });
```

**What is kept.** `keepOriginal` adds one attribute to the image, `imageEditorOriginal`, with the original's address and the drawings. It is in `getJSON()` and never in `getHTML()`. If you save HTML, the edited picture is what stays.

**What was covered stays covered.** Redaction paints the area new, so what was under it is not in the new picture. The document then does not name the original either. The original file itself stays wherever you store it, and in older versions of the document if you keep those. Delete the file when nobody may see it.

**The size in the text.** A picture that was resized keeps its width. Its height follows the new shape.

**The file type stays.** A JPEG comes back as a JPEG and a WebP as a WebP, except in Safari, which cannot write WebP and gives a PNG. Everything else becomes a PNG.

**Server rendering.** The extension can be imported on a server. The editor itself opens only in a browser.

## License

The extension is MIT. The editor in it is [SnapApp Annotate](https://snapapp.im/annotate), which is free in any product, commercial ones too, as long as its small SnapApp mark stays in the editor. The finished pictures never have a mark. A license removes it, paid once:

| License | For | Price |
| --- | --- | --- |
| One product | One website or app | $199 once |
| All your products | Every website and app your company makes, client work included | $499 once |
| Tools for developers | A component, template or kit that other developers build with | $1,490 once |

```js
ImageEditor.configure({ upload, editor: { licenseKey: "SA1…" } });
```

[Get a license](https://snapapp.im/annotate#license). Questions: hello@snapapp.im


## Live StackBlitz sandbox & QA workflow

- **Runnable React + Tiptap 3 sandbox:** [Open on StackBlitz](https://stackblitz.com/github/founden-bot/snapapp-annotate/tree/main/examples/tiptap-react)
- **Zero-install QA bug-report share demo (20% off Mac Team packs):** [snapapp.im/s/demo-bug-report](https://snapapp.im/s/demo-bug-report)
- **Native macOS screenshot app (`v0.3.46`) via Homebrew:** `brew tap founden-bot/tap && brew install --cask snapapp`
- **One-time Mac Team licences ($149 for 5 Macs / $249 for 10 / $299 Unlimited):** [snapapp.im/teams](https://snapapp.im/teams)
- **Create a free SnapApp account:** [snapapp.im/login](https://snapapp.im/login?mode=signup&next=/app)
