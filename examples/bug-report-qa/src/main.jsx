import { useState } from "react";
import { createRoot } from "react-dom/client";
import { annotate } from "snapapp-annotate";

async function renderSampleScreenshotBlob() {
  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 540;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 960, 540);
  ctx.fillStyle = "#f4f6f9";
  ctx.fillRect(0, 0, 960, 64);
  ctx.fillStyle = "#16181d";
  ctx.font = "600 20px system-ui, sans-serif";
  ctx.fillText("Checkout Modal - Staging QA Build #412", 28, 40);
  ctx.strokeStyle = "#d9dce2";
  ctx.strokeRect(28, 96, 904, 150);
  ctx.fillStyle = "#525866";
  ctx.font = "16px system-ui, sans-serif";
  ctx.fillText("Customer email: qa-lead@acme.example", 48, 138);
  ctx.fillStyle = "#16181d";
  ctx.font = "16px ui-monospace, monospace";
  ctx.fillText("Session key: sk_test_demo_81a9f22c (redact before filing)", 48, 178);
  ctx.fillStyle = "#e11d48";
  ctx.fillRect(48, 286, 260, 48);
  ctx.fillStyle = "#ffffff";
  ctx.font = "600 16px system-ui, sans-serif";
  ctx.fillText("Save button clipped on Safari", 70, 316);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

function App() {
  const [title, setTitle] = useState("Checkout Save button overflows on Safari 18");
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");

  async function reportBug(fileOverride) {
    setError("");
    try {
      const source = fileOverride || (await renderSampleScreenshotBlob());
      const result = await annotate(source, {
        tools: ["arrow", "step", "redact", "box", "text", "crop"],
        output: { maxWidth: 2000 },
      });
      if (!result) return;
      const response = await fetch("/api/images", {
        method: "POST",
        headers: { "content-type": result.blob.type },
        body: result.blob,
      });
      if (!response.ok) throw new Error(`Upload failed (${response.status})`);
      const { url } = await response.json();
      setReport({
        title,
        url,
        bytes: result.blob.size,
        markdown: `### ${title}\n\n![Annotated bug report](${url})\n\n- Captured & redacted locally in browser (zero third-party SaaS).`,
      });
    } catch (problem) {
      setError(problem.message);
    }
  }

  return (
    <main>
      <h1>Self-Hosted QA Bug Report Widget</h1>
      <p>
        Replace per-seat bug-report SaaS (Marker.io, Usersnap, BugHerd) with{" "}
        <code>snapapp-annotate</code> (19 KB, zero deps,{" "}
        <a href="https://snapapp.im/annotate/bug-report-widget" target="_blank" rel="noreferrer">
          MIT Jira/Linear/GitHub handler
        </a>{" "}
        or{" "}
        <a href="https://snapapp.im/annotate#license" target="_blank" rel="noreferrer">
          $199 one-time SDK license
        </a>
        ).
      </p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 16 }}>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          aria-label="Issue title"
          style={{ flex: "1 1 280px", padding: "8px 12px", borderRadius: 8, border: "1px solid #d9dce2" }}
        />
        <button
          type="button"
          onClick={() => void reportBug(null)}
          style={{ padding: "8px 16px", borderRadius: 8, border: "none", background: "#0075de", color: "#fff", fontWeight: 600, cursor: "pointer" }}
        >
          Annotate sample bug &amp; redact PII
        </button>
        <label style={{ padding: "8px 14px", borderRadius: 8, border: "1px solid #d9dce2", background: "#fff", cursor: "pointer" }}>
          Or choose screenshot
          <input
            type="file"
            accept="image/*"
            style={{ display: "none" }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void reportBug(f);
            }}
          />
        </label>
      </div>
      {error && <p role="alert">{error}</p>}
      {report && (
        <section style={{ marginTop: 20 }}>
          <h2>Ready for Linear / Jira / GitHub ({Math.round(report.bytes / 1024)} KB PNG)</h2>
          <pre>{report.markdown}</pre>
          <img src={report.url} alt="Annotated bug report" style={{ maxWidth: "100%", borderRadius: 10, border: "1px solid #d9dce2" }} />
        </section>
      )}
    </main>
  );
}

createRoot(document.getElementById("root")).render(<App />);
