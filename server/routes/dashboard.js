import { Router } from "express";
import { getDb } from "../db.js";

const router = Router();

router.get("/summary", (_req, res) => {
  const db = getDb();

  const activeSites = db.prepare("SELECT COUNT(*) AS count FROM sites WHERE active = 1").get().count;
  const totalLogs = db.prepare("SELECT COUNT(*) AS count FROM safety_logs").get().count;
  const openHazards = db
    .prepare("SELECT COUNT(*) AS count FROM safety_logs WHERE severity != 'Clear' AND status NOT IN ('Compliant', 'Resolved')")
    .get().count;
  const criticalHazards = db
    .prepare("SELECT COUNT(*) AS count FROM safety_logs WHERE severity = 'Critical' AND status NOT IN ('Compliant', 'Resolved')")
    .get().count;
  const avgScoreRow = db.prepare("SELECT ROUND(AVG(score)) AS avgScore FROM safety_logs").get();
  const unackAlerts = db.prepare("SELECT COUNT(*) AS count FROM alerts WHERE acknowledged = 0").get().count;

  const headcountBySite = db
    .prepare(`
      SELECT site, MAX(headcount) AS workers
      FROM safety_logs
      GROUP BY site
    `)
    .all();
  const workersOnSite = headcountBySite.reduce((sum, row) => sum + (Number(row.workers) || 0), 0);

  const bySeverity = db
    .prepare("SELECT severity, COUNT(*) AS count FROM safety_logs GROUP BY severity")
    .all();

  const byStatus = db
    .prepare("SELECT status, COUNT(*) AS count FROM safety_logs GROUP BY status")
    .all();

  res.json({
    activeSites,
    totalLogs,
    openHazards,
    criticalHazards,
    complianceAvg: Number(avgScoreRow?.avgScore) || 0,
    workersOnSite,
    unacknowledgedAlerts: unackAlerts,
    bySeverity,
    byStatus,
  });
});

router.get("/trends", (_req, res) => {
  const db = getDb();
  const bySite = db
    .prepare(`
      SELECT
        site,
        COUNT(*) AS logCount,
        ROUND(AVG(score)) AS avgScore,
        SUM(CASE WHEN severity = 'Critical' THEN 1 ELSE 0 END) AS criticalCount,
        SUM(CASE WHEN severity = 'High' THEN 1 ELSE 0 END) AS highCount
      FROM safety_logs
      GROUP BY site
      ORDER BY avgScore ASC
    `)
    .all();

  const byDay = db
    .prepare(`
      SELECT
        substr(created_at, 1, 10) AS day,
        COUNT(*) AS logCount,
        ROUND(AVG(score)) AS avgScore
      FROM safety_logs
      GROUP BY substr(created_at, 1, 10)
      ORDER BY day DESC
      LIMIT 14
    `)
    .all();

  res.json({ bySite, byDay });
});

export default router;
