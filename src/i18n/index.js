import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { DEFAULT_LANG, getLang, getLocale, setLang, setLanguageLoader, subscribeLang } from './store';

export { LANGUAGES, getLang, getLocale, setLang, subscribeLang } from './store';

/*
 * Từ điển: mỗi file trong ./messages là một nhóm (tên file = tiền tố khóa), dạng
 *   export default { vi: { title: 'Xin chào {name}' }, en: { title: 'Hello {name}' } }
 * -> t('tênfile.title', { name: 'An' }). Khóa lồng nhau được nối bằng dấu chấm.
 * Thiếu bản tiếng Anh thì dùng bản tiếng Việt; thiếu cả hai thì trả lại chính khóa (dễ thấy để bổ sung).
 *
 * Lúc build, plugin trong vite.config.js tách mỗi file theo `?lang=`: bản tiếng Việt (mặc định, cũng là bản dự phòng)
 * nằm trong gói chính; bản tiếng Anh là một file riêng, chỉ tải khi người dùng chọn English.
 */
const viModules = import.meta.glob('./messages/*.js', { eager: true, query: { lang: 'vi' }, import: 'default' });
const LOADERS = { en: () => import('./lang/en.js').then((mod) => mod.default) };

const flatten = (prefix, value, out) => {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    Object.entries(value).forEach(([key, child]) => flatten(prefix ? `${prefix}.${key}` : key, child, out));
  } else {
    out[prefix] = value;
  }
  return out;
};

const dictionaries = { vi: {}, en: {} };
const fill = (lang, modules) => Object.entries(modules).forEach(([path, messages]) => {
  const namespace = path.match(/\/([^/?]+)\.js(?:\?|$)/)[1];
  flatten(namespace, (messages || {})[lang] || {}, dictionaries[lang]);
});
fill('vi', viModules);

const loading = {};
/** Tải từ điển một ngôn ngữ (một lần). Lỗi mạng thì vẫn resolve: giao diện dùng bản tiếng Việt dự phòng. */
export function loadLanguage(lang) {
  if (!LOADERS[lang]) return Promise.resolve();
  loading[lang] ??= LOADERS[lang]()
    .then((modules) => fill(lang, modules))
    .catch((error) => {
      delete loading[lang]; // lần chọn sau thử tải lại
      if (import.meta.env.DEV) console.warn(`[i18n] không tải được từ điển ${lang}`, error);
    });
  return loading[lang];
}
setLanguageLoader(loadLanguage);

/** main.jsx chờ promise này trước khi vẽ trang: người chọn English không thấy chữ Việt chớp qua. */
export const languageReady = loadLanguage(getLang());

const interpolate = (text, params) => (params
  // != null: giá trị 0 vẫn được điền ("0 địa điểm"), chỉ bỏ qua khi thiếu tham số
  ? text.replace(/\{(\w+)\}/g, (match, name) => (params[name] != null ? String(params[name]) : match))
  : text);

/**
 * Dịch một khóa theo ngôn ngữ `lang` (mặc định: ngôn ngữ đang chọn).
 * params.count = 1 thì ưu tiên khóa `<key>_one` nếu có (số ít tiếng Anh).
 */
export function translate(key, params, lang = getLang()) {
  const dict = dictionaries[lang] || dictionaries[DEFAULT_LANG];
  const fallback = dictionaries[DEFAULT_LANG];
  let value;
  if (params && params.count === 1) value = dict[`${key}_one`];
  value ??= dict[key] ?? fallback[key];
  if (typeof value === 'function') return value(params || {});
  if (Array.isArray(value)) return value;
  if (value == null) {
    if (import.meta.env.DEV) console.warn(`[i18n] thiếu khóa "${key}" (${lang})`);
    return key;
  }
  return interpolate(String(value), params);
}

/** Dùng trong ngoài React (utils, axios...). */
export const t = (key, params) => translate(key, params);

/**
 * Bảng nhãn dịch lại mỗi lần đọc, dùng cho hằng số ở cấp module:
 *   const DAY_LABELS = lazyLabels('shared.weekday', [1, 2, 3]);  // DAY_LABELS[1] -> t('shared.weekday.1')
 */
export function lazyLabels(prefix, keys) {
  const labels = {};
  keys.forEach((key) => {
    Object.defineProperty(labels, key, { get: () => translate(`${prefix}.${key}`), enumerable: true });
  });
  return labels;
}

/** Thêm thuộc tính `label` (và `desc` nếu có khóa) dịch lúc đọc vào từng phần tử: withLabels(list, 'x', 'value'). */
export function withLabels(items, prefix, idField = 'key', extra = []) {
  return items.map((item) => {
    const id = item[idField];
    ['label', ...extra].forEach((field) => {
      const suffix = field === 'label' ? '' : `_${field}`;
      Object.defineProperty(item, field, { get: () => translate(`${prefix}.${id}${suffix}`), enumerable: true, configurable: true });
    });
    return item;
  });
}

/** Số theo kiểu của ngôn ngữ đang chọn (1.234 / 1,234). */
export const formatNumber = (value, options) => Number(value || 0).toLocaleString(getLocale(), options);

/**
 * Hook cho component: vẽ lại khi đổi ngôn ngữ.
 *   const { t, lang, locale, setLang } = useI18n();
 */
export function useI18n() {
  const lang = useSyncExternalStore(subscribeLang, getLang, () => DEFAULT_LANG);
  const tr = useCallback((key, params) => translate(key, params, lang), [lang]);
  return useMemo(() => ({
    t: tr,
    lang,
    locale: lang === 'en' ? 'en-US' : 'vi-VN',
    setLang,
    toggleLang: () => setLang(getLang() === 'vi' ? 'en' : 'vi'),
  }), [tr, lang]);
}
