import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useI18n } from '../../i18n';

const SITE = 'TravelPlatform';

// Tiêu đề tab theo đường dẫn (khớp tiền tố dài nhất trước). Trang nào cần tiêu đề riêng
// (vd. tên chuyến đi) có thể tự đặt document.title sau khi tải dữ liệu.
// Giá trị là khóa trong i18n/messages/common.js (common.titles.*).
const TITLES = [
  ['/trips/', 'trip'],
  ['/plan', 'plan'],
  ['/community', 'community'],
  ['/posts', 'posts'],
  ['/profile', 'profile'],
  ['/settings', 'settings'],
  ['/notifications', 'notifications'],
  ['/login', 'login'],
  ['/register', 'register'],
  ['/reset-password', 'resetPassword'],
  ['/verify-email', 'verifyEmail'],
  ['/invite/', 'invite'],
  ['/share/', 'share'],
  ['/tuyen-kiem-duyet-vien', 'recruitment'],
  ['/tro-thanh-doi-tac', 'becomePartner'],
  ['/partner-application', 'partnerApplication'],
  ['/partner/businesses', 'partnerBusinesses'],
  ['/partner/submissions', 'partnerSubmissions'],
  ['/partner/settings', 'partnerSettings'],
  ['/partner', 'partnerHome'],
  ['/admin/applications', 'adminApplications'],
  ['/admin/submissions', 'adminSubmissions'],
  ['/admin/businesses', 'adminBusinesses'],
  ['/admin/users', 'adminUsers'],
  ['/admin/moderators', 'adminModerators'],
  ['/admin/recruitments', 'adminRecruitments'],
  ['/admin/settings', 'adminSettings'],
  ['/admin', 'adminHome'],
  ['/moderation/queue', 'modQueue'],
  ['/moderation/history', 'modHistory'],
  ['/moderation/content', 'modDetail'],
  ['/moderation/settings', 'modSettings'],
  ['/moderation', 'modHome'],
];

// '/admin' khớp '/admin' và '/admin/...', nhưng không khớp '/administrator'
const matches = (pathname, prefix) => {
  const base = prefix.replace(/\/$/, '');
  return pathname === base || pathname.startsWith(`${base}/`);
};

function titleFor(pathname, t) {
  const hit = TITLES.find(([prefix]) => matches(pathname, prefix));
  return hit ? `${t(`common.titles.${hit[1]}`)} · ${SITE}` : `${SITE} – ${t('common.appTagline')}`;
}

export default function RouteTitle() {
  const { pathname } = useLocation();
  const { t } = useI18n();
  useEffect(() => {
    document.title = titleFor(pathname, t);
  }, [pathname, t]);
  return null;
}
