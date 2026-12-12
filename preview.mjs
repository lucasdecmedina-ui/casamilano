import { createServer } from "node:http";
import { readFile } from "node:fs/promises";

const files = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/index.html", ["index.html", "text/html; charset=utf-8"]],
  ["/styles.css", ["styles.css", "text/css; charset=utf-8"]],
  ["/app.js", ["app.js", "text/javascript; charset=utf-8"]],
  ["/data.js", ["data.js", "text/javascript; charset=utf-8"]],
  ["/config.js", ["config.js", "text/javascript; charset=utf-8"]],
  ["/vendor/qrcode.js", ["vendor/qrcode.js", "text/javascript; charset=utf-8"]],
  ["/demo/sofa-areia.jpg", ["demo/sofa-areia.jpg", "image/jpeg"]],
  ["/demo/sofa-oliva.jpg", ["demo/sofa-oliva.jpg", "image/jpeg"]],
  ["/demo/sofa-terracota.jpg", ["demo/sofa-terracota.jpg", "image/jpeg"]],
  ["/demo/mesa-carvalho.jpg", ["demo/mesa-carvalho.jpg", "image/jpeg"]],
  ["/demo/mesa-nogueira.jpg", ["demo/mesa-nogueira.jpg", "image/jpeg"]],
]);

const port = Number(process.env.MILANO_PREVIEW_PORT || 4173);
const server = createServer(async (request, response) => {
  const file = files.get(new URL(request.url, "http://localhost").pathname);
  if (!file || !["GET", "HEAD"].includes(request.method)) {
    response.writeHead(404).end();
    return;
  }
  try {
    const body = await readFile(new URL("./dist/" + file[0], import.meta.url));
    response.writeHead(200, { "Content-Type": file[1], "Cache-Control": "no-store" });
    response.end(request.method === "HEAD" ? undefined : body);
  } catch {
    response.writeHead(500).end();
  }
});
server.listen(port, "127.0.0.1", () => {
  console.log("Casa Milano em http://127.0.0.1:" + port);
});
