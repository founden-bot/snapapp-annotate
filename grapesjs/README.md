# GrapesJS Image Editor

An image editor for the pictures in your [GrapesJS](https://grapesjs.com) page or newsletter builder. Your users select an image, click the pencil, and crop it, turn it, draw or write on it, or cover something private. The new picture takes the old one's place on the canvas.

![The editor open in GrapesJS: a product photo with a square crop around it and the tools above it](https://raw.githubusercontent.com/founden-bot/snapapp-annotate/main/docs/grapesjs.png)

- **Nothing from other servers.** The editor is inside your bundle. It loads no scripts, styles or icons from elsewhere and sends nothing anywhere.
- **Small.** 2 KB for the plugin and 24 KB for the editor, gzipped.
- **Uploads the way your builder does.** With an uploader in the Asset Manager, the new picture goes through it. Without one, it goes in the page as a data URL.
- **Can be changed later.** The next time, the editor opens the original picture with the crop and the drawings still movable.
- **24 languages,** in the language your GrapesJS is set to.

It does what [grapesjs-tui-image-editor](https://github.com/GrapesJS/tui-image-editor) did, without TOAST UI Image Editor, whose repository is archived. [How to move over](#coming-from-grapesjs-tui-image-editor)

[Try the editor](https://snapapp.im/annotate/grapesjs) · [Open in StackBlitz](https://stackblitz.com/github/founden-bot/snapapp-annotate/tree/main/examples/grapesjs-studio) · [Commercial License ($199 once)](https://snapapp.im/annotate/grapesjs#license) · [Migration guide](https://snapapp.im/blog/grapesjs-tui-image-editor-alternative)

## Install

```sh
npm install grapesjs-image-editor
```

```js
import grapesjs from "grapesjs";
import imageEditor from "grapesjs-image-editor";

const editor = grapesjs.init({
  container: "#gjs",
  plugins: [imageEditor],
});
```

Or without a build step:

```html
<script src="https://cdn.jsdelivr.net/npm/grapesjs@0.23"></script>
<script src="https://cdn.jsdelivr.net/npm/grapesjs-image-editor@1"></script>
<script>
  grapesjs.init({ container: "#gjs", plugins: ["grapesjs-image-editor"] });
</script>
```

It needs GrapesJS 0.21 or later.

## Options

```js
plugins: [
  (editor) => imageEditor(editor, {
    editor: { tools: ["crop", "text", "arrow"], cropRatios: ["16:9", "4:3"] },
    labelImageEditor: "Edit picture",
  }),
],
```

| Option | What it does | Default |
| --- | --- | --- |
| `editor` | [Options of the editor itself](https://snapapp.im/annotate/docs#options): its tools, crop shapes, colors, language, look and license key | crop, text, arrow, box, ellipse, pen, highlighter and redaction |
| `upload` | Sends the new picture through the Asset Manager's uploader and uses the address it answers | on when the Asset Manager has `upload` or `uploadFile` |
| `addToAssets` | Adds the new picture to the Asset Manager when it is not uploaded | `true` |
| `keepOriginal` | Remembers the original's address and the drawings, so they can be changed later | `true` |
| `load` | `(src, component) => string \| Blob`. Gives the editor another address for a picture, such as one through your own server | |
| `onApply` | `(result, component, editor) => void`. Takes over what happens on Done. `result` has `blob`, `width`, `height` and `state`. Close the dialog with `editor.Modal.close()` | |
| `onError` | `(error, component) => void`. Called when a picture cannot be opened or uploaded. The editor tells the user too | |
| `commandId` | The name of the command that opens the editor | `"image-editor"` |
| `toolbarIcon` | SVG of the button in an image's toolbar. An empty string adds no button | a pencil |
| `labelImageEditor` | Title of the dialog | `"Edit image"` |
| `labelOpenError`, `labelUploadError` | Your own words for when a picture cannot be opened or uploaded | in the user's language |
| `height`, `width` | Size of the editor in the dialog | `"650px"`, `"100%"` |

Open it from a button of your own with the command. Without `target` it takes the selected image:

```js
editor.runCommand("image-editor", { target: component });
```

## Good to know

**Pictures on another site.** A browser only lets a page read a picture from another site when that site allows it (CORS). When it does not, the editor says that the picture cannot be opened. Send such pictures through your own server with `load`:

```js
imageEditor(editor, { load: (src) => src.startsWith(location.origin) ? src : `/image-proxy?url=${encodeURIComponent(src)}` });
```

**Newsletters.** Many mail programs do not show data URLs. Give the Asset Manager an uploader when you build emails, so that every edited picture gets an address.

**What was covered stays covered.** Redaction paints the area new, so what was under it is not in the picture. In that case the plugin does not keep the original's address in the project either. The original file itself stays wherever you store it.

**The file type stays.** A JPEG comes back as a JPEG and a WebP as a WebP, except in Safari, which cannot write WebP and gives a PNG. Everything else becomes a PNG.

**`srcset` goes.** The old `srcset` pointed at the old picture, so it is removed from an edited image.

## Coming from grapesjs-tui-image-editor

1. Replace the package and the plugin's name.
2. Keep `height`, `width`, `labelImageEditor`, `commandId`, `toolbarIcon`, `addToAssets` and `upload` as they are.
3. If your code runs the command `tui-image-editor`, pass `commandId: "tui-image-editor"` and it keeps working.
4. `onApply` gets the finished picture instead of the TOAST UI editor. In place of `imageEditor.toDataURL()` you have `result.blob`.
5. Remove `config`, `constructor`, `script`, `style`, `hideHeader`, `labelApply` and `onApplyButton`. If you allowed `uicdn.toast.com` in your Content-Security-Policy, you can remove that too.

It has no filters such as sepia or grayscale, and no icon shapes. If your users need those, keep `grapesjs-tui-image-editor` and let it load [tui-image-editor-maintained](https://github.com/founden-bot/tui-image-editor-maintained#grapesjs), our maintained version of TOAST UI Image Editor. The same license key works in both.

## License

The plugin is MIT. The editor in it is [SnapApp Annotate](https://snapapp.im/annotate), which is free in any product, commercial ones too, as long as its small SnapApp mark stays in the editor. The finished pictures never have a mark. A license removes it, paid once:

| License | For | Price |
| --- | --- | --- |
| One product | One website or app | $199 once |
| All your products | Every website and app your company makes, client work included | $499 once |
| Tools for developers | A builder, template or component that other developers build with | $1,490 once |

```js
imageEditor(editor, { editor: { licenseKey: "SA1…" } });
```

[Get a license or download the 1-page Security & Procurement Brief PDF](https://snapapp.im/annotate/grapesjs#license). Questions: hello@snapapp.im
