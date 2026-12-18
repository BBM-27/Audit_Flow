import { useEffect, useRef, useState } from "react";
import { jsPDF } from "jspdf";
import { api } from "./api.js";
import {
  Activity,
  Archive,
  Bell,
  Camera,
  Check,
  ChevronDown,
  CircleAlert,
  Cloud,
  Download,
  MapPin,
  Mic,
  MicOff,
  Radio,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
  UserRound,
  WifiOff,
  X,
} from "lucide-react";

const DEMO_SCENARIOS = {
  quarry: {
    label: "Jamshedpur Quarry - Zone 2",
    shift: "Morning shift",
    note: "Helmet missing near the drilling area. Twenty-six people present. Supervisor arranged replacement helmets and stopped drilling until cleared.",
    zone: "Zone 2",
    headcount: 26,
    hazard: "Missing helmet",
    severity: "High",
    action: "Drilling stopped and replacement helmets issued",
  },
  metro: {
    label: "Delhi Metro Tunnel - Segment C",
    shift: "Night shift",
    note: "Water accumulation near the south access ladder. Sixteen workers present. Barricades placed and pumping started.",
    zone: "Segment C",
    headcount: 16,
    hazard: "Water accumulation",
    severity: "Critical",
    action: "Barricades placed and pumping started",
  },
  factory: {
    label: "Pune Fabrication Plant - Bay 4",
    shift: "Afternoon shift",
    note: "Safety harness is missing during elevated maintenance. Eleven workers present. Elevated work stopped and harnesses distributed.",
    zone: "Bay 4",
    headcount: 11,
    hazard: "Missing harness",
    severity: "High",
    action: "Elevated work stopped and harnesses distributed",
  },
};

function formatDate(date) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

