import { t } from '../i18n';

/** Quy định mật khẩu, khớp PasswordPolicy ở backend. Trả về thông báo lỗi hoặc '' nếu hợp lệ. */
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72;

export const passwordError = (password) => {
  if (!password || !password.trim()) return t('auth.password.required');
  if (password.length < PASSWORD_MIN) return t('auth.password.tooShort', { n: PASSWORD_MIN });
  if (password.length > PASSWORD_MAX) return t('auth.password.tooLong', { n: PASSWORD_MAX });
  return '';
};
