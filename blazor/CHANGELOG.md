# Changelog

## 1.1.0 (January 1, 2027)

- Added `ImageEditorInput` for choosing, dropping or pasting an image in a form. Editing happens in the browser. Only Done hands the finished image and drawings to .NET.
- A form reset, disabled input or removed component closes a pending edit. Updated stream limits apply when the options change.
- Documented when `ImageSource.FromFileAsync` transfers an original on Blazor Server.

## 1.0.0 (December 27, 2026)

- First release: `ImageEditorService` opens the editor over the page (`OpenAsync`, `PickAsync`, `CaptureScreenAsync`), and `<ImageEditor>` puts it in a page of your own.
