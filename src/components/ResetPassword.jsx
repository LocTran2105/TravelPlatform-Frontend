import { useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import axios from 'axios';
import { Lock, Eye, EyeOff, AlertCircle, CheckCircle2 } from 'lucide-react';
import { API_BASE_URL } from '../config/api';
import SiteThemeToggle from './site/SiteThemeToggle';
import { passwordError } from '../utils/password';
import LanguageToggle from './LanguageToggle';
import { useI18n } from '../i18n';
import { getApiError } from '../api/axiosClient';

const ResetPassword = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { t } = useI18n();
  const token = searchParams.get('token'); // Lấy token từ URL

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  // Link thiếu token: báo lỗi ngay từ đầu
  const [message, setMessage] = useState(() => (token
    ? { type: '', text: '' }
    : { type: 'error', text: t('auth.reset.invalidLink') }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!token) return;

    const pwError = passwordError(password);
    if (pwError) {
      setMessage({ type: 'error', text: pwError });
      return;
    }
    if (password !== confirmPassword) {
      setMessage({ type: 'error', text: t('auth.password.mismatch') });
      return;
    }

    setIsLoading(true);
    setMessage({ type: '', text: '' });

    try {
      await axios.post(`${API_BASE_URL}/api/auth/reset-password?token=${token}`, {
        newPassword: password
      });
      
      setMessage({ type: 'success', text: t('auth.reset.success') });
      setTimeout(() => navigate('/login'), 2000);
    } catch (error) {
      setMessage({ type: 'error', text: getApiError(error, t('auth.reset.failed')) });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="tp-site relative min-h-screen w-full flex items-center justify-center !bg-[#070b0a] px-4">
      <div className="absolute right-5 top-5 z-20 flex items-center gap-2">
        <LanguageToggle className="tp-icon-button" />
        <SiteThemeToggle className="tp-icon-button" />
      </div>
      {/* Nền làm mờ giống trang Login */}
      <div className="absolute inset-0 bg-cover bg-center blur-md" style={{ backgroundImage: `url('https://images.unsplash.com/photo-1469474968028-56623f02e42e?q=80&w=2400&auto=format&fit=crop')` }} />
      <div className="absolute inset-0 bg-slate-950/55" />

      <div className="relative z-10 w-full max-w-md rounded-2xl bg-white p-8 shadow-2xl">
        <div className="mb-7 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-orange-50 text-[#E04B3B]">
            <Lock className="h-6 w-6" />
          </div>
          <h2 className="text-2xl font-bold text-slate-900">{t('auth.reset.title')}</h2>
        </div>

        {message.text && (
          <div className={`mb-5 flex items-start gap-3 rounded-xl border p-3.5 text-sm ${message.type === 'error' ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>
            {message.type === 'error' ? <AlertCircle className="h-5 w-5 flex-shrink-0 text-rose-500" /> : <CheckCircle2 className="h-5 w-5 flex-shrink-0 text-emerald-600" />}
            <span>{message.text}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">{t('auth.reset.newPassword')}</label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <input type={showPassword ? 'text' : 'password'} required value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t('auth.password.placeholder')} className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-11 text-sm focus:border-[#FF5645] focus:bg-white focus:outline-none" />
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">{t('auth.reset.confirm')}</label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <input type={showPassword ? 'text' : 'password'} required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="••••••••" className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-11 text-sm focus:border-[#FF5645] focus:bg-white focus:outline-none" />
              <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute inset-y-0 right-0 pr-3.5 text-slate-400 hover:text-slate-600" title={showPassword ? t('auth.password.hide') : t('auth.password.show')}>
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button type="submit" disabled={isLoading || !token} className="tp-btn-primary group mt-4 w-full px-4 py-3 text-sm disabled:opacity-60">
            {isLoading ? <span>{t('auth.reset.processing')}</span> : <span>{t('auth.reset.submit')}</span>}
          </button>
        </form>
        
        <div className="mt-5 text-center">
            <Link to="/login" className="text-sm font-medium text-slate-500 hover:text-[#E04B3B]">{t('auth.reset.backToLogin')}</Link>
        </div>
      </div>
    </div>
  );
};

export default ResetPassword;