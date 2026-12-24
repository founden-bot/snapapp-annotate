import { createApp, h, reactive, ref } from "vue";
import { Annotator } from "snapapp-annotate/vue";

const image = window.picture(), held = ref(null), shown = reactive({ on: false, options: {} });
createApp({ setup: () => () => (shown.on ? h(Annotator, { ref: held, image, options: shown.options, style: "height: 500px", onSave: (result) => { window.vueSaved = result.width; } }) : null) }).mount("#vue");
Object.assign(window, { vueShown: shown, vueHeld: held, vueReady: true });
