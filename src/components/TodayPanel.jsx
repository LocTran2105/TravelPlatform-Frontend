import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, CalendarClock, CheckCircle2, ChevronDown, ChevronUp, Clock, Crosshair, Flag, LoaderCircle,
  MapPin, Navigation, PartyPopper, RefreshCw, Route, Sparkles, X,
} from 'lucide-react';
import axiosClient, { getApiError } from '../api/axiosClient';
import { buildGoogleMapsUrl } from '../utils/directions';
import { toast } from '../utils/toast';
import WeatherCard, { WeatherGlyph } from './WeatherCard';
import { t, getLocale, formatNumber } from '../i18n';

/**
 * Chế độ "Đang đi" (Today view) trong trang chuyến đi.
 *
 * - Hôm nay thuộc chuyến đi: tự hiện điểm kế tiếp, giờ đến dự kiến, nút chỉ đường, "Đã đến".
 * - Trễ kế hoạch: gợi ý sắp xếp lại các điểm CHƯA đến (backend dùng lại bộ tối ưu, xuất phát từ bây giờ).
 * - Ngoài ngày đi: hiện dòng nhắc + "Xem thử" (chọn ngày, giả lập giờ) để demo / tập dượt trước chuyến.
 */

const REFRESH_MS = 5 * 60 * 1000;
const LOCATION_KEY = 'today-use-location';
const TRAVEL_MODE = { MOTORBIKE: 'two-wheeler', CAR: 'driving', WALK: 'walking' };

const readFlag = (key) => { try { return localStorage.getItem(key) === '1'; } catch { return false; } };
const writeFlag = (key, on) => { try { localStorage.setItem(key, on ? '1' : '0'); } catch { /* bỏ qua */ } };

