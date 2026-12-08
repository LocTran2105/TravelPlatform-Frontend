import { useId, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { getLocale, t } from '../../../i18n';

// Bản đồ mini không cần tile: chiếu tọa độ các địa điểm lên khung SVG, nền là đường đồng mức vẽ bằng toán
// (gợi đồi núi Đà Lạt). Chấm cam = đang chờ duyệt, chấm xám = đang hiển thị cho du khách.
// Các chấm sát nhau được gom thành bong bóng có số; vòng viền chia hai màu theo tỉ lệ chờ duyệt / đang hiển thị.
// Rê chuột lên bong bóng thấy vị trí thật của từng điểm, bấm vào thì các điểm xòe ra để chọn từng cái.

const W = 520;
const H = 300;
const PAD = 38;
const DOT_R = 7; // vùng một chấm đơn chiếm khi xét chồng lấn
const GAP = 3;
const EDGE_INSET = 24; // dấu điểm ngoài khung lùi vào trong mép bấy nhiêu (chừa chỗ cho mũi tên)
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const EASE_OUT = [0.22, 1, 0.36, 1];

const clamp = (v, lo, hi) => (lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)));
const isPending = (p) => p.state === 'PENDING';

function contourPaths() {
  const hills = [
    { cx: 0.32, cy: 0.42, rings: 9, base: 20, seed: 1.3 },
    { cx: 0.78, cy: 0.7, rings: 6, base: 18, seed: 2.9 },
  ];
  const paths = [];
  for (const hill of hills) {
    for (let k = 1; k <= hill.rings; k += 1) {
      const r = hill.base * k;
      let d = '';
      for (let s = 0; s <= 96; s += 1) {
        const a = (s / 96) * Math.PI * 2;
        const wobble = 1 + 0.09 * Math.sin(3 * a + hill.seed + k * 0.4) + 0.05 * Math.sin(5 * a - k * 0.7) + 0.03 * Math.cos(7 * a + hill.seed);
        const x = hill.cx * W + Math.cos(a) * r * wobble * 1.25;
        const y = hill.cy * H + Math.sin(a) * r * wobble * 0.85;
        d += `${s ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`;
      }
      paths.push({ d: `${d}Z`, strong: k % 4 === 0 });
    }
  }
  return paths;
}
const CONTOURS = contourPaths();

const quantile = (sorted, q) => {
  const i = (sorted.length - 1) * q;
  const lo = Math.floor(i);
  return sorted[lo] + (sorted[Math.ceil(i)] - sorted[lo]) * (i - lo);
};

// Vùng "lõi" của một trục: khoảng 10–90% số điểm, nới thêm nửa bề rộng lõi (ít nhất ~1 km) mỗi bên.
function coreRange(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const lo = quantile(sorted, 0.1);
  const hi = quantile(sorted, 0.9);
  const margin = Math.max((hi - lo) * 0.5, 0.01);
  return [lo - margin, hi + margin];
}

// Đưa một điểm nằm ngoài khung về mép (lùi vào EDGE_INSET), giữ nguyên hướng nhìn từ tâm khung.
function snapToEdge(x, y) {
  const dx = x - W / 2;
  const dy = y - H / 2;
  const t = Math.min(dx ? (W / 2 - EDGE_INSET) / Math.abs(dx) : Infinity, dy ? (H / 2 - EDGE_INSET) / Math.abs(dy) : Infinity);
  return { x: W / 2 + dx * t, y: H / 2 + dy * t, angle: Math.atan2(dy, dx) };
}

