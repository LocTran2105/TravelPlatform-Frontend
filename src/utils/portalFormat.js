// Định dạng dùng chung cho các trang Admin/Partner portal. Nhãn ở i18n/messages/labels.js.
import { getLocale, lazyLabels, t } from '../i18n';

export const BUSINESS_TYPE_LABELS = lazyLabels('labels.businessType', [
  'HOTEL', 'HOMESTAY', 'RESORT', 'HOSTEL', 'APARTMENT', 'RESTAURANT', 'EATERY', 'CAFE', 'COFFEE_SHOP',
  'ATTRACTION', 'TOURIST_SITE', 'SPA', 'SHOP', 'OTHER',
]);
export const businessTypeLabel = (type) => BUSINESS_TYPE_LABELS[type] || type || t('labels.businessType.none');

const VN_TZ = 'Asia/Ho_Chi_Minh';
const vnHour = (date = new Date()) =>
  Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: VN_TZ }).format(date));

export const greeting = (date = new Date()) => {
  const hour = vnHour(date);
  if (hour < 11) return t('labels.greeting.morning');
  if (hour < 13) return t('labels.greeting.noon');
  if (hour < 18) return t('labels.greeting.afternoon');
  return t('labels.greeting.evening');
};

/** "12 phút", "3 giờ", "2 ngày" tính từ thời điểm ISO (giờ Việt Nam, không kèm múi giờ) tới nay. */
export const ageFrom = (iso, now = Date.now()) => {
  if (!iso) return '';
  const time = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}+07:00`).getTime();
  if (!Number.isFinite(time)) return '';
  const minutes = Math.max(0, Math.round((now - time) / 60000));
  if (minutes < 60) return t('labels.age.minutes', { n: Math.max(1, minutes) });
  const hours = Math.round(minutes / 60);
  if (hours < 24) return t('labels.age.hours', { n: hours });
  return t('labels.age.days', { n: Math.round(hours / 24) });
};

/** "27/11" từ "2026-11-27" */
export const shortDate = (isoDate) => {
  const [, m, d] = String(isoDate || '').split('-');
  return d && m ? `${Number(d)}/${Number(m)}` : '';
};

export const formatNumber = (value) => Number(value || 0).toLocaleString(getLocale());

/** Trạng thái xác minh của địa điểm -> [nhãn, tone của portal-status] */
const BUSINESS_STATUS = {
  DRAFT: ['DRAFT', 'neutral'],
  PENDING_REVIEW: ['PENDING', 'warning'],
  PENDING: ['PENDING', 'warning'],
  APPROVED: ['VERIFIED', 'success'],
  VERIFIED: ['VERIFIED', 'success'],
  REJECTED: ['REJECTED', 'danger'],
};
export const businessStatus = (status) => {
  const hit = BUSINESS_STATUS[String(status || 'DRAFT').toUpperCase()];
  return hit ? [t(`labels.businessStatus.${hit[0]}`), hit[1]] : [status || t('labels.businessStatus.unknown'), 'neutral'];
};

/** Trạng thái một lần gửi duyệt -> [nhãn, tone] */
export const submissionStatus = (status) => {
  switch (String(status || '').toUpperCase()) {
    case 'APPROVED': return [t('labels.submissionStatus.APPROVED'), 'success'];
    case 'REJECTED': return [t('labels.submissionStatus.REJECTED'), 'danger'];
    case 'CANCELLED': return [t('labels.submissionStatus.CANCELLED'), 'neutral'];
    default: return [t('labels.submissionStatus.PENDING'), 'warning'];
  }
};

/** Lời chào kèm tên nếu tên đủ ngắn (tên tài khoản kiểu "Đại diện Tiệm ..." làm tiêu đề quá dài). */
export const greetingWithName = (name, date = new Date()) => {
  const trimmed = String(name || '').trim();
  return trimmed && trimmed.length <= 18 ? `${greeting(date)}, ${trimmed}` : greeting(date);
};
