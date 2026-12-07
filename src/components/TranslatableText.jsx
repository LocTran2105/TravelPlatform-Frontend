import { useMemo, useState } from 'react';
import axios from 'axios';
import { API_BASE_URL } from '../config/api';
import { getApiError } from '../api/axiosClient';
import { useI18n } from '../i18n';
import { detectLanguage } from '../utils/language';

// Bản dịch đã tải trong phiên này: mở lại bài / cuộn lại không phải gọi API lần nữa.
// Khóa gồm cả nội dung nên tác giả sửa bài thì không dùng nhầm bản dịch cũ.
const cache = new Map();
const cacheKey = (type, id, lang, text) => `${type}:${id}:${lang}:${text}`;

const authHeaders = () => {
  const token = localStorage.getItem('token');
  return token ? { Authorization: `Bearer ${token}` } : {};
};

/**
 * Nội dung người dùng viết (caption bài viết, bình luận) kèm "Xem bản dịch / Xem bản gốc" kiểu Facebook.
 * Nút chỉ hiện khi đoán được nội dung viết bằng ngôn ngữ khác ngôn ngữ giao diện đang chọn.
 *
 * type: 'post' | 'comment'; id: id bài viết / bình luận (backend kiểm tra quyền xem theo id).
 * as + className: thẻ và kiểu chữ của nội dung; toggleClassName: kiểu của dòng nút bên dưới.
 */
export default function TranslatableText({ text, type, id, as: Tag = 'p', className = '', toggleClassName = '' }) {
  const { t, lang } = useI18n();
  const sourceLang = useMemo(() => detectLanguage(text), [text]);
  const key = cacheKey(type, id, lang, text);
  // Đang xem bản dịch của khóa nào: đổi ngôn ngữ giao diện / sửa nội dung thì tự về bản gốc
  const [shownKey, setShownKey] = useState(null);
  const [loadingKey, setLoadingKey] = useState(null);
  const [error, setError] = useState('');
  const [, setVersion] = useState(0); // vẽ lại sau khi cache có bản dịch

  const entry = cache.get(key);
  const validId = Number.isInteger(Number(id)) && Number(id) > 0;
  const canTranslate = validId && sourceLang && sourceLang !== lang && !entry?.sameLanguage;
  const showing = canTranslate && shownKey === key && entry;
  const loading = loadingKey === key;

  const showTranslation = async () => {
    setError('');
    if (cache.has(key)) {
      setShownKey(key);
      return;
    }
    setLoadingKey(key);
    try {
      const { data } = await axios.get(`${API_BASE_URL}/api/translations/${type}/${id}`, {
        params: { lang },
        headers: authHeaders(),
      });
      cache.set(key, {
        text: data.translatedText,
        sourceLang: data.sourceLang,
        sameLanguage: Boolean(data.sameLanguage),
      });
      setVersion((v) => v + 1);
      if (!data.sameLanguage) setShownKey(key);
    } catch (err) {
      setError(getApiError(err, t('translate.failed')));
    } finally {
      setLoadingKey((current) => (current === key ? null : current));
    }
  };

  const fromLang = entry?.sourceLang === 'vi' || entry?.sourceLang === 'en' ? entry.sourceLang : sourceLang;

  return (
    <>
      <Tag className={className} lang={showing ? lang : undefined}>{showing ? entry.text : text}</Tag>
      {canTranslate && (
        <div className={`flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-semibold ${toggleClassName}`}>
          {showing ? (
            <>
              <span className="font-medium text-slate-400">
                {fromLang ? t('translate.from', { lang: t(`translate.lang.${fromLang}`) }) : t('translate.done')}
              </span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <button type="button" onClick={() => setShownKey(null)} className="text-slate-500 hover:text-slate-800 hover:underline">
                {t('translate.original')}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={showTranslation}
              disabled={loading}
              className="text-slate-500 hover:text-slate-800 hover:underline disabled:cursor-wait disabled:no-underline disabled:opacity-60"
            >
              {loading ? t('translate.translating') : t('translate.see')}
            </button>
          )}
          {error && !showing && <span role="alert" className="font-medium text-red-600">{error}</span>}
        </div>
      )}
    </>
  );
}
