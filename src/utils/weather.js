// Tiện ích hiển thị thời tiết (dùng chung cho bản đồ và chế độ Đang đi).
import { getLocale, t } from '../i18n';

const ADVICE = ['STORM', 'THUNDER', 'RAIN', 'SNOW', 'WIND', 'FOG'];

/** Loại thời tiết nên cảnh báo khi đi chơi ngoài trời. */
export const isBadWeather = (w) => Boolean(w?.available) && ['STORM', 'THUNDER', 'RAIN', 'SNOW', 'WIND'].includes(w.kind);

/** Lời nhắc ngắn theo loại thời tiết. */
export const weatherAdvice = (w) => {
  if (!w?.available) return null;
  return ADVICE.includes(w.kind) ? t(`shared.weather.${w.kind}`) : null;
};

/** "08:00 · T5 03/12": giờ + ngày dự báo (bản đồ "Cả chuyến" hiện điểm của nhiều ngày nên phải ghi rõ ngày). */
export const weatherWhen = (w) => {
  if (!w) return '';
  const date = w.date ? new Date(`${w.date}T00:00:00`) : null;
  const day = date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString(getLocale(), { weekday: 'short', day: '2-digit', month: '2-digit' })
    : '';
  return [w.time, day].filter(Boolean).join(' · ');
};

/**
 * Mức tin cậy của dự báo theo số ngày tính từ hôm nay (tham chiếu độ chính xác thực tế của các mô hình ECMWF/GFS):
 * 0-2 ngày khá tốt; 3-6 ngày đúng xu hướng, chi tiết theo giờ có thể đổi; 7-16 ngày chỉ là xu hướng chung.
 */
export const forecastConfidence = (w) => {
  if (!w?.date) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((new Date(`${w.date}T00:00:00`) - today) / 86400000);
  if (days <= 2) return { level: 'high', text: t('shared.weather.high'), tone: 'text-emerald-600' };
  if (days <= 6) return { level: 'medium', text: t('shared.weather.medium'), tone: 'text-amber-600' };
  return { level: 'low', text: t('shared.weather.low'), tone: 'text-rose-600' };
};

/** "Dự báo Open-Meteo · có thể thay đổi" */
export const forecastNote = (w) => {
  const confidence = forecastConfidence(w);
  return [t('shared.weather.forecast'), w?.source, confidence?.text].filter(Boolean).join(' · ');
};
