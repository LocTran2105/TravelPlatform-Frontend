import { Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { NavLink, useLocation, useNavigate, useOutlet } from 'react-router-dom';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  LayoutDashboard, MapPinned, FileClock, ClipboardCheck, Building2,
  ShieldCheck, ShieldAlert, UserCog, Megaphone, LogOut, Menu, X, Compass, Home, Store, ChevronRight, PanelLeftClose, PanelLeftOpen, KeyRound, Users,
} from 'lucide-react';
import { adminApi } from '../api/adminApi';
import { partnerApi } from '../api/partnerApi';
import usePortalTheme from '../hooks/usePortalTheme';
import ThemeToggle from '../components/portal/ThemeToggle';
import PortalAccountMenu from '../components/portal/PortalAccountMenu';
import { PORTAL_COUNTS_EVENT } from '../utils/portalEvents';
import { getPending, subscribePending } from '../utils/loadingBus';
import PageLoader from '../components/site/PageLoader';
import ErrorBoundary from '../components/ErrorBoundary';
import useStoredUser from '../hooks/useStoredUser';
import LanguageToggle from '../components/LanguageToggle';
import { useI18n } from '../i18n';

const PORTALS = {
  partner: {
    name: 'portal.partner.name',
    role: 'portal.partner.role',
    roleIcon: Building2,
    loadCounts: () => partnerApi.getDashboard(),
    links: [
      { to: '/partner', label: 'portal.partner.overview', icon: LayoutDashboard, end: true },
      { to: '/partner/businesses', label: 'portal.partner.businesses', icon: MapPinned },
      { to: '/partner/submissions', label: 'portal.partner.submissions', icon: FileClock, countKey: 'pendingSubmissions' },
    ],
  },
  admin: {
    name: 'portal.admin.name',
    role: 'portal.admin.role',
    roleIcon: ShieldCheck,
    loadCounts: () => adminApi.getDashboard(),
    links: [
      { to: '/admin', label: 'portal.admin.overview', icon: LayoutDashboard, end: true },
      { to: '/admin/applications', label: 'portal.admin.applications', icon: ClipboardCheck, countKey: 'pendingPartnerApplications' },
      { to: '/admin/submissions', label: 'portal.admin.submissions', icon: Building2, countKey: 'pendingSubmissions' },
      { to: '/admin/businesses', label: 'portal.admin.businesses', icon: Store },
      { to: '/admin/users', label: 'portal.admin.users', icon: Users },
      { to: '/admin/moderators', label: 'portal.admin.moderators', icon: UserCog },
      { to: '/admin/recruitments', label: 'portal.admin.recruitments', icon: Megaphone, countKey: 'pendingModeratorApplications' },
    ],
    shortcuts: [
      { to: '/moderation', label: 'portal.admin.moderation', icon: ShieldAlert },
    ],
  },
};

// name / role / label ở trên là khóa i18n (i18n/messages/portal.js)
const SETTINGS_LABEL = 'portal.settings';
const COLLAPSE_KEY = 'portal-sidebar-collapsed';
const readCollapsed = () => { try { return localStorage.getItem(COLLAPSE_KEY) === '1'; } catch { return false; } };

const clockFormats = (locale) => ({
  time: new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' }),
  day: new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' }),
});

