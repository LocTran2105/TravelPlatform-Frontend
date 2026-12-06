import { useEffect, useState } from 'react';
import {
  Check, Eye, EyeOff, MapPinned, RefreshCw, Search, Store, ChevronLeft, ChevronRight, X,
} from 'lucide-react';
import { SkeletonTable } from '../../components/portal/Skeleton';
import { adminApi } from '../../api/adminApi';
import { getApiError } from '../../api/axiosClient';
import { confirmDialog } from '../../utils/dialog';
import { lazyLabels, t } from '../../i18n';

// Quản lý các địa điểm Partner đã có: tìm/lọc, ẩn hoặc hiện, trạng thái hoạt động, sửa vị trí.

const PAGE_SIZE = 20;

const TYPE_LABELS = lazyLabels('labels.businessType', ['CAFE', 'RESTAURANT', 'HOTEL', 'HOMESTAY', 'RESORT', 'ATTRACTION', 'OTHER']);
const VERIFICATION = { APPROVED: 'success', PENDING_REVIEW: 'warning', REJECTED: 'danger', DRAFT: 'neutral' };
const PUBLICATION = { PUBLISHED: 'success', HIDDEN: 'danger', DRAFT: 'neutral' };
const OPERATING = lazyLabels('admin.biz.operating', ['OPEN', 'TEMPORARILY_CLOSED', 'CLOSED_PERMANENTLY']);

const chip = (prefix, tones, value) => {
  const key = String(value || '').toUpperCase();
  const tone = tones[key];
  return <span className={`portal-status ${tone || 'neutral'}`}>{tone ? t(`${prefix}.${key}`) : (value || '—')}</span>;
};

const osmUrl = (ref) => (ref && /^(node|way|relation)\/\d+$/.test(ref) ? `https://www.openstreetmap.org/${ref}` : null);
const mapsUrl = (lat, lng) => (lat != null && lng != null ? `https://www.google.com/maps?q=${lat},${lng}` : null);

const LinkedPlace = ({ row }) => {
  if (!row.placeId) return <span className="portal-status neutral">{t('admin.biz.notLinked')}</span>;
  if (row.placeProvider === 'OSM') {
    const url = osmUrl(row.providerPlaceId);
    return <span>OSM #{row.placeId}<small>{url ? <a href={url} target="_blank" rel="noopener noreferrer">{row.providerPlaceId}</a> : row.providerPlaceId}</small></span>;
  }
  if (row.placeProvider === 'OVERTURE') {
    return <span>Overture #{row.placeId}<small>{t('admin.biz.overtureData')}</small></span>;
  }
  return <span>PARTNER #{row.placeId}<small>{t('admin.biz.adminCoords')}</small></span>;
};

