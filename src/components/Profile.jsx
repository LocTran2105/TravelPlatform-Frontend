import { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { User, Lock, Mail, MailCheck, Phone, Camera, CheckCircle2, AlertCircle, AtSign, RotateCcw, ArrowLeft, Loader2 } from 'lucide-react';
import { API_BASE_URL } from '../config/api';
import useCountdown from '../hooks/useCountdown';
import OtpInput from './OtpInput';
import SiteHeader from './site/SiteHeader';
import { passwordError } from '../utils/password';

const USERNAME_REGEX = /^[a-z0-9][a-z0-9._-]{1,8}[a-z0-9]$/;

// Mở từ Admin / Partner Portal / Khu kiểm duyệt: hiện nút quay lại đúng trang đang làm việc
const PORTAL_PREFIXES = ['/admin', '/partner', '/moderation'];

const Profile = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const backTo = typeof location.state?.from === 'string'
    && PORTAL_PREFIXES.some((prefix) => location.state.from === prefix || location.state.from.startsWith(`${prefix}/`))
    ? location.state.from : null;
  const backLabel = location.state?.fromLabel || 'trang quản trị';
  const readSavedUser = () => {
    try { return JSON.parse(localStorage.getItem('user') || 'null'); } catch { return null; }
  };
  const [user, setUser] = useState(() => (localStorage.getItem('token') ? readSavedUser() : null));
  const [activeTab, setActiveTab] = useState('info'); // 'info' hoặc 'password'
  
  const [formData, setFormData] = useState(() => ({
    fullName: user?.fullName || '',
    phoneNumber: user?.phoneNumber || '',
    username: user?.username || '',
  }));
  const [passwordData, setPasswordData] = useState({ oldPassword: '', newPassword: '', confirmPassword: '' });
  
  const [message, setMessage] = useState({ type: '', text: '' });
  const [isLoading, setIsLoading] = useState(false);

  // Đổi mật khẩu: 'form' (nhập mật khẩu) -> 'code' (nhập mã gửi về email)
  const [passwordStep, setPasswordStep] = useState('form');
  const [passwordCode, setPasswordCode] = useState('');
  const [codeEmail, setCodeEmail] = useState('');
  const [resending, setResending] = useState(false);
  const [resendIn, startResendCountdown] = useCountdown(0);

  useEffect(() => {
    const token = localStorage.getItem('token');
    const parsedUser = token ? readSavedUser() : null;

    if (!parsedUser) {
      navigate('/login');
      return;
    }

    // localStorage chỉ lưu id/email/fullName/role lúc đăng nhập,
    // nên tải hồ sơ đầy đủ (số điện thoại, username...) từ server.
    axios
      .get(`${API_BASE_URL}/api/users/profile`, {
        headers: { Authorization: `Bearer ${token}` }
      })
      .then((res) => {
        const data = res.data || {};
        const merged = {
          ...parsedUser,
          fullName: data.fullName ?? parsedUser.fullName,
          phoneNumber: data.phoneNumber ?? parsedUser.phoneNumber ?? '',
          username: data.username ?? parsedUser.username ?? '',
          avatar: data.avatar ?? parsedUser.avatar
        };
        localStorage.setItem('user', JSON.stringify(merged));
        setUser(merged);
        setFormData({
          fullName: merged.fullName || '',
          phoneNumber: merged.phoneNumber || '',
          username: merged.username || ''
        });
      })
      .catch((error) => {
        // Lỗi 401 đã được interceptor trong App.jsx xử lý
        console.error('Lỗi tải hồ sơ người dùng:', error);
      });
  }, [navigate]);

  const handleUpdateInfo = async (e) => {
    e.preventDefault();
    setMessage({ type: '', text: '' });

    const username = formData.username.trim().toLowerCase();
    if (!USERNAME_REGEX.test(username)) {
      setMessage({
        type: 'error',
        text: 'Username dài 3–10 ký tự, chỉ gồm chữ thường, số và . _ - ; phải bắt đầu và kết thúc bằng chữ hoặc số (không có khoảng trắng).'
      });
      return;
    }

    setIsLoading(true);
    try {
      const token = localStorage.getItem('token');
      await axios.put(
        `${API_BASE_URL}/api/users/profile`,
        { ...formData, username },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      const updatedUser = { ...user, fullName: formData.fullName, phoneNumber: formData.phoneNumber, username };
      localStorage.setItem('user', JSON.stringify(updatedUser));
      setUser(updatedUser);
      setFormData((prev) => ({ ...prev, username }));
      setMessage({ type: 'success', text: 'Cập nhật thông tin thành công' });
    } catch (error) {
      setMessage({ type: 'error', text: error.response?.data || 'Có lỗi xảy ra khi cập nhật.' });
    } finally {
      setIsLoading(false);
    }
  };

  // Đổi mật khẩu 2 bước: (1) nhập mật khẩu cũ + mới -> gửi mã về email, (2) nhập đúng mã mới đổi
  const authHeaders = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` });
  const errorText = (error, fallback) => {
    const data = error.response?.data;
    if (typeof data === 'string' && data.trim()) return data;
    return data?.message || (error.response ? fallback : 'Không thể kết nối đến máy chủ.');
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    const pwError = passwordError(passwordData.newPassword);
    if (pwError) {
      setMessage({ type: 'error', text: pwError });
      return;
    }
    if (passwordData.newPassword !== passwordData.confirmPassword) {
      setMessage({ type: 'error', text: 'Mật khẩu xác nhận không khớp' });
      return;
    }

    setIsLoading(true);
    setMessage({ type: '', text: '' });

    try {
      const { data } = await axios.post(`${API_BASE_URL}/api/users/change-password/request`,
        { oldPassword: passwordData.oldPassword, newPassword: passwordData.newPassword },
        { headers: authHeaders() }
      );
      setPasswordStep('code');
      setPasswordCode('');
      setCodeEmail(data?.email || user.email);
      startResendCountdown(data?.resendAfterSeconds || 60);
    } catch (error) {
      setMessage({ type: 'error', text: errorText(error, 'Không gửi được mã xác nhận.') });
      startResendCountdown(Number(errorText(error, '').match(/(\d+)\s*giây/)?.[1] || 0));
    } finally {
      setIsLoading(false);
    }
  };

  const confirmPasswordChange = async (code = passwordCode) => {
    if (isLoading) return;
    if (code.length !== 6) {
      setMessage({ type: 'error', text: 'Vui lòng nhập đủ 6 chữ số.' });
      return;
    }
    setIsLoading(true);
    setMessage({ type: '', text: '' });
    try {
      const { data } = await axios.post(`${API_BASE_URL}/api/users/change-password/confirm`, { code }, { headers: authHeaders() });
      // Các phiên cũ bị vô hiệu sau khi đổi mật khẩu: phiên hiện tại dùng token mới
      if (data?.token) localStorage.setItem('token', data.token);
      setMessage({ type: 'success', text: `Đổi mật khẩu thành công! Email thông báo đã được gửi tới ${codeEmail}.` });
      setPasswordData({ oldPassword: '', newPassword: '', confirmPassword: '' });
      setPasswordStep('form');
      setPasswordCode('');
      startResendCountdown(0);
    } catch (error) {
      setMessage({ type: 'error', text: errorText(error, 'Xác nhận thất bại.') });
      setPasswordCode('');
    } finally {
      setIsLoading(false);
    }
  };

  // ---------------- Ảnh đại diện ----------------
  const avatarInputRef = useRef(null);
  const [avatarBusy, setAvatarBusy] = useState(false);

  const saveAvatar = (avatar) => {
    const merged = { ...user, avatar: avatar || null };
    setUser(merged);
    localStorage.setItem('user', JSON.stringify(merged));
  };

  const handleAvatarFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { setMessage({ type: 'error', text: 'Vui lòng chọn một tệp ảnh.' }); return; }
    if (file.size > 5 * 1024 * 1024) { setMessage({ type: 'error', text: 'Ảnh đại diện tối đa 5MB.' }); return; }
    setAvatarBusy(true);
    setMessage({ type: '', text: '' });
    try {
      const form = new FormData();
      form.append('file', file);
      const { data } = await axios.post(`${API_BASE_URL}/api/users/avatar`, form, { headers: authHeaders() });
      saveAvatar(data?.avatar);
      setMessage({ type: 'success', text: 'Đã cập nhật ảnh đại diện.' });
    } catch (error) {
      setMessage({ type: 'error', text: errorText(error, 'Không tải được ảnh lên. Vui lòng thử lại.') });
    } finally {
      setAvatarBusy(false);
    }
  };

  const removeAvatar = async () => {
    setAvatarBusy(true);
    setMessage({ type: '', text: '' });
    try {
      await axios.delete(`${API_BASE_URL}/api/users/avatar`, { headers: authHeaders() });
      saveAvatar(null);
      setMessage({ type: 'success', text: 'Đã gỡ ảnh đại diện.' });
    } catch (error) {
      setMessage({ type: 'error', text: errorText(error, 'Không gỡ được ảnh đại diện.') });
    } finally {
      setAvatarBusy(false);
    }
  };

  const resendPasswordCode = async () => {
    if (resending || resendIn > 0) return;
    setResending(true);
    setMessage({ type: '', text: '' });
    try {
      const { data } = await axios.post(`${API_BASE_URL}/api/users/change-password/resend`, {}, { headers: authHeaders() });
      setPasswordCode('');
      setMessage({ type: 'success', text: data?.message || 'Đã gửi mã xác nhận mới.' });
      startResendCountdown(data?.resendAfterSeconds || 60);
    } catch (error) {
      const text = errorText(error, 'Không gửi lại được mã.');
      setMessage({ type: 'error', text });
      startResendCountdown(Number(text.match(/(\d+)\s*giây/)?.[1] || 0));
    } finally {
      setResending(false);
    }
  };

  const cancelPasswordChange = () => {
    setPasswordStep('form');
    setPasswordCode('');
    setMessage({ type: '', text: '' });
  };

  if (!user) return null;

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-800">
      {/* Header đơn giản */}
      <SiteHeader search={false} />

      <main className="mx-auto mt-8 max-w-5xl px-6 pb-20">
        {backTo && (
          <Link to={backTo} className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 shadow-sm transition hover:border-slate-300 hover:text-slate-900">
            <ArrowLeft className="h-3.5 w-3.5" /> Quay lại {backLabel}
          </Link>
        )}
        <h1 className="text-2xl font-bold text-slate-900">Chỉnh sửa thông tin</h1>
        
        <div className="mt-6 flex flex-col gap-8 md:flex-row">
          {/* Sidebar Tabs */}
          <div className="w-full shrink-0 md:w-64">
            <div className="flex flex-col gap-1 rounded-2xl bg-white p-2 shadow-sm border border-slate-100">
              <button
                onClick={() => { setActiveTab('info'); setMessage({ type: '', text: '' }); }}
                className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition-colors ${
                  activeTab === 'info' ? 'bg-orange-50 text-[#E04B3B]' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <User className="h-4.5 w-4.5" /> Thông tin cá nhân
              </button>
              <button
                onClick={() => { setActiveTab('password'); setMessage({ type: '', text: '' }); }}
                className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition-colors ${
                  activeTab === 'password' ? 'bg-orange-50 text-[#E04B3B]' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Lock className="h-4.5 w-4.5" /> Đổi mật khẩu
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
                      ? <img src={user.avatar} alt="Ảnh đại diện" className="h-20 w-20 rounded-full object-cover" />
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
                      aria-label="Đổi ảnh đại diện"
                      className="absolute bottom-0 right-0 rounded-full border-2 border-white bg-slate-100 p-1.5 text-slate-600 hover:bg-slate-200 disabled:opacity-60"
                    >
                      <Camera className="h-3.5 w-3.5" />
                    </button>
                    <input ref={avatarInputRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/heic" className="hidden" onChange={handleAvatarFile} />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">{user.fullName}</h3>
                    <p className="text-sm text-slate-500">{user.role === 'ROLE_TRAVELLER' ? 'Khách du lịch' : 'Quản trị viên'}</p>
                    {user.avatar && (
                      <button type="button" onClick={removeAvatar} disabled={avatarBusy} className="mt-1 text-xs font-semibold text-slate-500 underline hover:text-rose-600 disabled:opacity-60">
                        Gỡ ảnh đại diện
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">Email (Không thể đổi)</label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                    <input type="email" value={user.email} disabled className="w-full rounded-xl border border-slate-200 bg-slate-100 py-2.5 pl-10 pr-4 text-sm text-slate-500 cursor-not-allowed" />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">Họ và tên</label>
                  <div className="relative">
                    <User className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                    <input type="text" value={formData.fullName} onChange={(e) => setFormData({...formData, fullName: e.target.value})} required className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm focus:border-[#FF5645] focus:bg-white focus:outline-none" />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">Số điện thoại</label>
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
                    3–10 ký tự: chữ thường, số và . _ - ; bắt đầu/kết thúc bằng chữ hoặc số; không có khoảng trắng, không phân biệt hoa thường.
                  </p>
                </div>

                <button type="submit" disabled={isLoading} className="tp-btn-primary mt-4 px-6 py-2.5 text-sm disabled:opacity-60">
                  {isLoading ? 'Đang lưu...' : 'Lưu thay đổi'}
                </button>
              </form>
            ) : passwordStep === 'code' ? (
              <form onSubmit={(e) => { e.preventDefault(); confirmPasswordChange(); }} className="max-w-md space-y-5">
                <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-[#E04B3B]">
                    <MailCheck className="h-5 w-5" />
                  </div>
                  <div className="text-sm leading-relaxed text-slate-600">
                    <p className="font-semibold text-slate-900">Kiểm tra email của bạn</p>
                    Nhập mã 6 số vừa gửi tới <span className="font-semibold text-slate-800">{codeEmail}</span>.
                    Mật khẩu chỉ được đổi sau khi bạn nhập đúng mã (hiệu lực 10 phút).
                  </div>
                </div>

                <OtpInput
                  value={passwordCode}
                  onChange={(value) => { setPasswordCode(value); if (message.type === 'error') setMessage({ type: '', text: '' }); }}
                  onComplete={(value) => confirmPasswordChange(value)}
                  disabled={isLoading}
                  invalid={message.type === 'error'}
                  autoFocus
                />

                <div className="flex flex-wrap items-center gap-3">
                  <button type="submit" disabled={isLoading || passwordCode.length !== 6} className="tp-btn-primary px-6 py-2.5 text-sm disabled:opacity-60">
                    {isLoading ? 'Đang xác nhận...' : 'Xác nhận đổi mật khẩu'}
                  </button>
                  <button type="button" onClick={cancelPasswordChange} disabled={isLoading} className="rounded-full border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-60">
                    Quay lại
                  </button>
                </div>

                <p className="text-sm text-slate-500">
                  Chưa nhận được mã?{' '}
                  <button
                    type="button"
                    onClick={resendPasswordCode}
                    disabled={resending || resendIn > 0}
                    className="inline-flex items-center gap-1 font-semibold text-[#E04B3B] hover:underline disabled:cursor-not-allowed disabled:text-slate-400 disabled:no-underline"
                  >
                    <RotateCcw className={`h-3.5 w-3.5 ${resending ? 'animate-spin' : ''}`} />
                    {resending ? 'Đang gửi...' : resendIn > 0 ? `Gửi lại sau ${resendIn}s` : 'Gửi lại mã'}
                  </button>
                  <span className="mt-1 block text-xs text-slate-400">Hãy kiểm tra cả thư mục Spam / Quảng cáo.</span>
                </p>
              </form>
            ) : (
              <form onSubmit={handleChangePassword} className="max-w-md space-y-5">
                <p className="text-sm text-slate-500">
                  Để bảo vệ tài khoản, chúng tôi sẽ gửi mã xác nhận tới email <span className="font-semibold text-slate-700">{user.email}</span> trước khi đổi mật khẩu.
                </p>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">Mật khẩu hiện tại</label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                    <input type="password" value={passwordData.oldPassword} onChange={(e) => setPasswordData({...passwordData, oldPassword: e.target.value})} required className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm focus:border-[#FF5645] focus:bg-white focus:outline-none" />
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">Mật khẩu mới</label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                    <input type="password" value={passwordData.newPassword} onChange={(e) => setPasswordData({...passwordData, newPassword: e.target.value})} required placeholder="Ít nhất 8 ký tự" className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm focus:border-[#FF5645] focus:bg-white focus:outline-none" />
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">Xác nhận mật khẩu mới</label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                    <input type="password" value={passwordData.confirmPassword} onChange={(e) => setPasswordData({...passwordData, confirmPassword: e.target.value})} required className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm focus:border-[#FF5645] focus:bg-white focus:outline-none" />
                  </div>
                </div>

                <button type="submit" disabled={isLoading} className="tp-btn-primary mt-4 px-6 py-2.5 text-sm disabled:opacity-60">
                  {isLoading ? 'Đang gửi mã...' : 'Gửi mã xác nhận'}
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