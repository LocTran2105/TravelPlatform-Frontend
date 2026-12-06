import { AnimatePresence, motion } from 'motion/react';
import { Languages } from 'lucide-react';
import { useI18n } from '../i18n';

/**
 * Nút đổi ngôn ngữ Việt <-> Anh, cùng kiểu với ThemeToggle (tròn, cùng className).
 * Hiện mã ngôn ngữ đang dùng; `withLabel` thì thêm chữ (dùng trong menu điện thoại).
 */
export default function LanguageToggle({ className = 'portal-icon-button', withLabel = false }) {
  const { t, lang, toggleLang } = useI18n();
  const label = t('common.language.switchTo');

  if (withLabel) {
    return (
      <button type="button" className={className} onClick={toggleLang} lang={lang === 'vi' ? 'en' : 'vi'}>
        <Languages className="h-4 w-4" aria-hidden="true" />
        {label}
      </button>
    );
  }

  return (
    <button
      type="button"
      className={className}
      onClick={toggleLang}
      aria-label={label}
      title={label}
      style={{ overflow: 'hidden' }}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={lang}
          style={{ display: 'grid', fontSize: 12, fontWeight: 700, letterSpacing: '.04em', lineHeight: 1 }}
          initial={{ y: 12, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -12, opacity: 0 }}
          transition={{ duration: 0.2, ease: [0.2, 0.7, 0.2, 1] }}
        >
          {lang.toUpperCase()}
        </motion.span>
      </AnimatePresence>
    </button>
  );
}