export default function AdminBusinesses() {
  const [filters, setFilters] = useState({ keyword: '', verificationStatus: '', publicationStatus: '', businessType: '', page: 0 });
  const [keywordInput, setKeywordInput] = useState('');
  const [reloadToken, setReloadToken] = useState(0);
  const [result, setResult] = useState({ key: null, page: null, error: '' });
  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const [editing, setEditing] = useState(null); // { row, form }

  const requestKey = `${JSON.stringify(filters)}#${reloadToken}`;
  const loading = result.key !== requestKey;
  const rows = result.page?.content || [];
  const totalPages = result.page?.totalPages || 0;

  useEffect(() => {
    const params = { page: filters.page, size: PAGE_SIZE };
    ['keyword', 'verificationStatus', 'publicationStatus', 'businessType'].forEach((k) => { if (filters[k]) params[k] = filters[k]; });
    let cancelled = false;
    adminApi.getBusinesses(params)
      .then((page) => { if (!cancelled) setResult({ key: requestKey, page, error: '' }); })
      .catch((err) => { if (!cancelled) setResult({ key: requestKey, page: null, error: getApiError(err, t('admin.biz.loadFailed')) }); });
    return () => { cancelled = true; };
  }, [requestKey]); // eslint-disable-line react-hooks/exhaustive-deps -- requestKey đã gồm filters + reloadToken

  const setFilter = (name, value) => setFilters((f) => ({ ...f, [name]: value, page: 0 }));
  const replaceRow = (updated) => setResult((r) => (r.page
    ? { ...r, page: { ...r.page, content: r.page.content.map((row) => (row.id === updated.id ? updated : row)) } }
    : r));

  const runAction = async (row, action, successText) => {
    setBusyId(row.id); setActionError(''); setNotice('');
    try {
      replaceRow(await action());
      setNotice(successText);
      return true;
    } catch (err) {
      setActionError(getApiError(err, t('admin.biz.updateFailed')));
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const toggleVisibility = async (row) => {
    const hide = row.publicationStatus === 'PUBLISHED';
    if (hide && !(await confirmDialog({
      title: t('admin.biz.hideTitle', { name: row.name }),
      message: t('admin.biz.hideText'),
      tone: 'warning', icon: 'hide', confirmText: t('admin.biz.hide'),
    }))) return;
    runAction(row, () => adminApi.updateBusinessVisibility(row.id, hide ? 'HIDDEN' : 'PUBLISHED'),
      hide ? t('admin.biz.hidden', { name: row.name }) : t('admin.biz.shown', { name: row.name }));
  };

  const changeOperating = (row, value) => {
    if (value === row.operatingStatus) return;
    runAction(row, () => adminApi.updateBusinessOperatingStatus(row.id, value),
      t('admin.biz.operatingChanged', { name: row.name, status: OPERATING[value] }));
  };

  const openLocation = (row) => setEditing({
    row,
    form: {
      address: row.address || '', ward: row.ward || '', district: row.district || '', city: row.city || '',
      province: row.province || '', latitude: row.latitude ?? '', longitude: row.longitude ?? '',
    },
  });

  const saveLocation = async (e) => {
    e.preventDefault();
    const { row, form } = editing;
    const lat = form.latitude === '' ? null : Number(form.latitude);
    const lng = form.longitude === '' ? null : Number(form.longitude);
    if ((lat == null) !== (lng == null) || (lat != null && (!Number.isFinite(lat) || !Number.isFinite(lng)))) {
      setActionError(t('admin.biz.badCoords'));
      return;
    }
    const saved = await runAction(row, () => adminApi.updateBusinessLocation(row.id, {
      address: form.address.trim(), ward: form.ward.trim() || null, district: form.district.trim() || null,
      city: form.city.trim(), province: form.province.trim() || null, latitude: lat, longitude: lng,
    }), t('admin.biz.locationSaved', { name: row.name }));
    if (saved) setEditing(null); // lỗi thì giữ form để sửa tiếp
  };

  const field = (name, label, props = {}) => (
    <label className={`portal-field${props.full ? ' full' : ''}`}>
      <span>{label}</span>
      <input
        value={editing.form[name]}
        onChange={(e) => setEditing((ed) => ({ ...ed, form: { ...ed.form, [name]: e.target.value } }))}
        required={props.required}
        inputMode={props.numeric ? 'decimal' : undefined}
        disabled={busyId === editing.row.id}
      />
    </label>
  );

  const error = actionError || result.error;

  return (
    <div className="portal-page">
      <div className="portal-page-heading">
        <div>
          <h1>{t('admin.biz.title')}</h1>
          <p>{t('admin.biz.subtitle')}</p>
        </div>
        <button className="portal-secondary-button" onClick={() => setReloadToken((t) => t + 1)} disabled={loading}>
          <RefreshCw size={16} /> {t('admin.common.refresh')}
        </button>
      </div>

      {error && <div className="portal-alert error">{error}</div>}
      {notice && <div className="portal-alert success"><Check size={16} />{notice}</div>}

      <form className="portal-search" onSubmit={(e) => { e.preventDefault(); setFilter('keyword', keywordInput.trim()); }}>
        <Search size={16} />
        <input value={keywordInput} onChange={(e) => setKeywordInput(e.target.value)} placeholder={t('admin.biz.searchPh')} />
      </form>

      <div className="portal-filter-row">
        <label>{t('admin.biz.filterReview')}</label>
        <select value={filters.verificationStatus} onChange={(e) => setFilter('verificationStatus', e.target.value)}>
          <option value="">{t('admin.common.all')}</option>{Object.keys(VERIFICATION).map((key) => <option key={key} value={key}>{t(`admin.biz.verification.${key}`)}</option>)}
          
        </select>
        <label>{t('admin.biz.filterVisibility')}</label>
        <select value={filters.publicationStatus} onChange={(e) => setFilter('publicationStatus', e.target.value)}>
          <option value="">{t('admin.common.all')}</option>{Object.keys(PUBLICATION).map((key) => <option key={key} value={key}>{t(`admin.biz.publication.${key}`)}</option>)}
        </select>
        <label>{t('admin.biz.filterType')}</label>
        <select value={filters.businessType} onChange={(e) => setFilter('businessType', e.target.value)}>
          <option value="">{t('admin.common.all')}</option>
          {Object.entries(TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <span>{t('admin.biz.count', { count: result.page?.totalElements ?? 0 })}</span>
      </div>

      <section className="portal-panel portal-table-panel">
        {loading ? (
          <SkeletonTable rows={5} columns={7} label={t('admin.biz.loading')} />
        ) : rows.length === 0 ? (
          <div className="portal-empty">
            <div className="portal-empty-icon"><Store size={26} /></div>
            <strong>{t('admin.biz.empty')}</strong><span>{t('admin.common.tryOtherFilter')}</span>
          </div>
        ) : (
          <div className="portal-table-wrap">
            <table className="portal-table">
              <thead>
                <tr><th>{t('admin.biz.colPlace')}</th><th>{t('admin.biz.colType')}</th><th>{t('admin.biz.colAddress')}</th><th>{t('admin.biz.colLinked')}</th><th>{t('admin.common.status')}</th><th>{t('admin.biz.colOperating')}</th><th>{t('admin.common.actions')}</th></tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const busy = busyId === row.id;
                  const map = mapsUrl(row.latitude, row.longitude);
                  const canPublish = row.verificationStatus === 'APPROVED';
                  return (
                    <tr key={row.id}>
                      <td><strong>{row.name}</strong><small>{row.partnerEmail || row.partnerName || '—'}</small></td>
                      <td>{TYPE_LABELS[row.businessType] || row.businessType}</td>
                      <td>
                        {[row.address, row.ward].filter(Boolean).join(', ') || '—'}
                        <small>{map ? <a href={map} target="_blank" rel="noopener noreferrer">{row.latitude}, {row.longitude}</a> : t('admin.biz.noCoords')}</small>
                      </td>
                      <td><LinkedPlace row={row} /></td>
                      <td><div style={{ display: 'grid', gap: 4 }}>{chip('admin.biz.verification', VERIFICATION, row.verificationStatus)}{chip('admin.biz.publication', PUBLICATION, row.publicationStatus)}</div></td>
                      <td>
                        <select value={row.operatingStatus || 'OPEN'} disabled={busy} onChange={(e) => changeOperating(row, e.target.value)}>
                          {Object.entries(OPERATING).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                        </select>
                      </td>
                      <td>
                        <div className="portal-row-actions">
                          {row.publicationStatus === 'PUBLISHED' ? (
                            <button className="portal-small-button danger" disabled={busy} onClick={() => toggleVisibility(row)} title={t('admin.biz.hide')}><EyeOff size={15} /></button>
                          ) : (
                            <button className="portal-small-button accent" disabled={busy || !canPublish} onClick={() => toggleVisibility(row)}
                              title={canPublish ? t('admin.biz.showAgain') : t('admin.biz.approvedOnly')}><Eye size={15} /></button>
                          )}
                          <button className="portal-small-button" disabled={busy} onClick={() => openLocation(row)} title={t('admin.biz.editLocation')}><MapPinned size={15} /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {totalPages > 1 && (
        <div className="portal-filter-row" style={{ justifyContent: 'flex-end' }}>
          <button className="portal-small-button" disabled={loading || filters.page === 0}
            onClick={() => setFilters((f) => ({ ...f, page: f.page - 1 }))} title={t('admin.common.prevPage')}><ChevronLeft size={15} /></button>
          <span>{t('admin.common.pageOf', { page: filters.page + 1, total: totalPages })}</span>
          <button className="portal-small-button" disabled={loading || filters.page >= totalPages - 1}
            onClick={() => setFilters((f) => ({ ...f, page: f.page + 1 }))} title={t('admin.common.nextPage')}><ChevronRight size={15} /></button>
        </div>
      )}

      {editing && (
        <div className="portal-modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget && !busyId) setEditing(null); }}>
          <form className="portal-modal" style={{ width: 'min(640px, 96vw)' }} onSubmit={saveLocation}>
            <div className="portal-modal-header">
              <div>
                <div className="portal-eyebrow">{t('admin.biz.editLocation')}</div>
                <h2>{editing.row.name}</h2>
                <p>
                  {editing.row.placeProvider === 'OSM' || editing.row.placeProvider === 'OVERTURE'
                    ? t('admin.biz.linkedNote')
                    : t('admin.biz.partnerNote')}
                </p>
              </div>
              <button type="button" className="portal-icon-button" onClick={() => setEditing(null)} aria-label={t('admin.common.close')}><X size={16} /></button>
            </div>
            {actionError && <div className="portal-alert error">{actionError}</div>}
            <div className="portal-form-grid">
              {field('address', t('admin.biz.address'), { full: true, required: true })}
              {field('ward', t('admin.biz.ward'))}
              {field('district', t('admin.biz.district'))}
              {field('city', t('admin.biz.city'), { required: true })}
              {field('province', t('admin.biz.province'))}
              {field('latitude', 'Latitude', { numeric: true })}
              {field('longitude', 'Longitude', { numeric: true })}
            </div>
            {mapsUrl(editing.form.latitude, editing.form.longitude) && (
              <p style={{ marginTop: 12, fontSize: 12 }}>
                <a href={mapsUrl(editing.form.latitude, editing.form.longitude)} target="_blank" rel="noopener noreferrer">{t('admin.biz.checkGoogle')}</a>
              </p>
            )}
            <div className="portal-modal-actions">
              <button type="button" className="portal-secondary-button" onClick={() => setEditing(null)} disabled={busyId === editing.row.id}>{t('admin.common.cancel')}</button>
              <button type="submit" className="portal-primary-button" disabled={busyId === editing.row.id}>
                {busyId === editing.row.id ? t('admin.biz.saving') : t('admin.biz.saveLocation')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
