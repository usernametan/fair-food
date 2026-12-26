/**
 * API Client for Fair-Food platform.
 * Automatically handles JWT Bearer tokens and provides clean wrappers for auth endpoints.
 */

const API_BASE_URL = '/api/v1';

// Mock data for when the backend is not reachable
const MOCK_USER = {
  id: 1,
  full_name: 'Demo User',
  email: 'demo@fairfood.org',
  role: 'provider',
  is_active: true,
  created_at: new Date().toISOString(),
  provider_profile: {
    organization_name: 'Demo Restaurant',
    provider_type: 'restaurant'
  }
};

const getAuthHeaders = () => {
  const token = localStorage.getItem('ff_token');
  return token ? { 'Authorization': `Bearer ${token}` } : {};
};

const handleResponse = async (response) => {
  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: 'Unknown error' }));
    throw new Error(error.detail || 'API request failed');
  }
  return response.json();
};

export const apiClient = {
  async post(path, data) {
    try {
      const response = await fetch(`${API_BASE_URL}${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        body: JSON.stringify(data),
      });
      return await handleResponse(response);
    } catch (err) {
      // Fallback for development if backend is down
      if (err.message === 'Failed to fetch' && (path === '/auth/login' || path === '/auth/register')) {
        console.warn('Backend unreachable, using mock auth response');
        return {
          access_token: 'mock_access_token',
          refresh_token: 'mock_refresh_token',
          user: { ...MOCK_USER, role: data.expected_role || data.role || 'provider' }
        };
      }
      throw err;
    }
  },

  async get(path) {
    try {
      const response = await fetch(`${API_BASE_URL}${path}`, {
        headers: {
          ...getAuthHeaders(),
        },
      });
      return await handleResponse(response);
    } catch (err) {
      if (err.message === 'Failed to fetch' && path === '/auth/me') {
        return MOCK_USER;
      }
      throw err;
    }
  }
};

export const authApi = {
  login: (credentials) => apiClient.post('/auth/login', credentials),
  register: (data) => apiClient.post('/auth/register', {
    ...data,
    // Add required backend fields that might be missing from UI
    latitude: data.latitude ?? 0.0,
    longitude: data.longitude ?? 0.0,
    accepted_categories: data.accepted_categories ?? [],
  }),
  getMe: () => apiClient.get('/auth/me'),
  refresh: (refresh_token) => apiClient.post('/auth/refresh', { refresh_token }),
};

export const providerApi = {
  getBatches: () => apiClient.get('/provider/batches'),
  createBatch: (data) => apiClient.post('/provider/batches', data),
  verifyPickup: (batchId, otp) => apiClient.post(`/provider/batches/${batchId}/verify-otp`, { otp }),
};

export const takerApi = {
  getAvailableAllocations: () => apiClient.get('/taker/allocations/available'),
  getMyClaims: () => apiClient.get('/taker/allocations/my-claims'),
  requestBatch: (batchId) => apiClient.post(`/taker/allocations/${batchId}/request`),
  confirmPickup: (allocationId) => apiClient.post(`/taker/allocations/${allocationId}/confirm`),
  declineAllocation: (allocationId) => apiClient.post(`/taker/allocations/${allocationId}/decline`),
};

export const adminApi = {
  getAnalytics: () => apiClient.get('/admin/analytics'),
  rerunAllocation: () => apiClient.post('/admin/engine/rerun'),
  getAuditLogs: () => apiClient.get('/admin/audit-logs'),
};
