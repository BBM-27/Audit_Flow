const API_BASE = import.meta.env.VITE_API_URL || "";

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
    ...options,
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const data = await response.json();
      if (data?.error) message = data.error;
    } catch {
      // Ignore JSON parse error
    }
    throw new Error(message);
  }

  return response.json();
}

export const api = {
  health: () => request("/api/health"),
  getSites: () => request("/api/sites"),
  getLogs: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/api/logs${query ? `?${query}` : ""}`);
  },
  createLog: (payload) =>
    request("/api/logs", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  signOffLog: (id, payload = {}) =>
    request(`/api/logs/${id}/signoff`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  syncQueue: (items) =>
    request("/api/sync", {
      method: "POST",
      body: JSON.stringify({ items }),
    }),
  getDashboardSummary: () => request("/api/dashboard/summary"),
  triggerAlert: (payload) =>
    request("/api/alerts", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  extractNote: (note, defaults = {}) =>
    request("/api/ai/extract", {
      method: "POST",
      body: JSON.stringify({ note, defaults }),
    }),
  uploadPhoto: (dataUrl, scenario = "") =>
    request("/api/uploads/photo", {
      method: "POST",
      body: JSON.stringify({ dataUrl, scenario }),
    }),
  exportAuditsUrl: (format = "csv") => `${API_BASE}/api/audits/export?format=${encodeURIComponent(format)}`,
};
