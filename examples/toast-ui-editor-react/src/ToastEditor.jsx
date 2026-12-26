import { useEffect, useRef } from "react";
import Editor from "@toast-ui/editor";
import "@toast-ui/editor/dist/toastui-editor.css";

/** TOAST UI Editor in React 18 and 19, in place of @toast-ui/react-editor, which stops at React 17. */
export function ToastEditor({ options, onChange }) {
  const place = useRef(null);
  const latest = useRef({ options, onChange });
  useEffect(() => { latest.current.onChange = onChange; });

  useEffect(() => {
    const editor = new Editor({ el: place.current, ...latest.current.options });
    editor.on("change", () => latest.current.onChange?.(editor.getMarkdown()));
    return () => editor.destroy();
  }, []);

  return <div ref={place} />;
}
