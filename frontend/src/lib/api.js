import axios from 'axios';

export const BACKEND_URL = (process.env.REACT_APP_BACKEND_URL || '').replace(/\/+$/, '');
export const API = `${BACKEND_URL}/api`;

let _inMemoryCsrfToken = '';
let _interceptorsConfigured = false;
let _csrfPromise = null;

export const setInMemoryCsrfToken = (token) => {
  if (typeof token === 'string' && token) {
    _inMemoryCsrfToken = token;
  }
};

export const getCookieValue = (name) => {
  if (typeof document === 'undefined') return '';
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.split('=').slice(1).join('=')) : '';
};

export const getCsrfToken = () => {
  return getCookieValue('sankalp_csrf') || _inMemoryCsrfToken || '';
};

export const isApiUrl = (url) => {
  if (!url || typeof url !== 'string') return false;
  if (url.startsWith('/api/') || url === '/api') return true;
  if (BACKEND_URL && url.startsWith(`${BACKEND_URL}/api`)) return true;
  return false;
};

export const isSafeHttpUrl = (url) => {
  if (!url || typeof url !== 'string') return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

export const ensureCsrfCookie = async () => {
  const existing = getCsrfToken();
  if (existing) return existing;
  if (_csrfPromise) return _csrfPromise;
  _csrfPromise = (async () => {
    try {
      const res = await axios.get(`${API}/auth/csrf`, { withCredentials: true });
      if (res.data?.csrf_token) {
        setInMemoryCsrfToken(res.data.csrf_token);
      }
    } catch {
      // Non-fatal if backend offline during initial render
    } finally {
      _csrfPromise = null;
    }
    return getCsrfToken();
  })();
  return _csrfPromise;
};

export const configureApiInterceptors = () => {
  if (_interceptorsConfigured) return;
  _interceptorsConfigured = true;

  // Clean up any legacy JWT tokens left in browser localStorage from prior versions
  try {
    localStorage.removeItem('sankalp_token');
    localStorage.removeItem('sankalp_admin_token');
  } catch {
    // Ignore storage access restrictions
  }

  axios.interceptors.request.use((config) => {
    if (isApiUrl(config.url)) {
      config.withCredentials = true;
      const method = (config.method || 'get').toUpperCase();
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
        const csrf = getCsrfToken();
        if (csrf) {
          config.headers['X-CSRF-Token'] = csrf;
        }
      }
    }
    return config;
  });
};
