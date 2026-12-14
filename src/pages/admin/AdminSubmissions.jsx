import { useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, Marker, Popup, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Check, ChevronLeft, ChevronRight, Eye, FileCheck2, Image as ImageIcon, LoaderCircle,
  MapPin, RefreshCw, X, Search, LocateFixed, ExternalLink, Undo2, RotateCcw,
} from 'lucide-react';
import { SkeletonTable } from '../../components/portal/Skeleton';
import { refreshPortalCounts } from '../../utils/portalEvents';
import { adminApi } from '../../api/adminApi';
import ResilientTileLayer from '../../components/ResilientTileLayer';
import { getApiError } from '../../api/axiosClient';
import { confirmDialog } from '../../utils/dialog';
import { getLocale, t } from '../../i18n';
import { businessTypeLabel } from '../../utils/portalFormat';

const PAGE_SIZE = 20;
const listOf = (data) => Array.isArray(data)
  ? data
  : data?.content || data?.items || data?.data || [];

const statusMeta = (status) => String(status || '').toUpperCase() === 'APPROVED'
  ? [t('admin.subs.status.APPROVED'), 'success']
  : String(status || '').toUpperCase() === 'REJECTED'
    ? [t('admin.subs.status.REJECTED'), 'danger']
    : [t('admin.subs.status.PENDING'), 'warning'];

const formatDate = (value) => {
  if (!value) return '—';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toLocaleString(getLocale());
};

