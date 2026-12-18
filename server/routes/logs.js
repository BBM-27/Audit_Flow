import { Router } from "express";
import { getDb, recordAuditEvent } from "../db.js";
import { calculateSafetyScore, extractHazardFromNote } from "../services/ai.js";
import { isValidUploadUrl, saveDataUrlFile } from "../services/storage.js";

const router = Router();

const VALID_SEVERITIES = new Set(["Critical", "High", "Medium", "Low", "Clear"]);
const VALID_STATUSES = new Set(["Action required", "Monitored", "Compliant", "Synced & Verified", "Resolved"]);

export function serializeLog(row) {
  let ppeResults = null;
  if (row.ppe_results_json) {
    try {
      ppeResults = JSON.parse(row.ppe_results_json);
    } catch {
      ppeResults = null;
    }
  }

  return {
    id: row.id,
    clientId: row.client_id,
    siteId: row.site_id,
    site: row.site,
    zone: row.zone,
    shift: row.shift,
    headcount: row.headcount,
    hazard: row.hazard,
    severity: row.severity,
    score: row.score,
    action: row.action,
    note: row.note,
    gps:
      row.gps_lat != null && row.gps_lng != null
        ? { lat: row.gps_lat, lng: row.gps_lng, accuracy: row.gps_accuracy }
        : null,
    photoUrl: row.photo_url,
    audioUrl: row.audio_url,
    ppeResults,
    status: row.status,
    supervisorName: row.supervisor_name,
    signatureNote: row.signature_note,
    signedOffAt: row.signed_off_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function createLogRecord(db, payload, source = "api") {
  const {
    clientId = null,
    siteId = null,
    site,
    zone,
    shift = "Morning shift",
    headcount,
    hazard,
    severity,
    score,
    action,
    note,
    gps = null,
    photo = null,
    photoUrl = null,
    audioUrl = null,
    ppeResults = null,
    status = null,
    supervisorName = "Rohan Singh",
    createdAt = null,
  } = payload || {};

  if (!note || !String(note).trim()) {
    const err = new Error("Field 'note' is required");
    err.status = 400;
    throw err;
  }

  if (clientId) {
    const existing = db.prepare("SELECT * FROM safety_logs WHERE client_id = ?").get(String(clientId));
    if (existing) {
      return { record: serializeLog(existing), duplicate: true };
    }
  }

  let siteRow = null;
  if (siteId) {
    siteRow = db.prepare("SELECT * FROM sites WHERE id = ?").get(siteId);
  }

  const cleanNote = String(note).trim();
  const extracted = extractHazardFromNote(cleanNote, {
    zone: zone || siteRow?.zone || "Zone 1",
    headcount: headcount ?? siteRow?.default_headcount ?? 0,
    hazard: hazard || siteRow?.sample_hazard,
    severity: severity || siteRow?.sample_severity,
    action: action || siteRow?.sample_action,
  });

  const finalSite = String(site || siteRow?.label || "Unspecified site").trim();
  const finalZone = String(zone || extracted.zone).trim();
  const finalHazard = String(hazard || extracted.hazard).trim();
  const finalSeverity = VALID_SEVERITIES.has(severity) ? severity : extracted.severity;
  const finalAction = String(action || extracted.action).trim();
  const finalHeadcount = Number.isFinite(Number(headcount)) ? Number(headcount) : extracted.headcount;
  const finalScore = Number.isFinite(Number(score))
    ? Math.max(0, Math.min(100, Number(score)))
    : calculateSafetyScore(finalSeverity, finalAction);
  const finalStatus =
    status && VALID_STATUSES.has(status)
      ? status
      : finalSeverity === "Clear"
        ? "Compliant"
        : finalSeverity === "Medium" || finalSeverity === "Low"
          ? "Monitored"
          : "Action required";

  let storedPhotoUrl = null;
  if (photo && typeof photo === "string" && photo.startsWith("data:")) {
    const saved = saveDataUrlFile(photo, "image");
    storedPhotoUrl = saved?.url || null;
  } else if (photoUrl && isValidUploadUrl(photoUrl)) {
    storedPhotoUrl = photoUrl;
  }

  const storedAudioUrl = audioUrl && isValidUploadUrl(audioUrl) ? audioUrl : null;
  const now = new Date().toISOString();
  const timestamp = createdAt && !Number.isNaN(Date.parse(createdAt)) ? new Date(createdAt).toISOString() : now;

  const result = db.prepare(`
    INSERT INTO safety_logs (
      client_id, site_id, site, zone, shift, headcount, hazard, severity,
      score, action, note, gps_lat, gps_lng, gps_accuracy, photo_url,
      audio_url, ppe_results_json, status, supervisor_name, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    clientId ? String(clientId) : null,
    siteRow?.id || (siteId ? String(siteId) : null),
    finalSite,
    finalZone,
    String(shift).trim(),
    finalHeadcount,
    finalHazard,
    finalSeverity,
    finalScore,
    finalAction,
    cleanNote,
    gps?.lat != null ? Number(gps.lat) : null,
    gps?.lng != null ? Number(gps.lng) : null,
    gps?.accuracy != null ? Math.round(Number(gps.accuracy)) : null,
    storedPhotoUrl,
    storedAudioUrl,
    ppeResults ? JSON.stringify(ppeResults) : null,
    finalStatus,
    String(supervisorName || "Rohan Singh").trim(),
    timestamp,
    now,
  );

  const logId = Number(result.lastInsertRowid);

  if (finalSeverity === "Critical" || finalSeverity === "High") {
    db.prepare(`
      INSERT INTO alerts (log_id, site, zone, severity, message, channel, created_at)
      VALUES (?, ?, ?, ?, ?, 'in-app', ?)
    `).run(logId, finalSite, finalZone, finalSeverity, `${finalHazard} reported in ${finalZone}`, now);
  }

  recordAuditEvent(db, {
    logId,
    eventType: source === "sync" ? "synced" : "created",
    actor: supervisorName,
    details: { source, severity: finalSeverity, score: finalScore },
  });

  const created = db.prepare("SELECT * FROM safety_logs WHERE id = ?").get(logId);
  return { record: serializeLog(created), duplicate: false };
}

router.get("/", (req, res) => {
  const db = getDb();
  const { site, severity, status, zone, shift, search, limit = 50, offset = 0 } = req.query;

  const clauses = [];
  const params = [];

  if (site) {
    clauses.push("site LIKE ?");
    params.push(`%${site}%`);
  }
  if (severity) {
    clauses.push("severity = ?");
    params.push(severity);
  }
  if (status) {
    clauses.push("status = ?");
    params.push(status);
  }
  if (zone) {
    clauses.push("zone LIKE ?");
    params.push(`%${zone}%`);
  }
  if (shift) {
    clauses.push("shift = ?");
    params.push(shift);
  }
  if (search) {
    clauses.push("(site LIKE ? OR hazard LIKE ? OR note LIKE ? OR zone LIKE ?)");
    const term = `%${search}%`;
    params.push(term, term, term, term);
  }

  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const safeLimit = Math.max(1, Math.min(200, Number(limit) || 50));
  const safeOffset = Math.max(0, Number(offset) || 0);

  const total = db.prepare(`SELECT COUNT(*) AS count FROM safety_logs ${where}`).get(...params).count;
  const rows = db
    .prepare(`SELECT * FROM safety_logs ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
    .all(...params, safeLimit, safeOffset);

  res.json({
    total,
    limit: safeLimit,
    offset: safeOffset,
    logs: rows.map(serializeLog),
  });
});

router.get("/:id", (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const row = db.prepare("SELECT * FROM safety_logs WHERE id = ?").get(id);
  if (!row) {
    return res.status(404).json({ error: "Safety log not found" });
  }
  const events = db
    .prepare("SELECT id, event_type, actor, details_json, created_at FROM audit_events WHERE log_id = ? ORDER BY created_at DESC")
    .all(id)
    .map((e) => ({
      id: e.id,
      eventType: e.event_type,
      actor: e.actor,
      details: e.details_json ? JSON.parse(e.details_json) : {},
      createdAt: e.created_at,
    }));

  res.json({ log: serializeLog(row), events });
});

router.post("/", (req, res, next) => {
  try {
    const db = getDb();
    const { record, duplicate } = createLogRecord(db, req.body, "api");
    res.status(duplicate ? 200 : 201).json({ log: record, duplicate });
  } catch (err) {
    next(err);
  }
});

router.patch("/:id", (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const existing = db.prepare("SELECT * FROM safety_logs WHERE id = ?").get(id);
  if (!existing) {
    return res.status(404).json({ error: "Safety log not found" });
  }

  const updates = [];
  const params = [];
  const allowedFields = {
    status: "status",
    severity: "severity",
    hazard: "hazard",
    action: "action",
    zone: "zone",
    note: "note",
    headcount: "headcount",
    score: "score",
    supervisorName: "supervisor_name",
  };

  for (const [key, col] of Object.entries(allowedFields)) {
    if (req.body[key] !== undefined) {
      if (key === "severity" && !VALID_SEVERITIES.has(req.body[key])) {
        return res.status(400).json({ error: `Invalid severity: ${req.body[key]}` });
      }
      if (key === "status" && !VALID_STATUSES.has(req.body[key])) {
        return res.status(400).json({ error: `Invalid status: ${req.body[key]}` });
      }
      updates.push(`${col} = ?`);
      params.push(req.body[key]);
    }
  }

  if (!updates.length) {
    return res.status(400).json({ error: "No valid fields provided for update" });
  }

  updates.push("updated_at = ?");
  params.push(new Date().toISOString(), id);

  db.prepare(`UPDATE safety_logs SET ${updates.join(", ")} WHERE id = ?`).run(...params);
  recordAuditEvent(db, {
    logId: id,
    eventType: "updated",
    actor: req.body.supervisorName || existing.supervisor_name || "Rohan Singh",
    details: { fields: Object.keys(req.body) },
  });

  const updated = db.prepare("SELECT * FROM safety_logs WHERE id = ?").get(id);
  res.json({ log: serializeLog(updated) });
});

router.post("/:id/signoff", (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const existing = db.prepare("SELECT * FROM safety_logs WHERE id = ?").get(id);
  if (!existing) {
    return res.status(404).json({ error: "Safety log not found" });
  }

  const supervisorName = String(req.body?.supervisorName || existing.supervisor_name || "Rohan Singh").trim();
  const signatureNote = String(req.body?.signatureNote || "Signed off via Audit Flow").trim();
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE safety_logs
    SET supervisor_name = ?, signature_note = ?, signed_off_at = ?, status = 'Compliant', updated_at = ?
    WHERE id = ?
  `).run(supervisorName, signatureNote, now, now, id);

  recordAuditEvent(db, {
    logId: id,
    eventType: "signed_off",
    actor: supervisorName,
    details: { signatureNote },
  });

  const updated = db.prepare("SELECT * FROM safety_logs WHERE id = ?").get(id);
  res.json({ log: serializeLog(updated) });
});

router.delete("/:id", (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const existing = db.prepare("SELECT id FROM safety_logs WHERE id = ?").get(id);
  if (!existing) {
    return res.status(404).json({ error: "Safety log not found" });
  }
  db.prepare("DELETE FROM safety_logs WHERE id = ?").run(id);
  recordAuditEvent(db, {
    logId: null,
    eventType: "deleted",
    actor: "Rohan Singh",
    details: { deletedLogId: id },
  });
  res.json({ deleted: true, id });
});

export default router;
