
import {
  USERS,
  KIOSKS,
  REWARDS,
  TRANSACTIONS,
  WEEKLY_DATA,
  MONTHLY_DATA,
  LEADERBOARD,
  TASKS,
  KIOSK_PIN,
  DEMO_KIOSK_USER,
} from "./constants.js";

// API Configuration.
// Production (waste2goods.site, Cloudflare + Caddy): ALWAYS same-origin "/api".
// Local dev (localhost / LAN IP): keep the manual host override.
const API_HOST_STORAGE_KEY = "w2g_api_host";
const DEFAULT_API_HOST = "localhost";

function isDeployedSite() {
  try {
    const hn = (typeof window !== "undefined" && window.location
      ? window.location.hostname || ""
      : "").toLowerCase();
    return hn !== "" && hn !== "localhost" && hn !== "127.0.0.1" && hn !== "::1"
      && !hn.startsWith("192.168.") && !hn.startsWith("10.")
      && !hn.startsWith("172.16.") && !hn.startsWith("172.17.")
      && !hn.startsWith("172.18.") && !hn.startsWith("172.19.")
      && !hn.startsWith("172.2") && !hn.startsWith("172.30.")
      && !hn.startsWith("172.31.") && !hn.endsWith(".local");
  } catch {
    return false;
  }
}

export function isServerIpPanelEnabled() {
  return !isDeployedSite();
}

