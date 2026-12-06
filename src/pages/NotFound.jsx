import { useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, MapPinOff } from 'lucide-react';
import SiteHeader from '../components/site/SiteHeader';
import useStoredUser from '../hooks/useStoredUser';
import { getHomePathForRole, normalizeRole } from '../utils/auth';
import { useI18n } from '../i18n';

const HOME_LABELS = {
  ROLE_ADMIN: 'common.notFound.toAdmin',
  ROLE_PARTNER: 'common.notFound.toPartner',
  ROLE_MODERATOR: 'common.notFound.toModeration',
};

/** Đường dẫn không tồn tại. */
export default function NotFound() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const user = useStoredUser();
  const { t } = useI18n();
  const portalKey = user ? HOME_LABELS[normalizeRole(user.role)] : null;
  const portalLabel = portalKey ? t(portalKey) : null;

  useEffect(() => { document.title = `${t('common.notFound.docTitle')} · TravelPlatform`; }, [pathname, t]);

  return (
    <div className="tp-site min-h-screen">
      <SiteHeader search={false} />
      <main className="mx-auto flex max-w-xl flex-col items-center px-6 py-20 text-center sm:py-28">
        <MapPinOff className="h-14 w-14 text-[#ff7a45]" strokeWidth={1.5} aria-hidden="true" />
        <h1 className="mt-6 text-3xl font-bold text-slate-900">{t('common.notFound.title')}</h1>
        <p className="mt-3 text-base text-slate-600">
          {t('common.notFound.bodyBefore')} <span className="break-all font-semibold text-slate-800">{pathname}</span> {t('common.notFound.bodyAfter')}
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link to={portalLabel ? getHomePathForRole(user.role) : '/'} className="tp-btn-primary px-6 py-2.5 text-sm">
            {portalLabel || t('common.nav.backHome')}
          </Link>
          {window.history.length > 1 && (
            <button type="button" onClick={() => navigate(-1)} className="tp-btn-ghost px-6 py-2.5 text-sm">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> {t('common.action.back')}
            </button>
          )}
        </div>
      </main>
    </div>
  );
}
