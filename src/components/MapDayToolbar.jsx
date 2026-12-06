import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';
import { t } from '../i18n';

/**
 * Thanh công cụ nổi trên bản đồ chuyến đi (chọn ngày, thời tiết, chỉ đường...).
 *
 * - Nhiều nút hơn chiều rộng: hiện mũi tên ‹ › + vệt mờ ở mép (chỉ khi còn nút bị khuất); lăn chuột dọc cũng cuộn ngang.
 * - Nút ˄ cất thanh đi, để lại tay cầm nhỏ ghi trạng thái đang xem (summary) để mở lại.
 * - expandSignal đổi (người dùng bấm địa điểm, mở chỉ đường, chọn ngày...) thì tự bung lại.
 *   Kéo / phóng bản đồ, cuộn danh sách không làm bung lại.
 */
const STORAGE_KEY = 'trip-map-toolbar-collapsed';
const SCROLL_STEP = 160;

export default function MapDayToolbar({ children, summary, expandSignal }) {
  const [collapsed, setCollapsed] = useState(() => {
    try { return sessionStorage.getItem(STORAGE_KEY) === '1'; } catch { return false; }
  });
  const [lastSignal, setLastSignal] = useState(expandSignal);
  const [edges, setEdges] = useState({ left: false, right: false });
  const scrollerRef = useRef(null);
  const innerRef = useRef(null);

  const remember = (value) => {
    try { sessionStorage.setItem(STORAGE_KEY, value ? '1' : '0'); } catch { /* bỏ qua */ }
  };

  // Người dùng vừa thao tác với chuyến đi: bung thanh lại (điều chỉnh ngay khi render, không cần effect)
  if (lastSignal !== expandSignal) {
    setLastSignal(expandSignal);
    if (collapsed) {
      setCollapsed(false);
      remember(false);
    }
  }

  // Theo dõi còn nút bị khuất bên trái / phải không
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (collapsed || !scroller) return undefined;
    const update = () => {
      const left = scroller.scrollLeft > 2;
      const right = scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 2;
      setEdges((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
    };
    const frame = requestAnimationFrame(update);
    scroller.addEventListener('scroll', update, { passive: true });
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    observer?.observe(scroller);
    if (innerRef.current) observer?.observe(innerRef.current);
    // Lăn chuột dọc trên thanh -> cuộn ngang (không cuộn trang)
    const onWheel = (event) => {
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      if (scroller.scrollWidth <= scroller.clientWidth) return;
      event.preventDefault();
      scroller.scrollLeft += event.deltaY;
    };
    scroller.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      cancelAnimationFrame(frame);
      scroller.removeEventListener('scroll', update);
      scroller.removeEventListener('wheel', onWheel);
      observer?.disconnect();
    };
  }, [collapsed]);

  const scrollBy = (dx) => scrollerRef.current?.scrollBy({ left: dx, behavior: 'smooth' });

  if (collapsed) {
    return (
      <div className="absolute left-3 top-3 z-[950]">
        <button
          type="button"
          onClick={() => { setCollapsed(false); remember(false); }}
          title={t('place.toolbar.open')}
          className="flex items-center gap-1.5 rounded-full bg-white/95 py-1.5 pl-3 pr-2 text-xs font-bold text-slate-700 shadow-lg ring-1 ring-black/5 backdrop-blur transition hover:bg-white"
        >
          {summary}
          <ChevronDown className="h-4 w-4 text-slate-500" />
        </button>
      </div>
    );
  }

  return (
    <div className="absolute left-3 top-3 z-[950] flex max-w-[calc(100%-190px)] items-center rounded-2xl bg-white/95 p-1.5 shadow-lg ring-1 ring-black/5 backdrop-blur">
      <div className="relative min-w-0 flex-1">
        {edges.left && (
          <button type="button" onClick={() => scrollBy(-SCROLL_STEP)} aria-label={t('place.toolbar.scrollLeft')}
            className="absolute inset-y-0 left-0 z-10 flex w-8 items-center justify-start bg-gradient-to-r from-white via-white/90 to-transparent pl-0.5 text-slate-600 hover:text-slate-900">
            <ChevronLeft className="h-4 w-4" />
          </button>
        )}
        <div ref={scrollerRef} className="overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div ref={innerRef} className="flex w-max items-center gap-1.5">{children}</div>
        </div>
        {edges.right && (
          <button type="button" onClick={() => scrollBy(SCROLL_STEP)} aria-label={t('place.toolbar.scrollRight')}
            className="absolute inset-y-0 right-0 z-10 flex w-8 items-center justify-end bg-gradient-to-l from-white via-white/90 to-transparent pr-0.5 text-slate-600 hover:text-slate-900">
            <ChevronRight className="h-4 w-4" />
          </button>
        )}
      </div>
      <span className="mx-1 h-5 w-px shrink-0 bg-slate-200" />
      <button type="button" onClick={() => { setCollapsed(true); remember(true); }}
        title={t('place.toolbar.hideHint')} aria-label={t('place.toolbar.hide')}
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-900">
        <ChevronUp className="h-4 w-4" />
      </button>
    </div>
  );
}
