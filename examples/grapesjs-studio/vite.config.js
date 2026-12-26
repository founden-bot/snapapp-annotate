import { defineConfig } from "vite";

/** Stands in for your own Asset Manager upload route in local dev and StackBlitz. */
function uploads() {
  const pictures = new Map();
  const route = (req, res, next) => {
    if (req.method === "POST" && req.url === "/") {
      const chunks = [];
      req.on("data", (chunk) => chunks.push(chunk));
      req.on("end", () => {
        const id = String(pictures.size + 1);
        pictures.set(id, { type: req.headers["content-type"] || "image/png", bytes: Buffer.concat(chunks) });
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify({ data: [`/api/images/${id}`] }));
      });
      return;
    }
    const picture = pictures.get(req.url.slice(1));
    if (!picture) return next();
    res.setHeader("content-type", picture.type);
    res.end(picture.bytes);
  };
  const use = (server) => { server.middlewares.use("/api/images", route); };
  return { name: "example-uploads", configureServer: use, configurePreviewServer: use };
}

export default defineConfig({ plugins: [uploads()] });
