#!/usr/bin/env node
/*
 * Tiny static file server for Chessfolio (no dependencies).
 * Usage: node scripts/serve.js [port]      (default port 8080, or $PORT)
 * Serves only on localhost; nothing is sent anywhere.
 */
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const port = Number(process.argv[2] || process.env.PORT || 8080);
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".pdf": "application/pdf",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/plain; charset=utf-8"
};

const server = http.createServer((req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  } catch (e) {
    res.writeHead(400); res.end("Bad request"); return;
  }
  if (pathname.endsWith("/")) pathname += "index.html";
  const file = path.join(root, pathname);
  if (!file.startsWith(root + path.sep) || /(^|[\\/])(\.|node_modules)/.test(path.relative(root, file))) {
    res.writeHead(403); res.end("Forbidden"); return;
  }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end("Not found"); return; }
    res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-cache" });
    res.end(data);
  });
});

server.listen(port, "127.0.0.1", () => {
  console.log("Chessfolio is running at http://localhost:" + port + "/");
  console.log("Press Ctrl+C to stop.");
});
server.on("error", (e) => {
  if (e.code === "EADDRINUSE") console.error("Port " + port + " is in use. Try: npm start -- 8081");
  else console.error(e.message);
  process.exit(1);
});
