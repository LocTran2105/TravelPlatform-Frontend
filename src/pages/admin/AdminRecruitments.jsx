import { useState } from 'react';
import {
  Check, Eye, EyeOff, ImagePlus, Inbox, LoaderCircle, Lock, Megaphone, Pencil, Plus, RefreshCw, Send, Star,
  StarOff, Trash2, UserCheck, X,
} from 'lucide-react';
import { adminApi } from '../../api/adminApi';
import { getApiError } from '../../api/axiosClient';
import useAsyncData from '../../utils/useAsyncData';
import { refreshPortalCounts } from '../../utils/portalEvents';
import Modal from '../../components/portal/Modal';
import '../../styles/admin-moderators.css';
import '../../styles/admin-recruitments.css';
import { confirmDialog } from '../../utils/dialog';
import { getLocale, t } from '../../i18n';
import { roleLabel } from '../../utils/moderation';

// Giới hạn khớp ModeratorRecruitmentService ở backend
const MAX_TITLE = 255;
const MAX_SUMMARY = 500;
const MAX_CONTENT = 20000;

// Nhãn đọc lại mỗi lần render để đổi theo ngôn ngữ
const labelled = (prefix, tones) => Object.fromEntries(Object.entries(tones).map(([key, tone]) => [key, {
  tone,
  get label() { return t(`${prefix}.${key}`); },
}]));

const STATUS = labelled('admin.rc.status', { DRAFT: 'neutral', PUBLISHED: 'success', HIDDEN: 'warning', CLOSED: 'info' });
const APP_STATUS = labelled('admin.rc.appStatus', { PENDING: 'warning', APPROVED: 'success', REJECTED: 'danger', WITHDRAWN: 'neutral' });
const APP_TABS = ['PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN', ''];

