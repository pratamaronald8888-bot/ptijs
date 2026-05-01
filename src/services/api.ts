// API configuration and client service for communicating with backend
const normalizeBaseUrl = (value?: string | null): string => {
  if (!value) {
    return '';
  }

  return value.replace(/\/+$/, '');
};

const isUnsafeProductionApiHost = (value?: string | null): boolean => {
  if (!value) {
    return false;
  }

  try {
    const parsed = new URL(value);
    return ['localhost', '127.0.0.1', '0.0.0.0'].includes(parsed.hostname);
  } catch {
    return false;
  }
};

const configuredApiBaseUrl = normalizeBaseUrl(import.meta.env.VITE_API_URL);
const API_BASE_URL =
  import.meta.env.PROD && isUnsafeProductionApiHost(configuredApiBaseUrl)
    ? ''
    : configuredApiBaseUrl;
export const AUTH_STATE_EVENT = 'ptijs:auth-state';
export const AUTH_STORAGE_EVENT = 'ptijs:auth-storage';
const AUTH_TOKEN_KEY = 'auth_token';
const AUTH_USER_KEY = 'user';
const AUTH_SYNC_KEY = 'ptijs:auth-sync';
const AUTH_STORAGE_MODE = 'cookie-session';

type AuthEventDetail = {
  type: 'login' | 'logout' | 'unauthorized' | 'forbidden';
  status?: number;
  url?: string;
};

type StorageAreaName = 'localStorage' | 'sessionStorage';

const getBrowserStorage = (area: StorageAreaName): Storage | null => {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    return window[area];
  } catch {
    return null;
  }
};

const safeStorageRead = (area: StorageAreaName, key: string): string | null => {
  const storage = getBrowserStorage(area);
  if (!storage) {
    return null;
  }

  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
};

const safeStorageWrite = (area: StorageAreaName, key: string, value: string) => {
  const storage = getBrowserStorage(area);
  if (!storage) {
    return;
  }

  try {
    storage.setItem(key, value);
  } catch {
    // Ignore storage failures to avoid breaking navigation on restricted browsers.
  }
};

const safeStorageRemove = (area: StorageAreaName, key: string) => {
  const storage = getBrowserStorage(area);
  if (!storage) {
    return;
  }

  try {
    storage.removeItem(key);
  } catch {
    // Ignore storage failures to keep logout best-effort.
  }
};

const authStorage = {
  get(key: string): string | null {
    const sessionValue = safeStorageRead('sessionStorage', key);
    if (sessionValue) {
      return sessionValue;
    }

    const legacyValue = safeStorageRead('localStorage', key);
    if (!legacyValue) {
      return null;
    }

    // Keep tokens out of persistent storage when upgrading older sessions.
    safeStorageWrite('sessionStorage', key, legacyValue);
    safeStorageRemove('localStorage', key);
    return legacyValue;
  },
  set(key: string, value: string) {
    safeStorageWrite('sessionStorage', key, value);
    safeStorageRemove('localStorage', key);
  },
  remove(key: string) {
    safeStorageRemove('sessionStorage', key);
    safeStorageRemove('localStorage', key);
  },
};

const nonSensitiveStorage = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Ignore storage failures to avoid breaking navigation on restricted browsers.
    }
  },
  remove(key: string) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore storage failures to keep logout best-effort.
    }
  },
};

export const buildApiUrl = (path: string): string => {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return API_BASE_URL ? `${API_BASE_URL}${normalizedPath}` : normalizedPath;
};

const withDefaultCredentials = (init?: RequestInit): RequestInit => ({
  credentials: 'include',
  ...init,
});

const dispatchAuthStorageEvent = () => {
  if (typeof window === 'undefined') {
    return;
  }

  nonSensitiveStorage.set(AUTH_SYNC_KEY, JSON.stringify({
    ts: Date.now(),
    mode: AUTH_STORAGE_MODE,
  }));
  window.dispatchEvent(new Event(AUTH_STORAGE_EVENT));
};

const clearAuthStorage = () => {
  authStorage.remove(AUTH_TOKEN_KEY);
  authStorage.remove(AUTH_USER_KEY);
  dispatchAuthStorageEvent();
};

const dispatchAuthStateEvent = (detail: AuthEventDetail) => {
  if (typeof window === 'undefined') {
    return;
  }

  window.dispatchEvent(new CustomEvent(AUTH_STATE_EVENT, { detail }));
};

const shouldIgnoreAuthRedirect = (url: string) => {
  return url.includes('/api/auth/login') || url.includes('/api/auth/register');
};

const parseJwtPayload = (token: string): Record<string, unknown> | null => {
  const parts = token.split('.');
  if (parts.length !== 3) {
    return null;
  }

  try {
    const normalizedPayload = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const paddedPayload = normalizedPayload.padEnd(Math.ceil(normalizedPayload.length / 4) * 4, '=');
    const decoded = atob(paddedPayload);
    return JSON.parse(decoded) as Record<string, unknown>;
  } catch {
    return null;
  }
};

const isTokenExpired = (token: string): boolean => {
  const payload = parseJwtPayload(token);
  const exp = typeof payload?.exp === 'number' ? payload.exp : null;

  if (!exp) {
    return false;
  }

  return Date.now() >= exp * 1000;
};

const hasUsableSession = (): boolean => {
  const user = authStorage.get(AUTH_USER_KEY);

  if (!user) {
    return false;
  }

  const token = authStorage.get(AUTH_TOKEN_KEY);
  if (token && isTokenExpired(token)) {
    authStorage.remove(AUTH_TOKEN_KEY);
    dispatchAuthStorageEvent();
  }

  try {
    JSON.parse(user);
    return true;
  } catch {
    clearAuthStorage();
    return false;
  }
};

