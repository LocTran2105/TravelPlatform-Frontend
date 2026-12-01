/** 'YYYY-MM-DD' theo giờ máy người dùng (không dùng toISOString vì UTC làm lệch 1 ngày ở UTC+7). */
export const toLocalIsoDate = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
