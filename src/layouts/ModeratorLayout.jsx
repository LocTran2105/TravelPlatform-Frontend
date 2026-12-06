import { Suspense, useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { History, Home, KeyRound, LayoutDashboard, ListChecks, LogOut, ShieldCheck, ShieldAlert } from 'lucide-react';
import { motion } from 'motion/react';
import axiosClient from '../api/axiosClient';
import useAsyncData from '../utils/useAsyncData';
import { roleLabel } from '../utils/moderation';
import SiteThemeToggle from '../components/site/SiteThemeToggle';
import LanguageToggle from '../components/LanguageToggle';
import PageLoader from '../components/site/PageLoader';
import ErrorBoundary from '../components/ErrorBoundary';
import useStoredUser from '../hooks/useStoredUser';
import { t } from '../i18n';

const STATS_REFRESH_MS = 60 * 1000;

const navClass = (active) =>
  `relative isolate flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-bold transition-colors ${
    active ? 'text-[#E04B3B]' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
  }`;

// Viên đánh dấu trượt giữa các mục (giống thanh bên trang chi tiết chuyến đi)
const SidePill = ({ show }) => (show ? <motion.span layoutId="mod-side-pill" className="tp-side-pill" transition={{ type: 'spring', stiffness: 420, damping: 36 }} /> : null);

// Khung của khu kiểm duyệt: thanh bên + nội dung. Các trang con lấy thống kê qua useOutletContext().
export default function ModeratorLayout() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const user = useStoredUser();
  const { data: stats, reload } = useAsyncData(() => axiosClient.get('/api/moderation/stats').then((r) => r.data), 'stats');

  // Làm mới thống kê định kỳ để số "chờ xử lý" không bị cũ khi để trang mở lâu
  useEffect(() => {
    const timer = setInterval(reload, STATS_REFRESH_MS);
    return () => clearInterval(timer);
  }, [reload]);

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    navigate('/login', { replace: true });
  };

  const inQueue = pathname.startsWith('/moderation/queue') || pathname.startsWith('/moderation/content');
  const pending = stats?.pendingContents ?? 0;
  const isAdmin = user?.role === 'ROLE_ADMIN';

  return (
    <div className="flex h-screen w-full overflow-hidden bg-slate-50 font-sans">
      <aside className="flex w-64 shrink-0 flex-col border-r border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-5 py-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FF5645] text-white"><ShieldCheck className="h-5 w-5" /></span>
            <div>
              <p className="text-sm font-extrabold leading-tight text-slate-900">{t('moderation.layout.title')}</p>
              <p className="text-[11px] font-medium text-slate-500">{t('moderation.layout.subtitle')}</p>
            </div>
            <LanguageToggle className="tp-icon-button ml-auto !h-8 !w-8" />
            <SiteThemeToggle className="tp-icon-button !h-8 !w-8" />
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label={t('moderation.layout.nav')}>
          <NavLink to="/moderation" end className={({ isActive }) => navClass(isActive)}>
            {({ isActive }) => (<><SidePill show={isActive} /><LayoutDashboard className="h-[18px] w-[18px] shrink-0" /> {t('moderation.layout.overview')}</>)}
          </NavLink>
          <NavLink to="/moderation/queue" className={() => navClass(inQueue)}>
            <SidePill show={inQueue} />
            <ListChecks className="h-[18px] w-[18px] shrink-0" />
            <span className="flex-1">{t('moderation.layout.queue')}</span>
            {pending > 0 && (
              <span aria-label={t('moderation.layout.pendingCount', { count: pending })} className="rounded-full bg-[#FF5645] px-2 py-0.5 text-[11px] font-bold text-white">{pending > 99 ? '99+' : pending}</span>
            )}
          </NavLink>
          <NavLink to="/moderation/history" className={({ isActive }) => navClass(isActive)}>
            {({ isActive }) => (<><SidePill show={isActive} /><History className="h-[18px] w-[18px] shrink-0" /> {t('moderation.layout.history')}</>)}
          </NavLink>
        </nav>

        <div className="space-y-1 border-t border-slate-100 p-3">
          <Link to="/home" className={navClass(false)}><Home className="h-[18px] w-[18px] shrink-0" /> {t('moderation.layout.home')}</Link>
          {isAdmin && <Link to="/admin" className={navClass(false)}><ShieldAlert className="h-[18px] w-[18px] shrink-0" /> {t('moderation.layout.admin')}</Link>}
          <NavLink to="/moderation/settings" className={({ isActive }) => navClass(isActive)}>
            {({ isActive }) => (<><SidePill show={isActive} /><KeyRound className="h-[18px] w-[18px] shrink-0" /> {t('moderation.layout.account')}</>)}
          </NavLink>
          <button type="button" onClick={logout} className={navClass(false)}><LogOut className="h-[18px] w-[18px] shrink-0" /> {t('moderation.layout.logout')}</button>
          {user && (
            <div className="mt-2 rounded-xl bg-slate-50 px-3 py-2.5">
              <p className="truncate text-sm font-bold text-slate-800">{user.fullName || user.email}</p>
              <p className="text-[11px] font-medium text-slate-500">{roleLabel(user.role)}</p>
            </div>
          )}
        </div>
      </aside>

      <main className="h-full flex-1 overflow-y-auto">
        <div className="mx-auto max-w-5xl px-6 py-8 sm:px-10">
          <ErrorBoundary inline resetKey={pathname}>
            <Suspense fallback={<PageLoader inline />}>
              <Outlet context={{ stats, refreshStats: reload }} />
            </Suspense>
          </ErrorBoundary>
        </div>
      </main>
    </div>
  );
}
