// Tiện ích hiển thị thời tiết (dùng chung cho bản đồ và chế độ Đang đi).

/** Loại thời tiết nên cảnh báo khi đi chơi ngoài trời. */
export const isBadWeather = (w) => Boolean(w?.available) && ['STORM', 'THUNDER', 'RAIN', 'SNOW', 'WIND'].includes(w.kind);

/** Lời nhắc ngắn theo loại thời tiết. */
export const weatherAdvice = (w) => {
  if (!w?.available) return null;
  switch (w.kind) {
    case 'STORM': return 'Gió rất mạnh / có thể có bão: hạn chế đi đèo, biển; theo dõi tin cảnh báo của địa phương.';
    case 'THUNDER': return 'Có dông sét: tránh nơi trống trải, đỉnh đồi; cân nhắc đổi sang điểm trong nhà.';
    case 'RAIN': return 'Có thể mưa: mang áo mưa, đường đèo trơn; điểm ngoài trời nên đi sớm hơn.';
    case 'SNOW': return 'Có tuyết: mặc ấm, cẩn thận đường trơn.';
    case 'WIND': return 'Gió mạnh: đi xe máy cẩn thận, nhất là đoạn đèo / ven biển.';
    case 'FOG': return 'Sương mù: tầm nhìn kém, chạy chậm và bật đèn.';
    default: return null;
  }
};

/** "08:00 · T5 03/12": giờ + ngày dự báo (bản đồ "Cả chuyến" hiện điểm của nhiều ngày nên phải ghi rõ ngày). */
export const weatherWhen = (w) => {
  if (!w) return '';
  const date = w.date ? new Date(`${w.date}T00:00:00`) : null;
  const day = date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString('vi-VN', { weekday: 'short', day: '2-digit', month: '2-digit' })
    : '';
  return [w.time, day].filter(Boolean).join(' · ');
};

/**
 * Mức tin cậy của dự báo theo số ngày tính từ hôm nay (tham chiếu độ chính xác thực tế của các mô hình ECMWF/GFS):
 * 0-2 ngày khá tốt; 3-6 ngày đúng xu hướng, chi tiết theo giờ có thể đổi; 7-16 ngày chỉ là xu hướng chung.
 */
export const forecastConfidence = (w) => {
  if (!w?.date) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((new Date(`${w.date}T00:00:00`) - today) / 86400000);
  if (days <= 2) return { level: 'high', text: 'độ tin cậy khá', tone: 'text-emerald-600' };
  if (days <= 6) return { level: 'medium', text: 'có thể thay đổi', tone: 'text-amber-600' };
  return { level: 'low', text: 'chỉ là xu hướng', tone: 'text-rose-600' };
};

/** "Dự báo Open-Meteo · có thể thay đổi" */
export const forecastNote = (w) => {
  const confidence = forecastConfidence(w);
  return ['Dự báo', w?.source, confidence?.text].filter(Boolean).join(' · ');
};
