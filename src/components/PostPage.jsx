import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import axiosClient from '../api/axiosClient';
import { getStoredUser } from '../utils/auth';
import PostDialog from './PostDialog';
import usePostActions from './usePostActions';
import { t } from '../i18n';

/**
 * Trang xem MỘT bài viết theo link chia sẻ / link thông báo: /posts/:postId.
 * Dùng lại hộp thoại xem bài (ảnh, nội dung, tim, bình luận, lịch trình đính kèm).
 * Bài không tồn tại hoặc người xem không có quyền: báo "không tìm thấy" (không lộ bài riêng tư).
 */
export default function PostPage() {
  const { postId } = useParams();
  const navigate = useNavigate();
  const [posts, setPosts] = useState([]);
  const [state, setState] = useState({ id: null, status: 'loading', message: '' });
  const postActions = usePostActions(setPosts);
  const currentUser = getStoredUser();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    axiosClient.get(`/api/posts/${postId}`)
      .then((res) => {
        if (cancelled) return;
        setPosts(res.data ? [res.data] : []);
        setState({ id: postId, status: 'ok', message: '' });
      })
      .catch((err) => {
        if (cancelled) return;
        const status = err.response?.status;
        setState({
          id: postId,
          status: 'error',
          canRetry: status !== 404 && status !== 400,
          message: status === 404 || status === 400
            ? t('community.page.notFound')
            : t('community.page.failed'),
        });
      });
    return () => { cancelled = true; };
  }, [postId, attempt]);

  const post = state.id === postId ? posts[0] : null;
  const close = () => {
    if (window.history.length > 1) navigate(-1);
    else navigate('/community');
  };

  if (state.id !== postId || state.status === 'loading') {
    return <div className="flex min-h-[60vh] items-center justify-center text-sm font-semibold text-slate-500">{t('community.page.loading')}</div>;
  }

  if (state.status === 'error' || !post) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center px-4">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <p className="text-lg font-bold text-slate-800">{t('community.page.cannotOpen')}</p>
          <p className="mt-2 text-sm text-slate-500">{state.message}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {state.canRetry && (
              <button type="button" className="tp-btn-primary px-5 py-2 text-sm"
                onClick={() => { setState({ id: null, status: 'loading', message: '' }); setAttempt((n) => n + 1); }}>
                {t('community.retry')}
              </button>
            )}
            <Link to="/community" className={`${state.canRetry ? 'tp-btn-ghost' : 'tp-btn-primary'} px-5 py-2 text-sm`}>{t('community.page.back')}</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[60vh]">
      <PostDialog
        post={post}
        currentUser={currentUser}
        showVisibility={post.relationship === 'SELF'}
        notice={postActions.notice}
        onClose={close}
        onToggleLike={postActions.toggleLike}
        onCommentCount={postActions.setCommentCount}
      />
    </div>
  );
}
