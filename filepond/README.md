# FilePond Image Editor

Lets people edit a picture before they upload it with [FilePond](https://pqina.nl/filepond/). They press the pencil on it, crop it, turn it the right way up, point at something with an arrow, or cover a card number. The new picture takes the file's place, and FilePond uploads that one.

![The editor open over a FilePond field: a screenshot of a billing page with an arrow, two numbered steps and a covered card number](https://raw.githubusercontent.com/founden-bot/snapapp-annotate/main/docs/filepond.png)

- **FilePond 4**, by itself or in React, Vue, Svelte and Angular. With or without the Image Preview plugin.
- **Before the upload, or after it.** An upload of the old picture is stopped or taken back, and the new one is sent.
- **Or right when a picture is added.** For a profile picture that must be square, the crop opens by itself.
- **Nothing to change on your server.** It gets one ordinary file, already edited.
- **Nothing from other servers.** 2 KB for the plugin and 24 KB for the editor, gzipped. 24 languages, touch and keyboard.

[Try it](https://snapapp.im/annotate/filepond) · [Open in StackBlitz](https://stackblitz.com/github/founden-bot/snapapp-annotate/tree/main/examples/filepond-react) · [Commercial License ($199 once)](https://snapapp.im/annotate/filepond#license) · [Setup guide](https://snapapp.im/blog/filepond-quill-image-editor-annotations)

## Install

```sh
npm install filepond-image-editor filepond@4 filepond-plugin-image-preview@4
```

```js
import * as FilePond from "filepond";
import FilePondPluginImagePreview from "filepond-plugin-image-preview";
import imageEditor from "filepond-image-editor";
import "filepond/dist/filepond.min.css";
import "filepond-plugin-image-preview/dist/filepond-plugin-image-preview.min.css";

FilePond.registerPlugin(FilePondPluginImagePreview, imageEditor);

FilePond.create(document.querySelector("input[type=file]"), { server: "/api/upload" });
```

There is no stylesheet of its own to load. The preview plugin is optional: without it the pencil stands beside the file's name.

### React

```jsx
import { FilePond, registerPlugin } from "react-filepond";
import FilePondPluginImagePreview from "filepond-plugin-image-preview";
import imageEditor from "filepond-image-editor";

registerPlugin(FilePondPluginImagePreview, imageEditor);

<FilePond name="files" server="/api/upload" allowMultiple />
```

### A script tag

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/filepond@4/dist/filepond.min.css">
<input type="file">
<script src="https://cdn.jsdelivr.net/npm/filepond@4/dist/filepond.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/filepond-image-editor@1"></script>
<script>
  FilePond.create(document.querySelector("input"));
</script>
```

The file registers the plugin by itself.

## A profile picture

The editor opens as soon as a picture is chosen, with a square crop already set. Canceled, the picture is not added.

```js
FilePond.create(input, {
  stylePanelLayout: "compact circle",
  styleButtonRemoveItemPosition: "left bottom",
  styleButtonImageEditorPosition: "right bottom",
  imageEditorOpenOnAdd: true,
  imageEditorOptions: { tools: ["crop"], cropRatio: "1:1", output: { maxWidth: 512 } },
});
```

## Options

They go beside FilePond's own options.

| Option | What it does | Default |
| --- | --- | --- |
| `imageEditorOptions` | [Options of the picture editor itself](https://snapapp.im/annotate/docs#options): its tools, crop shapes, colors, language, look and license key | crop, arrow, box, ellipse, pen, highlighter, text, step numbers and redaction |
| `imageEditorOpenOnAdd` | Opens each picture as it is added. Several open one after the other | `false` |
| `imageEditorLabel` | What a screen reader says for the pencil | "Edit image" |
| `styleButtonImageEditorPosition` | Where the pencil stands on a preview, such as `"right bottom"` | `"center bottom"` |
| `imageEditorFilterItem` | `(item) => boolean`. Which files get a pencil | every image but SVG and GIF |
| `imageEditorRemoveStored` | Calls `server.remove` for a picture that came from your own store (`type: "local"`) when its new version takes its place | `false` |
| `imageEditorOnError` | `(error) => void`. Called when a picture cannot be opened. The user has already been told | |
| `allowImageEditor` | Switches the plugin on or off | `true` |

From your own code, `pond.getFile().edit()` opens a picture.

## Good to know

**FilePond 5** is built in another way and does not load the plugins of FilePond 4, so this plugin is for version 4 alone.

**Which version npm gives you.** `npm install filepond` without a number installs version 5. The React, Vue, Svelte and Angular packages of FilePond use version 4, as this plugin does.

**The file is a new one.** FilePond takes the old file off the list and adds the new one in the same place, so `removefile` and `addfile` are called again. Metadata that you set stays with it.

**Changing it again.** Until the page is closed, the plugin remembers the original picture and what was drawn, so the crop and the arrows can still be moved. After that, the edited picture is what there is.

**What was covered stays covered.** Redaction paints the area new, so what was under it is not in the file that is sent, and the original is not remembered.

**The file type stays.** A JPEG comes back as a JPEG and a WebP as a WebP, except in Safari, which cannot write WebP and gives a PNG. Everything else becomes a PNG.

**Other plugins.** The new file goes through FilePond like any other, so its size and type are checked again. When FilePond's Image Crop plugin has an `imageCropAspectRatio`, the editor starts with that shape.

## License

The plugin is MIT. The editor in it is [SnapApp Annotate](https://snapapp.im/annotate), which is free in any product, commercial ones too, as long as its small SnapApp mark stays in the editor. The finished pictures never have a mark. A license removes it, paid once:

| License | For | Price |
| --- | --- | --- |
| One product | One website or app | $199 once |
| All your products | Every website and app your company makes, client work included | $499 once |
| Tools for developers | A component, template or kit that other developers build with | $1,490 once |

```js
imageEditorOptions: { licenseKey: "SA1…" }
```

[Get a license](https://snapapp.im/annotate#license). Questions: hello@snapapp.im