const safeSnapshot = (value) => {
  if (!value) return {};
  if (typeof value === 'object') return value;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

const valueOrDash = (value) => value === null || value === undefined || value === '' ? '—' : String(value);
const dayName = (day) => (Number(day) >= 1 && Number(day) <= 7 ? t(`shared.weekday.${Number(day)}`) : t('admin.subs.dayN', { n: day }));
const typeName = (type) => (type ? businessTypeLabel(type) : '—');

// Ghim dạng giọt nước vẽ bằng SVG: mũi nhọn nằm ĐÚNG giữa đáy icon (14, 38) nên iconAnchor trùng tọa độ thật.
// (Bản cũ xoay một ô vuông 45°, mũi nhọn rơi thấp hơn điểm neo ~10px -> marker trông lệch so với OpenStreetMap.)
const PIN_W = 28;
const PIN_H = 38;
const makePin = (letter, color, opacity = 1) => L.divIcon({
  className: 'admin-map-div-icon',
  html: `<svg width="${PIN_W}" height="${PIN_H}" viewBox="0 0 28 38" style="display:block;opacity:${opacity};filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))">
    <path d="M14 37 C14 37 2 22.5 2 14 A12 12 0 0 1 26 14 C26 22.5 14 37 14 37 Z" fill="${color}" stroke="#fff" stroke-width="2"/>
    <text x="14" y="18.5" text-anchor="middle" font-family="Arial,sans-serif" font-size="11" font-weight="800" fill="#fff">${letter}</text>
  </svg>`,
  iconSize: [PIN_W, PIN_H],
  iconAnchor: [PIN_W / 2, PIN_H],   // mũi nhọn
  popupAnchor: [0, -PIN_H + 4],
});
const partnerPin = makePin('P', '#2563eb');
const originalPin = makePin('G', '#64748b', 0.75); // vị trí gốc Partner gửi (khi Admin đã dời marker)
const osmPin = makePin('O', '#7c3aed');

// Khoảng cách (mét) giữa 2 tọa độ, để báo Admin đã dời marker bao xa so với vị trí Partner gửi.
const distanceMeters = (a, b) => {
  const toRad = (x) => (x * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
};

// Chỉ dời bản đồ khi marker nằm NGOÀI khung nhìn (vd. Admin gõ tọa độ mới / hoàn tác về điểm xa).
// Nhấn lên bản đồ thì marker luôn trong khung -> bản đồ đứng yên, giữ nguyên mức zoom.
function KeepMarkerInView({ position }) {
  const map = useMap();
  const lat = position?.[0];
  const lng = position?.[1];
  useEffect(() => {
    if (lat == null || lng == null) return;
    const point = L.latLng(lat, lng);
    if (!map.getBounds().pad(-0.1).contains(point)) {
      map.panTo(point, { animate: true });
    }
  }, [lat, lng, map]);
  return null;
}

function MapClickPicker({ enabled, onPick }) {
  useMapEvents({
    click(event) {
      if (enabled) onPick(event.latlng.lat, event.latlng.lng);
    },
  });
  return null;
}

function AdminDecisionMap({
  center, partnerPosition, originalPosition, candidates,
  placeMode, onSelectOsm, onPickPartner,
}) {
  const showOriginal = originalPosition && partnerPosition
    && distanceMeters(originalPosition, partnerPosition) >= 1;
  return (
    <MapContainer center={center} zoom={17} scrollWheelZoom style={{ width: '100%', height: 360, borderRadius: 12, zIndex: 0 }}>
      {/* Ảnh vệ tinh giúp Admin thấy mái nhà/lối vào thật để đặt ghim; chế độ "Bản đồ" dùng OSM để đối chiếu POI */}
      <ResilientTileLayer preset="osm" />
      <MapClickPicker enabled={placeMode === 'PARTNER'} onPick={onPickPartner} />
      <KeepMarkerInView position={partnerPosition} />
      {showOriginal && (
        <Marker position={originalPosition} icon={originalPin} zIndexOffset={-100}>
          <Popup>{t('admin.subs.originalPin')}</Popup>
        </Marker>
      )}
      {partnerPosition && (
        <Marker
          position={partnerPosition}
          icon={partnerPin}
          zIndexOffset={100}
          // Ở chế độ PARTNER có thể kéo marker để tinh chỉnh từng chút thay vì nhấn lại nhiều lần.
          draggable={placeMode === 'PARTNER'}
          eventHandlers={{
            dragend: (event) => {
              const { lat, lng } = event.target.getLatLng();
              onPickPartner(lat, lng);
            },
          }}
        >
          <Popup>{placeMode === 'PARTNER' ? t('admin.subs.adminPin') : t('admin.subs.partnerPin')}</Popup>
        </Marker>
      )}
      {candidates.map((candidate) => {
        const lat = Number(candidate.latitude);
        const lng = Number(candidate.longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
        return (
          <Marker key={candidate.id} position={[lat, lng]} icon={osmPin}
            eventHandlers={{ click: () => onSelectOsm(candidate.id) }}>
            <Popup>
              <strong>{candidate.name}</strong><br />
              {candidate.address || t('admin.common.noAddress')}<br />
              <button type="button" onClick={() => onSelectOsm(candidate.id)} style={{ marginTop: 6, color: 'var(--p-osm)', fontWeight: 700 }}>
                {t('admin.subs.pickPoi')}
              </button>
            </Popup>
          </Marker>
        );
      })}
    </MapContainer>
  );
}

function DetailField({ label, value }) {
  return (
    <div style={{ minWidth: 0, padding: '10px 12px', border: '1px solid var(--p-line)', borderRadius: 10 }}>
      <div style={{ fontSize: 12, color: 'var(--p-muted)', marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 14, fontWeight: 600, overflowWrap: 'anywhere' }}>{valueOrDash(value)}</div>
    </div>
  );
}

export default function AdminSubmissions() {
  const [rows, setRows] = useState([]);
  const [page, setPage] = useState(0);
  const [totals, setTotals] = useState({ pages: 0, items: 0 });
  const [status, setStatus] = useState('PENDING');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selected, setSelected] = useState(null);
  const [reviewNote, setReviewNote] = useState('');
  const [osmCandidates, setOsmCandidates] = useState([]);
  const [osmLoading, setOsmLoading] = useState(false);
  const [osmError, setOsmError] = useState('');
  const [placeMode, setPlaceMode] = useState('');
  const [selectedOsmPlaceId, setSelectedOsmPlaceId] = useState('');
  const [partnerLatitude, setPartnerLatitude] = useState('');
  const [partnerLongitude, setPartnerLongitude] = useState('');
  // Lịch sử các vị trí Admin đã đặt (để Hoàn tác / Ctrl+Z) và vị trí gốc Partner gửi.
  const [positionHistory, setPositionHistory] = useState([]);
  const [originalPosition, setOriginalPosition] = useState(null);
  const positionRef = useRef({ lat: '', lng: '' });
  useEffect(() => {
    positionRef.current = { lat: partnerLatitude, lng: partnerLongitude };
  }, [partnerLatitude, partnerLongitude]);

  // Ghi một vị trí vào lịch sử (bỏ qua nếu trùng bước gần nhất), tối đa 50 bước.
  const pushHistory = (position) => {
    if (!position || position.lat === '' || position.lng === '') return;
    setPositionHistory((history) => {
      const last = history[history.length - 1];
      if (last && last.lat === position.lat && last.lng === position.lng) return history;
      return [...history.slice(-49), position];
    });
  };

  const selectedSnapshot = useMemo(() => safeSnapshot(selected?.submissionData), [selected]);
  const selectedStatus = String(selected?.status || '').toUpperCase();
  const snapshotMedia = Array.isArray(selectedSnapshot.media) ? selectedSnapshot.media : [];
  const snapshotHours = Array.isArray(selectedSnapshot.hours) ? selectedSnapshot.hours : [];
  const snapshotNotes = Array.isArray(selectedSnapshot.notes) ? selectedSnapshot.notes : [];
  const snapshotIsDetailed = Number(selectedSnapshot.snapshotVersion || 1) >= 2;

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const result = await adminApi.getBusinessSubmissions({ status, page, size: PAGE_SIZE });
      const totalPages = result.totalPages ?? 1;
      // Vừa duyệt xong hồ sơ cuối của trang cuối: lùi về trang trước (effect sẽ tải lại)
      if (page > 0 && page >= totalPages) { setPage(Math.max(0, totalPages - 1)); return; }
      setRows(listOf(result));
      setTotals({ pages: totalPages, items: result.totalElements ?? listOf(result).length });
    } catch (err) {
      setError(getApiError(err, t('admin.subs.loadFailed')));
    } finally {
      setLoading(false);
    }
  };

// Tải khi mở trang / đổi bộ lọc: gọi sau một microtask (hàm tải đặt state loading ngay đầu)
  useEffect(() => {
    Promise.resolve().then(() => load());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load được tạo lại mỗi lần render
  }, [status, page]);

  const loadOsmCandidates = async (submissionId) => {
    setOsmLoading(true);
    setOsmError('');
    setOsmCandidates([]);
    setSelectedOsmPlaceId('');
    try {
      const result = await adminApi.getOsmCandidates(submissionId, { radiusMeters: 2000 });
      const list = listOf(result);
      setOsmCandidates(list);
      // Duyệt lại địa điểm đã có liên kết: chọn sẵn địa điểm cũ để Admin chỉ cần xác nhận.
      const current = list.find((item) => item.currentLink);
      if (current) {
        setSelectedOsmPlaceId(String(current.id));
        setPlaceMode('OSM');
      }
    } catch (err) {
      setOsmError(getApiError(err, t('admin.subs.osmFailed')));
    } finally {
      setOsmLoading(false);
    }
  };

  const openDetail = (row) => {
    const snapshot = safeSnapshot(row.submissionData);
    setSelected(row);
    setReviewNote(row.reviewNote || '');
    setPartnerLatitude(snapshot.latitude == null ? '' : String(snapshot.latitude));
    setPartnerLongitude(snapshot.longitude == null ? '' : String(snapshot.longitude));
    setPositionHistory([]);
    setOriginalPosition(snapshot.latitude == null || snapshot.longitude == null
      ? null
      : { lat: String(snapshot.latitude), lng: String(snapshot.longitude) });
    setPlaceMode('');
    setSelectedOsmPlaceId('');
    setOsmCandidates([]);
    setOsmError('');
    setError('');
    setNotice('');
    if (String(row.status || '').toUpperCase() === 'PENDING') {
      loadOsmCandidates(row.id);
    }
  };

  // Đặt vị trí mới và ghi vị trí cũ vào lịch sử (tối đa 50 bước).
  const setPartnerPosition = (lat, lng) => {
    const current = positionRef.current;
    const next = { lat: String(lat), lng: String(lng) };
    if (current.lat === next.lat && current.lng === next.lng) return;
    pushHistory(current);
    setPartnerLatitude(next.lat);
    setPartnerLongitude(next.lng);
  };

  const undoPartnerPosition = () => {
    const previous = positionHistory[positionHistory.length - 1];
    if (!previous) return;
    setPositionHistory(positionHistory.slice(0, -1));
    setPartnerLatitude(previous.lat);
    setPartnerLongitude(previous.lng);
  };

  const resetToOriginalPosition = () => {
    if (originalPosition) setPartnerPosition(originalPosition.lat, originalPosition.lng);
  };

  // Ctrl+Z / Cmd+Z khi đang chỉnh vị trí PARTNER. Bỏ qua khi con trỏ đang trong ô nhập (để ô nhập tự hoàn tác chữ).
  const undoRef = useRef(undoPartnerPosition);
  useEffect(() => { undoRef.current = undoPartnerPosition; });
  useEffect(() => {
    if (!selected || placeMode !== 'PARTNER') return undefined;
    const onKeyDown = (event) => {
      if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.key.toLowerCase() !== 'z') return;
      const tag = event.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || event.target?.isContentEditable) return;
      event.preventDefault();
      undoRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selected, placeMode]);

  const review = async (row, action) => {
    const note = reviewNote.trim();
    if (action === 'reject' && !note) {
      setError(t('admin.subs.noteRequired'));
      return;
    }

    let approvalDecision = null;
    if (action === 'approve') {
      if (placeMode !== 'OSM' && placeMode !== 'PARTNER') {
        setError(t('admin.subs.pickMode'));
        return;
      }
      if (placeMode === 'OSM') {
        if (!selectedOsmPlaceId) {
          setError(t('admin.subs.pickOsm'));
          return;
        }
        approvalDecision = {
          note,
          placeProvider: 'OSM',
          placeId: Number(selectedOsmPlaceId),
          latitude: null,
          longitude: null,
        };
      } else {
        const lat = Number(partnerLatitude);
        const lng = Number(partnerLongitude);
        if (!partnerLatitude || !partnerLongitude || !Number.isFinite(lat) || !Number.isFinite(lng)
            || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
          setError(t('admin.subs.badPartnerCoords'));
          return;
        }
        approvalDecision = {
          note,
          placeProvider: 'PARTNER',
          placeId: null,
          latitude: lat,
          longitude: lng,
        };
      }
    }

    const title = row.businessName || selectedSnapshot.name || `#${row.businessId || row.id}`;
    const confirmation = placeMode === 'OSM'
      ? t('admin.subs.confirmOsm', { title })
      : t('admin.subs.confirmPartner', { title });
    if (action === 'approve' && !(await confirmDialog({
      title: t('admin.subs.approveTitle'), message: confirmation, tone: 'success', icon: 'approve', confirmText: t('admin.subs.approve'),
    }))) return;
    if (action === 'reject' && !(await confirmDialog({
      title: t('admin.subs.rejectTitle'), message: t('admin.subs.rejectText', { title }),
      tone: 'danger', icon: 'reject', confirmText: t('admin.subs.reject'),
    }))) return;

    setBusyId(row.id);
    setError('');
    setNotice('');
    try {
      if (action === 'approve') {
        await adminApi.approveBusinessSubmission(row.id, approvalDecision);
      } else {
        await adminApi.rejectBusinessSubmission(row.id, note);
      }
      refreshPortalCounts();
      setNotice(action === 'approve'
        ? (approvalDecision.placeProvider === 'OSM'
          ? t('admin.subs.approvedOsm')
          : t('admin.subs.approvedPartner'))
        : t('admin.subs.rejected'));
      setSelected(null);
      await load();
    } catch (err) {
      setError(getApiError(err, t('admin.subs.actionFailed')));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="portal-page">
      <div className="portal-page-heading">
        <div>
          <h1>{t('admin.subs.title')}</h1>
          <p>{t('admin.subs.subtitle')}</p>
        </div>
        <button className="portal-secondary-button" onClick={load} disabled={loading}>
          <RefreshCw size={16} className={loading ? 'portal-spin' : ''} /> {t('admin.common.refresh')}
        </button>
      </div>

      {error && <div className="portal-alert error">{error}</div>}
      {notice && <div className="portal-alert success"><Check size={16} />{notice}</div>}

      <div className="portal-review-guidance">
        <strong>{t('admin.subs.checklist')}</strong>
        <span>{t('admin.subs.check1')}</span>
        <span>{t('admin.subs.check2')}</span>
        <span>{t('admin.subs.check3')}</span>
        <span>{t('admin.subs.check4')}</span>
        <span>{t('admin.subs.check5')}</span>
      </div>

      <div className="portal-filter-row">
        <label>{t('admin.common.status')}</label>
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(0); }}>
          <option value="PENDING">{t('admin.subs.status.PENDING')}</option>
          <option value="APPROVED">{t('admin.subs.status.APPROVED')}</option>
          <option value="REJECTED">{t('admin.subs.filterRejected')}</option>
          <option value="ALL">{t('admin.common.all')}</option>
        </select>
        <span>{t('admin.subs.count', { count: totals.items })}</span>
      </div>

      <section className="portal-panel portal-table-panel">
        {loading ? (
          <SkeletonTable rows={5} columns={5} label={t('admin.subs.loading')} />
        ) : rows.length === 0 ? (
          <div className="portal-empty">
            <div className="portal-empty-icon"><FileCheck2 size={26} /></div>
            <strong>{t('admin.subs.empty')}</strong>
            <span>{t('admin.subs.emptyText')}</span>
          </div>
        ) : (
          <div className="portal-table-wrap">
            <table className="portal-table">
              <thead><tr><th>{t('admin.subs.colPlace')}</th><th>Partner</th><th>{t('admin.subs.colType')}</th><th>{t('admin.subs.colDate')}</th><th>{t('admin.common.status')}</th><th>{t('admin.common.actions')}</th></tr></thead>
              <tbody>
                {rows.map((row) => {
                  const [label, tone] = statusMeta(row.status);
                  const snapshot = safeSnapshot(row.submissionData);
                  const businessName = row.businessName || snapshot.name || t('admin.subs.placeId', { id: row.businessId || row.id });
                  return (
                    <tr key={row.id}>
                      <td><strong>{businessName}</strong><small>Submission #{row.id}</small></td>
                      <td>{row.partnerName || row.partner?.displayName || row.submittedByName || row.submittedByEmail || '—'}</td>
                      <td>{row.submissionType || row.targetType || row.actionType || 'BUSINESS_PROFILE'}</td>
                      <td>{formatDate(row.submittedAt || row.createdAt)}</td>
                      <td><span className={`portal-status ${tone}`}>{label}</span></td>
                      <td>
                        <div className="portal-row-actions">
                          <button className="portal-small-button" onClick={() => openDetail(row)} title={t('admin.subs.view')}><Eye size={15} /></button>
                          {String(row.status || '').toUpperCase() === 'PENDING' && (
                            <>
                              <button className="portal-small-button accent" disabled={busyId === row.id} onClick={() => { openDetail(row); setReviewNote(''); }} title={t('admin.subs.viewApprove')}><Check size={15} /></button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {totals.pages > 1 && (
        <div className="portal-filter-row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="portal-small-button" disabled={loading || page === 0}
            onClick={() => setPage((p) => p - 1)} title={t('admin.common.prevPage')}><ChevronLeft size={15} /></button>
          <span>{t('admin.common.pageOf', { page: page + 1, total: totals.pages })}</span>
          <button type="button" className="portal-small-button" disabled={loading || page >= totals.pages - 1}
            onClick={() => setPage((p) => p + 1)} title={t('admin.common.nextPage')}><ChevronRight size={15} /></button>
        </div>
      )}

      {selected && (
        <div className="portal-modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget && !busyId) setSelected(null); }}>
          <div className="portal-modal" style={{ width: 'min(1050px, 96vw)', maxHeight: '92vh', overflowY: 'auto' }}>
            <div className="portal-modal-header">
              <div>
                <div className="portal-eyebrow">{t('admin.subs.requestId', { id: selected.id })}</div>
                <h2>{selectedSnapshot.name || selected.businessName || t('admin.subs.placeId', { id: selected.businessId })}</h2>
                <p>{t('admin.subs.sentBy', { date: formatDate(selected.submittedAt), email: selected.submittedByEmail || t('admin.subs.noSender') })}</p>
              </div>
              <button type="button" className="portal-icon-button" onClick={() => setSelected(null)} disabled={Boolean(busyId)} aria-label={t('admin.common.close')}><X size={20} /></button>
            </div>

            {!snapshotIsDetailed && (
              <div className="portal-alert warning" style={{ marginBottom: 16 }}>
                {t('admin.subs.oldSnapshot')}
              </div>
            )}

            <section style={{ marginBottom: 22 }}>
              <h3>{t('admin.subs.info')}</h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10 }}>
                <DetailField label={t('admin.subs.name')} value={selectedSnapshot.name || selected.businessName} />
                <DetailField label={t('admin.subs.type')} value={typeName(selectedSnapshot.businessType || selected.businessType)} />
                <DetailField label={t('admin.subs.shortDesc')} value={selectedSnapshot.shortDescription} />
                <DetailField label={t('admin.subs.priceLevel')} value={selectedSnapshot.priceLevel ? `${selectedSnapshot.priceLevel}/4` : t('admin.subs.notDeclared')} />
                <DetailField label={t('admin.subs.address')} value={[
                  selectedSnapshot.address, selectedSnapshot.ward, selectedSnapshot.district,
                  selectedSnapshot.city, selectedSnapshot.province,
                ].filter(Boolean).join(', ')} />
                <DetailField label={t('admin.subs.coords')} value={selectedSnapshot.latitude != null && selectedSnapshot.longitude != null
                  ? `${selectedSnapshot.latitude}, ${selectedSnapshot.longitude}` : t('admin.subs.notDeclared')} />
                <DetailField label={t('admin.subs.phone')} value={selectedSnapshot.phoneNumber} />
                <DetailField label="Email" value={selectedSnapshot.email} />
                <DetailField label="Website" value={selectedSnapshot.websiteUrl} />
                <DetailField label="Facebook" value={selectedSnapshot.facebookUrl} />
                <DetailField label="Instagram" value={selectedSnapshot.instagramUrl} />
                <DetailField label={t('admin.subs.operating')} value={selectedSnapshot.operatingStatus} />
              </div>
              {selectedSnapshot.description && <div style={{ marginTop: 10, padding: 12, background: 'var(--p-sunken)', borderRadius: 10 }}><strong>{t('admin.subs.fullDesc')}</strong><p style={{ whiteSpace: 'pre-wrap', marginBottom: 0 }}>{selectedSnapshot.description}</p></div>}
              {selectedSnapshot.latitude != null && selectedSnapshot.longitude != null && (
                <a
                  href={`https://www.openstreetmap.org/?mlat=${encodeURIComponent(selectedSnapshot.latitude)}&mlon=${encodeURIComponent(selectedSnapshot.longitude)}#map=17/${encodeURIComponent(selectedSnapshot.latitude)}/${encodeURIComponent(selectedSnapshot.longitude)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="portal-inline-link"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 10 }}
                ><MapPin size={15} /> {t('admin.subs.checkOsm')}</a>
              )}
            </section>

            <section style={{ marginBottom: 22, padding: 16, border: '1px solid var(--p-line)', borderRadius: 14, background: 'var(--p-sunken)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                <div>
                  <h3 style={{ marginBottom: 5 }}>{t('admin.subs.mapTitle')}</h3>
                  <p style={{ color: 'var(--p-muted)', fontSize: 13, margin: 0 }}>
                    {t('admin.subs.mapText')}
                  </p>
                </div>
                <button type="button" className="portal-secondary-button" onClick={() => loadOsmCandidates(selected.id)} disabled={osmLoading}>
                  <Search size={15} /> {osmLoading ? t('admin.subs.searchingOsm') : t('admin.subs.searchOsm')}
                </button>
              </div>

              <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap', margin: '14px 0' }}>
                <button type="button" className={placeMode === 'OSM' ? 'portal-primary-button' : 'portal-secondary-button'}
                  onClick={() => setPlaceMode('OSM')}>
                  <MapPin size={15} /> {t('admin.subs.linkExisting')}
                </button>
                <button type="button" className={placeMode === 'PARTNER' ? 'portal-primary-button' : 'portal-secondary-button'}
                  onClick={() => { setPlaceMode('PARTNER'); setSelectedOsmPlaceId(''); }}>
                  <LocateFixed size={15} /> {t('admin.subs.createPartner')}
                </button>
              </div>

              {osmError && <div className="portal-alert warning" style={{ marginBottom: 12 }}>{osmError}</div>}
              {placeMode === 'OSM' && (
                <div style={{ marginBottom: 12, padding: 12, borderRadius: 10, background: 'var(--p-osm-bg)', color: 'var(--p-osm)', fontSize: 13 }}>
                  {t('admin.subs.osmHint')}
                </div>
              )}
              {placeMode === 'PARTNER' && (
                <div style={{ marginBottom: 12, padding: 12, borderRadius: 10, background: 'var(--p-info-bg)', color: 'var(--p-info)', fontSize: 13 }}>
                  {t('admin.subs.partnerHint')}
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(240px, .85fr) minmax(0, 1.4fr)', gap: 14, alignItems: 'start' }}>
                <div style={{ minWidth: 0 }}>
                  {placeMode === 'OSM' ? (
                    <>
                      <strong style={{ display: 'block', marginBottom: 8, fontSize: 13 }}>{t('admin.subs.found', { count: osmCandidates.length })}</strong>
                      {osmLoading ? <div className="portal-empty" style={{ minHeight: 100 }}>{t('admin.subs.querying')}</div>
                        : osmCandidates.length === 0 ? (
                          <div className="portal-alert warning">
                            {osmError ? t('admin.subs.osmUnchecked') : t('admin.subs.osmNone')}
                            {' '}{t('admin.subs.usePartner')}
                            <button type="button" className="portal-secondary-button" style={{ marginTop: 8 }}
                              onClick={() => { setPlaceMode('PARTNER'); setSelectedOsmPlaceId(''); }}>
                              <LocateFixed size={15} /> {t('admin.subs.switchPartner')}
                            </button>
                          </div>
                        )
                          : <div style={{ display: 'grid', gap: 8, maxHeight: 340, overflowY: 'auto' }}>
                            {osmCandidates.map((candidate) => {
                              const active = String(selectedOsmPlaceId) === String(candidate.id);
                              return (
                                <button key={candidate.id} type="button" onClick={() => { setSelectedOsmPlaceId(String(candidate.id)); setPlaceMode('OSM'); }}
                                  style={{ textAlign: 'left', padding: 11, borderRadius: 11, border: active ? '2px solid var(--p-osm)' : '1px solid var(--p-line)', background: active ? 'var(--p-osm-bg)' : 'var(--p-raised)', cursor: 'pointer' }}>
                                  <strong style={{ display: 'block', color: 'var(--p-ink)', fontSize: 13 }}>{candidate.name}</strong>
                                  <span style={{ display: 'block', color: 'var(--p-muted)', fontSize: 11, marginTop: 3 }}>{candidate.address || t('admin.common.noAddress')}</span>
                                  <span style={{ display: 'block', color: 'var(--p-osm)', fontSize: 11, marginTop: 5 }}>
                                    {candidate.provider === 'OVERTURE' ? 'Overture'
                                      : candidate.provider === 'PARTNER' ? t('admin.subs.partnerPlace')
                                        : `OSM ${candidate.providerPlaceId}`} · {candidate.distanceMeters == null ? t('admin.subs.unknownDistance') : `${Math.round(candidate.distanceMeters)} m`}
                                  </span>
                                  {candidate.currentLink && <span style={{ display: 'block', marginTop: 5, color: 'var(--p-ink)', fontWeight: 700, fontSize: 11 }}>{t('admin.subs.currentLink')}</span>}
                                  {active && <span style={{ display: 'block', marginTop: 5, color: 'var(--p-osm)', fontWeight: 800, fontSize: 11 }}>{t('admin.subs.selected')}</span>}
                                </button>
                              );
                            })}
                          </div>}
                    </>
                  ) : placeMode === 'PARTNER' ? (
                    <>
                      <strong style={{ display: 'block', marginBottom: 8, fontSize: 13 }}>{t('admin.subs.adminCoords')}</strong>
                      <label className="portal-field" style={{ marginBottom: 9 }}>
                        <span>Latitude</span>
                        <input type="number" step="any" min="-90" max="90" value={partnerLatitude}
                          onFocus={() => pushHistory(positionRef.current)}
                          onChange={(event) => setPartnerLatitude(event.target.value)} placeholder="Latitude" />
                      </label>
                      <label className="portal-field" style={{ marginBottom: 9 }}>
                        <span>Longitude</span>
                        <input type="number" step="any" min="-180" max="180" value={partnerLongitude}
                          onFocus={() => pushHistory(positionRef.current)}
                          onChange={(event) => setPartnerLongitude(event.target.value)} placeholder="Longitude" />
                      </label>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '4px 0 10px' }}>
                        <button type="button" className="portal-secondary-button" onClick={undoPartnerPosition}
                          disabled={positionHistory.length === 0} title={t('admin.subs.undoTitle')}>
                          <Undo2 size={15} /> {t('admin.subs.undo')}{positionHistory.length > 0 ? ` (${positionHistory.length})` : ''}
                        </button>
                        <button type="button" className="portal-secondary-button" onClick={resetToOriginalPosition}
                          disabled={!originalPosition
                            || (originalPosition.lat === partnerLatitude && originalPosition.lng === partnerLongitude)}>
                          <RotateCcw size={15} /> {t('admin.subs.resetPartner')}
                        </button>
                      </div>
                      {(() => {
                        const lat = Number(partnerLatitude);
                        const lng = Number(partnerLongitude);
                        if (!originalPosition || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
                        const moved = distanceMeters([Number(originalPosition.lat), Number(originalPosition.lng)], [lat, lng]);
                        return moved >= 1 ? (
                          <p style={{ color: 'var(--p-info)', fontSize: 12, margin: '0 0 8px' }}>
                            {t('admin.subs.moved', { m: Math.round(moved) })}
                          </p>
                        ) : null;
                      })()}
                      <p style={{ color: 'var(--p-muted)', fontSize: 11, lineHeight: 1.5 }}>
                        {t('admin.subs.dragHint')}{' '}
                        {t('admin.subs.savedOnPartner')}
                      </p>
                    </>
                  ) : (
                    <div className="portal-empty" style={{ minHeight: 180, border: '1px dashed var(--p-line)', borderRadius: 12 }}>
                      {t('admin.subs.pickOption')}
                    </div>
                  )}
                </div>

                <div style={{ minWidth: 0 }}>
                  {(() => {
                    const lat = Number(partnerLatitude);
                    const lng = Number(partnerLongitude);
                    const partnerValid = partnerLatitude !== '' && partnerLongitude !== ''
                      && Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
                    const firstCandidate = osmCandidates.find((item) => Number.isFinite(Number(item.latitude)) && Number.isFinite(Number(item.longitude)));
                    const center = partnerValid ? [lat, lng]
                      : firstCandidate ? [Number(firstCandidate.latitude), Number(firstCandidate.longitude)] : null;
                    return center ? (
                      <>
                        <AdminDecisionMap
                          // Key chỉ theo hồ sơ: đổi tọa độ KHÔNG tạo lại bản đồ (trước đây mỗi lần nhấn bản đồ bị reset zoom).
                          key={selected.id}
                          center={center}
                          partnerPosition={partnerValid ? [lat, lng] : null}
                          originalPosition={originalPosition ? [Number(originalPosition.lat), Number(originalPosition.lng)] : null}
                          candidates={osmCandidates}
                          placeMode={placeMode}
                          onSelectOsm={(id) => { setSelectedOsmPlaceId(String(id)); setPlaceMode('OSM'); }}
                          onPickPartner={(pickedLat, pickedLng) => setPartnerPosition(pickedLat.toFixed(7), pickedLng.toFixed(7))}
                        />
                        {partnerValid && (
                          <a className="portal-inline-link" style={{ marginTop: 8 }} target="_blank" rel="noreferrer"
                            href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`}>
                            <ExternalLink size={14} /> {t('admin.subs.openPartnerOsm')}
                          </a>
                        )}
                      </>
                    ) : <div className="portal-empty" style={{ minHeight: 260, border: '1px dashed var(--p-line)', borderRadius: 12 }}>{t('admin.subs.noCoords')}</div>;
                  })()}
                </div>
              </div>
              <p style={{ margin: '10px 0 0', color: 'var(--p-faint)', fontSize: 10 }}>
                {t('admin.subs.attribution')}
              </p>
            </section>

            <section style={{ marginBottom: 22 }}>
              <h3><ImageIcon size={17} style={{ verticalAlign: 'middle', marginRight: 6 }} />{t('admin.subs.photos', { count: snapshotMedia.length })}</h3>
              {snapshotMedia.length ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 12 }}>
                  {snapshotMedia.map((item, index) => (
                    <div key={item.id || index} className="portal-panel" style={{ padding: 10 }}>
                      <a href={item.mediaUrl} target="_blank" rel="noreferrer">
                        <img src={item.thumbnailUrl || item.mediaUrl} alt={item.caption || t('admin.common.placePhoto')} style={{ width: '100%', height: 135, objectFit: 'cover', borderRadius: 9, background: 'var(--p-sunken)' }} />
                      </a>
                      <div style={{ fontSize: 13, marginTop: 7 }}>{item.caption || t('admin.common.placePhoto')}{item.cover ? t('admin.common.coverSuffix') : ''}</div>
                    </div>
                  ))}
                </div>
              ) : <p className="portal-muted-label">{t('admin.subs.noPhotos')}</p>}
            </section>

            <section style={{ marginBottom: 22 }}>
              <h3>{t('admin.subs.hours', { count: snapshotHours.length })}</h3>
              {snapshotHours.length ? (
                <div className="portal-panel" style={{ padding: 12 }}>
                  {snapshotHours.map((item, index) => (
                    <div key={item.id || item.dayOfWeek || index} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '8px 4px', borderBottom: '1px solid var(--p-line-soft)' }}>
                      <strong>{dayName(item.dayOfWeek)}</strong>
                      <span>{item.closed ? t('admin.subs.closed') : `${String(item.openTime || '').slice(0, 5)} – ${String(item.closeTime || '').slice(0, 5)}`}</span>
                    </div>
                  ))}
                </div>
              ) : <p className="portal-muted-label">{t('admin.subs.noHours')}</p>}
            </section>

            <section style={{ marginBottom: 22 }}>
              <h3>{t('admin.subs.notes', { count: snapshotNotes.length })}</h3>
              {snapshotNotes.length ? snapshotNotes.map((item, index) => (
                <div key={item.id || index} className="portal-panel" style={{ padding: 13, marginBottom: 9 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                    <strong>{item.title || t('admin.subs.note')}</strong>
                    <span className="portal-status neutral">{item.noteType || 'TRAVEL_TIP'}</span>
                  </div>
                  <p style={{ whiteSpace: 'pre-wrap', margin: '8px 0 0' }}>{item.content || '—'}</p>
                  {item.active === false && <small className="portal-muted-label">{t('admin.subs.noteHidden')}</small>}
                </div>
              )) : <p className="portal-muted-label">{t('admin.subs.noNotes')}</p>}
            </section>

            {selected.reviewNote && (
              <div className="portal-alert warning" style={{ marginBottom: 16 }}>
                <strong>{t('admin.subs.previous')}</strong> {selected.reviewNote}
              </div>
            )}

            {selectedStatus === 'PENDING' ? (
              <section style={{ borderTop: '1px solid var(--p-line)', paddingTop: 16 }}>
                <label className="portal-field full">
                  <span>{t('admin.subs.noteLabel')}</span>
                  <textarea rows={3} value={reviewNote} onChange={(e) => setReviewNote(e.target.value)} placeholder={t('admin.subs.notePh')} />
                </label>
                {/* Lỗi phải hiện NGAY TRONG hộp thoại; thông báo ở đầu trang bị hộp thoại che mất. */}
                {error && <div className="portal-alert error" style={{ marginTop: 10 }}>{error}</div>}
                {!error && (placeMode === '' || (placeMode === 'OSM' && !selectedOsmPlaceId)) && (
                  <p style={{ color: 'var(--p-muted)', fontSize: 12, marginTop: 10 }}>
                    {placeMode === '' ? t('admin.subs.needMode')
                      : t('admin.subs.needPoi')}
                  </p>
                )}
                <div className="portal-modal-actions">
                  <button type="button" className="portal-secondary-button" onClick={() => setSelected(null)} disabled={Boolean(busyId)}>{t('admin.common.close')}</button>
                  <button type="button" className="portal-secondary-button" onClick={() => review(selected, 'reject')} disabled={Boolean(busyId)}>
                    {busyId === selected.id ? <LoaderCircle className="portal-spin" size={16} /> : <X size={16} />} {t('admin.subs.reject')}
                  </button>
                  <button type="button" className="portal-primary-button" onClick={() => review(selected, 'approve')} disabled={Boolean(busyId)}>
                    {busyId === selected.id ? <LoaderCircle className="portal-spin" size={16} /> : <Check size={16} />} {t('admin.subs.confirmApprove')}
                  </button>
                </div>
              </section>
            ) : (
              <div className="portal-modal-actions"><button type="button" className="portal-secondary-button" onClick={() => setSelected(null)}>{t('admin.common.close')}</button></div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}