import { useRef } from 'react';
import { useI18n } from '../i18n';

/**
 * Ô nhập mã xác nhận gồm `length` chữ số: tự nhảy ô khi gõ, Backspace lùi ô, dán cả mã một lần.
 *   value      : chuỗi chữ số hiện tại (tối đa length ký tự)
 *   onChange   : (value) => void
 *   onComplete : (value) => void, gọi khi đã đủ length chữ số
 */
export default function OtpInput({ value, onChange, onComplete, length = 6, disabled = false, invalid = false, autoFocus = false }) {
  const inputsRef = useRef([]);
  const { t } = useI18n();
  const digits = Array.from({ length }, (_, i) => value[i] || '');

  const focusAt = (index) => {
    const el = inputsRef.current[Math.max(0, Math.min(length - 1, index))];
    el?.focus();
    el?.select();
  };

  const commit = (next) => {
    const clean = next.replace(/\D/g, '').slice(0, length);
    onChange(clean);
    if (clean.length === length) onComplete?.(clean);
    return clean;
  };

  const handleInput = (index, raw) => {
    let typed = raw.replace(/\D/g, '');
    // Ô đã có số mà con trỏ không bôi chọn: chỉ lấy số vừa gõ
    if (digits[index] && typed.length > 1) typed = typed.replace(digits[index], '') || typed;
    if (!typed) return;
    // Không để trống giữa các ô; gõ/tự điền nhiều số vào một ô thì rải sang các ô sau
    const pos = Math.min(index, value.length);
    commit(value.slice(0, pos) + typed + value.slice(pos + typed.length));
    focusAt(Math.min(pos + typed.length, length - 1));
  };

  const handleKeyDown = (index, event) => {
    if (event.key === 'Backspace') {
      event.preventDefault();
      if (digits[index]) {
        commit(value.slice(0, index) + value.slice(index + 1));
        focusAt(index);
      } else if (index > 0) {
        commit(value.slice(0, index - 1) + value.slice(index));
        focusAt(index - 1);
      }
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      focusAt(index - 1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      focusAt(index + 1);
    }
  };

  const handlePaste = (event) => {
    const pasted = event.clipboardData.getData('text').replace(/\D/g, '');
    if (!pasted) return;
    event.preventDefault();
    const clean = commit(pasted);
    focusAt(clean.length);
  };

  return (
    <div className="flex justify-center gap-2 sm:gap-2.5" role="group" aria-label={t('common.otp.group')}>
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(el) => { inputsRef.current[index] = el; }}
          type="text"
          inputMode="numeric"
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          maxLength={length}
          value={digit}
          disabled={disabled}
          autoFocus={autoFocus && index === 0}
          aria-label={t('common.otp.digit', { n: index + 1 })}
          aria-invalid={invalid || undefined}
          onChange={(e) => handleInput(index, e.target.value)}
          onKeyDown={(e) => handleKeyDown(index, e)}
          onPaste={handlePaste}
          onFocus={(e) => e.target.select()}
          className={`h-12 w-10 rounded-xl border bg-slate-50 text-center text-xl font-bold text-slate-900 transition-all focus:bg-white focus:outline-none focus:ring-2 disabled:opacity-60 sm:h-14 sm:w-12 ${
            invalid
              ? 'border-rose-300 focus:border-rose-400 focus:ring-rose-200'
              : digit
                ? 'border-[#FF5645]/60 focus:border-[#FF5645] focus:ring-[#FF5645]/25'
                : 'border-slate-200 focus:border-[#FF5645] focus:ring-[#FF5645]/25'
          }`}
        />
      ))}
    </div>
  );
}
