import { useState } from 'react';
import { Marker } from 'react-leaflet';
import L from 'leaflet';
import { weatherWhen } from '../utils/weather';
import '../styles/weather-fx.css';
import { t } from '../i18n';

/**
 * Hiệu ứng thời tiết tại từng điểm trên bản đồ.
 * Cảnh động (mây, mưa, nắng, gió, tuyết, sấm sét, bão) và nhãn nhiệt độ / khả năng mưa cùng hiện ~6 giây
 * rồi mờ dần, khoảng 1 phút sau hiện lại. Rê chuột vào (hoặc chọn) điểm trên bản đồ / trong danh sách thì
 * nhãn chi tiết hiện rõ. Điểm thời tiết xấu giữ một chấm biểu tượng nhỏ để người dùng biết chỗ cần xem.
 * Chỉ là thông tin tham khảo: không thay đổi lịch trình.
 */
const BAD = new Set(['STORM', 'THUNDER', 'RAIN', 'SNOW', 'WIND']);

// ---------- biểu tượng nhỏ trong nhãn (nét trắng, theo bộ lucide) ----------
const svg = (paths) => `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const CLOUD_TOP = '<path d="M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.2"/>';
const MINI = {
  SUNNY: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4"/>'),
  PARTLY: svg('<path d="M12 2v2M4.9 4.9l1.4 1.4M20 12h2M19.1 4.9l-1.4 1.4M15.9 12.7a4 4 0 0 0-5.9-4.1"/><path d="M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6Z"/>'),
  CLOUDY: svg('<path d="M17.5 19H9a7 7 0 1 1 6.7-9h1.8a4.5 4.5 0 1 1 0 9Z"/>'),
  RAIN: svg(`${CLOUD_TOP}<path d="M16 14v6M8 14v6M12 16v6"/>`),
  THUNDER: svg('<path d="M6 16.3A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 .5 9"/><path d="m13 12-3 5h4l-3 5"/>'),
  STORM: svg('<path d="M21 4H3M18 8H6M19 12H9M16 16h-6M11 20H9"/>'),
  SNOW: svg('<path d="M2 12h20M12 2v20m-8-6 8-4 8 4M4 8l8 4 8-4"/>'),
  WIND: svg('<path d="M17.7 7.7a2.5 2.5 0 1 1 1.8 4.3H2M9.6 4.6A2 2 0 1 1 11 8H2M12.6 19.4A2 2 0 1 0 14 16H2"/>'),
  FOG: svg(`${CLOUD_TOP}<path d="M16 17H7M17 21H9"/>`),
  CLEAR_NIGHT: svg('<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>'),
};

// ---------- cảnh động ----------
const cloud = (tone, extra = '') => `<div class="wx-cl wx-cl-${tone} ${extra}"><i></i><i></i><i></i><b></b></div>`;
// vị trí ngang / độ trễ cố định (không ngẫu nhiên mỗi lần render) để cảnh ổn định
const SPOTS = [[18, 0], [30, .32], [42, .12], [54, .45], [24, .58], [36, .22], [48, .66], [60, .05], [28, .78], [44, .38], [56, .52], [34, .9]];
const streaks = (n, cls = 'wx-streak') => SPOTS.slice(0, n)
  .map(([x, d]) => `<span class="${cls}" style="--x:${x}px;--d:${d}s"></span>`).join('');

const SCENES = {
  RAIN: () => `${cloud('rain')}${streaks(12)}`,
  THUNDER: () => `${cloud('storm', 'wx-cl-flash')}<span class="wx-bolt"></span>${streaks(10)}`,
  STORM: () => `<span class="wx-vortex"></span>${cloud('storm', 'wx-cl-shake')}${streaks(12, 'wx-streak wx-streak-wild')}<span class="wx-gust" style="--g:0"></span><span class="wx-gust" style="--g:1"></span>`,
  SNOW: () => `${cloud('snow')}${streaks(10, 'wx-flake')}`,
  WIND: () => '<span class="wx-gust" style="--g:0"></span><span class="wx-gust" style="--g:1"></span><span class="wx-gust" style="--g:2"></span><span class="wx-leaf"></span>',
  CLOUDY: () => `${cloud('grey', 'wx-cl-back wx-drift-slow')}${cloud('white', 'wx-drift')}`,
  PARTLY: () => `<span class="wx-corona wx-corona-sm"></span><span class="wx-orb wx-orb-sm"></span>${cloud('white', 'wx-cl-front wx-drift')}`,
  SUNNY: () => '<span class="wx-rays"></span><span class="wx-corona"></span><span class="wx-orb"></span>',
  FOG: () => '<span class="wx-haze" style="--h:0"></span><span class="wx-haze" style="--h:1"></span><span class="wx-haze" style="--h:2"></span>',
  CLEAR_NIGHT: () => '<span class="wx-moonglow"></span><span class="wx-moon"></span><span class="wx-star" style="--s:0"></span><span class="wx-star" style="--s:1"></span><span class="wx-star" style="--s:2"></span>',
};

const escapeHtml = (text) => String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Nhãn: bình thường chỉ nhiệt độ + % mưa; khi đang xem điểm đó thì thêm tình trạng + giờ dự báo. */
const chipHtml = (w, pinned) => {
  const ico = `<span class="wx-chip-ico wx-ico-${w.kind.toLowerCase()}">${MINI[w.kind] || MINI.PARTLY}</span>`;
  const temp = w.temperature != null ? `<strong>${Math.round(w.temperature)}°</strong>` : '';
  const rain = w.precipitationProbability != null && (pinned || w.precipitationProbability >= 30)
    ? `<em>${w.precipitationProbability}%</em>` : '';
  const extra = pinned ? `<span class="wx-chip-label">${escapeHtml(w.label)} · ${escapeHtml(t('shared.weather.forecastLower', { when: weatherWhen(w) }))}</span>` : '';
  return `<div class="wx-chip ${pinned ? 'wx-chip-pinned' : ''}">${ico}${temp}${rain}${extra}</div>`;
};

const iconCache = new Map();
const weatherIcon = (w, animate, delay, pinned) => {
  const key = `${w.kind}|${w.label}|${w.time}|${w.date}|${w.temperature}|${w.precipitationProbability}|${animate}|${delay}|${pinned}`;
  if (!iconCache.has(key)) {
    const scene = animate
      ? `<div class="wx-scene wx-${w.kind.toLowerCase()}">${(SCENES[w.kind] || SCENES.PARTLY)()}</div>`
      : '';
    const mini = BAD.has(w.kind) && !pinned
      ? `<span class="wx-mini wx-ico-${w.kind.toLowerCase()}" title="${escapeHtml(w.label)}">${MINI[w.kind]}</span>` : '';
    iconCache.set(key, L.divIcon({
      className: 'wx-icon',
      html: `<div class="wx-wrap ${animate ? '' : 'wx-static'}" style="--wx-delay:${delay}s">${scene}${mini}${chipHtml(w, pinned)}</div>`,
      iconSize: [96, 96],
      iconAnchor: [48, 110], // cảnh nằm phía trên marker, nhãn sát đầu marker
    }));
  }
  return iconCache.get(key);
};

/** focusId: điểm đang được rê chuột / chọn (trên bản đồ hoặc trong danh sách) -> hiện nhãn chi tiết. */
export default function WeatherLayer({ stops, weather, replayKey, animate = true, focusId = null }) {
  const reduceMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  // Điểm đã được rê chuột / chọn trong lượt hiển thị này: khi rời chuột, Leaflet vẽ lại icon (animation chạy lại)
  // -> cho các điểm này bắt đầu ở pha đã mờ (delay âm) để không bật lên lần nữa ngay lúc rời chuột.
  const [seen, setSeen] = useState({ key: replayKey, ids: [] });
  const focusKey = focusId == null ? null : String(focusId);
  if (seen.key !== replayKey) {
    setSeen({ key: replayKey, ids: focusKey ? [focusKey] : [] });
  } else if (focusKey && !seen.ids.includes(focusKey)) {
    setSeen({ key: replayKey, ids: [...seen.ids, focusKey] });
  }
  return stops.map((s, index) => {
    const w = weather?.[String(s.id)];
    if (!w?.available || !w.kind) return null;
    // Lệch nhau một chút để các điểm không cùng bật lên một lúc; điểm đã xem thì vào thẳng pha đã mờ
    const delay = seen.key === replayKey && seen.ids.includes(String(s.id)) && focusKey !== String(s.id)
      ? -10
      : Math.round((index % 6) * 0.35 * 100) / 100;
    return (
      <Marker
        key={`wx-${s.id}-${replayKey}`}
        position={[s.lat, s.lng]}
        icon={weatherIcon(w, animate && !reduceMotion, delay, String(focusId) === String(s.id))}
        zIndexOffset={String(focusId) === String(s.id) ? 900 : 600}
        interactive={false}
        keyboard={false}
      />
    );
  });
}
