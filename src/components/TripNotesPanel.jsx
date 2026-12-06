import { useEffect, useRef, useState } from 'react';
import { ChevronDown, NotebookPen, Plus, Trash2 } from 'lucide-react';
import { confirmDialog } from '../utils/dialog';
import { t, lazyLabels } from '../i18n';

const STATUS_TEXT = lazyLabels('tripDialogs.notes.status', ['saving', 'saved', 'error']);
const COLLAPSE_KEY = 'trip-notes-collapsed';

const readCollapsed = () => {
  try { return localStorage.getItem(COLLAPSE_KEY) === '1'; } catch { return false; }
};

const preview = (text) => {
  const line = String(text || '').split('\n').find((l) => l.trim()) || '';
  return line.length > 120 ? `${line.slice(0, 120)}…` : line;
};

/**
 * Khối "Ghi chú" của chuyến đi: ghi chú chung + các mục ghi chú (tiêu đề + nội dung).
 * - Thu gọn được cả khối (nhớ trên máy) và từng mục; mục thu gọn chỉ hiện một dòng xem trước,
 *   nên ghi chú dài không đẩy lịch trình xuống quá xa.
 * - Mục do người khác thêm / sửa từ lần xem trước có nhãn "Mới"; khi khối đang thu gọn thì
 *   tiêu đề khối báo "N ghi chú mới".
 * notes: kết quả của useTripNotes.
 */
