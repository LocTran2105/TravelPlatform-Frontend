import { useEffect, useState } from 'react';
import axios from 'axios';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  Compass,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  X,
} from 'lucide-react';
import { GoogleLogin } from '@react-oauth/google';
import { getHomePathForRole, normalizeRole } from '../utils/auth';
import { getSafeRedirect, verifyEmailPath, withRedirect } from '../utils/redirect';
import { toast } from '../utils/toast';
import { API_BASE_URL } from '../config/api';
import SiteThemeToggle from './site/SiteThemeToggle';
import { clearAuthNotice, readAuthNotice } from '../api/axiosClient';
import LanguageToggle from './LanguageToggle';
import { useI18n } from '../i18n';

const Login = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { t, lang } = useI18n();
  // Địa chỉ cần quay lại sau khi đăng nhập (vd: trang chấp nhận lời mời từ email)
  const redirect = getSafeRedirect(location.search);

  // Vừa xác minh email xong (trang /verify-email chuyển sang): điền sẵn email và hiện lời nhắn
  const fromVerify = location.state || {};

  // State form (khởi tạo email và ghi nhớ đăng nhập từ localStorage)
  const [email, setEmail] = useState(() => {
    return fromVerify.email || localStorage.getItem('saved_travel_email') || '';
  });
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(() => {
    return Boolean(localStorage.getItem('saved_travel_email'));
  });
  const [showPassword, setShowPassword] = useState(false);

  // State trạng thái
  const [isLoading, setIsLoading] = useState(false);
  // Vừa bị đăng xuất vì hết phiên / tài khoản bị khóa: hiện lý do (đọc ở đây, xóa trong effect)
  const [errorMessage, setErrorMessage] = useState(readAuthNotice);
  useEffect(() => { clearAuthNotice(); }, []);
  const [successMessage, setSuccessMessage] = useState(fromVerify.notice || '');

  // State Modal Quên mật khẩu
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotStatus, setForgotStatus] = useState({ loading: false, sent: false, error: '' });

  // Xử lý gửi form đăng nhập
  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    // Kiểm tra tính hợp lệ cơ bản
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMessage(t('auth.login.missingFields'));
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      setErrorMessage(t('auth.login.badEmail'));
      return;
    }

    setIsLoading(true);

    try {
      // Gọi API login của backend Spring Boot
      const response = await axios.post(`${API_BASE_URL}/api/auth/login`, {
        email: trimmedEmail,
        password: password,
      });

      // Trích xuất dữ liệu trả về từ backend (AuthResponse: { token, id, email, fullName, role })
      const data = response.data;
      const token = data?.token || data?.accessToken || (typeof data === 'string' ? data : null);

      if (token) {
        localStorage.setItem('token', token);
      } else {
        localStorage.setItem('token', JSON.stringify(data));
      }

      // Lưu thông tin người dùng nếu có
      if (data && typeof data === 'object') {
        const role = normalizeRole(data.role);

        const userInfo = {
          id: data.id,
          email: data.email || trimmedEmail,
          fullName: data.fullName || t('common.defaultTraveller'),
          role,
        };

        localStorage.setItem('user', JSON.stringify(userInfo));
      }

      // Quản lý ghi nhớ email
      if (rememberMe) {
        localStorage.setItem('saved_travel_email', trimmedEmail);
      } else {
        localStorage.removeItem('saved_travel_email');
      }

      setSuccessMessage(t('auth.login.success'));

      const targetPath = redirect || getHomePathForRole(data.role);

      setTimeout(() => {
        navigate(targetPath, { replace: true });
      }, 700);
    } catch (error) {
      console.error('Lỗi khi đăng nhập:', error);

      if (error.response?.data?.code === 'EMAIL_NOT_VERIFIED') {
        // Tài khoản chưa xác minh email: sang trang nhập mã (tự gửi mã mới)
        toast.info(error.response.data.message);
        navigate(verifyEmailPath(error.response.data.email || trimmedEmail, redirect), { state: { autoSend: true } });
      } else if (error.response) {
        const serverMsg = error.response.data?.message || (typeof error.response.data === 'string' ? error.response.data : '');
        if (serverMsg) {
          setErrorMessage(serverMsg);
        } else if (error.response.status === 401 || error.response.status === 400) {
          setErrorMessage(t('auth.login.wrongCredentials'));
        } else {
          setErrorMessage(t('auth.login.serverError', { status: error.response.status }));
        }
      } else if (error.request) {
        setErrorMessage(t('auth.login.backendDown', { url: API_BASE_URL }));
      } else {
        setErrorMessage(t('auth.login.unexpected'));
      }
    } finally {
      setIsLoading(false);
    }
  };

  // Xử lý đăng nhập Google
  const handleGoogleSuccess = async (credentialResponse) => {
    try {
      const googleToken = credentialResponse.credential;

      const response = await axios.post(
        `${API_BASE_URL}/api/auth/google`,
        {
          token: googleToken,
        }
      );

      const data = response.data;
      const token = data?.token || data?.accessToken;

      // Kiểm tra token
      if (!token) {
        throw new Error(t('auth.login.noToken'));
      }

      localStorage.setItem('token', token);

      // Lưu thông tin người dùng và phân quyền
      if (data && typeof data === 'object') {
        const role = normalizeRole(data.role);

        const userInfo = {
          id: data.id,
          email: data.email,
          fullName: data.fullName || t('common.defaultTraveller'),
          role: role,
        };

        localStorage.setItem('user', JSON.stringify(userInfo));

        // Điều hướng theo quyền tài khoản
        navigate(redirect || getHomePathForRole(role), {
          replace: true,
        });
      }
    } catch (error) {
      console.error('Lỗi gửi token xuống Backend:', error);

      setErrorMessage(
        error.message || t('auth.login.googleFailed')
      );
    }
  };

  // Điền nhanh tài khoản thử nghiệm (tiện lợi khi test/chấm điểm)
  const handleQuickFillDemo = () => {
    setEmail('demo.traveler@example.com');
    setPassword('travel123456');
    setErrorMessage('');
  };

  // Xử lý gửi yêu cầu quên mật khẩu
  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    if (!forgotEmail.trim()) {
      setForgotStatus({ loading: false, sent: false, error: t('auth.forgot.emptyEmail') });
      return;
    }
    setForgotStatus({ loading: true, sent: false, error: '' });

    try {
      // Gọi API thực tế
      // encodeURIComponent: email có dấu + (vd. ten+travel@gmail.com) không bị đổi thành dấu cách
      await axios.post(`${API_BASE_URL}/api/auth/forgot-password?email=${encodeURIComponent(forgotEmail.trim())}`);
      
      setForgotStatus({
        loading: false,
        sent: true,
        error: '',
      });
    } catch (error) {
      const data = error.response?.data;
      const msg = (typeof data === 'string' && data) || data?.message || t('auth.forgot.sendFailed');
      setForgotStatus({ loading: false, sent: false, error: msg });
    }
  };

  return (
    <div className="tp-site relative min-h-screen w-full overflow-hidden !bg-[#070b0a] text-slate-800 antialiased">
      <div className="absolute right-5 top-5 z-20 flex items-center gap-2">
        <LanguageToggle className="tp-icon-button" />
        <SiteThemeToggle className="tp-icon-button" />
      </div>
      {/* ================= NỀN: ẢNH DU LỊCH LÀM MỜ ================= */}
      <div
        className="absolute inset-0 scale-110 bg-cover bg-center blur-md"
        style={{
          backgroundImage: `url('https://images.unsplash.com/photo-1469474968028-56623f02e42e?q=80&w=2400&auto=format&fit=crop')`,
        }}
        aria-hidden="true"
      />
      <div className="absolute inset-0 bg-slate-950/55" aria-hidden="true" />

      {/* Logo góc trên bên trái — bấm để quay lại trang chủ */}
      <Link to="/" className="relative z-10 inline-flex items-center gap-2 p-6">
        <div className="tp-logo-mark">
          <Compass className="h-5 w-5" />
        </div>
        <span className="text-lg font-bold text-white">TravelPlatform</span>
      </Link>

      {/* ================= MODAL ĐĂNG NHẬP ================= */}
      <div className="relative z-10 flex min-h-[calc(100vh-84px)] items-center justify-center px-4 pb-10">
        <div className="relative w-full max-w-md rounded-2xl bg-white p-8 shadow-2xl sm:p-9">
          {/* Nút đóng — quay về trang chủ */}
          <button
            type="button"
            onClick={() => navigate('/')}
            className="absolute right-5 top-5 text-slate-400 transition-colors hover:text-slate-600"
            title={t('common.action.close')}
          >
            <X className="h-5 w-5" />
          </button>

          {/* Tiêu đề */}
          <div className="mb-7 text-center">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
              {t('auth.login.title')}
            </h2>
            <p className="mt-1.5 text-sm text-slate-500">
              {t('auth.login.subtitle')}
            </p>
          </div>

          {/* Thông báo lỗi nếu có */}
          {errorMessage && (
            <div className="mb-5 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700">
              <AlertCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-rose-500" />
              <div className="flex-1">
                <p className="font-medium text-rose-800">{t('auth.login.failedTitle')}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-rose-600 sm:text-sm">
                  {errorMessage}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setErrorMessage('')}
                className="p-0.5 text-rose-400 hover:text-rose-600"
                title={t('auth.login.closeNotice')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Thông báo thành công */}
          {successMessage && (
            <div className="mb-5 flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
              <CheckCircle2 className="h-5 w-5 flex-shrink-0 text-emerald-600" />
              <span>{successMessage}</span>
            </div>
          )}

          {/* Nút Đăng nhập bằng Google */}
          <div className="mb-6 flex w-full justify-center">
            <GoogleLogin
              onSuccess={handleGoogleSuccess}
              onError={() => setErrorMessage(t('auth.login.googleFailed'))}
              locale={lang}
              useOneTap
              theme="outline"
              size="large"
              text="continue_with"
              shape="rectangular"
            />
          </div>

          {/* Dải phân cách */}
          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-200" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="bg-white px-3 font-medium tracking-wider text-slate-400">
                {t('auth.login.orAccount')}
              </span>
            </div>
          </div>

          {/* Form nhập Email & Mật khẩu */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                {t('auth.login.email')}
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                  <Mail className="h-4 w-4" />
                </div>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errorMessage) setErrorMessage('');
                  }}
                  placeholder="traveler@example.com"
                  autoComplete="email"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-800 placeholder-slate-400 transition-all focus:border-[#FF5645] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FF5645]/25"
                />
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="block text-xs font-semibold text-slate-700">
                  {t('auth.login.password')}
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setForgotEmail(email);
                    setShowForgotModal(true);
                  }}
                  className="text-xs font-medium text-[#E04B3B] transition-colors hover:text-[#c43d2f] hover:underline"
                >
                  {t('auth.login.forgot')}
                </button>
              </div>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                  <Lock className="h-4 w-4" />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errorMessage) setErrorMessage('');
                  }}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-11 text-sm text-slate-800 placeholder-slate-400 transition-all focus:border-[#FF5645] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FF5645]/25"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-slate-400 transition-colors hover:text-slate-600 focus:outline-none"
                  title={showPassword ? t('auth.password.hide') : t('auth.password.show')}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <label className="flex cursor-pointer select-none items-center gap-2">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-4 w-4 cursor-pointer rounded border-slate-300 accent-[#FF5645] text-[#FF5645] focus:ring-[#FF5645]"
                />
                <span className="text-xs font-medium text-slate-600">{t('auth.login.remember')}</span>
              </label>

              <button
                type="button"
                onClick={handleQuickFillDemo}
                className="flex items-center gap-1 text-xs font-medium text-slate-500 transition-colors hover:text-[#E04B3B]"
                title={t('auth.login.demoHint')}
              >
                <span>{t('auth.login.demo')}</span>
              </button>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="tp-btn-primary group mt-2 w-full px-4 py-3 text-sm disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isLoading ? (
                <>
                  <svg className="h-4 w-4 animate-spin text-white" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                  </svg>
                  <span>{t('auth.login.checking')}</span>
                </>
              ) : (
                <>
                  <span>{t('auth.login.submit')}</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </>
              )}
            </button>
          </form>

          {/* Điều hướng đến Đăng ký tài khoản */}
          <div className="mt-7 border-t border-slate-100 pt-5 text-center">
            <p className="text-xs text-slate-500 sm:text-sm">
              {t('auth.login.noAccount')}{' '}
              <Link
                to={withRedirect('/register', redirect)}
                className="font-semibold text-[#E04B3B] transition-colors hover:text-[#c43d2f] hover:underline"
              >
                {t('auth.login.registerFree')}
              </Link>
            </p>
          </div>
        </div>
      </div>

      {/* ================= MODAL QUÊN MẬT KHẨU ================= */}
      {showForgotModal && (
        <div className="tp-modal fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-md rounded-2xl border border-slate-100 bg-white p-6 shadow-2xl sm:p-8">
            <button
              onClick={() => {
                setShowForgotModal(false);
                setForgotStatus({ loading: false, sent: false, error: '' });
              }}
              className="absolute right-4 top-4 rounded-lg p-1 text-slate-400 transition-colors hover:text-slate-600"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="mb-6 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-orange-50 text-[#E04B3B]">
                <Lock className="h-6 w-6" />
              </div>
              <h3 className="text-lg font-bold text-slate-900">{t('auth.forgot.title')}</h3>
              <p className="mt-1 text-xs text-slate-500 sm:text-sm">
                {t('auth.forgot.subtitle')}
              </p>
            </div>

            {forgotStatus.sent ? (
              <div className="py-4 text-center">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                  <CheckCircle2 className="h-7 w-7" />
                </div>
                <h4 className="text-base font-semibold text-slate-900">{t('auth.forgot.sentTitle')}</h4>
                <p className="mx-auto mt-1 max-w-xs text-xs text-slate-500">
                  {t('auth.forgot.sentBefore')} <strong className="text-slate-800">{forgotEmail}</strong> {t('auth.forgot.sentAfter')}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setShowForgotModal(false);
                    setForgotStatus({ loading: false, sent: false, error: '' });
                  }}
                  className="tp-btn-primary mt-5 w-full px-4 py-2.5 text-sm"
                >
                  {t('auth.forgot.gotIt')}
                </button>
              </div>
            ) : (
              <form onSubmit={handleForgotSubmit} className="space-y-4">
                {forgotStatus.error && (
                  <p className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-600">
                    {forgotStatus.error}
                  </p>
                )}
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    {t('auth.forgot.yourEmail')}
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                    <input
                      type="email"
                      required
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      placeholder="traveler@example.com"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-800 transition-all focus:border-[#FF5645] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FF5645]/25"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowForgotModal(false)}
                    className="w-1/2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-50"
                  >
                    {t('auth.forgot.cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={forgotStatus.loading}
                    className="tp-btn-primary w-1/2 px-4 py-2.5 text-sm disabled:opacity-60"
                  >
                    {forgotStatus.loading ? <span>{t('auth.forgot.sending')}</span> : <span>{t('auth.forgot.send')}</span>}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default Login;
