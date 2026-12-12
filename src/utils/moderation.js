// Hằng số và hàm dùng chung cho khu kiểm duyệt nội dung (/moderation).
// Mã loại / lý do / hành động khớp với backend (ModerationTargets, ReportService, ModerationAction).
// Nhãn dịch lúc đọc (i18n/messages/labels.js).
import { getLocale, lazyLabels, t, withLabels } from '../i18n';

export const TARGET_TYPES = withLabels([
  { key: 'POST' },
  { key: 'POST_COMMENT' },
  { key: 'PLACE_REVIEW' },
], 'labels.targetType');

const TYPE_LABELS = lazyLabels('labels.targetType', ['POST', 'POST_COMMENT', 'PLACE_REVIEW']);
export const typeLabel = (type) => TYPE_LABELS[type] || type || t('labels.targetType.default');

export const REASON_LABELS = lazyLabels('labels.reason', ['SPAM', 'HARASSMENT', 'SENSITIVE', 'MISINFORMATION', 'OTHER']);
export const reasonLabel = (code) => REASON_LABELS[code] || REASON_LABELS.OTHER;

export const ACTION_LABELS = lazyLabels('labels.action', ['HIDE', 'RESTORE', 'DISMISS']);
export const actionLabel = (action) => ACTION_LABELS[action] || action;

export const REPORT_STATUS_LABELS = lazyLabels('labels.reportStatus', ['PENDING', 'RESOLVED', 'REJECTED']);

export const ROLE_LABELS = lazyLabels('labels.role', ['ROLE_ADMIN', 'ROLE_MODERATOR', 'ROLE_PARTNER', 'ROLE_TRAVELLER']);
export const roleLabel = (role) => ROLE_LABELS[role] || ROLE_LABELS.ROLE_TRAVELLER;

export const MAX_REASON_LENGTH = 500; // khớp ModerationService.MAX_REASON_LENGTH
export const PAGE_SIZE = 20;

export const detailPath = (type, id) => `/moderation/content/${encodeURIComponent(type)}/${encodeURIComponent(id)}`;

export const formatDateTime = (value) => {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(getLocale(), { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

// Thời gian tương đối ngắn gọn: "vừa xong", "5 phút trước", "3 giờ trước", "2 ngày trước", sau 7 ngày thì hiện ngày giờ.
export const formatRelative = (value, now = Date.now()) => {
  if (!value) return '';
  // Không đặt tên biến là `t`: sẽ che hàm dịch t() bên dưới (trang Hàng đợi kiểm duyệt từng bị sập vì lỗi này)
  const time = new Date(value).getTime();
  if (Number.isNaN(time)) return '';
  const diff = Math.max(0, now - time);
  const minute = 60 * 1000;
  if (diff < minute) return t('shared.time.justNow');
  if (diff < 60 * minute) return t('shared.time.minutesAgo', { n: Math.floor(diff / minute) });
  if (diff < 24 * 60 * minute) return t('shared.time.hoursAgo', { n: Math.floor(diff / (60 * minute)) });
  if (diff < 7 * 24 * 60 * minute) {
    const days = Math.floor(diff / (24 * 60 * minute));
    return t('shared.time.daysAgo', { n: days, count: days });
  }
  return formatDateTime(value);
};

// Backend trả lỗi dạng chuỗi (400/403/404/409); các trường hợp khác dùng thông báo mặc định.
export const getApiMessage = (error, fallback = t('common.error.generic')) => {
  const status = error?.response?.status;
  const data = error?.response?.data;
  if (status === 401) return t('common.error.sessionExpired');
  if (typeof data === 'string' && data.trim()) return data;
  if (data && typeof data.message === 'string' && data.message) return data.message;
  if (!error?.response) return t('common.error.cannotConnect');
  return fallback;
};

export const readStoredUser = () => {
  try {
    return JSON.parse(localStorage.getItem('user') || 'null');
  } catch {
    return null;
  }
};