function formatTime(date) {
  return new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export default function App() {
  const [activeView, setActiveView] = useState("Live Field Log");
  const [scenarioKey, setScenarioKey] = useState("quarry");
  const [scenario, setScenario] = useState(DEMO_SCENARIOS.quarry);
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState(null);
  const [gps, setGps] = useState(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [queue, setQueue] = useState(() => {
    try {
      const saved = localStorage.getItem("auditflow-offline-queue")
        ?? localStorage.getItem("sahilog-offline-queue")
        ?? "[]";
      return JSON.parse(saved);
    } catch {
      return [];
    }
  });
  const [logs, setLogs] = useState(() => [
    {
      id: 1,
      site: "Jamshedpur Quarry",
      zone: "Zone 2",
      hazard: "Missing helmet",
      severity: "High",
      score: 68,
      time: "09:42",
      status: "Action required",
    },
    {
      id: 2,
      site: "Pune Fabrication",
      zone: "Bay 4",
      hazard: "Guard rail loose",
      severity: "Medium",
      score: 82,
      time: "09:18",
      status: "Monitored",
    },
    {
      id: 3,
      site: "Delhi Metro",
      zone: "Segment C",
      hazard: "No hazard detected",
      severity: "Clear",
      score: 96,
      time: "08:55",
      status: "Compliant",
    },
  ]);
  const [toast, setToast] = useState("");
  const [isSampleMode, setIsSampleMode] = useState(false);
  const [dashboard, setDashboard] = useState(null);
  const [backendOnline, setBackendOnline] = useState(false);
  const [photoUrl, setPhotoUrl] = useState(null);
  const [ppeDetections, setPpeDetections] = useState(null);
  const mediaRecorder = useRef(null);
  const chunks = useRef([]);
  const cameraInput = useRef(null);
  const uploadInput = useRef(null);

  async function refreshBackend() {
    try {
      const [logsRes, summaryRes] = await Promise.all([
        api.getLogs({ limit: 50 }),
        api.getDashboardSummary(),
      ]);
      setBackendOnline(true);
      if (Array.isArray(logsRes?.logs) && logsRes.logs.length) {
        setLogs(
          logsRes.logs.map((l) => ({
            ...l,
            time: formatTime(l.createdAt ? new Date(l.createdAt) : new Date()),
          })),
        );
      }
      if (summaryRes) setDashboard(summaryRes);
    } catch {
      setBackendOnline(false);
    }
  }

  useEffect(() => {
    refreshBackend();
  }, []);

  useEffect(() => {
    localStorage.setItem("auditflow-offline-queue", JSON.stringify(queue));
  }, [queue]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 2600);
    return () => clearTimeout(timer);
  }, [toast]);

  function selectScenario(key) {
    setScenarioKey(key);
    setScenario(DEMO_SCENARIOS[key]);
    setNote("");
    setPhoto(null);
    setPhotoUrl(null);
    setPpeDetections(null);
  }

  function fetchGps() {
    setGpsLoading(true);
    if (!navigator.geolocation) {
      setGps({ lat: 22.8046, lng: 86.2029, accuracy: 12 });
      setGpsLoading(false);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) =>
        setGps({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: Math.round(position.coords.accuracy),
        }),
      () => setGps({ lat: 22.8046, lng: 86.2029, accuracy: 12 }),
      { enableHighAccuracy: true, timeout: 5000 },
    );
    setTimeout(() => setGpsLoading(false), 700);
  }

  async function toggleRecording() {
    if (recording) {
      mediaRecorder.current?.stop();
      setRecording(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setToast("Microphone not available - use a demo sample");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunks.current = [];
      recorder.ondataavailable = (event) => chunks.current.push(event.data);
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        setNote("Voice note captured. Hindi/Hinglish transcription ready for structured review.");
      };
      recorder.start();
      mediaRecorder.current = recorder;
      setRecording(true);
    } catch {
      setToast("Microphone permission denied");
    }
  }

  function loadSample() {
    setIsSampleMode(true);
    setNote(scenario.note);
    setToast("Hindi/Hinglish sample loaded");
  }

  function handlePhoto(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result;
      setPhoto(dataUrl);
      try {
        const res = await api.uploadPhoto(dataUrl, scenarioKey);
        if (res?.file?.url) setPhotoUrl(res.file.url);
        if (res?.ppe?.detections) setPpeDetections(res.ppe.detections);
        setToast("Snapshot uploaded and inspected");
      } catch {
        setPhotoUrl(null);
      }
    };
    reader.readAsDataURL(file);
  }

  async function submitLog() {
    const text = note.trim();
    if (!text) {
      setToast("Add a voice note or load a demo sample");
      return;
    }
    const clientId = `log-${Date.now()}`;
    const payload = {
      clientId,
      siteId: scenarioKey,
      site: scenario.label,
      shift: scenario.shift,
      zone: scenario.zone,
      headcount: scenario.headcount,
      hazard: scenario.hazard,
      severity: scenario.severity,
      action: scenario.action,
      note: text,
      gps,
      photoUrl,
      photo: photoUrl ? null : photo,
      ppeResults: ppeDetections,
      createdAt: new Date().toISOString(),
    };

    try {
      const res = await api.createLog(payload);
      const saved = res.log;
      setBackendOnline(true);
      setLogs((items) => [
        {
          ...saved,
          time: formatTime(saved.createdAt ? new Date(saved.createdAt) : new Date()),
        },
        ...items.filter((i) => i.id !== saved.id),
      ]);
      refreshBackend();
      setToast("Log saved to database");
      setNote("");
      setPhoto(null);
      setPhotoUrl(null);
      setPpeDetections(null);
    } catch {
      setBackendOnline(false);
      const item = {
        id: Date.now(),
        clientId,
        createdAt: payload.createdAt,
        siteId: scenarioKey,
        site: scenario.label,
        shift: scenario.shift,
        zone: scenario.zone,
        headcount: scenario.headcount,
        hazard: scenario.hazard,
        severity: scenario.severity,
        action: scenario.action,
        note: text,
        gps,
        photo,
        status: "Queued Offline",
      };
      setQueue((items) => [item, ...items]);
      setLogs((items) => [
        {
          id: item.id,
          site: scenario.label,
          zone: scenario.zone,
          hazard: scenario.hazard,
          severity: scenario.severity,
          score: scenario.severity === "Critical" ? 42 : 68,
          time: formatTime(new Date()),
          status: "Action required",
        },
        ...items,
      ]);
      setToast("Saved offline - queued for sync");
    }
  }

  async function syncQueue() {
    if (!queue.length) {
      await refreshBackend();
      setToast(backendOnline ? "All records synced with server" : "No offline records to sync");
      return;
    }
    try {
      const res = await api.syncQueue(queue);
      setBackendOnline(true);
      const failedIds = new Set((res.failed || []).map((f) => f.clientId));
      setQueue((items) => items.filter((item) => failedIds.has(item.clientId || String(item.id))));
      await refreshBackend();
      const count = (res.summary?.synced || 0) + (res.summary?.skipped || 0);
      setToast(`Synced ${count} offline record${count === 1 ? "" : "s"}`);
    } catch {
      setBackendOnline(false);
      setToast("Backend unreachable - records remain queued");
    }
  }

  async function triggerAlert() {
    try {
      await api.triggerAlert({
        site: scenario.label,
        zone: scenario.zone,
        severity: scenario.severity,
        message: `${scenario.hazard} escalated from Risk Dashboard`,
      });
      setToast("Alert recorded and sent to site owner");
    } catch {
      setToast("Alert queued locally");
    }
  }

  function downloadPdf(log = queue[0]) {
    const doc = new jsPDF();
    doc.setFillColor(18, 38, 35);
    doc.rect(0, 0, 210, 34, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(19);
    doc.text("Audit Flow Certified Safety Audit", 14, 21);
    doc.setTextColor(30, 39, 36);
    doc.setFontSize(11);
    doc.setFont("helvetica", "normal");
    doc.text(`Site: ${log?.site || scenario.label}`, 14, 46);
    doc.text(`Zone: ${log?.zone || scenario.zone}`, 14, 54);
    doc.text(`Shift: ${log?.shift || scenario.shift}`, 14, 62);
    doc.text(`Date: ${formatDate(new Date())}  ${formatTime(new Date())}`, 14, 70);
    doc.text(`Hazard: ${log?.hazard || scenario.hazard}`, 14, 82);
    doc.text(`Severity: ${log?.severity || scenario.severity}`, 14, 90);
    doc.text(`Headcount: ${log?.headcount || scenario.headcount}`, 14, 98);
    doc.text(`Action: ${log?.action || scenario.action}`, 14, 106);
    doc.setDrawColor(205, 210, 206);
    doc.line(14, 116, 196, 116);
    doc.setFont("helvetica", "bold");
    doc.text("Supervisor sign-off", 14, 130);
    doc.setFont("helvetica", "normal");
    doc.text("Name: __________________________________", 14, 143);
    doc.text("Signature: ______________________________", 14, 151);
    doc.save(`Audit-Flow-Audit-${formatDate(new Date()).replaceAll(" ", "-")}.pdf`);
    setToast("Certified audit PDF generated");
  }

  useEffect(() => {
    fetchGps();
  }, []);

  const nav = [
    ["Live Field Log", Radio],
    ["Risk Dashboard", Activity],
    ["Audit Vault", Archive],
  ];

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><ShieldCheck size={20} /></div>
          <div>
            <strong>Audit Flow</strong>
            <span>AI SAFETY COPILOT</span>
          </div>
        </div>
        <nav>
          {nav.map(([label, Icon]) => (
            <button
              key={label}
              className={activeView === label ? "nav-item active" : "nav-item"}
              onClick={() => setActiveView(label)}
            >
              <Icon size={17} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="system-status"><span /> Systems operational</div>
          <div className="profile">
            <div className="avatar">RS</div>
            <div><strong>Rohan Singh</strong><span>Field Supervisor</span></div>
            <ChevronDown size={15} />
          </div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div>
            <p>FIELD OPERATIONS</p>
            <h1>{activeView}</h1>
          </div>
          <div className="top-actions">
            <button className="icon-button" aria-label="Search"><Search size={18} /></button>
            <button className="icon-button bell" aria-label="Notifications"><Bell size={18} /><span /></button>
            <button className="sync-button" onClick={syncQueue}>
              {queue.length ? <Cloud size={16} /> : <Check size={16} />}
              {queue.length ? `${queue.length} queued` : "All synced"}
            </button>
          </div>
        </header>

        {activeView === "Live Field Log" && (
          <div className="field-layout">
            <section className="checkin-card">
              <div className="checkin-head">
                <div>
                  <span className="eyebrow">ONE-TAP CHECK-IN</span>
                  <h2>Start a safety log</h2>
                </div>
                <div className={`live-badge ${recording ? "recording" : ""}`}>
                  <span /> {recording ? "Recording" : "Live"}
                </div>
              </div>

              <div className="form-grid">
                <label>
                  <span>Worksite</span>
                  <select value={scenarioKey} onChange={(event) => selectScenario(event.target.value)}>
                    <option value="quarry">Jamshedpur Quarry - Zone 2</option>
                    <option value="metro">Delhi Metro - Segment C</option>
                    <option value="factory">Pune Fabrication - Bay 4</option>
                  </select>
                </label>
                <label>
                  <span>Shift</span>
                  <select value={scenario.shift} onChange={() => {}}>
                    <option>{scenario.shift}</option>
                  </select>
                </label>
              </div>

              <div className="location-row">
                <div className="location-icon"><MapPin size={17} /></div>
                <div>
                  <strong>{gpsLoading ? "Fetching location..." : gps ? "Location captured" : "Location unavailable"}</strong>
                  <span>{gps ? `${gps.lat.toFixed(5)}, ${gps.lng.toFixed(5)} · ±${gps.accuracy}m` : "Tap to retry"}</span>
                </div>
                <button onClick={fetchGps}><Radio size={14} /> Refresh</button>
              </div>

              <div className="workflow-grid">
                <div className="voice-panel">
                  <div className="panel-label"><span><Mic size={15} /> Vernacular voice note</span><small>Hindi / Hinglish</small></div>
                  <button className={recording ? "record-button active" : "record-button"} onMouseDown={toggleRecording} onMouseUp={recording ? toggleRecording : undefined}>
                    {recording ? <MicOff size={28} /> : <Mic size={28} />}
                    <strong>{recording ? "Release to stop" : "Hold to record"}</strong>
                  </button>
                  <div className="samples">
                    <button onClick={loadSample}>Quarry sample</button>
                    <button onClick={() => { selectScenario("metro"); setTimeout(loadSample, 0); }}>Tunnel sample</button>
                    <button onClick={() => { selectScenario("factory"); setTimeout(loadSample, 0); }}>Factory sample</button>
                  </div>
                  {note && <textarea value={note} onChange={(event) => setNote(event.target.value)} />}
                </div>

                <div className="camera-panel">
                  <div className="panel-label"><span><Camera size={15} /> Worksite snapshot</span><small>PPE inspector</small></div>
                  <div className={photo ? "photo-preview filled" : "photo-preview"} onClick={() => cameraInput.current?.click()}>
                    {photo ? (
                      <>
                        <img src={photo} alt="Worksite snapshot" />
                        <div className="ppe-box helmet"><span>Helmet missing</span></div>
                        <div className="ppe-box vest"><span>Vest detected</span></div>
                      </>
                    ) : (
                      <div className="camera-empty">
                        <Camera size={28} />
                        <strong>Capture worksite</strong>
                        <span>Camera or upload photo</span>
                      </div>
                    )}
                  </div>
                  <div className="camera-actions">
                    <button onClick={() => cameraInput.current?.click()}><Camera size={15} /> Capture</button>
                    <button onClick={() => uploadInput.current?.click()}><Upload size={15} /> Upload</button>
                  </div>
                  <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={(event) => handlePhoto(event.target.files[0])} />
                  <input ref={uploadInput} type="file" accept="image/*" hidden onChange={(event) => handlePhoto(event.target.files[0])} />
                </div>
              </div>

              <div className="structured-strip">
                <div><Sparkles size={16} /><span>AI extraction</span></div>
                <dl>
                  <div><dt>Zone</dt><dd>{scenario.zone}</dd></div>
                  <div><dt>Headcount</dt><dd>{scenario.headcount}</dd></div>
                  <div><dt>Hazard</dt><dd>{scenario.hazard}</dd></div>
                  <div><dt>Severity</dt><dd className={scenario.severity === "Critical" ? "critical" : "high"}>{scenario.severity}</dd></div>
                </dl>
              </div>

              <div className="submit-row">
                <div className={queue.length ? "offline-status queued" : "offline-status"}>
                  {backendOnline ? <Cloud size={16} /> : <WifiOff size={16} />}
                  {backendOnline ? "API connected · SQLite ready" : "Offline · Queue will auto-sync"}
                </div>
                <button className="submit-button" onClick={submitLog}>
                  Submit compliance log <Check size={17} />
                </button>
              </div>
            </section>

            <aside className="right-column">
              <section className="score-card">
                <div className="panel-heading"><div><span>SAFETY SCORE</span><strong>Current site</strong></div><Activity size={18} /></div>
                <div className="score-ring" style={{ "--score": scenario.severity === "Critical" ? "42%" : "68%" }}>
                  <div><strong>{scenario.severity === "Critical" ? "42" : "68"}</strong><span>/100</span></div>
                </div>
                <div className="score-status"><CircleAlert size={15} /><span>{scenario.severity} risk detected</span></div>
              </section>

              <section className="feed-card">
                <div className="panel-heading"><div><span>LIVE RISK FEED</span><strong>Recent activity</strong></div><Radio size={16} /></div>
                <div className="feed-list">
                  {logs.slice(0, 4).map((log) => (
                    <button key={log.id} onClick={() => setActiveView("Risk Dashboard")}>
                      <span className={`risk-dot ${log.severity.toLowerCase()}`} />
                      <div><strong>{log.hazard}</strong><span>{log.site} · {log.zone}</span></div>
                      <time>{log.time}</time>
                    </button>
                  ))}
                </div>
              </section>
            </aside>
          </div>
        )}

        {activeView === "Risk Dashboard" && (
          <div className="dashboard-view">
            <section className="metric-grid">
              <article><span>ACTIVE SITES</span><strong>{dashboard ? dashboard.activeSites : 3}</strong><small>{backendOnline ? "Live from SQLite" : "Local demo"}</small></article>
              <article><span>OPEN HAZARDS</span><strong>{dashboard ? dashboard.openHazards : logs.filter((l) => l.severity !== "Clear").length}</strong><small className="red">{dashboard ? `${dashboard.criticalHazards} critical` : "1 critical"}</small></article>
              <article><span>COMPLIANCE AVG</span><strong>{dashboard ? `${dashboard.complianceAvg}%` : "82%"}</strong><small>{dashboard ? `${dashboard.totalLogs} total logs` : "Current session"}</small></article>
              <article><span>WORKERS ON SITE</span><strong>{dashboard ? dashboard.workersOnSite : 60}</strong><small>{dashboard ? `${dashboard.activeSites} monitored sites` : "Across active zones"}</small></article>
            </section>
            <section className="risk-table-card">
              <div className="table-toolbar">
                <div><span>LIVE MULTI-SITE FEED</span><strong>Risk register</strong></div>
                <button onClick={triggerAlert}><Bell size={15} /> Trigger alert</button>
              </div>
              <div className="risk-table">
                {logs.map((log) => (
                  <div className="risk-row" key={log.id}>
                    <span className={`status-chip ${log.status === "Compliant" ? "green" : log.severity === "Medium" ? "amber" : "red"}`}>{log.status}</span>
                    <div><strong>{log.site}</strong><span>{log.zone}</span></div>
                    <div><strong>{log.hazard}</strong><span>{log.severity} severity</span></div>
                    <div className="score-cell"><strong>{log.score}</strong><span>Safety score</span></div>
                    <button onClick={() => setActiveView("Audit Vault")}>Open audit</button>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {activeView === "Audit Vault" && (
          <div className="vault-view">
            <section className="vault-toolbar">
              <div><span>HISTORICAL AUDIT VAULT</span><strong>{queue.length + logs.length} certified records</strong></div>
              <div>
                <button onClick={() => setToast("Archive filters ready")}><Search size={15} /> Search</button>
                <button className="pdf-button" onClick={() => downloadPdf()}><Download size={15} /> Generate PDF</button>
              </div>
            </section>
            <section className="audit-grid">
              {[...(queue.length ? queue : logs.map((log) => ({ ...log, createdAt: new Date().toISOString(), shift: "Morning shift" })))].map((item, index) => (
                <article className="audit-card" key={item.id || index}>
                  <div className="audit-card-head">
                    <span className={item.status === "Compliant" ? "audit-badge green" : "audit-badge"}>{item.status || "Action required"}</span>
                    <button onClick={() => downloadPdf(item)} aria-label="Download audit"><Download size={16} /></button>
                  </div>
                  <h3>{item.site || item.label}</h3>
                  <p>{item.hazard || "Compliance inspection"}</p>
                  <dl>
                    <div><dt>Zone</dt><dd>{item.zone || "Not specified"}</dd></div>
                    <div><dt>Shift</dt><dd>{item.shift || "Morning shift"}</dd></div>
                    <div><dt>Date</dt><dd>{formatDate(item.createdAt ? new Date(item.createdAt) : new Date())}</dd></div>
                  </dl>
                  <div className="audit-sign"><UserRound size={15} /><span>Supervisor sign-off ready</span></div>
                </article>
              ))}
            </section>
          </div>
        )}
      </main>

      {toast && (
        <div className="toast">
          <Check size={16} />
          <span>{toast}</span>
          <button onClick={() => setToast("")}><X size={14} /></button>
        </div>
      )}
    </div>
  );
}
