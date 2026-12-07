import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMap } from 'react-leaflet';
import L from 'leaflet';
import { MapPin, Utensils, Coffee, Bed, Landmark, Car, Ticket, ImageOff, Newspaper, Star, MousePointerClick, Navigation, Flag } from 'lucide-react';
import { WeatherGlyph } from './WeatherCard';
import { forecastConfidence, weatherWhen } from '../utils/weather';
import { t, withLabels } from '../i18n';

// Kích thước cố định để card không bị lệch vị trí khi ảnh tải xong
const CARD_W = 224;
const CARD_H = 272;
const CARD_GAP = 20;  // khoảng cách từ marker tới card
const CARD_PAD = 12;  // lề tối thiểu với mép bản đồ
const STRIP_GAP = 8;  // khoảng cách giữa card và dòng thông báo
const STRIP_H = 100;  // chiều cao tối đa dòng thông báo (+ nút chỉ đường) bên dưới card

// 12 -> "9+" để dòng thông báo luôn gọn
const countLabel = (n) => (n > 9 ? '9+' : String(n));

/** Các dòng thông báo ngắn, ưu tiên hoạt động mới. Rỗng nếu chưa có hoạt động nào. */
const buildActivityLines = (info) => {
  if (!info) return [];
  const lines = [];
  if (info.posts > 0) {
    lines.push({
      key: 'posts',
      Icon: Newspaper,
      text: info.recentPosts > 0
        ? t('place.hover.recentPosts', { n: countLabel(info.recentPosts), count: info.recentPosts })
        : t('place.hover.posts', { n: countLabel(info.posts), count: info.posts }),
    });
  }
  if (info.reviews > 0) {
    const avg = info.avgRating != null ? `${Number(info.avgRating).toFixed(1)}★ · ` : '';
    lines.push({
      key: 'reviews',
      Icon: Star,
      text: info.recentReviews > 0
        ? avg + t('place.hover.recentReviews', { n: countLabel(info.recentReviews), count: info.recentReviews })
        : avg + t('place.hover.reviews', { n: countLabel(info.reviews), count: info.reviews }),
    });
  }
  return lines;
};

