/** For a <script> tag after Quill's own: registers the module, so that `modules: { imageEditor: true }` is all there is to do. */
import { ImageEditor } from "./index";

const page = globalThis as unknown as { Quill?: { register(path: string, module: unknown): void }; QuillImageEditor?: typeof ImageEditor };
page.QuillImageEditor = ImageEditor;
page.Quill?.register("modules/imageEditor", ImageEditor);
