import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const SITE = 'TravelPlatform';

// Tiêu đề tab theo đường dẫn (khớp tiền tố dài nhất trước). Trang nào cần tiêu đề riêng
// (vd. tên chuyến đi) có thể tự đặt document.title sau khi tải dữ liệu.
const TITLES = [
  ['/trips/', 'Chuyến đi'],
  ['/plan', 'Lên kế hoạch'],
  ['/community', 'Cộng đồng'],
  ['/posts', 'Bài viết'],
  ['/profile', 'Hồ sơ'],
  ['/settings', 'Cài đặt tài khoản'],
  ['/notifications', 'Thông báo'],
  ['/login', 'Đăng nhập'],
  ['/register', 'Đăng ký'],
  ['/reset-password', 'Đặt lại mật khẩu'],
  ['/verify-email', 'Xác minh email'],
  ['/invite/', 'Lời mời tham gia chuyến đi'],
  ['/share/', 'Chuyến đi được chia sẻ'],
  ['/tuyen-kiem-duyet-vien', 'Tuyển kiểm duyệt viên'],
  ['/tro-thanh-doi-tac', 'Trở thành đối tác'],
  ['/partner-application', 'Đăng ký đối tác'],
  ['/partner/businesses', 'Đối tác · Cơ sở kinh doanh'],
  ['/partner/submissions', 'Đối tác · Hồ sơ đã gửi'],
  ['/partner/settings', 'Đối tác · Tài khoản'],
  ['/partner', 'Đối tác · Tổng quan'],
  ['/admin/applications', 'Quản trị · Đơn đối tác'],
  ['/admin/submissions', 'Quản trị · Duyệt hồ sơ'],
  ['/admin/businesses', 'Quản trị · Cơ sở kinh doanh'],
  ['/admin/users', 'Quản trị · Người dùng'],
  ['/admin/moderators', 'Quản trị · Kiểm duyệt viên'],
  ['/admin/recruitments', 'Quản trị · Tuyển kiểm duyệt viên'],
  ['/admin/settings', 'Quản trị · Tài khoản'],
  ['/admin', 'Quản trị · Tổng quan'],
  ['/moderation/queue', 'Kiểm duyệt · Hàng chờ'],
  ['/moderation/history', 'Kiểm duyệt · Lịch sử'],
  ['/moderation/content', 'Kiểm duyệt · Chi tiết'],
  ['/moderation/settings', 'Kiểm duyệt · Tài khoản'],
  ['/moderation', 'Kiểm duyệt · Tổng quan'],
];

// '/admin' khớp '/admin' và '/admin/...', nhưng không khớp '/administrator'
const matches = (pathname, prefix) => {
  const base = prefix.replace(/\/$/, '');
  return pathname === base || pathname.startsWith(`${base}/`);
};

function titleFor(pathname) {
  const hit = TITLES.find(([prefix]) => matches(pathname, prefix));
  return hit ? `${hit[1]} · ${SITE}` : `${SITE} – Lên kế hoạch du lịch tự túc`;
}

export default function RouteTitle() {
  const { pathname } = useLocation();
  useEffect(() => {
    document.title = titleFor(pathname);
  }, [pathname]);
  return null;
}
