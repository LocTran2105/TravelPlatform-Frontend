import { Component } from 'react';
import { RefreshCw, TriangleAlert } from 'lucide-react';

const RELOAD_KEY = 'chunk-reload-at';
const RELOAD_GAP_MS = 60 * 1000;

/** Lỗi tải file mã của một trang: thường do web vừa cập nhật bản mới (file cũ không còn) hoặc rớt mạng. */
const isChunkError = (error) =>
  /dynamically imported module|importing a module script failed|unable to preload css|loading chunk/i.test(String(error?.message || error));

/** Tải lại trang một lần để lấy bản mới; trong vòng một phút không tải lại lần nữa (tránh lặp vô hạn). */
function reloadOnceForNewVersion() {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY)) || 0;
    if (Date.now() - last < RELOAD_GAP_MS) return false;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    return false; // không nhớ được thì không tự tải lại
  }
  window.location.reload();
  return true;
}

/**
 * Bắt lỗi khi vẽ giao diện để không bị trang trắng.
 *   resetKey : đổi giá trị (vd. đường dẫn) thì thử vẽ lại, để bấm sang trang khác là thoát lỗi
 *   inline   : đặt trong khung có thanh bên, chỉ chiếm vùng nội dung
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null, reloading: false, resetKey: props.resetKey };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  static getDerivedStateFromProps(props, state) {
    return props.resetKey !== state.resetKey ? { error: null, reloading: false, resetKey: props.resetKey } : null;
  }

  componentDidCatch(error, info) {
    console.error('Lỗi hiển thị trang:', error, info?.componentStack);
    if (isChunkError(error) && reloadOnceForNewVersion()) this.setState({ reloading: true });
  }

  render() {
    const { error, reloading } = this.state;
    if (!error) return this.props.children;
    if (reloading) return null;

    const chunk = isChunkError(error);
    return (
      <div role="alert" className={`tp-fallback ${this.props.inline ? 'is-inline' : ''}`}>
        <div className="tp-fallback-card">
          <TriangleAlert size={36} aria-hidden="true" />
          <h1>{chunk ? 'Chưa tải được trang này' : 'Trang này gặp lỗi'}</h1>
          <p>
            {chunk
              ? 'Có thể kết nối mạng bị gián đoạn hoặc trang web vừa được cập nhật. Hãy tải lại trang.'
              : 'Dữ liệu bạn đã lưu vẫn còn. Hãy tải lại trang; nếu vẫn lỗi, quay về trang chủ rồi thử lại sau.'}
          </p>
          <div className="tp-fallback-actions">
            <button type="button" className="tp-btn-primary px-5 py-2.5 text-sm" onClick={() => window.location.reload()}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" /> Tải lại trang
            </button>
            <a href="/" className="tp-btn-ghost px-5 py-2.5 text-sm">Về trang chủ</a>
          </div>
        </div>
      </div>
    );
  }
}
