// Địa chỉ backend dùng chung cho toàn bộ frontend (VITE_API_BASE_URL trong .env.local / lúc build).
// - Bỏ trống khi chạy dev (npm run dev): http://localhost:8080
// - "/" khi deploy chung tên miền với backend (Docker + Caddy): gọi thẳng /api/... của trang hiện tại
// - URL đầy đủ (vd. https://api.example.com) khi backend ở tên miền khác
const raw = (import.meta.env.VITE_API_BASE_URL ?? '').trim();
export const API_BASE_URL = (raw || (import.meta.env.DEV ? 'http://localhost:8080' : '')).replace(/\/+$/, '');
