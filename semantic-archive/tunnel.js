/* ============================================================
   خادم الأرشيف + نفق Cloudflare السريع
   التشغيل: node semantic-archive/tunnel.js
   أو:     start-archive.bat
   ============================================================ */
const http = require("http");
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const PORT = Number(process.env.ARCHIVE_PORT || 8899);
const URL_FILE = path.join(ROOT, "ARCHIVE_TUNNEL.url");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon"
};

/* ---------- 1) الخادم الساكن ---------- */
const server = http.createServer((req, res) => {
  let pathname;
  try { pathname = decodeURIComponent(req.url.split("?")[0]); } catch (e) { pathname = "/"; }
  if (pathname === "/") pathname = "/semantic-archive/index.html";
  else if (pathname === "/semantic-archive") pathname = "/semantic-archive/index.html";
  else if (pathname.endsWith("/")) pathname = pathname + "index.html";

  let file = path.join(ROOT, pathname);

  // منع الخروج من مجلد المشروع
  if (!file.startsWith(ROOT)) { res.writeHead(403); res.end("Forbidden"); return; }

  // إن كان المسار مجلداً، افتح index.html داخله
  try {
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
  } catch (e) {}

  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }); res.end("غير موجود: " + pathname); return; }
    res.writeHead(200, { "Content-Type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream" });
    res.end(data);
  });
});

server.listen(PORT, () => {
  console.log("✅ الأرشيف يعمل محلياً: http://localhost:" + PORT + "/semantic-archive/");
});

/* ---------- 2) نفق Cloudflare ---------- */
function startTunnel() {
  const cmd = process.platform === "win32" ? "cloudflared.exe" : "cloudflared";
  const child = spawn(cmd, ["tunnel", "--url", "http://localhost:" + PORT], { stdio: ["ignore", "pipe", "pipe"] });

  function scan(chunk) {
    const text = chunk.toString();
    process.stdout.write(text);
    const m = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
    if (m) {
      fs.writeFileSync(URL_FILE, m[0] + "\n", "utf8");
      console.log("\n🌐 رابط النفق العام: " + m[0] + "/semantic-archive/");
      console.log("📁 حُفظ في: " + URL_FILE + "\n");
    }
  }
  child.stdout.on("data", scan);
  child.stderr.on("data", scan);
  child.on("error", () => {
    console.log("\n⚠️ cloudflared غير مثبّت. الموقع يعمل محلياً فقط.");
    console.log("   حمّله من: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/");
    console.log("   ثم أعد تشغيل start-archive.bat\n");
  });
  child.on("exit", (code) => console.log("انتهى النفق برمز: " + code));

  process.on("SIGINT", () => { child.kill(); server.close(); process.exit(0); });
}

startTunnel();
