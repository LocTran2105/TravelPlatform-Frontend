import { useState, useEffect } from 'react';
import axios from 'axios';
import { Star, AlertCircle, CheckCircle2 } from 'lucide-react';
import { API_BASE_URL } from '../config/api';
import { avatarUrl } from '../utils/cover';
import { getApiError } from '../api/axiosClient';
import LoadError from './LoadError';
import { t } from '../i18n';

/**
 * Đánh giá chuyến đi của các thành viên đã tham gia (sau khi chuyến đi kết thúc).
 *   canReview : được gửi đánh giá (thành viên, không phải người chỉ xem, chuyến đã kết thúc)
 *   hint      : lý do chưa đánh giá được (vd. "Bạn có thể đánh giá khi chuyến đi kết thúc")
 */
const TripReviews = ({ tripId, canReview = false, hint = '' }) => {
  const [reviews, setReviews] = useState([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');

  // Form State
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  const token = localStorage.getItem('token');

  const fetchReviews = async (pageNumber) => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await axios.get(`${API_BASE_URL}/api/trips/${tripId}/reviews?page=${pageNumber}&size=5`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const { content, last } = res.data;
      
      if (pageNumber === 0) {
        setReviews(content);
      } else {
        setReviews((prev) => [...prev, ...content]);
      }
      
      setHasMore(!last);
      setPage(pageNumber);
    } catch (error) {
      setLoadError(getApiError(error, t('misc.reviews.loadFailed')));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    Promise.resolve().then(() => fetchReviews(0));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tải lại khi đổi chuyến đi
  }, [tripId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (rating === 0) {
      setMessage({ type: 'error', text: t('misc.reviews.pickStars') });
      return;
    }

    setIsSubmitting(true);
    setMessage({ type: '', text: '' });

    try {
      await axios.post(
        `${API_BASE_URL}/api/trips/${tripId}/reviews`,
        { rating, comment },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      setMessage({ type: 'success', text: t('misc.reviews.sent') });
      setRating(0);
      setComment('');
      
      // Load lại trang đầu tiên để thấy review mới nhất
      fetchReviews(0);
    } catch (error) {
      const data = error.response?.data;
      setMessage({ type: 'error', text: (typeof data === 'string' && data) || data?.message || t('misc.reviews.sendFailed') });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Hàm render sao tĩnh (cho danh sách review)
  const renderStars = (score) => {
    return [...Array(5)].map((_, index) => (
      <Star
        key={index}
        className={`h-4 w-4 ${index < score ? 'fill-amber-400 text-amber-400' : 'fill-slate-100 text-slate-200'}`}
      />
    ));
  };

  return (
    <div className="mt-10 border-t border-slate-100 pt-10">
      <h3 className="text-xl font-extrabold text-slate-900 mb-6">{t('misc.reviews.title')}</h3>

      {/* ================= FORM ĐÁNH GIÁ ================= */}
      {canReview ? (
        <form onSubmit={handleSubmit} className="mb-10 rounded-2xl border border-slate-200 bg-slate-50 p-6">
          <h4 className="font-semibold text-slate-800 mb-3">{t('misc.reviews.yourExperience')}</h4>
          
          {message.text && (
            <div className={`mb-4 flex items-center gap-2 rounded-xl p-3 text-sm font-medium ${message.type === 'error' ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-600'}`}>
              {message.type === 'error' ? <AlertCircle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
              {message.text}
            </div>
          )}

          {/* Chọn Sao */}
          <div className="flex gap-1 mb-4">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                type="button"
                key={star}
                onClick={() => setRating(star)}
                onMouseEnter={() => setHoverRating(star)}
                onMouseLeave={() => setHoverRating(0)}
                className="focus:outline-none transition-transform hover:scale-110"
              >
                <Star className={`h-8 w-8 ${star <= (hoverRating || rating) ? 'fill-amber-400 text-amber-400' : 'fill-white text-slate-300'}`} />
              </button>
            ))}
          </div>

          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder={t('misc.reviews.placeholder')}
            rows={3}
            maxLength={1000}
            className="w-full resize-none rounded-xl border border-slate-200 p-4 text-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
          />
          
          <div className="mt-3 flex justify-end">
            <button
              type="submit"
              disabled={isSubmitting || rating === 0}
              className="rounded-full bg-emerald-600 px-6 py-2 text-sm font-bold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
            >
              {isSubmitting ? t('misc.reviews.sending') : t('misc.reviews.send')}
            </button>
          </div>
        </form>
      ) : hint ? (
        <div className="mb-10 rounded-2xl bg-slate-50 p-6 text-center text-sm text-slate-500 border border-slate-100">
          {hint}
        </div>
      ) : null}

      {/* ================= DANH SÁCH ĐÁNH GIÁ ================= */}
      <div className="space-y-6">
        {loadError && reviews.length === 0 ? (
          <LoadError compact message={loadError} onRetry={() => fetchReviews(0)} />
        ) : reviews.length === 0 && !loading ? (
          <p className="text-center text-sm text-slate-500 italic py-5">{t('misc.reviews.none')}</p>
        ) : (
          reviews.map((review) => (
            <div key={review.id} className="flex gap-4 border-b border-slate-100 pb-6 last:border-0">
              {/* Avatar */}
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 font-bold text-emerald-700">
                {review.userAvatar ? (
                  <img src={avatarUrl(review.userAvatar)} loading="lazy" alt="avatar" className="h-full w-full rounded-full object-cover" />
                ) : (
                  review.userFullName?.charAt(0).toUpperCase()
                )}
              </div>
              
              {/* Nội dung */}
              <div className="flex-1">
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-slate-800">{review.userFullName}</span>
                  <span className="text-xs text-slate-400">
                    {new Date(review.createdAt).toLocaleDateString('vi-VN')}
                  </span>
                </div>
                <div className="flex gap-0.5 mb-2">{renderStars(review.rating)}</div>
                {review.comment && (
                  <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-wrap">{review.comment}</p>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {loadError && reviews.length > 0 && <LoadError compact message={loadError} onRetry={() => fetchReviews(page + 1)} />}

      {/* Nút Load More */}
      {!loadError && hasMore && reviews.length > 0 && (
        <div className="mt-8 flex justify-center">
          <button
            onClick={() => fetchReviews(page + 1)}
            disabled={loading}
            className="rounded-full border border-slate-200 bg-white px-6 py-2 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-50"
          >
            {loading ? t('misc.reviews.loading') : t('misc.reviews.more')}
          </button>
        </div>
      )}
    </div>
  );
};

export default TripReviews;