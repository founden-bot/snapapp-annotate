# For coding agents: how to use snapapp-annotate

What it is: an image and screenshot editor for the browser (arrows, boxes, text, numbered steps, redaction, crop, rotate, flip). No dependencies, no server part, no network requests. Types are in the package.

Pick one entry point:

1. A dialog that returns the finished picture (most apps): `import { annotate } from "snapapp-annotate"`, then `const result = await annotate(fileOrUrlOrCanvas)`. `result` is `null` on cancel, else `{ blob, width, height, state }`. Upload `result.blob`.
2. A bug report button: `annotateScreen()` from the same import, called inside a click handler. It takes a picture of the tab first.
3. In the page: React `import { Annotator } from "snapapp-annotate/react"` with `image`, `onSave` and a height in `style`; Vue 3 `import { Annotator } from "snapapp-annotate/vue"` with `:image`, `@save` and a height in `style` (every other option goes in `:options`); other frameworks `import "snapapp-annotate/element"` and `<snapapp-annotate src="…" style="height:600px">` with the `save` event (`event.detail.blob`); plain code `createAnnotator(element, image, options)`.

4. A profile picture or another fixed shape: `annotate(file, { tools: ["crop"], cropRatio: "1:1", output: { maxWidth: 512 } })`.
5. In a GrapesJS builder: `npm install grapesjs-image-editor`, then `plugins: [imageEditor]`.
6. In a Tiptap document: `npm install tiptap-image-editor`, then `ImageEditor.configure({ upload })` beside the Image extension.
7. In a Quill text: `npm install quill-image-editor`, then `Quill.register("modules/imageEditor", ImageEditor)` and `modules: { imageEditor: { upload } }`.
8. In a FilePond 4 upload field: `npm install filepond-image-editor`, then `FilePond.registerPlugin(imageEditor)`. For a profile picture add `imageEditorOpenOnAdd: true` and `imageEditorOptions: { tools: ["crop"], cropRatio: "1:1" }`.
9. In an Uppy 4, 5 or 6 uploader: `npm install uppy-image-editor`, then `uppy.use(UppyImageEditor, { target: Dashboard })`; with the React `<Dashboard>` component leave `target` out. Add `openOnAdd: true` for an automatic avatar cropper.
10. In a TinyMCE 6, 7 or 8 editor: `npm install tinymce-image-editor`, then `registerImageEditor(tinymce)` with `plugins: "image imageEditor"` (or call `setupImageEditor(editor, { upload })` inside `setup`).
11. In a CKEditor 5 editor: `npm install ckeditor5-image-editor`, then add `ImageEditor` to `plugins` and `"editImage"` to `image.toolbar`. Works with CKEditor's FileRepository upload adapter or a custom `imageEditor.upload` callback.
12. In Dropzone or `react-dropzone`: `npm install dropzone-image-editor`. Use `attachImageEditor(dz)` or `createTransformFile()` for vanilla Dropzone, or `useDropzoneEditor()` from `dropzone-image-editor/react` with `useDropzone()`.
13. In Lexical or `@lexical/react`: `npm install lexical-image-editor`. Drop `<ImageEditorPlugin upload={upload} />` (with `EditableImageNode` or your own `ImageNode`) inside `<LexicalComposer>`, or call `registerImageEditor(editor, { upload })` in vanilla Lexical.
14. In Editor.js: `npm install editorjs-image-editor`. Register `ImageEditorTune` in `tools` and add `"imageEditor"` to your `@editorjs/image` or `@editorjs/simple-image` block's `tunes` array.

Rules that matter:

- The element or component needs a height. Without one it is 260 px high.
- Call `annotateScreen` and `captureScreen` only from a user's click. They need https or localhost.
- Never send the original picture together with `state` to someone who may not see what was redacted. Send `blob`.
- A picture from another origin needs CORS headers there; else fetch it on your server and pass the `Blob`.
- The free edition shows a small SnapApp mark in the editor. Do not hide it with code or CSS; `licenseKey` removes it (https://snapapp.im/annotate#license).

Runnable apps (React upload field, Uppy, CKEditor 5): https://github.com/founden-bot/snapapp-annotate/tree/main/examples. A bug report button with a server handler for Jira, Linear and GitHub: https://github.com/founden-bot/self-hosted-bug-report-widget

Full documentation: README.md, or https://snapapp.im/annotate/docs

## Live npm Packages, Runnable Sandboxes & Team Workflows

- **Tiptap 2 & 3 Extension (live on npm, MIT):** `npm install tiptap-image-editor` ([npmjs.com/package/tiptap-image-editor](https://www.npmjs.com/package/tiptap-image-editor))
  - Live interactive demo: https://snapapp.im/annotate/tiptap
  - Runnable StackBlitz React + Tiptap 3 sandbox: https://stackblitz.com/github/founden-bot/snapapp-annotate/tree/main/examples/tiptap-react
- **Zero-Install Bug-Report Demo (try in browser right now):** https://snapapp.im/s/demo-bug-report (includes 20% off Mac Team Lifetime Packs with code `TEAMSHARE20`, bringing 5 Macs from $149 to $119.20 once).
- **Mac Engineering, QA & Docs Desktop App (v0.3.46, 100% local):** `brew tap founden-bot/tap && brew install --cask snapapp` | Team Lifetime Packs ($149 / $249 / $299 once): https://snapapp.im/teams
- **Create a Free SnapApp Workspace Account (instant access):** https://snapapp.im/login?mode=signup&next=/app
