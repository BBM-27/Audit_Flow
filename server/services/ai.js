const NUMBER_WORDS = {
  one: 1, ek: 1,
  two: 2, do: 2,
  three: 3, teen: 3,
  four: 4, char: 4, chaar: 4,
  five: 5, panch: 5, paanch: 5,
  six: 6, chhah: 6, che: 6,
  seven: 7, saat: 7,
  eight: 8, aath: 8,
  nine: 9, nau: 9,
  ten: 10, das: 10,
  eleven: 11, gyarah: 11,
  twelve: 12, barah: 12,
  sixteen: 16, solah: 16,
  twenty: 20, bees: 20,
  "twenty-six": 26,
  "twenty six": 26,
  chhabbis: 26,
  thirty: 30, tees: 30,
};

const HAZARD_RULES = [
  {
    keywords: ["water", "paani", "pani", "flood", "leak", "seepage", "drain", "pumping"],
    hazard: "Water accumulation",
    severity: "Critical",
    action: "Barricades placed and pumping started",
  },
  {
    keywords: ["gas", "fume", "smoke", "dhua", "leakage", "toxic", "suffocation"],
    hazard: "Gas / ventilation hazard",
    severity: "Critical",
    action: "Area evacuated and ventilation blowers activated",
  },
  {
    keywords: ["fire", "aag", "spark", "short circuit", "electrical", "wire", "shock", "bijli"],
    hazard: "Electrical / fire risk",
    severity: "Critical",
    action: "Power isolated and fire watch assigned",
  },
  {
    keywords: ["harness", "belt", "fall", "elevated", "height", "scaffold", "unchai"],
    hazard: "Missing harness",
    severity: "High",
    action: "Elevated work stopped and harnesses distributed",
  },
  {
    keywords: ["helmet", "hard hat", "hardhat", "topi", "head protection"],
    hazard: "Missing helmet",
    severity: "High",
    action: "Work paused and replacement helmets issued",
  },
  {
    keywords: ["vest", "jacket", "reflect", "ppe", "boots", "gloves", "juta"],
    hazard: "Incomplete PPE",
    severity: "Medium",
    action: "High-visibility PPE issued before resuming",
  },
  {
    keywords: ["guard", "rail", "railing", "barricade", "fence", "loose", "broken"],
    hazard: "Guard rail loose",
    severity: "Medium",
    action: "Perimeter restricted and maintenance notified",
  },
  {
    keywords: ["dust", "dhool", "noise", "shor", "vibration", "debris", "malba"],
    hazard: "Environmental hazard",
    severity: "Low",
    action: "Dust suppression and housekeeping scheduled",
  },
  {
    keywords: ["clear", "safe", "no hazard", "compliant", "all good", "theek", "thik", "surakshit"],
    hazard: "No hazard detected",
    severity: "Clear",
    action: "Routine monitoring continued",
  },
];

export function calculateSafetyScore(severity, actionTaken = "") {
  const baseScores = {
    Critical: 42,
    High: 68,
    Medium: 82,
    Low: 90,
    Clear: 96,
  };
  let score = baseScores[severity] ?? 75;
  if (actionTaken && /stopped|issued|barricade|placed|isolated|evacuated|distributed/i.test(actionTaken)) {
    score = Math.min(100, score + 4);
  }
  return score;
}

export function extractHeadcount(text, fallback = null) {
  const lower = text.toLowerCase();

  const digitMatch = lower.match(/(\d{1,4})\s*(people|workers|men|staff|log|mazdoor|present|persons)/);
  if (digitMatch) return Number(digitMatch[1]);

  for (const [word, value] of Object.entries(NUMBER_WORDS).sort((a, b) => b[0].length - a[0].length)) {
    const pattern = new RegExp(`\\b${word}\\b\\s*(people|workers|men|staff|log|mazdoor|present|persons)`);
    if (pattern.test(lower)) return value;
  }

  return fallback;
}

export function extractZone(text, fallback = "Zone 1") {
  const match = text.match(/\b(zone|segment|bay|sector|shaft|block)\s+([a-z0-9-]+)\b/i);
  if (match) {
    const label = match[1][0].toUpperCase() + match[1].slice(1).toLowerCase();
    return `${label} ${match[2].toUpperCase()}`;
  }
  return fallback;
}

export function extractHazardFromNote(note, defaults = {}) {
  const text = String(note || "").trim();
  const lower = text.toLowerCase();

  let matched = null;
  for (const rule of HAZARD_RULES) {
    if (rule.keywords.some((kw) => lower.includes(kw))) {
      matched = rule;
      break;
    }
  }

  const hazard = matched?.hazard || defaults.hazard || "General safety observation";
  const severity = matched?.severity || defaults.severity || "Medium";
  const action = matched?.action || defaults.action || "Logged for supervisor follow-up";
  const zone = extractZone(text, defaults.zone || "Zone 1");
  const headcount = extractHeadcount(text, defaults.headcount ?? 12);
  const score = calculateSafetyScore(severity, action);

  return {
    zone,
    headcount,
    hazard,
    severity,
    action,
    score,
    status: severity === "Clear" ? "Compliant" : severity === "Medium" || severity === "Low" ? "Monitored" : "Action required",
    engine: "rule-based-hinglish-v1",
    confidence: matched ? 0.86 : 0.58,
  };
}

export function simulatePpeInspection(scenarioHint = "") {
  const hint = String(scenarioHint).toLowerCase();
  if (hint.includes("metro") || hint.includes("tunnel") || hint.includes("water")) {
    return {
      engine: "heuristic-ppe-demo-v1",
      simulated: true,
      summary: "Wet floor surface detected near ladder; reflective vest visible.",
      detections: [
        { label: "Water pooling", status: "alert", confidence: 0.88, box: { x: 18, y: 62, w: 60, h: 24 } },
        { label: "Vest detected", status: "ok", confidence: 0.91, box: { x: 52, y: 34, w: 22, h: 26 } },
      ],
    };
  }
  if (hint.includes("factory") || hint.includes("bay") || hint.includes("harness")) {
    return {
      engine: "heuristic-ppe-demo-v1",
      simulated: true,
      summary: "Elevated work zone detected; verify harness anchor attachment.",
      detections: [
        { label: "Harness missing", status: "alert", confidence: 0.84, box: { x: 30, y: 24, w: 28, h: 34 } },
        { label: "Helmet detected", status: "ok", confidence: 0.92, box: { x: 36, y: 12, w: 16, h: 12 } },
      ],
    };
  }
  return {
    engine: "heuristic-ppe-demo-v1",
    simulated: true,
    summary: "Helmet compliance issue flagged; high-visibility vest detected.",
    detections: [
      { label: "Helmet missing", status: "alert", confidence: 0.87, box: { x: 26, y: 14, w: 24, h: 24 } },
      { label: "Vest detected", status: "ok", confidence: 0.93, box: { x: 46, y: 42, w: 30, h: 30 } },
    ],
  };
}
