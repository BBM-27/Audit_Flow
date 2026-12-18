import { Router } from "express";
import { getDb, recordAuditEvent } from "../db.js";

const router = Router();

function formatAlert(row) {
  return {
    id: row.id,
    logId: row.log_id,
    site: row.site,
    zone: row.zone,
    severity: row.severity,
    message: row.message,
    channel: row.channel,
    acknowledged: Boolean(row.acknowledged),
    acknowledgedBy: row.acknowledged_by,
    acknowledgedAt: row.acknowledged_at,
    createdAt: row.created_at,
  };
}

router.get("/", (req, res) => {
  const db = getDb();
  const { unacknowledged } = req.query;
  const rows = unacknowledged === "true"
    ? db.prepare("SELECT * FROM alerts WHERE acknowledged = 0 ORDER BY created_at DESC").all()
    : db.prepare("SELECT * FROM alerts ORDER BY created_at DESC LIMIT 100").all();

  res.json({ alerts: rows.map(formatAlert) });
});

router.post("/", (req, res) => {
  const db = getDb();
  const {
    logId = null,
    site = "All active sites",
    zone = null,
    severity = "High",
    message,
    channel = "in-app",
    actor = "Rohan Singh",
  } = req.body || {};

  if (!message || !String(message).trim()) {
    return res.status(400).json({ error: "Field 'message' is required" });
  }

  const now = new Date().toISOString();
  const result = db.prepare(`
    INSERT INTO alerts (log_id, site, zone, severity, message, channel, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(logId, String(site).trim(), zone ? String(zone).trim() : null, severity, String(message).trim(), channel, now);

  const id = Number(result.lastInsertRowid);
  recordAuditEvent(db, {
    logId,
    eventType: "alert_triggered",
    actor,
    details: { alertId: id, severity, channel, message },
  });

  const created = db.prepare("SELECT * FROM alerts WHERE id = ?").get(id);
  res.status(201).json({ alert: formatAlert(created) });
});

router.patch("/:id/ack", (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const existing = db.prepare("SELECT * FROM alerts WHERE id = ?").get(id);
  if (!existing) {
    return res.status(404).json({ error: "Alert not found" });
  }

  const actor = String(req.body?.acknowledgedBy || "Rohan Singh").trim();
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE alerts
    SET acknowledged = 1, acknowledged_by = ?, acknowledged_at = ?
    WHERE id = ?
  `).run(actor, now, id);

  const updated = db.prepare("SELECT * FROM alerts WHERE id = ?").get(id);
  res.json({ alert: formatAlert(updated) });
});

export default router;
