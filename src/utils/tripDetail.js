import { Plane, Bed, Car, Train, Utensils, Wine, Landmark, Ticket, ShoppingBag, Fuel, ShoppingCart, Receipt } from 'lucide-react';
import { getLang, getLocale, t, withLabels } from '../i18n';

// Hằng số và hàm định dạng dùng chung giữa TripDetail và các component con của nó.

// Mỗi ngày một màu (ngày 1 giữ màu thương hiệu) để phân biệt các ngày khi xem toàn bộ chuyến đi
export const DAY_COLORS = ['#FF5645', '#3B82F6', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899', '#14B8A6'];

// '2026-12-01' -> 'Thứ ba, 01/12/2026' / 'Tuesday, Dec 1, 2026'
export const formatFullDate = (d) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d || ''));
  if (!m) return d || '';
  const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (getLang() === 'en') {
    return date.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' });
  }
  return `${t('shared.weekdayFull')[date.getDay()]}, ${m[3]}/${m[2]}/${m[1]}`;
};

export const formatVND = (n) => `${Number(n || 0).toLocaleString(getLocale())} ₫`;

// Danh mục chi phí (key khớp với backend: ExpenseService.CATEGORIES)
// label dịch lúc đọc (shared.expenseCategory.*)
export const EXPENSE_CATEGORIES = withLabels([
  { key: 'FLIGHTS', Icon: Plane },
  { key: 'LODGING', Icon: Bed },
  { key: 'CAR_RENTAL', Icon: Car },
  { key: 'TRANSIT', Icon: Train },
  { key: 'FOOD', Icon: Utensils },
  { key: 'DRINKS', Icon: Wine },
  { key: 'SIGHTSEEING', Icon: Landmark },
  { key: 'ACTIVITIES', Icon: Ticket },
  { key: 'SHOPPING', Icon: ShoppingBag },
  { key: 'GAS', Icon: Fuel },
  { key: 'GROCERIES', Icon: ShoppingCart },
  { key: 'OTHER', Icon: Receipt },
], 'shared.expenseCategory');
export const CATEGORY_MAP = Object.fromEntries(EXPENSE_CATEGORIES.map(c => [c.key, c]));
