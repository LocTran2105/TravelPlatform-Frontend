import { useState } from 'react';
import axios from 'axios';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import {
  Mail,
  Lock,
  User,
  Phone,
  Eye,
  EyeOff,
  Compass,
  AlertCircle,
  ArrowRight,
  X,
} from 'lucide-react';
import { getSafeRedirect, verifyEmailPath, withRedirect } from '../utils/redirect';
import { API_BASE_URL } from '../config/api';
import SiteThemeToggle from './site/SiteThemeToggle';
import { passwordError } from '../utils/password';

const Register = () => {
  const navigate = useNavigate();
  const location = useLocation();
  // Giữ lại địa chỉ cần quay về (vd: trang lời mời) để đăng nhập xong vào đúng chỗ
  const redirect = getSafeRedirect(location.search);

  // State quản lý form
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    phoneNumber: '',
    password: '',
    confirmPassword: '',
  });

  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    if (errorMessage) setErrorMessage('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    // Validation cơ bản
    const pwError = passwordError(formData.password);
    if (pwError) {
      setErrorMessage(pwError);
      return;
    }
    if (formData.password !== formData.confirmPassword) {
      setErrorMessage('Mật khẩu xác nhận không khớp');
      return;
    }

    if (formData.phoneNumber.length < 10) {
      setErrorMessage('Số điện thoại không hợp lệ');
      return;
    }

    setIsLoading(true);

    try {
      // Tạo tài khoản (chưa xác minh) và gửi mã 6 số về email
      const email = formData.email.trim();
      const { data } = await axios.post(`${API_BASE_URL}/api/auth/register`, {
        fullName: formData.fullName,
        email,
        phoneNumber: formData.phoneNumber,
        password: formData.password,
      });

      // Tài khoản demo (email @example.com...): backend không gửi mã, đăng nhập được ngay
      if (data?.verificationRequired === false) {
        navigate(withRedirect('/login', redirect), {
          state: { email: data?.email || email, notice: data?.message || 'Tạo tài khoản thành công, bạn có thể đăng nhập ngay.' },
        });
        return;
      }

      // Sang bước nhập mã xác minh email
      navigate(verifyEmailPath(data?.email || email, redirect), {
        state: { justRegistered: true, resendAfterSeconds: data?.resendAfterSeconds, deliveryId: data?.deliveryId },
      });
    } catch (error) {
      if (error.response) {
        const data = error.response.data;
        setErrorMessage(
          (typeof data === 'string' ? data.replace(/^Lỗi:\s*/, '') : data?.message) || 'Đăng ký thất bại. Vui lòng thử lại',
        );
      } else {
        setErrorMessage('Không thể kết nối đến máy chủ.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="tp-site relative min-h-screen w-full overflow-hidden !bg-[#070b0a] text-slate-800 antialiased">
      <SiteThemeToggle className="tp-icon-button absolute right-5 top-5 z-20" />
      {/* ================= NỀN: ẢNH DU LỊCH LÀM MỜ ================= */}
      <div
        className="absolute inset-0 scale-110 bg-cover bg-center blur-md"
        style={{
          backgroundImage: `url('https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?q=80&w=2400&auto=format&fit=crop')`,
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

      {/* ================= MODAL ĐĂNG KÝ ================= */}
      <div className="relative z-10 flex min-h-[calc(100vh-84px)] items-center justify-center px-4 pb-10">
        <div className="relative w-full max-w-md rounded-2xl bg-white p-8 shadow-2xl sm:p-9">
          {/* Nút đóng — quay về trang chủ */}
          <button
            type="button"
            onClick={() => navigate('/')}
            className="absolute right-5 top-5 text-slate-400 transition-colors hover:text-slate-600"
            title="Đóng"
          >
            <X className="h-5 w-5" />
          </button>

          {/* Tiêu đề */}
          <div className="mb-7 text-center">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
              Tạo tài khoản
            </h2>
            <p className="mt-1.5 text-sm text-slate-500">
              Gia nhập cộng đồng du lịch tự túc và bắt đầu thiết kế chuyến đi
              của riêng bạn.
            </p>
          </div>

          {/* Thông báo lỗi (đăng ký thành công thì chuyển sang trang nhập mã xác minh email) */}
          {errorMessage && (
            <div className="mb-5 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700">
              <AlertCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-rose-500" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Họ và tên */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Họ và tên
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                  <User className="h-4 w-4" />
                </div>
                <input
                  type="text"
                  name="fullName"
                  required
                  value={formData.fullName}
                  onChange={handleChange}
                  placeholder="VD: Nguyễn Văn A"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-800 placeholder-slate-400 transition-all focus:border-[#FF5645] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FF5645]/25"
                />
              </div>
            </div>

            {/* Số điện thoại */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Số điện thoại
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                  <Phone className="h-4 w-4" />
                </div>
                <input
                  type="tel"
                  name="phoneNumber"
                  required
                  value={formData.phoneNumber}
                  onChange={handleChange}
                  placeholder="VD: 0987654321"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-800 placeholder-slate-400 transition-all focus:border-[#FF5645] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FF5645]/25"
                />
              </div>
            </div>

            {/* Email */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Email
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                  <Mail className="h-4 w-4" />
                </div>
                <input
                  type="email"
                  name="email"
                  required
                  value={formData.email}
                  onChange={handleChange}
                  placeholder="traveler@example.com"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-800 placeholder-slate-400 transition-all focus:border-[#FF5645] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FF5645]/25"
                />
              </div>
            </div>

            {/* Mật khẩu & Xác nhận (Lưới 2 cột) */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Mật khẩu
                </label>
                <div className="relative">
                  <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                    <Lock className="h-4 w-4" />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    name="password"
                    required
                    value={formData.password}
                    onChange={handleChange}
                    placeholder="Ít nhất 8 ký tự"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-800 placeholder-slate-400 transition-all focus:border-[#FF5645] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FF5645]/25"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Xác nhận MK
                </label>
                <div className="relative">
                  <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                    <Lock className="h-4 w-4" />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    name="confirmPassword"
                    required
                    value={formData.confirmPassword}
                    onChange={handleChange}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-10 text-sm text-slate-800 placeholder-slate-400 transition-all focus:border-[#FF5645] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FF5645]/25"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-slate-400 transition-colors hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="tp-btn-primary mt-2 w-full px-4 py-3 text-sm disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isLoading ? (
                <>
                  <svg className="h-4 w-4 animate-spin text-white" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                  </svg>
                  <span>Đang xử lý...</span>
                </>
              ) : (
                <>
                  <span>Đăng ký ngay</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          {/* Điều hướng đến Đăng nhập */}
          <div className="mt-7 border-t border-slate-100 pt-5 text-center">
            <p className="text-xs text-slate-500 sm:text-sm">
              Đã có tài khoản?{' '}
              <Link
                to={withRedirect('/login', redirect)}
                className="font-semibold text-[#E04B3B] transition-colors hover:text-[#c43d2f] hover:underline"
              >
                Đăng nhập
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Register;
