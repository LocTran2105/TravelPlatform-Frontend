import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  BadgeCheck, Check, ChevronLeft, ChevronRight, ExternalLink, Eye, FlaskConical, Lock, LockOpen, MailWarning,
  RefreshCw, Search, ShieldAlert, Users,
} from 'lucide-react';
import { adminApi } from '../../api/adminApi';
import { getApiError } from '../../api/axiosClient';
import Modal from '../../components/portal/Modal';
import { SkeletonTable } from '../../components/portal/Skeleton';
import { confirmDialog, promptDialog } from '../../utils/dialog';
import useAsyncData from '../../utils/useAsyncData';
import { getLocale, lazyLabels, t } from '../../i18n';
import '../../styles/admin-moderators.css';
import '../../styles/admin-users.css';

const PAGE_SIZE = 20;

const ROLE_LABELS = lazyLabels('labels.role', ['ROLE_TRAVELLER', 'ROLE_PARTNER', 'ROLE_MODERATOR', 'ROLE_ADMIN']);
const APPLICATION_TONES = {
  PENDING: 'warning', APPROVED: 'success', VERIFIED: 'success', REJECTED: 'danger', SUSPENDED: 'danger', WITHDRAWN: 'neutral',
};

const readCurrentUser = () => { try { return JSON.parse(localStorage.getItem('user') || '{}'); } catch { return {}; } };
const formatDate = (value) => (value ? new Date(value).toLocaleDateString(getLocale()) : '—');
const formatDateTime = (value) => (value ? new Date(value).toLocaleString(getLocale(), { dateStyle: 'short', timeStyle: 'short' }) : '—');
const nameOf = (user) => user.fullName || user.username || user.email;
const initialOf = (user) => (nameOf(user) || 'U').trim().slice(0, 1).toUpperCase();
const isLocked = (user) => String(user.status || '').toUpperCase() !== 'ACTIVE';

function Identity({ user }) {
  return (
    <div className="adm-mod-identity">
      {user.avatar ? <img className="adm-mod-avatar" src={user.avatar} alt="" /> : <span className="adm-mod-avatar">{initialOf(user)}</span>}
      <div>
        <strong>
          {user.fullName || user.username || t('admin.common.userId', { id: user.id })}
          {user.demo && <span className="adm-user-demo" title={t('admin.users.demoTitle')}><FlaskConical size={11} /> Demo</span>}
        </strong>
        <small>{user.username ? `@${user.username}` : '—'} · {user.email}</small>
      </div>
    </div>
  );
}

function StatusChips({ user }) {
  return (
    <div className="adm-user-chips">
      {isLocked(user)
        ? <span className="portal-status danger">{t('admin.common.locked')}</span>
        : <span className="portal-status success">{t('admin.common.active')}</span>}
      {!user.emailVerified && <span className="portal-status warning">{t('admin.users.emailUnverified')}</span>}
    </div>
  );
}

/** Lịch sử: before/after là JSON (chuỗi, hoặc object {status, reason}) do backend ghi. */
const parseAudit = (raw) => { try { return JSON.parse(raw); } catch { return raw; } };
function describeHistory(item) {
  const after = parseAudit(item.after);
  switch (item.action) {
    case 'ADMIN_UPDATE_USER_STATUS': {
      const status = typeof after === 'object' && after ? after.status : after;
      const reason = typeof after === 'object' && after ? after.reason : null;
      return status === 'LOCKED' ? (reason ? t('admin.users.historyLockReason', { reason }) : t('admin.users.historyLock')) : t('admin.users.historyUnlock');
    }
    case 'ADMIN_VERIFY_USER_EMAIL': return t('admin.users.historyVerify');
    case 'ADMIN_GRANT_MODERATOR': return t('admin.users.historyGrant');
    case 'ADMIN_REVOKE_MODERATOR': return t('admin.users.historyRevoke');
    default: return item.action;
  }
}

