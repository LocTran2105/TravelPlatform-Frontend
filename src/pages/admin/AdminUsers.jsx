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
import '../../styles/admin-moderators.css';
import '../../styles/admin-users.css';

const PAGE_SIZE = 20;

const ROLE_LABELS = {
  ROLE_TRAVELLER: 'Người dùng',
  ROLE_PARTNER: 'Đối tác',
  ROLE_MODERATOR: 'Kiểm duyệt viên',
  ROLE_ADMIN: 'Quản trị viên',
};
const APPLICATION_LABELS = {
  PENDING: ['Chờ duyệt', 'warning'],
  APPROVED: ['Đã duyệt', 'success'],
  VERIFIED: ['Đã xác minh', 'success'],
  REJECTED: ['Bị từ chối', 'danger'],
  SUSPENDED: ['Tạm ngưng', 'danger'],
  WITHDRAWN: ['Đã rút đơn', 'neutral'],
};

const readCurrentUser = () => { try { return JSON.parse(localStorage.getItem('user') || '{}'); } catch { return {}; } };
const formatDate = (value) => (value ? new Date(value).toLocaleDateString('vi-VN') : '—');
const formatDateTime = (value) => (value ? new Date(value).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : '—');
const nameOf = (user) => user.fullName || user.username || user.email;
const initialOf = (user) => (nameOf(user) || 'U').trim().slice(0, 1).toUpperCase();
const isLocked = (user) => String(user.status || '').toUpperCase() !== 'ACTIVE';

function Identity({ user }) {
  return (
    <div className="adm-mod-identity">
      {user.avatar ? <img className="adm-mod-avatar" src={user.avatar} alt="" /> : <span className="adm-mod-avatar">{initialOf(user)}</span>}
      <div>
        <strong>
          {user.fullName || user.username || `Người dùng #${user.id}`}
          {user.demo && <span className="adm-user-demo" title="Tài khoản demo (email @example.com): không cần xác minh OTP"><FlaskConical size={11} /> Demo</span>}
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
        ? <span className="portal-status danger">Bị khóa</span>
        : <span className="portal-status success">Hoạt động</span>}
      {!user.emailVerified && <span className="portal-status warning">Chưa xác minh email</span>}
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
      return status === 'LOCKED' ? `Khóa tài khoản${reason ? ` – ${reason}` : ''}` : 'Mở khóa tài khoản';
    }
    case 'ADMIN_VERIFY_USER_EMAIL': return 'Xác minh email thủ công';
    case 'ADMIN_GRANT_MODERATOR': return 'Cấp quyền kiểm duyệt viên';
    case 'ADMIN_REVOKE_MODERATOR': return 'Thu hồi quyền kiểm duyệt viên';
    default: return item.action;
  }
}

function ApplicationRow({ label, app }) {
  if (!app) return <div className="adm-user-app"><span>{label}</span><em>Chưa nộp đơn</em></div>;
  const [text, tone] = APPLICATION_LABELS[app.status] || [app.status, 'neutral'];
  return (
    <div className="adm-user-app">
      <span>{label}</span>
      <div><strong>{app.title || '—'}</strong><small>Nộp {formatDate(app.submittedAt)}</small></div>
      <span className={`portal-status ${tone}`}>{text}</span>
    </div>
  );
}