// Chiếu tọa độ lên khung. Khung chỉ ôm các điểm thuộc lõi để vài điểm ở xa không kéo giãn bản đồ làm
// trung tâm co lại một cục; các điểm ngoài lõi trả về riêng (off) kèm vị trí ở mép và khoảng cách tới tâm.
function project(points) {
  const valid = points.filter((p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude));
  if (valid.length === 0) return { inside: [], off: [] };
  const lats = valid.map((p) => p.latitude);
  const midLat = (Math.min(...lats) + Math.max(...lats)) / 2;
  const kx = Math.cos((midLat * Math.PI) / 180);

  let keep = valid.map(() => true);
  if (valid.length >= 8) {
    const [x0, x1] = coreRange(valid.map((p) => p.longitude * kx));
    const [y0, y1] = coreRange(lats);
    const inCore = valid.map((p) => p.longitude * kx >= x0 && p.longitude * kx <= x1 && p.latitude >= y0 && p.latitude <= y1);
    // Chỉ cắt khi số điểm ngoài lõi thật sự là thiểu số (dữ liệu rải đều thì giữ khung đầy đủ)
    if (inCore.filter((v) => !v).length <= valid.length * 0.2) keep = inCore;
  }
  const core = valid.filter((_, i) => keep[i]);
  let minX = Math.min(...core.map((p) => p.longitude)) * kx; let maxX = Math.max(...core.map((p) => p.longitude)) * kx;
  let minY = Math.min(...core.map((p) => p.latitude)); let maxY = Math.max(...core.map((p) => p.latitude));
  // Ít điểm hoặc các điểm sát nhau: mở khung tối thiểu ~1 km để không phóng to quá mức
  const minSpan = 0.01;
  if (maxX - minX < minSpan) { const c = (maxX + minX) / 2; minX = c - minSpan / 2; maxX = c + minSpan / 2; }
  if (maxY - minY < minSpan) { const c = (maxY + minY) / 2; minY = c - minSpan / 2; maxY = c + minSpan / 2; }
  const scale = Math.min((W - PAD * 2) / (maxX - minX), (H - PAD * 2) / (maxY - minY));
  const offX = (W - (maxX - minX) * scale) / 2;
  const offY = (H - (maxY - minY) * scale) / 2;
  const cX = (minX + maxX) / 2;
  const cY = (minY + maxY) / 2;

  const inside = [];
  const off = [];
  valid.forEach((p, i) => {
    const x = offX + (p.longitude * kx - minX) * scale;
    const y = H - (offY + (p.latitude - minY) * scale);
    if (keep[i]) { inside.push({ ...p, x, y }); return; }
    const edge = snapToEdge(x, y);
    off.push({ ...p, x: edge.x, y: edge.y, km: Math.hypot(p.longitude * kx - cX, p.latitude - cY) * 111.32 });
  });
  return { inside, off };
}

const bubbleRadius = (n) => (n <= 1 ? DOT_R : Math.min(24, 10 + 2.6 * Math.sqrt(n)));
const edgeRadius = (n) => (n <= 1 ? 9 : 11);

// Gom cụm: lần lượt nhập cặp chồng lấn nhiều nhất (bong bóng to dần theo số điểm) tới khi không còn cặp nào đè nhau.
function clusterPoints(points, radiusOf = bubbleRadius) {
  let groups = points.map((p) => ({ members: [p], x: p.x, y: p.y }));
  for (;;) {
    let best = null;
    for (let i = 0; i < groups.length; i += 1) {
      for (let j = i + 1; j < groups.length; j += 1) {
        const a = groups[i]; const b = groups[j];
        const overlap = radiusOf(a.members.length) + radiusOf(b.members.length) + GAP - Math.hypot(a.x - b.x, a.y - b.y);
        if (overlap > 0 && (!best || overlap > best.overlap)) best = { i, j, overlap };
      }
    }
    if (!best) break;
    const a = groups[best.i]; const b = groups[best.j];
    const n = a.members.length + b.members.length;
    const merged = {
      members: [...a.members, ...b.members],
      x: (a.x * a.members.length + b.x * b.members.length) / n,
      y: (a.y * a.members.length + b.y * b.members.length) / n,
    };
    groups = groups.filter((_, k) => k !== best.i && k !== best.j);
    groups.push(merged);
  }
  return groups
    .map((g) => {
      const r = radiusOf(g.members.length);
      const members = [...g.members].sort((m1, m2) => isPending(m2) - isPending(m1) || String(m1.name).localeCompare(String(m2.name)));
      return {
        key: g.members.map((m) => String(m.id)).sort().join('|'),
        x: clamp(g.x, r + 2, W - r - 2),
        y: clamp(g.y, r + 2, H - r - 2),
        r,
        members,
        pending: members.filter(isPending).length,
        live: members.filter((m) => m.state === 'PUBLISHED').length,
      };
    })
    .sort((c1, c2) => c1.x - c2.x);
}

