# Changelog

## 1.0.1 - 2026-12-26

- The README says what a license costs and which one you need. The code is unchanged.

## 1.0.0 - 2026-12-25

- Initial release: Editor.js Block Tune (`ImageEditorTune`) working with `@editorjs/image`, `@editorjs/simple-image` and custom image blocks.
- Adds **Edit image** to the Editor.js block tune menu, a hover pencil button on the image, and double-click editing.
- Supports custom `upload(file)` callbacks (string URL or Editor.js `{ success: 1, file: { url } }` response), in-session re-editing, and memory purge on redaction.
