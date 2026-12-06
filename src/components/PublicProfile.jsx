import { useCallback, useEffect, useState } from 'react';
import { useParams, useNavigate, Link, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { Compass, Pencil, FileText } from 'lucide-react';
import { motion } from 'motion/react';
import SiteHeader from './site/SiteHeader';
import FollowButton from './FollowButton';
import FollowListModal from './FollowListModal';
import TripCard from './TripCard';
import useTripActions from './useTripActions';
import PostCard from './PostCard';
import PostDialog from './PostDialog';
import usePostActions from './usePostActions';
import { toast } from '../utils/toast';
import LoadError from './LoadError';
import PageLoader from './site/PageLoader';
import { API_BASE_URL } from '../config/api';
import { t } from '../i18n';

const POSTS_PAGE_SIZE = 12;
const FOLLOW_PAGE_SIZE = 20; // khớp FollowController
const authHeaders = () => {
  const token = localStorage.getItem('token');
  return token ? { Authorization: `Bearer ${token}` } : {};
};
/** Một trang bài viết của người dùng: { items, hasMore, nextCursor }. */
const fetchUserPosts = (username, before) =>
  axios.get(`${API_BASE_URL}/api/posts/user/${encodeURIComponent(username)}`, {
    headers: authHeaders(),
    params: { size: POSTS_PAGE_SIZE, ...(before ? { before } : {}) },
  }).then((res) => res.data);

const PublicProfile = () => {
  const [posts, setPosts] = useState([]);
  const [postsError, setPostsError] = useState(false);
  const [postsCursor, setPostsCursor] = useState(null); // khác null: còn bài cũ hơn
  const [loadingMorePosts, setLoadingMorePosts] = useState(false);
  const [tripsError, setTripsError] = useState(false);
  const [profileError, setProfileError] = useState(false); // lỗi mạng / máy chủ, khác với "không tồn tại"
  const [attempt, setAttempt] = useState(0);
  // Bài viết đang mở trong hộp thoại: nhớ cả hồ sơ đang xem để tự đóng khi chuyển sang hồ sơ khác
  const [openPost, setOpenPost] = useState(null); // { id, owner }
  const { username } = useParams(); // URL có thể là /profile hoặc /profile/loctran
  const navigate = useNavigate();
  // Link thông báo cũ dạng /profile/x?post=123: chuyển sang trang bài viết riêng
  const [searchParams] = useSearchParams();
  const legacyPostId = searchParams.get('post');
  useEffect(() => {
    if (legacyPostId && /^\d+$/.test(legacyPostId)) navigate(`/posts/${legacyPostId}`, { replace: true });
  }, [legacyPostId, navigate]);
  
  const [currentUser, setCurrentUser] = useState(null); 
  const [profileUser, setProfileUser] = useState(null); 
  
  const [activeTab, setActiveTab] = useState('trips');
  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(true);

  const [followers, setFollowers] = useState([]);
  const [following, setFollowing] = useState([]);
  const [followerCount, setFollowerCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [isFollowModalOpen, setIsFollowModalOpen] = useState(false);
  const [modalType, setModalType] = useState('followers'); 
  // Quan hệ giữa người đang xem và hồ sơ này (lấy từ API follow-info)
  const [relation, setRelation] = useState({ followedByMe: false, followingMe: false });

  useEffect(() => {
    const token = localStorage.getItem('token');
    const headers = token ? { Authorization: `Bearer ${token}` } : {};

    const loadData = async () => {
      setLoading(true);
      setProfileError(false);
      try {
        let loggedInUser = null;

        // 1. GỌI API LẤY THÔNG TIN USER ĐANG ĐĂNG NHẬP (Thay vì dùng localStorage)
        if (token) {
          try {
            const resCurrentUser = await axios.get(`${API_BASE_URL}/api/users/profile`, { headers });
            loggedInUser = resCurrentUser.data;
            setCurrentUser(loggedInUser);
          } catch (err) {
            // 401 đã được interceptor xử lý; lỗi mạng thì vẫn xem tiếp như khách, KHÔNG xóa phiên đăng nhập
            console.error('Không tải được tài khoản đang đăng nhập', err);
            if (!username && !err.response) { setProfileError(true); return; }
          }
        }

        // 2. ĐIỀU HƯỚNG NẾU URL TRỐNG USERNAME
        let targetUsername = username ? username.toLowerCase() : username;
        if (!targetUsername) {
          if (loggedInUser && loggedInUser.username) {
            navigate(`/profile/${loggedInUser.username}`, { replace: true });
            return; // Dừng thực thi để chạy lại useEffect với URL mới
          } else {
            navigate('/login');
            return;
          }
        }

        // 3. TẢI HỒ SƠ ĐANG XEM (bắt buộc phải có) - luôn gửi kèm headers
        let profile;
        try {
          const userRes = await axios.get(
            `${API_BASE_URL}/api/users/${encodeURIComponent(targetUsername)}`,
            { headers }
          );
          profile = userRes.data;
        } catch (error) {
          console.error('Không tải được hồ sơ người dùng', error);
          setProfileUser(null);
          setProfileError(error.response?.status !== 404);
          return;
        }
        setProfileUser(profile);

        // 4. CÁC PHẦN PHỤ: lỗi một phần không được làm hỏng cả trang
        // Mọi hồ sơ (kể cả của chính mình) dùng chung một endpoint: chỉ liệt kê chuyến đi
        // do người đó làm chủ, backend tự lọc theo quyền hiển thị của người xem.
        // (/my-trips gồm cả chuyến đi mình chỉ là bạn đồng hành nên không dùng ở đây.)
        const tripsUrl = `${API_BASE_URL}/api/trips/user/${encodeURIComponent(targetUsername)}`;

        const [followerRes, followingRes, tripsRes, infoRes, postsRes] = await Promise.allSettled([
          axios.get(`${API_BASE_URL}/api/social/users/${encodeURIComponent(targetUsername)}/followers`, { headers }),
          axios.get(`${API_BASE_URL}/api/social/users/${encodeURIComponent(targetUsername)}/following`, { headers }),
          axios.get(tripsUrl, { headers }),
          axios.get(`${API_BASE_URL}/api/social/users/${encodeURIComponent(targetUsername)}/follow-info`, { headers }),
          fetchUserPosts(targetUsername)
        ]);

        
        // XỬ LÝ BÀI ĐĂNG (tách riêng, không nằm trong readPage nữa)
        if (postsRes.status === 'fulfilled') {
          setPosts(postsRes.value.items);
          setPostsCursor(postsRes.value.hasMore ? postsRes.value.nextCursor : null);
          setPostsError(false);
        } else {
          console.error('Không tải được bài đăng', postsRes.reason);
          setPosts([]);
          setPostsCursor(null);
          setPostsError(true);
        }

        // Nếu request lỗi thì result.value không tồn tại → phải kiểm tra trước,
        // nếu không sẽ ném TypeError và làm hỏng cả trang
        const readPage = (result) => {
          if (result.status !== 'fulfilled') return { items: [], total: 0 };
          const data = result.value.data || {};
          const items = Array.isArray(data) ? data : data.content || [];
          return { items, total: data.totalElements ?? data.page?.totalElements ?? items.length };
        };

        const followerPage = readPage(followerRes);
        const followingPage = readPage(followingRes);
        setFollowers(followerPage.items);
        setFollowerCount(followerPage.total);
        setFollowing(followingPage.items);
        setFollowingCount(followingPage.total);

        // Số đếm và trạng thái follow lấy từ server (follow-info); nếu lỗi thì dùng dữ liệu dự phòng
        if (infoRes.status === 'fulfilled') {
          const info = infoRes.value.data;
          setFollowerCount(info.followersCount);
          setFollowingCount(info.followingCount);
          setRelation({ followedByMe: Boolean(info.followedByMe), followingMe: Boolean(info.followingMe) });
        } else {
          console.error('Không tải được follow-info', infoRes.reason);
          setRelation({ followedByMe: Boolean(profile.followedByMe), followingMe: Boolean(profile.followingMe) });
        }

        if (tripsRes.status === 'fulfilled') {
          const tripsData = tripsRes.value.data;
          const tripList = Array.isArray(tripsData) ? tripsData : tripsData?.content ?? [];
          setTrips([...tripList].sort((a, b) => b.id - a.id));
          setTripsError(false);
        } else {
          console.error('Không tải được danh sách chuyến đi', tripsRes.reason);
          setTrips([]);
          setTripsError(true);
        }

      } catch (error) {
        console.error("Lỗi tải trang profile", error);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [username, navigate, attempt]);

  const openFollowModal = (type) => {
    setModalType(type);
    setIsFollowModalOpen(true);
  };

  const isMyProfile = currentUser && profileUser && currentUser.username === profileUser.username;

  // Chia sẻ / đổi quyền hiển thị / xóa chuyến đi: giống hệt trang chủ (chỉ chủ hồ sơ mới có)
  const tripActions = useTripActions({
    onDeleted: (id) => setTrips((prev) => prev.filter((t) => t.id !== id)),
    onVisibilityChanged: (id, visibility) =>
      setTrips((prev) => prev.map((t) => (t.id === id ? { ...t, visibility } : t))),
  });

  // Thả tim / số bình luận của bài viết (dùng chung cho thẻ và hộp thoại)
  const postActions = usePostActions(setPosts);
  const dialogPost = openPost && profileUser && openPost.owner === profileUser.username
    ? posts.find((p) => p.id === openPost.id) || null
    : null;
  const closePost = useCallback(() => { setOpenPost(null); }, []);

  const reloadPosts = () => {
    if (!profileUser) return;
    fetchUserPosts(profileUser.username)
      .then((page) => {
        setPosts(page.items);
        setPostsCursor(page.hasMore ? page.nextCursor : null);
        setPostsError(false);
      })
      .catch(() => setPostsError(true));
  };

  const loadMorePosts = async () => {
    setLoadingMorePosts(true);
    try {
      const page = await fetchUserPosts(profileUser.username, postsCursor);
      setPosts((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...page.items.filter((p) => !seen.has(p.id))];
      });
      setPostsCursor(page.hasMore ? page.nextCursor : null);
    } catch {
      toast.error(t('misc.profile.morePostsFailed'));
    } finally {
      setLoadingMorePosts(false);
    }
  };

  // Danh sách theo dõi: server trả từng trang 20 người
  const loadMoreFollow = async (type) => {
    const list = type === 'followers' ? followers : following;
    const setList = type === 'followers' ? setFollowers : setFollowing;
    try {
      const { data } = await axios.get(`${API_BASE_URL}/api/social/users/${encodeURIComponent(profileUser.username)}/${type}`, {
        headers: authHeaders(), params: { page: Math.floor(list.length / FOLLOW_PAGE_SIZE), size: FOLLOW_PAGE_SIZE },
      });
      setList((prev) => {
        const seen = new Set(prev.map((f) => f.id));
        return [...prev, ...(data.content || []).filter((f) => !seen.has(f.id))];
      });
    } catch {
      toast.error(t('misc.profile.moreListFailed'));
    }
  };

  if (loading) return <PageLoader />;
  if (!profileUser) {
    return (
      <div className="tp-site min-h-screen">
        <SiteHeader />
        <main className="mx-auto max-w-xl px-6 py-20 text-center">
          {profileError ? (
            <LoadError message={t('misc.profile.loadFailed')} onRetry={() => setAttempt((n) => n + 1)} />
          ) : (
            <>
              <h1 className="text-2xl font-bold text-slate-900">{t('misc.profile.notFound')}</h1>
              <p className="mt-2 text-sm text-slate-600">{t('misc.profile.notFoundText', { username })}</p>
              <Link to="/community" className="tp-btn-primary mt-6 px-5 py-2.5 text-sm">{t('misc.profile.toCommunity')}</Link>
            </>
          )}
        </main>
      </div>
    );
  }

  return (
    <div className="tp-site min-h-screen !bg-slate-50 text-slate-900">
      <SiteHeader search={false} onLogout={() => { localStorage.clear(); navigate('/login'); }} />

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 flex flex-col md:flex-row gap-8">
        
        <aside className="tp-rise w-full md:w-[280px] shrink-0 h-fit rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-sm md:sticky md:top-24">
          <div className="tp-avatar-ring mx-auto flex h-32 w-32 items-center justify-center overflow-hidden rounded-full bg-slate-100">
            {profileUser.avatar ? (
              <img src={profileUser.avatar} alt={t('misc.profile.avatar')} className="h-full w-full object-cover" />
            ) : (
              <span className="text-4xl font-bold text-slate-400">{profileUser.fullName.charAt(0).toUpperCase()}</span>
            )}
          </div>
          <h1 className="mt-4 text-xl font-black">{profileUser.fullName}</h1>
          <p className="text-sm font-medium text-slate-500 mb-6">@{profileUser.username}</p>

          <div className="flex justify-center gap-8 mb-6 border-y border-slate-100 py-4">
            <div className="cursor-pointer group" onClick={() => openFollowModal('followers')}>
              <div className="text-lg font-black group-hover:text-[#FF5645] transition-colors">{followerCount}</div>
              <div className="text-[11px] font-bold text-slate-400">{t('misc.profile.followers')}</div>
            </div>
            <div className="cursor-pointer group" onClick={() => openFollowModal('following')}>
              <div className="text-lg font-black group-hover:text-[#FF5645] transition-colors">{followingCount}</div>
              <div className="text-[11px] font-bold text-slate-400">{t('misc.profile.following')}</div>
            </div>
          </div>

          {isMyProfile ? (
            <Link to="/settings" className="flex items-center justify-center gap-2 w-full rounded-full bg-slate-100 py-3 text-sm font-bold text-slate-800 hover:bg-slate-200 transition-colors">
              <Pencil className="h-4 w-4" /> {t('misc.profile.edit')}
            </Link>
          ) : (
            <div className="w-full">
              <FollowButton
                 key={profileUser.username}
                 targetUsername={profileUser.username}
                 // JSON trả về dùng chữ thường: followedByMe / followingMe
                 initialIsFollowing={relation.followedByMe}
                 isFollowingMe={relation.followingMe}
                 onFollowChange={(isNowFollowing, info) => {
                   setRelation((prev) => ({ ...prev, followedByMe: isNowFollowing }));
                   if (info && typeof info.followersCount === 'number') {
                     setFollowerCount(info.followersCount); // số đếm thật từ server
                   } else {
                     setFollowerCount((prev) => (isNowFollowing ? prev + 1 : Math.max(prev - 1, 0)));
                   }
                   if (currentUser) {
                     setFollowers((prev) => {
                       const others = prev.filter((f) => f.id !== currentUser.id);
                       return isNowFollowing
                         ? [{
                             id: currentUser.id,
                             username: currentUser.username,
                             fullName: currentUser.fullName,
                             avatar: currentUser.avatar || '',
                             followedByMe: false,
                             followingMe: false
                           }, ...others]
                         : others;
                     });
                   }
                 }}
              />
            </div>
          )}
        </aside>

        <section className="flex-1">
          <div className="mb-6 flex gap-8 border-b-2 border-slate-100 pb-1">
            <button 
              className={`flex items-center gap-2 pb-3 font-bold transition-all relative ${activeTab === 'trips' ? 'text-[#FF5645]' : 'text-slate-500 hover:text-slate-800'}`}
              onClick={() => setActiveTab('trips')}
            >
              <Compass className="h-4.5 w-4.5" /> {t('misc.profile.trips')}
              {activeTab === 'trips' && <motion.div layoutId="tp-profile-tab" className="tp-tab-underline" />}
            </button>
            <button 
              className={`flex items-center gap-2 pb-3 font-bold transition-all relative ${activeTab === 'posts' ? 'text-[#FF5645]' : 'text-slate-500 hover:text-slate-800'}`}
              onClick={() => setActiveTab('posts')}
            >
              <FileText className="h-4.5 w-4.5" /> {t('misc.profile.posts')}
              {activeTab === 'posts' && <motion.div layoutId="tp-profile-tab" className="tp-tab-underline" />}
            </button>
          </div>

          {activeTab === 'trips' ? (
             <div className="tp-card-grid grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
                {tripsError ? (
                    <LoadError className="col-span-full" message={t('misc.profile.tripsFailed')} onRetry={() => setAttempt((n) => n + 1)} />
                ) : trips.length === 0 ? (
                    <div className="col-span-full py-20 text-center">
                        <p className="text-slate-500 font-medium">{t('misc.profile.noTrips')}</p>
                    </div>
                ) : (
                    trips.map(trip => (
                        <TripCard
                            key={trip.id}
                            trip={trip}
                            canManage={Boolean(isMyProfile)}
                            ownerInitial={profileUser.fullName}
                            busy={tripActions.busyOf(trip.id)}
                            onOpen={() => navigate(`/trips/${trip.id}`)}
                            onShare={() => tripActions.openShare(trip)}
                            onChangeVisibility={(value) => tripActions.changeVisibility(trip, value)}
                            onDelete={() => tripActions.askDelete(trip)}
                        />
                    ))
                )}
             </div>
          ) : (
             <div className="tp-card-grid grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
                {postsError ? (
                    <LoadError className="col-span-full" message={t('misc.profile.postsFailed')} onRetry={reloadPosts} />
                ) : posts.length === 0 ? (
                    <div className="col-span-full py-20 text-center">
                        <FileText className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                        <p className="text-slate-500 font-medium">{t('misc.profile.noPosts')}</p>
                    </div>
                ) : (
                    posts.map(post => (
                        <PostCard
                            key={post.id}
                            post={post}
                            canManage={Boolean(isMyProfile)}
                            onOpen={() => { postActions.clearNotice(); setOpenPost({ id: post.id, owner: profileUser.username }); }}
                        />
                    ))
                )}
                {postsCursor && (
                    <div className="col-span-full flex justify-center">
                        <button type="button" onClick={loadMorePosts} disabled={loadingMorePosts} className="tp-btn-ghost px-6 py-2.5 text-sm disabled:opacity-60">
                          {loadingMorePosts ? t('misc.profile.loading') : t('misc.profile.morePosts')}
                        </button>
                    </div>
                )}
             </div>
          )}
        </section>
      </main>

      <FollowListModal 
        isOpen={isFollowModalOpen} 
        onClose={() => setIsFollowModalOpen(false)} 
        title={modalType === 'followers' ? t('misc.profile.followers') : t('misc.profile.following')}
        type={modalType}           // BỔ SUNG DÒNG NÀY
        list={modalType === 'followers' ? followers : following}
        total={modalType === 'followers' ? followerCount : followingCount}
        onLoadMore={() => loadMoreFollow(modalType)}
        currentUser={currentUser}  // BỔ SUNG DÒNG NÀY
        
        // Bổ sung thêm hàm callback để khi Xóa/Unfollow trong Modal thì bộ đếm ở ngoài cũng giảm
        profileUsername={profileUser.username}
        onListUpdate={(action, targetId, value) => {
          if (action === 'set_follow_state') {
            const patch = (list) => list.map((f) => (f.id === targetId ? { ...f, followedByMe: value } : f));
            setFollowers(patch);
            setFollowing(patch);
          } else if (action === 'remove_follower') {
            // Mình gỡ người này khỏi Followers: họ không còn theo dõi mình nữa
            setFollowerCount((prev) => Math.max(prev - 1, 0));
            setFollowers((prev) => prev.filter((f) => f.id !== targetId));
            setFollowing((prev) => prev.map((f) => (f.id === targetId ? { ...f, followingMe: false } : f)));
          } else if (action === 'toggle_following') {
            // Mình hủy theo dõi người này: họ vẫn có thể nằm trong Followers của mình
            setFollowingCount((prev) => Math.max(prev - 1, 0));
            setFollowing((prev) => prev.filter((f) => f.id !== targetId));
            setFollowers((prev) => prev.map((f) => (f.id === targetId ? { ...f, followedByMe: false } : f)));
          }
        }}
      />

      {/* Hộp thoại xem bài viết */}
      {dialogPost && (
        <PostDialog
          post={dialogPost}
          currentUser={currentUser}
          showVisibility={Boolean(isMyProfile)}
          notice={postActions.notice}
          onClose={closePost}
          onToggleLike={postActions.toggleLike}
          onCommentCount={postActions.setCommentCount}
        />
      )}

      {/* Hộp thoại xác nhận xóa / báo lỗi và modal chia sẻ chuyến đi */}
      {tripActions.dialogs}
    </div>
  );
};

export default PublicProfile;