export default function TripNotesPanel({ notes, canEdit }) {
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [focusId, setFocusId] = useState(null);
  const titleRefs = useRef({});

  const setCollapsedRemember = (value) => {
    setCollapsed(value);
    try { localStorage.setItem(COLLAPSE_KEY, value ? '1' : '0'); } catch { /* bỏ qua */ }
    if (!value) notes.markAllSeen();
  };

  // Mục vừa thêm: đưa con trỏ vào ô tiêu đề
  useEffect(() => {
    if (!focusId) return;
    const el = titleRefs.current[focusId];
    if (el) {
      el.focus();
      el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [focusId]);

  const addSection = () => {
    if (collapsed) setCollapsedRemember(false);
    setFocusId(notes.addSection());
  };

  const removeSection = async (section) => {
    if (section.title.trim() || section.content.trim()) {
      const ok = await confirmDialog({
        title: t('tripDialogs.notes.deleteTitle'),
        message: t('tripDialogs.notes.deleteMessage', { title: section.title.trim() || t('tripDialogs.notes.untitled') }),
        confirmText: t('tripDialogs.notes.delete'),
        tone: 'danger',
        icon: 'trash',
      });
      if (!ok) return;
    }
    notes.removeSection(section.id);
  };

  const sectionCount = notes.sections.length;
  const anyExpanded = notes.sections.some((s) => s.isExpanded);
  const hasContent = Boolean(notes.note.trim()) || sectionCount > 0;

  // Người chỉ xem và chưa có ghi chú nào: không cần hiện khối
  if (!canEdit && !hasContent) return null;

  return (
    <section aria-labelledby="trip-notes-title" className="mb-10 rounded-2xl border border-slate-200 bg-white">
      <div className="flex items-center gap-2 px-4 py-3 sm:px-5">
        <button
          type="button"
          onClick={() => setCollapsedRemember(!collapsed)}
          aria-expanded={!collapsed}
          aria-controls="trip-notes-body"
          className="flex min-w-0 flex-1 items-center gap-2 rounded-lg py-1 text-left"
        >
          <ChevronDown className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 ${collapsed ? '-rotate-90' : ''}`} />
          <NotebookPen className="h-4 w-4 shrink-0 text-slate-500" />
          <h3 id="trip-notes-title" className="shrink-0 whitespace-nowrap text-lg font-bold text-slate-900">{t('tripDialogs.notes.title')}</h3>
          <span className="truncate text-sm text-slate-500">
            {sectionCount > 0 ? t('tripDialogs.notes.sections', { n: sectionCount, count: sectionCount }) : notes.note.trim() ? t('tripDialogs.notes.general') : t('tripDialogs.notes.none')}
          </span>
          {notes.newCount > 0 && (
            <span className="shrink-0 rounded-full bg-[#FF5645]/10 px-2 py-0.5 text-xs font-semibold text-[#E04B3B]">
              {t('tripDialogs.notes.newCount', { n: notes.newCount, count: notes.newCount })}
            </span>
          )}
        </button>
        {notes.status !== 'idle' && (
          <span className={`hidden shrink-0 text-xs sm:inline ${notes.status === 'error' ? 'text-rose-600' : 'text-slate-400'}`} aria-live="polite">
            {STATUS_TEXT[notes.status]}
          </span>
        )}
        {!collapsed && sectionCount > 1 && (
          <button
            type="button"
            onClick={() => notes.setAllExpanded(!anyExpanded)}
            className="hidden shrink-0 rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 sm:inline"
          >
            {anyExpanded ? t('tripDialogs.notes.collapseAll') : t('tripDialogs.notes.expandAll')}
          </button>
        )}
        {canEdit && (
          <button
            type="button"
            onClick={addSection}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            <Plus className="h-3.5 w-3.5" /> {t('tripDialogs.notes.addSection')}
          </button>
        )}
      </div>

      {!collapsed && (
        <div id="trip-notes-body" className="space-y-3 border-t border-slate-100 px-4 pb-4 pt-3 sm:px-5">
          {(canEdit || notes.note.trim()) && (
            <div>
              <div className="mb-1.5 flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-500">{t('tripDialogs.notes.general')}</span>
                {notes.noteIsNew && <span className="rounded-full bg-[#FF5645]/10 px-1.5 text-[11px] font-semibold text-[#E04B3B]">{t('tripDialogs.notes.new')}</span>}
              </div>
              <textarea
                value={notes.note}
                onChange={(e) => notes.setNote(e.target.value)}
                readOnly={!canEdit}
                maxLength={20000}
                rows={3}
                placeholder={canEdit ? t('tripDialogs.notes.generalPlaceholder') : ''}
                className="max-h-60 min-h-[76px] w-full resize-y rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm leading-relaxed text-slate-700 outline-none transition-colors focus:border-slate-400 focus:bg-white"
              />
            </div>
          )}

          {notes.sections.map((section) => {
            const isNew = notes.isNewSection(section);
            return (
              <article key={section.id} className="rounded-xl border border-slate-200">
                <div className="flex items-center gap-2 px-3 py-2">
                  <button
                    type="button"
                    onClick={() => notes.toggleSection(section.id)}
                    aria-expanded={section.isExpanded}
                    aria-label={section.isExpanded ? t('tripDialogs.notes.collapse') : t('tripDialogs.notes.expand')}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100"
                  >
                    <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${section.isExpanded ? '' : '-rotate-90'}`} />
                  </button>
                  {canEdit ? (
                    <input
                      ref={(el) => { titleRefs.current[section.id] = el; }}
                      type="text"
                      value={section.title}
                      onChange={(e) => notes.updateSection(section.id, { title: e.target.value })}
                      onFocus={() => { if (!section.isExpanded) notes.toggleSection(section.id); }}
                      maxLength={200}
                      placeholder={t('tripDialogs.notes.titlePlaceholder')}
                      className="min-w-0 flex-1 bg-transparent py-1 text-sm font-semibold text-slate-900 outline-none placeholder:font-normal"
                    />
                  ) : (
                    <button type="button" onClick={() => notes.toggleSection(section.id)} className="min-w-0 flex-1 truncate py-1 text-left text-sm font-semibold text-slate-900">
                      {section.title || t('tripDialogs.notes.untitled')}
                    </button>
                  )}
                  {isNew && <span className="shrink-0 rounded-full bg-[#FF5645]/10 px-1.5 text-[11px] font-semibold text-[#E04B3B]">{t('tripDialogs.notes.new')}</span>}
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => removeSection(section)}
                      aria-label={t('tripDialogs.notes.deleteSection')}
                      title={t('tripDialogs.notes.deleteShort')}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
                {section.isExpanded ? (
                  <div className="px-3 pb-3">
                    <textarea
                      value={section.content}
                      onChange={(e) => notes.updateSection(section.id, { content: e.target.value })}
                      readOnly={!canEdit}
                      maxLength={10000}
                      rows={3}
                      placeholder={canEdit ? t('tripDialogs.notes.bodyPlaceholder') : ''}
                      className="max-h-72 min-h-[72px] w-full resize-y rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm leading-relaxed text-slate-700 outline-none transition-colors focus:border-slate-400 focus:bg-white"
                    />
                  </div>
                ) : section.content.trim() ? (
                  <button type="button" onClick={() => notes.toggleSection(section.id)} className="block w-full truncate px-12 pb-2.5 text-left text-sm text-slate-500">
                    {preview(section.content)}
                  </button>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
