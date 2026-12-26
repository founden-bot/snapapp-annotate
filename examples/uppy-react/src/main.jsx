import { useState } from "react";
import { createRoot } from "react-dom/client";
import Uppy from "@uppy/core";
import Dashboard from "@uppy/react/dashboard";
import XHRUpload from "@uppy/xhr-upload";
import UppyImageEditor from "uppy-image-editor";
import "@uppy/core/css/style.min.css";
import "@uppy/dashboard/css/style.min.css";

function App() {
  const [uploaded, setUploaded] = useState([]);
  const [uppy] = useState(() =>
    new Uppy({ restrictions: { allowedFileTypes: ["image/*"] } })
      .use(XHRUpload, { endpoint: "/api/images", formData: false })
      // The pencil on each picture opens the editor. The edited picture takes the file's place before the upload.
      .use(UppyImageEditor, { editor: { tools: ["arrow", "box", "text", "step", "redact", "crop"] } })
      .on("upload-success", (file, response) => setUploaded((list) => [...list, { name: file.name, url: response.body.url }])),
  );

  return (
    <main>
      <h1>Uppy with an annotation editor</h1>
      <p>Add a picture, press its pencil, draw or cover something, press Done, then upload.</p>
      <Dashboard uppy={uppy} proudlyDisplayPoweredByUppy={false} height={420} />
      {uploaded.map((file) => <img key={file.url} src={file.url} alt={`Uploaded: ${file.name}`} />)}
    </main>
  );
}

createRoot(document.getElementById("root")).render(<App />);
