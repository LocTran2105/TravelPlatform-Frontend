import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MapContainer, useMap, useMapEvents } from 'react-leaflet';
import axios from 'axios';
import { LocateFixed, MapPinned, Search, ShieldAlert, X } from 'lucide-react';
import ResilientTileLayer from './ResilientTileLayer';
import { API_BASE_URL } from '../config/api';
import { confirmIfFarFromTrip, destinationCenter } from '../utils/tripDistance';
import { describePhotonPlace, parseLocationInput } from '../utils/pinLocation';
import { t } from '../i18n';

// Hộp thoại "Ghim vị trí": thêm vào lịch trình một địa điểm chưa có trên bản đồ của hệ thống (quán vừa mở...).
// Người dùng kéo bản đồ cho ghim ở giữa nằm đúng chỗ (hoặc dán tọa độ / link Google Maps / nhập địa chỉ).
// Điểm ghim chỉ lưu tên + tọa độ trong lịch trình (customPin), không thành địa điểm của hệ thống.

const TYPES = ['RESTAURANT', 'ACCOMMODATION', 'ATTRACTION', 'OTHER'];
const VIETNAM = { lat: 16.0471, lng: 108.2062 };
const VIETNAM_BBOX = '102.1,8.4,109.6,23.4';
const MAX_NAME = 120;
const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
const inputClass = 'mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#FF5645] focus:ring-2 focus:ring-[#FF5645]/20';

