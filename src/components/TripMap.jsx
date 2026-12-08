import { useEffect, useRef, useState } from 'react';
import { MapContainer, Marker, Popup, Tooltip, useMap, useMapEvents, Polyline } from 'react-leaflet';
import L from 'leaflet';
import { Check, CloudSun, Loader2, MapPinned, Navigation, Plus } from 'lucide-react';
import { MapHoverPreview } from './PlaceHoverPreview';
import { getDestPlaceId } from '../utils/place';
import ResilientTileLayer from './ResilientTileLayer';
import DirectionsPanel from './DirectionsPanel';
import TripVehicles from './TripVehicles';
import WeatherLayer from './WeatherLayer';
import MapDayToolbar from './MapDayToolbar';
import MapPlacePicker from './MapPlacePicker';
import { DAY_COLORS } from '../utils/tripDetail';
import { t } from '../i18n';

// Phần bản đồ của TripDetail (chip ngày, chỉ đường, Leaflet, cảnh báo thiếu tọa độ). Chỉ hiển thị.

// ================= COMPONENT HỖ TRỢ BẢN ĐỒ =================
// boundsKey / activeKey là chuỗi/số ổn định: bản đồ chỉ di chuyển khi tập điểm hoặc điểm được chọn THẬT SỰ đổi,
// không bị giật mỗi lần sửa ghi chú, "Đã đi", giờ... (những thao tác làm đổi tham chiếu mảng nhưng không đổi toạ độ)
function MapBounds({ points, boundsKey, activePoint, activeKey }) {
  const map = useMap();
  const pointsRef = useRef(points);
  const activePointRef = useRef(activePoint);
  // Cập nhật ref sau mỗi lần render (không gán trong lúc render); effect này đứng trước các effect dùng ref
  useEffect(() => {
    pointsRef.current = points;
    activePointRef.current = activePoint;
  });

  // Leaflet cần đo lại kích thước sau khi đổi tab hoặc kéo thanh chia panel.
  useEffect(() => {
    let frame1 = 0;
    let frame2 = 0;
    frame1 = requestAnimationFrame(() => {
      frame2 = requestAnimationFrame(() => {
        map.invalidateSize({ pan: false, debounceMoveend: true });
        if (activePointRef.current) {
          map.flyTo(activePointRef.current, 15, { animate: true, duration: 0.8 });
        } else if (activeKey) {
          return;
        } else if (pointsRef.current.length === 1) {
          map.setView(pointsRef.current[0], 15, { animate: true });
        } else if (pointsRef.current.length > 1) {
          map.fitBounds(L.latLngBounds(pointsRef.current), {
            padding: [44, 44], maxZoom: 15, animate: true,
          });
        }
      });
    });
    return () => {
      cancelAnimationFrame(frame1);
      cancelAnimationFrame(frame2);
    };
  }, [boundsKey, activeKey, map]);

  return null;
}

// Chưa có địa điểm nào: tìm tọa độ của điểm đến (Photon) rồi bay tới, để bản đồ không mở ra cả khu vực.
function DestinationFocus({ destination, hasStops }) {
  const map = useMap();
  useEffect(() => {
    const q = String(destination || '').trim();
    if (hasStops || q.length < 2) return undefined;
    const controller = new AbortController();
    const params = new URLSearchParams({ q, limit: '1', lat: '16.047', lon: '108.206' });
    fetch(`https://photon.komoot.io/api/?${params}`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const c = data?.features?.[0]?.geometry?.coordinates;
        if (Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1])) map.flyTo([c[1], c[0]], 12, { duration: 1.2 });
      })
      .catch(() => { /* không tìm được: giữ khung nhìn mặc định */ });
    return () => controller.abort();
  }, [destination, hasStops, map]);
  return null;
}

// Bấm vào vùng trống của bản đồ -> bỏ ghim thẻ xem nhanh.
function MapBackgroundClick({ onClick }) {
  useMapEvents({ click: onClick });
  return null;
}

// Chuột phải (máy tính) hoặc nhấn giữ (điện thoại, Leaflet báo thành contextmenu) để ghim một địa điểm mới tại đó.
function MapPinRequest({ onRequest }) {
  useMapEvents({ contextmenu: (e) => onRequest({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

function MapSizeObserver({ resizeKey }) {
  const map = useMap();

  useEffect(() => {
    const container = map.getContainer();
    const observedElement = container.parentElement || container;
    let frame = 0;
    const invalidate = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        map.invalidateSize({ pan: false, debounceMoveend: true });
      });
    };

    let observer;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(invalidate);
      observer.observe(observedElement);
    }
    window.addEventListener('resize', invalidate);
    invalidate();

    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('resize', invalidate);
    };
  }, [map, resizeKey]);

  return null;
}

