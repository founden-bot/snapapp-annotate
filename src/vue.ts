import { defineComponent, h, onBeforeUnmount, onMounted, ref, watch, type PropType } from "vue";
import { Annotator as Editor } from "./editor";
import type { AnnotateResult, AnnotationState, AnnotatorOptions, ImageSource } from "./types";

export { annotate, annotateScreen, canCaptureScreen, captureScreen, imageFrom, pickImage } from "./index";
export type * from "./types";

/**
 * The editor as a Vue 3 component. Give it a height.
 * `<Annotator :image="file" :options="{ tools: ['arrow', 'text'] }" style="height: 600px" @save="upload" />`
 * Its template ref holds the editor: `annotator.value.editor.toBlob()`.
 */
export const Annotator = defineComponent({
  name: "SnapAppAnnotate",
  props: {
    /** The picture to open. A new one replaces it, with nothing drawn on it. */
    image: { type: null as unknown as PropType<ImageSource | null>, default: null },
    /** Every other option of the editor. */
    options: { type: Object as PropType<Omit<AnnotatorOptions, "onSave" | "onCancel" | "onChange" | "onError">>, default: () => ({}) },
  },
  emits: {
    save: (_result: AnnotateResult) => true,
    cancel: () => true,
    change: (_state: AnnotationState) => true,
    error: (_error: Error) => true,
  },
  setup(props, { emit, expose }) {
    const element = ref<HTMLDivElement | null>(null);
    let editor: Editor | null = null;
    const start = (state?: AnnotationState | null) => {
      editor?.destroy();
      editor = new Editor(element.value!, {
        ...props.options,
        state: null,
        onSave: (result) => emit("save", result),
        onCancel: () => emit("cancel"),
        onChange: (drawings) => emit("change", drawings),
        onError: (error) => emit("error", error),
      });
      // A saved state may come from Vue's own reactive data: the editor gets it as plain data. onError has what goes wrong.
      if (props.image) void editor.load(props.image, state ? (JSON.parse(JSON.stringify(state)) as AnnotationState) : undefined).catch(() => {});
    };
    onMounted(() => start(props.options.state));
    onBeforeUnmount(() => { editor?.destroy(); editor = null; });
    watch(() => props.image, (image) => { if (image) void editor?.load(image).catch(() => {}); });
    // Other options make the editor anew, with the drawings kept.
    watch(() => JSON.stringify({ ...props.options, state: undefined }), () => { if (editor) start(props.image ? editor.getState() : null); });
    expose({ get editor() { return editor; } });
    return () => h("div", { ref: element });
  },
});
