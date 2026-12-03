import { useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, MapPinOff } from 'lucide-react';
import SiteHeader from '../components/site/SiteHeader';
import useStoredUser from '../hooks/useStoredUser';
import { getHomePathForRole, normalizeRole } from '../utils/auth';

const HOME_LABELS = {
  ROLE_ADMIN: 'Về trang quản trị',
  ROLE_PARTNER: 'Về trang đối tác',
  ROLE_MODERATOR: 'Về khu kiểm duyệt',
};

/** Đường dẫn không tồn tại. */
export default function NotFound() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const user = useStoredUser();
  const portalLabel = user ? HOME_LABELS[normalizeRole(user.role)] : null;

  useEffect(() => { document.title = 'Không tìm thấy trang · TravelPlatform'; }, [pathname]);

  return (
    <div className="tp-site min-h-screen">
      <SiteHeader search={false} />
      <main className="mx-auto flex max-w-xl flex-col items-center px-6 py-20 text-center sm:py-28">
        <MapPinOff className="h-14 w-14 text-[#ff7a45]" strokeWidth={1.5} aria-hidden="true" />
        <h1 className="mt-6 text-3xl font-bold text-slate-900">Không tìm thấy trang này</h1>
        <p className="mt-3 text-base text-slate-600">
          Đường dẫn <span className="break-all font-semibold text-slate-800">{pathname}</span> không tồn tại hoặc đã được chuyển đi nơi khác.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link to={portalLabel ? getHomePathForRole(user.role) : '/'} className="tp-btn-primary px-6 py-2.5 text-sm">
            {portalLabel || 'Về trang chủ'}
          </Link>
          {window.history.length > 1 && (
            <button type="button" onClick={() => navigate(-1)} className="tp-btn-ghost px-6 py-2.5 text-sm">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Quay lại
            </button>
          )}
        </div>
      </main>
    </div>
  );
}
