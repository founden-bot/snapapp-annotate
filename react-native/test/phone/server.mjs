// The website the test app talks to: hands out photos and counts the bytes of what is sent back.
import { createReadStream, statSync } from "node:fs";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";

const file = (name) => fileURLToPath(new URL(name, import.meta.url));
const server = createServer((request, response) => {
  if (request.method === "POST") {
    const parts = [];
    request.on("data", (part) => parts.push(part));
    request.on("end", () => {
      const body = Buffer.concat(parts), start = body.indexOf("\r\n\r\n") + 4, end = body.lastIndexOf("\r\n--");
      console.log("upload", end - start, body.subarray(start, start + 4).toString("hex"), body.subarray(0, start).toString().replace(/\r\n/g, " | "));
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ bytes: end - start }));
    });
    return;
  }
  const name = { "/photo.jpg": "photo.jpg", "/big.jpg": "big.jpg" }[request.url];
  if (!name) { response.writeHead(404); return response.end("not here"); }
  response.writeHead(200, { "content-type": "image/jpeg", "content-length": statSync(file(name)).size });
  createReadStream(file(name)).pipe(response);
});
// Node hangs up after five quiet seconds, and Android does not send an upload again when that happens in its hands.
server.keepAliveTimeout = 0;
server.listen(8099, "0.0.0.0", () => console.log("ready"));
