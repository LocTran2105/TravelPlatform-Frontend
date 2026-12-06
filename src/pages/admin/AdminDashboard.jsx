import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { Building2, ClipboardCheck, Flag, Inbox, MapPinned, RefreshCw } from 'lucide-react';
import { getApiError } from '../../api/axiosClient';
import { adminApi } from '../../api/adminApi';
import Button from '../../components/portal/Button';
import CountUp from '../../components/portal/CountUp';
import EmptyState from '../../components/portal/EmptyState';
import { Skeleton } from '../../components/portal/Skeleton';
import Sparkline from '../../components/portal/charts/Sparkline';
import ColumnChart from '../../components/portal/charts/ColumnChart';
import MiniMap from '../../components/portal/charts/MiniMap';
import { ageFrom, businessTypeLabel, formatNumber, greeting, shortDate } from '../../utils/portalFormat';
import { t } from '../../i18n';

// Ba chỉ số chọn được: bấm ô số liệu để đổi biểu đồ cột (giống "pick a tile above to switch" trong video)
const metric = (key, tone) => ({
  tone,
  get title() { return t(`admin.dash.metric.${key}`); },
  get unit() { return t(`admin.dash.metric.${key}_unit`); },
});
const METRICS = {
  submissions: metric('submissions', 'sunset'),
  applications: metric('applications', 'hydrangea'),
  approvals: metric('approvals', 'pine'),
};

const readUser = () => { try { return JSON.parse(localStorage.getItem('user') || '{}'); } catch { return {}; } };
const sum = (list, key) => list.reduce((total, item) => total + (Number(item[key]) || 0), 0);

function summarySentence(data) {
  const places = Number(data.pendingSubmissions) || 0;
  const partners = Number(data.pendingPartnerApplications) || 0;
  const oldest = data.queue?.[0];
  if (places + partners === 0) {
    return t('admin.dash.summaryNone', { count: formatNumber(data.publishedBusinesses) });
  }
  const parts = [];
  if (places) parts.push(t('admin.dash.partPlaces', { count: places }));
  if (partners) parts.push(t('admin.dash.partPartners', { count: partners }));
  const age = oldest ? t('admin.dash.oldest', { age: ageFrom(oldest.createdAt) }) : '';
  return t('admin.dash.summaryPending', { parts: parts.join(t('admin.dash.and')), age });
}

