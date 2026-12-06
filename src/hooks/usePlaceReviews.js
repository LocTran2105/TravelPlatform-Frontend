import { useCallback, useRef, useState } from 'react';
import axiosClient, { getApiError } from '../api/axiosClient';
import { toast } from '../utils/toast';
import { t } from '../i18n';

const PAGE_SIZE = 5;
const EMPTY_STATS = { avg: 0, total: 0, distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 } };
const EMPTY = { name: '', items: [], page: 0, hasMore: false, stats: EMPTY_STATS, error: '', loading: false };

/**
 * Đánh giá của một địa điểm, tải theo trang. Thống kê sao lấy từ server nên luôn tính trên mọi đánh giá.
 *   load(name)  tải lại từ đầu (đổi địa điểm hoặc vừa gửi đánh giá)
 */
export default function usePlaceReviews() {
  const [state, setState] = useState(EMPTY);
  const requestRef = useRef(0); // bỏ kết quả của địa điểm đã rời đi

  const fetchPage = useCallback(async (name, page) => {
    const requestId = ++requestRef.current;
    setState((prev) => (page === 0 && prev.name !== name
      ? { ...EMPTY, name, loading: true }
      : { ...prev, loading: true, error: '' }));
    try {
      const { data } = await axiosClient.get('/api/place-reviews', { params: { locationName: name, page, size: PAGE_SIZE } });
      if (requestId !== requestRef.current) return;
      setState((prev) => {
        const seen = new Set(prev.items.map((r) => r.id));
        return {
          name, page, loading: false, error: '', hasMore: Boolean(data.hasMore),
          items: page === 0 ? data.items : [...prev.items, ...data.items.filter((r) => !seen.has(r.id))],
          stats: { avg: data.total > 0 ? Number(data.average).toFixed(1) : 0, total: data.total, distribution: data.distribution },
        };
      });
    } catch (err) {
      if (requestId !== requestRef.current) return;
      setState((prev) => ({ ...prev, loading: false, error: getApiError(err, t('place.reviews.loadFailed')) }));
    }
  }, []);

  const load = useCallback((name) => fetchPage(name, 0), [fetchPage]);
  const loadMore = () => fetchPage(state.name, state.page + 1);
  // Lỗi ở trang nào thì thử lại đúng trang đó
  const retry = () => fetchPage(state.name, state.items.length === 0 ? 0 : state.page + 1);

  const toggleLike = async (reviewId) => {
    if (!localStorage.getItem('token')) { toast.info(t('place.reviews.loginToLike')); return; }
    try {
      const { data } = await axiosClient.post(`/api/place-reviews/${reviewId}/like`, {});
      const liked = data === 'LIKED';
      setState((prev) => ({
        ...prev,
        items: prev.items.map((r) => (r.id === reviewId && r.likedByMe !== liked
          ? { ...r, likedByMe: liked, likesCount: Math.max(0, r.likesCount + (liked ? 1 : -1)) } : r)),
      }));
    } catch (err) {
      toast.error(getApiError(err, t('place.reviews.likeFailed')));
    }
  };

  return { ...state, load, loadMore, retry, toggleLike };
}
