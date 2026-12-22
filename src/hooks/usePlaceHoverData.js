import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { getDestPlaceId } from '../utils/place';
import { API_BASE_URL } from '../config/api';

// Dữ liệu cho thẻ xem nhanh địa điểm (PlaceHoverPreview): ảnh cover và hoạt động cộng đồng.
// Tách khỏi file component để Fast Refresh hoạt động (file .jsx chỉ nên export component).

const COVER_CHUNK_SIZE = 100; // khớp MAX_PLACE_IDS của PlaceCoverService

/**
 * Lấy ảnh cover của mọi Place trong chuyến đi bằng đúng 1 request (chia chunk nếu > 100 ID).
 * Backend chỉ trả ảnh Partner đã được Admin duyệt; Place không có ảnh sẽ không có key trong kết quả.
 * Trả về { covers: { [placeId]: url } }.
 */
export function usePlaceCovers(trip) {
  const [covers, setCovers] = useState({});
  const requestedRef = useRef(new Set());
  // Chỉ chặn setState khi component thật sự unmount. Không huỷ theo từng lần đổi idsKey:
  // ID đã đánh dấu "đã gửi" thì kết quả của nó phải được ghi lại, kể cả khi effect chạy lại
  // (React StrictMode chạy effect 2 lần ở dev; thêm địa điểm trong lúc request đang chạy).
  const aliveRef = useRef(true);
  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  const ids = [...new Set((trip?.tripDays || [])
    .flatMap((day) => (day.destinations || []).map(getDestPlaceId))
    .filter((id) => id != null))];
  const idsKey = ids.join(',');

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token || !idsKey) return undefined;

    const pending = idsKey.split(',').filter((id) => !requestedRef.current.has(id));
    if (pending.length === 0) return undefined;
    pending.forEach((id) => requestedRef.current.add(id));

    (async () => {
      for (let i = 0; i < pending.length; i += COVER_CHUNK_SIZE) {
        const chunk = pending.slice(i, i + COVER_CHUNK_SIZE);
        try {
          const { data } = await axios.get(`${API_BASE_URL}/api/v1/places/covers`, {
            params: { placeIds: chunk.join(',') },
            headers: { Authorization: `Bearer ${token}` },
          });
          if (aliveRef.current && data && typeof data === 'object') {
            setCovers((previous) => ({ ...previous, ...data }));
          }
        } catch (error) {
          // Cho phép thử lại ở lần đổi lịch trình tiếp theo.
          chunk.forEach((id) => requestedRef.current.delete(id));
          console.warn('Không tải được ảnh đại diện địa điểm:', error);
        }
      }
    })();
    return undefined;
  }, [idsKey]);

  return { covers };
}

/**
 * Hoạt động cộng đồng của các địa điểm trong chuyến đi (bài đăng, đánh giá; số mới trong 30 ngày).
 * 1 request cho cả chuyến đi; chỉ gọi lại khi danh sách tên địa điểm thay đổi.
 * Trả về { [placeName]: { posts, recentPosts, reviews, recentReviews, avgRating } }.
 */
export function usePlaceActivity(trip) {
  const [activity, setActivity] = useState({});
  const names = [...new Set((trip?.tripDays || [])
    .flatMap((day) => (day.destinations || []).map((dest) => String(dest?.placeName || '').trim()))
    .filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const namesKey = names.join('\u0001');

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token || !namesKey) return undefined;
    let cancelled = false;
    axios.post(`${API_BASE_URL}/api/v1/places/activity`, { names: namesKey.split('\u0001') }, {
      headers: { Authorization: `Bearer ${token}` },
    }).then(({ data }) => {
      if (!cancelled && data && typeof data === 'object') setActivity(data);
    }).catch((error) => {
      console.warn('Không tải được hoạt động cộng đồng của địa điểm:', error);
    });
    return () => { cancelled = true; };
  }, [namesKey]);

  return activity;
}
