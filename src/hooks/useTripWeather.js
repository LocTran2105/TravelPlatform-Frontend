import { useEffect, useMemo, useState } from 'react';
import axiosClient from '../api/axiosClient';

/**
 * Thời tiết theo giờ tại từng điểm của lịch trình: { [destinationId]: WeatherAt }.
 *
 * Giờ tra cứu: giờ bắt đầu đã đặt của điểm (timeRange "14:00 - 15:00"); chưa đặt thì ước theo thứ tự
 * trong ngày (điểm 1 lúc 8h, mỗi điểm sau +1,5 giờ). Ngày: dayDate, hoặc ngày bắt đầu chuyến + (dayNumber - 1).
 * Chỉ gọi lại khi tập điểm / ngày / giờ thật sự đổi (1 request cho cả chuyến đi).
 */
// Giờ đã đặt làm tròn tới giờ gần nhất (08:08 -> 8h, 08:40 -> 9h) vì dự báo theo từng giờ
const plannedHour = (timeRange) => {
  const m = /^\s*(\d{1,2}):(\d{2})/.exec(timeRange || '');
  return m ? Math.min(23, Number(m[1]) + (Number(m[2]) >= 30 ? 1 : 0)) : null;
};

const addDays = (iso, days) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const dayDateOf = (trip, day) => {
  if (day?.dayDate) return String(day.dayDate).slice(0, 10);
  if (trip?.startDate && day?.dayNumber != null) return addDays(String(trip.startDate).slice(0, 10), day.dayNumber - 1);
  return null;
};

export default function useTripWeather(trip, routeDays) {
  const points = useMemo(() => {
    const daysById = new Map((trip?.tripDays || []).map((d) => [d.id, d]));
    const list = [];
    (routeDays || []).forEach((rd) => {
      const day = daysById.get(rd.id);
      const date = dayDateOf(trip, day);
      if (!date) return;
      rd.stops.forEach((s, index) => {
        const hour = plannedHour(s.dest?.timeRange) ?? Math.min(20, Math.round(8 + index * 1.5));
        list.push({ key: String(s.id), latitude: s.lat, longitude: s.lng, date, hour });
      });
    });
    return list;
  }, [trip, routeDays]);

  const requestKey = useMemo(() => points
    .map((p) => `${p.key}@${p.latitude.toFixed(3)},${p.longitude.toFixed(3)}#${p.date}T${p.hour}`).join('|'), [points]);
  const [result, setResult] = useState({ key: null, data: {} });

  useEffect(() => {
    if (!requestKey || !localStorage.getItem('token')) return undefined;
    let cancelled = false;
    axiosClient.post('/api/weather/points', { points })
      .then((res) => { if (!cancelled) setResult({ key: requestKey, data: res.data || {} }); })
      .catch(() => { /* thời tiết chỉ là thông tin thêm: lỗi thì không hiện hiệu ứng */ });
    return () => { cancelled = true; };
  }, [requestKey]); // eslint-disable-line react-hooks/exhaustive-deps -- requestKey đại diện cho points

  return { weather: result.data, loading: Boolean(requestKey) && result.key !== requestKey };
}
