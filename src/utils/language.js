// Đoán ngôn ngữ của nội dung người dùng viết (caption, bình luận) để quyết định có hiện "Xem bản dịch" không.
// Chỉ phân biệt tiếng Việt / tiếng Anh; không chắc chắn thì trả null (không hiện nút, giống Facebook).

// Chữ cái chỉ tiếng Việt mới có (kể cả đ): một từ chứa chúng gần như chắc là từ tiếng Việt
const VI_LETTERS = /[ăâđêôơưáàảãạấầẩẫậắằẳẵặéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/i;

// Từ tiếng Anh rất hay gặp (không trùng âm tiết tiếng Việt viết không dấu)
const EN_WORDS = new Set(`the and is are was were be been am to of in on for with this that these those it its
we i you he she they me us my our your their so very but not no have has had at from just what how where when
why who can could will would should there here do does did an a all if or about like time best good nice great
amazing beautiful awesome lovely love loved wonderful perfect fun trip travel travelling traveling day days food
place places go going went visit visited really much more most some any one two first last next see saw view
thanks thank yes cool enjoy enjoyed recommend highly worth must try tried want wish hope weather beach city
night morning lunch dinner breakfast coffee hotel stay stayed price cheap expensive friendly people again`
  .split(/\s+/));

// Từ tiếng Việt hay gặp khi gõ không dấu (bỏ các từ trùng tiếng Anh như "an", "that", "day")
const VI_PLAIN_WORDS = new Set(`khong ko la va cua nhe minh ban rat qua duoc dc nay co di den voi thi nhung cho
mot nha oi roi lam dep ngon choi chuyen toi cung nhu ve hom ngay dau gi nao vay luon khi se da dang nhieu lai tai
em anh chi cac nhung ma mn moi nguoi thich vui xinh`.split(/\s+/));

/**
 * 'vi', 'en' hoặc null (quá ngắn / không chắc / ngôn ngữ khác).
 * Bỏ qua link, @tên, #hashtag. Tên địa danh tiếng Việt trong câu tiếng Anh ("We loved Đà Lạt") không làm
 * câu bị coi là tiếng Việt vì so số từ hai bên.
 */
export function detectLanguage(text) {
  if (!text || typeof text !== 'string') return null;
  const cleaned = text
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/[@#][\p{L}\p{N}_.]+/gu, ' ');
  const words = cleaned.toLowerCase().match(/\p{L}+/gu) || [];
  if (words.length === 0) return null;

  let vi = 0;
  let en = 0;
  let viPlain = 0;
  for (const word of words) {
    if (VI_LETTERS.test(word)) vi += 1;
    else if (EN_WORDS.has(word)) en += 1;
    else if (VI_PLAIN_WORDS.has(word)) viPlain += 1;
  }
  const total = words.length;
  if (vi > 0 && vi >= en && vi / total >= 0.15) return 'vi';
  // Một từ tiếng Anh đứng riêng ("Nice", "Cool") thường ai cũng hiểu: không cần dịch
  if (total >= 2 && en > 0 && en > viPlain && en / total >= 0.2) return 'en';
  if (viPlain >= 2 && viPlain / total >= 0.3) return 'vi';
  return null;
}
