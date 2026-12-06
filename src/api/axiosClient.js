
import axios from 'axios';
import { API_BASE_URL } from '../config/api';
import { requestFinished, requestStarted } from '../utils/loadingBus';
import { getLang, t } from '../i18n';

const axiosClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20000,
  headers: {
    Accept: 'application/json',
  },
});

// Tự động gắn JWT vào mỗi request
axiosClient.interceptors.request.use(
  (config) => {
    requestStarted();
    const token = localStorage.getItem('token');
    config.headers = config.headers || {};
    // Backend trả thông báo theo ngôn ngữ đang chọn
    config.headers['Accept-Language'] = getLang();

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  },
  (error) => { requestFinished(); return Promise.reject(error); }
);

// ---------------------------------------------------------------------------
// Kết thúc phiên đăng nhập dùng chung (token hết hạn / tài khoản bị khóa)
// ---------------------------------------------------------------------------

/** Lời nhắn cho trang đăng nhập sau khi bị đăng xuất (đọc bằng readAuthNotice). */
export const AUTH_NOTICE_KEY = 'auth-notice';
let endingSession = false;

export function readAuthNotice() {
  try { return sessionStorage.getItem(AUTH_NOTICE_KEY) || ''; } catch { return ''; }
}

export function clearAuthNotice() {
  try { sessionStorage.removeItem(AUTH_NOTICE_KEY); } catch { /* bỏ qua */ }
}

function endSession(notice) {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  if (endingSession) return; // nhiều request lỗi cùng lúc: chỉ chuyển trang một lần
  const { pathname, search } = window.location;
  if (pathname === '/login') return;
  endingSession = true;
  try { sessionStorage.setItem(AUTH_NOTICE_KEY, notice); } catch { /* bỏ qua */ }
  // Đăng nhập lại xong quay về đúng trang đang xem
  window.location.href = `/login?redirect=${encodeURIComponent(pathname + search)}`;
}

/** Request có thật sự gửi token không ("Bearer null" / "Bearer undefined" không tính). */
function sentToken(config) {
  const headers = config?.headers;
  const value = (typeof headers?.get === 'function' ? headers.get('Authorization') : null)
    ?? headers?.Authorization ?? headers?.authorization;
  return typeof value === 'string' && /^Bearer\s+(?!null$|undefined$)\S+$/.test(value.trim());
}

/** Chỉ xử lý phản hồi từ backend của mình (không đụng tới Photon, Overpass, Cloudinary...). */
function isBackendRequest(config) {
  const url = config?.url || '';
  const full = /^https?:\/\//i.test(url) ? url : `${config?.baseURL || ''}${url}`;
  return full.startsWith(API_BASE_URL);
}

/**
 * - 403 code ACCOUNT_LOCKED: tài khoản vừa bị admin khóa -> đăng xuất, hiện lý do ở trang đăng nhập.
 * - 401: token hết hạn / không hợp lệ -> đăng xuất. `alwaysOn401`: axiosClient giữ hành vi cũ
 *   (cả khi không gửi token, vd. trang cần đăng nhập); lệnh axios thường chỉ khi đã gửi token,
 *   để khách xem trang công khai không bị đá sang trang đăng nhập.
 */
function handleAuthFailure(error, alwaysOn401) {
  const { response, config } = error || {};
  if (!response || !isBackendRequest(config)) return;
  if (response.status === 403 && response.data?.code === 'ACCOUNT_LOCKED') {
    endSession(response.data.message || t('common.error.accountLocked'));
  } else if (response.status === 401 && (alwaysOn401 || sentToken(config))) {
    endSession(t('common.error.sessionExpired'));
  }
}

axiosClient.interceptors.response.use(
  (response) => { requestFinished(); return response; },
  (error) => {
    requestFinished();
    handleAuthFailure(error, true);
    return Promise.reject(error);
  }
);

// Các trang còn gọi axios trực tiếp (chưa qua axiosClient) cũng được xử lý giống nhau.
// File này được import ở main.jsx nên interceptor luôn được gắn.
axios.interceptors.request.use((config) => {
  // Chỉ gắn cho backend của mình (không gửi sang Photon, Overpass, Cloudinary...)
  if (isBackendRequest(config)) {
    config.headers = config.headers || {};
    config.headers['Accept-Language'] = getLang();
  }
  return config;
});

axios.interceptors.response.use(
  (response) => response,
  (error) => {
    handleAuthFailure(error, false);
    return Promise.reject(error);
  }
);

// Chuẩn hóa thông báo lỗi API
export function getApiError(
  error,
  fallback = t('common.error.generic')
) {
  const data = error?.response?.data;

  if (typeof data === 'string' && data.trim()) {
    return data;
  }

  if (data?.message) return data.message;
  if (data?.error) return data.error;

  if (error?.code === 'ECONNABORTED') {
    return t('common.error.timeout');
  }

  if (!error?.response) {
    return t('common.error.network');
  }

  return fallback;
}

export default axiosClient;
