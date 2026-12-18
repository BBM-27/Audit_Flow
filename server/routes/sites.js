import { Router } from "express";
import { getDb } from "../db.js";

const router = Router();

function formatSite(row) {
  return {
    id: row.id,
    name: row.name,
    label: row.label,
    zone: row.zone,
    shift: row.default_shift,
    headcount: row.default_headcount,
    note: row.sample_note,
    hazard: row.sample_hazard,
    severity: row.sample_severity,
    action: row.sample_action,
    gps: row.lat != null && row.lng != null ? { lat: row.lat, lng: row.lng } : null,
    active: Boolean(row.active),
  };
}

router.get("/", (_req, res) => {
  const db = getDb();
  const rows = db.prepare("SELECT * FROM sites WHERE active = 1 ORDER BY name ASC").all();
  res.json({ sites: rows.map(formatSite) });
});

router.get("/:id", (req, res) => {
  const db = getDb();
  const row = db.prepare("SELECT * FROM sites WHERE id = ?").get(req.params.id);
  if (!row) {
    return res.status(404).json({ error: "Site not found" });
  }
  res.json({ site: formatSite(row) });
});

router.post("/", (req, res) => {
  const db = getDb();
  const {
    id,
    name,
    label,
    zone = "Zone 1",
    shift = "Morning shift",
    headcount = 0,
    note = "",
    hazard = "General observation",
    severity = "Low",
    action = "Routine monitoring",
    lat = null,
    lng = null,
  } = req.body || {};

  if (!id || !name) {
    return res.status(400).json({ error: "Both 'id' and 'name' are required" });
  }

  const slug = String(id).trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-");
  const existing = db.prepare("SELECT id FROM sites WHERE id = ?").get(slug);
  if (existing) {
    return res.status(409).json({ error: `Site '${slug}' already exists` });
  }

  db.prepare(`
    INSERT INTO sites (
      id, name, label, zone, default_shift, default_headcount,
      sample_note, sample_hazard, sample_severity, sample_action, lat, lng
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    slug,
    String(name).trim(),
    String(label || `${name} - ${zone}`).trim(),
    String(zone).trim(),
    String(shift).trim(),
    Number(headcount) || 0,
    String(note).trim(),
    String(hazard).trim(),
    String(severity).trim(),
    String(action).trim(),
    lat != null ? Number(lat) : null,
    lng != null ? Number(lng) : null,
  );

  const created = db.prepare("SELECT * FROM sites WHERE id = ?").get(slug);
  res.status(201).json({ site: formatSite(created) });
});

export default router;
