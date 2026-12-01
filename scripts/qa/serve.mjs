// Servidor estático para QA, como GitHub Pages: Range (búsquedas en los videos) y gzip (Lighthouse).
// node scripts/qa/serve.mjs <carpeta raíz> <puerto>
import { createServer } from "node:http";
import { createReadStream, statSync, existsSync } from "node:fs";
import { join, extname } from "node:path";
import { createGzip } from "node:zlib";
const [root, port] = [process.argv[2], +process.argv[3]];
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml", ".mp4": "video/mp4", ".webm": "video/webm", ".glb": "model/gltf-binary", ".json": "application/json", ".woff2": "font/woff2", ".txt": "text/plain", ".xml": "application/xml", ".exr": "image/x-exr" };
createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let f = join(root, p);
  if (existsSync(f) && statSync(f).isDirectory()) f = join(f, "index.html");
  if (!existsSync(f)) { res.writeHead(404, { "content-type": "text/html" }); return createReadStream(join(root, "codecraft-studios/404.html")).pipe(res); }
  const size = statSync(f).size;
  const type = types[extname(f)] || "application/octet-stream";
  const range = req.headers.range && /bytes=(\d*)-(\d*)/.exec(req.headers.range);
  if (range) {
    const start = range[1] ? +range[1] : 0;
    const end = range[2] ? +range[2] : size - 1;
    res.writeHead(206, { "content-type": type, "content-range": `bytes ${start}-${end}/${size}`, "accept-ranges": "bytes", "content-length": end - start + 1 });
    return createReadStream(f, { start, end }).pipe(res);
  }
  if (/text|javascript|json|svg|xml|gltf/.test(type) && /gzip/.test(req.headers["accept-encoding"] || "")) {
    res.writeHead(200, { "content-type": type, "content-encoding": "gzip", vary: "accept-encoding" });
    return createReadStream(f).pipe(createGzip()).pipe(res);
  }
  res.writeHead(200, { "content-type": type, "accept-ranges": "bytes", "content-length": size });
  createReadStream(f).pipe(res);
}).listen(port);
