import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle, Check, Clock3, Edit3, EyeOff, ImagePlus, LoaderCircle,
  MapPin, Plus, RefreshCw, Send, Store, Trash2, X,
} from 'lucide-react';
import { SkeletonTable } from '../../components/portal/Skeleton';
import { refreshPortalCounts } from '../../utils/portalEvents';
import axiosClient, { getApiError } from '../../api/axiosClient';
import { partnerApi } from '../../api/partnerApi';
import { confirmDialog } from '../../utils/dialog';
import { t } from '../../i18n';
import { BUSINESS_TYPE_LABELS, businessStatus, businessTypeLabel } from '../../utils/portalFormat';

const BUSINESS_TYPES = Object.keys(BUSINESS_TYPE_LABELS);

const DAYS = [1, 2, 3, 4, 5, 6, 7];

const BUSINESS_BASE = '/api/partner/businesses';

const EMPTY_FORM = {
  name: '', businessType: 'ATTRACTION', shortDescription: '', description: '',
  address: '', ward: '', district: '', city: '', province: '', countryCode: 'VN',
  latitude: '', longitude: '', phoneNumber: '', email: '', websiteUrl: '',
  facebookUrl: '', instagramUrl: '', priceLevel: '', currency: 'VND',
};

const EMPTY_MEDIA_FORM = { caption: '', cover: false };
const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024;
const EMPTY_NOTE_FORM = { title: '', content: '', noteType: 'TRAVEL_TIP' };
const NOTE_TYPES = ['TRAVEL_TIP', 'PRICE_INFO', 'ACCESS', 'IMPORTANT'];

const unwrapList = (data) => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.content)) return data.content;
  if (Array.isArray(data?.items)) return data.items;
  if (Array.isArray(data?.data)) return data.data;
  return [];
};

const displayStatus = businessStatus;
const isPendingReview = (status) => String(status || '').toUpperCase() === 'PENDING_REVIEW';
const isApproved = (status) => String(status || '').toUpperCase() === 'APPROVED';
// Sau khi đổi ảnh/giờ/ghi chú: địa điểm đã duyệt giữ nguyên trạng thái, còn lại ở bản nháp chờ gửi duyệt.
const statusAfterMinorChange = (status) => (isApproved(status) ? status : 'DRAFT');

// Các trường Admin đã kiểm tra khi duyệt vị trí (khớp PartnerBusinessService.identityChanged ở backend).
const IDENTITY_TEXT_FIELDS = ['name', 'address', 'ward', 'district', 'city', 'province'];
function identityChanged(original, form) {
  if (!original) return false;
  const text = (value) => String(value ?? '').trim();
  const upper = (value) => text(value).toUpperCase();
  const coord = (value) => (text(value) === '' ? '' : Number(value).toFixed(7));
  return IDENTITY_TEXT_FIELDS.some((key) => text(original[key]) !== text(form[key]))
    || upper(original.businessType) !== upper(form.businessType)
    || (upper(original.countryCode) || 'VN') !== (upper(form.countryCode) || 'VN')
    || coord(original.latitude) !== coord(form.latitude)
    || coord(original.longitude) !== coord(form.longitude);
}

function toPayload(form) {
  const payload = { ...form };
  ['latitude', 'longitude'].forEach((key) => {
    payload[key] = payload[key] === '' ? null : Number(payload[key]);
  });
  payload.priceLevel = payload.priceLevel === '' ? null : Number(payload.priceLevel);
  Object.keys(payload).forEach((key) => {
    if (typeof payload[key] === 'string') payload[key] = payload[key].trim();
  });
  return payload;
}

function fromBusiness(item) {
  const form = { ...EMPTY_FORM };
  Object.keys(form).forEach((key) => {
    form[key] = item?.[key] ?? '';
  });
  form.businessType = item?.businessType || 'ATTRACTION';
  form.countryCode = item?.countryCode || 'VN';
  form.currency = item?.currency || 'VND';
  return form;
}

function defaultHours() {
  return DAYS.map((dayOfWeek) => ({
    dayOfWeek,
    openTime: '08:00',
    closeTime: '17:00',
    closed: true,
  }));
}

function normalizeHours(data) {
  const source = unwrapList(data);
  const byDay = new Map(source.map((item) => [Number(item.dayOfWeek), item]));
  return DAYS.map((dayOfWeek) => {
    const item = byDay.get(dayOfWeek);
    return {
      dayOfWeek,
      openTime: item?.openTime ? String(item.openTime).slice(0, 5) : '08:00',
      closeTime: item?.closeTime ? String(item.closeTime).slice(0, 5) : '17:00',
      closed: item ? Boolean(item.closed) : true,
    };
  });
}

function Field({ label, name, value, onChange, ...props }) {
  return (
    <label className="portal-field">
      <span>{label}</span>
      <input name={name} value={value ?? ''} onChange={onChange} {...props} />
    </label>
  );
}