function useNow(intervalMs = 30000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

const RIPPLE_TARGETS = '.portal-primary-button, .portal-secondary-button, .portal-ghost-button, .portal-danger-button, '
  + '.portal-small-button, .portal-icon-button, .portal-nav-link, .dash-tile';
const SPOT_TARGETS = '.portal-panel, .portal-stat-card, .portal-action-card, .pd-business';

/**
 * Hiệu ứng chung cho mọi trang trong portal (không phải sửa từng trang):
 * gợn sóng tại điểm bấm trên nút/thẻ, và vầng sáng đi theo con trỏ trên các thẻ.
 */
function usePointerEffects(ref) {
  useEffect(() => {
    const root = ref.current;
    if (!root) return undefined;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const onDown = (event) => {
      if (reduce) return;
      const target = event.target.closest(RIPPLE_TARGETS);
      if (!target || target.disabled) return;
      const rect = target.getBoundingClientRect();
      const ripple = document.createElement('span');
      ripple.className = 'fx-ripple';
      ripple.style.position = 'absolute';
      ripple.style.left = `${event.clientX - rect.left}px`;
      ripple.style.top = `${event.clientY - rect.top}px`;
      ripple.style.setProperty('--fx-r', `${Math.max(rect.width, rect.height) * 2.2}px`);
      ripple.addEventListener('animationend', () => ripple.remove(), { once: true });
      target.appendChild(ripple);
    };

    let frame = 0;
    let last = null;
    const onMove = (event) => {
      last = event;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const card = last.target.closest?.(SPOT_TARGETS);
        if (!card) return;
        const rect = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${last.clientX - rect.left}px`);
        card.style.setProperty('--my', `${last.clientY - rect.top}px`);
      });
    };

    root.addEventListener('pointerdown', onDown);
    root.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      root.removeEventListener('pointerdown', onDown);
      root.removeEventListener('pointermove', onMove);
      cancelAnimationFrame(frame);
    };
  }, [ref]);
}

/** Số việc đang chờ cho badge trên menu; tải lại khi đổi trang hoặc khi trang báo vừa duyệt xong. */
function usePortalCounts(config, pathname) {
  const [counts, setCounts] = useState({});
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const onChanged = () => setVersion((v) => v + 1);
    window.addEventListener(PORTAL_COUNTS_EVENT, onChanged);
    return () => window.removeEventListener(PORTAL_COUNTS_EVENT, onChanged);
  }, []);

  useEffect(() => {
    let cancelled = false;
    config.loadCounts()
      .then((data) => { if (!cancelled && data) setCounts(data); })
      .catch(() => { /* badge chỉ là phụ, lỗi thì bỏ qua */ });
    return () => { cancelled = true; };
  }, [config, pathname, version]);

  return counts;
}

export default function PortalLayout({ type }) {
  const config = PORTALS[type];
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const outlet = useOutlet();
  const { theme, toggleTheme } = usePortalTheme();
  const { t, locale } = useI18n();
  const formats = useMemo(() => clockFormats(locale), [locale]);
  const counts = usePortalCounts(config, pathname);
  const now = useNow();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const user = useStoredUser() || {};
  const settingsPath = `/${type}/settings`;
  const shellRef = useRef(null);
  const pending = useSyncExternalStore(subscribePending, getPending);
  usePointerEffects(shellRef);

  const closeMobile = useCallback(() => setMobileOpen(false), []);
  const toggleCollapsed = () => {
    setCollapsed((value) => {
      try { localStorage.setItem(COLLAPSE_KEY, value ? '0' : '1'); } catch { /* bỏ qua */ }
      return !value;
    });
  };
  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    navigate('/login', { replace: true });
  };

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const onKey = (event) => { if (event.key === 'Escape') closeMobile(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [mobileOpen, closeMobile]);

  const current = [...config.links].reverse().find((link) => (link.end ? pathname === link.to : pathname.startsWith(link.to)));
  const RoleIcon = config.roleIcon;
  const displayName = user.fullName || user.displayName || t('portal.account');

  const renderLink = ({ to, label: labelKey, icon: Icon, end, countKey }) => {
    const label = t(labelKey);
    const count = countKey ? Number(counts[countKey]) || 0 : 0;
    return (
      <NavLink key={to} to={to} end={end} onClick={closeMobile} title={collapsed ? label : undefined}
        className={({ isActive }) => `portal-nav-link ${isActive ? 'active' : ''}`}>
        {({ isActive }) => (
          <>
            {isActive && (
              <motion.span layoutId={`portal-nav-pill-${type}`} className="portal-nav-pill"
                transition={{ type: 'spring', stiffness: 520, damping: 40 }} />
            )}
            <Icon size={18} aria-hidden="true" />
            <span>{label}</span>
            {count > 0 && <em className="portal-nav-count" aria-label={t('portal.pendingCount', { count })}>{count > 99 ? '99+' : count}</em>}
          </>
        )}
      </NavLink>
    );
  };

  return (
    <MotionConfig reducedMotion="user">
      <div ref={shellRef} className={`portal-shell portal-${type}`} data-theme={theme}>
        <div className={`fx-progress ${pending > 0 ? 'is-active' : ''}`} role="progressbar" aria-hidden={pending === 0} aria-label={t('portal.processing')} />
        {mobileOpen && <button type="button" className="portal-mobile-overlay" onClick={closeMobile} aria-label={t('portal.closeMenu')} />}

        <aside className={`portal-sidebar ${mobileOpen ? 'is-open' : ''} ${collapsed ? 'is-collapsed' : ''}`} aria-label={t('portal.mainMenu')}>
          <div className="portal-brand">
            <div className="portal-brand-mark"><Compass size={20} aria-hidden="true" /></div>
            <div className="portal-brand-text"><strong>Travel Platform</strong><span>{t(config.name)}</span></div>
            <button type="button" className="portal-icon-button portal-mobile-close" onClick={closeMobile} aria-label={t('portal.closeMenu')}>
              <X size={18} />
            </button>
          </div>

          <div className="portal-sidebar-caption">{t('portal.work')}</div>
          <nav className="portal-nav">{config.links.map(renderLink)}</nav>

          <div className="portal-sidebar-caption">{t('portal.other')}</div>
          <nav className="portal-nav">
            <NavLink to="/home" end onClick={closeMobile} title={collapsed ? t('portal.backHome') : undefined} className="portal-nav-link">
              <Home size={18} aria-hidden="true" /><span>{t('portal.backHome')}</span>
            </NavLink>
            {renderLink({ to: settingsPath, label: SETTINGS_LABEL, icon: KeyRound })}
            {(config.shortcuts || []).map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} onClick={closeMobile} title={collapsed ? t(label) : undefined}
                className={({ isActive }) => `portal-nav-link ${isActive ? 'active' : ''}`}>
                <Icon size={18} aria-hidden="true" /><span>{t(label)}</span>
              </NavLink>
            ))}
          </nav>

          <div className="portal-sidebar-bottom">
            <div className="portal-role-chip" title={collapsed ? t(config.role) : undefined}>
              <RoleIcon size={16} aria-hidden="true" /><span>{t(config.role)}</span>
            </div>
            <button type="button" className="portal-collapse" onClick={toggleCollapsed} aria-pressed={collapsed}
              aria-label={collapsed ? t('portal.expandMenu') : t('portal.collapseMenu')} title={collapsed ? t('portal.expandMenu') : undefined}>
              {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
              <span>{collapsed ? t('portal.expand') : t('portal.collapse')}</span>
            </button>
            <button type="button" className="portal-logout" onClick={logout} title={collapsed ? t('portal.logout') : undefined}>
              <LogOut size={17} aria-hidden="true" /><span>{t('portal.logout')}</span>
            </button>
          </div>
        </aside>

        <main className="portal-main">
          <header className="portal-topbar">
            <div className="portal-topbar-left">
              <button type="button" className="portal-icon-button portal-menu-button" onClick={() => setMobileOpen(true)} aria-label={t('portal.openMenu')}>
                <Menu size={19} />
              </button>
              <nav className="portal-breadcrumb" aria-label={t('portal.breadcrumb')}>
                <span>{t(config.name)}</span>
                <ChevronRight size={14} aria-hidden="true" />
                <strong>{t(pathname === settingsPath ? SETTINGS_LABEL : current?.label || 'portal.overview')}</strong>
              </nav>
            </div>
            <div className="portal-topbar-right">
              <div className="portal-clock" title={t('portal.vnTime')}>
                <span className="portal-clock-dot" aria-hidden="true" />
                <strong className="portal-tnum">{formats.time.format(now)}</strong>
                <span style={{ textTransform: 'capitalize' }}>{formats.day.format(now)}</span>
              </div>
              <LanguageToggle />
              <ThemeToggle theme={theme} onToggle={toggleTheme} />
              <PortalAccountMenu user={user} displayName={displayName} roleLabel={t(config.role)}
                settingsPath={settingsPath} onLogout={logout} />
            </div>
          </header>

          {/* Chuyển trang: trang cũ mờ + nhòe đi trong khi trang mới hiện lên (giữ trang cũ bằng popLayout) */}
          <div className="portal-stage">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={pathname}
                className="portal-content"
                initial={{ opacity: 0, y: 10, filter: 'blur(8px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)', transitionEnd: { filter: 'none', transform: 'none' } }}
                exit={{ opacity: 0, filter: 'blur(6px)', transition: { duration: 0.22 } }}
                transition={{ duration: 0.4, ease: [0.2, 0.7, 0.2, 1] }}
              >
                <ErrorBoundary inline resetKey={pathname}>
                  <Suspense fallback={<PageLoader inline />}>{outlet}</Suspense>
                </ErrorBoundary>
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </div>
    </MotionConfig>
  );
}
