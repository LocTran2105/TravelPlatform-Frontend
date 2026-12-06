import { User, Lock, Mail, MailCheck, Phone, Camera, CheckCircle2, AlertCircle, AtSign, RotateCcw, Loader2 } from 'lucide-react';
import useAccountSettings from '../hooks/useAccountSettings';
import { roleLabel } from '../utils/moderation';
import OtpInput from './OtpInput';
import SiteHeader from './site/SiteHeader';
import { useI18n } from '../i18n';

/**
 * Cài đặt tài khoản ở giao diện du khách.
 * embedded: đặt trong khung có sẵn thanh bên (khu kiểm duyệt) nên bỏ header và nền toàn trang.
 */
const Profile = ({ embedded = false }) => {
  const { t } = useI18n();
  const {
    user, activeTab, changeTab, message, isLoading,
    formData, setFormData, handleUpdateInfo,
    avatarInputRef, avatarBusy, handleAvatarFile, removeAvatar,
    passwordData, setPasswordData, passwordStep, passwordCode, editPasswordCode, codeEmail,
    handleChangePassword, confirmPasswordChange, cancelPasswordChange, resendPasswordCode, resending, resendIn,
  } = useAccountSettings();

  if (!user) return null;

  return (
    <div className={embedded ? 'text-slate-800' : 'min-h-screen bg-slate-50 font-sans text-slate-800'}>
      {!embedded && <SiteHeader search={false} />}

      <main className={embedded ? '' : 'mx-auto mt-8 max-w-5xl px-6 pb-20'}>
        <h1 className="text-2xl font-bold text-slate-900">{t('account.title')}</h1>
        
        <div className="mt-6 flex flex-col gap-8 md:flex-row">
          {/* Sidebar Tabs */}
          <div className="w-full shrink-0 md:w-64">
            <div className="flex flex-col gap-1 rounded-2xl bg-white p-2 shadow-sm border border-slate-100">
              <button
                onClick={() => changeTab('info')}
                className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition-colors ${
                  activeTab === 'info' ? 'bg-orange-50 text-[#E04B3B]' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <User className="h-4.5 w-4.5" /> {t('account.tabInfo')}
              </button>
              <button
                onClick={() => changeTab('password')}
                className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition-colors ${
                  activeTab === 'password' ? 'bg-orange-50 text-[#E04B3B]' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Lock className="h-4.5 w-4.5" /> {t('account.tabPassword')}
              </button>
            </div>
          </div>

          {/* Form Content */}
          <div className="flex-1 rounded-2xl bg-white p-6 shadow-sm border border-slate-100 sm:p-8">
            {message.text && (
              <div className={`mb-6 flex items-start gap-3 rounded-xl border p-4 text-sm ${
                message.type === 'error' ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-emerald-200 bg-emerald-50 text-emerald-800'
              }`}>
                {message.type === 'error' ? <AlertCircle className="h-5 w-5 shrink-0" /> : <CheckCircle2 className="h-5 w-5 shrink-0" />}
                <p>{message.text}</p>
              </div>
            )}

            {activeTab === 'info' ? (
              <form onSubmit={handleUpdateInfo} className="max-w-md space-y-5">
                <div className="mb-8 flex items-center gap-5">
                  <div className="relative flex h-20 w-20 items-center justify-center rounded-full bg-orange-100 text-2xl font-bold text-[#c43d2f]">
                    {user.avatar
                      ? <img src={user.avatar} alt={t('account.avatar')} className="h-20 w-20 rounded-full object-cover" />
                      : user.fullName?.charAt(0).toUpperCase()}
                    {avatarBusy && (
                      <span className="absolute inset-0 flex items-center justify-center rounded-full bg-white/70">
                        <Loader2 className="h-6 w-6 animate-spin text-slate-500" />
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => avatarInputRef.current?.click()}
                      disabled={avatarBusy}
                      aria-label={t('account.changeAvatar')}
                      className="absolute bottom-0 right-0 rounded-full border-2 border-white bg-slate-100 p-1.5 text-slate-600 hover:bg-slate-200 disabled:opacity-60"
                    >
                      <Camera className="h-3.5 w-3.5" />
                    </button>
                    <input ref={avatarInputRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/heic" className="hidden" onChange={handleAvatarFile} />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">{user.fullName}</h3>
                    <p className="text-sm text-slate-500">{roleLabel(user.role)}</p>
                    {user.avatar && (
                      <button type="button" onClick={removeAvatar} disabled={avatarBusy} className="mt-1 text-xs font-semibold text-slate-500 underline hover:text-rose-600 disabled:opacity-60">
                        {t('account.removeAvatar')}
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">{t('account.emailLocked')}</label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                    <input type="email" value={user.email} disabled className="w-full rounded-xl border border-slate-200 bg-slate-100 py-2.5 pl-10 pr-4 text-sm text-slate-500 cursor-not-allowed" />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">{t('account.fullName')}</label>
                  <div className="relative">
                    <User className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                    <input type="text" value={formData.fullName} onChange={(e) => setFormData({...formData, fullName: e.target.value})} required className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm focus:border-[#FF5645] focus:bg-white focus:outline-none" />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">{t('account.phone')}</label>
                  <div className="relative">
                    <Phone className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                    <input type="tel" value={formData.phoneNumber} onChange={(e) => setFormData({...formData, phoneNumber: e.target.value})} className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm focus:border-[#FF5645] focus:bg-white focus:outline-none" />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">Username</label>
                  <div className="relative">
                    <AtSign className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={formData.username}
                      onChange={(e) =>
                        setFormData({ ...formData, username: e.target.value.toLowerCase().replace(/\s/g, '') })
                      }
                      maxLength={10}
                      required
                      placeholder="vd: loc.106"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm focus:border-[#FF5645] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <p className="mt-1.5 text-xs text-slate-500">
                    {t('account.usernameHint')}
                  </p>
                </div>

                <button type="submit" disabled={isLoading} className="tp-btn-primary mt-4 px-6 py-2.5 text-sm disabled:opacity-60">
                  {isLoading ? t('account.saving') : t('account.save')}
                </button>
              </form>
            ) : passwordStep === 'code' ? (
              <form onSubmit={(e) => { e.preventDefault(); confirmPasswordChange(); }} className="max-w-md space-y-5">
                <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-[#E04B3B]">
                    <MailCheck className="h-5 w-5" />
                  </div>
                  <div className="text-sm leading-relaxed text-slate-600">
                    <p className="font-semibold text-slate-900">{t('account.checkEmail')}</p>
                    {t('account.codeSentBefore')} <span className="font-semibold text-slate-800">{codeEmail}</span>{t('account.codeSentAfter')}
                  </div>
                </div>

                <OtpInput
                  value={passwordCode}
                  onChange={editPasswordCode}
                  onComplete={(value) => confirmPasswordChange(value)}
                  disabled={isLoading}
                  invalid={message.type === 'error'}
                  autoFocus
                />

                <div className="flex flex-wrap items-center gap-3">
                  <button type="submit" disabled={isLoading || passwordCode.length !== 6} className="tp-btn-primary px-6 py-2.5 text-sm disabled:opacity-60">
                    {isLoading ? t('account.confirming') : t('account.confirmChange')}
                  </button>
                  <button type="button" onClick={cancelPasswordChange} disabled={isLoading} className="rounded-full border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-60">
                    {t('account.back')}
                  </button>
                </div>

                <p className="text-sm text-slate-500">
                  {t('account.noCode')}{' '}
                  <button
                    type="button"
                    onClick={resendPasswordCode}
                    disabled={resending || resendIn > 0}
                    className="inline-flex items-center gap-1 font-semibold text-[#E04B3B] hover:underline disabled:cursor-not-allowed disabled:text-slate-400 disabled:no-underline"
                  >
                    <RotateCcw className={`h-3.5 w-3.5 ${resending ? 'animate-spin' : ''}`} />
                    {resending ? t('account.sending') : resendIn > 0 ? t('account.resendIn', { s: resendIn }) : t('account.resend')}
                  </button>
                  <span className="mt-1 block text-xs text-slate-400">{t('account.checkSpam')}</span>
                </p>
              </form>
            ) : (
              <form onSubmit={handleChangePassword} className="max-w-md space-y-5">
                <p className="text-sm text-slate-500">
                  {t('account.protectBefore')} <span className="font-semibold text-slate-700">{user.email}</span> {t('account.protectAfter')}
                </p>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">{t('account.currentPassword')}</label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                    <input type="password" value={passwordData.oldPassword} onChange={(e) => setPasswordData({...passwordData, oldPassword: e.target.value})} required className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm focus:border-[#FF5645] focus:bg-white focus:outline-none" />
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">{t('account.newPassword')}</label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                    <input type="password" value={passwordData.newPassword} onChange={(e) => setPasswordData({...passwordData, newPassword: e.target.value})} required placeholder={t('auth.password.placeholder')} className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm focus:border-[#FF5645] focus:bg-white focus:outline-none" />
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">{t('account.confirmPassword')}</label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                    <input type="password" value={passwordData.confirmPassword} onChange={(e) => setPasswordData({...passwordData, confirmPassword: e.target.value})} required className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm focus:border-[#FF5645] focus:bg-white focus:outline-none" />
                  </div>
                </div>

                <button type="submit" disabled={isLoading} className="tp-btn-primary mt-4 px-6 py-2.5 text-sm disabled:opacity-60">
                  {isLoading ? t('account.sendingCode') : t('account.sendCode')}
                </button>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

export default Profile;