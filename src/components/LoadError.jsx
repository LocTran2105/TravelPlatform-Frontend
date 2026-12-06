import { RotateCcw, WifiOff } from 'lucide-react';
import { useI18n } from '../i18n';

/** Khối "không tải được dữ liệu" dùng chung: nói rõ cái gì lỗi và có nút thử lại. */
export default function LoadError({ message, onRetry, compact = false, className = '' }) {
  const { t } = useI18n();
  return (
    <div role="alert" className={`flex flex-col items-center justify-center gap-3 text-center ${compact ? 'py-4' : 'rounded-2xl border border-dashed border-slate-200 px-4 py-12'} ${className}`}>
      {!compact && <WifiOff className="h-9 w-9 text-slate-300" aria-hidden="true" />}
      <p className="text-sm font-medium text-slate-600">{message || t('common.error.loadFailed')}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="tp-btn-ghost px-4 py-2 text-sm">
          <RotateCcw className="h-4 w-4" aria-hidden="true" /> {t('common.action.retry')}
        </button>
      )}
    </div>
  );
}
