import { LoaderCircle } from 'lucide-react';
import { useI18n } from '../../i18n';

/**
 * Hiện trong lúc tải mã của một trang (React.lazy).
 * inline: dùng bên trong layout portal (chỉ vùng nội dung), mặc định là toàn màn hình.
 */
export default function PageLoader({ inline = false }) {
  const { t } = useI18n();
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex w-full items-center justify-center gap-2 text-sm font-semibold text-slate-500 ${inline ? 'min-h-[40vh]' : 'min-h-screen'}`}
    >
      <LoaderCircle className="h-5 w-5 animate-spin text-teal-600" aria-hidden="true" />
      {t('common.loading')}
    </div>
  );
}