const authHeaders = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` });
const hasCoord = (d) => d && d.latitude != null && d.longitude != null;
const toPoint = (d) => ({ lat: Number(d.latitude), lng: Number(d.longitude) });

/** Điểm bắt đầu của bản đồ: vị trí đang sửa / vị trí được chỉ định / điểm cuối của ngày / điểm đầu tiên của chuyến. */
function startPoint(trip, dayId, editDest, initialCenter) {
  if (editDest && hasCoord(editDest)) return toPoint(editDest);
  if (initialCenter) return initialCenter;
  const days = trip?.tripDays || [];
  const day = days.find((d) => String(d.id) === String(dayId));
  const lastOfDay = [...(day?.destinations || [])].reverse().find(hasCoord);
  if (lastOfDay) return toPoint(lastOfDay);
  const first = days.flatMap((d) => d.destinations || []).find(hasCoord);
  return first ? toPoint(first) : null;
}

/** Nối bản đồ Leaflet với hộp thoại: giữ tham chiếu map, báo tâm mới mỗi lần người dùng kéo xong. */
function MapBridge({ mapRef, onMove }) {
  const map = useMap();
  useEffect(() => {
    mapRef.current = map;
    // Bản đồ nằm trong hộp thoại vừa mở: đo lại kích thước sau khi khung hiện ra
    const timer = setTimeout(() => map.invalidateSize(), 80);
    return () => clearTimeout(timer);
  }, [map, mapRef]);
  useMapEvents({
    moveend: () => {
      const c = map.getCenter();
      onMove({ lat: c.lat, lng: c.lng });
    },
  });
  return null;
}

export default function PinPlaceDialog({ trip, dayId: initialDayId, initialName = '', initialCenter = null, editDest = null, onClose, onSaved }) {
  const days = trip?.tripDays || [];
  const known = startPoint(trip, initialDayId, editDest, initialCenter);
  const [center, setCenter] = useState(known || VIETNAM);
  const [near, setNear] = useState('');
  const [name, setName] = useState(editDest?.placeName || initialName.slice(0, MAX_NAME));
  const [itemType, setItemType] = useState(TYPES.includes(editDest?.itemType) ? editDest.itemType : 'RESTAURANT');
  const [dayId, setDayId] = useState(initialDayId ?? days[0]?.id ?? null);
  const [query, setQuery] = useState('');
  const [locating, setLocating] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const mapRef = useRef(null);
  const dialogRef = useRef(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });

  // Esc để đóng, giữ Tab trong hộp thoại
  useEffect(() => {
    const previousFocus = document.activeElement;
    const onKey = (ev) => {
      if (ev.key === 'Escape') { ev.preventDefault(); onCloseRef.current(); return; }
      if (ev.key !== 'Tab' || !dialogRef.current) return;
      const items = [...dialogRef.current.querySelectorAll(FOCUSABLE)];
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
      else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      if (previousFocus && typeof previousFocus.focus === 'function') previousFocus.focus();
    };
  }, []);

  // Chuyến đi chưa có điểm nào có tọa độ: mở bản đồ ở tâm điểm đến của chuyến (nếu định vị được)
  useEffect(() => {
    if (known) return;
    let cancelled = false;
    destinationCenter(trip?.destination).then((c) => {
      if (!cancelled && c) mapRef.current?.setView([c.lat, c.lng], 14);
    });
    return () => { cancelled = true; };
    // chỉ chạy lúc mở hộp thoại
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // "Gần: …" cho vị trí đang ghim (tra ngược bằng Photon, chờ người dùng ngừng kéo)
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      const params = new URLSearchParams({ lat: String(center.lat), lon: String(center.lng), limit: '1' });
      fetch(`https://photon.komoot.io/reverse?${params.toString()}`, { signal: controller.signal })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => setNear(describePhotonPlace(data?.features?.[0]?.properties)))
        .catch(() => {});
    }, 600);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [center.lat, center.lng]);

  const moveTo = (lat, lng) => mapRef.current?.setView([lat, lng], Math.max(mapRef.current.getZoom(), 17));

  const locate = async (event) => {
    event?.preventDefault();
    const text = query.trim();
    if (!text || locating) return;
    setMessage('');
    const parsed = parseLocationInput(text);
    if (parsed?.shortLink) {
      setMessage(t('pin.dialog.shortLink'));
      return;
    }
    if (parsed) { moveTo(parsed.lat, parsed.lng); return; }
    setLocating(true);
    try {
      const params = new URLSearchParams({ q: text, limit: '1', bbox: VIETNAM_BBOX, lat: String(center.lat), lon: String(center.lng) });
      const res = await fetch(`https://photon.komoot.io/api/?${params.toString()}`);
      const data = res.ok ? await res.json() : null;
      const coords = data?.features?.[0]?.geometry?.coordinates;
      if (coords) moveTo(coords[1], coords[0]);
      else setMessage(t('pin.dialog.notFound'));
    } catch {
      setMessage(t('pin.dialog.lookupFailed'));
    } finally {
      setLocating(false);
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    const placeName = name.trim();
    if (!placeName) { setError(t('pin.dialog.nameRequired')); return; }
    if (!editDest && !dayId) { setError(t('pin.dialog.noDays')); return; }
    const lat = Number(center.lat.toFixed(7));
    const lng = Number(center.lng.toFixed(7));
    if (!(await confirmIfFarFromTrip(trip, { name: placeName, lat, lng }))) return;
    setSubmitting(true);
    setError('');
    try {
      if (editDest) {
        const patch = (field, value) => axios.patch(`${API_BASE_URL}/api/trips/days/destinations/${editDest.id}`, { field, value }, { headers: authHeaders() });
        if (placeName !== editDest.placeName) await patch('placeName', placeName);
        if (lat !== Number(editDest.latitude) || lng !== Number(editDest.longitude)) {
          await patch('location', { latitude: lat, longitude: lng });
        }
        if (itemType !== editDest.itemType) await patch('itemType', itemType);
        onSaved?.({ edited: true, placeName });
      } else {
        const day = days.find((d) => String(d.id) === String(dayId));
        const res = await axios.post(`${API_BASE_URL}/api/trips/days/${dayId}/destinations`, {
          placeName,
          latitude: lat,
          longitude: lng,
          itemType,
          note: near || null,
          orderIndex: (day?.destinations || []).length,
          customPin: true,
        }, { headers: authHeaders() });
        onSaved?.({ created: res.data, dayNumber: day?.dayNumber, placeName });
      }
    } catch (err) {
      const data = err?.response?.data;
      setError((typeof data === 'string' ? data.replace(/^Lỗi:\s*/, '') : data?.message) || t('pin.dialog.saveFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[1200] flex items-center justify-center bg-slate-900/50 p-3 sm:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget && !submitting) onClose(); }}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="pin-place-title"
        className="relative flex max-h-[94vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <h2 id="pin-place-title" className="flex items-center gap-2 text-lg font-extrabold text-slate-900">
              <MapPinned className="h-5 w-5 text-amber-600" /> {editDest ? t('pin.dialog.titleEdit') : t('pin.dialog.titleNew')}
            </h2>
            <p className="mt-0.5 text-[13px] text-slate-500">
              {t('pin.dialog.intro')}
            </p>
          </div>
          <button type="button" onClick={onClose} disabled={submitting} aria-label={t('pin.dialog.close')} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          <div className="flex gap-2 px-5 pt-4">
            <div className="flex flex-1 items-center rounded-xl border border-slate-200 px-3 focus-within:border-[#FF5645] focus-within:ring-2 focus-within:ring-[#FF5645]/20">
              <Search className="h-4 w-4 shrink-0 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => { setQuery(e.target.value); setMessage(''); }}
                onKeyDown={(e) => { if (e.key === 'Enter') locate(e); }}
                placeholder={t('pin.dialog.queryPlaceholder')}
                aria-label={t('pin.dialog.queryAria')}
                className="w-full bg-transparent px-2 py-2.5 text-sm outline-none"
              />
            </div>
            <button type="button" onClick={locate} disabled={!query.trim() || locating}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 text-sm font-bold text-slate-700 transition hover:border-[#FF5645] hover:text-[#FF5645] disabled:opacity-50">
              <LocateFixed className="h-4 w-4" /> {locating ? t('pin.dialog.locating') : t('pin.dialog.go')}
            </button>
          </div>
          {message && <p className="mx-5 mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{message}</p>}

          <div className="relative mx-5 mt-3 h-72 shrink-0 overflow-hidden rounded-xl border border-slate-200 sm:h-80">
            <MapContainer center={[center.lat, center.lng]} zoom={known ? 17 : 6} style={{ height: '100%', width: '100%' }} zoomControl>
              <ResilientTileLayer preset="google" />
              <MapBridge mapRef={mapRef} onMove={setCenter} />
            </MapContainer>
            {/* Ghim cố định giữa khung: mũi ghim chạm đúng tâm bản đồ */}
            <div className="pointer-events-none absolute left-1/2 top-1/2 z-[500] -translate-x-1/2 -translate-y-full" aria-hidden="true">
              <svg width="34" height="44" viewBox="0 0 34 44">
                <path d="M17 43C17 43 3 26.5 3 16.5a14 14 0 1 1 28 0C31 26.5 17 43 17 43z" fill="#f59e0b" stroke="#fff" strokeWidth="2.5" strokeDasharray="4 3" />
                <circle cx="17" cy="16.5" r="5.5" fill="#fff" />
              </svg>
            </div>
            <div className="pointer-events-none absolute left-1/2 top-1/2 z-[499] h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-600/40" aria-hidden="true" />
          </div>
          <p className="mx-5 mt-2 text-xs text-slate-500">
            {near ? <>{t('pin.dialog.near')} <span className="font-semibold text-slate-700">{near}</span> · </> : null}
            <span className="tabular-nums">{center.lat.toFixed(5)}, {center.lng.toFixed(5)}</span>
          </p>

          <div className="grid gap-3 px-5 pt-4 sm:grid-cols-[1fr_auto]">
            <label className="block text-sm font-semibold text-slate-700">
              {t('pin.dialog.name')}
              <input type="text" value={name} maxLength={MAX_NAME} autoFocus={!editDest}
                onChange={(e) => { setName(e.target.value); setError(''); }}
                placeholder={t('pin.dialog.namePlaceholder')} className={inputClass} />
            </label>
            {!editDest && days.length > 0 && (
              <label className="block text-sm font-semibold text-slate-700">
                {t('pin.dialog.addTo')}
                <select value={dayId ?? ''} onChange={(e) => setDayId(e.target.value)} className={inputClass}>
                  {days.map((d) => <option key={d.id} value={d.id}>{t('pin.dialog.dayOption', { n: d.dayNumber })}</option>)}
                </select>
              </label>
            )}
          </div>
          <div className="flex flex-wrap gap-2 px-5 pt-3" role="radiogroup" aria-label={t('pin.dialog.typeGroup')}>
            {TYPES.map((type) => (
              <button key={type} type="button" role="radio" aria-checked={itemType === type} onClick={() => setItemType(type)}
                className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${itemType === type ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
                {t(`pin.dialog.types.${type}`)}
              </button>
            ))}
          </div>

          <p className="mx-5 mt-4 flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-xs leading-5 text-slate-600">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
            {t('pin.dialog.privacy')}
          </p>
          {error && <p role="alert" className="mx-5 mt-3 text-sm font-medium text-red-600">{error}</p>}

          <div className="mt-auto flex justify-end gap-2 border-t border-slate-100 px-5 py-4">
            <button type="button" onClick={onClose} disabled={submitting} className="rounded-full px-5 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-100">{t('pin.dialog.cancel')}</button>
            <button type="submit" disabled={submitting || !name.trim()} className="tp-btn-primary px-5 py-2.5 text-sm disabled:cursor-not-allowed disabled:opacity-50">
              {submitting ? t('pin.dialog.saving') : editDest ? t('pin.dialog.save')
                : t('pin.dialog.addToDay', { n: days.find((d) => String(d.id) === String(dayId))?.dayNumber ?? '' })}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}
