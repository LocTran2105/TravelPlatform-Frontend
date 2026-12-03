import { lazy, Suspense, useRef } from 'react';
import { useInView } from 'motion/react';
import ErrorBoundary from './ErrorBoundary';

const HomePlaceMap = lazy(() => import('./HomePlaceMap'));

const Placeholder = () => (
  <div className="mx-auto max-w-7xl px-4 pb-16 pt-6 sm:px-6 lg:px-8" aria-hidden="true">
    <div className="tp-skeleton h-8 w-56" />
    <div className="tp-skeleton mt-8 h-12 w-full !rounded-full" />
    <div className="tp-skeleton mt-12 h-[26rem] w-full lg:h-[34rem]" />
  </div>
);

/** Bản đồ ở trang chủ: chỉ tải thư viện bản đồ khi cuộn gần tới, trang chủ mở nhanh hơn. */
export default function LazyHomeMap() {
  const ref = useRef(null);
  const near = useInView(ref, { once: true, margin: '120px 0px' });
  return (
    <div id="home-map" ref={ref} className="scroll-mt-24">
      {near ? (
        <ErrorBoundary inline>
          <Suspense fallback={<Placeholder />}><HomePlaceMap /></Suspense>
        </ErrorBoundary>
      ) : <Placeholder />}
    </div>
  );
}
