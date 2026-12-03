import { useMemo, useSyncExternalStore } from 'react';
import { subscribeStoredUser } from '../utils/auth';

const readRaw = () => { try { return localStorage.getItem('user') || ''; } catch { return ''; } };

/** Người dùng đang đăng nhập; tự cập nhật khi đổi tên / ảnh ở trang Cài đặt. Chưa đăng nhập: null. */
export default function useStoredUser() {
  const raw = useSyncExternalStore(subscribeStoredUser, readRaw, () => '');
  return useMemo(() => { try { return JSON.parse(raw || 'null'); } catch { return null; } }, [raw]);
}
