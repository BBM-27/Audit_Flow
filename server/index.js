import fs from "node:fs";
import path from "node:path";
import cors from "cors";
import express from "express";
import { config, ROOT_DIR } from "./config.js";
import { closeDb, getDb } from "./db.js";
import aiRouter from "./routes/ai.js";
import alertsRouter from "./routes/alerts.js";
import auditsRouter from "./routes/audits.js";
import dashboardRouter from "./routes/dashboard.js";
import logsRouter from "./routes/logs.js";
import sitesRouter from "./routes/sites.js";
import syncRouter from "./routes/sync.js";

const app = express();
const startedAt = Date.now();

app.use(cors());
app.use(express.json({ limit: "15mb" }));

fs.mkdirSync(config.uploadsDir, { recursive: true });
app.use("/uploads", express.static(config.uploadsDir, { fallthrough: false }));

app.get("/api/health", (_req, res) => {
  const db = getDb();
  const logCount = db.prepare("SELECT COUNT(*) AS count FROM safety_logs").get().count;
  const siteCount = db.prepare("SELECT COUNT(*) AS count FROM sites WHERE active = 1").get().count;
  res.json({
    status: "ok",
    database: "sqlite",
    uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
    counts: { sites: siteCount, logs: logCount },
    timestamp: new Date().toISOString(),
  });
});

app.use("/api/sites", sitesRouter);
app.use("/api/logs", logsRouter);
app.use("/api/sync", syncRouter);
app.use("/api/dashboard", dashboardRouter);
app.use("/api/alerts", alertsRouter);
app.use("/api/audits", auditsRouter);
app.use("/api", aiRouter);

// Serve built frontend in production when dist/ exists
const distDir = path.join(ROOT_DIR, "dist");
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get("/{*splat}", (req, res, next) => {
    if (req.path.startsWith("/api/") || req.path.startsWith("/uploads/")) {
      return next();
    }
    res.sendFile(path.join(distDir, "index.html"));
  });
}

app.use((req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
});

app.use((err, _req, res, _next) => {
  const status = err.status || 500;
  console.error("[audit-flow-server]", err.message);
  res.status(status).json({
    error: status === 500 ? "Internal server error" : err.message,
  });
});

// Initialize DB immediately on startup
getDb();

const server = app.listen(config.port, config.host, () => {
  console.log(`Audit Flow API running at http://localhost:${config.port}`);
});

function shutdown() {
  server.close(() => {
    closeDb();
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
