import { Router } from "express";
import { extractHazardFromNote, simulatePpeInspection } from "../services/ai.js";
import { saveDataUrlFile } from "../services/storage.js";

const router = Router();

router.post("/ai/extract", (req, res) => {
  const { note, defaults = {} } = req.body || {};
  if (!note || !String(note).trim()) {
    return res.status(400).json({ error: "Field 'note' is required" });
  }
  const extraction = extractHazardFromNote(note, defaults);
  res.json({ extraction });
});

router.post("/ai/transcribe", (req, res, next) => {
  try {
    const { audioDataUrl, fallbackHint = "" } = req.body || {};
    let audioUrl = null;
    if (audioDataUrl) {
      const saved = saveDataUrlFile(audioDataUrl, "audio");
      audioUrl = saved?.url || null;
    }
    const transcript =
      fallbackHint ||
      "Voice note captured. Hindi/Hinglish transcription ready for structured review.";

    res.json({
      engine: "demo-transcription-v1",
      simulated: true,
      audioUrl,
      transcript,
      extraction: extractHazardFromNote(transcript),
    });
  } catch (err) {
    next(err);
  }
});

router.post("/ai/ppe-inspect", (req, res) => {
  const { scenario = "", photoUrl = null } = req.body || {};
  const result = simulatePpeInspection(scenario);
  res.json({ photoUrl, ...result });
});

router.post("/uploads/photo", (req, res, next) => {
  try {
    const { dataUrl, scenario = "" } = req.body || {};
    if (!dataUrl) {
      return res.status(400).json({ error: "Field 'dataUrl' is required" });
    }
    const saved = saveDataUrlFile(dataUrl, "image");
    const ppe = simulatePpeInspection(scenario);
    res.status(201).json({ file: saved, ppe });
  } catch (err) {
    next(err);
  }
});

export default router;
