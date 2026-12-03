export function normalizeRole(role) {
  const value = String(role || '').trim().toUpperCase();

  if (!value) return 'ROLE_TRAVELLER';

  if (value.startsWith('ROLE_')) {
    return value;
  }

  if (['USER', 'TRAVELLER', 'CUSTOMER'].includes(value)) {
    return 'ROLE_TRAVELLER';
  }

  if (value === 'PARTNER') return 'ROLE_PARTNER';
  if (value === 'ADMIN') return 'ROLE_ADMIN';
  if (value === 'MODERATOR') return 'ROLE_MODERATOR';

  return `ROLE_${value}`;
}

export function getHomePathForRole(role) {
  switch (normalizeRole(role)) {
    case 'ROLE_ADMIN':
      return '/admin';

    case 'ROLE_PARTNER':
      return '/partner';

    case 'ROLE_MODERATOR':
      return '/moderation';

    default:
      return '/home';
  }
}

export function getStoredUser() {
  try {
    return JSON.parse(localStorage.getItem('user') || 'null');
  } catch {
    return null;
  }
}

const USER_EVENT = 'stored-user-changed';

/** Lưu người dùng đang đăng nhập và báo cho khung trang (thanh bên, menu tài khoản) vẽ lại. */
export function storeUser(user) {
  localStorage.setItem('user', JSON.stringify(user));
  window.dispatchEvent(new Event(USER_EVENT));
}

export function subscribeStoredUser(listener) {
  window.addEventListener(USER_EVENT, listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(USER_EVENT, listener);
    window.removeEventListener('storage', listener);
  };
}
