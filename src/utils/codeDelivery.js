import axios from 'axios';
import { API_BASE_URL } from '../config/api';

const POLL_MS = 1000;
const MAX_WAIT_MS = 40000;

/**
 * Máy chủ trả lời ngay khi tạo mã, email được gửi ở nền. Hàm này chờ kết quả gửi.
 * Trả về { status: 'SENT' | 'FAILED', message }, hoặc null nếu không biết (hết giờ chờ, mất mạng, đã hủy).
 */
export async function waitForCodeDelivery(deliveryId, signal) {
  if (!deliveryId) return null;
  const deadline = Date.now() + MAX_WAIT_MS;
  while (Date.now() < deadline) {
    await new Promise((resolve) => { setTimeout(resolve, POLL_MS); });
    if (signal?.aborted) return null;
    try {
      const { data } = await axios.get(`${API_BASE_URL}/api/auth/code-delivery/${deliveryId}`, { signal });
      if (data?.status !== 'SENDING') return data?.status === 'UNKNOWN' ? null : data;
    } catch {
      if (signal?.aborted) return null;
      // lỗi mạng tạm thời: hỏi lại ở lượt sau
    }
  }
  return null;
}
