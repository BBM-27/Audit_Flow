import { Router } from "express";
import { getDb } from "../db.js";
import { createLogRecord } from "./logs.js";

const router = Router();

router.post("/", (req, res) => {
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  if (!items.length) {
    return res.json({ synced: [], skipped: [], failed: [], summary: { total: 0, synced: 0, skipped: 0, failed: 0 } });
  }

  const db = getDb();
  const synced = [];
  const skipped = [];
  const failed = [];

  for (const item of items) {
    try {
      const clientId = item.clientId || (item.id ? String(item.id) : null);
      const { record, duplicate } = createLogRecord(db, { ...item, clientId }, "sync");
      if (duplicate) {
        skipped.push({ clientId, serverId: record.id });
      } else {
        synced.push({ clientId, serverId: record.id, log: record });
      }
    } catch (err) {
      failed.push({
        clientId: item.clientId || item.id || null,
        error: err.message || "Failed to sync item",
      });
    }
  }

  res.json({
    synced,
    skipped,
    failed,
    summary: {
      total: items.length,
      synced: synced.length,
      skipped: skipped.length,
      failed: failed.length,
    },
  });
});

export default router;
