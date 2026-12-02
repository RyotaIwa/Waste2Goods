import {
  User,
  Kiosk,
  Reward,
  Transaction,
  WeeklyData,
  MonthlyData,
  LeaderboardUser,
  Task,
  AuthUser,
  AuthState,
} from "./types";

let AppwriteSdk: any = null;
try {
  const mod = await import("appwrite");
  AppwriteSdk = mod;
} catch {
  AppwriteSdk = null;
}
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
} from "./constants";

// API Configuration.
// Production (waste2goods.site, Cloudflare + Caddy): ALWAYS same-origin "/api".
// The app is served from the same domain as the API, so no host, port, or
// protocol configuration is needed. A stale localStorage host (e.g. a LAN IP
// saved during development) must NEVER override this.
// Local dev (localhost / LAN IP): keep the manual host override so phones on
// Wi-Fi can point at the dev PC without a rebuild.
const API_HOST_STORAGE_KEY = "w2g_api_host";
const API_PORT_STORAGE_KEY = "w2g_api_port";
const API_PROTOCOL_STORAGE_KEY = "w2g_api_protocol";

/** True when running from the deployed site (not localhost / LAN dev). */
function isDeployedSite(): boolean {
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

/** True when the "Backend Server IP" dev panel should be shown (local dev only). */
export function isServerIpPanelEnabled(): boolean {
  return !isDeployedSite();
}

const STATIC_BASE_URL: string | undefined = (
  typeof (import.meta as any)?.env?.VITE_API_BASE_URL === "string" && (import.meta as any).env.VITE_API_BASE_URL !== ""
) ? (import.meta as any).env.VITE_API_BASE_URL : undefined;

const DEFAULT_PROTOCOL =
  (typeof (import.meta as any)?.env?.VITE_API_PROTOCOL === "string" && (import.meta as any).env.VITE_API_PROTOCOL) ||
  (typeof window !== "undefined" && window.location.protocol === "https:" ? "https" : "http") ||
  "http";

const DEFAULT_PORT =
  (typeof (import.meta as any)?.env?.VITE_API_PORT === "string" && (import.meta as any).env.VITE_API_PORT) ||
  (DEFAULT_PROTOCOL === "https" ? "" : "3001");

const DEFAULT_API_HOST =
  (typeof (import.meta as any)?.env?.VITE_API_HOST === "string" && (import.meta as any).env.VITE_API_HOST) ||
  "localhost";

function parseHostAndPort(rawInput: string): { host: string; port: string; proto: "http" | "https" } {
  let str = (rawInput || "").trim();
  let proto: "http" | "https" = (typeof window !== "undefined" && window.location.protocol === "https:") ? "https" : "http";
  if (str.startsWith("https://")) {
    proto = "https";
    str = str.replace(/^https:\/\//i, "");
  } else if (str.startsWith("http://")) {
    proto = "http";
    str = str.replace(/^http:\/\//i, "");
  }
  // Strip trailing slashes and paths like /api
  const slashIdx = str.indexOf("/");
  if (slashIdx !== -1) {
    str = str.slice(0, slashIdx);
  }
  str = str.trim();

  let host = str || "localhost";
  let port = String(DEFAULT_PORT || "3001");

  // Check if string contains port (e.g. 192.168.1.164:3001 or 192.168.1.164:5173:3001)
  if (str.includes(":")) {
    const parts = str.split(":").filter(Boolean);
    host = parts[0] || "localhost";
    const lastPort = parts[parts.length - 1];
    // If user passed Vite dev server port 5173, change to backend port 3001
    if (lastPort === "5173" || lastPort === "5174") {
      port = "3001";
    } else if (lastPort && /^\d+$/.test(lastPort)) {
      port = lastPort;
    }
  }

  return { host, port, proto };
}

export function getApiHost(): string {
  try {
    const hn = (typeof window !== "undefined" && window.location ? window.location.hostname || "" : "").toLowerCase();
    const stored = localStorage.getItem(API_HOST_STORAGE_KEY);
    if (stored?.trim()) {
      const parsed = parseHostAndPort(stored).host;
      // If we are on a real LAN device (not localhost), but stored host is localhost, prefer the real LAN hostname!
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
    return DEFAULT_API_HOST;
  } catch {
    return DEFAULT_API_HOST;
  }
}

export function setApiHost(rawHost: string) {
  try {
    const { host, port, proto } = parseHostAndPort(rawHost);
    localStorage.setItem(API_HOST_STORAGE_KEY, host);
    if (port) localStorage.setItem(API_PORT_STORAGE_KEY, port);
    localStorage.setItem(API_PROTOCOL_STORAGE_KEY, proto);
  } catch {
    console.warn("Failed to save API host");
  }
}

export function getApiPort(): string {
  try {
    const stored = localStorage.getItem(API_PORT_STORAGE_KEY);
    if (stored != null && stored.trim() !== "") {
      const p = stored.trim().replace(/^:/, "");
      if (p === "5173" || p === "5174") return "3001";
      return p;
    }
  } catch { /* ignore */ }
  return String(DEFAULT_PORT || "3001");
}

export function setApiPort(port: string) {
  try { localStorage.setItem(API_PORT_STORAGE_KEY, String(port ?? "").replace(/^:/, "").trim()); } catch { /* ignore */ }
}

export function getApiProtocol(): string {
  try {
    const stored = localStorage.getItem(API_PROTOCOL_STORAGE_KEY);
    if (stored === "http" || stored === "https") return stored;
  } catch { /* ignore */ }
  return DEFAULT_PROTOCOL;
}

export function setApiProtocol(proto: "http" | "https") {
  try { localStorage.setItem(API_PROTOCOL_STORAGE_KEY, proto); } catch { /* ignore */ }
}

export function getApiBaseUrl(): string {
  // Deployed site (waste2goods.site): same-origin, ignore any stale localStorage.
  // VITE_API_BASE_URL still wins when set at build time (Cloudflare Pages split).
  if (isDeployedSite() && !STATIC_BASE_URL) return "/api";
  if (STATIC_BASE_URL) {
    if (STATIC_BASE_URL.startsWith("http://") || STATIC_BASE_URL.startsWith("https://") || STATIC_BASE_URL.startsWith("/")) {
      return STATIC_BASE_URL.endsWith("/api") ? STATIC_BASE_URL : `${STATIC_BASE_URL.replace(/\/$/, "")}/api`;
    }
  }
  const proto = getApiProtocol();
  const host = getApiHost();
  const port = getApiPort();
  const portPart = port ? `:${port}` : "";
  return `${proto}://${host}${portPart}/api`;
}

export async function testApiConnection(): Promise<{ ok: boolean; message: string }> {
  try {
    if (isDeployedSite() && !STATIC_BASE_URL) {
      const res = await fetch("/", { method: "GET", signal: AbortSignal.timeout(8000) });
      if (res.ok) return { ok: true, message: "Connected to this site (same-origin /api)" };
      return { ok: false, message: `Server responded with HTTP ${res.status}` };
    }
    if (STATIC_BASE_URL) {
      const root = STATIC_BASE_URL.endsWith("/api") ? STATIC_BASE_URL.slice(0, -"/api".length) || "/" : "/";
      let url = "/";
      if (root.startsWith("http")) {
        url = root.endsWith("/") ? root : root + "/";
      }
      const res = await fetch(url, { method: "GET", signal: AbortSignal.timeout(8000) });
      if (res.ok) return { ok: true, message: `Connected to ${url}` };
      return { ok: false, message: `Server responded with HTTP ${res.status}` };
    }
  } catch { /* ignore, fall through to direct host:port check */ }

  const proto = getApiProtocol();
  const host = getApiHost();
  const port = getApiPort();
  const portPart = port ? `:${port}` : "";
  const url = `${proto}://${host}${portPart}/`;
  try {
    const res = await fetch(url, { method: "GET", signal: AbortSignal.timeout(5000) });
    if (res.ok) return { ok: true, message: `Connected to ${proto}://${host}${portPart}` };
    return { ok: false, message: `Server responded with HTTP ${res.status}` };
  } catch {
    return { ok: false, message: `Cannot reach ${proto}://${host}${portPart} — check IP and that the backend is running on port ${port}` };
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
let cachedAuthState: AuthState | null = null;

function readAuthStorage(key: string): string | null {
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

function writeAuthStorage(key: string, value: string): boolean {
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

function removeAuthStorage(key: string): void {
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

export function getStoredAuth(): AuthState | null {
  const stored = readAuthStorage(AUTH_STORAGE_KEY);
  if (stored) {
    try {
      cachedAuthState = JSON.parse(stored) as AuthState;
      return cachedAuthState;
    } catch {
      console.warn("Stored auth state is not valid JSON — ignoring it");
    }
  }
  // Storage was empty or unreadable: fall back to this tab's in-memory session.
  return cachedAuthState;
}

export function setStoredAuth(authState: AuthState): void {
  cachedAuthState = authState;
  if (!writeAuthStorage(AUTH_STORAGE_KEY, JSON.stringify(authState))) {
    console.warn(
      "Browser storage is unavailable — staying signed in for this tab only; the session will not survive a reload."
    );
  }
}

export function clearStoredAuth(): void {
  cachedAuthState = null;
  removeAuthStorage(AUTH_STORAGE_KEY);
}

let refreshInFlight: Promise<string | null> | null = null;
function refreshAccessToken(): Promise<string | null> {
  if (!refreshInFlight) {
    refreshInFlight = doRefreshAccessToken().finally(() => { refreshInFlight = null; });
  }
  return refreshInFlight;
}
async function doRefreshAccessToken(): Promise<string | null> {
  const auth = getStoredAuth() as any;
  if (!auth?.refreshToken) return null;
  try {
    const res = await fetch(`${getApiBaseUrl()}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        refresh_token: auth.refreshToken,
        refreshToken: auth.refreshToken,
        refreshFamilyId: auth.refreshFamilyId,
      }),
    });
    if (!res.ok) { clearStoredAuth(); return null; }
    const data = await res.json().catch(() => null);
    const token = data?.accessToken || data?.token || data?.access_token;
    if (!token) return null;
    setStoredAuth({
      ...auth,
      token,
      refreshToken: data.refreshToken || data.refresh_token || auth.refreshToken,
      refreshFamilyId: data.refreshFamilyId || auth.refreshFamilyId,
    });
    return token;
  } catch {
    return null;
  }
}

// Generic Fetcher
// Use options.forceMockFallback = true only for kiosk/mobile pre-login screens
// where mock-data UX is acceptable. Admin endpoints leave this unset so
// failures return null and caller correctly shows DEMO fallback badge.
type FetchOpts = RequestInit & { forceMockFallback?: boolean };
async function authedJson<T>(method: string, endpoint: string, body: unknown, fallbackMessage: string): Promise<T> {
  const send = (token?: string) =>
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
  const data: any = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || data.message || `${fallbackMessage} (HTTP ${response.status})`);
  }
  return data as T;
}

async function fetchApi<T>(endpoint: string, options?: FetchOpts): Promise<T | null> {
  const forceMockFallback = options?.forceMockFallback === true;
  const auth = getStoredAuth();
  const headers = {
    "Content-Type": "application/json",
    ...(auth?.token ? { "Authorization": `Bearer ${auth.token}` } : {}),
    ...options?.headers,
  };

  try {
    let response = await fetch(`${getApiBaseUrl()}${endpoint}`, { headers, ...options });
    if (response.status === 401 && !endpoint.startsWith("/auth/")) {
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
    return await response.json() as T;
  } catch (err) {
    console.info(`fetchApi failed for ${endpoint} (forceMockFallback=${forceMockFallback})`, err);
    if (forceMockFallback) {
      return getMockData(endpoint) as T | null;
    }
    return null;
  }
}

// Mock Data Resolver
function getMockData(endpoint: string) {
  if (endpoint === "/users") return USERS;
  if (endpoint.startsWith("/users/")) return USERS[0]; // default user for demo
  if (endpoint === "/kiosks") return KIOSKS;
  if (endpoint === "/rewards") return REWARDS;
  if (endpoint === "/transactions") return TRANSACTIONS;
  if (endpoint === "/analytics/weekly") return WEEKLY_DATA;
  if (endpoint === "/analytics/monthly") return MONTHLY_DATA;
  if (endpoint === "/leaderboard") return LEADERBOARD;
  if (endpoint === "/tasks") return TASKS;
  return null;
}

// ——— refreshCurrentUser helpers (extracted to reduce Cognitive Complexity ≤ 15) ———

function buildDisplayFullName(obj: any): string {
  if (!obj) return "";
  if (obj.name) return String(obj.name);
  const first = obj.firstName || "";
  const last = obj.lastName || "";
  return `${first} ${last}`.trim();
}

function findAdminMatch(admins: any, userId: string, storedAdminId?: string): any {
  if (!Array.isArray(admins)) return null;
  return admins.find(a =>
    a.adminId === userId || a.id === userId || a.adminId === storedAdminId
  ) || null;
}

function mergeFreshAdminData(authUser: AuthUser, match: any, userId: string): AuthUser {
  const fullName = buildDisplayFullName(match) || authUser.name;
  const a = authUser as any;
  return {
    ...authUser,
    id: match.adminId || userId,
    adminId: match.adminId || a.adminId,
    name: fullName,
    firstName: match.firstName || a.firstName,
    lastName: match.lastName || a.lastName,
    email: match.email || match.adminIdentifier || authUser.email,
    roleId: match.roleId ?? a.roleId ?? 1,
    barangayId: match.barangayId ?? a.barangayId,
  } as AuthUser;
}

function pickSubmissionCount(r: any): number {
  const direct = typeof r.submissions === "number" ? r.submissions : 0;
  if (direct) return direct;
  return typeof r.totalSubmissions === "number" ? r.totalSubmissions : 0;
}

function formatJoinedDate(createdAt: any, fallback: string | undefined): string | undefined {
  if (!createdAt) return fallback;
  return new Date(createdAt).toLocaleDateString("en-US", {
    month: "short", day: "numeric", year: "numeric",
  });
}

function mergeFreshResidentData(authUser: AuthUser, resident: any, userId: string): AuthUser {
  const r = resident as any;
  const fullName = buildDisplayFullName(r);
  const submissions = pickSubmissionCount(r);
  const pointsRaw = typeof r.points === "number" ? r.points : r.pointsBalance;
  const a = authUser as any;
  const points = pointsRaw ?? a.points;
  const redeemed = typeof r.redeemed === "number" ? r.redeemed : 0;
  const joined = formatJoinedDate(r.createdAt, a.joined);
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
    barangay: r.barangayName || r.barangay || a.barangay,
    barangayName: r.barangayName || r.barangay,
    province: r.province,
    city: r.city,
    streetAddress: r.streetAddress,
    points,
    pointsBalance: r.pointsBalance,
    submissions,
    totalSubmissions: submissions,
    totalBottles: Number(r.totalBottles ?? a.totalBottles ?? 0),
    redeemed,
    createdAt: r.createdAt,
    joined,
    status: r.status,
    tier: r.tier,
    lifetimePoints: r.lifetimePoints ?? a.lifetimePoints,
    level: r.level ?? a.level,
  } as AuthUser;
}

function persistFreshUser(auth: AuthState, fresh: AuthUser | null): AuthUser {
  if (!fresh) return auth.user;
  const next: AuthState = { ...auth, user: fresh };
  setStoredAuth(next);
  return next.user;
}

// API Methods
export const Waste2GoodsAPI = {
  // Auth
  register: async (data: { firstName: string; lastName: string; email: string; password: string; phone?: string; province?: string; city?: string; barangayName?: string; streetAddress?: string }) => {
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
      const authState: AuthState = {
        isAuthenticated: true,
        user: result.user,
        token: result.token,
      };
      Object.assign(authState as any, {
        refreshToken: result.refreshToken || result.refresh_token,
        refreshFamilyId: result.refreshFamilyId,
      });
      setStoredAuth(authState);
      return authState;
    } catch (e) {
      throw e instanceof Error ? e : new Error("Registration failed — check backend connection");
    }
  },
  login: async (email: string, password: string, audience?: "resident" | "admin") => {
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
      const authState: AuthState = {
        isAuthenticated: true,
        user: result.user,
        token: result.token,
      };
      Object.assign(authState as any, {
        refreshToken: result.refreshToken || result.refresh_token,
        refreshFamilyId: result.refreshFamilyId,
      });
      setStoredAuth(authState);
      return authState;
    } catch (e) {
      throw e instanceof Error ? e : new Error("Login failed — check backend connection or credentials");
    }
  },
  kioskLogin: async (pin: string) => {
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
      const authState: AuthState = {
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
        const authState: AuthState = {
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
  logout: async () => {
    try {
      if (AppwriteSdk) {
        Waste2GoodsAPI.appwrite.configure();
        if (Waste2GoodsAPI.appwrite.account) {
          try { await (Waste2GoodsAPI.appwrite.account as any).deleteSession("current"); } catch { }
        }
      }
    } catch { }
    clearStoredAuth();
  },
  getAuthState: () => getStoredAuth(),

  // Resident enters the 8-character receipt code printed by the machine.
  claimMachineCode: async (code: string) => {
    const send = (token?: string) =>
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
    return data as { ok: boolean; bottles: number; pointsAwarded: number; newBalance: number; message: string };
  },

  // ——— Appwrite SDK client + OAuth (Google / GitHub / any provider) ———
  appwrite: {
    client: null as any,
    account: null as any,
    configured: false,
    endpoint: "",
    projectId: "",
    region: "",

    configure(opts: { endpoint?: string; projectId?: string; region?: string } = {}): boolean {
      try {
        const VITE: any = (import.meta as any)?.env !== undefined ? (import.meta as any).env : {};
        const endpoint = opts.endpoint || VITE.VITE_APPWRITE_ENDPOINT || localStorage.getItem("w2g_appwrite_endpoint") || "https://cloud.appwrite.io/v1";
        const projectId = opts.projectId || VITE.VITE_APPWRITE_PROJECT_ID || localStorage.getItem("w2g_appwrite_project") || "";
        const region = opts.region || VITE.VITE_APPWRITE_REGION || localStorage.getItem("w2g_appwrite_region") || "fra";
        if (!AppwriteSdk || !projectId) {
          this.configured = false;
          return false;
        }
        const { Client, Account } = AppwriteSdk;
        const client = new Client().setEndpoint(endpoint).setProject(projectId);
        const account = new Account(client);
        this.client = client;
        this.account = account;
        this.endpoint = endpoint;
        this.projectId = projectId;
        this.region = region;
        this.configured = true;
        try { localStorage.setItem("w2g_appwrite_endpoint", endpoint); } catch { }
        try { localStorage.setItem("w2g_appwrite_project", projectId); } catch { }
        try { localStorage.setItem("w2g_appwrite_region", region); } catch { }
        return true;
      } catch {
        this.configured = false;
        return false;
      }
    },

    async getInfo(): Promise<{ configured: boolean; endpoint: string; projectId: string; region?: string; providers: string[] }> {
      try {
        this.configure();
        const res = await fetch(`${getApiBaseUrl()}/auth/appwrite/info`).then(r => r.json()).catch(() => ({}));
        return {
          configured: this.configured || res.configured || false,
          endpoint: this.endpoint || res.endpoint || "",
          projectId: this.projectId || res.projectId || "",
          region: this.region || res.region || "",
          providers: res.providers || ["google", "github"],
        };
      } catch {
        return { configured: this.configured || false, endpoint: this.endpoint, projectId: this.projectId, region: this.region, providers: ["google", "github"] };
      }
    },

    async initiateOAuth2(provider: string = "google", opts: { success?: string; failure?: string; scopes?: string[] } = {}): Promise<string | null> {
      try {
        if (!this.configure()) {
          const fallbackUrl = `${getApiBaseUrl()}/auth/${provider}?return_to=${encodeURIComponent(opts.success || window.location.origin + "/")}`;
          window.location.href = fallbackUrl;
          return fallbackUrl;
        }
        const success = opts.success || window.location.origin + "/";
        const failure = opts.failure || window.location.origin + "/#login";
        const url = await (this.account as any).createOAuth2Session(provider, success, failure, opts.scopes);
        if (url?.toString) window.location.href = url.toString();
        return url;
      } catch (err) {
        // Appwrite SDK session could not be created — log the cause, then fall back to the backend OAuth endpoint
        console.warn("Appwrite OAuth session failed, falling back to backend OAuth:", err);
        try {
          const fallbackUrl = `${getApiBaseUrl()}/auth/${provider}?return_to=${encodeURIComponent(opts.success || window.location.origin + "/")}`;
          window.location.href = fallbackUrl;
          return fallbackUrl;
        } catch (fallbackErr) {
          // Both Appwrite and the backend OAuth endpoint failed — nothing left to try, so return null
          console.warn("Backend OAuth fallback failed:", fallbackErr);
          return null;
        }
      }
    },

    async loginGoogle(opts: { success?: string; failure?: string } = {}): Promise<void> {
      const success = opts.success || window.location.origin + "/";
      const failure = opts.failure || window.location.origin + "/#login";
      await this.initiateOAuth2("google", { success, failure, scopes: ["profile", "email"] });
    },

    async loginGithub(opts: { success?: string; failure?: string } = {}): Promise<void> {
      const success = opts.success || window.location.origin + "/";
      const failure = opts.failure || window.location.origin + "/#login";
      await this.initiateOAuth2("github", { success, failure, scopes: ["read:user", "user:email"] });
    },

    async getJwt(): Promise<string | null> {
      try {
        if (!this.configure()) return null;
        const token = await (this.account as any).createJWT();
        return (token as any)?.jwt || token || null;
      } catch { return null; }
    },

    async syncWithBackend(additional: { provider?: string } = {}): Promise<AuthState | null> {
      try {
        const jwt = await this.getJwt();
        if (!jwt) throw new Error("No Appwrite session JWT available — log in with Appwrite first");
        const response = await fetch(`${getApiBaseUrl()}/auth/appwrite/sync`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            appwriteJwt: jwt,
            provider: additional.provider || "appwrite",
          }),
        });
        if (!response.ok) {
          const e = await response.json().catch(() => ({}));
          throw new Error(e.error || "Backend sync failed");
        }
        const payload = await response.json();
        const user = payload.dbUser || payload.user || {};
        const authState: AuthState = {
          isAuthenticated: true,
          user,
          token: payload.accessToken,
        };
        try { Object.assign((authState as any), { refreshToken: payload.refreshToken, refreshFamilyId: payload.refreshFamilyId, appwriteUser: payload.appwriteUser }); } catch { }
        setStoredAuth(authState);
        return authState;
      } catch (err) {
        throw err instanceof Error ? err : new Error("Appwrite -> Platform sync failed");
      }
    },

    async whoAmI(): Promise<any> {
      try {
        if (!this.configure()) return null;
        return await (this.account as any).get();
      } catch { return null; }
    },
  },

  // ——— Profile refresh / save (Mobile + Admin "My Profile") ———
  // Re-fetches the currently-logged-in user (resident) from GET /users/:id
  // and updates localStorage so all UI components display the latest data
  // (points, submissions, name, barangay, etc.) — fixes stale session data.
  async refreshCurrentUser(): Promise<AuthState["user"] | null> {
    const auth = getStoredAuth();
    if (!auth?.isAuthenticated || !auth?.user) return null;
    const userId = (auth.user as any).id || (auth.user as any).userId;
    if (!userId) return auth.user;
    const isAdmin = auth.user.role === "admin" || (auth.user as any).adminId;

    let fresh: AuthUser | null = null;
    if (isAdmin) {
      const admins = await fetchApi<any[]>("/admin/admins");
      const match = findAdminMatch(admins, userId, (auth.user as any).adminId);
      if (match) fresh = mergeFreshAdminData(auth.user, match, userId);
    } else {
      const resident = await fetchApi<User>(`/users/${userId}`);
      if (resident) fresh = mergeFreshResidentData(auth.user, resident, userId);
    }

    return persistFreshUser(auth, fresh);
  },

  // For residents: save edits to profile, call refreshCurrentUser to sync UI,
  // then dispatch StorageEvent so all open tabs + QR bridge sync too.
  async saveProfile(patches: {
    firstName?: string;
    lastName?: string;
    email?: string;
    phone?: string;
    province?: string;
    city?: string;
    barangayName?: string;
    streetAddress?: string;
    password?: string;
  }): Promise<boolean> {
    const auth = getStoredAuth();
    if (!auth?.isAuthenticated || !auth?.user) return false;
    const userId = (auth.user as any).id || (auth.user as any).userId;
    if (!userId) return false;
    const body: any = { ...patches };
    const result = await fetchApi<any>(`/users/${userId}`, {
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

  // Returns user's rank by points among the weekly leaderboard (defaults to the
  // stored leaderboard endpoint). Returns "#-" if unknown. This avoids the
  // hardcoded "#3 Weekly Rank" in the mobile profile header.
  async getCurrentRank(authUserId?: string): Promise<string> {
    const auth = getStoredAuth();
    const uid = authUserId || (auth?.user as any)?.id || (auth?.user as any)?.userId;
    if (!uid) return "#-";
    const board = await fetchApi<LeaderboardUser[]>("/leaderboard");
    if (!Array.isArray(board) || !board.length) return "#-";
    const idx = board.findIndex(r => (r as any).userId === uid || (r as any).id === uid);
    if (idx === -1) return "#-";
    return `#${idx + 1}`;
  },

  // Mobile notification bell: notifications for ONE logged-in resident
  // (their submissions, redemptions, tasks, welcome/tier milestones).
  // Calls GET /api/users/:userId/notifications — scoped ONLY to this user.
  async getMyNotifications(): Promise<{ count: number; unread: number; items: any[]; forUser?: string } | null> {
    const auth = getStoredAuth();
    const userId = (auth?.user as any)?.id || (auth?.user as any)?.userId;
    if (!userId) return { count: 0, unread: 0, items: [] };
    const result = await fetchApi<any>(`/users/${userId}/notifications`);
    if (!result) return { count: 0, unread: 0, items: [], forUser: userId };
    return {
      forUser: result.forUser || userId,
      count: Number(result.count || 0),
      unread: Number(result.unread || 0),
      items: Array.isArray(result.items) ? result.items : [],
    };
  },

  // Mark the logged-in resident's notifications as read: pass ids, or nothing to mark all.
  async markMyNotificationsRead(ids?: string[]): Promise<{ ok: boolean; marked: number } | null> {
    const auth = getStoredAuth();
    const userId = (auth?.user as any)?.id || (auth?.user as any)?.userId;
    if (!userId) return null;
    const body = Array.isArray(ids) && ids.length > 0 ? { ids } : { all: true };
    return fetchApi<{ ok: boolean; marked: number }>(`/users/${userId}/notifications/read`, { method: "POST", body: JSON.stringify(body) });
  },

  // Users
  getUsers: () => fetchApi<User[]>("/users"),
  getUserById: (userId: string) => fetchApi<User>(`/users/${userId}`),

  // Kiosks
  getKiosks: () => fetchApi<Kiosk[]>("/kiosks"),

  // Rewards
  getRewards: () => fetchApi<Reward[]>("/rewards"),

  // Transactions
  getTransactions: () => fetchApi<Transaction[]>("/transactions"),
  createTransaction: (data: { userId: string; materialId?: number; weightKg: number; kioskId?: string }) =>
    fetchApi<any>("/transactions", {
      method: "POST",
      body: JSON.stringify({
        userId: data.userId,
        materialId: data.materialId || 1,
        weightKg: data.weightKg,
        kioskId: data.kioskId || "K-01"
      }),
    }),

  // Analytics
  getWeeklyData: () => fetchApi<WeeklyData[]>("/analytics/weekly"),
  getMonthlyData: () => fetchApi<MonthlyData[]>("/analytics/monthly"),
  getSummary: () => fetchApi<any>("/analytics/summary"),

  // Leaderboard
  getLeaderboard: () => fetchApi<LeaderboardUser[]>("/leaderboard"),

  // Tasks
  getTasks: () => fetchApi<Task[]>("/tasks"),
  getUserTasks: (userId: string) => fetchApi<Task[]>(`/users/${userId}/tasks`),

  // Quest Management (Admin) — self-contained recycling quests only, no social types
  createTask: (data: {
    taskName: string;
    description?: string;
    bonusPoints: number;
    targetKg?: number;
    target?: number;
    frequency?: "daily" | "weekly" | "monthly";
    materialId?: number;
    status?: string;
  }) =>
    fetchApi<any>("/tasks", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  updateTask: (
    taskId: number | string,
    data: {
      taskName?: string;
      description?: string;
      bonusPoints?: number;
      targetKg?: number;
      target?: number;
      frequency?: "daily" | "weekly" | "monthly";
      materialId?: number;
      status?: string;
    }
  ) =>
    fetchApi<any>(`/tasks/${taskId}`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),
  deleteTask: (taskId: number | string) =>
    fetchApi<any>(`/tasks/${taskId}`, { method: "DELETE" }),

  // Redemptions
  getRedemptions: () => fetchApi<any[]>("/redemptions"),

  // Staff hand over an approved reward by its claim code. Direct fetch (fetchApi swallows errors
  // into null) so the server's message reaches the screen. See api.js.
  claimRedemptionCode: (code: string) =>
    authedJson<{ ok: boolean; rewardName: string; residentName: string; message: string }>("POST", "/redemptions/claim", { code }, "Could not verify the code"),
  approveRedemptionStrict: (redemptionId: string, status: "approved" | "rejected" = "approved", adminId = "A-001") =>
    authedJson<any>("PUT", `/redemptions/${encodeURIComponent(redemptionId)}/status`, { status, adminId }, "Could not update this redemption"),

  // Admin Management (only usable by authenticated admins)
  fetchAdminAdmins: () => fetchApi<any[]>("/admin/admins", { cache: "no-store" }),
  createAdmin: (data: { firstName: string; lastName: string; email: string; password: string; barangayId?: number; roleId?: number }) =>
    fetchApi<any>("/admin/admins", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  // These use authedJson so a failed request THROWS (403/404/500 shows the real
  // error in the admin panel) instead of fetchApi's silent null that looked like success.
  deleteAdmin: (adminId: string) =>
    authedJson<any>("DELETE", `/admin/admins/${encodeURIComponent(adminId)}`, undefined, "Could not archive this admin"),
  updateAdminStatus: (adminId: string, status: "active" | "archived" = "archived") =>
    authedJson<any>("PUT", `/admin/admins/${encodeURIComponent(adminId)}/status`, { status }, "Could not update this admin"),
  archiveAdmin: (adminId: string, status: "active" | "archived" = "archived") =>
    authedJson<any>("PUT", `/admin/admins/${encodeURIComponent(adminId)}/status`, { status }, "Could not update this admin"),

  // Redeem
  redeemReward: (data: { userId: string; rewardId: number | string; quantity?: number }) =>
    fetchApi<any>("/rewards/redeem", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  approveRedemption: (redemptionId: string, status: "approved" | "ready" | "rejected" | "claimed" | "completed", adminId?: string) =>
    fetchApi<any>(`/redemptions/${redemptionId}/status`, {
      method: "PUT",
      body: JSON.stringify({ status, adminId: adminId || "A-001" }),
    }),

  // Rewards CRUD (Admin)
  createReward: (data: {
    rewardName: string;
    pointsCost: number;
    stockQuantity?: number;
    description?: string;
    category?: string;
    icon?: string;
    isSeasonal?: 0 | 1 | boolean;
    status?: string;
  }) =>
    fetchApi<any>("/rewards", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  updateReward: (
    rewardId: number | string,
    data: {
      rewardName?: string;
      pointsCost?: number;
      stockQuantity?: number;
      description?: string;
      category?: string;
      icon?: string;
      isSeasonal?: 0 | 1 | boolean;
      status?: string;
    }
  ) =>
    fetchApi<any>(`/rewards/${rewardId}`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),
  deleteReward: (rewardId: number | string) =>
    fetchApi<any>(`/rewards/${rewardId}`, { method: "DELETE" }),

  // Users CRUD / Points Adjust (Admin)
  createUser: (data: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
    barangayId?: number;
    pointsBalance?: number;
    phone?: string;
    province?: string;
    city?: string;
    barangayName?: string;
    streetAddress?: string;
  }) =>
    fetchApi<any>("/users", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  updateUser: (
    userId: string,
    data: {
      firstName?: string;
      lastName?: string;
      email?: string;
      barangayId?: number;
      pointsBalance?: number;
      phone?: string;
      province?: string;
      city?: string;
      barangayName?: string;
      streetAddress?: string;
      status?: string;
      passwordHash?: string;
    }
  ) =>
    fetchApi<any>(`/users/${userId}`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),
  adjustUserPoints: (userId: string, delta: number, reason?: string, adminId?: string) =>
    fetchApi<any>(`/users/${userId}/points`, {
      method: "PUT",
      body: JSON.stringify({ delta, reason, adminId }),
    }),

  // Notifications feed
  getNotifications: () => fetchApi<any>("/notifications"),
  fetchNotifications: () => fetchApi<any>("/notifications"),

  // Kiosk operations (Admin)
  calibrateKiosk: (kioskId: string) =>
    fetchApi<any>(`/kiosks/${kioskId}/calibrate`, { method: "POST" }),
  getKioskLogs: (kioskId: string) => fetchApi<any>(`/kiosks/${kioskId}/logs`),

  // Convenience aliases (fetchXYZ ↔ getXYZ naming for admin-panel parity)
  fetchUsers: () => fetchApi<any[]>("/users"),
  fetchRewards: () => fetchApi<any[]>("/rewards"),
  fetchKiosks: () => fetchApi<any[]>("/kiosks"),
  fetchTransactions: () => fetchApi<any[]>("/transactions"),
  fetchAnalyticsWeekly: () => fetchApi<any[]>("/analytics/weekly"),
  fetchAnalyticsMonthly: () => fetchApi<any[]>("/analytics/monthly"),
  fetchAnalyticsSummary: () => fetchApi<any>("/analytics/summary"),
  fetchRedemptions: () => fetchApi<any[]>("/redemptions"),
  // period: "weekly" | "monthly" | "all" (default). Returns null if the request failed.
  fetchLeaderboard: (period?: "weekly" | "monthly" | "all") =>
    fetchApi<any[]>(period && period !== "all" ? `/leaderboard?period=${encodeURIComponent(period)}` : "/leaderboard"),

  // Kiosk ↔ mobile live session
  connectKioskSession: (data: { userId: string; userName?: string; kioskId?: string }) =>
    fetchApi<any>("/kiosk/session/connect", { method: "POST", body: JSON.stringify(data) }),
  pingKioskSession: (userId: string) =>
    fetchApi<any>("/kiosk/session/ping", { method: "POST", body: JSON.stringify({ userId }) }),
  disconnectKioskSession: (userId: string) =>
    fetchApi<any>("/kiosk/session/disconnect", { method: "POST", body: JSON.stringify({ userId }) }),
  getKioskSessionStatus: (userId: string) =>
    fetchApi<{ connected: boolean; kioskId?: string; userName?: string; connectedAt?: number }>(
      `/kiosk/session/${userId}`
    ),
};
