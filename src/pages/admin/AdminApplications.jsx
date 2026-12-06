import { useEffect, useState } from 'react';
import { Check, ClipboardCheck, RefreshCw, X } from 'lucide-react';
import { refreshPortalCounts } from '../../utils/portalEvents';
import { SkeletonTable } from '../../components/portal/Skeleton';
import { adminApi } from '../../api/adminApi';
import { getApiError } from '../../api/axiosClient';
import { promptDialog } from '../../utils/dialog';
import { getLocale, t } from '../../i18n';

const listOf = (data) => Array.isArray(data) ? data : data?.content || data?.items || data?.data || [];
const statusMeta = (status) => {
  switch (String(status || '').toUpperCase()) {
    case 'APPROVED': return [t('admin.apps.status.APPROVED'), 'success'];
    case 'REJECTED': return [t('admin.apps.status.REJECTED'), 'danger'];
    default: return [t('admin.apps.status.PENDING'), 'warning'];
  }
};

export default function AdminApplications() {
  const [rows, setRows] = useState([]);
  const [status, setStatus] = useState('PENDING');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = async () => {
    setLoading(true); setError('');
    try { setRows(listOf(await adminApi.getApplications(status ? { status } : {}))); }
    catch (err) { setError(getApiError(err, t('admin.apps.loadFailed'))); }
    finally { setLoading(false); }
  };

// Tải khi mở trang / đổi bộ lọc: gọi sau một microtask (hàm tải đặt state loading ngay đầu)
  useEffect(() => {
    Promise.resolve().then(() => load());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load được tạo lại mỗi lần render
  }, [status]);

  const review = async (application, action) => {
    const name = application.displayName || application.contactPerson || t('admin.apps.fallbackName');
    // Một hộp thoại cho cả ghi chú và xác nhận (trước đây là prompt rồi confirm)
    const note = action === 'reject'
      ? await promptDialog({
        title: t('admin.apps.rejectTitle'),
        message: t('admin.apps.rejectText', { name }),
        label: t('admin.apps.rejectLabel'), placeholder: t('admin.apps.rejectPh'),
        required: true, multiline: true, tone: 'danger', icon: 'reject', confirmText: t('admin.apps.reject'),
      })
      : await promptDialog({
        title: t('admin.apps.approveTitle'),
        message: t('admin.apps.approveText', { name }),
        label: t('admin.apps.approveLabel'), placeholder: t('admin.apps.approvePh'),
        multiline: true, tone: 'success', icon: 'approve', confirmText: t('admin.apps.approve'),
      });
    if (note === null || (action === 'reject' && !note.trim())) return;
    setBusyId(application.id); setError(''); setNotice('');
    try {
      if (action === 'approve') await adminApi.approveApplication(application.id, note);
      else await adminApi.rejectApplication(application.id, note);
      refreshPortalCounts();
      setNotice(action === 'approve' ? t('admin.apps.approved') : t('admin.apps.rejected'));
      await load();
    } catch (err) { setError(getApiError(err, t('admin.apps.actionFailed'))); }
    finally { setBusyId(null); }
  };

  return (
    <div className="portal-page">
      <div className="portal-page-heading"><div><h1>{t('admin.apps.title')}</h1><p>{t('admin.apps.subtitle')}</p></div><button className="portal-secondary-button" onClick={load} disabled={loading}><RefreshCw size={16} /> {t('admin.common.refresh')}</button></div>
      {error && <div className="portal-alert error">{error}</div>}{notice && <div className="portal-alert success"><Check size={16} />{notice}</div>}
      <div className="portal-filter-row"><label>{t('admin.common.status')}</label><select value={status} onChange={(e) => setStatus(e.target.value)}><option value="PENDING">{t('admin.apps.status.PENDING')}</option><option value="APPROVED">{t('admin.apps.status.APPROVED')}</option><option value="REJECTED">{t('admin.apps.filterRejected')}</option><option value="">{t('admin.common.all')}</option></select><span>{t('admin.apps.count', { count: rows.length })}</span></div>
      <section className="portal-panel portal-table-panel">
        {loading ? <SkeletonTable rows={5} columns={5} label={t('admin.apps.loading')} /> : rows.length === 0 ? <div className="portal-empty"><div className="portal-empty-icon"><ClipboardCheck size={26} /></div><strong>{t('admin.apps.empty')}</strong><span>{t('admin.apps.emptyText')}</span></div> : (
          <div className="portal-table-wrap"><table className="portal-table"><thead><tr><th>{t('admin.apps.colOrg')}</th><th>{t('admin.apps.colContact')}</th><th>{t('admin.apps.colAddress')}</th><th>{t('admin.apps.colDate')}</th><th>{t('admin.common.status')}</th><th>{t('admin.common.actions')}</th></tr></thead><tbody>
            {rows.map((row) => { const [label, tone] = statusMeta(row.verificationStatus || row.status); return <tr key={row.id}><td><strong>{row.displayName || row.legalName || t('admin.apps.appId', { id: row.id })}</strong><small>{row.contactPerson || row.userFullName || row.user?.fullName || t('admin.apps.noContact')}</small></td><td>{row.contactEmail || row.email || row.userEmail || row.user?.email || '—'}<small>{row.contactPhone || row.phoneNumber || '—'}</small></td><td>{row.businessAddress || '—'}</td><td>{row.createdAt ? new Date(row.createdAt).toLocaleDateString(getLocale()) : '—'}</td><td><span className={`portal-status ${tone}`}>{label}</span></td><td><div className="portal-row-actions">{String(row.verificationStatus || row.status).toUpperCase() === 'PENDING' && <><button className="portal-small-button accent" disabled={busyId === row.id} onClick={() => review(row, 'approve')} title={t('admin.apps.approve')}><Check size={15} /></button><button className="portal-small-button danger" disabled={busyId === row.id} onClick={() => review(row, 'reject')} title={t('admin.apps.reject')}><X size={15} /></button></>}</div></td></tr>; })}
          </tbody></table></div>
        )}
      </section>
    </div>
  );
}
