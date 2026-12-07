import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { AnimatePresence, motion } from 'motion/react';
import {
  Camera, MapPin, Send, Heart, MessageCircle, Share2, X, MoreHorizontal, Pencil, Trash2, Flag, ChevronLeft, ChevronRight, Play, Route, Unlink, Globe2, Users, Handshake, Lock, Compass, Clock,
} from 'lucide-react';
import FollowButton from './FollowButton';
import SiteHeader from './site/SiteHeader';
import SocialAmbient from './site/SocialAmbient';
import CommentSection from './CommentSection';
import ReportDialog from './ReportDialog';
import PostTripCard from './PostTripCard';
import RecruitmentBanner from './RecruitmentBanner';
import { getMyTrips, removePostTrip } from '../api/postTripApi';
import { formatDateRange, visibilityInfo } from '../utils/trips';
import { formatCount, formatCountFull } from './formatCount';
import { API_BASE_URL } from '../config/api';
import { toast } from '../utils/toast';
import { searchPlaces } from '../utils/placeSearch';
import { confirmDialog } from '../utils/dialog';
import { avatarUrl, cloudinaryFit } from '../utils/cover';
import LoadError from './LoadError';
import { getApiError } from '../api/axiosClient';
import { t, withLabels } from '../i18n';
import TranslatableText from './TranslatableText';

const API = `${API_BASE_URL}/api`;

// ---------------------------------------------------------------------------
// Hằng số & hàm dùng chung
// ---------------------------------------------------------------------------

const VISIBILITY_OPTIONS = withLabels([
  { value: 'PUBLIC', Icon: Globe2 },
  { value: 'FOLLOWERS', Icon: Users },
  { value: 'FRIENDS', Icon: Handshake },
  { value: 'PRIVATE', Icon: Lock },
], 'community.visibility', 'value');

const getVisibility = (value) =>
  VISIBILITY_OPTIONS.find((o) => o.value === value) || VISIBILITY_OPTIONS[0];

// Giới hạn khi đăng bài. Backend cũng chặn MAX_FILES; tổng dung lượng khớp
// spring.servlet.multipart.max-request-size (đang là 50MB).
// Số bài tải mỗi lần cuộn (backend giới hạn tối đa 30).
const PAGE_SIZE = 10;

// Hai kiểu bảng tin: xếp hạng theo điểm (backend: sort=ranked) hoặc mới nhất.
const FEED_SORTS = withLabels([
  { value: 'ranked', Icon: Compass },
  { value: 'latest', Icon: Clock },
], 'community.sort', 'value');

const readStoredSort = () => {
  try {
    const saved = localStorage.getItem('feedSort');
    return FEED_SORTS.some((s) => s.value === saved) ? saved : 'ranked';
  } catch {
    return 'ranked';
  }
};
const MAX_FILES = 10;
const MAX_TOTAL_MB = 50;
const MAX_TOTAL_BYTES = MAX_TOTAL_MB * 1024 * 1024;

// Danh sách ảnh/video của bài theo đúng thứ tự đăng. Bản backend cũ chưa có
// "media" thì ghép từ imageUrls + videoUrls để vẫn hiển thị được.
const getMedia = (post) => {
  if (Array.isArray(post.media) && post.media.length > 0) return post.media;
  return [
    ...(post.imageUrls || []).map((url) => ({ url, type: 'IMAGE' })),
    ...(post.videoUrls || []).map((url) => ({ url, type: 'VIDEO' })),
  ];
};

const getToken = () => localStorage.getItem('token');

const authHeaders = () => {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
};

const readStoredUser = () => {
  try {
    const raw = localStorage.getItem('user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    localStorage.removeItem('user'); // dữ liệu hỏng thì bỏ đi, không làm sập trang
    return null;
  }
};

const errorMessage = (error) => {
  const data = error.response?.data;
  if (typeof data === 'string' && data) return data;
  if (data?.message) return data.message;
  return error.message;
};

const formatDate = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('vi-VN');
};


// ---------------------------------------------------------------------------
// Menu 3 chấm (chỉ hiện với bài của chính mình)
// ---------------------------------------------------------------------------

// Chủ bài: onEdit + onRemoveTrip (bài có lịch trình) + onDelete. Người khác (đã đăng nhập): chỉ onReport.
const PostMenu = ({ onEdit, onRemoveTrip, onDelete, onReport, reported = false }) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const handleClickOutside = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    const handleEscape = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={t('community.postOptions')}
        aria-haspopup="menu"
        aria-expanded={open}
        className="rounded-full p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
      >
        <MoreHorizontal className="h-5 w-5" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-9 z-20 w-44 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
        >
          {onEdit && (
            <button
              type="button"
              role="menuitem"
              onClick={() => { setOpen(false); onEdit(); }}
              className="flex w-full items-center gap-2.5 border-b border-slate-100 px-4 py-2.5 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Pencil className="h-4 w-4" /> {t('community.edit')}
            </button>
          )}
          {onRemoveTrip && (
            <button
              type="button"
              role="menuitem"
              onClick={() => { setOpen(false); onRemoveTrip(); }}
              className="flex w-full items-center gap-2.5 border-b border-slate-100 px-4 py-2.5 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Unlink className="h-4 w-4" /> {t('community.detachTrip')}
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              role="menuitem"
              onClick={() => { setOpen(false); onDelete(); }}
              className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm font-semibold text-red-600 hover:bg-red-50"
            >
              <Trash2 className="h-4 w-4" /> {t('community.deletePost')}
            </button>
          )}
          {onReport && (
            <button
              type="button"
              role="menuitem"
              disabled={reported}
              onClick={() => { setOpen(false); onReport(); }}
              className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-default disabled:text-slate-400 disabled:hover:bg-white"
            >
              <Flag className="h-4 w-4" /> {reported ? t('community.reported') : t('community.reportPost')}
            </button>
          )}
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Thư viện ảnh/video của một bài: vuốt hoặc bấm mũi tên để chuyển, nhấp đúp để thả tim
// ---------------------------------------------------------------------------

const SWIPE_THRESHOLD = 40; // px