const formatDateTime = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.toLocaleDateString(getLocale())} ${d.toLocaleTimeString(getLocale(), { hour: '2-digit', minute: '2-digit', hour12: false })}`;
};

/** "2026-12-20T23:59:00" -> "2026-12-20T23:59" cho ô datetime-local */
const toInputDateTime = (value) => (value ? String(value).slice(0, 16) : '');

const initialOf = (user) => (user.fullName || user.username || user.email || 'U').trim().slice(0, 1).toUpperCase();

function Identity({ user }) {
  return (
    <div className="adm-mod-identity">
      {user.avatar ? <img className="adm-mod-avatar" src={user.avatar} alt="" /> : <span className="adm-mod-avatar">{initialOf(user)}</span>}
      <div>
        <strong>{user.fullName || user.username || t('admin.common.userId', { id: user.id })}</strong>
        <small>{user.username ? `@${user.username}` : '—'} · {user.email}</small>
      </div>
    </div>
  );
}

function StatusBadge({ item }) {
  const expired = item.status === 'PUBLISHED' && !item.accepting;
  const info = expired ? { label: t('admin.rc.status.expired'), tone: 'warning' } : STATUS[item.status] || STATUS.DRAFT;
  return <span className={`portal-status ${info.tone}`}>{info.label}</span>;
}

// ---------------------------------------------------------------------------
// Tạo / sửa bài tuyển
// ---------------------------------------------------------------------------

const EMPTY_FORM = { title: '', summary: '', content: '', coverImageUrl: '', slots: '', deadline: '' };

function EditorModal({ editing, onClose, onSaved }) {
  const isNew = !editing?.id;
  const [form, setForm] = useState(() => (isNew ? EMPTY_FORM : {
    title: editing.title || '',
    summary: editing.summary || '',
    content: editing.content || '',
    coverImageUrl: editing.coverImageUrl || '',
    slots: editing.slots ?? '',
    deadline: toInputDateTime(editing.deadline),
  }));
  const [busy, setBusy] = useState('');       // '' | 'draft' | 'publish' | 'save'
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const uploadCover = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { setError(t('admin.rc.coverNotImage')); return; }
    setUploading(true); setError('');
    try {
      const url = await adminApi.uploadImage(file);
      if (!/^https:\/\//i.test(url)) throw new Error('URL ảnh không hợp lệ.');
      setForm((f) => ({ ...f, coverImageUrl: url }));
    } catch (err) {
      setError(getApiError(err, t('admin.rc.coverFailed')));
    } finally {
      setUploading(false);
    }
  };

  const submit = async (mode) => {
    if (busy) return;
    if (!form.title.trim()) { setError(t('admin.rc.needTitle')); return; }
    if (!form.content.trim()) { setError(t('admin.rc.needContent')); return; }
    if (mode === 'publish' && !(await confirmDialog({
      title: t('admin.rc.publishTitle'),
      message: t('admin.rc.publishText'),
      icon: 'send', confirmText: t('admin.rc.publish'),
    }))) return;

    const body = {
      title: form.title.trim(),
      summary: form.summary.trim() || null,
      content: form.content.trim(),
      coverImageUrl: form.coverImageUrl || null,
      slots: form.slots === '' ? null : Number(form.slots),
      deadline: form.deadline || null,
      publish: mode === 'publish',
    };
    setBusy(mode); setError('');
    try {
      const saved = isNew ? await adminApi.createRecruitment(body) : await adminApi.updateRecruitment(editing.id, body);
      onSaved(saved, mode);
    } catch (err) {
      setError(getApiError(err, t('admin.rc.saveFailed')));
    } finally {
      setBusy('');
    }
  };

  const footer = isNew ? (
    <>
      <button type="button" className="portal-secondary-button" onClick={onClose} disabled={Boolean(busy)}>{t('admin.common.cancel')}</button>
      <button type="button" className="portal-secondary-button" onClick={() => submit('draft')} disabled={Boolean(busy) || uploading}>
        {busy === 'draft' ? <LoaderCircle className="portal-spin" size={16} /> : <Pencil size={16} />} {t('admin.rc.saveDraft')}
      </button>
      <button type="button" className="portal-primary-button" onClick={() => submit('publish')} disabled={Boolean(busy) || uploading}>
        {busy === 'publish' ? <LoaderCircle className="portal-spin" size={16} /> : <Send size={16} />} {t('admin.rc.publishNotify')}
      </button>
    </>
  ) : (
    <>
      <button type="button" className="portal-secondary-button" onClick={onClose} disabled={Boolean(busy)}>{t('admin.common.cancel')}</button>
      <button type="button" className="portal-primary-button" onClick={() => submit('save')} disabled={Boolean(busy) || uploading}>
        {busy === 'save' ? <LoaderCircle className="portal-spin" size={16} /> : <Check size={16} />} {t('admin.rc.saveChanges')}
      </button>
    </>
  );

  return (
    <Modal
      open
      onClose={onClose}
      busy={Boolean(busy)}
      width={760}
      title={isNew ? t('admin.rc.createTitle') : t('admin.rc.editTitle')}
      description={t('admin.rc.plainText')}
      footer={footer}
    >
      {error && <div className="portal-alert error" role="alert">{error}</div>}
      <div className="portal-form-grid">
        <label className="portal-field full">
          <span>{t('admin.rc.title')}</span>
          <input value={form.title} onChange={set('title')} maxLength={MAX_TITLE} placeholder={t('admin.rc.titlePh')} />
        </label>
        <label className="portal-field full">
          <span>{t('admin.rc.summary')}</span>
          <input value={form.summary} onChange={set('summary')} maxLength={MAX_SUMMARY} placeholder={t('admin.rc.summaryPh')} />
        </label>
        <label className="portal-field full">
          <span>{t('admin.rc.content')}</span>
          <textarea
            value={form.content}
            onChange={set('content')}
            maxLength={MAX_CONTENT}
            rows={9}
            placeholder={t('admin.rc.contentPh')}
          />
          <small className="adm-rc-counter">{form.content.length.toLocaleString(getLocale())}/{MAX_CONTENT.toLocaleString(getLocale())}</small>
        </label>
        <label className="portal-field">
          <span>{t('admin.rc.slots')}</span>
          <input type="number" min={1} max={1000} value={form.slots} onChange={set('slots')} />
        </label>
        <label className="portal-field">
          <span>{t('admin.rc.deadline')}</span>
          <input type="datetime-local" value={form.deadline} onChange={set('deadline')} />
        </label>
        <div className="portal-field full">
          <span>{t('admin.rc.cover')}</span>
          <div className="adm-rc-cover">
            {form.coverImageUrl && <img src={form.coverImageUrl} alt={t('admin.rc.cover')} />}
            <label className="portal-secondary-button" style={{ cursor: uploading ? 'wait' : 'pointer' }}>
              {uploading ? <LoaderCircle className="portal-spin" size={16} /> : <ImagePlus size={16} />}
              {form.coverImageUrl ? t('admin.rc.changeImage') : t('admin.rc.uploadImage')}
              <input type="file" accept="image/*" hidden onChange={uploadCover} disabled={uploading} />
            </label>
            {form.coverImageUrl && (
              <button type="button" className="portal-ghost-button" onClick={() => setForm((f) => ({ ...f, coverImageUrl: '' }))}>
                <X size={16} /> {t('admin.rc.removeImage')}
              </button>
            )}
          </div>
        </div>
      </div>
      {isNew && (
        <p className="portal-form-hint">
          {t('admin.rc.notifyHint')}
        </p>
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Đơn ứng tuyển của một bài tuyển
// ---------------------------------------------------------------------------

function ApplicationCard({ app, onReviewed }) {
  const [mode, setMode] = useState('');   // '' | 'approve' | 'reject'
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const status = APP_STATUS[app.status] || APP_STATUS.PENDING;
  const pending = app.status === 'PENDING';

  const submit = async () => {
    if (busy) return;
    if (mode === 'reject' && !note.trim()) { setError(t('admin.rc.needReason')); return; }
    setBusy(true); setError('');
    try {
      const updated = mode === 'approve'
        ? await adminApi.approveModeratorApplication(app.id, note.trim())
        : await adminApi.rejectModeratorApplication(app.id, note.trim());
      setMode(''); setNote('');
      onReviewed(updated, mode);
    } catch (err) {
      setError(getApiError(err, mode === 'approve' ? t('admin.rc.approveFailed') : t('admin.rc.rejectFailed')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="adm-rc-app">
      <div className="adm-rc-app-head">
        <Identity user={app.applicant} />
        <span className={`portal-status ${status.tone}`}>{status.label}</span>
      </div>
      <div className="adm-rc-app-meta">
        <span>{t('admin.rc.submittedAt', { date: formatDateTime(app.submittedAt) })}</span>
        {app.weeklyHours && <span>{t('admin.rc.weeklyHours', { n: app.weeklyHours })}</span>}
        {app.contactPhone && <span>{t('admin.rc.phone', { phone: app.contactPhone })}</span>}
        <span>{t('admin.rc.joinedSince', { date: formatDateTime(app.applicant.joinedAt) })}</span>
        {app.applicant.role !== 'ROLE_TRAVELLER' && <span className="adm-rc-pending">{t('admin.rc.currentRole', { role: roleLabel(app.applicant.role) })}</span>}
      </div>
      <h4>{t('admin.rc.motivation')}</h4>
      <p>{app.motivation}</p>
      {app.experience && (<><h4>{t('admin.rc.experience')}</h4><p>{app.experience}</p></>)}
      {app.adminNote && !pending && (
        <div className="adm-rc-app-note">
          {app.status === 'REJECTED' ? t('admin.rc.rejectReason') : t('admin.rc.note')}: {app.adminNote}
          {app.reviewedByName && ` · ${app.reviewedByName}`}{app.reviewedAt && ` · ${formatDateTime(app.reviewedAt)}`}
        </div>
      )}

      {pending && (
        <div className="adm-rc-review">
          {mode && (
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={1000}
              placeholder={mode === 'reject' ? t('admin.rc.rejectPh') : t('admin.rc.notePh')}
              autoFocus
            />
          )}
          {error && <div className="portal-alert error" role="alert">{error}</div>}
          <div className="adm-rc-review-actions">
            {mode ? (
              <>
                <button type="button" className="portal-secondary-button" onClick={() => { setMode(''); setNote(''); setError(''); }} disabled={busy}>{t('admin.common.cancel')}</button>
                <button type="button" className={mode === 'approve' ? 'portal-primary-button' : 'portal-primary-button adm-mod-danger'} onClick={submit} disabled={busy}>
                  {busy ? <LoaderCircle className="portal-spin" size={16} /> : mode === 'approve' ? <UserCheck size={16} /> : <X size={16} />}
                  {mode === 'approve' ? t('admin.rc.confirmApprove') : t('admin.rc.confirmReject')}
                </button>
              </>
            ) : (
              <>
                <button type="button" className="portal-small-button danger adm-mod-wide" onClick={() => setMode('reject')}>
                  <X size={15} /> {t('admin.rc.reject')}
                </button>
                <button type="button" className="portal-small-button accent adm-mod-wide" onClick={() => setMode('approve')}>
                  <UserCheck size={15} /> {t('admin.rc.approve')}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </article>
  );
}

function ApplicationsModal({ recruitment, onClose, onChanged }) {
  const [tab, setTab] = useState(recruitment.pendingCount > 0 ? 'PENDING' : '');
  const apps = useAsyncData(() => adminApi.getRecruitmentApplications(recruitment.id, tab), `apps|${recruitment.id}|${tab}`);
  const [notice, setNotice] = useState('');
  const rows = apps.data || [];

  const handleReviewed = (updated, mode) => {
    const name = updated.applicant.fullName || updated.applicant.username || updated.applicant.email;
    setNotice(mode === 'approve'
      ? t('admin.rc.approved', { name })
      : t('admin.rc.rejected', { name }));
    apps.reload();
    onChanged();
    refreshPortalCounts();
  };

  return (
    <Modal
      open
      onClose={onClose}
      width={820}
      title={t('admin.rc.appsTitle', { title: recruitment.title })}
      description={recruitment.slots
        ? t('admin.rc.acceptedOf', { count: recruitment.approvedCount, slots: recruitment.slots })
        : t('admin.rc.accepted', { count: recruitment.approvedCount })}
    >
      <div className="adm-rc-tabs" role="group" aria-label={t('admin.rc.filterLabel')}>
        {APP_TABS.map((value) => (
          <button key={value || 'all'} type="button" className="adm-rc-tab" aria-pressed={tab === value} onClick={() => setTab(value)}>
            {t(`admin.rc.appStatus.${value || 'all'}`)}
          </button>
        ))}
      </div>
      {notice && <div className="portal-alert success" role="status"><Check size={16} />{notice}</div>}
      {apps.loading && !apps.data ? (
        <div className="portal-empty"><LoaderCircle className="portal-spin" size={22} />{t('admin.rc.loadingApps')}</div>
      ) : apps.error && !apps.data ? (
        <div className="portal-empty"><strong>{t('admin.rc.appsFailed')}</strong><span>{apps.error}</span>
          <button type="button" className="portal-secondary-button" onClick={apps.reload}>{t('admin.common.retry')}</button>
        </div>
      ) : rows.length === 0 ? (
        <div className="portal-empty"><div className="portal-empty-icon"><Inbox size={22} /></div><strong>{t('admin.rc.noApps')}</strong></div>
      ) : (
        <div className="adm-rc-apps">
          {rows.map((app) => <ApplicationCard key={`${app.id}-${app.status}`} app={app} onReviewed={handleReviewed} />)}
        </div>
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Trang
// ---------------------------------------------------------------------------

export default function AdminRecruitments() {
  const list = useAsyncData(() => adminApi.getRecruitments(), 'recruitments');
  const [editing, setEditing] = useState(null);         // null | {} (tạo mới) | bài đang sửa
  const [viewing, setViewing] = useState(null);         // bài đang xem đơn
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const rows = list.data || [];

  const replaceRow = (updated) => {
    list.setData((list.data || []).some((r) => r.id === updated.id)
      ? (list.data || []).map((r) => (r.id === updated.id ? updated : r))
      : [updated, ...(list.data || [])]);
  };

  const act = async (item, action) => {
    if (busyId) return;
    const question = {
      publish: item.publishedAt
        ? { title: t('admin.rc.showAgainTitle'), message: t('admin.rc.showAgainText'), icon: 'refresh', confirmText: t('admin.rc.showAgain') }
        : { title: t('admin.rc.publishTitle'), message: t('admin.rc.publishText'), icon: 'send', confirmText: t('admin.rc.publish') },
      hide: {
        title: t('admin.rc.hideTitle'), message: t('admin.rc.hideText'),
        tone: 'warning', icon: 'hide', confirmText: t('admin.rc.hide'),
      },
      close: {
        title: t('admin.rc.closeTitle'), message: t('admin.rc.closeText'),
        tone: 'warning', icon: 'lock', confirmText: t('admin.rc.close'),
      },
      delete: { title: t('admin.rc.deleteTitle'), message: t('admin.rc.deleteText'), tone: 'danger', icon: 'trash', confirmText: t('admin.rc.delete') },
    }[action];
    if (question && !(await confirmDialog(question))) return;

    setBusyId(item.id); setError(''); setNotice('');
    try {
      if (action === 'delete') {
        await adminApi.deleteRecruitment(item.id);
        list.setData((list.data || []).filter((r) => r.id !== item.id));
        setNotice(t('admin.rc.deleted'));
      } else if (action === 'feature' || action === 'unfeature') {
        replaceRow(await adminApi.setRecruitmentFeatured(item.id, action === 'feature'));
        setNotice(action === 'feature'
          ? t('admin.rc.featuredOn')
          : t('admin.rc.featuredOff'));
      } else {
        const status = { publish: 'PUBLISHED', hide: 'HIDDEN', close: 'CLOSED' }[action];
        const updated = await adminApi.setRecruitmentStatus(item.id, status);
        replaceRow(updated);
        setNotice({
          publish: item.publishedAt ? t('admin.rc.shownAgain') : t('admin.rc.published'),
          hide: t('admin.rc.hidden'),
          close: t('admin.rc.closed'),
        }[action]);
      }
    } catch (err) {
      setError(getApiError(err, t('admin.rc.actionFailed')));
    } finally {
      setBusyId(null);
    }
  };

  const handleSaved = (saved, mode) => {
    replaceRow(saved);
    setEditing(null);
    setNotice(mode === 'publish'
      ? t('admin.rc.published')
      : mode === 'draft' ? t('admin.rc.draftSaved') : t('admin.rc.changesSaved'));
  };

  return (
    <div className="portal-page">
      <div className="portal-page-heading">
        <div>
          <div className="portal-eyebrow">{t('admin.common.eyebrowAccess')}</div>
          <h1>{t('admin.rc.pageTitle')}</h1>
          <p>{t('admin.rc.pageText')}</p>
        </div>
        <div className="adm-rc-actions">
          <button type="button" className="portal-secondary-button" onClick={list.reload} disabled={list.loading}>
            <RefreshCw size={16} /> {t('admin.common.refresh')}
          </button>
          <button type="button" className="portal-primary-button" onClick={() => setEditing({})}>
            <Plus size={16} /> {t('admin.rc.create')}
          </button>
        </div>
      </div>

      {error && <div className="portal-alert error" role="alert">{error}</div>}
      {notice && <div className="portal-alert success" role="status"><Check size={16} />{notice}</div>}

      <section className="portal-panel portal-table-panel">
        <div className="portal-table-heading">
          <div>
            <h2>{t('admin.rc.posts')}</h2>
            <p>{list.data ? t('admin.rc.postCount', { count: rows.length }) : t('admin.rc.loading')}</p>
          </div>
        </div>
        {list.loading && !list.data ? (
          <div className="portal-empty"><LoaderCircle className="portal-spin" size={24} />{t('admin.common.loadingList')}</div>
        ) : list.error && !list.data ? (
          <div className="portal-empty"><strong>{t('admin.common.listFailed')}</strong><span>{list.error}</span>
            <button type="button" className="portal-secondary-button" onClick={list.reload}>{t('admin.common.retry')}</button>
          </div>
        ) : rows.length === 0 ? (
          <div className="portal-empty">
            <div className="portal-empty-icon"><Megaphone size={24} /></div>
            <strong>{t('admin.rc.none')}</strong>
            <span>{t('admin.rc.noneText')}</span>
          </div>
        ) : (
          <div className="portal-table-wrap">
            <table className="portal-table">
              <thead><tr><th>{t('admin.rc.colPost')}</th><th>{t('admin.rc.colDeadline')}</th><th>{t('admin.rc.colApps')}</th><th>{t('admin.common.actions')}</th></tr></thead>
              <tbody>
                {rows.map((item) => {
                  const busy = busyId === item.id;
                  return (
                    <tr key={item.id}>
                      <td>
                        <div className="adm-rc-title">
                          {item.coverImageUrl ? <img className="adm-rc-thumb" src={item.coverImageUrl} alt="" /> : <span className="adm-rc-thumb" />}
                          <div>
                            <strong>{item.title}</strong>
                            {item.summary && <small>{item.summary}</small>}
                            <div className="adm-rc-badges">
                              <StatusBadge item={item} />
                              {item.featured && <span className="adm-rc-featured"><Star size={11} /> {t('admin.rc.featured')}</span>}
                            </div>
                            <small>{item.publishedAt ? t('admin.rc.firstPublished', { date: formatDateTime(item.publishedAt) }) : t('admin.rc.created', { date: formatDateTime(item.createdAt) })}{item.createdByName ? ` · ${item.createdByName}` : ''}</small>
                          </div>
                        </div>
                      </td>
                      <td>{item.deadline ? formatDateTime(item.deadline) : t('admin.rc.noDeadline')}</td>
                      <td>
                        <div className="adm-rc-count">
                          <span>{t('admin.rc.acceptedShort')} <b>{item.approvedCount}{item.slots ? `/${item.slots}` : ''}</b></span>
                          {item.pendingCount > 0 && <span className="adm-rc-pending">{t('admin.rc.pendingCount', { count: item.pendingCount })}</span>}
                          <small>{t('admin.rc.totalCount', { count: item.totalCount })}</small>
                        </div>
                      </td>
                      <td>
                        <div className="adm-rc-actions">
                          {item.status !== 'DRAFT' && (
                            <button type="button" className="portal-small-button adm-mod-wide" onClick={() => setViewing(item)}>
                              <Inbox size={15} /> {t('admin.rc.apps')}{item.pendingCount > 0 ? ` (${item.pendingCount})` : ''}
                            </button>
                          )}
                          <button type="button" className="portal-small-button adm-mod-wide" onClick={() => setEditing(item)} disabled={busy}>
                            <Pencil size={15} /> {t('admin.rc.edit')}
                          </button>
                          {item.status !== 'PUBLISHED' && (
                            <button type="button" className="portal-small-button accent adm-mod-wide" onClick={() => act(item, 'publish')} disabled={busy}>
                              {item.status === 'DRAFT' ? <><Send size={15} /> {t('admin.rc.post')}</> : <><Eye size={15} /> {item.status === 'CLOSED' ? t('admin.rc.reopen') : t('admin.rc.showShort')}</>}
                            </button>
                          )}
                          {item.status === 'PUBLISHED' && (
                            <button type="button" className="portal-small-button adm-mod-wide" onClick={() => act(item, item.featured ? 'unfeature' : 'feature')} disabled={busy}>
                              {item.featured ? <><StarOff size={15} /> {t('admin.rc.unfeature')}</> : <><Star size={15} /> {t('admin.rc.featured')}</>}
                            </button>
                          )}
                          {item.status === 'PUBLISHED' && (
                            <button type="button" className="portal-small-button adm-mod-wide" onClick={() => act(item, 'hide')} disabled={busy}>
                              <EyeOff size={15} /> {t('admin.rc.hide')}
                            </button>
                          )}
                          {(item.status === 'PUBLISHED' || item.status === 'HIDDEN') && (
                            <button type="button" className="portal-small-button adm-mod-wide" onClick={() => act(item, 'close')} disabled={busy}>
                              <Lock size={15} /> {t('admin.rc.close')}
                            </button>
                          )}
                          {item.status === 'DRAFT' && (
                            <button type="button" className="portal-small-button danger adm-mod-wide" onClick={() => act(item, 'delete')} disabled={busy}>
                              <Trash2 size={15} /> {t('admin.rc.delete')}
                            </button>
                          )}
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

      {editing && <EditorModal editing={editing} onClose={() => setEditing(null)} onSaved={handleSaved} />}
      {viewing && (
        <ApplicationsModal
          recruitment={rows.find((r) => r.id === viewing.id) || viewing}
          onClose={() => setViewing(null)}
          onChanged={list.reload}
        />
      )}
    </div>
  );
}
