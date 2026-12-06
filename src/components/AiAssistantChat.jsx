import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import {
  Bot,
  CalendarDays,
  GripVertical,
  MapPin,
  MessageCircle,
  Minus,
  Send,
  Sparkles,
  X,
  Wallet,
  LoaderCircle,
  Plus,
  Star,
  Route,
  BadgeCheck,
  Map as MapIcon,
  Info,
  Search,
  Maximize2,
  Minimize2,
  GripHorizontal,
  CheckCircle2,
  ExternalLink,
} from 'lucide-react';
import { API_BASE_URL } from '../config/api';
import { toast } from '../utils/toast';
import useDraggableBubble from '../hooks/useDraggableBubble';
import { t, withLabels } from '../i18n';

const PLACE_MIME_TYPE = 'application/x-travel-place';

const formatVND = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) return null;
  return `${amount.toLocaleString('vi-VN')} ₫`;
};

const getPlaceCoordinates = (place) => {
  const latitude = place?.latitude ?? place?.lat ?? place?.location?.latitude ?? null;
  const longitude = place?.longitude ?? place?.lon ?? place?.lng ?? place?.location?.longitude ?? null;
  return {
    latitude: latitude === null ? null : Number(latitude),
    longitude: longitude === null ? null : Number(longitude),
  };
};