// Dấu ở mép cho các điểm ngoài khung: gom các dấu sát nhau, đặt lại đúng lên mép và nhớ hướng để vẽ mũi tên.
function edgeMarkers(off) {
  return clusterPoints(off, edgeRadius).map((c) => {
    const edge = snapToEdge(c.x, c.y);
    return { ...c, key: `off:${c.key}`, x: edge.x, y: edge.y, angle: edge.angle, off: true, km: Math.min(...c.members.map((m) => m.km)) };
  });
}

function formatKm(km) {
  return new Intl.NumberFormat(getLocale(), { maximumFractionDigits: km < 10 ? 1 : 0 }).format(km);
}

// Xòe các điểm của một cụm theo đường xoắn hoa hướng dương, đẩy tâm vào trong nếu sát mép.
function fanLayout(cluster) {
  const spots = cluster.members.map((m, i) => {
    const angle = i * GOLDEN - Math.PI / 2;
    const dist = 22 + 10 * Math.sqrt(i);
    return { ...m, dx: Math.cos(angle) * dist * 1.15, dy: Math.sin(angle) * dist * 0.92 };
  });
  const extX = Math.max(...spots.map((s) => Math.abs(s.dx))) + 12;
  const extY = Math.max(...spots.map((s) => Math.abs(s.dy))) + 12;
  return { cx: clamp(cluster.x, extX, W - extX), cy: clamp(cluster.y, extY, H - extY), spots };
}

function stateLabel(p) {
  if (isPending(p)) return t('moderation.portal.pending');
  return p.state === 'PUBLISHED' ? t('moderation.portal.published') : t('moderation.portal.notPublished');
}

// Tooltip cụm cao nên đặt sang bên (phía rộng hơn), dóng dọc theo tỉ lệ vị trí để không bị khung cắt.
function sideTipStyle(x, y, r) {
  const right = x < W / 2;
  return {
    left: `${((right ? x + r : x - r) / W) * 100}%`,
    top: `${(y / H) * 100}%`,
    transform: `translate(${right ? '12px' : 'calc(-100% - 12px)'}, ${-(y / H) * 100}%)`,
  };
}

function tipStyle(x, y, r) {
  const below = y - r < 70;
  const fx = x / W;
  const tx = fx < 0.2 ? '-14%' : fx > 0.8 ? '-86%' : '-50%';
  return {
    left: `${fx * 100}%`,
    top: `${((below ? y + r : y - r) / H) * 100}%`,
    transform: `translate(${tx}, ${below ? '10px' : 'calc(-100% - 10px)'})`,
  };
}

