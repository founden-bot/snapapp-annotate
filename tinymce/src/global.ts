/** For a <script> tag beside TinyMCE: registers the "imageEditor" plugin automatically on window.tinymce. */
import { registerImageEditor, setupImageEditor } from "./index";

const page = globalThis as unknown as {
  tinymce?: { PluginManager: { add(name: string, cb: (editor: never) => void): void } };
  TinyMceImageEditor?: { registerImageEditor: typeof registerImageEditor; setupImageEditor: typeof setupImageEditor };
};
page.TinyMceImageEditor = { registerImageEditor, setupImageEditor };
if (page.tinymce?.PluginManager) registerImageEditor(page.tinymce);