// Cache icon: cùng (số, trạng thái, màu, điểm ghim) dùng lại 1 icon, tránh Leaflet vẽ lại marker ở mỗi lần render
const markerIconCache = new Map();
const getMarkerIcon = (number, isActive, color, customPin = false) => {
  const key = `${number}|${isActive}|${color}|${customPin}`;
  if (!markerIconCache.has(key)) {
    const size = isActive ? 36 : 24;
    // Điểm tự ghim (chưa có trong hệ thống): viền đứt + vòng hổ phách để phân biệt với địa điểm thật
    const shadow = customPin
      ? `0 0 0 2px #f59e0b, ${isActive ? `0 4px 10px ${color}99` : '0 2px 5px rgba(0,0,0,0.3)'}`
      : isActive ? `0 4px 10px ${color}99` : '0 2px 5px rgba(0,0,0,0.3)';
    const border = `${isActive ? '3px' : '2px'} ${customPin ? 'dashed' : 'solid'} white`;
    markerIconCache.set(key, L.divIcon({
      className: 'custom-div-icon',
      html: `<div class="tp-marker-pop" style="background-color: ${color}; color: white; width: ${size}px; height: ${size}px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: bold; font-size: ${isActive ? '16px' : '12px'}; border: ${border}; box-shadow: ${shadow}; transition: all 0.3s ease;">${number}</div>`,
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2]
    }));
  }
  return markerIconCache.get(key);
};

// Marker nơi ở (khách sạn/homestay): ô vuông bo góc màu chàm có biểu tượng giường.
const STAY_ICON = L.divIcon({
  className: 'custom-div-icon',
  html: '<div style="background:#4f46e5;color:#fff;width:30px;height:30px;border-radius:10px;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 3px 8px rgba(79,70,229,.45)">'
    + '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">'
    + '<path d="M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8"/><path d="M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4"/><path d="M12 4v6"/><path d="M2 18h20"/></svg></div>',
  iconSize: [30, 30],
  iconAnchor: [15, 15],
});

