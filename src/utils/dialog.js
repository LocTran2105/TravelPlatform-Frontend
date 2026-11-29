// Hộp thoại xác nhận / nhập liệu thay cho window.confirm và window.prompt.
// Gọi được từ bất kỳ đâu (giống toast), <ConfirmDialog /> gắn một lần ở App sẽ hiển thị.
//
//   if (!(await confirmDialog({ title: 'Xóa bài viết?', message: '...', tone: 'danger', icon: 'trash', confirmText: 'Xóa' }))) return;
//   const reason = await promptDialog({ title: 'Từ chối đơn?', label: 'Lý do', required: true, multiline: true });
//   if (reason === null) return; // người dùng bấm Hủy
//
// Tùy chọn chung:
//   title, message, confirmText, cancelText, hideCancel
//   tone: 'danger' | 'warning' | 'success' | 'primary'   (màu biểu tượng và nút xác nhận)
//   icon: 'trash' | 'hide' | 'send' | 'refresh' | 'reset' | 'approve' | 'reject' | 'unlink' | 'withdraw' | 'link' | 'lock' | 'question' | 'warning'
// Riêng promptDialog: label, placeholder, defaultValue, required, multiline, maxLength, readOnly

const listeners = new Set();
let nextId = 1;

const normalize = (options) => (typeof options === 'string' ? { message: options } : { ...(options || {}) });

const open = (kind, options) => new Promise((resolve) => {
  const request = { ...normalize(options), id: nextId++, kind, resolve };
  // Phòng khi <ConfirmDialog /> chưa được gắn: quay về hộp thoại mặc định của trình duyệt
  if (listeners.size === 0) {
    const text = [request.title, request.message].filter(Boolean).join('\n\n');
    if (kind === 'prompt') resolve(window.prompt(text, request.defaultValue ?? ''));
    else resolve(window.confirm(text));
    return;
  }
  listeners.forEach((listener) => listener(request));
});

/** Hỏi xác nhận. Trả về Promise<boolean>. */
export const confirmDialog = (options) => open('confirm', options);

/** Hỏi một đoạn chữ. Trả về Promise<string | null> (null khi bấm Hủy). */
export const promptDialog = (options) => open('prompt', options);

/** Dùng nội bộ bởi <ConfirmDialog />. Trả về hàm hủy đăng ký. */
export const subscribeDialogs = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
