import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, Pencil, X } from 'lucide-react';
import axiosClient, { getApiError } from '../api/axiosClient';
import { toast } from '../utils/toast';

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), a[href]';
const MAX_TRIP_DAYS = 60;

const toIso = (value) => (value ? String(value).slice(0, 10) : '');
const daysBetween = (a, b) => {
  const [y1, m1, d1] = a.split('-').map(Number);
  const [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
};

/**
 * Sửa tên, điểm đến và ngày đi của chuyến đi.
 * Đổi ngày: các ngày giữ nội dung và đổi ngày theo thứ tự; dài ra thì thêm ngày trống,
 * ngắn lại chỉ được khi các ngày bị bỏ không còn địa điểm (backend báo lỗi nếu còn).
 */
export default function EditTripDialog({ trip, onClose, onSaved }) {
  const [title, setTitle] = useState(trip?.title || '');
  const [destination, setDestination] = useState(trip?.destination || '');
  const [startDate, setStartDate] = useState(toIso(trip?.startDate));
  const [endDate, setEndDate] = useState(toIso(trip?.endDate));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const dialogRef = useRef(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });

  useEffect(() => {
    const previousFocus = document.activeElement;
    dialogRef.current?.querySelector('input')?.focus();
    const onKey = (ev) => {
      if (ev.key === 'Escape') { ev.preventDefault(); onCloseRef.current(); return; }
      if (ev.key !== 'Tab' || !dialogRef.current) return;
      const items = [...dialogRef.current.querySelectorAll(FOCUSABLE)];
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
      else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      if (previousFocus && typeof previousFocus.focus === 'function') previousFocus.focus();
    };
  }, []);

  const currentDays = (trip?.tripDays || []).length;
  const newDays = startDate && endDate && endDate >= startDate ? daysBetween(startDate, endDate) + 1 : null;
  const datesChanged = startDate !== toIso(trip?.startDate) || endDate !== toIso(trip?.endDate);

  let dateError = '';
  if ((startDate && !endDate) || (!startDate && endDate)) dateError = 'Chọn cả ngày bắt đầu và ngày kết thúc.';
  else if (startDate && endDate && endDate < startDate) dateError = 'Ngày kết thúc phải sau ngày bắt đầu.';
  else if (newDays && newDays > MAX_TRIP_DAYS) dateError = `Chuyến đi dài tối đa ${MAX_TRIP_DAYS} ngày.`;

  const canSubmit = !submitting && title.trim() && !dateError;

  const submit = async (ev) => {
    ev.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError('');
    try {
      await axiosClient.put(`/api/trips/${trip.id}`, {
        title: title.trim(),
        destination: destination.trim(),
        startDate: datesChanged && startDate ? startDate : null,
        endDate: datesChanged && endDate ? endDate : null,
      });
      toast.success('Đã cập nhật thông tin chuyến đi.');
      onSaved?.();
      onClose();
    } catch (e) {
      setError(getApiError(e, 'Không lưu được thay đổi. Vui lòng thử lại.'));
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass = 'mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#FF5645] focus:ring-2 focus:ring-red-100';

  return createPortal(
    <div
      className="tp-modal fixed inset-0 z-[200] flex items-center justify-center bg-black/60 p-4"
      onMouseDown={(ev) => { if (ev.target === ev.currentTarget && !submitting) onClose(); }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-trip-title"
        tabIndex={-1}
        className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl outline-none"
      >
        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          aria-label="Đóng"
          className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100"
        >
          <X className="h-5 w-5" />
        </button>

        <form onSubmit={submit}>
          <h2 id="edit-trip-title" className="flex items-center gap-2 pr-8 text-lg font-extrabold text-slate-900">
            <Pencil className="h-5 w-5 text-[#FF5645]" /> Sửa thông tin chuyến đi
          </h2>

          <label htmlFor="edit-trip-name" className="mt-4 block text-sm font-semibold text-slate-700">Tên chuyến đi</label>
          <input id="edit-trip-name" type="text" value={title} maxLength={255} onChange={(e) => setTitle(e.target.value)} className={inputClass} />

          <label htmlFor="edit-trip-destination" className="mt-4 block text-sm font-semibold text-slate-700">Điểm đến</label>
          <input id="edit-trip-destination" type="text" value={destination} maxLength={255} onChange={(e) => setDestination(e.target.value)} placeholder="VD: Đà Lạt" className={inputClass} />

          <div className="mt-4 grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="edit-trip-start" className="block text-sm font-semibold text-slate-700">Ngày bắt đầu</label>
              <input id="edit-trip-start" type="date" value={startDate} max={endDate || undefined} onChange={(e) => setStartDate(e.target.value)} className={inputClass} />
            </div>
            <div>
              <label htmlFor="edit-trip-end" className="block text-sm font-semibold text-slate-700">Ngày kết thúc</label>
              <input id="edit-trip-end" type="date" value={endDate} min={startDate || undefined} onChange={(e) => setEndDate(e.target.value)} className={inputClass} />
            </div>
          </div>

          {dateError ? (
            <p className="mt-2 text-xs font-medium text-red-600">{dateError}</p>
          ) : datesChanged && newDays ? (
            <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
              <CalendarDays className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {newDays > currentDays
                ? `Chuyến đi thành ${newDays} ngày: thêm ${newDays - currentDays} ngày trống ở cuối, các ngày hiện có giữ nguyên địa điểm.`
                : newDays < currentDays
                  ? `Chuyến đi thành ${newDays} ngày: bỏ ${currentDays - newDays} ngày cuối (chỉ được khi các ngày đó chưa có địa điểm).`
                  : `Vẫn ${newDays} ngày, chỉ đổi ngày của từng ngày trong lịch trình.`}
            </p>
          ) : null}

          {error && <p role="alert" className="mt-3 text-sm font-medium text-red-600">{error}</p>}

          <div className="mt-6 flex justify-end gap-2">
            <button type="button" onClick={onClose} disabled={submitting} className="rounded-full px-5 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-100">
              Hủy
            </button>
            <button type="submit" disabled={!canSubmit} className="tp-btn-primary px-5 py-2.5 text-sm disabled:cursor-not-allowed disabled:opacity-50">
              {submitting ? 'Đang lưu...' : 'Lưu thay đổi'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