function ApplicationRow({ label, app }) {
  if (!app) return <div className="adm-user-app"><span>{label}</span><em>{t('admin.users.notApplied')}</em></div>;
  const tone = APPLICATION_TONES[app.status] || 'neutral';
  const text = APPLICATION_TONES[app.status] ? t(`admin.users.appStatus.${app.status}`) : app.status;
  return (
    <div className="adm-user-app">
      <span>{label}</span>
      <div><strong>{app.title || '—'}</strong><small>{t('admin.users.submittedAt', { date: formatDate(app.submittedAt) })}</small></div>
      <span className={`portal-status ${tone}`}>{text}</span>
    </div>
  );
}

function UserDetail({ detail, busy, canManage, onLock, onUnlock, onVerify }) {
  const { user, activity, lockedByName } = detail;
  const stats = [
    [t('admin.users.stat.tripsOwned'), activity.tripsOwned],
    [t('admin.users.stat.tripsJoined'), activity.tripsJoined],
    [t('admin.users.stat.posts'), activity.posts],
    [t('admin.users.stat.comments'), activity.comments],
    [t('admin.users.stat.reviews'), activity.reviews],
    [t('admin.users.stat.reportsFiled'), activity.reportsFiled],
    [t('admin.users.stat.reportsAgainst'), activity.pendingReportsAgainst, activity.pendingReportsAgainst > 0 ? 'warn' : ''],
    [t('admin.users.stat.hidden'), activity.contentHidden, activity.contentHidden > 0 ? 'danger' : ''],
  ];
  return (
    <div className="adm-user-detail">
      <div className="adm-user-detail-head">
        <Identity user={user} />
        <StatusChips user={user} />
      </div>
      <dl className="adm-user-facts">
        <div><dt>{t('admin.users.role')}</dt><dd>{ROLE_LABELS[user.role] || user.role}</dd></div>
        <div><dt>{t('admin.users.phone')}</dt><dd>{user.phoneNumber || '—'}</dd></div>
        <div><dt>{t('admin.users.joined')}</dt><dd>{formatDate(user.createdAt)}</dd></div>
      </dl>

      {isLocked(user) && (
        <div className="portal-alert error adm-user-lock-note">
          <Lock size={16} />
          <div>
            <strong>{t('admin.users.lockedNote')}{user.lockedAt ? t('admin.users.lockedSince', { date: formatDateTime(user.lockedAt) }) : ''}{lockedByName ? t('admin.users.lockedBy', { name: lockedByName }) : ''}</strong>
            <span>{t('admin.users.lockReason', { reason: user.lockedReason || t('admin.users.noReason') })}</span>
          </div>
        </div>
      )}

      <h4 className="adm-user-section">{t('admin.users.activity')}</h4>
      <div className="adm-user-stats">
        {stats.map(([label, value, tone]) => (
          <div key={label} className={`adm-user-stat ${tone || ''}`}><strong>{value}</strong><span>{label}</span></div>
        ))}
      </div>

      <h4 className="adm-user-section">{t('admin.users.applications')}</h4>
      <ApplicationRow label={t('admin.users.partner')} app={detail.partnerApplication} />
      <ApplicationRow label={t('admin.users.moderator')} app={detail.moderatorApplication} />

      <h4 className="adm-user-section">{t('admin.users.adminHistory')}</h4>
      {detail.history.length === 0 ? (
        <p className="adm-mod-hint">{t('admin.users.noHistory')}</p>
      ) : (
        <ol className="adm-user-history">
          {detail.history.map((item, index) => (
            <li key={`${item.createdAt}-${index}`}>
              <span>{describeHistory(item)}</span>
              <small>{item.actorName || t('admin.users.admin')} · {formatDateTime(item.createdAt)}</small>
            </li>
          ))}
        </ol>
      )}

      <div className="portal-modal-actions adm-user-actions">
        {user.username && (
          <Link className="portal-secondary-button" to={`/profile/${user.username}`} target="_blank" rel="noopener noreferrer">
            <ExternalLink size={16} /> {t('admin.users.publicProfile')}
          </Link>
        )}
        {!user.emailVerified && (
          <button type="button" className="portal-secondary-button" disabled={busy} onClick={onVerify}>
            <BadgeCheck size={16} /> {t('admin.users.verifyEmail')}
          </button>
        )}
        {canManage && (isLocked(user) ? (
          <button type="button" className="portal-primary-button" disabled={busy} onClick={onUnlock}>
            <LockOpen size={16} /> {t('admin.users.unlock')}
          </button>
        ) : (
          <button type="button" className="portal-primary-button adm-mod-danger" disabled={busy} onClick={onLock}>
            <Lock size={16} /> {t('admin.users.lock')}
          </button>
        ))}
      </div>
      {!canManage && <p className="adm-mod-hint">{t('admin.users.cannotManage')}</p>}
    </div>
  );
}

