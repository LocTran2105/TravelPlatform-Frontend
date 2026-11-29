import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronDown, Home, KeyRound, LogOut, UserRound } from 'lucide-react';

/**
 * Menu tài khoản trên thanh trên cùng của Admin / Partner Portal.
 * Mở trang hồ sơ / đổi thông tin – mật khẩu ngay từ portal (trước đây phải về trang chủ mới có),
 * kèm state `from` để trang đó hiện nút "Quay lại".
 */
export default function PortalAccountMenu({ user, displayName, roleLabel, portalName, onLogout }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const { pathname } = useLocation();
  const backState = { from: pathname, fromLabel: portalName };

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event) => { if (!rootRef.current?.contains(event.target)) setOpen(false); };
    const onKey = (event) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const initial = (displayName || user.email || 'U').slice(0, 1).toUpperCase();
  const close = () => setOpen(false);

  return (
    <div className="portal-account-wrap" ref={rootRef}>
      <button
        type="button"
        className="portal-account portal-account-button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <div className="portal-avatar" aria-hidden="true">{initial}</div>
        <div className="portal-account-info">
          <strong>{displayName}</strong>
          <span>{user.email || roleLabel}</span>
        </div>
        <ChevronDown size={15} aria-hidden="true" className={`portal-account-caret ${open ? 'is-open' : ''}`} />
      </button>

      {open && (
        <div className="portal-account-menu" role="menu">
          <div className="portal-account-menu-head">
            <strong>{displayName}</strong>
            <span>{roleLabel}</span>
          </div>
          <Link to="/settings" state={backState} role="menuitem" onClick={close} className="portal-account-item">
            <KeyRound size={16} aria-hidden="true" /> Thông tin & mật khẩu
          </Link>
          <Link to="/profile" state={backState} role="menuitem" onClick={close} className="portal-account-item">
            <UserRound size={16} aria-hidden="true" /> Hồ sơ công khai
          </Link>
          <Link to="/home" role="menuitem" onClick={close} className="portal-account-item">
            <Home size={16} aria-hidden="true" /> Về trang chủ
          </Link>
          <div className="portal-account-sep" />
          <button type="button" role="menuitem" onClick={() => { close(); onLogout(); }} className="portal-account-item is-danger">
            <LogOut size={16} aria-hidden="true" /> Đăng xuất
          </button>
        </div>
      )}
    </div>
  );
}
