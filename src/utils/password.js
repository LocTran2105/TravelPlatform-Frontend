/** Quy định mật khẩu, khớp PasswordPolicy ở backend. Trả về thông báo lỗi hoặc '' nếu hợp lệ. */
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72;

export const passwordError = (password) => {
  if (!password || !password.trim()) return 'Vui lòng nhập mật khẩu!';
  if (password.length < PASSWORD_MIN) return `Mật khẩu cần ít nhất ${PASSWORD_MIN} ký tự.`;
  if (password.length > PASSWORD_MAX) return `Mật khẩu dài tối đa ${PASSWORD_MAX} ký tự.`;
  return '';
};
