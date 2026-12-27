import { randomUUID } from "node:crypto";
import { defineConfig } from "vite";

const LIMIT = 10 * 1024 * 1024;

/** The kind of picture, read from its first bytes. The name and type a browser sends can be anything. */
const kindOf = (bytes) => {
  if (bytes.subarray(0, 4).toString("hex") === "89504e47") return "image/png";
  if (bytes.subarray(0, 3).toString("hex") === "ffd8ff") return "image/jpeg";
  if (bytes.subarray(0, 4).toString() === "RIFF" && bytes.subarray(8, 12).toString() === "WEBP") return "image/webp";
  return null;
};

/** Stands in for your own server: keeps the attachments of the ticket in memory. */
function attachments() {
  const kept = new Map();
  const route = (req, res, next) => {
    const answer = (status, body) => { res.statusCode = status; res.setHeader("content-type", "application/json"); res.end(JSON.stringify(body)); };
    // On your own server: check here that this person may see this ticket.
    if (req.method === "POST" && req.url === "/") {
      const chunks = []; let size = 0;
      req.on("data", (chunk) => { size += chunk.length; if (size <= LIMIT) chunks.push(chunk); });
      req.on("end", () => {
        if (size > LIMIT) return answer(413, { error: "This picture is larger than 10 MB." });
        const bytes = Buffer.concat(chunks), type = kindOf(bytes);
        if (!type) return answer(415, { error: "Only PNG, JPEG and WebP pictures." });
        const id = randomUUID();
        kept.set(id, { type, bytes });
        answer(201, { url: `/api/attachments/${id}` });
      });
      return;
    }
    const picture = kept.get(req.url.slice(1));
    if (!picture) return next();
    res.setHeader("content-type", picture.type);
    res.setHeader("x-content-type-options", "nosniff");
    res.setHeader("cache-control", "private");
    res.end(picture.bytes);
  };
  const use = (server) => { server.middlewares.use("/api/attachments", route); };
  return { name: "example-attachments", configureServer: use, configurePreviewServer: use };
}

export default defineConfig({ plugins: [attachments()] });