export default function PartnerBusiness() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [businesses, setBusinesses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [keyword, setKeyword] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editingStatus, setEditingStatus] = useState('DRAFT');
  const [form, setForm] = useState(EMPTY_FORM);
  const [activeTab, setActiveTab] = useState('info');

  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState('');
  const [childSaving, setChildSaving] = useState(false);
  const [childNotice, setChildNotice] = useState('');
  const [media, setMedia] = useState([]);
  const [mediaForm, setMediaForm] = useState(EMPTY_MEDIA_FORM);
  const [selectedMediaFile, setSelectedMediaFile] = useState(null);
  const [mediaPreviewUrl, setMediaPreviewUrl] = useState('');
  const [hours, setHours] = useState(defaultHours);
  const [notes, setNotes] = useState([]);
  const [noteForm, setNoteForm] = useState(EMPTY_NOTE_FORM);
  const [editingNoteId, setEditingNoteId] = useState(null);

  // Object URL xem trước: tạo / thu hồi theo vòng đời effect (đồng bộ với tài nguyên ngoài nên đặt state ở đây là cố ý)
  useEffect(() => {
    if (!selectedMediaFile) return undefined;
    const previewUrl = URL.createObjectURL(selectedMediaFile);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- object URL phải gắn với vòng đời effect
    setMediaPreviewUrl(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [selectedMediaFile]);
  const shownMediaPreviewUrl = selectedMediaFile ? mediaPreviewUrl : '';

  // Link từ dashboard: ?edit=<id>&tab=<info|media|hours|notes> mở đúng địa điểm và tab cần bổ sung
  function openFromQuery(list) {
    const editId = searchParams.get('edit');
    if (!editId) return;
    const tab = searchParams.get('tab');
    setSearchParams({}, { replace: true });
    const item = list.find((b) => String(b.id) === editId);
    if (!item || isPendingReview(item.verificationStatus)) return;
    openEdit(item);
    if (['info', 'media', 'hours', 'notes'].includes(tab)) setActiveTab(tab);
  }

  const loadBusinesses = async () => {
    setLoading(true);
    setError('');
    try {
      const result = await partnerApi.getBusinesses();
      const list = unwrapList(result);
      setBusinesses(list);
      openFromQuery(list);
    } catch (err) {
      setError(getApiError(err, t('partner.biz.loadFailed')));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    Promise.resolve().then(() => loadBusinesses());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ tải một lần khi mở trang
  }, []);

  useEffect(() => {
    if (searchParams.get('create') === '1') {
      openCreate();
      setSearchParams({}, { replace: true });
    }
    // Only react to the one-time create query parameter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const filteredBusinesses = useMemo(() => {
    const query = keyword.trim().toLocaleLowerCase('vi-VN');
    if (!query) return businesses;
    return businesses.filter((item) => [item.name, item.address, item.city, item.businessType]
      .some((value) => String(value || '').toLocaleLowerCase('vi-VN').includes(query)));
  }, [businesses, keyword]);

  function resetChildForms() {
    setMedia([]);
    setMediaForm(EMPTY_MEDIA_FORM);
    setSelectedMediaFile(null);
    setHours(defaultHours());
    setNotes([]);
    setNoteForm(EMPTY_NOTE_FORM);
    setEditingNoteId(null);
    setDetailsError('');
    setChildNotice('');
  }

  function openCreate() {
    setEditingId(null);
    setEditingStatus('DRAFT');
    setForm({ ...EMPTY_FORM });
    setActiveTab('info');
    resetChildForms();
    setError('');
    setNotice('');
    setModalOpen(true);
  }

  async function loadBusinessDetails(businessId) {
    setDetailsLoading(true);
    setDetailsError('');
    const requests = await Promise.allSettled([
      axiosClient.get(`${BUSINESS_BASE}/${businessId}/media`),
      axiosClient.get(`${BUSINESS_BASE}/${businessId}/hours`),
      axiosClient.get(`${BUSINESS_BASE}/${businessId}/notes`),
    ]);

    const labels = [t('partner.biz.part.media'), t('partner.biz.part.hours'), t('partner.biz.part.notes')];
    const failures = [];
    if (requests[0].status === 'fulfilled') setMedia(unwrapList(requests[0].value.data));
    else failures.push(`${labels[0]}: ${getApiError(requests[0].reason, t('partner.biz.partFailed'))}`);

    if (requests[1].status === 'fulfilled') setHours(normalizeHours(requests[1].value.data));
    else failures.push(`${labels[1]}: ${getApiError(requests[1].reason, t('partner.biz.partFailed'))}`);

    if (requests[2].status === 'fulfilled') setNotes(unwrapList(requests[2].value.data));
    else failures.push(`${labels[2]}: ${getApiError(requests[2].reason, t('partner.biz.partFailed'))}`);

    if (failures.length) setDetailsError(t('partner.biz.detailsFailed', { details: failures.join(' | ') }));
    setDetailsLoading(false);
  }

  function openEdit(item) {
    setEditingId(item.id);
    setEditingStatus(item.verificationStatus || 'DRAFT');
    setOfflineAcknowledged(false);
    setForm(fromBusiness(item));
    setActiveTab('info');
    resetChildForms();
    setError('');
    setNotice('');
    setModalOpen(true);
    loadBusinessDetails(item.id);
  }

  // Địa điểm đã duyệt chỉ về bản nháp (ẩn khỏi du khách) khi đổi tên, loại hình, địa chỉ hoặc tọa độ.
  // Ảnh, giờ mở cửa, ghi chú, mô tả, liên hệ cập nhật ngay nên không hỏi. Hỏi một lần cho mỗi lần mở hộp thoại.
  const [offlineAcknowledged, setOfflineAcknowledged] = useState(false);
  const confirmTakeOffline = async () => {
    const current = businesses.find((b) => b.id === editingId);
    if (!current || !isApproved(current.verificationStatus) || offlineAcknowledged) return true;
    if (!identityChanged(current, form)) return true;
    const ok = await confirmDialog({
      title: t('partner.biz.offlineTitle'),
      message: t('partner.biz.offlineText'),
      confirmText: t('partner.biz.offlineConfirm'),
    });
    if (ok) setOfflineAcknowledged(true);
    return ok;
  };

  const changeField = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const saveBusiness = async (event) => {
    event.preventDefault();
    if (isPendingReview(editingStatus)) {
      setError(t('partner.biz.lockedEdit'));
      return;
    }
    if (editingId && !(await confirmTakeOffline())) return;

    setSaving(true);
    setError('');
    setNotice('');
    try {
      const payload = toPayload(form);
      if (editingId) {
        const updated = await partnerApi.updateBusiness(editingId, payload);
        setModalOpen(false);
        setNotice(t(isApproved(updated?.verificationStatus) ? 'partner.biz.savedLive' : 'partner.biz.savedDraft'));
        await loadBusinesses();
      } else {
        const createdBusiness = await partnerApi.createBusiness(payload);
        await loadBusinesses();

        // Business phải có ID trước khi có thể lưu media/hours/notes.
        // Mở tiếp màn chỉnh sửa để Partner hoàn thiện hồ sơ ngay, không cần quay lại danh sách.
        if (createdBusiness?.id) {
          openEdit(createdBusiness);
          setActiveTab('media');
          setChildNotice(t('partner.biz.createdContinue'));
        } else {
          setModalOpen(false);
          setNotice(t('partner.biz.createdOpen'));
        }
      }
    } catch (err) {
      setError(getApiError(err, t('partner.biz.saveFailed')));
    } finally {
      setSaving(false);
    }
  };

  const submitForReview = async (item) => {
    const confirmed = await confirmDialog({
      title: t('partner.biz.submitTitle'),
      message: t('partner.biz.submitText', { name: item.name }),
      icon: 'send', confirmText: t('partner.biz.submitConfirm'),
    });
    if (!confirmed) return;
    setError('');
    setNotice('');
    try {
      await partnerApi.submitBusiness(item.id);
      refreshPortalCounts();
      setNotice(t('partner.biz.submitted', { name: item.name }));
      await loadBusinesses();
    } catch (err) {
      setError(getApiError(err, t('partner.biz.submitFailed')));
    }
  };

  const hideBusiness = async (item) => {
    if (isPendingReview(item.verificationStatus)) {
      setError(t('partner.biz.lockedHide'));
      return;
    }
    const confirmed = await confirmDialog({
      title: t('partner.biz.hideTitle'),
      message: t('partner.biz.hideText', { name: item.name }),
      tone: 'warning', icon: 'hide', confirmText: t('partner.biz.hideConfirm'),
    });
    if (!confirmed) return;
    setError('');
    setNotice('');
    try {
      await partnerApi.hideBusiness(item.id);
      setNotice(t('partner.biz.hidden'));
      await loadBusinesses();
    } catch (err) {
      setError(getApiError(err, t('partner.biz.hideFailed')));
    }
  };

  const addMedia = async (event) => {
    event.preventDefault();
    if (!editingId) return;
    if (isPendingReview(editingStatus)) {
      setDetailsError(t('partner.biz.lockedMedia'));
      return;
    }
    if (!selectedMediaFile) {
      setDetailsError(t('partner.biz.pickImage'));
      return;
    }
    if (!selectedMediaFile.type.startsWith('image/')) {
      setDetailsError(t('partner.biz.mustBeImage'));
      return;
    }
    if (selectedMediaFile.size > MAX_IMAGE_SIZE_BYTES) {
      setDetailsError(t('partner.biz.tooLarge'));
      return;
    }

    setChildSaving(true);
    setDetailsError('');
    setChildNotice('');
    try {
      // Upload multipart lên endpoint Cloudinary đã có sẵn ở Backend.
      const uploadData = new FormData();
      uploadData.append('file', selectedMediaFile);
      const uploadResponse = await axiosClient.post('/api/upload/image', uploadData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 60000,
      });

      // FileUploadController hiện trả ResponseEntity.ok(imageUrl) dạng chuỗi.
      const mediaUrl = typeof uploadResponse.data === 'string'
        ? uploadResponse.data.trim()
        : (uploadResponse.data?.secureUrl || uploadResponse.data?.imageUrl || uploadResponse.data?.url || '').trim();

      if (!mediaUrl || !/^https:\/\//i.test(mediaUrl)) {
        throw new Error(t('partner.biz.badUrl'));
      }

      // URL Cloudinary được lưu vào bảng partner_business_media như trước.
      await axiosClient.post(`${BUSINESS_BASE}/${editingId}/media`, {
        mediaType: 'IMAGE',
        mediaUrl,
        thumbnailUrl: null,
        caption: mediaForm.caption.trim() || null,
        cover: Boolean(mediaForm.cover) || media.length === 0,
        sortOrder: media.length,
      });

      setMediaForm(EMPTY_MEDIA_FORM);
      setSelectedMediaFile(null);
      await loadBusinessDetails(editingId);
      setChildNotice(t(isApproved(editingStatus) ? 'partner.biz.uploadedLive' : 'partner.biz.uploaded'));
      await loadBusinesses();
      setEditingStatus(statusAfterMinorChange);
    } catch (err) {
      const message = err?.response
        ? getApiError(err, t('partner.biz.uploadFailed'))
        : (err?.message || t('partner.biz.uploadFailed'));
      setDetailsError(message);
    } finally {
      setChildSaving(false);
    }
  };

  const handleMediaFileChange = (event) => {
    const file = event.target.files?.[0] || null;
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setDetailsError(t('partner.biz.imagesOnly'));
      return;
    }
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      setDetailsError(t('partner.biz.tooLarge'));
      return;
    }
    setDetailsError('');
    setSelectedMediaFile(file);
  };

  const deleteMedia = async (mediaItem) => {
    if (!(await confirmDialog({
      title: t('partner.biz.deleteImageTitle'), message: t('partner.biz.deleteImageText'), tone: 'danger', icon: 'trash', confirmText: t('partner.biz.deleteImageConfirm'),
    }))) return;
    setChildSaving(true);
    setDetailsError('');
    setChildNotice('');
    try {
      await axiosClient.delete(`${BUSINESS_BASE}/${editingId}/media/${mediaItem.id}`);
      await loadBusinessDetails(editingId);
      setChildNotice(t(isApproved(editingStatus) ? 'partner.biz.imageDeletedLive' : 'partner.biz.imageDeleted'));
      await loadBusinesses();
      setEditingStatus(statusAfterMinorChange);
    } catch (err) {
      setDetailsError(getApiError(err, t('partner.biz.deleteImageFailed')));
    } finally {
      setChildSaving(false);
    }
  };

  const saveHours = async (event) => {
    event.preventDefault();
    if (!editingId) return;
    setChildSaving(true);
    setDetailsError('');
    setChildNotice('');
    try {
      const payload = hours.map((item) => ({
        dayOfWeek: item.dayOfWeek,
        openTime: item.closed ? null : item.openTime,
        closeTime: item.closed ? null : item.closeTime,
        closed: Boolean(item.closed),
      }));
      await axiosClient.put(`${BUSINESS_BASE}/${editingId}/hours`, payload);
      await loadBusinessDetails(editingId);
      setChildNotice(t(isApproved(editingStatus) ? 'partner.biz.hoursSavedLive' : 'partner.biz.hoursSaved'));
      await loadBusinesses();
      setEditingStatus(statusAfterMinorChange);
    } catch (err) {
      setDetailsError(getApiError(err, t('partner.biz.hoursFailed')));
    } finally {
      setChildSaving(false);
    }
  };

  const saveNote = async (event) => {
    event.preventDefault();
    if (!editingId) return;
    setChildSaving(true);
    setDetailsError('');
    setChildNotice('');
    try {
      const payload = {
        title: noteForm.title.trim(),
        content: noteForm.content.trim(),
        noteType: noteForm.noteType,
        active: true,
      };
      if (editingNoteId) {
        await axiosClient.put(`${BUSINESS_BASE}/${editingId}/notes/${editingNoteId}`, payload);
      } else {
        await axiosClient.post(`${BUSINESS_BASE}/${editingId}/notes`, payload);
      }
      setNoteForm(EMPTY_NOTE_FORM);
      setEditingNoteId(null);
      await loadBusinessDetails(editingId);
      setChildNotice(t(isApproved(editingStatus) ? 'partner.biz.noteSavedLive' : 'partner.biz.noteSaved'));
      await loadBusinesses();
      setEditingStatus(statusAfterMinorChange);
    } catch (err) {
      setDetailsError(getApiError(err, t('partner.biz.noteFailed')));
    } finally {
      setChildSaving(false);
    }
  };

  const editNote = (note) => {
    setEditingNoteId(note.id);
    setNoteForm({
      title: note.title || '',
      content: note.content || '',
      noteType: note.noteType || 'TRAVEL_TIP',
    });
  };

  const deleteNote = async (note) => {
    if (!(await confirmDialog({
      title: t('partner.biz.hideNoteTitle'), message: t('partner.biz.hideNoteText', { title: note.title }), tone: 'warning', icon: 'hide', confirmText: t('partner.biz.hideNoteConfirm'),
    }))) return;
    setChildSaving(true);
    setDetailsError('');
    setChildNotice('');
    try {
      await axiosClient.delete(`${BUSINESS_BASE}/${editingId}/notes/${note.id}`);
      await loadBusinessDetails(editingId);
      setChildNotice(t(isApproved(editingStatus) ? 'partner.biz.noteHiddenLive' : 'partner.biz.noteHidden'));
      await loadBusinesses();
      setEditingStatus(statusAfterMinorChange);
    } catch (err) {
      setDetailsError(getApiError(err, t('partner.biz.hideNoteFailed')));
    } finally {
      setChildSaving(false);
    }
  };

  const updateHour = (dayOfWeek, field, value) => {
    setHours((current) => current.map((item) => item.dayOfWeek === dayOfWeek
      ? { ...item, [field]: value }
      : item));
  };

  const pending = isPendingReview(editingStatus);

  return (
    <div className="portal-page">
      <div className="portal-page-heading">
        <div>
          <h1>{t('partner.biz.title')}</h1>
          <p>{t('partner.biz.subtitle')}</p>
        </div>
        <button className="portal-primary-button" onClick={openCreate}><Plus size={17} /> {t('partner.biz.add')}</button>
      </div>

      {error && <div className="portal-alert error"><AlertCircle size={17} />{error}</div>}
      {notice && <div className="portal-alert success"><Check size={17} />{notice}</div>}

      <div className="portal-toolbar">
        <div className="portal-search">
          <MapPin size={17} />
          <input value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder={t('partner.biz.searchPh')} />
        </div>
        <button className="portal-secondary-button" onClick={loadBusinesses} disabled={loading}>
          <RefreshCw size={16} className={loading ? 'portal-spin' : ''} /> {t('partner.biz.refresh')}
        </button>
      </div>

      <div className="portal-panel portal-table-panel">
        <div className="portal-table-heading">
          <div><h2>{t('partner.biz.listTitle')}</h2><p>{t('partner.biz.count', { count: filteredBusinesses.length })}</p></div>
          <span className="portal-muted-label">{t('partner.biz.ownData')}</span>
        </div>
        {loading ? (
          <SkeletonTable rows={5} columns={5} label={t('partner.biz.loading')} />
        ) : filteredBusinesses.length === 0 ? (
          <div className="portal-empty">
            <div className="portal-empty-icon"><Store size={26} /></div>
            <strong>{keyword ? t('partner.biz.noMatch') : t('partner.biz.none')}</strong>
            <span>{t('partner.biz.emptyText')}</span>
            {!keyword && <button className="portal-primary-button" onClick={openCreate}><Plus size={16} /> {t('partner.biz.addFirst')}</button>}
          </div>
        ) : (
          <div className="portal-table-wrap">
            <table className="portal-table">
              <thead><tr><th>{t('partner.biz.colPlace')}</th><th>{t('partner.biz.colType')}</th><th>{t('partner.biz.colAddress')}</th><th>{t('partner.biz.colStatus')}</th><th>{t('partner.biz.colActions')}</th></tr></thead>
              <tbody>
                {filteredBusinesses.map((item) => {
                  const [statusLabel, statusTone] = displayStatus(item.verificationStatus);
                  const published = item.publicationStatus === 'PUBLISHED';
                  const itemPending = isPendingReview(item.verificationStatus);
                  return (
                    <tr key={item.id}>
                      <td><div className="portal-place-cell"><div className="portal-place-thumb"><MapPin size={18} /></div><div><strong>{item.name}</strong><small>ID: {item.id}</small></div></div></td>
                      <td>{businessTypeLabel(item.businessType)}</td>
                      <td><span className="portal-address-cell">{[item.address, item.city].filter(Boolean).join(', ') || t('partner.biz.notUpdated')}</span></td>
                      <td><span className={`portal-status ${statusTone}`}>{statusLabel}</span>{published && <small className="portal-published-note">{t('partner.biz.live')}</small>}</td>
                      <td>
                        <div className="portal-row-actions">
                          <button className="portal-small-button" onClick={() => openEdit(item)} title={itemPending ? t('partner.biz.pendingReview') : t('partner.biz.edit')} disabled={itemPending}><Edit3 size={15} /></button>
                          {!itemPending && item.verificationStatus !== 'APPROVED' && (
                            <button className="portal-small-button accent" onClick={() => submitForReview(item)} title={t('partner.biz.submit')}><Send size={15} /></button>
                          )}
                          <button className="portal-small-button danger" onClick={() => hideBusiness(item)} title={t('partner.biz.hide')} disabled={itemPending}><EyeOff size={15} /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="portal-modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget && !saving && !childSaving) setModalOpen(false); }}>
          <div className="portal-modal portal-business-form" style={{ width: 'min(980px, 96vw)', maxHeight: '92vh', overflowY: 'auto' }}>
            <div className="portal-modal-header">
              <div>
                <div className="portal-eyebrow">{t('partner.biz.eyebrow')}</div>
                <h2>{editingId ? t('partner.biz.manage') : t('partner.biz.create')}</h2>
                <p>{pending ? t('partner.biz.lockedHint') : t('partner.biz.completeHint')}</p>
              </div>
              <button type="button" className="portal-icon-button" onClick={() => setModalOpen(false)} aria-label={t('partner.biz.close')} disabled={saving || childSaving}><X size={20} /></button>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 18, borderBottom: '1px solid var(--p-line)', paddingBottom: 12 }}>
              {['info', 'media', 'hours', 'notes'].map((key) => (
                <button
                  key={key}
                  type="button"
                  className={activeTab === key ? 'portal-primary-button' : 'portal-secondary-button'}
                  onClick={() => setActiveTab(key)}
                  disabled={!editingId && key !== 'info'}
                >{t(`partner.biz.tab.${key}`)}</button>
              ))}
            </div>

            {pending && <div className="portal-alert warning"><Clock3 size={16} /> {t('partner.biz.pendingBanner')}</div>}
            {detailsError && <div className="portal-alert error"><AlertCircle size={16} />{detailsError}</div>}
            {childNotice && <div className="portal-alert success"><Check size={16} />{childNotice}</div>}

            {activeTab === 'info' && (
              <form onSubmit={saveBusiness}>
                <div className="portal-form-grid">
                  <label className="portal-field full"><span>{t('partner.biz.name')}</span><input name="name" required maxLength={255} value={form.name} onChange={changeField} placeholder={t('partner.biz.namePh')} disabled={pending} /></label>
                  <label className="portal-field"><span>{t('partner.biz.type')}</span><select name="businessType" value={form.businessType} onChange={changeField} required disabled={pending}>{BUSINESS_TYPES.map((key) => <option key={key} value={key}>{businessTypeLabel(key)}</option>)}</select></label>
                  <label className="portal-field"><span>{t('partner.biz.priceLevel')}</span><select name="priceLevel" value={form.priceLevel} onChange={changeField} disabled={pending}><option value="">{t('partner.biz.price.none')}</option>{[1, 2, 3, 4].map((level) => <option key={level} value={String(level)}>{t(`partner.biz.price.${level}`)}</option>)}</select></label>
                  <label className="portal-field full"><span>{t('partner.biz.shortDesc')}</span><input name="shortDescription" maxLength={500} value={form.shortDescription} onChange={changeField} placeholder={t('partner.biz.shortDescPh')} disabled={pending} /></label>
                  <label className="portal-field full"><span>{t('partner.biz.desc')}</span><textarea name="description" rows={3} value={form.description} onChange={changeField} placeholder={t('partner.biz.descPh')} disabled={pending} /></label>
                  <label className="portal-field full"><span>{t('partner.biz.address')}</span><input name="address" required maxLength={500} value={form.address} onChange={changeField} placeholder={t('partner.biz.addressPh')} disabled={pending} /></label>
                  <Field label={t('partner.biz.ward')} name="ward" value={form.ward} onChange={changeField} disabled={pending} />
                  <Field label={t('partner.biz.district')} name="district" value={form.district} onChange={changeField} disabled={pending} />
                  <Field label={t('partner.biz.city')} name="city" required value={form.city} onChange={changeField} placeholder="Đà Lạt" disabled={pending} />
                  <Field label={t('partner.biz.province')} name="province" value={form.province} onChange={changeField} disabled={pending} />
                  <Field label="Latitude" name="latitude" type="number" step="any" min="-90" max="90" value={form.latitude} onChange={changeField} placeholder="11.9404" disabled={pending} />
                  <Field label="Longitude" name="longitude" type="number" step="any" min="-180" max="180" value={form.longitude} onChange={changeField} placeholder="108.4583" disabled={pending} />
                  {form.latitude !== '' && form.longitude !== '' && Number.isFinite(Number(form.latitude)) && Number.isFinite(Number(form.longitude)) && (
                    <div className="portal-field full">
                      <span>{t('partner.biz.checkMap')}</span>
                      <a className="portal-inline-link" href={`https://www.openstreetmap.org/?mlat=${encodeURIComponent(form.latitude)}&mlon=${encodeURIComponent(form.longitude)}#map=17/${encodeURIComponent(form.latitude)}/${encodeURIComponent(form.longitude)}`} target="_blank" rel="noreferrer">
                        <MapPin size={15} /> {t('partner.biz.openOsm')}
                      </a>
                      <small>{t('partner.biz.osmNote')}</small>
                    </div>
                  )}
                  <Field label={t('partner.biz.phone')} name="phoneNumber" value={form.phoneNumber} onChange={changeField} disabled={pending} />
                  <Field label={t('partner.biz.email')} name="email" type="email" value={form.email} onChange={changeField} disabled={pending} />
                  <Field label="Website" name="websiteUrl" type="url" value={form.websiteUrl} onChange={changeField} placeholder="https://..." disabled={pending} />
                  <Field label="Facebook" name="facebookUrl" type="url" value={form.facebookUrl} onChange={changeField} disabled={pending} />
                  <Field label="Instagram" name="instagramUrl" type="url" value={form.instagramUrl} onChange={changeField} disabled={pending} />
                </div>
                <div className="portal-form-hint"><AlertCircle size={16} /> {t('partner.biz.coordHint')}</div>
                <div className="portal-modal-actions">
                  <button type="button" className="portal-secondary-button" onClick={() => setModalOpen(false)} disabled={saving}>{t('partner.biz.close')}</button>
                  <button type="submit" className="portal-primary-button" disabled={saving || pending}>{saving ? <LoaderCircle className="portal-spin" size={17} /> : <Check size={17} />}{saving ? t('partner.biz.saving') : t('partner.biz.saveInfo')}</button>
                </div>
              </form>
            )}

            {activeTab === 'media' && (
              <section>
                <p className="portal-muted-label" style={{ marginBottom: 14 }}>{t('partner.biz.mediaHint')}</p>
                {detailsLoading ? <div className="portal-empty"><LoaderCircle className="portal-spin" size={22} />{t('partner.biz.loadingMedia')}</div> : (
                  <>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 12, marginBottom: 18 }}>
                      {media.map((item) => (
                        <div key={item.id} className="portal-panel" style={{ padding: 10 }}>
                          <img src={item.thumbnailUrl || item.mediaUrl} alt={item.caption || t('partner.biz.placePhoto')} style={{ width: '100%', height: 125, objectFit: 'cover', borderRadius: 10, background: 'var(--p-sunken)' }} />
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 8 }}>
                            <span style={{ fontSize: 13, overflowWrap: 'anywhere' }}>{item.caption || t('partner.biz.placePhoto')}{item.cover ? t('partner.biz.coverSuffix') : ''}</span>
                            <button type="button" className="portal-small-button danger" onClick={() => deleteMedia(item)} disabled={childSaving || pending} title={t('partner.biz.deleteImage')}><Trash2 size={14} /></button>
                          </div>
                        </div>
                      ))}
                      {media.length === 0 && <div className="portal-empty" style={{ gridColumn: '1 / -1' }}>{t('partner.biz.noMedia')}</div>}
                    </div>
                    <form onSubmit={addMedia} className="portal-panel" style={{ padding: 16 }}>
                      <h3 style={{ marginTop: 0 }}>{t('partner.biz.uploadTitle')}</h3>
                      <div className="portal-form-grid">
                        <label className="portal-field full">
                          <span>{t('partner.biz.pickLabel')}</span>
                          <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={handleMediaFileChange} disabled={pending || childSaving} />
                          <small className="portal-muted-label">{t('partner.biz.fileHint')}</small>
                        </label>
                        {shownMediaPreviewUrl && (
                          <div className="portal-field full">
                            <span>{t('partner.biz.preview')}</span>
                            <img src={shownMediaPreviewUrl} alt={t('partner.biz.selectedImage')} style={{ maxWidth: '100%', width: 260, maxHeight: 180, objectFit: 'cover', borderRadius: 10, border: '1px solid var(--p-line)' }} />
                            <small className="portal-muted-label">{selectedMediaFile?.name}</small>
                          </div>
                        )}
                        <label className="portal-field"><span>{t('partner.biz.caption')}</span><input value={mediaForm.caption} onChange={(e) => setMediaForm((current) => ({ ...current, caption: e.target.value }))} placeholder={t('partner.biz.captionPh')} disabled={pending || childSaving} /></label>
                        <label className="portal-field" style={{ alignSelf: 'end' }}><span>{t('partner.biz.cover')}</span><input type="checkbox" checked={mediaForm.cover} onChange={(e) => setMediaForm((current) => ({ ...current, cover: e.target.checked }))} disabled={pending || childSaving} /></label>
                      </div>
                      <div className="portal-modal-actions"><button type="submit" className="portal-primary-button" disabled={childSaving || pending || !selectedMediaFile}>{childSaving ? <LoaderCircle className="portal-spin" size={16} /> : <ImagePlus size={16} />} {childSaving ? t('partner.biz.uploading') : t('partner.biz.uploadSave')}</button></div>
                    </form>
                  </>
                )}
              </section>
            )}

            {activeTab === 'hours' && (
              <form onSubmit={saveHours}>
                <p className="portal-muted-label" style={{ marginBottom: 14 }}>{t('partner.biz.hoursHint')}</p>
                {detailsLoading ? <div className="portal-empty"><LoaderCircle className="portal-spin" size={22} />{t('partner.biz.loadingHours')}</div> : (
                  <div className="portal-panel" style={{ padding: 12 }}>
                    {hours.map((item) => {
                      const dayLabel = DAYS.includes(item.dayOfWeek) ? t(`shared.weekday.${item.dayOfWeek}`) : t('partner.biz.dayN', { n: item.dayOfWeek });
                      return (
                        <div key={item.dayOfWeek} style={{ display: 'grid', gridTemplateColumns: 'minmax(90px, 1fr) minmax(110px, 1fr) minmax(110px, 1fr) auto', gap: 12, alignItems: 'center', padding: '10px 4px', borderBottom: '1px solid var(--p-line-soft)' }}>
                          <strong>{dayLabel}</strong>
                          <label className="portal-field"><span>{t('partner.biz.open')}</span><input type="time" value={item.openTime || ''} onChange={(e) => updateHour(item.dayOfWeek, 'openTime', e.target.value)} disabled={pending || item.closed} /></label>
                          <label className="portal-field"><span>{t('partner.biz.closeTime')}</span><input type="time" value={item.closeTime || ''} onChange={(e) => updateHour(item.dayOfWeek, 'closeTime', e.target.value)} disabled={pending || item.closed} /></label>
                          <label style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 18 }}><input type="checkbox" checked={Boolean(item.closed)} onChange={(e) => updateHour(item.dayOfWeek, 'closed', e.target.checked)} disabled={pending} /> {t('partner.biz.closed')}</label>
                        </div>
                      );
                    })}
                  </div>
                )}
                <div className="portal-modal-actions"><button type="submit" className="portal-primary-button" disabled={childSaving || pending || detailsLoading}>{childSaving ? <LoaderCircle className="portal-spin" size={16} /> : <Check size={16} />} {t('partner.biz.saveHours')}</button></div>
              </form>
            )}

            {activeTab === 'notes' && (
              <section>
                <p className="portal-muted-label" style={{ marginBottom: 14 }}>{t('partner.biz.notesHint')}</p>
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.1fr) minmax(280px, .9fr)', gap: 16 }}>
                  <div>
                    {detailsLoading ? <div className="portal-empty"><LoaderCircle className="portal-spin" size={22} />{t('partner.biz.loadingNotes')}</div> : notes.filter((item) => item.active !== false).map((item) => (
                      <div key={item.id} className="portal-panel" style={{ padding: 14, marginBottom: 10 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'start' }}>
                          <div><strong>{item.title}</strong><div className="portal-muted-label">{t(`partner.biz.noteTypes.${item.noteType || 'TRAVEL_TIP'}`)}</div></div>
                          <div className="portal-row-actions">
                            <button type="button" className="portal-small-button" title={t('partner.biz.editNote')} onClick={() => editNote(item)} disabled={pending || childSaving}><Edit3 size={14} /></button>
                            <button type="button" className="portal-small-button danger" title={t('partner.biz.hideNote')} onClick={() => deleteNote(item)} disabled={pending || childSaving}><EyeOff size={14} /></button>
                          </div>
                        </div>
                        <p style={{ whiteSpace: 'pre-wrap', marginBottom: 0 }}>{item.content}</p>
                      </div>
                    ))}
                    {!detailsLoading && notes.filter((item) => item.active !== false).length === 0 && <div className="portal-empty">{t('partner.biz.noNotes')}</div>}
                  </div>
                  <form onSubmit={saveNote} className="portal-panel" style={{ padding: 16, alignSelf: 'start' }}>
                    <h3 style={{ marginTop: 0 }}>{editingNoteId ? t('partner.biz.updateNote') : t('partner.biz.addNote')}</h3>
                    <label className="portal-field"><span>{t('partner.biz.noteType')}</span><select value={noteForm.noteType} onChange={(e) => setNoteForm((current) => ({ ...current, noteType: e.target.value }))} disabled={pending}>{NOTE_TYPES.map((type) => <option key={type} value={type}>{t(`partner.biz.noteTypes.${type}`)}</option>)}</select></label>
                    <label className="portal-field"><span>{t('partner.biz.noteTitle')}</span><input required maxLength={255} value={noteForm.title} onChange={(e) => setNoteForm((current) => ({ ...current, title: e.target.value }))} disabled={pending} /></label>
                    <label className="portal-field"><span>{t('partner.biz.noteContent')}</span><textarea required rows={6} value={noteForm.content} onChange={(e) => setNoteForm((current) => ({ ...current, content: e.target.value }))} placeholder={noteForm.noteType === 'PRICE_INFO' ? t('partner.biz.pricePh') : t('partner.biz.notePh')} disabled={pending} /></label>
                    <div className="portal-modal-actions">
                      {editingNoteId && <button type="button" className="portal-secondary-button" onClick={() => { setEditingNoteId(null); setNoteForm(EMPTY_NOTE_FORM); }} disabled={childSaving}>{t('partner.biz.cancelEdit')}</button>}
                      <button type="submit" className="portal-primary-button" disabled={childSaving || pending}>{childSaving ? <LoaderCircle className="portal-spin" size={16} /> : <Check size={16} />} {editingNoteId ? t('partner.biz.update') : t('partner.biz.addNote')}</button>
                    </div>
                  </form>
                </div>
              </section>
            )}

            {activeTab !== 'info' && (
              <div className="portal-modal-actions" style={{ marginTop: 18 }}>
                <button type="button" className="portal-secondary-button" onClick={() => setModalOpen(false)} disabled={childSaving}>{t('partner.biz.close')}</button>
                {editingId && <span className="portal-muted-label">{t('partner.biz.currentStatus', { status: displayStatus(editingStatus)[0] })}</span>}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