function DashboardSkeleton() {
  return (
    <div className="portal-page" role="status" aria-label={t('admin.dash.loading')}>
      <div className="portal-panel dash-hero">
        <div className="dash-hero-copy" style={{ display: 'grid', gap: 14 }}>
          <Skeleton width="55%" height={34} />
          <Skeleton width="80%" height={16} />
          <Skeleton width="40%" height={40} radius={10} />
        </div>
        <Skeleton height="100%" style={{ minHeight: 220 }} radius={14} />
      </div>
      <div className="portal-stat-grid">
        {[0, 1, 2, 3].map((i) => (
          <div className="portal-stat-card" key={i} style={{ gap: 12 }}>
            <Skeleton width="60%" height={13} />
            <Skeleton width="35%" height={30} />
            <Skeleton width="100%" height={28} />
          </div>
        ))}
      </div>
      <div className="dash-grid-2">
        <div className="portal-panel"><Skeleton height={240} radius={12} /></div>
        <div className="portal-panel"><Skeleton height={240} radius={12} /></div>
      </div>
    </div>
  );
}

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [user] = useState(readUser);
  const [metric, setMetric] = useState('submissions');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try { setData(await adminApi.getDashboard()); }
    catch (err) { setError(getApiError(err, t('admin.dash.loadFailed'))); }
    finally { setLoading(false); }
  }, []);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- tải dữ liệu lần đầu
  useEffect(() => { load(); }, [load]);

  const activity = useMemo(() => data?.activity || [], [data]);
  const columns = useMemo(() => activity.map((day, i) => ({
    key: day.date,
    label: i === activity.length - 1 ? t('admin.dash.todayDate', { date: shortDate(day.date) }) : shortDate(day.date),
    axisLabel: i === activity.length - 1 ? t('admin.dash.today') : (i % 2 === 0 ? shortDate(day.date) : ''),
    value: Number(day[metric]) || 0,
    details: [[t('admin.dash.detailPlaces'), day.submissions], [t('admin.dash.detailPartners'), day.applications], [t('admin.dash.detailApproved'), day.approvals]],
  })), [activity, metric]);

  if (!data && loading) return <DashboardSkeleton />;
  if (!data) {
    return (
      <div className="portal-page">
        <div className="portal-panel">
          <EmptyState icon={RefreshCw} title={t('admin.dash.notLoaded')} action={<Button variant="primary" icon={RefreshCw} onClick={load}>{t('admin.common.retry')}</Button>}>
            {error || t('admin.dash.checkConnection')}
          </EmptyState>
        </div>
      </div>
    );
  }

  const mix = data.businessTypeMix || [];
  const mixMax = Math.max(1, ...mix.map((m) => m.count));
  const queue = data.queue || [];
  const name = user.fullName || user.displayName || '';

  const stats = [
    {
      metric: 'submissions', label: t('admin.dash.statPlaces'), value: data.pendingSubmissions, icon: Building2, tone: 'sunset',
      note: t('admin.dash.statPlacesNote', { count: formatNumber(sum(activity, 'submissions')) }),
      trend: activity.map((d) => d.submissions), trendLabel: t('admin.dash.statPlacesTrend'),
    },
    {
      metric: 'applications', label: t('admin.dash.statApps'), value: data.pendingPartnerApplications, icon: ClipboardCheck, tone: 'hydrangea',
      note: t('admin.dash.statAppsNote', { count: formatNumber(sum(activity, 'applications')) }),
      trend: activity.map((d) => d.applications), trendLabel: t('admin.dash.statAppsTrend'),
    },
    {
      metric: 'approvals', label: t('admin.dash.statLive'), value: data.publishedBusinesses, icon: MapPinned, tone: 'pine',
      note: t('admin.dash.statLiveNote', { count: formatNumber(data.totalBusinesses) }),
      trend: activity.map((d) => d.approvals), trendLabel: t('admin.dash.statLiveTrend'),
    },
    {
      label: t('admin.dash.statReports'), value: data.pendingReports, icon: Flag, tone: 'rose',
      note: t('admin.dash.statReportsNote', { users: formatNumber(data.totalUsers), locked: formatNumber(data.lockedUsers) }),
    },
  ];

  return (
    <div className="portal-page" style={{ opacity: loading ? 0.6 : 1, transition: 'opacity .2s' }}>
      {error && <div className="portal-alert error">{error}</div>}

      <section className="portal-panel dash-hero fx-border">
        <div className="fx-aurora" aria-hidden="true"><i /><i /><i /></div>
        <div className="dash-hero-copy">
          <h1>{greeting()}{name && name.length <= 18 ? `, ${name}` : null}</h1>
          <p>{summarySentence(data)}</p>
          <div className="portal-page-actions">
            <Button variant="primary" icon={Building2} to="/admin/submissions">{t('admin.dash.openQueue')}</Button>
            <Button variant="secondary" icon={ClipboardCheck} to="/admin/applications">{t('admin.dash.partnerApps')}</Button>
            <Button variant="ghost" icon={RefreshCw} onClick={load} loading={loading}>{t('admin.common.refresh')}</Button>
          </div>
        </div>
        <div className="dash-hero-map">
          <MiniMap points={data.mapPoints || []} onSelect={(p) => navigate(p.state === 'PENDING' ? '/admin/submissions' : '/admin/businesses')} />
          <div className="dash-legend">
            <span><i className="is-pending" />{t('admin.dash.legendPending')} <b>{formatNumber((data.mapPoints || []).filter((p) => p.state === 'PENDING').length)}</b></span>
            <span><i />{t('admin.dash.legendLive')} <b>{formatNumber((data.mapPoints || []).filter((p) => p.state === 'PUBLISHED').length)}</b></span>
          </div>
        </div>
      </section>

      <div className="portal-stat-grid">
        {stats.map(({ metric: key, label, value, icon: Icon, tone, note, trend, trendLabel }) => {
          const body = (
            <>
              <span className="dash-stat-top">
                <span className="portal-stat-label">{label}</span>
                <span className="portal-stat-icon"><Icon size={17} aria-hidden="true" /></span>
              </span>
              <span className="dash-stat-bottom">
                <span className="portal-stat-value dash-stat-value"><CountUp value={value} className="dash-proportional" /></span>
                {trend && <Sparkline values={trend} label={trendLabel} />}
              </span>
              <span className="dash-stat-note">{note}</span>
            </>
          );
          return key ? (
            <button type="button" key={label} className={`portal-stat-card dash-stat dash-tile tone-${tone}`}
              aria-pressed={metric === key} onClick={() => setMetric(key)} title={t('admin.dash.pickMetric')}>
              {body}
            </button>
          ) : (
            <div className={`portal-stat-card dash-stat tone-${tone}`} key={label}>{body}</div>
          );
        })}
      </div>

      <div className="dash-grid-2">
        <section className="portal-panel">
          <div className="portal-panel-head">
            <div>
              <h2>{METRICS[metric].title}</h2>
              <p>{t('admin.dash.chartHint')}</p>
            </div>
            <span className="dash-total"><CountUp value={sum(columns, 'value')} className="dash-proportional" /> {METRICS[metric].unit}</span>
          </div>
          <ColumnChart data={columns} tone={METRICS[metric].tone} valueLabel={METRICS[metric].title}
            caption={t('admin.dash.chartCaption', { title: METRICS[metric].title })} />
        </section>

        <section className="portal-panel">
          <div className="portal-panel-head">
            <div>
              <h2>{t('admin.dash.todo')}</h2>
              <p>{t('admin.dash.todoText')}</p>
            </div>
          </div>
          {queue.length === 0 ? (
            <EmptyState icon={Inbox} title={t('admin.dash.allDone')}
              action={<Button size="sm" to="/admin/businesses">{t('admin.dash.viewPlaces')}</Button>}>
              {t('admin.dash.allDoneText')}
            </EmptyState>
          ) : (
            <ul className="dash-queue">
              {queue.map((item) => (
                <li key={`${item.type}-${item.id}`}>
                  <Link to={item.type === 'SUBMISSION' ? '/admin/submissions' : '/admin/applications'}>
                    <span className="dash-queue-icon">
                      {item.type === 'SUBMISSION' ? <Building2 size={16} /> : <ClipboardCheck size={16} />}
                    </span>
                    <span className="dash-queue-main">
                      <strong>{item.name || t('admin.dash.unnamed')}</strong>
                      <small>{item.type === 'SUBMISSION' ? t('admin.dash.queuePlace') : t('admin.dash.queueApp')}</small>
                    </span>
                    <span className="dash-queue-age">{ageFrom(item.createdAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="dash-grid-2 dash-grid-even">
        <section className="portal-panel">
          <div className="portal-panel-head">
            <div>
              <h2>{t('admin.dash.typesTitle')}</h2>
              <p>{t('admin.dash.typesText')}</p>
            </div>
          </div>
          {mix.length === 0 ? (
            <EmptyState icon={MapPinned} title={t('admin.dash.noPlaces')}>{t('admin.dash.noPlacesText')}</EmptyState>
          ) : (
            <ul className="dash-bars">
              {mix.map((m, i) => (
                <li key={m.type || 'none'}>
                  <span className="dash-bars-label">{businessTypeLabel(m.type)}</span>
                  <span className="dash-bars-track">
                    <motion.span className="dash-bars-fill" style={{ width: `${(m.count / mixMax) * 100}%`, transformOrigin: 'left' }}
                      initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.5, delay: 0.2 + i * 0.05 }} />
                  </span>
                  <b className="portal-tnum">{formatNumber(m.count)}</b>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="portal-panel">
          <div className="portal-panel-head">
            <div>
              <h2>{t('admin.dash.accounts')}</h2>
              <p>{t('admin.dash.accountsText')}</p>
            </div>
          </div>
          <dl className="dash-facts">
            <div><dt>{t('admin.dash.travellers')}</dt><dd className="portal-tnum">{formatNumber(data.totalTravellers)}</dd></div>
            <div><dt>{t('admin.dash.partners')}</dt><dd className="portal-tnum">{formatNumber(data.totalPartners)}</dd></div>
            <div><dt>{t('admin.dash.approvedProfiles')}</dt><dd className="portal-tnum">{formatNumber(data.approvedPartnerProfiles)}</dd></div>
            <div><dt>{t('admin.dash.activeUsers')}</dt><dd className="portal-tnum">{formatNumber(data.activeUsers)}</dd></div>
            <div><dt>{t('admin.dash.lockedUsers')}</dt><dd className="portal-tnum">{formatNumber(data.lockedUsers)}</dd></div>
          </dl>
        </section>
      </div>
    </div>
  );
}
