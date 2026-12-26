import * as FilePond from "filepond";
import FilePondPluginImagePreview from "filepond-plugin-image-preview";
import imageEditor from "filepond-image-editor";
import "filepond/dist/filepond.min.css";
import "filepond-plugin-image-preview/dist/filepond-plugin-image-preview.min.css";

FilePond.registerPlugin(FilePondPluginImagePreview, imageEditor);

function makeSampleFile() {
  return new Promise((resolve) => {
    const c = document.createElement("canvas");
    c.width = 720;
    c.height = 420;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 720, 420);
    ctx.fillStyle = "#f4f6f9";
    ctx.fillRect(24, 24, 672, 48);
    ctx.fillStyle = "#16181d";
    ctx.font = "600 18px system-ui, sans-serif";
    ctx.fillText("Customer Receipt Upload (Sample)", 44, 55);
    ctx.fillStyle = "#525866";
    ctx.font = "15px system-ui, sans-serif";
    ctx.fillText("Email: billing-customer@example.com", 44, 124);
    ctx.fillStyle = "#16181d";
    ctx.font = "15px ui-monospace, monospace";
    ctx.fillText("Card: 4242 4242 4242 4242   Exp: 08/29", 44, 162);
    ctx.fillStyle = "#0075de";
    ctx.fillRect(44, 210, 220, 44);
    ctx.fillStyle = "#ffffff";
    ctx.font = "600 15px system-ui, sans-serif";
    ctx.fillText("Download Invoice", 84, 238);
    c.toBlob((blob) => resolve(new File([blob], "sample-receipt.png", { type: "image/png" })), "image/png");
  });
}

const pond = FilePond.create(document.querySelector("#pond"), {
  server: "/api/upload",
  imageEditorOptions: {
    tools: ["crop", "arrow", "box", "text", "step", "redact"],
  },
});

makeSampleFile().then((file) => pond.addFile(file));