const MediaGallery = ({ media, showHeart, onDoubleClick }) => {
  const [index, setIndex] = useState(0);
  const touchStartX = useRef(null);

  if (media.length === 0) return null;

  const current = Math.min(index, media.length - 1);
  const item = media[current];
  const multiple = media.length > 1;

  const go = (delta) => setIndex((current + delta + media.length) % media.length);
  const stop = (e) => e.stopPropagation(); // bấm mũi tên liên tục không được tính là nhấp đúp thả tim

  const handleKeyDown = (e) => {
    if (!multiple) return;
    if (e.key === 'ArrowLeft') go(-1);
    if (e.key === 'ArrowRight') go(1);
  };

  const handleTouchEnd = (e) => {
    if (touchStartX.current === null || !multiple) return;
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(dx) >= SWIPE_THRESHOLD) go(dx < 0 ? 1 : -1);
  };

  return (
    <div
      tabIndex={multiple ? 0 : undefined}
      onKeyDown={handleKeyDown}
      onTouchStart={(e) => { touchStartX.current = e.touches[0].clientX; }}
      onTouchEnd={handleTouchEnd}
      onDoubleClick={onDoubleClick}
      className={`relative mb-4 h-96 w-full select-none overflow-hidden rounded-2xl border border-slate-200 outline-none ${
        item.type === 'VIDEO' ? 'bg-black' : 'cursor-pointer bg-slate-100'
      }`}
    >
      {/* key={current}: đổi mục thì video cũ bị gỡ ra và dừng phát */}
      {item.type === 'VIDEO' ? (
        <video key={current} src={item.url} controls preload="metadata" className="h-full w-full object-contain" />
      ) : (
        <img key={current} src={cloudinaryFit(item.url, 1200)} loading="lazy" alt={t('community.photoN', { n: current + 1 })} className="h-full w-full object-cover" />
      )}

      {multiple && (
        <>
          <span className="absolute right-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-bold text-white">
            {current + 1}/{media.length}
          </span>

          <button
            type="button"
            onClick={() => go(-1)}
            onDoubleClick={stop}
            aria-label={t('community.prevPhoto')}
            className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-white/80 p-1.5 text-slate-800 shadow transition-colors hover:bg-white"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => go(1)}
            onDoubleClick={stop}
            aria-label={t('community.nextPhoto')}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-white/80 p-1.5 text-slate-800 shadow transition-colors hover:bg-white"
          >
            <ChevronRight className="h-5 w-5" />
          </button>

          <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center gap-1.5">
            {media.map((m, i) => (
              <span
                key={`${m.url}-${i}`}
                className={`h-1.5 rounded-full transition-all ${
                  i === current ? 'w-4 bg-white' : 'w-1.5 bg-white/60'
                }`}
              />
            ))}
          </div>
        </>
      )}

      {/* Tim to ở giữa (chỉ hiện khi nhấp đúp) */}
      {showHeart && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-black/10">
          <Heart className="animate-heart-pop h-24 w-24 fill-rose-500 text-rose-500 drop-shadow-2xl" />
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Ô xem trước một ảnh/video đã chọn trong form đăng bài
// ---------------------------------------------------------------------------

const AttachmentTile = ({ attachment, onRemove }) => {
  const isVideo = attachment.file.type.startsWith('video/');
  return (
    <div className="relative h-24 w-24 overflow-hidden rounded-xl border border-slate-200 shadow-sm">
      {isVideo ? (
        <>
          <video src={attachment.url} className="h-full w-full object-cover" muted />
          <span className="absolute bottom-1 left-1 flex items-center gap-0.5 rounded bg-black/60 px-1 py-0.5 text-[10px] font-bold text-white">
            <Play className="h-2.5 w-2.5 fill-white" /> Video
          </span>
        </>
      ) : (
        <img src={attachment.url} alt={t('community.preview')} className="h-full w-full object-cover" />
      )}
      <button
        type="button"
        onClick={() => onRemove(attachment.id)}
        aria-label={t('community.removeFile', { name: attachment.file.name })}
        className="absolute right-1 top-1 rounded-full bg-black/70 p-1 text-white transition-colors hover:bg-red-500"
      >
        <X className="h-3 w-3" />
      </button>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Hộp thoại chỉnh sửa bài (nội dung + quyền hiển thị)
// ---------------------------------------------------------------------------

const EditPostModal = ({ post, onClose, onSaved }) => {
  const [caption, setCaption] = useState(post.caption || '');
  const [visibility, setVisibility] = useState(post.visibility || 'PUBLIC');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const hasMedia = getMedia(post).length > 0;
  const canSave = !saving && (caption.trim().length > 0 || hasMedia);

  useEffect(() => {
    const handleEscape = (e) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [saving, onClose]);

  const handleSave = async () => {
    setSaving(true);
    setError('');
    try {
      const res = await axios.put(
        `${API}/posts/${post.id}`,
        { caption: caption.trim(), visibility },
        { headers: authHeaders() }
      );
      onSaved(res.data);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="tp-modal fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 px-4"
      onMouseDown={(e) => { if (e.target === e.currentTarget && !saving) onClose(); }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('community.editPost')}
        className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-slate-900">{t('community.editPost')}</h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label={t('common.action.close')}
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <textarea
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          rows={5}
          autoFocus
          placeholder={t('community.whatsOnMind')}
          className="w-full resize-none rounded-2xl border border-slate-200 p-3 text-base outline-none focus:border-[#FF5645]"
        />

        {hasMedia && (
          <p className="mt-2 text-xs text-slate-500">
            {t('community.mediaKept')}
          </p>
        )}

        <label className="mt-4 block text-sm font-semibold text-slate-600">
          {t('community.whoCanSeePost')}
          <select
            value={visibility}
            onChange={(e) => setVisibility(e.target.value)}
            className="mt-1.5 w-full cursor-pointer rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-semibold text-slate-700 outline-none focus:border-[#FF5645]"
          >
            {VISIBILITY_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </label>

        {error && (
          <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-600">
            {error}
          </p>
        )}

        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-full px-5 py-2 text-sm font-bold text-slate-600 hover:bg-slate-100"
          >
            {t('community.cancel')}
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={!canSave}
            className="rounded-full bg-slate-900 px-5 py-2 text-sm font-bold text-white transition-all hover:bg-slate-800 disabled:opacity-50"
          >
            {saving ? t('community.saving') : t('community.saveChanges')}
          </button>
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Trang Cộng đồng
// ---------------------------------------------------------------------------

/** Tim nhỏ bung ra quanh nút khi vừa bấm thích (không chạy với bài đã thích sẵn lúc tải trang). */
const HeartBurst = ({ liked }) => {
  const prev = useRef(liked);
  const [burst, setBurst] = useState(0);
  useEffect(() => {
    if (liked && !prev.current) setBurst((n) => n + 1);
    prev.current = liked;
  }, [liked]);
  return (
    <AnimatePresence>
      {burst > 0 && (
        <motion.span key={burst} className="tp-burst" initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ delay: 0.5, duration: 0.3 }}
          onAnimationComplete={() => setBurst(0)}>
          {Array.from({ length: 7 }, (_, i) => {
            const a = (i / 7) * Math.PI * 2;
            return (
              <motion.span key={i} className="absolute -ml-1.5 -mt-1.5" initial={{ x: 0, y: 0, scale: 0.3 }}
                animate={{ x: Math.cos(a) * 26, y: Math.sin(a) * 26, scale: [0.3, 1, 0.6] }} transition={{ duration: 0.55, ease: 'easeOut' }}>
                <Heart className="h-3 w-3 fill-current" />
              </motion.span>
            );
          })}
        </motion.span>
      )}
    </AnimatePresence>
  );
};

/** Chia sẻ bài viết: dùng bảng chia sẻ của thiết bị nếu có, không thì sao chép liên kết. */
const sharePost = async (post) => {
  const url = `${window.location.origin}/posts/${post.id}`;
  const text = post.caption ? `${post.authorName}: ${post.caption.slice(0, 120)}` : t('community.shareText', { name: post.authorName });
  try {
    if (navigator.share) { await navigator.share({ title: 'TravelPlatform', text, url }); return; }
    await navigator.clipboard.writeText(`${text}\n${url}`);
    toast.success(t('community.linkCopied'));
  } catch (error) {
    if (error?.name !== 'AbortError') toast.error(t('community.shareFailed'));
  }
};

// ---------------------------------------------------------------------------
// Chọn lịch trình để gắn vào bài (chỉ chuyến đi mình làm chủ, quyền hiển thị nào cũng được).
// Bài lưu BẢN CHỤP lịch trình + chi phí lúc đăng; ai xem được bài thì xem và sao chép được.
// ---------------------------------------------------------------------------
const isOwnTrip = (trip, user) =>
  Boolean(user && trip?.user && user.id != null && trip.user.id === user.id);

/** Chuyến đi mình làm chủ, mới nhất trước. */
const ownTripsOf = (trips, user) =>
  trips.filter((t) => isOwnTrip(t, user)).sort((a, b) => (b.id || 0) - (a.id || 0));

// containerRef bọc cả nút mở lẫn danh sách: bấm lại nút để đóng không bị mở lại ngay.
const TripPicker = ({ containerRef, trips, loading, error, selectedId, onSelect, onClose }) => {
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) onClose();
    };
    const handleEscape = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [containerRef, onClose]);

  return (
    <div className="absolute left-0 top-full z-50 mt-2 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
      <p className="border-b border-slate-100 px-4 py-2.5 text-xs font-medium text-slate-500">{t('community.pickTrip')}</p>
      <div className="max-h-72 overflow-y-auto">
        {loading && (
          <div className="flex justify-center py-5">
            <div className="h-5 w-5 animate-spin rounded-full border-2 border-slate-200 border-t-[#FF5645]" />
          </div>
        )}
        {!loading && error && <p className="px-4 py-3 text-sm text-red-600">{error}</p>}
        {!loading && !error && trips.length === 0 && (
          <p className="px-4 py-3 text-sm text-slate-500">
            {t('community.noTripsYet')} <Link to="/plan" className="font-semibold text-[#FF5645] hover:underline">{t('community.planNow')}</Link>
          </p>
        )}
        {!loading && !error && trips.map((trip) => {
          const vis = visibilityInfo(trip.visibility);
          const VisIcon = vis.Icon;
          return (
            <button
              key={trip.id}
              type="button"
              onClick={() => onSelect(trip)}
              className={`flex w-full items-start gap-3 border-b border-slate-50 px-4 py-3 text-left last:border-0 hover:bg-orange-50 ${
                selectedId === trip.id ? 'bg-orange-50' : ''
              }`}
            >
              <Route className="mt-0.5 h-4 w-4 shrink-0 text-[#FF5645]" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-slate-800">{trip.title}</p>
                <p className="flex items-center gap-1 truncate text-xs text-slate-500">
                  <VisIcon className="h-3 w-3 shrink-0" /> {vis.label} • {formatDateRange(trip.startDate, trip.endDate)}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

const Community = () => {
  const [user, setUser] = useState(readStoredUser);
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingPost, setEditingPost] = useState(null);
  const [reportTarget, setReportTarget] = useState(null);          // { type, id, label } đang báo cáo
  const [reportedPostIds, setReportedPostIds] = useState(() => new Set());

  // Phân trang: nextCursor = id bài cuối của trang đã tải, gửi lại làm "before"
  const [feedSort, setFeedSort] = useState(readStoredSort);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState(false);
  const [feedError, setFeedError] = useState('');
  const feedVersion = useRef(0);   // tăng mỗi lần tải lại từ đầu -> bỏ kết quả "trang thêm" của lần cũ
  const sentinelRef = useRef(null);
  const loadMoreRef = useRef(() => {});

  // Form đăng bài
  const [caption, setCaption] = useState('');
  // Nhiều ảnh/video: mỗi phần tử { id, file, url xem trước }
  const [attachments, setAttachments] = useState([]);
  const [fileError, setFileError] = useState('');
  const attachmentsRef = useRef([]);
  const [visibility, setVisibility] = useState('PUBLIC');
  const [isPosting, setIsPosting] = useState(false);
  const fileInputRef = useRef(null);

  // Lịch trình gắn vào bài (chỉ chuyến đi mình làm chủ, không Riêng tư)
  const location = useLocation();
  const navigate = useNavigate();
  const [attachedTrip, setAttachedTrip] = useState(null);
  const [tripPickerOpen, setTripPickerOpen] = useState(false);
  const [myTrips, setMyTrips] = useState(null);          // null = chưa tải
  const [tripsLoading, setTripsLoading] = useState(false);
  const [tripsError, setTripsError] = useState('');
  const tripBoxRef = useRef(null);

  // Vị trí (Photon API)
  const [locationName, setLocationName] = useState('');
  const [latitude, setLatitude] = useState(null);
  const [longitude, setLongitude] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const locationBoxRef = useRef(null);

  // Lưu trạng thái xem bài viết nào đang mở bảng bình luận
  const [openComments, setOpenComments] = useState({}); 

  const toggleCommentSection = (postId) => {
    setOpenComments(prev => ({ ...prev, [postId]: !prev[postId] }));
  };

  // --- Tải bảng tin (phân trang) ----------------------------------------------
  // PHẢI gửi token: không có token thì backend coi là khách → không biết
  // đâu là bài của mình, không tính được quan hệ (Bạn bè / Theo dõi...) và
  // không trả các bài FOLLOWERS / FRIENDS / PRIVATE.
  // cursor: chuỗi nextCursor của trang trước, gửi lại NGUYÊN VĂN (không tự đọc / ghép).
  const requestPage = async (sort, cursor) => {
    const params = { size: PAGE_SIZE, sort, ...(cursor ? { cursor } : {}) };
    const load = (headers) => axios.get(`${API}/posts`, { headers, params });
    let response;
    try {
      response = await load(authHeaders());
    } catch (err) {
      // Token hết hạn → thử lại với tư cách khách thay vì để trang trống
      if (getToken() && [401, 403].includes(err.response?.status)) {
        response = await load({});
      } else {
        throw err;
      }
    }
    const data = response.data;
    // Backend cũ (chưa phân trang) trả mảng: coi như một trang duy nhất.
    if (Array.isArray(data)) return { items: data, hasMore: false, nextCursor: null };
    return {
      items: data?.items ?? data?.content ?? [],
      hasMore: Boolean(data?.hasMore),
      nextCursor: data?.nextCursor ?? null,
    };
  };

  // Tải lại từ trang đầu (lần vào trang, sau khi đăng bài...)
  const fetchPosts = async (sort = feedSort) => {
    const version = ++feedVersion.current;
    try {
      const page = await requestPage(sort, null);
      if (version !== feedVersion.current) return; // đã có lần tải mới hơn
      setPosts(page.items);
      setFeedError('');
      setHasMore(page.hasMore);
      setNextCursor(page.nextCursor);
      setLoadMoreError(false);
    } catch (error) {
      if (version === feedVersion.current) setFeedError(getApiError(error, t('community.feedFailed')));
    } finally {
      if (version === feedVersion.current) setLoading(false);
    }
  };

  // Tải trang kế tiếp và NỐI vào cuối danh sách
  const loadMore = async () => {
    if (loadingMore || !hasMore || !nextCursor) return;
    const version = feedVersion.current;
    setLoadingMore(true);
    setLoadMoreError(false);
    try {
      const page = await requestPage(feedSort, nextCursor);
      if (version !== feedVersion.current) return; // feed vừa được tải lại, bỏ trang cũ
      setPosts((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...page.items.filter((p) => !seen.has(p.id))]; // chống trùng bài
      });
      setHasMore(page.hasMore);
      setNextCursor(page.nextCursor);
    } catch (error) {
      console.error('Lỗi tải thêm bài viết:', error);
      if (version === feedVersion.current) setLoadMoreError(true);
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    loadMoreRef.current = loadMore;
  });

  // Cuộn gần cuối danh sách thì tự tải trang kế (cách đáy 400px).
  // Tạo lại observer sau mỗi trang để trường hợp trang ngắn, phần tử mốc vẫn
  // đang hiện trên màn hình thì vẫn tiếp tục tải.
  useEffect(() => {
    const node = sentinelRef.current;
    if (!hasMore || loadMoreError || !node || typeof IntersectionObserver === 'undefined') {
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadMoreRef.current();
      },
      { rootMargin: '400px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, loadMoreError, posts.length]);

  // Đổi tab "Dành cho bạn" / "Mới nhất": tải lại từ đầu theo kiểu mới.
  const changeSort = (next) => {
    if (next === feedSort) return;
    try {
      localStorage.setItem('feedSort', next);
    } catch {
      /* không lưu được thì thôi, chỉ mất lựa chọn ở lần sau */
    }
    setFeedSort(next);
    setPosts([]);
    setHasMore(false);
    setNextCursor(null);
    setLoadMoreError(false);
    setLoading(true);
    fetchPosts(next);
  };

  // Đồng bộ lại feed từ đầu sau thao tác theo dõi / sửa bài. Nếu người dùng
  // đã cuộn qua nhiều trang thì chỉ cập nhật tại chỗ (đã làm ở nơi gọi), tránh
  // làm danh sách đang đọc bị co lại.
  const resyncFeed = () => {
    if (posts.length <= PAGE_SIZE) fetchPosts();
  };

  useEffect(() => {
    // Gọi sau một microtask: fetchPosts đặt state loading, không chạy đồng bộ trong thân effect
    Promise.resolve().then(() => fetchPosts());

    // Lấy user thật từ server (localStorage có thể thiếu username)
    if (getToken()) {
      axios
        .get(`${API}/users/profile`, { headers: authHeaders() })
        .then((res) => setUser(res.data))
        .catch(() => { /* giữ user từ localStorage */ });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- Tìm địa điểm: cùng bộ tìm với trang chuyến đi (utils/placeSearch) -----------
  // Địa điểm trong DB (đã xác minh / đã có trong lịch trình) ra trước, nên bài check-in gắn đúng tên + tọa độ
  // mà trang chi tiết chuyến đi dùng -> bài hiện ở tab "Bài đăng" của địa điểm đó.
  useEffect(() => {
    const controller = new AbortController();

    const fetchPlaces = async () => {
      if (searchQuery.trim().length < 2) {
        setSuggestions([]);
        return;
      }
      setIsSearching(true);
      try {
        const places = await searchPlaces({ q: searchQuery, signal: controller.signal });
        if (!controller.signal.aborted) setSuggestions(places);
      } catch (err) {
        if (!controller.signal.aborted && err?.name !== 'CanceledError') console.error(err);
      } finally {
        if (!controller.signal.aborted) setIsSearching(false);
      }
    };

    const timer = setTimeout(() => {
      if (showDropdown) fetchPlaces();
    }, 400);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [searchQuery, showDropdown]);

  // Bấm ra ngoài ô địa điểm thì đóng danh sách gợi ý
  useEffect(() => {
    if (!showDropdown) return undefined;
    const handleClickOutside = (e) => {
      if (locationBoxRef.current && !locationBoxRef.current.contains(e.target)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showDropdown]);

  const handleSelectPlace = (place) => {
    setLocationName(place.name);
    setLatitude(place.lat);
    setLongitude(place.lon);
    setSearchQuery('');
    setSuggestions([]);
    setShowDropdown(false);
  };

  // --- Gắn lịch trình --------------------------------------------------------
  const loadMyTrips = async () => {
    setTripsLoading(true);
    setTripsError('');
    try {
      setMyTrips(ownTripsOf(await getMyTrips(), user));
    } catch (error) {
      setTripsError(t('community.tripsFailed', { error: errorMessage(error) }));
    } finally {
      setTripsLoading(false);
    }
  };

  const openTripPicker = () => {
    setTripPickerOpen((open) => !open);
    if (myTrips === null && !tripsLoading) loadMyTrips();
  };

  const handleSelectTrip = (trip) => {
    setAttachedTrip(trip);
    setTripPickerOpen(false);
  };

  // Bấm "Đăng lên cộng đồng" ở trang chuyến đi -> mở trang này với chuyến đi đã gắn sẵn
  const attachTripId = location.state?.attachTripId;
  useEffect(() => {
    if (!attachTripId || !user) return;
    // Xóa state để tải lại trang / quay lại không gắn lần nữa
    navigate(location.pathname, { replace: true, state: null });
    // Không hủy khi effect chạy lại: navigate ở trên làm attachTripId đổi thành undefined ngay.
    getMyTrips()
      .then((all) => {
        const trips = ownTripsOf(all, user);
        setMyTrips(trips);
        const trip = trips.find((t) => String(t.id) === String(attachTripId));
        if (trip) setAttachedTrip(trip);
      })
      .catch((error) => toast.error(t('community.attachTripFailed', { error: errorMessage(error) })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attachTripId]);

  // --- Chọn / bỏ file -------------------------------------------------------
  useEffect(() => {
    attachmentsRef.current = attachments;
  }, [attachments]);

  // Rời trang thì giải phóng toàn bộ URL xem trước
  useEffect(() => {
    return () => {
      attachmentsRef.current.forEach((a) => URL.revokeObjectURL(a.url));
    };
  }, []);

  const handleFilesChange = (e) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = ''; // để chọn lại đúng file vừa bỏ vẫn nhận
    if (picked.length === 0) return;

    let message = '';
    const next = [...attachments];
    let totalBytes = next.reduce((sum, a) => sum + a.file.size, 0);

    for (const file of picked) {
      if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) {
        message = t('community.onlyMedia');
        continue;
      }
      const duplicated = next.some(
        (a) => a.file.name === file.name && a.file.size === file.size && a.file.lastModified === file.lastModified
      );
      if (duplicated) continue;
      if (next.length >= MAX_FILES) {
        message = t('community.maxFiles', { n: MAX_FILES });
        break;
      }
      if (totalBytes + file.size > MAX_TOTAL_BYTES) {
        message = t('community.maxSize', { n: MAX_TOTAL_MB });
        continue;
      }
      totalBytes += file.size;
      next.push({
        id: `${file.name}-${file.size}-${file.lastModified}`,
        file,
        url: URL.createObjectURL(file),
      });
    }

    setAttachments(next);
    setFileError(message);
  };

  const handleRemoveFile = (id) => {
    setAttachments((prev) => {
      const target = prev.find((a) => a.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((a) => a.id !== id);
    });
    setFileError('');
  };

  const clearAttachments = () => {
    attachmentsRef.current.forEach((a) => URL.revokeObjectURL(a.url));
    setAttachments([]);
    setFileError('');
  };

  // --- Đăng bài -------------------------------------------------------------
  const handleCreatePost = async (e) => {
    e.preventDefault();
    if (!caption.trim() && attachments.length === 0 && !attachedTrip) return;

    if (!getToken()) {
      toast.info(t('community.loginToPost'));
      return;
    }

    setIsPosting(true);
    const formData = new FormData();
    formData.append('caption', caption);
    formData.append('visibility', visibility);
    if (locationName) formData.append('locationName', locationName);
    if (latitude !== null) formData.append('latitude', latitude);
    if (longitude !== null) formData.append('longitude', longitude);
    if (attachedTrip) formData.append('tripId', attachedTrip.id);
    // Cùng một khóa 'files' cho từng file: backend nhận List<MultipartFile>, giữ đúng thứ tự chọn.
    attachments.forEach((a) => formData.append('files', a.file));

    try {
      // Không tự đặt Content-Type: để trình duyệt thêm boundary cho multipart
      await axios.post(`${API}/posts`, formData, { headers: authHeaders() });

      setCaption('');
      setLocationName('');
      setLatitude(null);
      setLongitude(null);
      setVisibility('PUBLIC');
      setAttachedTrip(null);
      clearAttachments();
      fetchPosts();
    } catch (error) {
      toast.error(t('community.postFailed', { error: errorMessage(error) }));
    } finally {
      setIsPosting(false);
    }
  };

  // --- Thích / bỏ thích -------------------------------------------------------
  const [heartAnimations, setHeartAnimations] = useState({});
  const likeInFlight = useRef(new Set()); // chặn bấm liên tục khi request trước chưa xong

  const patchPost = (postId, changes) =>
    setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, ...changes } : p)));

  const handleToggleLike = async (postId, currentIsLiked) => {
    if (!getToken()) {
      toast.info(t('community.loginToAct'));
      return;
    }
    if (likeInFlight.current.has(postId)) return;

    const snapshot = posts.find((p) => p.id === postId);
    if (!snapshot) return;
    const previous = { isLikedByMe: Boolean(snapshot.isLikedByMe), likeCount: snapshot.likeCount || 0 };

    likeInFlight.current.add(postId);

    // Cập nhật giao diện ngay cho mượt
    patchPost(postId, {
      isLikedByMe: !currentIsLiked,
      likeCount: Math.max(0, previous.likeCount + (currentIsLiked ? -1 : 1)),
    });

    try {
      const url = `${API}/social/likes/POST/${postId}`;
      const res = currentIsLiked
        ? await axios.delete(url, { headers: authHeaders() })
        : await axios.post(url, {}, { headers: authHeaders() });

      // Server trả số tim thật -> đồng bộ lại (có người khác vừa thích / bỏ thích cũng đúng)
      if (typeof res.data?.likeCount === 'number') {
        patchPost(postId, { likeCount: res.data.likeCount, isLikedByMe: Boolean(res.data.liked) });
      }
    } catch (error) {
      console.error('Lỗi khi tương tác:', error);
      patchPost(postId, previous); // hoàn lại đúng trạng thái trước đó
      const status = error.response?.status;
      if (status === 401) {
        toast.info(t('community.sessionExpired'));
      } else if (status === 404) {
        toast.error(t('community.postUnavailable'));
        fetchPosts();
      }
    } finally {
      likeInFlight.current.delete(postId);
    }
  };

  // Nhấp đúp vào ảnh: hiện tim to; chưa thích thì thích (đã thích rồi chỉ hiện hiệu ứng)
  const handleDoubleClickLike = (postId, currentIsLiked) => {
    if (!getToken()) {
      toast.info(t('community.loginToAct'));
      return;
    }
    setHeartAnimations((prev) => ({ ...prev, [postId]: true }));
    setTimeout(() => {
      setHeartAnimations((prev) => ({ ...prev, [postId]: false }));
    }, 800);

    if (!currentIsLiked) {
      handleToggleLike(postId, false);
    }
  };

  // Khu vực bình luận báo lại tổng số -> cập nhật số trên nút (kể cả khi
  // người khác vừa bình luận / xóa).
  const handleCommentCountChange = (postId, total) => {
    setPosts((prev) =>
      prev.map((p) => (p.id === postId && p.commentCount !== total ? { ...p, commentCount: total } : p))
    );
  };

  // --- Sửa / xóa bài --------------------------------------------------------
  const handlePostSaved = (updated) => {
    setPosts((prev) => prev.map((p) => (p.id === updated.id ? { ...p, ...updated } : p)));
    setEditingPost(null);
    resyncFeed(); // quyền mới có thể làm bài ẩn/hiện với người khác → đồng bộ lại
  };

  const handleDeletePost = async (post) => {
    if (!(await confirmDialog({
      title: t('community.deleteTitle'),
      message: t('community.deleteMessage'),
      tone: 'danger', icon: 'trash', confirmText: t('community.deleteConfirm'),
    }))) return;
    try {
      await axios.delete(`${API}/posts/${post.id}`, { headers: authHeaders() });
      setPosts((prev) => prev.filter((p) => p.id !== post.id));
    } catch (error) {
      toast.error(t('community.deleteFailed', { error: errorMessage(error) }));
    }
  };

  // --- Lịch trình trong bài: gỡ / cập nhật ---------------------------------
  const replacePost = (updated) => {
    if (!updated?.id) return;
    setPosts((prev) => prev.map((p) => (p.id === updated.id ? { ...p, ...updated } : p)));
  };

  const handleRemoveTrip = async (post) => {
    if (!(await confirmDialog({
      title: t('community.detachTitle'),
      message: t('community.detachMessage'),
      tone: 'warning', icon: 'unlink', confirmText: t('community.detachTrip'),
    }))) return;
    try {
      replacePost(await removePostTrip(post.id));
      toast.success(t('community.detached'));
    } catch (error) {
      toast.error(t('community.detachFailed', { error: errorMessage(error) }));
    }
  };

  // --- Theo dõi / hủy theo dõi từ bài viết ---------------------------------
  // Cập nhật mọi bài của cùng tác giả để badge đổi ngay, rồi đồng bộ lại
  // (theo dõi/hủy theo dõi có thể làm hiện/ẩn bài FOLLOWERS / FRIENDS).
  const handleFollowChange = (authorUsername, isNowFollowing) => {
    setPosts((prev) =>
      prev.map((p) =>
        p.authorUsername === authorUsername ? { ...p, followedByMe: isNowFollowing } : p
      )
    );
    resyncFeed();
  };

  const isOwnPost = (post) =>
    post.relationship === 'SELF' ||
    Boolean(user?.username && user.username === post.authorUsername);

  // -------------------------------------------------------------------------

  return (
    <div className="tp-site relative min-h-screen w-full !bg-slate-50 text-slate-900 antialiased">
      <style>{`
          @keyframes heart-pop {
            0% { transform: scale(0); opacity: 0; }
            15% { transform: scale(1.2); opacity: 0.9; }
            30% { transform: scale(0.95); opacity: 1; }
            45% { transform: scale(1); opacity: 1; }
            80% { transform: scale(1); opacity: 1; }
            100% { transform: scale(1.5); opacity: 0; }
          }
          .animate-heart-pop {
            animation: heart-pop 0.8s ease-in-out forwards;
          }
        `}</style>

      <SiteHeader user={user} />
      <SocialAmbient />

      <main className="relative z-10 mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <motion.div className="mb-6" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45 }}>
          <h1 className="text-3xl font-bold text-slate-900">{t('community.title')}</h1>
          <p className="mt-1 text-sm text-slate-500">{t('community.subtitle')}</p>
        </motion.div>

        {/* Bài tuyển kiểm duyệt viên được quản trị viên ưu tiên (chỉ hiện khi có) */}
        <RecruitmentBanner className="mb-6" />

        {/* ================= FORM ĐĂNG BÀI ================= */}
        {user && (
          <motion.div className="tp-composer mb-8 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
            initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08, duration: 0.5 }}>
            <form onSubmit={handleCreatePost}>
              <div className="flex gap-4">
                <span className="tp-ring-avatar h-fit flex-shrink-0">
                  <span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-white text-sm font-bold text-slate-800">
                    {user.avatar ? <img src={avatarUrl(user.avatar)} loading="lazy" alt="" className="h-full w-full object-cover" /> : user.fullName?.charAt(0).toUpperCase()}
                  </span>
                </span>
                <textarea
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder={t('community.composePlaceholder')}
                  className="w-full resize-none bg-transparent pt-2 text-base outline-none placeholder:text-slate-400"
                  rows="2"
                />
              </div>

              {/* Xem trước ảnh/video (nhiều file) */}
              {attachments.length > 0 && (
                <div className="ml-14 mt-3">
                  <div className="flex flex-wrap gap-2">
                    {attachments.map((a) => (
                      <AttachmentTile key={a.id} attachment={a} onRemove={handleRemoveFile} />
                    ))}
                  </div>
                  <p className="mt-2 text-xs text-slate-500">
                    {t('community.fileCount', { n: attachments.length, max: MAX_FILES })}
                  </p>
                </div>
              )}
              {fileError && (
                <p role="alert" className="ml-14 mt-2 text-xs font-semibold text-red-600">{fileError}</p>
              )}

              {/* Lịch trình đã gắn */}
              {attachedTrip && (
                <div className="ml-14 mt-3 flex items-center gap-3 rounded-xl border border-orange-100 bg-orange-50 px-3 py-2">
                  <Route className="h-4 w-4 shrink-0 text-[#FF5645]" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-slate-800">{attachedTrip.title}</p>
                    <p className="truncate text-xs text-slate-500">
                      {formatDateRange(attachedTrip.startDate, attachedTrip.endDate)}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {t('community.attachedNote')}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={t('community.removeTrip')}
                    onClick={() => setAttachedTrip(null)}
                    className="shrink-0 text-slate-400 hover:text-red-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              {/* Thanh công cụ (chỉ MỘT khối, trước đây bị lặp 2 lần) */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-slate-500 transition-colors hover:bg-slate-100"
                  >
                    <Camera className="h-4 w-4 text-emerald-500" /> {t('community.media')}
                  </button>
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFilesChange}
                    className="hidden"
                    accept="image/*,video/*"
                    multiple
                  />

                  {/* Gắn lịch trình */}
                  <div className="relative" ref={tripBoxRef}>
                    <button
                      type="button"
                      onClick={openTripPicker}
                      aria-expanded={tripPickerOpen}
                      className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold transition-colors ${
                        attachedTrip ? 'bg-orange-50 text-[#E04B3B]' : 'text-slate-500 hover:bg-slate-100'
                      }`}
                    >
                      <Route className="h-4 w-4 text-[#FF5645]" /> {t('community.itinerary')}
                    </button>
                    {tripPickerOpen && (
                      <TripPicker
                        containerRef={tripBoxRef}
                        trips={myTrips || []}
                        loading={tripsLoading}
                        error={tripsError}
                        selectedId={attachedTrip?.id}
                        onSelect={handleSelectTrip}
                        onClose={() => setTripPickerOpen(false)}
                      />
                    )}
                  </div>

                  {/* Tìm địa điểm */}
                  <div className="relative" ref={locationBoxRef}>
                    {locationName ? (
                      <div className="flex items-center gap-1.5 rounded-full border border-red-100 bg-red-50 px-3 py-1.5 text-sm font-semibold text-[#FF5645]">
                        <MapPin className="h-4 w-4" />
                        <span>{locationName}</span>
                        <button
                          type="button"
                          aria-label={t('community.removePlace')}
                          onClick={() => { setLocationName(''); setLatitude(null); setLongitude(null); }}
                          className="ml-1 hover:text-red-700"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="relative z-10 flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-semibold text-slate-600 transition-colors focus-within:border-[#FF5645] focus-within:bg-white">
                        <MapPin className="h-4 w-4 text-[#FF5645]" />
                        <input
                          type="text"
                          placeholder="Check-in..."
                          value={searchQuery}
                          onChange={(e) => { setSearchQuery(e.target.value); setShowDropdown(true); }}
                          onFocus={() => setShowDropdown(true)}
                          className="w-24 bg-transparent outline-none transition-all duration-300 ease-in-out placeholder:font-normal focus:w-48"
                        />
                        {isSearching && (
                          <div className="ml-1 h-3 w-3 animate-spin rounded-full border-2 border-slate-200 border-t-[#FF5645]" />
                        )}
                      </div>
                    )}

                    {showDropdown && suggestions.length > 0 && !locationName && (
                      <div className="absolute left-0 top-full z-50 mt-2 w-72 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
                        {suggestions.map((place, idx) => (
                          <div
                            key={place.key || `${place.lat}-${place.lon}-${idx}`}
                            onClick={() => handleSelectPlace(place)}
                            className="flex cursor-pointer items-start gap-3 border-b border-slate-50 px-4 py-3 last:border-0 hover:bg-orange-50"
                          >
                            <MapPin className="mt-0.5 h-4 w-4 flex-shrink-0 text-[#FF5645]" />
                            <div className="flex-1 overflow-hidden">
                              <p className="flex items-center gap-1.5 truncate text-sm font-bold text-slate-800">
                                <span className="truncate">{place.name}</span>
                                {place.verified && <span className="shrink-0 rounded-full bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold text-sky-600">{t('community.verified')}</span>}
                              </p>
                              <p className="truncate text-xs text-slate-500">{place.address}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  {/* Quyền hiển thị */}
                  <select
                    value={visibility}
                    onChange={(e) => setVisibility(e.target.value)}
                    aria-label={t('community.postVisibility')}
                    className="cursor-pointer rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-xs font-bold text-slate-600 outline-none transition-colors hover:bg-slate-200"
                  >
                    {VISIBILITY_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>

                  <button
                    type="submit"
                    disabled={isPosting || (!caption.trim() && attachments.length === 0 && !attachedTrip)}
                    className="tp-btn-primary px-5 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isPosting ? t('community.posting') : <><Send className="h-4 w-4" /> {t('community.post')}</>}
                  </button>
                </div>
              </div>
            </form>
          </motion.div>
        )}

        {/* ================= CHỌN KIỂU BẢNG TIN ================= */}
        <div role="tablist" aria-label={t('community.feedType')} className="tp-feed-tabs mb-5">
          {FEED_SORTS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              role="tab"
              aria-selected={feedSort === tab.value}
              onClick={() => changeSort(tab.value)}
              className="tp-feed-tab"
            >
              {feedSort === tab.value && (
                <motion.span layoutId="tp-feed-tab" className="tp-feed-tab-pill" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />
              )}
              <tab.Icon className="h-4 w-4" /> {tab.label}
            </button>
          ))}
        </div>

        {/* ================= DÒNG THỜI GIAN ================= */}
        {loading ? (
          <div className="space-y-6" aria-label={t('community.loadingPosts')} role="status">
            {[0, 1].map((i) => (
              <div key={i} className="rounded-3xl border border-slate-200 bg-white p-5">
                <div className="flex items-center gap-3"><div className="tp-skeleton h-10 w-10 !rounded-full" /><div className="flex-1 space-y-2"><div className="tp-skeleton h-3.5 w-40" /><div className="tp-skeleton h-3 w-24" /></div></div>
                <div className="tp-skeleton mt-4 h-4 w-3/4" />
                <div className="tp-skeleton mt-4 h-64 w-full" />
              </div>
            ))}
          </div>
        ) : feedError && posts.length === 0 ? (
          <LoadError message={feedError} onRetry={() => { setLoading(true); fetchPosts(); }} className="bg-white" />
        ) : posts.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-200 bg-white py-16 text-center">
            <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-50 text-[#E04B3B]"><Camera className="h-7 w-7" /></span>
            <h3 className="text-lg font-bold text-slate-800">{t('community.noPosts')}</h3>
            <p className="mt-1 text-sm text-slate-500">{t('community.beFirst')}</p>
          </div>
        ) : (
          <div className="space-y-6">
            {posts.map((post) => {
              const own = isOwnPost(post);
              const vis = getVisibility(post.visibility);

              return (
                <motion.article key={post.id} className="tp-post overflow-hidden rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
                  initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '0px 0px -8% 0px' }}
                  transition={{ duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }}>

                  {/* --- Header bài đăng --- */}
                  <div className="mb-3 flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <Link
                        to={`/profile/${post.authorUsername}`}
                        className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-100 text-sm font-bold text-slate-700"
                      >
                        {post.authorAvatar ? (
                          <img src={avatarUrl(post.authorAvatar)} loading="lazy" alt="" className="h-full w-full object-cover" />
                        ) : (
                          post.authorName?.charAt(0).toUpperCase()
                        )}
                      </Link>

                      <div className="min-w-0">
                        <Link
                          to={`/profile/${post.authorUsername}`}
                          className="block truncate font-bold leading-none text-slate-900 hover:underline"
                        >
                          {post.authorName}
                        </Link>
                        <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                          <span className="font-semibold max-sm:hidden">@{post.authorUsername}</span>
                          <span className="max-sm:hidden">•</span>
                          <span>{formatDate(post.createdAt)}</span>
                          <span>•</span>
                          <span title={t('community.visibilityOf', { label: vis.label })} className="inline-flex items-center gap-1"><vis.Icon className="h-3.5 w-3.5" /> {vis.label}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {/* Badge quan hệ: dùng chính FollowButton như trang cá nhân
                          (Theo dõi / Theo dõi lại / Đang theo dõi / Bạn bè) */}
                      {user && !own && (
                        <div className="w-32 max-sm:w-24 max-sm:[&_button]:!min-w-0 [&_button]:!w-full [&_button]:!px-3 [&_button]:!py-1.5 [&_button]:!text-xs">
                          <FollowButton
                            key={`${post.authorUsername}-${post.followedByMe}-${post.followingMe}`}
                            targetUsername={post.authorUsername}
                            initialIsFollowing={Boolean(post.followedByMe)}
                            isFollowingMe={Boolean(post.followingMe)}
                            onFollowChange={(isNowFollowing) =>
                              handleFollowChange(post.authorUsername, isNowFollowing)
                            }
                          />
                        </div>
                      )}

                      {/* Menu 3 chấm: chủ bài có Sửa / Xóa, người khác (đã đăng nhập) có Báo cáo */}
                      {own && (
                        <PostMenu
                          onEdit={() => setEditingPost(post)}
                          onRemoveTrip={post.trip ? () => handleRemoveTrip(post) : undefined}
                          onDelete={() => handleDeletePost(post)}
                        />
                      )}
                      {user && !own && (
                        <PostMenu
                          reported={reportedPostIds.has(post.id)}
                          onReport={() => setReportTarget({ type: 'POST', id: post.id, label: t('community.thisPost') })}
                        />
                      )}
                    </div>
                  </div>

                  {post.caption && (
                    <div className="mb-3">
                      <TranslatableText
                        text={post.caption}
                        type="post"
                        id={post.id}
                        className="whitespace-pre-wrap break-words text-base text-slate-700"
                        toggleClassName="mt-1.5"
                      />
                    </div>
                  )}

                  {post.locationName && (
                    <div className="mb-4 inline-flex items-center gap-1.5 rounded-lg bg-red-50 px-3 py-1.5 text-sm font-bold text-[#FF5645]">
                      <MapPin className="h-4 w-4" /> {post.locationName}
                    </div>
                  )}

                  {/* --- LỊCH TRÌNH GẮN TRONG BÀI (xem + sao chép) --- */}
                  {post.trip && (
                    <PostTripCard
                      key={`${post.id}-${post.trip.snapshotAt || ''}`}
                      post={post}
                      currentUser={user}
                      onPostUpdated={replacePost}
                    />
                  )}

                  {/* --- MEDIA BÀI VIẾT (NHIỀU ẢNH/VIDEO) --- */}
                  <MediaGallery
                    media={getMedia(post)}
                    showHeart={Boolean(heartAnimations[post.id])}
                    onDoubleClick={() => handleDoubleClickLike(post.id, post.isLikedByMe)}
                  />

                  {/* --- THANH TƯƠNG TÁC --- */}
                  <div className="flex items-center gap-6 border-t border-slate-100 pt-3">

                    {/* Nút tim: số lớn rút gọn (1N, 1,5Tr...), rê chuột xem số đầy đủ */}
                    <button
                      type="button"
                      onClick={() => handleToggleLike(post.id, post.isLikedByMe)}
                      aria-pressed={Boolean(post.isLikedByMe)}
                      title={post.likeCount > 0 ? t('community.likes', { n: formatCountFull(post.likeCount), count: Number(post.likeCount) }) : t('community.like')}
                      className={`group relative flex items-center gap-2 transition-colors ${post.isLikedByMe ? 'text-rose-500' : 'text-slate-500 hover:text-rose-500'}`}
                    >
                      <HeartBurst liked={Boolean(post.isLikedByMe)} />
                      <Heart
                        className={`h-6 w-6 transition-all duration-300 group-active:scale-75 ${post.isLikedByMe ? 'scale-110 fill-rose-500' : 'scale-100'}`}
                      />
                      <span className="text-sm font-semibold">
                        {post.likeCount > 0 ? formatCount(post.likeCount) : t('community.like')}
                      </span>
                    </button>

                    {/* Nút bình luận: hiện số bình luận giống số tim */}
                    <button
                      type="button"
                      onClick={() => toggleCommentSection(post.id)}
                      aria-expanded={Boolean(openComments[post.id])}
                      title={post.commentCount > 0 ? t('community.commentsN', { n: formatCountFull(post.commentCount), count: Number(post.commentCount) }) : t('community.comment')}
                      className={`flex items-center gap-2 transition-colors ${openComments[post.id] ? 'text-sky-500' : 'text-slate-500 hover:text-sky-500'}`}
                    >
                      <MessageCircle className="h-6 w-6" />
                      <span className="text-sm font-semibold">
                        {post.commentCount > 0 ? formatCount(post.commentCount) : t('community.comment')}
                      </span>
                    </button>

                    <button type="button" onClick={() => sharePost(post)} aria-label={t('community.sharePost')} title={t('community.share')}
                      className="ml-auto flex items-center gap-2 text-slate-500 transition-colors hover:text-emerald-500">
                      <Share2 className="h-6 w-6" />
                    </button>
                  </div>
                {/* --- KHU VỰC BÌNH LUẬN ĐA CẤP (Chỉ hiện khi openComments[post.id] là true) --- */}
                  {openComments[post.id] && (
                    <CommentSection
                      postId={post.id}
                      currentUser={user}
                      onCountChange={(total) => handleCommentCountChange(post.id, total)}
                    />
                  )}
                </motion.article>
              );
            })}

            {/* Phần tử mốc: lọt vào màn hình thì tải trang kế */}
            {hasMore && <div ref={sentinelRef} aria-hidden="true" className="h-px" />}

            {loadingMore && (
              <div className="flex justify-center py-4">
                <div className="h-6 w-6 animate-spin rounded-full border-4 border-slate-200 border-t-[#FF5645]" />
              </div>
            )}

            {hasMore && !loadingMore && loadMoreError && (
              <div className="py-4 text-center">
                <p className="mb-2 text-sm text-red-500">{t('community.loadMoreFailed')}</p>
                <button
                  type="button"
                  onClick={loadMore}
                  className="tp-btn-primary px-5 py-2 text-sm"
                >
                  {t('community.retry')}
                </button>
              </div>
            )}

            {!hasMore && posts.length > PAGE_SIZE && (
              <p className="py-4 text-center text-sm text-slate-400">{t('community.allSeen')}</p>
            )}
          </div>
        )}
      </main>

      {editingPost && (
        <EditPostModal
          post={editingPost}
          onClose={() => setEditingPost(null)}
          onSaved={handlePostSaved}
        />
      )}

      <ReportDialog
        target={reportTarget}
        onClose={() => setReportTarget(null)}
        onReported={(target) => setReportedPostIds((prev) => new Set(prev).add(target.id))}
      />
    </div>
  );
};

export default Community;