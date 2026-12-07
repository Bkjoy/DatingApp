const TOKEN_KEY = "campusspark_token";
const OWNER_TOKEN_KEY = "spark_owner_token";

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || "";
}

export function setToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export function getOwnerToken() {
  return localStorage.getItem(OWNER_TOKEN_KEY) || "";
}

export function setOwnerToken(token) {
  if (token) {
    localStorage.setItem(OWNER_TOKEN_KEY, token);
  } else {
    localStorage.removeItem(OWNER_TOKEN_KEY);
  }
}

async function rawRequest(path, options = {}, token = "") {
  const headers = { ...(options.headers || {}) };
  if (!(options.body instanceof FormData) && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || "Something went wrong. Please try again.");
  }
  return data;
}

function apiRequest(path, options = {}) {
  return rawRequest(path, options, getToken());
}

function ownerRequest(path, options = {}) {
  return rawRequest(path, options, getOwnerToken() || getToken());
}

export const api = {
  getConfig: () => apiRequest("/api/config"),

  register: (email, password, name = "") =>
    apiRequest("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, password, name }),
    }),

  login: (email, password) =>
    apiRequest("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),

  changePassword: (current_password, new_password) =>
    apiRequest("/api/auth/change-password", {
      method: "POST",
      body: JSON.stringify({ current_password, new_password }),
    }),

  requestOtp: (email) =>
    apiRequest("/api/auth/request-otp", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),

  verifyOtp: (email, code) =>
    apiRequest("/api/auth/verify-otp", {
      method: "POST",
      body: JSON.stringify({ email, code }),
    }),

  getMe: () => apiRequest("/api/auth/me"),

  logout: () => apiRequest("/api/auth/logout", { method: "POST" }),

  updateProfile: (payload) =>
    apiRequest("/api/profiles/me", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  getQuestionnaire: () => apiRequest("/api/questionnaire"),

  saveQuestionnaire: (answers) =>
    apiRequest("/api/profiles/me/questionnaire", {
      method: "PUT",
      body: JSON.stringify({ answers }),
    }),

  getSuggestions: () => apiRequest("/api/suggestions"),

  uploadPhoto: (file) => {
    const form = new FormData();
    form.append("file", file);
    return apiRequest("/api/profiles/me/photo", {
      method: "POST",
      body: form,
    });
  },

  discover: (location = "", minAge = "", maxAge = "", search = "") => {
    const params = new URLSearchParams();
    if (location && location !== "all") params.set("location", location);
    if (minAge) params.set("min_age", String(minAge));
    if (maxAge) params.set("max_age", String(maxAge));
    if (search.trim()) params.set("search", search.trim());
    const qs = params.toString();
    return apiRequest(`/api/discover${qs ? `?${qs}` : ""}`);
  },

  swipe: (target_id, direction) =>
    apiRequest("/api/swipe", {
      method: "POST",
      body: JSON.stringify({ target_id, direction }),
    }),

  resetPasses: () => apiRequest("/api/discover/reset", { method: "POST" }),

  getNotifications: () => apiRequest("/api/notifications"),

  markNotificationsRead: (notificationId = null) => {
    const qs = notificationId ? `?notification_id=${notificationId}` : "";
    return apiRequest(`/api/notifications/read${qs}`, { method: "POST" });
  },

  getLikesReceived: () => apiRequest("/api/likes/received"),

  getChatRequests: (search = "") => {
    const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : "";
    return apiRequest(`/api/chat-requests${qs}`);
  },

  sendChatRequest: (receiver_id, intro_message = "") =>
    apiRequest("/api/chat-requests", {
      method: "POST",
      body: JSON.stringify({ receiver_id, intro_message }),
    }),

  respondChatRequest: (requestId, action) =>
    apiRequest(`/api/chat-requests/${requestId}/respond`, {
      method: "POST",
      body: JSON.stringify({ action }),
    }),

  cancelChatRequest: (requestId) =>
    apiRequest(`/api/chat-requests/${requestId}`, { method: "DELETE" }),

  listMatches: () => apiRequest("/api/matches"),

  unmatch: (matchId) => apiRequest(`/api/matches/${matchId}`, { method: "DELETE" }),

  blockUser: (userId) => apiRequest(`/api/blocks/${userId}`, { method: "POST" }),

  getMessages: (matchId) => apiRequest(`/api/matches/${matchId}/messages`),

  sendMessage: (matchId, body) =>
    apiRequest(`/api/matches/${matchId}/messages`, {
      method: "POST",
      body: JSON.stringify({ body }),
    }),

  createReport: (payload) =>
    apiRequest("/api/reports", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Dedicated Owner Auth & Full Control Center APIs
  ownerStatus: () => rawRequest("/api/owner/status"),

  ownerSetup: (password) =>
    rawRequest("/api/owner/setup", {
      method: "POST",
      body: JSON.stringify({ password }),
    }),

  ownerLogin: (password) =>
    rawRequest("/api/owner/login", {
      method: "POST",
      body: JSON.stringify({ password }),
    }),

  ownerMe: () => ownerRequest("/api/owner/me"),

  ownerLogout: () => ownerRequest("/api/owner/logout", { method: "POST" }),

  ownerChangePassword: (current_password, new_password) =>
    ownerRequest("/api/owner/change-password", {
      method: "POST",
      body: JSON.stringify({ current_password, new_password }),
    }),

  adminOverview: () => ownerRequest("/api/admin/overview"),

  adminCreateUser: (payload) =>
    ownerRequest("/api/admin/users", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  adminUpdateUser: (userId, payload) =>
    ownerRequest(`/api/admin/users/${userId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  adminUploadUserPhoto: (userId, file) => {
    const form = new FormData();
    form.append("file", file);
    return ownerRequest(`/api/admin/users/${userId}/photo`, {
      method: "POST",
      body: form,
    });
  },

  adminRemoveUserPhoto: (userId) =>
    ownerRequest(`/api/admin/users/${userId}/photo`, { method: "DELETE" }),

  adminDeleteUser: (userId) =>
    ownerRequest(`/api/admin/users/${userId}`, { method: "DELETE" }),

  suspendUser: (userId) => ownerRequest(`/api/admin/users/${userId}/suspend`, { method: "POST" }),

  unsuspendUser: (userId) => ownerRequest(`/api/admin/users/${userId}/unsuspend`, { method: "POST" }),

  adminInspectMatchMessages: (matchId) => ownerRequest(`/api/admin/matches/${matchId}/messages`),

  adminDeleteMessage: (messageId) => ownerRequest(`/api/admin/messages/${messageId}`, { method: "DELETE" }),

  adminDeleteMatch: (matchId) => ownerRequest(`/api/admin/matches/${matchId}`, { method: "DELETE" }),

  resolveReport: (reportId, action, resolution_note = "") =>
    ownerRequest(`/api/admin/reports/${reportId}/resolve`, {
      method: "POST",
      body: JSON.stringify({ action, resolution_note }),
    }),

  adminDeleteReport: (reportId) => ownerRequest(`/api/admin/reports/${reportId}`, { method: "DELETE" }),

  adminUpdateSettings: (payload) =>
    ownerRequest("/api/admin/settings", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  adminCompatibility: () => ownerRequest("/api/admin/compatibility"),
};

export function createChatSocket(matchId, onMessage, onStatus) {
  const token = getToken();
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  const wsUrl = `${proto}//${window.location.host}/ws/chat/${matchId}?token=${encodeURIComponent(token)}`;
  const ws = new WebSocket(wsUrl);
  let heartbeat = null;

  ws.onopen = () => {
    onStatus?.("connected");
    heartbeat = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send("ping");
      }
    }, 25000);
  };
  ws.onclose = () => {
    if (heartbeat) clearInterval(heartbeat);
    onStatus?.("closed");
  };
  ws.onerror = () => onStatus?.("error");
  ws.onmessage = (event) => {
    try {
      const payload = JSON.parse(event.data);
      if (payload.type === "message" && payload.message) {
        onMessage?.(payload.message, payload);
      }
    } catch {
      // ignore malformed frames
    }
  };
  return ws;
}

export function createNotificationSocket(onNotification) {
  const token = getToken();
  if (!token) return null;
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  const wsUrl = `${proto}//${window.location.host}/ws/notifications?token=${encodeURIComponent(token)}`;
  const ws = new WebSocket(wsUrl);
  let heartbeat = null;

  ws.onopen = () => {
    heartbeat = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send("ping");
      }
    }, 25000);
  };
  ws.onclose = () => {
    if (heartbeat) clearInterval(heartbeat);
  };
  ws.onmessage = (event) => {
    try {
      const payload = JSON.parse(event.data);
      if (payload.type === "notification" && payload.notification) {
        onNotification?.(payload.notification);
      }
    } catch {
      // ignore malformed frames
    }
  };
  return ws;
}
