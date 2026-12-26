import grapesjs from "grapesjs";
import "grapesjs/dist/css/grapes.min.css";
import imageEditor from "grapesjs-image-editor";

function samplePng() {
  const c = document.createElement("canvas");
  c.width = 720;
  c.height = 380;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 720, 380);
  ctx.fillStyle = "#f4f6f9";
  ctx.fillRect(24, 24, 672, 46);
  ctx.fillStyle = "#16181d";
  ctx.font = "600 18px system-ui, sans-serif";
  ctx.fillText("Northwind Newsletter Hero (Sample Screenshot)", 44, 54);
  ctx.fillStyle = "#525866";
  ctx.font = "15px system-ui, sans-serif";
  ctx.fillText("Customer: maria.jensen@example.com", 44, 118);
  ctx.fillStyle = "#16181d";
  ctx.font = "15px ui-monospace, monospace";
  ctx.fillText("Card: 4242 4242 4242 4242", 44, 154);
  ctx.fillStyle = "#0075de";
  ctx.fillRect(44, 194, 210, 44);
  ctx.fillStyle = "#ffffff";
  ctx.font = "600 15px system-ui, sans-serif";
  ctx.fillText("Try SnapApp Annotate", 68, 222);
  ctx.fillStyle = "#525866";
  ctx.font = "14px system-ui, sans-serif";
  ctx.fillText("Click this image in GrapesJS and press the pencil button in the toolbar.", 44, 290);
  return c.toDataURL("image/png");
}

grapesjs.init({
  container: "#gjs",
  height: "calc(100vh - 88px)",
  storageManager: false,
  plugins: [imageEditor],
  components: `
    <section style="max-width:680px;margin:32px auto;padding:24px;font-family:system-ui,sans-serif">
      <h2 style="margin:0 0 12px">Product update</h2>
      <p style="color:#525866;margin:0 0 16px">Select the screenshot below and click the pencil button to annotate or redact it inside GrapesJS.</p>
      <img src="${samplePng()}" alt="Sample product screenshot" style="max-width:100%;border-radius:10px;border:1px solid #d9dce2" />
    </section>
  `,
});