const formatDate = (iso) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString(getLocale(), { weekday: 'short', day: '2-digit', month: '2-digit' }) : '');
// Trễ: so giờ đến dự kiến với giờ đã đặt. Đến sớm quá 1 tiếng thì không nhắc (chỉ là chờ tới giờ).
const lateText = (minutes) => {
  if (minutes == null || minutes < -60) return null;
  if (minutes >= 5) return { text: t('tripExtras.today.late', { n: minutes }), tone: minutes >= 15 ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700' };
  if (minutes <= -5) return { text: t('tripExtras.today.early', { n: -minutes }), tone: 'bg-emerald-50 text-emerald-700' };
  return { text: t('tripExtras.today.onTime'), tone: 'bg-emerald-50 text-emerald-700' };
};
const pad2 = (n) => String(n).padStart(2, '0');
/**
 * Giờ mặc định khi xem thử một ngày: 30 phút trước giờ đã đặt sớm nhất của ngày (không sớm hơn 05:00),
 * chưa đặt giờ thì 07:30. Như vậy kết quả giống lúc đầu ngày đi thật, không phải "lúc này" (có thể là nửa đêm).
 */
const defaultPreviewTime = (trip, dayId) => {
  const day = (trip?.tripDays || []).find((d) => d.id === dayId);
  const starts = (day?.destinations || []).map((d) => plannedStart(d.timeRange)).filter((m) => m != null);
  if (starts.length === 0) return '07:30';
  const m = Math.max(5 * 60, Math.min(...starts) - 30);
  return `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`;
};
// Giờ đã đặt "14:00 - 15:00" -> phút bắt đầu
const plannedStart = (range) => {
  const m = /^\s*(\d{1,2}):(\d{2})/.exec(range || '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const toMinutes = (hhmm) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm || '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

function StopLateChip({ stop }) {
  const planned = plannedStart(stop.currentTime);
  const arrive = toMinutes(stop.arrive);
  const late = planned != null && arrive != null ? lateText(arrive - planned) : null;
  return late ? <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${late.tone}`}>{late.text}</span> : null;
}

export default function TodayPanel({ tripId, trip, canEdit, transport, onArrived, onApplied, weather = {} }) {
  // preview: { dayId, time } khi người dùng bấm "Xem thử" (ngoài ngày đi). null = theo hôm nay.
  const [preview, setPreview] = useState(null);
  const [useLocation, setUseLocation] = useState(() => readFlag(LOCATION_KEY));
  const [coords, setCoords] = useState(null);
  const [locating, setLocating] = useState(false);
  const [tick, setTick] = useState(0);
  const [result, setResult] = useState({ key: null, data: null, error: '' });
  const [showReplan, setShowReplan] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [applying, setApplying] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  // Lịch trình đổi (đã đến, kéo thả, đổi giờ...) thì tính lại
  const tripKey = useMemo(() => (trip?.tripDays || []).map((d) => `${d.id}:${(d.destinations || [])
    .map((x) => `${x.id}${x.isVisited ? 'v' : ''}@${x.timeRange || ''}`).join(',')}`).join('|'), [trip]);

  const body = useMemo(() => ({
    dayId: preview?.dayId ?? null,
    time: preview?.time || null,
    // Xem thử không dùng vị trí thật của máy (đang ở nhà, cách điểm đến hàng trăm km)
    latitude: !preview && useLocation && coords ? coords.lat : null,
    longitude: !preview && useLocation && coords ? coords.lng : null,
  }), [preview, useLocation, coords]);
  const requestKey = `${tripId}|${tripKey}|${JSON.stringify(body)}|${tick}`;
  const loading = result.key !== requestKey;
  const data = result.data;

  useEffect(() => {
    let cancelled = false;
    axiosClient.post(`/api/trips/${tripId}/itinerary/today`, body)
      .then((res) => { if (!cancelled) setResult({ key: requestKey, data: res.data, error: '' }); })
      .catch((err) => { if (!cancelled) setResult((prev) => ({ key: requestKey, data: prev.data, error: getApiError(err, t('tripExtras.today.loadFailed')) })); });
    return () => { cancelled = true; };
  }, [requestKey]); // eslint-disable-line react-hooks/exhaustive-deps -- requestKey đã gồm tripId + body + tick

  // Giờ thật: tự cập nhật mỗi 5 phút (giờ giả lập thì đứng yên). Tab đang ẩn thì nghỉ, quay lại mà đã cũ thì tính ngay.
  useEffect(() => {
    if (preview?.time) return undefined;
    let last = Date.now();
    const refreshIfDue = () => {
      if (document.hidden || Date.now() - last < REFRESH_MS) return;
      last = Date.now();
      setTick((n) => n + 1);
    };
    const timer = setInterval(refreshIfDue, 30 * 1000);
    document.addEventListener('visibilitychange', refreshIfDue);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshIfDue);
    };
  }, [preview?.time]);

  const locate = () => {
    if (!navigator.geolocation) { toast.error(t('tripExtras.today.noGeo')); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => { setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }); setLocating(false); },
      () => { setLocating(false); setUseLocation(false); writeFlag(LOCATION_KEY, false); toast.info(t('tripExtras.today.noPosition')); },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  };
  // Đã bật "dùng vị trí" từ lần trước: lấy vị trí khi mở trang và mỗi lần tự cập nhật
  useEffect(() => {
    if (!useLocation || !navigator.geolocation) return undefined;
    const id = setTimeout(locate, 0);
    return () => clearTimeout(id);
  }, [useLocation, tick]);

  const toggleLocation = () => {
    const next = !useLocation;
    setUseLocation(next);
    writeFlag(LOCATION_KEY, next);
    if (!next) setCoords(null);
  };

  const applyReplan = async () => {
    if (!data?.replan) return;
    setApplying(true);
    try {
      const times = data.replan.times || {};
      await axiosClient.post(`/api/trips/${tripId}/itinerary/optimize/apply`, {
        signature: data.signature,
        days: [{ dayId: data.dayId, destinationIds: data.replan.proposedOrder, times }],
      });
      toast.success(t('tripExtras.today.reordered'));
      setShowReplan(false);
      onApplied?.({ filledTimes: times });
    } catch (err) {
      if (err?.response?.status === 409) {
        toast.info(t('tripExtras.today.stale'));
        onApplied?.({ filledTimes: {} });
        setTick((n) => n + 1);
      } else {
        toast.error(getApiError(err, t('tripExtras.today.applyFailed')));
      }
    } finally {
      setApplying(false);
    }
  };

  const startPreview = () => {
    const firstDay = data?.days?.[0];
    if (!firstDay) return;
    setPreview({ dayId: firstDay.dayId, time: defaultPreviewTime(trip, firstDay.dayId) });
    setCollapsed(false);
  };

  if (!data) {
    return loading && !result.error ? null : result.error ? (
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
        {result.error}
        <button type="button" onClick={() => setTick((n) => n + 1)} className="tp-btn-ghost px-3 py-1.5 text-xs">{t('tripExtras.today.retry')}</button>
      </div>
    ) : null;
  }

  const active = data.status === 'ACTIVE' || data.status === 'DONE';
  const inactiveInfo = !active && !preview;

  // Ngoài ngày đi: một dòng nhắc gọn + nút xem thử
  if (inactiveInfo) {
    if (data.status === 'NO_DAYS') return null;
    return (
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <p className="flex items-center gap-2 text-sm font-semibold text-slate-600">
          <CalendarClock className="h-4 w-4 text-[#FF5645]" /> {data.message || t('tripExtras.today.autoOn')}
        </p>
        {data.days?.length > 0 && (
          <button type="button" onClick={startPreview}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:border-slate-400">
            <Sparkles className="h-3.5 w-3.5" /> {t('tripExtras.today.tryIt')}
          </button>
        )}
      </div>
    );
  }

  const next = data.next;
  const rest = (data.remaining || []).slice(1);
  const shownRest = showAll ? rest : rest.slice(0, 3);
  const nextLate = lateText(data.nextLateMinutes);
  const progress = data.totalCount > 0 ? Math.round((data.visitedCount / data.totalCount) * 100) : 0;
  const nextDay = (trip?.tripDays || []).find((d) => d.id === data.dayId);
  const nextDest = nextDay?.destinations?.find((d) => d.id === next?.destinationId);
  const directionsUrl = next?.latitude != null ? buildGoogleMapsUrl({
    origin: data.origin && data.origin.kind !== 'CURRENT' && !useLocation ? { lat: data.origin.latitude, lng: data.origin.longitude } : null,
    destination: { lat: next.latitude, lng: next.longitude },
    mode: TRAVEL_MODE[String(transport || '').toUpperCase()] || undefined,
  }) : null;

  return (
    <section className="mb-6 overflow-hidden rounded-3xl border border-[#FF5645]/25 bg-white shadow-sm" aria-label={t('tripExtras.today.mode')}>
      {/* Đầu thẻ */}
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 bg-orange-50 px-5 py-4">
        {preview ? (
          <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[11px] font-bold text-white">{t('tripExtras.today.preview')}</span>
        ) : (
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#FF5645] opacity-60" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#FF5645]" />
          </span>
        )}
        <div className="min-w-0">
          <p className="text-sm font-extrabold text-slate-900">
            {preview ? t('tripExtras.today.mode') : t('tripExtras.today.onTheGo')} · {t('tripExtras.today.dayN', { n: data.dayNumber })}{data.date ? ` · ${formatDate(data.date)}` : ''}
          </p>
          <p className="text-xs font-semibold text-slate-500">
            <Clock className="mr-1 inline h-3 w-3" />{data.now}{data.simulated && t('tripExtras.today.previewSuffix')} · {t('tripExtras.today.visited', { done: data.visitedCount, total: data.totalCount })}
          </p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          {preview && (
            <>
              <select value={preview.dayId ?? ''} onChange={(e) => {
                const dayId = Number(e.target.value);
                setPreview({ dayId, time: defaultPreviewTime(trip, dayId) });
              }}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700" aria-label={t('tripExtras.today.pickDay')}>
                {(data.days || []).map((d) => <option key={d.dayId} value={d.dayId}>{t('tripExtras.today.dayN', { n: d.dayNumber })}</option>)}
              </select>
              <input type="time" value={preview.time || ''} onChange={(e) => setPreview((p) => ({ ...p, time: e.target.value }))}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700" aria-label={t('tripExtras.today.simulateTime')} />
            </>
          )}
          {/* Xem thử: tính từ nơi ở / điểm vừa đến như lúc đang đi thật, không dùng vị trí hiện tại của máy */}
          {!preview && (
            <button type="button" onClick={toggleLocation} aria-pressed={useLocation}
              title={useLocation ? t('tripExtras.today.locationOn') : t('tripExtras.today.locationOff')}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold transition ${useLocation ? 'bg-sky-600 text-white' : 'border border-slate-200 text-slate-600 hover:border-slate-400'}`}>
              {locating ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Crosshair className="h-3.5 w-3.5" />} {t('tripExtras.today.location')}
            </button>
          )}
          <button type="button" onClick={() => setTick((n) => n + 1)} title={t('tripExtras.today.recalc')} className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button type="button" onClick={() => setCollapsed((c) => !c)} title={collapsed ? t('tripExtras.today.expand') : t('tripExtras.today.collapse')} className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100">
            {collapsed ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
          </button>
          {preview && (
            <button type="button" onClick={() => setPreview(null)}
              className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-3 py-1 text-xs font-bold text-white hover:bg-slate-700">
              <X className="h-3.5 w-3.5" /> {t('tripExtras.today.exitPreview')}
            </button>
          )}
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
          <div className="h-full rounded-full bg-[#FF5645] transition-all" style={{ width: `${progress}%` }} />
        </div>
      </div>

      {!collapsed && (
        <div className="space-y-4 p-5">
          {result.error && <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">{result.error}</p>}

          {data.status !== 'DONE' && !next ? (
            <p className="rounded-2xl bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-600">{data.message || t('tripExtras.today.nothingToDo')}</p>
          ) : data.status === 'DONE' || !next ? (
            <div className="flex items-center gap-3 rounded-2xl bg-emerald-50 px-4 py-4 text-emerald-800">
              <PartyPopper className="h-6 w-6 shrink-0" />
              <div>
                <p className="font-bold">{data.message || t('tripExtras.today.allDone')}</p>
                {data.end && <p className="text-sm">{t('tripExtras.today.endAt', { name: data.end.name })}</p>}
              </div>
            </div>
          ) : (
            <>
              {/* Ghi chú (vd. đang ở xa khu vực lịch trình nên tính từ nơi ở) */}
              {!data.behindSchedule && (data.warnings || []).map((w) => (
                <p key={w} className="rounded-xl bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600">{w}</p>
              ))}

              {/* Trễ kế hoạch */}
              {data.behindSchedule && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
                  <p className="flex items-center gap-2 text-sm font-bold text-amber-800">
                    <AlertTriangle className="h-4 w-4" />
                    {data.nextLateMinutes >= 15
                      ? t('tripExtras.today.runningLate', { n: data.nextLateMinutes })
                      : (data.warnings?.[0] || t('tripExtras.today.tight'))}
                  </p>
                  {data.replan ? (
                    <button type="button" onClick={() => setShowReplan((s) => !s)}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700">
                      <Route className="h-3.5 w-3.5" /> {showReplan ? t('tripExtras.today.hideReplan') : t('tripExtras.today.showReplan')}
                    </button>
                  ) : (
                    <p className="mt-1 text-xs text-amber-700">{t('tripExtras.today.alreadyBest')}</p>
                  )}
                </div>
              )}

              {/* Điểm kế tiếp */}
              <div className="rounded-2xl border border-slate-200 p-4">
                <p className="text-[11px] font-medium text-[#FF5645]">{t('tripExtras.today.next')}</p>
                <div className="mt-1 flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-xl font-extrabold text-slate-900">{next.name}</h3>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-600">
                      <span className="font-bold text-slate-900">{t('tripExtras.today.arriveAround', { time: next.arrive })}</span>
                      {next.travelMinutesFromPrev > 0 && (
                        <span>{t('tripExtras.today.travel', { min: next.travelMinutesFromPrev, km: formatNumber(next.distanceKmFromPrev, { maximumFractionDigits: 1 }) })}{data.origin ? (data.origin.kind === 'CURRENT' ? t('tripExtras.today.fromYou') : t('tripExtras.today.fromPlace', { name: data.origin.name })) : ''}</span>
                      )}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                      {next.currentTime && <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-600">{t('tripExtras.today.scheduled', { time: next.currentTime })}</span>}
                      {nextLate && <span className={`rounded-full px-2 py-0.5 font-bold ${nextLate.tone}`}>{nextLate.text}</span>}
                      {next.purposeLabel && <span className="rounded-full bg-sky-50 px-2 py-0.5 font-semibold text-sky-700">{next.purposeLabel}</span>}
                      {next.hours && <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-600">{next.hoursEstimated ? t('tripExtras.today.estimatedHours') : t('tripExtras.today.openHours')}{next.hours}</span>}
                      {next.start !== next.arrive && <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-600">{t('tripExtras.today.startAt', { time: next.start })}</span>}
                    </div>
                    {(next.warnings || []).map((w) => <p key={w} className="mt-1.5 text-xs font-semibold text-amber-700">{w}</p>)}
                    <WeatherCard weather={weather[String(next.destinationId)]} />
                  </div>
                  <div className="flex shrink-0 flex-col gap-2">
                    {directionsUrl && (
                      <a href={directionsUrl} target="_blank" rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 rounded-full bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-700">
                        <Navigation className="h-4 w-4" /> {t('tripExtras.today.directions')}
                      </a>
                    )}
                    {canEdit && nextDay && nextDest && (
                      <button type="button" onClick={() => onArrived?.(nextDay, nextDest)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#FF5645] px-4 py-2 text-sm font-bold text-white hover:bg-[#e94a3a]">
                        <CheckCircle2 className="h-4 w-4" /> {t('tripExtras.today.arrived')}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Đề xuất sắp xếp lại */}
              {showReplan && data.replan && (
                <div className="rounded-2xl border border-sky-200 bg-sky-50/60 p-4">
                  <p className="text-sm font-bold text-sky-900">{data.replan.summary}</p>
                  <p className="mt-0.5 text-xs text-sky-800">
                    {t('tripExtras.today.finishAround')} <strong>{data.replan.finishAfter}</strong> {t('tripExtras.today.insteadOf', { time: data.replan.finishBefore })}
                    {data.replan.savedMinutes > 0 ? t('tripExtras.today.earlierBy', { n: data.replan.savedMinutes }) : ''}.
                  </p>
                  <ol className="mt-3 space-y-1.5">
                    {data.replan.stops.map((s, i) => (
                      <li key={s.destinationId} className="flex items-center gap-2 text-sm">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-600 text-[11px] font-bold text-white">{i + 1}</span>
                        <span className="w-12 shrink-0 font-semibold tabular-nums text-slate-700">{s.arrive}</span>
                        <span className="min-w-0 flex-1 truncate font-semibold text-slate-900">{s.name}</span>
                        {s.fixedTime && <span className="text-[11px] font-semibold text-slate-500">{t('tripExtras.today.keepTime')}</span>}
                      </li>
                    ))}
                  </ol>
                  {canEdit ? (
                    <button type="button" onClick={applyReplan} disabled={applying}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-sky-600 px-4 py-2 text-xs font-bold text-white hover:bg-sky-700 disabled:opacity-60">
                      {applying ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />} {t('tripExtras.today.applyOrder')}
                    </button>
                  ) : (
                    <p className="mt-2 text-xs text-slate-500">{t('tripExtras.today.ownerOnly')}</p>
                  )}
                </div>
              )}

              {/* Các điểm sau đó */}
              {rest.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-bold text-slate-500">{t('tripExtras.today.upNext')}</p>
                  <ol className="space-y-1.5">
                    {shownRest.map((s) => (
                      <li key={s.destinationId} className="flex items-center gap-2 text-sm">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span className="w-12 shrink-0 font-semibold tabular-nums text-slate-700">{s.arrive}</span>
                        <span className="min-w-0 flex-1 truncate text-slate-800">{s.name}</span>
                        {weather[String(s.destinationId)]?.available && (
                          <span title={t('tripExtras.today.weatherAt', { label: weather[String(s.destinationId)].label, time: weather[String(s.destinationId)].time })}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                            <WeatherGlyph weather={weather[String(s.destinationId)]} className="h-3.5 w-3.5" />
                            {weather[String(s.destinationId)].temperature != null ? `${Math.round(weather[String(s.destinationId)].temperature)}°` : ''}
                          </span>
                        )}
                        <StopLateChip stop={s} />
                      </li>
                    ))}
                  </ol>
                  {rest.length > 3 && (
                    <button type="button" onClick={() => setShowAll((v) => !v)} className="mt-1.5 text-xs font-bold text-slate-500 hover:text-slate-800">
                      {showAll ? t('tripExtras.today.collapse') : t('tripExtras.today.showMore', { n: rest.length - 3 })}
                    </button>
                  )}
                </div>
              )}

              {data.finishAt && (
                <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <Flag className="h-3.5 w-3.5" /> {data.end ? t('tripExtras.today.returnTo', { name: data.end.name, time: data.finishAt }) : t('tripExtras.today.finishAt', { time: data.finishAt })}
                  {data.matrixSource === 'ESTIMATE' && t('tripExtras.today.estimated')}
                </p>
              )}
              {(data.unplaced || []).length > 0 && (
                <p className="text-xs text-slate-500">{t('tripExtras.today.unplaced', { names: data.unplaced.map((u) => u.name).join(', ') })}</p>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
