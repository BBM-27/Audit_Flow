import { Router } from "express";
import { getDb, recordAuditEvent } from "../db.js";
import { serializeLog } from "./logs.js";

const router = Router();

function csvEscape(value) {
  const str = String(value ?? "");
  if (/[",\n]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

router.get("/", (req, res) => {
  const db = getDb();
  const { search, status } = req.query;

  const clauses = [];
  const params = [];

  if (search) {
    clauses.push("(site LIKE ? OR hazard LIKE ? OR zone LIKE ? OR note LIKE ?)");
    const term = `%${search}%`;
    params.push(term, term, term, term);
  }
  if (status) {
    clauses.push("status = ?");
    params.push(status);
  }

  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const rows = db.prepare(`SELECT * FROM safety_logs ${where} ORDER BY created_at DESC`).all(...params);
  res.json({
    count: rows.length,
    audits: rows.map(serializeLog),
  });
});

router.get("/export", (req, res) => {
  const db = getDb();
  const format = String(req.query.format || "json").toLowerCase();
  const rows = db.prepare("SELECT * FROM safety_logs ORDER BY created_at DESC").all().map(serializeLog);

  recordAuditEvent(db, {
    logId: null,
    eventType: "exported_all",
    actor: "Rohan Singh",
    details: { format, count: rows.length },
  });

  if (format === "csv") {
    const header = ["id", "site", "zone", "shift", "headcount", "hazard", "severity", "score", "status", "action", "supervisorName", "signedOffAt", "createdAt"];
    const lines = [
      header.join(","),
      ...rows.map((r) => header.map((k) => csvEscape(r[k])).join(",")),
    ];
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="audit-flow-records.csv"');
    return res.send(lines.join("\n"));
  }

  res.setHeader("Content-Disposition", 'attachment; filename="audit-flow-records.json"');
  res.json({ exportedAt: new Date().toISOString(), count: rows.length, records: rows });
});

router.get("/:id/export", (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const row = db.prepare("SELECT * FROM safety_logs WHERE id = ?").get(id);
  if (!row) {
    return res.status(404).json({ error: "Audit record not found" });
  }

  const events = db
    .prepare("SELECT event_type, actor, details_json, created_at FROM audit_events WHERE log_id = ? ORDER BY created_at ASC")
    .all(id)
    .map((e) => ({
      eventType: e.event_type,
      actor: e.actor,
      details: e.details_json ? JSON.parse(e.details_json) : {},
      createdAt: e.created_at,
    }));

  recordAuditEvent(db, {
    logId: id,
    eventType: "exported",
    actor: "Rohan Singh",
    details: { format: "json" },
  });

  res.json({
    exportedAt: new Date().toISOString(),
    audit: serializeLog(row),
    trail: events,
  });
});

export default router;
