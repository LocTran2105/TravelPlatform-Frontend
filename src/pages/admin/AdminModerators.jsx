import { useEffect, useState } from 'react';
import { Check, LoaderCircle, RefreshCw, Search, ShieldAlert, UserMinus, UserPlus, X } from 'lucide-react';
import { adminApi } from '../../api/adminApi';
import { getApiError } from '../../api/axiosClient';
import useAsyncData from '../../utils/useAsyncData';
import '../../styles/admin-moderators.css';
import { t } from '../../i18n';

const MIN_KEYWORD = 2;
const DEBOUNCE_MS = 300;

const initialOf = (user) => (user.fullName || user.username || user.email || 'U').trim().slice(0, 1).toUpperCase();
const formatDate = (value) => (value ? new Date(value).toLocaleDateString('vi-VN') : '—');

function Avatar({ user }) {
  return user.avatar
    ? <img className="adm-mod-avatar" src={user.avatar} alt="" />
    : <span className="adm-mod-avatar">{initialOf(user)}</span>;
}

function Identity({ user }) {
  return (
    <div className="adm-mod-identity">
      <Avatar user={user} />
      <div>
        <strong>{user.fullName || user.username || t('admin.common.userId', { id: user.id })}</strong>
        <small>{user.username ? `@${user.username}` : '—'} · {user.email}</small>
      </div>
    </div>
  );
}

