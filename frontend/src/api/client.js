/**
 * API Client for the FAIR-FOOD platform.
 * - Matches every live FastAPI endpoint under /api/v1/{auth,provider,taker,admin}.
 * - Supports GET, POST, PUT, PATCH, and DELETE with Bearer JWT headers.
 * - Performs single-flight automatic access-token refresh on 401 responses.
 */

const API_BASE_URL = '/api/v1';
const ACCESS_TOKEN_KEY = 'ff_token';
const REFRESH_TOKEN_KEY = 'ff_refresh_token';

export class ApiError extends Error {
  constructor(message, status = 0, payload = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.payload = payload;
  }
}

const formatErrorDetail = (payload, fallback = 'API request failed') => {
  if (!payload) return fallback;
  if (typeof payload.detail === 'string' && payload.detail.trim()) {
    return payload.detail;
  }
  if (Array.isArray(payload.detail) && payload.detail.length > 0) {
    return payload.detail
      .map((item) => item?.msg || JSON.stringify(item))
      .join('; ');
  }
  return fallback;
};

const getAuthHeaders = () => {
  const token = localStorage.getItem(ACCESS_TOKEN_KEY);
  return token ? { Authorization: `Bearer ${token}` } : {};
};

const clearStoredTokens = () => {
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
};

let inflightRefresh = null;

const refreshAccessToken = async () => {
  const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY);
  if (!refreshToken) return null;

  if (!inflightRefresh) {
    inflightRefresh = (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh_token: refreshToken }),
        });
        if (!res.ok) {
          clearStoredTokens();
          return null;
        }
        const data = await res.json();
        if (data?.access_token) {
          localStorage.setItem(ACCESS_TOKEN_KEY, data.access_token);
        }
        if (data?.refresh_token) {
          localStorage.setItem(REFRESH_TOKEN_KEY, data.refresh_token);
        }
        return data?.access_token || null;
      } catch {
        return null;
      } finally {
        inflightRefresh = null;
      }
    })();
  }
  return inflightRefresh;
};

const request = async (method, path, data = undefined, { allowRetry = true } = {}) => {
  const isAuthPath =
    path === '/auth/login' || path === '/auth/register' || path === '/auth/refresh';

  const headers = {
    ...getAuthHeaders(),
  };
  if (data !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
    body: data !== undefined ? JSON.stringify(data) : undefined,
  });

  if (response.status === 401 && allowRetry && !isAuthPath) {
    const newAccessToken = await refreshAccessToken();
    if (newAccessToken) {
      return request(method, path, data, { allowRetry: false });
    }
  }

  if (response.status === 204) {
    return null;
  }

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const message = formatErrorDetail(payload, `Request failed (${response.status})`);
    throw new ApiError(message, response.status, payload);
  }
  return payload;
};

export const apiClient = {
  get: (path) => request('GET', path),
  post: (path, data) => request('POST', path, data),
  put: (path, data) => request('PUT', path, data),
  patch: (path, data) => request('PATCH', path, data),
  delete: (path) => request('DELETE', path),
};

export const authApi = {
  login: (credentials) => apiClient.post('/auth/login', credentials),
  register: (data) =>
    apiClient.post('/auth/register', {
      ...data,
      latitude: data.latitude ?? 12.9716,
      longitude: data.longitude ?? 77.5946,
      accepted_categories: data.accepted_categories ?? [],
    }),
  getMe: () => apiClient.get('/auth/me'),
  refresh: (refresh_token) => apiClient.post('/auth/refresh', { refresh_token }),
};

export const providerApi = {
  getBatches: () => apiClient.get('/provider/batches'),
  createBatch: (data) => apiClient.post('/provider/batches', data),
  verifyHandover: (allocationId, payload) =>
    apiClient.post(`/provider/allocations/${allocationId}/handover`, payload),
  reportNoShow: (allocationId, payload) =>
    apiClient.post(`/provider/allocations/${allocationId}/no-show`, payload),
  submitFeedback: (allocationId, payload) =>
    apiClient.post(`/provider/allocations/${allocationId}/feedback`, payload),
  getNotifications: () => apiClient.get('/provider/notifications'),
};

export const takerApi = {
  getFeed: () => apiClient.get('/taker/feed'),
  requestBatch: (batchId, payload) =>
    apiClient.post(`/taker/batches/${batchId}/request`, payload),
  getMyActivity: () => apiClient.get('/taker/my-activity'),
  confirmAllocation: (allocationId) =>
    apiClient.post(`/taker/allocations/${allocationId}/confirm`),
  declineAllocation: (allocationId, payload = {}) =>
    apiClient.post(`/taker/allocations/${allocationId}/decline`, payload),
  submitFeedback: (allocationId, payload) =>
    apiClient.post(`/taker/allocations/${allocationId}/feedback`, payload),
  getNotifications: () => apiClient.get('/taker/notifications'),
};

export const adminApi = {
  getLive: () => apiClient.get('/admin/live'),
  getEngineConfig: () => apiClient.get('/admin/engine-config'),
  updateEngineConfig: (payload) => apiClient.put('/admin/engine-config', payload),
  toggleBatchPause: (batchId, reason = '') =>
    apiClient.post(`/admin/batches/${batchId}/toggle-pause`, reason ? { reason } : {}),
  forceAllocate: (batchId, reason = '') =>
    apiClient.post(`/admin/batches/${batchId}/force-allocate`, reason ? { reason } : {}),
  manualAssign: (batchId, payload) =>
    apiClient.post(`/admin/batches/${batchId}/manual-assign`, payload),
  getAuditLogs: (limit = 100) => apiClient.get(`/admin/audit-logs?limit=${limit}`),
  getUsers: () => apiClient.get('/admin/users'),
  toggleUserActive: (userId, reason = '') =>
    apiClient.patch(`/admin/users/${userId}/toggle-active`, reason ? { reason } : {}),
};