// Hành động trong thẻ địa điểm vừa bấm trên nền bản đồ: báo đã có trong ngày nào, thêm nhanh vào một ngày.
function PickedPlaceActions({ place, tripDays, mapDayId, onAddPlace, close }) {
  const [busyDay, setBusyDay] = useState(null);
  const days = tripDays || [];
  const inDays = days.filter(d => (d.destinations || []).some(dest => getDestPlaceId(dest) === place.id));
  const add = async (day) => {
    setBusyDay(day.id);
    try {
      if (await onAddPlace(place, day.id)) close();
    } finally {
      setBusyDay(null);
    }
  };
  return (
    <div className="space-y-2">
      {inDays.length > 0 && (
        <p className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
          <Check className="h-3 w-3" aria-hidden="true" />
          {t('mapPick.inDays', { days: inDays.map(d => t('misc.map.dayN', { n: d.dayNumber })).join(', ') })}
        </p>
      )}
      {onAddPlace && days.length > 0 && (
        <div>
          <p className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-500">
            <Plus className="h-3 w-3" aria-hidden="true" /> {t('mapPick.addTo')}
          </p>
          <div className="flex flex-wrap gap-1">
            {days.map((day, i) => {
              const color = DAY_COLORS[i % DAY_COLORS.length];
              const current = day.id === mapDayId;
              const already = inDays.some(d => d.id === day.id);
              return (
                <button key={day.id} type="button" disabled={busyDay != null || already}
                  title={t('mapPick.dayTitle', { n: day.dayNumber })} onClick={() => add(day)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold transition hover:-translate-y-px disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-40 ${current ? 'text-white shadow-sm' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}
                  style={current ? { backgroundColor: color } : undefined}>
                  {busyDay === day.id
                    ? <Loader2 className="h-3 w-3 animate-spin" />
                    : <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: current ? '#fff' : color }} />}
                  {t('mapPick.dayShort', { n: day.dayNumber })}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

const TripMap = ({
  stays = [],
  tripDays, activeDestination, isPanelOpen, setMapDayMode, mapDayMode, mapDayId, dayHasStops,
  setActiveDestination, savingOrder, directions, setDirections, openDirections, directionStops,
  isSidebarOpen, hideHover, mapStops, boundsKey, routeDays, routeData, hover, selectDestination,
  showHover, destCovers, placeActivity, keepHover, handleDestinationClick, unmappedDestinations, destination,
  weather = {}, onPinRequest = null, onAddPlace = null,
}) => {
  // Vị trí vừa chuột phải / nhấn giữ: hiện nút "Ghim địa điểm tại đây"
  const [pinPrompt, setPinPrompt] = useState(null);
  // Lớp thời tiết: nhớ lựa chọn bật/tắt; bấm bật lại thì cảnh chạy lại từ đầu
  const [showWeather, setShowWeather] = useState(() => {
    try { return localStorage.getItem('trip-map-weather') !== '0'; } catch { return true; }
  });
  const [weatherReplay, setWeatherReplay] = useState(0);
  const hasWeather = mapStops.some(s => weather[String(s.id)]?.available);
  const toggleWeather = () => {
    const next = !showWeather;
    setShowWeather(next);
    if (next) setWeatherReplay(n => n + 1);
    try { localStorage.setItem('trip-map-weather', next ? '1' : '0'); } catch { /* bỏ qua */ }
  };
  // Lộ trình của các ngày đang hiện trên bản đồ (nối các đoạn đường + các điểm dừng) cho xe chạy
  const vehicleRoutes = routeDays
    .filter(d => !mapDayId || d.id === mapDayId)
    .map(d => ({
      id: d.id,
      color: d.color,
      positions: (routeData[d.id]?.segments || []).flatMap(seg => seg.positions || []),
      stops: d.stops.map(s => ({ lat: s.lat, lng: s.lng, name: s.dest?.placeName || t('misc.map.place') })),
    }))
    .filter(r => r.positions.length >= 2);
  return (
    <>
      {/* Chọn ngày hiển thị trên bản đồ (không cần cuộn danh sách) */}
      {(tripDays || []).length > 0 && !(activeDestination && isPanelOpen) && (
        <MapDayToolbar
          summary={(() => {
            const dayIndex = (tripDays || []).findIndex(d => d.id === mapDayId);
            const day = dayIndex >= 0 ? tripDays[dayIndex] : null;
            const parts = [mapDayMode === 'all' ? t('misc.map.wholeTrip') : day ? t('misc.map.dayN', { n: day.dayNumber }) : t('misc.map.followScroll')];
            if (showWeather && hasWeather) parts.push(t('misc.map.weather'));
            if (directions) parts.push(t('misc.map.directions'));
            return (
              <span className="flex items-center gap-1.5">
                {day && mapDayMode !== 'all' && <span className="h-2 w-2 rounded-full" style={{ backgroundColor: DAY_COLORS[dayIndex % DAY_COLORS.length] }} />}
                {parts.join(' · ')}
              </span>
            );
          })()}
          // Bung lại khi người dùng thao tác với chuyến đi: chọn địa điểm, mở chỉ đường, chọn ngày ở thanh bên
          expandSignal={`${activeDestination?.id ?? ''}|${directions ? 1 : 0}|${mapDayMode}`}
        >
          {[
            { key: 'auto', label: t('misc.map.followScroll'), title: t('misc.map.followScrollHint') },
            { key: 'all', label: t('misc.map.wholeTrip'), title: t('misc.map.wholeTripHint') },
          ].map(option => (
            <button key={option.key} type="button" title={option.title} onClick={() => setMapDayMode(option.key)}
              className={`shrink-0 rounded-xl px-2.5 py-1 text-xs font-bold transition ${mapDayMode === option.key ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
              {option.label}
            </button>
          ))}
          {(tripDays || []).map((day, i) => {
            const color = DAY_COLORS[i % DAY_COLORS.length];
            const selected = mapDayMode === day.id || (mapDayMode === 'auto' && mapDayId === day.id);
            const empty = !dayHasStops(day.id);
            return (
              <button key={day.id} type="button" disabled={empty}
                title={empty ? t('misc.map.dayEmpty', { n: day.dayNumber }) : t('misc.map.dayRoute', { n: day.dayNumber })}
                onClick={() => { setMapDayMode(day.id); setActiveDestination(null); }}
                className={`flex shrink-0 items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${selected ? 'text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                style={selected ? { backgroundColor: color } : undefined}>
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: selected ? '#fff' : color }} />
                N{day.dayNumber}
              </button>
            );
          })}
          {savingOrder && <span className="shrink-0 px-1 text-[11px] font-semibold text-slate-400">{t('misc.map.saving')}</span>}
          <span className="mx-0.5 h-5 w-px shrink-0 bg-slate-200" />
          {hasWeather && (
            <button type="button" onClick={toggleWeather} aria-pressed={showWeather}
              title={showWeather ? t('misc.map.hideWeather') : t('misc.map.showWeather')}
              className={`flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-bold transition ${showWeather ? 'bg-sky-600 text-white' : 'text-sky-700 hover:bg-sky-50'}`}>
              <CloudSun className="h-3.5 w-3.5" /> {t('misc.map.weather')}
            </button>
          )}
          <button type="button" onClick={() => (directions ? setDirections(null) : openDirections())}
            className={`flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-bold transition ${directions ? 'bg-[#FF5645] text-white' : 'text-[#FF5645] hover:bg-red-50'}`}>
            <Navigation className="h-3.5 w-3.5" /> {t('misc.map.directions')}
          </button>
        </MapDayToolbar>
      )}

      {directions && !(activeDestination && isPanelOpen) && (
        <DirectionsPanel
          stops={directionStops}
          value={directions}
          onChange={setDirections}
          onClose={() => setDirections(null)}
        />
      )}

      {/* BẢN ĐỒ LEAFLET CHÍNH */}
      <MapContainer center={[16.047079, 108.206230]} zoom={5} style={{ height: '100%', width: '100%' }} zoomControl={false}>
        {/* Nền Google giống trang Home (như TripDetail cũ); mạng chặn Google thì tự chuyển sang nền OSM */}
        <ResilientTileLayer preset="google" />
        <MapSizeObserver resizeKey={isSidebarOpen} />
        <MapBackgroundClick onClick={() => hideHover(null, { force: true })} />
        {onPinRequest && <MapPinRequest onRequest={setPinPrompt} />}
        {onPinRequest && pinPrompt && (
          <Popup position={[pinPrompt.lat, pinPrompt.lng]} eventHandlers={{ remove: () => setPinPrompt(null) }}>
            <button
              type="button"
              onClick={() => { const at = pinPrompt; setPinPrompt(null); onPinRequest(at); }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100"
            >
              <MapPinned className="h-3.5 w-3.5" /> {t('pin.mapHere')}
            </button>
          </Popup>
        )}
        {/* Bấm vào icon quán/khách sạn trên nền bản đồ -> thẻ địa điểm (thêm thẳng vào một ngày) */}
        <MapPlacePicker
          shouldSkip={() => Boolean(hover)}
          emptyHint={onPinRequest ? t('mapPick.notFoundPinHint') : undefined}
          renderActions={(place, close) => (
            <PickedPlaceActions place={place} tripDays={tripDays} mapDayId={mapDayId} onAddPlace={onAddPlace} close={close} />
          )}
          renderEmptyActions={onPinRequest ? (at, close) => (
            <button type="button" onClick={() => { close(); onPinRequest(at); }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100">
              <MapPinned className="h-3.5 w-3.5" /> {t('pin.mapHere')}
            </button>
          ) : null}
        />
        <DestinationFocus destination={destination} hasStops={mapStops.length > 0} />
        <TripVehicles routes={vehicleRoutes} />
        <MapBounds
          points={mapStops.map(s => [s.lat, s.lng])}
          boundsKey={boundsKey}
          activePoint={(() => {
            const a = activeDestination ? mapStops.find(s => s.id === activeDestination.id) : null;
            return a ? [a.lat, a.lng] : null;
          })()}
          activeKey={activeDestination?.id ?? null}
        />

        {/* Đường đi thực tế (OSRM) theo từng ngày; đoạn không tìm được đường bộ vẽ nét đứt */}
        {routeDays
          .filter(d => !mapDayId || d.id === mapDayId)
          .map(d => (routeData[d.id]?.segments || []).map((seg, i) => (
            <Polyline
              key={`${d.id}-${i}-${seg.approx ? 'approx' : 'road'}-${d.color}`}
              positions={seg.positions}
              color={d.color}
              weight={4}
              opacity={0.8}
              dashArray={seg.approx ? '8 10' : undefined}
              className={seg.approx ? undefined : 'tp-route-line'}
            />
          )))}

        {/* Nơi ở của chuyến đi */}
        {stays.filter(s => s.latitude != null && s.longitude != null).map(s => (
          <Marker key={`stay-${s.id}`} position={[Number(s.latitude), Number(s.longitude)]} icon={STAY_ICON} zIndexOffset={-100}>
            <Tooltip direction="top" offset={[0, -14]}>{t('misc.map.stay', { name: s.name })}</Tooltip>
          </Marker>
        ))}

        {/* Cắm cờ các điểm đến (số thứ tự khớp với danh sách trong từng ngày) */}
        {mapStops.map((s) => (
          <Marker
            key={s.id}
            position={[s.lat, s.lng]}
            icon={getMarkerIcon(
              s.number,
              activeDestination?.id === s.id || (hover?.source !== 'map' && hover?.id === s.id),
              s.color,
              Boolean(s.dest?.customPin)
            )}
            eventHandlers={{
              click: () => selectDestination(s.dest, s.number - 1),
              mouseover: () => showHover(s.id, 'map'),
              mouseout: () => hideHover(s.id, { delayMs: 250 }),
            }}
          />
        ))}

        {/* Thời tiết dự báo tại từng điểm theo giờ ghé: cảnh động rồi mờ dần, còn lại nhãn nhỏ */}
        {showWeather && (
          <WeatherLayer stops={mapStops} weather={weather} replayKey={`${boundsKey}|${weatherReplay}`}
            focusId={(() => {
              // Thẻ xem nhanh đang hiện thì thời tiết nằm trong thẻ (thẻ che nhãn trên bản đồ);
              // chỉ ghim nhãn trên bản đồ khi không có thẻ che (vd. đang mở panel chi tiết của điểm đó).
              const cardShown = hover && !(isPanelOpen && activeDestination?.id === hover.id) && mapStops.some(s => s.id === hover.id);
              return cardShown ? null : (activeDestination?.id ?? null);
            })()} />
        )}

        {/* Card ảnh + tên khi lia chuột vào địa điểm (từ danh sách hoặc marker) */}
        {(() => {
          // Không hiện card cho địa điểm đang mở sẵn trong panel chi tiết (panel đã có ảnh + tên).
          const isShownInPanel = isPanelOpen && activeDestination?.id === hover?.id;
          const hoveredStop = hover && !isShownInPanel ? mapStops.find(s => s.id === hover.id) : null;
          return (
            <MapHoverPreview
              stop={hoveredStop || null}
              coverUrl={hoveredStop ? destCovers[String(getDestPlaceId(hoveredStop.dest))] : null}
              activity={hoveredStop ? placeActivity[String(hoveredStop.dest?.placeName || '').trim()] : null}
              weather={hoveredStop && showWeather ? weather[String(hoveredStop.id)] || null : null}
              onCardEnter={keepHover}
              onCardLeave={() => hideHover(hover?.id, { delayMs: 200 })}
              onCardClick={(stop) => handleDestinationClick(stop.dest, stop.number - 1)}
              onDirectionsFrom={(stop) => { hideHover(null, { force: true }); openDirections({ originId: stop.id }); }}
              onDirectionsTo={(stop) => { hideHover(null, { force: true }); openDirections({ destinationId: stop.id }); }}
            />
          );
        })()}
      </MapContainer>
      {/* Ghi nguồn thời tiết (bắt buộc theo CC BY 4.0 của Open-Meteo) + nhắc đây là dự báo */}
      {showWeather && hasWeather && (
        <div key={`credit-${weatherReplay}`} className="wx-credit pointer-events-none absolute bottom-2 left-2 z-[900] flex max-w-[calc(100%-1rem)] items-center gap-1.5 rounded-full bg-white/95 px-3 py-1 text-[11px] font-semibold text-slate-800 shadow-md ring-1 ring-black/10">
          <CloudSun className="h-3.5 w-3.5 shrink-0 text-sky-600" />
          <span className="truncate">{t('misc.map.weatherCreditBefore')} <strong>{t('misc.map.weatherCreditStrong')}</strong> {t('misc.map.weatherCreditAfter')}</span>
        </div>
      )}
      {unmappedDestinations.length > 0 && (
        <div className="absolute left-4 right-4 bottom-4 z-[900] rounded-xl bg-white/95 border border-amber-200 shadow-lg px-3 py-2 text-xs text-amber-800">
          <strong>{t('misc.map.unmapped', { n: unmappedDestinations.length, count: unmappedDestinations.length })}</strong>{' '}
          {unmappedDestinations.slice(0, 3).join(', ')}
          {unmappedDestinations.length > 3 ? '…' : ''}
        </div>
      )}
    </>
  );
};

export default TripMap;