export default function AdminUsers() {
  const [filters, setFilters] = useState({ keyword: '', role: '', status: '', verified: '', page: 0 });
  const [keywordInput, setKeywordInput] = useState('');
  // ?open=<id>: mở sẵn chi tiết (link "Quản lý tài khoản" từ Khu kiểm duyệt)
  const [searchParams] = useSearchParams();
  const [openId, setOpenId] = useState(() => {
    const id = Number(searchParams.get('open'));
    return Number.isInteger(id) && id > 0 ? id : null;
  });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [me] = useState(readCurrentUser);

  const params = useMemo(() => {
    const p = { page: filters.page, size: PAGE_SIZE };
    ['keyword', 'role', 'status', 'verified'].forEach((k) => { if (filters[k]) p[k] = filters[k]; });
    return p;
  }, [filters]);

  const list = useAsyncData(() => adminApi.getUsers(params), `users|${JSON.stringify(params)}`);
  const summary = useAsyncData(() => adminApi.getUserSummary(), 'user-summary');
  const detail = useAsyncData(() => (openId ? adminApi.getUserDetail(openId) : null), `user-detail|${openId}`);

  // Gõ xong 300ms mới tìm
  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((f) => (f.keyword === keywordInput.trim() ? f : { ...f, keyword: keywordInput.trim(), page: 0 }));
    }, 300);
    return () => clearTimeout(timer);
  }, [keywordInput]);

  // Bỏ dữ liệu cũ của người vừa xem trước (useAsyncData giữ data cũ khi đang tải khóa mới)
  const current = detail.data && detail.data.user?.id === openId ? detail.data : null;
  const rows = list.data?.content || [];
  const totalPages = list.data?.totalPages || 0;
  const setFilter = (name, value) => setFilters((f) => ({ ...f, [name]: value, page: 0 }));
  const quickFilter = (next) => setFilters((f) => ({ ...f, status: '', verified: '', ...next, page: 0 }));
  const refreshAll = () => { list.reload(); summary.reload(); if (openId) detail.reload(); };

  const run = async (action, successText, fallbackError) => {
    setBusy(true); setError(''); setNotice('');
    try {
      await action();
      setNotice(successText);
      refreshAll();
    } catch (err) {
      setError(getApiError(err, fallbackError));
    } finally {
      setBusy(false);
    }
  };

  const lock = async (user) => {
    const reason = await promptDialog({
      title: t('admin.users.lockTitle', { name: nameOf(user) }),
      message: t('admin.users.lockText'),
      label: t('admin.users.lockLabel'),
      placeholder: t('admin.users.lockPh'),
      required: true,
      multiline: true,
      maxLength: 500,
      tone: 'danger',
      icon: 'lock',
      confirmText: t('admin.users.lock'),
    });
    if (reason === null) return;
    await run(() => adminApi.lockUser(user.id, reason.trim()), t('admin.users.locked', { name: nameOf(user) }), t('admin.users.lockFailed'));
  };

  const unlock = async (user) => {
    const ok = await confirmDialog({
      title: t('admin.users.unlockTitle', { name: nameOf(user) }),
      message: t('admin.users.unlockText'),
      tone: 'success', icon: 'approve', confirmText: t('admin.users.unlock'),
    });
    if (!ok) return;
    await run(() => adminApi.unlockUser(user.id), t('admin.users.unlocked', { name: nameOf(user) }), t('admin.users.unlockFailed'));
  };

  const verify = async (user) => {
    const ok = await confirmDialog({
      title: t('admin.users.verifyTitle', { name: nameOf(user) }),
      message: t('admin.users.verifyText', { email: user.email }),
      tone: 'primary', icon: 'approve', confirmText: t('admin.users.verify'),
    });
    if (!ok) return;
    await run(() => adminApi.verifyUserEmail(user.id), t('admin.users.verified', { email: user.email }), t('admin.users.verifyFailed'));
  };

  const canManage = (user) => user.role !== 'ROLE_ADMIN' && String(user.id) !== String(me.id);
  const s = summary.data;
  const tiles = [
    { id: 'all', label: t('admin.users.tileAll'), value: s?.total, active: !filters.status && !filters.verified, onClick: () => quickFilter({}) },
    { id: 'active', label: t('admin.users.tileActive'), value: s?.active, active: filters.status === 'ACTIVE', onClick: () => quickFilter({ status: 'ACTIVE' }) },
    { id: 'locked', label: t('admin.users.tileLocked'), value: s?.locked, tone: 'danger', active: filters.status === 'LOCKED', onClick: () => quickFilter({ status: 'LOCKED' }) },
    { id: 'unverified', label: t('admin.users.tileUnverified'), value: s?.unverified, tone: 'warn', active: filters.verified === 'false', onClick: () => quickFilter({ verified: 'false' }) },
  ];

  return (
    <div className="portal-page">
      <div className="portal-page-heading">
        <div>
          <div className="portal-eyebrow">{t('admin.users.eyebrow')}</div>
          <h1>{t('admin.users.title')}</h1>
          <p>{t('admin.users.subtitle')}</p>
        </div>
        <button type="button" className="portal-secondary-button" onClick={refreshAll} disabled={list.loading}>
          <RefreshCw size={16} /> {t('admin.common.refresh')}
        </button>
      </div>

      {error && <div className="portal-alert error" role="alert">{error}</div>}
      {notice && <div className="portal-alert success" role="status"><Check size={16} />{notice}</div>}

      <div className="adm-user-tiles">
        {tiles.map((tile) => (
          <button key={tile.id} type="button" onClick={tile.onClick} aria-pressed={tile.active}
            className={`adm-user-tile ${tile.tone || ''} ${tile.active ? 'is-active' : ''}`}>
            <strong>{tile.value ?? '…'}</strong><span>{tile.label}</span>
          </button>
        ))}
      </div>

      <label className="portal-search adm-mod-search">
        <Search size={16} />
        <input type="search" value={keywordInput} onChange={(e) => setKeywordInput(e.target.value)}
          placeholder={t('admin.users.searchPh')} aria-label={t('admin.users.searchLabel')} maxLength={100} />
      </label>

      <div className="portal-filter-row">
        <label htmlFor="adm-user-role">{t('admin.users.role')}</label>
        <select id="adm-user-role" value={filters.role} onChange={(e) => setFilter('role', e.target.value)}>
          <option value="">{t('admin.common.all')}</option>
          {Object.entries(ROLE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <label htmlFor="adm-user-status">{t('admin.common.status')}</label>
        <select id="adm-user-status" value={filters.status} onChange={(e) => setFilter('status', e.target.value)}>
          <option value="">{t('admin.common.all')}</option><option value="ACTIVE">{t('admin.common.active')}</option><option value="LOCKED">{t('admin.common.locked')}</option>
        </select>
        <label htmlFor="adm-user-verified">Email</label>
        <select id="adm-user-verified" value={filters.verified} onChange={(e) => setFilter('verified', e.target.value)}>
          <option value="">{t('admin.common.all')}</option><option value="true">{t('admin.users.verifiedOpt')}</option><option value="false">{t('admin.users.unverifiedOpt')}</option>
        </select>
        <span>{t('admin.users.count', { count: list.data?.totalElements ?? 0 })}</span>
      </div>

      <section className="portal-panel portal-table-panel">
        {list.loading && !list.data ? (
          <SkeletonTable rows={6} columns={5} label={t('admin.users.loading')} />
        ) : list.error && !list.data ? (
          <div className="portal-empty"><strong>{t('admin.common.listFailed')}</strong><span>{list.error}</span>
            <button type="button" className="portal-secondary-button" onClick={list.reload}>{t('admin.common.retry')}</button>
          </div>
        ) : rows.length === 0 ? (
          <div className="portal-empty">
            <div className="portal-empty-icon"><Users size={26} /></div>
            <strong>{t('admin.users.noMatch')}</strong><span>{t('admin.common.tryOtherFilter')}</span>
          </div>
        ) : (
          <div className="portal-table-wrap">
            <table className="portal-table">
              <thead><tr><th>{t('admin.users.colUser')}</th><th>{t('admin.users.role')}</th><th>{t('admin.common.status')}</th><th>{t('admin.users.joined')}</th><th>{t('admin.common.actions')}</th></tr></thead>
              <tbody>
                {rows.map((user) => (
                  <tr key={user.id}>
                    <td><Identity user={user} /></td>
                    <td>{ROLE_LABELS[user.role] || user.role}</td>
                    <td>
                      <StatusChips user={user} />
                      {isLocked(user) && user.lockedReason && <small className="adm-user-reason" title={user.lockedReason}>{user.lockedReason}</small>}
                    </td>
                    <td>{formatDate(user.createdAt)}</td>
                    <td>
                      <div className="portal-row-actions">
                        <button type="button" className="portal-small-button adm-mod-wide" onClick={() => setOpenId(user.id)}>
                          <Eye size={15} /> {t('admin.users.details')}
                        </button>
                        {canManage(user) && (isLocked(user) ? (
                          <button type="button" className="portal-small-button accent" disabled={busy} onClick={() => unlock(user)} title={t('admin.users.unlock')}><LockOpen size={15} /></button>
                        ) : (
                          <button type="button" className="portal-small-button danger" disabled={busy} onClick={() => lock(user)} title={t('admin.users.lock')}><Lock size={15} /></button>
                        ))}
                        {!user.emailVerified && (
                          <button type="button" className="portal-small-button" disabled={busy} onClick={() => verify(user)} title={t('admin.users.verifyManual')}><MailWarning size={15} /></button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {totalPages > 1 && (
        <div className="portal-filter-row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="portal-small-button" disabled={list.loading || filters.page === 0}
            onClick={() => setFilters((f) => ({ ...f, page: f.page - 1 }))} title={t('admin.common.prevPage')}><ChevronLeft size={15} /></button>
          <span>{t('admin.common.pageOf', { page: filters.page + 1, total: totalPages })}</span>
          <button type="button" className="portal-small-button" disabled={list.loading || filters.page >= totalPages - 1}
            onClick={() => setFilters((f) => ({ ...f, page: f.page + 1 }))} title={t('admin.common.nextPage')}><ChevronRight size={15} /></button>
        </div>
      )}

      <Modal open={openId != null} onClose={() => setOpenId(null)} busy={busy} width={760}
        title={current ? nameOf(current.user) : t('admin.users.detailTitle')}
        description={current ? current.user.email : undefined}>
        {current ? (
          <UserDetail detail={current} busy={busy} canManage={canManage(current.user)}
            onLock={() => lock(current.user)} onUnlock={() => unlock(current.user)} onVerify={() => verify(current.user)} />
        ) : detail.error && !detail.loading ? (
          <div className="portal-empty"><ShieldAlert size={22} /><strong>{t('admin.users.detailFailed')}</strong><span>{detail.error}</span></div>
        ) : (
          <SkeletonTable rows={4} columns={3} label={t('admin.users.loadingDetail')} />
        )}
      </Modal>
    </div>
  );
}
