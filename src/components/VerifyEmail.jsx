import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowRight, CheckCircle2, Compass, Mail, MailCheck, RotateCcw, X } from 'lucide-react';
import { API_BASE_URL } from '../config/api';
import { getSafeRedirect, withRedirect } from '../utils/redirect';
import { toast } from '../utils/toast';
import { waitForCodeDelivery } from '../utils/codeDelivery';
import useCountdown from '../hooks/useCountdown';
import OtpInput from './OtpInput';
import SiteThemeToggle from './site/SiteThemeToggle';
import LanguageToggle from './LanguageToggle';
import { t as translate, useI18n } from '../i18n';

const CODE_LENGTH = 6;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const serverMessage = (error, fallback) => {
  const data = error?.response?.data;
  if (typeof data === 'string' && data.trim()) return data.replace(/^(?:Lỗi|Error):\s*/, '');
  if (data && typeof data.message === 'string') return data.message;
  return error?.response ? fallback : translate('common.error.cannotConnect');
};

// Máy chủ báo "…đợi 42 giây…" / "…wait 42 seconds…" khi gửi lại quá sớm: lấy số giây để đếm ngược tiếp
const waitSecondsOf = (message) => Number(message.match(/(\d+)\s*(?:giây|seconds?)/i)?.[1] || 0);

/**
 * Trang nhập mã 6 số xác minh email: /verify-email?email=...&redirect=...
 * Vào từ trang Đăng ký (mã vừa gửi) hoặc từ trang Đăng nhập khi tài khoản chưa xác minh (tự gửi mã mới).
 */
