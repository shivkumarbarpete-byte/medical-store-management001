import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
});

const slowListeners = new Set();
let pendingCount = 0;
let slowTimer = null;
let isSlowActive = false;

const notifySlow = (val) => {
  if (isSlowActive === val) return;
  isSlowActive = val;
  slowListeners.forEach((cb) => cb(val));
};

export const subscribeSlowRequest = (cb) => {
  slowListeners.add(cb);
  cb(isSlowActive);
  return () => slowListeners.delete(cb);
};

const startRequestTrack = () => {
  pendingCount += 1;
  if (pendingCount === 1 && !slowTimer) {
    slowTimer = setTimeout(() => {
      if (pendingCount > 0) notifySlow(true);
    }, 2500);
  }
};

const endRequestTrack = () => {
  pendingCount = Math.max(0, pendingCount - 1);
  if (pendingCount === 0) {
    if (slowTimer) {
      clearTimeout(slowTimer);
      slowTimer = null;
    }
    notifySlow(false);
  }
};

const getCookie = (name) => {
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.split('=')[1]) : null;
};

export const ensureCsrfToken = async () => {
  let token = getCookie('csrf_token');
  if (!token) {
    const res = await api.get('/csrf-token');
    token = res.data?.csrfToken || getCookie('csrf_token');
  }
  return token;
};

api.interceptors.request.use(
  async (config) => {
    startRequestTrack();
    const method = (config.method || 'get').toLowerCase();
    if (['post', 'put', 'patch', 'delete'].includes(method)) {
      const token = await ensureCsrfToken();
      if (token) {
        config.headers['X-CSRF-Token'] = token;
      }
    }
    return config;
  },
  (error) => {
    endRequestTrack();
    return Promise.reject(error);
  }
);

api.interceptors.response.use(
  (response) => {
    endRequestTrack();
    return response;
  },
  (error) => {
    endRequestTrack();
    return Promise.reject(error);
  }
);

export default api;
