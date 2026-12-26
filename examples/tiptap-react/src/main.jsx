import { useState } from "react";
import { createRoot } from "react-dom/client";
import { EditorContent, useEditor } from "@tiptap/react";
import Image from "@tiptap/extension-image";
import StarterKit from "@tiptap/starter-kit";
import { ImageEditor } from "tiptap-image-editor";

function makeSampleSvgDataUrl() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="360" viewBox="0 0 720 360">
    <rect width="720" height="360" rx="14" fill="#ffffff" stroke="#d9dce2" stroke-width="2"/>
    <rect x="24" y="24" width="672" height="44" rx="8" fill="#f4f6f9"/>
    <text x="44" y="52" font-family="system-ui,sans-serif" font-size="16" font-weight="600" fill="#16181d">Billing Settings (Sample UI)</text>
    <text x="44" y="114" font-family="system-ui,sans-serif" font-size="14" fill="#525866">Customer: acme-team@example.com</text>
    <text x="44" y="150" font-family="ui-monospace,monospace" font-size="14" fill="#16181d">API Token: sk_live_demo_9f82a1c4_redact_me</text>
    <rect x="44" y="186" width="220" height="42" rx="8" fill="#0075de"/>
    <text x="86" y="212" font-family="system-ui,sans-serif" font-size="14" font-weight="600" fill="#ffffff">Upgrade Team Plan</text>
    <text x="44" y="276" font-family="system-ui,sans-serif" font-size="13" fill="#525866">Double-click this image or click Edit image above to crop, add arrows, 1-2-3 steps, or redact.</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function App() {
  const [status, setStatus] = useState("Double-click the screenshot below or select it and click Edit image.");

  const editor = useEditor({
    extensions: [
      StarterKit,
      Image.configure({ allowBase64: true }),
      ImageEditor.configure({
        upload: async (file) => {
          const response = await fetch("/api/images", {
            method: "POST",
            headers: { "content-type": file.type || "image/png" },
            body: file,
          });
          if (!response.ok) throw new Error(`Upload failed (${response.status})`);
          const json = await response.json();
          setStatus(`Saved edited image to ${json.url} (zero external cloud).`);
          return json.url;
        },
      }),
    ],
    content: `<h2>Release notes draft</h2><p>Double-click the screenshot to crop, add arrows, numbered steps, or solid redaction inside Tiptap.</p><img src="${makeSampleSvgDataUrl()}" alt="Sample billing screenshot" />`,
  });

  return (
    <main>
      <h1>Tiptap + SnapApp Annotate</h1>
      <p>
        In-place screenshot annotation and redaction for Tiptap 2 &amp; 3 using{" "}
        <code>tiptap-image-editor</code> (free with a small mark, or{" "}
        <a href="https://snapapp.im/annotate#license" target="_blank" rel="noreferrer">
          $199 once
        </a>
        ).
      </p>
      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <button
          type="button"
          disabled={!editor?.can().editImage()}
          onClick={() => editor?.chain().focus().editImage().run()}
          style={{ padding: "8px 14px", borderRadius: 8, border: "1px solid #d9dce2", background: "#0075de", color: "#fff", cursor: "pointer" }}
        >
          Edit selected image
        </button>
        <button
          type="button"
          onClick={() => editor?.chain().focus().undo().run()}
          style={{ padding: "8px 14px", borderRadius: 8, border: "1px solid #d9dce2", background: "#fff", cursor: "pointer" }}
        >
          Undo
        </button>
      </div>
      <div style={{ background: "#fff", border: "1px solid #d9dce2", borderRadius: 12, padding: 16 }}>
        <EditorContent editor={editor} />
      </div>
      <p style={{ fontSize: 13, color: "#525866", marginTop: 12 }}>{status}</p>
    </main>
  );
}

createRoot(document.getElementById("root")).render(<App />);
