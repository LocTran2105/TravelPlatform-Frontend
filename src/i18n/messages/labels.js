// Nhãn mã trạng thái / loại dùng chung (utils/portalFormat.js, utils/moderation.js).
export default {
  vi: {
    businessType: {
      HOTEL: 'Khách sạn', HOMESTAY: 'Homestay', RESORT: 'Resort', HOSTEL: 'Hostel', APARTMENT: 'Căn hộ lưu trú',
      RESTAURANT: 'Nhà hàng', EATERY: 'Quán ăn', CAFE: 'Quán cà phê', COFFEE_SHOP: 'Cửa hàng cà phê',
      ATTRACTION: 'Điểm tham quan', TOURIST_SITE: 'Khu du lịch', SPA: 'Spa', SHOP: 'Cửa hàng', OTHER: 'Khác',
      none: 'Chưa phân loại',
    },
    greeting: { morning: 'Chào buổi sáng', noon: 'Chào buổi trưa', afternoon: 'Chào buổi chiều', evening: 'Chào buổi tối' },
    age: { minutes: '{n} phút', hours: '{n} giờ', days: '{n} ngày' },
    ago: '{age} trước',
    businessStatus: {
      DRAFT: 'Bản nháp', PENDING: 'Đang chờ duyệt', VERIFIED: 'Đã xác minh', REJECTED: 'Cần cập nhật', unknown: 'Chưa xác định',
    },
    submissionStatus: { APPROVED: 'Đã duyệt', REJECTED: 'Từ chối', CANCELLED: 'Đã hủy', PENDING: 'Đang chờ duyệt' },
    targetType: { POST: 'Bài viết', POST_COMMENT: 'Bình luận', PLACE_REVIEW: 'Đánh giá địa điểm', default: 'Nội dung' },
    reason: {
      SPAM: 'Spam / quảng cáo', HARASSMENT: 'Quấy rối, xúc phạm', SENSITIVE: 'Nhạy cảm / bạo lực',
      MISINFORMATION: 'Thông tin sai sự thật', OTHER: 'Lý do khác',
    },
    action: { HIDE: 'Ẩn nội dung', RESTORE: 'Khôi phục', DISMISS: 'Bỏ qua báo cáo' },
    reportStatus: { PENDING: 'Đang chờ', RESOLVED: 'Đã xử lý', REJECTED: 'Đã bỏ qua' },
    role: { ROLE_ADMIN: 'Quản trị viên', ROLE_MODERATOR: 'Kiểm duyệt viên', ROLE_PARTNER: 'Đối tác', ROLE_TRAVELLER: 'Người dùng' },
  },
  en: {
    businessType: {
      HOTEL: 'Hotel', HOMESTAY: 'Homestay', RESORT: 'Resort', HOSTEL: 'Hostel', APARTMENT: 'Serviced apartment',
      RESTAURANT: 'Restaurant', EATERY: 'Eatery', CAFE: 'Café', COFFEE_SHOP: 'Coffee shop',
      ATTRACTION: 'Attraction', TOURIST_SITE: 'Tourist site', SPA: 'Spa', SHOP: 'Shop', OTHER: 'Other',
      none: 'Uncategorized',
    },
    greeting: { morning: 'Good morning', noon: 'Good afternoon', afternoon: 'Good afternoon', evening: 'Good evening' },
    age: { minutes: '{n} min', hours: '{n} h', days: '{n} d' },
    ago: '{age} ago',
    businessStatus: {
      DRAFT: 'Draft', PENDING: 'Pending review', VERIFIED: 'Verified', REJECTED: 'Needs update', unknown: 'Unknown',
    },
    submissionStatus: { APPROVED: 'Approved', REJECTED: 'Rejected', CANCELLED: 'Cancelled', PENDING: 'Pending review' },
    targetType: { POST: 'Post', POST_COMMENT: 'Comment', PLACE_REVIEW: 'Place review', default: 'Content' },
    reason: {
      SPAM: 'Spam / advertising', HARASSMENT: 'Harassment, insults', SENSITIVE: 'Sensitive / violent',
      MISINFORMATION: 'False information', OTHER: 'Other reason',
    },
    action: { HIDE: 'Hide content', RESTORE: 'Restore', DISMISS: 'Dismiss report' },
    reportStatus: { PENDING: 'Pending', RESOLVED: 'Resolved', REJECTED: 'Dismissed' },
    role: { ROLE_ADMIN: 'Administrator', ROLE_MODERATOR: 'Moderator', ROLE_PARTNER: 'Partner', ROLE_TRAVELLER: 'User' },
  },
};