const fetchWithAuthAwareness = async (input: string, init?: RequestInit) => {
  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(() => controller.abort(), 15000);
  let response: Response;
  const hasExplicitContentType =
    init?.headers instanceof Headers
      ? init.headers.has('Content-Type')
      : Array.isArray(init?.headers)
        ? init.headers.some(([key]) => String(key).toLowerCase() === 'content-type')
        : Object.keys(init?.headers || {}).some((key) => key.toLowerCase() === 'content-type');
  const shouldAddJsonContentType =
    !hasExplicitContentType &&
    typeof init?.body === 'string';
  const normalizedHeaders = {
    ...(init?.headers || {}),
    ...(shouldAddJsonContentType ? { 'Content-Type': 'application/json' } : {}),
  };

  try {
    response = await fetch(input, withDefaultCredentials({
      ...init,
      headers: normalizedHeaders,
      signal: init?.signal || controller.signal,
    }));
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error('Server terlalu lama merespons. Silakan coba lagi.');
    }

    throw new Error('Tidak dapat terhubung ke server. Periksa koneksi atau konfigurasi API.');
  } finally {
    globalThis.clearTimeout(timeoutId);
  }

  if (!shouldIgnoreAuthRedirect(input)) {
    if (response.status === 401) {
      clearAuthStorage();
      dispatchAuthStateEvent({ type: 'unauthorized', status: 401, url: input });
    } else if (response.status === 403) {
      dispatchAuthStateEvent({ type: 'forbidden', status: 403, url: input });
    }
  }

  return response;
};

export const getAssetUrl = (assetPath?: string | null): string => {
  if (!assetPath) {
    return '';
  }

  if (/^https?:\/\//i.test(assetPath)) {
    return assetPath;
  }

  return buildApiUrl(assetPath);
};

const syncStoredUser = (userData: Record<string, unknown>) => {
  const user = authStorage.get(AUTH_USER_KEY);
  if (!user) {
    return;
  }

  try {
    authStorage.set(AUTH_USER_KEY, JSON.stringify({ ...JSON.parse(user), ...userData }));
  } catch {
    clearAuthStorage();
  }
};

const getToken = (): string | null => {
  const token = authStorage.get(AUTH_TOKEN_KEY);
  if (!token) {
    return null;
  }

  if (isTokenExpired(token)) {
    authStorage.remove(AUTH_TOKEN_KEY);
    dispatchAuthStorageEvent();
    return null;
  }

  return token;
};

