import { Link, useOutletContext } from 'react-router-dom';
import { Activity, ArrowRight, Flag, ListChecks } from 'lucide-react';
import { TARGET_TYPES, readStoredUser } from '../../utils/moderation';
import { Spinner } from '../../components/moderation/ModerationParts';
import { t } from '../../i18n';

const StatCard = ({ icon: Icon, label, value, tone }) => (
  <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
    <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${tone}`}><Icon className="h-5 w-5" /></span>
    <p className="mt-4 text-3xl font-extrabold text-slate-900">{value}</p>
    <p className="mt-1 text-sm font-semibold text-slate-500">{label}</p>
  </div>
);

export default function ModerationDashboard() {
  const { stats } = useOutletContext();
  const user = readStoredUser();

  return (
    <div>
      <h1 className="text-3xl font-extrabold text-slate-900">{t('moderation.dash.title')}</h1>
      <p className="mt-1 text-sm text-slate-500">{t('moderation.dash.hello', { name: user?.fullName ? `, ${user.fullName}` : '' })}</p>

      {!stats ? (
        <Spinner />
      ) : (
        <>
          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatCard icon={ListChecks} label={t('moderation.dash.pendingContents')} value={stats.pendingContents} tone="bg-red-50 text-[#FF5645]" />
            <StatCard icon={Flag} label={t('moderation.dash.pendingReports')} value={stats.pendingReports} tone="bg-amber-50 text-amber-600" />
            <StatCard icon={Activity} label={t('moderation.dash.actionsToday')} value={stats.actionsToday} tone="bg-emerald-50 text-emerald-600" />
          </div>

          <div className="mt-10 flex items-center justify-between">
            <h2 className="text-xl font-extrabold text-slate-900">{t('moderation.dash.byType')}</h2>
            <Link to="/moderation/queue" className="tp-btn-primary flex items-center gap-1.5 rounded-full px-4 py-2 text-sm">
              {t('moderation.dash.openQueue')} <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {TARGET_TYPES.map((type) => {
              const count = stats.pendingByType?.[type.key] ?? 0;
              return (
                <Link key={type.key} to={`/moderation/queue?type=${type.key}`} className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm transition-colors hover:border-slate-300">
                  <p className="text-sm font-bold text-slate-700">{type.label}</p>
                  <p className="mt-2 text-2xl font-extrabold text-slate-900">{count}</p>
                  <p className="text-xs font-medium text-slate-400">{t('moderation.dash.waiting')}</p>
                </Link>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
