import { useEffect, useRef, useState } from 'react';
import axiosClient from '../api/axiosClient';

const SAVE_DELAY_MS = 800;
const SEEN_KEY = (tripId) => `trip-notes-seen:${tripId}`;
const MAX_SEEN = 200;

/** Mã ngắn của nội dung một mục (để biết mục nào là mới / vừa được người khác sửa). */
const fingerprint = (title, content) => {
  const text = `${title}\u0000${content}`;
  let h = 0;
  for (let i = 0; i < text.length; i += 1) h = (Math.imul(31, h) + text.charCodeAt(i)) | 0;
  return String(h >>> 0);
};

const parseSections = (json) => {
  try {
    const list = JSON.parse(json || '[]');
    return Array.isArray(list)
      ? list.map((s, i) => ({ id: `s${i}-${Date.now()}`, title: String(s?.title || ''), content: String(s?.content || ''), isExpanded: false }))
      : [];
  } catch {
    return [];
  }
};

const readSeen = (tripId) => {
  try {
    const raw = localStorage.getItem(SEEN_KEY(tripId));
    return raw ? new Set(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
};

const writeSeen = (tripId, seen) => {
  try { localStorage.setItem(SEEN_KEY(tripId), JSON.stringify([...seen].slice(-MAX_SEEN))); } catch { /* bỏ qua */ }
};

/**
 * Ghi chú chung + các mục ghi chú của chuyến đi, tự lưu lên server sau khi ngừng gõ.
 * - Chỉ nạp từ server khi mở chuyến đi (đổi trip.id) để lần tải lại sau không ghi đè lúc đang gõ.
 * - Nhớ (trên máy) các mục đã xem: mục do người khác thêm / sửa từ lần xem trước được đánh dấu "mới".
 * status: 'idle' | 'saving' | 'saved' | 'error'
 */
export default function useTripNotes(trip, canEdit) {
  const [loadedFor, setLoadedFor] = useState(null);
  const [note, setNoteState] = useState('');
  const [sections, setSections] = useState([]);
  const [seen, setSeen] = useState(() => new Set());
  const [status, setStatus] = useState('idle');
  const timerRef = useRef(0);
  const latestRef = useRef({ note: '', sections: [] });
  const pendingRef = useRef(null);

  // Mở chuyến đi khác: nạp ghi chú của chuyến đó (điều chỉnh ngay khi render, không cần effect)
  if (trip?.id != null && trip.id !== loadedFor) {
    const loaded = parseSections(trip.noteSections);
    const stored = readSeen(trip.id);
    const prints = [fingerprint('', trip.notes || ''), ...loaded.map((s) => fingerprint(s.title, s.content))];
    // Lần đầu mở chuyến đi trên máy này: coi như đã xem hết (không đánh dấu tất cả là mới)
    const nextSeen = stored || new Set(prints);
    if (!stored) writeSeen(trip.id, nextSeen);
    setLoadedFor(trip.id);
    setNoteState(trip.notes || '');
    setSections(loaded);
    setSeen(nextSeen);
    setStatus('idle');
  }

  useEffect(() => () => {
    clearTimeout(timerRef.current);
    pendingRef.current?.();
  }, []);

  const tripId = trip?.id;

  const markSeen = (prints) => {
    setSeen((prev) => {
      const next = new Set(prev);
      prints.forEach((p) => next.add(p));
      if (tripId != null) writeSeen(tripId, next);
      return next;
    });
  };

  const scheduleSave = (nextNote, nextSections) => {
    latestRef.current = { note: nextNote, sections: nextSections };
    if (!canEdit || tripId == null) return;
    clearTimeout(timerRef.current);
    setStatus('saving');
    const save = async () => {
      pendingRef.current = null;
      const { note: n, sections: s } = latestRef.current;
      try {
        await axiosClient.put(`/api/trips/${tripId}/notes`, {
          notes: n,
          sections: s.map(({ title, content }) => ({ title, content })),
        });
        setStatus('saved');
      } catch {
        setStatus('error');
      }
    };
    pendingRef.current = save;
    timerRef.current = setTimeout(save, SAVE_DELAY_MS);
  };

  const setNote = (value) => {
    setNoteState(value);
    markSeen([fingerprint('', value)]); // nội dung mình vừa gõ không tính là "mới"
    scheduleSave(value, sections);
  };

  const updateSections = (next) => {
    setSections(next);
    scheduleSave(note, next);
  };

  const isNewSection = (s) => !seen.has(fingerprint(s.title, s.content));
  const noteIsNew = Boolean(note) && !seen.has(fingerprint('', note));

  return {
    note,
    setNote,
    sections,
    status,
    noteIsNew,
    isNewSection,
    newCount: sections.filter(isNewSection).length + (noteIsNew ? 1 : 0),
    /** Đã xem hết (khi mở khối ghi chú) */
    markAllSeen: () => markSeen([fingerprint('', note), ...sections.map((s) => fingerprint(s.title, s.content))]),
    addSection: () => {
      const id = `n${Date.now()}`;
      markSeen([fingerprint('', '')]);
      updateSections([...sections, { id, title: '', content: '', isExpanded: true }]);
      return id;
    },
    updateSection: (id, patch) => {
      const next = sections.map((s) => (s.id === id ? { ...s, ...patch } : s));
      const changed = next.find((s) => s.id === id);
      if (changed) markSeen([fingerprint(changed.title, changed.content)]);
      updateSections(next);
    },
    removeSection: (id) => updateSections(sections.filter((s) => s.id !== id)),
    toggleSection: (id) => {
      const target = sections.find((s) => s.id === id);
      if (target && !target.isExpanded) markSeen([fingerprint(target.title, target.content)]);
      setSections((prev) => prev.map((s) => (s.id === id ? { ...s, isExpanded: !s.isExpanded } : s)));
    },
    setAllExpanded: (expanded) => {
      if (expanded) markSeen(sections.map((s) => fingerprint(s.title, s.content)));
      setSections((prev) => prev.map((s) => ({ ...s, isExpanded: expanded })));
    },
  };
}