const VerifyEmail = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { t } = useI18n();
  const redirect = getSafeRedirect(location.search);
  const sentInfo = location.state || {};

  const [email, setEmail] = useState(searchParams.get('email') || '');
  const [editingEmail, setEditingEmail] = useState(!searchParams.get('email'));
  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(
    sentInfo.justRegistered ? t('auth.verify.sendingTo', { email: searchParams.get('email') }) : '',
  );
  const [resendIn, startResendCountdown] = useCountdown(sentInfo.justRegistered ? sentInfo.resendAfterSeconds || 60 : 0);

  // Email được gửi ở nền: theo dõi kết quả để báo khi gửi xong hoặc gửi lỗi
  const [deliveryId, setDeliveryId] = useState(sentInfo.deliveryId || null);
  useEffect(() => {
    if (!deliveryId) return undefined;
    const controller = new AbortController();
    waitForCodeDelivery(deliveryId, controller.signal).then((result) => {
      if (!result || controller.signal.aborted) return;
      if (result.status === 'FAILED') {
        setNotice('');
        setError(result.message);
        startResendCountdown(0); // mã lỗi đã bị hủy: cho gửi lại ngay
      } else {
        setNotice((current) => (current ? result.message : current));
      }
    });
    return () => controller.abort();
  }, [deliveryId, startResendCountdown]);

  const resend = async () => {
    if (resending || resendIn > 0) return;
    const target = email.trim();
    if (!EMAIL_REGEX.test(target)) {
      setError(t('auth.verify.badEmail'));
      return;
    }
    setResending(true);
    setError('');
    try {
      const { data } = await axios.post(`${API_BASE_URL}/api/auth/resend-verification`, { email: target });
      setNotice(data?.message || t('auth.verify.sendingNewTo', { email: target }));
      setCode('');
      setEditingEmail(false);
      startResendCountdown(data?.resendAfterSeconds || 60);
      setDeliveryId(data?.deliveryId || null);
    } catch (err) {
      const message = serverMessage(err, t('auth.verify.resendFailed'));
      setNotice('');
      setError(message);
      startResendCountdown(waitSecondsOf(message));
    } finally {
      setResending(false);
    }
  };

  // Từ trang Đăng nhập (tài khoản chưa xác minh): tự gửi mã mới một lần
  const autoSentRef = useRef(false);
  useEffect(() => {
    if (!sentInfo.autoSend || autoSentRef.current || !email) return;
    autoSentRef.current = true;
    resend();
    // chỉ chạy lúc mở trang
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const verify = async (value = code) => {
    if (verifying) return;
    const target = email.trim();
    if (!EMAIL_REGEX.test(target)) {
      setError(t('auth.verify.badEmail'));
      return;
    }
    if (value.length !== CODE_LENGTH) {
      setError(t('auth.verify.needDigits', { n: CODE_LENGTH }));
      return;
    }
    setVerifying(true);
    setError('');
    try {
      await axios.post(`${API_BASE_URL}/api/auth/verify-email`, { email: target, code: value });
      toast.success(t('auth.verify.success'));
      navigate(withRedirect('/login', redirect), {
        replace: true,
        state: { email: target, notice: t('auth.verify.verifiedNotice') },
      });
    } catch (err) {
      setNotice('');
      setError(serverMessage(err, t('auth.verify.failed')));
      setCode('');
    } finally {
      setVerifying(false);
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    verify();
  };

  return (
    <div className="tp-site relative min-h-screen w-full overflow-hidden !bg-[#070b0a] text-slate-800 antialiased">
      <div className="absolute right-5 top-5 z-20 flex items-center gap-2">
        <LanguageToggle className="tp-icon-button" />
        <SiteThemeToggle className="tp-icon-button" />
      </div>
      <div
        className="absolute inset-0 scale-110 bg-cover bg-center blur-md"
        style={{
          backgroundImage: `url('https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?q=80&w=2400&auto=format&fit=crop')`,
        }}
        aria-hidden="true"
      />
      <div className="absolute inset-0 bg-slate-950/55" aria-hidden="true" />

      <Link to="/" className="relative z-10 inline-flex items-center gap-2 p-6">
        <div className="tp-logo-mark">
          <Compass className="h-5 w-5" />
        </div>
        <span className="text-lg font-bold text-white">TravelPlatform</span>
      </Link>

      <div className="relative z-10 flex min-h-[calc(100vh-84px)] items-center justify-center px-4 pb-10">
        <div className="relative w-full max-w-md rounded-2xl bg-white p-8 shadow-2xl sm:p-9">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="absolute right-5 top-5 text-slate-400 transition-colors hover:text-slate-600"
            title={t('common.action.close')}
          >
            <X className="h-5 w-5" />
          </button>

          <div className="mb-6 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-50 text-[#E04B3B]">
              <MailCheck className="h-7 w-7" />
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">{t('auth.verify.title')}</h2>
            {editingEmail ? (
              <p className="mt-1.5 text-sm text-slate-500">{t('auth.verify.enterEmail')}</p>
            ) : (
              <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
                {t('auth.verify.enterCode', { n: CODE_LENGTH })}
                <br />
                <span className="font-semibold text-slate-800">{email}</span>
                <button
                  type="button"
                  onClick={() => { setEditingEmail(true); setNotice(''); setError(''); }}
                  className="ml-2 text-xs font-semibold text-[#E04B3B] hover:underline"
                >
                  {t('auth.verify.change')}
                </button>
              </p>
            )}
          </div>

          {error && (
            <div className="mb-5 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700" role="alert">
              <AlertCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-rose-500" />
              <span>{error}</span>
            </div>
          )}
          {notice && !error && (
            <div className="mb-5 flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800" role="status">
              <CheckCircle2 className="mt-0.5 h-5 w-5 flex-shrink-0 text-emerald-600" />
              <span>{notice}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            {editingEmail && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700" htmlFor="verify-email">Email</label>
                <div className="relative">
                  <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                    <Mail className="h-4 w-4" />
                  </div>
                  <input
                    id="verify-email"
                    type="email"
                    value={email}
                    onChange={(e) => { setEmail(e.target.value); setError(''); }}
                    placeholder="traveler@example.com"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-800 placeholder-slate-400 transition-all focus:border-[#FF5645] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FF5645]/25"
                  />
                </div>
              </div>
            )}

            <OtpInput
              value={code}
              onChange={(value) => { setCode(value); if (error) setError(''); }}
              onComplete={(value) => verify(value)}
              disabled={verifying}
              invalid={Boolean(error)}
              autoFocus={!editingEmail}
            />

            <button
              type="submit"
              disabled={verifying || code.length !== CODE_LENGTH}
              className="tp-btn-primary w-full px-4 py-3 text-sm disabled:cursor-not-allowed disabled:opacity-60"
            >
              {verifying ? (
                <span>{t('auth.verify.verifying')}</span>
              ) : (
                <>
                  <span>{t('auth.verify.submit')}</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-5 text-center text-sm text-slate-500">
            {t('auth.verify.noCode')}{' '}
            <button
              type="button"
              onClick={resend}
              disabled={resending || resendIn > 0}
              className="inline-flex items-center gap-1 font-semibold text-[#E04B3B] transition-colors hover:text-[#c43d2f] hover:underline disabled:cursor-not-allowed disabled:text-slate-400 disabled:no-underline"
            >
              <RotateCcw className={`h-3.5 w-3.5 ${resending ? 'animate-spin' : ''}`} />
              {resending ? t('auth.verify.sending') : resendIn > 0 ? t('auth.verify.resendIn', { s: resendIn }) : editingEmail ? t('auth.verify.send') : t('auth.verify.resend')}
            </button>
            <p className="mt-1.5 text-xs text-slate-400">{t('auth.verify.validity')}</p>
          </div>

          <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-5 text-xs sm:text-sm">
            <Link to={withRedirect('/register', redirect)} className="font-medium text-slate-500 hover:text-[#E04B3B]">
              {t('auth.verify.otherEmail')}
            </Link>
            <Link to={withRedirect('/login', redirect)} className="font-semibold text-[#E04B3B] hover:text-[#c43d2f] hover:underline">
              {t('auth.verify.backToLogin')}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default VerifyEmail;
