import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { annotate } from "snapapp-annotate";
import { ToastEditor } from "./ToastEditor.jsx";

const options = {
  height: "420px",
  initialEditType: "wysiwyg",
  initialValue: "Paste a screenshot here, or drop a picture.",
  hooks: {
    // Runs for every picture that is pasted, dropped or chosen with the image button.
    async addImageBlobHook(picture, insert) {
      const result = await annotate(picture, { tools: ["arrow", "box", "text", "step", "redact", "crop"], output: { maxWidth: 2000 } });
      if (!result) return; // Cancel: nothing is added
      // Only the finished picture is uploaded, so nothing under a cover leaves the browser.
      const response = await fetch("/api/images", { method: "POST", headers: { "content-type": result.blob.type }, body: result.blob });
      const { url } = await response.json();
      insert(url, "Screenshot");
    },
  },
};

function App() {
  const [text, setText] = useState("");
  return (
    <main>
      <h1>TOAST UI Editor in React 19</h1>
      <p>Paste a screenshot, point at something, cover what is private, press Done.</p>
      <ToastEditor options={options} onChange={setText} />
      <h2>What your app gets</h2>
      <pre>{text}</pre>
    </main>
  );
}

createRoot(document.getElementById("root")).render(<StrictMode><App /></StrictMode>);
