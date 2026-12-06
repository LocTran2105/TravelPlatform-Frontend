// Ghép câu cho lịch sử thao tác của chuyến đi (theo ngôn ngữ đang chọn).
// Backend chỉ trả về mã hành động + nhãn + chi tiết; mọi câu chữ nằm ở đây và i18n/messages/shared.js.
import { getLang, getLocale, t } from '../i18n';

const ROLES = ['OWNER', 'EDITOR', 'VIEWER', 'MEMBER'];
const roleName = (role) => (ROLES.includes(role) ? t(`shared.role.${role}`) : t('shared.role.default'));

/** "150000" -> "150.000₫"; chuỗi không phải số (dữ liệu cũ) giữ nguyên. */
export const formatMoney = (value) => {
  if (value === null || value === undefined || value === '') return '';
  const text = String(value).trim();
  if (!/^\d+(\.\d+)?$/.test(text)) return text;
  return `${Number(text).toLocaleString(getLocale(), { maximumFractionDigits: 2 })}₫`;
};

// Backend lưu nhãn ngày dạng "Day 2": tiếng Việt hiện "Ngày 2"
const dayText = (text) => (text && getLang() === 'vi' ? String(text).replace(/\bDay (\d+)\b/g, 'Ngày $1') : text);

const quote = (label) => (label ? `“${label}”` : t('shared.activity.aPlace'));
const A = (key, params) => t(`shared.activity.${key}`, params);

/**
 * Trả về phần câu SAU tên người thực hiện, ví dụ "đã đổi giờ ghé thăm “Hồ Xuân Hương” thành 09:00 - 11:00".
 * Hành động lạ (backend thêm loại mới) vẫn trả về một câu chung chung thay vì để trống.
 */
export const describeActivity = (item) => {
  const { action, label, detail, actorId, targetId } = item;
  const place = quote(label);
  const money = detail ? ` (${formatMoney(detail)})` : '';
  const person = label || A('aMemberLower');
  switch (action) {
    case 'DAY_ADDED':
      return A('DAY_ADDED', { day: dayText(label) || A('aDay'), detail: detail ? ` (${detail})` : '' });
    case 'DESTINATION_ADDED':
      return A('DESTINATION_ADDED', { place, toDay: detail ? A('toDay', { day: dayText(detail) }) : '' });
    case 'DESTINATION_TIME_CHANGED':
      return detail ? A('DESTINATION_TIME_CHANGED', { place, detail }) : A('DESTINATION_TIME_CLEARED', { place });
    case 'DESTINATION_NOTE_CHANGED':
      return A('DESTINATION_NOTE_CHANGED', { place });
    case 'DESTINATION_COST_CHANGED':
      return detail ? A('DESTINATION_COST_CHANGED', { place, money: formatMoney(detail) }) : A('DESTINATION_COST_CLEARED', { place });
    case 'DESTINATION_VISITED':
      return A('DESTINATION_VISITED', { place });
    case 'DESTINATION_UNVISITED':
      return A('DESTINATION_UNVISITED', { place });
    case 'DESTINATION_MOVED':
      return detail ? A('DESTINATION_MOVED', { place, day: dayText(detail) }) : A('DESTINATION_MOVED_ANY', { place });
    case 'ITINERARY_REORDERED':
      return detail && /^Day\s/i.test(detail)
        ? A('ITINERARY_REORDERED_DAY', { day: dayText(detail) })
        : A('ITINERARY_REORDERED', { detail: detail ? ` (${detail})` : '' });
    case 'ITINERARY_OPTIMIZED':
      return detail && /^Day\s/i.test(detail)
        ? A('ITINERARY_OPTIMIZED_DAY', { day: dayText(detail) })
        : A('ITINERARY_OPTIMIZED', { detail: detail ? ` (${detail})` : '' });
    case 'STAY_ADDED':
    case 'STAY_UPDATED':
    case 'STAY_REMOVED':
      return A(action, { place });
    case 'DESTINATION_REMOVED':
      return A('DESTINATION_REMOVED', { place, fromDay: detail ? A('fromDay', { day: dayText(detail) }) : '' });
    case 'EXPENSE_ADDED':
    case 'EXPENSE_DELETED':
    case 'EXPENSE_UPDATED':
      return A(action, { place, money });
    case 'BUDGET_CHANGED':
      return A('BUDGET_CHANGED', { money: formatMoney(detail) || A('empty') });
    case 'TRIP_INFO_CHANGED':
      return A('TRIP_INFO_CHANGED', { detail: detail || A('info') });
    case 'TRIP_NOTES_CHANGED':
    case 'MEMBER_LEFT':
      return A(action);
    case 'MEMBER_INVITED':
      return A('MEMBER_INVITED', { person: label || A('aPerson'), role: roleName(detail) });
    case 'MEMBER_JOINED':
      return A('MEMBER_JOINED', { role: roleName(detail) });
    case 'MEMBER_ROLE_CHANGED':
      return actorId != null && actorId === targetId
        ? A('MEMBER_ROLE_SELF', { role: roleName(detail) })
        : A('MEMBER_ROLE_CHANGED', { person, role: roleName(detail) });
    case 'MEMBER_REMOVED':
      return A('MEMBER_REMOVED', { person });
    case 'TRIP_COPIED':
      return A('TRIP_COPIED', {
        source: label ? `“${label}”` : A('someoneElses'),
        owner: detail ? A('ofUser', { user: detail }) : '',
      });
    default:
      return A('default');
  }
};

export const actorLabel = (item, myId) => {
  if (item.actorId != null && myId != null && String(item.actorId) === String(myId)) return A('you');
  return item.actorName || item.actorUsername || A('aMember');
};

/** "vừa xong", "5 phút trước", "2 giờ trước", "3 ngày trước", sau đó là ngày giờ đầy đủ. */
export const timeAgo = (iso, nowMs) => {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return '';
  const diff = Math.max(0, nowMs - time);
  const min = Math.floor(diff / 60000);
  if (min < 1) return t('shared.time.justNow');
  if (min < 60) return t('shared.time.minutesAgo', { n: min });
  const hour = Math.floor(min / 60);
  if (hour < 24) return t('shared.time.hoursAgo', { n: hour });
  const day = Math.floor(hour / 24);
  if (day < 7) return t('shared.time.daysAgo', { n: day, count: day });
  return new Date(time).toLocaleString(getLocale(), { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

export const fullTime = (iso) => {
  const time = Date.parse(iso);
  return Number.isNaN(time) ? '' : new Date(time).toLocaleString(getLocale());
};

/** Nhóm theo ngày ("Hôm nay", "Hôm qua", dd/mm/yyyy) để danh sách dễ quét. */
export const dayKey = (iso, nowMs) => {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return '';
  const d = new Date(time);
  const today = new Date(nowMs);
  const startOf = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diffDays = Math.round((startOf(today) - startOf(d)) / 86400000);
  if (diffDays === 0) return t('shared.time.today');
  if (diffDays === 1) return t('shared.time.yesterday');
  return d.toLocaleDateString(getLocale(), { day: '2-digit', month: '2-digit', year: 'numeric' });
};