function UserDetail({ detail, busy, canManage, onLock, onUnlock, onVerify }) {
  const { user, activity, lockedByName } = detail;
  const stats = [
    ['Chuyến đi đã tạo', activity.tripsOwned],
    ['Chuyến đi tham gia', activity.tripsJoined],
    ['Bài viết', activity.posts],
    ['Bình luận', activity.comments],
    ['Đánh giá địa điểm', activity.reviews],
    ['Báo cáo đã gửi', activity.reportsFiled],
    ['Bị báo cáo (chờ xử lý)', activity.pendingReportsAgainst, activity.pendingReportsAgainst > 0 ? 'warn' : ''],
    ['Nội dung đã bị ẩn', activity.contentHidden, activity.contentHidden > 0 ? 'danger' : ''],
  ];
  return (
    <div className="adm-user-detail">
      <div className="adm-user-detail-head">
        <Identity user={user} />
        <StatusChips user={user} />
      </div>
      <dl className="adm-user-facts">
        <div><dt>Vai trò</dt><dd>{ROLE_LABELS[user.role] || user.role}</dd></div>
        <div><dt>Số điện thoại</dt><dd>{user.phoneNumber || '—'}</dd></div>
        <div><dt>Tham gia</dt><dd>{formatDate(user.createdAt)}</dd></div>
      </dl>

      {isLocked(user) && (
        <div className="portal-alert error adm-user-lock-note">
          <Lock size={16} />
          <div>
            <strong>Đang bị khóa{user.lockedAt ? ` từ ${formatDateTime(user.lockedAt)}` : ''}{lockedByName ? ` bởi ${lockedByName}` : ''}</strong>
            <span>Lý do: {user.lockedReason || 'không ghi lý do'}</span>
          </div>
        </div>
      )}

      <h4 className="adm-user-section">Hoạt động</h4>
      <div className="adm-user-stats">
        {stats.map(([label, value, tone]) => (
          <div key={label} className={`adm-user-stat ${tone || ''}`}><strong>{value}</strong><span>{label}</span></div>
        ))}
      </div>

      <h4 className="adm-user-section">Đơn đã nộp</h4>
      <ApplicationRow label="Đối tác" app={detail.partnerApplication} />
      <ApplicationRow label="Kiểm duyệt viên" app={detail.moderatorApplication} />

      <h4 className="adm-user-section">Lịch sử quản trị</h4>
      {detail.history.length === 0 ? (
        <p className="adm-mod-hint">Chưa có thao tác nào của quản trị viên trên tài khoản này.</p>
      ) : (
        <ol className="adm-user-history">
          {detail.history.map((item, index) => (
            <li key={`${item.createdAt}-${index}`}>
              <span>{describeHistory(item)}</span>
              <small>{item.actorName || 'Quản trị viên'} · {formatDateTime(item.createdAt)}</small>
            </li>
          ))}
        </ol>
      )}

      <div className="portal-modal-actions adm-user-actions">
        {user.username && (
          <Link className="portal-secondary-button" to={`/profile/${user.username}`} target="_blank" rel="noopener noreferrer">
            <ExternalLink size={16} /> Hồ sơ công khai
          </Link>
        )}
        {!user.emailVerified && (
          <button type="button" className="portal-secondary-button" disabled={busy} onClick={onVerify}>
            <BadgeCheck size={16} /> Xác minh email
          </button>
        )}
        {canManage && (isLocked(user) ? (
          <button type="button" className="portal-primary-button" disabled={busy} onClick={onUnlock}>
            <LockOpen size={16} /> Mở khóa
          </button>
        ) : (
          <button type="button" className="portal-primary-button adm-mod-danger" disabled={busy} onClick={onLock}>
            <Lock size={16} /> Khóa tài khoản
          </button>
        ))}
      </div>
      {!canManage && <p className="adm-mod-hint">Không khóa được tài khoản quản trị viên (kể cả chính bạn).</p>}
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
      title: `Khóa tài khoản ${nameOf(user)}?`,
      message: 'Người này bị đăng xuất ngay và không đăng nhập được cho tới khi được mở khóa. Lý do sẽ được gửi qua email và hiện khi họ đăng nhập.',
      label: 'Lý do khóa (ít nhất 5 ký tự)',
      placeholder: 'Ví dụ: Đăng nội dung quảng cáo lặp lại nhiều lần sau khi đã nhắc nhở',
      required: true,
      multiline: true,
      maxLength: 500,
      tone: 'danger',
      icon: 'lock',
      confirmText: 'Khóa tài khoản',
    });
    if (reason === null) return;
    await run(() => adminApi.lockUser(user.id, reason.trim()), `Đã khóa tài khoản ${nameOf(user)}.`, 'Không khóa được tài khoản.');
  };

  const unlock = async (user) => {
    const ok = await confirmDialog({
      title: `Mở khóa ${nameOf(user)}?`,
      message: 'Người dùng đăng nhập lại được ngay và nhận email thông báo.',
      tone: 'success', icon: 'approve', confirmText: 'Mở khóa',
    });
    if (!ok) return;
    await run(() => adminApi.unlockUser(user.id), `Đã mở khóa ${nameOf(user)}.`, 'Không mở khóa được tài khoản.');
  };

  const verify = async (user) => {
    const ok = await confirmDialog({
      title: `Xác minh email cho ${nameOf(user)}?`,
      message: `Chỉ làm khi đã chắc ${user.email} là của người này (vd. họ liên hệ vì không nhận được mã OTP).`,
      tone: 'primary', icon: 'approve', confirmText: 'Xác minh',
    });
    if (!ok) return;
    await run(() => adminApi.verifyUserEmail(user.id), `Đã xác minh email ${user.email}.`, 'Không xác minh được email.');
  };

  const canManage = (user) => user.role !== 'ROLE_ADMIN' && String(user.id) !== String(me.id);
  const s = summary.data;
  const tiles = [
    { label: 'Tất cả', value: s?.total, active: !filters.status && !filters.verified, onClick: () => quickFilter({}) },
    { label: 'Đang hoạt động', value: s?.active, active: filters.status === 'ACTIVE', onClick: () => quickFilter({ status: 'ACTIVE' }) },
    { label: 'Bị khóa', value: s?.locked, tone: 'danger', active: filters.status === 'LOCKED', onClick: () => quickFilter({ status: 'LOCKED' }) },
    { label: 'Chưa xác minh email', value: s?.unverified, tone: 'warn', active: filters.verified === 'false', onClick: () => quickFilter({ verified: 'false' }) },
  ];

  return (
    <div className="portal-page">
      <div className="portal-page-heading">
        <div>
          <div className="portal-eyebrow">TÀI KHOẢN</div>
          <h1>Người dùng</h1>
          <p>Tra cứu tài khoản, xem hoạt động trước khi xử lý, khóa / mở khóa kèm lý do và xác minh email giúp người không nhận được mã OTP.</p>
        </div>
        <button type="button" className="portal-secondary-button" onClick={refreshAll} disabled={list.loading}>
          <RefreshCw size={16} /> Làm mới
        </button>
      </div>

      {error && <div className="portal-alert error" role="alert">{error}</div>}
      {notice && <div className="portal-alert success" role="status"><Check size={16} />{notice}</div>}

      <div className="adm-user-tiles">
        {tiles.map((tile) => (
          <button key={tile.label} type="button" onClick={tile.onClick} aria-pressed={tile.active}
            className={`adm-user-tile ${tile.tone || ''} ${tile.active ? 'is-active' : ''}`}>
            <strong>{tile.value ?? '…'}</strong><span>{tile.label}</span>
          </button>
        ))}
      </div>

      <label className="portal-search adm-mod-search">
        <Search size={16} />
        <input type="search" value={keywordInput} onChange={(e) => setKeywordInput(e.target.value)}
          placeholder="Tìm theo họ tên, email, tên đăng nhập hoặc số điện thoại…" aria-label="Tìm người dùng" maxLength={100} />
      </label>

      <div className="portal-filter-row">
        <label htmlFor="adm-user-role">Vai trò</label>
        <select id="adm-user-role" value={filters.role} onChange={(e) => setFilter('role', e.target.value)}>
          <option value="">Tất cả</option>
          {Object.entries(ROLE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <label htmlFor="adm-user-status">Trạng thái</label>
        <select id="adm-user-status" value={filters.status} onChange={(e) => setFilter('status', e.target.value)}>
          <option value="">Tất cả</option><option value="ACTIVE">Hoạt động</option><option value="LOCKED">Bị khóa</option>
        </select>
        <label htmlFor="adm-user-verified">Email</label>
        <select id="adm-user-verified" value={filters.verified} onChange={(e) => setFilter('verified', e.target.value)}>
          <option value="">Tất cả</option><option value="true">Đã xác minh</option><option value="false">Chưa xác minh</option>
        </select>
        <span>{list.data?.totalElements ?? 0} tài khoản</span>
      </div>

      <section className="portal-panel portal-table-panel">
        {list.loading && !list.data ? (
          <SkeletonTable rows={6} columns={5} label="Đang tải người dùng" />
        ) : list.error && !list.data ? (
          <div className="portal-empty"><strong>Không tải được danh sách</strong><span>{list.error}</span>
            <button type="button" className="portal-secondary-button" onClick={list.reload}>Thử lại</button>
          </div>
        ) : rows.length === 0 ? (
          <div className="portal-empty">
            <div className="portal-empty-icon"><Users size={26} /></div>
            <strong>Không có tài khoản phù hợp</strong><span>Thử đổi bộ lọc hoặc từ khóa tìm kiếm.</span>
          </div>
        ) : (
          <div className="portal-table-wrap">
            <table className="portal-table">
              <thead><tr><th>Người dùng</th><th>Vai trò</th><th>Trạng thái</th><th>Tham gia</th><th>Thao tác</th></tr></thead>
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
                          <Eye size={15} /> Chi tiết
                        </button>
                        {canManage(user) && (isLocked(user) ? (
                          <button type="button" className="portal-small-button accent" disabled={busy} onClick={() => unlock(user)} title="Mở khóa"><LockOpen size={15} /></button>
                        ) : (
                          <button type="button" className="portal-small-button danger" disabled={busy} onClick={() => lock(user)} title="Khóa tài khoản"><Lock size={15} /></button>
                        ))}
                        {!user.emailVerified && (
                          <button type="button" className="portal-small-button" disabled={busy} onClick={() => verify(user)} title="Xác minh email thủ công"><MailWarning size={15} /></button>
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
            onClick={() => setFilters((f) => ({ ...f, page: f.page - 1 }))} title="Trang trước"><ChevronLeft size={15} /></button>
          <span>Trang {filters.page + 1} / {totalPages}</span>
          <button type="button" className="portal-small-button" disabled={list.loading || filters.page >= totalPages - 1}
            onClick={() => setFilters((f) => ({ ...f, page: f.page + 1 }))} title="Trang sau"><ChevronRight size={15} /></button>
        </div>
      )}

      <Modal open={openId != null} onClose={() => setOpenId(null)} busy={busy} width={760}
        title={current ? nameOf(current.user) : 'Chi tiết người dùng'}
        description={current ? current.user.email : undefined}>
        {current ? (
          <UserDetail detail={current} busy={busy} canManage={canManage(current.user)}
            onLock={() => lock(current.user)} onUnlock={() => unlock(current.user)} onVerify={() => verify(current.user)} />
        ) : detail.error && !detail.loading ? (
          <div className="portal-empty"><ShieldAlert size={22} /><strong>Không tải được chi tiết</strong><span>{detail.error}</span></div>
        ) : (
          <SkeletonTable rows={4} columns={3} label="Đang tải chi tiết" />
        )}
      </Modal>
    </div>
  );
}