function parseHostAndPort(rawInput) {
  let str = (rawInput || "").trim();
  let proto = (typeof window !== "undefined" && window.location.protocol === "https:") ? "https" : "http";
  if (str.startsWith("https://")) {
    proto = "https";
    str = str.replace(/^https:\/\//i, "");
  } else if (str.startsWith("http://")) {
    proto = "http";
    str = str.replace(/^http:\/\//i, "");
  }
  const slashIdx = str.indexOf('/');
  if (slashIdx !== -1) {
    str = str.slice(0, slashIdx);
  }
  str = str.trim();

  let host = str || "localhost";
  let port = "3001";

  if (str.includes(":")) {
    const parts = str.split(":").filter(Boolean);
    host = parts[0] || "localhost";
    const lastPort = parts[parts.length - 1];
    if (lastPort && lastPort !== "5173" && lastPort !== "5174" && /^\d+$/.test(lastPort)) {
      port = lastPort;
    }
  }
  return { host, port, proto };
}

export function getApiHost() {
  try {
    const hn = (typeof window !== "undefined" && window.location ? window.location.hostname || "" : "").toLowerCase();
    const stored = localStorage.getItem(API_HOST_STORAGE_KEY);
    if (stored?.trim()) {
      const parsed = parseHostAndPort(stored).host;
      if (hn && hn !== "localhost" && hn !== "127.0.0.1" && hn !== "::1") {
        if (parsed === "localhost" || parsed === "127.0.0.1" || parsed === "::1") {
          return hn;
        }
      }
      return parsed;
    }
    if (hn && hn !== "localhost" && hn !== "127.0.0.1" && hn !== "::1") {
      return hn;
    }
    return "localhost";
  } catch {
    return "localhost";
  }
}

export function setApiHost(rawHost) {
  try {
    const { host, port } = parseHostAndPort(rawHost);
    localStorage.setItem(API_HOST_STORAGE_KEY, host);
    if (port) localStorage.setItem("w2g_api_port", port);
  } catch {
    console.warn("Failed to save API host");
  }
}

export function getApiBaseUrl() {
  // Deployed site: same-origin, ignore any stale localStorage host/port.
  if (isDeployedSite()) return "/api";
  const host = getApiHost();
  let port = "3001";
  try {
    const storedPort = localStorage.getItem("w2g_api_port");
    if (storedPort && storedPort !== "5173") port = storedPort;
  } catch { }
  return `http://${host}:${port}/api`;
}

export async function testApiConnection() {
  if (isDeployedSite()) {
    try {
      const res = await fetch("/", {
        method: "GET",
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) return { ok: true, message: "Connected to this site (same-origin /api)" };
      return { ok: false, message: `Server responded with HTTP ${res.status}` };
    } catch {
      return { ok: false, message: "Cannot reach this site — check your connection" };
    }
  }
  const host = getApiHost();
  let port = "3001";
  try {
    const storedPort = localStorage.getItem("w2g_api_port");
    if (storedPort && storedPort !== "5173") port = storedPort;
  } catch { }
  try {
    const res = await fetch(`http://${host}:${port}/`, {
      method: "GET",
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) return { ok: true, message: `Connected to http://${host}:${port}` };
    return { ok: false, message: `Server responded with HTTP ${res.status}` };
  } catch {
    return { ok: false, message: `Cannot reach http://${host}:${port} — check IP and that the backend is running` };
  }
}

// Auth Helpers
//
// Storage is deliberately layered: localStorage → sessionStorage → memory.
// In-app browsers (Messenger/Instagram/Facebook WebViews), iOS/Android private
// mode, and "block all cookies" either throw on access or return null. When
// that happened, the sign-in itself succeeded but the session disappeared on the
// very next read — so the auth guard bounced the user straight back to the
// splash/onboarding screen. To the user that reads as "I tap Sign In and it
// restarts from the beginning". A successful sign-in must at minimum survive for
// the lifetime of the tab.
const AUTH_STORAGE_KEY = (() => {
  try {
    const p = (typeof window !== "undefined" && window.location && window.location.pathname) || "";
    if (p === "/admin" || p.startsWith("/admin/")) return "w2g_auth_state_admin";
  } catch { /* ignore */ }
  return "w2g_auth_state";
})();

/** Most recent auth state for this tab. Valid even when web storage is unusable. */
let cachedAuthState = null;

function readAuthStorage(key) {
  try {
    const fromLocal = localStorage.getItem(key);
    if (fromLocal !== null) return fromLocal;
  } catch {
    // localStorage unavailable (private mode / blocked cookies) — try sessionStorage.
  }
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeAuthStorage(key, value) {
  let persisted = false;
  try {
    localStorage.setItem(key, value);
    persisted = true;
  } catch {
    // ignore — fall through to sessionStorage.
  }
  try {
    sessionStorage.setItem(key, value);
    persisted = true;
  } catch {
    // ignore — the in-memory cache still holds the session for this tab.
  }
  return persisted;
}

function removeAuthStorage(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore — storage was already unavailable.
  }
  try {
    sessionStorage.removeItem(key);
  } catch {
    // ignore — storage was already unavailable.
  }
}

export function getStoredAuth() {
  const stored = readAuthStorage(AUTH_STORAGE_KEY);
  if (stored) {
    try {
      cachedAuthState = JSON.parse(stored);
      return cachedAuthState;
    } catch {
      console.warn("Stored auth state is not valid JSON — ignoring it");
    }
  }
  // Storage was empty or unreadable: fall back to this tab's in-memory session.
  return cachedAuthState;
}

export function setStoredAuth(authState) {
  cachedAuthState = authState;
  if (!writeAuthStorage(AUTH_STORAGE_KEY, JSON.stringify(authState))) {
    console.warn(
      "Browser storage is unavailable — staying signed in for this tab only; the session will not survive a reload."
    );
  }
}

export function clearStoredAuth() {
  cachedAuthState = null;
  removeAuthStorage(AUTH_STORAGE_KEY);
}

let refreshInFlight = null;
function refreshAccessToken() {
  if (!refreshInFlight) {
    refreshInFlight = doRefreshAccessToken().finally(() => { refreshInFlight = null; });
  }
  return refreshInFlight;
}

async function doRefreshAccessToken() {
  const auth = getStoredAuth();
  if (!auth?.refreshToken) return null;
  try {
    const res = await fetch(`${getApiBaseUrl()}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: auth.refreshToken }),
    });
    if (!res.ok) { clearStoredAuth(); return null; }
    const data = await res.json().catch(() => null);
    const token = data?.token || data?.accessToken || data?.access_token;
    if (!token) return null;
    setStoredAuth({
      ...auth,
      token,
      refreshToken: data.refreshToken || data.refresh_token || auth.refreshToken,
    });
    return token;
  } catch {
    return null;
  }
}
// Generic Fetcher
// forceMockFallback = true (default for pre-login screens, kiosk) → returns mock on network error.
// forceMockFallback = false (admin use) → returns null on any error so caller can properly render DEMO badge.
// Authenticated JSON request that throws the server's error message (fetchApi returns null instead).
async function authedJson(method, endpoint, body, fallbackMessage) {
  const send = (token) =>
    fetch(`${getApiBaseUrl()}${endpoint}`, {
      method,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    });
  let response = await send(getStoredAuth()?.token);
  if (response.status === 401) {
    const newToken = await refreshAccessToken();
    if (newToken) response = await send(newToken);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || data.message || `${fallbackMessage} (HTTP ${response.status})`);
  }
  return data;
}

async function fetchApi(endpoint, options) {
  const forceMockFallback = options?.forceMockFallback === true;
  const auth = getStoredAuth();
  const headers = {
    "Content-Type": "application/json",
    ...(auth?.token ? { "Authorization": `Bearer ${auth.token}` } : {}),
    ...options?.headers,
  };

  try {
    let response = await fetch(`${getApiBaseUrl()}${endpoint}`, {
      headers,
      ...options,
    });

    // Expired access token: renew it once and retry the same request.
    if (response.status === 401 && auth?.refreshToken) {
      const newToken = await refreshAccessToken();
      if (newToken) {
        response = await fetch(`${getApiBaseUrl()}${endpoint}`, {
          ...options,
          headers: { ...headers, Authorization: `Bearer ${newToken}` },
        });
      }
    }

    if (!response.ok) {
      console.warn(`API Error: ${response.status} ${response.statusText} for ${endpoint}`);
      throw new Error(`HTTP ${response.status}`);
    }
    return await response.json();
  } catch (err) {
    console.info(`fetchApi failed for ${endpoint} (forceMockFallback=${forceMockFallback})`, err?.message || err);
    if (forceMockFallback) {
      return getMockData(endpoint);
    }
    // Admin mode: return null so caller correctly marks data as DEMO-only and shows DEMO badge.
    return null;
  }
}

// Mock Data Resolver
const MOCK_DATA_MAP = {
  "/users": USERS,
  "/kiosks": KIOSKS,
  "/rewards": REWARDS,
  "/transactions": TRANSACTIONS,
  "/analytics/weekly": WEEKLY_DATA,
  "/analytics/monthly": MONTHLY_DATA,
  "/leaderboard": LEADERBOARD,
  "/tasks": TASKS,
};

function getMockData(endpoint) {
  let result = null;
  if (endpoint.startsWith("/users/")) {
    result = USERS[0];
  } else if (Object.hasOwn(MOCK_DATA_MAP, endpoint)) {
    result = MOCK_DATA_MAP[endpoint];
  }
  return result;
}

// ——— refreshCurrentUser helpers (extracted to reduce Cognitive Complexity ≤ 15) ———

function buildDisplayFullName(obj) {
  if (!obj) return "";
  if (obj.name) return obj.name;
  const first = obj.firstName || "";
  const last = obj.lastName || "";
  return `${first} ${last}`.trim();
}

function findAdminMatch(admins, userId, storedAdminId) {
  if (!Array.isArray(admins)) return null;
  return admins.find(a =>
    a.adminId === userId || a.id === userId || a.adminId === storedAdminId
  ) || null;
}

function mergeFreshAdminData(authUser, match, userId) {
  const fullName = buildDisplayFullName(match) || authUser.name;
  return {
    ...authUser,
    id: match.adminId || userId,
    adminId: match.adminId || authUser.adminId,
    name: fullName,
    firstName: match.firstName || authUser.firstName,
    lastName: match.lastName || authUser.lastName,
    email: match.email || match.adminIdentifier || authUser.email,
    roleId: match.roleId ?? authUser.roleId ?? 1,
    barangayId: match.barangayId ?? authUser.barangayId,
  };
}

function pickSubmissionCount(r) {
  const direct = typeof r.submissions === "number" ? r.submissions : 0;
  if (direct) return direct;
  return typeof r.totalSubmissions === "number" ? r.totalSubmissions : 0;
}

function formatJoinedDate(createdAt, fallback) {
  if (!createdAt) return fallback;
  return new Date(createdAt).toLocaleDateString("en-US", {
    month: "short", day: "numeric", year: "numeric",
  });
}

function mergeFreshResidentData(authUser, r, userId) {
  const fullName = buildDisplayFullName(r);
  const submissions = pickSubmissionCount(r);
  const pointsRaw = typeof r.points === "number" ? r.points : r.pointsBalance;
  const points = pointsRaw ?? authUser.points;
  const redeemed = typeof r.redeemed === "number" ? r.redeemed : 0;
  const joined = formatJoinedDate(r.createdAt, authUser.joined);
  const uid = r.userId || r.id || userId;
  return {
    ...authUser,
    id: uid,
    userId: uid,
    name: fullName,
    firstName: r.firstName,
    lastName: r.lastName,
    email: r.email || authUser.email,
    phone: r.phone,
    barangay: r.barangayName || r.barangay || authUser.barangay,
    barangayName: r.barangayName || r.barangay,
    province: r.province,
    city: r.city,
    streetAddress: r.streetAddress,
    points,
    pointsBalance: r.pointsBalance,
    submissions,
    totalSubmissions: submissions,
    totalBottles: Number(r.totalBottles ?? authUser.totalBottles ?? 0),
    redeemed,
    createdAt: r.createdAt,
    joined,
    status: r.status,
    tier: r.tier,
    lifetimePoints: r.lifetimePoints ?? authUser.lifetimePoints,
    level: r.level ?? authUser.level,
  };
}

function persistFreshUser(auth, fresh) {
  if (!fresh) return auth.user;
  const next = { ...auth, user: fresh };
  setStoredAuth(next);
  return next.user;
}

// API Methods
export const Waste2GoodsAPI = {
  // Auth
  register: async (data) => {
    // Registration ALWAYS goes through the real backend (no mock fallback).
    // This ensures every new user is INSERTed into the MySQL/XAMPP database correctly.
    try {
      const response = await fetch(`${getApiBaseUrl()}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.error || "Registration failed");
      }
      const result = await response.json();
      const authState = {
        isAuthenticated: true,
        user: result.user,
        token: result.token,
        refreshToken: result.refreshToken || result.refresh_token,
      };
      setStoredAuth(authState);
      return authState;
    } catch (e) {
      throw e instanceof Error ? e : new Error("Registration failed — check backend connection");
    }
  },
  login: async (email, password, audience) => {
    // Login ALWAYS goes through the real backend (no demo shortcut fallbacks for residents).
    // Admin login is still handled by the backend's hardcoded ADMIN_CREDENTIALS check.
    // audience="resident" makes the backend refuse administrator accounts (resident app).
    try {
      const response = await fetch(`${getApiBaseUrl()}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, ...(audience ? { audience } : {}) }),
      });
      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.error || "Login failed");
      }
      const result = await response.json();
      const authState = {
        isAuthenticated: true,
        user: result.user,
        token: result.token,
        refreshToken: result.refreshToken || result.refresh_token,
        refreshFamilyId: result.refreshFamilyId,
      };
      setStoredAuth(authState);
      return authState;
    } catch (e) {
      throw e instanceof Error ? e : new Error("Login failed — check backend connection or credentials");
    }
  },
  kioskLogin: async (pin) => {
    // Try backend first, fall back to mock if fails
    try {
      const response = await fetch(`${getApiBaseUrl()}/auth/kiosk-login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      });
      if (!response.ok) {
        throw new Error("API kiosk login failed");
      }
      const result = await response.json();
      const authState = {
        isAuthenticated: true,
        user: result.user,
        token: result.token,
      };
      setStoredAuth(authState);
      return authState;
    } catch {
      // Fallback to mock
      await new Promise(resolve => setTimeout(resolve, 500));
      if (pin === KIOSK_PIN) {
        const authState = {
          isAuthenticated: true,
          user: DEMO_KIOSK_USER,
          token: "mock_kiosk_token_789",
        };
        setStoredAuth(authState);
        return authState;
      }
      throw new Error("Invalid PIN");
    }
  },
  logout: () => {
    clearStoredAuth();
  },
  getAuthState: () => getStoredAuth(),

  claimMachineCode: async (code) => {
    const send = (token) =>
      fetch(`${getApiBaseUrl()}/machine/claim`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ code }),
      });

    let response = await send(getStoredAuth()?.token);
    if (response.status === 401) {
      const newToken = await refreshAccessToken();
      if (newToken) response = await send(newToken);
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || data.message || `Could not redeem the code (HTTP ${response.status})`);
    }
    return data;
  },


  // Profile refresh & save (see api.ts for docs)
  async refreshCurrentUser() {
    const auth = getStoredAuth();
    if (!auth?.isAuthenticated || !auth?.user) return null;
    const userId = auth.user.id || auth.user.userId;
    if (!userId) return auth.user;
    const isAdmin = auth.user.role === "admin" || auth.user.adminId;

    let fresh = null;
    if (isAdmin) {
      const admins = await fetchApi("/admin/admins");
      const match = findAdminMatch(admins, userId, auth.user.adminId);
      if (match) fresh = mergeFreshAdminData(auth.user, match, userId);
    } else {
      const resident = await fetchApi(`/users/${userId}`);
      if (resident) fresh = mergeFreshResidentData(auth.user, resident, userId);
    }

    return persistFreshUser(auth, fresh);
  },

  async saveProfile(patches) {
    const auth = getStoredAuth();
    if (!auth?.isAuthenticated || !auth?.user) return false;
    const userId = auth.user.id || auth.user.userId;
    if (!userId) return false;
    // Send 'password' as a plain field — backend is responsible for hashing it with bcrypt.
    // Never construct fake "passwordHash" values client-side.
    const body = { ...patches };
    const result = await fetchApi(`/users/${userId}`, {
      method: "PUT",
      body: JSON.stringify(body),
    });
    if (result !== null) {
      await this.refreshCurrentUser();
      try {
        window.dispatchEvent(new StorageEvent("storage", { key: "w2g_auth_state" }));
      } catch { /* ignore */ }
      return true;
    }
    return false;
  },

  async getCurrentRank(authUserId) {
    const auth = getStoredAuth();
    const uid = authUserId || (auth?.user?.id || auth?.user?.userId);
    if (!uid) return "#-";
    const board = await fetchApi("/leaderboard");
    if (!Array.isArray(board) || !board.length) return "#-";
    const idx = board.findIndex(r => r.userId === uid || r.id === uid);
    if (idx === -1) return "#-";
    return `#${idx + 1}`;
  },

  // Mobile notification bell: notifications for ONE logged-in resident
  async getMyNotifications() {
    const auth = getStoredAuth();
    const userId = auth?.user?.id || auth?.user?.userId;
    if (!userId) return { count: 0, unread: 0, items: [] };
    const result = await fetchApi(`/users/${userId}/notifications`);
    if (!result) return { count: 0, unread: 0, items: [], forUser: userId };
    return {
      forUser: result.forUser || userId,
      count: Number(result.count || 0),
      unread: Number(result.unread || 0),
      items: Array.isArray(result.items) ? result.items : [],
    };
  },

  // Mark the logged-in resident's notifications as read: pass ids, or nothing to mark all.
  async markMyNotificationsRead(ids) {
    const auth = getStoredAuth();
    const userId = auth?.user?.id || auth?.user?.userId;
    if (!userId) return null;
    const body = Array.isArray(ids) && ids.length > 0 ? { ids } : { all: true };
    return fetchApi(`/users/${userId}/notifications/read`, { method: "POST", body: JSON.stringify(body) });
  },

  // Users
  getUsers: () => fetchApi("/users"),
  getUserById: (userId) => fetchApi(`/users/${userId}`),
  updateUser: (userId, data) =>
    fetchApi(`/users/${userId}`, { method: "PUT", body: JSON.stringify(data) }),

  // Kiosks
  getKiosks: () => fetchApi("/kiosks"),

  // Rewards
  getRewards: () => fetchApi("/rewards"),

  // Transactions
  getTransactions: () => fetchApi("/transactions"),

  // Analytics
  getWeeklyData: () => fetchApi("/analytics/weekly"),
  getMonthlyData: () => fetchApi("/analytics/monthly"),
  getSummary: () => fetchApi("/analytics/summary"),

  // Leaderboard
  getLeaderboard: () => fetchApi("/leaderboard"),

  // Tasks
  getTasks: () => fetchApi("/tasks"),
  getUserTasks: (userId) => fetchApi(`/users/${userId}/tasks`),

  // Quest Management (Admin) — self-contained recycling quests only, no social types
  createTask: (data) => fetchApi("/tasks", { method: "POST", body: JSON.stringify(data) }),
  updateTask: (taskId, data) => fetchApi(`/tasks/${taskId}`, { method: "PUT", body: JSON.stringify(data) }),
  deleteTask: (taskId) => fetchApi(`/tasks/${taskId}`, { method: "DELETE" }),

  // Redemptions
  getRedemptions: () => fetchApi("/redemptions"),

  // Staff hand over an approved reward by its claim code. Uses a direct fetch (not fetchApi, which
  // swallows errors into null) so the server's message — "already claimed", "not approved yet",
  // "Invalid code" — reaches the screen.
  claimRedemptionCode: async (code) => authedJson("POST", "/redemptions/claim", { code }, "Could not verify the code"),
  // Same as approveRedemption but throws with the server's reason instead of returning null.
  approveRedemptionStrict: async (redemptionId, status = "approved", adminId = "A-001") =>
    authedJson("PUT", `/redemptions/${encodeURIComponent(redemptionId)}/status`, { status, adminId }, "Could not update this redemption"),

  // Admin Management
  fetchAdminAdmins: () => fetchApi("/admin/admins", { cache: "no-store" }),
  createAdmin: (data) => fetchApi("/admin/admins", { method: "POST", body: JSON.stringify(data) }),
  // These use authedJson so a failed request THROWS (403/404/500 shows the real
  // error in the admin panel) instead of fetchApi's silent null that looked like success.
  deleteAdmin: (adminId) =>
    authedJson("DELETE", `/admin/admins/${encodeURIComponent(adminId)}`, undefined, "Could not archive this admin"),
  updateAdminStatus: (adminId, status = "archived") =>
    authedJson("PUT", `/admin/admins/${encodeURIComponent(adminId)}/status`, { status }, "Could not update this admin"),
  archiveAdmin: (adminId, status = "archived") =>
    authedJson("PUT", `/admin/admins/${encodeURIComponent(adminId)}/status`, { status }, "Could not update this admin"),

  // Redeem
  redeemReward: (data) => fetchApi("/rewards/redeem", { method: "POST", body: JSON.stringify(data) }),

  approveRedemption: (redemptionId, status, adminId) =>
    fetchApi(`/redemptions/${redemptionId}/status`, {
      method: "PUT",
      body: JSON.stringify({ status, adminId: adminId || "A-001" }),
    }),

  // Rewards CRUD (Admin)
  createReward: (data) => fetchApi("/rewards", { method: "POST", body: JSON.stringify(data) }),
  updateReward: (rewardId, data) => fetchApi(`/rewards/${rewardId}`, { method: "PUT", body: JSON.stringify(data) }),
  deleteReward: (rewardId) => fetchApi(`/rewards/${rewardId}`, { method: "DELETE" }),

  // Users CRUD / Points Adjust (Admin)
  createUser: (data) => fetchApi("/users", { method: "POST", body: JSON.stringify(data) }),
  adjustUserPoints: (userId, delta, reason, adminId) =>
    fetchApi(`/users/${userId}/points`, { method: "PUT", body: JSON.stringify({ delta, reason, adminId }) }),

  // Notifications feed
  getNotifications: () => fetchApi("/notifications"),
  fetchNotifications: () => fetchApi("/notifications"),

  // Kiosk operations (Admin)
  calibrateKiosk: (kioskId) => fetchApi(`/kiosks/${kioskId}/calibrate`, { method: "POST" }),
  getKioskLogs: (kioskId) => fetchApi(`/kiosks/${kioskId}/logs`),

  // Convenience aliases (fetchXYZ ↔ getXYZ naming for admin-panel parity)
  fetchUsers: () => fetchApi("/users"),
  fetchRewards: () => fetchApi("/rewards"),
  fetchKiosks: () => fetchApi("/kiosks"),
  fetchTransactions: () => fetchApi("/transactions"),
  fetchAnalyticsWeekly: () => fetchApi("/analytics/weekly"),
  fetchAnalyticsMonthly: () => fetchApi("/analytics/monthly"),
  fetchAnalyticsSummary: () => fetchApi("/analytics/summary"),
  fetchRedemptions: () => fetchApi("/redemptions"),
  // period: "weekly" | "monthly" | "all" (default). Returns null if the request failed.
  fetchLeaderboard: (period) =>
    fetchApi(period && period !== "all" ? `/leaderboard?period=${encodeURIComponent(period)}` : "/leaderboard"),

  connectKioskSession: (data) =>
    fetchApi("/kiosk/session/connect", { method: "POST", body: JSON.stringify(data) }),
  pingKioskSession: (userId) =>
    fetchApi("/kiosk/session/ping", { method: "POST", body: JSON.stringify({ userId }) }),
  disconnectKioskSession: (userId) =>
    fetchApi("/kiosk/session/disconnect", { method: "POST", body: JSON.stringify({ userId }) }),
  getKioskSessionStatus: (userId) => fetchApi(`/kiosk/session/${userId}`),
};
