import { useState } from "react";
import { createRoot } from "react-dom/client";
import { CKEditor } from "@ckeditor/ckeditor5-react";
import { Bold, ClassicEditor, Essentials, Image, ImageCaption, ImageResize, ImageStyle, ImageToolbar, Italic, Paragraph } from "ckeditor5";
import { ImageEditor } from "ckeditor5-image-editor";
import "ckeditor5/ckeditor5.css";

async function upload(file) {
  const response = await fetch("/api/images", { method: "POST", headers: { "content-type": file.type }, body: file });
  if (!response.ok) throw new Error(`The upload answered ${response.status}`);
  return (await response.json()).url;
}

const config = {
  // CKEditor's own licence: "GPL" for open source, else the key you have from CKEditor.
  licenseKey: "GPL",
  plugins: [Essentials, Paragraph, Bold, Italic, Image, ImageToolbar, ImageCaption, ImageStyle, ImageResize, ImageEditor],
  toolbar: ["undo", "redo", "|", "bold", "italic"],
  image: { toolbar: ["editImage", "|", "imageStyle:inline", "imageStyle:block", "|", "toggleImageCaption", "imageTextAlternative"] },
  imageEditor: { upload },
};

const start = '<p>Select the picture, then press the first button above it (or double-click the picture).</p><figure class="image"><img src="/sample.png" alt="A settings page with a visible key"></figure><p></p>';

function App() {
  const [html, setHtml] = useState(start);
  return (
    <main>
      <h1>CKEditor 5: crop, annotate and redact without CKBox</h1>
      <CKEditor editor={ClassicEditor} config={config} data={start} onChange={(_, editor) => setHtml(editor.getData())} />
      <h2>What you save</h2>
      <pre>{html}</pre>
    </main>
  );
}

createRoot(document.getElementById("root")).render(<App />);
