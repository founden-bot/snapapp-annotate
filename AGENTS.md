# For coding agents: how to use snapapp-annotate

What it is: an image and screenshot editor for the browser (arrows, boxes, text, numbered steps, redaction, crop, rotate, flip). No dependencies, no server part, no network requests. Types are in the package.

Pick one entry point:

1. A dialog that returns the finished picture (most apps): `import { annotate } from "snapapp-annotate"`, then `const result = await annotate(fileOrUrlOrCanvas)`. `result` is `null` on cancel, else `{ blob, width, height, state }`. Upload `result.blob`.
2. A bug report button: `annotateScreen()` from the same import, called inside a click handler. It takes a picture of the tab first.
3. In React 17 to 19 or Next.js: `npm install react-image-annotation-editor`, then `const { edit } = useImageAnnotation()` and `const edited = await edit(file)`. `edited` is `null` on cancel, else `{ file, blob, width, height, state }`, and `edited.file` is a `File` with the same name. `<ImageAnnotationDialog image onClose onSave />` and `<ImageAnnotationEditor image style={{ height: 600 }} />` are the same editor as components. Without that package, `import { Annotator } from "snapapp-annotate/react"` with `image`, `onSave` and a height in `style`. In the page of another framework: Vue 3 `import { Annotator } from "snapapp-annotate/vue"` with `:image`, `@save` and a height in `style` (every other option goes in `:options`); other frameworks `import "snapapp-annotate/element"` and `<snapapp-annotate src="…" style="height:600px">` with the `save` event (`event.detail.blob`); plain code `createAnnotator(element, image, options)`.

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
15. In ProseMirror: `npm install prosemirror-image-editor`. Add `imageEditor({ upload })` to `EditorState.create({ plugins })`, or trigger programmatically with `editImageAt(view, pos)`.
16. In Slate (`slate` + `slate-react`): `npm install slate-image-editor`. Wrap the editor with `withImageEditor(editor, { upload })` and render image blocks with `<EditableImage />`, or call `useImageEditor({ upload })` in your own image renderer.
17. In BlockNote (`@blocknote/core` + `@blocknote/react`): `npm install blocknote-image-editor`. Render `<BlockNoteImageEditor editor={editor} />` beside `<BlockNoteView />` (automatically reuses `editor.uploadFile`), or call `attachBlockNoteImageEditor(editor)` in vanilla BlockNote.
18. In a React Native or Expo app: `npx expo install react-native-image-markup react-native-webview react-native-safe-area-context`, then `const [markup, editor] = useImageMarkup()`, draw `{editor}`, and `const result = await markup(photo.uri)`. `result` is `null` on cancel, else `{ uri, base64, type, width, height, state }`. `<ImageMarkup />` is the same editor inside a screen of your own.
19. In an Angular 17+, Ionic or Capacitor app: `npm install ngx-image-markup`, then `const result = await inject(ImageMarkup).open(file)` (`null` on cancel, else `{ blob, width, height, state }`), or `<image-markup [image]="photo" [options]="options" (saved)="keep($event)" (cancelled)="close()" style="height: 600px" />` with `imports: [ImageMarkupComponent]`. Return a promise from `options.onSave` to upload while the editor waits.
20. Blazor (.NET 8+, interactive Server, WebAssembly or Auto) uses `dotnet add package Blazor.ImageEditor` and `@using SnapApp.Blazor`. For screenshot uploads use `<ImageEditorInput Saved="Attach" />` (1.1.0+) to paste, drop or choose a picture and edit it locally. Done calls `Attach(EditedImage image)` with the finished bytes and drawing state. Cancel sends no file. Avoid `ImageSource.FromFileAsync` before redaction on Server because that reads the original on the server. For existing images use the inline `<ImageEditor Src="..." Saved="Attach" style="height: 600px" />` or register `builder.Services.AddImageEditor()`, inject `ImageEditorService Editor` and await `Editor.OpenAsync(image, options, onSave)`. See blazor/README.md.
21. In a Laravel app with Filament 3, 4 or 5: `composer require snapapp/filament-image-annotation` and `php artisan filament:assets`, then `SnapApp\FilamentImageAnnotation\ImageAnnotation::make('screenshot')` in a form where `FileUpload` stood. It is a `FileUpload`, so `disk()`, `directory()`, `multiple()` and validation stay as they are; `->openEditorOnAdd()` opens each picture as it is added and `->screenCapture()` adds a button that takes a picture of a window. The new version is a new file: delete the old one after saving when something was covered.
22. In a Rails Action Text form using Trix or Lexxy, use `bundle add rails_image_annotation` and `form.annotated_rich_text_area :body` for screenshots before upload. For a regular Active Storage file field use `form.image_annotation_field :screenshot, open_on_add: true`.
23. ASP.NET Core MVC or Razor Pages (.NET 10+) forms use `dotnet add package SnapApp.AspNetCore.ImageEditor`, `@addTagHelper *, SnapApp.AspNetCore.ImageEditor` in _ViewImports.cshtml and `<snapapp-image asp-for="Screenshot" />` in a multipart POST form. The reviewed PNG binds to an IFormFile. Use the Blazor component for interactive .razor files. See https://snapapp.im/annotate/aspnet-core

Rules that matter:

- The element or component needs a height. Without one it is 260 px high.
- Call `annotateScreen` and `captureScreen` only from a user's click. They need https or localhost.
- Never send the original picture together with `state` to someone who may not see what was redacted. Send `blob`.
- A picture from another origin needs CORS headers there; else fetch it on your server and pass the `Blob`.
- The free edition shows a small SnapApp mark in the editor. Do not hide it with code or CSS; `licenseKey` removes it (https://snapapp.im/annotate#license).

Runnable apps (help desk ticket, React upload field, Uppy, CKEditor 5): https://github.com/founden-bot/snapapp-annotate/tree/main/examples. A bug report button with a server handler for Jira, Linear and GitHub: https://github.com/founden-bot/self-hosted-bug-report-widget

Full documentation: README.md, or https://snapapp.im/annotate/docs
