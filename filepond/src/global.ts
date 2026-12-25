/** For a <script> tag beside FilePond's own: registers the plugin, before or after FilePond is there. */
import plugin from "./index";

const page = globalThis as unknown as { FilePond?: { registerPlugin(plugin: unknown): void }; FilePondImageEditor?: unknown };
page.FilePondImageEditor = plugin;
const register = () => page.FilePond?.registerPlugin(plugin);
if (page.FilePond) register();
else document.addEventListener("FilePond:loaded", register, { once: true });
