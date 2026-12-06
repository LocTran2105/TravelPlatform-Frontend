import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  AlertTriangle, CheckCircle2, CircleHelp, EyeOff, Link2, Lock, LogOut, RefreshCw, RotateCcw, Send, Trash2, Unlink, X, XCircle,
} from 'lucide-react';
import { subscribeDialogs } from '../utils/dialog';
import { useI18n } from '../i18n';

// Hộp thoại xác nhận / nhập liệu (thay window.confirm, window.prompt), gọi qua utils/dialog.
// Màu lấy từ biến của giao diện đang dùng: --tp-* ở trang du khách, --p-* ở portal Admin/Partner,
// nên tự đổi theo sáng/tối (xem .tp-dialog trong styles/site.css).

const ICONS = {
  trash: Trash2, hide: EyeOff, send: Send, refresh: RefreshCw, reset: RotateCcw, approve: CheckCircle2,
  reject: XCircle, unlink: Unlink, withdraw: LogOut, link: Link2, lock: Lock, question: CircleHelp, warning: AlertTriangle,
};
const DEFAULT_ICON = { danger: 'warning', warning: 'warning', success: 'approve', primary: 'question' };
const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

function DialogPanel({ request, onDone }) {
  const tone = DEFAULT_ICON[request.tone] ? request.tone : 'primary';
  const Icon = ICONS[request.icon] || ICONS[DEFAULT_ICON[tone]];
  const isPrompt = request.kind === 'prompt';
  const { t } = useI18n();
  const { readOnly = false, multiline = false, required = false, maxLength } = request;

  const [value, setValue] = useState(() => String(request.defaultValue ?? ''));
  const [touched, setTouched] = useState(false);
  const titleId = useId();
  const messageId = useId();
  const fieldId = useId();
  const panelRef = useRef(null);
  const fieldRef = useRef(null);
  const confirmRef = useRef(null);
  const doneRef = useRef(false);

  const invalid = isPrompt && required && !readOnly && !value.trim();

  // Chỉ trả kết quả một lần (khung còn hiện thêm chút lúc đang đóng)
  const finish = (result) => {
    if (doneRef.current) return;
    doneRef.current = true;
    onDone(result);
  };
  const cancel = () => finish(isPrompt ? null : false);
  const submit = () => {
    if (invalid) { setTouched(true); fieldRef.current?.focus(); return; }
    finish(isPrompt ? value : true);
  };

  const actionsRef = useRef({ cancel, submit });
  useEffect(() => { actionsRef.current = { cancel, submit }; });

  useEffect(() => {
    const target = fieldRef.current || confirmRef.current;
    target?.focus({ preventScroll: true });
    if (readOnly) fieldRef.current?.select();
  }, [readOnly]);

  // Bắt phím ở pha capture trên window: Esc/phím tắt không lọt xuống trang hay hộp thoại phía dưới.
  useEffect(() => {
    const onKey = (event) => {
      const panel = panelRef.current;
      if (!panel || doneRef.current) return;
      event.stopPropagation();
      if (event.key === 'Escape') {
        event.preventDefault();
        actionsRef.current.cancel();
        return;
      }
      if (event.key === 'Enter' && event.target === fieldRef.current && !event.isComposing
        && (!multiline || event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        actionsRef.current.submit();
        return;
      }
      if (event.key === 'Tab') {
        const items = [...panel.querySelectorAll(FOCUSABLE)];
        if (items.length === 0) return;
        const first = items[0];
        const last = items[items.length - 1];
        const active = document.activeElement;
        if (event.shiftKey && (active === first || !panel.contains(active))) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && (active === last || !panel.contains(active))) { event.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [multiline]);

  const title = request.title || (isPrompt ? t('common.dialog.inputTitle') : t('common.dialog.confirmTitle'));
  const fieldProps = {
    id: fieldId,
    ref: fieldRef,
    value,
    readOnly,
    maxLength,
    placeholder: request.placeholder,
    'aria-invalid': touched && invalid ? true : undefined,
    onChange: (event) => setValue(event.target.value),
    onFocus: readOnly ? (event) => event.target.select() : undefined,
    className: 'tp-dialog-input',
  };

  return (
    <motion.div
      className="tp-dialog-root"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.16 } }}
      transition={{ duration: 0.18 }}
      onMouseDown={(event) => { if (event.target === event.currentTarget) cancel(); }}
    >
      <motion.div
        ref={panelRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={request.message ? messageId : undefined}
        data-tone={tone}
        className="tp-dialog"
        initial={{ opacity: 0, y: 18, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.97, transition: { duration: 0.14 } }}
        transition={{ type: 'spring', stiffness: 430, damping: 32 }}
      >
        <button type="button" className="tp-dialog-close" onClick={cancel} aria-label={t('common.action.close')}>
          <X size={16} />
        </button>

        <div className="tp-dialog-icon" aria-hidden="true">
          <Icon size={22} strokeWidth={2.2} />
        </div>
        <h2 id={titleId} className="tp-dialog-title">{title}</h2>
        {request.message && <p id={messageId} className="tp-dialog-message">{request.message}</p>}

        {isPrompt && (
          <div className="tp-dialog-field">
            {request.label && (
              <label htmlFor={fieldId}>
                {request.label}{required && !readOnly && <span className="tp-dialog-required"> *</span>}
              </label>
            )}
            {multiline ? <textarea rows={4} {...fieldProps} /> : <input type="text" {...fieldProps} />}
            <div className="tp-dialog-field-foot">
              <span className={touched && invalid ? 'tp-dialog-error' : ''}>
                {touched && invalid ? t('common.dialog.required') : (multiline && !readOnly ? t('common.dialog.ctrlEnter') : '')}
              </span>
              {maxLength && !readOnly && <span>{value.length}/{maxLength}</span>}
            </div>
          </div>
        )}

        <div className="tp-dialog-actions">
          {!request.hideCancel && (
            <button type="button" className="tp-dialog-btn is-cancel" onClick={cancel}>
              {request.cancelText || t('common.action.cancel')}
            </button>
          )}
          <button type="button" ref={confirmRef} className="tp-dialog-btn is-confirm" onClick={submit}>
            {request.confirmText || t('common.action.confirm')}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

/** Gắn một lần ở App. Các yêu cầu gọi cùng lúc được xếp hàng, hiện lần lượt. */
export default function ConfirmDialog() {
  const [queue, setQueue] = useState([]);
  useEffect(() => subscribeDialogs((request) => setQueue((prev) => [...prev, request])), []);

  const finish = useCallback((request, result) => {
    request.resolve(result);
    setQueue((prev) => prev.filter((item) => item.id !== request.id));
  }, []);

  // Khóa cuộn trang khi đang mở, trả focus về chỗ cũ khi đóng
  const isOpen = queue.length > 0;
  useEffect(() => {
    if (!isOpen) return undefined;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus?.({ preventScroll: true });
    };
  }, [isOpen]);

  const current = queue[0];
  return createPortal(
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {current && <DialogPanel key={current.id} request={current} onDone={(result) => finish(current, result)} />}
      </AnimatePresence>
    </MotionConfig>,
    document.body,
  );
}
