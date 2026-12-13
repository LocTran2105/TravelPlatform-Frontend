// Toàn bộ bản tiếng Anh, gộp thành một file tải riêng: chỉ nạp khi người dùng chọn English.
export default import.meta.glob('../messages/*.js', { eager: true, query: { lang: 'en' }, import: 'default' });
