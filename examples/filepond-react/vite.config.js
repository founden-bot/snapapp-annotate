import { defineConfig } from "vite";

function uploads() {
  const pictures = new Map();
  const route = (req, res, next) => {
    if (req.method === "POST" && req.url === "/") {
      const chunks = [];
      req.on("data", (chunk) => chunks.push(chunk));
      req.on("end", () => {
        const id = String(pictures.size + 1);
        pictures.set(id, { type: req.headers["content-type"] || "application/octet-stream", bytes: Buffer.concat(chunks) });
        res.setHeader("content-type", "text/plain");
        res.end(id);
      });
      return;
    }
    if (req.method === "DELETE") {
      pictures.delete(req.url.slice(1));
      res.statusCode = 204;
      res.end();
      return;
    }
    next();
  };
  const use = (server) => { server.middlewares.use("/api/upload", route); };
  return { name: "example-uploads", configureServer: use, configurePreviewServer: use };
}

export default defineConfig({ plugins: [uploads()] });
