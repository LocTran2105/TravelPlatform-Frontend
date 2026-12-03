import { Camera, KeyRound, Loader2, MailCheck, RotateCcw, Save, Trash2, UserRound } from 'lucide-react';
import useAccountSettings from '../../hooks/useAccountSettings';
import Button from '../../components/portal/Button';
import OtpInput from '../../components/OtpInput';
import { roleLabel } from '../../utils/moderation';

/** Cài đặt tài khoản trong Admin / Partner Portal (giữ nguyên thanh bên). Xử lý dùng chung với trang du khách. */
export default function PortalSettings() {
  const {
    user, activeTab, changeTab, message, isLoading,
    formData, setFormData, handleUpdateInfo,
    avatarInputRef, avatarBusy, handleAvatarFile, removeAvatar,
    passwordData, setPasswordData, passwordStep, passwordCode, editPasswordCode, codeEmail,
    handleChangePassword, confirmPasswordChange, cancelPasswordChange, resendPasswordCode, resending, resendIn,
  } = useAccountSettings();

  if (!user) return null;
  const setField = (name) => (e) => setFormData({ ...formData, [name]: e.target.value });
  const setPassword = (name) => (e) => setPasswordData({ ...passwordData, [name]: e.target.value });

  return (
    <div className="portal-page">
      <div className="portal-page-heading">
        <div>
          <h1>Tài khoản của tôi</h1>
          <p>Thông tin hiển thị và mật khẩu đăng nhập của bạn.</p>
        </div>
      </div>

      <section className="portal-panel portal-settings">
        <div className="portal-settings-tabs" role="tablist" aria-label="Mục cài đặt">
          <button type="button" role="tab" aria-selected={activeTab === 'info'} onClick={() => changeTab('info')}>
            <UserRound size={16} aria-hidden="true" /> Thông tin cá nhân
          </button>
          <button type="button" role="tab" aria-selected={activeTab === 'password'} onClick={() => changeTab('password')}>
            <KeyRound size={16} aria-hidden="true" /> Đổi mật khẩu
          </button>
        </div>

        {message.text && (
          <div className={`portal-alert ${message.type === 'error' ? 'error' : 'success'}`} role={message.type === 'error' ? 'alert' : 'status'}>
            {message.text}
          </div>
        )}

        {activeTab === 'info' ? (
          <form onSubmit={handleUpdateInfo} className="portal-settings-form">
            <div className="portal-settings-avatar">
              <div className="portal-avatar" aria-hidden="true">
                {user.avatar ? <img src={user.avatar} alt="" /> : (user.fullName || user.email || 'U').charAt(0).toUpperCase()}
              </div>
              <div>
                <strong>{user.fullName}</strong>
                <span>{roleLabel(user.role)}</span>
                <div className="portal-settings-avatar-actions">
                  <Button size="sm" icon={Camera} loading={avatarBusy} onClick={() => avatarInputRef.current?.click()}>Đổi ảnh</Button>
                  {user.avatar && <Button size="sm" variant="ghost" icon={Trash2} disabled={avatarBusy} onClick={removeAvatar}>Gỡ ảnh</Button>}
                </div>
                <input ref={avatarInputRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/heic" hidden onChange={handleAvatarFile} />
              </div>
            </div>

            <div className="portal-form-grid">
              <label className="portal-field full">
                <span>Email (không đổi được)</span>
                <input type="email" value={user.email || ''} disabled />
              </label>
              <label className="portal-field full">
                <span>Họ và tên</span>
                <input type="text" value={formData.fullName} onChange={setField('fullName')} required />
              </label>
              <label className="portal-field">
                <span>Số điện thoại</span>
                <input type="tel" value={formData.phoneNumber} onChange={setField('phoneNumber')} />
              </label>
              <label className="portal-field">
                <span>Username</span>
                <input type="text" value={formData.username} maxLength={10} required placeholder="vd: loc.106"
                  onChange={(e) => setFormData({ ...formData, username: e.target.value.toLowerCase().replace(/\s/g, '') })} />
              </label>
            </div>
            <p className="portal-settings-hint">Username dài 3–10 ký tự: chữ thường, số và . _ - ; bắt đầu và kết thúc bằng chữ hoặc số.</p>
            <div><Button type="submit" variant="primary" icon={Save} loading={isLoading}>Lưu thay đổi</Button></div>
          </form>
        ) : passwordStep === 'code' ? (
          <form onSubmit={(e) => { e.preventDefault(); confirmPasswordChange(); }} className="portal-settings-form">
            <div className="portal-alert info">
              <MailCheck size={18} aria-hidden="true" />
              <span>Nhập mã 6 số vừa gửi tới <strong>{codeEmail}</strong>. Mật khẩu chỉ đổi sau khi nhập đúng mã (hiệu lực 10 phút).</span>
            </div>
            <OtpInput value={passwordCode} onChange={editPasswordCode} onComplete={(value) => confirmPasswordChange(value)}
              disabled={isLoading} invalid={message.type === 'error'} autoFocus />
            <div className="portal-page-actions">
              <Button type="submit" variant="primary" loading={isLoading} disabled={passwordCode.length !== 6}>Xác nhận đổi mật khẩu</Button>
              <Button variant="ghost" disabled={isLoading} onClick={cancelPasswordChange}>Quay lại</Button>
              <Button variant="ghost" icon={resending ? Loader2 : RotateCcw} disabled={resending || resendIn > 0} onClick={resendPasswordCode}>
                {resending ? 'Đang gửi...' : resendIn > 0 ? `Gửi lại sau ${resendIn}s` : 'Gửi lại mã'}
              </Button>
            </div>
            <p className="portal-settings-hint">Chưa thấy email? Hãy kiểm tra cả thư mục Spam / Quảng cáo.</p>
          </form>
        ) : (
          <form onSubmit={handleChangePassword} className="portal-settings-form">
            <p className="portal-settings-hint">Trước khi đổi mật khẩu, hệ thống gửi mã xác nhận tới <strong>{user.email}</strong>.</p>
            <label className="portal-field">
              <span>Mật khẩu hiện tại</span>
              <input type="password" autoComplete="current-password" value={passwordData.oldPassword} onChange={setPassword('oldPassword')} required />
            </label>
            <label className="portal-field">
              <span>Mật khẩu mới</span>
              <input type="password" autoComplete="new-password" placeholder="Ít nhất 8 ký tự" value={passwordData.newPassword} onChange={setPassword('newPassword')} required />
            </label>
            <label className="portal-field">
              <span>Xác nhận mật khẩu mới</span>
              <input type="password" autoComplete="new-password" value={passwordData.confirmPassword} onChange={setPassword('confirmPassword')} required />
            </label>
            <div><Button type="submit" variant="primary" loading={isLoading}>Gửi mã xác nhận</Button></div>
          </form>
        )}
      </section>
    </div>
  );
}