const fetchProtectedObjectUrl = async (path: string): Promise<string> => {
  const token = getToken();
  const response = await fetchWithAuthAwareness(buildApiUrl(path), {
    method: 'GET',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (!response.ok) {
    let message = 'Gagal memuat file yang dilindungi.';
    try {
      const data = await response.json();
      message = data.message || message;
    } catch {
      // ignore json parse failure for binary/file responses
    }
    throw new Error(message);
  }

  const blob = await response.blob();
  return URL.createObjectURL(blob);
};

// Helper to set headers with auth token
const getHeaders = (additionalHeaders: Record<string, string> = {}): Record<string, string> => {
  const token = getToken();
  const headers: Record<string, string> = {
    ...additionalHeaders,
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  return headers;
};

// Helper to handle API errors
const handleError = (error: unknown): never => {
  if (error instanceof Error) {
    throw new Error(error.message);
  }
  if (typeof error === 'object' && error !== null && 'response' in error) {
    const err = error as { response?: { data?: { message?: string } } };
    if (err.response?.data?.message) {
      throw new Error(err.response.data.message);
    }
  }
  throw new Error('Terjadi kesalahan.');
};

// AUTHENTICATION ENDPOINTS
export const authAPI = {
  getToken,

  // Login
  login: async (identifier: string, password: string) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl('/api/auth/login'), {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ email: identifier, password }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Login gagal.');
      }

      if (data.data?.user) {
        authStorage.set(AUTH_USER_KEY, JSON.stringify(data.data.user));
        dispatchAuthStorageEvent();
        dispatchAuthStateEvent({ type: 'login' });
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  // Register
  register: async (userData: Record<string, string | unknown>) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl('/api/auth/register'), {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(userData),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Registrasi gagal.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  // Logout
  logout: () => {
    void fetchWithAuthAwareness(buildApiUrl('/api/auth/logout'), {
      method: 'POST',
      headers: getHeaders(),
    }).catch(() => {
      // Ignore logout network failures and still clear local auth state.
    });
    clearAuthStorage();
    dispatchAuthStateEvent({ type: 'logout' });
  },

  // Get stored user from the current authenticated browser session
  getStoredUser: () => {
    const user = authStorage.get(AUTH_USER_KEY);
    if (!user) {
      return null;
    }

    try {
      return JSON.parse(user);
    } catch {
      clearAuthStorage();
      return null;
    }
  },

  // Check if user is logged in
  isLoggedIn: () => {
    return hasUsableSession();
  },

  hasUsableSession,
  getStorageMode: () => AUTH_STORAGE_MODE,

  getHomeRoute: (role?: string) => {
    return role === 'admin' ? '/dashboard' : '/member';
  },
};

// USER ENDPOINTS
export const userAPI = {
  // Get my profile
  getMyProfile: async () => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/users/me?_t=${Date.now()}`), {
        method: 'GET',
        headers: getHeaders(),
        cache: 'no-store',
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil profil.');
      }

      if (data.data?.user) {
        syncStoredUser(data.data.user);
      }

      return data.data.user;
    } catch (error) {
      throw error;
    }
  },

  getMySummary: async () => {
    const response = await fetchWithAuthAwareness(buildApiUrl(`/api/users/me/summary?_t=${Date.now()}`), {
      method: 'GET',
      headers: getHeaders(),
      cache: 'no-store',
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Gagal mengambil ringkasan member.');
    }

    if (data.data?.profile) {
      syncStoredUser(data.data.profile);
    }

    return data.data;
  },

  // Get all users (admin only)
  getAllUsers: async (filters: Record<string, string | number | undefined> = {}) => {
    try {
      const params = new URLSearchParams();
      if (filters.search) params.append('search', String(filters.search));
      if (filters.role) params.append('role', String(filters.role));
      if (filters.status) params.append('status', String(filters.status));
      if (filters.page) params.append('page', String(filters.page));
      if (filters.limit) params.append('limit', String(filters.limit));

      const response = await fetchWithAuthAwareness(
        buildApiUrl(`/api/users?${params.toString()}`),
        {
          method: 'GET',
          headers: getHeaders(),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil daftar user.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  // Get user by ID
  getUserById: async (userId: string | number) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/users/${userId}`), {
        method: 'GET',
        headers: getHeaders(),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil data user.');
      }

      return data.data.user;
    } catch (error) {
      throw error;
    }
  },

  // Create user (admin only)
  createUser: async (userData: Record<string, unknown>) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/users`), {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(userData),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal membuat user.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  // Update user
  updateUser: async (userId: string | number, updateData: Record<string, unknown>) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/users/${userId}`), {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify(updateData),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal memperbarui user.');
      }

      if (data.data?.user) {
        syncStoredUser(data.data.user);
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  // Upload or replace profile picture
  uploadProfilePicture: async (userId: string | number, file: File) => {
    try {
      const formData = new FormData();
      formData.append('profile_picture', file);

      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/users/${userId}/profile-picture`), {
        method: 'POST',
        headers: getToken() ? { Authorization: `Bearer ${getToken()}` } : {},
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengunggah foto profil.');
      }

      if (data.data?.user) {
        syncStoredUser(data.data.user);
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  // Delete profile picture
  deleteProfilePicture: async (userId: string | number) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/users/${userId}/profile-picture`), {
        method: 'DELETE',
        headers: getHeaders(),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal menghapus foto profil.');
      }

      if (data.data?.user) {
        syncStoredUser(data.data.user);
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  // Deactivate user (admin only)
  deactivateUser: async (userId: string | number) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/users/${userId}/deactivate`), {
        method: 'PUT',
        headers: getHeaders(),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal menonaktifkan user.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  activateUser: async (userId: string | number) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/users/${userId}/activate`), {
        method: 'PUT',
        headers: getHeaders(),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengaktifkan user.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  exportApplicationData: async (password: string) => {
    const response = await fetchWithAuthAwareness(buildApiUrl(`/api/users/admin/settings/export`), {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ password }),
    });

    if (!response.ok) {
      let message = 'Gagal mengekspor data aplikasi.';
      try {
        const errorData = await response.json();
        message = errorData.message || message;
      } catch {
        // ignore
      }
      throw new Error(message);
    }

    const blob = await response.blob();
    const disposition = response.headers.get('Content-Disposition') || '';
    const fileNameMatch = disposition.match(/filename=\"([^\"]+)\"/i);

    return {
      blob,
      fileName: fileNameMatch?.[1] || `ptijs-backup-${Date.now()}.json`,
    };
  },

  resetApplicationData: async (password: string) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/users/admin/settings/reset`), {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ password }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mereset data aplikasi.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  updateMyPassword: async (currentPassword: string, newPassword: string) => {
    const response = await fetchWithAuthAwareness(buildApiUrl(`/api/users/me/password`), {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify({
        current_password: currentPassword,
        new_password: newPassword,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Gagal memperbarui password.');
    }

    return data.data;
  },

};

export const adminAPI = {
  getAuditLog: async ({ days = 14, limit = 50, action = '', status = '', actor = '' } = {}) => {
    const params = new URLSearchParams();
    params.append('days', String(days));
    params.append('limit', String(limit));
    if (action) params.append('action', String(action));
    if (status) params.append('status', String(status));
    if (actor) params.append('actor', String(actor));

    const response = await fetchWithAuthAwareness(buildApiUrl(`/api/admin/audit-log?${params.toString()}`), {
      method: 'GET',
      headers: getHeaders(),
      cache: 'no-store',
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Gagal mengambil aktivitas admin.');
    }

    return data.data;
  },

  getSettings: async () => {
    const response = await fetchWithAuthAwareness(buildApiUrl(`/api/admin/settings`), {
      method: 'GET',
      headers: getHeaders(),
      cache: 'no-store',
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Gagal mengambil pengaturan admin.');
    }

    return data.data;
  },

  updateSettings: async (settings: Record<string, unknown>) => {
    const response = await fetchWithAuthAwareness(buildApiUrl(`/api/admin/settings`), {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(settings),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Gagal menyimpan pengaturan admin.');
    }

    return data.data;
  },

  exportOperationalCsv: async (resource: string, limit = 5000) => {
    const params = new URLSearchParams();
    params.append('limit', String(limit));

    const response = await fetchWithAuthAwareness(buildApiUrl(`/api/admin/exports/${resource}.csv?${params.toString()}`), {
      method: 'GET',
      headers: getHeaders(),
    });

    if (!response.ok) {
      let message = 'Gagal export CSV operasional.';
      try {
        const errorData = await response.json();
        message = errorData.message || message;
      } catch {
        // ignore
      }
      throw new Error(message);
    }

    const blob = await response.blob();
    const disposition = response.headers.get('Content-Disposition') || '';
    const fileNameMatch = disposition.match(/filename=\"([^\"]+)\"/i);

    return {
      blob,
      fileName: fileNameMatch?.[1] || `ptijs-${resource}-${Date.now()}.csv`,
    };
  },

  getUpcomingBirthdays: async (limit = 7) => {
    try {
      const params = new URLSearchParams();
      params.append('limit', String(limit));

      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/admin/members/upcoming-birthdays?${params.toString()}`), {
        method: 'GET',
        headers: getHeaders(),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil daftar ulang tahun terdekat.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  getWhatsappStatus: async () => {
    const response = await fetchWithAuthAwareness(buildApiUrl(`/api/admin/whatsapp/status?_t=${Date.now()}`), {
      method: 'GET',
      headers: getHeaders(),
      cache: 'no-store',
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || 'Gagal mengambil status WhatsApp.');
    }
    return data.data;
  },

  getWhatsappBroadcasts: async () => {
    const response = await fetchWithAuthAwareness(buildApiUrl(`/api/admin/whatsapp/broadcasts?_t=${Date.now()}`), {
      method: 'GET',
      headers: getHeaders(),
      cache: 'no-store',
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || 'Gagal mengambil broadcast WhatsApp.');
    }
    return data.data;
  },

  getWhatsappMessages: async (broadcastId?: number) => {
    const query = new URLSearchParams();
    query.set('_t', String(Date.now()));
    if (broadcastId) {
      query.set('broadcast_id', String(broadcastId));
    }

    const response = await fetchWithAuthAwareness(buildApiUrl(`/api/admin/whatsapp/messages?${query.toString()}`), {
      method: 'GET',
      headers: getHeaders(),
      cache: 'no-store',
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || 'Gagal mengambil pesan WhatsApp.');
    }
    return data.data;
  },

  getWhatsappRecipients: async (params?: { search?: string; limit?: number }) => {
    const query = new URLSearchParams();
    query.set('_t', String(Date.now()));
    if (params?.search) {
      query.set('search', params.search);
    }
    if (params?.limit) {
      query.set('limit', String(params.limit));
    }

    const response = await fetchWithAuthAwareness(buildApiUrl(`/api/admin/whatsapp/recipients?${query.toString()}`), {
      method: 'GET',
      headers: getHeaders(),
      cache: 'no-store',
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || 'Gagal mengambil penerima WhatsApp.');
    }
    return data.data;
  },

  createWhatsappBroadcast: async (payload: Record<string, unknown>) => {
    const response = await fetchWithAuthAwareness(buildApiUrl(`/api/admin/whatsapp/broadcasts`), {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || 'Gagal membuat broadcast WhatsApp.');
    }
    return data.data;
  },

  processWhatsappQueue: async () => {
    const response = await fetchWithAuthAwareness(buildApiUrl(`/api/admin/whatsapp/process-queue`), {
      method: 'POST',
      headers: getHeaders(),
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || 'Gagal memproses queue WhatsApp.');
    }
    return data.data;
  },

  getMonitoringSummary: async () => {
    const response = await fetchWithAuthAwareness(buildApiUrl(`/api/admin/monitoring/summary`), {
      method: 'GET',
      headers: getHeaders(),
      cache: 'no-store',
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Gagal mengambil ringkasan monitoring.');
    }

    return data.data;
  },

  getMonitoringRecentIssues: async () => {
    const response = await fetchWithAuthAwareness(buildApiUrl(`/api/admin/monitoring/recent-issues`), {
      method: 'GET',
      headers: getHeaders(),
      cache: 'no-store',
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Gagal mengambil isu terbaru monitoring.');
    }

    return data.data;
  },

  getMonitoringHealth: async () => {
    const response = await fetchWithAuthAwareness(buildApiUrl(`/api/admin/monitoring/health`), {
      method: 'GET',
      headers: getHeaders(),
      cache: 'no-store',
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Gagal mengambil status kesehatan monitoring.');
    }

    return data.data;
  },
};

// ATTENDANCE ENDPOINTS
export const attendanceAPI = {
  // Start attendance session (admin only)
  startSession: async (sessionData: Record<string, unknown>) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/attendance/sessions/start`), {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(sessionData),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal memulai sesi.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  // Get active attendance session
  getActiveSession: async () => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl('/api/attendance/sessions/active'), {
        method: 'GET',
        headers: getHeaders(),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Belum ada sesi aktif.');
      }

      return data.data?.session || null;
    } catch (error) {
      throw error;
    }
  },

  rotateActiveSessionQr: async () => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl('/api/attendance/sessions/active/rotate-qr'), {
        method: 'POST',
        headers: getHeaders(),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal merotasi QR sesi aktif.');
      }

      return data.data?.session || null;
    } catch (error) {
      throw error;
    }
  },

  // Get all sessions (admin)
  getAllSessions: async (filters: Record<string, string | number | undefined> = {}) => {
    try {
      const params = new URLSearchParams();
      if (filters.page) params.append('page', String(filters.page));
      if (filters.limit) params.append('limit', String(filters.limit));

      const response = await fetchWithAuthAwareness(
        buildApiUrl(`/api/attendance/sessions?${params.toString()}`),
        {
          method: 'GET',
          headers: getHeaders(),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil daftar sesi.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  getAnalyticsOverview: async (filters: Record<string, string | number | undefined | null> = {}) => {
    try {
      const params = new URLSearchParams();
      if (filters.start_date) params.append('start_date', String(filters.start_date));
      if (filters.end_date) params.append('end_date', String(filters.end_date));
      if (filters.session_id) params.append('session_id', String(filters.session_id));
      if (filters.group_by) params.append('group_by', String(filters.group_by));

      const response = await fetchWithAuthAwareness(
        buildApiUrl(`/api/attendance/analytics/overview?${params.toString()}`),
        {
          method: 'GET',
          headers: getHeaders(),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil ringkasan analitik kehadiran.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  // Close attendance session (admin only)
  closeSession: async (sessionId: string | number, payload: Record<string, unknown> = {}) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/attendance/sessions/${sessionId}/close`), {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal menutup sesi.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  // Record manual attendance (admin only)
  recordManualAttendance: async (attendanceData: Record<string, unknown>) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/attendance/manual`), {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(attendanceData),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mencatat kehadiran.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  // Record QR attendance
  recordQRAttendance: async (sessionId: string | number, memberId: string | number, qrToken: string) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/attendance/qr/${sessionId}`), {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ member_id: memberId, qr_token: qrToken }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mencatat kehadiran QR.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  // Get attendance records for a session (admin)
  getSessionAttendance: async (sessionId: string | number, filters: Record<string, string | number | undefined> = {}) => {
    try {
      const params = new URLSearchParams();
      if (filters.page) params.append('page', String(filters.page));
      if (filters.limit) params.append('limit', String(filters.limit));

      const response = await fetchWithAuthAwareness(
        buildApiUrl(`/api/attendance/sessions/${sessionId}/attendance?${params.toString()}`),
        {
          method: 'GET',
          headers: getHeaders(),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil catatan kehadiran.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  overrideAttendanceStatus: async (
    sessionId: string | number,
    recordId: string | number,
    attendanceType: 'on_time' | 'late'
  ) => {
    try {
      const response = await fetchWithAuthAwareness(
        buildApiUrl(`/api/attendance/sessions/${sessionId}/attendance/${recordId}/status`),
        {
          method: 'PUT',
          headers: getHeaders(),
          body: JSON.stringify({ attendance_type: attendanceType }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal memperbarui status kehadiran.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  cancelSession: async (sessionId: string | number, payload: Record<string, unknown> = {}) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/attendance/sessions/${sessionId}/cancel`), {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal membatalkan sesi.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  // Delete a live attendance record (admin)
  deleteSessionAttendanceRecord: async (sessionId: string | number, recordId: string | number) => {
    try {
      const response = await fetchWithAuthAwareness(
        buildApiUrl(`/api/attendance/sessions/${sessionId}/attendance/${recordId}`),
        {
          method: 'DELETE',
          headers: getHeaders(),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal menghapus catatan kehadiran.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  // Get member's attendance history
  getMemberHistory: async (filters: Record<string, string | number | undefined> = {}) => {
    try {
      const params = new URLSearchParams();
      if (filters.month) params.append('month', String(filters.month));
      if (filters.year) params.append('year', String(filters.year));
      if (filters.page) params.append('page', String(filters.page));
      if (filters.limit) params.append('limit', String(filters.limit));
      params.append('_t', String(Date.now()));

      const response = await fetchWithAuthAwareness(
        buildApiUrl(`/api/attendance/me/history?${params.toString()}`),
        {
          method: 'GET',
          headers: getHeaders(),
          cache: 'no-store',
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil riwayat kehadiran.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },
};

// SADHU STREAKS ENDPOINTS
export const streaksAPI = {
    // Get current user's streak
    getMyStreak: async () => {
      try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/streaks/me?_t=${Date.now()}`), {
          method: 'GET',
          headers: getHeaders(),
          cache: 'no-store',
        });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil streak.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
    },

    // Get leaderboard summary for current member
    getLeaderboard: async (limit = 10) => {
      try {
        const response = await fetchWithAuthAwareness(buildApiUrl(`/api/streaks/leaderboard?limit=${limit}`), {
          method: 'GET',
          headers: getHeaders(),
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || 'Gagal mengambil leaderboard.');
        }

        return data.data;
      } catch (error) {
        throw error;
      }
    },
  
    // Get top streaks / leaderboard
    getTopStreaks: async (limit = 10) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/streaks/top/${limit}`), {
        method: 'GET',
        headers: getHeaders(),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil streak teratas.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  // Get all streaks (admin only)
  getAllStreaks: async (filters: Record<string, string | number | undefined> = {}) => {
    try {
      const params = new URLSearchParams();
      if (filters.page) params.append('page', String(filters.page));
      if (filters.limit) params.append('limit', String(filters.limit));

      const response = await fetchWithAuthAwareness(
        buildApiUrl(`/api/streaks?${params.toString()}`),
        {
          method: 'GET',
          headers: getHeaders(),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil daftar streak.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  // Reset streak
  resetStreak: async () => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/streaks/reset`), {
        method: 'POST',
        headers: getHeaders(),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mereset streak.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  useLifePoint: async (missedSessionId: string | number) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/streaks/life-points/use`), {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ missed_session_id: missedSessionId }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal menggunakan Life Point.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  declineLifePoint: async (missedSessionId: string | number) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/streaks/life-points/decline`), {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ missed_session_id: missedSessionId }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal menolak Life Point.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  getLifePointSettings: async () => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/streaks/admin/settings`), {
        method: 'GET',
        headers: getHeaders(),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil pengaturan Life Point.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  updateLifePointSettings: async (payload: { life_point_enabled?: boolean; late_streak_mode?: "stuck" | "lose_point" | "reset_to_zero" }) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/streaks/admin/settings`), {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal memperbarui pengaturan Life Point.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  recalculateStreaks: async () => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/streaks/admin/recalculate`), {
        method: 'POST',
        headers: getHeaders(),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal menghitung ulang streak.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },
};

// SERVICE POINTS ENDPOINTS
export const servicePointsAPI = {
  // Get current member's service points
  getMyPoints: async () => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/service-points/me`), {
        method: 'GET',
        headers: getHeaders(),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil service point.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  // Get service points history / transactions
  getPointsHistory: async (filters: Record<string, string | number | undefined> = {}) => {
    try {
      const params = new URLSearchParams();
      if (filters.page) params.append('page', String(filters.page));
      if (filters.limit) params.append('limit', String(filters.limit));

      const response = await fetchWithAuthAwareness(
        buildApiUrl(`/api/service-points/me/history?${params.toString()}`),
        {
          method: 'GET',
          headers: getHeaders(),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil riwayat point.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  // Claim a reward
  claimReward: async (rewardId: string | number, costPoints: number) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/service-points/claim`), {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ reward_id: rewardId, cost_points: costPoints }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal klaim reward.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  // Claim reward for a member (admin only)
  adminClaimReward: async (userId: string | number, rewardName: string, costPoints: number) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/service-points/admin/claim`), {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({
          user_id: userId,
          reward_name: rewardName,
          cost_points: costPoints,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal klaim reward.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  requestRewardClaim: async (rewardName: string, costPoints: number, requestNotes?: string) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/service-points/request`), {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({
          reward_name: rewardName,
          cost_points: costPoints,
          request_notes: requestNotes || null,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengajukan klaim reward.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  getMyRewardRequests: async () => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/service-points/me/requests`), {
        method: 'GET',
        headers: getHeaders(),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil pengajuan saya.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  getAllRewardRequests: async () => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/service-points/requests`), {
        method: 'GET',
        headers: getHeaders(),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil pengajuan reward.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  approveRewardRequest: async (requestId: string | number, adminNotes?: string) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/service-points/requests/${requestId}/approve`), {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ admin_notes: adminNotes || null }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal menyetujui pengajuan reward.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  rejectRewardRequest: async (requestId: string | number, adminNotes?: string) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/service-points/requests/${requestId}/reject`), {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ admin_notes: adminNotes || null }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal menolak pengajuan reward.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  // Get reward catalog
  getRewardCatalog: async () => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/service-points/rewards/catalog`), {
        method: 'GET',
        headers: getHeaders(),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil katalog reward.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  // Get top earners / leaderboard
  getTopEarners: async (limit = 10) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/service-points/leaderboard/${limit}`), {
        method: 'GET',
        headers: getHeaders(),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil peraih point teratas.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  // Get all members' service points (admin only)
  getAllPoints: async (filters: Record<string, string | number | undefined> = {}) => {
    try {
      const params = new URLSearchParams();
      if (filters.page) params.append('page', String(filters.page));
      if (filters.limit) params.append('limit', String(filters.limit));

      const response = await fetchWithAuthAwareness(
        buildApiUrl(`/api/service-points?${params.toString()}`),
        {
          method: 'GET',
          headers: getHeaders(),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil semua service point.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },
};

// EVENTS ENDPOINTS
export const eventsAPI = {
  // Get public published events
  getPublishedEvents: async () => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/events?_t=${Date.now()}`), {
        method: 'GET',
        cache: 'no-store',
        headers: getHeaders(),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil daftar event.');
      }

      return data.data.events;
    } catch (error) {
      throw error;
    }
  },

  // Get member's registered events summary (if available)
  getMyRegisteredEvents: async () => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/events/me`), {
        method: 'GET',
        headers: getHeaders(),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil event saya.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  getMyEventReview: async (eventId: string | number) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/events/${eventId}/review/me`), {
        method: 'GET',
        headers: getHeaders(),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil review event saya.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  saveMyEventReview: async (eventId: string | number, payload: Record<string, unknown>) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/events/${eventId}/review`), {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal menyimpan review event.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  getAllEventsAdmin: async () => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/events/admin/all?_t=${Date.now()}`), {
        method: 'GET',
        cache: 'no-store',
        headers: getHeaders(),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil event admin.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  getEventReviewsAdmin: async (eventId: string | number) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/events/admin/${eventId}/reviews?_t=${Date.now()}`), {
        method: 'GET',
        headers: getHeaders(),
        cache: 'no-store',
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil review event.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  createEvent: async (eventData: Record<string, unknown> | FormData) => {
    try {
      const isFormData = typeof FormData !== 'undefined' && eventData instanceof FormData;
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/events/admin`), {
        method: 'POST',
        headers: isFormData
          ? (getToken() ? { Authorization: `Bearer ${getToken()}` } : {})
          : getHeaders(),
        body: isFormData ? eventData : JSON.stringify(eventData),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal membuat event.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  updateEvent: async (eventId: string | number, eventData: Record<string, unknown> | FormData) => {
    try {
      const isFormData = typeof FormData !== 'undefined' && eventData instanceof FormData;
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/events/admin/${eventId}`), {
        method: 'PUT',
        headers: isFormData
          ? (getToken() ? { Authorization: `Bearer ${getToken()}` } : {})
          : getHeaders(),
        body: isFormData ? eventData : JSON.stringify(eventData),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal memperbarui event.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  reorderEvents: async (eventIds: Array<string | number>) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/events/admin/reorder`), {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify({ event_ids: eventIds }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengurutkan event.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  deleteEvent: async (eventId: string | number) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/events/admin/${eventId}`), {
        method: 'DELETE',
        headers: getHeaders(),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal menghapus event.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

};

export const announcementsAPI = {
  getPublishedAnnouncements: async (audience?: 'public' | 'member' | 'donor') => {
    try {
      const params = new URLSearchParams();
      params.append('_t', String(Date.now()));
      if (audience) {
        params.append('audience', audience);
      }

      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/announcements?${params.toString()}`), {
        method: 'GET',
        cache: 'no-store',
        headers: getHeaders(),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil pengumuman.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  getAllAnnouncementsAdmin: async () => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/announcements/admin/all?_t=${Date.now()}`), {
        method: 'GET',
        cache: 'no-store',
        headers: getHeaders(),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil pengumuman admin.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  createAnnouncement: async (announcementData: Record<string, unknown> | FormData) => {
    try {
      const isFormData = typeof FormData !== 'undefined' && announcementData instanceof FormData;
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/announcements/admin`), {
        method: 'POST',
        headers: isFormData
          ? (getToken() ? { Authorization: `Bearer ${getToken()}` } : {})
          : getHeaders(),
        body: isFormData ? announcementData : JSON.stringify(announcementData),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal membuat pengumuman.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  updateAnnouncement: async (announcementId: string | number, announcementData: Record<string, unknown> | FormData) => {
    try {
      const isFormData = typeof FormData !== 'undefined' && announcementData instanceof FormData;
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/announcements/admin/${announcementId}`), {
        method: 'PUT',
        headers: isFormData
          ? (getToken() ? { Authorization: `Bearer ${getToken()}` } : {})
          : getHeaders(),
        body: isFormData ? announcementData : JSON.stringify(announcementData),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal memperbarui pengumuman.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  deleteAnnouncement: async (announcementId: string | number) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/announcements/admin/${announcementId}`), {
        method: 'DELETE',
        headers: getHeaders(),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal menghapus pengumuman.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

};

// DONATIONS ENDPOINTS
export const donationAPI = {
  // Create a donation
  createDonation: async (donationData: Record<string, unknown>) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/donations`), {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(donationData),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mencatat donasi.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  // Get my donation history
  getMyDonations: async (filters: Record<string, string | number | undefined> = {}) => {
    try {
      const params = new URLSearchParams();
      if (filters.page) params.append('page', String(filters.page));
      if (filters.limit) params.append('limit', String(filters.limit));
      if (filters.startDate) params.append('startDate', String(filters.startDate));
      if (filters.endDate) params.append('endDate', String(filters.endDate));
      params.append('_t', String(Date.now()));

      const response = await fetchWithAuthAwareness(
        buildApiUrl(`/api/donations/me/history?${params.toString()}`),
        {
          method: 'GET',
          headers: getHeaders(),
          cache: 'no-store',
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil riwayat donasi.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  // Get my donation statistics
  getMyDonationStats: async () => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/donations/me/stats?_t=${Date.now()}`), {
        method: 'GET',
        headers: getHeaders(),
        cache: 'no-store',
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil statistik donasi.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  // Get all donations (admin only)
  getAllDonations: async (filters: Record<string, string | number | undefined> = {}) => {
    try {
      const params = new URLSearchParams();
      if (filters.page) params.append('page', String(filters.page));
      if (filters.limit) params.append('limit', String(filters.limit));

      const response = await fetchWithAuthAwareness(
        buildApiUrl(`/api/donations?${params.toString()}`),
        {
          method: 'GET',
          headers: getHeaders(),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil semua donasi.');
      }

      return {
        rows: Array.isArray(data.data) ? data.data : [],
        pagination: data.pagination || null,
      };
    } catch (error) {
      throw error;
    }
  },

  // Get donation summary (admin only)
  getDonationSummary: async () => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/donations/admin/summary`), {
        method: 'GET',
        headers: getHeaders(),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil ringkasan donasi.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  // Get donations by date range (admin only)
  getDonationsByDateRange: async (startDate: string, endDate: string) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/donations/admin/range`), {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ startDate, endDate }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil donasi berdasarkan rentang tanggal.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  // Get monthly report (admin only)
  getMonthlyReport: async () => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/donations/admin/monthly`), {
        method: 'GET',
        headers: getHeaders(),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil laporan bulanan.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },
};

export const donorAPI = {
  getMyOverview: async () => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/donors/me/overview?_t=${Date.now()}`), {
        method: 'GET',
        headers: getHeaders(),
        cache: 'no-store',
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil ringkasan donatur.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  createStatusRequest: async (requestData: Record<string, unknown>) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/donors/me/request`), {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(requestData),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal membuat pengajuan donatur.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  getMySubmissions: async () => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/donors/me/submissions?_t=${Date.now()}`), {
        method: 'GET',
        headers: getHeaders(),
        cache: 'no-store',
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil pengiriman donatur.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  getMySubmissionProofObjectUrl: async (submissionId: string | number) => {
    return fetchProtectedObjectUrl(`/api/donors/me/submissions/${submissionId}/proof`);
  },

  submitDonationProof: async (formData: FormData) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/donors/me/submissions`), {
        method: 'POST',
        headers: getToken() ? { Authorization: `Bearer ${getToken()}` } : {},
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengirim bukti donasi.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  getMyReminderSettings: async () => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/donors/me/reminder-settings?_t=${Date.now()}`), {
        method: 'GET',
        headers: getHeaders(),
        cache: 'no-store',
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil pengaturan pengingat.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  updateMyReminderSettings: async (payload: Record<string, unknown>) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/donors/me/reminder-settings`), {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal menyimpan pengaturan pengingat.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  getAdminRequests: async () => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/donors/admin/requests?_t=${Date.now()}`), {
        method: 'GET',
        headers: getHeaders(),
        cache: 'no-store',
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil pengajuan donatur.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  getAdminInsights: async (filters: Record<string, string | number | undefined> = {}) => {
    try {
      const params = new URLSearchParams();
      if (filters.range) params.append('range', String(filters.range));
      if (filters.sort_by) params.append('sort_by', String(filters.sort_by));

      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/donors/admin/insights?${params.toString()}&_t=${Date.now()}`), {
        method: 'GET',
        headers: getHeaders(),
        cache: 'no-store',
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil insight donatur.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  reviewAdminRequest: async (requestId: string | number, payload: Record<string, unknown>) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/donors/admin/requests/${requestId}/review`), {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mereview pengajuan donatur.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  getAdminSubmissions: async () => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/donors/admin/submissions?_t=${Date.now()}`), {
        method: 'GET',
        headers: getHeaders(),
        cache: 'no-store',
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil pengiriman donatur.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  getAdminSubmissionProofObjectUrl: async (submissionId: string | number) => {
    return fetchProtectedObjectUrl(`/api/donors/admin/submissions/${submissionId}/proof`);
  },

  reviewAdminSubmission: async (submissionId: string | number, payload: Record<string, unknown>) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/donors/admin/submissions/${submissionId}/review`), {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mereview pengiriman donatur.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  getAdminContacts: async () => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/donors/admin/contacts`), {
        method: 'GET',
        headers: getHeaders(),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil kontak donatur.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  createAdminManualDonation: async (payload: Record<string, unknown>) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/donors/admin/manual-donations`), {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal membuat donasi manual donatur.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  cancelAdminManualDonation: async (donationId: string | number) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/donors/admin/manual-donations/${donationId}`), {
        method: 'DELETE',
        headers: getHeaders(),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal membatalkan donasi manual.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

};

export const notificationAPI = {
  getMyNotifications: async () => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/notifications/me?_t=${Date.now()}`), {
        method: 'GET',
        headers: getHeaders(),
        cache: 'no-store',
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil notifikasi.');
      }

      return data.data?.notifications || [];
    } catch (error) {
      throw handleError(error);
    }
  },
};

// GALLERY ENDPOINTS
export const galleryAPI = {
  // Upload image
  uploadImage: async (formData: FormData) => {
    try {
      // Don't set Content-Type when using FormData
      const headers = {
        ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
      };

      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/gallery/upload`), {
        method: 'POST',
        headers,
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengunggah gambar.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  submitCommunityPost: async (formData: FormData) => {
    const headers = {
      ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
    };

    const response = await fetchWithAuthAwareness(buildApiUrl(`/api/gallery/community/submit`), {
      method: 'POST',
      headers,
      body: formData,
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Gagal mengirim submission komunitas.');
    }

    return data.data;
  },

  getMyCommunityPosts: async () => {
    const response = await fetchWithAuthAwareness(buildApiUrl(`/api/gallery/community/me?_t=${Date.now()}`), {
      method: 'GET',
      headers: getHeaders(),
      cache: 'no-store',
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Gagal mengambil submission komunitas.');
    }

    return data.data;
  },

  // Get all gallery images
  getGalleryImages: async (filters: Record<string, string | number | undefined> = {}) => {
    try {
      const params = new URLSearchParams();
      if (filters.page) params.append('page', String(filters.page));
      if (filters.limit) params.append('limit', String(filters.limit));
      if (filters.status) params.append('status', String(filters.status));
      if (filters.category) params.append('category', String(filters.category));
      if (filters.q) params.append('q', String(filters.q));
      params.append('_t', String(Date.now()));

      const response = await fetchWithAuthAwareness(
        buildApiUrl(`/api/gallery?${params.toString()}`),
        {
          method: 'GET',
          headers: getHeaders(),
          cache: 'no-store',
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil galeri.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  getAdminGalleryImages: async (filters: Record<string, string | number | undefined> = {}) => {
    try {
      const params = new URLSearchParams();
      if (filters.page) params.append('page', String(filters.page));
      if (filters.limit) params.append('limit', String(filters.limit));
      if (filters.status) params.append('status', String(filters.status));
      if (filters.category) params.append('category', String(filters.category));
      if (filters.q) params.append('q', String(filters.q));
      params.append('_t', String(Date.now()));

      const response = await fetchWithAuthAwareness(
        buildApiUrl(`/api/gallery/admin/list?${params.toString()}`),
        {
          method: 'GET',
          headers: getHeaders(),
          cache: 'no-store',
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil galeri admin.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  // Get single image
  getImageById: async (imageId: string | number) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/gallery/${imageId}`), {
        method: 'GET',
        headers: getHeaders(),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil gambar.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  // Search gallery
  searchGallery: async (query: string, filters: Record<string, string | number | undefined> = {}) => {
    try {
      const params = new URLSearchParams();
      params.append('query', query);
      if (filters.page) params.append('page', String(filters.page));
      if (filters.limit) params.append('limit', String(filters.limit));
      params.append('_t', String(Date.now()));

      const response = await fetchWithAuthAwareness(
        buildApiUrl(`/api/gallery/search/query?${params.toString()}`),
        {
          method: 'GET',
          headers: getHeaders(),
          cache: 'no-store',
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mencari galeri.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  // Delete image
  deleteImage: async (imageId: string | number) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/gallery/${imageId}`), {
        method: 'DELETE',
        headers: getHeaders(),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal menghapus gambar.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  // Delete a single image from a multi-image post
  deleteSinglePostImage: async (imageId: string | number) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/gallery/items/${imageId}`), {
        method: 'DELETE',
        headers: getHeaders(),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal menghapus gambar dari post.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  // Update image metadata
  updateImage: async (imageId: string | number, updateData: Record<string, unknown>) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/gallery/${imageId}`), {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify(updateData),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal memperbarui gambar.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  // Get gallery statistics (admin only)
  getGalleryStats: async () => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/gallery/admin/stats?_t=${Date.now()}`), {
        method: 'GET',
        headers: getHeaders(),
        cache: 'no-store',
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal mengambil statistik galeri.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },

  // Bulk delete images (admin only)
  bulkDeleteImages: async (imageIds: (string | number)[]) => {
    try {
      const response = await fetchWithAuthAwareness(buildApiUrl(`/api/gallery/admin/bulk-delete`), {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ image_ids: imageIds }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Gagal menghapus banyak gambar.');
      }

      return data.data;
    } catch (error) {
      throw error;
    }
  },
};

// Export all APIs
export default {
  authAPI,
  adminAPI,
  userAPI,
  attendanceAPI,
  streaksAPI,
  servicePointsAPI,
  donationAPI,
  donorAPI,
  galleryAPI,
  eventsAPI,
  announcementsAPI,
};
