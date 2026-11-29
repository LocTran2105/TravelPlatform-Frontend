import { useCallback, useEffect, useState } from 'react';

/**
 * Đếm ngược theo giây (vd. thời gian chờ trước khi được gửi lại mã xác nhận).
 * const [seconds, start] = useCountdown(60);  start(60) để đếm lại, start(0) để dừng.
 */
export default function useCountdown(initialSeconds = 0) {
  const [endAt, setEndAt] = useState(() => (initialSeconds > 0 ? Date.now() + initialSeconds * 1000 : 0));
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!endAt) return undefined;
    const timer = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= endAt) clearInterval(timer);
    }, 500);
    return () => clearInterval(timer);
  }, [endAt]);

  const start = useCallback((seconds) => {
    const current = Date.now();
    setNow(current);
    setEndAt(seconds > 0 ? current + seconds * 1000 : 0);
  }, []);

  const remaining = endAt ? Math.max(0, Math.ceil((endAt - now) / 1000)) : 0;
  return [remaining, start];
}
