import { useEffect, useRef, useState } from 'react';
import { CircleMarker, Marker, Popup, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import axios from 'axios';
import { BadgeCheck, BedDouble, ChevronLeft, Coffee, Landmark, MapPin, SearchX, Star, Utensils } from 'lucide-react';
import { API_BASE_URL } from '../config/api';
import { t } from '../i18n';

// Icon quán ăn, khách sạn... trên nền Google chỉ là ảnh, không bấm được. Bấm vào bản đồ (đủ gần) thì hỏi backend
// các Place trong DB quanh chỗ bấm (~26 px đổi ra mét theo zoom) và mở thẻ địa điểm ngay tại đó.
// Một kết quả: thẻ địa điểm; nhiều kết quả sát nhau: danh sách để chọn (tọa độ Google và dữ liệu mở lệch nhau
// vài chục mét); không có: báo chưa có trong hệ thống (kèm hành động phụ, vd. ghim vị trí ở bản đồ chuyến đi).

const PICK_PX = 26;
const MIN_ZOOM = 14; // nhỏ hơn thì nền bản đồ chưa vẽ icon địa điểm, bấm chỉ để kéo/đóng
const EMPTY_MIN_ZOOM = 15; // chỉ báo "không có địa điểm" khi đã phóng đủ to để thấy icon

const TYPE_ICON = { RESTAURANT: Utensils, CAFE: Coffee, ACCOMMODATION: BedDouble, ATTRACTION: Landmark };
const TYPE_TONE = {
  RESTAURANT: 'bg-orange-50 text-orange-700',
  CAFE: 'bg-amber-50 text-amber-800',
  ACCOMMODATION: 'bg-pink-50 text-pink-700',
  ATTRACTION: 'bg-violet-50 text-violet-700',
};

const PING_ICON = L.divIcon({ className: 'tp-pick-ping-wrap', html: '<span class="tp-pick-ping"></span>', iconSize: [36, 36], iconAnchor: [18, 18] });

const typeLabel = (type) => {
  const key = String(type || '').toUpperCase();
  const label = t(`place.type.${key}`);
  return label && label !== `place.type.${key}` ? label : t('place.hover.place');
};

function PlaceTypeChip({ type }) {
  const key = String(type || '').toUpperCase();
  const Icon = TYPE_ICON[key] || MapPin;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${TYPE_TONE[key] || 'bg-slate-100 text-slate-600'}`}>
      <Icon className="h-3 w-3" aria-hidden="true" /> {typeLabel(type)}
    </span>
  );
}

const toPlace = (p) => ({ ...p, lat: Number(p.latitude), lng: Number(p.longitude) });

/**
 * Đặt bên trong <MapContainer>.
 *  - shouldSkip(): true thì bỏ qua lần bấm này (vd. bấm để đóng thẻ xem nhanh đang mở).
 *  - renderActions(place, close): nút hành động dưới thẻ địa điểm.
 *  - renderEmptyActions(latlng, close): hành động khi chỗ bấm không có địa điểm nào trong hệ thống.
 *  - emptyHint: dòng giải thích khi không có địa điểm.
 */
export default function MapPlacePicker({ shouldSkip, renderActions, renderEmptyActions, emptyHint }) {
  // view: null | { kind: 'list'|'place'|'empty'|'error', at: [lat,lng], results, place, position: [lat,lng] }
  const [view, setView] = useState(null);
  const [ping, setPing] = useState(null);
  const abortRef = useRef(null);
  const popupRef = useRef(null);
  const lastCloseRef = useRef(-Infinity); // performance.now() lúc thẻ vừa đóng (cùng gốc với event.timeStamp)
  const pingSeqRef = useRef(0);
  const skipRef = useRef(shouldSkip);
  useEffect(() => { skipRef.current = shouldSkip; });
  useEffect(() => () => abortRef.current?.abort(), []);

  const close = () => { setView(null); setPing(null); };
  const show = setView;

  const handleClick = async (e) => {
      // Bấm vào nút trong thẻ (React đổi nội dung thẻ ngay) đôi khi vẫn lọt xuống bản đồ: bỏ qua mọi lần bấm
      // trúng popup / marker / nút điều khiển, hoặc trúng phần tử vừa bị gỡ khỏi trang.
      const target = e.originalEvent?.target;
      if (target && (!target.isConnected || target.closest?.('.leaflet-popup, .leaflet-marker-icon, .leaflet-control'))) return;
      if (skipRef.current?.()) return;
      const zoom = map.getZoom();
      if (zoom < MIN_ZOOM) return;
      // Bấm ngay sau khi đóng một thẻ (Leaflet đóng popup ở chính lần bấm này) mà không trúng địa điểm nào
      // thì chỉ là bấm ra ngoài để đóng: không hiện thêm thẻ "không có địa điểm".
      const justClosed = (e.originalEvent?.timeStamp ?? 0) - lastCloseRef.current < 400;
      const point = map.latLngToContainerPoint(e.latlng);
      const radius = Math.round(map.distance(e.latlng, map.containerPointToLatLng(point.add([PICK_PX, 0]))));
      const at = [e.latlng.lat, e.latlng.lng];

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      pingSeqRef.current += 1;
      setPing({ position: at, n: pingSeqRef.current });
      try {
        const res = await axios.get(`${API_BASE_URL}/api/v1/places/at`, {
          params: { lat: at[0], lng: at[1], radius, limit: 4 },
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        const results = (Array.isArray(res.data) ? res.data : []).map(toPlace)
          .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
        if (results.length === 1) show({ kind: 'place', at, results, place: results[0], position: [results[0].lat, results[0].lng] });
        else if (results.length > 1) show({ kind: 'list', at, results, position: at });
        else if (!justClosed && zoom >= EMPTY_MIN_ZOOM) show({ kind: 'empty', at, results, position: at });
        else setPing(null);
      } catch (err) {
        if (err?.name === 'CanceledError' || err?.name === 'AbortError') return;
        if (!justClosed) show({ kind: 'error', at, results: [], position: at });
      }
  };
  const map = useMapEvents({ click: (e) => { handleClick(e); } });

  // Chọn một địa điểm trong danh sách thì thẻ dời tới đúng chỗ địa điểm: react-leaflet gỡ Popup rồi gắn lại ở vị trí
  // mới, cũng phát 'remove'. Nên đợi một khung hình: Popup vẫn mở là vừa dời chỗ, đóng thật (nút ×, bấm ra ngoài) mới xóa thẻ.
  const onPopupRemove = () => {
    lastCloseRef.current = performance.now();
    requestAnimationFrame(() => {
      if (popupRef.current?.isOpen()) return;
      setView(null);
      setPing(null);
    });
  };

  const place = view?.kind === 'place' ? view.place : null;

  return (
    <>
      {ping && !view && <Marker key={ping.n} position={ping.position} icon={PING_ICON} interactive={false} keyboard={false} />}
      {place && (
        <CircleMarker key={`ring-${place.id}`} center={[place.lat, place.lng]} radius={11} interactive={false}
          pathOptions={{ color: '#FF5645', weight: 2.5, fillColor: '#FF5645', fillOpacity: 0.18, className: 'tp-pick-ring' }} />
      )}
      {view && (
        <Popup ref={popupRef} position={view.position} eventHandlers={{ remove: onPopupRemove }} offset={place ? [0, -6] : [0, 0]}
          className="tp-pick-popup" autoPanPadding={[24, 24]} maxWidth={280} minWidth={220}>
          {/* Nội dung Popup là portal của React: React xử lý onClick ngay tại đây và đổi nội dung thẻ trước khi
              sự kiện tới Leaflet; nút vừa bấm đã bị gỡ nên Leaflet tưởng là bấm ra bản đồ và đóng thẻ. Chặn lại. */}
          <div className="tp-pick-card" key={`${view.kind}-${place?.id ?? ''}`} onClick={(e) => e.stopPropagation()}>
            {view.kind === 'list' && (
              <div>
                <p className="mb-2 text-xs font-semibold text-slate-500">{t('mapPick.pickOne', { count: view.results.length })}</p>
                <ul className="-mx-1 space-y-0.5">
                  {view.results.map((p, i) => {
                    const Icon = TYPE_ICON[String(p.placeType || '').toUpperCase()] || MapPin;
                    return (
                      <li key={p.id} className="tp-pick-row" style={{ animationDelay: `${i * 45}ms` }}>
                        <button type="button"
                          onClick={() => show({ ...view, kind: 'place', place: p, position: [p.lat, p.lng] })}
                          className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition hover:bg-orange-50">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600">
                            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                          <span className="min-w-0">
                            <span className="flex items-center gap-1 truncate text-[13px] font-bold text-slate-800">
                              <span className="truncate">{p.name}</span>
                              {p.verified && <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-label={t('mapPick.verified')} />}
                            </span>
                            <span className="block truncate text-[11px] text-slate-500">{typeLabel(p.placeType)}</span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {place && (
              <div>
                {view.results.length > 1 && (
                  <button type="button" onClick={() => show({ ...view, kind: 'list', place: null, position: view.at })}
                    className="-ml-1 mb-1.5 inline-flex items-center gap-0.5 rounded-md px-1 py-0.5 text-[11px] font-bold text-slate-500 hover:bg-slate-100 hover:text-slate-700">
                    <ChevronLeft className="h-3.5 w-3.5" /> {t('mapPick.back')}
                  </button>
                )}
                <div className="flex flex-wrap items-center gap-1.5">
                  <PlaceTypeChip type={place.placeType} />
                  {place.verified && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                      <BadgeCheck className="h-3 w-3" aria-hidden="true" /> {t('mapPick.verified')}
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-[15px] font-extrabold leading-snug text-slate-900">{place.name}</p>
                {(place.address || place.destination) && (
                  <p className="mt-0.5 text-xs leading-snug text-slate-500">{place.address || place.destination}</p>
                )}
                {place.rating != null && Number(place.rating) > 0 && (
                  <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-slate-700">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                    {Number(place.rating).toFixed(1)}
                    {place.ratingCount ? <span className="font-normal text-slate-400">· {t('mapPick.reviews', { count: place.ratingCount })}</span> : null}
                  </p>
                )}
                {renderActions && <div className="mt-2.5">{renderActions(place, close)}</div>}
              </div>
            )}

            {(view.kind === 'empty' || view.kind === 'error') && (
              <div>
                <p className="flex items-center gap-1.5 text-[13px] font-bold text-slate-800">
                  <SearchX className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                  {view.kind === 'error' ? t('mapPick.failed') : t('mapPick.notFound')}
                </p>
                {view.kind === 'empty' && <p className="mt-1 text-xs leading-snug text-slate-500">{emptyHint || t('mapPick.notFoundHint')}</p>}
                {renderEmptyActions && <div className="mt-2">{renderEmptyActions({ lat: view.at[0], lng: view.at[1] }, close)}</div>}
              </div>
            )}
          </div>
        </Popup>
      )}
    </>
  );
}