const normalizeRecommendations = (data) => {
  const raw = data?.recommendations ?? data?.places ?? data?.results ?? [];
  const items = Array.isArray(raw)
    ? raw.flatMap((item) => Array.isArray(item) ? item : [item])
    : Array.isArray(raw?.items)
      ? raw.items
      : Array.isArray(raw?.places)
        ? raw.places
        : [];

  const seen = new Set();
  return items.filter((place) => {
    if (!place || typeof place !== 'object') return false;
    const name = place.name || place.placeName;
    if (!name) return false;
    const key = place.placeId != null
      ? `id:${place.placeId}`
      : `${String(name).trim().toLocaleLowerCase()}|${place.latitude ?? ''}|${place.longitude ?? ''}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

// 2026-11-27 -> 27/11/2026 (giữ nguyên nếu không đúng dạng)
const viDate = (iso) => {
  const m = /^([0-9]{4})-([0-9]{2})-([0-9]{2})/.exec(String(iso || ''));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : (iso || '?');
};

const makeGreeting = (trip) => {
  const destination = trip?.destination?.trim();
  const budget = formatVND(trip?.totalBudget);
  const dateText = trip?.startDate
    ? (trip?.endDate ? t('tripTools.ai.dateRange', { start: viDate(trip.startDate), end: viDate(trip.endDate) }) : viDate(trip.startDate))
    : t('tripTools.ai.noDate');

  if (destination) {
    return t('tripTools.ai.greeting', { destination, dates: dateText, budget: budget ? t('tripTools.ai.budgetPart', { budget }) : '' });
  }
  return t('tripTools.ai.greetingNoDest');
};

// Nhãn độ tin cậy do backend gắn (trustLevel). Dữ liệu cũ chưa có trustLevel thì suy ra từ provider.
const getTrustLevel = (place) => {
  if (place?.trustLevel) return place.trustLevel;
  if (String(place?.provider || '').toUpperCase() === 'PARTNER') return 'VERIFIED';
  return Number(place?.placeId ?? place?.id) > 0 ? 'MAP_DATA' : 'AI_REFERENCE';
};

const TRUST_STYLES = Object.fromEntries(withLabels([
  { key: 'VERIFIED', Icon: BadgeCheck, className: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  { key: 'MAP_DATA', Icon: MapIcon, className: 'bg-sky-50 text-sky-700 ring-sky-200' },
  { key: 'AI_REFERENCE', Icon: Info, className: 'bg-amber-50 text-amber-800 ring-amber-200' },
], 'tripTools.ai.trust').map((style) => [style.key, style]));

// ================= KHUNG CHAT KÉO THẢ / ĐỔI KÍCH THƯỚC =================
// Vị trí + kích thước được nhớ trong localStorage để lần sau mở lại đúng chỗ người dùng đã đặt.
const WINDOW_KEY = 'travel.aiChatWindow';
const MIN_W = 340;
const MIN_H = 420;
const EDGE = 8;           // lề tối thiểu với mép màn hình
const COMPACT_BREAKPOINT = 640; // màn hình nhỏ hơn: khung chat cố định toàn màn hình như cũ

const clampNumber = (value, min, max) => Math.max(min, Math.min(max, value));

const clampWindow = (win) => {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const w = clampNumber(win.w, Math.min(MIN_W, vw - EDGE * 2), vw - EDGE * 2);
  const h = clampNumber(win.h, Math.min(MIN_H, vh - EDGE * 2), vh - EDGE * 2);
  return {
    w,
    h,
    x: clampNumber(win.x, EDGE, vw - w - EDGE),
    y: clampNumber(win.y, EDGE, vh - h - EDGE),
  };
};

// Mặc định giống vị trí cũ: góc dưới bên phải, phía trên nút bong bóng.
const defaultWindow = () => {
  const w = Math.min(540, window.innerWidth - 32);
  const h = Math.min(780, window.innerHeight - 120);
  return clampWindow({ w, h, x: window.innerWidth - w - 20, y: window.innerHeight - h - 96 });
};

const readWindow = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(WINDOW_KEY) || 'null');
    if (saved && ['x', 'y', 'w', 'h'].every((key) => Number.isFinite(saved[key]))) return clampWindow(saved);
  } catch {
    // localStorage hỏng hoặc bị chặn: dùng vị trí mặc định
  }
  return defaultWindow();
};

const saveWindow = (win) => {
  try { localStorage.setItem(WINDOW_KEY, JSON.stringify(win)); } catch { /* bỏ qua */ }
};

const getPlaceName = (place) => place?.name || place?.placeName || place?.displayName?.text || '';
const getPlacePrice = (place) => place?.estimatedPrice ?? place?.estimatedCostMin ?? place?.estimatedCost ?? place?.price ?? null;
const getPlaceDistanceKm = (place) => {
  if (place?.distanceKm != null && Number.isFinite(Number(place.distanceKm))) return Number(place.distanceKm);
  if (place?.distanceMeters != null && Number.isFinite(Number(place.distanceMeters))) return Number(place.distanceMeters) / 1000;
  return null;
};

export default function AiAssistantChat({ tripId, trip, onTripUpdated, onAddPlaceToDay }) {
  const tripDays = Array.isArray(trip?.tripDays) ? trip.tripDays : [];
  const firstDayId = tripDays[0]?.id != null ? String(tripDays[0].id) : '';

  const [isOpen, setIsOpen] = useState(false);
  // Bong bóng mở chat kéo thả được, thả ra thì hút vào mép / góc gần nhất (kiểu AssistiveTouch)
  const bubble = useDraggableBubble({ storageKey: 'ai-chat-bubble-pos', size: 56, margin: 20 });
  const [win, setWin] = useState(readWindow);
  const [isMaximized, setIsMaximized] = useState(false);
  const [isCompact, setIsCompact] = useState(() => window.innerWidth < COMPACT_BREAKPOINT);
  const [interaction, setInteraction] = useState(null); // null | 'move' | 'resize-se' | 'resize-nw'
  const interactionRef = useRef(null); // { mode, startX, startY, startWin }

  // Màn hình đổi kích thước: giữ khung chat trong màn hình, chuyển chế độ gọn trên điện thoại.
  useEffect(() => {
    const onResize = () => {
      setIsCompact(window.innerWidth < COMPACT_BREAKPOINT);
      setWin((current) => clampWindow(current));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Kéo tiêu đề để di chuyển, kéo góc để đổi kích thước.
  useEffect(() => {
    if (!interaction) return undefined;
    const onMove = (event) => {
      const state = interactionRef.current;
      if (!state) return;
      const dx = event.clientX - state.startX;
      const dy = event.clientY - state.startY;
      const start = state.startWin;
      let next;
      if (state.mode === 'move') {
        next = { ...start, x: start.x + dx, y: start.y + dy };
      } else if (state.mode === 'resize-se') {
        next = { ...start, w: start.w + dx, h: start.h + dy };
      } else {
        // Góc trên-trái: kéo lên/sang trái để phóng to, cạnh dưới-phải đứng yên.
        const w = clampNumber(start.w - dx, MIN_W, start.x + start.w - EDGE);
        const h = clampNumber(start.h - dy, MIN_H, start.y + start.h - EDGE);
        next = { w, h, x: start.x + start.w - w, y: start.y + start.h - h };
      }
      setWin(clampWindow(next));
    };
    const onUp = () => {
      interactionRef.current = null;
      setInteraction(null);
      setWin((current) => { saveWindow(current); return current; });
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    document.body.style.userSelect = 'none';
    document.body.style.cursor = interaction === 'move' ? 'grabbing' : 'nwse-resize';
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
    };
  }, [interaction]);

  const startInteraction = (event, mode) => {
    if (isCompact || isMaximized || event.button !== 0) return;
    if (mode === 'move' && event.target.closest('button, a, input, select, textarea')) return;
    event.preventDefault();
    interactionRef.current = { mode, startX: event.clientX, startY: event.clientY, startWin: win };
    setInteraction(mode);
  };

  const resetWindow = () => {
    const next = defaultWindow();
    setIsMaximized(false);
    setWin(next);
    saveWindow(next);
  };

  const windowStyle = isCompact
    ? undefined
    : isMaximized
      ? { left: 16, top: 16, width: 'calc(100vw - 32px)', height: 'calc(100vh - 32px)' }
      : { left: win.x, top: win.y, width: win.w, height: win.h };
  const [messages, setMessages] = useState(() => [{
    sender: 'ai',
    text: makeGreeting(trip),
    recommendations: [],
  }]);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [conversationId, setConversationId] = useState(null);
  // Ngày đang chọn để thêm địa điểm; chưa chọn (hoặc chuyến vừa có ngày đầu tiên) thì dùng ngày 1
  const [pickedDayId, setTargetDayId] = useState(firstDayId);
  const targetDayId = pickedDayId || firstDayId;
  const [addingPlaceId, setAddingPlaceId] = useState(null);
  // Thẻ đã được thêm vào ngày nào: hiện ngay trên thẻ, KHÔNG thêm tin nhắn mới (tránh khung chat tự cuộn xuống).
  const [addedPlaces, setAddedPlaces] = useState({}); // { placeKey: [dayNumber, ...] }
  const messagesBoxRef = useRef(null);
  const nearBottomRef = useRef(true);
  const [placeCoverImages, setPlaceCoverImages] = useState({});
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const sendingRef = useRef(false);
  const requestedCoverIdsRef = useRef(new Set());

  // Đổi chuyến đi / điểm đến: làm mới khung chat ngay trong lúc render (không cần effect)
  const resetKey = `${tripId}|${trip?.destination ?? ''}|${firstDayId}`;
  const [lastResetKey, setLastResetKey] = useState(resetKey);
  if (lastResetKey !== resetKey) {
    setLastResetKey(resetKey);
    setMessages([{ sender: 'ai', text: makeGreeting(trip), recommendations: [] }]);
    setConversationId(null);
    setTargetDayId(firstDayId);
  }

  // Tải lịch sử hội thoại đã lưu của chuyến đi
  useEffect(() => {
    let active = true;
    const token = localStorage.getItem('token');
    if (tripId && token) {
      axios.get(`${API_BASE_URL}/api/v1/trips/${tripId}/ai/history`, {
        headers: { Authorization: `Bearer ${token}` },
      }).then(({ data }) => {
        if (!active || !data) return;
        if (data.conversationId != null) setConversationId(data.conversationId);
        if (Array.isArray(data.history) && data.history.length > 0) {
          setMessages(data.history.map((item) => ({
            sender: item.sender === 'user' ? 'user' : 'ai',
            text: item.text || '',
            recommendations: normalizeRecommendations({ recommendations: item.recommendations }),
          })));
        }
      }).catch((error) => {
        // A first-time conversation legitimately has no saved history.
        if (error.response?.status !== 404) console.warn('Không tải được lịch sử AI Chat:', error);
      });
    }

    return () => { active = false; };
  }, [tripId, trip?.destination, firstDayId]);

  // Fetch all recommendation cover images in one request (no N+1 calls).
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) return;

    const allIds = [...new Set(messages.flatMap((message) =>
      (message.recommendations || [])
        .map((place) => place?.placeId ?? place?.id)
        .filter((id) => id != null && Number.isSafeInteger(Number(id)) && Number(id) > 0)
        .map((id) => String(Number(id)))
    ))];
    const pendingIds = allIds.filter((id) => !requestedCoverIdsRef.current.has(id));
    if (pendingIds.length === 0) return;

    pendingIds.forEach((id) => requestedCoverIdsRef.current.add(id));
    axios.get(`${API_BASE_URL}/api/v1/places/covers`, {
      params: { placeIds: pendingIds.join(',') },
      headers: { Authorization: `Bearer ${token}` },
    }).then(({ data }) => {
      if (data && typeof data === 'object') {
        setPlaceCoverImages((previous) => ({ ...previous, ...data }));
      }
    }).catch((error) => {
      pendingIds.forEach((id) => requestedCoverIdsRef.current.delete(id));
      console.warn('Không tải được ảnh đại diện địa điểm:', error);
    });
  }, [messages]);

  // Chỉ tự cuộn xuống khi có tin nhắn mới mà người dùng đang ở cuối khung (hoặc vừa tự gửi).
  // Đang kéo lên xem/kéo thẻ địa điểm thì giữ nguyên vị trí.
  const lastSender = messages[messages.length - 1]?.sender;
  useEffect(() => {
    if (!isOpen) return;
    if (nearBottomRef.current || lastSender === 'user') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages.length, lastSender, isLoading, isOpen]);

  const markAdded = (placeKey, dayNumber) => {
    if (placeKey == null) return;
    const key = String(placeKey);
    setAddedPlaces((previous) => {
      const days = previous[key] || [];
      return days.includes(dayNumber) ? previous : { ...previous, [key]: [...days, dayNumber] };
    });
  };

  useEffect(() => {
    if (isOpen) inputRef.current?.focus();
  }, [isOpen]);

  // TripDetail emits this event after a card has been dropped on a Day zone.
  useEffect(() => {
    const onPlaceAdded = (event) => {
      const detail = event?.detail || {};
      if (String(detail.tripId) !== String(tripId)) return;
      markAdded(detail.placeId ?? detail.placeName, detail.dayNumber);
    };
    window.addEventListener('travel-ai-place-added', onPlaceAdded);
    return () => window.removeEventListener('travel-ai-place-added', onPlaceAdded);
  }, [tripId]);

  const appendAssistantMessage = (text, recommendations = [], focus = {}) => {
    setMessages((previous) => [...previous, {
      sender: 'ai',
      text: text || t('tripTools.ai.received'),
      recommendations,
      targetDayNumber: focus.targetDayNumber ?? null,
      anchorName: focus.anchorName ?? null,
      optimizeDayIds: focus.optimizeDayIds ?? null,
    }]);
  };

  const handleSend = async (messageOverride) => {
    const message = String(messageOverride ?? inputText).trim();
    if (!message || sendingRef.current || !tripId) return;

    sendingRef.current = true;
    setMessages((previous) => [...previous, { sender: 'user', text: message, recommendations: [] }]);
    setInputText('');
    setIsLoading(true);

    try {
      const token = localStorage.getItem('token');
      if (!token) throw new Error(t('tripTools.ai.sessionExpired'));

      const response = await axios.post(
        `${API_BASE_URL}/api/v1/trips/${tripId}/ai/chat`,
        {
          // GeminiAiService.processChat() reads tripId from AiChatRequest.
          // Backend still reloads the canonical Trip from DB and checks permission.
          tripId: Number(tripId),
          conversationId,
          userMessage: message,
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      const aiData = response.data || {};
      if (aiData.conversationId != null) setConversationId(aiData.conversationId);
      // Người dùng hỏi cho "ngày N": chọn sẵn ngày đó cho nút "Thêm vào ngày đã chọn".
      if (aiData.targetDayId != null && tripDays.some((day) => String(day.id) === String(aiData.targetDayId))) {
        setTargetDayId(String(aiData.targetDayId));
      }
      appendAssistantMessage(
        aiData.assistantMessage || aiData.message || t('tripTools.ai.done'),
        normalizeRecommendations(aiData),
        {
          targetDayNumber: aiData.targetDayNumber ?? null,
          anchorName: aiData.anchorName ?? null,
          optimizeDayIds: Array.isArray(aiData.optimizeDayIds) ? aiData.optimizeDayIds : null,
        }
      );
    } catch (error) {
      console.error('Lỗi AI Chat:', error);
      const messageText = error.response?.data?.message
        || (typeof error.response?.data === 'string' ? error.response.data : null)
        || error.message
        || t('tripTools.ai.busy');
      appendAssistantMessage(t('tripTools.ai.failed', { error: messageText }));
    } finally {
      sendingRef.current = false;
      setIsLoading(false);
    }
  };

  const handleAddRecommendation = async (place, selectedDayId = targetDayId) => {
    if (!selectedDayId || addingPlaceId != null) return;
    const placeName = getPlaceName(place);
    if (!placeName) return;

    const placeKey = place?.placeId ?? place?.id ?? placeName;
    setAddingPlaceId(String(placeKey));
    try {
      if (typeof onAddPlaceToDay === 'function') {
        // null: người dùng không thêm nữa (vd. địa điểm ở xa điểm đến của chuyến)
        if ((await onAddPlaceToDay(place, selectedDayId)) === null) return;
      } else {
        const token = localStorage.getItem('token');
        if (!token) throw new Error(t('tripTools.ai.loginToAdd'));
        const coordinates = getPlaceCoordinates(place);
        const placeIdValue = place?.placeId ?? place?.id ?? null;
        const placeId = Number(placeIdValue);
        if (!Number.isSafeInteger(placeId) || placeId <= 0) {
          throw new Error(t('tripTools.ai.noPlaceId'));
        }

        const selectedDay = tripDays.find((day) => String(day.id) === String(selectedDayId));
        const orderIndex = Array.isArray(selectedDay?.destinations)
          ? selectedDay.destinations.length
          : 0;

        const rawCategory = String(place?.category || place?.placeType || 'ATTRACTION').toUpperCase();
        const itemType = rawCategory === 'CAFE'
          ? 'RESTAURANT'
          : ['ACCOMMODATION', 'RESTAURANT', 'TRANSPORT', 'ACTIVITY', 'OTHER'].includes(rawCategory)
            ? rawCategory
            : 'ATTRACTION';

        await axios.post(
          `${API_BASE_URL}/api/trips/days/${selectedDayId}/destinations`,
          {
            placeId,
            placeName,
            latitude: Number.isFinite(coordinates.latitude) ? coordinates.latitude : null,
            longitude: Number.isFinite(coordinates.longitude) ? coordinates.longitude : null,
            itemType,
            note: place.address || '',
            estimatedCost: getPlacePrice(place),
            orderIndex,
          },
          { headers: { Authorization: `Bearer ${token}` } }
        );
        await onTripUpdated?.();
      }

      const selectedDay = tripDays.find((day) => String(day.id) === String(selectedDayId));
      markAdded(placeKey, selectedDay?.dayNumber);
      // TripDetail (onAddPlaceToDay) đã tự báo "Đã thêm"; chỉ báo khi tự gọi API ở đây.
      if (typeof onAddPlaceToDay !== 'function') toast.success(t('tripTools.ai.added', { name: placeName, day: selectedDay?.dayNumber || '' }));
    } catch (error) {
      console.error('Lỗi thêm địa điểm vào Trip:', error);
      const messageText = error.response?.data?.message
        || (typeof error.response?.data === 'string' ? error.response.data : null)
        || error.message
        || t('tripTools.ai.addFailed');
      toast.error(messageText);
    } finally {
      setAddingPlaceId(null);
    }
  };

  const handleDiscoverPlaces = () => {
    if (!trip?.destination?.trim()) {
      handleSend(t('tripTools.ai.askDestination'));
      return;
    }
    // Use the existing secured chat endpoint; do not call a made-up discover endpoint.
    handleSend(t('tripTools.ai.discoverPrompt', { destination: trip.destination }));
  };

  const quickPrompts = [
    { label: t('tripTools.ai.quick.discover'), discover: true },
    { label: t('tripTools.ai.quick.stay'), text: t('tripTools.ai.quick.stayPrompt') },
    { label: t('tripTools.ai.quick.food'), text: t('tripTools.ai.quick.foodPrompt') },
    ...(tripDays.length > 1 ? [{ label: t('tripTools.ai.quick.day', { n: tripDays[1].dayNumber }), text: t('tripTools.ai.quick.dayPrompt', { n: tripDays[1].dayNumber }) }] : []),
    { label: t('tripTools.ai.quick.plan'), text: t('tripTools.ai.quick.planPrompt') },
  ];

  const handleRecommendationDragStart = (event, place) => {
    const payload = {
      placeId: place?.placeId ?? place?.id ?? null,
      name: getPlaceName(place),
      address: place?.address ?? null,
      category: place?.category ?? place?.placeType ?? null,
      latitude: getPlaceCoordinates(place).latitude,
      longitude: getPlaceCoordinates(place).longitude,
      estimatedPrice: getPlacePrice(place),
      rating: place?.rating ?? null,
      provider: place?.provider ?? null,
      providerPlaceId: place?.providerPlaceId ?? null,
      trustLevel: getTrustLevel(place),
    };
    event.dataTransfer.effectAllowed = 'copy';
    event.dataTransfer.setData(PLACE_MIME_TYPE, JSON.stringify(payload));
    event.dataTransfer.setData('text/plain', JSON.stringify(payload));
  };

  // Thẻ Tham khảo: nhờ TripDetail mở ô tìm kiếm của ngày đang chọn, điền sẵn tên + khu vực.
  const handleSearchReference = (place) => {
    window.dispatchEvent(new CustomEvent('travel-ai-reference-search', {
      detail: { tripId, dayId: targetDayId, place: { name: getPlaceName(place), address: place?.address ?? null } },
    }));
  };

  return (
    <>
      {isOpen && (
        <section
          role="dialog"
          aria-label={t('tripTools.ai.title')}
          aria-modal="false"
          style={windowStyle}
          className={`tp-ai-window fixed z-[5000] flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/20 ${
            isCompact ? 'bottom-20 right-2 h-[calc(100dvh-100px)] w-[calc(100vw-16px)]' : ''
          } ${interaction ? 'select-none' : ''}`}
        >
          <header
            onPointerDown={(event) => startInteraction(event, 'move')}
            onDoubleClick={(event) => { if (!isCompact && !event.target.closest('button')) setIsMaximized((value) => !value); }}
            title={isCompact ? undefined : t('tripTools.window.dragHint')}
            className={`flex shrink-0 items-center justify-between tp-ai-header px-4 py-3.5 text-white ${
              isCompact || isMaximized ? '' : interaction === 'move' ? 'cursor-grabbing' : 'cursor-grab'
            }`}
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/15">
                <Bot className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-extrabold">{t('tripTools.ai.title')}</p>
                <p className="truncate text-[11px] text-white/70">{trip?.destination || t('tripTools.ai.subtitle')}</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {!isCompact && (
                <>
                  {!isMaximized && <GripHorizontal className="mr-1 h-4 w-4 text-white/40" aria-hidden="true" />}
                  <button
                    type="button"
                    onClick={resetWindow}
                    title={t('tripTools.ai.resetHint')}
                    className="rounded-full px-2 py-1 text-[11px] font-semibold text-white/70 transition hover:bg-white/15 hover:text-white"
                  >
                    {t('tripTools.window.reset')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsMaximized((value) => !value)}
                    aria-label={isMaximized ? t('tripTools.ai.minimizeChat') : t('tripTools.ai.maximizeChat')}
                    title={isMaximized ? t('tripTools.window.minimize') : t('tripTools.window.maximize')}
                    className="rounded-full p-2 text-white/80 transition hover:bg-white/15 hover:text-white"
                  >
                    {isMaximized ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label={t('tripTools.ai.hide')}
                title={t('tripTools.ai.hideHint')}
                className="rounded-full p-2 text-white/80 transition hover:bg-white/15 hover:text-white"
              >
                <Minus className="h-5 w-5" />
              </button>
            </div>
          </header>

          <div className="shrink-0 border-b border-slate-100 bg-slate-50 px-4 py-3">
            <div className="flex flex-wrap gap-2 text-[11px] font-semibold text-slate-600">
              {trip?.destination && <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 ring-1 ring-slate-200"><MapPin className="h-3 w-3" />{trip.destination}</span>}
              {(trip?.startDate || trip?.endDate) && <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 ring-1 ring-slate-200"><CalendarDays className="h-3 w-3" />{viDate(trip.startDate)} – {viDate(trip.endDate)}</span>}
              {formatVND(trip?.totalBudget) && <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 ring-1 ring-slate-200"><Wallet className="h-3 w-3" />{formatVND(trip.totalBudget)}</span>}
            </div>
            {tripDays.length > 0 && (
              <p className="mt-2 text-[11px] text-slate-500">{t('tripTools.ai.dragTip')}</p>
            )}
          </div>

          <div
            ref={messagesBoxRef}
            onScroll={(event) => {
              const el = event.currentTarget;
              nearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
            }}
            className="flex-1 space-y-4 overflow-y-auto bg-slate-50/80 p-4"
          >
            {messages.map((message, index) => (
              <div key={`${index}-${message.sender}`} className={`flex flex-col ${message.sender === 'user' ? 'items-end' : 'items-start'}`}>
                <div className={`max-w-[92%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm leading-6 shadow-sm ${message.sender === 'user' ? 'rounded-br-md tp-ai-user text-white' : 'rounded-bl-md border border-slate-100 bg-white text-slate-700'}`}>
                  {message.text}
                </div>

                {message.optimizeDayIds?.length > 0 && (
                  <button
                    type="button"
                    onClick={() => window.dispatchEvent(new CustomEvent('travel-ai-open-optimize', {
                      detail: { tripId, dayIds: message.optimizeDayIds },
                    }))}
                    className="mt-2 inline-flex items-center gap-1.5 rounded-full tp-ai-user px-3.5 py-1.5 text-xs font-bold text-white shadow-sm transition hover:opacity-90"
                  >
                    <Route className="h-3.5 w-3.5" /> {t('tripTools.ai.viewApply')}
                  </button>
                )}

                {message.recommendations?.length > 0 && (
                  <div className="mt-3 w-full space-y-2.5">
                    {(message.targetDayNumber || message.anchorName) && (
                      <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
                        {message.targetDayNumber && (
                          <span className="rounded-full tp-ai-user px-2.5 py-1 text-white">{t('tripTools.ai.forDay', { n: message.targetDayNumber })}</span>
                        )}
                        {message.anchorName && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-slate-600 ring-1 ring-slate-200">
                            <Route className="h-3 w-3" /> {t('tripTools.ai.nearAnchor', { name: message.anchorName })}
                          </span>
                        )}
                      </div>
                    )}
                    {tripDays.length > 0 && (
                      <label className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                        {t('tripTools.ai.quickAdd')}
                        <select
                          value={targetDayId}
                          onChange={(event) => setTargetDayId(event.target.value)}
                          className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700 outline-none focus:border-slate-400"
                        >
                          {tripDays.map((day) => <option key={day.id} value={String(day.id)}>Day {day.dayNumber}</option>)}
                        </select>
                      </label>
                    )}

                    {message.recommendations.map((place, placeIndex) => {
                      const placeName = getPlaceName(place) || t('tripTools.ai.place');
                      const price = getPlacePrice(place);
                      const rating = place?.rating ?? null;
                      const distanceKm = getPlaceDistanceKm(place);
                      const coordinates = getPlaceCoordinates(place);
                      const placeKey = place?.placeId ?? place?.id ?? `${placeName}-${placeIndex}`;
                      const coverImageUrl = place?.coverImageUrl
                        || placeCoverImages[String(place?.placeId ?? place?.id ?? '')]
                        || null;
                      const isAdding = addingPlaceId === String(placeKey);
                      const trustLevel = getTrustLevel(place);
                      const isReference = trustLevel === 'AI_REFERENCE';
                      const trust = TRUST_STYLES[trustLevel] || TRUST_STYLES.MAP_DATA;
                      const trustLabel = place?.trustLabel || trust.label;

                      return (
                        <article
                          key={placeKey}
                          draggable={Boolean(placeName)}
                          onDragStart={(event) => handleRecommendationDragStart(event, place)}
                          className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:border-slate-300 hover:shadow-md active:cursor-grabbing"
                          title={isReference
                            ? t('tripTools.ai.referenceHint')
                            : t('tripTools.ai.dragCardHint')}
                        >
                          <div className="flex items-start gap-3 p-3">
                            {coverImageUrl ? (
                              <img
                                src={coverImageUrl}
                                alt={placeName}
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                className="mt-0.5 h-16 w-20 shrink-0 rounded-xl bg-slate-100 object-cover"
                                onError={(event) => { event.currentTarget.style.visibility = 'hidden'; }}
                              />
                            ) : (
                              <div className="mt-0.5 flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                                <MapPin className="h-5 w-5" />
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="text-sm font-bold text-slate-900">{placeName}</p>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                                    {place?.category && <span className="text-[11px] font-semibold text-emerald-700">{String(place.category).replaceAll('_', ' ')}</span>}
                                    <span className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold ring-1 ${trust.className}`}>
                                      <trust.Icon className="h-3 w-3" />{trustLabel}
                                    </span>
                                  </div>
                                </div>
                                <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-400 group-hover:text-slate-600">
                                  <GripVertical className="h-3.5 w-3.5" /> {t('tripTools.ai.drag')}
                                </span>
                              </div>
                              {(place?.address || place?.formattedAddress) && (
                                <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                                  {isReference && <span className="font-semibold">{t('tripTools.ai.areaByAi')}</span>}
                                  {place.address || place.formattedAddress}
                                </p>
                              )}
                              {!isReference && (
                                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                                  <span className="inline-flex items-center gap-1">
                                    <Star className="h-3 w-3 text-amber-400" />
                                    {rating != null
                                      ? `${Number(rating).toFixed(1)}${place.userRatingsTotal ? ` (${place.userRatingsTotal}${place?.ratingSource === 'COMMUNITY' ? t('tripTools.ai.communityReviews') : ''})` : ''}`
                                      : t('tripTools.ai.noRating')}
                                  </span>
                                  {price != null && <span>{`${formatVND(price)}${place?.priceType === 'REFERENCE' ? t('tripTools.ai.reference') : ''}`}</span>}
                                  {place?.distanceFromAnchorMeters != null && place?.anchorName ? (
                                    <span className="inline-flex items-center gap-1" title={t('tripTools.ai.anchorDistanceHint')}>
                                      <Route className="h-3 w-3" />
                                      {t('tripTools.ai.fromAnchor', {
                                        distance: place.distanceFromAnchorMeters < 1000
                                          ? `${Math.round(place.distanceFromAnchorMeters)} m`
                                          : `${(place.distanceFromAnchorMeters / 1000).toFixed(1)} km`,
                                        name: place.anchorName,
                                      })}
                                    </span>
                                  ) : distanceKm != null && (
                                    <span className="inline-flex items-center gap-1"><Route className="h-3 w-3" />{t('tripTools.ai.fromCenter', { km: distanceKm.toFixed(1) })}</span>
                                  )}
                                  {place?.notable && <span className="font-semibold text-violet-600">{t('tripTools.ai.notable')}</span>}
                                  {Number.isFinite(coordinates.latitude) && Number.isFinite(coordinates.longitude) && <span>{t('tripTools.ai.hasCoords')}</span>}
                                </div>
                              )}
                              {place?.matchReason && <p className="mt-2 text-xs leading-5 text-emerald-700">{t('tripTools.ai.whyRecommended', { reason: place.matchReason })}</p>}
                              {place?.attribution && <p className="mt-1 text-[10px] text-slate-400">{place.attribution}</p>}
                              {isReference ? (
                                <>
                                  <p className="mt-2 text-[11px] leading-4 text-amber-700">
                                    {t('tripTools.ai.notOnMap')}
                                  </p>
                                  <button
                                    type="button"
                                    disabled={!targetDayId || tripDays.length === 0}
                                    onClick={() => handleSearchReference(place)}
                                    className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs font-bold text-amber-800 transition hover:bg-amber-50 disabled:cursor-not-allowed disabled:opacity-50"
                                  >
                                    <Search className="h-3.5 w-3.5" /> {t('tripTools.ai.searchAddress')}
                                  </button>
                                  {/* Link tìm kiếm thường của Google Maps (không dùng API, không tốn phí) để tự kiểm tra địa điểm */}
                                  <a
                                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                                      [placeName, place?.address, place?.destination].filter(Boolean).join(', '),
                                    )}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="mt-1.5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-500 transition hover:bg-slate-50 hover:text-slate-700"
                                  >
                                    <ExternalLink className="h-3.5 w-3.5" /> {t('tripTools.ai.viewOnGoogle')}
                                  </a>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  disabled={!targetDayId || addingPlaceId != null || tripDays.length === 0}
                                  onClick={() => handleAddRecommendation(place)}
                                  className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl tp-ai-user px-3 py-2 text-xs font-bold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  {isAdding ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                                  {tripDays.length ? t('tripTools.ai.addToSelected') : t('tripTools.ai.noDays')}
                                </button>
                              )}
                              {(() => {
                                const added = addedPlaces[String(place?.placeId ?? place?.id ?? '')] || addedPlaces[String(placeName)];
                                return added?.length ? (
                                  <p className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                                    <CheckCircle2 className="h-3.5 w-3.5" /> {t('tripTools.ai.addedTo', { days: added.filter(Boolean).join(', ') })}
                                  </p>
                                ) : null;
                              })()}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                    {message.recommendations.some((place) => String(place?.provider || '').toUpperCase() === 'OSM') && (
                      <p className="px-1 text-[10px] text-slate-400">
                        {t('tripTools.ai.dataFrom')} <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">© OpenStreetMap contributors · ODbL</a>
                      </p>
                    )}
                    {message.recommendations.some((place) => String(place?.provider || '').toUpperCase() === 'OVERTURE') && (
                      <p className="px-1 text-[10px] text-slate-400">
                        {t('tripTools.ai.dataFrom')} <a href="https://docs.overturemaps.org/attribution/" target="_blank" rel="noreferrer" className="underline">© Overture Maps Foundation · CDLA-Permissive-2.0</a>
                      </p>
                    )}
                  </div>
                )}
              </div>
            ))}

            {messages.length === 1 && !isLoading && (
              <div className="flex flex-wrap gap-2">
                {quickPrompts.map((prompt) => (
                  <button
                    key={prompt.label}
                    type="button"
                    onClick={() => (prompt.discover ? handleDiscoverPlaces() : handleSend(prompt.text))}
                    className="rounded-full border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-slate-400 hover:text-slate-900"
                  >
                    <Sparkles className="mr-1 inline h-3 w-3" />{prompt.label}
                  </button>
                ))}
              </div>
            )}

            {isLoading && (
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <LoaderCircle className="h-4 w-4 animate-spin" /> {t('tripTools.ai.thinking')}
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <form
            onSubmit={(event) => { event.preventDefault(); handleSend(); }}
            className="flex shrink-0 items-center gap-2 border-t border-slate-100 bg-white p-3"
          >
            <input
              ref={inputRef}
              type="text"
              value={inputText}
              onChange={(event) => setInputText(event.target.value)}
              placeholder={trip?.destination ? t('tripTools.ai.askAbout', { destination: trip.destination }) : t('tripTools.ai.askPlaceholder')}
              disabled={isLoading}
              className="min-w-0 flex-1 rounded-full border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-slate-400 focus:bg-white disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!inputText.trim() || isLoading}
              aria-label={t('tripTools.ai.send')}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full tp-ai-user text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isLoading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </button>
          </form>

          {/* Tay nắm đổi kích thước: góc dưới-phải và góc trên-trái */}
          {!isCompact && !isMaximized && (
            <>
              <div
                role="separator"
                aria-label={t('tripTools.ai.resizeChat')}
                onPointerDown={(event) => startInteraction(event, 'resize-se')}
                className="absolute bottom-1 right-1 h-4 w-4 cursor-nwse-resize touch-none"
                style={{ background: 'linear-gradient(135deg, transparent 55%, rgba(100,116,139,.55) 55%, rgba(100,116,139,.55) 62%, transparent 62%, transparent 72%, rgba(100,116,139,.55) 72%, rgba(100,116,139,.55) 79%, transparent 79%)' }}
              />
              <div
                aria-hidden="true"
                onPointerDown={(event) => startInteraction(event, 'resize-nw')}
                className="absolute left-0 top-0 h-4 w-4 cursor-nwse-resize touch-none"
              />
            </>
          )}
        </section>
      )}

      <button
        type="button"
        onClick={bubble.guardClick(() => setIsOpen((open) => !open))}
        {...bubble.handlers}
        style={bubble.style}
        aria-label={isOpen ? t('tripTools.ai.closeAi') : t('tripTools.ai.openAi')}
        title={isOpen ? t('tripTools.ai.closeAi') : t('tripTools.ai.openAiTitle')}
        aria-expanded={isOpen}
        className={`tp-ai-launcher fixed z-[5001] flex h-14 w-14 select-none items-center justify-center rounded-full text-white focus:outline-none focus-visible:ring-4 focus-visible:ring-orange-200 ${isOpen ? 'is-open' : ''} ${bubble.dragging ? 'is-dragging cursor-grabbing' : 'cursor-pointer'} ${bubble.idle && !isOpen ? 'is-idle' : ''}`}
      >
        {isOpen ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
        {!isOpen && <span className="absolute -right-0.5 -top-0.5 h-3.5 w-3.5 rounded-full border-2 border-white bg-emerald-400" />}
      </button>
    </>
  );
}