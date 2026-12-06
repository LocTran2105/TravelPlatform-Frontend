// Ngôn ngữ giao diện dùng chung (vi / en), cùng kiểu với utils/themeStore.js.
// Lưu ở localStorage; chưa chọn thì theo ngôn ngữ trình duyệt (không phải tiếng Việt -> tiếng Anh).

export const LANGUAGES = ['vi', 'en'];
export const DEFAULT_LANG = 'vi';
const STORAGE_KEY = 'app-lang';
const listeners = new Set();

const normalize = (value) => {
  const code = String(value || '').toLowerCase().slice(0, 2);
  return LANGUAGES.includes(code) ? code : null;
};

const readStored = () => {
  try { return normalize(localStorage.getItem(STORAGE_KEY)); } catch { return null; }
};

const detectBrowser = () => {
  if (typeof navigator === 'undefined') return DEFAULT_LANG;
  const preferred = [...(navigator.languages || []), navigator.language].map(normalize).find(Boolean);
  return preferred || DEFAULT_LANG;
};

let current = readStored() || detectBrowser();

const applyToDocument = () => {
  if (typeof document !== 'undefined') document.documentElement.lang = current;
};
applyToDocument();

export const getLang = () => current;

/** Mã locale cho Intl / toLocaleString: 'vi-VN' hoặc 'en-US'. */
export const getLocale = () => (current === 'en' ? 'en-US' : 'vi-VN');

export const subscribeLang = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export const setLang = (next) => {
  const lang = normalize(next);
  if (!lang || lang === current) return;
  current = lang;
  try { localStorage.setItem(STORAGE_KEY, lang); } catch { /* chế độ riêng tư: chỉ giữ trong phiên */ }
  applyToDocument();
  listeners.forEach((fn) => fn());
};

// Đổi ngôn ngữ ở tab khác thì tab này cũng đổi theo
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY) return;
    const lang = normalize(event.newValue);
    if (lang && lang !== current) {
      current = lang;
      applyToDocument();
      listeners.forEach((fn) => fn());
    }
  });
}