export default function MiniMap({ points = [], onSelect }) {
  const uid = useId().replace(/:/g, '');
  const reduce = useReducedMotion();
  const projected = useMemo(() => project(points), [points]);
  const clusters = useMemo(() => [...clusterPoints(projected.inside), ...edgeMarkers(projected.off)], [projected]);
  const total = projected.inside.length + projected.off.length;
  const [hover, setHover] = useState(null); // { kind: 'cluster' | 'spot', key }
  const [expandedKey, setExpandedKey] = useState(null);

  const expanded = clusters.find((c) => c.key === expandedKey && c.members.length > 1) || null;
  const fan = useMemo(() => (expanded ? fanLayout(expanded) : null), [expanded]);
  const hoveredCluster = hover?.kind === 'cluster' ? clusters.find((c) => c.key === hover.key) : null;
  const hoveredSpot = hover?.kind === 'spot' && fan ? fan.spots.find((s) => String(s.id) === hover.key) : null;

  const collapse = () => { setExpandedKey(null); setHover(null); };
  const hoverProps = (kind, key) => ({
    onMouseEnter: () => setHover({ kind, key }),
    onMouseLeave: () => setHover(null),
    onFocus: () => setHover({ kind, key }),
    onBlur: () => setHover(null),
  });
  const activate = (c) => {
    if (c.members.length === 1) onSelect?.(c.members[0]);
    else { setExpandedKey(c.key); setHover(null); }
  };

  let tip = null;
  if (hoveredSpot) {
    tip = (
      <div className="dash-map-tip" style={tipStyle(fan.cx + hoveredSpot.dx, fan.cy + hoveredSpot.dy, 7)}>
        <strong>{hoveredSpot.name}</strong>
        <span>{stateLabel(hoveredSpot)}</span>
      </div>
    );
  } else if (hoveredCluster && !expanded) {
    const c = hoveredCluster;
    const distance = c.off
      ? <span className="dash-map-tip-km">{t(c.members.length > 1 ? 'moderation.portal.offDistanceFrom' : 'moderation.portal.offDistance', { km: formatKm(c.km) })}</span>
      : null;
    if (c.members.length === 1) {
      tip = (
        <div className="dash-map-tip" style={c.off ? sideTipStyle(c.x, c.y, c.r + 8) : tipStyle(c.x, c.y, c.r)}>
          <strong>{c.members[0].name}</strong>
          <span>{stateLabel(c.members[0])}</span>
          {distance}
        </div>
      );
    } else {
      const hidden = c.members.length - c.pending - c.live;
      const parts = [
        c.pending > 0 && t('moderation.portal.clusterPending', { count: c.pending }),
        c.live > 0 && t('moderation.portal.clusterLive', { count: c.live }),
        hidden > 0 && t('moderation.portal.clusterHidden', { count: hidden }),
      ].filter(Boolean);
      const shown = c.members.slice(0, 4);
      tip = (
        <div className="dash-map-tip is-cluster" style={sideTipStyle(c.x, c.y, c.r * 1.12)}>
          <strong>{t(c.off ? 'moderation.portal.offTitle' : 'moderation.portal.clusterTitle', { count: c.members.length })}</strong>
          <span>{parts.join(' · ')}</span>
          {distance}
          <ul>
            {shown.map((m) => <li key={m.id} className={isPending(m) ? 'is-pending' : undefined}>{m.name}</li>)}
          </ul>
          {c.members.length > shown.length && <em>{t('moderation.portal.clusterMore', { count: c.members.length - shown.length })}</em>}
          <small>{t('moderation.portal.clusterHint')}</small>
        </div>
      );
    }
  }

  return (
    <div className={`dash-map${expanded ? ' is-expanded' : ''}`} onKeyDown={(e) => { if (e.key === 'Escape' && expanded) collapse(); }}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" role="img"
        aria-label={t('moderation.portal.mapLabel', { count: total })}>
        <defs>
          <radialGradient id={`${uid}-halo-pending`}>
            <stop offset="0%" stopColor="var(--p-accent)" stopOpacity="0.55" />
            <stop offset="55%" stopColor="var(--p-accent)" stopOpacity="0.16" />
            <stop offset="100%" stopColor="var(--p-accent)" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`${uid}-halo-live`}>
            <stop offset="0%" stopColor="var(--p-chart)" stopOpacity="0.45" />
            <stop offset="100%" stopColor="var(--p-chart)" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`${uid}-sheen`} cx="35%" cy="30%" r="75%">
            <stop offset="0%" stopColor="#fff" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
        </defs>

        <g aria-hidden="true">
          {CONTOURS.map((c, i) => (
            <path key={i} d={c.d} fill="none" stroke="var(--p-contour)" strokeWidth={c.strong ? 1.2 : 0.8} />
          ))}
        </g>

        {/* Vị trí thật của từng điểm trong cụm đang rê chuột: các tia mảnh tỏa từ tâm bong bóng */}
        <AnimatePresence>
          {hoveredCluster && !expanded && !hoveredCluster.off && hoveredCluster.members.length > 1 && (
            <motion.g key={hoveredCluster.key} aria-hidden="true" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              {hoveredCluster.members.map((m, i) => (
                <g key={m.id}>
                  <motion.path d={`M${hoveredCluster.x.toFixed(1)},${hoveredCluster.y.toFixed(1)}L${m.x.toFixed(1)},${m.y.toFixed(1)}`}
                    stroke={isPending(m) ? 'var(--p-accent)' : 'var(--p-chart)'} strokeWidth="1" strokeOpacity="0.7" fill="none"
                    initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.35, delay: i * 0.012, ease: EASE_OUT }} />
                  <motion.circle cx={m.x} cy={m.y} r="2.2" fill={isPending(m) ? 'var(--p-accent)' : 'var(--p-chart)'}
                    initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.15 + i * 0.012 }} />
                </g>
              ))}
            </motion.g>
          )}
        </AnimatePresence>

        {clusters.map((c, i) => {
          const single = c.members.length === 1;
          const isHover = hover?.kind === 'cluster' && hover.key === c.key;
          const isOpen = expanded?.key === c.key;
          const enterDelay = 0.15 + (c.x / W) * 0.55;
          if (c.off) {
            // Dấu ở mép: vòng nét đứt + mũi tên chỉ về phía địa điểm thật, mũi tên khẽ "đẩy" ra ngoài
            const color = c.pending > 0 ? 'var(--p-accent)' : 'var(--p-chart)';
            const deg = (c.angle * 180) / Math.PI;
            return (
              <g key={c.key} transform={`translate(${c.x.toFixed(1)} ${c.y.toFixed(1)})`}
                tabIndex={expanded ? -1 : 0} role="button"
                aria-label={single
                  ? `${c.members[0].name}${c.pending ? t('moderation.portal.pendingSuffix') : ''}, ${t('moderation.portal.offDistance', { km: formatKm(c.km) })}`
                  : t('moderation.portal.offLabel', { count: c.members.length, km: formatKm(c.km) })}
                className="dash-map-cluster dash-map-edge" {...hoverProps('cluster', c.key)}
                onClick={() => activate(c)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(c); } }}>
                <motion.g initial={{ scale: 0, opacity: 0 }} animate={{ scale: isOpen ? 0.4 : 1, opacity: isOpen ? 0 : 1 }}
                  transition={{ type: 'spring', stiffness: 380, damping: 22, delay: hover || expanded ? 0 : 0.9 + enterDelay * 0.5 }}>
                  <circle r={c.r + 10} fill="transparent" />
                  <g transform={`rotate(${deg.toFixed(1)})`}>
                    <motion.path d={`M${c.r + 3},-4.5L${c.r + 8},0L${c.r + 3},4.5`} fill="none" stroke={color}
                      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
                      animate={reduce ? undefined : { x: [0, 3, 0], opacity: [1, 0.55, 1] }}
                      transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut', delay: (i % 5) * 0.25 }} />
                  </g>
                  <motion.g animate={{ scale: isHover ? 1.18 : 1 }} transition={{ type: 'spring', stiffness: 420, damping: 20 }}>
                    <circle r={c.r} fill="var(--p-surface)" stroke={color} strokeWidth="1.6" strokeDasharray="3.2 2.4"
                      className="dash-map-bubble" />
                    {single
                      ? <circle r="3.6" fill={color} />
                      : <text className="dash-map-count" textAnchor="middle" dominantBaseline="central" fontSize="10.5">{c.members.length}</text>}
                  </motion.g>
                </motion.g>
              </g>
            );
          }
          if (single) {
            const p = c.members[0];
            const pending = isPending(p);
            return (
              <g key={c.key} transform={`translate(${c.x.toFixed(1)} ${c.y.toFixed(1)})`}
                tabIndex={expanded ? -1 : 0} role="button" aria-label={`${p.name}${pending ? t('moderation.portal.pendingSuffix') : ''}`}
                className="dash-map-point" {...hoverProps('cluster', c.key)}
                onClick={() => activate(c)} onKeyDown={(e) => { if (e.key === 'Enter') activate(c); }}>
                <circle r="11" fill="transparent" />
                {pending && !reduce && (
                  <motion.circle r="5" fill="none" stroke="var(--p-accent)" strokeWidth="1.4"
                    initial={{ scale: 1, opacity: 0.6 }} animate={{ scale: 2.3, opacity: 0 }}
                    transition={{ duration: 2.2, repeat: Infinity, ease: 'easeOut', delay: (i % 6) * 0.35 }} />
                )}
                <motion.circle r={pending ? 5.5 : 4.5} fill={pending ? 'var(--p-accent)' : 'var(--p-chart)'}
                  stroke="var(--p-surface)" strokeWidth="2"
                  initial={{ scale: 0 }} animate={{ scale: isHover ? 1.4 : 1 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 24, delay: hover ? 0 : enterDelay }} />
              </g>
            );
          }

          const frac = c.pending / c.members.length;
          const ringR = c.r - 1.8;
          return (
            <g key={c.key} transform={`translate(${c.x.toFixed(1)} ${c.y.toFixed(1)})`}
              tabIndex={expanded ? -1 : 0} role="button"
              aria-label={t('moderation.portal.clusterLabel', { count: c.members.length, pending: c.pending })}
              className="dash-map-cluster" {...hoverProps('cluster', c.key)}
              onClick={() => activate(c)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(c); } }}>
              <motion.g initial={{ scale: 0, opacity: 0 }} animate={{ scale: isOpen ? 0.4 : 1, opacity: isOpen ? 0 : 1 }}
                transition={{ type: 'spring', stiffness: 380, damping: 22, delay: hover || expanded ? 0 : enterDelay }}>
                <motion.circle r={c.r * 2} fill={`url(#${uid}-halo-${c.pending ? 'pending' : 'live'})`}
                  animate={{ opacity: isHover ? 1 : 0.5, scale: isHover ? 1.12 : 1 }} transition={{ duration: 0.3 }} />
                {c.pending > 0 && !reduce && (
                  <motion.circle r={c.r} fill="none" stroke="var(--p-accent)" strokeWidth="1.5"
                    initial={{ scale: 1, opacity: 0.55 }} animate={{ scale: 1.85, opacity: 0 }}
                    transition={{ duration: 2.6, repeat: Infinity, ease: 'easeOut', delay: 0.8 + (i % 4) * 0.6 }} />
                )}
                <motion.g animate={{ scale: isHover ? 1.12 : 1 }} transition={{ type: 'spring', stiffness: 420, damping: 20 }}>
                  <circle r={c.r} fill="var(--p-surface)" className="dash-map-bubble" />
                  <circle r={ringR} fill="none" stroke="var(--p-chart)" strokeWidth="3.4" strokeOpacity="0.75" />
                  {frac > 0 && (
                    <g transform="rotate(-90)">
                      <motion.circle r={ringR} fill="none" stroke="var(--p-accent)" strokeWidth="3.4"
                        strokeLinecap={frac < 1 ? 'round' : 'butt'}
                        initial={{ pathLength: 0 }} animate={{ pathLength: frac }}
                        transition={{ duration: 1.1, delay: enterDelay + 0.2, ease: EASE_OUT }} />
                    </g>
                  )}
                  <circle r={c.r - 4.5} fill={`url(#${uid}-sheen)`} />
                  <text className="dash-map-count" textAnchor="middle" dominantBaseline="central"
                    fontSize={Math.max(10, Math.min(15, c.r * 0.68))}>{c.members.length}</text>
                </motion.g>
              </motion.g>
            </g>
          );
        })}

        {/* Cụm đang mở: phủ mờ phần còn lại, các điểm xòe ra từ tâm theo hình xoắn */}
        <AnimatePresence>
          {expanded && fan && (
            <motion.g key={expanded.key} initial={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.25 } }}>
              <motion.rect width={W} height={H} fill="var(--p-sunken)" className="dash-map-scrim"
                initial={{ opacity: 0 }} animate={{ opacity: 0.78 }} exit={{ opacity: 0 }} onClick={collapse} />
              <motion.g initial={{ x: expanded.x, y: expanded.y }} animate={{ x: fan.cx, y: fan.cy }}
                transition={{ type: 'spring', stiffness: 260, damping: 28 }}>
                {fan.spots.map((s, i) => (
                  <motion.path key={`l-${s.id}`} d={`M0,0L${s.dx.toFixed(1)},${s.dy.toFixed(1)}`} fill="none"
                    stroke={isPending(s) ? 'var(--p-accent)' : 'var(--p-chart)'} strokeWidth="1" strokeOpacity="0.55" aria-hidden="true"
                    initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.4, delay: 0.05 + i * 0.015, ease: EASE_OUT }} />
                ))}
                {fan.spots.map((s, i) => {
                  const pending = isPending(s);
                  const on = hoveredSpot?.id === s.id;
                  return (
                    <motion.g key={s.id} initial={{ x: 0, y: 0, opacity: 0 }} animate={{ x: s.dx, y: s.dy, opacity: 1 }}
                      exit={{ x: 0, y: 0, opacity: 0, transition: { duration: 0.2 } }}
                      transition={{ type: 'spring', stiffness: 420, damping: 26, delay: i * 0.015 }}>
                      <g tabIndex={0} role="button" className="dash-map-point"
                        aria-label={`${s.name}${pending ? t('moderation.portal.pendingSuffix') : ''}`}
                        {...hoverProps('spot', String(s.id))}
                        onClick={() => onSelect?.(s)} onKeyDown={(e) => { if (e.key === 'Enter') onSelect?.(s); }}>
                        <circle r="9" fill="transparent" />
                        <motion.circle r={pending ? 6 : 5} fill={pending ? 'var(--p-accent)' : 'var(--p-chart)'}
                          stroke="var(--p-surface)" strokeWidth="2" animate={{ scale: on ? 1.45 : 1 }}
                          transition={{ type: 'spring', stiffness: 500, damping: 22 }} />
                      </g>
                    </motion.g>
                  );
                })}
                <motion.g className="dash-map-hub" role="button" tabIndex={0} aria-label={t('moderation.portal.collapse')}
                  initial={{ scale: 0, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0, rotate: 90 }}
                  whileHover={{ scale: 1.12 }} transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                  onClick={collapse} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); collapse(); } }}>
                  <circle r="11" fill="var(--p-surface)" stroke="var(--p-accent)" strokeWidth="1.6" />
                  <path d="M-3.6,-3.6L3.6,3.6M3.6,-3.6L-3.6,3.6" stroke="var(--p-ink)" strokeWidth="1.8" strokeLinecap="round" />
                </motion.g>
              </motion.g>
            </motion.g>
          )}
        </AnimatePresence>
      </svg>
      {tip}
      {total === 0 && <p className="dash-map-empty">{t('moderation.portal.noCoords')}</p>}
    </div>
  );
}