/** Dòng thông báo nằm NGOÀI card ảnh (bên dưới), kèm gợi ý bấm để xem chi tiết. */
function ActivityStrip({ lines, interactive, onDirectionsFrom, onDirectionsTo, weather }) {
  return (
    <div
      className="mt-2 rounded-2xl bg-white/95 px-3 py-2 text-[11px] font-semibold text-slate-700 shadow-lg ring-1 ring-black/5 backdrop-blur"
      style={{ width: CARD_W }}
    >
      {/* Thời tiết dự báo lúc ghé (thẻ này che mất nhãn trên bản đồ nên hiện ở đây) */}
      {weather?.available && (
        <div className="leading-5">
          <p className="flex items-center gap-1.5">
            <WeatherGlyph weather={weather} className="h-3.5 w-3.5 shrink-0 text-sky-600" />
            <span className="truncate">
              {weather.temperature != null && <strong className="text-slate-900">{Math.round(weather.temperature)}° </strong>}
              {weather.label}
              {weather.precipitationProbability != null ? t('place.hover.rain', { n: weather.precipitationProbability }) : ''}
            </span>
          </p>
          <p className="truncate pl-5 text-[10px] font-medium text-slate-400">
            {t('place.hover.forecast', { when: weatherWhen(weather), source: weather.source })}
            {forecastConfidence(weather) && <span className={forecastConfidence(weather).tone}> · {forecastConfidence(weather).text}</span>}
          </p>
        </div>
      )}
      {lines.map(({ key, Icon, text }) => (
        <p key={key} className="flex items-center gap-1.5 leading-5">
          <Icon className="h-3.5 w-3.5 shrink-0 text-[#FF5645]" /> <span className="truncate">{text}</span>
        </p>
      ))}
      {interactive && (
        <p className="mt-0.5 flex items-center gap-1.5 leading-5 text-slate-400">
          <MousePointerClick className="h-3.5 w-3.5 shrink-0" /> {t('place.hover.clickForDetails')}
        </p>
      )}
      {(onDirectionsFrom || onDirectionsTo) && (
        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
          {onDirectionsFrom && (
            <button type="button" onClick={onDirectionsFrom}
              className="flex items-center justify-center gap-1 rounded-lg bg-slate-100 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-200">
              <Navigation className="h-3 w-3" /> {t('place.hover.from')}
            </button>
          )}
          {onDirectionsTo && (
            <button type="button" onClick={onDirectionsTo}
              className="tp-btn-primary flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px]">
              <Flag className="h-3 w-3" /> {t('place.hover.to')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

const TYPE_META = Object.fromEntries(withLabels([
  { key: 'CAFE', Icon: Coffee },
  { key: 'RESTAURANT', Icon: Utensils },
  { key: 'ACCOMMODATION', Icon: Bed },
  { key: 'ATTRACTION', Icon: Landmark },
  { key: 'TRANSPORT', Icon: Car },
  { key: 'ACTIVITY', Icon: Ticket },
], 'place.type').map((meta) => [meta.key, meta]));

const getTypeMeta = (dest) => {
  const key = String(dest?.itemType || dest?.place?.placeType || '').toUpperCase();
  return TYPE_META[key] || { label: null, Icon: MapPin };
};

const getSourceLabel = (dest) => {
  if (dest?.customPin) return t('pin.hoverSource');
  const provider = String(dest?.place?.provider || '').toUpperCase();
  if (provider === 'PARTNER') return t('place.hover.verifiedPartner');
  if (provider === 'OSM') return 'OpenStreetMap';
  if (provider === 'OVERTURE') return 'Overture Maps';
  return null;
};

/** Card xem nhanh: ảnh cover + tên địa điểm (không bịa ảnh khi chưa có dữ liệu). */
export function PlaceHoverCard({ dest, number, color, coverUrl }) {
  // Ghi nhớ URL bị lỗi thay vì cờ boolean: đổi sang ảnh khác thì tự thử lại, không cần effect reset.
  const [failedUrl, setFailedUrl] = useState(null);

  const { label: typeLabel, Icon } = getTypeMeta(dest);
  const sourceLabel = getSourceLabel(dest);
  const address = dest?.place?.address || null;
  const showImage = Boolean(coverUrl) && failedUrl !== coverUrl;

  return (
    <div
      className="relative overflow-hidden bg-slate-900 text-white shadow-2xl shadow-slate-900/40 ring-1 ring-black/10"
      style={{ width: CARD_W, height: CARD_H, borderRadius: 28 }}
    >
      {showImage ? (
        <img
          src={coverUrl}
          alt={dest?.placeName || t('place.hover.place')}
          referrerPolicy="no-referrer"
          draggable={false}
          className="absolute inset-0 h-full w-full object-cover"
          onError={() => setFailedUrl(coverUrl)}
        />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-slate-600 via-slate-700 to-slate-900 text-white/30">
          <Icon className="h-14 w-14" strokeWidth={1.5} />
          <span className="flex items-center gap-1 text-[11px] font-semibold">
            <ImageOff className="h-3 w-3" /> {t('place.hover.noPhoto')}
          </span>
        </div>
      )}

      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-black/25" />

      <div className="absolute left-3 right-3 top-3 flex items-center justify-between gap-2">
        {sourceLabel ? (
          <span className="inline-flex max-w-[150px] items-center gap-1.5 truncate rounded-full bg-black/45 py-1 pl-1 pr-2.5 text-[11px] font-bold backdrop-blur">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-500 text-[10px]">
              {sourceLabel.charAt(0)}
            </span>
            <span className="truncate">{sourceLabel}</span>
          </span>
        ) : <span />}
        <span
          className="flex h-6 min-w-[24px] items-center justify-center rounded-full px-1.5 text-xs font-extrabold text-white shadow ring-2 ring-white"
          style={{ backgroundColor: color || '#FF5645' }}
        >
          {number}
        </span>
      </div>

      <div className="absolute bottom-0 left-0 right-0 p-4">
        {typeLabel && (
          <p className="mb-1 flex items-center gap-1 text-[11px] font-bold text-white/75">
            <Icon className="h-3 w-3" /> {typeLabel}
          </p>
        )}
        <h4 className="line-clamp-3 text-[17px] font-extrabold leading-snug">{dest?.placeName}</h4>
        {address && <p className="mt-1 line-clamp-2 text-[11px] leading-4 text-white/70">{address}</p>}
      </div>
    </div>
  );
}

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

/**
 * Đặt BÊN TRONG <MapContainer>. Hiện card cạnh marker của `stop` (hover từ marker/danh sách hoặc khi chọn địa điểm).
 * Vị trí được kẹp trong khung bản đồ nên không bị cắt.
 * Card nhận chuột: rê chuột vào card thì card được giữ lại (onCardEnter), rời card thì ẩn (onCardLeave),
 * bấm vào card để mở trang thông tin (onCardClick). Dòng thông báo hoạt động nằm ngay dưới card.
 */
export function MapHoverPreview({
  stop, coverUrl, activity, onCardEnter, onCardLeave, onCardClick, onDirectionsFrom, onDirectionsTo, weather = null,
}) {
  const map = useMap();
  const wrapperRef = useRef(null);
  // Chỉ dùng để render lại khi bản đồ di chuyển/zoom; vị trí được tính trực tiếp lúc render.
  const [, setViewVersion] = useState(0);

  useEffect(() => {
    if (!stop) return undefined;
    const onViewChange = () => setViewVersion((version) => version + 1);
    map.on('move zoom resize', onViewChange);
    return () => { map.off('move zoom resize', onViewChange); };
  }, [stop, map]);

  // Nhấn/kéo trên card không được làm bản đồ bị kéo theo hoặc nhận click.
  useEffect(() => {
    const element = wrapperRef.current;
    if (!element || element.dataset.leafletGuard) return; // mỗi phần tử chỉ gắn một lần
    element.dataset.leafletGuard = '1';
    L.DomEvent.disableClickPropagation(element);
    L.DomEvent.disableScrollPropagation(element);
  });

  const lines = buildActivityLines(activity);
  const interactive = typeof onCardClick === 'function';
  const hasDirections = typeof onDirectionsFrom === 'function' || typeof onDirectionsTo === 'function';
  const hasWeather = Boolean(weather?.available);
  const totalH = CARD_H + (lines.length > 0 || interactive || hasDirections || hasWeather
    ? STRIP_GAP + STRIP_H + (hasWeather ? 36 : 0) : 0);

  let position = null;
  if (stop) {
    const size = map.getSize();
    const point = map.latLngToContainerPoint([stop.lat, stop.lng]);
    const inside = point.x >= 0 && point.y >= 0 && point.x <= size.x && point.y <= size.y;
    if (inside) {
      // Marker ở nửa trái bản đồ -> card bên phải marker, và ngược lại.
      const placeRight = point.x < size.x / 2;
      const rawX = placeRight ? point.x + CARD_GAP : point.x - CARD_GAP - CARD_W;
      const rawY = point.y - CARD_H / 2;
      position = {
        x: clamp(rawX, CARD_PAD, Math.max(CARD_PAD, size.x - CARD_W - CARD_PAD)),
        y: clamp(rawY, CARD_PAD, Math.max(CARD_PAD, size.y - totalH - CARD_PAD)),
      };
    }
  }

  if (!stop || !position) return null;

  return createPortal(
    <div
      ref={wrapperRef}
      onMouseEnter={onCardEnter}
      onMouseLeave={onCardLeave}
      style={{
        position: 'absolute',
        left: position.x,
        top: position.y,
        zIndex: 1100,
        animation: 'place-hover-in 140ms ease-out',
      }}
    >
      <style>{`@keyframes place-hover-in { from { opacity: 0; transform: translateY(6px) scale(.97); } to { opacity: 1; transform: none; } }`}</style>
      <div
        role={interactive ? 'button' : undefined}
        tabIndex={interactive ? 0 : undefined}
        aria-label={interactive ? t('place.hover.viewInfo', { name: stop.dest?.placeName || t('place.hover.placeLower') }) : undefined}
        onClick={interactive ? () => onCardClick(stop) : undefined}
        onKeyDown={interactive ? (event) => { if (event.key === 'Enter') onCardClick(stop); } : undefined}
        className={interactive ? 'cursor-pointer transition-transform duration-150 hover:-translate-y-0.5' : undefined}
      >
        <PlaceHoverCard dest={stop.dest} number={stop.number} color={stop.color} coverUrl={coverUrl} />
      </div>
      {(lines.length > 0 || interactive || hasDirections || hasWeather) && (
        <ActivityStrip
          lines={lines}
          weather={weather}
          interactive={interactive}
          onDirectionsFrom={onDirectionsFrom ? () => onDirectionsFrom(stop) : null}
          onDirectionsTo={onDirectionsTo ? () => onDirectionsTo(stop) : null}
        />
      )}
    </div>,
    map.getContainer()
  );
}