function ConfirmDialog({ action, busy, onCancel, onConfirm }) {
  const { type, user } = action;
  const isGrant = type === 'grant';
  const name = user.fullName || user.username || user.email;

  useEffect(() => {
    const onKeyDown = (event) => { if (event.key === 'Escape' && !busy) onCancel(); };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [busy, onCancel]);

  return (
    <div className="portal-modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onCancel(); }}>
      <div className="portal-modal adm-mod-dialog" role="dialog" aria-modal="true" aria-labelledby="adm-mod-dialog-title">
        <div className="portal-modal-header">
          <div>
            <div className="portal-eyebrow">{isGrant ? t('admin.mods.grantEyebrow') : t('admin.mods.revokeEyebrow')}</div>
            <h2 id="adm-mod-dialog-title">{isGrant ? t('admin.mods.grantTitle', { name }) : t('admin.mods.revokeTitle', { name })}</h2>
          </div>
        </div>
        <Identity user={user} />
        <p className="adm-mod-dialog-text">
          {isGrant
            ? t('admin.mods.grantText')
            : t('admin.mods.revokeText')}
        </p>
        <div className="portal-modal-actions">
          <button type="button" className="portal-secondary-button" onClick={onCancel} disabled={busy}>{t('admin.common.cancel')}</button>
          <button type="button" className={isGrant ? 'portal-primary-button' : 'portal-primary-button adm-mod-danger'} onClick={onConfirm} disabled={busy}>
            {busy ? <LoaderCircle className="portal-spin" size={16} /> : isGrant ? <UserPlus size={16} /> : <UserMinus size={16} />}
            {isGrant ? t('admin.mods.grant') : t('admin.mods.revoke')}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AdminModerators() {
  const [query, setQuery] = useState('');
  const [keyword, setKeyword] = useState('');
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Chỉ gọi API tìm kiếm sau khi người dùng ngừng gõ một lúc.
  useEffect(() => {
    const timer = setTimeout(() => setKeyword(query.trim()), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query]);

  const moderators = useAsyncData(() => adminApi.getModerators(), 'moderators');
  const candidates = useAsyncData(
    () => (keyword.length >= MIN_KEYWORD ? adminApi.searchModeratorCandidates(keyword) : []),
    `candidates|${keyword}`
  );

  const typed = query.trim();
  const searching = typed.length >= MIN_KEYWORD && (typed !== keyword || candidates.loading);
  const tooShort = typed.length < MIN_KEYWORD;
  const candidateRows = tooShort || typed !== keyword ? [] : candidates.data || [];
  const moderatorRows = moderators.data || [];

  const refresh = () => { moderators.reload(); candidates.reload(); };

  const runAction = async () => {
    if (!confirm || busy) return;
    const { type, user } = confirm;
    const name = user.fullName || user.username || user.email;
    setBusy(true); setError(''); setNotice('');
    try {
      if (type === 'grant') await adminApi.grantModerator(user.id);
      else await adminApi.revokeModerator(user.id);
      setNotice(type === 'grant'
        ? t('admin.mods.granted', { name })
        : t('admin.mods.revoked', { name }));
      setConfirm(null);
      refresh();
    } catch (err) {
      setError(getApiError(err, type === 'grant' ? t('admin.mods.grantFailed') : t('admin.mods.revokeFailed')));
      setConfirm(null);
      refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="portal-page">
      <div className="portal-page-heading">
        <div>
          <div className="portal-eyebrow">{t('admin.common.eyebrowAccess')}</div>
          <h1>{t('admin.mods.title')}</h1>
          <p>{t('admin.mods.subtitle')}</p>
        </div>
        <button type="button" className="portal-secondary-button" onClick={refresh} disabled={moderators.loading}>
          <RefreshCw size={16} /> {t('admin.common.refresh')}
        </button>
      </div>

      {error && <div className="portal-alert error" role="alert">{error}</div>}
      {notice && <div className="portal-alert success" role="status"><Check size={16} />{notice}</div>}

      <section className="portal-panel">
        <h3>{t('admin.mods.grantSection')}</h3>
        <label className="portal-search adm-mod-search">
          <Search size={17} />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('admin.mods.searchPh')}
            aria-label={t('admin.mods.searchLabel')}
            maxLength={50}
          />
        </label>

        <div className="adm-mod-results" aria-live="polite">
          {tooShort ? (
            <p className="adm-mod-hint">{t('admin.mods.minKeyword', { n: MIN_KEYWORD })}</p>
          ) : searching ? (
            <p className="adm-mod-hint"><LoaderCircle className="portal-spin" size={15} /> {t('admin.mods.searching')}</p>
          ) : candidates.error ? (
            <p className="adm-mod-hint adm-mod-hint-error">{candidates.error}</p>
          ) : candidateRows.length === 0 ? (
            <p className="adm-mod-hint">{t('admin.mods.noMatch')}</p>
          ) : (
            <ul className="adm-mod-list">
              {candidateRows.map((user) => (
                <li key={user.id}>
                  <Identity user={user} />
                  <button type="button" className="portal-small-button accent adm-mod-wide" onClick={() => setConfirm({ type: 'grant', user })}>
                    <UserPlus size={15} /> {t('admin.mods.grant')}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="portal-panel portal-table-panel">
        <div className="portal-table-heading">
          <div>
            <h2>{t('admin.mods.current')}</h2>
            <p>{moderators.data ? t('admin.mods.count', { count: moderatorRows.length }) : t('admin.mods.loadingList')}</p>
          </div>
        </div>
        {moderators.loading && !moderators.data ? (
          <div className="portal-empty"><LoaderCircle className="portal-spin" size={24} />{t('admin.common.loadingList')}</div>
        ) : moderators.error && !moderators.data ? (
          <div className="portal-empty"><strong>{t('admin.common.listFailed')}</strong><span>{moderators.error}</span>
            <button type="button" className="portal-secondary-button" onClick={moderators.reload}>{t('admin.common.retry')}</button>
          </div>
        ) : moderatorRows.length === 0 ? (
          <div className="portal-empty">
            <div className="portal-empty-icon"><ShieldAlert size={26} /></div>
            <strong>{t('admin.mods.none')}</strong>
            <span>{t('admin.mods.noneText')}</span>
          </div>
        ) : (
          <div className="portal-table-wrap">
            <table className="portal-table">
              <thead><tr><th>{t('admin.mods.colUser')}</th><th>{t('admin.common.status')}</th><th>{t('admin.mods.colCreated')}</th><th>{t('admin.common.actions')}</th></tr></thead>
              <tbody>
                {moderatorRows.map((user) => {
                  const active = String(user.status || '').toUpperCase() === 'ACTIVE';
                  return (
                    <tr key={user.id}>
                      <td><Identity user={user} /></td>
                      <td>
                        <span className={`portal-status ${active ? 'success' : 'danger'}`}>{active ? t('admin.common.active') : t('admin.common.locked')}</span>
                        {!active && <small>{t('admin.mods.lockedHint')}</small>}
                      </td>
                      <td>{formatDate(user.createdAt)}</td>
                      <td>
                        <button type="button" className="portal-small-button danger adm-mod-wide" onClick={() => setConfirm({ type: 'revoke', user })} title={t('admin.mods.revokeHint')}>
                          <X size={15} /> {t('admin.mods.revokeShort')}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {confirm && <ConfirmDialog action={confirm} busy={busy} onCancel={() => !busy && setConfirm(null)} onConfirm={runAction} />}
    </div>
  );
}
