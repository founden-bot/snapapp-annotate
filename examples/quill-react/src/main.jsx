import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import Quill from "quill";
import "quill/dist/quill.snow.css";
import { ImageEditor } from "quill-image-editor";

Quill.register("modules/imageEditor", ImageEditor);

function samplePng() {
  const c = document.createElement("canvas");
  c.width = 720;
  c.height = 360;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 720, 360);
  ctx.fillStyle = "#f4f6f9";
  ctx.fillRect(24, 24, 672, 44);
  ctx.fillStyle = "#16181d";
  ctx.font = "600 16px system-ui, sans-serif";
  ctx.fillText("Support Ticket Screenshot (Sample UI)", 44, 52);
  ctx.fillStyle = "#525866";
  ctx.font = "14px system-ui, sans-serif";
  ctx.fillText("Account: support-demo@example.com", 44, 114);
  ctx.fillStyle = "#16181d";
  ctx.font = "14px ui-monospace, monospace";
  ctx.fillText("Invoice ID: INV-2026-99412  Card: 4242 **** 4242", 44, 150);
  ctx.fillStyle = "#0075de";
  ctx.fillRect(44, 186, 190, 42);
  ctx.fillStyle = "#ffffff";
  ctx.font = "600 14px system-ui, sans-serif";
  ctx.fillText("Retry Payment", 84, 212);
  return c.toDataURL("image/png");
}

function App() {
  const hostRef = useRef(null);
  const quillRef = useRef(null);
  const [status, setStatus] = useState("Hover or double-click the screenshot below to annotate or redact it inside Quill 2.");

  useEffect(() => {
    if (!hostRef.current) return;
    const quill = new Quill(hostRef.current, {
      theme: "snow",
      modules: {
        toolbar: [["bold", "italic"], ["link", "image"]],
        imageEditor: {
          upload: async (file) => {
            const res = await fetch("/api/images", {
              method: "POST",
              headers: { "content-type": file.type || "image/png" },
              body: file,
            });
            if (!res.ok) throw new Error(`Upload failed (${res.status})`);
            const json = await res.json();
            setStatus(`Uploaded edited image to ${json.url} in one undoable step.`);
            return json.url;
          },
        },
      },
    });
    quill.setContents([
      { insert: "Help article draft\n", attributes: { bold: true } },
      { insert: "Hover or double-click the screenshot to crop, add arrows, numbered steps or solid redaction.\n" },
      { insert: { image: samplePng() } },
      { insert: "\nPress Undo after saving to revert in one step.\n" },
    ]);
    quillRef.current = quill;
    return () => { quillRef.current = null; };
  }, []);

  return (
    <main>
      <h1>Quill 2 + SnapApp Annotate</h1>
      <p>
        In-place screenshot annotation and redaction for Quill 2 using{" "}
        <code>quill-image-editor</code> (free with a small mark, or{" "}
        <a href="https://snapapp.im/annotate#license" target="_blank" rel="noreferrer">
          $199 once
        </a>
        ).
      </p>
      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <button
          type="button"
          onClick={() => quillRef.current?.history.undo()}
          style={{ padding: "8px 14px", borderRadius: 8, border: "1px solid #d9dce2", background: "#fff", cursor: "pointer" }}
        >
          Undo
        </button>
      </div>
      <div style={{ background: "#fff", borderRadius: 12, overflow: "hidden" }}>
        <div ref={hostRef} style={{ minHeight: 380 }} />
      </div>
      <p style={{ fontSize: 13, color: "#525866", marginTop: 12 }}>{status}</p>
    </main>
  );
}

createRoot(document.getElementById("root")).render(<App />);
