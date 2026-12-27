const configuredApiBase = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, "");
const configuredWsBase = process.env.NEXT_PUBLIC_WS_URL?.trim().replace(/\/+$/, "");

// Default to same-origin relative URLs so Vercel Services (and `vercel dev`)
// route /api/*, /uploads/*, and /ws through top-level rewrites in vercel.json.
// For standalone two-server local dev (next dev + uvicorn), set
// NEXT_PUBLIC_API_URL=http://127.0.0.1:8000 and NEXT_PUBLIC_WS_URL=ws://127.0.0.1:8000.
export const API_BASE = configuredApiBase || "";
export const WS_BASE = configuredWsBase || "";
export const TOKEN_KEY = "fairfood_token";
export const REFRESH_TOKEN_KEY = "fairfood_refresh_token";

export function getWsUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  if (WS_BASE) return `${WS_BASE}${normalizedPath}`;
  if (typeof window === "undefined") return normalizedPath;
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}${normalizedPath}`;
}

let refreshInFlight: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  if (typeof window === "undefined") return null;
  const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY);
  if (!refreshToken) return null;

  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const res = await fetch(`${API_BASE}/api/v1/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refresh_token: refreshToken }),
        });
        if (!res.ok) {
          localStorage.removeItem(TOKEN_KEY);
          localStorage.removeItem(REFRESH_TOKEN_KEY);
          return null;
        }
        const data = (await res.json()) as {
          access_token: string;
          refresh_token?: string;
        };
        localStorage.setItem(TOKEN_KEY, data.access_token);
        if (data.refresh_token) {
          localStorage.setItem(REFRESH_TOKEN_KEY, data.refresh_token);
        }
        return data.access_token;
      } catch {
        return null;
      } finally {
        refreshInFlight = null;
      }
    })();
  }
  return refreshInFlight;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  auth = true,
  _retried = false
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  if (auth && typeof window !== "undefined") {
    const token = localStorage.getItem(TOKEN_KEY);
    if (token) headers.set("Authorization", `Bearer ${token}`);
  }
  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (res.status === 401 && auth && !_retried && path !== "/api/v1/auth/refresh") {
    const newToken = await refreshAccessToken();
    if (newToken) {
      return apiFetch<T>(path, options, auth, true);
    }
  }
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const b = await res.json();
      msg = b.detail || msg;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}
