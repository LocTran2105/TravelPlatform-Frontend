/**
 * Hiển thị thông báo: nội dung, kiểu biểu tượng, thời gian, đường dẫn an toàn.
 * Thuần hàm - không phụ thuộc React để dễ kiểm thử. Chữ lấy theo ngôn ngữ đang chọn (i18n/messages/shared.js).
 */
import { getLocale, t } from '../i18n';

const TARGETS = ['POST', 'POST_COMMENT', 'PLACE_REVIEW'];

export const targetLabel = (targetType) => t(`shared.notif.target.${TARGETS.includes(targetType) ? targetType : 'default'}`);

/** Tên hiển thị của người thực hiện (người dùng đã bị xóa -> "Một người dùng"). */
export const actorName = (item) =>
  item?.actor?.fullName?.trim() || item?.actor?.username || t('shared.notif.someone');

/**
 * Trả về { icon, tone, name, text, detail }:
 *   icon   khóa biểu tượng: follow | like | comment | reply | hidden | restored | report
 *   tone   màu nhấn: emerald | rose | amber | sky | slate
 *   name   phần in đậm đứng đầu (tên người thực hiện), có thể rỗng
 *   text   phần còn lại của câu
 *   detail dòng phụ (lý do kiểm duyệt), có thể rỗng
 */
export function describeNotification(item) {
  const name = actorName(item);
  const others = Math.max(0, (Number(item?.actorCount) || 1) - 1);
  const label = targetLabel(item?.targetType);
  const reason = (item?.message || '').trim();

  switch (item?.type) {
    case 'FOLLOW':
      return { icon: 'follow', tone: 'emerald', name, text: t('shared.notif.follow'), detail: '' };
    case 'POST_LIKE':
      return {
        icon: 'like', tone: 'rose', name,
        text: others > 0
          ? t('shared.notif.likeOthers', { n: others })
          : t('shared.notif.like'),
        detail: '',
      };
    case 'POST_COMMENT':
      return { icon: 'comment', tone: 'sky', name, text: t('shared.notif.comment'), detail: '' };
    case 'COMMENT_REPLY':
      return { icon: 'reply', tone: 'sky', name, text: t('shared.notif.reply'), detail: '' };
    case 'TRIP_COPIED': {
      // targetType POST: sao chép từ lịch trình trong bài viết; TRIP: sao chép trực tiếp chuyến đi
      const what = item?.targetType === 'POST' ? t('shared.notif.copyPost') : t('shared.notif.copyTrip');
      return {
        icon: 'copy', tone: 'emerald', name,
        text: others > 0
          ? t('shared.notif.copiedOthers', { n: others, what })
          : t('shared.notif.copied', { what }),
        detail: reason ? `“${reason}”` : '',
      };
    }
    case 'MODERATOR_RECRUITMENT':
      return {
        icon: 'recruit', tone: 'amber', name: '',
        text: t('shared.notif.recruitment'),
        detail: reason,
      };
    case 'MODERATOR_APPROVED':
      return {
        icon: 'restored', tone: 'emerald', name: '',
        text: t('shared.notif.approved'),
        detail: reason ? t('shared.notif.note', { text: reason }) : '',
      };
    case 'MODERATOR_REJECTED':
      return {
        icon: 'report', tone: 'slate', name: '',
        text: t('shared.notif.rejected'),
        detail: reason ? t('shared.notif.reason', { text: reason }) : '',
      };
    case 'CONTENT_HIDDEN':
      return {
        icon: 'hidden', tone: 'amber', name: '',
        text: t('shared.notif.hidden', { label }),
        detail: reason ? t('shared.notif.reason', { text: reason }) : '',
      };
    case 'CONTENT_RESTORED':
      return {
        icon: 'restored', tone: 'emerald', name: '',
        text: t('shared.notif.restored', { label }),
        detail: reason ? t('shared.notif.note', { text: reason }) : '',
      };
    case 'REPORT_REVIEWED':
      return {
        icon: 'report', tone: 'slate', name: '',
        text: t('shared.notif.reviewed'),
        detail: '',
      };
    default:
      return { icon: 'comment', tone: 'slate', name: '', text: t('shared.notif.generic'), detail: '' };
  }
}

/** Chỉ cho phép đường dẫn nội bộ ("/..." nhưng không phải "//..."), tránh chuyển hướng ra ngoài. */
export function safeInternalLink(link) {
  if (typeof link !== 'string') return null;
  const value = link.trim();
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return null;
  return value;
}

/** "vừa xong", "5 phút trước", "3 giờ trước", "2 ngày trước", sau 7 ngày: dd/MM/yyyy. */
export function timeAgo(value, now = Date.now()) {
  if (!value) return '';
  const time = new Date(value).getTime();
  if (Number.isNaN(time)) return '';
  const seconds = Math.max(0, Math.floor((now - time) / 1000));
  if (seconds < 60) return t('shared.time.justNow');
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return t('shared.time.minutesAgo', { n: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t('shared.time.hoursAgo', { n: hours });
  const days = Math.floor(hours / 24);
  if (days < 7) return t('shared.time.daysAgo', { n: days, count: days });
  return new Date(time).toLocaleDateString(getLocale());
}

/** Hiển thị số trên huy hiệu chuông. */
export const badgeText = (count) => (count > 99 ? '99+' : String(count));
