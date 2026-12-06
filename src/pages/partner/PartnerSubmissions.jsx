import { useEffect, useState } from 'react';
import { Clock3, FileClock, RefreshCw } from 'lucide-react';
import { SkeletonTable } from '../../components/portal/Skeleton';
import { getApiError } from '../../api/axiosClient';
import { partnerApi } from '../../api/partnerApi';
import { getLocale, t } from '../../i18n';
import { submissionStatus } from '../../utils/portalFormat';

const listOf = (data) => Array.isArray(data) ? data : data?.content || data?.items || data?.data || [];
const statusMeta = submissionStatus;

export default function PartnerSubmissions() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const businesses = listOf(await partnerApi.getBusinesses());
      const histories = await Promise.all(businesses.map(async (business) => {
        try {
          const submissions = listOf(await partnerApi.getSubmissions(business.id));
          return submissions.map((submission) => ({ ...submission, businessName: business.name }));
        } catch {
          return [];
        }
      }));
      setRows(histories.flat().sort((a, b) => new Date(b.submittedAt || b.createdAt || 0) - new Date(a.submittedAt || a.createdAt || 0)));
    } catch (err) {
      setError(getApiError(err, t('partner.subs.loadFailed')));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    Promise.resolve().then(() => load());
  }, []);

  return (
    <div className="portal-page">
      <div className="portal-page-heading">
        <div><h1>{t('partner.subs.title')}</h1><p>{t('partner.subs.subtitle')}</p></div>
        <button className="portal-secondary-button" onClick={load} disabled={loading}><RefreshCw size={16} className={loading ? 'portal-spin' : ''} /> {t('partner.subs.refresh')}</button>
      </div>
      {error && <div className="portal-alert error">{error}</div>}
      <section className="portal-panel portal-table-panel">
        <div className="portal-table-heading"><div><h2>{t('partner.subs.listTitle')}</h2><p>{t('partner.subs.count', { count: rows.length })}</p></div></div>
        {loading ? <SkeletonTable rows={5} columns={4} label={t('partner.subs.loading')} /> : rows.length === 0 ? (
          <div className="portal-empty"><div className="portal-empty-icon"><FileClock size={26} /></div><strong>{t('partner.subs.empty')}</strong><span>{t('partner.subs.emptyText')}</span></div>
        ) : (
          <div className="portal-table-wrap"><table className="portal-table"><thead><tr><th>{t('partner.subs.colPlace')}</th><th>{t('partner.subs.colType')}</th><th>{t('partner.subs.colDate')}</th><th>{t('partner.subs.colStatus')}</th><th>{t('partner.subs.colFeedback')}</th></tr></thead><tbody>
            {rows.map((row) => {
              const [label, tone] = statusMeta(row.status);
              return <tr key={row.id}><td><strong>{row.businessName || row.business?.name || t('partner.subs.placeId', { id: row.businessId || '' })}</strong><small>{t('partner.subs.requestId', { id: row.id })}</small></td><td>{row.targetType || row.submissionType || 'BUSINESS'}</td><td>{row.submittedAt || row.createdAt ? new Date(row.submittedAt || row.createdAt).toLocaleString(getLocale()) : '—'}</td><td><span className={`portal-status ${tone}`}><Clock3 size={13} />{label}</span></td><td>{row.reviewNote || row.adminNote || t('partner.subs.noFeedback')}</td></tr>;
            })}
          </tbody></table></div>
        )}
      </section>
    </div>
  );
}
