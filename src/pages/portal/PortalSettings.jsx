import { Camera, KeyRound, Loader2, MailCheck, RotateCcw, Save, Trash2, UserRound } from 'lucide-react';
import useAccountSettings from '../../hooks/useAccountSettings';
import Button from '../../components/portal/Button';
import OtpInput from '../../components/OtpInput';
import { roleLabel } from '../../utils/moderation';
import { useI18n } from '../../i18n';

/** Cài đặt tài khoản trong Admin / Partner Portal (giữ nguyên thanh bên). Xử lý dùng chung với trang du khách. */
export default function PortalSettings() {
  const { t } = useI18n();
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
          <h1>{t('account.portalTitle')}</h1>
          <p>{t('account.portalSubtitle')}</p>
        </div>
      </div>

      <section className="portal-panel portal-settings">
        <div className="portal-settings-tabs" role="tablist" aria-label={t('account.sections')}>
          <button type="button" role="tab" aria-selected={activeTab === 'info'} onClick={() => changeTab('info')}>
            <UserRound size={16} aria-hidden="true" /> {t('account.tabInfo')}
          </button>
          <button type="button" role="tab" aria-selected={activeTab === 'password'} onClick={() => changeTab('password')}>
            <KeyRound size={16} aria-hidden="true" /> {t('account.tabPassword')}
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
                  <Button size="sm" icon={Camera} loading={avatarBusy} onClick={() => avatarInputRef.current?.click()}>{t('account.changePhoto')}</Button>
                  {user.avatar && <Button size="sm" variant="ghost" icon={Trash2} disabled={avatarBusy} onClick={removeAvatar}>{t('account.removePhoto')}</Button>}
                </div>
                <input ref={avatarInputRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/heic" hidden onChange={handleAvatarFile} />
              </div>
            </div>

            <div className="portal-form-grid">
              <label className="portal-field full">
                <span>{t('account.emailLocked')}</span>
                <input type="email" value={user.email || ''} disabled />
              </label>
              <label className="portal-field full">
                <span>{t('account.fullName')}</span>
                <input type="text" value={formData.fullName} onChange={setField('fullName')} required />
              </label>
              <label className="portal-field">
                <span>{t('account.phone')}</span>
                <input type="tel" value={formData.phoneNumber} onChange={setField('phoneNumber')} />
              </label>
              <label className="portal-field">
                <span>Username</span>
                <input type="text" value={formData.username} maxLength={10} required placeholder="vd: loc.106"
                  onChange={(e) => setFormData({ ...formData, username: e.target.value.toLowerCase().replace(/\s/g, '') })} />
              </label>
            </div>
            <p className="portal-settings-hint">{t('account.usernameHint')}</p>
            <div><Button type="submit" variant="primary" icon={Save} loading={isLoading}>{t('account.save')}</Button></div>
          </form>
        ) : passwordStep === 'code' ? (
          <form onSubmit={(e) => { e.preventDefault(); confirmPasswordChange(); }} className="portal-settings-form">
            <div className="portal-alert info">
              <MailCheck size={18} aria-hidden="true" />
              <span>{t('account.codeSentBefore')} <strong>{codeEmail}</strong>{t('account.codeSentAfter')}</span>
            </div>
            <OtpInput value={passwordCode} onChange={editPasswordCode} onComplete={(value) => confirmPasswordChange(value)}
              disabled={isLoading} invalid={message.type === 'error'} autoFocus />
            <div className="portal-page-actions">
              <Button type="submit" variant="primary" loading={isLoading} disabled={passwordCode.length !== 6}>{t('account.confirmChange')}</Button>
              <Button variant="ghost" disabled={isLoading} onClick={cancelPasswordChange}>{t('account.back')}</Button>
              <Button variant="ghost" icon={resending ? Loader2 : RotateCcw} disabled={resending || resendIn > 0} onClick={resendPasswordCode}>
                {resending ? t('account.sending') : resendIn > 0 ? t('account.resendIn', { s: resendIn }) : t('account.resend')}
              </Button>
            </div>
            <p className="portal-settings-hint">{t('account.noEmailYet')}</p>
          </form>
        ) : (
          <form onSubmit={handleChangePassword} className="portal-settings-form">
            <p className="portal-settings-hint">{t('account.protectBefore')} <strong>{user.email}</strong> {t('account.protectAfter')}</p>
            <label className="portal-field">
              <span>{t('account.currentPassword')}</span>
              <input type="password" autoComplete="current-password" value={passwordData.oldPassword} onChange={setPassword('oldPassword')} required />
            </label>
            <label className="portal-field">
              <span>{t('account.newPassword')}</span>
              <input type="password" autoComplete="new-password" placeholder={t('auth.password.placeholder')} value={passwordData.newPassword} onChange={setPassword('newPassword')} required />
            </label>
            <label className="portal-field">
              <span>{t('account.confirmPassword')}</span>
              <input type="password" autoComplete="new-password" value={passwordData.confirmPassword} onChange={setPassword('confirmPassword')} required />
            </label>
            <div><Button type="submit" variant="primary" loading={isLoading}>{t('account.sendCode')}</Button></div>
          </form>
        )}
      </section>
    </div>
  );
}
