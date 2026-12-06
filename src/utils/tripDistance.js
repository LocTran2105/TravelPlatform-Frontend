import { confirmDialog } from './dialog';
import { formatNumber, t } from '../i18n';

// Xa hơn mức này so với điểm đến của chuyến thì hỏi lại trước khi thêm.
// 100 km vẫn cho các chuyến đi trong ngày quen thuộc (Đà Nẵng – Hội An 25 km, Huế – Đà Nẵng ~80 km).
export const FAR_FROM_DESTINATION_KM = 100;

// Khung Việt Nam để Photon không trả về một "Sa Pa" ở nước khác
const VIETNAM_BBOX = '102.1,8.4,109.6,23.4';
const centers = new Map();

export function distanceKm(a, b) {
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** Tọa độ tâm điểm đến ("Sa Pa", "Đà Lạt, Lâm Đồng"...) qua Photon, nhớ theo tên. null nếu không tìm được. */
export function destinationCenter(destination) {
  const name = String(destination || '').trim();
  if (!name) return Promise.resolve(null);
  if (!centers.has(name)) {
    const params = new URLSearchParams({ q: name, limit: '1', bbox: VIETNAM_BBOX, osm_tag: 'place' });
    const request = fetch(`https://photon.komoot.io/api/?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const coords = data?.features?.[0]?.geometry?.coordinates;
        return coords ? { lat: coords[1], lng: coords[0] } : null;
      })
      .catch(() => null);
    centers.set(name, request);
    // Lỗi mạng: cho lần sau thử lại thay vì nhớ kết quả rỗng mãi
    request.then((center) => { if (!center) centers.delete(name); });
  }
  return centers.get(name);
}

/** Điểm mốc khi không định vị được tên điểm đến: địa điểm đầu tiên có tọa độ trong lịch trình. */
function firstTripPoint(trip) {
  const dest = (trip?.tripDays || []).flatMap((d) => d.destinations || [])
    .find((d) => d.latitude != null && d.longitude != null);
  return dest ? { lat: Number(dest.latitude), lng: Number(dest.longitude) } : null;
}

/**
 * Địa điểm sắp thêm có ở quá xa điểm đến của chuyến không? Xa thì hỏi lại người dùng.
 * Trả về true nếu được phép thêm (gần, không biết vị trí, hoặc người dùng chọn "Vẫn thêm").
 */
export async function confirmIfFarFromTrip(trip, place) {
  const lat = Number(place?.lat ?? place?.latitude);
  const lng = Number(place?.lng ?? place?.lon ?? place?.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || !trip) return true;
  const center = (await destinationCenter(trip.destination)) || firstTripPoint(trip);
  if (!center) return true;
  const km = distanceKm(center, { lat, lng });
  if (km < FAR_FROM_DESTINATION_KM) return true;
  const destination = trip.destination || t('shared.far.defaultDestination');
  return confirmDialog({
    title: t('shared.far.title'),
    message: t('shared.far.message', { place: place?.name || t('shared.far.place'), destination, km: formatNumber(Math.round(km)) }),
    tone: 'warning',
    icon: 'warning',
    confirmText: t('shared.far.confirm'),
    cancelText: t('shared.far.cancel'),
  });
}
