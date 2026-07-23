/**
 * Production static server for Kim Cương Huyền Thoại
 * - compression, security headers, cache, health, SPA fallback
 */
const path = require("path");
const express = require("express");
const compression = require("compression");
const helmet = require("helmet");
const morgan = require("morgan");

const app = express();
const ROOT = __dirname;
const PORT = Number(process.env.PORT || 8788);
const IS_PROD = process.env.NODE_ENV === "production";

app.disable("x-powered-by");
app.set("trust proxy", 1);

app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        "default-src": ["'self'"],
        "script-src": ["'self'", "'unsafe-inline'"],
        "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        "style-src-elem": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        "img-src": ["'self'", "data:", "blob:"],
        "font-src": ["'self'", "data:", "https://fonts.gstatic.com"],
        "connect-src": ["'self'", "blob:", "data:"],
        "worker-src": ["'self'", "blob:"],
        "child-src": ["'self'", "blob:"],
        "manifest-src": ["'self'"],
        "media-src": ["'self'", "blob:", "data:"],
        "model-src": ["'self'", "blob:", "data:"],
      },
    },
    crossOriginEmbedderPolicy: false,
  })
);

app.use(compression());
app.use(morgan(IS_PROD ? "combined" : "dev"));

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    service: "jewel-legend-full",
    version: "2.0.0",
    env: IS_PROD ? "production" : "development",
    uptime: process.uptime(),
  });
});

app.get("/api/version", (_req, res) => {
  res.json({ version: "2.0.0", name: "Kim Cương Huyền Thoại", levels: 100 });
});

// Immutable cache for hashed/static assets (short for this SPA without hash)
const staticOpts = {
  maxAge: IS_PROD ? "7d" : 0,
  etag: true,
  lastModified: true,
  setHeaders(res, filePath) {
    if (filePath.endsWith(".html") || filePath.endsWith("sw.js")) {
      res.setHeader("Cache-Control", "no-cache");
    } else if (/\.(js|css|svg|webmanifest|png|woff2?)$/.test(filePath)) {
      res.setHeader("Cache-Control", IS_PROD ? "public, max-age=604800" : "no-cache");
    }
  },
};

app.use(express.static(ROOT, staticOpts));

// SPA fallback
app.get("*", (_req, res) => {
  res.setHeader("Cache-Control", "no-cache");
  res.sendFile(path.join(ROOT, "index.html"));
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ ok: false, error: "internal_error" });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`[jewel-legend] production server on http://0.0.0.0:${PORT} (${IS_PROD ? "prod" : "dev"})`);
});
