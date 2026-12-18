import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { config } from "./config.js";

let dbInstance = null;

export function getDb() {
  if (dbInstance) return dbInstance;

  fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });
  const db = new DatabaseSync(config.dbPath);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");

  migrate(db);
  seedIfEmpty(db);

  dbInstance = db;
  return dbInstance;
}

function migrate(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS sites (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      label TEXT NOT NULL,
      zone TEXT NOT NULL,
      default_shift TEXT NOT NULL,
      default_headcount INTEGER NOT NULL DEFAULT 0,
      sample_note TEXT NOT NULL,
      sample_hazard TEXT NOT NULL,
      sample_severity TEXT NOT NULL,
      sample_action TEXT NOT NULL,
      lat REAL,
      lng REAL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS safety_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client_id TEXT UNIQUE,
      site_id TEXT,
      site TEXT NOT NULL,
      zone TEXT NOT NULL,
      shift TEXT NOT NULL,
      headcount INTEGER NOT NULL DEFAULT 0,
      hazard TEXT NOT NULL,
      severity TEXT NOT NULL,
      score INTEGER NOT NULL DEFAULT 70,
      action TEXT,
      note TEXT NOT NULL,
      gps_lat REAL,
      gps_lng REAL,
      gps_accuracy INTEGER,
      photo_url TEXT,
      audio_url TEXT,
      ppe_results_json TEXT,
      status TEXT NOT NULL DEFAULT 'Action required',
      supervisor_name TEXT,
      signature_note TEXT,
      signed_off_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      log_id INTEGER,
      site TEXT NOT NULL,
      zone TEXT,
      severity TEXT NOT NULL,
      message TEXT NOT NULL,
      channel TEXT NOT NULL DEFAULT 'in-app',
      acknowledged INTEGER NOT NULL DEFAULT 0,
      acknowledged_by TEXT,
      acknowledged_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (log_id) REFERENCES safety_logs(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS audit_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      log_id INTEGER,
      event_type TEXT NOT NULL,
      actor TEXT NOT NULL DEFAULT 'system',
      details_json TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (log_id) REFERENCES safety_logs(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_logs_created_at ON safety_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_logs_severity ON safety_logs(severity);
    CREATE INDEX IF NOT EXISTS idx_logs_status ON safety_logs(status);
    CREATE INDEX IF NOT EXISTS idx_alerts_ack ON alerts(acknowledged, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_events_log ON audit_events(log_id, created_at DESC);
  `);
}

function seedIfEmpty(db) {
  const siteCount = db.prepare("SELECT COUNT(*) AS count FROM sites").get().count;
  if (siteCount === 0) {
    const insertSite = db.prepare(`
      INSERT INTO sites (
        id, name, label, zone, default_shift, default_headcount,
        sample_note, sample_hazard, sample_severity, sample_action, lat, lng
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const seedSites = [
      [
        "quarry",
        "Jamshedpur Quarry",
        "Jamshedpur Quarry - Zone 2",
        "Zone 2",
        "Morning shift",
        26,
        "Helmet missing near the drilling area. Twenty-six people present. Supervisor arranged replacement helmets and stopped drilling until cleared.",
        "Missing helmet",
        "High",
        "Drilling stopped and replacement helmets issued",
        22.8046,
        86.2029,
      ],
      [
        "metro",
        "Delhi Metro Tunnel",
        "Delhi Metro Tunnel - Segment C",
        "Segment C",
        "Night shift",
        16,
        "Water accumulation near the south access ladder. Sixteen workers present. Barricades placed and pumping started.",
        "Water accumulation",
        "Critical",
        "Barricades placed and pumping started",
        28.6139,
        77.209,
      ],
      [
        "factory",
        "Pune Fabrication Plant",
        "Pune Fabrication Plant - Bay 4",
        "Bay 4",
        "Afternoon shift",
        11,
        "Safety harness is missing during elevated maintenance. Eleven workers present. Elevated work stopped and harnesses distributed.",
        "Missing harness",
        "High",
        "Elevated work stopped and harnesses distributed",
        18.5204,
        73.8567,
      ],
    ];

    for (const row of seedSites) {
      insertSite.run(...row);
    }
  }

  const logCount = db.prepare("SELECT COUNT(*) AS count FROM safety_logs").get().count;
  if (logCount === 0) {
    const now = Date.now();
    const insertLog = db.prepare(`
      INSERT INTO safety_logs (
        client_id, site_id, site, zone, shift, headcount, hazard, severity,
        score, action, note, gps_lat, gps_lng, gps_accuracy, status,
        supervisor_name, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const seedLogs = [
      [
        "seed-1",
        "quarry",
        "Jamshedpur Quarry - Zone 2",
        "Zone 2",
        "Morning shift",
        26,
        "Missing helmet",
        "High",
        68,
        "Drilling stopped and replacement helmets issued",
        "Helmet missing near the drilling area. Twenty-six people present. Supervisor arranged replacement helmets and stopped drilling until cleared.",
        22.8046,
        86.2029,
        12,
        "Action required",
        "Rohan Singh",
        new Date(now - 25 * 60 * 1000).toISOString(),
        new Date(now - 25 * 60 * 1000).toISOString(),
      ],
      [
        "seed-2",
        "factory",
        "Pune Fabrication Plant - Bay 4",
        "Bay 4",
        "Afternoon shift",
        18,
        "Guard rail loose",
        "Medium",
        82,
        "Perimeter restricted and maintenance notified",
        "Loose guard rail noticed on the Bay 4 mezzanine walkway during inspection.",
        18.5204,
        73.8567,
        9,
        "Monitored",
        "Rohan Singh",
        new Date(now - 65 * 60 * 1000).toISOString(),
        new Date(now - 65 * 60 * 1000).toISOString(),
      ],
      [
        "seed-3",
        "metro",
        "Delhi Metro Tunnel - Segment C",
        "Segment C",
        "Night shift",
        16,
        "No hazard detected",
        "Clear",
        96,
        "Routine monitoring continued",
        "Segment C access shaft inspected. Lighting, signage, and PPE checks clear.",
        28.6139,
        77.209,
        15,
        "Compliant",
        "Rohan Singh",
        new Date(now - 110 * 60 * 1000).toISOString(),
        new Date(now - 110 * 60 * 1000).toISOString(),
      ],
    ];

    for (const row of seedLogs) {
      insertLog.run(...row);
    }

    db.prepare(`
      INSERT INTO alerts (log_id, site, zone, severity, message, channel, created_at)
      VALUES (1, 'Jamshedpur Quarry - Zone 2', 'Zone 2', 'High', 'Missing helmet reported near drilling area', 'in-app', ?)
    `).run(new Date(now - 25 * 60 * 1000).toISOString());

    db.prepare(`
      INSERT INTO audit_events (log_id, event_type, actor, details_json, created_at)
      VALUES (1, 'created', 'Rohan Singh', ?, ?)
    `).run(JSON.stringify({ source: "seed" }), new Date(now - 25 * 60 * 1000).toISOString());
  }
}

export function recordAuditEvent(db, { logId = null, eventType, actor = "Rohan Singh", details = {} }) {
  db.prepare(`
    INSERT INTO audit_events (log_id, event_type, actor, details_json, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(logId, eventType, actor, JSON.stringify(details), new Date().toISOString());
}

export function closeDb() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}
