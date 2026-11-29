import { useEffect, useRef, useState } from 'react';

/**
 * Nút tròn nổi kéo thả được, kiểu AssistiveTouch của iPhone.
 *
 * - Kéo tự do; thả ra thì hút vào mép trái/phải gần nhất, giữ độ cao đang thả.
 *   Thả gần mép trên/dưới (trong CORNER_ZONE) thì hút hẳn vào góc.
 * - Di chuyển dưới DRAG_THRESHOLD px vẫn tính là bấm (onClick chạy bình thường); kéo xa hơn thì chặn click.
 * - Nhớ vị trí (localStorage), tự đưa vào trong màn hình khi đổi kích thước cửa sổ.
 * - Để yên IDLE_MS thì `idle` = true (giao diện cho mờ đi bớt che nội dung).
 */
const DRAG_THRESHOLD = 6;
const CORNER_ZONE = 110;
const IDLE_MS = 3000;

const viewport = () => ({
  w: typeof window === 'undefined' ? 1280 : window.innerWidth,
  h: typeof window === 'undefined' ? 800 : window.innerHeight,
});

export default function useDraggableBubble({ storageKey, size = 56, margin = 20 }) {
  const [view, setView] = useState(viewport);
  const [dock, setDock] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
      if (saved && (saved.side === 'left' || saved.side === 'right') && Number.isFinite(saved.y)) return saved;
    } catch { /* bỏ qua */ }
    return { side: 'right', y: null }; // null = sát đáy (vị trí mặc định cũ: góc dưới phải)
  });
  const [drag, setDrag] = useState(null); // { x, y } khi đang kéo
  const [idle, setIdle] = useState(false);
  const [activity, setActivity] = useState(0);
  const startRef = useRef(null);
  const draggedRef = useRef(false);

  const maxX = view.w - size - margin;
  const maxY = view.h - size - margin;
  const clampY = (y) => Math.min(maxY, Math.max(margin, y));
  const dockedY = dock.y == null ? maxY : clampY(dock.y);
  const left = drag ? drag.x : dock.side === 'left' ? margin : maxX;
  const top = drag ? drag.y : dockedY;

  // Đổi kích thước cửa sổ: tính lại để nút luôn nằm trong màn hình
  useEffect(() => {
    const onResize = () => setView(viewport());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Để yên vài giây thì mờ đi
  useEffect(() => {
    if (drag) return undefined;
    const timer = setTimeout(() => setIdle(true), IDLE_MS);
    return () => clearTimeout(timer);
  }, [drag, activity]);

  const wake = () => {
    setIdle(false);
    setActivity((n) => n + 1);
  };

  const onPointerDown = (event) => {
    if (event.button !== undefined && event.button !== 0) return;
    wake();
    draggedRef.current = false;
    startRef.current = { px: event.clientX, py: event.clientY, x: left, y: top, id: event.pointerId };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const onPointerMove = (event) => {
    const start = startRef.current;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.px;
    const dy = event.clientY - start.py;
    if (!draggedRef.current && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    draggedRef.current = true;
    setDrag({
      x: Math.min(maxX, Math.max(margin, start.x + dx)),
      y: Math.min(maxY, Math.max(margin, start.y + dy)),
    });
  };

  const finish = (event) => {
    const start = startRef.current;
    if (!start || start.id !== event.pointerId) return;
    startRef.current = null;
    if (!drag) return;
    const side = drag.x + size / 2 < view.w / 2 ? 'left' : 'right';
    let y = clampY(drag.y);
    if (y - margin < CORNER_ZONE) y = margin; // gần mép trên -> góc trên
    else if (maxY - y < CORNER_ZONE) y = maxY; // gần mép dưới -> góc dưới
    const next = { side, y: y >= maxY ? null : y };
    setDock(next);
    setDrag(null);
    wake();
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* bỏ qua */ }
  };

  /** Bọc onClick của nút: bỏ qua cú "click" phát sinh ngay sau khi kéo. */
  const guardClick = (handler) => (event) => {
    if (draggedRef.current) {
      draggedRef.current = false;
      event.preventDefault();
      return;
    }
    handler?.(event);
  };

  return {
    style: { left, top, touchAction: 'none' },
    dragging: Boolean(drag),
    idle: idle && !drag,
    side: dock.side,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: finish,
      onPointerCancel: finish,
      onMouseEnter: wake,
      onFocus: wake,
    },
    guardClick,
  };
}
