/** For a <script> tag: `plugins: ["grapesjs-image-editor"]` finds the plugin by this name on the page. */
import plugin from "./index";

(globalThis as unknown as Record<string, unknown>)["grapesjs-image-editor"] = plugin;
