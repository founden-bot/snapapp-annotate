import { useState } from "react";
import { createRoot } from "react-dom/client";
import { annotate } from "snapapp-annotate";

function App() {
  const [picture, setPicture] = useState(null);
  const [error, setError] = useState("");

  async function choose(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    try {
      // Opens the editor over the page. Null when the user cancels.
      const result = await annotate(file, { tools: ["arrow", "box", "text", "step", "redact", "crop"], output: { maxWidth: 2000 } });
      if (!result) return;
      // Only the finished picture is uploaded, so nothing under a cover leaves the browser.
      const response = await fetch("/api/images", { method: "POST", headers: { "content-type": result.blob.type }, body: result.blob });
      if (!response.ok) throw new Error(`The upload answered ${response.status}`);
      setPicture((await response.json()).url);
    } catch (problem) {
      setError(problem.message);
    }
  }

  return (
    <main>
      <h1>Attach a screenshot</h1>
      <p>Choose a picture, point at something, cover what is private, press Done.</p>
      <label>
        Picture <input type="file" accept="image/*" onChange={choose} />
      </label>
      {error && <p role="alert">{error}</p>}
      {picture && <img src={picture} alt="The uploaded picture" />}
    </main>
  );
}

createRoot(document.getElementById("root")).render(<App />);
